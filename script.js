/**
 * CPM – CCTV Services Confirmation Portal
 * Client-Side Application Script
 */

// Configuration
const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbyR1VvIqJ94jSk3euakrLIuRTiNQHkck03wbGjh4hGLtqc8i0SJq5Dn7g8vGFvMEtH8Dg/exec"; // REPLACE THIS after deploying Code.gs as Web App
const VIDEO_RECORD_DURATION_MS = 5000;
const CANVAS_WIDTH = 480;   // Optimized resolution for mobile upload
const CANVAS_HEIGHT = 640;  // 3:4 Portrait aspect ratio

// DOM Elements
const form = document.getElementById("portal-form");
const submitBtn = document.getElementById("submit-btn");

// Geolocation Fields
const coordLat = document.getElementById("coord-lat");
const coordLon = document.getElementById("coord-lon");
const resolvedAddressText = document.getElementById("resolved-address");
const gpsBadge = document.getElementById("gps-badge");
const gpsBadgeIcon = document.getElementById("gps-badge-icon");
const gpsBadgeText = document.getElementById("gps-badge-text");
const gpsStatusPanel = document.getElementById("gps-status-panel");
const refreshGpsBtn = document.getElementById("refresh-gps-btn");

// Camera Elements
const videoEl = document.getElementById("camera-stream");
const canvasEl = document.getElementById("camera-canvas");
const switchCameraBtn = document.getElementById("switch-camera-btn");
const recordingCountdown = document.getElementById("recording-countdown");
const countdownNumber = document.getElementById("countdown-number");
const countdownCircle = document.querySelector(".countdown-svg circle");

// Media Buttons & Previews
const capturePhotoBtn = document.getElementById("capture-photo-btn");
const captureQcPhotoBtn = document.getElementById("capture-qc-photo-btn");
const recordVideoBtn = document.getElementById("record-video-btn");
const photoPreviewBox = document.getElementById("photo-preview-box");
const capturedPhotoImg = document.getElementById("captured-photo-img");
const removePhotoBtn = document.getElementById("remove-photo-btn");
const qcPhotoPreviewBox = document.getElementById("qc-photo-preview-box");
const capturedQcPhotoImg = document.getElementById("captured-qc-photo-img");
const removeQcPhotoBtn = document.getElementById("remove-qc-photo-btn");
const videoPreviewBox = document.getElementById("video-preview-box");
const capturedVideoPlay = document.getElementById("captured-video-play");
const removeVideoBtn = document.getElementById("remove-video-btn");

// Service Count Inputs
const countCctv = document.getElementById("count-cctv");
const countMonitor = document.getElementById("count-monitor");
const countUps = document.getElementById("count-ups");
const countInternet = document.getElementById("count-internet");

// Modals
const modalOverlay = document.getElementById("modal-overlay");
const loadingModal = document.getElementById("loading-modal");
const successModal = document.getElementById("success-modal");
const errorModal = document.getElementById("error-modal");
const loadingTitle = document.getElementById("loading-title");
const loadingDesc = document.getElementById("loading-desc");
const uploadProgressBar = document.getElementById("upload-progress-bar");
const successCloseBtn = document.getElementById("success-close-btn");
const successCenterCode = document.getElementById("success-center-code");
const successTime = document.getElementById("success-time");
const errorModalTitle = document.getElementById("error-modal-title");
const errorModalDesc = document.getElementById("error-modal-desc");
const errorCloseBtn = document.getElementById("error-close-btn");

// Toast Container
const toastContainer = document.getElementById("toast-container");

// Application State
let appState = {
    gps: {
        latitude: null,
        longitude: null,
        address: "Pending GPS acquisition...",
        isReady: false,
        isFake: false,
        accuracy: null,
        lastPosition: null,
        lastTime: null
    },
    camera: {
        stream: null,
        facingMode: "environment", // Default to rear camera
        animationFrameId: null,
        isMirrored: false
    },
    media: {
        photoBase64: null,
        qcPhotoBase64: null,
        videoBlob: null,
        videoBase64: null
    },
    recording: {
        isRecording: false,
        mediaRecorder: null,
        recordedChunks: []
    }
};

// Initialize Application
window.addEventListener("DOMContentLoaded", () => {
    initCamera();
    initGPS();
    setupEventListeners();
    setupServiceCountListeners();
});

// Setup Form and Buttons Action listeners
function setupEventListeners() {
    // Media Actions
    capturePhotoBtn.addEventListener("click", capturePhoto);
    captureQcPhotoBtn.addEventListener("click", captureQcPhoto);
    recordVideoBtn.addEventListener("click", startVideoRecording);
    switchCameraBtn.addEventListener("click", switchCamera);
    
    removePhotoBtn.addEventListener("click", removePhoto);
    removeQcPhotoBtn.addEventListener("click", removeQcPhoto);
    removeVideoBtn.addEventListener("click", removeVideo);
    
    // GPS Refresh
    refreshGpsBtn.addEventListener("click", () => {
        showToast("Re-scanning location...", "info");
        initGPS();
    });
    
    // Form Submit
    form.addEventListener("submit", handleFormSubmit);
    
    // Modals
    successCloseBtn.addEventListener("click", closeAllModals);
    errorCloseBtn.addEventListener("click", closeAllModals);
}

// Show Custom Toast Notification
function showToast(message, type = "info", duration = 3500) {
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    
    let iconClass = "fa-circle-info";
    if (type === "success") iconClass = "fa-circle-check";
    if (type === "warning") iconClass = "fa-triangle-exclamation";
    if (type === "error") iconClass = "fa-circle-exclamation";
    
    toast.innerHTML = `
        <i class="fa-solid ${iconClass} toast-icon"></i>
        <span>${message}</span>
    `;
    
    toastContainer.appendChild(toast);
    
    // Remove Toast after duration
    setTimeout(() => {
        toast.classList.add("removing");
        toast.addEventListener("animationend", () => {
            toast.remove();
        });
    }, duration);
}

// ----------------------------------------------------
// GPS & GEOLOCATION LOGIC
// ----------------------------------------------------

function initGPS() {
    if (!navigator.geolocation) {
        updateGPSStatus(false, "GPS Unsupported", "GPS is not supported by your browser.", false);
        return;
    }

    gpsBadge.className = "gps-status-badge";
    gpsBadgeIcon.className = "fa-solid fa-spinner fa-spin";
    gpsBadgeText.textContent = "Fetching GPS...";
    gpsStatusPanel.className = "gps-status-panel pending";

    navigator.geolocation.getCurrentPosition(
        (position) => {
            handleGPSUpdate(position);
            // Also watch location for live updates
            navigator.geolocation.watchPosition(handleGPSUpdate, handleGPSError, {
                enableHighAccuracy: true,
                timeout: 10000,
                maximumAge: 0
            });
        },
        handleGPSError,
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
}

function handleGPSUpdate(position) {
    const coords = position.coords;
    appState.gps.latitude = coords.latitude;
    appState.gps.longitude = coords.longitude;
    appState.gps.accuracy = coords.accuracy;
    
    // Detect Fake GPS
    const isFake = checkFakeGPS(position);
    appState.gps.isFake = isFake;
    
    // Update Coordinates UI
    coordLat.textContent = coords.latitude.toFixed(6);
    coordLon.textContent = coords.longitude.toFixed(6);
    
    if (isFake) {
        updateGPSStatus(false, "Fake GPS Blocked", "Security alert: Mock location detected!", true);
        return;
    }

    // Call Reverse Geocoding
    reverseGeocode(coords.latitude, coords.longitude);
}

function handleGPSError(error) {
    console.error("GPS Error: ", error);
    let errorMsg = "Permission denied or GPS off.";
    if (error.code === 2) errorMsg = "Location unavailable.";
    if (error.code === 3) errorMsg = "GPS Timeout.";
    
    updateGPSStatus(false, "GPS Error", errorMsg, false);
}

// Deep Fake GPS Scan Heuristics
function checkFakeGPS(position) {
    const coords = position.coords;
    
    // Check 1: Android WebView API mocked flag
    if (position.mocked === true || (position.raw && position.raw.mocked)) {
        return true;
    }
    
    // Check 2: Suspicious accuracy values
    // Real GPS under clear sky rarely has accuracy < 0.5m, but fake GPS applications
    // often output exact mock values like exactly 1.0m, 0.0m or 0.1m.
    if (coords.accuracy === 0 || coords.accuracy === 0.1 || coords.accuracy === 1.0) {
        // Double check if speed is also exactly 0 and altitude is null, which is standard fake GPS profile
        if (coords.speed === 0 && coords.altitude === null) {
            return true;
        }
    }
    
    // Check 3: Check for static coords over time with micro-variance
    // Standard GPS drift always has some variance at the 7th-8th decimal place.
    // If the coordinates are absolutely static over multiple triggers, it's highly suspicious.
    if (appState.gps.lastPosition) {
        const lastLat = appState.gps.lastPosition.latitude;
        const lastLon = appState.gps.lastPosition.longitude;
        const timeDiff = position.timestamp - appState.gps.lastTime;
        
        // If position triggers multiple times over 5 seconds and coordinates do not shift by even 1e-9 degrees,
        // it indicates a mock GPS injection.
        if (lastLat === coords.latitude && lastLon === coords.longitude && timeDiff > 3000) {
            // Suspicious, but only flag if it persists
            console.warn("GPS coordinates static across watch updates.");
        }
    }
    
    appState.gps.lastPosition = { latitude: coords.latitude, longitude: coords.longitude };
    appState.gps.lastTime = position.timestamp;
    
    return false;
}

function updateGPSStatus(isSuccess, badgeText, statusText, isFake) {
    appState.gps.isReady = isSuccess && !isFake;
    
    const dot = document.getElementById("header-status-dot");
    const headerText = document.getElementById("header-status-text");

    if (isFake) {
        gpsBadge.className = "gps-status-badge error";
        gpsBadgeIcon.className = "fa-solid fa-triangle-exclamation";
        gpsBadgeText.textContent = badgeText;
        gpsStatusPanel.className = "gps-status-panel fake-detected";
        resolvedAddressText.textContent = statusText;
        resolvedAddressText.style.color = "#f87171";
        
        dot.className = "status-dot red";
        headerText.textContent = "Fake GPS Blocked";
        
        showToast("Fake GPS detected. Submission is locked.", "error");
    } else if (isSuccess) {
        gpsBadge.className = "gps-status-badge ready";
        gpsBadgeIcon.className = "fa-solid fa-circle-check";
        gpsBadgeText.textContent = badgeText;
        gpsStatusPanel.className = "gps-status-panel ready";
        resolvedAddressText.textContent = appState.gps.address;
        resolvedAddressText.style.color = "";
        
        dot.className = "status-dot green";
        headerText.textContent = "GPS Active";
    } else {
        gpsBadge.className = "gps-status-badge pending";
        gpsBadgeIcon.className = "fa-solid fa-triangle-exclamation";
        gpsBadgeText.textContent = badgeText;
        gpsStatusPanel.className = "gps-status-panel pending";
        resolvedAddressText.textContent = statusText;
        resolvedAddressText.style.color = "#f59e0b";
        
        dot.className = "status-dot orange";
        headerText.textContent = "GPS Search";
        
        showToast(`GPS Warning: ${statusText}`, "warning");
    }
}

// Reverse Geocoding with OpenStreetMap Nominatim API
async function reverseGeocode(lat, lon) {
    try {
        const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}`;
        // Standard Nominatim policy requires a custom user-agent
        const response = await fetch(url, {
            headers: {
                "Accept-Language": "en",
                "User-Agent": "CPM-CCTV-Portal/1.0"
            }
        });
        
        if (!response.ok) throw new Error("Nominatim API response failure");
        
        const data = await response.json();
        const address = data.display_name || `Lat: ${lat.toFixed(5)}, Lon: ${lon.toFixed(5)}`;
        appState.gps.address = address;
        
        updateGPSStatus(true, "Location Ready", address, false);
    } catch (err) {
        console.error("Reverse geocoding error:", err);
        // Degrade gracefully: Use coordinates as the address
        const fallbackAddress = `Lat: ${lat.toFixed(6)}, Lon: ${lon.toFixed(6)} (Address lookup timed out)`;
        appState.gps.address = fallbackAddress;
        updateGPSStatus(true, "Location Ready", fallbackAddress, false);
    }
}

// ----------------------------------------------------
// CAMERA & WATERMARKED CANVAS RENDER LOOP
// ----------------------------------------------------

async function initCamera() {
    if (appState.camera.stream) {
        stopCamera();
    }
    
    const constraints = {
        video: {
            facingMode: { ideal: appState.camera.facingMode },
            width: { ideal: 640 },
            height: { ideal: 480 }
        },
        audio: false // No audio requested to keep video size small
    };
    
    try {
        console.log("[Camera Info] Requesting camera stream...");
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        appState.camera.stream = stream;
        
        const preview = videoEl; // Alias for consistent preview reference
        preview.srcObject = stream;
        
        console.log("[Camera Info] Waiting for metadata...");
        // Await onloadedmetadata
        await new Promise((resolve) => {
            if (preview.readyState >= 1) { // HAVE_METADATA or higher
                resolve();
            } else {
                preview.onloadedmetadata = () => {
                    resolve();
                };
            }
        });
        
        console.log("[Camera Info] Metadata loaded. Triggering play()...");
        // Ensure preview.play() is fully completed before drawing or capturing
        await preview.play();
        console.log("[Camera Info] Playback started successfully.");
        
        // Mirror the canvas view if front camera is active
        appState.camera.isMirrored = (appState.camera.facingMode === "user");
        if (appState.camera.isMirrored) {
            canvasEl.classList.add("mirrored");
        } else {
            canvasEl.classList.remove("mirrored");
        }
        
        // Set canvas physical dimensions
        canvasEl.width = CANVAS_WIDTH;
        canvasEl.height = CANVAS_HEIGHT;
        
        // Start Render Loop
        startCanvasRenderLoop();
        
    } catch (err) {
        console.error("[Camera Error] Camera initialization failed: ", err);
        showToast("Camera access denied. Please check permissions.", "error");
        drawCameraPlaceholder("Camera Access Required. Please enable permissions and refresh.");
    }
}

function stopCamera() {
    if (appState.camera.stream) {
        appState.camera.stream.getTracks().forEach(track => track.stop());
    }
    if (appState.camera.animationFrameId) {
        cancelAnimationFrame(appState.camera.animationFrameId);
    }
    console.log("[Camera Info] Camera stream stopped.");
}

function switchCamera() {
    appState.camera.facingMode = (appState.camera.facingMode === "environment") ? "user" : "environment";
    showToast(`Switching to ${appState.camera.facingMode === "environment" ? "Rear" : "Front"} camera`, "info");
    initCamera();
}

function startCanvasRenderLoop() {
    const ctx = canvasEl.getContext("2d");
    const preview = videoEl; // Alias for consistency
    
    function renderFrame() {
        // Render if stream is active and preview has current frame data
        if (appState.camera.stream && preview.readyState >= 2 && !preview.paused && !preview.ended) {
            const vWidth = preview.videoWidth;
            const vHeight = preview.videoHeight;
            
            // Clear Canvas
            ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
            
            // Calculate Crop Scale & Aspect (Cover Fit)
            const videoRatio = vWidth / vHeight;
            const canvasRatio = CANVAS_WIDTH / CANVAS_HEIGHT;
            let sx, sy, sWidth, sHeight;
            
            if (videoRatio > canvasRatio) {
                // Video is wider, crop the sides
                sHeight = vHeight;
                sWidth = vHeight * canvasRatio;
                sx = (vWidth - sWidth) / 2;
                sy = 0;
            } else {
                // Video is taller, crop top/bottom
                sWidth = vWidth;
                sHeight = vWidth / canvasRatio;
                sx = 0;
                sy = (vHeight - sHeight) / 2;
            }
            
            // Draw Video Frame (Mirror if front camera)
            ctx.save();
            if (appState.camera.isMirrored) {
                ctx.translate(CANVAS_WIDTH, 0);
                ctx.scale(-1, 1);
            }
            ctx.drawImage(preview, sx, sy, sWidth, sHeight, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
            ctx.restore();
            
            // Draw Watermark (Watermark should NEVER be mirrored)
            drawWatermarkOverlay(ctx);
        } else {
            // Draw loading preview layout
            ctx.fillStyle = "#0a0e1c";
            ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
            
            ctx.fillStyle = "#f59e0b";
            ctx.font = "bold 13px sans-serif";
            ctx.textAlign = "center";
            ctx.fillText("Synchronizing Live Camera Preview...", CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 20);
            
            ctx.fillStyle = "#9ca3af";
            ctx.font = "11px sans-serif";
            ctx.fillText("Please ensure camera permissions are active", CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 10);
        }
        
        appState.camera.animationFrameId = requestAnimationFrame(renderFrame);
    }
    
    renderFrame();
}

// Renders the dynamic watermark inside a semi-transparent box
function drawWatermarkOverlay(ctx) {
    const overlayHeight = 150;
    const padding = 12;
    const yStart = CANVAS_HEIGHT - overlayHeight;
    
    // 1. Semi-transparent black box
    ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
    ctx.fillRect(0, yStart, CANVAS_WIDTH, overlayHeight);
    
    // Top yellow border for visual pop
    ctx.fillStyle = "#f59e0b"; // accent gold/yellow
    ctx.fillRect(0, yStart, CANVAS_WIDTH, 2);
    
    // 2. Yellow watermark text
    ctx.fillStyle = "#ffeb3b"; // Bright Yellow
    ctx.font = "bold 11px Arial, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    
    // Dynamic values from form or default placeholders
    const centerCodeVal = document.getElementById("center-code").value.trim() || "N/A";
    const projectVal = document.getElementById("project-name").value.trim() || "N/A";
    const manpowerNameVal = document.getElementById("manpower-name").value.trim() || "N/A";
    const csNameVal = document.getElementById("cs-name").value.trim() || "N/A";
    
    // Selected Services List and Quantities
    const servicesTextParts = [];
    const cctvQty = parseInt(document.getElementById("count-cctv").value) || 0;
    const monitorQty = parseInt(document.getElementById("count-monitor").value) || 0;
    const upsQty = parseInt(document.getElementById("count-ups").value) || 0;
    const internetQty = parseInt(document.getElementById("count-internet").value) || 0;
    
    if (cctvQty > 0) servicesTextParts.push(`📹 CCTV: ${cctvQty}`);
    if (monitorQty > 0) servicesTextParts.push(`🖥 Monitor: ${monitorQty}`);
    if (upsQty > 0) servicesTextParts.push(`🔋 UPS: ${upsQty}`);
    if (internetQty > 0) servicesTextParts.push(`🌐 Internet: ${internetQty}`);
    
    const servicesText = servicesTextParts.length > 0 ? servicesTextParts.join(" | ") : "None";
    
    // GPS Coordinates
    let gpsText = "GPS: Disconnected/Pending";
    if (appState.gps.latitude !== null && appState.gps.longitude !== null) {
        gpsText = `Lat: ${appState.gps.latitude.toFixed(6)}°, Lon: ${appState.gps.longitude.toFixed(6)}°`;
    }
    if (appState.gps.isFake) {
        gpsText = "GPS: FAKE POSITION DETECTED";
    }
    
    // Device and Timestamp
    const deviceType = getDeviceType();
    const timestamp = new Date().toLocaleString();
    
    // Render lines (max character width ~360px before wrapping)
    let lineY = yStart + padding;
    const lineHeight = 14;
    
    ctx.fillText(`PROJECT: ${projectVal.toUpperCase()} | CODE: ${centerCodeVal.toUpperCase()}`, padding, lineY);
    lineY += lineHeight;
    
    ctx.fillText(`SERVICES: ${servicesText}`, padding, lineY);
    lineY += lineHeight;
    
    ctx.fillText(`MANPOWER: ${manpowerNameVal.toUpperCase()} | CS: ${csNameVal.toUpperCase()}`, padding, lineY);
    lineY += lineHeight;
    
    ctx.fillText(`${gpsText} | ${deviceType.toUpperCase()}`, padding, lineY);
    lineY += lineHeight;
    
    ctx.fillText(`${timestamp}`, padding, lineY);
    lineY += lineHeight;
    
    // Write full verified address (requires word wrapping)
    ctx.font = "normal 10px Arial, sans-serif";
    ctx.fillStyle = "#ffffff"; // Address is drawn in white to separate
    const maxTextWidth = CANVAS_WIDTH - (padding * 2);
    wrapText(ctx, `ADDR: ${appState.gps.address}`, padding, lineY, maxTextWidth, 12);
}

// Text wrapping utility for address drawing on canvas
function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
    const words = text.split(' ');
    let line = '';
    let currentY = y;
    for (let n = 0; n < words.length; n++) {
        let testLine = line + words[n] + ' ';
        let metrics = ctx.measureText(testLine);
        let testWidth = metrics.width;
        if (testWidth > maxWidth && n > 0) {
            ctx.fillText(line, x, currentY);
            line = words[n] + ' ';
            currentY += lineHeight;
        } else {
            line = testLine;
        }
    }
    ctx.fillText(line, x, currentY);
}

// Simple text draw on canvas when camera is disabled or blocked
function drawCameraPlaceholder(message) {
    const ctx = canvasEl.getContext("2d");
    ctx.fillStyle = "#090d16";
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.fillStyle = "#ef4444";
    ctx.font = "bold 14px sans-serif";
    ctx.textAlign = "center";
    wrapText(ctx, message, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 20, CANVAS_WIDTH - 40, 20);
}

function getDeviceType() {
    const ua = navigator.userAgent;
    if (/(tablet|ipad|playbook|silk)|(android(?!.*mobi))/i.test(ua)) {
        return "Tablet";
    }
    if (/Mobile|iP(hone|od)|Android|BlackBerry|IEMobile|Kindle|Silk-Accelerated|(hpw|web)OS|Opera M(obi|ini)/i.test(ua)) {
        return "Android Chrome";
    }
    return "Desktop PC";
}

// ----------------------------------------------------
// PHOTO CAPTURE & VIDEO RECORDING ACTIONS
// ----------------------------------------------------

function capturePhoto() {
    if (!validatePreCapture()) return;
    
    const preview = videoEl; // Alias for consistency
    if (!appState.camera.stream || preview.paused || preview.ended) {
        showToast("Camera stream is not active. Please wait.", "error");
        console.warn("[Capture Warning] Attempted to capture photo without active camera stream.");
        return;
    }
    
    console.log("[Capture Info] Capturing watermarked photo from canvas...");
    // Convert Canvas to Image URL (JPEG 0.75 compression)
    const base64Data = canvasEl.toDataURL("image/jpeg", 0.75);
    appState.media.photoBase64 = base64Data;
    
    // Display preview thumbnail
    capturedPhotoImg.src = base64Data;
    photoPreviewBox.classList.add("visible");
    
    showToast("Photo captured successfully with watermark", "success");
}

function removePhoto() {
    appState.media.photoBase64 = null;
    capturedPhotoImg.src = "";
    photoPreviewBox.classList.remove("visible");
    showToast("Photo removed", "info");
}

// Alias to recordVideo function for naming support
function recordVideo() {
    startVideoRecording();
}

// Video Recording using Canvas captureStream
function startVideoRecording() {
    if (appState.recording.isRecording) return;
    if (!validatePreCapture()) return;
    
    const preview = videoEl; // Alias for consistency
    
    // Ensure recording starts only after camera stream is active
    if (!appState.camera.stream || preview.paused || preview.ended) {
        showToast("Camera stream is not active. Please wait.", "error");
        console.error("[Recording Error] Attempted to record video without active camera stream.");
        return;
    }
    
    console.log("[Recording Info] Starting 5s video capture from canvas...");
    appState.recording.isRecording = true;
    appState.recording.recordedChunks = [];
    
    // Disable elements during capture
    toggleCaptureButtons(true);
    
    // Get Stream from watermarked canvas
    const canvasStream = canvasEl.captureStream(24); // 24 FPS
    
    // Check canvas stream tracks
    if (!canvasStream || canvasStream.getVideoTracks().length === 0) {
        showToast("Failed to initialize canvas video capture.", "error");
        console.error("[Recording Error] canvasEl.captureStream returned empty tracks.");
        resetRecordingUI();
        return;
    }
    
    // Determine supported MediaRecorder mime type
    let mimeType = "video/webm;codecs=vp8";
    if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = "video/webm";
    }
    if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = "video/mp4"; // Safari and iOS fallbacks
    }
    if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = ""; // Let browser fallback automatically
    }
    
    // Recorder settings
    const options = {};
    if (mimeType) {
        options.mimeType = mimeType;
    }
    options.videoBitsPerSecond = 400000; // 400 kbps - very lightweight and fast upload
    
    try {
        console.log("[Recording Info] Initializing MediaRecorder. Mime: " + mimeType);
        const recorder = new MediaRecorder(canvasStream, options);
        appState.recording.mediaRecorder = recorder;
        
        recorder.ondataavailable = (event) => {
            if (event.data && event.data.size > 0) {
                appState.recording.recordedChunks.push(event.data);
            }
        };
        
        recorder.onstop = saveVideoRecording;
        
        // Show Countdown Overlay
        recordingCountdown.classList.remove("hidden");
        countdownCircle.classList.add("animating");
        
        let timeLeft = 5;
        countdownNumber.textContent = timeLeft;
        
        // Start Media Recording
        recorder.start(100); // chunk every 100ms
        console.log("[Recording Info] MediaRecorder started.");
        
        // Timer Interval
        const interval = setInterval(() => {
            timeLeft--;
            countdownNumber.textContent = timeLeft;
            
            if (timeLeft <= 0) {
                clearInterval(interval);
                stopVideoRecording();
            }
        }, 1000);
        
    } catch (err) {
        console.error("[Recording Error] MediaRecorder init failed:", err);
        showToast("Recording failed: device unsupported", "error");
        resetRecordingUI();
    }
}

function stopVideoRecording() {
    if (!appState.recording.isRecording) return;
    
    if (appState.recording.mediaRecorder && appState.recording.mediaRecorder.state !== "inactive") {
        appState.recording.mediaRecorder.stop();
    }
}

function saveVideoRecording() {
    const blob = new Blob(appState.recording.recordedChunks, { type: "video/webm" });
    appState.media.videoBlob = blob;
    
    // Create base64 representation of video blob for upload
    const reader = new FileReader();
    reader.readAsDataURL(blob);
    reader.onloadend = () => {
        appState.media.videoBase64 = reader.result;
    };
    
    // Preview in Player
    capturedVideoPlay.src = URL.createObjectURL(blob);
    videoPreviewBox.classList.add("visible");
    
    showToast("5s watermarked video recorded successfully", "success");
    resetRecordingUI();
}

function removeVideo() {
    appState.media.videoBlob = null;
    appState.media.videoBase64 = null;
    capturedVideoPlay.src = "";
    videoPreviewBox.classList.remove("visible");
    showToast("Video removed", "info");
}

function resetRecordingUI() {
    appState.recording.isRecording = false;
    recordingCountdown.classList.add("hidden");
    countdownCircle.classList.remove("animating");
    toggleCaptureButtons(false);
}

function toggleCaptureButtons(disabled) {
    capturePhotoBtn.disabled = disabled;
    captureQcPhotoBtn.disabled = disabled;
    recordVideoBtn.disabled = disabled;
    switchCameraBtn.disabled = disabled;
    submitBtn.disabled = disabled;
}

// Helper validation before capturing photo/video
function validatePreCapture() {
    if (!appState.gps.isReady) {
        showToast("GPS location is not ready yet. Please wait.", "warning");
        return false;
    }
    if (appState.gps.isFake) {
        showToast("GPS position is flagged as mock. Capture disabled.", "error");
        return false;
    }
    return true;
}

// ----------------------------------------------------
// VALIDATION & 20 MINUTE SUBMIT LOCK
// ----------------------------------------------------

// Client-side 20-minute submission lock check
function checkLocalSubmitLock(centerCode) {
    const lockKey = `cpm_sub_lock_${centerCode.toLowerCase().trim()}`;
    const lastSubmitTime = localStorage.getItem(lockKey);
    
    if (lastSubmitTime) {
        const diffMinutes = (Date.now() - parseInt(lastSubmitTime)) / (1000 * 60);
        if (diffMinutes < 20) {
            const minutesLeft = Math.ceil(20 - diffMinutes);
            return { locked: true, minutesLeft: minutesLeft };
        }
    }
    return { locked: false };
}

// Sets the local submission lock
function setLocalSubmitLock(centerCode) {
    const lockKey = `cpm_sub_lock_${centerCode.toLowerCase().trim()}`;
    localStorage.setItem(lockKey, Date.now().toString());
}

// Validates form fields and media captures
function validateForm() {
    let isValid = true;
    
    // Field Selectors
    const projectName = document.getElementById("project-name");
    const centerCode = document.getElementById("center-code");
    const manpowerName = document.getElementById("manpower-name");
    const manpowerPhone = document.getElementById("manpower-phone");
    const csName = document.getElementById("cs-name");
    const csPhone = document.getElementById("cs-phone");
    const totalManpower = document.getElementById("total-manpower");
    
    // Error spans
    const errProject = document.getElementById("error-project-name");
    const errCenter = document.getElementById("error-center-code");
    const errManpower = document.getElementById("error-manpower-name");
    const errMPhone = document.getElementById("error-manpower-phone");
    const errCS = document.getElementById("error-cs-name");
    const errCSPhone = document.getElementById("error-cs-phone");
    const errCount = document.getElementById("error-total-manpower");
    const errServices = document.getElementById("error-services");
    
    // Reset all error UI
    document.querySelectorAll(".error-message").forEach(el => el.classList.remove("visible"));
    
    // Project Name
    if (!projectName.value.trim()) {
        errProject.textContent = "Project Name is required.";
        errProject.classList.add("visible");
        isValid = false;
    }
    
    // Center Code
    if (!centerCode.value.trim()) {
        errCenter.textContent = "Center Code is required.";
        errCenter.classList.add("visible");
        isValid = false;
    } else {
        // Double check local storage 20-minute lock before sending request
        const lock = checkLocalSubmitLock(centerCode.value);
        if (lock.locked) {
            showLockWarningModal(centerCode.value, lock.minutesLeft);
            isValid = false;
        }
    }
    
    // Services Checked
    const checkedServices = document.querySelectorAll("input[name='services']:checked");
    if (checkedServices.length === 0) {
        errServices.textContent = "Please check at least one confirmed service.";
        errServices.classList.add("visible");
        isValid = false;
    }
    
    // Manpower Name
    if (!manpowerName.value.trim()) {
        errManpower.textContent = "Manpower Name is required.";
        errManpower.classList.add("visible");
        isValid = false;
    }
    
    // Manpower Phone
    const phonePattern = /^[6789]\d{9}$/;
    if (!phonePattern.test(manpowerPhone.value.trim())) {
        errMPhone.textContent = "Enter a valid 10-digit Indian mobile number.";
        errMPhone.classList.add("visible");
        isValid = false;
    }
    
    // CS Name
    if (!csName.value.trim()) {
        errCS.textContent = "CS Name is required.";
        errCS.classList.add("visible");
        isValid = false;
    }
    
    // CS Phone
    if (!phonePattern.test(csPhone.value.trim())) {
        errCSPhone.textContent = "Enter a valid 10-digit Indian mobile number.";
        errCSPhone.classList.add("visible");
        isValid = false;
    }
    
    // Total Manpower
    if (!totalManpower.value || parseInt(totalManpower.value) < 1) {
        errCount.textContent = "Total Count must be at least 1.";
        errCount.classList.add("visible");
        isValid = false;
    }
    
    // Media Checks
    if (!appState.media.photoBase64 || !appState.media.qcPhotoBase64 || !appState.media.videoBase64) {
        showToast("Please capture Photo, QC Photo, and Video before confirming.", "error");
        isValid = false;
    }
    
    // GPS Checks
    if (!appState.gps.isReady) {
        showToast("Submission blocked: GPS coordinates unavailable.", "error");
        isValid = false;
    }
    if (appState.gps.isFake) {
        showToast("Submission blocked: Fake GPS detected.", "error");
        isValid = false;
    }
    
    return isValid;
}

// ----------------------------------------------------
// SUBMISSION & GOOGLE BACKEND LOGIC
// ----------------------------------------------------

async function handleFormSubmit(e) {
    e.preventDefault();
    
    if (!validateForm()) {
        showToast("Please fix the highlight fields above.", "error");
        return;
    }
    
    const centerCodeVal = document.getElementById("center-code").value.trim();
    
    // Compile Payload
    const services = [];
    document.querySelectorAll("input[name='services']:checked").forEach(cb => {
        services.push(cb.value);
    });
    
    const payload = {
        projectName: document.getElementById("project-name").value.trim(),
        centerCode: centerCodeVal,
        services: services.join(", "),
        cctvCount: parseInt(countCctv.value) || 0,
        monitorCount: parseInt(countMonitor.value) || 0,
        upsCount: parseInt(countUps.value) || 0,
        internetCount: parseInt(countInternet.value) || 0,
        manpowerName: document.getElementById("manpower-name").value.trim(),
        manpowerPhone: document.getElementById("manpower-phone").value.trim(),
        csName: document.getElementById("cs-name").value.trim(),
        csPhone: document.getElementById("cs-phone").value.trim(),
        totalManpower: document.getElementById("total-manpower").value,
        latitude: appState.gps.latitude,
        longitude: appState.gps.longitude,
        address: appState.gps.address,
        photoBase64: appState.media.photoBase64,
        qcPhotoBase64: appState.media.qcPhotoBase64,
        videoBase64: appState.media.videoBase64
    };
    
    // Trigger submission
    submitData(payload);
}

async function submitData(payload) {
    // Show Loading Modal
    showLoadingModal(true, "Uploading Data...", "Compressing and sending files to Google Drive.");
    updateUploadProgress(15);
    
    try {
        if (SCRIPT_URL === "YOUR_DEPLOYED_WEB_APP_URL") {
            throw new Error("API URL is not configured. Please deploy the Apps Script and configure SCRIPT_URL in script.js.");
        }
        
        updateUploadProgress(35);
        
        // POST to Google Apps Script Web App
        const response = await fetch(SCRIPT_URL, {
            method: "POST",
            mode: "cors",
            headers: {
                "Content-Type": "text/plain;charset=utf-8" // Needed for Apps Script CORS requests
            },
            body: JSON.stringify(payload)
        });
        
        updateUploadProgress(75);
        
        if (!response.ok) {
            throw new Error(`Server returned error status: ${response.status}`);
        }
        
        const result = await response.json();
        updateUploadProgress(100);
        
        if (result.status === "success") {
            // Lock center code locally for 20 minutes
            setLocalSubmitLock(payload.centerCode);
            
            // Show success
            showSuccessModal(payload.centerCode);
            resetForm();
        } else if (result.status === "locked") {
            // Handle Apps Script side duplicate locks
            showLoadingModal(false);
            showLockWarningModal(payload.centerCode, result.minutesLeft || 20);
        } else {
            throw new Error(result.message || "An unknown database error occurred.");
        }
        
    } catch (err) {
        console.error("Submission failed:", err);
        showLoadingModal(false);
        showErrorModal("Submission Failed", err.message || "Network request failed. Please check internet connection.");
    }
}

// ----------------------------------------------------
// UI POPUPS & CONTROLS
// ----------------------------------------------------

function showLoadingModal(show, title = "", desc = "") {
    if (show) {
        modalOverlay.classList.remove("hidden");
        loadingModal.classList.remove("hidden");
        successModal.classList.add("hidden");
        errorModal.classList.add("hidden");
        loadingTitle.textContent = title;
        loadingDesc.textContent = desc;
    } else {
        modalOverlay.classList.add("hidden");
        loadingModal.classList.add("hidden");
    }
}

function updateUploadProgress(percentage) {
    uploadProgressBar.style.width = `${percentage}%`;
}

function showSuccessModal(centerCode) {
    modalOverlay.classList.remove("hidden");
    successModal.classList.remove("hidden");
    loadingModal.classList.add("hidden");
    errorModal.classList.add("hidden");
    
    successCenterCode.textContent = centerCode.toUpperCase();
    successTime.textContent = new Date().toLocaleTimeString();
}

function showLockWarningModal(centerCode, minutesLeft) {
    modalOverlay.classList.remove("hidden");
    errorModal.classList.remove("hidden");
    loadingModal.classList.add("hidden");
    successModal.classList.add("hidden");
    
    errorModalTitle.textContent = "Submission Blocked";
    errorModalDesc.innerHTML = `Center Code <strong>${centerCode.toUpperCase()}</strong> has already been submitted recently.<br>Submission locked for another <strong>${minutesLeft} minute(s)</strong>.`;
}

function showErrorModal(title, description) {
    modalOverlay.classList.remove("hidden");
    errorModal.classList.remove("hidden");
    loadingModal.classList.add("hidden");
    successModal.classList.add("hidden");
    
    errorModalTitle.textContent = title;
    errorModalDesc.textContent = description;
}

function closeAllModals() {
    modalOverlay.classList.add("hidden");
    successModal.classList.add("hidden");
    errorModal.classList.add("hidden");
    loadingModal.classList.add("hidden");
}

function resetForm() {
    // Reset Form inputs
    form.reset();
    
    // Clear Previews and Media State
    removePhoto();
    removeQcPhoto();
    removeVideo();
    
    // Reset inputs of counts
    document.getElementById("count-cctv").value = 0;
    document.getElementById("count-monitor").value = 0;
    document.getElementById("count-ups").value = 0;
    document.getElementById("count-internet").value = 0;
    
    // Clear error message indicators
    document.querySelectorAll(".error-message").forEach(el => el.classList.remove("visible"));
    
    // Force re-acquisition of location
    initGPS();
    
    showToast("Form cleared and reset.", "success");
}

// ----------------------------------------------------
// QC PHOTO CAPTURE & QUANTITY EVENT LISTENERS
// ----------------------------------------------------

function captureQcPhoto() {
    if (!validatePreCapture()) return;
    
    const preview = videoEl; // Alias for consistency
    if (!appState.camera.stream || preview.paused || preview.ended) {
        showToast("Camera stream is not active. Please wait.", "error");
        console.warn("[Capture Warning] Attempted to capture QC photo without active camera stream.");
        return;
    }
    
    console.log("[Capture Info] Capturing watermarked QC photo from canvas...");
    // Convert Canvas to Image URL (JPEG 0.75 compression)
    const base64Data = canvasEl.toDataURL("image/jpeg", 0.75);
    appState.media.qcPhotoBase64 = base64Data;
    
    // Display preview thumbnail
    capturedQcPhotoImg.src = base64Data;
    qcPhotoPreviewBox.classList.add("visible");
    
    showToast("QC Photo captured successfully with watermark", "success");
}

function removeQcPhoto() {
    appState.media.qcPhotoBase64 = null;
    capturedQcPhotoImg.src = "";
    qcPhotoPreviewBox.classList.remove("visible");
    showToast("QC Photo removed", "info");
}

function setupServiceCountListeners() {
    // Checkbox changes -> sync input values
    document.querySelectorAll(".service-checkbox").forEach(cb => {
        cb.addEventListener("change", (e) => {
            const countInput = e.target.closest(".service-checkbox-card").querySelector(".service-count-input");
            if (e.target.checked) {
                if (parseInt(countInput.value) <= 0 || !countInput.value) {
                    countInput.value = 1;
                }
            } else {
                countInput.value = 0;
            }
        });
    });

    // Input changes -> sync checkboxes
    document.querySelectorAll(".service-count-input").forEach(input => {
        input.addEventListener("input", (e) => {
            const cb = e.target.closest(".service-checkbox-card").querySelector(".service-checkbox");
            const val = parseInt(e.target.value) || 0;
            if (val > 0) {
                cb.checked = true;
            } else {
                cb.checked = false;
            }
        });
        
        // Prevent negative values
        input.addEventListener("change", (e) => {
            const val = parseInt(e.target.value) || 0;
            if (val < 0) {
                e.target.value = 0;
            }
        });
    });
}

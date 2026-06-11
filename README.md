# CPM – CCTV Services Confirmation Portal

A premium, modern, mobile-first web application designed for CCTV services confirmation. Optimized for Android mobile browsers, it integrates real-time canvas-based media watermarking, live location tracking, fake GPS security scanning, duplicate submission locking, and automatic uploads to Google Drive & Google Sheets via Google Apps Script.

---

## 🚀 Key Features

1. **Mobile-First Glassmorphic Design:** Elegant dark-theme card components, optimized touch inputs, customized checkboxes, floating action buttons, and smooth micro-animations.
2. **Logo Integration:** Seamlessly incorporates the enterprise logo (`logo.png`) in the header, loading/upload section, and success confirmation popup.
3. **Services Confirmed Count System:** Upgrades service checklist (CCTV, Monitor, UPS, Internet) to support specific quantity counts (e.g. CCTV=12, Monitor=5), synchronizing checkboxes and numeric fields bidirectionally.
4. **QC Photo Capture Option:** Captures a separate, watermarked quality-control photo which is uploaded independently to Google Drive and saved into the Google Sheet.
5. **Real-time Canvas Watermarking:** Renders camera feeds onto a 3:4 portrait canvas (optimized resolution of 480x640) and overlays a live yellow-on-black watermark (Latitude, Longitude, timestamp, address, center details, manpower name, CS name, services and quantities). 
6. **Watermarked Video & Photos:** Photo, QC Photo, and 5-second video recording are captured directly from the canvas. This guarantees that watermarks are permanently hardcoded inside the files, preventing tampering.
7. **GPS Tracking & Fake GPS Block:** Displays live coordinates and queries OpenStreetMap Nominatim for reverse geocoding addresses. Detects mock GPS applications by analyzing precision metrics, static coordinates over time, and Android WebView mockup flags.
8. **20-Minute Submission Lock:** Restricts multiple submissions for the same Center Code within 20 minutes (implemented on both client-side `localStorage` and server-side script checks).
9. **No-Dependency Backend:** Connects to a Google Apps Script Web App that decodes files, uploads them to Google Drive (with public view links), and appends data rows to a Google Sheet.

---

## 🛠️ Step-by-Step Deployment Guide

### Step 1: Set Up Google Sheets
1. Create a new Google Sheet (e.g., name it `CPM CCTV Deployment Database`).
2. Rename the first tab (sheet) to `CCTV_Confirmations`.
3. The Apps Script will automatically populate/upgrade the columns and headers on the first submission to the **19-column database schema**:
   `Timestamp | Project Name | Center Code | Services Confirmed | CCTV Count | Monitor Count | UPS Count | Internet Count | Manpower Name | Manpower Phone | CS Name | CS Phone | Total Manpower | Latitude | Longitude | Full Address | Photo URL | QC Photo URL | Video URL`

### Step 2: Setup Google Apps Script
1. Inside your Google Sheet, click on **Extensions** -> **Apps Script**.
2. Erase any code in the editor and copy-paste the entire content of [Code.gs](file:///C:/Users/SHIVAM.SHRIVAS/.gemini/antigravity/scratch/cpm-cctv-portal/Code.gs).
3. If you want to use a standalone script not bound to a spreadsheet:
   - Edit the spreadsheet config on line 17: `SPREADSHEET_ID: "YOUR_SPREADSHEET_ID_HERE"`. Otherwise, leave it blank, and it will automatically use the active spreadsheet.
4. In the Apps Script sidebar, click the **Settings** gear icon, scroll down, and check the option **"Show 'appsscript.json' manifest file in editor"**.
5. Go back to the **Editor** (<>) tab, click on `appsscript.json`, and replace its content with the contents of [appsscript.json](file:///C:/Users/SHIVAM.SHRIVAS/.gemini/antigravity/scratch/cpm-cctv-portal/appsscript.json).
6. Click the disk icon (Save) to save all files.

### Step 3: Deploy as Web App
1. At the top-right of the Apps Script page, click **Deploy** -> **New deployment**.
2. Select type **Web app** (click the gear icon if not selected).
3. Set the configuration details:
   - **Description:** `CPM CCTV Portal API`
   - **Execute as:** `Me (your-email@gmail.com)`
   - **Who has access:** `Anyone`
4. Click **Deploy**.
5. Google will ask for permission authorization:
   - Click **Authorize Access**, log into your Google account, click **Advanced** -> **Go to Untitled Project (unsafe)**, and approve permissions.
6. Copy the **Web App URL** generated (it ends with `/exec`).

### Step 4: Configure Frontend
1. Open [script.js](file:///C:/Users/SHIVAM.SHRIVAS/.gemini/antigravity/scratch/cpm-cctv-portal/script.js) in your local code editor.
2. Go to line 7 and replace the placeholder SCRIPT_URL:
   ```js
   const SCRIPT_URL = "https://script.google.com/macros/s/.../exec";
   ```
3. Save the file.

---

## 🖥️ Running Locally for Testing

To run the application locally on your computer or test on a mobile device:

### Option A: Using Visual Studio Code Live Server
1. Open the [cpm-cctv-portal](file:///C:/Users/SHIVAM.SHRIVAS/.gemini/antigravity/scratch/cpm-cctv-portal) folder in VS Code.
2. Click **Go Live** at the bottom-right (requires Live Server extension).
3. Browse using HTTPS or `localhost` (note: modern browsers require secure contexts (HTTPS/localhost) to access camera and location).

### Option B: Quick Local Server via Command Line
Run a simple HTTP server using Python:
```bash
# In your terminal inside the cpm-cctv-portal folder:
python -m http.server 8000
```
Open `http://localhost:8000` in your web browser.

---

## 📁 Technical Architecture & Media Optimization

- **Media Resolution:** Canvas is locked to `480px` (width) x `640px` (height) to match standard 3:4 portrait viewports.
- **Image Compression:** `canvas.toDataURL("image/jpeg", 0.75)` compresses image sizes to around `50KB - 80KB` without losing text readability.
- **Video Compression:** Recorded canvas streams are locked to a video bit rate of `400kbps` (vp8/webm or mp4), rendering a 5-second video file of `~150KB - 250KB`. This ensures rapid uploads on weak 3G/4G mobile connections.

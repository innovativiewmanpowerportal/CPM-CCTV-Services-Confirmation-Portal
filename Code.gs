/**
 * CPM – CCTV Services Confirmation Portal
 * Google Apps Script Backend (Code.gs)
 * 
 * Instructions:
 * 1. Create a Google Spreadsheet.
 * 2. Click "Extensions" -> "Apps Script".
 * 3. Replace the code in Apps Script with this file.
 * 4. Configure SPREADSHEET_ID if not container-bound (optional).
 * 5. Deploy as Web App ("Execute as: Me", "Who has access: Anyone").
 * 6. Paste the resulting Web App URL into script.js under SCRIPT_URL.
 */

// Configuration Options
var CONFIG = {
    // If empty, uses the active sheet of the container-bound spreadsheet
    SPREADSHEET_ID: "", 
    
    // Name of the Sheet sheet tab to save data in
    SHEET_NAME: "CCTV_Confirmations",
    
    // Name of the Google Drive folder to store photos and videos
    DRIVE_FOLDER_NAME: "CPM_CCTV_Media",
    
    // Lock duration in minutes
    LOCK_MINUTES: 20
};

// Handle POST request from client
function doPost(e) {
    var lock = LockService.getScriptLock();
    try {
        // Acquire Script Lock to avoid concurrency issues / race conditions
        if (!lock.tryLock(15000)) { // wait up to 15s
            return jsonResponse({ status: "error", message: "Database is busy. Please try again." });
        }
        
        // Parse request payload
        if (!e.postData || !e.postData.contents) {
            return jsonResponse({ status: "error", message: "Empty payload received." });
        }
        
        var data = JSON.parse(e.postData.contents);
        
        // 1. Get sheet database
        var sheet = getOrCreateDatabaseSheet();
        
        // 2. Validate center code lock (20 mins)
        var lockCheck = checkDuplicateLock(sheet, data.centerCode);
        if (lockCheck.isLocked) {
            return jsonResponse({ 
                status: "locked", 
                message: "Center Code already submitted recently.", 
                minutesLeft: lockCheck.minutesLeft 
            });
        }
        
        // 3. Get or create Google Drive folder
        var parentFolder = getOrCreateDriveFolder(CONFIG.DRIVE_FOLDER_NAME);
        
        // 4. Save Photo to Google Drive
        var photoUrl = "";
        if (data.photoBase64) {
            photoUrl = saveBase64File(
                parentFolder, 
                data.photoBase64, 
                "PHOTO_" + data.centerCode.toUpperCase() + "_" + getFormattedDate() + ".jpg", 
                "image/jpeg"
            );
        }

        // 4b. Save QC Photo to Google Drive
        var qcPhotoUrl = "";
        if (data.qcPhotoBase64) {
            qcPhotoUrl = saveBase64File(
                parentFolder, 
                data.qcPhotoBase64, 
                "QC_PHOTO_" + data.centerCode.toUpperCase() + "_" + getFormattedDate() + ".jpg", 
                "image/jpeg"
            );
        }
        
        // 5. Save Video to Google Drive
        var videoUrl = "";
        if (data.videoBase64) {
            // Extract mimetype
            var mime = data.videoBase64.split(";")[0].split(":")[1] || "video/webm";
            var ext = mime.split("/")[1] || "webm";
            videoUrl = saveBase64File(
                parentFolder, 
                data.videoBase64, 
                "VIDEO_" + data.centerCode.toUpperCase() + "_" + getFormattedDate() + "." + ext, 
                mime
            );
        }
        
        // 6. Record entry to Google Sheet
        var timestamp = new Date();
        
        // Clean and prepare payload fields to prevent null/undefined errors
        var cleanProjectName = data.projectName ? String(data.projectName).trim() : "";
        var cleanCenterCode = data.centerCode ? String(data.centerCode).trim() : "";
        var cleanServices = data.services ? String(data.services).trim() : "";
        
        // Service Counts
        var cleanCctvCount = data.cctvCount ? Number(data.cctvCount) : 0;
        var cleanMonitorCount = data.monitorCount ? Number(data.monitorCount) : 0;
        var cleanUpsCount = data.upsCount ? Number(data.upsCount) : 0;
        var cleanInternetCount = data.internetCount ? Number(data.internetCount) : 0;
        
        var cleanManpowerName = data.manpowerName ? String(data.manpowerName).trim() : "";
        var cleanManpowerPhone = data.manpowerPhone ? String(data.manpowerPhone).trim() : "";
        var cleanCsName = data.csName ? String(data.csName).trim() : "";
        var cleanCsPhone = data.csPhone ? String(data.csPhone).trim() : "";
        var cleanTotalManpower = data.totalManpower ? Number(data.totalManpower) : 0;
        var cleanLatitude = data.latitude ? Number(data.latitude) : 0.0;
        var cleanLongitude = data.longitude ? Number(data.longitude) : 0.0;
        var cleanAddress = data.address ? String(data.address).trim() : "";
        var cleanPhotoUrl = photoUrl || "";
        var cleanQcPhotoUrl = qcPhotoUrl || "";
        var cleanVideoUrl = videoUrl || "";
        
        var rowData = [
            timestamp,          // Column A: Timestamp
            cleanProjectName,   // Column B: Project Name
            cleanCenterCode,    // Column C: Center Code
            cleanServices,      // Column D: Services Confirmed
            cleanCctvCount,     // Column E: CCTV Count
            cleanMonitorCount,  // Column F: Monitor Count
            cleanUpsCount,      // Column G: UPS Count
            cleanInternetCount, // Column H: Internet Count
            cleanManpowerName,  // Column I: Manpower Name
            cleanManpowerPhone, // Column J: Manpower Phone
            cleanCsName,        // Column K: CS Name
            cleanCsPhone,       // Column L: CS Phone
            cleanTotalManpower, // Column M: Total Count
            cleanLatitude,      // Column N: Latitude
            cleanLongitude,     // Column O: Longitude
            cleanAddress,       // Column P: Address
            cleanPhotoUrl,      // Column Q: Photo URL
            cleanQcPhotoUrl,    // Column R: QC Photo URL
            cleanVideoUrl       // Column S: Video URL
        ];
        
        // Detailed debugging logs
        Logger.log("[Database Info] Received Payload: " + JSON.stringify(data));
        Logger.log("[Database Info] Compiled RowData: " + JSON.stringify(rowData));
        Logger.log("[Database Info] Sheet Verification - Sheet Name: " + (sheet ? sheet.getName() : "NULL SHEET"));
        
        if (!sheet) {
            throw new Error("Sheet object is null. Cannot write data.");
        }
        
        var appendSuccess = false;
        var appendErrorMessage = "";
        
        try {
            sheet.appendRow(rowData);
            appendSuccess = true;
            Logger.log("[Database Success] Row successfully appended to " + sheet.getName());
        } catch (appendErr) {
            appendSuccess = false;
            appendErrorMessage = appendErr.toString();
            Logger.log("[Database Error] sheet.appendRow failed: " + appendErrorMessage);
            
            // Fallback: try setting range values directly in case appendRow is blocked
            try {
                Logger.log("[Database Fallback] Attempting direct range insertion...");
                var nextRow = sheet.getLastRow() + 1;
                sheet.getRange(nextRow, 1, 1, rowData.length).setValues([rowData]);
                appendSuccess = true;
                Logger.log("[Database Fallback Success] Row written via direct range insertion at row " + nextRow);
            } catch (fallbackErr) {
                Logger.log("[Database Fallback Error] Direct range insertion also failed: " + fallbackErr.toString());
                throw new Error("Failed to write to Google Sheet: " + appendErrorMessage + " (Fallback error: " + fallbackErr.toString() + ")");
            }
        }
        
        return jsonResponse({ 
            status: "success", 
            message: "Confirmation saved successfully.",
            photoUrl: photoUrl,
            qcPhotoUrl: qcPhotoUrl,
            videoUrl: videoUrl
        });
        
    } catch (err) {
        Logger.log("[Server Error] Exception occurred: " + err.toString());
        return jsonResponse({ status: "error", message: "Server error: " + err.toString() });
    } finally {
        lock.releaseLock();
    }
}

// ----------------------------------------------------
// HELPER FUNCTIONS
// ----------------------------------------------------

// Formats JSON responses properly with CORS headers (handled by Apps Script)
function jsonResponse(obj) {
    return ContentService.createTextOutput(JSON.stringify(obj))
        .setMimeType(ContentService.MimeType.JSON);
}

// Retrieves spreadsheet and opens active confirmation sheet. Creates if missing.
function getOrCreateDatabaseSheet() {
    var ss;
    if (CONFIG.SPREADSHEET_ID) {
        ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
    } else {
        ss = SpreadsheetApp.getActiveSpreadsheet();
    }
    
    if (!ss) {
        throw new Error("Unable to locate active Google Spreadsheet. Please check config.");
    }
    
    var sheet = ss.getSheetByName(CONFIG.SHEET_NAME);
    if (!sheet) {
        sheet = ss.insertSheet(CONFIG.SHEET_NAME);
    }
    
    var headers = [
        "Timestamp", "Project Name", "Center Code", "Services Confirmed", 
        "CCTV Count", "Monitor Count", "UPS Count", "Internet Count",
        "Manpower Name", "Manpower Phone", "CS Name", "CS Phone", 
        "Total Manpower", "Latitude", "Longitude", "Full Address", 
        "Photo URL", "QC Photo URL", "Video URL"
    ];
    
    if (sheet.getLastRow() === 0) {
        sheet.appendRow(headers);
        sheet.getRange("A1:S1").setFontWeight("bold").setBackground("#e2e8f0");
        sheet.setFrozenRows(1);
    } else {
        // Double check first row headers, overwrite if length/content is different to ensure schema updates
        var firstRowRange = sheet.getRange(1, 1, 1, headers.length);
        var firstRowValues = firstRowRange.getValues()[0];
        var needsUpdate = false;
        for (var i = 0; i < headers.length; i++) {
            if (String(firstRowValues[i]).trim() !== headers[i]) {
                needsUpdate = true;
                break;
            }
        }
        if (needsUpdate) {
            firstRowRange.setValues([headers]);
            sheet.getRange("A1:S1").setFontWeight("bold").setBackground("#e2e8f0");
        }
    }
    return sheet;
}

// Scans Google Sheet to find submissions for the same Center Code in the last 20 minutes
function checkDuplicateLock(sheet, centerCode) {
    var lastRow = sheet.getLastRow();
    if (lastRow < 2) return { isLocked: false };
    
    var targetCode = centerCode.toLowerCase().trim();
    var now = new Date().getTime();
    
    // Retrieve values for Timestamp (Col A) and Center Code (Col C)
    var times = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    var codes = sheet.getRange(2, 3, lastRow - 1, 1).getValues();
    
    for (var i = times.length - 1; i >= 0; i--) {
        var rowCode = String(codes[i][0]).toLowerCase().trim();
        if (rowCode === targetCode) {
            var rowTime = new Date(times[i][0]).getTime();
            var diffMin = (now - rowTime) / (1000 * 60);
            
            if (diffMin < CONFIG.LOCK_MINUTES) {
                var minutesLeft = Math.ceil(CONFIG.LOCK_MINUTES - diffMin);
                return { isLocked: true, minutesLeft: minutesLeft };
            }
        }
    }
    
    return { isLocked: false };
}

// Retrieves or creates a Google Drive folder by name
function getOrCreateDriveFolder(folderName) {
    var folders = DriveApp.getFoldersByName(folderName);
    if (folders.hasNext()) {
        return folders.next();
    } else {
        var newFolder = DriveApp.createFolder(folderName);
        // Make the main folder shareable so anyone can access sub-files (optional)
        return newFolder;
    }
}

// Decodes a base64 encoded file string and saves it to Google Drive folder
function saveBase64File(folder, base64Data, fileName, mimeType) {
    // base64Data looks like: "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ..."
    var parts = base64Data.split(",");
    var rawBase64 = parts[1];
    
    var decoded = Utilities.base64Decode(rawBase64);
    var blob = Utilities.newBlob(decoded, mimeType, fileName);
    
    // Save to Drive
    var file = folder.createFile(blob);
    
    // Set public view permissions
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    
    return file.getUrl();
}

// Utility to get a formatted date string for filenames
function getFormattedDate() {
    var d = new Date();
    var year = d.getFullYear();
    var month = ("0" + (d.getMonth() + 1)).slice(-2);
    var date = ("0" + d.getDate()).slice(-2);
    var hours = ("0" + d.getHours()).slice(-2);
    var minutes = ("0" + d.getMinutes()).slice(-2);
    var seconds = ("0" + d.getSeconds()).slice(-2);
    
    return year + month + date + "_" + hours + minutes + seconds;
}

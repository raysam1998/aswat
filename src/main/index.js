// Load .env FIRST — before anything else reads process.env
require("dotenv").config();

const { app, BrowserWindow, globalShortcut, ipcMain } = require("electron");
const path = require("path");
const fs = require("fs");
const { fetchStarterPack, searchSounds, downloadTopResult } = require("./freesound");

const isDev = !app.isPackaged;
const soundsDir = path.join(__dirname, "../sounds");
const apiKey = process.env.FREESOUND_API_KEY;

let mainWindow = null;

// --- Helpers ---

/** Scan the sounds directory and return all audio filenames. */
function scanSounds() {
  try {
    return fs
      .readdirSync(soundsDir)
      .filter((f) => /\.(wav|mp3|ogg)$/i.test(f))
      .sort();
  } catch {
    return [];
  }
}

/** Send the current sounds list + hotkey map to the renderer. */
function pushSoundsToRenderer() {
  if (!mainWindow) return;
  const sounds = scanSounds();
  mainWindow.webContents.send("sounds-updated", sounds);
}

// --- Window ---

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1000,
    height: 700,
    minWidth: 600,
    minHeight: 400,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (isDev) {
    mainWindow.loadURL("http://localhost:5173");
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, "../../dist/index.html"));
  }

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

// --- Global Hotkeys (F1–F8) ---
// We map F1 through F8 to the first 8 sounds in alphabetical order.
// When a hotkey fires, we send the filename to the renderer for playback.

const HOTKEYS = ["F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8"];

function registerHotkeys() {
  // Unregister any existing hotkeys first (in case sounds list changed)
  globalShortcut.unregisterAll();

  const sounds = scanSounds();

  HOTKEYS.forEach((key, i) => {
    if (i >= sounds.length) return; // no sound for this slot

    globalShortcut.register(key, () => {
      if (!mainWindow) return;
      mainWindow.webContents.send("play-sound", sounds[i]);
    });
  });

  console.log(
    `[Hotkeys] Registered ${Math.min(HOTKEYS.length, sounds.length)} hotkeys`
  );
}

// --- IPC Handlers ---

// Return the list of local sound files
ipcMain.handle("get-sounds", () => scanSounds());

// Search Freesound API (called from the renderer's search bar)
ipcMain.handle("search-freesound", async (_event, query) => {
  if (!apiKey) return { error: "No API key configured" };
  try {
    return { results: await searchSounds(query, apiKey, 8) };
  } catch (err) {
    return { error: err.message };
  }
});

// Download a specific Freesound result to the local library
ipcMain.handle("download-sound", async (_event, { query, filename }) => {
  if (!apiKey) return { error: "No API key configured" };
  try {
    const filePath = await downloadTopResult(query, apiKey, soundsDir, filename);
    if (!filePath) return { error: "Download failed" };
    // Re-register hotkeys since the sound list changed
    registerHotkeys();
    pushSoundsToRenderer();
    return { success: true, filename };
  } catch (err) {
    return { error: err.message };
  }
});

// Download a sound by its direct preview URL (from search results)
ipcMain.handle("download-sound-url", async (_event, { url, filename }) => {
  const destPath = path.join(soundsDir, filename);
  if (fs.existsSync(destPath)) {
    return { success: true, filename };
  }
  try {
    const { downloadFile } = require("./freesound");
    // downloadFile isn't exported — let's use downloadTopResult logic inline
    const https = require("https");
    await new Promise((resolve, reject) => {
      const request = (currentUrl) => {
        https
          .get(currentUrl, (res) => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
              request(res.headers.location);
              return;
            }
            if (res.statusCode !== 200) {
              reject(new Error(`HTTP ${res.statusCode}`));
              return;
            }
            const fileStream = fs.createWriteStream(destPath);
            res.pipe(fileStream);
            fileStream.on("finish", () => { fileStream.close(); resolve(); });
          })
          .on("error", reject);
      };
      request(url);
    });
    registerHotkeys();
    pushSoundsToRenderer();
    return { success: true, filename };
  } catch (err) {
    return { error: err.message };
  }
});

// --- App Lifecycle ---

app.whenReady().then(async () => {
  createWindow();

  // Track whether the renderer has loaded so we know when it's safe to push
  let rendererReady = false;

  mainWindow?.webContents.on("did-finish-load", () => {
    rendererReady = true;
    // Push whatever sounds exist right now (might be just test.wav before starter pack)
    pushSoundsToRenderer();
  });

  // Fetch starter pack on first launch (only downloads missing sounds)
  if (apiKey) {
    try {
      await fetchStarterPack(apiKey, soundsDir);
    } catch (err) {
      console.error("[Startup] Starter pack fetch failed:", err.message);
    }
  } else {
    console.warn("[Startup] No FREESOUND_API_KEY — skipping starter pack");
  }

  // Register hotkeys AFTER starter pack is done
  registerHotkeys();

  // Push the full sounds list again now that starter pack is downloaded.
  // This fixes the race condition: if the renderer loaded while we were
  // still downloading, it only saw partial results. This second push
  // gives it the complete list.
  if (rendererReady) {
    pushSoundsToRenderer();
  }
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("will-quit", () => {
  globalShortcut.unregisterAll();
});

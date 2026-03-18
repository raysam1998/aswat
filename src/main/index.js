// Load .env FIRST
require("dotenv").config();

const { app, BrowserWindow, globalShortcut, ipcMain, dialog } = require("electron");
const path = require("path");
const fs = require("fs");
const { fetchStarterPack, searchSounds } = require("./freesound");
const { loadConfig, getConfig, updateConfig, reconcileSoundOrder } = require("./config");

const isDev = !app.isPackaged;
const soundsDir = path.join(__dirname, "../sounds");
const apiKey = process.env.FREESOUND_API_KEY;

let mainWindow = null;

// --- Helpers ---

/** Scan the sounds directory for audio files. */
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

/** Get sounds in config-defined order (reconciled with disk). */
function getOrderedSounds() {
  const diskSounds = scanSounds();
  return reconcileSoundOrder(diskSounds);
}

/** Push full state (sounds + config) to renderer. */
function pushStateToRenderer() {
  if (!mainWindow) return;
  const sounds = getOrderedSounds();
  const config = getConfig();
  mainWindow.webContents.send("state-updated", { sounds, config });
}

// --- Window ---

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1000,
    height: 750,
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

  mainWindow.on("closed", () => { mainWindow = null; });
}

// --- Global Hotkeys ---
// Now config-driven: reads hotkey mappings from settings.json.
// Falls back to F1–F8 for unmapped sounds.

function registerHotkeys() {
  globalShortcut.unregisterAll();

  const sounds = getOrderedSounds();
  const config = getConfig();
  const defaultKeys = ["F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8"];

  // Build a map: hotkey → filename
  const hotkeyMap = new Map();

  sounds.forEach((filename, i) => {
    // Custom hotkey takes priority, then default F-key
    const customKey = config.hotkeys[filename];
    const key = customKey || (i < defaultKeys.length ? defaultKeys[i] : null);
    if (key) hotkeyMap.set(key, filename);
  });

  // Register the Escape key as the panic/stop button
  globalShortcut.register("Escape", () => {
    if (mainWindow) mainWindow.webContents.send("stop-all");
  });

  // Register each sound hotkey
  for (const [key, filename] of hotkeyMap) {
    try {
      globalShortcut.register(key, () => {
        if (mainWindow) mainWindow.webContents.send("play-sound", filename);
      });
    } catch (err) {
      console.warn(`[Hotkeys] Failed to register ${key}:`, err.message);
    }
  }

  console.log(`[Hotkeys] Registered ${hotkeyMap.size} hotkeys + Escape`);
}

// --- IPC Handlers ---

// Get full app state (sounds list + config)
ipcMain.handle("get-state", () => {
  const sounds = getOrderedSounds();
  const config = getConfig();
  return { sounds, config };
});

// Get just the sounds list
ipcMain.handle("get-sounds", () => getOrderedSounds());

// Update config (partial merge)
ipcMain.handle("update-config", (_event, updates) => {
  updateConfig(updates);
  registerHotkeys(); // re-register in case hotkeys changed
  pushStateToRenderer();
  return getConfig();
});

// Set a custom hotkey for a sound
ipcMain.handle("set-hotkey", (_event, { filename, hotkey }) => {
  const config = getConfig();

  // Remove this hotkey from any other sound that has it
  for (const [f, k] of Object.entries(config.hotkeys)) {
    if (k === hotkey && f !== filename) {
      delete config.hotkeys[f];
    }
  }

  if (hotkey) {
    config.hotkeys[filename] = hotkey;
  } else {
    delete config.hotkeys[filename];
  }

  updateConfig({ hotkeys: config.hotkeys });
  registerHotkeys();
  pushStateToRenderer();
  return { success: true };
});

// Reorder sounds (receives full new order array)
ipcMain.handle("reorder-sounds", (_event, newOrder) => {
  updateConfig({ soundOrder: newOrder });
  registerHotkeys();
  pushStateToRenderer();
  return { success: true };
});

// Delete a sound file
ipcMain.handle("delete-sound", async (_event, filename) => {
  const filePath = path.join(soundsDir, filename);
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    // Remove from config
    const config = getConfig();
    config.soundOrder = config.soundOrder.filter((f) => f !== filename);
    delete config.hotkeys[filename];
    delete config.categories[filename];
    updateConfig(config);
    registerHotkeys();
    pushStateToRenderer();
    return { success: true };
  } catch (err) {
    return { error: err.message };
  }
});

// Copy a dropped/picked file into the sounds directory
ipcMain.handle("import-sound", async (_event, { sourcePath, filename }) => {
  const destPath = path.join(soundsDir, filename);
  try {
    fs.copyFileSync(sourcePath, destPath);
    registerHotkeys();
    pushStateToRenderer();
    return { success: true, filename };
  } catch (err) {
    return { error: err.message };
  }
});

// Open a file picker dialog for importing sounds
ipcMain.handle("open-file-picker", async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "Import Sound Files",
    filters: [{ name: "Audio Files", extensions: ["wav", "mp3", "ogg"] }],
    properties: ["openFile", "multiSelections"],
  });
  if (result.canceled) return { files: [] };
  return { files: result.filePaths };
});

// Set category for a sound
ipcMain.handle("set-category", (_event, { filename, category }) => {
  const config = getConfig();
  if (category && category !== "Uncategorized") {
    config.categories[filename] = category;
  } else {
    delete config.categories[filename];
  }
  updateConfig({ categories: config.categories });
  pushStateToRenderer();
  return { success: true };
});

// Add a new category
ipcMain.handle("add-category", (_event, name) => {
  const config = getConfig();
  if (!config.categoryList.includes(name)) {
    config.categoryList.push(name);
    updateConfig({ categoryList: config.categoryList });
    pushStateToRenderer();
  }
  return { success: true };
});

// Delete a category (moves sounds to Uncategorized)
ipcMain.handle("delete-category", (_event, name) => {
  if (name === "Uncategorized") return { error: "Cannot delete default category" };
  const config = getConfig();
  config.categoryList = config.categoryList.filter((c) => c !== name);
  for (const [f, c] of Object.entries(config.categories)) {
    if (c === name) delete config.categories[f];
  }
  updateConfig({ categoryList: config.categoryList, categories: config.categories });
  pushStateToRenderer();
  return { success: true };
});

// Freesound search
ipcMain.handle("search-freesound", async (_event, query) => {
  if (!apiKey) return { error: "No API key configured" };
  try {
    return { results: await searchSounds(query, apiKey, 8) };
  } catch (err) {
    return { error: err.message };
  }
});

// Download from Freesound URL
ipcMain.handle("download-sound-url", async (_event, { url, filename }) => {
  const destPath = path.join(soundsDir, filename);
  if (fs.existsSync(destPath)) return { success: true, filename };
  try {
    const https = require("https");
    await new Promise((resolve, reject) => {
      const request = (currentUrl) => {
        https.get(currentUrl, (res) => {
          if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
            request(res.headers.location);
            return;
          }
          if (res.statusCode !== 200) { reject(new Error(`HTTP ${res.statusCode}`)); return; }
          const ws = fs.createWriteStream(destPath);
          res.pipe(ws);
          ws.on("finish", () => { ws.close(); resolve(); });
        }).on("error", reject);
      };
      request(url);
    });
    registerHotkeys();
    pushStateToRenderer();
    return { success: true, filename };
  } catch (err) {
    return { error: err.message };
  }
});

// --- App Lifecycle ---

app.whenReady().then(async () => {
  // Load config before anything else
  loadConfig();
  createWindow();

  let rendererReady = false;
  mainWindow?.webContents.on("did-finish-load", () => {
    rendererReady = true;
    pushStateToRenderer();
  });

  // Fetch starter pack
  if (apiKey) {
    try {
      await fetchStarterPack(apiKey, soundsDir);
    } catch (err) {
      console.error("[Startup] Starter pack fetch failed:", err.message);
    }
  }

  registerHotkeys();
  if (rendererReady) pushStateToRenderer();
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

const { app, BrowserWindow, globalShortcut, ipcMain } = require("electron");
const path = require("path");
const fs = require("fs");

const isDev = !app.isPackaged;

// Path to the sounds folder
const soundsDir = path.join(__dirname, "../sounds");

// Keep a reference to the main window so we can send IPC messages to it
let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 900,
    height: 670,
    webPreferences: {
      // The preload script is the secure bridge between Node.js and the browser.
      // It runs before the renderer's page loads and can expose safe APIs
      // via contextBridge (see preload.js for details).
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

// --- Global Hotkeys ---
// globalShortcut registers OS-level keyboard shortcuts.
// Unlike browser keydown events, these fire even when the app is
// minimized, unfocused, or behind other windows — exactly what a
// soundboard needs.
function registerHotkeys() {
  globalShortcut.register("F1", () => {
    if (!mainWindow) return;
    // Send an IPC message to the renderer telling it to play a sound.
    // The renderer has the Web Audio API — we can't play audio from main.
    mainWindow.webContents.send("play-sound", "test.wav");
  });
}

// --- IPC Handlers ---
// ipcMain.handle() responds to ipcRenderer.invoke() calls from the renderer.
// Think of it like a REST endpoint: renderer asks, main responds.
ipcMain.handle("get-sounds", () => {
  // Read the sounds directory and return all audio files
  try {
    const files = fs.readdirSync(soundsDir);
    return files.filter((f) => /\.(wav|mp3|ogg)$/i.test(f));
  } catch {
    return [];
  }
});

// --- App Lifecycle ---
app.whenReady().then(() => {
  createWindow();
  registerHotkeys();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

// Clean up global shortcuts when quitting — otherwise they stay
// registered and can conflict with other apps.
app.on("will-quit", () => {
  globalShortcut.unregisterAll();
});

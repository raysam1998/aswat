const { app, BrowserWindow } = require("electron");
const path = require("path");

// Are we running via `vite` dev server or from a built bundle?
const isDev = !app.isPackaged;

function createWindow() {
  const win = new BrowserWindow({
    width: 900,
    height: 670,
    webPreferences: {
      // preload scripts will go here later (M1+)
      contextIsolation: true, // security: renderer can't access Node directly
      nodeIntegration: false, // security: no require() in renderer
    },
  });

  if (isDev) {
    // In dev mode, load the Vite dev server (hot reload!)
    win.loadURL("http://localhost:5173");
    win.webContents.openDevTools(); // auto-open DevTools for debugging
  } else {
    // In production, load the built HTML from disk
    win.loadFile(path.join(__dirname, "../../dist/index.html"));
  }
}

// Electron is ready — create the window
app.whenReady().then(createWindow);

// macOS: re-create window when dock icon is clicked and no windows are open
app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

// Quit when all windows are closed (except on macOS where apps stay in dock)
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

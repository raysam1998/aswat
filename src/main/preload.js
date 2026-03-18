const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  // --- State ---
  getState: () => ipcRenderer.invoke("get-state"),
  getSounds: () => ipcRenderer.invoke("get-sounds"),
  onStateUpdated: (cb) => ipcRenderer.on("state-updated", (_e, data) => cb(data)),

  // --- Playback (main → renderer) ---
  onPlaySound: (cb) => ipcRenderer.on("play-sound", (_e, file) => cb(file)),
  onStopAll: (cb) => ipcRenderer.on("stop-all", () => cb()),

  // --- Config ---
  updateConfig: (updates) => ipcRenderer.invoke("update-config", updates),
  setHotkey: (filename, hotkey) => ipcRenderer.invoke("set-hotkey", { filename, hotkey }),
  reorderSounds: (order) => ipcRenderer.invoke("reorder-sounds", order),

  // --- File operations ---
  deleteSound: (filename) => ipcRenderer.invoke("delete-sound", filename),
  importSound: (sourcePath, filename) =>
    ipcRenderer.invoke("import-sound", { sourcePath, filename }),
  openFilePicker: () => ipcRenderer.invoke("open-file-picker"),

  // --- Categories ---
  setCategory: (filename, category) =>
    ipcRenderer.invoke("set-category", { filename, category }),
  addCategory: (name) => ipcRenderer.invoke("add-category", name),
  deleteCategory: (name) => ipcRenderer.invoke("delete-category", name),

  // --- Freesound ---
  searchFreesound: (query) => ipcRenderer.invoke("search-freesound", query),
  downloadSoundUrl: (url, filename) =>
    ipcRenderer.invoke("download-sound-url", { url, filename }),
});

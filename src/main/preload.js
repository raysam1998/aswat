// PRELOAD SCRIPT — secure bridge between main process and renderer.
// See M1 notes for why this exists (security via contextBridge).

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  // --- Playback ---
  // Main → Renderer: "play this sound file" (triggered by global hotkey)
  onPlaySound: (callback) => {
    ipcRenderer.on("play-sound", (_event, soundFile) => callback(soundFile));
  },

  // --- Sound Library ---
  // Get the list of local sound files
  getSounds: () => ipcRenderer.invoke("get-sounds"),

  // Main → Renderer: sounds list has changed (new download, etc.)
  onSoundsUpdated: (callback) => {
    ipcRenderer.on("sounds-updated", (_event, sounds) => callback(sounds));
  },

  // --- Freesound API (proxied through main for security) ---
  // Search Freesound for sounds matching a query
  searchFreesound: (query) => ipcRenderer.invoke("search-freesound", query),

  // Download a sound from Freesound by its preview URL
  downloadSoundUrl: (url, filename) =>
    ipcRenderer.invoke("download-sound-url", { url, filename }),
});

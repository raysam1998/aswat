// PRELOAD SCRIPT — the secure bridge between main process and renderer.
//
// This file runs in the renderer's context BUT has access to Electron's
// ipcRenderer. We use contextBridge to expose only specific functions
// to the React app via window.electronAPI.
//
// Why not just enable nodeIntegration?
// → Security. If a renderer loads any remote content (even an image URL),
//   an attacker could run require('child_process').exec('rm -rf /').
//   contextBridge + contextIsolation prevents this entirely.

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  // Listen for "play-sound" events from the main process.
  // The main process sends these when a global hotkey is pressed.
  onPlaySound: (callback) => {
    ipcRenderer.on("play-sound", (_event, soundFile) => callback(soundFile));
  },

  // Ask the main process for the list of available sound files.
  getSounds: () => ipcRenderer.invoke("get-sounds"),
});

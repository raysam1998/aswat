// CONFIG MODULE — persistent settings stored in a local JSON file.
//
// Stores: sound order, custom hotkey mappings, category assignments,
// and master volume. Loaded on startup, saved on any change.
// The file lives in src/config/settings.json (gitignored — user-specific).

const fs = require("fs");
const path = require("path");

const CONFIG_PATH = path.join(__dirname, "../config/settings.json");

// Default config — used if no settings.json exists yet
const DEFAULT_CONFIG = {
  // Ordered list of sound filenames. Determines grid position.
  // If a sound exists on disk but isn't in this list, it's appended.
  soundOrder: [],

  // Map of filename → hotkey string (e.g. { "airhorn.mp3": "F1" })
  hotkeys: {},

  // Map of filename → category name (e.g. { "airhorn.mp3": "Memes" })
  categories: {},

  // List of user-created category names (order matters for tabs)
  categoryList: ["Uncategorized"],

  // Master volume 0–1
  volume: 1.0,
};

let config = null;

/** Load config from disk, or create defaults if missing. */
function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const raw = fs.readFileSync(CONFIG_PATH, "utf-8");
      config = { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
      console.log("[Config] Loaded settings.json");
    } else {
      config = { ...DEFAULT_CONFIG };
      saveConfig(); // write defaults to disk
      console.log("[Config] Created default settings.json");
    }
  } catch (err) {
    console.error("[Config] Failed to load, using defaults:", err.message);
    config = { ...DEFAULT_CONFIG };
  }
  return config;
}

/** Save current config to disk. */
function saveConfig() {
  try {
    const dir = path.dirname(CONFIG_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2));
  } catch (err) {
    console.error("[Config] Failed to save:", err.message);
  }
}

/** Get the current config (loads if not yet loaded). */
function getConfig() {
  if (!config) loadConfig();
  return config;
}

/** Update config fields and save. Merges with existing. */
function updateConfig(updates) {
  if (!config) loadConfig();
  Object.assign(config, updates);
  saveConfig();
  return config;
}

/**
 * Reconcile the sound order with what's actually on disk.
 * - Sounds in order but not on disk → removed
 * - Sounds on disk but not in order → appended to end
 */
function reconcileSoundOrder(diskSounds) {
  if (!config) loadConfig();

  // Remove sounds from order that no longer exist on disk
  const validOrder = config.soundOrder.filter((f) => diskSounds.includes(f));

  // Append any new disk sounds not in the order
  const ordered = new Set(validOrder);
  for (const f of diskSounds) {
    if (!ordered.has(f)) validOrder.push(f);
  }

  config.soundOrder = validOrder;
  saveConfig();
  return validOrder;
}

module.exports = { loadConfig, saveConfig, getConfig, updateConfig, reconcileSoundOrder };

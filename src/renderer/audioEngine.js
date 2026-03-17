// AUDIO ENGINE — device enumeration, dual-output playback, volume control.
//
// Single-play policy: only one sound plays at a time. Starting a new
// sound stops the previous one. This prevents the chaos of overlapping
// airhorns when you mash hotkeys.

let vbCableDeviceId = null;
let masterVolume = 1.0;

// Track the currently playing Audio elements so we can stop them.
// We keep two: one for default speakers, one for VB-Cable.
let activeAudios = [];

// Callback for progress updates — App.jsx hooks into this
let onProgressCallback = null;
let progressRAF = null;

export function setVolume(vol) {
  masterVolume = Math.max(0, Math.min(1, vol));
  // Update volume on currently playing sounds too
  activeAudios.forEach((a) => (a.volume = masterVolume));
}

export function getVolume() {
  return masterVolume;
}

/** Register a callback that fires with { currentTime, duration } during playback. */
export function onProgress(callback) {
  onProgressCallback = callback;
}

/** List all audio output devices. */
export async function getOutputDevices() {
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices
    .filter((d) => d.kind === "audiooutput")
    .map((d) => ({ deviceId: d.deviceId, label: d.label }));
}

/** Find VB-Cable's device ID. Cached after first lookup. */
export async function findVBCableDevice() {
  if (vbCableDeviceId) return vbCableDeviceId;
  const devices = await getOutputDevices();
  const vbCable = devices.find((d) =>
    d.label.toLowerCase().includes("cable input")
  );
  if (vbCable) {
    vbCableDeviceId = vbCable.deviceId;
    console.log("[Audio] Found VB-Cable:", vbCable.label);
  } else {
    console.warn(
      "[Audio] VB-Cable not found. Devices:",
      devices.map((d) => d.label)
    );
  }
  return vbCableDeviceId;
}

/** Stop all currently playing sounds. */
export function stopSound() {
  cancelAnimationFrame(progressRAF);
  activeAudios.forEach((a) => {
    a.pause();
    a.currentTime = 0;
  });
  activeAudios = [];
  if (onProgressCallback) onProgressCallback(null);
}

/** Play a sound on a specific output device. Returns the Audio element. */
async function playOnDevice(src, deviceId) {
  const audio = new Audio(src);
  audio.volume = masterVolume;
  if (deviceId) {
    try {
      await audio.setSinkId(deviceId);
    } catch (err) {
      console.error("[Audio] setSinkId failed:", err);
    }
  }
  await audio.play();
  return audio;
}

/** Start the progress reporting loop using requestAnimationFrame. */
function startProgressLoop() {
  cancelAnimationFrame(progressRAF);

  function tick() {
    // Use the first (default speaker) audio element for progress
    const primary = activeAudios[0];
    if (primary && !primary.paused) {
      if (onProgressCallback) {
        onProgressCallback({
          currentTime: primary.currentTime,
          duration: primary.duration || 0,
        });
      }
      progressRAF = requestAnimationFrame(tick);
    } else if (primary && primary.ended) {
      // Sound finished naturally
      activeAudios = [];
      if (onProgressCallback) onProgressCallback(null);
    }
  }

  progressRAF = requestAnimationFrame(tick);
}

/** Play on both default speakers AND VB-Cable. Stops any current sound first. */
export async function playSound(src) {
  // Single-play policy: stop whatever's currently playing
  stopSound();

  // Play on default speakers (primary — used for progress tracking)
  const primary = await playOnDevice(src, null);
  activeAudios.push(primary);

  // When the primary audio ends, clean up
  primary.addEventListener("ended", () => {
    activeAudios = [];
    cancelAnimationFrame(progressRAF);
    if (onProgressCallback) onProgressCallback(null);
  });

  // Play on VB-Cable too
  const vbId = await findVBCableDevice();
  if (vbId) {
    const secondary = await playOnDevice(src, vbId);
    activeAudios.push(secondary);
  }

  // Start progress reporting
  startProgressLoop();
}

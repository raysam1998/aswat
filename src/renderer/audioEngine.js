// AUDIO ENGINE — handles device enumeration and dual-output playback.
//
// The core trick: we play each sound TWICE simultaneously.
//   1. On your default speakers/headphones (so you hear it)
//   2. On VB-Cable Input (so Discord/games hear it as your "mic")
//
// This uses the HTML5 Audio API + setSinkId(), which lets you pick
// which output device an <audio> element plays through.

// Cache the VB-Cable device ID so we don't enumerate every time
let vbCableDeviceId = null;

/**
 * Scan all audio output devices and find VB-Cable.
 * Returns an array of { deviceId, label } for all output devices.
 */
export async function getOutputDevices() {
  // This browser API lists microphones, speakers, cameras, etc.
  // We filter to "audiooutput" only.
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices
    .filter((d) => d.kind === "audiooutput")
    .map((d) => ({ deviceId: d.deviceId, label: d.label }));
}

/**
 * Find the VB-Cable device ID from the system's audio outputs.
 * VB-Cable shows up as "CABLE Input" in the device list.
 * Returns the deviceId string, or null if not found.
 */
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
      "[Audio] VB-Cable not found. Available devices:",
      devices.map((d) => d.label)
    );
  }

  return vbCableDeviceId;
}

/**
 * Play a sound file on a specific audio output device.
 *
 * setSinkId() is the magic method — it redirects an Audio element's
 * output to any device by its ID. Without it, everything goes to
 * the system default. Browser support: Chromium-based (which Electron is).
 *
 * @param {string} src - URL/path to the audio file
 * @param {string|null} deviceId - output device ID, or null for default
 * @returns {HTMLAudioElement} the playing audio element
 */
async function playOnDevice(src, deviceId) {
  const audio = new Audio(src);

  // setSinkId tells the browser: "play this audio through THIS device
  // instead of the default one". It's a Chromium-specific API, but
  // since Electron IS Chromium, it works perfectly here.
  if (deviceId) {
    try {
      await audio.setSinkId(deviceId);
    } catch (err) {
      console.error("[Audio] Failed to set output device:", err);
    }
  }

  await audio.play();
  return audio;
}

/**
 * Play a sound on BOTH the default speakers AND VB-Cable simultaneously.
 * This is the main function the rest of the app calls.
 *
 * @param {string} src - URL/path to the audio file
 */
export async function playSound(src) {
  // 1. Play on default speakers (so you hear it)
  playOnDevice(src, null);

  // 2. Play on VB-Cable (so Discord/games hear it as your mic)
  const vbId = await findVBCableDevice();
  if (vbId) {
    playOnDevice(src, vbId);
  }
}

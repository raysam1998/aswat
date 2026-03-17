// AUDIO ENGINE — device enumeration, dual-output playback, volume control.
// See M1 notes for the core concept: play each sound TWICE
// (default speakers + VB-Cable) using setSinkId().

let vbCableDeviceId = null;
let masterVolume = 1.0; // 0.0 – 1.0

/** Set the master volume (0.0 to 1.0). Affects all future playback. */
export function setVolume(vol) {
  masterVolume = Math.max(0, Math.min(1, vol));
}

export function getVolume() {
  return masterVolume;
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

/** Play a sound on a specific output device. */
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

/** Play on both default speakers AND VB-Cable. */
export async function playSound(src) {
  playOnDevice(src, null);
  const vbId = await findVBCableDevice();
  if (vbId) {
    playOnDevice(src, vbId);
  }
}

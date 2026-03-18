// AUDIO ENGINE — Web Audio API mixer with mic passthrough.
//
// Architecture (think of it like a real mixer board):
//
//   [Mic] → micGain → vbCableMix → VB-Cable (Discord hears mic + sounds)
//                         ↑
//   [Sound] → soundGain --+----→ speakerOut → Speakers (you hear sounds)
//
// Mic goes to VB-Cable ONLY (not speakers — that causes echo/feedback).
// Sounds go to BOTH speakers and VB-Cable.
// The "mix" node is where mic + sounds combine for VB-Cable output.

let audioCtx = null;       // Single AudioContext for everything
let micStream = null;       // Raw mic MediaStream
let micSource = null;       // MediaStreamSource from mic
let micGain = null;         // Gain node to control mic level
let vbCableMix = null;      // Gain node where mic + sounds merge for VB-Cable
let speakerDest = null;     // ctx.destination (speakers)
let vbCableDest = null;     // MediaStreamDestination → VB-Cable
let vbCableAudio = null;    // <audio> element routed to VB-Cable via setSinkId

let vbCableDeviceId = null;
let masterVolume = 1.0;
let micEnabled = true;      // Whether mic passthrough is active

// Currently playing sound nodes (for stop/cleanup)
let activeSource = null;
let activeSpeakerGain = null;

// Progress reporting
let onProgressCallback = null;
let progressRAF = null;
let activeAudioEl = null; // We still use an Audio element for progress tracking

/** Initialize the Web Audio API graph. Call once on app start.
 * @param {string|null} micDeviceId - preferred mic device ID from config, or null for default
 */
export async function initAudio(micDeviceId) {
  if (audioCtx) return; // Already initialized

  audioCtx = new AudioContext();

  // --- Mic input ---
  try {
    const constraints = { audio: micDeviceId ? { deviceId: { exact: micDeviceId } } : true };
    micStream = await navigator.mediaDevices.getUserMedia(constraints);
    micSource = audioCtx.createMediaStreamSource(micStream);
    console.log("[Audio] Mic acquired:", micDeviceId || "default");
  } catch (err) {
    console.warn("[Audio] No mic access:", err.message);
  }

  // micGain controls the mic volume going to VB-Cable
  micGain = audioCtx.createGain();
  micGain.gain.value = micEnabled ? 1.0 : 0.0;

  // vbCableMix is where mic + sounds combine for VB-Cable
  vbCableMix = audioCtx.createGain();
  vbCableMix.gain.value = 1.0;

  // Connect mic → micGain → vbCableMix
  if (micSource) {
    micSource.connect(micGain);
    micGain.connect(vbCableMix);
  }

  // Speaker destination is just the default AudioContext output
  speakerDest = audioCtx.destination;

  // VB-Cable destination: create a MediaStreamDestination, route it to
  // an <audio> element with setSinkId pointed at VB-Cable
  vbCableDest = audioCtx.createMediaStreamDestination();
  vbCableMix.connect(vbCableDest);

  // Find VB-Cable and route the mix to it
  vbCableDeviceId = await findVBCableDevice();
  if (vbCableDeviceId) {
    vbCableAudio = new Audio();
    vbCableAudio.srcObject = vbCableDest.stream;
    try {
      await vbCableAudio.setSinkId(vbCableDeviceId);
      await vbCableAudio.play();
      console.log("[Audio] VB-Cable output active");
    } catch (err) {
      console.error("[Audio] VB-Cable setSinkId failed:", err);
    }
  }

  console.log("[Audio] Mixer initialized");
}

// --- Volume ---

export function setVolume(vol) {
  masterVolume = Math.max(0, Math.min(1, vol));
  // Update currently playing sound if any
  if (activeSpeakerGain) {
    activeSpeakerGain.gain.value = masterVolume;
  }
}

export function getVolume() {
  return masterVolume;
}

// --- Mic control ---

export function setMicEnabled(enabled) {
  micEnabled = enabled;
  if (micGain) {
    micGain.gain.value = enabled ? 1.0 : 0.0;
  }
}

export function getMicEnabled() {
  return micEnabled;
}

// --- Device enumeration ---

export async function getOutputDevices() {
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices
    .filter((d) => d.kind === "audiooutput")
    .map((d) => ({ deviceId: d.deviceId, label: d.label }));
}

/** List all audio INPUT devices (microphones). */
export async function getInputDevices() {
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices
    .filter((d) => d.kind === "audioinput")
    .map((d) => ({ deviceId: d.deviceId, label: d.label || "Default Mic" }));
}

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
    console.warn("[Audio] VB-Cable not found. Devices:", devices.map((d) => d.label));
  }
  return vbCableDeviceId;
}

/**
 * Switch to a different microphone.
 * Tears down the old mic stream and creates a new one with the chosen device.
 * The rest of the audio graph (vbCableMix, destinations) stays intact.
 *
 * @param {string|null} deviceId - mic device ID, or null for system default
 */
export async function switchMic(deviceId) {
  if (!audioCtx) return;

  // Disconnect old mic
  if (micSource) {
    try { micSource.disconnect(); } catch {}
    micSource = null;
  }
  if (micStream) {
    micStream.getTracks().forEach((t) => t.stop());
    micStream = null;
  }

  // Acquire new mic
  try {
    const constraints = { audio: deviceId ? { deviceId: { exact: deviceId } } : true };
    micStream = await navigator.mediaDevices.getUserMedia(constraints);
    micSource = audioCtx.createMediaStreamSource(micStream);
    micSource.connect(micGain);
    console.log("[Audio] Switched mic to:", deviceId || "default");
  } catch (err) {
    console.error("[Audio] Failed to switch mic:", err.message);
  }
}

// --- Progress ---

export function onProgress(callback) {
  onProgressCallback = callback;
}

function startProgressLoop() {
  cancelAnimationFrame(progressRAF);
  function tick() {
    if (activeAudioEl && !activeAudioEl.paused) {
      if (onProgressCallback) {
        onProgressCallback({
          currentTime: activeAudioEl.currentTime,
          duration: activeAudioEl.duration || 0,
        });
      }
      progressRAF = requestAnimationFrame(tick);
    }
  }
  progressRAF = requestAnimationFrame(tick);
}

// --- Playback ---

/** Stop all currently playing sounds. Does NOT kill mic passthrough. */
export function stopSound() {
  cancelAnimationFrame(progressRAF);

  if (activeSource) {
    try { activeSource.disconnect(); } catch {}
    activeSource = null;
  }
  if (activeSpeakerGain) {
    try { activeSpeakerGain.disconnect(); } catch {}
    activeSpeakerGain = null;
  }
  if (activeAudioEl) {
    activeAudioEl.pause();
    activeAudioEl.currentTime = 0;
    activeAudioEl = null;
  }

  if (onProgressCallback) onProgressCallback(null);
}

/**
 * Play a sound through the mixer.
 * Routes to both speakers (you hear it) and VB-Cable (Discord hears it).
 * Mic passthrough continues uninterrupted.
 */
export async function playSound(src) {
  // Single-play: stop previous sound
  stopSound();

  // Ensure audio context is initialized and running
  if (!audioCtx) await initAudio();
  if (audioCtx.state === "suspended") await audioCtx.resume();

  // We use an <audio> element as the source because it handles
  // decoding MP3/WAV/OGG automatically and gives us currentTime/duration
  // for progress tracking. We then pipe it into the Web Audio graph.
  const audioEl = new Audio(src);
  activeAudioEl = audioEl;

  // Wait for enough data to play
  await new Promise((resolve, reject) => {
    audioEl.addEventListener("canplaythrough", resolve, { once: true });
    audioEl.addEventListener("error", reject, { once: true });
    audioEl.load();
  });

  // Create a MediaElementSource from the <audio> element.
  // This lets us route the audio into our Web Audio graph.
  const source = audioCtx.createMediaElementSource(audioEl);
  activeSource = source;

  // Gain node for speaker output (respects master volume)
  const speakerGain = audioCtx.createGain();
  speakerGain.gain.value = masterVolume;
  activeSpeakerGain = speakerGain;

  // Gain node for VB-Cable output (always full volume so Discord hears it clearly)
  const vbGain = audioCtx.createGain();
  vbGain.gain.value = 1.0;

  // Connect: source → speakerGain → speakers
  source.connect(speakerGain);
  speakerGain.connect(speakerDest);

  // Connect: source → vbGain → vbCableMix (merges with mic)
  source.connect(vbGain);
  vbGain.connect(vbCableMix);

  // Play
  await audioEl.play();

  // Clean up when sound ends naturally
  audioEl.addEventListener("ended", () => {
    try { source.disconnect(); } catch {}
    try { speakerGain.disconnect(); } catch {}
    try { vbGain.disconnect(); } catch {}
    activeSource = null;
    activeSpeakerGain = null;
    activeAudioEl = null;
    cancelAnimationFrame(progressRAF);
    if (onProgressCallback) onProgressCallback(null);
  });

  // Start progress tracking
  startProgressLoop();
}

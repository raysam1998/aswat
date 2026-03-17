import { useEffect, useState } from "react";
import { playSound, findVBCableDevice, getOutputDevices } from "./audioEngine";

function App() {
  const [lastPlayed, setLastPlayed] = useState(null);
  const [vbCableFound, setVbCableFound] = useState(null); // null = checking, true/false
  const [devices, setDevices] = useState([]);

  useEffect(() => {
    // On mount: check if VB-Cable is available and list audio devices
    async function init() {
      const outputDevices = await getOutputDevices();
      setDevices(outputDevices);

      const vbId = await findVBCableDevice();
      setVbCableFound(!!vbId);
    }
    init();

    // Listen for "play-sound" IPC events from the main process.
    // When the user presses a global hotkey (e.g. F1), the main process
    // sends the sound filename here, and we play it via the audio engine.
    if (window.electronAPI) {
      window.electronAPI.onPlaySound((soundFile) => {
        console.log("[App] Playing sound:", soundFile);
        // In dev mode, Vite serves src/sounds/ as the public dir,
        // so "test.wav" is available at "/test.wav"
        playSound(`./${soundFile}`);
        setLastPlayed(soundFile);
      });
    }
  }, []);

  return (
    <div className="flex flex-col items-center justify-center min-h-screen gap-6 p-8">
      <h1 className="text-4xl font-bold text-purple-400">Aswat</h1>
      <p className="text-gray-400">Press F1 to play test sound</p>

      {/* Status indicators */}
      <div className="flex flex-col gap-2 text-sm">
        <div className="flex items-center gap-2">
          <span
            className={`w-2 h-2 rounded-full ${
              vbCableFound === null
                ? "bg-yellow-400"
                : vbCableFound
                  ? "bg-green-400"
                  : "bg-red-400"
            }`}
          />
          <span className="text-gray-300">
            {vbCableFound === null
              ? "Checking VB-Cable..."
              : vbCableFound
                ? "VB-Cable connected"
                : "VB-Cable not found"}
          </span>
        </div>
      </div>

      {/* Last played feedback */}
      {lastPlayed && (
        <div className="mt-4 px-4 py-2 bg-purple-900/50 rounded-lg text-purple-300 text-sm">
          Last played: {lastPlayed}
        </div>
      )}

      {/* Manual play button for testing without hotkeys */}
      <button
        onClick={() => {
          playSound("./test.wav");
          setLastPlayed("test.wav");
        }}
        className="mt-4 px-6 py-3 bg-purple-600 hover:bg-purple-500 rounded-lg font-medium transition-colors"
      >
        Play Test Sound
      </button>

      {/* Audio device list for debugging */}
      <details className="mt-6 text-xs text-gray-500 w-full max-w-md">
        <summary className="cursor-pointer hover:text-gray-300">
          Audio output devices ({devices.length})
        </summary>
        <ul className="mt-2 space-y-1">
          {devices.map((d) => (
            <li key={d.deviceId} className="truncate">
              {d.label || "Unknown device"}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

export default App;

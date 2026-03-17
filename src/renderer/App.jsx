import { useEffect, useState, useCallback, useRef } from "react";
import {
  playSound,
  stopSound,
  findVBCableDevice,
  getOutputDevices,
  setVolume,
  getVolume,
  onProgress,
} from "./audioEngine";

const HOTKEY_LABELS = ["F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8"];

function App() {
  const [sounds, setSounds] = useState([]);
  const [vbCableFound, setVbCableFound] = useState(null);
  const [activeSound, setActiveSound] = useState(null); // filename of currently playing sound
  const [progress, setProgress] = useState(0); // 0–1 playback progress
  const [volume, setVolumeState] = useState(getVolume());
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [downloading, setDownloading] = useState(null);
  const [searchError, setSearchError] = useState(null);
  const searchTimeout = useRef(null);

  // --- Init ---
  useEffect(() => {
    async function init() {
      await getOutputDevices();
      const vbId = await findVBCableDevice();
      setVbCableFound(!!vbId);

      if (window.electronAPI) {
        const initialSounds = await window.electronAPI.getSounds();
        setSounds(initialSounds);
      }
    }
    init();

    // Hook into the audio engine's progress reporting.
    // This fires ~60x/sec while a sound plays, giving us currentTime/duration.
    onProgress((data) => {
      if (data) {
        setProgress(data.duration > 0 ? data.currentTime / data.duration : 0);
      } else {
        // null = playback ended
        setActiveSound(null);
        setProgress(0);
      }
    });

    if (window.electronAPI) {
      window.electronAPI.onPlaySound((soundFile) => {
        handlePlay(soundFile);
      });

      window.electronAPI.onSoundsUpdated((newSounds) => {
        setSounds(newSounds);
      });
    }
  }, []);

  // --- Play ---
  const handlePlay = useCallback((filename) => {
    playSound(`./${filename}`);
    setActiveSound(filename);
    setProgress(0);
  }, []);

  // --- Stop ---
  const handleStop = useCallback(() => {
    stopSound();
    setActiveSound(null);
    setProgress(0);
  }, []);

  // --- Volume ---
  const handleVolumeChange = (e) => {
    const v = parseFloat(e.target.value);
    setVolumeState(v);
    setVolume(v);
  };

  // --- Search ---
  const handleSearch = (e) => {
    const query = e.target.value;
    setSearchQuery(query);
    setSearchError(null);

    clearTimeout(searchTimeout.current);
    if (!query.trim()) {
      setSearchResults([]);
      return;
    }
    searchTimeout.current = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await window.electronAPI.searchFreesound(query.trim());
        if (res.error) {
          setSearchError(res.error);
          setSearchResults([]);
        } else {
          setSearchResults(res.results || []);
        }
      } catch {
        setSearchError("Search failed — are you online?");
      }
      setSearching(false);
    }, 500);
  };

  // --- Download ---
  const handleDownload = async (result) => {
    const filename =
      result.name
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, "")
        .replace(/\s+/g, "-")
        .slice(0, 40) + ".mp3";

    setDownloading(result.id);
    try {
      await window.electronAPI.downloadSoundUrl(result.previewUrl, filename);
      const updated = await window.electronAPI.getSounds();
      setSounds(updated);
    } catch (err) {
      console.error("Download failed:", err);
    }
    setDownloading(null);
  };

  const prettyName = (filename) =>
    filename
      .replace(/\.(wav|mp3|ogg)$/i, "")
      .replace(/[-_]/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <div className="flex flex-col min-h-screen bg-[#1a1a2e]">
      {/* --- Header --- */}
      <header className="flex items-center justify-between px-6 py-4 bg-[#16213e] border-b border-[#0f3460]/50">
        <h1 className="text-2xl font-bold text-teal-400 tracking-wide">
          Aswat
        </h1>

        <div className="flex items-center gap-4">
          {/* Stop button — only visible when something is playing */}
          {activeSound && (
            <button
              onClick={handleStop}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium
                         bg-red-600/80 hover:bg-red-500 rounded-md transition-colors"
            >
              <span className="w-2.5 h-2.5 bg-white rounded-sm" />
              Stop
            </button>
          )}

          {/* VB-Cable status */}
          <div className="flex items-center gap-2 text-xs">
            <span
              className={`w-2 h-2 rounded-full ${
                vbCableFound === null
                  ? "bg-yellow-400"
                  : vbCableFound
                    ? "bg-green-400"
                    : "bg-red-400"
              }`}
            />
            <span className="text-gray-400">
              {vbCableFound === null
                ? "Checking..."
                : vbCableFound
                  ? "VB-Cable"
                  : "No VB-Cable"}
            </span>
          </div>

          {/* Volume */}
          <div className="flex items-center gap-2">
            <span className="text-gray-400 text-xs">VOL</span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={volume}
              onChange={handleVolumeChange}
              className="w-24 h-1 accent-teal-400"
            />
            <span className="text-gray-400 text-xs w-8">
              {Math.round(volume * 100)}%
            </span>
          </div>
        </div>
      </header>

      {/* --- Main content --- */}
      <main className="flex-1 p-6 overflow-y-auto">
        {/* Sound grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 mb-8">
          {sounds.map((filename, i) => {
            const isActive = activeSound === filename;

            return (
              <button
                key={filename}
                onClick={() =>
                  isActive ? handleStop() : handlePlay(filename)
                }
                className={`
                  relative flex flex-col items-center justify-center
                  px-4 pt-6 pb-3 rounded-xl border transition-all duration-150 overflow-hidden
                  ${
                    isActive
                      ? "bg-teal-500/20 border-teal-400 shadow-lg shadow-teal-500/25"
                      : "bg-[#16213e] border-[#0f3460]/50 hover:bg-[#1a2744] hover:border-teal-500/30"
                  }
                `}
              >
                {/* Hotkey badge */}
                {i < HOTKEY_LABELS.length && (
                  <span className="absolute top-2 right-2 text-[10px] font-mono bg-[#0f3460] text-teal-300 px-1.5 py-0.5 rounded">
                    {HOTKEY_LABELS[i]}
                  </span>
                )}

                {/* Sound icon */}
                <span className="text-2xl mb-2">
                  {isActive ? "🔊" : "🔈"}
                </span>

                {/* Sound name */}
                <span className="text-sm text-gray-200 text-center leading-tight mb-2">
                  {prettyName(filename)}
                </span>

                {/* Progress bar — only shows on the active button */}
                <div className="w-full h-1 bg-[#0f3460]/50 rounded-full overflow-hidden mt-auto">
                  {isActive ? (
                    <div
                      className="h-full bg-teal-400 rounded-full transition-[width] duration-75"
                      style={{ width: `${progress * 100}%` }}
                    />
                  ) : (
                    <div className="h-full w-0" />
                  )}
                </div>
              </button>
            );
          })}

          {sounds.length === 0 && (
            <div className="col-span-full text-center text-gray-500 py-12">
              Loading sounds...
            </div>
          )}
        </div>

        {/* --- Search --- */}
        <div className="border-t border-[#0f3460]/50 pt-6">
          <h2 className="text-sm font-semibold text-gray-400 mb-3 uppercase tracking-wider">
            Add sounds from Freesound
          </h2>
          <input
            type="text"
            value={searchQuery}
            onChange={handleSearch}
            placeholder="Search sounds (e.g. explosion, laugh track, ding)..."
            className="w-full px-4 py-3 rounded-lg bg-[#16213e] border border-[#0f3460]/50
                       text-gray-200 placeholder-gray-500 focus:outline-none focus:border-teal-500/50
                       transition-colors"
          />

          {searching && (
            <p className="text-xs text-gray-500 mt-2">Searching...</p>
          )}
          {searchError && (
            <p className="text-xs text-red-400 mt-2">{searchError}</p>
          )}

          {searchResults.length > 0 && (
            <div className="mt-3 space-y-2">
              {searchResults.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between px-4 py-3 bg-[#16213e] rounded-lg border border-[#0f3460]/30"
                >
                  <div>
                    <p className="text-sm text-gray-200">{r.name}</p>
                    <p className="text-xs text-gray-500">
                      {r.duration?.toFixed(1)}s
                    </p>
                  </div>
                  <button
                    onClick={() => handleDownload(r)}
                    disabled={downloading === r.id}
                    className="px-3 py-1.5 text-xs font-medium rounded-md bg-teal-600 hover:bg-teal-500
                               disabled:bg-gray-600 disabled:cursor-wait transition-colors text-white"
                  >
                    {downloading === r.id ? "Downloading..." : "Add"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default App;

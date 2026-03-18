import { useEffect, useState, useCallback, useRef } from "react";
import {
  initAudio,
  playSound,
  stopSound,
  findVBCableDevice,
  getOutputDevices,
  getInputDevices,
  switchMic,
  setVolume,
  getVolume,
  setMicEnabled,
  getMicEnabled,
  onProgress,
} from "./audioEngine";
import SoundButton from "./components/SoundButton";
import ContextMenu from "./components/ContextMenu";
import HotkeyModal from "./components/HotkeyModal";

function App() {
  // --- State ---
  const [sounds, setSounds] = useState([]);
  const [config, setConfig] = useState({
    hotkeys: {},
    categories: {},
    categoryList: ["Uncategorized"],
    volume: 1.0,
  });
  const [vbCableFound, setVbCableFound] = useState(null);
  const [micOn, setMicOn] = useState(getMicEnabled());
  const [activeSound, setActiveSound] = useState(null);
  const [progress, setProgress] = useState(0);
  const [volume, setVolumeState] = useState(getVolume());
  const [activeCategory, setActiveCategory] = useState("All");

  // Search
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [downloading, setDownloading] = useState(null);
  const [searchError, setSearchError] = useState(null);
  const searchTimeout = useRef(null);

  // Context menu
  const [ctxMenu, setCtxMenu] = useState(null);

  // Hotkey modal
  const [hotkeyModal, setHotkeyModal] = useState(null);

  // Drag-drop over grid
  const [dragOver, setDragOver] = useState(false);

  // Mic selector
  const [inputDevices, setInputDevices] = useState([]);
  const [selectedMic, setSelectedMic] = useState(null); // deviceId

  // New category input
  const [newCatName, setNewCatName] = useState("");
  const [showNewCat, setShowNewCat] = useState(false);

  // --- Init ---
  useEffect(() => {
    async function init() {
      // Load config first so we know the saved mic device
      let savedMicId = null;
      if (window.electronAPI) {
        const state = await window.electronAPI.getState();
        setSounds(state.sounds);
        setConfig(state.config);
        savedMicId = state.config.micDeviceId || null;
        setSelectedMic(savedMicId);
        if (state.config.volume !== undefined) {
          setVolumeState(state.config.volume);
          setVolume(state.config.volume);
        }
      }

      // Init audio graph with saved mic (or system default)
      await initAudio(savedMicId);
      await getOutputDevices();
      const vbId = await findVBCableDevice();
      setVbCableFound(!!vbId);

      // Enumerate input devices (mics) for the dropdown
      const inputs = await getInputDevices();
      setInputDevices(inputs);
    }
    init();

    onProgress((data) => {
      if (data) {
        setProgress(data.duration > 0 ? data.currentTime / data.duration : 0);
      } else {
        setActiveSound(null);
        setProgress(0);
      }
    });

    if (window.electronAPI) {
      window.electronAPI.onPlaySound((file) => handlePlay(file));
      window.electronAPI.onStopAll(() => handleStop());
      window.electronAPI.onStateUpdated((state) => {
        setSounds(state.sounds);
        setConfig(state.config);
      });
    }
  }, []);

  // --- Playback ---
  const handlePlay = useCallback((filename) => {
    playSound(`./${filename}`);
    setActiveSound(filename);
    setProgress(0);
  }, []);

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
    window.electronAPI?.updateConfig({ volume: v });
  };

  // --- Mic device switch ---
  const handleMicChange = async (e) => {
    const deviceId = e.target.value || null;
    setSelectedMic(deviceId);
    await switchMic(deviceId);
    window.electronAPI?.updateConfig({ micDeviceId: deviceId });
  };

  // --- Mic toggle ---
  const toggleMic = () => {
    const next = !micOn;
    setMicOn(next);
    setMicEnabled(next);
  };

  // --- Search ---
  const handleSearch = (e) => {
    const query = e.target.value;
    setSearchQuery(query);
    setSearchError(null);
    clearTimeout(searchTimeout.current);
    if (!query.trim()) { setSearchResults([]); return; }
    searchTimeout.current = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await window.electronAPI.searchFreesound(query.trim());
        if (res.error) { setSearchError(res.error); setSearchResults([]); }
        else setSearchResults(res.results || []);
      } catch { setSearchError("Search failed — are you online?"); }
      setSearching(false);
    }, 500);
  };

  const handleDownload = async (result) => {
    const filename = result.name
      .toLowerCase().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-").slice(0, 40) + ".mp3";
    setDownloading(result.id);
    try {
      await window.electronAPI.downloadSoundUrl(result.previewUrl, filename);
      const state = await window.electronAPI.getState();
      setSounds(state.sounds);
      setConfig(state.config);
    } catch (err) { console.error("Download failed:", err); }
    setDownloading(null);
  };

  // --- Drag & drop import ---
  const handleFileDrop = async (e) => {
    e.preventDefault();
    setDragOver(false);
    const files = Array.from(e.dataTransfer.files).filter((f) =>
      /\.(wav|mp3|ogg)$/i.test(f.name)
    );
    for (const file of files) {
      // file.path gives the absolute path on disk (Electron exposes this)
      await window.electronAPI.importSound(file.path, file.name.toLowerCase().replace(/\s+/g, "-"));
    }
  };

  const handleFilePickerClick = async () => {
    const result = await window.electronAPI.openFilePicker();
    for (const filePath of result.files) {
      const filename = filePath.split(/[/\\]/).pop().toLowerCase().replace(/\s+/g, "-");
      await window.electronAPI.importSound(filePath, filename);
    }
  };

  // --- Reorder via drag ---
  const handleReorder = (draggedFile, targetFile) => {
    const newOrder = [...sounds];
    const fromIdx = newOrder.indexOf(draggedFile);
    const toIdx = newOrder.indexOf(targetFile);
    if (fromIdx === -1 || toIdx === -1) return;
    newOrder.splice(fromIdx, 1);
    newOrder.splice(toIdx, 0, draggedFile);
    setSounds(newOrder);
    window.electronAPI.reorderSounds(newOrder);
  };

  // --- Delete ---
  const handleDelete = async (filename) => {
    if (!confirm(`Delete "${prettyName(filename)}"?`)) return;
    await window.electronAPI.deleteSound(filename);
  };

  // --- Hotkey ---
  const handleSetHotkey = async (filename, hotkey) => {
    await window.electronAPI.setHotkey(filename, hotkey);
    setHotkeyModal(null);
  };

  // --- Categories ---
  const handleAddCategory = async () => {
    if (!newCatName.trim()) return;
    await window.electronAPI.addCategory(newCatName.trim());
    setNewCatName("");
    setShowNewCat(false);
  };

  const handleDeleteCategory = async (name) => {
    if (!confirm(`Delete category "${name}"? Sounds will move to Uncategorized.`)) return;
    await window.electronAPI.deleteCategory(name);
    if (activeCategory === name) setActiveCategory("All");
  };

  // --- Helpers ---
  const prettyName = (filename) =>
    filename.replace(/\.(wav|mp3|ogg)$/i, "").replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

  const getHotkeyLabel = (filename) => {
    if (config.hotkeys[filename]) return config.hotkeys[filename];
    const defaultKeys = ["F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8"];
    const idx = sounds.indexOf(filename);
    return idx >= 0 && idx < defaultKeys.length ? defaultKeys[idx] : null;
  };

  const getSoundCategory = (filename) =>
    config.categories[filename] || "Uncategorized";

  // Filter sounds by active category
  const filteredSounds =
    activeCategory === "All"
      ? sounds
      : sounds.filter((f) => getSoundCategory(f) === activeCategory);

  const allCategories = ["Uncategorized", ...(config.categoryList || []).filter((c) => c !== "Uncategorized")];

  return (
    <div className="flex flex-col min-h-screen bg-[#1a1a2e]">
      {/* --- Header --- */}
      <header className="flex items-center justify-between px-5 py-3 bg-[#16213e] border-b border-[#0f3460]/50">
        <h1 className="text-xl font-bold text-teal-400 tracking-wide">Aswat</h1>

        <div className="flex items-center gap-3">
          {/* Panic / Stop button — always visible, red & obvious */}
          <button
            onClick={handleStop}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-md transition-colors ${
              activeSound
                ? "bg-red-600 hover:bg-red-500 text-white"
                : "bg-red-900/40 text-red-400/60 cursor-default"
            }`}
          >
            <span className="w-2.5 h-2.5 bg-current rounded-sm" />
            STOP
            <span className="text-[9px] font-mono opacity-60 ml-1">ESC</span>
          </button>

          {/* Mic toggle + device selector */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={toggleMic}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-l-md transition-colors ${
                micOn ? "bg-teal-600/30 text-teal-300" : "bg-gray-700/50 text-gray-500"
              }`}
            >
              🎤 {micOn ? "ON" : "OFF"}
            </button>
            <select
              value={selectedMic || ""}
              onChange={handleMicChange}
              className="px-2 py-1.5 text-xs bg-[#0f3460] text-gray-300 rounded-r-md
                         border-l border-[#1a1a2e] focus:outline-none focus:ring-1 focus:ring-teal-500
                         max-w-[140px] truncate cursor-pointer"
            >
              <option value="">Default Mic</option>
              {inputDevices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>

          {/* VB-Cable status */}
          <div className="flex items-center gap-1.5 text-xs">
            <span className={`w-2 h-2 rounded-full ${
              vbCableFound === null ? "bg-yellow-400" : vbCableFound ? "bg-green-400" : "bg-red-400"
            }`} />
            <span className="text-gray-400">
              {vbCableFound === null ? "..." : vbCableFound ? "VB-Cable" : "No VB-Cable"}
            </span>
          </div>

          {/* Volume */}
          <div className="flex items-center gap-2">
            <span className="text-gray-400 text-xs">VOL</span>
            <input type="range" min="0" max="1" step="0.05" value={volume}
              onChange={handleVolumeChange} className="w-20 h-1 accent-teal-400" />
            <span className="text-gray-400 text-xs w-7">{Math.round(volume * 100)}%</span>
          </div>
        </div>
      </header>

      {/* --- Category tabs --- */}
      <div className="flex items-center gap-1 px-5 py-2 bg-[#16213e]/50 border-b border-[#0f3460]/30 overflow-x-auto">
        {/* "All" tab */}
        <button
          onClick={() => setActiveCategory("All")}
          className={`px-3 py-1.5 text-xs rounded-md whitespace-nowrap transition-colors ${
            activeCategory === "All"
              ? "bg-teal-600/30 text-teal-300"
              : "text-gray-400 hover:text-gray-200 hover:bg-[#1a2744]"
          }`}
        >
          All ({sounds.length})
        </button>

        {allCategories.map((cat) => {
          const count = sounds.filter((f) => getSoundCategory(f) === cat).length;
          return (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              onContextMenu={(e) => {
                e.preventDefault();
                if (cat !== "Uncategorized") handleDeleteCategory(cat);
              }}
              className={`px-3 py-1.5 text-xs rounded-md whitespace-nowrap transition-colors ${
                activeCategory === cat
                  ? "bg-teal-600/30 text-teal-300"
                  : "text-gray-400 hover:text-gray-200 hover:bg-[#1a2744]"
              }`}
            >
              {cat} ({count})
            </button>
          );
        })}

        {/* Add category */}
        {showNewCat ? (
          <form onSubmit={(e) => { e.preventDefault(); handleAddCategory(); }} className="flex gap-1">
            <input
              autoFocus
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              onBlur={() => { if (!newCatName.trim()) setShowNewCat(false); }}
              placeholder="Name..."
              className="px-2 py-1 text-xs bg-[#1a1a2e] border border-[#0f3460] rounded text-gray-200 w-24 focus:outline-none focus:border-teal-500"
            />
            <button type="submit" className="text-xs text-teal-400 hover:text-teal-300">Add</button>
          </form>
        ) : (
          <button
            onClick={() => setShowNewCat(true)}
            className="px-2 py-1.5 text-xs text-gray-500 hover:text-teal-400 transition-colors"
          >
            + Category
          </button>
        )}
      </div>

      {/* --- Main content --- */}
      <main className="flex-1 p-5 overflow-y-auto">
        {/* Sound grid — also a drop zone for file imports */}
        <div
          onDragOver={(e) => {
            // Only show drop zone for external files, not internal grid reorder
            if (e.dataTransfer.types.includes("Files")) {
              e.preventDefault();
              setDragOver(true);
            }
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleFileDrop}
          className={`grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 mb-6 p-2 rounded-xl transition-colors ${
            dragOver ? "bg-teal-500/10 border-2 border-dashed border-teal-400/40" : "border-2 border-transparent"
          }`}
        >
          {filteredSounds.map((filename) => (
            <SoundButton
              key={filename}
              filename={filename}
              hotkeyLabel={getHotkeyLabel(filename)}
              isActive={activeSound === filename}
              progress={activeSound === filename ? progress : 0}
              prettyName={prettyName(filename)}
              onPlay={() => handlePlay(filename)}
              onStop={handleStop}
              onContextMenu={(x, y) =>
                setCtxMenu({ x, y, filename })
              }
              onDragStart={() => {}}
              onDragOver={() => {}}
              onDrop={(draggedFile) => handleReorder(draggedFile, filename)}
            />
          ))}

          {/* Add button */}
          <button
            onClick={handleFilePickerClick}
            className="flex flex-col items-center justify-center px-4 py-6 rounded-xl
                       border-2 border-dashed border-[#0f3460]/50 text-gray-500
                       hover:border-teal-500/30 hover:text-teal-400 transition-colors"
          >
            <span className="text-2xl mb-1">+</span>
            <span className="text-xs">Import File</span>
          </button>

          {sounds.length === 0 && (
            <div className="col-span-full text-center text-gray-500 py-12">
              Loading sounds...
            </div>
          )}
        </div>

        {/* Drop hint */}
        {dragOver && (
          <div className="text-center text-teal-400 text-sm mb-4 animate-pulse">
            Drop audio files here to import
          </div>
        )}

        {/* --- Freesound search --- */}
        <div className="border-t border-[#0f3460]/50 pt-5">
          <h2 className="text-xs font-semibold text-gray-500 mb-2 uppercase tracking-wider">
            Search Freesound
          </h2>
          <input
            type="text"
            value={searchQuery}
            onChange={handleSearch}
            placeholder="Search (e.g. explosion, laugh track, ding)..."
            className="w-full px-4 py-2.5 rounded-lg bg-[#16213e] border border-[#0f3460]/50
                       text-gray-200 placeholder-gray-500 text-sm focus:outline-none focus:border-teal-500/50"
          />

          {searching && <p className="text-xs text-gray-500 mt-2">Searching...</p>}
          {searchError && <p className="text-xs text-red-400 mt-2">{searchError}</p>}

          {searchResults.length > 0 && (
            <div className="mt-2 space-y-1.5">
              {searchResults.map((r) => (
                <div key={r.id}
                  className="flex items-center justify-between px-3 py-2 bg-[#16213e] rounded-lg border border-[#0f3460]/30">
                  <div>
                    <p className="text-sm text-gray-200">{r.name}</p>
                    <p className="text-xs text-gray-500">{r.duration?.toFixed(1)}s</p>
                  </div>
                  <button
                    onClick={() => handleDownload(r)}
                    disabled={downloading === r.id}
                    className="px-3 py-1.5 text-xs font-medium rounded-md bg-teal-600 hover:bg-teal-500
                               disabled:bg-gray-600 disabled:cursor-wait transition-colors text-white"
                  >
                    {downloading === r.id ? "..." : "Add"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>

      {/* --- Context menu --- */}
      {ctxMenu && (
        <ContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          filename={ctxMenu.filename}
          categories={allCategories}
          currentCategory={getSoundCategory(ctxMenu.filename)}
          onSetHotkey={() => setHotkeyModal(ctxMenu.filename)}
          onSetCategory={(cat) => window.electronAPI.setCategory(ctxMenu.filename, cat)}
          onDelete={() => handleDelete(ctxMenu.filename)}
          onClose={() => setCtxMenu(null)}
        />
      )}

      {/* --- Hotkey capture modal --- */}
      {hotkeyModal && (
        <HotkeyModal
          soundName={prettyName(hotkeyModal)}
          onCapture={(hotkey) => handleSetHotkey(hotkeyModal, hotkey)}
          onClose={() => setHotkeyModal(null)}
        />
      )}
    </div>
  );
}

export default App;

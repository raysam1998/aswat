// SOUND BUTTON — a single tile in the sound grid.
// Supports: click to play, right-click for context menu,
// drag to reorder, hotkey badge, progress bar, active glow.

export default function SoundButton({
  filename,
  hotkeyLabel,
  isActive,
  progress,
  prettyName,
  onPlay,
  onStop,
  onContextMenu,
  onDragStart,
  onDragOver,
  onDrop,
}) {
  return (
    <button
      draggable
      onClick={() => (isActive ? onStop() : onPlay())}
      onContextMenu={(e) => {
        e.preventDefault();
        onContextMenu(e.clientX, e.clientY);
      }}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", filename);
        e.dataTransfer.effectAllowed = "move";
        onDragStart?.();
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        onDragOver?.();
      }}
      onDrop={(e) => {
        e.preventDefault();
        const draggedFile = e.dataTransfer.getData("text/plain");
        if (draggedFile && draggedFile !== filename) {
          onDrop?.(draggedFile);
        }
      }}
      className={`
        relative flex flex-col items-center justify-center
        px-4 pt-6 pb-3 rounded-xl border transition-all duration-150 overflow-hidden
        select-none cursor-pointer
        ${
          isActive
            ? "bg-teal-500/20 border-teal-400 shadow-lg shadow-teal-500/25"
            : "bg-[#16213e] border-[#0f3460]/50 hover:bg-[#1a2744] hover:border-teal-500/30"
        }
      `}
    >
      {/* Hotkey badge */}
      {hotkeyLabel && (
        <span className="absolute top-2 right-2 text-[10px] font-mono bg-[#0f3460] text-teal-300 px-1.5 py-0.5 rounded">
          {hotkeyLabel}
        </span>
      )}

      {/* Sound icon */}
      <span className="text-2xl mb-2 pointer-events-none">
        {isActive ? "🔊" : "🔈"}
      </span>

      {/* Sound name */}
      <span className="text-sm text-gray-200 text-center leading-tight mb-2 pointer-events-none">
        {prettyName}
      </span>

      {/* Progress bar */}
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
}

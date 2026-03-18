// CONTEXT MENU — appears on right-click of a sound button.
// Options: Set Hotkey, Move to Category, Delete.

export default function ContextMenu({
  x,
  y,
  filename,
  categories,
  currentCategory,
  onSetHotkey,
  onSetCategory,
  onDelete,
  onClose,
}) {
  // Position the menu near the cursor, but keep it on-screen
  const style = {
    position: "fixed",
    top: Math.min(y, window.innerHeight - 250),
    left: Math.min(x, window.innerWidth - 200),
  };

  return (
    <>
      {/* Invisible backdrop to close menu on click-away */}
      <div className="fixed inset-0 z-40" onClick={onClose} />

      <div
        style={style}
        className="z-50 w-48 bg-[#16213e] border border-[#0f3460] rounded-lg shadow-xl overflow-hidden"
      >
        {/* Set Hotkey */}
        <button
          onClick={() => { onSetHotkey(); onClose(); }}
          className="w-full text-left px-4 py-2.5 text-sm text-gray-200 hover:bg-teal-600/30 transition-colors"
        >
          Set Hotkey
        </button>

        {/* Category submenu */}
        <div className="border-t border-[#0f3460]/50">
          <p className="px-4 py-1.5 text-[10px] text-gray-500 uppercase tracking-wider">
            Move to
          </p>
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => { onSetCategory(cat); onClose(); }}
              className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                cat === currentCategory
                  ? "text-teal-400 bg-teal-600/10"
                  : "text-gray-300 hover:bg-teal-600/20"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Delete */}
        <div className="border-t border-[#0f3460]/50">
          <button
            onClick={() => { onDelete(); onClose(); }}
            className="w-full text-left px-4 py-2.5 text-sm text-red-400 hover:bg-red-600/20 transition-colors"
          >
            Delete Sound
          </button>
        </div>
      </div>
    </>
  );
}

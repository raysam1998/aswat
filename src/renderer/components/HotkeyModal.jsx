import { useEffect, useCallback } from "react";

// HOTKEY CAPTURE MODAL
// When the user right-clicks a sound → "Set Hotkey", this modal appears.
// It listens for any keypress and captures it as the new hotkey binding.
// Supports modifier combos like Ctrl+1, Alt+F1, Shift+A, etc.

export default function HotkeyModal({ soundName, onCapture, onClose }) {
  const handleKeyDown = useCallback(
    (e) => {
      e.preventDefault();
      e.stopPropagation();

      // Ignore lone modifier keys (user is building a combo)
      if (["Control", "Shift", "Alt", "Meta"].includes(e.key)) return;

      // Build the Electron accelerator string (e.g. "Ctrl+Shift+F1")
      const parts = [];
      if (e.ctrlKey) parts.push("Ctrl");
      if (e.altKey) parts.push("Alt");
      if (e.shiftKey) parts.push("Shift");

      // Normalize the key name to Electron's accelerator format
      let key = e.key;
      if (key === " ") key = "Space";
      else if (key.length === 1) key = key.toUpperCase();
      else if (key === "Escape") {
        // Escape closes the modal without binding
        onClose();
        return;
      }

      parts.push(key);
      onCapture(parts.join("+"));
    },
    [onCapture, onClose]
  );

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
      <div className="bg-[#16213e] border border-[#0f3460] rounded-xl p-6 w-80 text-center">
        <h3 className="text-lg font-semibold text-teal-400 mb-2">
          Set Hotkey
        </h3>
        <p className="text-sm text-gray-400 mb-4">
          for <span className="text-gray-200 font-medium">{soundName}</span>
        </p>
        <div className="py-6 bg-[#1a1a2e] rounded-lg border border-[#0f3460]/50 mb-4">
          <p className="text-gray-300 text-sm animate-pulse">
            Press any key or combo...
          </p>
        </div>
        <div className="flex justify-center gap-3">
          <button
            onClick={() => onCapture(null)}
            className="px-4 py-2 text-xs bg-gray-700 hover:bg-gray-600 rounded-md transition-colors"
          >
            Clear Hotkey
          </button>
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs bg-[#0f3460] hover:bg-[#0f3460]/70 rounded-md transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

import { useEffect } from "react";

// Closes a dialog with the Escape key, wherever the focus is.
export function useEscape(onEscape) {
  useEffect(() => {
    const handleKey = (e) => e.key === "Escape" && onEscape();
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onEscape]);
}

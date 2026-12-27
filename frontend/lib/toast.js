// Short messages at the bottom of the screen, in place of browser alert boxes.
let toasts = [];
let nextId = 1;
const listeners = new Set();
const NONE = [];

function update(next) {
  toasts = next;
  listeners.forEach((listener) => listener());
}

export function dismissToast(id) {
  update(toasts.filter((toast) => toast.id !== id));
}

export function showToast(message, kind = "success") {
  const id = nextId++;
  update([...toasts.slice(-2), { id, message, kind }]);
  setTimeout(() => dismissToast(id), kind === "error" ? 7000 : 4000);
}

export const showError = (message) => showToast(message, "error");

export function subscribeToToasts(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const getToasts = () => toasts;
export const getNoToasts = () => NONE;

// Addresses of the backend, shared by every page.
export const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
).replace(/\/+$/, "");

// WebSocket address. Follows API_BASE (http -> ws, https -> wss) unless set.
export const WS_BASE = (
  process.env.NEXT_PUBLIC_WS_URL || API_BASE.replace(/^http/, "ws")
).replace(/\/+$/, "");

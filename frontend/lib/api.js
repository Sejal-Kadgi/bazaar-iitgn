import { API_BASE } from "@/lib/config";

const TOKEN_KEY = "authToken";
const SESSION_EVENT = "bazaar-session";
const SUSPENDED = "This account has been suspended"; // the backend's message

export function getToken() {
  if (typeof window === "undefined") return "";
  return localStorage.getItem(TOKEN_KEY) || "";
}

export function saveSession({ token, user }) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem("userEmail", user.email);
  localStorage.setItem("userRole", user.role);
  window.dispatchEvent(new Event(SESSION_EVENT));
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem("userEmail");
  localStorage.removeItem("userRole");
  window.dispatchEvent(new Event(SESSION_EVENT));
}

// Lets components react when someone logs in or out, in this tab or another.
export function subscribeToSession(callback) {
  window.addEventListener(SESSION_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(SESSION_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

// Calls the backend as the signed-in user and returns the normal fetch response.
export async function apiFetch(path, options = {}) {
  const token = getToken();
  const headers = { ...options.headers };
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });

  // The login expired or was replaced, so ask the person to log in again.
  if (response.status === 401 && token && token === getToken()) {
    clearSession();
    window.location.href = "/login";
  }

  // The account was suspended while signed in, so say why and sign out.
  if (response.status === 403 && token) {
    const data = await response.clone().json().catch(() => null);
    if (data?.detail === SUSPENDED && token === getToken()) {
      clearSession();
      alert(`${SUSPENDED}. Please contact an admin if you think this is a mistake.`);
      window.location.href = "/login";
    }
  }
  return response;
}

// Turns a backend error into one readable sentence.
export function errorMessage(data, fallback) {
  if (typeof data?.detail === "string") return data.detail;
  if (Array.isArray(data?.detail) && data.detail[0]?.msg) {
    const { loc = [], msg } = data.detail[0];
    return `${loc[loc.length - 1] ?? "Input"}: ${msg}`;
  }
  return fallback;
}

// Sign-ins saved by older versions have an email but no token. Remove them.
if (typeof window !== "undefined" && !getToken()) {
  localStorage.removeItem("userEmail");
  localStorage.removeItem("userRole");
}

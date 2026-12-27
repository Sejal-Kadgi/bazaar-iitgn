import { useEffect, useSyncExternalStore } from "react";
import { apiFetch, getToken } from "@/lib/api";

// One shared count for every menu, so the numbers are loaded only once.
const NOTHING = { alerts: 0, messages: 0 };
const EVERY_MINUTE = 60 * 1000;
let counts = NOTHING;
let lastLoad = 0;
const listeners = new Set();

function publish(next) {
  if (next.alerts === counts.alerts && next.messages === counts.messages) return;
  counts = next;
  listeners.forEach((listener) => listener());
}

async function load(path) {
  try {
    const res = await apiFetch(`${path}${encodeURIComponent(localStorage.getItem("userEmail"))}`);
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

export async function refreshUnread() {
  if (!getToken() || !localStorage.getItem("userEmail")) return publish(NOTHING);
  lastLoad = Date.now();
  const [alerts, chats] = await Promise.all([load("/notifications/"), load("/chat/user/")]);
  publish({
    alerts: alerts ? alerts.filter((alert) => !alert.read).length : counts.alerts,
    messages: chats
      ? chats.conversations.reduce((sum, chat) => sum + chat.unread, 0)
      : counts.messages,
  });
}

const refreshIfOld = () => {
  if (document.visibilityState === "visible" && Date.now() - lastLoad > EVERY_MINUTE / 2) {
    refreshUnread();
  }
};

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useUnread() {
  return useSyncExternalStore(subscribe, () => counts, () => NOTHING);
}

// Call once per page: checks now, every minute, and when the person comes back to the tab.
export function useUnreadUpdates(page) {
  useEffect(() => {
    refreshIfOld();
  }, [page]);

  useEffect(() => {
    const timer = setInterval(refreshIfOld, EVERY_MINUTE);
    document.addEventListener("visibilitychange", refreshIfOld);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfOld);
    };
  }, []);
}

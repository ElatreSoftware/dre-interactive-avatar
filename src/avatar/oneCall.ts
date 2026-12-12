/**
 * One call at a time across the visitor's tabs of the same site.
 *
 * Every tab's widget frame comes from this app and sits under the same top-level site, so they share localStorage.
 * A live call writes a heartbeat there; a frame asked to start a call while another frame's heartbeat is fresh says
 * so instead (InteractiveAvatar, notices.busy). A tab that closes or crashes stops beating and frees the line within
 * STALE_MS. Where storage is blocked the check lets the call through: it is a courtesy, not a control (the server's
 * per-key limit is that).
 */
const KEY = "dre-live-call";
const BEAT_MS = 4_000;
const STALE_MS = 12_000;

const tabId = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;

function read(): { id: string; at: number } | null {
  try {
    const raw = localStorage.getItem(KEY);
    const value = raw ? JSON.parse(raw) : null;
    return value && typeof value.id === "string" && typeof value.at === "number" ? value : null;
  } catch {
    return null;
  }
}

/** True when another tab of this site has a call going now. */
export function isCallLiveElsewhere(now: number = Date.now()): boolean {
  const live = read();
  return Boolean(live && live.id !== tabId && now - live.at < STALE_MS);
}

/** Marks this tab's call as live until the returned function is called (the call ended or the frame went away). */
export function holdCallLine(): () => void {
  const beat = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ id: tabId, at: Date.now() }));
    } catch {
      /* storage blocked: nothing to share */
    }
  };
  const release = () => {
    clearInterval(timer);
    window.removeEventListener("pagehide", release);
    try {
      if (read()?.id === tabId) localStorage.removeItem(KEY);
    } catch {
      /* storage blocked */
    }
  };
  beat();
  const timer = setInterval(beat, BEAT_MS);
  window.addEventListener("pagehide", release);
  return release;
}

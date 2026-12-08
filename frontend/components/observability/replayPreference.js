export const REPLAY_PREFERENCE_KEY = "peersupport:journey-replay-v2";
export const REPLAY_PREFERENCE_EVENT = "peersupport:replay-preference-changed";
const legacyKey = "peersupport:public-replay";

export function replayBlockedByBrowser() {
  return navigator.globalPrivacyControl === true || navigator.doNotTrack === "1";
}

export function readReplayChoice() {
  try {
    const choice = localStorage.getItem(REPLAY_PREFERENCE_KEY);
    return choice === "allowed" || choice === "off" ? choice : null;
  } catch {
    return null;
  }
}

export function readReplayPermission(mode) {
  try {
    if (replayBlockedByBrowser()) return false;
    const choice = readReplayChoice();
    if (choice) return choice === "allowed";
    return mode === "public" && localStorage.getItem(legacyKey) === "allowed";
  } catch {
    return false;
  }
}

export function shouldAskForReplay() {
  try {
    // Keep the prompt out of the way when storage is unavailable or replay is blocked.
    localStorage.getItem(REPLAY_PREFERENCE_KEY);
    return !replayBlockedByBrowser() && !readReplayChoice() && localStorage.getItem(legacyKey) !== "off";
  } catch {
    return false;
  }
}

export function setReplayPermission(allowed) {
  try {
    localStorage.setItem(REPLAY_PREFERENCE_KEY, allowed ? "allowed" : "off");
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(REPLAY_PREFERENCE_EVENT));
  return true;
}

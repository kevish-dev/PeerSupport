export const REPLAY_PREFERENCE_KEY = "peersupport:public-replay";
export const REPLAY_PREFERENCE_EVENT = "peersupport:public-replay-changed";

export function replayBlockedByBrowser() {
  return navigator.globalPrivacyControl === true || navigator.doNotTrack === "1";
}

export function readReplayPermission() {
  try {
    return !replayBlockedByBrowser() && localStorage.getItem(REPLAY_PREFERENCE_KEY) === "allowed";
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

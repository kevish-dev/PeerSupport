export const REPLAY_PREFERENCE_KEY = "peersupport:journey-replay-v3";
export const REPLAY_PREFERENCE_EVENT = "peersupport:replay-preference-changed";
const previousKey = "peersupport:journey-replay-v2";
const legacyKey = "peersupport:public-replay";

export function replayBlockedByBrowser() {
  return navigator.globalPrivacyControl === true || navigator.doNotTrack === "1";
}

export function readReplayChoice() {
  try {
    const choice = localStorage.getItem(REPLAY_PREFERENCE_KEY);
    if (choice === "allowed" || choice === "off") return choice;
    const previousChoice = localStorage.getItem(previousKey) ?? localStorage.getItem(legacyKey);
    return previousChoice === "off" ? "off" : null;
  } catch {
    return null;
  }
}

export function readReplayPermission() {
  return !replayBlockedByBrowser() && readReplayChoice() === "allowed";
}

export function shouldAskForReplay() {
  try {
    // Keep the prompt out of the way when storage is unavailable or replay is blocked.
    localStorage.getItem(REPLAY_PREFERENCE_KEY);
    return !replayBlockedByBrowser() && !readReplayChoice();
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

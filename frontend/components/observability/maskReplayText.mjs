export function maskReplayText(text, element) {
  if (element?.closest("[data-replay-public-copy]")
    && !element.closest("[data-replay-private], .ph-mask, form, input, textarea, select, [contenteditable]")) {
    return text;
  }
  return text.replace(/\S/g, "*");
}

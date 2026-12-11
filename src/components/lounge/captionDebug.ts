// Ported unchanged in behaviour from dre-web-app VideoAvatarWidget/captionDebug.ts.
/**
 * Timing trace for the subtitles, off unless switched on in the browser:
 *
 *   localStorage.setItem('avatarCaptionDebug', '1')
 *
 * Every line carries milliseconds since the page loaded, so a trace can be
 * laid against the audio afterwards.
 */
export function isCaptionDebugOn(): boolean {
  try {
    return (
      typeof window !== "undefined" && window.localStorage.getItem("avatarCaptionDebug") === "1"
    );
  } catch {
    return false;
  }
}

export function captionDebug(event: string, detail: Record<string, unknown> = {}): void {
  if (!isCaptionDebugOn()) return;
  // Opt-in trace (see above), off for every visitor who has not switched it on.
  // eslint-disable-next-line no-console
  console.info(`[cap] ${JSON.stringify({ t: Math.round(performance.now()), event, ...detail })}`);
}

/** Sub-pixel rounding differs between text and box measurements: under this, the text fits. */
export const MARQUEE_FIT_TOLERANCE_PX = 1;
const MARQUEE_GAP_PX = 24;

/**
 * Distance a song title must travel to loop once, or 0 when it fits on its line.
 * `availableWidth` is the room the line offers, never the width of a box sized to the text itself.
 */
export function marqueeDistance(textWidth: number, availableWidth: number): number {
  if (!(textWidth > 0) || !(availableWidth > 0)) return 0;
  return textWidth - availableWidth > MARQUEE_FIT_TOLERANCE_PX ? Math.ceil(textWidth) + MARQUEE_GAP_PX : 0;
}

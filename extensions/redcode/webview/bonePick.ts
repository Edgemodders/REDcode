// Which joints a click in the animation view can take, with a second person there. No DOM and no three.js: the view
// (animViewer.ts) measures, and scripts/unit.mjs checks the choice.

/**
 * How far from the camera the other person of a pair starts to cover this clip's joints: 0, the click is on them;
 * Infinity, they cover nothing. theirs is how far off their skin is under the pointer, null when it is not there or not
 * drawn; drawn, whether this clip's own body is, and skin how far off it is.
 */
export function coveredFrom(theirs: number | null, drawn: boolean, skin: number | null): number {
  if (theirs === null) return Infinity;
  if (drawn) return skin !== null && skin <= theirs ? Infinity : 0;
  // Only this clip's joints to click on: those in front of the other person can be.
  return theirs;
}

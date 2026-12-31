// What the pages that draw the game's interface files share with their hosts. No imports of Node.

/** Red, green, blue and alpha, as the screen shows them; more than 1 glows. */
export type Rgba = [number, number, number, number];

export interface InkPart {
  /** Which picture of `textures`, and where in it: pixels. */
  texture: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** The nine-slice borders, when the atlas has them. */
  slice?: { left: number; top: number; right: number; bottom: number };
}

export const partKey = (atlas: string, part: string): string => `${atlas}|${part}`;
export const fontFile = (weight: string): string => `${weight.toLowerCase()}.ttf`;

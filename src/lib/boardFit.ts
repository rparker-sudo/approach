/**
 * 2.4.3 board fit (coachTools243): size the rack-rotation rings and the station cards so every rack is on screen at once,
 * using both the width and the height of the board body. Nothing pages or clips; very large rooms get smaller cards.
 */

export const RING_GAP = 16;
/** Ring card padding (each side) and the fixed part of its chrome (padding + gaps). */
export const RING_PAD = 12;

/** Ring text scale: everything inside a ring card scales with the ring, not with the window. */
export const ringScale = (size: number) => (n: number) => Math.max(10, Math.min(n * 1.25, (n * size) / 420));

/** Height of a ring card's chrome (title above the ring, the position list below it, padding and gaps) at a ring size. */
export function ringChrome(size: number): number {
  const s = ringScale(size);
  return RING_PAD * 2 + 16 + s(32) * 1.3 + s(20) * 1.35 * 2;
}

/** The largest ring size (square) at which `n` ring cards fit in w × h. Returns the size and the column count. */
export function fitRings(n: number, w: number, h: number): { size: number; cols: number } {
  if (n <= 0 || w <= 0 || h <= 0) return { size: 320, cols: Math.max(1, n) };
  let best = { size: 0, cols: 1 };
  for (let c = 1; c <= n; c++) {
    const rows = Math.ceil(n / c);
    const cellW = (w - RING_GAP * (c - 1)) / c;
    const cellH = (h - RING_GAP * (rows - 1)) / rows;
    let size = Math.floor(cellW - RING_PAD * 2 - 2);
    // Shrink until the card (ring + chrome) fits the cell height.
    while (size > 40 && size + ringChrome(size) > cellH) size -= 4;
    if (size > best.size) best = { size, cols: c };
  }
  return { size: Math.max(40, Math.min(best.size, 640)), cols: best.cols };
}

export const CARD_GAP = 16;
const CARD_PAD = 12;
const TILE_GAP = 8;

/**
 * Station cards: one card per station, each holding the tiles of the rack there (2 tiles per row). Picks the column count
 * that gives the biggest tiles while all cards fit. `header` is a card's title + subtitle height.
 */
export function fitStations(n: number, maxTiles: number, w: number, h: number, header = 72): { cardW: number; cardH: number; tileW: number; tileH: number } {
  const fallback = { cardW: 320, cardH: 300, tileW: 140, tileH: 120 };
  if (n <= 0 || w <= 0 || h <= 0) return fallback;
  const tileRows = Math.max(1, Math.ceil(maxTiles / 2));
  let best: typeof fallback & { score: number } = { ...fallback, score: -1 };
  for (let c = 1; c <= n; c++) {
    const rows = Math.ceil(n / c);
    const cardW = Math.floor((w - CARD_GAP * (c - 1)) / c);
    const cardH = Math.floor((h - CARD_GAP * (rows - 1)) / rows);
    const tileW = Math.floor((cardW - CARD_PAD * 2 - TILE_GAP) / 2);
    const tileH = Math.floor((cardH - CARD_PAD * 2 - header - TILE_GAP * tileRows) / tileRows);
    if (tileW <= 0 || tileH <= 0) continue;
    // Tiles read best around 1.6 : 1; score by the usable tile size at that shape.
    const score = Math.min(tileW, tileH * 1.6);
    if (score > best.score) best = { cardW, cardH, tileW, tileH: Math.min(tileH, Math.floor(tileW * 0.9)), score };
  }
  const { score, ...out } = best;
  return score < 0 ? fallback : out;
}

/** Smallest tile the live view will draw before it falls back to paging (BoardTile text stays readable down to this). */
export const MIN_TILE = { w: 120, h: 80 };
const SECTION_HEADER = 44;
const SECTION_GAP = 20;
const TILE_GAP_LIVE = 12;

/**
 * Live view arranged by rack: every rack is a cell in a grid of `cols` cells per row; inside a cell the rack's tiles wrap
 * in `inner` columns. Picks the layout with the biggest tiles at which every rack fits. `null` when even the smallest
 * tile doesn't fit (the caller pages, as in 2.4.2).
 */
export function fitRackGrid(counts: number[], w: number, h: number): { cols: number; cellW: number; cellH: number; inner: number; tileW: number; tileH: number } | null {
  const R = counts.length;
  if (!R || w <= 0 || h <= 0) return null;
  const maxN = Math.max(1, ...counts);
  let best: { cols: number; cellW: number; cellH: number; inner: number; tileW: number; tileH: number; score: number } | null = null;
  for (let c = 1; c <= R; c++) {
    const rows = Math.ceil(R / c);
    const cellW = Math.floor((w - SECTION_GAP * (c - 1)) / c);
    const cellH = Math.floor((h - SECTION_GAP * (rows - 1)) / rows);
    for (let k = 1; k <= maxN; k++) {
      const tileRows = Math.ceil(maxN / k);
      const tileW = Math.floor((cellW - TILE_GAP_LIVE * (k - 1)) / k);
      const tileH = Math.min(Math.floor((cellH - SECTION_HEADER - TILE_GAP_LIVE * (tileRows - 1)) / tileRows), Math.floor(tileW * 0.8));
      if (tileW < MIN_TILE.w || tileH < MIN_TILE.h) continue;
      const score = Math.min(tileW, tileH * 1.25);
      if (!best || score > best.score) best = { cols: c, cellW, cellH, inner: k, tileW, tileH, score };
    }
  }
  if (!best) return null;
  const { score: _score, ...out } = best;
  return out;
}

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

/** Below this, a tile switches to its compact one-line form (name and status): a full tile needs about 120 px for its lines, progress bar and status pill. The board never pages by rack. */
export const COMPACT_BELOW = { w: 160, h: 120 };
/** Rack cell title (≤ 26 px text, one line) plus the 8 px gap under it; the board renders with these same numbers. */
export const SECTION_HEADER = 44;
export const SECTION_GAP = 16;
export const TILE_GAP_LIVE = 10;

export type RackGrid = { cols: number; cellW: number; cellH: number; inner: number; tileW: number; tileH: number; compact: boolean };

/**
 * Live view arranged by rack: every rack is a cell in a grid of `cols` cells per row; inside a cell the rack's tiles wrap
 * in `inner` columns. Picks the layout with the biggest tiles at which every rack fits; tiles shrink (and go compact)
 * as needed, so every rack always shows at once. `null` only when there's nothing to lay out yet.
 */
export function fitRackGrid(counts: number[], w: number, h: number): RackGrid | null {
  const R = counts.length;
  if (!R || w <= 0 || h <= 0) return null;
  const maxN = Math.max(1, ...counts);
  let best: (RackGrid & { score: number }) | null = null;
  for (let c = 1; c <= R; c++) {
    const rows = Math.ceil(R / c);
    const cellW = Math.floor((w - SECTION_GAP * (c - 1)) / c);
    const cellH = Math.floor((h - SECTION_GAP * (rows - 1)) / rows);
    if (cellW <= 0 || cellH <= SECTION_HEADER) continue;
    for (let k = 1; k <= maxN; k++) {
      const tileRows = Math.ceil(maxN / k);
      const tileW = Math.floor((cellW - TILE_GAP_LIVE * (k - 1)) / k);
      const tileH = Math.min(Math.floor((cellH - SECTION_HEADER - TILE_GAP_LIVE * (tileRows - 1)) / tileRows), Math.floor(tileW * 0.8));
      if (tileW < 40 || tileH < 18) continue;
      // Readable size: the tile's short side at a 1.25 : 1 shape; compact tiles need width more than height.
      const compact = tileW < COMPACT_BELOW.w || tileH < COMPACT_BELOW.h;
      const score = compact ? Math.min(tileW / 4, tileH) : Math.min(tileW, tileH * 1.25);
      const rank = (compact ? 0 : 10000) + score;
      if (!best || rank > best.score) best = { cols: c, cellW, cellH, inner: k, tileW, tileH, compact, score: rank };
    }
  }
  if (!best) {
    // Extreme: a strip per rack, one name per line.
    const cellW = Math.floor((w - SECTION_GAP * (R - 1)) / R);
    const tileH = Math.max(14, Math.floor((h - SECTION_HEADER - (maxN - 1) * 2) / maxN));
    return { cols: R, cellW, cellH: h, inner: 1, tileW: cellW, tileH, compact: true };
  }
  const { score: _score, ...out } = best;
  return out;
}

/** One grid (not by rack): the largest tiles at which everyone fits; compact when small. Never pages. */
export function fitAll(n: number, w: number, h: number, gap = 12): { w: number; h: number; compact: boolean } {
  if (!n || w <= 0 || h <= 0) return { w: 280, h: 170, compact: false };
  let best = { w: 0, h: 0, compact: true, rank: -1 };
  for (let c = 1; c <= n; c++) {
    const rows = Math.ceil(n / c);
    const tw = Math.floor((w - gap * (c - 1)) / c);
    const th = Math.min(Math.floor((h - gap * (rows - 1)) / rows), Math.floor(tw * 0.8));
    if (tw < 40 || th < 14) continue;
    const compact = tw < COMPACT_BELOW.w || th < COMPACT_BELOW.h;
    const rank = (compact ? 0 : 10000) + (compact ? Math.min(tw / 4, th) : Math.min(tw, th * 1.25));
    if (rank > best.rank) best = { w: tw, h: th, compact, rank };
  }
  return { w: best.w || w, h: best.h || 14, compact: best.compact };
}

/**
 * Adapted from the Rstack Code DraftHeroBackdrop (dithered landscape).
 * Copyright (c) 2026 T3 Tools Inc.
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
 * THE SOFTWARE.
 */

export const CELL_PX = 6;
export const DOT_PX = 2;
export const FRAME_MS = 100;

const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
] as const;

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function noise(x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const t = f * f * (3 - 2 * f);
  return hash(i) * (1 - t) + hash(i + 1) * t;
}

function ridge(x: number): number {
  return (
    noise(x) * 0.55 + noise(x * 2.7 + 40) * 0.3 + noise(x * 7.3 + 90) * 0.15
  );
}

function dither(density: number, col: number, row: number): boolean {
  return density * 16 > (BAYER[row & 3]?.[col & 3] ?? 0) + 0.5;
}

type DotVisitor = (
  x: number,
  y: number,
  alpha: number,
  accent: boolean,
) => void;

/** Emits deterministic dots without allocating a frame buffer. The center stays
 * clear in desktop mode; mobile uses the entire, separate footer band. */
export function visitLandscapeDots(
  width: number,
  height: number,
  seconds: number,
  protectedHalfWidth: number,
  visit: DotVisitor,
) {
  if (width <= 0 || height <= 0) return;
  const cols = Math.ceil(width / CELL_PX);
  const rows = Math.ceil(height / CELL_PX);
  const desktop = protectedHalfWidth > 0;
  const gutter = (x: number) =>
    desktop
      ? Math.max(
          0,
          Math.min(1, (Math.abs(x - width / 2) - protectedHalfWidth) / 46),
        )
      : 1;

  for (let col = 0; col < cols; col += 1) {
    const x = col * CELL_PX;
    const fade = gutter(x);
    if (fade === 0) continue;
    const u = cols === 1 ? 0.5 : col / (cols - 1);
    const edge = Math.abs(u * 2 - 1) ** 1.6;
    const wave =
      (0.022 * Math.sin(col / 16 - seconds * 0.9) +
        0.014 * Math.sin(col / 6.5 + seconds * 1.3)) *
      (0.5 + edge);
    const heightInRows =
      rows *
      (0.05 +
        0.1 * ridge(col / 34 + seconds * 0.04) +
        edge * (0.1 + 0.36 * ridge(col / 21 + 7 - seconds * 0.03)) +
        wave +
        0.035 * hash(col * 1.7 + 11));
    const h = Math.min(
      rows,
      Math.max(1, heightInRows * (desktop ? 1.28 : 1.3)),
    );
    const top = Math.max(0, Math.floor(rows - h));
    const columnAlpha = 0.4 + 0.6 * hash(col * 3.1 + 5);

    for (let row = top; row < rows; row += 1) {
      const depth = Math.max(0, (row - (rows - h)) / h);
      const density = Math.min(1, 0.2 + depth * 6) * (1 - 0.6 * depth);
      if (!dither(density, col, row)) continue;
      const accent = depth < 0.25 && hash(col * 91.7 + row * 13.3) > 0.93;
      visit(
        x,
        row * CELL_PX,
        fade * (accent ? 0.67 : columnAlpha * (1 - 0.6 * depth) * 0.38),
        accent,
      );
    }
  }

  // A small drifting cloud in the left gutter only when there is ample space.
  if (!desktop || cols <= 190) return;
  const cloudCols = Math.min(
    35,
    Math.max(0, Math.floor((width / 2 - protectedHalfWidth) / CELL_PX) - 8),
  );
  const cloudRow = Math.floor(rows * 0.43 + 1.5 * Math.sin(seconds * 0.25));
  const cloudStart = 6;
  for (let c = 0; c < cloudCols; c += 1) {
    const span = Math.sin((c / cloudCols) * Math.PI);
    const thickness = Math.round(
      span * (2 + 5 * noise(c / 5 + 300 + seconds * 0.2)),
    );
    for (let r = -thickness; r <= 1; r += 1) {
      const row = cloudRow + r;
      if (row < 0 || row >= rows) continue;
      const density =
        r === 1 ? 0.9 * span : 0.5 * span * (1 + r / (thickness + 1));
      const x = (cloudStart + c) * CELL_PX;
      const fade = gutter(x);
      if (fade > 0 && dither(density, c + 2, row + 1))
        visit(x, row * CELL_PX, 0.19 * fade, false);
    }
  }
}

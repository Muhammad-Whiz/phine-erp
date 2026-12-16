// Fix brand logo: flood-fill the near-white background from the image
// borders → transparent, preserving white content INSIDE the shield
// (e.g. the "INAHS" band) because it is not border-connected.
// Produces logo.png (transparent) + logo-dark.png (white ring variant for
// very dark surfaces is unnecessary — gold shield reads fine on dark HUD).
import sharp from "sharp";
import fs from "fs";

const SRC = "public/brand/logo.png";
const OUT = "public/brand/logo.png";

const img = sharp(SRC);
const { width: W, height: H } = await img.metadata();
const raw = await img.ensureAlpha().raw().toBuffer();
const CH = 4;

const idx = (x: number, y: number) => (y * W + x) * CH;

// near-white detection with a tolerance band (logo bg is white with a
// faint greenish cast from JPEG-ish compression)
const isBg = (p: number) => {
  const r = raw[p], g = raw[p + 1], b = raw[p + 2], a = raw[p + 3];
  if (a === 0) return true;
  return r > 228 && g > 228 && b > 228;
};

// BFS flood fill from every border pixel
const visited = new Uint8Array(W * H);
const queue: number[] = [];
const push = (x: number, y: number) => {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const cell = y * W + x;
  if (visited[cell]) return;
  visited[cell] = 1;
  const p = idx(x, y);
  if (isBg(p)) queue.push(cell);
};
for (let x = 0; x < W; x++) { push(x, 0); push(x, H - 1); }
for (let y = 0; y < H; y++) { push(0, y); push(W - 1, y); }

let cleared = 0;
while (queue.length) {
  const cell = queue.pop()!;
  const x = cell % W, y = (cell - x) / W;
  raw[idx(x, y) + 3] = 0;
  cleared++;
  push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1);
}

// soften edges: any opaque pixel adjacent to a cleared pixel gets partial alpha
const alphaCopy = Buffer.from(raw);
for (let y = 1; y < H - 1; y++) {
  for (let x = 1; x < W - 1; x++) {
    const p = idx(x, y);
    if (alphaCopy[p + 3] === 0) continue;
    let transparentNeighbors = 0;
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]]) {
      if (alphaCopy[idx(x + dx, y + dy) + 3] === 0) transparentNeighbors++;
    }
    if (transparentNeighbors >= 5) raw[p + 3] = 120;
  }
}

await sharp(raw, { raw: { width: W, height: H, channels: 4 } })
  .png({ compressionLevel: 9 })
  .toFile(OUT + ".tmp");

fs.renameSync(OUT + ".tmp", OUT);
console.log(`done: ${W}x${H}, cleared ${cleared} bg px (${((cleared / (W * H)) * 100).toFixed(1)}%)`);

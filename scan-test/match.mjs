// The scanner's own arithmetic, with no camera, models or network: checked under Node (tests/test_scan.mjs).

export const SURE = .82;   // a name at this score needs no second look
export const CARD_W = 488, CARD_H = 680;
// Only the card from this row down is compared (PARTS), with room above for the shifts and the blurs.
export const FROM = 320, ROWS = CARD_H - FROM;

// A square of the frame around (cx, cy), `side` wide, as a `size` px RGBA square, edges repeated.
export function windowOf(img, cx, cy, side, size) {
  const { data, width: W, height: H } = img, out = new Uint8Array(size * size * 4), k = side / size;
  for (let j = 0; j < size; j++) {
    const sy = Math.min(H - 1, Math.max(0, (j - size / 2) * k + cy)), y0 = Math.floor(sy), y1 = Math.min(H - 1, y0 + 1), fy = sy - y0;
    for (let i = 0; i < size; i++) {
      const sx = Math.min(W - 1, Math.max(0, (i - size / 2) * k + cx)), x0 = Math.floor(sx), x1 = Math.min(W - 1, x0 + 1), fx = sx - x0;
      const a = (y0 * W + x0) * 4, b = (y0 * W + x1) * 4, c = (y1 * W + x0) * 4, d = (y1 * W + x1) * 4, o = (j * size + i) * 4;
      for (let n = 0; n < 3; n++) out[o + n] = (data[a + n] * (1 - fx) + data[b + n] * fx) * (1 - fy) + (data[c + n] * (1 - fx) + data[d + n] * fx) * fy + .5;
      out[o + 3] = 255;
    }
  }
  return out;
}

// The eight numbers that take the corners of a w × h picture (top left first, clockwise) to `quad`.
export function homography(w, h, quad) {
  const from = [[0, 0], [w, 0], [w, h], [0, h]], M = [];
  from.forEach(([x, y], i) => {
    const [u, v] = quad[i];
    M.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  });
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    if (Math.abs(M[c][c]) < 1e-9) return null;
    for (let r = 0; r < 8; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k < 9; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((row, i) => row[8] / row[i]);
}

// The card flattened to w × h, gray. `quad` is in the picture's own pixels.
export function flatten(img, quad, w = CARD_W, h = CARD_H) {
  const m = homography(w, h, quad);
  if (!m) return null;
  const { data, width: W, height: H } = img, out = new Float32Array(w * h);
  const g = (x, y) => { const o = (y * W + x) * 4; return data[o] * .299 + data[o + 1] * .587 + data[o + 2] * .114; };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = i + .5, y = j + .5, d = m[6] * x + m[7] * y + 1;
    const sx = Math.min(W - 1, Math.max(0, (m[0] * x + m[1] * y + m[2]) / d - .5)), sy = Math.min(H - 1, Math.max(0, (m[3] * x + m[4] * y + m[5]) / d - .5));
    const x0 = Math.floor(sx), y0 = Math.floor(sy), x1 = Math.min(W - 1, x0 + 1), y1 = Math.min(H - 1, y0 + 1), fx = sx - x0, fy = sy - y0;
    out[j * w + i] = (g(x0, y0) * (1 - fx) + g(x1, y0) * fx) * (1 - fy) + (g(x0, y1) * (1 - fx) + g(x1, y1) * fx) * fy;
  }
  return out;
}

export function grayOf(img) {
  const { data } = img, out = new Float32Array(data.length / 4);
  for (let i = 0; i < out.length; i++) out[i] = data[i * 4] * .299 + data[i * 4 + 1] * .587 + data[i * 4 + 2] * .114;
  return out;
}

export function blur(src, w, h, sigma) {
  const r = Math.ceil(sigma * 3), k = new Float32Array(2 * r + 1);
  let s = 0;
  for (let i = -r; i <= r; i++) s += k[i + r] = Math.exp(-i * i / (2 * sigma * sigma));
  for (let i = 0; i < k.length; i++) k[i] /= s;
  const a = new Float32Array(src.length), b = new Float32Array(src.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = 0;
    for (let i = -r; i <= r; i++) v += k[i + r] * src[y * w + Math.min(w - 1, Math.max(0, x + i))];
    a[y * w + x] = v;
  }
  for (let y = 0; y < h; y++) for (let i = -r; i <= r; i++) {
    const row = Math.min(h - 1, Math.max(0, y + i)) * w, f = k[i + r];
    for (let x = 0; x < w; x++) b[y * w + x] += f * a[row + x];
  }
  return b;
}

// A wide blur at the cost of a narrow one: three running averages in a row are as good as a Gaussian of `sigma`.
export function wideBlur(src, w, h, sigma) {
  const r = Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2), k = 1 / (2 * r + 1), sum = new Float64Array(w);
  let a = Float32Array.from(src), b = new Float32Array(src.length);
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) {
      const o = y * w, first = a[o], last = a[o + w - 1];
      let t = first * (r + 1);
      for (let x = 0; x < r; x++) t += a[o + x];
      for (let x = 0; x < w; x++) { t += (x + r < w ? a[o + x + r] : last) - (x > r ? a[o + x - r - 1] : first); b[o + x] = t * k; }
    }
    for (let x = 0; x < w; x++) sum[x] = b[x] * (r + 1);
    for (let y = 0; y < r; y++) for (let x = 0; x < w; x++) sum[x] += b[y * w + x];
    for (let y = 0; y < h; y++) {
      const into = Math.min(h - 1, y + r) * w, out = Math.max(0, y - r - 1) * w, o = y * w;
      for (let x = 0; x < w; x++) { sum[x] += b[into + x] - b[out + x]; a[o + x] = sum[x] * k; }
    }
  }
  return a;
}

// What is printed, without the light across it: the picture less a wide blur of itself.
export function detail(gray, w = CARD_W, h = ROWS) {
  const wide = wideBlur(gray, w, h, 12), out = new Float32Array(gray.length);
  for (let i = 0; i < out.length; i++) out[i] = gray[i] - wide[i];
  return out;
}

// The parts of a card that differ between printings of one picture, and how much each counts.
export const PARTS = [
  { name: "symbol", box: [.80, .54, .96, .62], weight: 2 },
  { name: "bottom", box: [.03, .90, .97, .985], weight: 1 },
  { name: "type", box: [.05, .55, .95, .62], weight: 1 },
  { name: "text", box: [.06, .62, .94, .90], weight: 1 },
];

// `step` 2 looks at a quarter of the pixels, which is enough to find where a part sits.
function alike(a, b, w, x0, y0, x1, y1, dx, dy, step) {
  let n = 0, sa = 0, sb = 0, aa = 0, bb = 0, ab = 0;
  for (let y = y0; y < y1; y += step) {
    const p = (y + dy) * w + dx, q = y * w;
    for (let x = x0; x < x1; x += step) { const u = a[p + x], v = b[q + x]; sa += u; sb += v; aa += u * u; bb += v * v; ab += u * v; n++; }
  }
  const d = (aa - sa * sa / n) * (bb - sb * sb / n);
  return d > 1e-6 ? (ab - sa * sb / n) / Math.sqrt(d) : 0;
}

// How alike each part of two cards' details is, 0 to 1, each allowed to sit up to 10 pixels off (the corners are never exact).
// Both are the card from row FROM down.
export function likeness(seen, printing) {
  const w = CARD_W, h = ROWS;
  return PARTS.map(({ box }) => {
    const x0 = Math.floor(box[0] * w), y0 = Math.floor(box[1] * CARD_H) - FROM, x1 = Math.floor(box[2] * w), y1 = Math.floor(box[3] * CARD_H) - FROM;
    let best = -1, bx = 0, by = 0;
    const at = (dx, dy, step) => {
      if (Math.abs(dx) > 10 || Math.abs(dy) > 10 || x0 + dx < 0 || y0 + dy < 0 || x1 + dx > w || y1 + dy > h) return;
      const s = alike(seen, printing, w, x0, y0, x1, y1, dx, dy, step);
      if (s > best) { best = s; bx = dx; by = dy; }
    };
    for (let dy = -10; dy <= 10; dy += 2) for (let dx = -10; dx <= 10; dx += 2) at(dx, dy, 2);
    const cx = bx, cy = by;
    best = -1;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) at(cx + dx, cy + dy, 1);
    return best;
  });
}
// One number for each printing, from its parts. A part that looks like no printing's (a thumb over it, glare) fades out.
export function rate(rows) {
  const weights = PARTS.map(({ weight }, i) => weight * Math.min(1, Math.max(.02, (Math.max(...rows.map(r => r[i])) - .4) / .2)));
  const all = weights.reduce((a, b) => a + b, 0);
  return rows.map(r => r.reduce((t, v, i) => t + v * weights[i], 0) / all);
}

// The same picture as if lit evenly in white: each color over its own surroundings. It gives the models a second look
// at a foil's rainbow or a hard shadow.
export function evenLight(img) {
  const { data, width: W, height: H } = img, w = Math.ceil(W / 8), h = Math.ceil(H / 8), out = new Uint8Array(data.length).fill(255);
  for (let c = 0; c < 3; c++) {
    const sum = new Float32Array(w * h), n = new Float32Array(w * h);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y >> 3) * w + (x >> 3); sum[o] += data[(y * W + x) * 4 + c]; n[o]++; }
    for (let i = 0; i < sum.length; i++) sum[i] /= n[i];
    const wide = blur(sum, w, h, 5);
    for (let y = 0; y < H; y++) {
      const sy = Math.min(h - 1, Math.max(0, (y + .5) / 8 - .5)), y0 = Math.floor(sy), a = y0 * w, b = Math.min(h - 1, y0 + 1) * w, fy = sy - y0;
      for (let x = 0; x < W; x++) {
        const sx = Math.min(w - 1, Math.max(0, (x + .5) / 8 - .5)), x0 = Math.floor(sx), x1 = Math.min(w - 1, x0 + 1), fx = sx - x0, o = (y * W + x) * 4 + c;
        const light = (wide[a + x0] * (1 - fx) + wide[a + x1] * fx) * (1 - fy) + (wide[b + x0] * (1 - fx) + wide[b + x1] * fx) * fy;
        out[o] = Math.min(255, data[o] / (light + 12) * 110);
      }
    }
  }
  return out;
}

// How sharp the bottom line is: the variance of its second differences.
export function sharpness(gray, w = CARD_W, h = CARD_H) {
  let n = 0, s = 0, ss = 0;
  for (let y = Math.floor(h * .92); y < h * .98; y++) for (let x = Math.floor(w * .05); x < w * .6; x++) {
    const i = y * w + x, v = 4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - w] - gray[i + w];
    n++; s += v; ss += v * v;
  }
  return ss / n - (s / n) ** 2;
}

import * as ort from "./ort.mjs";
import { windowOf, flatten, grayOf, blur, detail, likeness, rate, evenLight, sharpness, SURE, CARD_W, CARD_H, FROM, ROWS } from "./match.mjs";

const VERSION = "?v=1", MOST = 60;   // most printings compared for one card
let find, embed, search, mask, index, ids;
const printings = new Map();         // a printing's picture, ready to compare
let sums = 0;                        // milliseconds spent on the arithmetic of one comparison, apart from the pictures
const post = m => self.postMessage(m);
const wait = p => p.catch(e => { throw new Error(e && e.message || String(e)); });

async function file(name, tell) {
  const res = await fetch("files/" + name + VERSION);
  if (!res.ok) throw new Error(name + " answered " + res.status);
  if (!res.body) { const b = new Uint8Array(await res.arrayBuffer()); tell(b.length); return b; }
  const parts = [], r = res.body.getReader();
  let n = 0;
  for (;;) { const { done, value } = await r.read(); if (done) break; parts.push(value); n += value.length; tell(value.length); }
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

async function load() {
  let got = 0;
  const tell = n => { got += n; post({ type: "loading", got }); };
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmBinary = (await file("ort-wasm-simd-threaded.wasm", tell)).buffer;
  const session = async name => ort.InferenceSession.create(await file(name, tell), { executionProviders: ["wasm"] });
  find = await session("detector.onnx");
  embed = await session("embed.onnx");
  search = await session("search.onnx");
  index = JSON.parse(new TextDecoder().decode(await file("index.json", tell)));
  ids = await file("ids.bin", tell);
  mask = new ort.Tensor("float32", Float32Array.from(index.arts, a => a ? 1 : 0), [index.arts.length]);
  ort.env.wasm.wasmBinary = undefined;
  post({ type: "ready" });
}

function idOf(p) {
  const h = [...ids.subarray(p * 16, p * 16 + 16)].map(b => b.toString(16).padStart(2, "0")).join("");
  return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join("-");
}
function printing(p) {
  const [s, number, back] = index.prints[p], [code, set, year] = index.sets[s], id = idOf(p);
  return { p, id, code, set, year, number, picture: `https://cards.scryfall.io/normal/${back ? "back" : "front"}/${id[0]}/${id[1]}/${id}.jpg` };
}

// Where the card is (two looks, the second closer), and which art it shows.
async function look(img) {
  const t0 = performance.now();
  let cx = img.width / 2, cy = img.height / 2, side = 640, quad = null, vote = 0;
  for (let pass = 0; pass < 2; pass++) {
    const k = side / 256, out = await find.run({ window: new ort.Tensor("uint8", windowOf(img, cx, cy, side, 256), [256, 256, 4]) });
    vote = Math.hypot(out.up.data[0], out.up.data[1]) / 4;
    if (vote < .25) return { quad: null, vote, find: performance.now() - t0 };
    const q = out.quad.data, c = out.centre.data;
    quad = [0, 1, 2, 3].map(i => [(q[i * 2] - 128) * k + cx, (q[i * 2 + 1] - 128) * k + cy]);
    const short = out.short.data[0] * k;
    cx = (c[0] - 128) * k + cx; cy = (c[1] - 128) * k + cy;
    side = Math.max(short * 1.3968 / .6, 64);
  }
  const t1 = performance.now();
  if (vote < .5) return { quad: null, vote, find: t1 - t0 };
  const q = new ort.Tensor("float32", Float32Array.from(quad.flat()), [4, 2]);
  const names = async pixels => {
    const e = await embed.run({ scene: new ort.Tensor("uint8", pixels, [img.height, img.width, 4]), quad: q }), s = await search.run({ embeddings: e.embeddings, mask });
    return [...s.indices.data].map((a, i) => ({ art: Number(a), score: s.scores.data[i] })).filter(f => f.score > -1 && index.arts[f.art])
      .map(f => ({ ...f, name: index.arts[f.art][0], printings: index.arts[f.art][2] }));
  };
  let found = await names(new Uint8Array(img.data.buffer));
  if (!(found[0]?.score >= SURE)) {
    const again = await names(evenLight(img));
    if ((again[0]?.score ?? 0) > (found[0]?.score ?? 0) + .05) found = again;   // by less, real photos did better with the first look
  }
  return { quad, vote, found, find: t1 - t0, name: performance.now() - t1 };
}

async function pictured(pr) {
  if (printings.has(pr.p)) return printings.get(pr.p);
  const res = await fetch(pr.picture);
  if (!res.ok) throw new Error("picture " + res.status);
  const bmp = await createImageBitmap(await res.blob()), g = new OffscreenCanvas(CARD_W, ROWS).getContext("2d", { willReadFrequently: true });
  g.drawImage(bmp, 0, -FROM, CARD_W, CARD_H); bmp.close();
  const t = performance.now(), d = detail(blur(grayOf(g.getImageData(0, 0, CARD_W, ROWS)), CARD_W, ROWS, 1));
  sums += performance.now() - t;
  if (printings.size > 60) printings.delete(printings.keys().next().value);
  printings.set(pr.p, d);
  return d;
}

// Which printing: the card as seen beside each printing's own picture.
async function compare(img, quad, art) {
  const t0 = performance.now(), [, first, count] = index.arts[art], all = Array.from({ length: count }, (_, i) => printing(first + i));
  const gray = flatten(img, quad), sharp = gray ? sharpness(gray) : 0;
  if (!gray || count === 1) return { list: all, sharp, missed: 0, more: 0, sums: 0, ms: performance.now() - t0 };
  const seen = detail(gray.subarray(FROM * CARD_W)), few = all.slice(0, MOST);
  let missed = 0, next = 0;
  sums = 0;
  const one = async () => { while (next < few.length) { const pr = few[next++]; try { const d = await pictured(pr), t = performance.now(); pr.parts = likeness(seen, d); sums += performance.now() - t; } catch { missed++; } } };
  await Promise.all([one(), one(), one(), one(), one(), one()]);
  const rated = few.filter(pr => pr.parts), likes = rate(rated.map(pr => pr.parts));
  rated.forEach((pr, i) => { pr.like = likes[i]; });
  few.sort((a, b) => (b.like ?? -1) - (a.like ?? -1));
  return { list: few, sharp, missed, more: count - few.length, sums, ms: performance.now() - t0 };
}

self.onmessage = async ({ data: m }) => {
  try {
    if (m.type === "load") await wait(load());
    if (m.type === "look") post({ type: "looked", n: m.n, ...await look(m.img) });
    if (m.type === "compare") post({ type: "compared", n: m.n, ...await compare(m.img, m.quad, m.art) });
  } catch (e) { post({ type: "failed", during: m.type, n: m.n, message: String(e && e.message || e) }); }
};

// The scanner's test page: the camera, what it saw, and a tally to send back. Everything is in memory and goes with
// the page; only the recognition files are kept (sw.js). The seeing is worker.mjs, the arithmetic match.mjs.
import { homography, SURE } from "./match.mjs";

const $ = id => document.getElementById(id);
const TOTAL = 51072791;                       // the files worker.mjs downloads, in bytes (tests/test_scan.mjs checks it)
const LIKELY = .62, LEAD = .01, SEEN = .4;   // two looks that agree, a printing ahead of the next, and one worth believing
const video = $("video"), full = document.createElement("canvas"), small = document.createElement("canvas");
let worker, ready, stream = null, n = 0, waiting = null, mode = "idle";   // idle, looking, comparing, asking
let last = null, since = 0, gone = 2, done = null, card = null;
const log = [], looks = [];

const show = (id, on) => { $(id).hidden = !on; };
function problem(text) { $("problem").textContent = text || ""; show("problem", !!text); }
const seconds = ms => (ms / 1000).toFixed(1) + " s";
const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };

// This page's own worker has to be the one answering before the big files are asked for (sw.js says why).
async function ownFiles() {
  if (!("serviceWorker" in navigator)) return;
  const mine = () => navigator.serviceWorker.controller?.scriptURL === new URL("sw.js", location.href).href;
  try {
    await navigator.serviceWorker.register("sw.js");
    const until = performance.now() + 5000;
    while (!mine() && performance.now() < until) await new Promise(r => setTimeout(r, 50));
  } catch { /* the page works without it: the files are downloaded again next time */ }
}

function load() {
  return ready ||= (async () => {
    show("loading", true);
    await ownFiles();
    worker = new Worker("worker.mjs", { type: "module" });
    await new Promise((ok, no) => {
      worker.onerror = e => no(new Error(e.message || "The recognition files didn't start."));
      worker.onmessage = ({ data: m }) => {
        if (m.type === "loading") {
          $("bar").value = m.got / TOTAL;
          $("loading-text").textContent = m.got < TOTAL ? `Downloading: ${Math.round(m.got / 1e6)} of ${Math.round(TOTAL / 1e6)} MB` : "Getting ready";
        }
        if (m.type === "ready") ok();
        if (m.type === "failed") no(new Error(m.message));
      };
      worker.postMessage({ type: "load" });
    });
    worker.onerror = e => failed(e.message);
    worker.onmessage = ({ data: m }) => {
      if (m.type === "failed") return failed(m.message);
      if (waiting && m.n === waiting.n) { const w = waiting; waiting = null; w.ok(m); }
    };
    show("loading", false);
  })().catch(e => { ready = null; worker?.terminate(); show("loading", false); throw e; });
}
function failed(message) { const w = waiting; waiting = null; w?.no(new Error(message || "It stopped working.")); }
function ask(message, give = []) {
  return new Promise((ok, no) => { waiting = { n: ++n, ok, no }; worker.postMessage({ ...message, n }, give); });
}

function draw(canvas, source, w, h) {
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  g.imageSmoothingQuality = "high";
  g.drawImage(source, 0, 0, w, h);
  return g;
}
// One look at `source`: kept in full for the comparison, and at 640 pixels across for the models.
async function look(source, w, h) {
  draw(full, source, w, h);
  const k = 640 / Math.min(w, h), sw = Math.round(w * k), sh = Math.round(h * k);
  const img = draw(small, full, sw, sh).getImageData(0, 0, sw, sh);
  const seen = await ask({ type: "look", img }, [img.data.buffer]);
  seen.k = k;
  return seen;
}

async function start() {
  $("go").disabled = true; problem("");
  try {
    // Asked for first: a phone only allows it straight after a tap.
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser has no camera here. Use a photo instead.");
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
    } catch (e) {
      throw new Error(e.name === "NotAllowedError" ? "The camera isn't allowed. Allow it for this site in your browser's settings, then start again." : "The camera didn't start: " + e.message);
    }
    stream.getVideoTracks()[0].addEventListener("ended", () => stop("The camera stopped. Start it again to go on."));
    video.srcObject = stream;
    show("camera", true);
    await video.play();
    await load();
    show("start", false);
    resume();
  } catch (e) { stop(e.message); }
  $("go").disabled = false;
}
function stop(why) {
  stream?.getTracks().forEach(t => t.stop());
  stream = null; video.srcObject = null;
  if (mode === "looking") mode = "idle";
  show("camera", false); show("start", true); $("status").textContent = "";
  problem(why);
}

function resume() {
  show("result", false); card = null; last = null; since = 0; gone = 0;
  if (!stream) { mode = "idle"; return; }
  show("camera", true);
  mode = "looking"; video.play().catch(() => {});
  $("status").textContent = done ? "Next card" : "Hold a card flat in view, filling most of the picture";
  requestAnimationFrame(frame);
}

let busy = false;
async function frame() {
  if (busy || mode !== "looking" || !stream) return;
  if (document.hidden || !video.videoWidth) return void setTimeout(frame, 200);
  busy = true;
  try {
    const seen = await look(video, video.videoWidth, video.videoHeight);
    looks.push(seen.find + (seen.name || 0));
    if (mode === "looking") { outline(seen); await consider(seen); }
  } catch (e) { stop("It stopped: " + e.message); }
  busy = false;
  if (mode === "looking") requestAnimationFrame(frame);
}

async function consider(seen) {
  const top = seen.found?.[0];
  if (!seen.quad || !top) { last = null; since = 0; if (++gone >= 2) done = null; return; }
  gone = 0;
  since ||= performance.now() - seen.find - seen.name;
  if (top.art === done) { $("status").textContent = "Next card"; return; }   // the one just answered, still in view
  const agree = last === top.name;
  last = top.name;
  if (top.score < LIKELY) { $("status").textContent = "Looking. Move closer or hold still"; return; }
  if (top.score < SURE && !agree) return;
  await settle(seen, performance.now() - since);
}

// The card is named: compare its printings, on the same frame it was named from.
async function settle(seen, took) {
  mode = "comparing";
  const top = seen.found[0], quad = seen.quad.map(p => p.map(v => v / seen.k)), w = full.width, h = full.height;
  const img = full.getContext("2d").getImageData(0, 0, w, h);
  card = { name: top.name, art: top.art, score: top.score, took, find: seen.find, naming: seen.name, w, h, wide: Math.hypot(quad[1][0] - quad[0][0], quad[1][1] - quad[0][1]), others: seen.found.slice(1, 3) };
  bottomLine(quad);
  named(top.printings);
  Object.assign(card, await ask({ type: "compare", img, quad, art: top.art }, [img.data.buffer]));
  mode = "asking";
  answer();
}

// The card's bottom strip at twice the comparison's size, drawn in thin slices so a tilted card comes out straight.
function bottomLine(quad) {
  const c = $("line"), g = c.getContext("2d", { willReadFrequently: true }), W = c.width, H = c.height, src = full.getContext("2d").getImageData(0, 0, full.width, full.height);
  const m = homography(W, W * 1.3934, quad), top = W * 1.3934 - H, out = g.createImageData(W, H);
  if (!m) return;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const y = j + top, d = m[6] * i + m[7] * y + 1, x0 = Math.round((m[0] * i + m[1] * y + m[2]) / d), y0 = Math.round((m[3] * i + m[4] * y + m[5]) / d);
    if (x0 < 0 || y0 < 0 || x0 >= src.width || y0 >= src.height) continue;
    const a = (y0 * src.width + x0) * 4, o = (j * W + i) * 4;
    out.data[o] = src.data[a]; out.data[o + 1] = src.data[a + 1]; out.data[o + 2] = src.data[a + 2]; out.data[o + 3] = 255;
  }
  g.putImageData(out, 0, 0);
}

function outline(seen) {
  const c = $("outline"), box = c.getBoundingClientRect(), r = devicePixelRatio || 1;
  c.width = box.width * r; c.height = box.height * r;
  if (!seen.quad) return;
  const g = c.getContext("2d"), k = Math.max(c.width / full.width, c.height / full.height), dx = (c.width - full.width * k) / 2, dy = (c.height - full.height * k) / 2;
  g.beginPath();
  for (const [x, y] of seen.quad) g.lineTo(x / seen.k * k + dx, y / seen.k * k + dy);
  g.closePath();
  g.lineWidth = 3 * r; g.lineJoin = "round"; g.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue("--viewer-accent");
  g.stroke();
}

function printingRow(p, i, sure) {
  const li = document.createElement("li"), b = document.createElement("button"), pic = new Image(74, 103), words = document.createElement("span");
  b.type = "button"; b.className = "printing" + (sure && !i ? " best" : ""); b.dataset.i = i;
  pic.alt = ""; pic.loading = "lazy"; pic.src = p.picture;
  const line = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; e.textContent = text; words.append(e); };
  line("b", "", p.set);
  line("span", "num", `${p.code} ${p.number} · ${p.year}`);
  const like = p.like == null ? "" : `${Math.round(p.like * 100)}% alike`;
  line("span", "how", card.list.length === 1 ? "The only printing with this picture" : sure && !i ? `Best match, ${like}` : like || "Its picture didn't load");
  b.append(pic, words); li.append(b);
  return li;
}
// The name first, while its printings are compared.
function named(count) {
  if (stream) video.pause();
  $("name").textContent = card.name;
  $("took").textContent = `Named in ${seconds(card.took)}`;
  $("ask").textContent = count > 1 ? `Comparing ${count} printings` : "";
  $("printings").replaceChildren(); show("more", false); choices(false); problem("");
  show("camera", false); show("result", true); $("status").textContent = "";
  $("name").focus({ preventScroll: true }); $("result").scrollIntoView({ block: "start" });
}
function choices(on) { for (const id of ["none", "wrong", "skip"]) $(id).disabled = !on; }
function answer() {
  const l = card.list, lead = l.length > 1 ? (l[0].like ?? 0) - (l[1].like ?? 0) : 1, sure = l.length === 1 || l[0].like >= SEEN && lead >= LEAD;
  card.lead = lead; card.sure = sure;
  $("took").textContent = `Named in ${seconds(card.took)}` + (l.length > 1 ? `, printings compared in ${seconds(card.ms)}` : "");
  $("ask").textContent = l.length === 1 ? "Is this the printing you're holding? Tap it if so." : (sure ? "" : "Too close to call. ") + "Which printing are you holding? Tap it." + (card.more ? ` Only the newest ${l.length} of ${l.length + card.more} were compared.` : "");
  const list = $("printings");
  list.replaceChildren(...l.slice(0, 5).map((p, i) => printingRow(p, i, sure)));
  show("more", l.length > 5);
  $("more").textContent = `Show the other ${l.length - 5}`;
  $("more").onclick = () => { list.append(...l.slice(5).map((p, i) => printingRow(p, i + 5, sure))); show("more", false); };
  problem(card.missed ? `${card.missed} of the printings' pictures didn't load, so they weren't compared.` : "");
  choices(true);
}

function record(outcome, i = null) {
  if (mode !== "asking" || !card) return;
  const p = i == null ? null : card.list[i];
  if (outcome !== "skipped") log.push({ ...card, list: null, outcome, place: i == null ? null : i + 1, of: card.list.length + card.more, picked: p && `${p.code} ${p.number}`, guess: `${card.list[0].code} ${card.list[0].number}` });
  done = card.art;
  tally(); resume();
  if (stream) scrollTo({ top: 0 });
}
const WORDS = { printing: r => r.place === 1 ? (r.of === 1 ? "right, the only printing" : r.sure ? "right printing" : "right printing, too close to call") : `printing was number ${r.place} on the list`, none: () => "printing not listed", wrong: () => "wrong card" };
function tally() {
  show("tally", log.length > 0); show("text", false);
  const named = log.filter(r => r.outcome !== "wrong").length, first = log.filter(r => r.place === 1).length;
  $("counts").textContent = `${log.length} scanned, ${named} named right, ${first} with the right printing first`;
  $("log").replaceChildren(...log.map(r => { const li = document.createElement("li"); li.textContent = `${r.name}: ${WORDS[r.outcome](r)}`; return li; }));
}
function report() {
  const head = [`Scanner test 3: ${$("counts").textContent}`, `Camera ${log.at(-1).w}x${log.at(-1).h}, one look ${Math.round(median(looks))} ms (median of ${looks.length})`, navigator.userAgent];
  return [...head, ...log.map((r, i) => `${i + 1}. ${r.name} | ${WORDS[r.outcome](r)} | picked ${r.picked || "-"}, guessed ${r.guess}, of ${r.of} | sure ${r.score.toFixed(2)}, lead ${r.lead.toFixed(3)} | named ${seconds(r.took)}, compared ${seconds(r.ms)} (${seconds(r.sums)} without the pictures) | card ${Math.round(r.wide)} px wide, sharpness ${Math.round(r.sharp)}` + (r.missed ? ` | ${r.missed} pictures missing` : "") + (r.outcome === "wrong" ? ` | next: ${r.others.map(o => o.name).join(", ")}` : ""))].join("\n");
}

$("go").addEventListener("click", start);
$("photo").addEventListener("change", async e => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f || busy) return;
  busy = true; problem(""); $("go").disabled = true;
  try {
    await load();
    $("status").textContent = "Looking at the photo";
    let bmp;
    try { bmp = await createImageBitmap(f); } catch { throw new Error("That file isn't a picture this browser can open."); }
    const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height)), t = performance.now();
    const seen = await look(bmp, Math.round(bmp.width * k), Math.round(bmp.height * k));
    bmp.close();
    looks.push(seen.find + (seen.name || 0));
    if (!seen.quad || !seen.found.length || seen.found[0].score < LIKELY) { show("result", false); throw new Error("No card found in that photo. Try one with the whole card in it, near the middle."); }
    await settle(seen, performance.now() - t);
  } catch (err) { if (mode !== "asking") mode = "idle"; $("status").textContent = ""; problem(err.message); }
  busy = false; $("go").disabled = false;
});
$("printings").addEventListener("click", e => { const b = e.target.closest(".printing"); if (b) record("printing", +b.dataset.i); });
$("none").addEventListener("click", () => record("none"));
$("wrong").addEventListener("click", () => record("wrong"));
$("skip").addEventListener("click", () => record("skipped"));
$("copy").addEventListener("click", async () => {
  const text = report();
  try { await navigator.clipboard.writeText(text); $("copy").textContent = "Copied"; setTimeout(() => { $("copy").textContent = "Copy results"; }, 2000); }
  catch { $("text").value = text; show("text", true); $("text").focus(); $("text").select(); }
});
document.addEventListener("visibilitychange", () => { if (!document.hidden && stream && mode === "looking") video.play().catch(() => {}); });

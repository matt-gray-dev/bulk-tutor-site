"use strict";
// Bulk Tutor, the page's script, part "motion": Cards travel, the box ends' motion (chips to a box, stickers, rolling counts).
// index.html loads these files in order, after engine.js; they are plain scripts sharing one global scope.
// ------------------------------------------------------------ Cards travel (0.108.0)
// The motion Matt picked for the box ends (Dec 10, 16:50: "Cards travel"; his four calls, 19:25: "All four as
// suggested"). On the put-away list a card ticked lifts its name off as a chip that drops into its box's tag, and
// "Put all N here" sends every row's chip in. Back at home, a box that took cards since you last looked
// gets a "+N" sticker and its count rolls up, once you can see the box. Nothing here is stored: what you last saw is
// kept in memory (a reload starts again with no stickers). Under reduced motion only fades remain (no chips, no
// rolling, no dip). Motion never waits a tap: the page is drawn first and the motion plays over it.
const reduceMotion = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
const MOTION_OUT = "cubic-bezier(0.23, 1, 0.32, 1)", MOTION_IN_OUT = "cubic-bezier(0.77, 0, 0.175, 1)";   // theme.css --ease-snap, --ease-in-out

// ---- The chips. Their starting places are read before the list is drawn again (putAway), their ends after.
// A row whose name isn't on the screen sends nothing; at most 24 fly at once.
function flightsFrom(lines, dest) {
  if (reduceMotion() || !lines.length) return [];
  const out = [];
  for (const l of lines) {
    const tick = document.querySelector(`#view-putaway [data-pa-tick="${CSS.escape(l.id)}"]`), row = tick && tick.closest(".pa-row");
    const name = row && row.querySelector("strong"); if (!name) continue;
    const r = name.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight || !r.width) continue;
    out.push({ name: l.name, rect: r, to: dest(l) });
    if (out.length >= 24) break;
  }
  return out;
}
function flyLayer() {
  let f = document.getElementById("fly");
  if (!f) { f = document.createElement("div"); f.id = "fly"; f.setAttribute("aria-hidden", "true"); document.body.append(f); }
  return f;
}
// Each chip to its group's tag on the list as it is now drawn. One card: 200 ms; several: 480 ms each, 30 ms apart,
// lifting a little on the way. The tag sinks 3 px as the first lands (a box taking a card).
function flyTo(flights) {
  if (!flights.length) return;
  requestAnimationFrame(() => {
    const layer = flyLayer(), many = flights.length > 1, dipped = new Set();
    flights.forEach((f, i) => {
      const tag = document.querySelector(`#view-putaway [data-pa-group="${CSS.escape(f.to)}"] .box-tag`); if (!tag) return;
      const t = tag.getBoundingClientRect(); if (t.bottom < 0 || t.top > innerHeight) return;
      const chip = document.createElement("span"); chip.className = "fly-chip"; chip.textContent = f.name;
      chip.style.maxWidth = Math.max(90, Math.min(180, f.rect.width + 20)) + "px";
      layer.append(chip);
      const w = chip.offsetWidth, h = chip.offsetHeight, x0 = f.rect.left, y0 = f.rect.top + f.rect.height / 2 - h / 2;
      const tile = tag.querySelector(".loc-ic") || tag, tr = tile.getBoundingClientRect();
      const x1 = tr.left + tr.width / 2 - w / 2, y1 = tr.top + tr.height / 2 - h / 2, lift = many ? Math.min(60, Math.abs(y1 - y0) / 3 + 16) : 0;
      const frames = [{ transform: `translate(${x0}px, ${y0}px)`, opacity: 1 },
        ...(many ? [{ transform: `translate(${(x0 + x1) / 2}px, ${Math.min(y0, y1) - lift}px) scale(0.8)`, opacity: 1, offset: 0.5 }] : []),
        { transform: `translate(${x1}px, ${y1}px) scale(0.35)`, opacity: 0 }];
      const a = chip.animate(frames, { duration: many ? 480 : 200, delay: i * 30, easing: MOTION_IN_OUT, fill: "both" });
      a.finished.then(() => { chip.remove(); if (!dipped.has(tag)) { dipped.add(tag); dip(tag); } }, () => chip.remove());
    });
  });
}
function dip(el) {
  if (!el || reduceMotion() || !el.animate) return;
  el.animate([{ transform: "none" }, { transform: "translateY(3px)", offset: 0.4 }, { transform: "none" }], { duration: 220, easing: MOTION_OUT });
}

// ---- Arrivals on home, in either view (the Collection until 0.121.0). ARRIVE.base: each place's count when you last left it (null until
// you have seen it once); shown: the sticker each place shows now, so a redraw during the same visit keeps it still.
let ARRIVE = { who: null, base: null, shown: new Map() };
const arriveWho = () => (!COLL ? null : COLL.example ? "example" : ownColl() ? "mine" : "other");
const endCount = e => +(e.querySelector(".end-n") || e).dataset.n || 0;   // a deck box says no count, so it is kept on the box itself
function arrivalCounts() {
  return new Map([...document.querySelectorAll("#home-main [data-arrive]")].filter(e => e.dataset.arrive !== "").map(e => [e.dataset.arrive, endCount(e)]));
}
function arrivals() {
  if (view !== "home") return;
  const now = arrivalCounts(), who = arriveWho();
  if (!ARRIVE.base || ARRIVE.who !== who) { ARRIVE = { who, base: now, shown: new Map() }; return; }   // a first look, or another collection: nothing came in
  for (const e of document.querySelectorAll("#home-main [data-arrive]")) {
    const loc = e.dataset.arrive, was = ARRIVE.base.get(loc), n = now.get(loc);
    if (loc === "" || was == null || n == null || n <= was) { ARRIVE.shown.delete(loc); continue; }   // All cards, a place new since, or nothing came in
    const d = n - was, fresh = ARRIVE.shown.get(loc) !== d; ARRIVE.shown.set(loc, d);
    const s = document.createElement("span"); s.className = "box-plus"; s.setAttribute("aria-hidden", "true"); s.textContent = "+" + d.toLocaleString();
    e.append(s);
    if (!fresh) continue;
    const count = e.querySelector(".end-n");
    s.classList.add("waiting");
    if (count && !reduceMotion()) count.textContent = was.toLocaleString();
    whenSeen(e, () => { land(s); dip(e.querySelector(".bx, .sh-label")); if (count) rollTo(count, was, n); });
  }
}
// Leaving home: what it showed is what you last saw.
function arrivalsLeave() { if (ARRIVE.base) ARRIVE = { who: arriveWho(), base: arrivalCounts(), shown: new Map() }; }
function land(s) {
  s.classList.remove("waiting");
  if (!s.animate) return;
  if (reduceMotion()) s.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: MOTION_OUT });
  else s.animate([{ opacity: 0, transform: "translateY(-14px) rotate(-8deg) scale(1.06)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: MOTION_OUT });
}
// Once a box is mostly in view (60%), one box after another 120 ms apart. With no IntersectionObserver, at once.
let SEEN_IO = null, SEEN_NEXT = 0;
const SEEN_WAIT = new Map();
function whenSeen(el, fn) {
  if (typeof IntersectionObserver !== "function") { fn(); return; }
  if (!SEEN_IO) SEEN_IO = new IntersectionObserver(entries => {
    for (const x of entries) {
      if (!x.isIntersecting) continue;
      const go = SEEN_WAIT.get(x.target); SEEN_WAIT.delete(x.target); SEEN_IO.unobserve(x.target); if (!go) continue;
      const d = Math.max(0, SEEN_NEXT - performance.now()); SEEN_NEXT = performance.now() + d + 120;
      setTimeout(() => { if (x.target.isConnected) go(); }, d + 150);
    }
  }, { threshold: 0.6 });
  for (const t of [...SEEN_WAIT.keys()]) if (!t.isConnected) { SEEN_IO.unobserve(t); SEEN_WAIT.delete(t); }   // a redraw replaced it
  SEEN_WAIT.set(el, fn); SEEN_IO.observe(el);
}

// ---- The odometer: each digit a strip of blank and 0 to 9 moved up, clipped to its own digit (the clip is on the
// digits only, never near a card picture). A count whose commas move just changes. Under reduced motion, a fade.
const OD_STRIP = "<span> </span>" + "0123456789".split("").map(d => `<span>${d}</span>`).join("");
function rollTo(el, from, to) {
  const B0 = to.toLocaleString();
  if (reduceMotion() || !el.animate) { el.textContent = B0; if (el.animate) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: MOTION_OUT }); return; }
  const A0 = from.toLocaleString(), L = Math.max(A0.length, B0.length), A = A0.padStart(L, " "), B = B0.padStart(L, " ");
  for (let i = 0; i < L; i++) if (/\d| /.test(A[i]) !== /\d| /.test(B[i])) { el.textContent = B0; return; }
  const idx = ch => (ch === " " ? 0 : +ch + 1);
  el.innerHTML = `<span class="vh">${esc(B0)}</span><span class="od-w" aria-hidden="true">` + [...B].map((ch, i) => (/\d| /.test(ch)
    ? `<span class="od"><span class="od-g">${ch === " " ? esc(A[i]) : ch}</span><span class="od-s">${OD_STRIP}</span></span>` : esc(ch))).join("") + "</span>";
  const strips = [...el.querySelectorAll(".od-s")], digits = [...B].map((ch, i) => [A[i], ch]).filter(([, ch]) => /\d| /.test(ch));
  strips.forEach((s, j) => { s.style.transition = "none"; s.style.transform = `translateY(${-idx(digits[j][0]) / 11 * 100}%)`; });
  void el.offsetWidth;
  strips.forEach((s, j) => { s.style.transition = ""; s.style.transform = `translateY(${-idx(digits[j][1]) / 11 * 100}%)`; });
  setTimeout(() => { if (el.isConnected) el.textContent = B0; }, 340);
}

"use strict";
// Bulk Tutor, the page's script, part "shelf": home, your decks and boxes as a shelf or as a list, with everything else about your collection beside it.
// index.html loads these files in order, after engine.js; they are plain scripts sharing one global scope.
// ------------------------------------------------------------ home (0.121.0; version 2, piece 2)
// Matt, Dec 29: "Mock-up 3 with 1's search is great"; "while I enjoy the shelf view, I worry that a list might be
// preferred by some users"; and, to the plan with both views in it, "I agree with both calls". One screen (`home`)
// took the place of the Decks and Collection tabs. **The two views show the same things**: every deck once, every
// place once, whatever waits to be put away; what isn't a deck or a place (#home-more, collection.js) stands under or
// beside either. What each drawing means: an open box is a deck being gathered, a deck box a built deck, a note taped
// to the wall a deck that is only a list (an idea, or taken apart).
let HOME = store.get("bt.home") === "list" ? "list" : "shelf";   // which view, kept in this browser
let NOTES_ALL = false;                                           // every taped note, or the first few
const NOTES_FEW = 6;
const wideShelf = window.matchMedia ? matchMedia("(min-width: 600px)") : { matches: false };
const shelfCols = () => (wideShelf.matches ? { decks: 6, places: 4 } : { decks: 4, places: 3 });   // to a board
const faceOf = loc => { const c = locStyleOf(loc).color; return `--bx: var(--loc-${c}); --on: var(${LOC_LIGHT.has(c) ? "--loc-on-light" : "--loc-on"})`; };

// A deck's name on its box: a deck called after its commander goes by the short name ("Yuriko"), two by both.
function shelfName(name, lead) {
  name = name.replace(/ \(generated\)$/, "");
  let rest = name; for (const c of lead) rest = rest.replace(c, "");
  return lead.length && /^[\s+&,]*$/.test(rest) ? lead.map(c => c.split(" // ")[0].split(",")[0]).join(" and ") : name;
}
const leadOf = r => (r.d ? r.d.commanders || [] : DATA ? deckListOf(r.loc).commanders : []).slice(0, 2);
// The commanders' whole card pictures. The button says the deck's name, so a screen reader skips them.
const leadPics = (lead, cls) => (lead.length ? `<span class="${cls}" data-n="${lead.length}" aria-hidden="true">${lead.map(n => imgTag(n)).join("")}</span>` : "");
const deckAttr = r => (r.d ? `data-open-deck="${esc(r.d.id)}"` : `data-open-box="${esc(r.loc)}"`);
const deckSays = r => (r.d ? deckLineHTML(r.d) : `In ${esc(locName(r.loc))} · ${cardsWord(r.n)}`);
const boxOfRow = r => (r.d ? shownBox(r.d) : r.loc);

// The open box a deck is gathered in (0.123.0; Matt, Dec 30: "doesn't look much like an actual, physical box to me ... Does
// the number of cards shown in it actually reflect the number collected?"), drawn from a little above. What is in it
// stands at its true share: a line for each card on the deck's page (`big`), one for every four on the shelf.
function openBoxSVG(n, of, big) {
  const g = big ? { w: 380, h: 232, m: 26, rim: 92, d: 26, up: 46, flap: 40, k: 0.9, per: 1 } : { w: 184, h: 132, m: 15, rim: 70, d: 15, up: 36, flap: 25, k: 0.88, per: 4 };
  const { w, h, m, rim, d, up, flap, k } = g, cx = w / 2, bk = x => cx + (x - cx) * k, r = v => Math.round(v * 10) / 10, P = (...p) => p.map((v, i) => (i % 2 ? "," : i ? " " : "") + r(v)).join("");
  const L = m, R = w - m, Lb = bk(L), Rb = bk(R), yb = rim - d, slots = Math.max(1, Math.ceil(Math.max(of, n) / g.per)), lines = n ? Math.max(1, Math.round(n / g.per)) : 0;
  const x0 = L + 3, step = (R - L - 6) / slots, lift = i => [0, 2, 1, 3, 0, 1, 2][i % 7] * (big ? 1 : 0.7);
  let front = "", top = "";
  for (let i = 0; i < lines; i++) {
    const a = x0 + i * step, b = a + step, y = rim - up + lift(i);
    front += `M${P(a, rim + 4)}V${r(y)}H${r(b)}V${r(rim + 4)}`; top += `M${P(a, y)}L${P(bk(a), y - d * 0.82)}H${r(bk(b))}L${P(b, y)}`;
  }
  const e = x0 + lines * step, ey = rim - up + (lines ? lift(lines - 1) : 0), face = lines && e < cx + 10 ? `<polygon class="ob-face" points="${P(e, rim + 4, e, ey, bk(e), ey - d * 0.82, bk(e), rim)}"/>` : "";
  return `<svg class="openbox" viewBox="0 0 ${w} ${h}" aria-hidden="true">
    <polygon class="ob-flap" points="${P(Lb, yb, Rb, yb, Rb + 5, yb - flap, Lb - 5, yb - flap)}"/>
    <polygon class="ob-in" points="${P(L, rim, Lb, yb, Rb, yb, R, rim, R, rim + 6, L, rim + 6)}"/>
    <polygon class="ob-wall" points="${P(L, rim, Lb, yb, Lb, rim + 6, L, rim + 6)}"/><polygon class="ob-wall" points="${P(R, rim, Rb, yb, Rb, rim + 6, R, rim + 6)}"/>
    <polygon class="ob-flap" points="${P(L, rim, Lb, yb, Lb - m * 0.8, yb + d * 0.5, 1, rim + d * 0.75)}"/><polygon class="ob-flap" points="${P(R, rim, Rb, yb, Rb + m * 0.8, yb + d * 0.5, w - 1, rim + d * 0.75)}"/>
    ${face}<path class="ob-top" d="${top}"/><path class="ob-card" d="${front}"/>
        <rect class="ob-front" x="${L}" y="${rim}" width="${R - L}" height="${h - rim}"/><rect class="ob-shade" x="${R - (R - L) * 0.07}" y="${rim}" width="${r((R - L) * 0.07)}" height="${h - rim}"/>
    <rect class="ob-foot" x="${L}" y="${h - (big ? 7 : 4)}" width="${R - L}" height="${big ? 7 : 4}"/><rect class="ob-rim" x="${L}" y="${rim}" width="${R - L}" height="${big ? 5 : 3.5}"/>
  </svg>`;
}
// A deck being gathered: its cards standing in an open box, how far it is, and who leads it beside it on the shelf
// (Matt, Dec 29: "maybe have it out of the box leaning against it"; upright, as a card's picture is never tilted).
function trayHTML(r) {
  const lead = leadOf(r), of = r.d.cards.reduce((t, c) => t + c.qty, 0), n = deckGathered(r.d, deckBox(r.d));
  return `<button class="sh-item sh-tray" ${deckAttr(r)} data-at="${esc(boxOfRow(r) || "")}"><span class="tray" data-lead="${lead.length}">${openBoxSVG(n, of)}<span class="tray-front"><span>${n} of ${of}<span class="tray-word"> gathered</span></span></span>${leadPics(lead, "tray-lead")}</span><span class="sh-tag">${esc(shelfName(r.name, lead))}</span></button>`;
}
// A built deck in its box, with a sticker for the cards that still have to move, or "?" when its cards aren't where it says.
function deckBoxHTML(r, part = false) {   // `part`: one part of a box that holds more than one deck (manyBoxDraw), the box itself drawn behind it
  const lead = leadOf(r), box = boxOfRow(r), held = !!box && locHasCards(box), ch = r.d && held ? deckChanges(r.d) : null, move = ch ? ch.add + ch.out : 0;
  const stick = r.d && !held ? "?" : move ? move.toLocaleString() : "", qty = held ? COLL.entries.reduce((t, e) => t + (e.loc === box ? e.qty : 0), 0) : 0;
  return `<button class="${part ? "sh-part" : "sh-item sh-deck"}" ${deckAttr(r)} data-at="${esc(box || "")}"${held && !stick ? ` data-arrive="${esc(box)}" data-n="${qty}"` : ""}><span class="${part ? "bx-part" : "bx"}"${part ? "" : ` style="${box ? faceOf(box) : "--bx: var(--kraft); --on: var(--loc-on)"}"`}>${leadPics(lead, "bx-lead")}${stick ? `<span class="stick" aria-hidden="true">${stick}</span>` : ""}</span><span class="sh-tag">${esc(shelfName(r.name, lead))}</span><span class="vh">${deckSays(r)}</span></button>`;
}
// A place that holds no deck: a wide box, or a binder on its spine; a box of a thousand cards or more is drawn wider.
function placeHTML(l) {
  return `<button class="sh-place${locStyleOf(l.loc).icon === "binder" ? " book" : ""}" style="${faceOf(l.loc)}; --u: ${l.qty >= 1000 && locStyleOf(l.loc).icon !== "binder" ? 1.4 : 1}" data-browse="${esc(l.loc)}" data-at="${esc(l.loc)}" data-arrive="${esc(l.loc)}"><span class="sh-label"><strong>${esc(locName(l.loc)).replace(/ ([·–-]) /g, "\u00a0$1 ")}</strong><small>${placeSays(l)}</small></span></button>`;
}
// **A box that holds more than one deck** (0.126.0; collection.js manyBoxes; Matt's pick A, Dec 31): one wide box with one lid,
// a seam between its parts, and on each part its own commander, name and sticker. A part opens its own deck. One whose
// place holds cards and no deck says how many; one with nothing in it says Empty, and a tap says what is in it (the box's sheet).
function manyBoxDraw(g, row, building) {
  const part = i => {
    const loc = g.locs[i], r = loc != null && row.get(loc); if (r) return deckBoxHTML(r, true);
    const n = loc != null && COLL ? COLL.entries.reduce((t, e) => t + (e.loc === loc ? e.qty : 0), 0) : 0, says = loc != null && building.has(loc) ? "Being gathered" : n ? cardsWord(n) : "Empty";
    return `<button class="sh-part" ${loc != null ? `data-browse="${esc(loc)}" data-at="${esc(loc)}"${n ? ` data-arrive="${esc(loc)}" data-n="${n}"` : ""}` : `data-loc-style="${esc(g.locs[0])}" aria-haspopup="dialog"`}><span class="bx-part none"><span>${says}</span></span>${loc != null && n && !building.has(loc) ? `<span class="sh-tag">${esc(locName(loc))}</span>` : `<span class="vh"> part of ${esc(locName(g.locs[0]))}</span>`}</button>`;
  };
  return `<div class="sh-many" role="group" aria-label="One box for ${g.n} decks" style="--n: ${g.n}; ${faceOf(g.locs[0])}"><span class="bx-many" aria-hidden="true"></span>${Array.from({ length: g.n }, (_, i) => part(i)).join("")}</div>`;
}
// The built decks as they stand, each box once → {things: [{html, wide, locs}], taken: the places a wide box stands for}.
function builtThings({ built, building }) {
  const boxes = manyBoxes(), row = new Map(built.map(r => [boxOfRow(r), r])), going = new Set(building.map(boxOfRow)), things = [], taken = new Set();
  for (const r of built) {
    const loc = boxOfRow(r), g = loc ? boxes.get(loc) : null; if (loc && taken.has(loc)) continue;
    if (!g) { things.push({ html: deckBoxHTML(r), wide: 1, locs: [loc] }); continue; }
    for (const l of g.locs) taken.add(l);
    things.push({ html: manyBoxDraw(g, row, going), wide: g.n, locs: g.locs });
  }
  return { things, taken };
}
// Two or three boxes of decks named like parts of one ("… DB 1", "… DB 2"): asked once, on the shelf (`{n: 1}` is "They're separate").
function boxOffer() {
  if (!ownColl() || visiting()) return null;
  const boxes = manyBoxes(), named = new Map(BUILDS.filter(d => deckStatus(d) === "built" && boxPart(deckBox(d))).map(d => [locName(deckBox(d)), deckBox(d)]));
  for (const p of boxPairs([...named.keys()])) {
    const locs = p.map(n => named.get(n)), gs = new Set(locs.map(l => boxes.get(l)).filter(Boolean)), g = [...gs][0];
    if (locs.some(l => (boxSaid(l) || {}).n === 1) || gs.size > 1 || (g && (g.locs.length >= g.n || g.locs.some(l => !locs.includes(l)) || locs.every(l => g.locs.includes(l))))) continue;
    return locs;
  }
  return null;
}
function boxOfferHTML() {
  const locs = boxOffer(); if (!locs) return "";
  const names = locs.map(l => `“${esc(locName(l))}”`), all = `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return `<div class="banner info" id="box-offer"><span><strong>Is this one box?</strong> ${all} are named like ${locs.length === 2 ? "two" : "three"} parts of the same box.</span><span class="actions"><button class="btn" data-box-one="1">Show them as one box</button><button class="btn" data-box-one="0">They're separate</button></span></div>`;
}
document.addEventListener("click", e => {
  const t = e.target.closest && e.target.closest("[data-box-one]"), locs = t && boxOffer(); if (!locs) return;
  const one = t.dataset.boxOne === "1", undo = setManyBox(locs, one ? locs.length : 1); renderShelf();
  toast(one ? "Shown as one box. Each part keeps its own cards" : "Kept as separate boxes", "Undo", () => { undo(); if (view === "home") renderShelf(); });
});
// Things side by side until a board is full. `wide(x)`: how many of the board's columns it takes.
function boards(list, cols, wide = () => 1) {
  const rows = []; let room = 0;
  for (const x of list) { const w = wide(x); if (w > room) { rows.push([]); room = cols; } rows[rows.length - 1].push(x); room -= w; }
  return rows;
}
const noteHTML = r => `<button class="sh-note" ${deckAttr(r)}><strong>${esc(shelfName(r.name, leadOf(r)))}</strong><small>${deckSays(r)}</small></button>`;

// What stands where, for the shelf and for the list (decks.js decksListHTML), so **both show the same things in the same
// order** (Matt, Dec 29, having tried 0.121.0: "so long as they both show decks/boxes in exactly the same order").
// **Nothing may be missing**: a place that no deck accounts for is drawn as a place.
function shelfParts() {
  const rows = listedDecks(), by = s => rows.filter(r => r.status === s), name = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });
  const all = COLL ? locationSummary() : [], sum = new Map(all.map(l => [l.loc, l]));
  const building = by("building").sort((a, b) => (b.d.updated || 0) - (a.d.updated || 0)), built = by("built");
  const shown = new Set([...building, ...built].map(boxOfRow).filter(Boolean));
  const at = r => sum.get(boxOfRow(r)) || { qty: 0, value: 0 }, sort = PLACESORT.by;
  built.sort((a, b) => (sort === "qty" ? at(b).qty - at(a).qty : sort === "value" ? at(b).value - at(a).value : 0) || name(a, b));
  // The parts of one box follow the first of them, in both views (0.126.0).
  const boxes = manyBoxes(), row = new Map(built.map(r => [boxOfRow(r), r])), inBoxes = new Set();
  for (const r of built) for (const x of (boxes.get(boxOfRow(r)) || { locs: [] }).locs.map(l => row.get(l)).filter(Boolean).concat(r)) inBoxes.add(x);
  built.splice(0, built.length, ...inBoxes);
  return { building, built, places: placesOrder(all.filter(l => l.loc !== PUT_AWAY && !shown.has(l.loc))), ideas: by("idea").sort(name), apart: by("apart").sort((a, b) => (b.d.apartAt || 0) - (a.d.apartAt || 0)), at };
}
function shelfHTML() {
  const parts = shelfParts(), { building, places, ideas, apart } = parts, decks = builtThings(parts), notes = [...ideas, ...apart], cols = shelfCols(), away = putAwayQty();
  const board = (cls, n, items) => `<div class="shelf ${cls}" style="--n: ${n}">${items.join("")}</div>`;
  // Widget (only himself since 0.123.0: New deck is in the bar; Matt, Dec 30), what is being gathered and what waits to be put away are two boxes wide; the built decks follow on the same boards.
  const big = [`<span class="sh-item sh-widget" aria-hidden="true"><svg viewBox="0 0 2746 2072"><use href="icons.svg#widget"/></svg></span>`, ...building.map(trayHTML),
    ...(away ? [`<button class="sh-item sh-pile" data-putaway><span class="pile" aria-hidden="true">${"<i></i>".repeat(Math.min(9, 2 + Math.ceil(away / 12)))}</span><span class="sh-tag">${esc(PUT_AWAY)}</span><span class="stick" aria-hidden="true">${away.toLocaleString()}</span><span class="vh">${cardsWord(away)} waiting for a box</span></button>`] : [])];
  const things = [...big.map(html => ({ html, wide: 2 })), ...decks.things];
  const few = NOTES_ALL ? notes : notes.slice(0, NOTES_FEW);
  return boards(things, cols.decks, x => x.wide).map(r => board("shelf-decks", cols.decks, r.map(x => x.html))).join("")
    + boards(places.filter(l => !decks.taken.has(l.loc)), cols.places).map(r => board("shelf-places", cols.places, r.map(placeHTML))).join("")
    + (notes.length ? `<div class="sh-notes" role="group" aria-label="Decks that are only a list">${few.map(noteHTML).join("")}</div>${notes.length > NOTES_FEW ? `<button class="btn link" id="notes-all">${NOTES_ALL ? "Show fewer" : `Show all ${notes.length} lists`}</button>` : ""}` : "");
}

// The row over either view: how much there is, the order of the places, and shelf or list.
function homeHeadHTML() {
  const all = COLL ? locationSummary() : [], n = all.reduce((t, l) => t + l.qty, 0), value = all.reduce((t, l) => t + l.value, 0);
  const seg = (v, name, ic) => `<button data-home="${v}" aria-pressed="${HOME === v}" aria-label="${name}" title="${name}">${icon(ic)}</button>`;
  return `<h2 class="home-title">Your shelf</h2><p class="home-nums num">${n ? `${cardsWord(n)}${DATA ? ` <span class="value">${money(value)}</span>` : ""}` : ""}</p>
    ${all.length > 1 ? `<button class="btn home-sort" id="places-sort" aria-haspopup="dialog" aria-label="Sort. Now: ${esc(placesSortWords())}">${icon("i-sort")}<span>Sort</span></button>` : ""}<div class="seg seg-ic" role="group" aria-label="Show as">${seg("shelf", "Shelf", "i-shelf")}${seg("list", "List", "i-list")}</div>`;
}
function renderShelf() {
  const head = $("#home-head"); if (!head) return;
  const list = HOME === "list";
  head.innerHTML = homeHeadHTML();
  $("#home-shared").innerHTML = sharedDeckHTML();
  $("#home-shelf").innerHTML = list ? "" : boxOfferHTML() + shelfHTML();
  $("#home-decks").innerHTML = list ? decksListHTML() : "";
  arrivals();   // motion.js: what came into each place since you last looked
}
function renderHome() { renderShelf(); renderCollection(); }
function setHome(v) {
  if (v === HOME) return;
  HOME = v; store.set("bt.home", v); renderHome();
  const b = $(`#home-head [data-home="${v}"]`); if (b) b.focus({ preventScroll: true });
}
if (wideShelf.addEventListener) wideShelf.addEventListener("change", () => { if (view === "home") renderShelf(); });   // a phone turned: the boards hold more
$("#view-home").addEventListener("click", e => {
  const t = e.target.closest("button"); if (!t) return;
  if (t.id === "notes-all") { NOTES_ALL = !NOTES_ALL; renderShelf(); const b = $("#notes-all"); if (b) b.focus({ preventScroll: true }); }
  else if (t.dataset.home) setHome(t.dataset.home);
  else if (t.dataset.openDeck) { if (BUILDS.some(d => d.id === t.dataset.openDeck)) openYourDeck(t.dataset.openDeck); else renderHome(); }
  else if (t.dataset.openBox) openYourDeck(deckBuild(t.dataset.openBox).id);   // the example's deck box: its list, made now if it has none
  else if (t.id === "shared-add" || t.id === "shared-dismiss") buildAction(t);
});

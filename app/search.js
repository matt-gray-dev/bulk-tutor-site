"use strict";
// Bulk Tutor, the page's script, part "search": finding a card in plain words, and the boxes that light up for it.
// index.html loads these files in order, after engine.js; they are plain scripts sharing one global scope.
// ------------------------------------------------------------ search (0.122.0; version 2, piece 3)
// Matt, Dec 29: "Mock-up 3 with 1's search is great". What the words mean is the engine's (readSearch, searchRank); here
// is where it is typed and what answers. **The field is one element in the header, never drawn again** (Matt, Dec 30:
// "the search seems to lock up the keyboard on every character", "I still see the header flicker for a moment when
// closing the keyboard"): a field at the top of the screen has nothing to pan into view, and a field that is never
// replaced loses no letters. It shows on All cards (every card, and your decks and boxes by name) and on a box's page.
const SEARCH_TRY = ["green ramp under 3", "free red creatures", "black removal", "legendary dragons", "cards over $20", "blue card draw", "artifact creatures"];
let FOUND = { q: "", hits: new Map(), read: null };   // the last search: how many copies fit in each place
let TRY = { agg: null, data: null, list: [] };

function headFindDraw() {
  const on = view === "browse", box = $("#head-find"), f = $("#bsq"), here = BROWSE.loc != null;
  box.hidden = !on; $("header.top").classList.toggle("has-find", on); $("header.top").classList.toggle("has-find-all", on && !here); if (!on) return;
  if (f.value !== BROWSE.q) f.value = BROWSE.q;   // only when it differs: writing to a field in use moves its caret
  const says = here ? `Search ${locName(BROWSE.loc)}` : "Find a card, deck or box";
  if (f.getAttribute("aria-label") !== says) { f.setAttribute("aria-label", says); f.placeholder = here ? "Search this box" : "Card, deck or box"; }
}
const searchPrice = n => priceNum(n, BROWSE.loc);
const readNow = q => readSearch(q, searchPrice);
// The searches offered before anything is typed: the first four that find something in this collection.
function searchTries() {
  if (TRY.agg !== AGG || TRY.data !== DATA) {
    const names = [...AGG.values()].map(a => a.name), list = [];
    for (const q of SEARCH_TRY) { if (list.length === 4) break; const r = readNow(q); if (!r.rest.length && names.some(n => r.tests.every(t => t(n)))) list.push(q); }
    TRY = { agg: AGG, data: DATA, list };
  }
  return TRY.list;
}
const triesHTML = () => { const l = DATA ? searchTries() : []; return l.length ? `<div class="chip-row tries" role="group" aria-label="Searches to try"><span class="muted small">Try</span>${l.map(q => `<button class="fchip" data-try="${esc(q)}"><span>${esc(q)}</span></button>`).join("")}</div>` : ""; };

// "42 of 2,033 cards match green, ramp and under 3 mana": what was read, so a word that wasn't is no surprise.
function searchSays(n, of) {
  const r = FOUND.read, list = (!r ? [] : r.said.length ? [...r.said, ...r.rest.map(w => `“${w}”`)] : [`“${BROWSE.q.trim()}”`]).map(x => `<b>${esc(x)}</b>`);
  const words = list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}` : list[0] || "";
  return `${n === of ? cardsWord(n) : `${n.toLocaleString()} of ${of.toLocaleString()} cards match`}${words ? `${n === of ? " match" : ""} ${words}` : ""}`;
}
// Your decks and places whose name holds every word typed, best first.
function namedPlaces(q) {
  const terms = norm(q).split(/\s+/).filter(Boolean); if (norm(q).length < 2) return [];
  const p = shelfParts(), fits = name => { const k = norm(name); return terms.every(t => k.includes(t)); };
  const decks = [...p.building, ...p.built, ...p.ideas, ...p.apart].filter(r => fits(r.name) || (boxOfRow(r) && fits(locName(boxOfRow(r))))).map(r => ({ name: r.name, says: deckSays(r), attr: r.d ? `data-find-deck="${esc(r.d.id)}"` : `data-find-box="${esc(r.loc)}"`, loc: boxOfRow(r), deck: true }));
  const places = p.places.filter(l => fits(locName(l.loc))).map(l => ({ name: locName(l.loc), says: placeSays(l), attr: `data-browse="${esc(l.loc)}"`, loc: l.loc }));
  const first = x => (norm(x.name).startsWith(norm(q)) ? 0 : 1);
  return [...decks, ...places].sort((a, b) => first(a) - first(b));
}
const NAMED_FEW = 3;
function namedHTML(q) {
  const l = namedPlaces(q); if (!l.length) return "";
  return `<div class="named" role="group" aria-label="Decks and boxes by that name">${l.slice(0, NAMED_FEW).map(x => `<button class="named-row" ${x.attr}>${x.loc ? locIconHTML(x.loc, !!x.deck) : icon("i-list", "named-ic")}<span><strong>${esc(x.name)}</strong><small>${x.says}</small></span></button>`).join("")}${l.length > NAMED_FEW ? `<p class="muted small">and ${l.length - NAMED_FEW} more by that name on your shelf</p>` : ""}</div>`;
}

// **The boxes that light up.** Every place that holds something, in the shelf's order: small and in one row on a phone,
// the shelf itself beside the cards on a wide screen. One with cards that fit stands up with how many; a tap shows only
// its cards. A small box can be dimmed; **on the real shelf nothing is, since a commander's picture is never faded**.
const deskShelf = window.matchMedia ? matchMedia("(min-width: 1100px)") : { matches: false };
function litParts() {
  const p = shelfParts(), stand = builtThings(p), seen = new Set(), out = [];
  const add = (loc, name, html, wide, big) => { if (loc && !seen.has(loc) && locHasCards(loc)) { seen.add(loc); out.push({ loc, name, html, wide, big }); } };
  for (const r of p.building) add(boxOfRow(r), r.name, () => trayHTML(r), 2);
  if (putAwayQty()) add(PUT_AWAY, PUT_AWAY, null, 2);
  // The parts of one box are one drawing (the shelf's), at the first of them that holds cards; the others have none of their own.
  const once = new Set(), standing = loc => { const x = stand.things.find(y => y.locs.includes(loc)); if (!x || once.has(x)) return [() => "", 0]; once.add(x); return [() => x.html, x.wide]; };
  for (const r of p.built) if (locHasCards(boxOfRow(r))) add(boxOfRow(r), r.name, ...standing(boxOfRow(r)));
  for (const l of p.places) if (stand.taken.has(l.loc)) { if (locHasCards(l.loc)) add(l.loc, locName(l.loc), ...standing(l.loc)); } else add(l.loc, locName(l.loc), () => placeHTML(l), 1, true);
  return out;
}
const hitWords = (loc, name) => { const n = FOUND.hits.get(loc) || 0; return `${name}: ${n ? cardsWord(n) : "none"} here`; };
const MINI_ROW = 14;
function miniShelfHTML() {
  const all = litParts(), parts = all.length > MINI_ROW ? all.filter(x => FOUND.hits.get(x.loc)) : all; if (!parts.length || !FOUND.hits.size) return "";
  const mini = x => { const n = FOUND.hits.get(x.loc) || 0; return `<button class="mini${n ? " lit" : ""}${x.big ? " big" : ""}${locStyleOf(x.loc).icon === "binder" ? " book" : ""}" style="${x.loc === PUT_AWAY ? "--bx: var(--kraft)" : faceOf(x.loc)}" data-find-at="${esc(x.loc)}" aria-pressed="${BROWSE.only === x.loc}" aria-label="${esc(hitWords(x.loc, x.name))}" title="${esc(x.name)}"${n ? "" : " disabled"}>${n ? `<span class="mini-n num">${n.toLocaleString()}</span>` : ""}</button>`; };
  return `<div class="minis" role="group" aria-label="Where they are">${boards(parts, MINI_ROW).map(r => `<div class="minirow">${r.map(mini).join("")}</div>`).join("")}</div>`;
}
function litShelfHTML() {
  const parts = litParts().filter(x => x.html); if (!parts.length) return "";
  const t = document.createElement("template"), decks = parts.filter(x => !x.big), places = parts.filter(x => x.big);
  t.innerHTML = [...boards(decks, 5, x => x.wide).map(r => ["shelf-decks", 5, r]), ...boards(places, 3).map(r => ["shelf-places", 3, r])]
    .map(([cls, n, r]) => `<div class="shelf ${cls}" style="--n: ${n}">${r.map(x => x.html()).join("")}</div>`).join("");
  const at = new Map(parts.map(x => [x.loc, x]));
  t.content.querySelectorAll(".shelf button").forEach(b => {
    const x = at.get(b.dataset.at); if (!x) { b.disabled = true; return; }   // an empty part of a box
    const n = FOUND.q ? FOUND.hits.get(x.loc) || 0 : 0;
    for (const a of ["data-open-deck", "data-open-box", "data-browse", "data-arrive", "data-n", "data-at"]) b.removeAttribute(a);
    b.dataset.findAt = x.loc; b.setAttribute("aria-pressed", BROWSE.only === x.loc); b.setAttribute("aria-label", FOUND.q ? hitWords(x.loc, x.name) : x.name);
    b.querySelectorAll(".stick").forEach(s => s.remove());
    if (n) { b.classList.add("lit"); b.insertAdjacentHTML("beforeend", `<span class="lit-n num" aria-hidden="true">${n.toLocaleString()}</span>`); }
    else if (FOUND.q) b.disabled = true;
  });
  return `<aside class="lit-shelf" aria-label="Your shelf">${t.innerHTML}</aside>`;
}
// Showing one place's cards of a search: which, the way in, and the way back to all of them.
function onlyHTML() {
  if (BROWSE.only == null) return "";
  return `<p class="only"><span>In <strong>${esc(locName(BROWSE.only))}</strong></span><button class="btn small" data-only-open>Open it</button><button class="btn small" data-only-off>All boxes</button></p>`;
}
// Where a card is, with how many when there is more than one: "Black Bulk Box 1 ×2, Yuriko ×1".
const whereWords = (c, few = 0) => { const at = c.at || new Map(), many = c.locs.size > 1 && c.qty > c.locs.size; 
  const all = [...c.locs].map(l => locName(l) + (many && at.get(l) ? ` ×${at.get(l)}` : ""));
  return esc(few && all.length > few + 1 ? `${all.slice(0, few).join(", ")} and ${all.length - few} more places` : all.join(", "));
};

let bsqTimer = null;
$("#bsq").addEventListener("input", e => {
  BROWSE.q = e.target.value; BROWSE.shown = 0; BROWSE.only = null;
  clearTimeout(bsqTimer);
  bsqTimer = setTimeout(() => { renderBrowse(); if (window.scrollY > 0) window.scrollTo({ top: 0 }); }, 200);   // what fits best is at the top
});
$("#bsq").addEventListener("keydown", e => { if (e.key === "Enter") e.target.blur(); });   // the keyboard's Search: it steps aside for what was found
$("#head-find").addEventListener("click", () => $("#bsq").focus());
$("#view-browse").addEventListener("click", e => {
  const t = e.target.closest("[data-try], [data-find-at], [data-find-deck], [data-find-box], [data-only-open], [data-only-off], [data-find-all]"); if (!t) return;
  const d = t.dataset, again = () => { BROWSE.shown = 0; renderBrowse(); };
  if (d.try != null) { BROWSE.q = d.try; again(); }
  else if (d.findAt != null) { BROWSE.only = BROWSE.only === d.findAt ? null : d.findAt; again(); }
  else if (d.findDeck != null) openYourDeck(d.findDeck);
  else if (d.findBox != null) openYourDeck(deckBuild(d.findBox).id);
  else if (d.onlyOpen != null) openBrowse(BROWSE.only);
  else if (d.onlyOff != null) { BROWSE.only = null; again(); }
  else if (d.findAll != null) { const q = BROWSE.q; openBrowse(null); BROWSE.q = q; renderBrowse(); }
});
if (deskShelf.addEventListener) deskShelf.addEventListener("change", () => { if (view === "browse") renderBrowse(); });

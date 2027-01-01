"use strict";
// Bulk Tutor, the page's script, part "deckpage": a deck and its box as one page: the box's front, the cards that still have to move, a card's art, the folds under the list, the shelf beside it, and gathering one box at a time.
// index.html loads these files in order, after engine.js; they are plain scripts sharing one global scope.
// ------------------------------------------------------------ the deck's page (0.123.0; version 2, piece 4)
// Matt, Dec 30, to the pictures: "Agreed on 1-3" (the box's front at the top in place of the number tiles; a row's
// buttons only under Edit; gathering one box at a time). renderBuild (workbench.js) puts these parts together.

// A card's art alone, whole: Scryfall's own art crop, from which the row's tap opens the card with its artist and
// copyright (Matt, Dec 30: "clipping the art out is acceptable so long as it isn't cropped or warped at all"). Only
// from a picture ID that is already here: a row never looks one up, and stays blank without one, on a phone that
// saves data, or when the picture doesn't come.
const saveData = () => !!(navigator.connection && navigator.connection.saveData);
function artHTML(name) {
  const own = sidFor(name), wait = !own && !saveData() && waitForIds();   // a card you don't own goes by the list of default printings, which may still be on its way
  return `<span class="art" aria-hidden="true"${wait ? ` data-art="${esc(name)}"` : ""}>${artImg(name)}</span>`;
}
function artImg(name) {
  const url = saveData() ? null : directImg(sidFor(name) || defaultId(name), "art_crop");
  return url ? `<img src="${url}" alt="" width="626" height="457" loading="lazy" decoding="async">` : "";
}
function paintArt() { for (const el of document.querySelectorAll("[data-art]")) { el.innerHTML = artImg(el.dataset.art); el.removeAttribute("data-art"); } }   // the list has come (cards.js, loadIds)
document.addEventListener("error", e => { const t = e.target; if (t && t.matches && t.matches(".art img")) t.remove(); }, true);

// ---- The front of the box. A built deck: its box in the box's own color, a label with its name and place, and its
// commander's card. One being gathered: the open box, a line for each card in it. One that is only a list: the note.
// (`.deck-line` keeps the status in words, for a screen reader, which the drawing says by itself.)
const deckTitle = b => { const m = /^(.*?)( \(generated\))$/.exec(b.name); return m ? `${esc(m[1])}<span class="vh">${m[2]}</span>` : esc(b.name); };
const leadBtnHTML = b => (b.commanders.length ? `<span class="front-lead" data-n="${Math.min(2, b.commanders.length)}">${b.commanders.slice(0, 2).map(n => `<button data-sheet="build" data-card="${esc(n)}" data-i="${b.cards.findIndex(c => norm(c.name) === norm(n))}" aria-label="${esc(n)}">${imgTag(n)}</button>`).join("")}</span>` : "");
function frontHTML(b, s) {
  const status = shownStatus(b), box = shownBox(b), held = !!box && locHasCards(box), n = b.cards.reduce((t, c) => t + c.qty, 0);
  const name = `<h2 class="title-ic"><span>${deckTitle(b)}</span></h2>`, colors = deckPips(b.commanders).trim(), pip = colors ? `<span class="front-pips">${colors}</span>` : "";
  const warn = (kind, text) => ((kind === "nobox" ? canBring() : ownColl()) ? `<button class="btn link warn-text" data-deck-warn="${kind}">${text}</button>` : `<span class="warn-text">${text}</span>`);
  const line = (word, parts) => `<p class="deck-line"><strong class="vh">${word}</strong>${parts.filter(Boolean).map(x => `<span class="vh"> · </span><span>${x}</span>`).join("")}</p>`;
  if (status === "building" && box && n) {
    const g = deckGathered(b, deckBox(b));
    return `<div class="front-open"><div class="front-bx">${openBoxSVG(g, n, true)}<div class="front-on"><div class="front-lbl">${name}${pip}</div>${line("Building", [`${g} of ${n} gathered`])}</div>${leadBtnHTML(b)}</div></div>`;
  }
  if (status === "built") {
    const at = held ? COLL.entries.filter(e => e.loc === box) : [], qty = at.reduce((t, e) => t + e.qty, 0), sum = held ? locationSummary().find(l => l.loc === box) : null;
    const ch = held ? deckChanges(b) : null, diff = ch ? [ch.add ? `${ch.add} to put in` : "", ch.out ? `${ch.out} to take out` : ""].filter(Boolean).join(", ") : "";
    const place = !box ? warn("nobox", "No location saved in your collection") : !held ? warn("away", `Not currently in ${esc(locName(box))}`) : `In <button class="btn link" data-browse="${esc(box)}">${esc(locName(box))}</button>`;
    return `<div class="front-box" style="${box ? faceOf(box) : "--bx: var(--kraft); --on: var(--loc-on)"}"><div><div class="front-lbl">${name}${pip}${line("Built", [place, diff && (addingOpen(b) || !moveStripHTML(b)) ? warn("changes", diff) : ""])}</div>
      <p class="deck-nums num"><span>${cardsWord(held ? qty : n)}</span>${sum && sum.value ? `<span>${money(sum.value)}</span>` : ""}</p></div>${leadBtnHTML(b)}</div>`;
  }
  const when = status === "apart" || status === "deconstructed" ? b.apartAt || b.updated : 0;
  const says = !n ? ["No cards yet"] : collEmpty() ? [cardsWord(n), s.cost ? `${money(s.cost)}${s.basic ? " without basic lands" : ""}` : "", canAddCards(b) ? `<button class="btn link" data-deck-warn="nobox">${ADD_CARDS_WORDS}</button>` : ""]
    : [`You own ${s.missing ? `${n - s.missing} of` : "all"} ${n}`, s.missing ? `${s.missing} to buy${s.cost ? `, ${money(s.cost)}` : ""}` : "", s.indeck ? `${s.indeck} ${s.indeck === 1 ? "is" : "are"} in your other decks` : "", when ? `Taken apart ${esc(shortDate(when))}` : ""];
  return `<div class="front-note"><div><div class="front-lbl">${name}${pip}</div>${line(DECK_STATUS_WORDS[status], says)}</div>${leadBtnHTML(b)}</div>`;
}

// ---- The cards that still have to move, on a built deck whose list and box disagree: each with its tick, which moves
// it as it does while gathering (builds.js gatherTick). A ticked row stays while the page is open.
const STRIP_MAX = 6;
let STRIP_ALL = null;   // the deck whose whole strip shows
const moveSays = (b, g) => (g.kind === "out" ? "Comes out, to put away" : g.kind === "basic" ? "Goes in, a basic land" : `Goes in, from ${esc(g.title)}`);
const tickOn = (b, g, it) => !!(ownColl() ? it.done || (g.kind === "basic" && b.pulled[it.name]) : b.pulled[it.name]);
// A row to tick: the card's art, its name and what to know of it, and the tick (a real checkbox) at the end of the row.
const pullRowHTML = (g, it, on, note) => `<label class="pull-row${on ? " pulled" : ""}">${artHTML(it.name)}<span class="name"><b>${it.qty > 1 ? `<span class="num">${it.qty}×</span> ` : ""}${esc(it.name)}</b>${note ? `<small>${note}</small>` : ""}</span><input type="checkbox" data-pulled="${esc(it.name)}"${on ? " checked" : ""}></label>`;
function moveStripHTML(b) {
  if (shownStatus(b) !== "built" || !shownBox(b) || !locHasCards(shownBox(b))) return "";
  const rows = gatherGroups(b).filter(g => g.kind !== "here" && g.kind !== "missing").flatMap(g => g.items.map(it => ({ g, it, on: tickOn(b, g, it) }))).sort((x, y) => (x.g.kind === "out") - (y.g.kind === "out"));
  if (!rows.length) return "";
  const left = rows.reduce((n, r) => n + (r.on ? 0 : r.it.qty), 0), few = STRIP_ALL === b.id ? rows : rows.slice(0, STRIP_MAX);
  return `<section class="deck-move" id="deck-move" aria-label="Cards to move"><h3>${left ? `${cardsWord(left)} to move` : "Every card is in place"}</h3>
    ${few.map(r => pullRowHTML(r.g, r.it, r.on, moveSays(b, r.g))).join("")}
    <p class="deck-move-end">${rows.length > few.length ? `<button class="btn link" data-strip-all>Show all ${rows.length}</button>` : ""}<button class="btn link" data-deck-warn="changes">Go box by box</button></p></section>`;
}

// ---- What stood beside the list (the deck check, the bracket, roles, the curve…) is a row under it, folded, that says
// the answer without being opened. Which are open is kept in this browser. Off the deck's own page they are open.
let DFOLDS = new Set((() => { try { return JSON.parse(store.get("bt.deckfolds") || "[]") || []; } catch { return []; } })());
const dfoldOpen = key => buildMode !== "list" || DFOLDS.has(key);
const dfoldHTML = (key, title, say, body, cls = "", id = "") => `<details class="panel dfold ${cls}"${id ? ` id="${id}"` : ""} data-dfold="${key}"${dfoldOpen(key) ? " open" : ""}><summary class="section-head"><h3>${title}</h3>${say}</summary>${body}</details>`;
document.addEventListener("toggle", e => {
  const d = e.target; if (!d.dataset || !d.dataset.dfold || buildMode !== "list" || view !== "build" || DFOLDS.has(d.dataset.dfold) === d.open) return;
  if (d.open) DFOLDS.add(d.dataset.dfold); else DFOLDS.delete(d.dataset.dfold);
  store.set("bt.deckfolds", JSON.stringify([...DFOLDS]));
}, true);

// ---- Your shelf beside the open deck on a wide screen, this deck's box outlined.
function deckShelfHTML(b) {
  if (!deskShelf.matches) return "";
  const p = shelfParts(), stand = builtThings(p), decks = [...p.building.map(r => ({ html: trayHTML(r), wide: 2 })), ...stand.things];
  if (!decks.length && !p.places.length) return "";
  const t = document.createElement("template");
  t.innerHTML = [...boards(decks, 4, x => x.wide).map(r => ["shelf-decks", 4, r.map(x => x.html)]), ...boards(p.places.filter(l => !stand.taken.has(l.loc)), 3).map(r => ["shelf-places", 3, r.map(placeHTML)])]
    .map(([cls, n, r]) => `<div class="shelf ${cls}" style="--n: ${n}">${r.join("")}</div>`).join("");
  for (const x of t.content.querySelectorAll("[data-arrive]")) { x.removeAttribute("data-arrive"); x.removeAttribute("data-n"); }   // the stickers of what arrived are home's
  const here = [...t.content.querySelectorAll("[data-open-deck]")].find(x => x.dataset.openDeck === b.id); if (here) here.setAttribute("aria-current", "true");
  return `<aside class="lit-shelf deck-shelf" aria-label="Your shelf">${t.innerHTML}</aside>`;
}
if (deskShelf.addEventListener) deskShelf.addEventListener("change", () => { if (view === "build" && buildMode === "list") renderBuild(); });

// ------------------------------------------------------------ gathering, one box at a time
// The box to go to beside the deck's own, a button for each box with how many are left in it, and that box's cards
// alone, in its own order. Nothing moves you on: "Next" does. With every card you own ticked the finish comes first:
// what is left to buy, each with "I have it", and "Mark as built" as the screen's one purple button.
let STOP = { id: null, key: null };
const stopLeft = (b, g) => g.items.reduce((n, it) => n + (tickOn(b, g, it) ? 0 : it.qty), 0);
function gatherStops(b, all) {
  const stops = all.filter(g => g.kind !== "missing" && g.kind !== "here");
  if (STOP.id !== b.id) STOP = { id: b.id, key: null };
  const at = stops.find(g => gatherKey(g) === STOP.key) || stops.find(g => stopLeft(b, g)) || stops[0] || null;
  if (at) STOP.key = gatherKey(at);
  return { stops, at };
}
const stopName = g => (g.kind === "out" ? "Take out" : g.title);
// A place as it stands on the shelf, with what is left to do there under its name.
const standHTML = (loc, name, says) => `<span class="gsrc${loc && locStyleOf(loc).icon === "binder" ? " book" : ""}" style="${loc ? faceOf(loc) : "--bx: var(--kraft); --on: var(--loc-on)"}"><span class="sh-label"><strong>${esc(name)}</strong><small>${says}</small></span></span>`;
function gatherDrawHTML(b, g, changes) {
  const n = b.cards.reduce((t, c) => t + c.qty, 0), home = buildHome(b), left = g ? stopLeft(b, g) : 0;
  const deck = changes ? standHTML(home, locName(home), "this deck") : (() => { const have = Math.min(n, deckGathered(b, deckBox(b))); return `<span class="tray">${openBoxSVG(have, n)}<span class="tray-front"><span>${have} of ${n}</span></span></span>`; })();
  if (!g) return `<div class="gdraw one" aria-hidden="true">${deck}</div>`;
  const from = g.kind === "out" ? standHTML(home, locName(home), `${left} to take out`) : standHTML(g.loc || null, g.title, `${left} to ${g.kind === "basic" ? "add" : "pull"}`);
  return `<div class="gdraw" aria-hidden="true">${from}<span class="garrow">${MARK.becomes}</span>${g.kind === "out" ? standHTML(null, PUT_AWAY, "for later") : deck}</div>`;
}
function gatherNote(g, it) {
  const also = (g.kind === "free" || g.kind === "indeck") && it.st.also.length ? it.st.also : [];
  return [it.cmd ? "Commander" : "", it.side ? "Sideboard" : "", it.st.short ? `Need ${it.st.short} more` : "", also.length ? `Also in ${also.map(esc).join(", ")}` : ""].filter(Boolean).join(", ");
}
function gatherHTML(b, s) {
  const own = ownColl(), home = buildHome(b), box = deckBox(b), all = gatherGroups(b), gathering = own && deckStatus(b) === "building" && !(b.source && b.source.home);
  const changes = !!home && !gathering, { stops, at } = gatherStops(b, all), here = all.find(g => g.kind === "here"), had = here ? groupQty(here) : 0;
  const odd = all.filter(g => g.kind === "missing").flatMap(g => g.items.filter(it => it.st.unknown)), left = stops.reduce((n, g) => n + stopLeft(b, g), 0);
  const done = stops.reduce((n, g) => n + g.items.filter(it => tickOn(b, g, it)).length, 0);
  const buy = buyList(b), buyQty = buy.reduce((n, x) => n + x.qty, 0), total = b.cards.reduce((t, c) => t + c.qty, 0);
  const over = !left && (stops.length > 0 || had > 0), canBuild = !!builtItemHTML(b, () => "1") && !(changes && deckStatus(b) === "built");
  const built = cls => (canBuild ? `<button class="btn wide${cls}" id="build-done">Mark as built</button>` : "");
  const word = changes ? "done" : "found";
  const finish = over ? `<section class="gfin" id="gather-finish">${gatherDrawHTML(b, null, changes)}<h3>${changes ? "Every change is made" : buyQty ? "That's every card you own" : `That's all ${total} cards`}</h3>
      <p>${buyQty ? `${buyQty} more to buy, about ${money(buy.reduce((t, x) => t + (x.price || 0) * x.qty, 0))}.${canBuild ? " The deck can wait here until they arrive, or go in its box now." : ""}` : canBuild ? "Put it in a box and it goes on your shelf." : ""}</p>${built(" primary")}</section>` : "";
  const next = at && !stopLeft(b, at) && left ? stops.find(g => g !== at && stopLeft(b, g)) : null, hide = buildHidePulled;
  const rows = at ? at.items.filter(it => !(hide && tickOn(b, at, it))).map(it => pullRowHTML(at, it, tickOn(b, at, it), at.kind === "out" ? "" : gatherNote(at, it))).join("") : "";
  const swaps = at && at.kind === "indeck" && swapsBase(at.loc) != null;
  const list = at ? `${over ? "" : gatherDrawHTML(b, at, changes)}
      ${stops.length > 1 ? `<div class="gstops" role="group" aria-label="Which box">${stops.map((g, i) => `<button class="btn" data-stop="${i}" aria-pressed="${g === at}">${esc(stopName(g))} <b class="num">${stopLeft(b, g) || MARK.pass}</b></button>`).join("")}</div>` : ""}
      <div class="panel gather-list"><div class="section-head build-bar"><h3>${esc(at.title)} <span class="muted small num">${at.items.filter(it => tickOn(b, at, it)).length} of ${at.items.length} ${word}</span></h3>
          <label class="check small"><input type="checkbox" id="build-hidepulled"${hide ? " checked" : ""}> Hide ${word}</label></div>
        ${at.kind === "indeck" && !swaps ? `<p class="muted small">${at.deck && at.deck !== at.title ? `Your deck <strong>${esc(at.deck)}</strong>. Take these from it, or swap in other cards.` : "Take these from that deck, or swap in other cards."}</p>` : ""}
        <div class="list">${rows || `<p class="muted small">All ${word}.</p>`}</div></div>
      ${next ? `<button class="btn wide" data-stop="${stops.indexOf(next)}">Next: ${esc(stopName(next))}</button>` : ""}` : over ? "" : `<div class="panel"><p class="muted">${changes ? "No changes from your deck yet." : "Nothing in this deck is in your collection yet."}</p></div>`;
  const buyHTML = buyPanelHTML(b);
  const main = `${b.hotswap ? hsAssembleHTML(b) : ""}${finish}${over && buyQty ? buyHTML : ""}${over && at ? `<details class="panel" id="gather-done"><summary class="section-head"><h3>${changes ? "What you moved" : "What you found"}</h3><span class="muted small num">${done}</span></summary>${list}</details>` : list}
      ${over ? "" : built("")}
      ${changes && own && deckStatus(b) === "built" && box ? `<div class="actions"><button class="btn" id="build-update-box">Update box in collection</button></div><p class="muted small">Makes every change at once, if you've already swapped the cards. It asks where the new ones came from.</p>` : ""}
      ${odd.length ? `<div class="panel" id="gather-odd"><h3>Not cards</h3><p class="muted small">Names in the list that aren't cards in today's data: ${odd.map(it => esc(it.name)).join(", ")}.</p></div>` : ""}
      ${here && here.items.length ? `<details class="panel" id="gather-here"><summary class="section-head"><h3>${gathering ? "Already gathered" : `Already in ${esc(locName(home))}`}</h3><span class="muted small num">${groupQty(here)}</span></summary>${groupsHTML([here])}</details>` : ""}
      ${b.hotswap ? hsSwapsPanelHTML(b) : ""}
      ${tokensHostHTML("build")}`;
  const side = `${over && buyQty ? wishPanelHTML(b) : buyHTML + wishPanelHTML(b)}${keepOfferHTML()}${clearGatherHTML(b, done, own)}<p class="muted small" id="gather-note">${own ? `A tick moves that card ${home ? `in or out of <strong>${esc(locName(home))}</strong>` : "into this deck's own place"} in your collection. Untick it to send it back; Recent changes keeps every tick.` : "These ticks are only marks: this isn't your own collection."}${navigator.wakeLock ? " Your screen stays on while this list is open." : ""} To copy or download this list, use Actions.</p>`;
  return { main, side };
}

// "I have it" on the Buy list: bought cards go straight into the deck's place, as cards added by hand, with Undo.
const havePlace = b => (ownColl() && REC && !visiting() ? deckBox(b) || buildHome(b) : null);
$("#view-build").addEventListener("click", e => {
  const t = e.target.closest("button"), b = curBuild(); if (!t || !b) return; const ds = t.dataset;
  if (ds.stop != null) {
    const g = gatherGroups(b).filter(x => x.kind !== "missing" && x.kind !== "here")[+ds.stop]; if (!g) return;
    const seen = !!($("#gather-done") || {}).open;   // looking through what was found: the fold stays open from box to box
    STOP = { id: b.id, key: gatherKey(g) }; renderBuild(); if (seen && $("#gather-done")) $("#gather-done").open = true;
    const on = $(".gstops [aria-pressed=true]"); if (on) { on.focus({ preventScroll: true }); on.scrollIntoView({ block: "nearest", inline: "center" }); }
    const d = $("#view-build .gdraw"); if (d && d.getBoundingClientRect().top < 0) bringUp(d);
  } else if (ds.stripAll != null) { STRIP_ALL = b.id; renderBuild(); }
  else if (ds.have != null) { const place = havePlace(b), x = buyList(b).find(y => y.name === ds.have); if (place && x) addCardsHere([{ name: x.name, qty: x.qty }], place); }
  else if (ds.openDeck) { if (BUILDS.some(d => d.id === ds.openDeck)) { if (ds.openDeck !== CUR) openYourDeck(ds.openDeck); else window.scrollTo({ top: 0 }); } }
  else if (ds.openBox) openYourDeck(deckBuild(ds.openBox).id);
});

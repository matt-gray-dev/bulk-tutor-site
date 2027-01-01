"use strict";
// Bulk Tutor, the page's script, part "artworks": a card's artworks and printings, with yours marked (0.127.0).
// index.html loads these files in order, after engine.js; they are plain scripts sharing one global scope.

// ------------------------------------------------------------ a card's artworks
// Matt, Dec 31: "it would be cool to view alternate artwork/printings for a given card, with a small indicator of which
// ones a user owns"; the gallery is his pick of three mock-ups. One row in a card's details opens a page of the sheet
// with one picture per artwork, yours first; an artwork opens its printings. The mark is under a picture, never on it
// (Scryfall's image guidelines). A card with one artwork, or data without the files, shows nothing.
const ART_FILES = new Map();   // file number -> "loading" | "failed" | {normalized name: its artworks}
// A card's artworks when they are here, else null; asks for their file the first time, and again after a failure.
function artRows(name) {
  const n = FILES().prints; if (!n || !DATA) return null;
  const b = printShard(name, n), got = ART_FILES.get(b);
  if (got && typeof got === "object") return got[norm(name)] || null;
  if (got !== "loading") {
    ART_FILES.set(b, "loading");
    dataFetch(dataUrl(`prints/${String(b).padStart(2, "0")}.json`), undefined, false).then(r => (r.ok ? r.json() : null))
      .then(j => { ART_FILES.set(b, j && typeof j === "object" ? j : "failed"); if (j) paintArts(); }).catch(() => ART_FILES.set(b, "failed"));
  }
  return null;
}
const ownMarkHTML = words => `<span class="own-mark">${icon("i-owned")}${words}</span>`;
const ownedWords = q => `Owned${q > 1 ? ` <span class="num">×${q}</span>` : ""}`;
const artSet = p => `${setName(p.set)}${p.year ? `, ${p.year}` : ""}`;
// The row in a card's details: a few of the other artworks (yours first), how many there are and how many are yours.
function artRowHTML(name, pid) {
  const rows = artRows(name); if (!rows) return "";
  const { arts } = cardArts(name, rows), mine = arts.filter(a => a.qty).length;
  const shown = String(pid || sidFor(name) || defaultId(name) || "").replace(/-/g, "");
  const others = arts.filter(a => !a.prints.some(p => p.id === shown)).slice(0, 3);
  return `<button class="art-go" data-arts-open="${esc(name)}"><span class="art-fan" aria-hidden="true">${others.map(a => `<span class="cimg" data-artp><img src="${esc(directImg(uuid(artFace(a).id), "small"))}" alt="" decoding="async"></span>`).join("")}</span>
    <span class="art-go-t"><strong>${arts.length} artworks</strong>${mine ? ownMarkHTML(`${mine} owned`) : ""}</span><span class="art-go-i" aria-hidden="true">${MARK.go}</span></button>`;
}
// Every artwork of a card, or (`at`, its place in the file) one artwork and its printings.
let openArts = function (name, at = null) {
  const rows = artRows(name) || [], { arts, loose } = cardArts(name, rows), a = at == null ? null : arts.find(x => x.n === at);
  SHEET_NOW = { arts: name, at };
  if (!printsWanted) { printsWanted = true; loadPrintings(); }   // the sets' names and the prices, when the collection hasn't asked for them
  $("#sheet-body").innerHTML = sheetBarHTML() + (a ? artPageHTML(name, a) : artGalleryHTML(name, arts, loose));
};
function artGalleryHTML(name, arts, loose) {
  const mine = arts.filter(a => a.qty), rest = arts.filter(a => !a.qty);
  const tile = a => {
    const p = artFace(a);
    return `<button class="ctile" data-arts-at="${a.n}" data-card="${esc(name)}"><span class="cimg" data-artp data-name="${esc(artSet(p))}"><img src="${esc(directImg(uuid(p.id), saveData() ? "small" : "normal"))}" alt="${esc(name)}" loading="lazy" decoding="async"></span>${a.qty ? ownMarkHTML(ownedWords(a.qty)) : ""}<span class="ccap">${esc(artSet(p))}</span></button>`;
  };
  const part = (title, list) => (list.length ? `<div class="art-sec"><h3>${title}</h3><div class="cgrid">${list.map(tile).join("")}</div></div>` : "");
  return `<div class="sheet-info wide arts"><h2>${esc(name)}</h2><p class="muted">${arts.length} artworks. Tap one for its printings.</p>
    ${loose ? `<p class="muted small" data-arts-loose>${loose === 1 ? "One of your copies doesn't say which printing it is, so it isn't" : `${loose.toLocaleString()} of your copies don't say which printing they are, so they aren't`} marked here.</p>` : ""}
    ${part("Owned", mine)}${part(mine.length ? `The other ${rest.length.toLocaleString()}` : "All of them", rest)}</div>`;
}
function artPageHTML(name, a) {
  const face = artFace(a), id = uuid(face.id), drew = printArtists(name, face.set, face.cn).map(artistName).filter(Boolean);
  if (drew.length) PRINT_ARTIST.set(id, drew.join(" & "));   // so nothing looks it up
  const prints = [...a.prints].sort((x, y) => !!y.own.length - !!x.own.length || (x.year < y.year) - (x.year > y.year));
  const row = p => {
    const cost = printPrice(p.set, p.cn);
    return `<li><span>${esc(setName(p.set))} <span class="muted"><span class="num">#${esc(p.cn)}</span>${p.year ? ` · ${p.year}` : ""}</span></span><span class="art-cost">${cost ? `${money(cost.price)}${cost.finish ? ` <span class="muted">${cost.finish}</span>` : ""}` : ""}</span>${p.own.map(e => `<span class="art-own">${ownMarkHTML(ownedWords(e.qty))}${e.foil ? ` <span class="muted">${e.foil === "etched" ? "etched foil" : "foil"}</span>` : ""} ${locIconHTML(e.loc, e.inDeck, null, "sm")}${esc(locName(e.loc))}</span>`).join("")}</li>`;
  };
  return `${sheetPicHTML(name, id)}<div class="sheet-info arts"><h2>${esc(name)}</h2>
    <p class="small muted" data-artk data-name="${esc(name)}" data-pid="${esc(id)}">${artistHTML(name, id)}</p>
    <p>${a.qty ? ownMarkHTML(`You own <span class="num">${a.qty}</span>`) : `<span class="muted">Not in your collection</span>`}</p>
    <div class="art-sec"><h3>${prints.length === 1 ? "Its one printing" : `${prints.length.toLocaleString()} printings with this art`}</h3><ul class="art-prints">${prints.map(row).join("")}</ul></div></div>`;
}
openArts = withFocus(openArts, "#sheet");
// The file, the sets' names or the prices arrived: the row in an open card's details, or the page in view, in place.
function paintArts() {
  const dlg = $("#sheet"); if (!dlg || !dlg.open) return;
  dlg.querySelectorAll("[data-arts]").forEach(el => { if (!el.innerHTML) el.innerHTML = artRowHTML(el.dataset.name, el.dataset.pid); });
  if (SHEET_NOW && SHEET_NOW.arts) { const top = dlg.scrollTop; openArts(SHEET_NOW.arts, SHEET_NOW.at); dlg.scrollTop = top; }
}
// A picture here that doesn't load says its set in its place (in the row, it goes).
document.addEventListener("error", e => {
  const el = e.target && e.target.tagName === "IMG" && e.target.closest("[data-artp]"); if (!el) return;
  if (el.dataset.name) el.innerHTML = `<span class="cph">${esc(el.dataset.name)}</span>`; else el.remove();
}, true);
document.addEventListener("click", e => {
  const t = e.target.closest && e.target.closest("[data-arts-open], [data-arts-at]"); if (!t) return;
  if (t.dataset.artsOpen != null) sheetGo(() => openArts(t.dataset.artsOpen), true);
  else sheetGo(() => openArts(t.dataset.card, +t.dataset.artsAt), true);
});

"use strict";
// Bulk Tutor, the page's script, part "sentence": New deck's "From your cards": a sentence to fill in, and the plans that fit it.
// index.html loads these files in order, after engine.js; they are plain scripts sharing one global scope.

// ------------------------------------------------------------ the sentence (0.113.0)
// Matt, Dec 25, from the mock-ups: "A, but with a consistent structure to the sentences", then "Looks great!". Four words to
// tap, each a sheet of choices, and under them every plan that fits (engine deckPlans), best first; a plan opens its
// draft (generator.js). It takes the place of "What can I build?". Two more words since 0.114.0, the format and what the deck may
// be worth: they go on into the draft, so they are GEN's (format, worth) and not SAY's.
// cmd: a commander's name; style: a playstyle's id; tag: a theme's name or "type:Ninja"; colors: letters, an exact match.
const SAY_SHOWN = 8;
const sayFresh = () => ({ cmd: "", style: "", tag: "", colors: "", shown: SAY_SHOWN, tab: null });
let SAY = sayFresh();
// Colors by Magic's names for them (Matt, 12:55: "could you make the selected colors read as Magic's terms for each combo?").
const COLOR_WORDS = { W: "mono-white", U: "mono-blue", B: "mono-black", R: "mono-red", G: "mono-green",
  WU: "Azorius", UB: "Dimir", BR: "Rakdos", RG: "Gruul", WG: "Selesnya", WB: "Orzhov", UR: "Izzet", BG: "Golgari", WR: "Boros", UG: "Simic",
  WUG: "Bant", WUB: "Esper", UBR: "Grixis", BRG: "Jund", WRG: "Naya", WBG: "Abzan", WUR: "Jeskai", UBG: "Sultai", WBR: "Mardu", URG: "Temur",
  WUBR: "non-green", UBRG: "non-white", WBRG: "non-blue", WURG: "non-black", WUBG: "non-red", WUBRG: "five-color" };
const wubrg = x => COLORS.filter(c => x.includes(c)).join("");
const colorWord = x => COLOR_WORDS[wubrg(x)] || "any colors";
const formatWord = f => (f === PAUPER ? FORMAT_NAMES[PAUPER] : FORMAT_NAMES.commander);
const tagWord = t => t.replace(/^type:/, "");
const sayAsked = () => ({ useDecks: GEN.useDecks, format: GEN.format, commander: SAY.cmd, style: SAY.style, tag: SAY.tag, colors: SAY.cmd ? "" : SAY.colors });
const sayAny = () => !!(SAY.cmd || SAY.style || SAY.tag || SAY.colors || GEN.format || GEN.worth);
// Said wherever a count leaves out the cards that are in your decks.
const outsideDecks = () => (GEN.useDecks || !deckCount() ? "" : " outside your decks");

function sayHTML() {
  const word = (k, text) => `<button class="say-word" data-say="${k}" aria-haspopup="dialog">${esc(text)}<span class="fold-mark"></span></button>`;
  const style = styleOf(SAY.style), st = style ? style.name.toLowerCase() : "any";
  return `<p class="say">Build me a ${word("format", formatWord(GEN.format))} deck led by ${word("cmd", SAY.cmd || "any commander")}, with ${style ? (/^[aeiou]/.test(st) ? "an " : "a ") : ""}${word("style", st)} style, about ${word("tag", SAY.tag ? tagWord(SAY.tag) : "anything")}${SAY.cmd ? "" : ` in ${word("colors", colorWord(SAY.colors))}`}, worth ${word("worth", lcFirst(worthWord(GEN.worth)))}.</p>`;
}
// One plan: its name, whose it is, its line, and how many of its cards you have. A commander with no plans is a row of its own.
function sayRowHTML(x) {
  const list = listOf(x.name) && { ways: formatWaysOf(listOf(x.name), GEN.format) }, short = x.fit && x.fit.short, notes = [x.fit && x.fit.inDeck ? `It's in ${x.fit.inDeck}.` : "", x.fit ? "" : "Not in your collection.", short ? `Not enough cards for a full deck (${short} short).` : ""].filter(Boolean).join(" ");
  const who = `${esc(x.name)} ${pips(x.colors)}`;
  if (!x.way) return `<button class="say-row" data-gen-pick="${esc(x.name)}" data-way=""><strong>${SAY.cmd ? "Usual deck" : who}</strong><span>${SAY.cmd ? `${who}<br>` : ""}<span class="muted">${
    list && list.ways.length ? `<b>Usual.</b> The best cards you own for ${esc(x.name.split(",")[0])}, with no single plan leading.` : x.fit ? esc(fitLine(x.fit)[0].toUpperCase() + fitLine(x.fit).slice(1)) : ""}${x.fit && !(list && list.ways.length) ? "" : ` ${esc(notes)}`}</span></span></button>`;
  return `<button class="say-row" data-gen-pick="${esc(x.name)}" data-way="${esc(x.way.name)}"><strong>${esc(x.way.name)}</strong><span>${who}<br><span class="muted"><b>${esc(wayTagWords(x.way, list.ways))}.</b> ${esc(x.way.plan.replace(/\.$/, ""))}. ${esc(notes)}</span></span><span class="say-own"><span class="num">${x.have}</span><small>of ${x.way.cards.size}</small></span></button>`;
}
function sayListHTML() {
  if (GEN.format && !legalReady()) {   // who can lead and what counts as a common: legal.json, asked for once
    loadLegal();
    if (legalState !== "loading") return `<p>The Pauper Commander rules didn't load. Reload the page to try again, or change the format above.</p>`;
  }
  if (listsState === "loading" || (GEN.format && !legalReady())) return `<p class="muted">Looking through your commanders…</p>`;
  const list = deckPlans(sayAsked()), n = list.length;
  if (!n) return `<p>${sayAny() ? `None of your commanders have a plan like that${!SAY.cmd && SAY.colors ? ` in ${esc(colorWord(SAY.colors))}` : ""}. Change one of the words above.` : "None of your cards can be a commander yet. Tap “any commander” to search for one."}</p>`;
  return `<div><h3>${n === 1 ? "1 deck fits" : `${n.toLocaleString()} decks fit, best first`}</h3>
      ${list.some(x => x.way) ? `<p class="small muted">The number is how many of the plan's key cards you own${outsideDecks()}.</p>` : ""}</div>
    <div class="panel say-list" id="fit-list">${list.slice(0, SAY.shown).map(sayRowHTML).join("")}</div>
    ${n > SAY.shown ? `<div class="actions"><button class="btn" data-say-more>Show more</button></div>` : ""}`;
}
// A commander who can't lead a deck of the format chosen leaves the sentence, once the format's rules are in to say so.
function sayLeader() {
  const i = SAY.cmd ? LOOKUP.get(norm(SAY.cmd)) : null;
  if (i == null || (GEN.format && !legalReady()) || canLead(i, DATA.cards[i], GEN.format)) return;
  toast(`${SAY.cmd} can't lead a ${formatWord(GEN.format)} deck${GEN.format ? ": only an uncommon creature can" : ""}`); SAY.cmd = "";
}
function sayPanelHTML() {
  if (!DATA || !hasFlags()) return "";
  sayLeader();
  return `<div class="say-panel" id="what-can">${sayHTML()}
      <div class="actions"><button class="btn" data-say-lucky>Surprise me</button>${sayAny() ? `<button class="btn link" data-say-clear>Clear</button>` : ""}</div>
      ${fitDecksOfferHTML()}
      <label class="check"><input type="checkbox" data-gen="decks"${GEN.useDecks ? " checked" : ""}> Also count cards that are in your other decks</label>
      ${sayListHTML()}${genKeptHTML()}</div>`;
}

// ------------------------------------------------------------ a word's sheet
let SAY_ASK = "", SAY_Q = "";
const sayHas = k => (k === "format" || k === "worth" ? String(GEN[k]) : SAY[k]);
const sayOpt = (k, v, name, small = "") => `<button class="say-opt" data-say-set="${k}" data-val="${esc(v)}" aria-pressed="${sayHas(k) === v}"><b>${esc(name)}</b>${small ? `<small>${small}</small>` : ""}</button>`;
const plansWord = n => `${n} ${n === 1 ? "plan" : "plans"}`;
const SAY_TITLES = { cmd: "Commander", style: "Playstyle", tag: "Theme or creature type", colors: "Colors", format: "Format", worth: "What the deck is worth" };
// Your commanders by name; typing looks through every commander there is, yours first.
function sayCommanders(q) {
  const nq = norm(q), mine = buildableCommanders({ useDecks: GEN.useDecks, format: GEN.format }).filter(x => norm(x.name).includes(nq)).sort((a, b) => a.name.localeCompare(b.name)), had = new Set(mine.map(x => x.name)), more = [];
  if (nq) DATA.cards.forEach((c, i) => { if (canLead(i, c, GEN.format) && !had.has(c[0]) && norm(c[0]).includes(nq) && legalCard(c)) more.push(c); });
  const small = (name, colors, away) => { const n = formatWaysOf(listOf(name), GEN.format).length; return `${pips(colors)} ${[n ? plansWord(n) : "", away ? "not in your collection" : ""].filter(Boolean).join(" · ")}`; };
  const rows = mine.map(x => sayOpt("cmd", x.name, x.name, small(x.name, x.colors))).concat(more.sort((a, b) => (a[6] || 1e9) - (b[6] || 1e9)).slice(0, 30).map(c => sayOpt("cmd", c[0], c[0], small(c[0], c[1], true))));
  return (nq ? "" : sayOpt("cmd", "", "Any commander")) + (rows.join("") || `<p class="muted">No commanders match.</p>`);
}
function sayTags(q) {
  const all = planTags({ useDecks: GEN.useDecks, commander: SAY.cmd, format: GEN.format }).filter(([t]) => norm(tagWord(t)).includes(norm(q))), types = all.filter(([t]) => /^type:/.test(t)), themes = all.filter(([t]) => !/^type:/.test(t));
  const group = (title, l) => (l.length ? `<h3>${title}</h3>${l.map(([t, n]) => sayOpt("tag", t, tagWord(t), plansWord(n))).join("")}` : "");
  return (q ? "" : sayOpt("tag", "", "Anything")) + (group("Themes", themes) + group("Creature types", types) || `<p class="muted">Nothing matches.</p>`);
}
const sayOptsHTML = () => (SAY_ASK === "cmd" ? sayCommanders(SAY_Q) : sayTags(SAY_Q));
function sayColorsHTML() {
  return `<div class="say-colors" role="group" aria-label="Colors">${COLORS.map(c => `<button class="opt pip-opt" data-say-color="${c}" aria-pressed="${SAY.colors.includes(c)}" aria-label="${COLOR_NAMES[c]}">${pip(c)}</button>`).join("")}</div>
    <p role="status"><strong>${SAY.colors ? esc(colorWord(SAY.colors)[0].toUpperCase() + colorWord(SAY.colors).slice(1)) : "Any colors"}</strong><br><span class="small muted">${SAY.colors ? "Commanders with exactly these colors." : "Pick the colors your commander should have."}</span></p>
    <div class="actions"><button class="btn primary" data-say-close>Done</button>${SAY.colors ? `<button class="btn link" data-say-color="">Any colors</button>` : ""}</div>`;
}
function openSay(k) {
  SAY_ASK = k; SAY_Q = "";
  const find = { cmd: "Search commanders", tag: "Search themes and creature types" }[k];
  $("#saysheet-body").innerHTML = `<div class="sheet-bar"><h2 id="saysheet-title" tabindex="-1" autofocus>${SAY_TITLES[k]}</h2><button class="icon sheet-x" data-say-close aria-label="Close">${MARK.remove}</button></div>
    ${find ? `<input type="search" id="say-q" placeholder="${find}" aria-label="${find}" autocomplete="off">` : ""}
    <div id="say-opts">${k === "format" ? sayOpt("format", "", FORMAT_NAMES.commander, "A legendary creature leads 99 other cards, one of each.") + sayOpt("format", PAUPER, FORMAT_NAMES[PAUPER], "An uncommon creature leads, and every other card has been printed as a common.")
      : k === "worth" ? WORTHS.map(n => sayOpt("worth", String(n), worthWord(n), WORTH_HINT(n))).join("") : k === "style" ? [["", "Any"], ...PLAYSTYLES.map(x => [x.id, x.name])].map(([v, n]) => sayOpt("style", v, n, `${STYLE_HINTS[v].split(":")[0]}.`)).join("") : k === "colors" ? sayColorsHTML() : sayOptsHTML()}</div>`;
  openDlg($("#saysheet"));
}
function sayDraw(k) {
  SAY.shown = SAY_SHOWN; renderBuild();
  const w = k && $(`#view-build [data-say="${k}"]`); if (w) w.focus({ preventScroll: true });   // the word just filled in keeps the keyboard's place
}
$("#saysheet").addEventListener("close", () => { if (SAY_ASK === "colors") sayDraw("colors"); SAY_ASK = ""; });
$("#saysheet").addEventListener("input", e => { if (e.target.id === "say-q") { SAY_Q = e.target.value.trim(); $("#say-opts").innerHTML = sayOptsHTML(); } });
$("#saysheet").addEventListener("click", e => {
  const dlg = $("#saysheet"), t = e.target.closest("button");
  if (e.target === dlg || (t && t.hasAttribute("data-say-close"))) return closeDlg(dlg);
  if (!t) return;
  if (t.dataset.sayColor != null) {
    const c = t.dataset.sayColor; SAY.colors = !c ? "" : SAY.colors.includes(c) ? SAY.colors.replace(c, "") : wubrg(SAY.colors + c);
    $("#say-opts").innerHTML = sayColorsHTML(); const f = $(`#say-opts [data-say-color="${c}"]`) || $("#say-opts [data-say-color]"); f.focus(); return;
  }
  if (t.dataset.saySet) { const k = t.dataset.saySet, v = t.dataset.val; if (k === "format") GEN.format = v; else if (k === "worth") GEN.worth = +v; else SAY[k] = v; closeDlg(dlg); sayDraw(k); }
});
$("#view-build").addEventListener("click", e => {
  const t = e.target.closest("[data-say], [data-say-more], [data-say-lucky], [data-say-clear], [data-new-tab]"); if (!t) return;
  if (t.dataset.say) return openSay(t.dataset.say);
  if (t.dataset.newTab) { SAY.tab = t.dataset.newTab; renderBuild(); const f = $(`[data-new-tab="${SAY.tab}"]`); if (f) f.focus({ preventScroll: true }); return; }
  if (t.hasAttribute("data-say-clear")) { SAY = { ...sayFresh(), tab: SAY.tab }; GEN.format = ""; GEN.worth = 0; return sayDraw("cmd"); }
  if (t.hasAttribute("data-say-more")) { const from = SAY.shown; SAY.shown += 40; renderBuild(); const f = document.querySelectorAll("#fit-list .say-row")[from]; if (f) f.focus({ preventScroll: true }); return; }
  // One of the best forty that fit, at random; the ones too short of cards for a full deck only when there is nothing else.
  const all = deckPlans(sayAsked()), whole = all.filter(x => !x.fit || !x.fit.short), from = (whole.length ? whole : all).slice(0, 40);
  if (!from.length) return toast("No deck fits those words yet");
  const x = from[Math.floor(Math.random() * from.length)]; genPick(x.name, x.way ? x.way.name : "");
});

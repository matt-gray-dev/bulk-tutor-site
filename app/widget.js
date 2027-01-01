"use strict";
// Bulk Tutor, the page's script, part "widget": New deck and Suggest swaps with Widget: he asks, digs and shows; the controls are one tap away.
// index.html loads these files in order, after engine.js; they are plain scripts sharing one global scope.

// ------------------------------------------------------------ with Widget (0.124.0; version 2, piece 5)
// Matt, Dec 26: "two different presentations of the same underlying system". Widget (the critter in the box) talks here and
// nowhere else, and does nothing a person couldn't do with the controls: his decks are the sentence's plans (sentence.js,
// engine deckPlans), the deck he shows is the draft (generator.js, GEN), his swaps are Suggest swaps' (tune.js, engine
// tunePlan). So "Show all the controls" is the same deck with the same answers, and back again. The look is the
// "Your shelf" mock-up (Dec 29). Each screen opens the way it was last left: `bt.guide.new`, `bt.guide.tune` ("all": the
// controls), Widget the first time.
const guided = k => store.get(`bt.guide.${k}`) !== "all";
const guideSet = (k, on) => store.set(`bt.guide.${k}`, on ? "widget" : "all");
// found: he has dug, and three decks show. three: { key: what was asked, list: [{ name, way }] }. seen: what he has shown for it.
const digFresh = () => ({ found: false, three: null, seen: new Set(), again: false });
let DIG = digFresh();
// The swap on the screen for a deck: what bothers you (a TUNE_SYMPTOMS id), the cards passed over, and how many were made.
const fixFresh = id => ({ id, bother: "", no: new Set(), made: 0 });
let FIX = fixFresh(null);

const widgetSays = (text, small = false) => `<div class="wg-say${small ? " small" : ""}"><svg viewBox="0 0 2746 2072" aria-hidden="true"><use href="icons.svg#widget"/></svg><p id="wg-says" tabindex="-1">${text}</p></div>`;
const showAllHTML = (k, words = "Show all the controls") => `<button class="btn link wg-link" data-guide="${k}:all">${words}</button>`;
const askWidgetHTML = k => `<button class="btn ask-widget" data-guide="${k}:widget"><svg viewBox="0 0 2746 2072" aria-hidden="true"><use href="icons.svg#logo"/></svg>Ask Widget instead</button>`;
// After a tap that brings another of his lines, the line takes the focus, so it is read out and the keyboard starts there.
function widgetDraw(top = true) { renderBuild(); if (top) window.scrollTo({ top: 0 }); const el = $("#wg-says"); if (el) el.focus({ preventScroll: true }); }

// ---- New deck
// What was filled in with the controls and he doesn't ask about still counts, so it is said, and can be cleared.
function digExtraHTML() {
  const st = styleOf(SAY.style), l = [GEN.format ? formatWord(GEN.format) : "", st ? st.name.toLowerCase() : "", SAY.tag ? tagWord(SAY.tag) : "", GEN.worth ? lcFirst(worthWord(GEN.worth)) : "", GEN.useDecks && deckCount() ? "cards in your other decks count" : ""].filter(Boolean);
  return l.length ? `<p class="wg-extra"><span>Also asked for: ${esc(l.join(", "))}.</span> <button class="btn link" data-dig-clear>Clear</button></p>` : "";
}
const digLoading = () => { if (GEN.format && !legalReady()) loadLegal(); return listsState === "loading" || (GEN.format && !legalReady() && legalState === "loading"); };
function digAskHTML() {
  if (digLoading()) return `${widgetSays("Hang on, still digging through your commanders…")}<div class="wg-links">${showAllHTML("new")}</div>`;
  const fits = deckPlans(sayAsked()).length, any = fits || deckPlans({ ...sayAsked(), colors: "" }).length, offer = fitDecksOfferHTML(), lead = offer ? "" : " primary";
  const who = main => `<button class="btn wide${main}" data-say="cmd" aria-haspopup="dialog">I have a commander in mind</button>`;
  if (!any) return `${widgetSays(sayAny() ? "Don't see any commanders like that in here." : "No cards in here can be a commander. Name a commander, and I'll see what you have for them.")}${digExtraHTML()}${who(lead)}<div class="wg-links">${showAllHTML("new")}</div>`;
  return `${widgetSays("Pick some colors and I'll dig.")}${offer}
    <div class="wg-colors" role="group" aria-label="Colors">${COLORS.map(c => `<button data-dig-color="${c}" aria-pressed="${SAY.colors.includes(c)}" aria-label="${COLOR_NAMES[c]}">${pip(c)}</button>`).join("")}</div>
    <p class="wg-named" role="status">${SAY.colors ? `<strong>${esc(cap1(colorWord(SAY.colors)))}</strong> ${fits ? "" : "None of your commanders are exactly these colors."}` : `<span class="muted">Or I can pick.</span>`}</p>
    ${digExtraHTML()}
    <div class="wg-acts"><button class="btn wide${lead}" data-dig="go"${fits ? "" : " disabled"}>${SAY.colors ? "Dig for these" : "Surprise me"}</button>${who("")}</div>
    <div class="wg-links">${showAllHTML("new")}</div>`;
}
const plainDots = t => t.replace(/ · /g, ", ");   // the reasons the engine joins with a middle dot, as he would say them
const cap1 = t => (t ? t[0].toUpperCase() + t.slice(1) : "");
// Three decks to choose from: the best that fits and hasn't been shown, another commander's that plays another way, and a
// third, a jank one where there is one. With no colors to go by he picks among the best forty at random, as Surprise me does.
const digKey = x => `${x.name}|${x.way ? x.way.name : ""}`;
function digThree(next) {
  const asked = sayAsked(), key = JSON.stringify([asked, GEN.worth, CHANGE]), all = deckPlans(asked), whole = all.filter(x => !x.fit || !x.fit.short);
  if (!next && DIG.three && DIG.three.key === key) return DIG.three.list.map(k => all.find(x => digKey(x) === k)).filter(Boolean);
  if (DIG.three && DIG.three.key !== key) { DIG.seen = new Set(); DIG.again = false; }
  const from = whole.length ? whole : all; let left = from.filter(x => !DIG.seen.has(digKey(x)));
  DIG.again = !left.length && !!from.length; if (DIG.again) { DIG.seen = new Set(); left = from; }
  if (!SAY.cmd && !SAY.colors) { const best = left.slice(0, 40), k = Math.floor(Math.random() * best.length); left = [...best.slice(k), ...best.slice(0, k), ...left.slice(40)]; }
  const out = [], jank = x => !!x.way && (x.way.kind === "jank" || x.way.tags.includes("jank")), lead = x => (x.way ? x.way.tags[0] : ""), add = test => { const x = left.find(y => !out.includes(y) && test(y)); if (x) out.push(x); return !!x; };
  const other = x => SAY.cmd || !out.some(o => o.name === x.name), plays = x => !out.some(o => lead(o) === lead(x));
  add(x => !jank(x)) || add(() => true);
  add(x => !jank(x) && other(x) && plays(x)) || add(other) || add(() => true);
  add(x => jank(x) && other(x)) || add(x => other(x) && plays(x)) || add(other) || add(() => true);
  out.forEach(x => DIG.seen.add(digKey(x)));
  DIG.three = { key, list: out.map(digKey) };
  return out;
}
function digFoundHTML() {
  if (digLoading()) return `${widgetSays("Digging…")}<div class="wg-links">${showAllHTML("new")}</div>`;
  const three = digThree(), more = three.length > 0 && deckPlans(sayAsked()).length > three.length, short = SAY.cmd ? esc(firstName(SAY.cmd)) : "";
  if (!three.length) return `${widgetSays("I dug through everything. Nothing in here fits all of that.")}${digExtraHTML()}<div class="wg-acts"><button class="btn wide primary" data-dig="ask">Ask for something else</button></div><div class="wg-links">${showAllHTML("new")}</div>`;
  const row = x => {
    const ways = x.way ? formatWaysOf(listOf(x.name), GEN.format) : [], title = x.way ? x.way.name : SAY.cmd ? "Usual deck" : x.name;
    const line = x.way ? `<b>${esc(wayTagWords(x.way, ways))}.</b> ${esc(x.way.plan.replace(/\.$/, ""))}.` : x.fit ? `${esc(plainDots(cap1(fitLine(x.fit))))}.` : `The best cards you own for ${esc(firstName(x.name))}.`;
    const own = [x.way ? `You own ${x.have} of its ${x.way.cards.size} key cards${outsideDecks()}.` : "", x.fit && x.fit.short ? `${x.fit.short} short of a full deck.` : ""].filter(Boolean).join(" ");
    return `<button class="wg-deck" data-gen-pick="${esc(x.name)}" data-way="${esc(x.way ? x.way.name : "")}">${imgTag(x.name)}<span><strong>${esc(title)}</strong><span class="wg-who">${title === x.name ? "" : esc(x.name)} ${pips(x.colors)}</span><span class="wg-plan">${line}</span>${own ? `<span class="wg-own">${own}</span>` : ""}</span></button>`;
  };
  const says = DIG.again ? "That's all I could find. Here are the first ones again." : three.length === 1 ? "Only found one." : SAY.cmd ? `Here's what I'd build around ${short}.` : "How about these?";
  return `${widgetSays(says)}${digExtraHTML()}<div class="wg-decks">${three.map(row).join("")}</div>
    <div class="wg-acts">${more ? `<button class="btn wide" data-dig="again">Dig again</button>` : ""}</div><div class="wg-links">${showAllHTML("new")}</div>`;
}
const digPanelHTML = () => `<div class="wg" id="what-can">${DIG.found ? digFoundHTML() : digAskHTML()}</div>`;

// The deck he dug out: the draft, told by four cards you have for it and the box each is in. Cards of the plan come first, and
// among them the ones you are likely to have forgotten: not the hundreds of cards everyone plays.
const FOUND_MAX = 4, FOUND_KNOWN = 350;
function digCards(d) {
  const list = listFor(d.opts), cmds = new Set(GEN.cmds.map(norm)), rank = i => { const c = list && list.cards.get(i); return c ? c.rank || 0 : 0; };
  const all = d.res.cards.filter(c => !cmds.has(norm(c.name)) && !isBasic(c.name) && typeOf(c.name) !== "L").map(c => { const i = LOOKUP.get(norm(c.name)); return { name: c.name, i, st: cardStatus(c.name, 1), why: draftWhy(c.name, d, ""), pop: DATA.cards[i][6] || 1e9, known: (DATA.cards[i][6] || 1e9) <= FOUND_KNOWN, plan: !!d.way && d.way.cards.has(i) }; })
    .filter(x => x.st.kind === "free" || x.st.kind === "indeck");
  const score = x => (x.plan ? 8 : 0) + rank(x.i) + (x.why ? 2 : 0) - (x.known ? 5 : 0) + (x.st.kind === "free" ? 1 : 0);
  return all.sort((a, b) => score(b) - score(a) || a.pop - b.pop).slice(0, FOUND_MAX);
}
function digDeckHTML() {
  const ways = genWays(), d = GEN.wait ? null : genDraft(), way = genWay(), usual = !way, who = GEN.cmds.map(canonical), short = esc(firstName(who[0]));
  if (!d) return `<div class="wg">${widgetSays("Digging…")}</div>`;
  const cards = digCards(d), free = cards.every(x => x.st.kind === "free"), lack = !listFor(genOptsNow()) ? askHTML("commander", who.join(" + ")) : "";
  // Nothing of yours to point at: everything that fits is in your other decks (someone who brings only decks), or you own next to nothing.
  const ask = !cards.length && !GEN.useDecks && deckCount() > 0;
  const says = ask ? `Nothing free for ${short}. Want me to check your other decks?` : d.res.short ? `You're ${d.res.short} short of a full deck for ${short}${cards.length ? ", but look at these" : ""}.` : !cards.length ? `Here's a deck for ${short}.` : free ? `Found a few free cards for ${short}.` : `Found a few cards for ${short}. Some are in other decks though.`;
  const next = ways[(ways.indexOf(way) + 1) % (ways.length || 1)];
  return `<div class="wg">${widgetSays(says, true)}
    <div class="wg-head"><div><h2>${esc(way ? way.name : who.join(" + "))}</h2><p class="wg-who">${usual ? "" : who.map(esc).join(" + ")} ${pips([...identityOf(who)].join(""))}</p>
      <p>${way ? `<strong>${esc(wayTagWords(way, ways))}.</strong> ${esc(way.plan.replace(/\.$/, ""))}.` : `The best cards you own for ${short}, with no single plan leading.`}</p></div>
      <span class="front-lead" data-n="${Math.min(2, who.length)}">${who.slice(0, 2).map(n => `<button data-sheet="idea" data-card="${esc(n)}" aria-label="${esc(n)}">${imgTag(n)}</button>`).join("")}</span></div>
    ${lack}
    ${cards.length ? `<ul class="wg-cards">${cards.map(x => `<li><button data-sheet="idea" data-card="${esc(x.name)}">${imgTag(x.name)}<strong>${esc(x.name)}</strong><span class="wg-box">${subWhere(x.st)}</span>${x.why ? `<span class="wg-why">${esc(x.why)}</span>` : ""}</button></li>`).join("")}</ul>` : ""}
    <div class="wg-acts">${ask ? `<button class="btn wide primary" data-gen="decks-on">Count the cards in your decks</button>` : ""}${ways.length > 1 || (ways.length && usual) ? `<button class="btn wide" data-dig-way="${esc(next.name)}">Another way to build ${short}</button>` : ""}<button class="btn wide" data-guide="new:all">See every card and all the controls</button></div></div>
    <div class="draft-bar"><p id="draft-sum">${draftSumHTML(d)}</p><button class="btn${ask ? "" : " primary"}" data-gen="go"${GEN.busy ? " disabled" : ""}>Keep this deck</button></div>`;
}
// He has dug and what he found is where Back goes: only while New deck is his and his half is the one open.
const digFinds = () => DIG.found && guided("new") && newTab() === "cards";
// A hot-swap is two or three decks at once and a partner is searched for: both are the controls' alone.
const digShows = () => guided("new") && !GEN.hs && !GEN.partner;

// ---- Suggest swaps
// The next swap for what bothers you: the engine's own, asked again (and so for other cards) while every one of them was passed over.
const FIX_MOST = 6;
function fixNext(b) {
  const steps = []; let had = -1, plan = null;
  while (steps.length < FIX_MOST) {
    steps.push({ symptom: FIX.bother }); plan = tunePlan(b, steps, {});
    const i = plan.swaps.findIndex(s => !FIX.no.has(norm(s.in)));
    if (i >= 0) return { plan, steps, i, swap: plan.swaps[i] };
    if (plan.swaps.length <= had) break;   // nothing more to find
    had = plan.swaps.length;
  }
  return { plan, steps, i: -1, swap: null };
}
const fixBothers = b => { const o = buildOpts(b); return TUNE_SYMPTOMS.filter(x => x.id !== "theme" || o.themes || (o.tribes || []).length); };
const canFix = b => !!(DATA && hasRoles() && b && b.commanders.length);
function fixHTML(b) {
  if (FIX.id !== b.id) FIX = fixFresh(b.id);
  if (combosState === "idle") loadCombos().then(() => { TUNE_CACHE.clear(); if (view === "build" && buildMode === "tune") renderBuild(); }).catch(() => {});
  const bothers = fixBothers(b), on = bothers.find(x => x.id === FIX.bother);
  if (!on) return `<div class="wg">${widgetSays("Something need tuning?")}
      <div class="wg-asks">${bothers.map(x => `<button data-bother="${x.id}">${esc(x.label)}</button>`).join("")}${canChange(b) ? `<button data-change="open">Nothing. I want a different plan</button>` : ""}</div>
      <div class="wg-links">${showAllHTML("tune")}</div></div>`;
  const { plan, swap } = fixNext(b), made = FIX.made, box = deckBox(b), enough = on.ops().length;
  const madeHTML = made ? `<p class="wg-made" role="status"><strong>${made} ${made === 1 ? "swap" : "swaps"} made.</strong>${box && ownColl() ? " The deck's page says which cards to move." : ""}</p>` : "";
  const other = `<button class="btn link wg-link" data-bother="">Something else bothers me</button>`;
  if (!swap) {
    const notes = [...new Set(plan.notes.map(x => x.text))];
    return `<div class="wg">${widgetSays(made || FIX.no.size ? "That's all I have for that." : "I dug through everything free. Nothing beats what's in there.")}${madeHTML}
      ${notes.map(x => `<p class="small">${esc(x)}</p>`).join("")}<div class="wg-acts"><button class="btn wide" data-bother="">Something else bothers me</button></div><div class="wg-links">${showAllHTML("tune")}</div></div>`;
  }
  const says = made >= enough ? "That should help. One more, if you want." : made || FIX.no.size ? "How about this one?" : "Try this.";
    // Why, in a line each: what the card doesn't do for this deck (not that it "scores lowest", which says nothing), and what the new one does.
  const outWhy = isBasic(swap.out) ? swap.outWhy : explainCard(b, swap.out, "out", swap.cutSpec).filter(x => !/^(scores lowest|EDHREC|in )/.test(x)).slice(0, 2).map(cap1).join(". ") || swap.outWhy;
  const inWhy = swap.inWhy || explainCard(b, swap.in, "in", swap.addSpec)[0] || swap.label;
  const card = (side, name, where, text) => `<li><button data-sheet="idea" data-card="${esc(name)}">${imgTag(name)}<strong><span class="wg-side">${side}</span> ${esc(name)}</strong>${where ? `<span class="wg-box">${where}</span>` : ""}${text ? `<span class="wg-why">${esc(plainDots(cap1(text)))}</span>` : ""}</button></li>`;
  return `<div class="wg">${widgetSays(says)}<p class="wg-bother">${esc(on.label)}</p>${madeHTML}
      <ul class="wg-cards wg-swap">${card("Out:", swap.out, "", outWhy)}${card("In:", swap.in, subWhere(swap.inSt), inWhy)}</ul>
      <div class="wg-pair"><button class="btn" data-ask="no">Another</button><button class="btn primary" data-ask="yes">Swap them</button></div>
      <div class="wg-links">${other}${showAllHTML("tune")}</div></div>`;
}
// One swap, written at once as Suggest swaps writes its ticked ones, with the same Undo.
function fixSwap() {
  const b = curBuild(), { plan, steps, i, swap } = fixNext(b); if (!swap) return;
  const before = tuneApply(b, plan, new Set(plan.swaps.map((_, k) => k).filter(k => k !== i)), steps), id = b.id;
  FIX.made++; HISTORY_WHY = "Tuned: 1 swap"; saveBuilds(); widgetDraw();
  toast(`Swapped ${swap.out} for ${swap.in}`, "Undo", () => {
    const x = BUILDS.find(y => y.id === id); if (!x) return;
    x.cards = before.cards; x.why = before.why; if (before.targets) x.targets = before.targets; else delete x.targets;
    if (FIX.id === id && FIX.made) FIX.made--;
    TUNE_CACHE.clear(); saveBuilds(); rerenderCurrent();
  });
}

$("#view-build").addEventListener("click", e => {
  const t = e.target.closest("[data-guide], [data-dig], [data-dig-color], [data-dig-clear], [data-dig-way], [data-bother], [data-ask]"); if (!t) return;
  const ds = t.dataset;
  if (ds.guide) {
    const [k, to] = ds.guide.split(":"); guideSet(k, to === "widget");
    if (to === "widget" && k === "new") { GEN.hs = false; GEN.partner = false; if (!GEN.cmds.length) DIG = digFresh(); }
    if (to === "widget") return widgetDraw();
    renderBuild(); window.scrollTo({ top: 0 }); return navRecord();
  }
  if (ds.digColor) { SAY.colors = SAY.colors.includes(ds.digColor) ? SAY.colors.replace(ds.digColor, "") : wubrg(SAY.colors + ds.digColor); renderBuild(); $(`[data-dig-color="${ds.digColor}"]`).focus({ preventScroll: true }); return; }
  if (t.hasAttribute("data-dig-clear")) { SAY = { ...SAY, style: "", tag: "" }; GEN.format = ""; GEN.worth = 0; GEN.useDecks = false; return widgetDraw(false); }
  if (ds.dig === "ask") return digBack();
  if (ds.dig) { GEN.hs = false; if (ds.dig === "go") DIG = { ...digFresh(), found: true }; digThree(true); widgetDraw(); return navRecord(); }
  if (ds.digWay != null) { genPickWay(ds.digWay); return widgetDraw(); }
  if (ds.bother != null) { FIX = { ...fixFresh(CUR), bother: ds.bother, made: ds.bother ? 0 : FIX.made }; return widgetDraw(); }
  if (ds.ask === "no") { const { swap } = fixNext(curBuild()); if (swap) FIX.no.add(norm(swap.in)); return widgetDraw(false); }
  if (ds.ask === "yes") fixSwap();
});
// Back to the colors from what he found; a commander named goes too, since the colors say nothing beside one.
function digBack() { DIG = digFresh(); SAY.cmd = ""; widgetDraw(); navRecord(); }
// A commander named on the sheet (sentence.js): he digs for that one at once.
function digNamed() { if (!SAY.cmd) return false; GEN.hs = false; DIG = { ...digFresh(), found: true }; widgetDraw(); navRecord(); return true; }

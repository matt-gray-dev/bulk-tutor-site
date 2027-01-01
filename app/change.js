"use strict";
// Bulk Tutor, the page's script, part "change": the same choices on a deck you have: its plan on its screen, and Change.
// index.html loads these files in order, after engine.js; they are plain scripts sharing one global scope.

// ------------------------------------------------------------ the same choices on a deck you have (0.115.0)
// Matt, Dec 25, from the mock-ups he agreed ("Go ahead on step 4"): a deck says its plan, and "Change" opens the screen New
// deck's draft has (generator.js), with this deck on it as it stands. Choosing something works out which cards would make way
// (engine changeDeck) and "Save changes" is the first thing written, as one change with Undo. It took the place of the Tune
// tab's dials and Regenerate; what Tune did for a deck that isn't working in play is "Suggest swaps" (tune.js).
// While it is open (buildMode "change") GEN holds the deck's choices and GEN.edit:
//   { id, was: New deck's own GEN, put back on leaving, home: the deck's box, known: its plan was picked here, style: its
//   playstyle, base: its choices as opened, asked: make it again though nothing else was chosen, most: how many cards may
//   change (0: any), made: the last deck worked out, by key }
const changeDeckNow = () => (GEN.edit && BUILDS.find(x => x.id === GEN.edit.id)) || null;
// A list of yours nobody picked a plan for, until something is chosen: no plan is lit.
const changeUnasked = () => !!GEN.edit && !GEN.edit.known && !GEN.edit.asked && JSON.stringify(genChoice()) === GEN.edit.base;
// What can be changed this way: a deck with a commander and cards of yours to change it from. A hot-swap's versions are made
// together, so it keeps its own dials (tune.js).
const canChange = b => !!(DATA && hasFlags() && hasRoles() && b.commanders.length && !collEmpty() && !b.hotswap);
const CHANGE_MOST = [...OVERHAUL.steps, 0];
// A deck's plan → { known, o: the generator's options }. A deck led by another commander since it was generated has none.
function planOnDeck(b) {
  const src = b.source || {}, known = planChosen(b) && (!src.commanders || sameLead(src.commanders, b.commanders));
  return { known, o: buildOpts(known ? b : { ...b, source: { useDecks: src.useDecks } }) };
}
function changeStart(b) {
  if (!b || !canChange(b)) return false;
  if (GEN.edit && GEN.edit.id === b.id) return true;
  if (b.format === PAUPER && !pauperReady()) { loadLegal(); toast("Pauper Commander's rules are still loading. Try again in a moment"); return false; }
  const { known, o } = planOnDeck(b), was = GEN.edit ? GEN.edit.was : GEN, own = b.commanders.flatMap(n => { const c = cardOf(n); return c && c.length > 8 && c[7] & T.creature ? c[8] : []; });
  GEN = { ...genFresh(), cmds: o.commanders, themes: o.themes, tribes: [...o.tribes], tribeOptions: [...new Set([...o.tribes, ...own])], useDecks: o.useDecks, way: o.way || "", style: o.style, lean: o.lean, pop: o.pop,
    mana: o.mana || "", worth: o.worth || 0, format: b.format === PAUPER ? PAUPER : "", template: templateById(b.templateId) ? b.templateId : "", lands: (b.targets && b.targets.lands) || (known ? o.lands : chosenLands(b)) || 36 };
  GEN.edit = { id: b.id, was, home: ohHome(b), known, style: GEN.style, base: JSON.stringify(genChoice()), asked: false, made: null,
    most: (b.source || {}).kind === "generated" && deckStatus(b) === "idea" ? 0 : OVERHAUL.def };   // a deck you play, or brought, starts at few
  genPrep();
  return true;
}
// Left by any road, saved or not: New deck's own choices are back (workbench.js renderBuild asks at every draw).
function changeEnd() { if (GEN.edit) GEN = GEN.edit.was; }
function changeOpen() { if (changeStart(curBuild())) { buildMode = "change"; renderBuild(); window.scrollTo({ top: 0 }); } }
function changeLeave() { changeEnd(); buildMode = "list"; renderBuild(); window.scrollTo({ top: 0 }); }
// Everything chosen goes back to the deck as it is.
function changeOver() { const c = JSON.parse(GEN.edit.base); Object.assign(GEN, c); GEN.edit.asked = false; GEN.all = false; renderBuild(); }
const changeSaved = () => { const b = changeDeckNow(); return { res: { cards: b.cards, why: b.why || {} } }; };
// The deck on the screen: itself until something is chosen, then what the choices make of it.
function changeDraft() {
  const b = changeDeckNow(), e = GEN.edit, choice = genChoice(), opts = genDeckOpts(), tpl = templateById(GEN.template), now = { cmds: GEN.cmds.join("|"), choice, opts, tpl, way: genWay() };
  if (!e.asked && JSON.stringify(choice) === e.base) return { ...now, key: "", changed: false, res: { cards: b.cards, why: b.why || {}, swaps: 0 } };
  const key = JSON.stringify([choice, e.asked, e.most, e.home, b.updated, CHANGE]);
  if (!e.made || e.made.key !== key) {
    // The numbers tuning set for this deck stand, unless another template is what was chosen.
    const targets = { ...(sameShape() ? b.targets : {}), lands: GEN.lands };
    e.made = { ...now, key, changed: true, res: changeDeck(b, { ...opts, keep: b.keep || [], exclude: [...(b.notHere || []), ...sideOf(b).map(c => c.name)], targets, whyKept: b.why, template: tpl ? tpl.shape : null }, e.most) };
  }
  return e.made;
}
const sameShape = () => GEN.template === JSON.parse(GEN.edit.base).template;
// What a change does, in a few words: cards that make way for others, and cards a deck short of 100 gains.
function changeWord(d) {
  const b = changeDeckNow(), n = d.res.swaps, more = Math.max(0, d.res.cards.reduce((t, c) => t + c.qty, 0) - b.cards.reduce((t, c) => t + c.qty, 0));
  return [n ? `${n} ${n === 1 ? "card changes" : "cards change"}` : "", more ? `${n ? more : cardsWord(more)} added` : ""].filter(Boolean).join(", ") || "The same cards";
}
function changeDiffHTML(d) {
  const b = changeDeckNow(), e = GEN.edit;
  if (!d.changed) return `<div class="draft-diff as-is"><strong>Your deck as it is</strong><p class="small">${e.known ? "Choose something else to see which cards would change." : "Choose a plan to see which cards would change."}</p>
      ${e.known ? `<button class="btn" data-change="again">Build it again from today's cards</button>` : ""}</div>`;
  const from = deckMap(deckCards(b)), to = deckMap(d.res.cards.filter(c => !isComp(b, c.name))), diff = (x, y) => [...x].map(([n, q]) => [n, q - (y.get(n) || 0)]).filter(p => p[1] > 0).sort((p, q) => isBasic(p[0]) - isBasic(q[0]));
  const into = diff(to, from), out = diff(from, to), n = d.res.swaps, names = l => l.map(([c, q]) => `${q > 1 ? `${q} ` : ""}${c}`);
  const list = (title, l) => `<div><strong class="small">${title}</strong><ul>${names(l).map(c => `<li>${esc(c)}</li>`).join("")}</ul></div>`;
  const past = e.most && n > e.most ? `<p class="small">${d.opts.worth ? `${n} is the fewest that brings it to ${esc(money(d.opts.worth).replace(/\.00$/, ""))}.` : `${n} is the fewest that makes it a deck of 100 in its colors.`}</p>` : "";
  return `<div class="draft-diff"><div class="draft-diff-top"><strong>${changeWord(d)}</strong><button class="btn small" data-gen="undo">Start over</button></div>${past}
      ${into.length || out.length ? `${GEN.all ? `<div class="draft-inout">${list("In", into)}${list("Out", out)}</div>` : `<p class="small">In: ${esc(names(into).slice(0, 3).join("; ")) || "none"}.<br>Out: ${esc(names(out).slice(0, 3).join("; ")) || "none"}.</p>`}
      <button class="btn link" data-gen="all" aria-expanded="${GEN.all}">${GEN.all ? "Show less" : "See every card in and out"}</button>` : ""}</div>`;
}
function changeMostHTML() {
  return `<p class="small"><strong>How many cards may change</strong> <span class="muted">${GEN.edit.most ? "The ones that help the plan most." : "As many as it takes: a new deck around the cards you kept."}</span></p>
      <div class="seg seg-fill" role="group" aria-label="How many cards may change">${CHANGE_MOST.map(n => `<button data-change-most="${n}" aria-pressed="${GEN.edit.most === n}">${n || "Fresh"}</button>`).join("")}</div>`;
}
// In the bar: how many change first, since that is what Save does.
const changeSumHTML = (d, n, mine, worth) => `<strong>${d.changed ? changeWord(d) : "No changes yet"}</strong><small>${[`${n} cards${d.res.short && d.changed ? `, ${d.res.short} short` : ""}`, mine ? "all yours" : "", worth ? `worth about ${worth}` : "", d.res.over ? `the closest your cards get to ${money(d.opts.worth).replace(/\.00$/, "")}` : ""].filter(Boolean).join(", ")}</small>`;
const CHANGE_KEEPS = ["cards", "why", "genShort", "alwaysMissing", "source", "templateId", "targets", "tuneOpts", "name"];
const PLAN_KEYS = ["commanders", "themes", "tribes", "useDecks", "lands", "pop", "mana", "style", "lean", "way", "worth", "format"];   // a source's, from buildOpts' own list
function changeSave() {
  const b = changeDeckNow(), d = changeDraft(); if (!b || !d.changed) return;
  const before = Object.fromEntries(CHANGE_KEEPS.map(k => [k, b[k] === undefined ? undefined : JSON.parse(JSON.stringify(b[k]))])), src = b.source || {}, { home, ...o } = d.opts;
  const put = (k, v) => { if (v === undefined || v === null) delete b[k]; else b[k] = v; };
  // A card that stays is the same entry in the same place; the new ones follow.
  const to = new Map(d.res.cards.map(c => [norm(c.name), c])), stay = b.cards.filter(c => to.has(norm(c.name))).map(c => ({ ...c, qty: to.get(norm(c.name)).qty })), had = new Set(stay.map(c => norm(c.name)));
  // Its name goes with its plan only while it is still the one it was generated with, and no place is named for it.
  const named = src.kind === "generated" && !buildHome(b) && !b.loc && b.name === genDeckName(buildOpts(b), templateById(b.templateId)), n = d.res.swaps;
  b.cards = [...stay, ...d.res.cards.filter(c => !had.has(norm(c.name))).map(c => ({ ...c }))];
  b.why = d.res.why; put("genShort", d.res.short || null); put("alwaysMissing", (d.res.alwaysMissing || []).length ? d.res.alwaysMissing : null);
  b.source = { ...Object.fromEntries(Object.entries(src).filter(([k]) => !PLAN_KEYS.includes(k))), ...o, ...(src.kind === "generated" ? {} : { chosen: true }) };
  if (sameShape()) { if (b.targets) b.targets = { ...b.targets, lands: GEN.lands }; }
  else if (d.tpl) { b.templateId = d.tpl.id; b.targets = { lands: GEN.lands, roles: Object.fromEntries(templateSlots(d.tpl.shape, identityOf(o.commanders))) }; }
  else { delete b.templateId; delete b.targets; }
  if (b.tuneOpts && b.tuneOpts.useDecks != null) b.tuneOpts = { ...b.tuneOpts, useDecks: o.useDecks };
  if (named) b.name = uniqueBuildName(genDeckName(o, d.tpl));
  TUNE_CACHE.clear(); GEN_IDEAS.clear(); TUNE = tuneFresh(b.id);
  const id = b.id;
  HISTORY_WHY = "Changed its plan"; b.updated = Date.now(); saveBuilds(); changeLeave();
  toast(n ? `Changed ${cardsWord(n)}` : "Saved its plan", "Undo", () => {
    const x = BUILDS.find(y => y.id === id); if (!x) return;
    for (const k of CHANGE_KEEPS) { if (before[k] === undefined) delete x[k]; else x[k] = before[k]; }
    TUNE_CACHE.clear(); GEN_IDEAS.clear(); HISTORY_WHY = "Changed its plan back"; x.updated = Date.now(); saveBuilds(); rerenderCurrent();
  });
}
// On the deck's own screen: its plan by name, what it is and "Change"; under it the way to swaps for one that isn't working.
function planPanelHTML(b) {
  if (!DATA || !hasRoles() || !b.commanders.length || collEmpty()) return "";
  const { known, o } = planOnDeck(b), ways = formatWaysOf(listFor(o), o.format), way = ways.find(x => x.name === o.way), st = styleOf(o.style), short = esc(firstName(b.commanders[0]));
  const mix = [planLabel(o), st ? st.name.toLowerCase() : ""].filter(Boolean).join(", ");
  const [name, line] = way ? [way.name, `<strong>${esc(wayTagWords(way, ways))}.</strong> ${esc(way.plan.replace(/\.$/, ""))}.`] : !known ? ["Your own list", ways.length ? `Pick one of ${ways.length + 1} plans for ${short} and see which cards would change.` : "Pick a theme or a playstyle and see which cards would change."]
    : ownPlan(o) && !st ? ["Usual deck", `The best cards you own for ${short}, with no single plan leading.`] : ["Your own mix", mix ? `${esc(mix[0].toUpperCase() + mix.slice(1))}.` : ""];
  const lands = (b.targets && b.targets.lands) || o.lands, say = known ? [hasPop() ? POP_NOTCHES[o.pop] : "", o.worth ? `worth ${lcFirst(worthWord(o.worth))}` : "any price", `${lands} lands`].filter(Boolean).join(", ") : "";
  return `<div class="panel plan-panel" id="plan-panel">${canChange(b) ? `<button class="plan-row" data-change="open"><strong>${esc(name)}</strong><span class="plan-act">Change</span></button>
      <p class="small">${line}${say ? ` <span class="muted">${esc(say)}.</span>` : ""}</p>` : ""}
      <button class="plan-row" data-buildmode="tune"><strong>Something not working in play?</strong><span class="plan-act">Suggest swaps</span></button></div>`;
}
document.addEventListener("click", e => {
  const t = e.target.closest && e.target.closest("[data-change], [data-change-most]"); if (!t) return;
  if (t.dataset.change === "open") return changeOpen();
  if (!GEN.edit) return;
  if (t.dataset.changeMost != null) GEN.edit.most = +t.dataset.changeMost;
  else GEN.edit.asked = true;
  renderBuild();
  const f = $(t.dataset.changeMost != null ? `[data-change-most="${t.dataset.changeMost}"]` : "#draft-diff [data-gen=undo]"); if (f) f.focus({ preventScroll: true });
});

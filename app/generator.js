"use strict";
// Bulk Tutor, the page's script, part "generator": the generator screen: the draft, the dials, playstyles and hot-swap choices.
// index.html loads these files in order, after engine.js; they are plain scripts sharing one global scope.

// ------------------------------------------------------------ generator: the screen
// way: the plan picked by name (engine wayFor), "" for the usual deck or a mix of your own. wait: the combos and lists are still
// coming. shown: the draft on the screen; prev: the one before your last choice, for what changed and its Undo; all, open: the
// changes and the groups shown in full.
const genFresh = () => ({ q: "", cmds: [], themes: 0, tribes: [], tribeOptions: [], useDecks: false, lands: 36, partner: false, busy: false, template: "", pop: POP_DEFAULT, mana: "", style: "", lean: "", hs: false, hsIds: [], format: "", worth: 0,
  way: "", wait: false, shown: null, prev: null, all: false, open: new Set(), edit: null });   // edit: a deck you have, on the same screen (change.js)
let GEN = genFresh();
// A plan's playstyle goes with the plan; one you chose yourself stays for the next deck.
const genReset = () => { if (GEN.edit) GEN = GEN.edit.was; const { useDecks, lands, template, pop, mana, hs, format, worth, way } = GEN; GEN = { ...genFresh(), useDecks, lands, template, pop, mana, hs, format, worth, ...(way ? {} : { style: GEN.style, lean: GEN.lean }) }; };
// The Meta-to-Jank dial (engine POP_NOTCHES): one line per notch under the control, from Matt's definitions (Nov 9).
const POP_HINTS = [
  "Cards so good that nearly every deck in these colors runs them.",
  "Cards that see a lot of play: the usual picks.",
  "Cards that see occasional play, picked for how well they fit your commander.",
  "Cards most players have never heard of, picked for how well they fit. Still a full set of ramp, card draw and removal.",
];
// Below Popular, a second choice: whether the mana that goes in first (engine reliableMana) follows the dial too, or is the
// most played you own (Matt's words for the two, Nov 9). At Meta and Popular both pick the same cards, so it isn't shown.
const MANA_CHOICES = [["", "Follows the dial", "The mana that goes in first (mana rocks, mana dorks and land-fetching spells) is picked the way the dial says, so no Sol Ring here."],
  ["best", "Best you own", "The mana that goes in first is the most played you own, like Sol Ring, whatever the dial says."]];
function popDialHTML(notch, attr, mana, manaAttr) {
  if (!hasPop()) return "";
  const m = mana === "best" ? "best" : "";
  return `<p class="small"><strong>Meta to jank</strong> <span class="muted">${esc(POP_HINTS[notch])}</span></p>
      <div class="seg seg-fill" role="group" aria-label="Meta to jank">${POP_NOTCHES.map((n, k) => `<button ${attr}="${k}" aria-pressed="${notch === k}">${n}</button>`).join("")}</div>
      ${manaAttr && notch > POP_DEFAULT ? manaChoiceHTML(m, manaAttr) : ""}`;
}
const manaChoiceHTML = (mana, attr) => { const m = mana === "best" ? "best" : ""; return `<p class="small"><strong>Mana</strong> <span class="muted">${esc(MANA_CHOICES.find(c => c[0] === m)[2])}</span></p>
      <div class="seg seg-fill" role="group" aria-label="Mana">${MANA_CHOICES.map(([k, name]) => `<button ${attr}="${k}" aria-pressed="${m === k}">${name}</button>`).join("")}</div>`; };
// Playstyles (engine PLAYSTYLES): how the deck treats the table. One line per choice under the control.
const STYLE_HINTS = {
  "": "No lean either way: the usual jobs, plus whatever fits your commander.",
  aggressive: "Attack early and often: evasion, haste, extra combats, anthems and more creatures. Fewer board wipes and big spells.",
  political: "Work the table: goad, forced attacks, voting, the monarch, gifts and deals.",
  defensive: "Make attacking you a bad idea: fogs, attack taxes, deterrents, protection and lifegain, and more board wipes.",
  control: "Answer everything: more removal, board wipes and card draw, fewer creatures, and counterspells if you're in blue.",
  combo: "Win with combos from your cards: complete combos count double, plus tutors and protection to find and keep them.",
};
// The playstyle choice (Balanced plus each playstyle, three to a row), and "Lean into" once there's a theme or tribe too.
// so: styleOptions() for these cards (Matt, Nov 9: only what's realistic). Choices your cards can't really play are greyed,
// with a line each saying why; `keep` is a choice never greyed (a build's own playstyle).
const lcFirst = t => t ? t[0].toLowerCase() + t.slice(1) : t;
function styleOffHTML(lines) {
  return lines.length ? `<ul class="style-off muted small">${lines.map(([n, w]) => `<li><strong>${esc(n)}:</strong> ${esc(lcFirst(w))}</li>`).join("")}</ul>` : "";
}
function leanHTML(lean, leanAttr) {
  return `<p class="small"><strong>Lean into</strong> <span class="muted">${lean === "style" ? "the playstyle: cards that play this way count a little more than ones that fit the theme." : "the theme: cards that fit it count a little more than ones that play this way."}</span></p>
      <div class="seg seg-fill" role="group" aria-label="Lean into">${[["", "Theme"], ["style", "Playstyle"]].map(([k, n]) => `<button ${leanAttr}="${k}" aria-pressed="${(lean || "") === k}">${n}</button>`).join("")}</div>`;
}
const styleChoices = () => [["", "Balanced"], ...PLAYSTYLES.map(x => [x.id, x.name])];
// Whether a choice is offered, and why not: { ok, why }.
function styleAvail(so, id) {
  if (!so) return { ok: true, why: "" };
  if (!id) return so.balanced;
  return so.styles.find(x => x.id === id) || { ok: true, why: "" };
}
// The choice to use: the one picked if it's offered, otherwise what Balanced turned out to be, or the first offered.
function styleInUse(so, picked) {
  if (!so || styleAvail(so, picked).ok) return picked || "";
  if (so.balanced.ok) return "";
  return so.balanced.like || (so.styles.find(x => x.ok) || { id: "" }).id;
}
function styleDialHTML(style, lean, plan, attr, leanAttr, so = null, keep = null) {
  if (!hasStyles()) return "";
  const off = styleChoices().filter(([k]) => k !== keep && !styleAvail(so, k).ok);
  return `<p class="small"><strong>Playstyle</strong> <span class="muted">${esc(STYLE_HINTS[style || ""] || "")}</span></p>
      <div class="seg seg-grid" role="group" aria-label="Playstyle">${styleChoices().map(([k, n]) => {
        const no = off.some(x => x[0] === k);
        return `<button ${attr}="${k}" aria-pressed="${(style || "") === k}"${no ? " disabled" : ""}>${n}</button>`; }).join("")}</div>
      ${styleOffHTML(off.map(([k, n]) => [n, styleAvail(so, k).why]))}
      ${style && plan ? leanHTML(lean, leanAttr) : ""}`;
}
// The generator's options as they stand (no playstyle: styleOptions and hot-swaps add their own).
const genOptsNow = () => ({ commanders: GEN.cmds.map(canonical), themes: GEN.themes, tribes: GEN.tribes, useDecks: GEN.useDecks, lands: GEN.lands, pop: GEN.pop, ...(GEN.format ? { format: GEN.format } : {}), ...(GEN.worth ? { worth: GEN.worth } : {}), ...(GEN.mana === "best" && GEN.pop > POP_DEFAULT && hasPop() ? { mana: "best" } : {}), ...(GEN.edit && GEN.edit.home ? { home: GEN.edit.home } : {}) });
// The playstyle in use: the one picked while your cards can play it, and always the one a deck you are changing already has.
const genStyleNow = () => (GEN.edit && GEN.style === GEN.edit.style ? GEN.style : styleInUse(styleOptions(genOptsNow()), GEN.style));
const hsNames = ids => ids.map(hsName).join(", ").replace(/, ([^,]*)$/, " and $1");
// One deck or a hot-swap (Matt, Nov 9): a hot-swap is the same deck in two or three playstyles, a shared core plus swaps.
function genStyleHTML() {
  if (!hasStyles()) return "";
  const o = genOptsNow(), so = styleOptions(o), plan = !!(GEN.themes || GEN.tribes.length);
  const mode = `<p class="small"><strong>One deck or a hot-swap</strong> <span class="muted">${GEN.hs ? "A hot-swap is one deck in two or three playstyles: the cards they share, plus a few swaps you keep in a Swaps binder and switch in Assemble." : "One deck in one playstyle."}</span></p>
      <div class="seg seg-fill" role="group" aria-label="One deck or a hot-swap">${[[0, "One deck"], [1, "Hot-swap"]].map(([k, n]) => `<button data-gen-hs="${k}" aria-pressed="${GEN.hs === !!k}">${n}</button>`).join("")}</div>`;
  if (!GEN.hs) return (GEN.edit ? "" : mode) + styleDialHTML(genStyleNow(), GEN.lean, plan, "data-gen-style", "data-gen-lean", so, GEN.edit ? GEN.edit.style : null);
  const offered = styleChoices().filter(([k]) => styleAvail(so, k).ok).map(([k]) => k);
  GEN.hsIds = GEN.hsIds.filter(k => offered.includes(k));
  const ids = GEN.hsIds, opts = { ...o, lean: GEN.lean }, check = ids.length >= 2 ? hotSwapCheck(opts, ids) : null;
  // A choice that would make the swaps too few or too many is greyed too, saying which.
  const blocked = new Map();
  if (ids.length && ids.length < 3) for (const k of offered) if (!ids.includes(k)) { const c = hotSwapCheck(opts, [...ids, k]); if (!c.ok) blocked.set(k, `with ${hsNames(ids)}, ${lcFirst(c.why)}`); }
  const off = styleChoices().filter(([k]) => !styleAvail(so, k).ok).map(([k, n]) => [n, styleAvail(so, k).why]);
  const offB = styleChoices().filter(([k]) => blocked.has(k)).map(([k, n]) => [n, blocked.get(k)]);
  const full = ids.length >= 3;
  const status = !check ? `<p class="muted small">Pick two or three playstyles.</p>`
    : check.ok ? `<p class="small"><strong>${esc(hsNames(ids))}</strong>: ${ids.length > 2 ? "up to " : ""}<span class="num">${check.swaps}</span> swaps per switch</p>`
    : `<p class="small">${esc(check.why)}.</p>${check.swaps > HOTSWAP_MAX ? `<div class="actions"><button class="btn" data-gen="separate">Build them as separate decks</button></div>` : ""}`;
  return mode + `<p class="small"><strong>Playstyles</strong> <span class="muted">Each version keeps its own ramp, removal and the rest.</span></p>
      <div class="seg seg-grid" role="group" aria-label="Playstyles">${styleChoices().map(([k, n]) => {
        const on = ids.includes(k), no = !on && (!offered.includes(k) || blocked.has(k) || full);
        return `<button data-gen-style="${k}" aria-pressed="${on}"${no ? " disabled" : ""}>${n}</button>`; }).join("")}</div>
      ${status}${styleOffHTML([...off, ...offB])}
      ${plan && ids.some(Boolean) ? leanHTML(GEN.lean, "data-gen-lean") : ""}`;
}
function genCommanderList(q) {
  if (!DATA || !hasFlags()) return [];
  const nq = norm(q || ""), out = [];
  DATA.cards.forEach((c, i) => {
    if (!canLead(i, c, GEN.format) || !legalCard(c)) return;
    if (GEN.partner && !canShare(i, c, GEN.format)) return;
    if (GEN.cmds.some(n => norm(n) === norm(c[0]))) return;
    const a = AGG.get(norm(c[0])), owned = !!(a && a.qty > 0);
    if (nq ? !norm(c[0]).includes(nq) : !owned) return;
    out.push({ name: c[0], colors: c[1], owned, rank: c[6] || 1e9 });
  });
  return out.sort((x, y) => (y.owned - x.owned) || x.rank - y.rank || x.name.localeCompare(y.name)).slice(0, 8);
}
function genResultsHTML() {
  const list = genCommanderList(GEN.q);
  if (!list.length) return `<p class="muted small">${GEN.q ? "No commanders match." : "None of your cards can be a partner. Search for any above."}</p>`;
  return list.map(x => `<button class="bres" data-gen-pick="${esc(x.name)}"><span><strong>${esc(x.name)}</strong> <small>${pips(x.colors)} ${x.owned ? "in your collection" : "not in your collection"}</small></span><span class="add">Choose</span></button>`).join("");
}
// How well your cards fit a commander, in words (engine buildableCommanders): said for one that has no plans.
function fitLine(x) {
  // The count is for the wants the line names; with more wants than two, the wider count follows.
  const parts = [x.plan ? `${x.onNamed} of your cards fit ${x.plan}${x.more && x.onPlan > x.onNamed ? `, ${x.onPlan} counting its other ${x.more === 1 ? "theme" : "themes"}` : ""}`
    : `no theme in its text, so it's built from ${listOf(x.name) ? "cards picked for it" : "your strongest cards"}`];
  if (x.gaps.length) parts.push(`short on ${x.gaps.map(r => r.toLowerCase()).join(", ")}`);
  if (x.short) parts.push(`not enough cards for a full deck (${x.short} short)`);
  if (x.inDeck) parts.push(`it's in ${x.inDeck}`);
  return parts.join(" · ");
}
// The one-tap offer over the list (0.107.0; the first-run review's fix 2, Matt's "Go" of Dec 10): when every commander
// is short only because your cards are in decks (engine decksHelpFit), the checkbox under the list, as a button. It
// is the same switch, so the checkbox shows it ticked after and unticks it. The words are a placeholder.
function fitDecksOfferHTML() {
  if (GEN.useDecks || !decksHelpFit(GEN.format)) return "";
  return `<div class="fit-decks" id="fit-decks"><p class="small">Most of your cards are in your decks, so none of these has enough cards left over for a full deck.</p>
      <div class="actions"><button class="btn primary" data-gen="decks-on">Count the cards in your decks</button></div></div>`;
}
// Under the sentence's plans: your templates and your card preferences.
function genKeptHTML() {
  const hidden = hiddenCards();
  const lvText = { "-2": "Never", "-1": "Less", "1": "More", "2": "Always" };
  const hiddenHTML = hidden.length ? `<details class="gen-hidden"><summary class="small">Your card preferences <span class="num">(${hidden.length})</span></summary>
      <p class="muted small">Set them in any card's details. Never and Less, plus cards you've dismissed, are suggested less; More and Always, more.</p>
      <div class="results">${hidden.map(p => { const lv = p.level != null ? p.level : p.blocked ? -2 : 0;
        return `<div class="bres"><span><strong>${esc(p.name)}</strong> <small>${[lv ? lvText[String(lv)] : "", p.dismissed ? `dismissed ${p.dismissed}×` : ""].filter(Boolean).join(" · ")}</small></span><button class="btn link" data-gen-unhide="${esc(p.name)}">${lv === -2 ? "Allow again" : "Reset"}</button></div>`; }).join("")}</div></details>` : "";
  const tplList = TEMPLATES.length ? `<details class="gen-hidden"><summary class="small">Your templates <span class="num">(${TEMPLATES.length})</span></summary>
      <div class="results">${TEMPLATES.map(t => `<div class="bres"><span><strong>${esc(t.name)}</strong> <small>${esc(templateSummary(t.shape))}</small></span><button class="btn link" data-tpl-del="${esc(t.id)}">Delete</button></div>`).join("")}</div></details>` : "";
  return tplList + hiddenHTML;
}
// "More options" (0.86.0; Matt, Nov 12, the review's step 7), shut until someone opens it and then as they left it
// (the folds' own memory, `bt.fold`); open while a hot-swap is being chosen, whose playstyles are picked in there.
function genMoreHTML() {
  const first = cardOf(GEN.cmds[0]), canPartner = GEN.cmds.length === 1 && !GEN.edit && !GEN.partner && first && first[7] & FLAG_PARTNER;
  const themes = hasThemes() ? `<p class="small"><strong>Themes</strong> <span class="muted">Switch any on or off.</span></p>
      <div class="roles">${DATA.themes.map((t, bit) => `<button class="tag-btn" data-gen-theme="${bit}" aria-pressed="${!!((GEN.themes >> bit) & 1)}">${esc(t)}</button>`).join("")}</div>`
    : `<p class="muted small">Themes appear after the next data refresh; for now the deck is built from the usual jobs and your strongest cards.</p>`;
  const tribes = GEN.tribeOptions.length ? `<p class="small"><strong>Creature types</strong></p>
      <div class="roles">${GEN.tribeOptions.map(t => `<button class="tag-btn" data-gen-tribe="${t}" aria-pressed="${GEN.tribes.includes(t)}">${esc(DATA.subtypes[t])}</button>`).join("")}</div>` : "";
  const template = GEN.hs ? "" : TEMPLATES.length ? `<div class="field"><label for="gen-template">Shape it like</label><select id="gen-template"><option value="">The usual numbers</option>${TEMPLATES.map(t => `<option value="${esc(t.id)}"${GEN.template === t.id ? " selected" : ""}>${esc(t.name)}</option>`).join("")}</select></div>
        ${templateById(GEN.template) ? `<p class="muted small">${esc(templateSummary(templateById(GEN.template).shape))}. The new deck aims for the same numbers, with ${esc(planLabel({ themes: GEN.themes, tribes: GEN.tribes }) || "its own cards")} as the plan.</p>` : ""}`
        : `<p class="muted small">Tip: “Use as template” on a deck you like (in its Actions) lets you generate new decks in the same shape.</p>`;
  return `<details class="gen-more" data-fold="genmore"${GEN.hs || foldOpen("genmore", false) ? " open" : ""}><summary>More options</summary>
      <div class="gen-more-body">
      ${canPartner ? `<div class="actions"><button class="btn" data-gen="partner">Add a partner</button></div>` : ""}
      ${themes}${tribes}
      ${genStyleHTML()}
      ${template}
      <label class="check"><input type="checkbox" data-gen="decks"${GEN.useDecks ? " checked" : ""}> Also use cards that are in your other decks</label>
      <div class="field narrow"><label for="gen-lands">Lands</label><input type="number" id="gen-lands" min="28" max="42" inputmode="numeric" value="${GEN.lands}"></div>
      </div></details>`;
}

// ------------------------------------------------------------ the draft: a deck that changes as you choose
// (0.112.0; Matt, Dec 25, his pick from the mock-ups, "Looks great!") A commander picked opens its deck at once, as a
// draft that isn't one of your decks yet: the plans its card list has (engine listOf, `ways`) as chips by name, Meta to
// jank, More options, then the cards. Every choice builds it again (about 6 ms a deck on a computer) and says what
// changed, with Undo. "Keep this deck" makes it a deck of yours. Nothing is written until then. A hot-swap is two or
// three decks at once, so it has no draft: it is made by its button, as before.
const genWays = () => { const l = GEN.hs ? null : listFor({ commanders: GEN.cmds.map(canonical) }); return formatWaysOf(l, GEN.format); };
const genWay = () => (GEN.way && genWays().find(x => x.name === GEN.way)) || null;
// A plan's line starts with two of its tags, never with what kind of plan it is on some and not on others (Matt, Dec 25,
// 12:19): a combo, budget or jank plan counts that as its first. A third is said where two plans would start the same.
const WAY_LEAD = { combo: "Combo", budget: "Budget", jank: "Jank", pauper: "Commons" };
function wayTagWords(x, all) {
  const words = y => { const t = y.tags.map(z => { const w = z.replace(/^type:/, ""); return w[0].toUpperCase() + w.slice(1); }), lead = WAY_LEAD[y.kind]; return lead ? [lead, ...t.filter(z => z !== lead)] : t; };
  const mine = words(x), key = (l, n) => l.slice(0, n).sort().join("|");
  let n = 2; while (n < mine.length && all.some(y => y !== x && key(words(y), n) === key(mine, n))) n++;
  return mine.slice(0, n).join(", ");
}
const wayOwned = x => wayHave(x, GEN.useDecks, GEN.edit && GEN.edit.home);   // your cards this deck may use, as the list on New deck counts them
// The usual deck: the commander's own plan, with no playstyle or plan chosen.
const genUsual = () => !changeUnasked() && !GEN.way && !styleOf(GEN.style) && ownPlan({ commanders: GEN.cmds.map(canonical), themes: GEN.themes, tribes: GEN.tribes });
// What the whole deck may be worth (Matt's yes, Dec 25: the cards you own count too), at what each card costs to buy.
const WORTHS = [0, 100, 50], worthWord = n => (n ? `Up to ${money(n).replace(/\.00$/, "")}` : "Any price");
const WORTH_HINT = n => (n ? `The whole deck, counting the cards you own, is worth ${money(n).replace(/\.00$/, "")} or less.` : "No limit.");
const genFormat = () => (GEN.format ? { format: GEN.format } : {});
// What you chose, as a value that can be compared and put back.
const genChoice = () => ({ way: GEN.way, themes: GEN.themes, tribes: [...GEN.tribes], style: GEN.style, lean: GEN.lean, pop: GEN.pop, mana: GEN.mana, useDecks: GEN.useDecks, lands: GEN.lands, template: GEN.template, worth: GEN.worth });
// The generator's options with the plan and the playstyle in use.
function genDeckOpts() {
  const way = genWay(), st = !hasStyles() ? null : styleOf(way ? GEN.style : genStyleNow());
  return { ...genOptsNow(), ...(way ? { way: way.name } : {}), ...(st ? { style: st.id, ...(GEN.lean === "style" ? { lean: "style" } : {}) } : {}) };
}
// The draft for what is chosen now → { key, choice, opts, tpl, res, way }. When the choice changed, the one before it is kept
// for "what changed".
function genDraft() {
  if (GEN.edit) return GEN.shown = changeDraft();
  const choice = genChoice(), key = JSON.stringify([GEN.cmds, choice]), was = GEN.shown, opts = genDeckOpts(), tpl = templateById(GEN.template);
  const now = { key, cmds: GEN.cmds.join("|"), choice, opts, tpl, way: genWay(), res: generateBuild({ ...opts, template: tpl ? tpl.shape : null }) };
  if (was && was.key !== key) { GEN.prev = was.cmds === now.cmds && !was.undone ? was : null; GEN.all = false; }
  return GEN.shown = now;
}
const draftNames = d => d.res.cards.filter(c => !isBasic(c.name)).map(c => c.name);
const DRAFT_JOBS = [["Ramp", ["Ramp"]], ["Card draw", ["Card draw"]], ["Removal and board wipes", ["Removal", "Board wipe", "Counterspell"]]];
const DRAFT_SHOWN = { plan: 12, other: 4 };
function draftChangeHTML(d) {
  if (GEN.edit) return changeDiffHTML(d);
  if (!GEN.prev) return "";
  const a = draftNames(GEN.prev), b = draftNames(d), had = new Set(a), has = new Set(b), into = b.filter(n => !had.has(n)), out = a.filter(n => !has.has(n));
  const list = (title, l) => `<div><strong class="small">${title}</strong><ul>${l.map(n => `<li>${esc(n)}</li>`).join("")}</ul></div>`;
  return `<div class="draft-diff"><div class="draft-diff-top"><strong>${into.length || out.length ? `${cardsWord(Math.max(into.length, out.length))} changed` : "The same cards"}</strong><button class="btn small" data-gen="undo">Undo</button></div>
      ${into.length || out.length ? GEN.all ? `<div class="draft-inout">${list("In", into)}${list("Out", out)}</div>` : `<p class="small">In: ${esc(into.slice(0, 3).join(", ")) || "none"}.</p>` : ""}
      ${into.length || out.length ? `<button class="btn link" data-gen="all" aria-expanded="${GEN.all}">${GEN.all ? "Show less" : "See every card in and out"}</button>` : ""}</div>`;
}
// Why a card is here, without repeating its group: what the commander's list says of it, or else what it was picked for.
function draftWhy(name, d, group) {
  const i = LOOKUP.get(norm(name)), list = listFor(d.opts), on = list && list.cards.get(i), parts = String(d.res.why[name] || "").split(" · ");
  const say = on && on.say && (d.res.why[name] || "").endsWith(on.say) ? on.say : (parts.length > 1 || parts[0] === group || parts[0] === "Land" ? parts.slice(1) : parts).join(", ");
  return say ? say[0].toUpperCase() + say.slice(1) : "";
}
function draftListHTML(d) {
  const cmds = new Set(GEN.cmds.map(norm)), from = GEN.edit ? changeSaved() : GEN.prev, home = GEN.edit ? GEN.edit.home : null, had = from && new Set(draftNames(from)), left = d.res.cards.filter(c => !cmds.has(norm(c.name)));
  const pull = test => { const got = left.filter(test); for (const c of got) left.splice(left.indexOf(c), 1); return got; };
  const lands = pull(c => isBasic(c.name) || typeOf(c.name) === "L"), hasJob = (c, roles) => roles.some(r => (roleBits(c.name) >> DATA.roles.indexOf(r)) & 1);
  const lead = d.way ? pull(c => d.way.cards.has(LOOKUP.get(norm(c.name)))).sort((x, y) => hasJob(x, ["Ramp"]) - hasJob(y, ["Ramp"])) : [], jobs = hasRoles() ? DRAFT_JOBS.map(([t, roles]) => [t, pull(c => hasJob(c, roles))]) : [];
  const groups = (d.way ? [["Cards for this plan", lead], ...jobs, ["Everything else", left]] : [["Cards for this commander", left], ...jobs]).concat([["Lands", lands]]).filter(g => g[1].length);
  const row = (c, title) => { if (isBasic(c.name)) return `<div class="draft-row"><span>${esc(c.name)}</span><span class="num">${c.qty}</span></div>`;
    const why = draftWhy(c.name, d, title), st = cardStatus(c.name, 1, home), where = subWhere(st);
    return `<button class="draft-row" data-sheet="idea" data-card="${esc(c.name)}"><span>${c.qty > 1 ? `<span class="num">${c.qty}</span> ` : ""}${esc(c.name)}</span>${had && !had.has(c.name) ? `<span class="draft-new">New</span>` : "<span></span>"}${why || where ? `<small>${esc(why)}</small><small>${where}</small>` : ""}</button>`; };
  return groups.map(([title, l], k) => { const most = k ? DRAFT_SHOWN.other : DRAFT_SHOWN.plan, all = GEN.open.has(title) || l.length <= most + 1;
    return `<section class="panel draft-group"><h3><span>${title}</span><span class="num">${l.reduce((n, c) => n + c.qty, 0)}</span></h3>${l.slice(0, all ? l.length : most).map(c => row(c, title)).join("")}${all ? "" : `<button class="btn link" data-gen-open="${esc(title)}">Show ${l.length - most} more</button>`}</section>`; }).join("");
}
function draftSumHTML(d) {
  const n = d.res.cards.reduce((t, c) => t + c.qty, 0), mine = d.res.cards.every(c => isBasic(c.name) || AGG.has(norm(c.name)));
  const worth = deckWorth(d.res.cards), dollars = x => money(x).replace(/\.00$/, "");
  if (GEN.edit) return changeSumHTML(d, n, mine, worth ? dollars(Math.round(worth)) : "");
  return `<strong><span class="num">${n}</span> cards${d.res.short ? `, <span class="num">${d.res.short}</span> short` : ""}</strong><small>${[mine ? "All yours" : "", worth ? `${mine ? "worth" : "Worth"} about ${dollars(Math.round(worth))}` : "", d.res.over ? `the closest your cards get to ${dollars(d.opts.worth)}` : ""].filter(Boolean).join(", ")}</small>`;
}
function draftHTML() {
  const ways = genWays(), hs = GEN.hs, d = hs || GEN.wait ? null : genDraft(), way = genWay(), usual = genUsual();
  const colors = [...identityOf(GEN.cmds.map(canonical))].join("");
  const chips = ways.length ? `<div class="draft-plans" role="group" aria-label="Plan">${[`<button data-gen-way="" aria-pressed="${usual}">Usual deck</button>`,
    ...ways.map(x => `<button data-gen-way="${esc(x.name)}" aria-pressed="${way === x}">${esc(x.name)}<span class="num" aria-label="${wayOwned(x)} of its cards owned">${wayOwned(x)}</span></button>`)].join("")}</div>` : "";
  const line = way ? `<p id="gen-way-line"><strong>${esc(wayTagWords(way, ways))}.</strong> ${esc(way.plan.replace(/\.$/, ""))}. <span class="muted">You own ${wayOwned(way)} of its ${way.cards.size} key cards${GEN.edit && outsideDecks() ? " outside your other decks" : outsideDecks()}.</span></p>`
    : ways.length && usual ? `<p id="gen-way-line"><strong>Usual.</strong> The best cards you own for ${esc(GEN.cmds[0].split(",")[0])}, with no single plan leading.</p>` : "";
  const dial = !hasPop() ? "" : `<div class="seg seg-fill" role="group" aria-label="Meta to jank">${POP_NOTCHES.map((n, k) => `<button data-gen-pop="${k}" aria-pressed="${GEN.pop === k}">${n}</button>`).join("")}</div>
      ${GEN.pop !== POP_DEFAULT ? `<p class="small muted">${esc(POP_HINTS[GEN.pop])}</p>` : ""}${GEN.pop > POP_DEFAULT ? manaChoiceHTML(GEN.mana, "data-gen-mana") : ""}`;
  const worth = `<div class="actions"><button class="btn" data-say="worth" aria-haspopup="dialog">${GEN.worth ? `Worth ${esc(lcFirst(worthWord(GEN.worth)))}` : "Worth any price"}<span class="fold-mark"></span></button></div>`;   // the sentence's own sheet
  const partner = GEN.partner ? `<div class="field"><label for="gen-q">Partner</label><input type="search" id="gen-q" placeholder="Search partners" autocomplete="off" value="${esc(GEN.q)}"></div>
      <div class="results" id="gen-results">${genResultsHTML()}</div>` : "";
  const ready = hs ? GEN.hsIds.length >= 2 && hotSwapCheck({ ...genOptsNow(), lean: GEN.lean }, GEN.hsIds).ok : !!d;
  const edit = GEN.edit ? changeDeckNow() : null;
  return `<div class="deck-head"><button class="btn back" data-gen="back" aria-label="${edit ? "Back to the deck, changing nothing" : "Choose another commander"}">${MARK.back}</button><h2 class="title-ic"><span>${edit ? esc(edit.name) : GEN.cmds.map(esc).join(" + ")}</span></h2></div>
    <p class="small draft-sub">${pips(colors)} <span class="muted">${edit ? "Nothing changes until you save" : `${GEN.format ? "Pauper Commander draft" : "Draft"}, not saved yet`}</span></p>
    <div class="draft-cols"><div class="draft-side">${partner}${chips}${line}
      <p class="small" id="gen-plan"${way || line ? " hidden" : ""}>${genPlanHTML()}</p>
      ${dial}${worth}${edit ? changeMostHTML() : ""}${genMoreHTML()}</div>
      <div class="draft-main"><div id="draft-diff" aria-live="polite">${d ? draftChangeHTML(d) : ""}</div><div class="draft-list" id="draft-list">${d ? draftListHTML(d) : `<p class="muted">${hs ? "Pick two or three playstyles under More options. The decks are made when you tap Generate hot-swap." : "Building your deck…"}</p>`}</div></div></div>
    <div class="draft-bar"><p id="draft-sum">${d ? draftSumHTML(d) : ""}</p><button class="btn primary" data-gen="go"${GEN.busy || !ready || (edit && !d.changed) ? " disabled" : ""}>${edit ? "Save changes" : GEN.busy ? "Generating…" : hs ? "Generate hot-swap" : "Keep this deck"}</button></div>`;
}
// The combos and the card lists, which the first draft waits for so it isn't drawn twice. Asked again for each commander:
// lists that didn't answer get another go.
function genPrep() {
  const mine = GEN, combos = () => (combosState === "loading" ? new Promise(r => setTimeout(r, 60)).then(combos) : combosState === "idle" ? loadCombos() : null);
  if (combosState !== "idle" && combosState !== "loading" && listsState !== "idle" && listsState !== "loading" && listsState !== "unreachable") return;
  GEN.wait = true;
  Promise.all([combos(), loadLists()]).catch(() => {}).then(() => { mine.wait = false; if (GEN === mine && view === "build" && (buildMode === "new" || buildMode === "change")) renderBuild(); });
}
// A plan by name: its themes, creature types and playstyle become the choices under More options; "" is the usual deck.
function genPickWay(name) {
  const x = genWays().find(y => y.name === name), w = commanderWants(GEN.cmds);
  if (GEN.edit && !GEN.edit.known) GEN.edit.asked = true;   // a list of yours has no plan until one is picked, the usual one too
  GEN.way = x ? x.name : ""; GEN.themes = x ? [...x.themes.keys()].reduce((m, b) => m | (1 << b), 0) : w.themes; GEN.tribes = x ? [...x.tribes.keys()] : [...w.tribes];
  const st = x && (x.kind === "style" || x.kind === "combo") ? [...x.styles.keys()][0] || "" : ""; GEN.style = st; GEN.lean = st ? "style" : "";
  for (const t of GEN.tribes) if (!GEN.tribeOptions.includes(t)) GEN.tribeOptions.push(t);
}
function genUndo() {
  if (!GEN.prev) return;
  Object.assign(GEN, GEN.prev.choice, { tribes: [...GEN.prev.choice.tribes] }); GEN.shown.undone = true; renderBuild();
}
// What Generate will build, in a line, each part under the name its control has under "More options" (Matt, Nov 12:
// "just call it Playstyle if that's what it's describing. Seems more consistent that way"): creature types, themes,
// the playstyle that will really be built (or the hot-swap's), the lands, and the choices that aren't the usual ones.
function genPlanParts() {
  const tribes = GEN.tribes.map(t => tribePlural(DATA.subtypes[t])), themes = themeNames(GEN.themes);
  const tpl = GEN.hs ? null : templateById(GEN.template);
  return [
    tribes.length ? ["Creature types", tribes.join(", ")] : null,
    themes.length ? ["Themes", themes.join(", ")] : tribes.length ? null : ["Themes", listFor({ commanders: GEN.cmds }) ? "none, so cards picked for this commander" : "none, so your strongest cards"],
    !hasStyles() ? null : GEN.hs ? ["Hot-swap", GEN.hsIds.length ? hsNames(GEN.hsIds) : "pick two or three playstyles"] : ["Playstyle", hsName(genStyleNow())],
    ["Lands", String(GEN.lands)],
    tpl ? ["Shaped like", tpl.name] : null,
    GEN.useDecks ? ["Other decks' cards", "used too"] : null,
  ].filter(Boolean);
}
const genPlanHTML = () => genPlanParts().map(([k, v]) => `<span class="gen-part"><strong>${k}</strong> <span class="muted">${esc(v)}</span></span>`).join(" · ");
// way: a plan of its card list to start on, by name.
function genPick(name, way = "") {
  name = canonical(name);
  if (GEN.partner) { GEN.cmds.push(name); GEN.partner = false; } else GEN.cmds = [name];
  GEN.q = "";
  const w = commanderWants(GEN.cmds);
  GEN.themes = w.themes; GEN.tribes = [...w.tribes];
  const own = [];
  for (const n of GEN.cmds) { const c = cardOf(n); if (c && c.length > 8 && c[7] & T.creature) for (const t of c[8]) if (!own.includes(t)) own.push(t); }
  GEN.tribeOptions = [...w.tribes, ...own.filter(t => !w.tribes.includes(t))];
  GEN.way = ""; GEN.shown = GEN.prev = null; GEN.open = new Set();
  if (way) genPickWay(way);
  genPrep(); renderBuild(); window.scrollTo({ top: 0 }); if (view === "build") navRecord();
}
// A generated deck's name: its commander and what was chosen for it.
function genDeckName(o, tpl) {
  const st = o.way ? null : styleOf(o.style), pop = o.pop != null ? o.pop : POP_DEFAULT;
  const lean = [o.format ? "Pauper Commander" : "", o.way || "", st ? st.name.toLowerCase() : "", pop !== POP_DEFAULT && hasPop() ? POP_NOTCHES[pop].toLowerCase() : ""].filter(Boolean).map(x => `, ${x}`).join("");
  return `${o.commanders[0].split(",")[0]} (generated${lean}${tpl ? ` like ${tpl.name}` : ""})`;
}
async function genGo() {
  if (!GEN.cmds.length || GEN.busy) return;
  if (GEN.hs) {
    GEN.busy = true; renderBuild();
    try { await Promise.all([combosState === "idle" ? loadCombos() : null, loadLists()]); } catch {}
    return genGoHotSwap();
  }
  if (GEN.wait) return;
  if (GEN.edit) return changeSave();
  const { opts, tpl, res } = genDraft();
  const b = createBuild({ name: genDeckName(opts, tpl), cards: res.cards, commanders: opts.commanders, source: { kind: "generated", ...opts }, ...genFormat() });
  if (tpl) { b.templateId = tpl.id; b.targets = { lands: GEN.lands, roles: Object.fromEntries(templateSlots(tpl.shape, identityOf(opts.commanders))) }; }
  b.why = res.why; if (res.short) b.genShort = res.short;
  if (res.alwaysMissing && res.alwaysMissing.length) b.alwaysMissing = res.alwaysMissing;
  saveBuilds();
  genReset(); buildMode = "list"; renderBuild(); window.scrollTo({ top: 0 });
  const n = res.cards.reduce((t, c) => t + c.qty, 0);
  const bare = listsState === "unreachable" ? ". The card rankings didn't load, so it was built without them" : "";
  toast((res.short ? `Generated ${n} cards; your collection ran short by ${res.short}` : `Generated a ${n}-card deck from your collection`) + bare);
}
// A hot-swap: one build holding every version; b.cards is the first playstyle picked, the others wait in Swaps.
function genGoHotSwap() {
  const ids = [...GEN.hsIds], o = genOptsNow(), lean = GEN.lean === "style" ? { lean: "style" } : {};
  const res = hotSwapGenerate({ ...o, ...lean }, ids);
  if (!res.ok) { GEN.busy = false; renderBuild(); toast(res.why); return; }
  const active = ids[0], short = GEN.cmds[0].split(",")[0];
  const pop = GEN.pop !== POP_DEFAULT && hasPop() ? `, ${POP_NOTCHES[GEN.pop].toLowerCase()}` : "";
  const b = createBuild({ name: `${short} (hot-swap: ${ids.map(k => hsName(k).toLowerCase()).join(" / ")}${pop})`, cards: hotSwapCards(res, active), commanders: o.commanders,
    source: { kind: "generated", ...o, ...(active ? { style: active } : {}), ...lean }, ...genFormat() });
  b.hotswap = { styles: ids, active, core: res.core, packages: res.packages, whys: res.whys };
  b.why = { ...res.whys[active] }; if (res.short[active]) b.genShort = res.short[active];
  if (res.alwaysMissing && res.alwaysMissing.length) b.alwaysMissing = res.alwaysMissing;
  saveBuilds();
  genReset(); buildMode = "list"; renderBuild(); window.scrollTo({ top: 0 });
  toast(`Generated a hot-swap: ${hsNames(ids)}, ${res.swaps} swaps per switch`);
}
// Too different to swap quickly: the same picks as separate builds instead.
function genGoSeparate() {
  const ids = [...GEN.hsIds], o = genOptsNow(), short = GEN.cmds[0].split(",")[0];
  for (const k of ids) {
    const opts = { ...o, ...(k ? { style: k, ...(GEN.lean === "style" ? { lean: "style" } : {}) } : {}) }, res = generateBuild(opts);
    const pop = GEN.pop !== POP_DEFAULT && hasPop() ? `, ${POP_NOTCHES[GEN.pop].toLowerCase()}` : "";
    const b = createBuild({ name: `${short} (generated${k ? `, ${hsName(k).toLowerCase()}` : ""}${pop})`, cards: res.cards, commanders: o.commanders, source: { kind: "generated", ...opts }, ...genFormat() });
    b.why = res.why; if (res.short) b.genShort = res.short;
  }
  saveBuilds();
  genReset(); buildMode = "list"; renderBuild(); window.scrollTo({ top: 0 });
  toast(`Made ${ids.length} separate builds: ${hsNames(ids)}`);
}
document.addEventListener("click", e => {
  const t = e.target.closest && e.target.closest("[data-gen], [data-gen-pick], [data-gen-theme], [data-gen-tribe], [data-gen-unhide], [data-gen-pop], [data-gen-mana], [data-gen-style], [data-gen-lean], [data-gen-hs], [data-gen-way], [data-gen-open]");
  if (!t) return;
  if (t.dataset.genPick) return genPick(t.dataset.genPick, t.dataset.way);
  // The control just used keeps the keyboard's place through the redraw.
  const attr = [...t.attributes].find(a => a.name.startsWith("data-gen")), held = document.activeElement === t;
  if (held) setTimeout(() => { const f = document.activeElement === document.body && $(`#view-build [${attr.name}="${CSS.escape(attr.value)}"]`); if (f) f.focus({ preventScroll: true }); }, 0);
  if (t.dataset.genWay != null) { genPickWay(t.dataset.genWay); return renderBuild(); }
  if (t.dataset.genOpen) { GEN.open.add(t.dataset.genOpen); return renderBuild(); }
  if (t.dataset.genPop != null) { GEN.pop = +t.dataset.genPop; return renderBuild(); }
  if (t.dataset.genMana != null) { GEN.mana = t.dataset.genMana; return renderBuild(); }
  if (t.dataset.genHs != null) { GEN.hs = t.dataset.genHs === "1"; genOwnMix(); return renderBuild(); }
  if (t.dataset.genStyle != null) {
    const k = t.dataset.genStyle;
    genOwnMix(); if (!GEN.hs) GEN.style = k;
    else if (GEN.hsIds.includes(k)) GEN.hsIds = GEN.hsIds.filter(x => x !== k);
    else if (GEN.hsIds.length < 3) GEN.hsIds = [...GEN.hsIds, k];
    return renderBuild();
  }
  if (t.dataset.genLean != null) { GEN.lean = t.dataset.genLean; return renderBuild(); }
  if (t.dataset.genTheme != null) { genOwnMix(); GEN.themes ^= 1 << +t.dataset.genTheme; return renderBuild(); }
  if (t.dataset.genTribe != null) { genOwnMix(); const x = +t.dataset.genTribe; GEN.tribes = GEN.tribes.includes(x) ? GEN.tribes.filter(y => y !== x) : [...GEN.tribes, x]; return renderBuild(); }
  if (t.dataset.genUnhide) { setPref(t.dataset.genUnhide, { dismissed: 0, level: 0 }); GEN_IDEAS.clear(); return renderBuild(); }
  switch (t.dataset.gen) {
    case "go": genGo(); break;
    case "separate": genGoSeparate(); break;
    case "decks-on": { GEN.useDecks = true; renderBuild(); const f = $("#fit-list button"); if (f) f.focus({ preventScroll: true }); break; }   // the list it changed, for a keyboard
    case "back": if (GEN.edit) { changeLeave(); break; } genReset(); renderBuild(); window.scrollTo({ top: 0 }); navRecord(); break;
    case "undo": if (GEN.edit) changeOver(); else genUndo(); break;
    case "all": GEN.all = !GEN.all; renderBuild(); break;
    case "partner": GEN.partner = true; GEN.q = ""; renderBuild(); setTimeout(() => $("#gen-q") && $("#gen-q").focus(), 0); break;
  }
});
document.addEventListener("click", e => {
  const t = e.target.closest && e.target.closest("[data-tpl-del]"); if (!t) return;
  const i = TEMPLATES.findIndex(x => x.id === t.dataset.tplDel); if (i < 0) return;
  const [gone] = TEMPLATES.splice(i, 1); saveTemplates(); if (GEN.template === gone.id) GEN.template = ""; renderBuild();
  toast(`Deleted the template “${gone.name}”`, "Undo", () => { gone.updated = Date.now(); TEMPLATES.splice(i, 0, gone); saveTemplates(); renderBuild(); });
});
document.addEventListener("input", e => {
  if (e.target.id === "gen-q") { GEN.q = e.target.value; const r = $("#gen-results"); if (r) r.innerHTML = genResultsHTML(); }
});
document.addEventListener("change", e => {
  if (e.target.dataset && e.target.dataset.gen === "decks") { GEN.useDecks = e.target.checked; if (!GEN.cmds.length) renderBuild(); else genDraftShow(); }
  if (e.target.id === "gen-lands") { GEN.lands = Math.max(28, Math.min(42, parseInt(e.target.value, 10) || 36)); genDraftShow(); }
  if (e.target.id === "gen-template") { GEN.template = e.target.value; const t = templateById(GEN.template); if (t) GEN.lands = Math.max(28, Math.min(42, t.shape.lands)); renderBuild(); }
});
// A theme, creature type, playstyle or hot-swap of your own takes the place of the plan picked by name.
function genOwnMix() { GEN.way = ""; }
// The plan line and the draft again after a choice that leaves its control in place: a number typed into Lands is
// taken as the field is left, and a full redraw would lose the tap that left it.
function genDraftShow() {
  const el = $("#gen-plan"); if (el) el.innerHTML = genPlanHTML();
  if (GEN.hs || GEN.wait || !$("#draft-list")) return;
  const d = genDraft(); $("#draft-diff").innerHTML = draftChangeHTML(d); $("#draft-list").innerHTML = draftListHTML(d); $("#draft-sum").innerHTML = draftSumHTML(d);
}
function genIdeasHTML(b) {
  const ideas = genIdeas(b); if (!ideas.length) return "";
  return `<div class="panel"><div class="section-head"><h3>Cards you don't own that would fit</h3></div>
    <div class="results">${ideas.map(x => `<button class="bres" data-sheet="idea" data-card="${esc(x.name)}"><span><strong>${esc(x.name)}</strong> <small>${esc(x.why)}${x.price ? " · " + money(x.price) : ""}</small></span><span class="add">Look</span></button>`).join("")}</div></div>`;
}
// "Not for this build" (dismiss: suggested a little less from now on) and "Never suggest" (block),
// on a generated build: the card makes way for the next best one. Both can be undone from the toast.
function restorePref(name, prev) { PREFS.cards[norm(name)] = { ...(prev || { name: canonical(name), dismissed: 0, blocked: false, level: 0 }), at: Date.now() }; savePrefs(); GEN_IDEAS.clear(); }
// One card makes way for the next best one (or just leaves, when nothing can replace it), and isn't suggested for this
// build again. Changes the build only: the caller records the dismissal or the taste, saves and offers Undo. → the
// replacement, or null.
function swapOut(b, name) {
  const i = b.cards.findIndex(c => norm(c.name) === norm(name)); if (i < 0) return null;
  b.notHere = [...(b.notHere || []), name];
  b.keep = (b.keep || []).filter(n => norm(n) !== norm(name));
  const rep = genReplacement(b, name);
  b.cards.splice(i, 1, ...(rep ? [{ name: rep.name, qty: 1 }] : []));
  b.why = { ...(b.why || {}) }; delete b.why[name]; if (rep) b.why[rep.name] = rep.why;
  return rep;
}
function genDrop(i, block) {
  const b = curBuild(); if (!b || !b.cards[i]) return;
  const name = b.cards[i].name, prev = prefOf(name) ? { ...prefOf(name) } : null;
  const beforeCards = b.cards.map(c => ({ ...c })), beforeWhy = { ...(b.why || {}) };
  setPref(name, block ? { level: -2 } : { dismissed: dismissCount(name) + 1 });
  GEN_IDEAS.clear();
  if (block && !(b.source && b.source.kind === "generated")) {      // a deck you made yourself keeps it
    rerenderCurrent();
    toast(`${name} won't be suggested again`, "Undo", () => { restorePref(name, prev); rerenderCurrent(); });
    return;
  }
  const beforeNotHere = [...(b.notHere || [])], beforeKeep = [...(b.keep || [])];
  const rep = swapOut(b, name);
  saveBuilds(); renderBuild();
  toast(rep ? `Swapped ${name} for ${rep.name}` : `Removed ${name}`, "Undo", () => {
    b.cards = beforeCards; b.why = beforeWhy; b.notHere = beforeNotHere; b.keep = beforeKeep; restorePref(name, prev); saveBuilds(); renderBuild();
  });
}

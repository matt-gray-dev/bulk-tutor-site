"use strict";
// Bulk Tutor, the page's script, part "supported": the page of supported cards, and the requests for the cards of yours that
// aren't supported yet (0.117.0; the project notes, notes/page.md, Screens, "Supported cards").
// index.html loads these files in order, after engine.js; they are plain scripts sharing one global scope.

// ------------------------------------------------------------ requests by themselves
// Matt, Dec 28: cards added to a collection that "our lists/card data" don't cover are requested by themselves, with "a toggle ... on the
// settings page, with a default of on. Nothing identifiable to the user is shared, just cards." Rules that follow from it:
// - Nothing goes before the notice was answered (ASK.told), and never for the example or a link's collection.
// - Only a card's own name from the card data goes, never a line someone typed (engine supportOf).
// - What anyone has asked for isn't asked for again (Matt, Dec 28: "It both shows users what's already been asked for, and prevents
//   duplicate requests"; how often a card was asked for matters less to him). The app hears of others' requests once a day, so two
//   people can still ask for a card on the same day; the request box keeps one line for it.
// - A collection is a pattern, and the counts are written down once a day, so names go in no order, a few at a time, ASK_PACE.day
//   a day from one device. What is waiting reads as requested.
// ASK is the choice (bt.ask, synced: sync.js). bt.askqueue holds what Request missing cards asked for, as "kind:name", until it is sent;
// what goes by itself is worked out from the collection each time, so a card that left it or a switch turned off ends it.
let ASK = { on: true, told: false, at: 0 };
const ASK_PACE = { few: 10, day: 60, gap: 15000, more: 30000, wait: 600000 };   // ms: between messages, up to so much more, and after one that failed
const askChoice = j => ({ on: !(j && j.on === false), told: !!(j && j.told), at: outTime(j && j.at) || 0 });
function loadAsk() { try { ASK = askChoice(JSON.parse(store.get("bt.ask") || "null")); } catch {} }
function setAsk(on) { ASK = { on, told: true, at: Date.now() }; store.set("bt.ask", JSON.stringify(ASK)); syncSoon(); askShown(); askSoon(1000); }
// The lists are published in private mode only (lists.js): a site without them has nothing to say about support.
const askOffered = () => !!DATA && DATA_ENC && listsState !== "missing";
const askQueue = () => { try { const l = JSON.parse(store.get("bt.askqueue")); return Array.isArray(l) ? l.filter(x => /^(card|commander):./.test(x)) : []; } catch { return []; } };
const askSplit = x => { const at = x.indexOf(":"); return { kind: x.slice(0, at), name: x.slice(at + 1) }; };
// What is supported of your own collection (engine supportOf); null while it can't be said.
let OWN_SUP = {};
function ownSupport() {
  if (listsState !== "ready" || !ownColl()) return null;
  if (OWN_SUP.coll !== COLL || OWN_SUP.lists !== LISTS || OWN_SUP.data !== DATA) { const s = supportOf([...AGG.values()].map(a => a.name)); OWN_SUP = { coll: COLL, lists: LISTS, data: DATA, s, keys: new Set(s.cards.map(n => askKey("card", n))) }; }
  return OWN_SUP.s;
}
// Every name asked for on this device: sent, waiting, or going by itself. Read once for as long as nothing of it changes.
let ASK_IN = { mark: "", keys: new Set() };
function askKeys() {
  const own = ASK.on && ASK.told && ownSupport(), mark = `${store.get("bt.asked")}|${store.get("bt.askqueue")}`;
  if (ASK_IN.mark !== mark || ASK_IN.own !== (own || null)) ASK_IN = { mark, own: own || null, keys: new Set([...askedFor(), ...askQueue().map(x => { const a = askSplit(x); return askKey(a.kind, a.name); }), ...(own ? OWN_SUP.keys : [])]) };
  return ASK_IN.keys;
}
const askIsIn = (kind, name) => askKeys().has(askKey(kind, name)) || askedByAnyone(kind, name);
// What is still to go, in no order.
function askLeft() {
  const sent = new Set(askedFor()), own = ASK.on && ASK.told && ownSupport(), out = new Map();
  for (const a of [...askQueue().map(askSplit), ...(own ? own.cards.map(name => ({ kind: "card", name })) : [])]) {
    const k = askKey(a.kind, a.name); if (!sent.has(k) && !askedByAnyone(a.kind, a.name) && !(a.kind === "commander" ? hasPlans : cardSupported)(a.name)) out.set(k, a);
  }
  const l = [...out.values()];
  for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  return l;
}
function askAll() {
  const s = ownSupport(); if (!s) return;
  const sent = new Set(askedFor()), had = new Set(askQueue());
  for (const [kind, names] of [["commander", s.leads], ["card", s.cards]]) for (const n of names) if (!sent.has(askKey(kind, n)) && !askedByAnyone(kind, n)) had.add(`${kind}:${n}`);
  store.set("bt.askqueue", JSON.stringify([...had])); askShown(); askSoon(1000);
}
// The pace, kept so that a reload or a second tab goes on with it: {day, n: names sent that day, next: no message before}.
function askPace() {
  let p = null; try { p = JSON.parse(store.get("bt.askpace")); } catch {}
  const day = new Date().toDateString(), now = Date.now(), next = p && +p.next || 0;
  return { day, n: p && p.day === day ? +p.n || 0 : 0, next: next > now + ASK_PACE.wait ? 0 : next };
}
let ASK_TIMER = 0, ASK_DUE = 0;
function askSoon(ms = 4000) {
  const due = Date.now() + ms; if (ASK_TIMER && ASK_DUE <= due) return;
  clearTimeout(ASK_TIMER); ASK_DUE = due; ASK_TIMER = setTimeout(() => { ASK_TIMER = 0; askTick(); }, ms);
}
let ASK_BUSY = false;
async function askTick() {
  if (ASK_BUSY || !askOffered() || !((ASK.on && ownColl()) || askQueue().length)) return;
  if (listsState !== "ready") { await loadLists(); if (listsState === "unreachable") askSoon(ASK_PACE.wait); if (listsState !== "ready") return; }
  const left = askLeft(), p = askPace(), now = Date.now(); if (!left.length) { if (askQueue().length) store.del("bt.askqueue"); return; }
  if (offline() || p.n >= ASK_PACE.day) return askSoon(ASK_PACE.wait);
  if (p.next > now) return askSoon(p.next - now);
  const kind = left[0].kind, few = left.filter(a => a.kind === kind).slice(0, Math.min(ASK_PACE.few, ASK_PACE.day - p.n)).map(a => a.name);
  const gap = ASK_PACE.gap + Math.random() * ASK_PACE.more, keep = (n, next) => store.set("bt.askpace", JSON.stringify({ day: p.day, n, next }));
  ASK_BUSY = true; keep(p.n + few.length, now + gap);   // before it goes, so another tab waits
  const status = await askPost({ kind: kind === "card" ? "auto" : "auto commander", names: few }); ASK_BUSY = false;
  if (status === 204) { const keys = few.map(n => askKey(kind, n)), gone = new Set(keys); askedAdd(keys); store.set("bt.askqueue", JSON.stringify(askQueue().filter(x => { const a = askSplit(x); return !gone.has(askKey(a.kind, a.name)); }))); }
  else keep(p.n, Date.now() + ASK_PACE.wait);
  askSoon(status === 204 ? gap : ASK_PACE.wait);
}
window.addEventListener("online", () => askSoon(5000));
// Another device's choice and what it sent (sync.js): the later choice wins, and a name either sent isn't sent again.
function askMerge(j) {
  if (Array.isArray(j.sent)) { const had = new Set(askedFor()), more = j.sent.filter(x => typeof x === "string" && x.length < 200 && /^(card|commander):./.test(x) && !had.has(x)); if (more.length) askedAdd(more); }
  if (!((outTime(j.at) || 0) > ASK.at)) return false;
  ASK = askChoice(j); store.set("bt.ask", JSON.stringify(ASK)); return true;
}

// ---- the notice, before a first name goes (a banner: core.js renderBanners), and the switch in Settings. The words are placeholders.
function askNoticeHTML() {
  const s = ASK.on && !ASK.told && ownSupport(), n = s ? s.cards.filter(c => !askIsIn("card", c)).length : 0; if (!n) return "";
  return `<div class="banner info" id="ask-note"><span><strong>${n === 1 ? "1 of your cards isn't" : `${n.toLocaleString()} of your cards aren't`} supported yet.</strong> ${n === 1 ? "Its name" : "Their names"} will be requested, a few at a time, with nothing about you.</span>
    <span class="actions"><button class="btn" data-ask-auto="on">OK</button><button class="btn" data-ask-auto="off">Don't request</button><button class="btn" data-sup-list="">See supported cards</button></span></div>`;
}
const askSetHTML = () => (askOffered() ? `${switchHTML('id="ask-auto"', ASK.on, "Request missing cards automatically", "When you add a card that isn't supported yet, its name is requested. Names go a few at a time, with nothing about you.")}
      <div class="actions"><button class="btn" data-sup-list="">See supported cards</button></div>` : "");
// What the choice or the lists change on the screen.
function askShown() { renderBanners(); if (view === "supported") renderSupported(); const sw = $("#ask-auto"); if (sw) sw.checked = ASK.on; }
function listsIn() { askShown(); if (view === "settings" && listsState === "missing") renderSettings(); askSoon(); }

// ------------------------------------------------------------ the page
// Matt's pick of three mock-ups, Dec 28: your own cards first, with "a \"request all\" up top". Everything's three lists open from
// its foot. SUP: what is typed, which list is open (null: the page itself), the colors picked, how much of it shows.
const supFresh = (list = null) => ({ q: "", list, cols: new Set(), more: 60, open: new Set() });
let SUP = supFresh(), SUP_ALL = {}, SUP_LATE = 0;
const SUP_LISTS = { commanders: "Commanders with plans", cards: "Supported cards", asked: "Requested by anyone" };
function supOpen(list) { SUP = supFresh(Object.hasOwn(SUP_LISTS, list || "") ? list : null); showView("supported"); window.scrollTo({ top: 0 }); }
const supName = n => n.split(" + ").map(x => { const c = cardOf(x); return c ? c[0] : null; });
// The lists behind Everything, by name: the first two change only with the lists themselves.
function supAll() {
  if (SUP_ALL.lists === LISTS && SUP_ALL.data === DATA) return SUP_ALL;
  const sorted = names => names.map(name => ({ name, f: norm(name), whole: name.toLowerCase() })).sort((a, b) => (a.f < b.f ? -1 : 1)), find = sorted(DATA.cards.filter(Boolean).map(c => c[0]));
  return SUP_ALL = { lists: LISTS, data: DATA, find, commanders: sorted([...LISTS.keys()].map(supName).filter(x => x.every(Boolean)).map(x => x.join(" + "))).map(x => x.name),
    cards: find.filter(x => legalCard(cardOf(x.name)) && cardSupported(x.name)).map(x => x.name) };
}
// What anyone asked for that isn't there yet, by name; yours are in it before the list is next published.
function supAsked() {
  const rows = new Map(LIST_ASKED.map(a => [askKey(a.kind, a.name), { kind: a.kind, name: a.name }]));
  for (const k of askKeys()) if (!rows.has(k)) { const a = askSplit(k), n = supName(a.name); if (n.every(Boolean)) rows.set(k, { kind: a.kind, name: n.join(" + ") }); }
  return [...rows.values()].filter(a => !(a.kind === "commander" ? hasPlans : cardSupported)(a.name)).sort((a, b) => (norm(a.name) < norm(b.name) ? -1 : 1));
}
const supPlans = n => { const l = listOf(n); return l ? `${formatWaysOf(l, "").length} plans` : "Plans with a partner"; };
// One row: the name opens the card's details, and the right side says where it stands or asks for it.
function supRow(kind, name, plain = false) {
  const key = askKey(kind, name), cmd = kind === "commander", c = cardOf(name), ok = cmd ? hasPlans(name) : cardSupported(name);
  const legal = !c || legalCard(c), cost = c && c[2] !== "L" && costOf(name), what = c && !name.includes(" + ") ? [TYPE_SINGULAR[c[2]], cost ? manaHTML(cost) : ""].filter(Boolean).join(" · ") : "Partners";
  const small = ok || !legal ? what : ASK_SAID[key] ? `<span class="warn">${ASK_SAID[key]}</span>` : cmd ? "No plans yet" : "Not supported yet";
  const right = !legal ? `<span class="sup-state">Not legal in Commander</span>` : ok ? (cmd ? `<span class="sup-state">${supPlans(name)}</span>` : plain ? "" : `<span class="sup-state">Supported</span>`)
    : askIsIn(kind, name) ? `<span class="sup-state">Requested</span>` : `<button class="btn" data-ask="${kind}" data-name="${esc(name)}"${ASKING.has(key) ? " disabled" : ""} aria-label="${cmd ? "Request plans for" : "Request"} ${esc(name)}">${cmd ? "Request plans" : "Request"}</button>`;
  const text = `<strong>${esc(name)}</strong><small>${small}</small>`;
  return `<div class="sup-row" data-sup-row="${esc(key)}">${name.includes(" + ") ? `<span class="sup-name">${text}</span>` : `<button class="sup-name" data-sheet="browse" data-card="${esc(name)}">${text}</button>`}${right}</div>`;
}
const supRows = (rows, most = SUP.more) => `<div class="panel"><div class="results">${rows.slice(0, most).map(r => supRow(r.kind, r.name, r.plain)).join("")}</div>${rows.length > most ? `<div class="actions center"><button class="btn" data-sup-more>Show more (${(rows.length - most).toLocaleString()} left)</button></div>` : ""}</div>`;
// What a search finds among every card there is, whatever is known of it.
function supFound() {
  const q = norm(SUP.q), first = [], rest = [];
  for (const x of supAll().find) { const at = x.f.indexOf(q); if (!at) first.push(x.name); else if (at > 0 || x.whole.includes(q)) rest.push(x.name); }
  const rows = [...first, ...rest].map(name => ({ kind: canLead(LOOKUP.get(norm(name)), cardOf(name), "") ? "commander" : "card", name }));
  return rows.length ? `<p class="muted small" role="status">${cardsWord(rows.length)}</p>${supRows(rows)}` : `<p class="muted" role="status">No card is called “${esc(SUP.q.trim())}”.</p>`;
}
function supMineHTML() {
  const s = ownSupport(); if (!s) return "";
  const not = (kind, names) => names.filter(n => !askIsIn(kind, n)).length, cards = not("card", s.cards), leads = not("commander", s.leads), miss = s.cards.length, num = n => n.toLocaleString();
  const say = [miss && !cards ? (miss === 1 ? "The other one is requested." : `The other ${num(miss)} are requested.`) : "", s.leads.length && !leads ? "Plans are requested for your commanders without them." : ""].filter(Boolean).join(" ");
  const group = (k, title, line, kind, names) => { const most = SUP.open.has(k) ? names.length : 4;
    return names.length ? `<div class="sup-sect"><h3>${title}</h3>${line ? `<p class="muted small">${line}</p>` : ""}<div class="panel"><div class="results">${names.slice(0, most).map(n => supRow(kind, n)).join("")}</div>${names.length > most ? `<div class="actions"><button class="btn" data-sup-open="${k}">Show all ${num(names.length)}</button></div>` : ""}</div></div>` : ""; };
  const byName = names => [...names].sort((a, b) => (norm(a) < norm(b) ? -1 : 1));
  const both = [group("leads", "Your commanders without plans", [s.planned ? `${num(s.planned)} of yours ${s.planned === 1 ? "has" : "have"} plans.` : "", leads ? "Request the ones you want to build." : ""].filter(Boolean).join(" "), "commander", byName(s.leads)),
    group("cards", "Your cards not supported yet", "They still work: the deck builder goes by their text.", "card", byName(s.cards))].join("");
  return `<div class="panel" id="sup-mine"><p class="sup-n"><strong>${num(s.all - miss)} of your ${num(s.all)} different cards</strong> are supported.</p>
      <div class="bar" aria-hidden="true"><span style="width:${s.all ? (s.all - miss) / s.all * 100 : 0}%"></span></div>${say ? `<p class="muted small" role="status">${say}</p>` : ""}
      ${cards || leads ? `<div class="actions"><button class="btn primary" data-ask-all>Request missing ${cards ? "cards" : "plans"}</button></div><p class="muted small">Requests ${[cards ? (cards === 1 ? "1 card" : `${num(cards)} cards`) : "", leads ? `plans for ${leads === 1 ? "1 commander" : `${num(leads)} commanders`}` : ""].filter(Boolean).join(" and ")}. Names go a few at a time, with nothing about you.</p>` : ""}</div>
    ${both ? `<div class="sup-pair">${both}</div>` : ""}`;
}
function supOutHTML() {
  if (SUP.list) {
    const all = SUP.list === "asked" ? supAsked() : supAll()[SUP.list].map(name => ({ kind: SUP.list === "commanders" ? "commander" : "card", name, plain: true })), q = norm(SUP.q);
    const ident = n => n.split(" + ").map(x => (cardOf(x) || [])[1] || "").join("");
    const rows = all.filter(r => (!q || norm(r.name).includes(q)) && (!SUP.cols.size || [...SUP.cols].some(c => (c === "C" ? !ident(r.name) : ident(r.name).includes(c)))));
    return `<p class="muted small" role="status">${rows.length === all.length ? all.length.toLocaleString() : `${rows.length.toLocaleString()} of ${all.length.toLocaleString()}`}</p>
      ${rows.length ? supRows(rows) : `<p class="muted">${all.length ? "Nothing here matches." : "Nothing is waiting right now."}</p>`}`;
  }
  if (SUP.q.trim()) return supFound();
  const all = supAll();
  return `${supMineHTML()}<div class="sup-sect"><h3>Everything</h3><div class="panel"><div class="results">${Object.entries(SUP_LISTS).map(([k, l]) => `<button class="bres" data-sup-list="${k}"><span><strong>${l}</strong></span><span class="sup-state num">${(k === "asked" ? supAsked() : all[k]).length.toLocaleString()} ${MARK.go}</span></button>`).join("")}</div></div></div>`;
}
function renderSupported() {
  const el = $("#view-supported"); if (!el) return;
  if (DATA && ["idle", "unreachable"].includes(listsState) && !offline()) loadLists();
  const head = `<div><h2 id="supported-title">${SUP.list ? SUP_LISTS[SUP.list] : "Supported cards"}</h2>${SUP.list ? "" : `<p class="muted">Bulk Tutor has studied these for deck building. Any other card still works: the deck builder goes by its text.</p>`}</div>`;
  if (!DATA || listsState !== "ready") {
    el.innerHTML = head + (!DATA ? noDataHTML("This page needs") : listsState === "missing" ? `<p class="muted">This copy of Bulk Tutor has no list of supported cards.</p>` : listsState === "loading" ? `<p class="muted" role="status">Loading the lists…</p>`
      : `<div class="empty panel"><p>The lists aren't saved on this device yet, and they couldn't be loaded.</p><div class="actions"><button class="btn" data-sup-again>Try again</button></div></div>`);
    return;
  }
  const label = SUP.list ? `Search ${SUP.list === "asked" ? "requests" : SUP.list}` : "Look up any card or commander";
  el.innerHTML = `${head}<div class="search-field">${SEARCH_ICON}<input type="search" id="sup-q" value="${esc(SUP.q)}" aria-label="${label}" placeholder="${label}" autocomplete="off"></div>
    ${SUP.list ? `<div class="qchips eq qcolors" role="group" aria-label="Color" style="--n:6">${["W", "U", "B", "R", "G", "C"].map(c => `<button class="qchip" data-sup-color="${c}" aria-pressed="${SUP.cols.has(c)}" aria-label="${COLOR_NAMES[c]}">${pip(c)}</button>`).join("")}</div>` : ""}
    <div id="sup-out">${supOutHTML()}</div>`;
}
const supPaint = () => { const out = $("#sup-out"); if (out && listsState === "ready") out.innerHTML = supOutHTML(); else renderSupported(); };
// A tapped request came back (lists.js askSend): its row says so, and keeps the focus its button had.
function supportedAsked(key) {
  if (view !== "supported") return;
  const at = document.activeElement, here = !at || at === document.body || (at.closest && at.closest("#sup-out"));
  supPaint(); const row = here && [...document.querySelectorAll("[data-sup-row]")].find(x => x.dataset.supRow === key), to = row && row.querySelector("button"); if (to) to.focus({ preventScroll: true });
}
document.addEventListener("input", e => {
  if (e.target.id !== "sup-q") return;
  SUP.q = e.target.value; SUP.more = 60; clearTimeout(SUP_LATE); SUP_LATE = setTimeout(supPaint, 120);
});
document.addEventListener("change", e => { if (e.target.id === "ask-auto") setAsk(e.target.checked); });
document.addEventListener("click", e => {
  const t = e.target.closest && e.target.closest("[data-sup-list], [data-sup-more], [data-sup-open], [data-sup-color], [data-sup-again], [data-ask-all], [data-ask-auto]"); if (!t) return;
  const d = t.dataset;
  if (d.supList != null) supOpen(d.supList);
  else if (d.supMore != null) { const n = SUP.more; SUP.more += 200; supPaint(); const row = document.querySelectorAll("#sup-out .sup-row")[n], to = row && row.querySelector("button"); if (to) to.focus({ preventScroll: true }); }
  else if (d.supOpen) { SUP.open.add(d.supOpen); supPaint(); }
  else if (d.supColor) { if (!SUP.cols.delete(d.supColor)) SUP.cols.add(d.supColor); SUP.more = 60; t.setAttribute("aria-pressed", String(SUP.cols.has(d.supColor))); supPaint(); }
  else if (d.supAgain != null) { loadLists(); renderSupported(); }
  else if (d.askAll != null) { askAll(); toast("Requested. The names go a few at a time."); }
  else if (d.askAuto) { setAsk(d.askAuto === "on"); if (!ASK.on) toast("Your cards won't be requested. The switch is in Settings."); }
});

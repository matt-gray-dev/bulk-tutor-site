"use strict";
// Bulk Tutor, the page's script, part "about": the version, installing, the theme, About, feedback, problem reports, credits and legal lines, files shared into the app.
// index.html loads these files in order, after engine.js; they are plain scripts sharing one global scope.

// ------------------------------------------------------------ version, install, sharing into the app
const APP_VERSION = "0.127.0";   // bump with each batch of changes; shown in About and the footer
const UA = navigator.userAgent;
const isIOS = /iPad|iPhone|iPod/.test(UA) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isAndroid = /Android/i.test(UA);
const isStandalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const isFramed = window.top !== window;   // embedded in another page: installing there would install that page's site
let installEvt = null;
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvt = e; renderBanners(); });
window.addEventListener("appinstalled", () => { installEvt = null; store.set("bt.install", "done"); renderBanners(); });

// About's install section (0.105.7; Matt, Nov 20: a friend reading About on a computer couldn't tell the steps were
// for phones). Headed "Install it as a mobile app" in his words, with each phone's steps under its own name on every
// device (this device's first), so a computer shows how to put it on your phone; a computer adds "Desktop" after them
// (his call, Nov 20, 08:30: "Keep it, but put it under the subheader 'desktop'").
function installOSHTML(os) {
  if (os === "iphone") return `<div class="install-os" data-install-os="iphone"><h4>iPhone</h4>
    <ol class="steps"><li>Open this page in Safari.</li><li>Tap the Share button (a square with an arrow). If it isn't in view, it's in the menu behind ${icon("i-pagemenu", "inl-ic")} at the left of the address bar (••• on some iPhones).</li><li>Tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.</li></ol>
    <p class="muted">It also keeps your data safe: Safari clears saved data for sites you haven't visited in about a week, but Home Screen apps are exempt.</p></div>`;
  return `<div class="install-os" data-install-os="android"><h4>Android</h4>
    ${isAndroid && installEvt ? `<div class="actions"><button class="btn primary" data-install>Install Bulk Tutor</button></div>`
      : `<ol class="steps"><li>Open this page in Chrome.</li><li>Tap the ⋮ menu.</li><li>Tap <strong>Install app</strong> (or <strong>Add to Home screen</strong>).</li></ol>`}
    <p class="muted">Once it's installed, you can share a ManaBox export straight to Bulk Tutor from the share menu.</p></div>`;
}
function installStepsHTML() {
  if (isStandalone()) return `<p>You're using the installed app.</p>`;
  if (isFramed) return `<p class="muted">Open Bulk Tutor at its own address (your GitHub Pages link) to install it.</p>`;
  const phones = (isAndroid ? ["android", "iphone"] : ["iphone", "android"]).map(installOSHTML).join("");
  if (isIOS || isAndroid) return phones;
  return phones + `<div class="install-os" data-install-os="desktop"><h4>Desktop</h4>${installEvt
    ? `<p>Your browser can install it on this computer.</p><div class="actions"><button class="btn" data-install>Install on this computer</button></div>`
    : `<p>In Chrome or Edge, click the install icon at the right end of the address bar. In Safari on a Mac, choose <strong>File → Add to Dock</strong>.</p>`}</div>`;
}
// On iPhone, a Home Screen app has its own storage, separate from Safari's: offer Dropbox as the bridge.
function showHomeScreenSyncHint() {
  return isIOS && isStandalone() && dbxAvailable() && !dbxConnected() && !DBX.awaitingCode && !store.get("bt.hs-sync") && (!COLL || COLL.example) && !visiting();   // (not on a visit to the example: your data is here)
}
function showInstallHint() {
  return !isFramed && !isStandalone() && !store.get("bt.install") && (isIOS || isAndroid) && !!COLL && !COLL.example;
}
function installHintHTML() {
  return `<div class="banner info"><span><strong>Add Bulk Tutor to your Home Screen.</strong> It opens like an app and works offline${isIOS ? ", and Safari won't clear your decks the way it does for sites you haven't visited in a while" : ""}.</span>
    <span class="actions">${installEvt ? `<button class="btn" data-install>Install</button>` : `<button class="btn" data-about>Show me how</button>`}<button class="btn" data-install-dismiss>Not now</button></span></div>`;
}
// Theme: "system" follows the device; "light" / "dark" set data-theme on <html>, which the color tokens follow.
const themePref = () => store.get("bt.theme") || "system";
function applyTheme(t) {
  if (t === "light" || t === "dark") document.documentElement.dataset.theme = t;
  else delete document.documentElement.dataset.theme;
}
const themeSegHTML = () => [["system", "System"], ["light", "Light"], ["dark", "Dark"]]
  .map(([k, label]) => `<button data-theme-pick="${k}" aria-pressed="${themePref() === k}">${label}</button>`).join("");
document.addEventListener("click", e => {
  const t = e.target.closest && e.target.closest("[data-theme-pick]"); if (!t) return;
  const k = t.dataset.themePick;
  if (k === "system") store.del("bt.theme"); else store.set("bt.theme", k);
  applyTheme(k);
  const seg = $("#theme-seg"); if (seg) seg.innerHTML = themeSegHTML();
});
// The heading takes the focus as the sheet opens (0.94.1): left to itself the browser gives it to the first link,
// which is down in the credits, and scrolls the sheet there. A sheet opened before is also put back at its top.
function openAbout(to) {
  $("#about-body").innerHTML = `${sheetTop("about-title", "Bulk Tutor", `<span class="beta" aria-hidden="true">Beta</span><span class="muted small">Version ${APP_VERSION}</span>`)}
    <p>A work in progress, shared with a few friends for testing. Expect rough edges and changes; it isn't ready for public use yet.</p>
    <p class="muted">${dbxConnected() ? "Your collection and decks are kept in this browser and synced to your own Dropbox. Nothing goes anywhere else." : "Your collection and decks stay in this browser. Nothing is uploaded unless you connect your own Dropbox (in Settings)."}</p>
    ${exampleAboutHTML()}
    <h3 id="about-install">Install it as a mobile app</h3>
    <p>It opens full screen from your Home Screen and works with no connection: your collection, your decks, the card data, combos and every card's text are kept on this device, with pictures for the cards you've looked at. To keep the pictures for all your builds and decks, or your whole collection, see Offline in Settings.</p>
    ${installStepsHTML()}
    <h3 id="about-prices">Prices</h3>
    <p>Prices come from Scryfall, which carries TCGplayer's market price in US dollars and Cardmarket's in euros. The site refreshes them once a day.${PRICES_UPDATED ? ` The prices you're seeing are from ${priceWhenHTML()}.` : ""} The currency prices are displayed in can be changed in Settings.</p>
    ${pricesOldHTML()}
    <p>Your own cards are valued by their printing and finish (regular, foil or etched) when your import names them. A copy with no printing named, and any card you don't own, uses the card's cheapest printing.</p>
    <p class="muted">Every price is for a Near Mint copy. Bulk Tutor keeps each copy's condition and language from your import but doesn't price them, so a played copy or one in another language may be worth less, or more, than shown. Treat the values as a guide, not an appraisal.</p>
    <h3>Credits and legal</h3>
    <p>${creditsHTML()}</p>
    <p class="muted">${legalHTML()}</p>
    <p class="muted">${OWN_HTML}</p>
    <h3>Questions or feedback</h3>
    <p>Bug reports, ideas and “this card looks wrong” are all welcome. For a reply, email Matt at ${contactLink()}.</p>
    <div class="actions"><button class="btn" data-feedback>Send feedback</button></div>
    <p class="muted">Something broken? “Report a problem” starts an email with your version, device and setup filled in. If email doesn't open, copy the details instead.</p>
    <div class="actions"><a class="btn" data-report href="${reportMailto()}">Report a problem</a><button class="btn" data-report-copy>Copy problem details</button></div>
    <div id="report-out"></div>`;
  const dlg = $("#about");
  if (typeof dlg.showModal === "function") { if (!dlg.open) dlg.showModal(); } else dlg.setAttribute("open", "");
  const at = to && $(`#about-${CSS.escape(to)}`);
  if (at) at.scrollIntoView({ block: "start" }); else dlg.scrollTop = 0;   // "How prices work" opens at Prices, anything else at the top
}
function closeAbout() { const dlg = $("#about"); if (dlg.open) { if (typeof dlg.close === "function") dlg.close(); else dlg.removeAttribute("open"); } }
document.addEventListener("click", async e => {
  if (e.target.id === "about") { closeAbout(); return; }   // tap outside the sheet
  const t = e.target.closest && e.target.closest("[data-about], [data-install], [data-install-dismiss], [data-hs-dismiss]");
  if (!t) return;
  if (t.hasAttribute("data-about")) openAbout(t.dataset.about);
  else if (t.hasAttribute("data-install-dismiss")) { store.set("bt.install", "dismissed"); renderBanners(); }
  else if (t.hasAttribute("data-hs-dismiss")) { store.set("bt.hs-sync", "dismissed"); renderBanners(); }
  else if (t.hasAttribute("data-install") && installEvt) {
    const evt = installEvt; installEvt = null;
    try { await evt.prompt(); const choice = await evt.userChoice; if (choice && choice.outcome === "accepted") store.set("bt.install", "done"); } catch {}
    closeAbout(); renderBanners();
  }
});
const CONTACT = ["matt", "bulktutor.com"].join("@");
const contactLink = () => `<a href="mailto:${CONTACT}?subject=${encodeURIComponent("Bulk Tutor")}">${CONTACT}</a>`;
const VIEW_NAMES = { home: "Home", build: "Workbench", browse: "Your cards", import: "Import", decks: "Find decks", deck: "Find decks (a deck)", combos: "Combos", settings: "Settings", supported: "Supported cards" };
// What a bug report needs, without anything personal beyond counts.
// What the screen measures, for a report of bars or sheets out of place (0.92.1; Matt's phone, Nov 14: the tab bar
// and header scrolled with the page and a sheet didn't show, until the app was opened again): the view's size,
// scale and offset, the page's size, where the header and the tab bar are, and what the sheets were last told.
function screenMeasures() {
  const vv = window.visualViewport, root = document.documentElement, r = sel => { const el = document.querySelector(sel); return el ? el.getBoundingClientRect() : null; };
  const head = r("header.top"), tabs = r("nav.tabs"), n = x => Math.round(x * 10) / 10;
  return [vv ? `view ${n(vv.width)}×${n(vv.height)} at ×${n(vv.scale)}, offset ${n(vv.offsetLeft)},${n(vv.offsetTop)}` : "no view",
    `page ${root.clientWidth}×${root.clientHeight}, ${root.scrollWidth} wide, scrolled ${n(scrollY)}`,
    `header ${head ? `${n(head.top)} to ${n(head.bottom)}` : "none"}`, `tabs ${tabs ? `${n(tabs.top)} to ${n(tabs.bottom)}` : "none"}`,
    `keyboard ${root.style.getPropertyValue("--kb") || "down"}`].join("; ");
}
const osName = () => (isIOS ? "iPhone/iPad" : isAndroid ? "Android" : /Mac/.test(UA) ? "Mac" : /Windows/.test(UA) ? "Windows" : /Linux/.test(UA) ? "Linux" : "Other");
const deviceWords = () => `${osName()}, ${isStandalone() ? "installed app" : "browser"}`;
function reportDetails() {
  const coll = COLL && !COLL.example ? `${COLL.entries.reduce((n, e) => n + e.qty, 0).toLocaleString()} cards from ${COLL.source}${COLL.importedAt ? `, imported ${shortDate(Date.parse(COLL.importedAt))}` : ""}` : visiting() ? `${recCount(REC).toLocaleString()} cards (looking at the example)` : "none (example collection)";
  const s = DBX.state || {};
  return [
    `Bulk Tutor ${APP_VERSION}`,
    `Page: ${VIEW_NAMES[view] || view}`,
    `Device: ${deviceWords()}, window ${innerWidth}×${innerHeight}`,
    `Screen: ${screenMeasures()}`,
    `Browser: ${UA}`,
    `Card data: ${DATA ? `${DATA.version || "?"}${DATA.demo ? " (demo)" : ""}, ${DATA.decks.length} decks, ${DATA.cards.length.toLocaleString()} cards` : "not loaded"}`,
    `Collection: ${coll}`,
    `Decks: ${myDecks().length}${MINE ? ` (and ${BUILDS.length} on the example)` : ""}, card view: ${CARDVIEW}`,
    `Dropbox: ${dbxConnected() ? `connected${s.synced ? `, synced ${ago(s.synced)}` : ""}${DBX.status === "error" ? `, last error: ${DBX.error}` : ""}` : dbxAvailable() ? "not connected" : "not set up"}`,
  ].join("\n");
}
// The report is written again at the tap, so it says the screen as it is then, not as it was when the link was drawn.
document.addEventListener("click", e => { const a = e.target.closest && e.target.closest("a[data-report]"); if (a) a.href = reportMailto(); }, true);
function reportMailto() {
  const body = `What happened?\n\n\nWhat did you expect to happen?\n\n\n---\n${reportDetails()}`;
  return `mailto:${CONTACT}?subject=${encodeURIComponent(`Bulk Tutor problem (${APP_VERSION})`)}&body=${encodeURIComponent(body)}`;
}
document.addEventListener("click", e => {
  if (e.target.closest && e.target.closest("[data-report-copy]")) copyText(reportDetails(), "#report-out", "Copied the problem details");
});
// ------------------------------------------------------------ feedback (0.118.0)
// Matt, Dec 28: one box in a sheet (his pick of three mock-ups), the messages kept 30 days on the request box's server
// (server/requests/worker.js, /feedback) and sorted by an AI for him. What goes along is what feedWith says and nothing
// else (the server adds the day): a new thing there is his to decide, and the server refuses it. What is typed is kept in this browser (bt.feedback) until
// it is sent, so a lost connection or a closed app loses nothing. The words are placeholders.
const FEEDBACK_LONG = 2000;
let FEED = { state: "write", why: "" };   // "write", "sending", "sent" or "failed", and what went wrong
const feedText = () => store.get("bt.feedback") || "";
const feedScreen = () => { const v = (view === "settings" || view === "supported") && SETTINGS_FROM ? SETTINGS_FROM : view; return VIEW_NAMES[v] || v || "Start"; };
const feedWith = () => ({ version: APP_VERSION, screen: feedScreen(), device: deviceWords() });
// The card or deck a message is about (0.119.0; Matt, Dec 29: "Card or deck"): a tick each, off to start, for the last card whose details
// were opened (cardviews.js) and the last deck on the screen (workbench.js), a draft too, on this visit. A tick is for that card or that
// deck, so another one opened since starts off again. Only names from the card data go, and never where a card is kept or its price.
const FEED_CARDS = 250;   // the server takes no more (DECK_MOST)
let FEED_SEEN = { card: "", deck: "" }, FEED_ON = { card: "", deck: "" };   // a card's name; a deck's id, or "draft"
const feedNames = l => l.map(n => cardOf(n)).filter(Boolean).map(c => c[0]);
function feedPlan(o) {
  const st = o.way ? null : styleOf(o.style);
  return [o.format ? "Pauper Commander" : "", o.way || planLabel(o), st ? st.name : "", hasPop() ? POP_NOTCHES[o.pop != null ? o.pop : POP_DEFAULT] : "", o.worth ? worthWord(o.worth) : "", o.lands ? `${o.lands} lands` : ""].filter(Boolean).join(", ");
}
function feedDeck() {
  if (!DATA || !FEED_SEEN.deck) return null;
  const draft = FEED_SEEN.deck === "draft", d = draft && !GEN.edit && GEN.cmds.length ? GEN.shown : null, b = draft ? null : BUILDS.find(x => x.id === FEED_SEEN.deck);
  const of = d ? { name: genDeckName(d.opts, d.tpl), commanders: d.opts.commanders, plan: feedPlan(d.opts), cards: d.res.cards }
    : b ? (({ known, o }) => ({ name: b.name, commanders: b.commanders, plan: known ? feedPlan(o) : "Your own list", cards: b.cards }))(planOnDeck(b)) : null;
  if (!of) return null;
  const cards = of.cards.filter(c => cardOf(c.name)).slice(0, FEED_CARDS).map(c => `${Math.min(c.qty, 999)} ${cardOf(c.name)[0]}`);
  return cards.length ? { name: [...of.name].slice(0, 100).join(""), commanders: feedNames(of.commanders).slice(0, 3), plan: of.plan, cards } : null;
}
// What is ticked, as it is sent: { card, deck }, either or both; nothing ticked, nothing at all.
function feedAbout() {
  const card = FEED_ON.card && FEED_ON.card === FEED_SEEN.card ? FEED_ON.card : "", deck = FEED_ON.deck && FEED_ON.deck === FEED_SEEN.deck ? feedDeck() : null;
  return card || deck ? { about: { ...(card ? { card } : {}), ...(deck ? { deck } : {}) } } : {};
}
function feedAboutHTML(busy) {
  const tick = (what, name, sub) => `<label class="check"><input type="checkbox" data-feed-on="${what}"${FEED_ON[what] === FEED_SEEN[what] ? " checked" : ""}${busy ? " disabled" : ""}><span>Include the ${what} <strong>${esc(name)}</strong>${sub}</span></label>`;
  const deck = feedDeck(), rows = [FEED_SEEN.card ? tick("card", FEED_SEEN.card, "") : "", deck ? tick("deck", deck.name, `<small class="muted">Its name, commander, plan and cards</small>`) : ""].join("");
  return rows ? `<div class="feed-about" role="group" aria-label="What it's about">${rows}</div>` : "";
}
function feedWithHTML() {
  const w = feedWith(), { card, deck } = feedAbout().about || {};
  return `<ul class="feed-with small muted"><li>Bulk Tutor ${esc(w.version)}</li><li>The screen you came from: ${esc(w.screen)}</li><li>${esc(w.device)}</li><li>Today's date</li>${card ? `<li>The card: ${esc(card)}</li>` : ""}${deck ? `<li>The deck: ${esc(deck.name)}, its commander, its plan and the names of its cards</li>` : ""}</ul><p class="small muted">${card || deck ? "Nothing about where your cards are or what they cost." : "Nothing about your cards or decks."}</p>`;
}
const feedReady = t => /[\p{L}\p{N}]/u.test(t);
const feedLeft = t => (t.length > FEEDBACK_LONG - 200 ? `${(FEEDBACK_LONG - t.length).toLocaleString()} characters left` : "");
function feedbackHTML() {
  const t = feedText(), busy = FEED.state === "sending";
  return `${sheetTop("feedback-title", "Send feedback")}
    ${FEED.state === "sent" ? `<div class="feed-sent" id="feed-sent" role="status" tabindex="-1"><p><strong>Sent, thank you.</strong></p><p>Want a reply? Email ${contactLink()} instead, since this doesn't say who you are.</p></div>`
    : `<textarea id="feed-text" class="feed-text" maxlength="${FEEDBACK_LONG}" aria-label="Your feedback" placeholder="A problem, an idea, a card that looks wrong…"${busy ? " readonly" : ""}>${esc(t)}</textarea>
    <p class="small muted" id="feed-left" role="status">${feedLeft(t)}</p>
    ${feedAboutHTML(busy)}
    <details class="gen-more"><summary>What's sent with it</summary><div id="feed-with">${feedWithHTML()}</div></details>
    <p class="note" id="feed-why" role="alert"${FEED.why ? "" : " hidden"}>${FEED.why}</p>
    <button class="btn primary" data-feedback-send${busy || !feedReady(t) ? " disabled" : ""}>${busy ? "Sending…" : FEED.state === "failed" ? "Try again" : "Send"}</button>`}`;
}
const feedDraw = () => { $("#feedback-body").innerHTML = feedbackHTML(); };
function openFeedback() {
  closeAbout();
  if (FEED.state !== "sending") FEED = { state: "write", why: "" };
  feedDraw(); openDlg($("#feedback"));
}
async function sendFeedback() {
  const text = feedText().trim(); if (FEED.state === "sending" || !feedReady(text)) return;
  FEED = { state: "sending", why: "" }; feedDraw();
  const status = await askPost({ text, ...feedWith(), ...feedAbout() }, "feedback");
  if (status === 204) { store.del("bt.feedback"); FEED_ON = { card: "", deck: "" }; FEED = { state: "sent", why: "" }; }
  else FEED = { state: "failed", why: status === 429 ? `<strong>That didn't send.</strong> The feedback box is full for today. Your message is kept here, so try again tomorrow.`
    : `<strong>That didn't send.</strong> ${offline() ? "You seem to be offline. Your message is kept here, so try again when you're connected." : "Your message is kept here, so try again in a while."}` };
  feedDraw();
  if ($("#feedback").open) { const f = $(FEED.state === "sent" ? "#feed-sent" : "[data-feedback-send]"); if (f) f.focus(); }
  else toast(status === 204 ? "Feedback sent, thank you" : "Your feedback didn't send. It's kept in Send feedback.");
}
$("#feedback").addEventListener("change", e => {
  const what = e.target.dataset.feedOn; if (!what) return;
  FEED_ON[what] = e.target.checked ? FEED_SEEN[what] : ""; $("#feed-with").innerHTML = feedWithHTML();
});
$("#feedback").addEventListener("input", e => {
  if (e.target.id !== "feed-text") return;
  const t = e.target.value; if (t) store.set("bt.feedback", t); else store.del("bt.feedback");
  $("#feed-left").textContent = feedLeft(t); $("[data-feedback-send]").disabled = !feedReady(t);
});
document.addEventListener("click", e => {
  const t = e.target.closest && e.target.closest("[data-feedback], [data-feedback-send]");
  if (e.target.id === "feedback") return closeDlg($("#feedback"));   // tap outside the sheet
  if (!t) return;
  if (t.hasAttribute("data-feedback")) openFeedback(); else if (t.hasAttribute("data-feedback-send")) sendFeedback(); else closeDlg($("#feedback"));
});
function renderContacts() { document.querySelectorAll("[data-contact]").forEach(el => { el.innerHTML = contactLink(); }); }
// Credits and the Fan Content Policy notice: written once, shown in the footer and in About. The first
// three sentences of the notice are the wording the policy asks for; keep them as they are.
const ext = (href, text) => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
// Credits follow the data that's actually loaded: the fetcher lists the sources a refresh used in
// DATA.credits ("edhrec" decks, "edhrec-ranks" via Scryfall, "spellbook" combos). Scryfall is always
// credited, because the page loads card images and mana symbols from it directly. Demo data is hand-made.
function dataCredits() {
  if (!DATA || DATA.demo) return new Set();
  if (Array.isArray(DATA.credits)) return new Set(DATA.credits);
  return new Set([...(DATA.decks.length ? ["edhrec"] : []), "edhrec-ranks", "spellbook"]);   // data from before 0.20.0
}
function creditsHTML() {
  const c = dataCredits(), parts = [];
  if (c.has("edhrec")) parts.push(`deck data from ${ext("https://edhrec.com", "EDHREC")}`);
  parts.push(`card data${c.has("edhrec-ranks") ? ` (including ${ext("https://edhrec.com", "EDHREC")}'s popularity ranks)` : ""}, prices, card images and mana symbols from ${ext("https://scryfall.com", "Scryfall")}`);
  if (c.has("spellbook")) parts.push(`combos from ${ext("https://commanderspellbook.com", "Commander Spellbook")}`);
  const s = parts.join("; ") + ".";
  return s[0].toUpperCase() + s.slice(1);
}
const OWN_HTML = `All other content © 2026 Bulk Tutor.`;
// The policy's own sentences stay verbatim; the affiliation list names whoever the credits name.
function legalHTML() {
  const c = dataCredits(), names = ["Wizards of the Coast", "Scryfall"];
  if (c.has("edhrec") || c.has("edhrec-ranks")) names.push("EDHREC");
  if (c.has("spellbook")) names.push("Commander Spellbook");
  const list = names.length > 2 ? names.slice(0, -1).join(", ") + " or " + names.at(-1) : names.join(" or ");
  return `Bulk Tutor is unofficial Fan Content permitted under the ${ext("https://company.wizards.com/en/legal/fancontentpolicy", "Fan Content Policy")}. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC. This includes the mana symbols, card names, text and images. Bulk Tutor is not affiliated with ${list}.`;
}
function renderLegal() {
  document.querySelectorAll("[data-credits]").forEach(el => { el.innerHTML = creditsHTML(); });
  document.querySelectorAll("[data-own]").forEach(el => { el.innerHTML = OWN_HTML; });
  document.querySelectorAll("[data-legal]").forEach(el => { el.innerHTML = legalHTML(); });
}
renderLegal();
renderContacts();
function renderVersion() {
  const el = $("#footer-ver");
  if (el) el.innerHTML = `Bulk Tutor ${APP_VERSION} beta: a work in progress, shared for testing.`;   // About and install sits above it (0.105.3)
}
renderVersion();

// Ask the browser to keep this site's data (builds, saved decks) instead of clearing it under storage pressure.
// Chrome and Safari decide quietly; Firefox would show a prompt, so it's skipped there.
if (navigator.storage && navigator.storage.persist && !/Firefox\//.test(UA)) {
  navigator.storage.persisted().then(p => p || navigator.storage.persist()).catch(() => {});
}

// Android: a file shared to the installed app arrives via the service worker (manifest share_target),
// which stashes it and opens ?shared=1. Pick it up and run it through the normal import.
async function takeShared() {
  if (!new URLSearchParams(location.search).has("shared")) return null;
  try { history.replaceState(history.state, "", location.pathname + location.hash); } catch {}
  if (!("caches" in window)) return null;
  try {
    const key = new URL("shared-item", location.href).href;
    let cache = null, res = null;
    for (const name of ["bulk-tutor-share", "binder-brew-share"]) { cache = await caches.open(name); res = await cache.match(key); if (res) break; }
    if (!res) return null;
    await cache.delete(key);
    const at = +(res.headers.get("x-at") || 0);
    if (!(Date.now() - at < 10 * 60e3)) return null;   // shared in the last ten minutes, or it isn't this share (L9)
    return { text: await res.text(), name: decodeURIComponent(res.headers.get("x-name") || "Shared file"), kind: res.headers.get("x-kind") || "file" };
  } catch { return null; }
}

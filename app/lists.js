"use strict";
// Bulk Tutor, the page's script, part "lists": loads the card lists the generator and tuning go by for a commander that has
// one (engine setLists; the project notes, notes/deck-building.md, Card lists).
// index.html loads these files in order, after engine.js; they are plain scripts sharing one global scope.

// data/lists.json.enc, about 0.4 MB, asked for the first time a deck or New deck is on the screen: nothing before that
// needs it. The lists are published in private mode only, so a site without them builds as it did before there were any.
let LISTS_LOAD = null, listsState = "idle";   // "loading", "ready", "missing" (the site has none) or "unreachable" (asked again)
function loadLists() {
  if (LISTS_LOAD) return LISTS_LOAD;
  if (!DATA) return Promise.resolve();
  listsState = "loading";
  return LISTS_LOAD = loadJSON("lists").then(d => {
    if (!d || d.format !== 2) { listsState = "missing"; return; }
    setLists(d.lists, d.names, d.more, d.asked); listsState = "ready";
  }).catch(e => { LISTS_LOAD = null; listsState = e.message === "unreachable" ? "unreachable" : "missing"; }).then(() => {
    // What is on the screen was worked out without them. A field being typed in is left alone: the next draw has them.
    if (view === "build" && !document.querySelector("#view-build :is(input:not([type=checkbox]), textarea, select):focus")) renderBuild();
    listsIn();   // what they say about your own cards (supported.js)
  });
}

// ------------------------------------------------------------ asking for a commander or a card the lists lack (0.116.0)
// Matt, Dec 25: "a mechanism for users to request new cards/commanders be added", on a server of ours "as long as we're not
// holding user data". A tap sends the name to the request box, which counts it and keeps nothing else (the project notes,
// notes/layout.md). What was asked for here is remembered here, so a name is sent once. The words are placeholders.
// Several at once, by themselves or by Request missing cards: supported.js.
const ASK_URL = "https://ask.bulktutor.com/", ASKED_MOST = 20000;
const askKey = (kind, name) => `${kind}:${norm(name)}`;
const askedFor = () => { try { const l = JSON.parse(store.get("bt.asked")); return Array.isArray(l) ? l : []; } catch { return []; } };
const askedAdd = keys => store.set("bt.asked", JSON.stringify([...new Set([...askedFor(), ...keys])].slice(-ASKED_MOST)));
const ASKING = new Set(), ASK_SAID = {};   // the names on their way, and what went wrong with one, by key
let ASK_LINE = Promise.resolve();          // taps go one after another
const askWords = kind => (kind === "commander" ? "Request plans" : "Request this card");
function askHTML(kind, name) {
  if (listsState !== "ready") return "";
  const key = askKey(kind, name), done = askIsIn(kind, name), short = esc(name.split(" + ").map(firstName).join(" and "));
  const why = kind === "commander" ? `No plans for ${short} yet, so this deck goes by its text and your strongest cards.` : "This card isn't supported yet, so the deck builder goes by its text.";
  return `<div class="ask-line" tabindex="-1" role="status" data-ask-line="${esc(key)}"><p class="small muted">${why}${done ? " <strong>Requested.</strong>" : ""}</p>
      ${done ? "" : `<div class="actions"><button class="btn" data-ask="${kind}" data-name="${esc(name)}"${ASKING.has(key) ? " disabled" : ""}>${askWords(kind)}</button></div><p class="small muted">${ASK_SAID[key] || "Sends the name and nothing about you."}</p>`}</div>`;
}
// In a card's details: a card that could lead a deck and has no plans is asked for as a commander.
function askCardHTML(name) {
  const i = LOOKUP.get(norm(name)), c = i != null && DATA.cards[i];
  if (!c || isBasic(name) || !legalCard(c)) return "";
  if (canLead(i, c, "")) return hasPlans(c[0]) ? "" : askHTML("commander", c[0]);
  return cardSupported(c[0]) ? "" : askHTML("card", c[0]);
}
// The request box's answer to one message, 0 for none. Nothing but the message goes along: no cookie, no page address.
// Feedback (about.js) goes to a path of its own.
async function askPost(body, path = "") {
  const off = new AbortController(), late = setTimeout(() => off.abort(), 15000);
  try { return (await fetch(ASK_URL + path, { method: "POST", body: JSON.stringify(body), credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store", signal: off.signal })).status; } catch { return 0; } finally { clearTimeout(late); }
}
function askSend(kind, name) {
  const key = askKey(kind, name); if (ASKING.has(key) || askIsIn(kind, name)) return;
  ASKING.add(key); delete ASK_SAID[key];
  return ASK_LINE = ASK_LINE.then(async () => {
    const status = await askPost({ kind, name }); ASKING.delete(key);
    if (status === 204) askedAdd([key]);
    else ASK_SAID[key] = status === 429 ? "The request box is full for now. Try again tomorrow." : "That couldn't be sent. Try again in a while.";
    document.querySelectorAll("[data-ask-line]").forEach(el => { if (el.dataset.askLine === key) { el.outerHTML = askHTML(kind, name); } });
    const el = [...document.querySelectorAll("[data-ask-line]")].find(x => x.dataset.askLine === key); if (el) el.focus({ preventScroll: true });
    supportedAsked(key);
  });
}
document.addEventListener("click", e => {
  const t = e.target.closest && e.target.closest("[data-ask]"); if (!t) return;
  t.disabled = true; askSend(t.dataset.ask, t.dataset.name);
});

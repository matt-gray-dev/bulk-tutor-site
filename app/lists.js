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
    setLists(d.lists, d.names); listsState = "ready";
  }).catch(e => { LISTS_LOAD = null; listsState = e.message === "unreachable" ? "unreachable" : "missing"; }).then(() => {
    // What is on the screen was worked out without them. A field being typed in is left alone: the next draw has them.
    if (view === "build" && !document.querySelector("#view-build :is(input:not([type=checkbox]), textarea, select):focus")) renderBuild();
  });
}

// Home missions. DOM and SVG only. The step text is an existing plain.js sentence.
// Soap quotes fact.entero because that island's act() lines are the illness warning.
// The border task is offered only while summer or lunar new year is on the season board.
// Adult lines do not add a peak month or a new disposal step.

import { t, uiText } from "./i18n.js";
import { plain } from "./plain.js";
import { activeSeasons, parseDay } from "./season.js";

export const HOME_KEY = "cdc-island-home-v1";
export const HOLD_MS = 2000;
export const WAIT_MS = 3 * 60 * 60 * 1000;
export const MAX_OPEN = 2;
export const FLAG_AT = 6;

export const HOME_TASKS = [
  { id: "tip", island: "dengue", prop: "saucer", source: "act", act: 0, mark: "巡、倒、清、刷", adultKey: "homeAdultTip" },
  { id: "soap", island: "entero", prop: "soap", source: "fact", act: 0, mark: "肥皂", adultKey: "homeAdultSoap" },
  { id: "book", island: "vax", prop: "handbook", source: "act", act: 0, mark: "兒童健康手冊", adultKey: "homeAdultBook" },
  { id: "pack", island: "ready", prop: "pack", source: "act", act: 0, mark: "防疫小包", adultKey: "homeAdultPack" },
  { id: "tube", island: "hepa", prop: "tube", source: "act", act: 0, mark: "B 肝", adultKey: "homeAdultTube" },
  { id: "bag", island: "amr", prop: "bag", source: "act", act: 0, mark: "剩下的藥", adultKey: "homeAdultBag" },
  { id: "elbow", island: "flu", prop: "elbow", source: "act", act: 0, mark: "手肘", adultKey: "homeAdultElbow" },
  { id: "trip", island: "border", prop: "suitcase", source: "act", act: 2, mark: "旅遊疫情", adultKey: "homeAdultCase", seasonal: true },
];

const HOME_KEYS = [
  "homeToggle", "homeOffer", "homeTitle", "homeTake", "homePrint", "homeWait", "homeAsk",
  "homeDid", "homeSignTitle", "homeSign", "homeSignLine", "homeFull", "homeDone", "homeFlag",
  "homeAdultTip", "homeAdultSoap", "homeAdultBook", "homeAdultPack", "homeAdultTube",
  "homeAdultBag", "homeAdultElbow", "homeAdultCase",
];

const HOME_POLITE = [
  "homeOffer", "homeTake", "homePrint", "homeWait", "homeAsk", "homeDid", "homeSignTitle",
  "homeSign", "homeFull", "homeDone", "homeFlag", "homeAdultTip", "homeAdultSoap",
  "homeAdultBook", "homeAdultPack", "homeAdultTube", "homeAdultBag", "homeAdultElbow",
  "homeAdultCase",
];

const POLITE = /です|ます|ください|ました/;

export function emptyHome() {
  return { v: 1, tasks: {} };
}

function cleanTask(raw) {
  if (!raw || typeof raw !== "object") return null;
  const taken = Math.floor(Number(raw.taken));
  if (!Number.isFinite(taken) || taken <= 0) return null;
  const done = raw.done == null ? null : Math.floor(Number(raw.done));
  return { taken, done: Number.isFinite(done) && done > 0 ? done : null };
}

export function loadHome() {
  try {
    const raw = JSON.parse(localStorage.getItem(HOME_KEY) || "null");
    if (!raw || raw.v !== 1 || !raw.tasks || typeof raw.tasks !== "object") return emptyHome();
    const tasks = {};
    for (const task of HOME_TASKS) {
      const row = cleanTask(raw.tasks[task.id]);
      if (row) tasks[task.id] = row;
    }
    return { v: 1, tasks };
  } catch {
    return emptyHome();
  }
}

export function saveHome(home) {
  const next = emptyHome();
  for (const task of HOME_TASKS) {
    const row = cleanTask(home?.tasks?.[task.id]);
    if (row) next.tasks[task.id] = row;
  }
  try { localStorage.setItem(HOME_KEY, JSON.stringify(next)); } catch { /* private mode */ }
  return next;
}

export function clearHome() {
  try { localStorage.removeItem(HOME_KEY); } catch { /* private mode */ }
  return emptyHome();
}

export function taskById(id) {
  return HOME_TASKS.find((task) => task.id === id) || null;
}

export function taskForIsland(islandId) {
  return HOME_TASKS.find((task) => task.island === islandId) || null;
}

export function travelOpen(date) {
  const when = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  return activeSeasons(when).some((row) => row.id === "summer" || row.id === "lunar");
}

export function openCount(home) {
  return HOME_TASKS.filter((task) => {
    const row = home?.tasks?.[task.id];
    return row && row.taken && !row.done;
  }).length;
}

export function doneCount(home) {
  return HOME_TASKS.filter((task) => home?.tasks?.[task.id]?.done).length;
}

export function taskPhase(task, home, now, date, stamped) {
  if (!task) return "hidden";
  const row = home?.tasks?.[task.id];
  if (row?.done) return "done";
  if (row?.taken) return now - row.taken >= WAIT_MS ? "report" : "wait";
  if (!stamped) return "hidden";
  if (task.seasonal && !travelOpen(date)) return "hidden";
  if (openCount(home) >= MAX_OPEN) return "full";
  return "offer";
}

export function taskSentence(island, task) {
  if (!island || !task) return "";
  if (task.source === "fact") return island.fact || "";
  return island.actions?.[task.act]?.label || "";
}

export function holdDone(elapsed) {
  return elapsed >= HOLD_MS;
}

function clone(home) {
  return { v: 1, tasks: { ...(home?.tasks || {}) } };
}

export function acceptHome(home, id, now, date, stamped) {
  const task = taskById(id);
  if (!task || taskPhase(task, home, now, date, stamped) !== "offer") return home;
  const next = clone(home);
  next.tasks[id] = { taken: Math.floor(now), done: null };
  return saveHome(next);
}

export function signHome(home, id, now) {
  const task = taskById(id);
  const row = home?.tasks?.[id];
  if (!task || !row || row.done) return home;
  if (now - row.taken < WAIT_MS) return home;
  const next = clone(home);
  next.tasks[id] = { taken: row.taken, done: Math.floor(now) };
  return saveHome(next);
}

function esc(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}

function reducedMotion() {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const PROP = {
  saucer: `<path d="M46 72 h28 l-6-18 h-16 z" fill="var(--teal)"/><ellipse cx="60" cy="72" rx="16" ry="4" fill="none" stroke="var(--ink)"/>`,
  soap: `<rect x="46" y="56" width="28" height="16" rx="4" fill="var(--paper)" stroke="var(--teal)" stroke-width="2"/>`,
  handbook: `<rect x="46" y="52" width="28" height="22" fill="var(--paper)" stroke="var(--ink)"/><path d="M60 52 v22" fill="none" stroke="var(--teal)"/>`,
  pack: `<rect x="48" y="54" width="24" height="20" rx="4" fill="var(--teal)"/><path d="M54 54 v-6 h12 v6" fill="none" stroke="var(--ink)"/>`,
  tube: `<rect x="56" y="48" width="8" height="26" rx="4" fill="none" stroke="var(--ink)"/><rect x="58" y="60" width="4" height="10" fill="var(--teal)"/>`,
  bag: `<rect x="48" y="56" width="24" height="18" fill="var(--paper)" stroke="var(--ink)"/><path d="M54 56 v-6 h12 v6" fill="none" stroke="var(--teal)"/>`,
  elbow: `<path d="M42 74 L60 54 L78 74" fill="none" stroke="var(--ink)" stroke-width="6" stroke-linecap="round"/>`,
  suitcase: `<rect x="42" y="56" width="36" height="18" rx="2" fill="var(--paper)" stroke="var(--ink)"/><path d="M54 56 v-8 h12 v8" fill="none" stroke="var(--teal)"/>`,
};

export function homeIslandSvg(doneIds, freshId, reduced, flagged) {
  const done = new Set(doneIds);
  const props = HOME_TASKS.map((task) => {
    const on = done.has(task.id);
    const pop = on && freshId === task.id && !reduced ? " is-pop" : "";
    return `<g class="home-prop${pop}" data-prop="${task.prop}" ${on ? "" : "hidden"}>${PROP[task.prop]}</g>`;
  }).join("");
  const flag = `<g class="home-flag" data-flag="1" ${flagged ? "" : "hidden"}><path d="M84 30 v24" fill="none" stroke="var(--ink)" stroke-width="2"/><path d="M84 30 h18 l-6 6 6 6 h-18 z" fill="var(--teal)"/></g>`;
  return `<svg class="home-hex" viewBox="0 0 120 104" width="120" height="104" aria-hidden="true"><path d="M60 6 L108 32 L108 74 L60 100 L12 74 L12 32 Z" fill="var(--paper)" stroke="var(--line)" stroke-width="2"/>${props}${flag}</svg>`;
}

function checks() {
  return `<ul class="home-checks" aria-hidden="true"><li><i class="home-box"></i></li><li><i class="home-box"></i></li><li><i class="home-box"></i></li></ul>`;
}

function printBody(task, step) {
  return `<h3>${esc(t("homeTitle"))}</h3><p class="home-step">${esc(step)}</p>${checks()}<p class="home-sign-line">${esc(t("homeSignLine"))}</p><p class="home-note">${esc(t("disclaimerShort"))}</p>`;
}

export function homeCardHtml({ island, home, now, date, signing, stamped }) {
  const task = taskForIsland(island?.id);
  if (!task) return "";
  const phase = taskPhase(task, home, now, date, stamped);
  if (phase === "hidden") return "";
  if (phase === "full") {
    return `<section class="home-card" data-home-task="${task.id}" data-phase="full"><p>${esc(t("homeFull"))}</p></section>`;
  }
  const step = taskSentence(island, task);
  const reduced = reducedMotion();
  let actions = `<button type="button" class="btn" data-home-print="${task.id}">${esc(t("homePrint"))}</button>`;
  let lead = "";
  if (phase === "offer") {
    lead = `<p class="home-offer">${esc(t("homeOffer"))}</p>`;
    actions = `<button type="button" class="btn btn--solid" data-home-take="${task.id}">${esc(t("homeTake"))}</button>${actions}`;
  } else if (phase === "wait") {
    lead = `<p class="home-wait">${esc(t("homeWait"))}</p>`;
  } else if (phase === "report" && signing === task.id) {
    lead = `<p class="home-sign-title">${esc(t("homeSignTitle"))}</p><p class="home-adult">${esc(t(task.adultKey))}</p>`;
    const count = reduced ? `<b class="home-count"></b>` : "";
    actions = `<button type="button" class="btn home-hold${reduced ? " is-reduced" : ""}" data-home-hold="${task.id}" style="--hold:0"><span>${esc(t("homeSign"))}${count}</span></button>${actions}`;
  } else if (phase === "report") {
    lead = `<p class="home-ask">${esc(t("homeAsk"))}</p>`;
    actions = `<button type="button" class="btn btn--solid" data-home-did="${task.id}">${esc(t("homeDid"))}</button>${actions}`;
  } else {
    lead = `<p class="home-done">${esc(t("homeDone"))}</p>`;
  }
  return `<section class="home-card" data-home-task="${task.id}" data-phase="${phase}">${lead}${printBody(task, step)}<div class="home-actions">${actions}</div></section>`;
}

function quoteOf(task) {
  const pack = plain.zh;
  if (task.source === "fact") return pack.fact[task.island] || "";
  return pack.actions[task.island]?.[task.act]?.label || "";
}

export function selfTest() {
  const errors = [];
  let prev = null;
  let ready = false;
  if (typeof localStorage !== "undefined") {
    try {
      prev = localStorage.getItem(HOME_KEY);
      ready = true;
    } catch {
      ready = false;
    }
  }
  if (HOME_TASKS.length !== 8) errors.push("home count");
  const ids = new Set(HOME_TASKS.map((task) => task.id));
  if (ids.size !== 8) errors.push("home ids");
  for (const task of HOME_TASKS) {
    const sentence = quoteOf(task);
    if (!sentence.includes(task.mark)) errors.push(`home quote ${task.id}`);
    if (task.id === "soap" && !sentence.includes("20")) errors.push("home soap 20");
  }
  if (quoteOf(taskById("soap")).includes("嗜睡")) errors.push("home soap act");
  const summer = parseDay("2027-07-10");
  const lunar = parseDay("2027-02-06");
  const november = parseDay("2026-11-18");
  if (!travelOpen(summer) || !travelOpen(lunar) || travelOpen(november)) errors.push("home season");
  const empty = emptyHome();
  const tip = taskById("tip");
  const trip = taskById("trip");
  const book = taskById("book");
  if (taskPhase(tip, empty, 0, november, false) !== "hidden") errors.push("home unstamped");
  if (taskPhase(tip, empty, 0, november, true) !== "offer") errors.push("home offer");
  if (taskPhase(trip, empty, 0, november, true) !== "hidden") errors.push("home trip closed");
  if (taskPhase(trip, empty, 0, summer, true) !== "offer") errors.push("home trip summer");
  if (taskPhase(trip, empty, 0, lunar, true) !== "offer") errors.push("home trip lunar");
  const t0 = 1_700_000_000_000;
  const taken = { v: 1, tasks: { tip: { taken: t0, done: null } } };
  if (taskPhase(tip, taken, t0 + WAIT_MS - 60_000, november, true) !== "wait") errors.push("home 2h59");
  if (taskPhase(tip, taken, t0 + WAIT_MS, november, true) !== "report") errors.push("home 3h");
  if (taskPhase(tip, taken, t0 + WAIT_MS + 60_000, november, true) !== "report") errors.push("home 3h01");
  if (holdDone(HOLD_MS - 1) || !holdDone(HOLD_MS)) errors.push("home hold");
  const two = {
    v: 1,
    tasks: {
      tip: { taken: t0, done: null },
      soap: { taken: t0, done: null },
    },
  };
  if (openCount(two) !== 2) errors.push("home open");
  if (taskPhase(book, two, t0, november, true) !== "full") errors.push("home full");
  if (taskPhase(tip, two, t0, november, true) !== "wait") errors.push("home taken stays");
  const five = emptyHome();
  for (const id of ["soap", "book", "pack", "tube", "bag"]) five.tasks[id] = { taken: 1, done: 2 };
  if (doneCount(five) !== 5 || doneCount(five) >= FLAG_AT) errors.push("home flag 5");
  five.tasks.elbow = { taken: 1, done: 2 };
  if (doneCount(five) !== FLAG_AT) errors.push("home flag 6");
  const early = signHome(taken, "tip", t0 + WAIT_MS - 1);
  if (early.tasks.tip.done) errors.push("home sign early");
  const signed = signHome(taken, "tip", t0 + WAIT_MS + 1);
  if (signed.tasks.tip.done !== t0 + WAIT_MS + 1) errors.push("home sign");
  const accepted = acceptHome(empty, "tip", t0, november, true);
  if (accepted.tasks.tip?.taken !== t0) errors.push("home accept");
  const blocked = acceptHome(two, "book", t0, november, true);
  if (blocked.tasks.book) errors.push("home accept full");
  const offSeason = acceptHome(empty, "trip", t0, november, true);
  if (offSeason.tasks.trip) errors.push("home accept trip");
  for (const code of ["zh", "en", "ja"]) {
    for (const key of HOME_KEYS) {
      if (!uiText(code, key)) errors.push(`home ${code} ${key}`);
    }
  }
  for (const key of HOME_POLITE) {
    const line = uiText("ja", key);
    if (!POLITE.test(line) || line.includes("ません")) errors.push(`home polite ${key}`);
  }
  const adults = ["homeAdultTip", "homeAdultSoap", "homeAdultBook", "homeAdultPack", "homeAdultTube", "homeAdultBag", "homeAdultElbow", "homeAdultCase"]
    .map((key) => uiText("zh", key)).join("");
  if (/高峰|藥師|10–11|10-11/.test(adults)) errors.push("home new fact");
  if (!ready) return errors;
  try {
    localStorage.setItem(HOME_KEY, JSON.stringify({ v: 1, tasks: { tip: { taken: 5, done: 9 }, nope: { taken: 1, done: 1 } } }));
    const loaded = loadHome();
    if (loaded.tasks.tip?.taken !== 5 || loaded.tasks.tip?.done !== 9 || loaded.tasks.nope) errors.push("home load");
    localStorage.setItem(HOME_KEY, "nope");
    if (loadHome().tasks.tip) errors.push("home bad");
  } finally {
    if (prev == null) localStorage.removeItem(HOME_KEY);
    else localStorage.setItem(HOME_KEY, prev);
  }
  return errors;
}

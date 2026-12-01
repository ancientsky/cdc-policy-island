// Classroom projection. DOM stays in ui.js. This module picks routes and does not stamp the passport.
// Quality steps through quality.js. The previous graphics record is held until class mode ends.

import { islands, flows } from "./data.js";
import { HOME_TASKS } from "./home.js";
import { uiText } from "./i18n.js";
import { applyPlain, plain } from "./plain.js";
import { bootQuality, manualQualityReload } from "./quality.js";
import { parseDay, seasonBoard } from "./season.js";

export const CLASS_KEY = "cdc-island-class-v1";
export const CLASS_HOLD_KEY = "cdc-island-class-gfx-hold";
export const CLASS_STEP_KEY = "cdc-island-class-stepped";
export const GFX_KEY = "cdc-island-gfx-v1";
export const COUNTDOWN_MS = 20000;
export const TONES = ["red", "yellow", "blue"];

const FIXED = [
  { id: "mosquito", stops: ["dengue", "border", "lab", "watch"] },
  { id: "fever", stops: ["entero", "watch", "lab", "flu", "vax"] },
  { id: "finish", stops: ["tb", "amr", "ipc", "lab"] },
];

const SEASON_STOPS = {
  amr: ["tb", "amr", "ipc", "lab"],
  hiv: ["hiv", "ipc", "lab", "watch"],
  tb: ["tb", "amr", "ipc", "lab"],
  ipc: ["ipc", "entero", "flu", "lab"],
  hepa: ["hepa", "vax", "ipc", "lab"],
  entero: ["entero", "watch", "lab", "flu"],
  border: ["border", "dengue", "lab", "watch"],
  flu: ["flu", "vax", "watch", "lab"],
  dengue: ["dengue", "border", "lab", "watch"],
};

const ROUTE_KEY = {
  mosquito: "classRouteMosquito",
  fever: "classRouteFever",
  finish: "classRouteFinish",
  season: "classRouteSeason",
};

const JA_POLITE = [
  "classPhone", "classPick", "classAsk", "classReveal", "classDo", "classDone",
  "classPrev", "classNext", "classExit", "classBlack", "classFull", "classPrint",
  "classBlank", "classHome", "classRouteMosquito", "classRouteFever", "classRouteFinish",
  "classRouteSeason", "classGo",
];

const POLITE = /です|ます|ください|ました/;

export function classWanted(search = "") {
  return new URLSearchParams(search.startsWith("?") || search === "" ? search : `?${search}`).get("class") === "1";
}

export function routeKey(id) {
  return ROUTE_KEY[id] || "classRouteSeason";
}

export function routeList(date) {
  const routes = FIXED.map((route) => ({ id: route.id, stops: route.stops.slice() }));
  const theme = seasonBoard(date instanceof Date ? date : new Date()).theme;
  const stops = theme ? SEASON_STOPS[theme.island] : null;
  if (stops) routes.push({ id: "season", stops: stops.slice(), theme: theme.id });
  return routes;
}

export function choicesFor(island, all) {
  const correct = island?.items?.[0]?.kidName || "";
  const start = Math.max(0, all.findIndex((item) => item.id === island?.id));
  const wrong = [];
  for (let step = 1; wrong.length < 2 && step <= all.length; step += 1) {
    const other = all[(start + step) % all.length];
    const text = other?.items?.[0]?.kidName || "";
    if (!text || text === correct || wrong.includes(text)) continue;
    wrong.push(text);
  }
  const slot = (Number(island?.no) || 1) % 3;
  const texts = [...wrong];
  texts.splice(Math.min(slot, texts.length), 0, correct);
  return texts.slice(0, 3).map((text, index) => ({
    text,
    ok: text === correct,
    tone: TONES[index],
  }));
}

export function firstKidLine(text) {
  const raw = String(text || "").trim();
  const cut = raw.split(/[。！？.!?]/)[0];
  return (cut || raw).trim();
}

export function flowFor(islandId, flows) {
  return (flows || []).find((flow) => flow.a === islandId || flow.b === islandId) || null;
}

export function homeTaskFor(islandId) {
  return HOME_TASKS.find((task) => task.island === islandId) || null;
}

export function sheetLines(route, islands, flows) {
  return (route?.stops || []).map((id) => {
    const island = islands.find((item) => item.id === id);
    const flow = flowFor(id, flows);
    return {
      id,
      pin: island?.pin || "",
      nick: island?.nick || "",
      act: island?.actions?.[0]?.label || "",
      flow: flow?.kidTitle || "",
      home: Boolean(homeTaskFor(id)),
    };
  });
}

export function emptyClass() {
  return { v: 1, className: "", done: {} };
}

function cleanName(value) {
  return String(value || "").replace(/\s+/g, " ").trim().slice(0, 16);
}

export function loadClass() {
  try {
    const raw = JSON.parse(localStorage.getItem(CLASS_KEY) || "null");
    if (!raw || raw.v !== 1) return emptyClass();
    const done = {};
    if (raw.done && typeof raw.done === "object") {
      for (const id of Object.keys(ROUTE_KEY)) {
        const stamp = Math.floor(Number(raw.done[id]));
        if (Number.isFinite(stamp) && stamp > 0) done[id] = stamp;
      }
    }
    return { v: 1, className: cleanName(raw.className), done };
  } catch {
    return emptyClass();
  }
}

export function saveClass(card) {
  const next = emptyClass();
  next.className = cleanName(card?.className);
  for (const id of Object.keys(ROUTE_KEY)) {
    const stamp = Math.floor(Number(card?.done?.[id]));
    if (Number.isFinite(stamp) && stamp > 0) next.done[id] = stamp;
  }
  try { localStorage.setItem(CLASS_KEY, JSON.stringify(next)); } catch { /* private mode */ }
  return next;
}

export function markClassDone(card, routeId, now = Date.now()) {
  const next = saveClass(card);
  if (ROUTE_KEY[routeId]) next.done[routeId] = Math.floor(now);
  return saveClass(next);
}

export function clearClass() {
  try { localStorage.removeItem(CLASS_KEY); } catch { /* private mode */ }
  return emptyClass();
}

export function planClassQuality({ wanted, stepped, rung, hold }) {
  if (!wanted) return hold != null ? "restore" : "off";
  if (stepped || hold != null) return "ready";
  if (rung === "rescue") return "mark";
  return "reload";
}

export function applyClassQuality(search = "") {
  let hold = null;
  let hasHold = false;
  try {
    hold = localStorage.getItem(CLASS_HOLD_KEY);
    hasHold = hold != null;
  } catch { /* private mode */ }
  let stepped = false;
  try { stepped = sessionStorage.getItem(CLASS_STEP_KEY) === "1"; } catch { /* private mode */ }
  const wanted = classWanted(search);
  let rung = "full";
  if (wanted && !stepped) {
    try { rung = bootQuality().rung || "full"; } catch { rung = "full"; }
  }
  const plan = planClassQuality({ wanted, stepped, rung, hold: hasHold ? hold : null });
  if (plan === "restore") {
    try {
      if (hold) localStorage.setItem(GFX_KEY, hold);
      else localStorage.removeItem(GFX_KEY);
      localStorage.removeItem(CLASS_HOLD_KEY);
      sessionStorage.removeItem(CLASS_STEP_KEY);
    } catch { /* private mode */ }
    return plan;
  }
  if (plan === "mark") {
    try { sessionStorage.setItem(CLASS_STEP_KEY, "1"); } catch { /* private mode */ }
    return "ready";
  }
  if (plan === "reload") {
    try {
      const previous = localStorage.getItem(GFX_KEY) || "";
      localStorage.setItem(CLASS_HOLD_KEY, previous);
      sessionStorage.setItem(CLASS_STEP_KEY, "1");
    } catch { /* private mode */ }
    manualQualityReload();
    return plan;
  }
  return plan;
}

export function selfTest() {
  const errors = [];
  if (COUNTDOWN_MS !== 20000) errors.push("countdown");
  if (FIXED[0].stops.length !== 4 || FIXED[1].stops.length !== 5 || FIXED[2].stops.length !== 4) errors.push("route length");
  const winter = routeList(parseDay("2026-12-01"));
  const season = winter.find((route) => route.id === "season");
  if (!season || season.theme !== "aids" || season.stops[0] !== "hiv") errors.push("winter season");
  const summer = routeList(parseDay("2026-07-10"));
  const hot = summer.find((route) => route.id === "season");
  if (!hot || hot.stops[0] !== "border") errors.push("summer season");
  const ids = new Set(islands.map((island) => island.id));
  for (const route of winter) {
    if (route.stops.length < 4 || route.stops.length > 5) errors.push(`stops ${route.id}`);
    for (const id of route.stops) if (!ids.has(id)) errors.push(`missing ${id}`);
  }
  const saved = islands.map((island) => ({
    blurbKid: island.blurbKid,
    fact: island.fact,
    actions: island.actions,
    items: island.items.map((item) => ({ kid: item.kid, kidName: item.kidName })),
  }));
  const flowsSaved = flows.map((flow) => ({ kidTitle: flow.kidTitle, kid: flow.kid }));
  try {
    for (const code of ["zh", "en", "ja"]) {
      applyPlain(islands, flows, plain[code]);
      for (const route of winter) {
        for (const id of route.stops) {
          const island = islands.find((item) => item.id === id);
          const choices = choicesFor(island, islands);
          const oks = choices.filter((choice) => choice.ok);
          if (choices.length !== 3 || oks.length !== 1) errors.push(`choices ${code} ${id}`);
          if (oks[0] && oks[0].text !== island.items[0].kidName) errors.push(`answer ${code} ${id}`);
          for (const choice of choices) {
            if (choice.ok) continue;
            const owner = islands.find((item) => item.items[0].kidName === choice.text);
            if (!owner || owner.id === island.id) errors.push(`wrong ${code} ${id}`);
          }
          if (!island.actions?.[0]?.label) errors.push(`act ${code} ${id}`);
          if (!firstKidLine(island.blurbKid)) errors.push(`blurb ${code} ${id}`);
        }
      }
      if (code === "zh") {
        const lines = sheetLines(FIXED[0], islands, flows);
        if (lines.length !== 4 || !lines[0].home || lines[2].home) errors.push("sheet");
        if (!lines[0].act.includes("倒")) errors.push("dengue act");
      }
    }
  } finally {
    islands.forEach((island, index) => {
      island.blurbKid = saved[index].blurbKid;
      island.fact = saved[index].fact;
      island.actions = saved[index].actions;
      island.items.forEach((item, itemIndex) => {
        item.kid = saved[index].items[itemIndex].kid;
        item.kidName = saved[index].items[itemIndex].kidName;
      });
    });
    flows.forEach((flow, index) => {
      flow.kidTitle = flowsSaved[index].kidTitle;
      flow.kid = flowsSaved[index].kid;
    });
  }
  for (const key of JA_POLITE) {
    const line = uiText("ja", key);
    if (!POLITE.test(line) || line.includes("ません")) errors.push(`ja ${key}`);
  }
  if (uiText("zh", "classAsk") !== "全班猜猜看：這座島的人在做什麼？") errors.push("ask");
  if (uiText("zh", "classDone") !== "{name} 完成了 {n} 座島") errors.push("done");
  if (typeof localStorage !== "undefined") {
    const snap = localStorage.getItem(CLASS_KEY);
    const passport = localStorage.getItem("cdc-island-passport-v1");
    const game = localStorage.getItem("cdc-island-game-v1");
    try {
      localStorage.removeItem(CLASS_KEY);
      const marked = markClassDone({ v: 1, className: "三年二班", done: {} }, "mosquito", 10);
      if (marked.className !== "三年二班" || marked.done.mosquito !== 10) errors.push("mark");
      if (loadClass().done.mosquito !== 10) errors.push("load");
      clearClass();
      if (loadClass().done.mosquito) errors.push("clear");
      if (localStorage.getItem("cdc-island-passport-v1") !== passport) errors.push("passport");
      if (localStorage.getItem("cdc-island-game-v1") !== game) errors.push("game");
    } finally {
      if (snap == null) localStorage.removeItem(CLASS_KEY);
      else localStorage.setItem(CLASS_KEY, snap);
    }
  }
  const plans = [
    ["off", { wanted: false, stepped: false, rung: "full", hold: null }],
    ["restore", { wanted: false, stepped: true, rung: "noshadow", hold: "" }],
    ["ready", { wanted: true, stepped: true, rung: "full", hold: null }],
    ["ready", { wanted: true, stepped: false, rung: "noshadow", hold: "" }],
    ["mark", { wanted: true, stepped: false, rung: "rescue", hold: null }],
    ["reload", { wanted: true, stepped: false, rung: "full", hold: null }],
  ];
  for (const [name, input] of plans) {
    if (planClassQuality(input) !== name) errors.push(`plan ${name}`);
  }
  if (!classWanted("?class=1&quiet=1") || classWanted("?quiet=1")) errors.push("query");
  return errors;
}

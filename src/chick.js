// Little Pipi learns one line from each stamped island.
// Stages follow the stamp count. The black bill is the adult stage:
// a first-year bill stays pale and smooth, and an adult bill turns black
// (Wild Bird Society of Taiwan, 2025-12-15; Taijiang National Park).

import { islands } from "./data.js";
import { uiText } from "./i18n.js";

export const CHICK_KEY = "cdc-island-chick-v1";
export const BUBBLE_MS = 2400;

const POLITE = /です|ます|ください|ました/;
const BODY = "M22 14c6.2 0 10 5.2 10 11.2 0 6.4-4.4 11.3-10 11.3S12 31.6 12 25.2C12 19.2 15.8 14 22 14z";
const CHROME = ["chickBook", "chickYet", "chickClose", "chickGen", "chickNext", "chickFly"];
const MUST = {
  watch: "說實話",
  border: "不舒服",
  lab: "忍耐",
  vax: "健康手冊",
  flu: "手肘",
  entero: "想睡",
  dengue: "積水",
  tb: "兩週",
  hiv: "取笑",
  hepa: "檢查",
  ipc: "洗手",
  amr: "吃完",
  ready: "小包",
  global: "疫苗",
};

function bill(stage) {
  if (stage < 2) {
    return `<path fill="var(--paper-solid)" stroke="currentColor" stroke-width="1.4" d="M20 26h4l1.2 3.2h-6.4z"/>`;
  }
  const fill = stage >= 3 ? "currentColor" : "var(--paper-solid)";
  return `<path fill="${fill}" stroke="currentColor" stroke-width="1.2" d="M19.2 26.2h5.6c2.4 1.6 3.6 3.4 3.2 5.2-1.6.8-4.4 1.2-6 0-2.4-1.6-3.4-3.4-2.8-5.2z"/>`;
}

function extras(stage) {
  if (stage === 1) return `<path fill="currentColor" d="M12 22c-3 1-4 3-3.2 5 2-.4 3.4-2 3.2-5zM32 22c3 1 4 3 3.2 5-2-.4-3.4-2-3.2-5z"/>`;
  if (stage >= 3) return `<path fill="currentColor" d="M10 24c-6 2-8 6-6 8 3-1 5-4 6-8zM34 24c6 2 8 6 6 8-3-1-5-4-6-8z"/>`;
  return "";
}

export function stageFromCount(count) {
  const n = Number(count) || 0;
  if (n >= 14) return 3;
  if (n >= 8) return 2;
  if (n >= 4) return 1;
  return 0;
}

export function chickSvg(stage) {
  const n = stageFromCount(stage === 3 ? 14 : stage === 2 ? 8 : stage === 1 ? 4 : 0);
  const eyes = `<circle cx="18.2" cy="23" r="1.1" fill="currentColor"/><circle cx="25.2" cy="23" r="1.1" fill="currentColor"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 44" width="44" height="44" data-stage="${n}" aria-hidden="true"><path fill="var(--paper-solid)" stroke="currentColor" stroke-width="1.6" d="${BODY}"/>${extras(n)}${bill(n)}${eyes}</svg>`;
}

export function emptyChick() {
  return { v: 1, gen: 1, notes: {} };
}

function cleanNotes(raw) {
  const notes = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return notes;
  for (const island of islands) {
    const value = Number(raw[island.id]);
    if (Number.isFinite(value) && value > 0) notes[island.id] = value;
  }
  return notes;
}

export function loadChick() {
  try {
    const raw = JSON.parse(localStorage.getItem(CHICK_KEY) || "null");
    if (!raw || raw.v !== 1) return emptyChick();
    const gen = Number(raw.gen);
    return {
      v: 1,
      gen: Number.isFinite(gen) && gen >= 1 ? Math.floor(gen) : 1,
      notes: cleanNotes(raw.notes),
    };
  } catch {
    return emptyChick();
  }
}

export function saveChick(store) {
  const next = {
    v: 1,
    gen: Math.max(1, Math.floor(Number(store?.gen) || 1)),
    notes: cleanNotes(store?.notes),
  };
  try {
    localStorage.setItem(CHICK_KEY, JSON.stringify(next));
  } catch {
    // A private window can refuse storage. The picture still updates.
  }
  return next;
}

export function nextChick(store) {
  return {
    v: 1,
    gen: Math.max(1, Math.floor(Number(store?.gen) || 1)) + 1,
    notes: {},
  };
}

export function syncChick(store, stamped) {
  const notes = cleanNotes(store?.notes);
  const ids = stamped && typeof stamped === "object" ? stamped : {};
  let changed = false;
  for (const island of islands) {
    const have = Number(ids[island.id]);
    if (Number.isFinite(have) && have > 0) {
      if (!notes[island.id]) {
        notes[island.id] = have;
        changed = true;
      }
    } else if (notes[island.id]) {
      delete notes[island.id];
      changed = true;
    }
  }
  return {
    store: {
      v: 1,
      gen: Math.max(1, Math.floor(Number(store?.gen) || 1)),
      notes,
    },
    changed,
  };
}

export function selfTest() {
  const errors = [];
  const stages = [0, 1, 2, 3].map((stage) => chickSvg(stage));
  if (new Set(stages).size !== 4) errors.push("chick stages");
  for (const picture of stages) {
    if (picture.length > 2048) errors.push("chick svg");
    if (!picture.includes(BODY)) errors.push("chick body");
  }
  if (!stages[0].includes("M20 26h4") || !stages[2].includes("M19.2 26.2") || !stages[3].includes('fill="currentColor" stroke="currentColor" stroke-width="1.2"')) {
    errors.push("chick bill");
  }
  if (stageFromCount(0) !== 0 || stageFromCount(3) !== 0 || stageFromCount(4) !== 1 || stageFromCount(7) !== 1) errors.push("chick stage low");
  if (stageFromCount(8) !== 2 || stageFromCount(13) !== 2 || stageFromCount(14) !== 3) errors.push("chick stage high");
  if (CHICK_KEY === "cdc-island-passport-v1") errors.push("chick key");
  if (islands.length !== 14) errors.push("chick islands");
  for (const island of islands) {
    const key = `chick_${island.id}`;
    for (const code of ["zh", "en", "ja"]) {
      if (!uiText(code, key)) errors.push(`chick ${code} ${island.id}`);
    }
    const line = uiText("zh", key);
    if ([...line].length > 18) errors.push(`chick len ${island.id} ${[...line].length}`);
    const bit = MUST[island.id];
    if (!bit || !line.includes(bit)) errors.push(`chick mean ${island.id}`);
    if (island.id === "entero" && /肥皂|搓搓/.test(line)) errors.push("chick entero soap");
    const ja = uiText("ja", key);
    if (!POLITE.test(ja) || ja.includes("ません")) errors.push(`chick polite ${island.id}`);
  }
  for (const key of CHROME) {
    for (const code of ["zh", "en", "ja"]) {
      if (!uiText(code, key)) errors.push(`chick ${code} ${key}`);
    }
    const ja = uiText("ja", key);
    if (!POLITE.test(ja) || ja.includes("ません")) errors.push(`chick polite ${key}`);
  }
  const hello = uiText("zh", "guideHello");
  if (!hello.includes("小雛鳥小琵") || !hello.includes("跟著學")) errors.push("chick hello");
  if ([...uiText("zh", "chickFly")].join("") !== "小琵學會飛了！") errors.push("chick fly");
  if (uiText("zh", "chickNext") !== "明年冬天我會再帶一隻新的小琵來。") errors.push("chick next");
  const jaHello = uiText("ja", "guideHello");
  if (!jaHello.includes("コピピ") || !POLITE.test(jaHello) || jaHello.includes("ません")) errors.push("chick hello ja");
  const joined = [...CHROME, ...islands.map((island) => `chick_${island.id}`)].map((key) => uiText("zh", key)).join("");
  if (/高峰|藥師|10–11|10-11/.test(joined)) errors.push("chick new fact");
  const born = nextChick(emptyChick());
  if (born.gen !== 2 || Object.keys(born.notes).length !== 0) errors.push("chick gen");
  const synced = syncChick({ v: 1, gen: 2, notes: { dengue: 1, nope: 4 } }, { dengue: 9, flu: 3 });
  if (!synced.changed || synced.store.gen !== 2 || synced.store.notes.nope || synced.store.notes.dengue !== 1 || synced.store.notes.flu !== 3) {
    errors.push("chick sync");
  }
  let prev = null;
  let ready = false;
  if (typeof localStorage !== "undefined") {
    try {
      prev = localStorage.getItem(CHICK_KEY);
      ready = true;
    } catch {
      ready = false;
    }
  }
  if (!ready) return errors;
  try {
    saveChick({ v: 1, gen: 2, notes: { dengue: 5, nope: 1 } });
    const loaded = loadChick();
    if (loaded.gen !== 2 || loaded.notes.dengue !== 5 || loaded.notes.nope) errors.push("chick load");
    localStorage.setItem(CHICK_KEY, "nope");
    if (loadChick().gen !== 1) errors.push("chick bad");
  } finally {
    if (prev == null) localStorage.removeItem(CHICK_KEY);
    else localStorage.setItem(CHICK_KEY, prev);
  }
  return errors;
}

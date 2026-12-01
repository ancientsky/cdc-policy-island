// Winter diary. Four panels per island, unlocked by the passport stamp.
// Faces are the first flow person of each role in people.js. This file does not stamp.

import { flows, islands } from "./data.js";
import { uiText } from "./i18n.js";

export const DIARY_KEY = "cdc-island-diary-v1";

const ORDER = ["watch", "border", "lab", "vax", "flu", "entero", "dengue", "tb", "hiv", "hepa", "ipc", "amr", "ready", "global"];
const ROLES = ["officer", "nurse", "lab", "chief", "kid", "elder", "courier"];
const ROLE_KEY = {
  officer: "roleOfficer",
  nurse: "roleNurse",
  lab: "roleLab",
  chief: "roleChief",
  kid: "roleKid",
  elder: "roleElder",
  courier: "roleCourier",
};
const PROPS = new Set(["", "thermometer", "phone", "swab", "syringe", "soap", "bag", "mask"]);
const PHASE1 = ["watch", "lab", "flu", "vax", "entero"];
const POLITE = /です|ます|ください|ました/;

const SAY = {
  watch: ["diaryWatch1", "diaryWatch2", "diaryWatch3"],
  border: ["diaryBorder1", "diaryBorder2", "diaryBorder3"],
  lab: ["diaryLab1", "diaryLab2", "diaryLab3"],
  vax: ["diaryVax1", "diaryVax2", "diaryVax3"],
  flu: ["diaryFlu1", "diaryFlu2", "diaryFlu3"],
  entero: ["diaryEntero1", "diaryEntero2", "diaryEntero3"],
  dengue: ["diaryDengue1", "diaryDengue2", "diaryDengue3"],
  tb: ["diaryTb1", "diaryTb2", "diaryTb3"],
  hiv: ["diaryHiv1", "diaryHiv2", "diaryHiv3"],
  hepa: ["diaryHepa1", "diaryHepa2", "diaryHepa3"],
  ipc: ["diaryIpc1", "diaryIpc2", "diaryIpc3"],
  amr: ["diaryAmr1", "diaryAmr2", "diaryAmr3"],
  ready: ["diaryReady1", "diaryReady2", "diaryReady3"],
  global: ["diaryGlobal1", "diaryGlobal2", "diaryGlobal3"],
};

const CAST = {
  watch: [["nurse", "thermometer"], ["nurse", "phone"], ["officer", "phone"]],
  border: [["officer", ""], ["kid", ""], ["officer", ""]],
  lab: [["lab", "swab"], ["lab", ""], ["courier", ""]],
  vax: [["elder", "syringe"], ["nurse", "syringe"], ["kid", ""]],
  flu: [["kid", "mask"], ["kid", ""], ["elder", ""]],
  entero: [["kid", "soap"], ["chief", "soap"], ["kid", ""]],
  dengue: [["chief", ""], ["kid", ""], ["officer", ""]],
  tb: [["nurse", ""], ["lab", ""], ["kid", "bag"]],
  hiv: [["nurse", ""], ["kid", ""], ["elder", ""]],
  hepa: [["elder", ""], ["nurse", ""], ["kid", ""]],
  ipc: [["nurse", ""], ["officer", ""], ["kid", ""]],
  amr: [["nurse", "bag"], ["kid", "bag"], ["lab", ""]],
  ready: [["courier", "mask"], ["officer", ""], ["kid", ""]],
  global: [["officer", "phone"], ["courier", ""], ["kid", ""]],
};

const FLOW = {
  watch: "f03",
  border: "f01",
  lab: "f03",
  vax: "f05",
  flu: "f07",
  entero: "f09",
  dengue: "f10",
  tb: "f13",
  hiv: "f12",
  hepa: "f12",
  ipc: "f15",
  amr: "f14",
  ready: "f04",
  global: "f16",
};

function panel(role, prop, say) {
  return { role, prop, say, you: false, index: ROLES.indexOf(role) };
}

export const PAGES = ORDER.map((island) => {
  const cast = CAST[island];
  const says = SAY[island];
  const panels = cast.map(([role, prop], index) => panel(role, prop, says[index]));
  panels.push({ role: "kid", prop: "", say: "diaryYou", you: true, index: ROLES.indexOf("kid") });
  return { island, flow: FLOW[island], panels };
});

export function pageNo(id) {
  const index = ORDER.indexOf(id);
  return index < 0 ? 0 : index + 1;
}

export function pageById(id) {
  return PAGES.find((page) => page.island === id) || null;
}

export function unlockedPages(book) {
  return PAGES.filter((page) => book?.islands?.[page.island]);
}

export function pagesForRole(role) {
  return PAGES.filter((page) => page.panels.some((item) => item.role === role)).map((page) => pageNo(page.island));
}

export function roleFromKey(roleKey) {
  return Object.keys(ROLE_KEY).find((role) => ROLE_KEY[role] === roleKey) || "";
}

export function roleKey(role) {
  return ROLE_KEY[role] || "roleKid";
}

export function shotPlan({ low, lost, url }) {
  if (low || lost || !url) return "block";
  return "photo";
}

export function emptyDiary() {
  return { v: 1, read: {} };
}

export function loadDiary() {
  try {
    const raw = JSON.parse(localStorage.getItem(DIARY_KEY) || "null");
    if (!raw || raw.v !== 1 || !raw.read || typeof raw.read !== "object") return emptyDiary();
    const read = {};
    for (const id of ORDER) {
      const stamp = Math.floor(Number(raw.read[id]));
      if (Number.isFinite(stamp) && stamp > 0) read[id] = stamp;
    }
    return { v: 1, read };
  } catch {
    return emptyDiary();
  }
}

export function saveDiary(card) {
  const next = emptyDiary();
  for (const id of ORDER) {
    const stamp = Math.floor(Number(card?.read?.[id]));
    if (Number.isFinite(stamp) && stamp > 0) next.read[id] = stamp;
  }
  try { localStorage.setItem(DIARY_KEY, JSON.stringify(next)); } catch { /* private mode */ }
  return next;
}

export function markDiaryRead(card, id, now = Date.now()) {
  const next = saveDiary(card);
  if (ORDER.includes(id)) next.read[id] = Math.floor(now);
  return saveDiary(next);
}

export function clearDiary() {
  try { localStorage.removeItem(DIARY_KEY); } catch { /* private mode */ }
  return emptyDiary();
}

export function selfTest() {
  const errors = [];
  if (PAGES.length !== 14) errors.push("pages");
  for (const id of PHASE1) {
    if (!pageById(id)) errors.push(`phase ${id}`);
  }
  if (pageNo("watch") !== 1 || pageNo("lab") !== 3 || pageNo("vax") !== 4 || pageNo("flu") !== 5 || pageNo("entero") !== 6 || pageNo("global") !== 14) errors.push("numbers");
  const flowIds = new Set(flows.map((flow) => flow.id));
  for (const page of PAGES) {
    if (page.panels.length !== 4 || !page.panels[3].you) errors.push(`shape ${page.island}`);
    if (!flowIds.has(page.flow)) errors.push(`flow ${page.island}`);
    const flow = flows.find((item) => item.id === page.flow);
    if (flow && flow.a !== page.island && flow.b !== page.island) errors.push(`ends ${page.island}`);
    const island = islands.find((item) => item.id === page.island);
    if (!island?.actions?.[0]?.label) errors.push(`act ${page.island}`);
    for (const item of page.panels) {
      if (!PROPS.has(item.prop)) errors.push(`prop ${page.island}`);
      if (item.prop === "syringe" && page.island !== "vax") errors.push("syringe");
      if (item.index < 0 || item.index > 6) errors.push(`index ${page.island}`);
      const zh = uiText("zh", item.say);
      if (!zh || [...zh].length > 24) errors.push(`len ${item.say}`);
      const ja = uiText("ja", item.say);
      if (!POLITE.test(ja) || ja.includes("ません")) errors.push(`ja ${item.say}`);
    }
  }
  if (uiText("zh", "diaryWatch1") !== "晚上九點，診所醫師：「小安發燒了，這要通報。」") errors.push("watch");
  const nurse = pagesForRole("nurse");
  if (!nurse.includes(1) || !nurse.includes(4)) errors.push("nurse");
  if (shotPlan({ low: true, lost: false, url: "x" }) !== "block") errors.push("low");
  if (shotPlan({ low: false, lost: true, url: "x" }) !== "block") errors.push("lost");
  if (shotPlan({ low: false, lost: false, url: "" }) !== "block") errors.push("empty");
  if (shotPlan({ low: false, lost: false, url: "data:image/jpeg,a" }) !== "photo") errors.push("photo");
  const unlocked = unlockedPages({ islands: { watch: 1, flu: 2 } });
  if (unlocked.map((page) => page.island).join(",") !== "watch,flu") errors.push("unlock");
  if (typeof localStorage !== "undefined") {
    const snap = localStorage.getItem(DIARY_KEY);
    const passport = localStorage.getItem("cdc-island-passport-v1");
    try {
      localStorage.removeItem(DIARY_KEY);
      const marked = markDiaryRead({ v: 1, read: {} }, "watch", 10);
      if (marked.read.watch !== 10 || loadDiary().read.watch !== 10) errors.push("mark");
      clearDiary();
      if (loadDiary().read.watch) errors.push("clear");
      if (localStorage.getItem("cdc-island-passport-v1") !== passport) errors.push("passport");
    } finally {
      if (snap == null) localStorage.removeItem(DIARY_KEY);
      else localStorage.setItem(DIARY_KEY, snap);
    }
  }
  return errors;
}

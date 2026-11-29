// A child quizzes a grown-up from islands they already stamped.
// Every spoken line is an existing plain.js sentence. Seals stay off the /11 sticker chip.

import { islands } from "./data.js";
import { uiText } from "./i18n.js";
import { plain } from "./plain.js";

export const QUIZ_KEY = "cdc-island-quiz-v1";
export const ROUND_SIZE = 5;
export const READY_AT = 3;
export const ASKER_AT = 3;

const FIND_ISLANDS = new Set(["dengue", "tb"]);
const POLITE = /です|ます|ください|ました/;
const CHROME = [
  "quizGo", "quizHand", "quizStumped", "quizTeacher", "quizBig",
  "quizYes", "quizNo", "quizJudgeYes", "quizJudgeNo", "quizNext",
  "quizAgain", "quizScore", "quizAsker", "quizParent", "quizAskTrue",
  "quizAskHere", "quizAskPick", "quizAskFind", "quizClose",
];
const JA_POLITE = [
  "quizGo", "quizHand", "quizStumped", "quizTeacher", "quizBig",
  "quizYes", "quizNo", "quizJudgeYes", "quizJudgeNo", "quizNext",
  "quizAgain", "quizScore", "quizAsker", "quizParent", "quizAskTrue",
  "quizAskHere", "quizAskPick", "quizAskFind", "quizClose",
];

function otherFor(ids, index) {
  const own = plain.zh.actions[ids[index]]?.[0]?.label || "";
  for (let step = 1; step < ids.length; step += 1) {
    const id = ids[(index + step) % ids.length];
    const alt = plain.zh.actions[id]?.[0]?.label || "";
    if (own && alt && own !== alt) return id;
  }
  return ids[(index + 1) % ids.length];
}

function buildQuiz() {
  const ids = islands.map((island) => island.id);
  const questions = [];
  ids.forEach((id, index) => {
    const other = otherFor(ids, index);
    const truth = index % 2 === 0;
    questions.push({
      id: `${id}-fact`,
      island: id,
      kind: "tf",
      answer: truth,
      said: truth ? id : other,
      src: { type: "fact", island: id },
    });
    questions.push({
      id: `${id}-pick`,
      island: id,
      kind: "pick",
      answer: 0,
      other,
      src: { type: "act", island: id, index: 0 },
    });
    if (!FIND_ISLANDS.has(id)) return;
    const item = islands.find((row) => row.id === id)?.items?.[0];
    if (!item) return;
    questions.push({
      id: `${id}-find`,
      island: id,
      kind: "find",
      answer: item.id,
      src: { type: "act", island: id, index: 0 },
    });
  });
  return questions;
}

export const QUIZ = buildQuiz();

const byId = new Map(QUIZ.map((question) => [question.id, question]));

export function emptyQuiz() {
  return { v: 1, rounds: 0, stumped: 0, perfect: 0, last: [] };
}

export function questionById(id) {
  return byId.get(id) || null;
}

function packOf(locale) {
  return plain[locale] || plain.zh;
}

export function explainText(question, locale = "zh") {
  const pack = packOf(locale);
  if (!question) return "";
  if (question.src?.type === "act") {
    return pack.actions[question.src.island]?.[question.src.index]?.label || "";
  }
  return pack.fact[question.src?.island] || "";
}

export function saidText(question, locale = "zh") {
  const pack = packOf(locale);
  if (!question) return "";
  if (question.kind === "tf") return pack.fact[question.said] || "";
  if (question.kind === "pick") {
    return [
      pack.actions[question.island]?.[0]?.label || "",
      pack.actions[question.other]?.[0]?.label || "",
    ];
  }
  return "";
}

export function hintText(question, locale = "zh") {
  if (question?.kind === "find" && locale === "zh") {
    const island = islands.find((row) => row.id === question.island);
    const item = island?.items?.find((row) => row.id === question.answer);
    if (item?.name) return item.name;
  }
  return explainText(question, locale);
}

export function pickMatches(question, pick) {
  if (!question) return false;
  if (question.kind === "tf") return pick === question.answer;
  if (question.kind === "pick") return Number(pick) === question.answer;
  return pick === question.answer;
}

function shuffle(list, rand) {
  const next = list.slice();
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const swap = next[i];
    next[i] = next[j];
    next[j] = swap;
  }
  return next;
}

export function drawRound(stampedIds, store, rand = Math.random) {
  const allowed = new Set(stampedIds || []);
  if (allowed.size < READY_AT) return [];
  const last = new Set(store?.last || []);
  let pool = QUIZ.filter((question) => allowed.has(question.island) && !last.has(question.id));
  if (pool.length < ROUND_SIZE) pool = QUIZ.filter((question) => allowed.has(question.island));
  const byIsland = new Map();
  for (const question of pool) {
    const list = byIsland.get(question.island) || [];
    list.push(question);
    byIsland.set(question.island, list);
  }
  for (const [id, list] of byIsland) byIsland.set(id, shuffle(list, rand));
  const order = shuffle([...byIsland.keys()], rand);
  const picked = [];
  let guard = 0;
  while (picked.length < ROUND_SIZE && guard < 12) {
    for (const id of order) {
      const list = byIsland.get(id);
      if (!list?.length) continue;
      picked.push(list.pop());
      if (picked.length === ROUND_SIZE) break;
    }
    guard += 1;
  }
  return picked;
}

export function recordRound(store, correctCount, ids) {
  const base = store?.v === 1 ? store : emptyQuiz();
  const correct = Math.max(0, Math.min(ROUND_SIZE, correctCount));
  return {
    v: 1,
    rounds: base.rounds + 1,
    stumped: base.stumped + (ROUND_SIZE - correct),
    perfect: base.perfect + (correct === ROUND_SIZE ? 1 : 0),
    last: ids.slice(),
  };
}

export function quizSeals(store) {
  return {
    asker: (store?.stumped || 0) >= ASKER_AT,
    parent: (store?.perfect || 0) >= 1,
  };
}

export function loadQuiz() {
  try {
    const raw = JSON.parse(localStorage.getItem(QUIZ_KEY) || "null");
    if (!raw || raw.v !== 1) return emptyQuiz();
    const last = Array.isArray(raw.last) ? raw.last.filter((id) => byId.has(id)) : [];
    return {
      v: 1,
      rounds: Number.isFinite(raw.rounds) ? raw.rounds : 0,
      stumped: Number.isFinite(raw.stumped) ? raw.stumped : 0,
      perfect: Number.isFinite(raw.perfect) ? raw.perfect : 0,
      last,
    };
  } catch {
    return emptyQuiz();
  }
}

export function saveQuiz(store) {
  try {
    localStorage.setItem(QUIZ_KEY, JSON.stringify(store));
  } catch {
    // A private window can refuse storage. The round still finishes on screen.
  }
}

export function clearQuiz() {
  const empty = emptyQuiz();
  try {
    localStorage.removeItem(QUIZ_KEY);
  } catch {
    // Same as save: the in-memory card is already empty.
  }
  return empty;
}

export function selfTest() {
  const errors = [];
  let prev = null;
  let ready = false;
  if (typeof localStorage !== "undefined") {
    try {
      prev = localStorage.getItem(QUIZ_KEY);
      ready = true;
    } catch {
      ready = false;
    }
  }
  if (QUIZ.length !== 30) errors.push(`quiz count ${QUIZ.length}`);
  const per = new Map();
  for (const question of QUIZ) {
    per.set(question.island, (per.get(question.island) || 0) + 1);
    if (!islands.some((island) => island.id === question.island)) errors.push(`quiz island ${question.id}`);
    for (const code of ["zh", "en", "ja"]) {
      const line = explainText(question, code);
      if (!line) errors.push(`quiz explain ${code} ${question.id}`);
    }
    if (question.kind === "tf" && question.answer === false && question.said === question.island) {
      errors.push(`quiz false said ${question.id}`);
    }
    if (question.kind === "pick") {
      const [own, alt] = saidText(question, "zh");
      if (!own || !alt || own === alt || question.answer !== 0) errors.push(`quiz pick ${question.id}`);
    }
    if (question.kind === "find") {
      const island = islands.find((row) => row.id === question.island);
      if (!island?.items?.some((item) => item.id === question.answer)) errors.push(`quiz find ${question.id}`);
    }
  }
  for (const [id, count] of per) {
    if (count < 2 || count > 3) errors.push(`quiz per ${id} ${count}`);
  }
  if (drawRound(["dengue", "flu"], emptyQuiz()).length !== 0) errors.push("quiz gate");
  const five = ["dengue", "flu", "tb", "amr", "hepa"];
  const first = drawRound(five, emptyQuiz(), () => 0);
  if (first.length !== 5) errors.push("quiz draw");
  if (first.some((question) => !five.includes(question.island))) errors.push("quiz outside");
  const islandsUsed = new Set(first.map((question) => question.island));
  if (islandsUsed.size < 2) errors.push("quiz spread");
  const next = drawRound(five, { ...emptyQuiz(), last: first.map((question) => question.id) }, () => 0);
  if (next.some((question) => first.some((kept) => kept.id === question.id))) errors.push("quiz last");
  const saved = recordRound(emptyQuiz(), 5, first.map((question) => question.id));
  if (saved.rounds !== 1 || saved.perfect !== 1 || saved.stumped !== 0) errors.push("quiz perfect");
  const missed = recordRound(saved, 2, next.map((question) => question.id));
  if (missed.stumped !== 3 || missed.perfect !== 1 || missed.rounds !== 2) errors.push("quiz stumped");
  const seals = quizSeals(missed);
  if (!seals.asker || !seals.parent) errors.push("quiz seals");
  if (quizSeals(emptyQuiz()).asker || quizSeals(emptyQuiz()).parent) errors.push("quiz seals empty");
  const fact = questionById("dengue-fact");
  if (explainText(fact, "zh") !== plain.zh.fact.dengue) errors.push("quiz source");
  for (const code of ["zh", "en", "ja"]) {
    for (const key of CHROME) {
      if (!uiText(code, key)) errors.push(`quiz ${code} ${key}`);
    }
  }
  for (const key of JA_POLITE) {
    const line = uiText("ja", key);
    if (!POLITE.test(line) || line.includes("ません")) errors.push(`quiz polite ${key}`);
  }
  const chrome = CHROME.map((key) => uiText("zh", key)).join("");
  if (/高峰|藥師|10–11|10-11/.test(chrome)) errors.push("quiz new fact");
  if (!ready) return errors;
  try {
    localStorage.setItem(QUIZ_KEY, JSON.stringify({ v: 1, rounds: 4, stumped: 6, perfect: 1, last: ["dengue-fact", "nope"] }));
    const loaded = loadQuiz();
    if (loaded.rounds !== 4 || loaded.stumped !== 6 || loaded.perfect !== 1 || loaded.last.includes("nope") || !loaded.last.includes("dengue-fact")) {
      errors.push("quiz load");
    }
    localStorage.setItem(QUIZ_KEY, "nope");
    if (loadQuiz().rounds) errors.push("quiz bad");
  } finally {
    if (prev == null) localStorage.removeItem(QUIZ_KEY);
    else localStorage.setItem(QUIZ_KEY, prev);
  }
  return errors;
}

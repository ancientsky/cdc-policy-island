// Sea shift. The nine rows reuse the pathogens already on the map.
// Lantern and stripe stay on their islands. They do not approach from the west.
// A wrong tap on dusk repeats germDoDusk. This file adds no medical claim.
// The finish button accepts both finish and rx. The crew action stays on the island.

export const SHIFT_SECONDS = 60;
export const SHIFT_QUIZ = 12;
export const SHIFT_SHIELDS = 5;
export const SHIFT_AWAY = 3;
export const SHIFT_RATE = 1.6;
export const HINT_MS = 1600;

export const BELT = [
  { id: "clean", labelKey: "toolClean" },
  { id: "check", labelKey: "toolCheck" },
  { id: "shield", labelKey: "toolShield" },
  { id: "wash", labelKey: "toolWash" },
  { id: "finish", labelKey: "arcadeShiftFinish" },
  { id: "draw", labelKey: "arcadeShiftDraw" },
];

export const ROSTER = [
  { key: "dengue", accept: ["clean"], best: "clean", nameKey: "plateAedes" },
  { key: "border", accept: ["check"], best: "check", nameKey: "plateAedes" },
  { key: "flu", accept: ["shield", "wash"], best: "shield", nameKey: "plateFlu" },
  { key: "entero", accept: ["wash"], best: "wash", nameKey: "plateEntero" },
  { key: "tb", accept: ["finish"], best: "finish", nameKey: "plateTb" },
  { key: "measles", accept: ["shield"], best: "shield", nameKey: "plateMeasles" },
  { key: "dusk", accept: ["shield"], best: "shield", nameKey: "plateDusk", hintKey: "germDoDusk" },
  { key: "lantern", accept: ["draw"], best: "draw", nameKey: "dexNameLantern" },
  { key: "stripe", accept: ["finish", "rx"], best: "finish", nameKey: "dexNameStripe" },
];

export function rowByKey(key) {
  return ROSTER.find((row) => row.key === key) || null;
}

export function labelKey(tool) {
  return BELT.find((item) => item.id === tool)?.labelKey || "";
}

export function accepts(row, tool) {
  if (!row || !tool) return false;
  if (row.accept.includes(tool)) return true;
  if (tool === "finish" && row.accept.includes("rx")) return true;
  if (tool === "rx" && row.accept.includes("finish")) return true;
  return false;
}

export function pickOffer(row, rand = Math.random) {
  if (!row) return [];
  const yes = BELT.filter((item) => accepts(row, item.id));
  const no = BELT.filter((item) => !accepts(row, item.id));
  if (!yes.length || no.length < 2) return [];
  const roll = (n = 1) => {
    const value = Math.min(0.999999, Math.max(0, Number(rand()) || 0));
    return Math.min(n, Math.floor(value * (n + 1)));
  };
  const good = yes[roll(yes.length - 1)];
  const pool = no.slice();
  const bad = [];
  while (bad.length < 2 && pool.length) bad.push(pool.splice(roll(pool.length - 1), 1)[0]);
  const offer = [good, bad[0], bad[1]];
  for (let i = offer.length - 1; i > 0; i -= 1) {
    const j = roll(i);
    const swap = offer[i];
    offer[i] = offer[j];
    offer[j] = swap;
  }
  return offer;
}

export function isBest(row, tool) {
  if (!accepts(row, tool)) return false;
  if (tool === row.best) return true;
  return tool === "finish" && row.best === "rx";
}

export function scoreGain(best, combo) {
  const base = best ? 150 : 100;
  const steps = Math.max(0, Math.floor(Number(combo) || 0) - 1);
  return Math.round(base * (1 + steps * 0.1));
}

export function freshShift() {
  return {
    hits: 0,
    wrong: 0,
    combo: 0,
    score: 0,
    shields: SHIFT_SHIELDS,
    shieldsMax: SHIFT_SHIELDS,
  };
}

export function applyAnswer(state, row, tool) {
  const next = { ...state, gain: 0, ok: false, best: false };
  if (!accepts(row, tool)) {
    next.combo = 0;
    next.wrong = Math.max(0, Math.floor(Number(state?.wrong) || 0)) + 1;
    return next;
  }
  next.ok = true;
  next.best = isBest(row, tool);
  next.combo = Math.max(0, Math.floor(Number(state?.combo) || 0)) + 1;
  next.hits = Math.max(0, Math.floor(Number(state?.hits) || 0)) + 1;
  next.gain = scoreGain(next.best, next.combo);
  next.score = Math.max(0, Math.floor(Number(state?.score) || 0)) + next.gain;
  return next;
}

export function applyBreach(state) {
  const shields = Math.max(0, Math.floor(Number(state?.shields) || 0) - 1);
  return { ...state, shields };
}

export function starsFor(result) {
  const hits = Math.max(0, Math.floor(Number(result?.hits) || 0));
  const wrong = Math.max(0, Math.floor(Number(result?.wrong) || 0));
  const shields = Math.max(0, Math.floor(Number(result?.shields) || 0));
  const full = Math.max(1, Math.floor(Number(result?.shieldsMax) || SHIFT_SHIELDS));
  if (hits >= 18 && wrong <= 1 && shields >= full) return 3;
  if (hits >= 14 && wrong <= 3) return 2;
  if (hits >= 8) return 1;
  return 0;
}

export function quizOrder(keys, rand = Math.random) {
  const open = (keys || []).filter(Boolean);
  if (!open.length) return [];
  const bag = [];
  while (bag.length < SHIFT_QUIZ) {
    const copy = open.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rand() * (i + 1));
      const swap = copy[i];
      copy[i] = copy[j];
      copy[j] = swap;
    }
    for (const key of copy) {
      bag.push(key);
      if (bag.length >= SHIFT_QUIZ) break;
    }
  }
  return bag;
}

// Sea field guide. Twelve cells, spots, and group stickers.
// Copy and clues stay in i18n.js. This module does not touch the DOM.
// localStorage is only used inside loadDex, saveDex, and clearDex.

const KEY = "cdc-island-dex-v1";

export const CELLS = [
  { id: "aedes", kind: "pathogen", canBeat: true, spots: ["aedes:dengue", "aedes:border"], nameKey: "plateAedes", clueKey: "dexClueAedes", icon: "mosquito", group: "mosquito", copy: "germ" },
  { id: "flu", kind: "pathogen", canBeat: true, nameKey: "plateFlu", clueKey: "dexClueFlu", icon: "virus", group: "droplet", copy: "germ" },
  { id: "entero", kind: "pathogen", canBeat: true, nameKey: "plateEntero", clueKey: "dexClueEntero", icon: "virus", group: "hands", copy: "germ" },
  { id: "tb", kind: "pathogen", canBeat: true, nameKey: "plateTb", clueKey: "dexClueTb", icon: "rod", group: "medicine", copy: "germ" },
  { id: "measles", kind: "pathogen", canBeat: true, nameKey: "plateMeasles", clueKey: "dexClueMeasles", icon: "spots", group: "droplet", copy: "germ" },
  { id: "dusk", kind: "pathogen", canBeat: true, nameKey: "plateDusk", clueKey: "dexClueDusk", icon: "round", group: "mosquito", copy: "germ" },
  { id: "lantern", kind: "pathogen", canBeat: true, nameKey: "dexNameLantern", clueKey: "dexClueLantern", icon: "lantern", group: "blood", copy: "island", islandId: "hepa" },
  { id: "stripe", kind: "pathogen", canBeat: true, nameKey: "dexNameStripe", clueKey: "dexClueStripe", icon: "rings", group: "medicine", copy: "island", islandId: "amr" },
  { id: "mite", kind: "forest", canBeat: true, nameKey: "eggMiteName", clueKey: "dexClueMite", icon: "mite", copy: "egg", eggKey: "eggMite" },
  { id: "lepto", kind: "forest", canBeat: true, nameKey: "eggLeptoName", clueKey: "dexClueLepto", icon: "coil", copy: "egg", eggKey: "eggLepto" },
  { id: "flock", kind: "watch", canBeat: false, nameKey: "dexNameFlock", clueKey: "dexClueFlock", icon: "flock", copy: "flock", eggKey: "eggFlock" },
  { id: "pipi", kind: "captain", canBeat: false, nameKey: "eggPipiName", clueKey: "dexCluePipi", icon: "pipi", copy: "pipi", eggKey: "eggPipi" },
];

const BY_ID = new Map(CELLS.map((cell) => [cell.id, cell]));
const SPOTS = new Set(CELLS.flatMap((cell) => cell.spots || []));
const IDS = new Set(CELLS.map((cell) => cell.id));

export const GROUPS = [
  { id: "mosquito", nameKey: "dexGroupMosquito", need: (card) => isGold(card, "aedes") && Boolean(card.seen.dusk) },
  { id: "droplet", nameKey: "dexGroupDroplet", need: (card) => Boolean(card.seen.flu && card.seen.measles) },
  { id: "hands", nameKey: "dexGroupHands", need: (card) => Boolean(card.seen.entero) },
  { id: "blood", nameKey: "dexGroupBlood", need: (card) => Boolean(card.seen.lantern) },
  { id: "medicine", nameKey: "dexGroupMedicine", need: (card) => Boolean(card.seen.tb && card.seen.stripe) },
];

const EGGS = {
  mite: true,
  lepto: true,
  lantern: true,
  stripe: true,
  flock: false,
  pipi: false,
};

export function cellById(id) {
  return BY_ID.get(id) || null;
}

export function emptyDex() {
  return { v: 1, seen: {}, beat: {}, spots: {}, looked: 0 };
}

function stampMap(value, allow) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out = {};
  for (const [key, raw] of Object.entries(value)) {
    const n = Number(raw);
    if (!allow.has(key) || !Number.isFinite(n) || n <= 0) continue;
    out[key] = n;
  }
  return out;
}

export function readDex(raw) {
  if (!raw || raw.v !== 1) return emptyDex();
  const looked = Number(raw.looked);
  const beat = stampMap(raw.beat, IDS);
  for (const cell of CELLS) {
    if (!cell.canBeat) delete beat[cell.id];
  }
  return {
    v: 1,
    seen: stampMap(raw.seen, IDS),
    beat,
    spots: stampMap(raw.spots, SPOTS),
    looked: Number.isFinite(looked) && looked > 0 ? looked : 0,
  };
}

export function loadDex() {
  try {
    return readDex(JSON.parse(localStorage.getItem(KEY) || "null"));
  } catch {
    return emptyDex();
  }
}

export function saveDex(card) {
  const next = readDex(card);
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode */ }
  return next;
}

export function clearDex() {
  try { localStorage.removeItem(KEY); } catch { /* private mode */ }
}

export function isGold(card, id) {
  const cell = BY_ID.get(id);
  if (!cell?.spots?.length) return false;
  return cell.spots.every((spot) => card.spots[spot]);
}

export function readyGroups(card) {
  return GROUPS.filter((group) => group.need(card)).map((group) => group.id);
}

export function allOpen(card) {
  return CELLS.every((cell) => card.seen[cell.id]);
}

export function hasFresh(card) {
  const looked = Number(card.looked) || 0;
  for (const bag of [card.seen, card.spots]) {
    for (const ts of Object.values(bag)) {
      if (ts > looked) return true;
    }
  }
  return false;
}

export function markLooked(card, now) {
  const next = readDex(card);
  next.looked = Number(now) || Date.now();
  return next;
}

function apply(card, id, spot, beat, now) {
  const next = readDex(card);
  const at = Number(now) || Date.now();
  let fresh = false;
  let changed = false;
  if (spot && SPOTS.has(spot) && !next.spots[spot]) {
    next.spots[spot] = at;
    fresh = true;
    changed = true;
  }
  const cell = BY_ID.get(id);
  if (cell && !next.seen[id]) {
    next.seen[id] = at;
    fresh = true;
    changed = true;
  }
  if (beat && cell?.canBeat && !next.beat[id]) {
    next.beat[id] = at;
    changed = true;
  }
  return { card: next, fresh, changed };
}

export function threatMark(info) {
  const key = info?.key;
  if (key === "dengue" || key === "border") return { id: "aedes", spot: `aedes:${key}` };
  if (key === "flu" || key === "entero" || key === "tb" || key === "measles" || key === "dusk") return { id: key };
  if (key === "lantern" || key === "stripe") return { id: key };
  return null;
}

export function noteStrike(card, info, now) {
  const mark = threatMark(info);
  if (!mark) return { card: readDex(card), fresh: false, changed: false };
  return apply(card, mark.id, mark.spot, false, now);
}

export function noteBeat(card, info, now) {
  const mark = threatMark(info);
  if (!mark) return { card: readDex(card), fresh: false, changed: false };
  return apply(card, mark.id, mark.spot, true, now);
}

export function noteEgg(card, id, now) {
  if (!Object.prototype.hasOwnProperty.call(EGGS, id)) return { card: readDex(card), fresh: false, changed: false };
  return apply(card, id, "", EGGS[id], now);
}

export function dexSelfTest() {
  const errors = [];
  if (CELLS.length !== 12) errors.push(`dex cells ${CELLS.length}`);
  if (new Set(CELLS.map((cell) => cell.id)).size !== 12) errors.push("dex ids repeat");
  if (GROUPS.length !== 5) errors.push(`dex groups ${GROUPS.length}`);
  if (cellById("flock")?.canBeat || cellById("pipi")?.canBeat) errors.push("flock or pipi can be stamped");
  if (!cellById("dusk") || cellById("dusk").hours) errors.push("dusk cell carries its own hours");
  const dengue = threatMark({ key: "dengue", islandId: "dengue" });
  const border = threatMark({ key: "border", islandId: "border" });
  if (dengue?.spot !== "aedes:dengue" || border?.spot !== "aedes:border") errors.push("aedes spots did not split");
  if (threatMark({ key: "measles", islandId: "vax" })?.id !== "measles") errors.push("measles used the island id");
  if (threatMark({ key: "dusk", islandId: "vax" })?.id !== "dusk") errors.push("dusk used the island id");
  if (threatMark({ key: "vax" })) errors.push("vax became a dex cell");
  let card = emptyDex();
  card = noteStrike(card, { key: "dengue" }, 10).card;
  if (isGold(card, "aedes") || !card.seen.aedes || !card.spots["aedes:dengue"]) errors.push("one aedes spot became gold");
  card = noteStrike(card, { key: "border" }, 11).card;
  if (!isGold(card, "aedes")) errors.push("both aedes spots stayed bronze");
  if (readyGroups(card).includes("mosquito")) errors.push("mosquito group closed without dusk");
  card = noteStrike(card, { key: "dusk" }, 12).card;
  if (!readyGroups(card).includes("mosquito")) errors.push("mosquito group stayed open");
  card = noteStrike(card, { key: "flu" }, 13).card;
  card = noteBeat(card, { key: "flu" }, 14).card;
  if (!card.beat.flu || card.seen.flu !== 13) errors.push("flu beat moved the first seen time");
  card = noteStrike(card, { key: "measles" }, 15).card;
  if (!readyGroups(card).includes("droplet")) errors.push("droplet group stayed open");
  card = noteEgg(card, "flock", 16).card;
  if (card.beat.flock || !card.seen.flock) errors.push("flock was stamped or missed");
  card = noteEgg(card, "pipi", 17).card;
  if (card.beat.pipi) errors.push("pipi was stamped");
  card = noteEgg(card, "mite", 18).card;
  if (!card.beat.mite || !card.seen.mite) errors.push("mite missed the stamp");
  card = noteEgg(card, "lantern", 19).card;
  if (!readyGroups(card).includes("blood")) errors.push("blood group stayed open");
  card = noteStrike(card, { key: "tb" }, 20).card;
  if (readyGroups(card).includes("medicine")) errors.push("medicine group closed on tb alone");
  card = noteEgg(card, "stripe", 21).card;
  if (!readyGroups(card).includes("medicine")) errors.push("medicine group stayed open");
  card = noteEgg(card, "lepto", 22).card;
  card = noteStrike(card, { key: "entero" }, 23).card;
  if (!readyGroups(card).includes("hands") || !allOpen(card)) errors.push("twelve cells did not open");
  if (!hasFresh(card)) errors.push("fresh dot missed a find");
  const quiet = markLooked(card, 30);
  if (hasFresh(quiet)) errors.push("looked did not clear the dot");
  const dirty = readDex({ v: 1, seen: { flu: 5, nope: 9 }, beat: { flock: 4, tb: 6 }, spots: { "aedes:dengue": 3, west: 8 }, looked: -2 });
  if (dirty.seen.nope || dirty.seen.flu !== 5 || dirty.beat.flock || dirty.beat.tb !== 6 || dirty.spots.west || dirty.looked !== 0) {
    errors.push("dex storage kept a bad key");
  }
  return errors;
}

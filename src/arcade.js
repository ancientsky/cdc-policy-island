// Original implementation for this project. Not derived from third-party source code.

import { t, uiText } from "./i18n.js";
import { audioLive, audioNow, play, scheduleAt } from "./sfx.js";
import {
  LAYOUTS,
  WATER,
  advanceDay,
  applyRain,
  createWater,
  dayLength,
  makeRound,
  releaseDue,
  scrubTrack,
  starsFor,
  tipCaps,
} from "./arcade/water.js";
import {
  SNEEZE,
  coneTargets,
  createSneeze,
  feverDelay,
  gapFor,
  pickReady,
  resolveTap,
  rollKind,
  scoreFor,
  starsFor as sneezeStars,
  windMs,
} from "./arcade/sneeze.js";
import {
  CARDS,
  RX,
  cardMs,
  createRx,
  dealRound,
  scoreFor as rxScore,
  judgeCard,
  starsFor as rxStars,
  swipeCall,
} from "./arcade/rx.js";
import {
  DOTS,
  applyHit,
  applyMiss,
  beatTimes,
  courseClear,
  createDots,
  freshCourse,
  isHoldBeat,
  judgeBeat,
  judgeDelta,
  latencyFromTaps,
  measureDrift,
  needFor,
  roundPlan,
  starsFor as dotsStars,
  scoreFor as dotsScore,
} from "./arcade/dots.js";
import {
  WASH,
  ZONES,
  canRinse,
  chooseGel,
  chooseSoap,
  createWash,
  dry,
  freshWash,
  leftByZone,
  rinse,
  scoreFor as washScore,
  scrubSample,
  splash,
  starsFor as washStars,
  wet,
} from "./arcade/wash.js";
import {
  ROSTER,
  SHIFT_QUIZ,
  accepts,
  applyAnswer,
  applyBreach,
  freshShift,
  pickOffer,
  quizOrder,
  scoreGain,
  starsFor as shiftStars,
} from "./arcade/shift.js";
import {
  RUSH,
  RUSH_KEYS,
  RUSH_POLITE,
  createRush,
  edgeIndex,
  gateOpen,
  isBoss,
  nextMicro,
  playMs,
  rankFor,
  rubBurst,
  speedFor as rushSpeed,
  starsFor as rushStars,
  unlockedIds,
  verbMs,
  windowFor,
} from "./arcade/rush.js";

const KEY = "cdc-island-arcade-v1";
const CHALLENGES = [WATER, SNEEZE, RX, DOTS, WASH];
const POLITE = /です|ます|ください|ました/;

export function cleanLatency(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.max(-500, Math.min(500, Math.round(n)));
}

function empty() {
  return { v: 1, best: {}, plays: {}, ext: {}, latency: null, micro: {} };
}

function cleanBest(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out = {};
  for (const [key, raw] of Object.entries(value)) {
    if (!key || !raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const score = Number(raw.score);
    const stars = Number(raw.stars);
    const at = Number(raw.at);
    if (!Number.isFinite(score) || !Number.isFinite(stars)) continue;
    out[key] = {
      score: Math.max(0, Math.min(10000000, Math.floor(score))),
      stars: Math.max(0, Math.min(3, Math.floor(stars))),
      at: Number.isFinite(at) ? at : 0,
    };
  }
  return out;
}

function cleanPlays(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out = {};
  for (const [key, raw] of Object.entries(value)) {
    const count = Number(raw);
    if (!key || !Number.isFinite(count) || count < 0) continue;
    out[key] = Math.min(10000000, Math.floor(count));
  }
  return out;
}

function cleanExt(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out = {};
  for (const [key, raw] of Object.entries(value)) {
    const stamp = Number(raw);
    if (!key || !Number.isFinite(stamp) || stamp <= 0) continue;
    out[key] = stamp;
  }
  return out;
}

function cleanMicro(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out = {};
  for (const [key, raw] of Object.entries(value)) {
    const rank = Number(raw);
    if (!key || (rank !== 1 && rank !== 2)) continue;
    out[key] = rank;
  }
  return out;
}

export function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "null");
    if (!raw || raw.v !== 1 || typeof raw !== "object") return empty();
    return {
      v: 1,
      best: cleanBest(raw.best),
      plays: cleanPlays(raw.plays),
      ext: cleanExt(raw.ext),
      latency: cleanLatency(raw.latency),
      micro: cleanMicro(raw.micro),
    };
  } catch {
    return empty();
  }
}

function save(book) {
  try {
    localStorage.setItem(KEY, JSON.stringify(book));
  } catch {
    /* private mode */
  }
}

export function setLatency(ms) {
  const book = load();
  const next = cleanLatency(ms);
  book.latency = next == null ? 0 : next;
  save(book);
  return book.latency;
}

export function record(id, score, stars) {
  const book = load();
  const prev = book.best[id];
  const safeStars = Math.max(0, Math.min(3, Math.floor(Number(stars) || 0)));
  const safeScore = Math.max(0, Math.floor(Number(score) || 0));
  const firstStar = safeStars >= 1 && !(prev && prev.stars >= 1);
  book.plays[id] = (book.plays[id] || 0) + 1;
  if (!prev || safeStars > prev.stars || (safeStars === prev.stars && safeScore > prev.score)) {
    book.best[id] = { score: safeScore, stars: safeStars, at: Date.now() };
  }
  if (id === "water" && safeStars >= 1 && !book.ext.m7) book.ext.m7 = Date.now();
  save(book);
  return { firstStar, best: book.best[id] || { score: safeScore, stars: safeStars, at: 0 } };
}

export function stampMicro(id, speed) {
  if (!id) return 0;
  const book = load();
  const prev = book.micro[id] === 2 ? 2 : book.micro[id] === 1 ? 1 : 0;
  const got = Number(speed) >= 2 ? 2 : 1;
  const next = Math.max(prev, got);
  if (next) book.micro[id] = next;
  save(book);
  return next;
}

export function rushReady(book = load()) {
  return gateOpen(book);
}

export function bestOf(id) {
  return load().best[id] || null;
}

export function starSum(book = load()) {
  return Object.values(book.best).reduce((sum, row) => sum + (row.stars || 0), 0);
}

export function clearArcade() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* private mode */
  }
}

export function missionExtension(id) {
  return id === "water" ? "m7" : "";
}

function esc(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}

export function createArcade({ setPaused, onReward, onClose, saucer }) {
  const root = document.createElement("section");
  root.id = "arcade";
  root.hidden = true;
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-labelledby", "arcade-title");
  root.innerHTML = `<button type="button" class="arcade-x" data-arcade="back"></button><div class="arcade-stage"><div class="arcade-panel" data-panel="cover"><h2 id="arcade-title"></h2><p class="arcade-rule"></p><ul class="arcade-gestures"></ul><p class="arcade-note" data-saucer hidden></p><button type="button" class="btn btn--solid" data-arcade="start"></button></div><div class="arcade-panel" data-panel="count" hidden><b class="arcade-count">3</b></div><div class="arcade-panel" data-panel="play" hidden><div class="arcade-board"></div><p class="arcade-toast" role="status"></p></div><div class="arcade-panel" data-panel="pause" hidden><button type="button" class="btn btn--solid" data-arcade="resume"></button></div><div class="arcade-panel" data-panel="result" hidden><p class="arcade-result-stars"></p><p class="arcade-best"></p><div class="arcade-album" hidden></div><p class="arcade-detail" hidden></p><div class="sheet-say"><div class="guide-face"></div><p class="arcade-close-line"></p></div><button type="button" class="btn btn--solid" data-arcade="again"></button><button type="button" class="btn" data-arcade="back"></button></div></div>`;
  document.body.append(root);

  const board = root.querySelector(".arcade-board");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let phase = "closed";
  let paused = false;
  let countLeft = 0;
  let countTimer = 0;
  let lastInfo = null;
  let returnFocus = null;
  const parked = [];

  const hooks = {
    reduced,
    saucer,
    play,
    now: audioNow,
    audioLive,
    schedule(at, kind) {
      if (kind === "ding") return scheduleAt({ type: "sine", freq: 784, freqTo: 1175, dur: 0.07, gain: 0.1, at });
      return scheduleAt({ type: "sine", freq: 196, freqTo: 98, dur: 0.045, gain: 0.14, at });
    },
    plays(id) {
      return load().plays[id] || 0;
    },
    latency() {
      return load().latency;
    },
    saveLatency(ms) {
      return setLatency(ms);
    },
    book() {
      return load();
    },
    stamp(id, speed) {
      return stampMicro(id, speed);
    },
    toast(key) {
      const node = root.querySelector(".arcade-toast");
      if (!node) return;
      node.textContent = key ? t(key) : "";
    },
    onFinish(result) {
      const saved = record(result.id, result.score, result.stars);
      lastInfo = { ...result, firstStar: saved.firstStar, best: saved.best };
      onReward?.(lastInfo);
      showResult(lastInfo);
    },
  };
  const water = createWater(board, hooks);
  const sneeze = createSneeze(board, hooks);
  const rx = createRx(board, hooks);
  const dots = createDots(board, hooks);
  const wash = createWash(board, hooks);
  const rush = createRush(board, hooks);
  let active = water;
  let activeMeta = WATER;

  function choose(id) {
    if (id === "sneeze") return { meta: SNEEZE, game: sneeze };
    if (id === "rx") return { meta: RX, game: rx };
    if (id === "dots") return { meta: DOTS, game: dots };
    if (id === "wash") return { meta: WASH, game: wash };
    if (id === "rush") return { meta: RUSH, game: rush };
    return { meta: WATER, game: water };
  }

  function stopGames() {
    water.stop();
    sneeze.stop();
    rx.stop();
    dots.stop();
    wash.stop();
    rush.stop();
  }

  function show(name) {
    for (const panel of root.querySelectorAll("[data-panel]")) {
      panel.hidden = panel.dataset.panel !== name;
    }
    if (name !== "pause") phase = name;
  }

  function fillCover() {
    root.querySelector("#arcade-title").textContent = t(activeMeta.titleKey);
    root.querySelector(".arcade-rule").textContent = t(activeMeta.ruleKey);
    root.querySelector(".arcade-gestures").innerHTML = (activeMeta.gestureKeys || [])
      .map((key) => `<li><b>${esc(t(key))}</b></li>`)
      .join("");
    const note = root.querySelector("[data-saucer]");
    const tipped = activeMeta.id === "water" && Boolean(saucer?.());
    note.hidden = !tipped;
    note.textContent = tipped ? t("arcadeWaterSaucer") : "";
    root.querySelector(".arcade-x").textContent = "×";
    root.querySelector(".arcade-x").setAttribute("aria-label", t("arcadeBack"));
    root.querySelector("[data-arcade=start]").textContent = t("arcadeStart");
    root.querySelector("[data-arcade=resume]").textContent = t("arcadePause");
    root.querySelector("[data-arcade=again]").textContent = t("arcadeAgain");
    root.querySelector("[data-panel=result] [data-arcade=back]").textContent = t("arcadeBack");
    root.querySelector(".guide-face").textContent = t("guideMark");
  }

  function open(id) {
    const picked = choose(id);
    activeMeta = picked.meta;
    active = picked.game;
    stopGames();
    setPaused?.(true);
    returnFocus = document.activeElement;
    lastInfo = null;
    paused = false;
    root.hidden = false;
    park(true);
    fillCover();
    show("cover");
    root.querySelector("[data-arcade=start]").focus();
  }

  function close() {
    window.clearInterval(countTimer);
    stopGames();
    show("closed");
    phase = "closed";
    root.hidden = true;
    park(false);
    setPaused?.(false);
    const info = lastInfo;
    const back = returnFocus;
    if (back && typeof back.focus === "function") back.focus();
    onClose?.(info);
  }

  function beginCount() {
    paused = false;
    countLeft = 3;
    show("count");
    root.querySelector(".arcade-count").textContent = "3";
    play("tick");
    window.clearInterval(countTimer);
    countTimer = window.setInterval(stepCount, 400);
  }

  function stepCount() {
    if (paused || phase === "closed") return;
    countLeft -= 1;
    if (countLeft <= 0) {
      window.clearInterval(countTimer);
      beginPlay(false);
      return;
    }
    root.querySelector(".arcade-count").textContent = String(countLeft);
    play("tick");
  }

  function beginPlay() {
    paused = false;
    show("play");
    const next = active;
    stopGames();
    active = next;
    active.start();
  }

  function showResult(info) {
    window.clearInterval(countTimer);
    show("result");
    const marks = `${"★".repeat(info.stars)}${"☆".repeat(3 - info.stars)}`;
    root.querySelector(".arcade-result-stars").textContent = marks;
    root.querySelector(".arcade-best").textContent = t("arcadeBest", {
      stars: info.best?.stars || 0,
      score: info.best?.score || 0,
    });
    const detail = root.querySelector(".arcade-detail");
    if (detail) {
      const text = info.detail || "";
      detail.hidden = !text;
      detail.textContent = text;
    }
    const album = root.querySelector(".arcade-album");
    if (album) {
      const cells = Array.isArray(info.album) ? info.album : [];
      album.hidden = cells.length === 0;
      album.innerHTML = cells.map((cell) => {
        const rank = cell.rank === 2 ? "is-gold" : cell.rank === 1 ? "is-lit" : "";
        const label = t(cell.markKey || "");
        return `<span class="arcade-album-cell ${rank}" role="listitem">${esc(label)}</span>`;
      }).join("");
    }
    root.querySelector(".arcade-close-line").textContent = t(activeMeta.closeKey);
    if (info.stars >= 1) play("star");
    root.querySelector("[data-arcade=again]").focus();
  }

  function hold(on) {
    if (phase !== "count" && phase !== "play") return;
    paused = on;
    if (on) {
      window.clearInterval(countTimer);
      active.pause(true);
      root.querySelector("[data-panel=pause]").hidden = false;
      root.querySelector("[data-arcade=resume]").focus();
      return;
    }
    root.querySelector("[data-panel=pause]").hidden = true;
    if (phase === "count") countTimer = window.setInterval(stepCount, 400);
    else active.pause(false);
  }

  function park(on) {
    if (on) {
      parked.length = 0;
      for (const node of document.body.children) {
        if (node === root || node.inert) continue;
        node.inert = true;
        parked.push(node);
      }
      return;
    }
    for (const node of parked) node.inert = false;
    parked.length = 0;
  }

  root.addEventListener("click", (event) => {
    const button = event.target.closest("[data-arcade]");
    if (!button) return;
    const action = button.dataset.arcade;
    if (action === "start") beginCount();
    else if (action === "again") beginPlay();
    else if (action === "back") close();
    else if (action === "resume") hold(false);
  });
  root.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") hold(true);
  });
  window.addEventListener("blur", () => {
    if (phase === "count" || phase === "play") hold(true);
  });

  return {
    open,
    close,
    isOpen: () => phase !== "closed" && !root.hidden,
  };
}

export function selfTest() {
  const errors = [];
  for (const challenge of CHALLENGES) {
    if (!challenge.islandId) errors.push(`arcade ${challenge.id} has no island`);
    const gates = challenge.gates || [];
    for (let i = 1; i < gates.length; i += 1) {
      if (!(gates[i] > gates[i - 1])) errors.push(`arcade ${challenge.id} star gates do not increase`);
    }
    for (const code of ["zh", "en", "ja"]) {
      for (const key of [challenge.titleKey, challenge.ruleKey, challenge.closeKey]) {
        if (!uiText(code, key)) errors.push(`arcade ${challenge.id} missing ${code} ${key}`);
      }
    }
    for (const key of ["arcadeWaterRule", "arcadeWaterClose", "arcadeWaterRain", "arcadeWaterScrub", "arcadeWaterSaucer", "arcadeWaterExtend", "arcadePause"]) {
      const line = uiText("ja", key);
      if (!POLITE.test(line)) errors.push(`arcade ja ${key} is not polite`);
    }
  }
  if (missionExtension("water") !== "m7") errors.push("water does not extend m7");
  if (dayLength(false) * 7 !== 42000) errors.push("water day length is not 42s");
  if (!(dayLength(true) > dayLength(false))) errors.push("reduced days are not longer");
  const rained = applyRain([{ id: "bucket", kind: "scrub", tipped: true, scrubbed: false, cleared: false, hatchDay: 8 }], 4);
  if (!(rained[0].hatchDay < 8) || rained[0].hatchDay !== 6) errors.push(`rain hatch ${rained[0].hatchDay}`);
  const kept = applyRain([{ id: "bucket", kind: "scrub", tipped: true, scrubbed: true, cleared: false, hatchDay: 8 }], 4);
  if (kept[0].hatchDay !== 8 || kept[0].tipped !== true) errors.push("scrubbed bucket was refilled");
  const released = releaseDue([{ id: "cup", kind: "tip", cleared: false, flown: false, hatchDay: 7 }], 7);
  if (released.flown !== 1) errors.push("day 7 did not release");
  const heart = advanceDay([{ id: "cup", kind: "tip", cleared: false, flown: false, hatchDay: 7 }], 7, 3);
  if (heart.flown !== 1 || heart.hearts !== 2) errors.push("day 7 kept a heart");
  const shortened = advanceDay([{ id: "bucket", kind: "scrub", tipped: true, scrubbed: false, cleared: false, hatchDay: 8 }], 4, 3);
  if (shortened.containers[0].hatchDay !== 6) errors.push("day 4 did not shorten the hatch");
  const spared = releaseDue([{ id: "cup", kind: "tip", cleared: true, flown: false, hatchDay: 7 }], 7);
  if (spared.flown !== 0) errors.push("cleared pot still released");
  if (starsFor({ cleared: 5, mosquitoes: 0, scrubbed: 0, heartsLost: 0 }) !== 0) errors.push("five clears scored a star");
  if (starsFor({ cleared: 6, mosquitoes: 1, scrubbed: 0, heartsLost: 1 }) !== 1) errors.push("six clears missed a star");
  if (starsFor({ cleared: 9, mosquitoes: 0, scrubbed: 1, heartsLost: 0 }) !== 2) errors.push("nine clears missed two stars");
  if (starsFor({ cleared: 10, mosquitoes: 0, scrubbed: 3, heartsLost: 0 }) !== 3) errors.push("full clear missed three stars");
  if (starsFor({ cleared: 10, mosquitoes: 1, scrubbed: 3, heartsLost: 1 }) !== 1) errors.push("a mosquito still scored two stars");
  if (LAYOUTS.length !== 6) errors.push(`layouts ${LAYOUTS.length}`);
  for (const layout of LAYOUTS) {
    if (layout.length !== 10) errors.push("layout is not 10 pots");
    const kinds = { tip: 0, bin: 0, scrub: 0 };
    const hidden = { tip: 0, bin: 0, scrub: 0 };
    for (const item of layout) {
      kinds[item.kind] += 1;
      if (item.hidden) hidden[item.kind] += 1;
    }
    if (kinds.tip !== 4 || kinds.bin !== 3 || kinds.scrub !== 3) errors.push("layout kind counts");
    if (hidden.tip !== 1 || hidden.bin !== 1 || hidden.scrub !== 1) errors.push("hidden kinds");
  }
  const round = makeRound(0, () => 0);
  for (const item of round) {
    if (item.hidden && item.hatchDay !== 5) errors.push("hidden hatch is not 5");
    if (!item.hidden && (item.hatchDay < 5 || item.hatchDay > 8)) errors.push("hatch out of range");
  }
  if (typeof document !== "undefined") {
    const host = document.createElement("div");
    const game = createWater(host, { play() {}, toast() {}, saucer: () => false, reduced: false, onFinish() {} });
    game.start(0);
    const count = host.querySelectorAll("svg, svg *").length;
    game.stop();
    if (count > 150) errors.push(`svg nodes ${count}`);
  }
  if (windMs(false) !== 900 || windMs(true) !== 1350) errors.push("sneeze wind window");
  if (gapFor(false, () => 0) !== 1200 || gapFor(false, () => 1) !== 2500) errors.push("sneeze calm gap");
  if (gapFor(true, () => 0) !== 800 || gapFor(true, () => 1) !== 1600) errors.push("sneeze sprayed gap");
  if (feverDelay(() => 0) !== 7000 || feverDelay(() => 1) !== 9000) errors.push("sneeze fever gap");
  if (rollKind(() => 0) !== "yawn" || rollKind(() => 0.2) !== "wind") errors.push("sneeze yawn roll");
  if (coneTargets(0).join(",") !== "1" || coneTargets(1).join(",") !== "0") errors.push("sneeze cone");
  if (coneTargets(0).includes(2) || coneTargets(0).includes(3)) errors.push("sneeze cone hit a bystander");
  const readyPick = pickReady([
    { id: 0, mode: "idle", readyAt: 0, sprayed: false },
    { id: 1, mode: "idle", readyAt: 0, sprayed: true },
  ], () => 0);
  if (readyPick !== 1) errors.push("sprayed seat was not next");
  if (scoreFor("block", 1) !== 100 || scoreFor("block", 2) !== 110) errors.push("sneeze block score");
  if (scoreFor("clutch", 1) !== 150 || scoreFor("fever", 1) !== 200) errors.push("sneeze special score");
  const yawnTap = resolveTap({ mode: "yawn" }, 0, 4);
  if (yawnTap.gain !== 0 || yawnTap.combo !== 0) errors.push("yawn changed the score");
  const clutchTap = resolveTap({ mode: "wind", until: 1000 }, 850, 0);
  if (clutchTap.kind !== "clutch" || clutchTap.gain !== 150) errors.push("clutch window");
  const earlyTap = resolveTap({ mode: "wind", until: 1000 }, 100, 0);
  if (earlyTap.kind !== "block" || earlyTap.gain !== 100) errors.push("early block");
  if (sneezeStars({ blocked: 7, sprayed: 0, feverSeen: 0, feverSent: 0 }) !== 0) errors.push("sneeze star 0");
  if (sneezeStars({ blocked: 8, sprayed: 3, feverSeen: 0, feverSent: 0 }) !== 1) errors.push("sneeze star 1");
  if (sneezeStars({ blocked: 12, sprayed: 1, feverSeen: 1, feverSent: 0 }) !== 2) errors.push("sneeze star 2");
  if (sneezeStars({ blocked: 16, sprayed: 0, feverSeen: 2, feverSent: 2 }) !== 3) errors.push("sneeze star 3");
  if (sneezeStars({ blocked: 16, sprayed: 0, feverSeen: 1, feverSent: 0 }) !== 2) errors.push("missed fever still scored 3");
  if (sneezeStars({ blocked: 16, sprayed: 1, feverSeen: 0, feverSent: 0 }) !== 2) errors.push("one spray scored 3");
  for (const key of ["arcadeSneezeRule", "arcadeSneezeClose", "arcadeSneezeYawn", "arcadeSneezeFever"]) {
    if (!POLITE.test(uiText("ja", key))) errors.push(`arcade ja ${key} is not polite`);
  }
  if (typeof document !== "undefined") {
    const host = document.createElement("div");
    const game = createSneeze(host, { play() {}, toast() {}, reduced: false, onFinish() {} });
    game.start();
    const seats = host.querySelectorAll("[data-seat]");
    if (seats.length !== 6) errors.push(`sneeze seats ${seats.length}`);
    for (const seat of seats) {
      const count = seat.querySelectorAll("*").length + 1;
      if (count > 12) errors.push(`sneeze nodes ${count}`);
    }
    const all = host.querySelectorAll("svg, svg *").length;
    game.stop();
    if (all > 150) errors.push(`sneeze svg ${all}`);
  }
  if (CARDS.length !== 12) errors.push(`rx cards ${CARDS.length}`);
  const yesCards = CARDS.filter((card) => card.ok).length;
  if (yesCards !== 6) errors.push(`rx yes cards ${yesCards}`);
  if (cardMs(false) !== 3000 || cardMs(true) !== 4500) errors.push("rx card time");
  if (rxScore(3000) !== 250 || rxScore(100) !== 105 || rxScore(0) !== 100 || rxScore(50) !== 100) errors.push("rx score");
  if (rxStars(8, 0) !== 3 || rxStars(7, 1) !== 2 || rxStars(5, 3) !== 1 || rxStars(4, 4) !== 0) errors.push("rx stars");
  if (rxStars(8, 1) !== 2) errors.push("a new stripe still scored 3");
  if (swipeCall(81, 1000) !== "right" || swipeCall(-81, 1000) !== "left") errors.push("rx swipe distance");
  if (swipeCall(10, 10) !== "right" || swipeCall(-10, 10) !== "left") errors.push("rx swipe speed");
  if (swipeCall(40, 200) !== "" || swipeCall(80, 1000) !== "") errors.push("rx swipe ignored a short drag");
  for (let seed = 0; seed < 20; seed += 1) {
    let n = seed;
    const round = dealRound(() => {
      n = (n * 17 + 3) % 97;
      return n / 97;
    });
    if (round.length !== 8) errors.push("rx deal length");
    if (round.filter((card) => card.ok).length !== 4) errors.push("rx deal balance");
    if (new Set(round.map((card) => card.id)).size !== 8) errors.push("rx deal repeat");
  }
  for (const card of CARDS) {
    for (const code of ["zh", "en", "ja"]) {
      if (!uiText(code, `rxCard${card.id}`) || !uiText(code, `rxWhy${card.id}`)) errors.push(`rx ${code} ${card.id}`);
    }
    if (!POLITE.test(uiText("ja", `rxWhy${card.id}`))) errors.push(`arcade ja rxWhy${card.id} is not polite`);
  }
  for (const key of ["arcadeRxRule", "arcadeRxClose", "arcadeRxTimeout", "arcadeRxTrick"]) {
    if (!POLITE.test(uiText("ja", key))) errors.push(`arcade ja ${key} is not polite`);
  }
  if (typeof document !== "undefined") {
    const host = document.createElement("div");
    const game = createRx(host, { play() {}, toast() {}, reduced: false, onFinish() {} });
    game.start();
    const cards = host.querySelectorAll(".arcade-rx-card");
    if (cards.length !== 3) errors.push(`rx dom cards ${cards.length}`);
    const rings = host.querySelectorAll(".arcade-rx-germ ellipse");
    if (rings.length < 3) errors.push("rx germ has no rings");
    game.stop();
  }
  const easyTimes = beatTimes({ count: 24, easy: true });
  const rampTimes = beatTimes({ count: 24, easy: false });
  if (easyTimes.length !== 24 || rampTimes.length !== 24 || easyTimes[0] !== 0 || rampTimes[0] !== 0) errors.push("dots beats");
  if (Math.abs(easyTimes[1] - 60 / 84) > 1e-9 || Math.abs(easyTimes[23] - easyTimes[22] - 60 / 84) > 1e-9) errors.push("dots easy tempo");
  if (Math.abs(rampTimes[1] - 60 / 84) > 1e-9 || Math.abs(rampTimes[23] - rampTimes[22] - 60 / 112) > 1e-9) errors.push("dots ramp tempo");
  if (judgeDelta(0, false) !== "perfect" || judgeDelta(80, false) !== "perfect" || judgeDelta(81, false) !== "good") errors.push("dots perfect");
  if (judgeDelta(180, false) !== "good" || judgeDelta(181, false) !== "miss") errors.push("dots good");
  if (judgeDelta(300, true) !== "perfect" || judgeDelta(301, true) !== "miss") errors.push("dots easy window");
  if (judgeBeat(null, { hold: false }).kind !== "miss") errors.push("dots empty tap");
  if (judgeBeat({ down: 0, up: 100 }, { hold: false }).kind !== "hit") errors.push("dots tap hit");
  if (judgeBeat({ down: 0, up: 399 }, { hold: true }).kind !== "miss") errors.push("dots early release");
  if (judgeBeat({ down: 10, up: 410 }, { hold: true }).kind !== "hit") errors.push("dots hold");
  if (latencyFromTaps([40, -20, 10, 30]) !== 20) errors.push("dots latency median");
  if (latencyFromTaps([400, 600, 800, 900]) !== 500 || latencyFromTaps([]) !== 0) errors.push("dots latency cap");
  const first = roundPlan({ plays: 0, latency: null });
  const later = roundPlan({ plays: 1, latency: 0 });
  const slowed = roundPlan({ plays: 2, latency: 12, reduced: true });
  if (!first.calib || !first.easy || first.window !== 300) errors.push("dots first plan");
  if (later.calib || later.easy || later.window !== 180 || later.perfect !== 80) errors.push("dots later plan");
  if (!slowed.easy || Math.abs(slowed.times[23] - slowed.times[22] - 60 / 84) > 1e-9) errors.push("dots reduced plan");
  const drift = measureDrift(60);
  if (drift.maxErrMs >= 20 || drift.scheduled !== drift.beats || drift.span + 1e-9 < 60) errors.push(`dots drift ${drift.maxErrMs}`);
  let striped = freshCourse();
  striped = applyMiss(striped);
  striped = applyMiss(striped);
  striped = applyMiss(striped);
  if (striped.stripes !== 1 || striped.streak !== 0 || needFor(striped.stripes) !== 6) errors.push("dots stripe");
  for (let i = 0; i < 5; i += 1) striped = applyHit(striped);
  if (striped.hidden !== 0) errors.push("dots thin early");
  striped = applyHit(striped);
  if (striped.hidden !== 1) errors.push("dots thin late");
  let grown = applyHit(applyHit(freshCourse()));
  grown = applyMiss(grown);
  if (grown.step !== 1 || grown.swell !== 1) errors.push("dots regrow");
  let clear = freshCourse();
  for (let i = 0; i < 24; i += 1) clear = applyHit(clear, { perfect: true, hold: isHoldBeat(i) });
  if (clear.hidden !== 6 || clear.holds !== 6 || clear.hits !== 24 || !courseClear(clear, true)) errors.push("dots clear");
  if (courseClear(clear, false)) errors.push("dots clear without the last beat");
  if (dotsStars({ beats: 24, hits: 13, stripes: 0, holds: 6 }) !== 0) errors.push("dots star 0");
  if (dotsStars({ beats: 24, hits: 14, stripes: 2, holds: 0 }) !== 1) errors.push("dots star 1");
  if (dotsStars({ beats: 24, hits: 20, stripes: 0, holds: 0 }) !== 2) errors.push("dots star 2");
  if (dotsStars({ beats: 24, hits: 20, stripes: 1, holds: 6 }) !== 1) errors.push("dots stripe still scored 2");
  if (dotsStars({ beats: 24, hits: 22, stripes: 0, holds: 5 }) !== 2) errors.push("dots missed hold scored 3");
  if (dotsStars({ beats: 24, hits: 22, stripes: 0, holds: 6 }) !== 3) errors.push("dots star 3");
  if (dotsStars({ beats: 23, hits: 23, stripes: 0, holds: 6 }) !== 0) errors.push("dots short round");
  if (dotsScore({ hits: 1, perfects: 1, holds: 0, stripes: 0, cleared: false }) !== 125) errors.push("dots score");
  if (!isHoldBeat(3) || !isHoldBeat(23) || isHoldBeat(0) || isHoldBeat(4)) errors.push("dots hold beats");
  if (cleanLatency(12.6) !== 13 || cleanLatency(900) !== 500 || cleanLatency(-900) !== -500 || cleanLatency("no") !== null) errors.push("dots stored latency");
  const dotsKeys = ["arcadeDotsTitle", "arcadeDotsRule", "arcadeDotsClose", "arcadeDotsGo", "arcadeDotsSlogan", "arcadeDotsStripe", "arcadeDotsKnock", "arcadeDotsHold", "arcadeDotsSwallow", "arcadeDotsCalib", "arcadeDotsDone", "arcadeDotsMonth", "arcadeDotsTap"];
  for (const key of dotsKeys) {
    for (const code of ["zh", "en", "ja"]) {
      if (!uiText(code, key)) errors.push(`dots missing ${code} ${key}`);
    }
    if (String(uiText("zh", key)).includes("你要吃藥")) errors.push(`dots copy ${key}`);
  }
  for (const key of ["arcadeDotsRule", "arcadeDotsClose", "arcadeDotsSlogan", "arcadeDotsStripe", "arcadeDotsCalib", "arcadeDotsKnock", "arcadeDotsHold", "arcadeDotsSwallow", "arcadeDotsDone"]) {
    if (!POLITE.test(uiText("ja", key))) errors.push(`arcade ja ${key} is not polite`);
  }
  if (typeof document !== "undefined") {
    const host = document.createElement("div");
    const game = createDots(host, {
      play() {},
      toast() {},
      reduced: true,
      onFinish() {},
      now: () => 0,
      audioLive: () => false,
      schedule() { return null; },
      plays: () => 1,
      latency: () => 0,
      saveLatency() {},
    });
    game.start();
    if (!host.querySelector(".arcade-dots.is-reduced")) errors.push("dots reduced stage");
    if (host.querySelectorAll(".arcade-dots-month").length !== 6) errors.push("dots months");
    if (!host.querySelector(".arcade-dots-door") || !host.querySelector(".arcade-dots-germ")) errors.push("dots stage");
    if (host.querySelectorAll(".arcade-dots-layer").length !== 6) errors.push("dots layers");
    if (host.querySelector(".arcade-dots-germ .arcade-dots-eye")) errors.push("dots germ has a face");
    if (host.textContent.includes("你要吃藥")) errors.push("dots tells the child to take medicine");
    const nodes = host.querySelectorAll("svg, svg *").length;
    game.stop();
    if (nodes > 150) errors.push(`dots svg ${nodes}`);
  }
  if (ROSTER.length !== 9) errors.push(`shift roster ${ROSTER.length}`);
  for (const row of ROSTER) {
    if (!row.accept.length) errors.push(`shift accept ${row.key}`);
  }
  const shiftFlu = ROSTER.find((row) => row.key === "flu");
  const shiftStripe = ROSTER.find((row) => row.key === "stripe");
  const shiftDusk = ROSTER.find((row) => row.key === "dusk");
  if (!accepts(shiftFlu, "shield") || !accepts(shiftFlu, "wash") || accepts(shiftFlu, "clean")) errors.push("shift flu tools");
  if (!accepts(shiftStripe, "finish") || !accepts(shiftStripe, "rx")) errors.push("shift stripe tools");
  if (!accepts(shiftDusk, "shield") || shiftDusk.hintKey !== "germDoDusk") errors.push("shift dusk hint");
  const shiftFirst = applyAnswer(freshShift(), shiftFlu, "shield");
  if (shiftFirst.gain !== 150 || shiftFirst.hits !== 1 || shiftFirst.combo !== 1) errors.push("shift best score");
  const shiftWash = applyAnswer(freshShift(), shiftFlu, "wash");
  if (shiftWash.gain !== 100 || shiftWash.best) errors.push("shift wash score");
  const shiftSecond = applyAnswer(shiftFirst, shiftFlu, "shield");
  if (shiftSecond.gain !== 165 || shiftSecond.score !== 315) errors.push("shift combo");
  const shiftMiss = applyAnswer(shiftSecond, shiftFlu, "clean");
  if (shiftMiss.ok || shiftMiss.combo !== 0 || shiftMiss.wrong !== 1 || shiftMiss.score !== 315) errors.push("shift miss");
  const shiftOpen = applyBreach(freshShift());
  if (shiftOpen.shields !== 4) errors.push("shift shield");
  if (shiftStars({ hits: 7, wrong: 0, shields: 5 }) !== 0) errors.push("shift star 0");
  if (shiftStars({ hits: 8, wrong: 9, shields: 0 }) !== 1) errors.push("shift star 1");
  if (shiftStars({ hits: 14, wrong: 3, shields: 0 }) !== 2) errors.push("shift star 2");
  if (shiftStars({ hits: 14, wrong: 4, shields: 5 }) !== 1) errors.push("shift star wrong");
  if (shiftStars({ hits: 18, wrong: 1, shields: 4, shieldsMax: 5 }) !== 2) errors.push("shift star shield");
  if (shiftStars({ hits: 18, wrong: 2, shields: 5, shieldsMax: 5 }) !== 2) errors.push("shift star misses");
  if (shiftStars({ hits: 18, wrong: 1, shields: 5, shieldsMax: 5 }) !== 3) errors.push("shift star 3");
  if (scoreGain(true, 1) !== 150 || scoreGain(false, 2) !== 110) errors.push("shift gain");
  const shiftAsked = quizOrder(["dengue", "flu", "tb"], () => 0.2);
  if (shiftAsked.length !== SHIFT_QUIZ || shiftAsked.some((key) => !["dengue", "flu", "tb"].includes(key))) errors.push("shift quiz");
  for (const key of ["arcadeShiftRule", "arcadeShiftClose", "arcadeShiftHint", "arcadeShiftNeed", "arcadeShiftQuiz"]) {
    for (const code of ["zh", "en", "ja"]) {
      if (!uiText(code, key)) errors.push(`shift missing ${code} ${key}`);
    }
    const line = uiText("ja", key);
    if (!POLITE.test(line) || line.includes("ません")) errors.push(`arcade ja ${key} is not polite`);
  }
  if (missionExtension("wash") !== "") errors.push("wash extends a mission");
  if (ZONES.length !== 7) errors.push(`wash zones ${ZONES.length}`);
  const washDotCount = ZONES.reduce((sum, zone) => sum + zone.dots, 0);
  if (washDotCount !== 30) errors.push(`wash dots ${washDotCount}`);
  for (const zone of ZONES) {
    if (zone.w < 40 || zone.h < 40) errors.push(`wash zone ${zone.id} ${zone.w}x${zone.h}`);
  }
  const washGel = chooseGel(freshWash());
  if (!washGel.gelWarned || washGel.soap !== "soap" || washGel.soapFirst || washGel.step !== "pick") errors.push("wash gel");
  const washSoap = chooseSoap(freshWash());
  if (!washSoap.soapFirst || washSoap.step !== "wet") errors.push("wash soap first");
  const washAfterGel = chooseSoap(washGel);
  if (washAfterGel.soapFirst || washAfterGel.step !== "wet") errors.push("wash soap after gel");
  let washOutside = wet(washSoap);
  for (let i = 0; i < 199; i += 1) washOutside = scrubSample(washOutside, { moved: true, inZone: false });
  if (washOutside.scrubMs !== 19900 || washOutside.zoneIndex !== 0 || canRinse(washOutside)) errors.push("wash outside 199");
  const washStill = scrubSample(washOutside, { moved: false, inZone: true });
  if (washStill.scrubMs !== 19900 || washStill.zoneIndex !== 0) errors.push("wash still pointer");
  washOutside = scrubSample(washOutside, { moved: true, inZone: false });
  if (washOutside.scrubMs !== 20000 || washOutside.zoneIndex !== 0 || !canRinse(washOutside)) errors.push("wash outside 200");
  const washEmptyRinse = rinse(washOutside);
  if (washEmptyRinse.dots.some((dot) => dot.gone) || washEmptyRinse.step !== "splash") errors.push("wash outside rinse");
  let washFull = wet(chooseSoap(freshWash()));
  for (let i = 0; i < 210; i += 1) washFull = scrubSample(washFull, { moved: true, inZone: true });
  if (washFull.zoneIndex !== 7 || washFull.scrubMs !== 20000 || !canRinse(washFull)) errors.push("wash full scrub");
  washFull = dry(splash(rinse(washFull)));
  if (washFull.step !== "done" || washScore(washFull) !== 450 || washStars(washFull) !== 3) errors.push("wash soap score");
  if (leftByZone(washFull).length !== 0) errors.push("wash soap leftovers");
  let washGelRound = wet(chooseSoap(chooseGel(freshWash())));
  for (let i = 0; i < 210; i += 1) washGelRound = scrubSample(washGelRound, { moved: true, inZone: true });
  washGelRound = dry(splash(rinse(washGelRound)));
  if (washGelRound.soapFirst || washScore(washGelRound) !== 400 || washStars(washGelRound) !== 3) errors.push("wash gel score");
  function washCleared(count, extra) {
    const base = freshWash();
    let left = count;
    return {
      ...base,
      scrubMs: extra.scrubMs,
      splashed: extra.splashed,
      dots: base.dots.map((dot) => {
        if (left <= 0) return dot;
        left -= 1;
        return { ...dot, gone: true };
      }),
    };
  }
  if (washStars(washCleared(18, { scrubMs: 0, splashed: false })) !== 1) errors.push("wash star 18");
  if (washStars(washCleared(26, { scrubMs: 20000, splashed: false })) !== 2) errors.push("wash star 26 full");
  if (washStars(washCleared(26, { scrubMs: 0, splashed: false })) !== 1) errors.push("wash star 26 short");
  if (washStars(washCleared(30, { scrubMs: 20000, splashed: false })) !== 2) errors.push("wash star clean no splash");
  if (washStars(washCleared(30, { scrubMs: 20000, splashed: true })) !== 3) errors.push("wash star clean splash");
  if (washStars(washCleared(17, { scrubMs: 20000, splashed: true })) !== 0) errors.push("wash star 17");
  const washKeys = ["arcadeWashGo", "arcadeWashTitle", "arcadeWashRule", "arcadeWashClose", "arcadeWashGel", "arcadeWashScrub", "arcadeWashSplash", "arcadeWashSoap", "arcadeWashSanitizer", "arcadeWashWet", "arcadeWashRinse", "arcadeWashSplashBtn", "arcadeWashDry", "arcadeWashPalm", "arcadeWashBack", "arcadeWashGap", "arcadeWashKnuckle", "arcadeWashThumb", "arcadeWashTip", "arcadeWashWrist", "arcadeWashLeft", "arcadeWashClean", "arcadeWashPercent", "arcadeWashMarks"];
  for (const key of washKeys) {
    for (const code of ["zh", "en", "ja"]) {
      if (!uiText(code, key)) errors.push(`wash missing ${code} ${key}`);
    }
  }
  if (!String(uiText("zh", "arcadeWashMarks")).includes("腕") || !String(uiText("zh", "arcadeWashMarks")).includes("夾")) errors.push("wash marks");
  for (const key of ["arcadeWashRule", "arcadeWashClose", "arcadeWashGel", "arcadeWashScrub", "arcadeWashSplash", "arcadeWashLeft", "arcadeWashClean", "arcadeWashPercent"]) {
    const line = uiText("ja", key);
    if (!POLITE.test(line) || line.includes("ません")) errors.push(`arcade ja ${key} is not polite`);
  }
  if (typeof document !== "undefined") {
    const host = document.createElement("div");
    const game = createWash(host, { play() {}, toast() {}, reduced: true, onFinish() {} });
    game.start();
    const stage = host.querySelector(".arcade-wash");
    if (!stage || !stage.classList.contains("is-reduced")) errors.push("wash reduced stage");
    const drawn = host.querySelectorAll(".arcade-wash-dot");
    if (drawn.length !== 30) errors.push(`wash dom dots ${drawn.length}`);
    for (const dot of drawn) {
      if (dot.tagName.toLowerCase() !== "circle") errors.push("wash dot shape");
    }
    if (host.querySelector(".arcade-wash-eye")) errors.push("wash has a face");
    const boxes = host.querySelectorAll(".arcade-wash-zone");
    if (boxes.length !== 7) errors.push(`wash dom zones ${boxes.length}`);
    for (const box of boxes) {
      const width = Number(box.getAttribute("width"));
      const height = Number(box.getAttribute("height"));
      if (width < 40 || height < 40) errors.push(`wash hit ${width}x${height}`);
    }
    if (host.querySelector(".arcade-wash-ring")) errors.push("wash leftover ring at start");
    const nodes = host.querySelectorAll("svg, svg *").length;
    game.stop();
    if (nodes > 220) errors.push(`wash svg ${nodes}`);
  }
  const near = (a, b) => Math.abs(a - b) < 1e-6;
  if (rushSpeed(0, false) !== 1 || rushSpeed(80, true) !== 1) errors.push("rush speed ends");
  if (!near(rushSpeed(4, false), 1.15)) errors.push("rush speed step");
  if (!(rushSpeed(20, false) >= 2) || rushSpeed(19, false) >= 2) errors.push("rush gold speed");
  if (rushSpeed(80, false) !== 2.5) errors.push("rush speed cap");
  if (windowFor(100, 4, false) !== 250 || windowFor(100, 4, true) !== 100) errors.push("rush window floor");
  if (windowFor(1000, 2, false) !== 500) errors.push("rush window scale");
  if (playMs(0, false, false) !== 5000 || playMs(0, false, true) !== 8000) errors.push("rush play ms");
  if (playMs(0, true, true) !== 7000 || playMs(8, true, false) !== 7000) errors.push("rush reduced ms");
  if (!near(playMs(4, false, false), 5000 / 1.15)) errors.push("rush play speed");
  if (verbMs(0, true) !== 0 || verbMs(0, false) !== 800) errors.push("rush verb");
  if (!near(verbMs(4, false), 800 / 1.15)) errors.push("rush verb speed");
  if (!isBoss(11) || !isBoss(23) || isBoss(10) || isBoss(0)) errors.push("rush boss");
  if (edgeIndex(0) !== 0 || edgeIndex(4) !== 1 || edgeIndex(8) !== 2 || edgeIndex(12) !== 0) errors.push("rush edge");
  if (rushStars(3) !== 0 || rushStars(4) !== 1 || rushStars(8) !== 2 || rushStars(12) !== 3) errors.push("rush stars");
  if (rankFor(0, 1) !== 1 || rankFor(1, 2) !== 2 || rankFor(2, 1) !== 2) errors.push("rush rank");
  if (rubBurst(2000, 2.5, false) !== 5) errors.push("rush rub burst");
  if (gateOpen({ best: { water: { stars: 1 }, sneeze: { stars: 1 }, shift: { stars: 3 } } })) errors.push("rush gate shift");
  if (!gateOpen({ best: { water: { stars: 1 }, sneeze: { stars: 1 }, wash: { stars: 1 } } })) errors.push("rush gate open");
  const rushEarly = unlockedIds(1, { best: { water: { stars: 1 }, shift: { stars: 1 } } });
  if (rushEarly.includes("sleeves") || rushEarly.includes("jump") || !rushEarly.includes("pick") || !rushEarly.includes("tip")) errors.push("rush early pool");
  const rushLate = unlockedIds(5, { best: { water: { stars: 1 } } });
  if (!rushLate.includes("sleeves") || !rushLate.includes("jump") || rushLate.includes("pick")) errors.push("rush late pool");
  let rushPrev = "";
  for (let i = 0; i < 30; i += 1) {
    const rushId = nextMicro(rushPrev, i < 4 ? 0 : 6, { best: { water: { stars: 1 }, sneeze: { stars: 1 }, rx: { stars: 1 }, dots: { stars: 1 }, wash: { stars: 1 }, shift: { stars: 1 } } }, () => (i % 7) / 7);
    if (rushId === rushPrev) errors.push("rush repeat");
    if (i < 4 && (rushId === "sleeves" || rushId === "jump")) errors.push("rush early extra");
    rushPrev = rushId;
  }
  const rushCaps = tipCaps(["a", "a"], "b");
  if (rushCaps.done || rushCaps.ids.length !== 2) errors.push("rush caps");
  if (!tipCaps(["a", "b"], "c").done) errors.push("rush caps done");
  let rushScrub = { x: 0, y: 0, angle: null, reversals: [] };
  rushScrub = scrubTrack(rushScrub, 40, 0, 1000);
  rushScrub = scrubTrack(rushScrub, -40, 0, 1100);
  rushScrub = scrubTrack(rushScrub, 40, 0, 1200);
  if (rushScrub.done) errors.push("rush scrub early");
  rushScrub = scrubTrack(rushScrub, -40, 0, 1300);
  if (!rushScrub.done) errors.push("rush scrub done");
  const rushNo = CARDS.find((card) => !card.ok);
  const rushYes = CARDS.find((card) => card.ok);
  if (!judgeCard(rushNo, false) || judgeCard(rushNo, true) || !judgeCard(rushYes, true)) errors.push("rush card");
  const rushOffer = pickOffer(ROSTER.find((row) => row.key === "flu"), () => 0);
  if (rushOffer.length !== 3 || rushOffer.filter((tool) => accepts(ROSTER.find((row) => row.key === "flu"), tool.id)).length !== 1) errors.push("rush offer");
  if (CHALLENGES.some((item) => item.id === "rush")) errors.push("rush joined challenges");
  if (missionExtension("rush") !== "") errors.push("rush extends a mission");
  for (const key of RUSH_KEYS) {
    for (const code of ["zh", "en", "ja"]) {
      if (!uiText(code, key)) errors.push(`rush missing ${code} ${key}`);
    }
  }
  for (const key of RUSH_POLITE) {
    const line = uiText("ja", key);
    if (!POLITE.test(line) || line.includes("ません")) errors.push(`arcade ja ${key} is not polite`);
  }
  if (!String(uiText("zh", "arcadeRushSleeve")).includes("恙蟎") || !String(uiText("zh", "arcadeRushSleeve")).includes("長袖")) errors.push("rush sleeve copy");
  if (!String(uiText("zh", "arcadeRushJump")).includes("傷口") || !String(uiText("zh", "arcadeRushJump")).includes("泥水")) errors.push("rush jump copy");
  if (!String(uiText("zh", "arcadeRushBoss")).includes("週末")) errors.push("rush boss copy");
  const rushKey = "cdc-island-arcade-v1";
  let rushHad = false;
  let rushPrevSave = null;
  let rushStoreReady = false;
  try {
    rushPrevSave = localStorage.getItem(rushKey);
    rushHad = rushPrevSave != null;
    rushStoreReady = true;
    localStorage.setItem(rushKey, JSON.stringify({
      v: 1,
      best: { water: { score: 3, stars: 1, at: 1 } },
      plays: {},
      ext: {},
      latency: null,
      micro: { tip: 1, nope: 9, scrub: 2 },
    }));
    const rushLoaded = load();
    if (rushLoaded.micro.tip !== 1 || rushLoaded.micro.scrub !== 2 || rushLoaded.micro.nope) errors.push("rush micro clean");
    if (stampMicro("tip", 2.1) !== 2 || stampMicro("scrub", 1) !== 2) errors.push("rush stamp");
    record("rush", 4, 1);
    const rushAfter = load();
    if (rushAfter.micro.tip !== 2 || rushAfter.micro.scrub !== 2) errors.push("rush record dropped micro");
    if (!rushAfter.best.rush || rushAfter.best.rush.stars !== 1 || rushAfter.best.rush.score !== 4) errors.push("rush best");
    record("rush", 2, 0);
    const rushStay = load();
    if (rushStay.best.rush.stars !== 1 || rushStay.best.rush.score !== 4) errors.push("rush best stay");
    record("rush", 9, 2);
    const rushUp = load();
    if (rushUp.best.rush.stars !== 2 || rushUp.best.rush.score !== 9) errors.push("rush best rose");
  } catch (error) {
    errors.push(`rush storage ${error}`);
  } finally {
    if (rushStoreReady) {
      try {
        if (!rushHad) localStorage.removeItem(rushKey);
        else localStorage.setItem(rushKey, rushPrevSave);
      } catch {
        /* private mode */
      }
    }
  }
  if (typeof document !== "undefined") {
    const rushHost = document.createElement("div");
    const rushGame = createRush(rushHost, {
      play() {},
      toast() {},
      reduced: true,
      audioLive: () => false,
      book: () => ({ best: { water: { stars: 1 }, sneeze: { stars: 1 }, rx: { stars: 1 } }, micro: {} }),
      stamp() {},
      onFinish() {},
    });
    rushGame.start();
    const rushStage = rushHost.querySelector(".arcade-rush");
    if (!rushStage || !rushStage.classList.contains("is-reduced")) errors.push("rush reduced stage");
    if (rushStage?.classList.contains("is-flash")) errors.push("rush reduced flash");
    if ([...rushStage?.classList || []].some((name) => name.startsWith("is-edge"))) errors.push("rush reduced edge");
    if (rushStage?.dataset.ms !== "7000") errors.push(`rush reduced ms ${rushStage?.dataset.ms}`);
    if (rushStage?.dataset.phase !== "play") errors.push("rush reduced phase");
    const rushVerb = rushHost.querySelector(".arcade-rush-verb");
    if (!rushVerb) errors.push("rush verb missing");
    const rushNodes = rushHost.querySelectorAll("*").length;
    if (rushHost.querySelector(".arcade-rush-eye")) errors.push("rush has a face");
    rushGame.stop();
    if (rushHost.childElementCount !== 0) errors.push("rush stop leftover");
    if (rushNodes > 120) errors.push(`rush nodes ${rushNodes}`);
  }
  return errors;
}

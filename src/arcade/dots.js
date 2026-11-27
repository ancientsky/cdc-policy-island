// Original implementation for this project. Not derived from third-party source code.
// Six months of TB medicine, and a care worker who stays until the dose is swallowed:
// https://www.cdc.gov.tw/Disease/SubIndex/j5_xY8JbRq3IzXAqxbnAvQ
// The closing line restates the island's existing child sentence. The child is the care worker.

import { t } from "../i18n.js";
import {
  bloom,
  bucket,
  bulb,
  c4a6280,
  c7eaea8,
  c7ec4dc,
  c8d7348,
  c8ed15a,
  ce7f0cf,
  cloth,
  cross,
  leaf,
  leafB,
  reed,
  roundB,
  sail,
  seasonFlag,
  wood,
} from "../palette.js";

const SVG = "http://www.w3.org/2000/svg";
export const BEATS = 24;
export const CALIB_BEATS = 4;
export const HOLD_MS = 400;
export const PERFECT_MS = 80;
export const GOOD_MS = 180;
export const EASY_MS = 300;
export const LATENCY_CAP = 500;
export const LOOKAHEAD = 0.12;
export const LEAD = 0.45;

export const DOTS = {
  id: "dots",
  islandId: "tb",
  titleKey: "arcadeDotsTitle",
  ruleKey: "arcadeDotsRule",
  closeKey: "arcadeDotsClose",
  gestureKeys: ["arcadeDotsKnock", "arcadeDotsHold", "arcadeDotsSwallow"],
  gates: [14, 20, 22],
};

const LAYER_COLORS = [c8ed15a, leaf, leafB, roundB, reed, seasonFlag];
const STRIPES = [bloom, sail, wood, cross, c7eaea8, leaf, c8d7348, seasonFlag];

export function bpmAt(index, easy) {
  if (easy) return 84;
  const i = Math.max(0, Math.min(22, Number(index) || 0));
  return 84 + (112 - 84) * (i / 22);
}

export function beatTimes({ count = BEATS, easy = false } = {}) {
  const n = Math.max(1, Math.floor(count) || 1);
  const times = [0];
  for (let i = 0; i < n - 1; i += 1) times.push(times[i] + 60 / bpmAt(i, easy));
  return times;
}

export function isHoldBeat(index) {
  return index >= 0 && (index + 1) % 4 === 0;
}

export function windowMs(easy) {
  return easy ? EASY_MS : GOOD_MS;
}

export function judgeDelta(deltaMs, easy) {
  const abs = Math.abs(Number(deltaMs) || 0);
  const perfect = easy ? EASY_MS : PERFECT_MS;
  const good = windowMs(easy);
  if (abs <= perfect) return "perfect";
  if (abs <= good) return "good";
  return "miss";
}

export function judgeBeat(tap, { hold = false, easy = false } = {}) {
  if (!tap || tap.down == null || !Number.isFinite(Number(tap.down))) return { kind: "miss", perfect: false, hold: false };
  const call = judgeDelta(tap.down, easy);
  if (call === "miss") return { kind: "miss", perfect: false, hold: false };
  if (hold) {
    const up = Number(tap.up);
    if (!Number.isFinite(up) || up - Number(tap.down) < HOLD_MS) return { kind: "miss", perfect: false, hold: false };
    return { kind: "hit", perfect: call === "perfect", hold: true };
  }
  return { kind: "hit", perfect: call === "perfect", hold: false };
}

export function latencyFromTaps(deltasMs) {
  const list = [];
  for (const raw of deltasMs || []) {
    const n = Number(raw);
    if (Number.isFinite(n)) list.push(n);
  }
  if (!list.length) return 0;
  list.sort((a, b) => a - b);
  const mid = list.length % 2
    ? list[(list.length - 1) / 2]
    : (list[list.length / 2 - 1] + list[list.length / 2]) / 2;
  return Math.max(-LATENCY_CAP, Math.min(LATENCY_CAP, Math.round(mid)));
}

export function monthFor(beatIndex) {
  const i = Math.max(0, Math.floor(Number(beatIndex) || 0));
  return Math.min(5, Math.floor(i / 4));
}

export function needFor(stripes) {
  return 4 + Math.max(0, Math.floor(Number(stripes) || 0)) * 2;
}

export function freshCourse() {
  return { hits: 0, perfects: 0, holds: 0, misses: 0, streak: 0, stripes: 0, step: 0, hidden: 0, swell: 0 };
}

export function applyHit(state, { perfect = false, hold = false } = {}) {
  const next = { ...state, swell: 0, streak: 0 };
  next.hits += 1;
  if (perfect) next.perfects += 1;
  if (hold) next.holds += 1;
  next.step += 1;
  if (next.step >= needFor(next.stripes)) {
    next.hidden = Math.min(6, next.hidden + 1);
    next.step = 0;
  }
  return next;
}

export function applyMiss(state) {
  const next = { ...state, swell: 1 };
  next.misses += 1;
  next.streak += 1;
  if (next.step > 0) next.step -= 1;
  if (next.streak >= 3) {
    next.stripes += 1;
    next.streak = 0;
  }
  return next;
}

export function courseClear(state, lastHit) {
  return Boolean(lastHit) && (state?.hidden || 0) >= 6;
}

export function starsFor(result) {
  const beats = result?.beats == null ? BEATS : Math.floor(Number(result.beats) || 0);
  const hits = Math.max(0, Math.floor(Number(result?.hits) || 0));
  const stripes = Math.max(0, Math.floor(Number(result?.stripes) || 0));
  const holds = Math.max(0, Math.floor(Number(result?.holds) || 0));
  if (beats < BEATS) return 0;
  if (hits >= 22 && holds >= 6) return 3;
  if (hits >= 20 && stripes === 0) return 2;
  if (hits >= 14) return 1;
  return 0;
}

export function scoreFor(result) {
  const hits = Math.max(0, Math.floor(Number(result?.hits) || 0));
  const perfects = Math.max(0, Math.floor(Number(result?.perfects) || 0));
  const holds = Math.max(0, Math.floor(Number(result?.holds) || 0));
  const stripes = Math.max(0, Math.floor(Number(result?.stripes) || 0));
  const cleared = result?.cleared ? 200 : 0;
  return Math.max(0, hits * 100 + perfects * 25 + holds * 40 + cleared - stripes * 80);
}

export function roundPlan({ reduced = false, plays = 0, latency = null } = {}) {
  const easy = Boolean(reduced) || !(Number(plays) > 0);
  return {
    calib: !Number.isFinite(latency),
    easy,
    window: windowMs(easy),
    perfect: easy ? EASY_MS : PERFECT_MS,
    times: beatTimes({ count: BEATS, easy }),
  };
}

// The pump may wake late. The click time stays on the planned beat, so the lateness does not accumulate.
export function takeDue(times, from, localNow, lookahead = LOOKAHEAD) {
  const due = [];
  const start = Math.max(0, Math.floor(Number(from) || 0));
  const limit = Number(localNow) + lookahead;
  for (let i = start; i < times.length; i += 1) {
    if (times[i] > limit) break;
    due.push({ index: i, at: times[i] });
  }
  return due;
}

export function measureDrift(seconds = 60) {
  const gap = 60 / 84;
  const times = [0];
  while (times[times.length - 1] < seconds) times.push(times[times.length - 1] + gap);
  let seed = 17;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  let pump = 0;
  let cursor = 0;
  let maxErr = 0;
  while (pump < seconds + 0.3 && cursor < times.length) {
    const now = Math.max(0, pump + (rand() - 0.5) * 0.04);
    const due = takeDue(times, cursor, now, LOOKAHEAD);
    for (const beat of due) {
      maxErr = Math.max(maxErr, Math.abs(beat.at - times[beat.index]));
      cursor = beat.index + 1;
    }
    pump += 0.05;
  }
  const span = times.length ? times[times.length - 1] - times[0] : 0;
  return { beats: times.length, scheduled: cursor, maxErrMs: maxErr * 1000, span };
}

function el(name, attrs, parent) {
  const node = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attrs || {})) node.setAttribute(key, String(value));
  if (parent) parent.append(node);
  return node;
}

function person(kind) {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 80 120");
  svg.setAttribute("class", `arcade-dots-person arcade-dots-${kind}`);
  svg.setAttribute("aria-hidden", "true");
  const shirt = kind === "worker" ? c8d7348 : c7eaea8;
  el("circle", { cx: 40, cy: 24, r: 14, fill: cloth, stroke: wood, "stroke-width": 2 }, svg);
  el("circle", { class: "arcade-dots-eye", cx: 35, cy: 23, r: 1.4, fill: wood }, svg);
  el("circle", { class: "arcade-dots-eye", cx: 45, cy: 23, r: 1.4, fill: wood }, svg);
  el("rect", { x: 26, y: 42, width: 28, height: 36, rx: 10, fill: shirt }, svg);
  el("path", { class: "arm arm-l", d: "M28 50 H12", stroke: wood, "stroke-width": 5, "stroke-linecap": "round", fill: "none" }, svg);
  el("path", { class: "arm arm-r", d: "M52 50 H68", stroke: wood, "stroke-width": 5, "stroke-linecap": "round", fill: "none" }, svg);
  el("path", { d: "M34 78 V108 M46 78 V108", stroke: wood, "stroke-width": 5, "stroke-linecap": "round", fill: "none" }, svg);
  return svg;
}

export function createDots(host, hooks) {
  const reduced = Boolean(hooks.reduced);
  let alive = false;
  let paused = false;
  let ended = false;
  let fired = false;
  let pressing = false;
  let pressAt = 0;
  let beatPress = -1;
  let holdPerfect = false;
  let origin = 0;
  let pausedAt = 0;
  let endAt = 0;
  let openUntil = -1;
  let cursor = 0;
  let armed = 0;
  let shown = 0;
  let resolved = 0;
  let phase = "play";
  let latency = 0;
  let easyRound = true;
  let liveAudio = false;
  let lastBeatHit = false;
  let raf = 0;
  let times = [];
  let status = [];
  let deltas = [];
  let course = freshCourse();
  let resultCache = null;
  let scheduled = [];
  let root = null;
  let door = null;
  let note = null;
  let cast = null;
  let cup = null;
  let germ = null;
  let done = null;
  let monthNodes = [];

  function now() {
    if (liveAudio && hooks.now) return hooks.now();
    return performance.now() / 1000;
  }

  function localNow() {
    return now() - origin;
  }

  function tapLocal(audioTime) {
    const shift = phase === "play" ? latency / 1000 : 0;
    return audioTime - origin - shift;
  }

  function easyNow() {
    return phase === "calib" || easyRound;
  }

  function pose(name) {
    if (cast) cast.dataset.pose = name || "";
  }

  function paintGerm() {
    if (!germ) return;
    const need = needFor(course.stripes);
    germ.replaceChildren();
    el("rect", { x: 4, y: 4, width: 84, height: 152, rx: 30, fill: ce7f0cf, stroke: c7ec4dc, "stroke-width": 4 }, germ);
    for (let layer = 5; layer >= 0; layer -= 1) {
      if (layer < course.hidden) continue;
      const current = layer === course.hidden;
      const frac = current && need > 0 ? course.step / need : 0;
      const swell = current && course.swell ? 3 : 0;
      const inset = 8 + layer * 5 + frac * 4 - swell;
      el("rect", {
        class: "arcade-dots-layer",
        x: inset,
        y: 14 + inset * 0.4,
        width: Math.max(8, 92 - inset * 2),
        height: Math.max(12, 136 - inset * 1.4),
        rx: 24,
        fill: LAYER_COLORS[layer],
        stroke: leaf,
        "stroke-width": 2,
      }, germ);
    }
    for (let s = 0; s < course.stripes; s += 1) {
      el("ellipse", {
        class: "arcade-dots-stripe",
        cx: 46,
        cy: 40 + s * 14,
        rx: 16,
        ry: 3.5,
        fill: "none",
        stroke: STRIPES[s % STRIPES.length],
        "stroke-width": 3,
      }, germ);
    }
  }

  function syncMonth() {
    const index = phase === "play" ? monthFor(shown > 0 ? shown - 1 : 0) : 0;
    monthNodes.forEach((node, i) => {
      node.classList.toggle("is-now", i === index);
    });
  }

  function syncCup() {
    if (!cup) return;
    let show = false;
    if (phase === "play") {
      for (let i = 0; i < shown; i += 1) {
        if (!isHoldBeat(i)) continue;
        if (status[i] === "open" || status[i] === "holding") show = true;
      }
    }
    cup.hidden = !show;
  }

  function syncHud() {
    if (!root) return;
    root.dataset.phase = phase;
    root.dataset.hits = String(course.hits);
    root.dataset.stripes = String(course.stripes);
    root.dataset.hidden = String(course.hidden);
    syncMonth();
    syncCup();
  }

  function begin(next) {
    phase = next;
    const count = phase === "calib" ? CALIB_BEATS : BEATS;
    times = beatTimes({ count, easy: phase === "calib" || easyRound });
    status = times.map(() => "wait");
    cursor = 0;
    armed = 0;
    shown = 0;
    resolved = 0;
    deltas = [];
    openUntil = -1;
    origin = now() + LEAD;
    for (const node of scheduled) node.stop?.();
    scheduled = [];
    if (phase === "play") {
      course = freshCourse();
      lastBeatHit = false;
      if (done) done.hidden = true;
      root?.classList.remove("is-five");
      pose("");
    }
    if (note) note.textContent = phase === "calib" ? t("arcadeDotsCalib") : t("arcadeDotsSlogan");
    paintGerm();
    syncHud();
  }

  function settle(index, kind, perfect, hold) {
    if (status[index] !== "open" && status[index] !== "holding") return;
    status[index] = kind;
    while (resolved < status.length && (status[resolved] === "hit" || status[resolved] === "miss")) resolved += 1;
    if (phase === "calib") {
      syncHud();
      return;
    }
    const stripesBefore = course.stripes;
    if (kind === "hit") {
      course = applyHit(course, { perfect, hold });
      lastBeatHit = index === times.length - 1;
      pose(hold ? "hold" : "give");
      const ding = liveAudio ? hooks.schedule?.(now(), "ding") : null;
      if (ding) scheduled.push(ding);
    } else {
      course = applyMiss(course);
      if (index === times.length - 1) lastBeatHit = false;
      pose("");
      if (course.stripes > stripesBefore) hooks.toast?.("arcadeDotsStripe");
    }
    paintGerm();
    syncHud();
  }

  function findBeat(local, win) {
    for (let i = 0; i < times.length; i += 1) {
      if (status[i] !== "open") continue;
      if (Math.abs(local - times[i]) <= win) return i;
    }
    return -1;
  }

  function press(audioTime) {
    if (!alive || paused || ended || pressing) return;
    pressing = true;
    pressAt = audioTime;
    if (root) root.dataset.taps = String((Number(root.dataset.taps) || 0) + 1);
    const win = windowMs(easyNow()) / 1000;
    const local = tapLocal(audioTime);
    const idx = findBeat(local, win);
    beatPress = idx;
    if (idx < 0) return;
    const deltaMs = (local - times[idx]) * 1000;
    const call = judgeDelta(deltaMs, easyNow());
    if (call === "miss") return;
    if (phase === "calib") {
      deltas.push(deltaMs);
      settle(idx, "hit", false, false);
      return;
    }
    if (isHoldBeat(idx)) {
      status[idx] = "holding";
      holdPerfect = call === "perfect";
      syncCup();
      return;
    }
    settle(idx, "hit", call === "perfect", false);
  }

  function release(audioTime) {
    if (!pressing) return;
    pressing = false;
    const idx = beatPress;
    beatPress = -1;
    if (idx < 0 || status[idx] !== "holding") return;
    const heldMs = (audioTime - pressAt) * 1000;
    if (heldMs >= HOLD_MS) settle(idx, "hit", holdPerfect, true);
    else settle(idx, "miss", false, false);
  }

  function onPointerDown(event) {
    if (event.button != null && event.button !== 0) return;
    event.preventDefault();
    try { root.setPointerCapture?.(event.pointerId); } catch { /* already released */ }
    press(now());
  }

  function onPointerUp() {
    release(now());
  }

  function onKey(event) {
    if (event.key !== " " && event.code !== "Space") return;
    if (paused || ended || event.repeat) return;
    event.preventDefault();
    press(now());
  }

  function onKeyUp(event) {
    if (event.key !== " " && event.code !== "Space") return;
    if (paused || ended) return;
    event.preventDefault();
    release(now());
  }

  function paintDoor(local) {
    if (!door) return;
    const open = local >= 0 && local < openUntil;
    door.classList.toggle("is-open", open);
    door.dataset.lit = open ? "1" : "0";
  }

  function finish() {
    if (ended) return;
    ended = true;
    const cleared = courseClear(course, lastBeatHit);
    if (cleared) {
      pose("");
      course = { ...course, hidden: 6, swell: 0, step: 0 };
      root.classList.add("is-five");
      done.hidden = false;
      paintGerm();
    }
    syncHud();
    endAt = localNow();
    resultCache = {
      id: "dots",
      score: scoreFor({ ...course, cleared }),
      stars: starsFor({ beats: BEATS, hits: course.hits, stripes: course.stripes, holds: course.holds }),
    };
  }

  function pump() {
    if (!alive) return;
    raf = window.requestAnimationFrame(pump);
    if (paused) return;
    const local = localNow();
    if (ended) {
      if (!fired && local >= endAt + 0.6) {
        fired = true;
        hooks.onFinish?.(resultCache);
      }
      return;
    }
    const due = takeDue(times, cursor, local, LOOKAHEAD);
    for (const beat of due) {
      const node = liveAudio ? hooks.schedule?.(origin + beat.at, "knock") : null;
      if (node) scheduled.push(node);
      cursor = beat.index + 1;
    }
    const win = windowMs(easyNow()) / 1000;
    while (armed < times.length && local >= times[armed] - win) {
      if (status[armed] === "wait") status[armed] = "open";
      armed += 1;
    }
    for (let i = 0; i < armed; i += 1) {
      if (status[i] === "open" && local > times[i] + win) settle(i, "miss", false, false);
    }
    if (pressing && beatPress >= 0 && status[beatPress] === "holding" && (now() - pressAt) * 1000 >= HOLD_MS) {
      settle(beatPress, "hit", holdPerfect, true);
    }
    while (shown < times.length && local >= times[shown]) {
      openUntil = times[shown] + 0.16;
      shown += 1;
    }
    paintDoor(local);
    syncHud();
    if (phase === "calib" && resolved >= times.length && shown >= times.length) {
      latency = latencyFromTaps(deltas);
      hooks.saveLatency?.(latency);
      begin("play");
      return;
    }
    if (phase === "play" && resolved >= times.length && shown >= times.length) finish();
  }

  function mount() {
    host.replaceChildren();
    root = document.createElement("div");
    root.className = `arcade-dots${reduced ? " is-reduced" : ""}`;
    root.tabIndex = -1;
    root.setAttribute("aria-label", t("arcadeDotsRule"));
    const months = document.createElement("ol");
    months.className = "arcade-dots-months";
    monthNodes = [];
    for (let i = 0; i < 6; i += 1) {
      const item = document.createElement("li");
      item.className = "arcade-dots-month";
      item.textContent = t("arcadeDotsMonth", { n: i + 1 });
      months.append(item);
      monthNodes.push(item);
    }
    note = document.createElement("p");
    note.className = "arcade-dots-note";
    const play = document.createElement("div");
    play.className = "arcade-dots-play";
    door = document.createElement("div");
    door.className = "arcade-dots-door";
    door.style.background = wood;
    const lamp = document.createElement("i");
    lamp.className = "arcade-dots-lamp";
    lamp.style.background = bulb;
    const knock = document.createElement("b");
    knock.className = "arcade-dots-knock";
    knock.textContent = t("arcadeDotsTap");
    door.append(lamp, knock);
    cast = document.createElement("div");
    cast.className = "arcade-dots-cast";
    cup = document.createElementNS(SVG, "svg");
    cup.setAttribute("viewBox", "0 0 32 32");
    cup.setAttribute("aria-hidden", "true");
    el("path", { d: "M8 8h14v8a7 7 0 0 1-14 0z", fill: bucket, stroke: c4a6280, "stroke-width": 2 }, cup);
    el("path", { d: "M22 12h4a4 4 0 0 1 0 8h-4", fill: "none", stroke: c4a6280, "stroke-width": 2 }, cup);
    const cupWrap = document.createElement("div");
    cupWrap.className = "arcade-dots-cup";
    cupWrap.hidden = true;
    cupWrap.append(cup);
    cup = cupWrap;
    cast.append(person("worker"), cup, person("patient"));
    const jar = document.createElement("div");
    jar.className = "arcade-dots-jar";
    germ = document.createElementNS(SVG, "svg");
    germ.setAttribute("viewBox", "0 0 92 160");
    germ.setAttribute("class", "arcade-dots-germ");
    germ.setAttribute("aria-hidden", "true");
    done = document.createElement("b");
    done.className = "arcade-dots-done";
    done.hidden = true;
    done.textContent = t("arcadeDotsDone");
    jar.append(germ, done);
    play.append(door, cast, jar);
    root.append(months, note, play);
    host.append(root);
    root.addEventListener("pointerdown", onPointerDown);
    root.addEventListener("pointerup", onPointerUp);
    root.addEventListener("pointercancel", onPointerUp);
    root.focus();
  }

  function start() {
    stop();
    alive = true;
    paused = false;
    ended = false;
    fired = false;
    pressing = false;
    beatPress = -1;
    const stored = hooks.latency?.();
    latency = Number.isFinite(stored) ? stored : 0;
    const plan = roundPlan({
      reduced,
      plays: hooks.plays?.("dots") || 0,
      latency: Number.isFinite(stored) ? stored : null,
    });
    easyRound = plan.easy;
    liveAudio = Boolean(hooks.audioLive?.());
    mount();
    begin(plan.calib ? "calib" : "play");
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKeyUp);
    raf = window.requestAnimationFrame(pump);
  }

  function pause(on) {
    if (!alive || ended) return;
    if (Boolean(on) === paused) return;
    if (on) {
      paused = true;
      pausedAt = now();
      for (const node of scheduled) node.stop?.();
      scheduled = [];
      cursor = shown;
      return;
    }
    const drift = now() - pausedAt;
    origin += drift;
    if (pressing) pressAt += drift;
    paused = false;
  }

  function stop() {
    alive = false;
    ended = true;
    paused = false;
    pressing = false;
    window.cancelAnimationFrame(raf);
    window.removeEventListener("keydown", onKey);
    window.removeEventListener("keyup", onKeyUp);
    for (const node of scheduled) node.stop?.();
    scheduled = [];
    host.replaceChildren();
    root = null;
    door = null;
    note = null;
    cast = null;
    cup = null;
    germ = null;
    done = null;
    monthNodes = [];
  }

  return { start, pause, stop };
}

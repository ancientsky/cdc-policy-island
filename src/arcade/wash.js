// Original implementation for this project. Not derived from third-party source code.
// Hand-hygiene poster, 2025-02-21. The seventh step on that poster is 腕:
// https://www.cdc.gov.tw/Uploads/files/b80b453d-7f4b-4a0f-a5e0-11c20335a21f.pdf
// A 2024-05-03 bulletin writes 完 for the seventh step. This game follows the poster.
// https://www.cdc.gov.tw/Bulletin/Detail/kz91COoojAuk7DH6OEX8kg?typeid=9
// The closing line restates the enterovirus island's existing child sentence.

import { t } from "../i18n.js";
import { c7ec4dc, cffffff, cloth, k2a2630, leaf, sail, sand, wood } from "../palette.js";

const SVG = "http://www.w3.org/2000/svg";
const INK = cssColor(k2a2630);
const PAPER = cffffff;
const SKIN = cloth;
const BACK = sand;
const DOT = leaf;
const WATER = sail;
const BUBBLE = cffffff;
const BOTTLE = wood;
const GEL = c7ec4dc;

export const SCRUB_MS = 20000;
export const TICK_MS = 100;
export const ZONE_NEED = 30;
export const MOVE_PX = 10;
export const BUBBLE_MAX = 8;

export const ZONES = [
  { id: "palm", glyph: "內", placeKey: "arcadeWashPalm", dots: 5, x: 48, y: 196, w: 112, h: 88 },
  { id: "back", glyph: "外", placeKey: "arcadeWashBack", dots: 4, x: 200, y: 196, w: 112, h: 88 },
  { id: "gap", glyph: "夾", placeKey: "arcadeWashGap", dots: 5, x: 48, y: 140, w: 112, h: 48 },
  { id: "knuckle", glyph: "弓", placeKey: "arcadeWashKnuckle", dots: 4, x: 200, y: 140, w: 112, h: 48 },
  { id: "thumb", glyph: "大", placeKey: "arcadeWashThumb", dots: 4, x: 36, y: 220, w: 44, h: 72 },
  { id: "tip", glyph: "立", placeKey: "arcadeWashTip", dots: 4, x: 56, y: 84, w: 248, h: 48 },
  { id: "wrist", glyph: "腕", placeKey: "arcadeWashWrist", dots: 4, x: 64, y: 300, w: 232, h: 52 },
];

export const WASH = {
  id: "wash",
  islandId: "entero",
  titleKey: "arcadeWashTitle",
  ruleKey: "arcadeWashRule",
  closeKey: "arcadeWashClose",
  gestureKeys: ["arcadeWashSoap", "arcadeWashWet", "arcadeWashRinse", "arcadeWashSplashBtn", "arcadeWashDry"],
  gates: [18, 26, 30],
};

export function freshWash() {
  const dots = [];
  ZONES.forEach((zone, index) => {
    for (let i = 0; i < zone.dots; i += 1) dots.push({ zone: index, gone: false, wrapped: false });
  });
  return {
    step: "pick",
    soap: "",
    gelWarned: false,
    soapFirst: false,
    scrubMs: 0,
    zoneIndex: 0,
    zoneTicks: ZONES.map(() => 0),
    bubbles: ZONES.map(() => 0),
    dots,
    splashed: false,
  };
}

export function chooseGel(state) {
  if (!state || state.step !== "pick" || state.gelWarned) return state;
  return { ...state, step: "pick", gelWarned: true, soap: "soap", soapFirst: false };
}

export function chooseSoap(state) {
  if (!state || state.step !== "pick") return state;
  return { ...state, soap: "soap", soapFirst: !state.gelWarned, step: "wet" };
}

export function wet(state) {
  if (!state || state.step !== "wet") return state;
  return { ...state, step: "scrub" };
}

export function scrubSample(state, sample) {
  if (!state || state.step !== "scrub") return state;
  if (!sample || sample.moved !== true) return state;
  const scrubMs = Math.min(SCRUB_MS, state.scrubMs + TICK_MS);
  if (!sample.inZone || state.zoneIndex >= ZONES.length) {
    if (scrubMs === state.scrubMs) return state;
    return { ...state, scrubMs };
  }
  const lit = state.zoneIndex;
  const zoneTicks = state.zoneTicks.slice();
  zoneTicks[lit] = Math.min(ZONE_NEED, zoneTicks[lit] + 1);
  const bubbles = state.bubbles.slice();
  bubbles[lit] = Math.min(BUBBLE_MAX, Math.ceil(zoneTicks[lit] / (ZONE_NEED / BUBBLE_MAX)));
  let zoneIndex = state.zoneIndex;
  let dots = state.dots;
  if (zoneTicks[lit] >= ZONE_NEED) {
    zoneIndex += 1;
    dots = state.dots.map((dot) => (dot.zone === lit ? { ...dot, wrapped: true } : dot));
  }
  return { ...state, scrubMs, zoneTicks, bubbles, zoneIndex, dots };
}

export function canRinse(state) {
  return Boolean(state && state.step === "scrub" && state.scrubMs >= SCRUB_MS);
}

export function rinse(state) {
  if (!canRinse(state)) return state;
  return {
    ...state,
    step: "splash",
    bubbles: state.bubbles.map((count, index) => (index < state.zoneIndex ? 0 : count)),
    dots: state.dots.map((dot) => (dot.zone < state.zoneIndex ? { ...dot, gone: true } : dot)),
  };
}

export function splash(state) {
  if (!state || state.step !== "splash") return state;
  return { ...state, splashed: true, step: "dry" };
}

export function dry(state) {
  if (!state || state.step !== "dry") return state;
  return { ...state, step: "done" };
}

export function scoreFor(state) {
  const cleared = (state?.dots || []).filter((dot) => dot.gone).length;
  return cleared * 10 + ((state?.scrubMs || 0) >= SCRUB_MS ? 100 : 0) + (state?.soapFirst ? 50 : 0);
}

export function starsFor(state) {
  const dots = state?.dots || [];
  const total = dots.length || ZONES.reduce((sum, zone) => sum + zone.dots, 0);
  const ratio = dots.filter((dot) => dot.gone).length / total;
  const full = (state?.scrubMs || 0) >= SCRUB_MS;
  if (ratio >= 1 && full && state?.splashed) return 3;
  if (ratio >= 0.85 && full) return 2;
  if (ratio >= 0.6) return 1;
  return 0;
}

export function leftByZone(state) {
  return ZONES.map((zone, index) => ({
    id: zone.id,
    placeKey: zone.placeKey,
    n: (state?.dots || []).filter((dot) => dot.zone === index && !dot.gone).length,
  })).filter((row) => row.n > 0);
}

function cssColor(value) {
  if (typeof value === "number") return `#${value.toString(16).padStart(6, "0")}`;
  return value;
}

function el(name, attrs, parent) {
  const node = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value != null && value !== "") node.setAttribute(key, String(value));
  }
  if (parent) parent.append(node);
  return node;
}

function detailFor(state) {
  const total = state.dots.length || 1;
  const cleared = state.dots.filter((dot) => dot.gone).length;
  const percent = t("arcadeWashPercent", { n: Math.round((cleared / total) * 100) });
  const left = leftByZone(state);
  const extra = left.length
    ? left.map((row) => t("arcadeWashLeft", { place: t(row.placeKey), n: row.n })).join(" ")
    : t("arcadeWashClean");
  return `${percent} ${extra}`;
}

function hand(parent, x, fill, back) {
  el("rect", { x: x + 28, y: 292, width: 64, height: 56, rx: 18, fill, stroke: INK, "stroke-width": 2 }, parent);
  el("ellipse", { cx: x + 60, cy: 236, rx: 46, ry: 54, fill, stroke: INK, "stroke-width": 2 }, parent);
  for (let i = 0; i < 4; i += 1) {
    el("rect", {
      x: x + 22 + i * 22,
      y: 96,
      width: 18,
      height: 92,
      rx: 9,
      fill,
      stroke: INK,
      "stroke-width": 2,
    }, parent);
  }
  el("ellipse", { cx: x + 26, cy: 248, rx: 14, ry: 26, fill, stroke: INK, "stroke-width": 2 }, parent);
  if (!back) return;
  for (let i = 0; i < 4; i += 1) {
    el("rect", { x: x + 24 + i * 22, y: 152, width: 14, height: 8, rx: 3, fill: BOTTLE }, parent);
  }
}

export function createWash(host, hooks) {
  const reduced = Boolean(hooks?.reduced);
  let root = null;
  let svg = null;
  let state = freshWash();
  let alive = false;
  let ended = false;
  let held = false;
  let spaceTimer = 0;
  let tracking = false;
  let towelDrag = null;
  let acc = 0;
  let windowAt = 0;
  let lastX = 0;
  let lastY = 0;
  let ringsReady = false;
  let dotNodes = [];
  let bubbleNodes = [];
  let zoneNodes = [];
  const ui = {};

  function clearHold() {
    if (spaceTimer) window.clearInterval(spaceTimer);
    spaceTimer = 0;
  }

  function playPop(zoneIndex) {
    hooks?.play?.("wash", zoneIndex);
  }

  function commit(next, toastKey) {
    if (!alive || next === state) return;
    const prevZone = state.zoneIndex;
    state = next;
    if (state.zoneIndex > prevZone) playPop(state.zoneIndex);
    if (toastKey) hooks?.toast?.(toastKey);
    else if (state.step === "splash") hooks?.toast?.("arcadeWashSplash");
    else hooks?.toast?.("");
    paint();
    if (state.step === "done") finish();
  }

  function finish() {
    if (ended) return;
    ended = true;
    clearHold();
    hooks?.onFinish?.({
      id: WASH.id,
      score: scoreFor(state),
      stars: starsFor(state),
      detail: detailFor(state),
    });
  }

  function tryRinse() {
    if (!canRinse(state)) {
      hooks?.toast?.("arcadeWashScrub");
      return;
    }
    commit(rinse(state));
  }

  function onEnter() {
    if (state.step === "pick") commit(chooseSoap(state));
    else if (state.step === "wet") commit(wet(state));
    else if (state.step === "scrub") tryRinse();
    else if (state.step === "splash") commit(splash(state));
    else if (state.step === "dry") commit(dry(state));
  }

  function scrubKey() {
    if (!alive || held || state.step !== "scrub") {
      clearHold();
      return;
    }
    const prev = state.zoneIndex;
    const next = scrubSample(state, { moved: true, inZone: true });
    if (next === state) return;
    state = next;
    if (state.zoneIndex > prev) playPop(state.zoneIndex);
    paint();
  }

  function onKey(event) {
    if (!alive || held || event.key === "Escape") return;
    if (event.key === " " || event.code === "Space") {
      if (state.step !== "scrub") return;
      event.preventDefault();
      if (event.repeat || spaceTimer) return;
      scrubKey();
      spaceTimer = window.setInterval(scrubKey, TICK_MS);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      onEnter();
      return;
    }
    if (event.key === "1") {
      event.preventDefault();
      commit(chooseSoap(state));
      return;
    }
    if (event.key === "2") {
      event.preventDefault();
      commit(chooseGel(state), "arcadeWashGel");
    }
  }

  function onKeyUp(event) {
    if (event.key === " " || event.code === "Space") clearHold();
  }

  function inLitZone(event) {
    const zone = svg?.querySelector(".arcade-wash-zone.is-lit");
    if (!zone) return false;
    const rect = zone.getBoundingClientRect();
    return event.clientX >= rect.left && event.clientX <= rect.right
      && event.clientY >= rect.top && event.clientY <= rect.bottom;
  }

  function samplePointer(event) {
    const moved = acc >= MOVE_PX;
    const prev = state.zoneIndex;
    const next = scrubSample(state, { moved, inZone: inLitZone(event) });
    acc = 0;
    windowAt = performance.now();
    if (next === state) return;
    state = next;
    if (state.zoneIndex > prev) playPop(state.zoneIndex);
    paint();
  }

  function onPointerDown(event) {
    if (!alive || held) return;
    if (event.target.closest?.("[data-wash]")) return;
    if (state.step === "dry" && event.target.closest?.(".arcade-wash-towel")) {
      towelDrag = { x: event.clientX, y: event.clientY, dist: 0 };
      return;
    }
    if (event.target.closest?.(".arcade-wash-tap")) {
      onEnter();
      return;
    }
    if (state.step !== "scrub") return;
    tracking = true;
    acc = 0;
    windowAt = performance.now();
    lastX = event.clientX;
    lastY = event.clientY;
    if (root?.setPointerCapture) root.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  function onPointerMove(event) {
    if (towelDrag && state.step === "dry") {
      towelDrag.dist += Math.hypot(event.clientX - towelDrag.x, event.clientY - towelDrag.y);
      towelDrag.x = event.clientX;
      towelDrag.y = event.clientY;
      if (towelDrag.dist >= 40) {
        towelDrag = null;
        commit(dry(state));
      }
      return;
    }
    if (!tracking || state.step !== "scrub") return;
    acc += Math.hypot(event.clientX - lastX, event.clientY - lastY);
    lastX = event.clientX;
    lastY = event.clientY;
    if (performance.now() - windowAt >= TICK_MS) samplePointer(event);
  }

  function onPointerUp() {
    tracking = false;
    towelDrag = null;
    acc = 0;
  }

  function onClick(event) {
    const button = event.target.closest?.("[data-wash]");
    if (!button || !alive || held) return;
    const action = button.dataset.wash;
    if (action === "soap") commit(chooseSoap(state));
    else if (action === "gel") commit(chooseGel(state), "arcadeWashGel");
    else if (action === "wet") commit(wet(state));
    else if (action === "rinse") tryRinse();
    else if (action === "splash") commit(splash(state));
    else if (action === "dry") commit(dry(state));
  }

  function button(action, key) {
    const node = document.createElement("button");
    node.type = "button";
    node.className = "btn";
    node.dataset.wash = action;
    node.textContent = t(key);
    return node;
  }

  function dotSpots(zone) {
    const spots = [];
    const cols = Math.min(zone.dots, 3);
    const rows = Math.ceil(zone.dots / cols);
    for (let i = 0; i < zone.dots; i += 1) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      spots.push({
        x: zone.x + ((col + 1) / (cols + 1)) * zone.w,
        y: zone.y + ((row + 1) / (rows + 1)) * zone.h,
      });
    }
    return spots;
  }

  function build() {
    root = document.createElement("div");
    root.className = reduced ? "arcade-wash is-reduced" : "arcade-wash";
    root.tabIndex = 0;
    root.setAttribute("aria-label", t("arcadeWashTitle"));
    svg = el("svg", { viewBox: "0 0 360 480", "aria-hidden": "true" }, root);
    const hands = el("g", { class: "arcade-wash-hands" }, svg);
    el("rect", {
      class: "arcade-wash-span",
      x: 36,
      y: 72,
      width: 288,
      height: 280,
      fill: "none",
      "pointer-events": "none",
    }, hands);
    hand(hands, 28, SKIN, false);
    hand(hands, 176, BACK, true);
    const glass = el("g", { class: "arcade-wash-glass" }, svg);
    el("path", { d: "M166 8 H194 L188 28 H172 Z", fill: "none", stroke: INK, "stroke-width": 2 }, glass);
    el("path", { d: "M172 30 H188 L194 50 H166 Z", fill: PAPER, stroke: INK, "stroke-width": 2 }, glass);
    el("rect", { class: "arcade-wash-sand", x: 170, y: 32, width: 20, height: 16, fill: sand }, glass);
    el("circle", { class: "arcade-wash-tap", cx: 248, cy: 34, r: 22, fill: WATER, stroke: INK, "stroke-width": 2 }, svg);
    el("rect", { class: "arcade-wash-tap", x: 240, y: 8, width: 16, height: 14, rx: 3, fill: BOTTLE }, svg);
    const soap = el("g", { class: "arcade-wash-soap" }, svg);
    el("rect", { x: 8, y: 20, width: 36, height: 44, rx: 8, fill: BOTTLE, stroke: INK, "stroke-width": 2 }, soap);
    el("rect", { x: 16, y: 10, width: 20, height: 12, rx: 3, fill: sand }, soap);
    const gel = el("g", { class: "arcade-wash-gel" }, svg);
    el("rect", { x: 316, y: 20, width: 36, height: 44, rx: 8, fill: GEL, stroke: INK, "stroke-width": 2 }, gel);
    el("rect", { x: 324, y: 10, width: 20, height: 12, rx: 3, fill: PAPER }, gel);
    el("rect", { class: "arcade-wash-towel", x: 40, y: 308, width: 88, height: 40, rx: 8, fill: PAPER, stroke: INK, "stroke-width": 2 }, svg);
    zoneNodes = ZONES.map((zone, index) => {
      const node = el("rect", {
        class: "arcade-wash-zone",
        "data-zone": zone.id,
        x: zone.x,
        y: zone.y,
        width: zone.w,
        height: zone.h,
        rx: 8,
      }, svg);
      el("text", {
        class: "arcade-wash-mark",
        x: zone.x + zone.w / 2,
        y: zone.y + 18,
        "text-anchor": "middle",
        "pointer-events": "none",
      }, svg).textContent = zone.glyph;
      node.dataset.index = String(index);
      return node;
    });
    dotNodes = [];
    ZONES.forEach((zone, zoneIndex) => {
      dotSpots(zone).forEach((spot) => {
        dotNodes.push(el("circle", {
          class: "arcade-wash-dot",
          "data-zone": zone.id,
          cx: spot.x,
          cy: spot.y,
          r: 6,
          fill: DOT,
          "pointer-events": "none",
        }, svg));
        dotNodes[dotNodes.length - 1].dataset.zoneIndex = String(zoneIndex);
      });
    });
    bubbleNodes = ZONES.map((zone) => {
      const cx = zone.x + zone.w / 2;
      const cy = zone.y + zone.h / 2;
      return Array.from({ length: BUBBLE_MAX }, (_, index) => {
        const angle = (index / BUBBLE_MAX) * Math.PI * 2;
        return el("circle", {
          class: "arcade-wash-bubble",
          cx: cx + Math.cos(angle) * zone.w * 0.28,
          cy: cy + Math.sin(angle) * zone.h * 0.28,
          r: 5 + (index % 3),
          fill: BUBBLE,
          stroke: WATER,
          "stroke-width": 1,
          "pointer-events": "none",
        }, svg);
      });
    });
    const hud = document.createElement("div");
    hud.className = "arcade-wash-hud";
    ui.time = document.createElement("span");
    ui.time.className = "arcade-wash-time";
    ui.glyph = document.createElement("span");
    ui.glyph.className = "arcade-wash-glyph";
    hud.append(ui.time, ui.glyph);
    const actions = document.createElement("div");
    actions.className = "arcade-wash-actions";
    ui.soap = button("soap", "arcadeWashSoap");
    ui.gel = button("gel", "arcadeWashSanitizer");
    ui.wet = button("wet", "arcadeWashWet");
    ui.rinse = button("rinse", "arcadeWashRinse");
    ui.splash = button("splash", "arcadeWashSplashBtn");
    ui.dry = button("dry", "arcadeWashDry");
    actions.append(ui.soap, ui.gel, ui.wet, ui.rinse, ui.splash, ui.dry);
    root.append(hud, actions);
    root.addEventListener("keydown", onKey);
    root.addEventListener("keyup", onKeyUp);
    root.addEventListener("pointerdown", onPointerDown);
    root.addEventListener("pointermove", onPointerMove);
    root.addEventListener("pointerup", onPointerUp);
    root.addEventListener("pointercancel", onPointerUp);
    root.addEventListener("click", onClick);
    host.append(root);
  }

  function ensureRings() {
    if (ringsReady || !svg) return;
    ringsReady = true;
    dotNodes.forEach((dot) => {
      el("circle", {
        class: "arcade-wash-ring",
        cx: dot.getAttribute("cx"),
        cy: dot.getAttribute("cy"),
        r: 9,
        fill: "none",
        stroke: INK,
        "stroke-width": 2,
        "pointer-events": "none",
      }, svg);
    });
  }

  function paint() {
    if (!root) return;
    root.dataset.step = state.step;
    ui.soap.hidden = state.step !== "pick";
    ui.gel.hidden = state.step !== "pick" || state.gelWarned;
    ui.wet.hidden = state.step !== "wet";
    ui.rinse.hidden = state.step !== "scrub";
    ui.rinse.disabled = !canRinse(state);
    ui.splash.hidden = state.step !== "splash";
    ui.dry.hidden = state.step !== "dry";
    const showTime = state.step === "scrub" || state.step === "splash" || state.step === "dry" || state.step === "done";
    ui.time.textContent = showTime
      ? t("arcadeSeconds", { n: Math.max(0, Math.ceil((SCRUB_MS - state.scrubMs) / 1000)) })
      : "";
    if (state.step === "scrub" && state.zoneIndex < ZONES.length) {
      const zone = ZONES[state.zoneIndex];
      ui.glyph.textContent = zone.glyph;
      ui.glyph.setAttribute("aria-label", t(zone.placeKey));
    } else {
      ui.glyph.textContent = "";
      ui.glyph.removeAttribute("aria-label");
    }
    zoneNodes.forEach((node, index) => {
      const lit = state.step === "scrub" && index === state.zoneIndex;
      node.classList.toggle("is-lit", lit);
      node.setAttribute("pointer-events", lit ? "all" : "none");
    });
    const soapNode = svg.querySelector(".arcade-wash-soap");
    const gelNode = svg.querySelector(".arcade-wash-gel");
    if (soapNode) soapNode.setAttribute("opacity", state.soap === "soap" ? "1" : "0.45");
    if (gelNode) gelNode.setAttribute("opacity", state.gelWarned ? "0.3" : "1");
    const sandNode = svg.querySelector(".arcade-wash-sand");
    if (sandNode) {
      const height = 16 * (1 - state.scrubMs / SCRUB_MS);
      sandNode.setAttribute("height", String(Math.max(0, height)));
      sandNode.setAttribute("y", String(32 + (16 - height)));
    }
    state.dots.forEach((dot, index) => {
      const node = dotNodes[index];
      if (!node) return;
      node.setAttribute("display", dot.gone ? "none" : "");
      node.classList.toggle("is-wrap", Boolean(dot.wrapped) && !dot.gone);
    });
    bubbleNodes.forEach((group, zone) => {
      group.forEach((node, index) => node.classList.toggle("is-on", index < state.bubbles[zone]));
    });
    if (state.step === "splash" || state.step === "dry" || state.step === "done") {
      ensureRings();
      const rings = svg.querySelectorAll(".arcade-wash-ring");
      state.dots.forEach((dot, index) => {
        const ring = rings[index];
        if (ring) ring.setAttribute("display", dot.gone ? "none" : "");
      });
    }
  }

  function start() {
    stop();
    alive = true;
    ended = false;
    held = false;
    ringsReady = false;
    state = freshWash();
    build();
    paint();
    root.focus();
  }

  function pause(on) {
    held = Boolean(on);
    if (held) clearHold();
  }

  function stop() {
    alive = false;
    ended = true;
    clearHold();
    tracking = false;
    towelDrag = null;
    host.replaceChildren();
    root = null;
    svg = null;
    dotNodes = [];
    bubbleNodes = [];
    zoneNodes = [];
    ringsReady = false;
  }

  return { start, pause, stop };
}

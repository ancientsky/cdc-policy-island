// Original implementation for this project. Not derived from third-party source code.
// Short rounds of actions the other challenges already teach.
// The sleeve line and the mud line restate the grass-mite egg and the muddy-water egg.

import { t } from "../i18n.js";
import { EASY_MS, judgeBeat } from "./dots.js";
import { CARDS, SWIPE_PX, judgeCard, swipeCall } from "./rx.js";
import { accepts, pickOffer, rowByKey } from "./shift.js";
import { resolveTap, windMs } from "./sneeze.js";
import { MOVE_PX, TICK_MS, ZONE_NEED, freshWash, scrubSample, wet, chooseSoap } from "./wash.js";
import { scrubTrack, tipCaps } from "./water.js";

export const HEARTS = 4;
export const VERB_MS = 800;
export const STAGE_MS = 5000;
export const BOSS_MS = 8000;
export const REDUCED_MS = 7000;
export const WINDOW_FLOOR = 250;
export const BOSS_STEPS = ["tip", "scrub", "sleeves"];
export const MICRO_IDS = ["tip", "scrub", "block", "home", "rub", "call", "knock", "pick", "sleeves", "jump"];

const PARENT = {
  tip: "water",
  scrub: "water",
  block: "sneeze",
  home: "sneeze",
  rub: "wash",
  call: "rx",
  knock: "dots",
  pick: "shift",
};

const VERB = {
  tip: "arcadeRushVerbTip",
  scrub: "arcadeRushVerbScrub",
  block: "arcadeRushVerbBlock",
  home: "arcadeRushVerbHome",
  rub: "arcadeRushVerbRub",
  call: "arcadeRushVerbCall",
  knock: "arcadeRushVerbKnock",
  pick: "arcadeRushVerbPick",
  sleeves: "arcadeRushVerbSleeves",
  jump: "arcadeRushVerbJump",
};

const ROLES = ["roleKid", "roleElder", "roleNurse"];

export const RUSH = {
  id: "rush",
  titleKey: "arcadeRushTitle",
  ruleKey: "arcadeRushRule",
  closeKey: "arcadeRushClose",
  gestureKeys: MICRO_IDS.map((id) => VERB[id]),
};

export const RUSH_KEYS = [
  "arcadeRushGo",
  "arcadeRushTitle",
  "arcadeRushRule",
  "arcadeRushClose",
  "arcadeRushDetail",
  "arcadeRushBoss",
  "arcadeRushSleeve",
  "arcadeRushJump",
  "arcadeRushFever",
  "arcadeRushMud",
  ...MICRO_IDS.map((id) => VERB[id]),
];

export const RUSH_POLITE = [
  "arcadeRushRule",
  "arcadeRushClose",
  "arcadeRushDetail",
  "arcadeRushSleeve",
  "arcadeRushJump",
  "arcadeRushFever",
];

export function speedFor(stageIndex0, reduced) {
  if (reduced) return 1;
  const step = Math.floor(Math.max(0, Number(stageIndex0) || 0) / 4);
  return Math.min(2.5, 1.15 ** step);
}

export function playMs(stageIndex0, reduced, boss) {
  if (reduced) return REDUCED_MS;
  const base = boss ? BOSS_MS : STAGE_MS;
  return base / speedFor(stageIndex0, false);
}

export function verbMs(stageIndex0, reduced) {
  if (reduced) return 0;
  return VERB_MS / speedFor(stageIndex0, false);
}

export function windowFor(ms, speed, reduced) {
  const n = Math.max(0, Number(ms) || 0);
  if (reduced) return n;
  const rate = Math.max(0.01, Number(speed) || 1);
  return Math.max(WINDOW_FLOOR, n / rate);
}

export function isBoss(stageIndex0) {
  const n = Math.floor(Number(stageIndex0) || 0) + 1;
  return n >= 12 && n % 12 === 0;
}

export function starsFor(stages) {
  const n = Math.max(0, Math.floor(Number(stages) || 0));
  if (n >= 12) return 3;
  if (n >= 8) return 2;
  if (n >= 4) return 1;
  return 0;
}

export function rankFor(prev, speed) {
  const was = prev === 2 ? 2 : prev === 1 ? 1 : 0;
  const got = Number(speed) >= 2 ? 2 : 1;
  return Math.max(was, got);
}

export function edgeIndex(stageIndex0) {
  return Math.floor(Math.max(0, Number(stageIndex0) || 0) / 4) % 3;
}

export function gateOpen(book) {
  const best = book?.best || {};
  const ids = ["water", "sneeze", "rx", "dots", "wash"];
  let count = 0;
  for (const id of ids) if ((best[id]?.stars || 0) >= 1) count += 1;
  return count >= 3;
}

export function unlockedIds(stageIndex0, book) {
  const best = book?.best || {};
  const starred = (id) => (best[id]?.stars || 0) >= 1;
  const early = (Number(stageIndex0) || 0) < 4;
  const ids = [];
  for (const id of MICRO_IDS) {
    if (id === "sleeves" || id === "jump") {
      if (!early) ids.push(id);
      continue;
    }
    if (id === "pick") {
      if (starred("shift")) ids.push(id);
      continue;
    }
    if (starred(PARENT[id])) ids.push(id);
  }
  return ids;
}

export function nextMicro(prevId, stageIndex0, book, rand = Math.random) {
  const open = unlockedIds(stageIndex0, book);
  let pool = open.filter((id) => id !== prevId);
  if (!pool.length) pool = open.slice();
  if (!pool.length) return "tip";
  const roll = Math.min(0.999999, Math.max(0, Number(rand()) || 0));
  return pool[Math.min(pool.length - 1, Math.floor(roll * pool.length))];
}

export function rubBurst(duration, speed, reduced) {
  const interval = windowFor(TICK_MS, speed, reduced);
  const room = Math.max(1, Math.floor(duration / interval) - 1);
  return Math.max(1, Math.ceil(ZONE_NEED / room));
}

function button(className, text) {
  const node = document.createElement("button");
  node.type = "button";
  node.className = `btn ${className}`;
  node.textContent = text;
  return node;
}

export function createRush(host, hooks) {
  let alive = false;
  let held = false;
  let ended = false;
  let resolving = false;
  let raf = 0;
  let root = null;
  let playNode = null;
  let verbNode = null;
  let heartsNode = null;
  let countNode = null;
  let bossNode = null;
  let albumNode = null;
  let stageIndex = 0;
  let cleared = 0;
  let hearts = HEARTS;
  let lastId = "";
  let currentId = "";
  let bossStep = 0;
  let speed = 1;
  let phase = "verb";
  let verbUntil = 0;
  let stageEnd = 0;
  let heldAt = 0;
  let micro = null;

  function reduced() {
    return Boolean(hooks.reduced);
  }

  function book() {
    return hooks.book?.() || { best: {}, micro: {} };
  }

  function play(name) {
    hooks.play?.(name);
  }

  function paintHearts() {
    if (!heartsNode) return;
    heartsNode.textContent = t("arcadeHearts", { n: hearts });
  }

  function paintCount() {
    if (countNode) countNode.textContent = String(cleared);
  }

  function paintAlbum() {
    if (!albumNode) return;
    const ranks = book().micro || {};
    albumNode.replaceChildren();
    for (const id of MICRO_IDS) {
      const cell = document.createElement("span");
      const rank = ranks[id] === 2 ? "is-gold" : ranks[id] === 1 ? "is-lit" : "";
      cell.className = `arcade-album-cell ${rank}`.trim();
      cell.textContent = t(VERB[id]);
      cell.setAttribute("role", "listitem");
      albumNode.append(cell);
    }
  }

  function paintEdge() {
    if (!root) return;
    root.classList.remove("is-edge-0", "is-edge-1", "is-edge-2");
    if (reduced()) return;
    root.classList.add(`is-edge-${edgeIndex(stageIndex)}`);
  }

  function bed() {
    if (!hooks.audioLive?.() || !hooks.schedule || !hooks.now) return;
    const step = Math.max(0.25, 0.48 / Math.max(0.01, speed));
    const span = Math.max(0, stageEnd - performance.now()) / 1000;
    const t0 = hooks.now();
    for (let at = step; at < span; at += step) hooks.schedule(t0 + at, "tick");
  }

  function clearPlay() {
    micro = null;
    playNode?.replaceChildren();
  }

  function succeed() {
    if (!alive || ended || resolving) return;
    resolving = true;
    micro = null;
    hooks.stamp?.(currentId, speed);
    play("good");
    paintAlbum();
    if (isBoss(stageIndex) && bossStep < BOSS_STEPS.length - 1) {
      bossStep += 1;
      beginVerb(BOSS_STEPS[bossStep], true);
      resolving = false;
      return;
    }
    cleared += 1;
    stageIndex += 1;
    beginStage();
    resolving = false;
  }

  function fail() {
    if (!alive || ended || resolving) return;
    resolving = true;
    micro = null;
    hearts -= 1;
    play("miss");
    paintHearts();
    if (hearts <= 0) {
      finish();
      resolving = false;
      return;
    }
    stageIndex += 1;
    beginStage();
    resolving = false;
  }

  function finish() {
    if (ended) return;
    ended = true;
    alive = false;
    window.cancelAnimationFrame(raf);
    const ranks = book().micro || {};
    hooks.onFinish?.({
      id: "rush",
      score: cleared,
      stars: starsFor(cleared),
      detail: t("arcadeRushDetail", { n: cleared }),
      album: MICRO_IDS.map((id) => ({ id, rank: ranks[id] || 0, markKey: VERB[id] })),
    });
  }

  function mountTip(onOk) {
    let ids = [];
    const row = document.createElement("div");
    row.className = "arcade-rush-row";
    for (let i = 0; i < 3; i += 1) {
      const cap = button("arcade-rush-cap", t(VERB.tip));
      cap.dataset.cap = String(i);
      cap.addEventListener("click", () => {
        const next = tipCaps(ids, String(i));
        ids = next.ids;
        cap.disabled = true;
        if (next.done) onOk();
      });
      row.append(cap);
    }
    playNode.append(row);
    return {};
  }

  function mountScrub(onOk) {
    let track = { x: 0, y: 0, angle: null, reversals: [] };
    const pad = button("arcade-rush-pad", t(VERB.scrub));
    playNode.append(pad);
    const push = (x, y) => {
      track = scrubTrack(track, x, y, performance.now());
      if (track.done) onOk();
    };
    return {
      onKey(event) {
        const key = event.key;
        const dx = key === "ArrowLeft" ? -40 : key === "ArrowRight" ? 40 : 0;
        const dy = key === "ArrowUp" ? -40 : key === "ArrowDown" ? 40 : 0;
        if (!dx && !dy) return;
        event.preventDefault();
        push(track.x + dx, track.y + dy);
      },
      pointer(event, kind) {
        if (kind === "down") {
          track = { ...track, x: event.clientX, y: event.clientY, angle: null };
          return;
        }
        if (kind === "move") push(event.clientX, event.clientY);
      },
    };
  }

  function mountBlock(onOk, onBad) {
    const limit = windowFor(windMs(reduced()), speed, reduced());
    let until = performance.now() + limit;
    const person = { mode: "wind", until };
    const node = button("arcade-rush-person is-wind", t(VERB.block));
    node.addEventListener("click", () => {
      const hit = resolveTap(person, performance.now(), 0);
      if (hit.ok) onOk();
      else onBad();
    });
    playNode.append(node);
    return {
      tick(now) {
        if (now > until) onBad();
      },
      shift(drift) {
        until += drift;
        person.until = until;
      },
    };
  }

  function mountHome(onOk, onBad) {
    const fever = Math.min(2, Math.floor(Math.random() * 3));
    const row = document.createElement("div");
    row.className = "arcade-rush-row";
    for (let i = 0; i < 3; i += 1) {
      const person = { mode: i === fever ? "fever" : "idle", until: 0 };
      const node = button("arcade-rush-person", t(ROLES[i]));
      node.dataset.mode = person.mode;
      if (person.mode === "fever") {
        node.classList.add("is-fever");
        node.append(document.createTextNode(` ${t("arcadeRushFever")}`));
      }
      node.addEventListener("click", () => {
        const hit = resolveTap(person, performance.now(), 0);
        if (hit.ok && hit.kind === "fever") onOk();
        else onBad();
      });
      row.append(node);
    }
    playNode.append(row);
    return {};
  }

  function mountRub(onOk) {
    const duration = playMs(stageIndex, reduced(), false);
    const burst = rubBurst(duration, speed, reduced());
    const interval = windowFor(TICK_MS, speed, reduced());
    let state = wet(chooseSoap(freshWash()));
    state = { ...state, zoneIndex: 2 };
    let last = 0;
    let point = null;
    const line = document.createElement("p");
    line.className = "arcade-rush-line";
    line.textContent = t("arcadeWashGap");
    const gap = button("arcade-rush-gap", t(VERB.rub));
    const bubbles = document.createElement("span");
    bubbles.className = "arcade-rush-bubbles";
    playNode.append(line, gap, bubbles);
    const paint = () => {
      bubbles.textContent = "●".repeat(state.bubbles?.[2] || 0);
    };
    const stroke = (now) => {
      if (now - last < interval) return;
      last = now;
      for (let i = 0; i < burst; i += 1) state = scrubSample(state, { moved: true, inZone: true });
      paint();
      if ((state.zoneIndex || 0) > 2) onOk();
    };
    gap.addEventListener("pointerdown", (event) => {
      point = { x: event.clientX, y: event.clientY };
      gap.setPointerCapture?.(event.pointerId);
    });
    gap.addEventListener("pointermove", (event) => {
      if (!point) return;
      if (Math.hypot(event.clientX - point.x, event.clientY - point.y) < MOVE_PX) return;
      point = { x: event.clientX, y: event.clientY };
      stroke(performance.now());
    });
    return {
      onKey(event) {
        if (!event.key.startsWith("Arrow")) return;
        event.preventDefault();
        stroke(performance.now());
      },
    };
  }

  function mountCall(onOk, onBad) {
    const card = CARDS[Math.floor(Math.random() * CARDS.length)];
    const face = document.createElement("p");
    face.className = "arcade-rush-card";
    face.dataset.ok = card.ok ? "1" : "0";
    face.textContent = t(`rxCard${card.id}`);
    const row = document.createElement("div");
    row.className = "arcade-rush-row";
    const yes = button("arcade-rush-yes", t("arcadeRxRight"));
    const no = button("arcade-rush-no", t("arcadeRxLeft"));
    let drag = null;
    const answer = (dx, dt) => {
      const call = swipeCall(dx, dt);
      if (!call) return;
      if (judgeCard(card, call === "right")) onOk();
      else onBad();
    };
    yes.addEventListener("click", () => answer(SWIPE_PX + 40, 100));
    no.addEventListener("click", () => answer(-(SWIPE_PX + 40), 100));
    face.addEventListener("pointerdown", (event) => {
      drag = { x: event.clientX, t: performance.now() };
    });
    face.addEventListener("pointerup", (event) => {
      if (!drag) return;
      const dx = event.clientX - drag.x;
      const dt = performance.now() - drag.t;
      drag = null;
      answer(dx, dt);
    });
    row.append(no, yes);
    playNode.append(face, row);
    return {
      onKey(event) {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        answer(event.key === "ArrowRight" ? SWIPE_PX + 40 : -(SWIPE_PX + 40), 100);
      },
    };
  }

  function mountKnock(onOk, onBad) {
    const start = performance.now();
    const span = Math.max(1, stageEnd - start);
    const beats = [1, 2, 3, 4].map((i) => start + (span * i) / 5);
    const hit = [false, false, false, false];
    const door = button("arcade-rush-door", t(VERB.knock));
    playNode.append(door);
    const press = (stamp) => {
      const index = hit.findIndex((done) => !done);
      if (index < 0) return;
      const call = judgeBeat({ down: stamp - beats[index] }, { hold: false, easy: true });
      if (call.kind !== "hit") {
        onBad();
        return;
      }
      hit[index] = true;
      door.classList.remove("is-hot");
      if (hit.every(Boolean)) onOk();
    };
    return {
      tick(now) {
        const index = hit.findIndex((done) => !done);
        if (index < 0) return;
        door.classList.toggle("is-hot", Math.abs(now - beats[index]) <= EASY_MS);
        if (now > beats[index] + EASY_MS) onBad();
      },
      shift(drift) {
        for (let i = 0; i < beats.length; i += 1) beats[i] += drift;
      },
      onKey(event) {
        if (event.key !== " " && event.key !== "Enter") return;
        event.preventDefault();
        press(performance.now());
      },
      pointer(event, kind) {
        if (kind === "down") press(performance.now());
      },
    };
  }

  function mountPick(onOk, onBad) {
    const roster = ["dengue", "flu", "entero", "tb", "measles", "dusk", "lantern", "stripe", "border"];
    const row = rowByKey(roster[Math.floor(Math.random() * roster.length)]);
    const offer = pickOffer(row, Math.random);
    const name = document.createElement("p");
    name.className = "arcade-rush-germ";
    name.textContent = row ? t(row.nameKey) : "";
    const tools = document.createElement("div");
    tools.className = "arcade-rush-row";
    for (const tool of offer) {
      const node = button("arcade-rush-tool", t(tool.labelKey));
      if (accepts(row, tool.id)) node.dataset.ok = "1";
      node.addEventListener("click", () => {
        if (accepts(row, tool.id)) onOk();
        else onBad();
      });
      tools.append(node);
    }
    playNode.append(name, tools);
    return {};
  }

  function mountSleeves(onOk) {
    const line = document.createElement("p");
    line.className = "arcade-rush-line";
    line.textContent = t("arcadeRushSleeve");
    const arm = document.createElement("div");
    arm.className = "arcade-rush-arm";
    const sleeve = button("arcade-rush-sleeve", t(VERB.sleeves));
    let drag = null;
    let moved = false;
    sleeve.addEventListener("pointerdown", (event) => {
      drag = { x: event.clientX, y: event.clientY };
      moved = false;
      sleeve.setPointerCapture?.(event.pointerId);
    });
    sleeve.addEventListener("pointermove", (event) => {
      if (!drag) return;
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 12) moved = true;
    });
    sleeve.addEventListener("pointerup", (event) => {
      if (!drag || !moved) {
        drag = null;
        return;
      }
      drag = null;
      const hit = document.elementFromPoint?.(event.clientX, event.clientY);
      if (hit === arm || arm.contains(hit)) onOk();
    });
    sleeve.addEventListener("click", () => {
      if (moved) return;
      onOk();
    });
    playNode.append(line, arm, sleeve);
    return {};
  }

  function mountJump(onOk, onBad) {
    const line = document.createElement("p");
    line.className = "arcade-rush-line";
    line.textContent = t("arcadeRushJump");
    const row = document.createElement("div");
    row.className = "arcade-rush-row";
    const jump = button("arcade-rush-jump", t(VERB.jump));
    const mud = button("arcade-rush-mud", t("arcadeRushMud"));
    jump.addEventListener("click", () => onOk());
    mud.addEventListener("click", () => onBad());
    row.append(jump, mud);
    playNode.append(line, row);
    return {};
  }

  function beginPlay() {
    phase = "play";
    if (root) {
      root.dataset.phase = "play";
      root.classList.remove("is-flash");
    }
    clearPlay();
    const onOk = () => succeed();
    const onBad = () => fail();
    if (currentId === "tip") micro = mountTip(onOk);
    else if (currentId === "scrub") micro = mountScrub(onOk);
    else if (currentId === "block") micro = mountBlock(onOk, onBad);
    else if (currentId === "home") micro = mountHome(onOk, onBad);
    else if (currentId === "rub") micro = mountRub(onOk);
    else if (currentId === "call") micro = mountCall(onOk, onBad);
    else if (currentId === "knock") micro = mountKnock(onOk, onBad);
    else if (currentId === "pick") micro = mountPick(onOk, onBad);
    else if (currentId === "sleeves") micro = mountSleeves(onOk);
    else micro = mountJump(onOk, onBad);
    const focus = playNode.querySelector("button") || root;
    focus?.focus?.();
  }

  function beginVerb(id, boss) {
    currentId = id;
    lastId = id;
    clearPlay();
    const now = performance.now();
    const flash = verbMs(stageIndex, reduced());
    if (!boss) stageEnd = now + flash + playMs(stageIndex, reduced(), false);
    verbUntil = Math.min(stageEnd, now + flash);
    if (verbNode) verbNode.textContent = t(VERB[id]);
    if (bossNode) bossNode.textContent = boss ? t("arcadeRushBoss") : "";
    if (root) {
      root.dataset.micro = id;
      root.dataset.ms = String(Math.round(playMs(stageIndex, reduced(), boss)));
      root.dataset.hearts = String(hearts);
      const showFlash = flash > 0 && verbUntil > now;
      root.dataset.phase = showFlash ? "verb" : "play";
      root.classList.toggle("is-flash", showFlash);
      phase = showFlash ? "verb" : "play";
    }
    if (phase === "play") beginPlay();
  }

  function beginStage() {
    speed = speedFor(stageIndex, reduced());
    const boss = isBoss(stageIndex);
    paintEdge();
    paintHearts();
    paintCount();
    paintAlbum();
    if (boss) {
      bossStep = 0;
      stageEnd = performance.now() + playMs(stageIndex, reduced(), true);
      beginVerb(BOSS_STEPS[0], true);
    } else {
      const id = nextMicro(lastId, stageIndex, book(), Math.random);
      beginVerb(id, false);
    }
    bed();
  }

  function frame() {
    if (!alive) return;
    raf = window.requestAnimationFrame(frame);
    if (held || ended) return;
    const now = performance.now();
    if (phase === "verb") {
      if (now >= stageEnd) {
        fail();
        return;
      }
      if (now >= verbUntil) beginPlay();
      return;
    }
    if (now >= stageEnd) {
      fail();
      return;
    }
    micro?.tick?.(now);
  }

  function mount() {
    host.replaceChildren();
    root = document.createElement("div");
    root.className = "arcade-rush";
    root.tabIndex = 0;
    if (reduced()) root.classList.add("is-reduced");
    const hud = document.createElement("p");
    hud.className = "arcade-rush-hud";
    heartsNode = document.createElement("span");
    countNode = document.createElement("span");
    bossNode = document.createElement("span");
    bossNode.className = "arcade-rush-boss";
    hud.append(heartsNode, countNode, bossNode);
    verbNode = document.createElement("p");
    verbNode.className = "arcade-rush-verb";
    verbNode.setAttribute("aria-live", "polite");
    playNode = document.createElement("div");
    playNode.className = "arcade-rush-play";
    albumNode = document.createElement("div");
    albumNode.className = "arcade-rush-album";
    albumNode.setAttribute("role", "list");
    root.append(hud, verbNode, playNode, albumNode);
    root.addEventListener("keydown", (event) => {
      if (phase !== "play" || held || ended) return;
      micro?.onKey?.(event);
    });
    root.addEventListener("pointerdown", (event) => {
      if (phase !== "play" || held || ended) return;
      micro?.pointer?.(event, "down");
    });
    root.addEventListener("pointermove", (event) => {
      if (phase !== "play" || held || ended) return;
      micro?.pointer?.(event, "move");
    });
    host.append(root);
  }

  function start() {
    stop();
    alive = true;
    ended = false;
    held = false;
    resolving = false;
    stageIndex = 0;
    cleared = 0;
    hearts = HEARTS;
    lastId = "";
    currentId = "";
    mount();
    beginStage();
    raf = window.requestAnimationFrame(frame);
  }

  function pause(on) {
    if (!alive || ended) return;
    if (on) {
      if (held) return;
      held = true;
      heldAt = performance.now();
      return;
    }
    if (!held) return;
    const drift = performance.now() - heldAt;
    verbUntil += drift;
    stageEnd += drift;
    micro?.shift?.(drift);
    held = false;
    heldAt = 0;
  }

  function stop() {
    alive = false;
    ended = true;
    held = false;
    micro = null;
    window.cancelAnimationFrame(raf);
    host.replaceChildren();
    root = null;
    playNode = null;
  }

  return { start, pause, stop };
}

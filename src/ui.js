import { DATA_AS_OF, backstageIds, dayNote, dayNotes, hourCovers, importRoutes, itemCount, phaseLabel, phases, pillars, scenarios, SOURCE_INDEX, SOURCE_LINKS } from "./data.js";
import { applyLocale, getLang, introSteps, t, themeFromMinutes } from "./i18n.js";
import { MISSIONS } from "./missions.js";
import { load as loadPassport, markEgg, markFlow as stampFlow, markItem as stampItem, markMission, reset as resetPassport, save as savePassport, stampIsland } from "./passport.js";
import { bestOf, clearArcade, createArcade, record, rushReady, starSum } from "./arcade.js";
import { BELT, SHIFT_QUIZ, SHIFT_SHIELDS, starsFor as shiftStars } from "./arcade/shift.js";
import { cardDate, clearPostcard, drawPostcard, holdToSave, loadPostcard, savePostcard } from "./postcard.js";
import { clearSeason, isoDate, loadSeason, parseDay, pipiHome, saveSeason, seasonBoard, seasonById, seasonDone, seasonNoteKey, yearKey } from "./season.js";
import { allOpen, CELLS, GROUPS, clearDex, emptyDex, hasFresh, isGold, loadDex, markLooked, noteBeat, noteEgg, noteStrike, readyGroups, saveDex } from "./dex.js";
import { isOn, play as playSfx, toggle as toggleSound } from "./sfx.js";
import { acceptHome, clearHome, doneCount, FLAG_AT, holdDone, HOLD_MS, HOME_TASKS, homeCardHtml, homeIslandSvg, loadHome, signHome } from "./home.js";
import { clearQuiz, drawRound, explainText, hintText, loadQuiz, pickMatches, quizSeals, recordRound, ROUND_SIZE, saidText, saveQuiz } from "./quiz.js";
import { BUBBLE_MS, chickSvg, loadChick, nextChick, saveChick, stageFromCount, syncChick } from "./chick.js";
import { classWanted, choicesFor, clearClass, COUNTDOWN_MS, firstKidLine, loadClass, markClassDone, routeKey, routeList, saveClass, sheetLines } from "./classroom.js";
import { clearDiary, loadDiary, markDiaryRead, pageById, pageNo, pagesForRole, roleFromKey, roleKey, shotPlan, unlockedPages } from "./diary.js";

const SOUND_ON = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M4 9.5h3.2L12 5.2v13.6l-4.8-4.3H4z"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M15.2 9.2a3.6 3.6 0 0 1 0 5.6M17.6 7a6.4 6.4 0 0 1 0 10"/></svg>`;
const SOUND_OFF = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M4 9.5h3.2L12 5.2v13.6l-4.8-4.3H4z"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M16 9.2l5 5.6M21 9.2l-5 5.6"/></svg>`;
const ICON_CHECK = `<svg class="act-ico" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 8.2 6.4 12 13 4.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICON_PHONE = `<svg class="act-ico" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M3.2 2.6h2.1l1 2.4-1.3.9a8.2 8.2 0 0 0 3.7 3.7l.9-1.3 2.4 1v2.1c0 .6-.5 1.1-1.1 1.1C6.4 12.5 3.5 9.6 3.5 3.7c0-.6.5-1.1 1.1-1.1z"/></svg>`;
const SCENARIO_ICON = {
  syringe: `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M14 4l6 6M8 10l6 6M5 15l4 4M9 9l6 6"/></svg>`,
  plane: `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="currentColor" d="M3 13.2 21 4.5l-6.2 15.2-2.6-5.2L3 13.2z"/></svg>`,
  child: `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="12" cy="7" r="2.4" fill="currentColor"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M8 20v-3.2a4 4 0 0 1 8 0V20"/></svg>`,
  elder: `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="9" cy="7" r="2.3" fill="currentColor"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M5.5 20v-2.8a3.5 3.5 0 0 1 7 0V20M16 8.5v10M16 8.5c1.6 0 2.5-1.2 2.5-2.6"/></svg>`,
  mosquito: `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><ellipse cx="12" cy="13" rx="2.2" ry="4" fill="currentColor"/><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" d="M12 9V4M8 12c-3-2-4-5-4-5M16 12c3-2 4-5 4-5M9 16l-3 4M15 16l3 4"/></svg>`,
  mask: `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M5 9.5c2.2 1.2 4.4 1.8 7 1.8s4.8-.6 7-1.8v5.2c0 2.4-3.1 4.3-7 4.3s-7-1.9-7-4.3V9.5z"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M8 12.2h8"/></svg>`,
  ribbon: `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M12 11c-2.2 0-4-1.7-4-3.8S9.2 4 12 8.2C14.8 4 16 5.1 16 7.2S14.2 11 12 11z"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M9.2 10.6 7 20M14.8 10.6 17 20"/></svg>`,
  pill: `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><rect x="3" y="8" width="18" height="8" rx="4" transform="rotate(-28 12 12)" fill="none" stroke="currentColor" stroke-width="1.8"/><path fill="none" stroke="currentColor" stroke-width="1.8" d="M12 6.2v11.6"/></svg>`,
  health: `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="6.5" cy="14" r="2.1" fill="currentColor"/><circle cx="12" cy="7.2" r="2.1" fill="currentColor"/><circle cx="17.5" cy="14" r="2.1" fill="currentColor"/><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" d="M8.2 12.6 10.4 8.8M13.6 8.8 15.8 12.6"/></svg>`,
};
const SCENARIO_KEY = {
  shot: "scenarioShot",
  travel: "scenarioTravel",
  kid: "scenarioKid",
  elder: "scenarioElder",
  mosq: "scenarioMosq",
  cough: "scenarioCough",
  sex: "scenarioSex",
  drug: "scenarioDrug",
  health: "scenarioHealth",
};

const INTRO_KEY = "cdc-policy-island-intro-v1";

function esc(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}

function replaceOutsideAnchors(html, needle, replacement) {
  return html.split(/(<a\b[^>]*>[\s\S]*?<\/a>)/).map((part) => (
    part.startsWith("<a") ? part : part.split(needle).join(replacement)
  )).join("");
}

function linkedSource(island) {
  const lang = getLang();
  let html = esc(island.source);
  const rows = (SOURCE_LINKS[island.id] ?? [])
    .filter((row) => row[lang])
    .sort((a, b) => b[lang].length - a[lang].length);
  for (const row of rows) {
    const needle = esc(row[lang]);
    const anchor = `<a href="${esc(row.href)}" target="_blank" rel="noopener noreferrer">${needle}</a>`;
    html = replaceOutsideAnchors(html, needle, anchor);
  }
  return html;
}

function fmt(minutes) {
  const value = ((Math.floor(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
}

function toneStyle(swatch) {
  const accent = swatch.accent || swatch.color;
  return `--c:${accent};--c-ink:${swatch.accentInk};--c-on-dark:${swatch.accentOnDark}`;
}

function pillarChips(ids) {
  return ids.map((id) => {
    const pillar = pillars.find((item) => item.id === id);
    return `<i class="chip" style="${toneStyle(pillar)}">${esc(pillar.mark)} ${esc(pillar.name)}</i>`;
  }).join("");
}

export function mount({ scene, islands, flows, setPaused }) {
  const byId = new Map(islands.map((island) => [island.id, island]));
  const ordered = [...islands].sort((a, b) => a.no.localeCompare(b.no));
  const state = {
    phase: "all",
    pillars: new Set(),
    query: "",
    tab: "life",
    scenario: null,
    selected: null,
    minutes: 8 * 60 + 20,
    playing: false,
    names: true,
    cargo: false,
    flows: false,
    bird: false,
    log: [],
    person: null,
    germ: null,
  };

  const $ = (id) => document.getElementById(id);
  const stats = $("stats");
  const tree = $("tree");
  const sheet = $("sheet");
  const germ = document.createElement("aside");
  germ.id = "germ";
  germ.className = "germ";
  germ.hidden = true;
  document.querySelector(".hud").append(germ);
  const GAME_KEY = "cdc-island-game-v1";
  const toolKey = { clean: "toolClean", check: "toolCheck", shield: "toolShield", wash: "toolWash", finish: "toolFinish" };
  const germSuffix = { dengue: "Dengue", border: "Border", flu: "Flu", entero: "Entero", tb: "Tb", measles: "Measles", dusk: "Dusk" };
  function readGame() {
    try {
      const raw = JSON.parse(localStorage.getItem(GAME_KEY) || "");
      if (!raw || raw.v !== 1 || typeof raw.repelled !== "object" || raw.repelled === null) throw new Error("bad");
      return { v: 1, repelled: { ...raw.repelled }, total: Number(raw.total) || 0 };
    } catch {
      return { v: 1, repelled: {}, total: 0 };
    }
  }
  function writeGame(next) {
    try { localStorage.setItem(GAME_KEY, JSON.stringify(next)); } catch { /* private mode */ }
  }
  let game = readGame();
  const counter = document.createElement("p");
  counter.id = "repel-count";
  counter.className = "repel-count";
  counter.innerHTML = "<span></span>";
  const toast = document.createElement("div");
  toast.id = "repel-toast";
  toast.className = "repel-toast";
  toast.hidden = true;
  document.querySelector(".hud").append(counter, toast);
  let toastTimer = 0;
  let toastInfo = null;
  function paintScore() {
    const chip = counter.querySelector("span");
    if (chip) chip.textContent = t("repelCount", { n: game.total });
    counter.hidden = game.total < 1;
    paintShiftGo();
  }
  function actionLine(islandId) {
    return byId.get(islandId)?.actions?.[0]?.label || "";
  }
  function showToast(info) {
    toastInfo = info;
    const island = byId.get(info.islandId);
    const action = t(toolKey[info.tool] || "toolClean");
    toast.innerHTML = `<b>${esc(t("repelToast", { action, name: island?.nick || "" }))}</b><span>${esc(actionLine(info.islandId))}</span>`;
    toast.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
      toastTimer = 0;
    }, 2400);
  }
  const clock = $("clock");
  const day = $("day");
  const dayNoteEl = $("day-note");
  const phaseNote = $("phase-note");
  const status = $("status");
  const compass = $("compass-rose");
  const search = $("search");
  const modal = $("modal");
  const ledger = $("ledger");

  const toggleKey = { names: "toggleNames", flows: "toggleFlows", bird: "toggleBird" };
  let chapterHold = 0;
  let chapterShown = null;
  let chapterTimer = 0;
  let lastFocus = null;
  const quiet = new URLSearchParams(location.search).has("quiet");
  let book = loadPassport();
  let diaryCard = loadDiary();
  if (book.eggs?.saucer) scene.tipSaucer(true);
  let stampFreshId = null;
  let stampTimer = 0;
  let flipping = false;
  let mileTimer = 0;
  let finaleTimer = 0;
  let clockSeen = state.minutes;
  let slept = false;
  const STICKERS = [
    ["fly", "stickerFlyMark", "stickerFlyLine"],
    ["saucer", "stickerSaucerMark", "stickerSaucerLine"],
    ["night", "stickerNightMark", "stickerNightLine"],
    ["repel", "stickerRepelMark", "stickerRepelLine"],
    ["flock", "stickerFlockMark", "stickerFlockLine"],
    ["hotline", "stickerHotlineMark", "stickerHotlineLine"],
    ["dusk", "stickerDuskMark", "stickerDuskLine"],
    ["mite", "stickerMiteMark", "stickerMiteLine"],
    ["lepto", "stickerLeptoMark", "stickerLeptoLine"],
    ["challenge", "stickerChallengeMark", "stickerChallengeLine"],
    ["mail", "stickerMailMark", "stickerMailLine"],
  ];
  let stickerShown = "";
  const hud = document.querySelector(".hud");
  const passportHud = document.createElement("div");
  passportHud.className = "passport-hud";
  passportHud.innerHTML = `<span class="chick-slot"><button type="button" id="chick-go" data-stage="0"></button><b class="passport-count" id="passport-count"></b></span><p class="chick-bubble" id="chick-bubble" hidden></p><span class="arcade-stars" id="arcade-stars"></span><span class="sticker-chip" id="sticker-chip"></span><button type="button" class="btn" id="dex-go"></button><button type="button" class="btn postcard-go" id="postcard-go"></button><button type="button" class="btn" id="rush-go" hidden></button><button type="button" class="btn" id="grown-go" hidden></button><p class="postcard-hint" id="postcard-hint" hidden></p><span class="passport-bar" id="passport-bar"></span><span class="sticker-pack" id="sticker-pack"><span class="sticker-total" id="sticker-total"></span><span class="sticker-row" id="sticker-row"></span><span class="season-row" id="season-row"></span><span class="season-row" id="dex-row" hidden></span><span class="sticker-line" id="sticker-line" role="status" hidden></span></span><section class="home-isle" id="home-isle"><button type="button" class="btn" id="home-toggle" aria-controls="home-stage" aria-expanded="true"></button><div class="home-stage" id="home-stage"></div></section>`;
  hud.append(passportHud);
  const postcard = document.createElement("section");
  postcard.id = "postcard";
  postcard.hidden = true;
  postcard.setAttribute("role", "dialog");
  postcard.setAttribute("aria-modal", "true");
  postcard.setAttribute("aria-labelledby", "postcard-title");
  postcard.innerHTML = `<div class="postcard-card"><h2 id="postcard-title"></h2><fieldset class="postcard-who"><legend></legend><label class="postcard-choice"><input type="radio" name="postcard-to" value="family"><span></span></label><label class="postcard-choice"><input type="radio" name="postcard-to" value="grand"><span></span></label><label class="postcard-choice"><input type="radio" name="postcard-to" value="teacher"><span></span></label><label class="postcard-choice"><input type="radio" name="postcard-to" value="self"><span></span></label></fieldset><fieldset class="postcard-teach"><legend></legend><div class="postcard-lines"></div></fieldset><label class="postcard-sign"><input id="postcard-sign" maxlength="8" autocomplete="off"><small></small></label><p class="postcard-hold" hidden></p><img class="postcard-preview" alt="" hidden><div class="postcard-actions"><button type="button" class="btn btn--solid" data-postcard="make"></button><a class="btn" data-postcard="download" hidden></a><button type="button" class="btn" data-postcard="share" hidden></button><button type="button" class="btn" data-postcard="close"></button></div></div>`;
  document.body.append(postcard);
  let postcardKind = "card";
  let postcardBlob = "";
  let postcardReturn = null;
  let postcardLang = "";
  let postcardCard = loadPostcard();
  let homeCard = loadHome();
  let homeSigning = "";
  let homeFresh = "";
  let homeOpen = null;
  let grownCard = loadQuiz();
  let grownRound = [];
  let grownStep = 0;
  let grownPhase = "ask";
  let grownPick = null;
  let grownCorrect = 0;
  let grownLarge = false;
  let grownOpen = false;
  let chickCard = loadChick();
  let chickQueue = "";
  let chickBubbleTimer = 0;
  let chickBubbleKey = "";
  const grownRoot = document.createElement("div");
  grownRoot.id = "grown-quiz";
  grownRoot.hidden = true;
  document.body.append(grownRoot);
  const chickBook = document.createElement("section");
  chickBook.id = "chick-book";
  chickBook.hidden = true;
  chickBook.setAttribute("role", "dialog");
  chickBook.setAttribute("aria-modal", "true");
  chickBook.setAttribute("aria-labelledby", "chick-book-title");
  chickBook.innerHTML = `<div class="chick-book"><h2 id="chick-book-title"></h2><p class="chick-gen"></p><ol class="chick-pages"></ol><button type="button" class="btn" data-chick-close></button></div>`;
  document.body.append(chickBook);
  let holdFrame = 0;
  let holdLive = false;
  let holdButton = null;
  let holdLeave = null;
  const seasonDate = parseDay(cardDate(location.search)) || new Date();
  const board = seasonBoard(seasonDate);
  let seasonCard = loadSeason();
  let dexCard = loadDex();
  let dexShown = "";
  let dexFocus = CELLS[0].id;
  passportHud.querySelector("#postcard-go").addEventListener("click", () => openPostcard("card"));
  const stickerPack = passportHud.querySelector("#sticker-pack");
  stickerPack.addEventListener("click", (event) => {
    const dexMark = event.target.closest("[data-dex-sticker]");
    if (dexMark) {
      openDexSticker(dexMark.dataset.dexSticker);
      return;
    }
    const seasonMark = event.target.closest("[data-season-sticker]");
    if (seasonMark) {
      openSeasonSticker(seasonMark.dataset.seasonSticker);
      return;
    }
    const button = event.target.closest("[data-sticker]");
    if (button) openSticker(button.dataset.sticker);
  });
  stickerPack.addEventListener("focusin", (event) => {
    const dexMark = event.target.closest("[data-dex-sticker]");
    if (dexMark) {
      openDexSticker(dexMark.dataset.dexSticker);
      return;
    }
    const seasonMark = event.target.closest("[data-season-sticker]");
    if (seasonMark) {
      openSeasonSticker(seasonMark.dataset.seasonSticker);
      return;
    }
    const button = event.target.closest("[data-sticker]");
    if (button) openSticker(button.dataset.sticker);
  });
  const guide = document.createElement("section");
  guide.id = "guide";
  guide.className = "guide";
  guide.hidden = true;
  guide.setAttribute("role", "dialog");
  guide.setAttribute("aria-modal", "false");
  guide.setAttribute("aria-labelledby", "guide-title");
  guide.setAttribute("aria-describedby", "guide-say");
  guide.innerHTML = `<div class="guide-face" id="guide-face"></div><div class="guide-copy"><b class="guide-title" id="guide-title"></b><p class="guide-say" id="guide-say"></p></div><button type="button" class="btn btn--solid" id="guide-go"></button>`;
  const mission = document.createElement("section");
  mission.id = "mission";
  mission.className = "mission";
  mission.hidden = true;
  mission.setAttribute("aria-live", "polite");
  mission.innerHTML = `<div class="mission-rotator"><div class="mission-face mission-front"><b class="mission-kicker"></b><p class="mission-text"></p></div><div class="mission-face mission-back"><b class="mission-done"></b><p class="mission-next"></p></div></div><p class="season-line" hidden></p>`;
  const mile = document.createElement("div");
  mile.id = "mile";
  mile.className = "mile";
  mile.hidden = true;
  mile.setAttribute("role", "status");
  mile.setAttribute("aria-live", "polite");
  hud.append(guide, mission, mile);
  const seasonBtn = document.createElement("button");
  seasonBtn.type = "button";
  seasonBtn.id = "season-go";
  seasonBtn.className = "btn";
  seasonBtn.hidden = !board.theme;
  hud.append(seasonBtn);
  mile.addEventListener("click", (event) => {
    const look = event.target.closest("[data-season-look]");
    if (look) {
      const id = mile.dataset.island;
      window.clearTimeout(mileTimer);
      mile.hidden = true;
      mile.classList.remove("is-season");
      flushChickQueue();
      if (id) selectIsland(id);
      return;
    }
    const button = event.target.closest("[data-flock-health]");
    if (!button) return;
    window.clearTimeout(mileTimer);
    mile.hidden = true;
    flushChickQueue();
    selectScenario("health", event);
  });
  seasonBtn.addEventListener("click", () => showSeasonMile(true));
  const BOOK_ICON = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M4.5 5.5h6c1.1 0 2 .5 2.5 1.3.5-.8 1.4-1.3 2.5-1.3h4V18h-4c-1.1 0-2 .4-2.5 1-.5-.6-1.4-1-2.5-1h-6z"/><path fill="none" stroke="currentColor" stroke-width="1.8" d="M12 6.8V19"/></svg>`;
  const dexBtn = passportHud.querySelector("#dex-go");
  const dex = document.createElement("section");
  dex.id = "dex";
  dex.hidden = true;
  dex.setAttribute("role", "dialog");
  dex.setAttribute("aria-modal", "true");
  dex.setAttribute("aria-labelledby", "dex-title");
  dex.innerHTML = `<div class="dex-card"><header class="dex-head"><h2 id="dex-title"></h2><button type="button" class="btn" data-dex-close></button></header><div class="dex-grid"></div><div id="dex-detail"></div><p id="dex-page" hidden></p></div>`;
  document.body.append(dex);
  dexBtn.addEventListener("click", () => openDex());
  guide.addEventListener("keydown", (event) => {
    if (event.key !== "Tab" || guide.hidden) return;
    event.preventDefault();
    $("guide-go").focus();
  });
  guide.querySelector("#guide-go").addEventListener("click", () => {
    book.welcome = Date.now();
    savePassport(book);
    sessionStorage.setItem(INTRO_KEY, "1");
    guide.hidden = true;
    paintMission();
    paintPins();
    advanceMissions();
    showSeasonMile(false);
    selectIsland("border");
    focusSheetHeading();
  });

  function placePassport() {
    const narrow = window.matchMedia("(max-width: 980px)").matches;
    const head = document.querySelector(".ledger-head");
    if (narrow && head) head.prepend(passportHud);
    else hud.insertBefore(passportHud, hud.querySelector(".disclaimer-short") || hud.children[1] || null);
    placeStickers();
  }

  function cancelHold() {
    holdLive = false;
    if (holdFrame) cancelAnimationFrame(holdFrame);
    holdFrame = 0;
    if (holdButton) {
      if (holdLeave) holdButton.removeEventListener("pointerleave", holdLeave);
      holdButton.style.setProperty("--hold", "0");
      const count = holdButton.querySelector(".home-count");
      if (count) count.textContent = "";
    }
    holdButton = null;
    holdLeave = null;
  }

  function finishSign(id) {
    cancelHold();
    homeCard = signHome(homeCard, id, Date.now());
    if (!homeCard.tasks[id]?.done) return;
    homeSigning = "";
    homeFresh = id;
    paintPassport(false);
    if (state.selected) renderSheet();
  }

  function startHold(button) {
    cancelHold();
    holdButton = button;
    holdLive = true;
    const reduced = button.classList.contains("is-reduced");
    const count = button.querySelector(".home-count");
    const t0 = performance.now();
    holdLeave = () => { if (holdLive) cancelHold(); };
    button.addEventListener("pointerleave", holdLeave);
    const step = (now) => {
      if (!holdLive || holdButton !== button) return;
      const elapsed = now - t0;
      if (reduced) {
        if (count) count.textContent = elapsed >= 1000 ? "2" : "1";
      } else {
        button.style.setProperty("--hold", String(Math.min(1, elapsed / HOLD_MS)));
      }
      if (holdDone(elapsed)) {
        finishSign(button.dataset.homeHold);
        return;
      }
      holdFrame = requestAnimationFrame(step);
    };
    holdFrame = requestAnimationFrame(step);
  }

  function grownQuestion() {
    return grownRound[grownStep] || null;
  }

  function grownPickValue(question, raw) {
    if (question.kind === "tf") return raw === "true";
    if (question.kind === "pick") return Number(raw);
    return raw;
  }

  function paintGrownButton() {
    const button = document.getElementById("grown-go");
    if (!button) return;
    button.textContent = t("quizGo");
    button.hidden = Object.keys(book.islands).length < 3;
  }

  function closeGrownQuiz() {
    grownOpen = false;
    grownRoot.hidden = true;
    grownRoot.innerHTML = "";
    scene.setOrbitHold?.(false);
    scene.setFlightCut?.(false);
  }

  function openGrownQuiz() {
    grownRound = drawRound(Object.keys(book.islands), grownCard);
    if (grownRound.length < ROUND_SIZE) return;
    grownStep = 0;
    grownPhase = "ask";
    grownPick = null;
    grownCorrect = 0;
    grownAimed = "";
    grownOpen = true;
    scene.setOrbitHold?.(true);
    scene.setFlightCut?.(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    paintGrownQuiz();
  }

  let grownAimed = "";

  function paintGrownQuiz() {
    if (!grownOpen) {
      grownRoot.hidden = true;
      return;
    }
    grownRoot.hidden = false;
    grownRoot.classList.toggle("is-large", grownLarge);
    const locale = getLang();
    if (grownPhase === "result") {
      const seals = quizSeals(grownCard);
      const marks = [
        seals.asker ? `<span class="grown-seal">${esc(t("quizAsker"))}</span>` : "",
        seals.parent ? `<span class="grown-seal">${esc(t("quizParent"))}</span>` : "",
      ].join("");
      grownRoot.dataset.kind = "result";
      grownRoot.dataset.answer = "";
      grownRoot.innerHTML = `<section class="grown-adult"><p>${esc(t("quizScore", { n: grownCorrect }))}</p><p>${esc(t("quizStumped", { n: ROUND_SIZE - grownCorrect }))}</p><p class="grown-seals">${marks}</p><div class="grown-actions"><button type="button" class="btn" data-grown="big">${esc(t("quizBig"))}</button><button type="button" class="btn btn--solid" data-grown="again">${esc(t("quizAgain"))}</button><button type="button" class="btn" data-grown="close">${esc(t("quizClose"))}</button></div></section>`;
      return;
    }
    const question = grownQuestion();
    if (!question) return;
    const hint = hintText(question, locale);
    grownRoot.dataset.kind = grownPhase === "ask" ? question.kind : "talk";
    grownRoot.dataset.answer = String(question.answer);
    grownRoot.dataset.island = question.island;
    const big = `<button type="button" class="btn" data-grown="big">${esc(t("quizBig"))}</button><button type="button" class="btn" data-grown="close">${esc(t("quizClose"))}</button>`;
    let adult = "";
    if (grownPhase === "ask" && question.kind === "tf") {
      const said = saidText(question, locale);
      const ask = question.answer === true ? t("quizAskTrue") : t("quizAskHere");
      adult = `<p class="grown-said">${esc(said)}</p><p>${esc(ask)}</p><div class="grown-actions"><button type="button" class="btn btn--solid" data-grown-pick="true">${esc(t("quizYes"))}</button><button type="button" class="btn" data-grown-pick="false">${esc(t("quizNo"))}</button></div>`;
    } else if (grownPhase === "ask" && question.kind === "pick") {
      const choices = saidText(question, locale);
      adult = `<p>${esc(t("quizAskPick"))}</p><div class="grown-actions"><button type="button" class="btn" data-grown-pick="0">${esc(choices[0])}</button><button type="button" class="btn" data-grown-pick="1">${esc(choices[1])}</button></div>`;
    } else if (grownPhase === "ask") {
      adult = `<p>${esc(t("quizAskFind"))}</p>`;
    } else if (grownPhase === "judge") {
      adult = `<p>${esc(t("quizHand"))}</p><div class="grown-actions"><button type="button" class="btn btn--solid" data-grown-judge="yes">${esc(t("quizJudgeYes"))}</button><button type="button" class="btn" data-grown-judge="no">${esc(t("quizJudgeNo"))}</button></div>`;
    } else {
      adult = `<p>${esc(t("quizTeacher"))}</p><p class="grown-said">${esc(explainText(question, locale))}</p><div class="grown-actions"><button type="button" class="btn btn--solid" data-grown="next">${esc(t("quizNext"))}</button></div>`;
    }
    grownRoot.innerHTML = `<section class="grown-child"><strong>${esc(t("quizHand"))}</strong><p>${esc(hint)}</p><div class="grown-actions">${big}</div></section><section class="grown-adult">${adult}</section>`;
    if (question.kind === "find" && grownPhase === "ask" && grownAimed !== question.id) {
      grownAimed = question.id;
      selectIsland(question.island);
    }
  }

  function noteGrownFind(itemId) {
    const question = grownQuestion();
    if (!grownOpen || grownPhase !== "ask" || question?.kind !== "find") return;
    grownPick = itemId;
    grownPhase = "judge";
    paintGrownQuiz();
  }

  function onGrownClick(event) {
    const big = event.target.closest("[data-grown='big']");
    if (big) {
      grownLarge = !grownLarge;
      paintGrownQuiz();
      return true;
    }
    if (event.target.closest("[data-grown='close']")) {
      closeGrownQuiz();
      return true;
    }
    if (event.target.closest("[data-grown='again']")) {
      openGrownQuiz();
      return true;
    }
    const pick = event.target.closest("[data-grown-pick]");
    const question = grownQuestion();
    if (pick && question && grownPhase === "ask") {
      grownPick = grownPickValue(question, pick.dataset.grownPick);
      grownPhase = "judge";
      paintGrownQuiz();
      return true;
    }
    const judge = event.target.closest("[data-grown-judge]");
    if (judge && question && grownPhase === "judge") {
      const adultRight = pickMatches(question, grownPick);
      const childSaysRight = judge.dataset.grownJudge === "yes";
      if (childSaysRight !== adultRight) return true;
      if (adultRight) grownCorrect += 1;
      grownPhase = "explain";
      paintGrownQuiz();
      return true;
    }
    if (event.target.closest("[data-grown='next']") && grownPhase === "explain") {
      grownStep += 1;
      grownPick = null;
      if (grownStep >= grownRound.length) {
        grownCard = recordRound(grownCard, grownCorrect, grownRound.map((item) => item.id));
        saveQuiz(grownCard);
        grownPhase = "result";
        paintPassport(false);
      } else {
        grownPhase = "ask";
      }
      paintGrownQuiz();
      return true;
    }
    return false;
  }

  function homeExpanded() {
    if (homeOpen !== null) return homeOpen;
    const peek = window.matchMedia("(max-width: 980px) and (orientation: portrait)").matches
      && !ledger.classList.contains("open")
      && !ledger.classList.contains("half");
    return !peek;
  }

  function paintHome() {
    const toggle = document.getElementById("home-toggle");
    const stage = document.getElementById("home-stage");
    if (!toggle || !stage) return;
    const open = homeExpanded();
    toggle.textContent = t("homeToggle");
    toggle.setAttribute("aria-expanded", String(open));
    stage.hidden = !open;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const doneIds = HOME_TASKS.filter((task) => homeCard.tasks[task.id]?.done).map((task) => task.id);
    const fresh = homeFresh;
    homeFresh = "";
    const flagged = doneCount(homeCard) >= FLAG_AT;
    const line = flagged ? `<p class="home-flag-line" role="status">${esc(t("homeFlag"))}</p>` : "";
    stage.innerHTML = `${homeIslandSvg(doneIds, fresh, reduced, flagged)}${line}`;
  }

  function placeStickers() {
    paintHome();
    const pack = document.getElementById("sticker-pack");
    if (!pack) return;
    const portrait = window.matchMedia("(max-width: 980px) and (orientation: portrait)").matches;
    const expanded = ledger.classList.contains("open") || ledger.classList.contains("half");
    if (portrait && expanded) {
      const statsEl = $("stats");
      if (statsEl) statsEl.after(pack);
      pack.hidden = false;
      return;
    }
    if (portrait) {
      hud.append(pack);
      pack.hidden = true;
      return;
    }
    passportHud.append(pack);
    pack.hidden = false;
  }

  function seasonMarks() {
    return Object.keys(seasonCard.stickers).sort();
  }

  function seasonLabel(key) {
    const year = key.slice(0, 4);
    const season = seasonById(key.slice(5));
    return season ? t(season.stickerKey, { year }) : key;
  }

  let seasonShown = "";

  function openSeasonSticker(key) {
    const line = document.getElementById("sticker-line");
    const keys = seasonMarks();
    if (!line || (key !== "all" && !seasonCard.stickers[key])) return;
    seasonShown = key;
    stickerShown = "";
    line.hidden = false;
    line.textContent = key === "all" ? keys.map(seasonLabel).join("、") : seasonLabel(key);
    for (const button of document.querySelectorAll("#season-row [data-season-sticker]")) {
      button.setAttribute("aria-pressed", String(button.dataset.seasonSticker === key));
    }
    for (const button of document.querySelectorAll("#sticker-row [data-sticker]")) {
      button.setAttribute("aria-pressed", "false");
    }
    dexShown = "";
    for (const button of document.querySelectorAll("#dex-row [data-dex-sticker]")) {
      button.setAttribute("aria-pressed", "false");
    }
  }

  function openSticker(id) {
    const row = STICKERS.find(([key]) => key === id);
    const line = document.getElementById("sticker-line");
    if (!row || !line || !(book.eggs || {})[id]) return;
    stickerShown = id;
    seasonShown = "";
    line.hidden = false;
    line.textContent = t(row[2]);
    for (const button of document.querySelectorAll("#sticker-row [data-sticker]")) {
      button.setAttribute("aria-pressed", String(button.dataset.sticker === id));
    }
    dexShown = "";
    for (const button of document.querySelectorAll("#dex-row [data-dex-sticker]")) {
      button.setAttribute("aria-pressed", "false");
    }
  }

  function placeBadge() {
    const badge = $("badge");
    const tools = document.querySelector(".tools");
    const title = $("brand-title");
    const lang = $("lang-btn");
    const pop = $("lang-pop");
    const brand = title?.parentElement;
    if (!badge || !tools || !title || !lang || !brand) return;
    const tight = window.matchMedia("(max-width: 420px)").matches;
    const narrow = window.matchMedia("(max-width: 980px)").matches;
    if (tight || !narrow) title.after(badge);
    else tools.prepend(badge);
    if (narrow) brand.insertBefore(lang, pop || null);
    else tools.append(lang);
  }

  function reducedMotion() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function syncChickCard() {
    const synced = syncChick(chickCard, book.islands);
    chickCard = synced.store;
    if (synced.changed) saveChick(chickCard);
  }

  function showChickBubble(key) {
    const el = document.getElementById("chick-bubble");
    if (!el || !key) return;
    chickBubbleKey = key;
    el.textContent = t(key);
    el.hidden = false;
    window.clearTimeout(chickBubbleTimer);
    chickBubbleTimer = window.setTimeout(() => {
      el.hidden = true;
      chickBubbleKey = "";
    }, BUBBLE_MS);
  }

  function chickMileBlocks() {
    if (mile.hidden) return false;
    const key = String(mile.dataset.key || "");
    return key === "mile1" || key === "mile7" || key === "say" || key === "season" || key === "seasonGot" || key.startsWith("egg");
  }

  function queueChickBubble(key) {
    if (chickMileBlocks()) {
      chickQueue = key;
      return;
    }
    showChickBubble(key);
  }

  function flushChickQueue() {
    if (!chickQueue || chickMileBlocks()) return;
    const key = chickQueue;
    chickQueue = "";
    showChickBubble(key);
  }

  function paintChickBook() {
    if (chickBook.hidden) return;
    chickBook.querySelector("#chick-book-title").textContent = t("chickBook");
    chickBook.querySelector(".chick-gen").textContent = t("chickGen", { n: chickCard.gen });
    chickBook.querySelector(".chick-pages").innerHTML = ordered.map((island) => {
      const learned = Boolean(chickCard.notes?.[island.id]);
      const line = learned ? t(`chick_${island.id}`) : t("chickYet");
      const pin = learned ? `<i class="seal">${esc(island.pin)}</i>` : "";
      return `<li class="chick-row${learned ? " is-learned" : ""}"><span>${esc(line)}</span>${pin}</li>`;
    }).join("");
    chickBook.querySelector("[data-chick-close]").textContent = t("chickClose");
  }

  function paintChick(hop) {
    syncChickCard();
    const button = document.getElementById("chick-go");
    if (!button) return;
    const stage = stageFromCount(Object.keys(book.islands).length);
    button.dataset.stage = String(stage);
    button.innerHTML = chickSvg(stage);
    button.setAttribute("aria-label", t("chickBook"));
    if (hop && !reducedMotion()) {
      button.classList.remove("is-hop");
      void button.offsetWidth;
      button.classList.add("is-hop");
    }
    const bubble = document.getElementById("chick-bubble");
    if (bubble && chickBubbleKey) bubble.textContent = t(chickBubbleKey);
    paintChickBook();
  }

  function openChickBook() {
    chickBook.hidden = false;
    paintChickBook();
    chickBook.querySelector("[data-chick-close]")?.focus();
  }

  function closeChickBook() {
    chickBook.hidden = true;
    document.getElementById("chick-go")?.focus();
  }

  function paintPassport(pop) {
    const view = {
      islands: Object.keys(book.islands).length,
      items: Object.keys(book.items).length,
      flows: Object.keys(book.flows).length,
    };
    const count = passportHud.querySelector(".passport-count");
    count.textContent = t("passportCount", { n: view.islands });
    if (pop) {
      count.classList.remove("pop");
      void count.offsetWidth;
      count.classList.add("pop");
    }
    passportHud.querySelector(".passport-bar").innerHTML = ordered.map((island) => (
      book.islands[island.id] ? `<i style="background:${island.accent}"></i>` : "<i></i>"
    )).join("");
    const eggs = book.eggs || {};
    const got = STICKERS.filter(([id]) => eggs[id]);
    const total = document.getElementById("sticker-total");
    const chip = document.getElementById("sticker-chip");
    const line = document.getElementById("sticker-line");
    if (total) total.textContent = t("stickerTotal", { n: got.length });
    const starReadout = document.getElementById("arcade-stars");
    if (starReadout) starReadout.textContent = t("arcadeStars", { n: starSum() });
    const rushBtn = document.getElementById("rush-go");
    if (rushBtn) {
      rushBtn.textContent = t("arcadeRushGo");
      rushBtn.hidden = !rushReady();
    }
    paintGrownButton();
    paintChick(false);
    if (chip) {
      chip.textContent = `★${got.length}`;
      chip.setAttribute("aria-label", t("stickerTotal", { n: got.length }));
    }
    const row = document.getElementById("sticker-row");
    if (row) {
      row.innerHTML = got.map(([id, mark]) => (
        `<button type="button" class="sticker" data-sticker="${esc(id)}" aria-pressed="${id === stickerShown}">${esc(t(mark))}</button>`
      )).join("");
    }
    const marks = seasonMarks();
    const seasonRow = document.getElementById("season-row");
    if (seasonRow) {
      if (marks.length > 6) {
        seasonRow.innerHTML = `<button type="button" class="sticker" data-season-sticker="all" aria-pressed="${seasonShown === "all"}">${esc(t("seasonMore", { n: marks.length }))}</button>`;
      } else {
        seasonRow.innerHTML = marks.map((key) => (
          `<button type="button" class="sticker" data-season-sticker="${esc(key)}" aria-pressed="${key === seasonShown}">${esc(seasonLabel(key))}</button>`
        )).join("");
      }
      seasonRow.hidden = marks.length === 0;
    }
    const dexKeys = readyGroups(dexCard);
    const dexRow = document.getElementById("dex-row");
    if (dexRow) {
      dexRow.innerHTML = dexKeys.map((id) => {
        const group = GROUPS.find((item) => item.id === id);
        return `<button type="button" class="sticker" data-dex-sticker="${esc(id)}" aria-pressed="${id === dexShown}">${esc(t(group.nameKey))}</button>`;
      }).join("");
      dexRow.hidden = dexKeys.length === 0;
    }
    if (line) {
      if (seasonShown === "all") {
        line.hidden = false;
        line.textContent = marks.map(seasonLabel).join("、");
      } else if (seasonShown && seasonCard.stickers[seasonShown]) {
        line.hidden = false;
        line.textContent = seasonLabel(seasonShown);
      } else if (dexShown && dexKeys.includes(dexShown)) {
        line.hidden = false;
        const group = GROUPS.find((item) => item.id === dexShown);
        line.textContent = group ? t(group.nameKey) : dexShown;
      } else {
        const open = got.find(([id]) => id === stickerShown);
        if (open) {
          line.hidden = false;
          line.textContent = t(open[2]);
        } else {
          stickerShown = "";
          seasonShown = "";
          dexShown = "";
          line.hidden = true;
          line.textContent = "";
        }
      }
    }
    placeStickers();
    paintPostcard();
    stats.textContent = t("passportStats", {
      items: view.items,
      itemTotal: itemCount(),
      flows: view.flows,
      flowTotal: flows.length,
    });
  }

  const postcardTo = { family: "postcardToFamily", grand: "postcardToGrand", teacher: "postcardToTeacher", self: "postcardToSelf" };

  function teachChoices() {
    const rows = [];
    for (const island of ordered) {
      if (!book.islands[island.id]) continue;
      (island.actions || []).forEach((action, index) => {
        const text = action.label || "";
        if (text) rows.push({ id: `${island.id}:${index}`, text });
      });
    }
    return rows;
  }

  function hidePostcardPreview() {
    if (postcardBlob) URL.revokeObjectURL(postcardBlob);
    postcardBlob = "";
    const preview = postcard.querySelector(".postcard-preview");
    preview.hidden = true;
    preview.removeAttribute("src");
    postcard.querySelector("[data-postcard=download]").hidden = true;
    postcard.querySelector("[data-postcard=share]").hidden = true;
  }

  function paintPostcard() {
    const button = $("postcard-go");
    const hint = $("postcard-hint");
    const seen = Object.keys(book.islands).length;
    if (button) {
      button.textContent = t("postcardGo");
      button.disabled = seen < 1;
    }
    if (hint) {
      hint.textContent = t("postcardNeed");
      hint.hidden = seen >= 1;
    }
    if (!postcard.hidden) fillPostcard();
  }

  function fillPostcard() {
    if (postcardLang && postcardLang !== getLang()) hidePostcardPreview();
    postcardLang = getLang();
    $("postcard-title").textContent = postcardKind === "certificate" ? t("postcardCertTitle") : t("postcardTitle");
    postcard.querySelector(".postcard-who legend").textContent = t("postcardWho");
    for (const input of postcard.querySelectorAll("[name=postcard-to]")) {
      input.parentElement.querySelector("span").textContent = t(postcardTo[input.value]);
      input.checked = input.value === postcardCard.to;
    }
    postcard.querySelector(".postcard-teach legend").textContent = t("postcardTeach");
    const lines = postcard.querySelector(".postcard-lines");
    const previous = postcard.querySelector("[name=postcard-line]:checked")?.value || "";
    const choices = teachChoices();
    lines.innerHTML = choices.map((row) => (
      `<label class="postcard-choice"><input type="radio" name="postcard-line" value="${esc(row.id)}"><span>${esc(row.text)}</span></label>`
    )).join("");
    const keep = previous ? lines.querySelector(`[value="${CSS.escape(previous)}"]`) : null;
    const first = keep || lines.querySelector("input");
    if (first) first.checked = true;
    const sign = $("postcard-sign");
    sign.value = postcardCard.sign;
    sign.setAttribute("aria-label", t("postcardSign"));
    postcard.querySelector(".postcard-sign small").textContent = t("postcardSignNote");
    postcard.querySelector("[data-postcard=make]").textContent = postcardKind === "certificate" ? t("postcardCert") : t("postcardMake");
    postcard.querySelector("[data-postcard=download]").textContent = t("postcardDownload");
    postcard.querySelector("[data-postcard=share]").textContent = t("postcardShare");
    postcard.querySelector("[data-postcard=close]").textContent = t("postcardClose");
    postcard.querySelector(".postcard-hold").textContent = t("postcardHold");
    postcard.querySelector(".postcard-hold").hidden = holdToSave() ? postcard.querySelector(".postcard-preview").hidden : true;
  }

  function holdMap(on) {
    const arcade = $("arcade");
    if (!on && arcade && !arcade.hidden) return;
    setPaused?.(on);
  }

  function closePostcard() {
    postcard.hidden = true;
    hidePostcardPreview();
    holdMap(false);
    if (postcardReturn && postcardReturn.isConnected) postcardReturn.focus();
  }

  function openPostcard(kind) {
    if (Object.keys(book.islands).length < 1) return;
    postcardKind = kind === "certificate" ? "certificate" : "card";
    postcardReturn = document.activeElement;
    hidePostcardPreview();
    fillPostcard();
    postcard.hidden = false;
    holdMap(true);
    (postcard.querySelector("[name=postcard-to]:checked") || postcard.querySelector("[name=postcard-to]"))?.focus();
  }

  function rememberPostcard() {
    postcardCard.sent += 1;
    postcardCard = savePostcard(postcardCard);
    if (markEgg(book, "mail")) paintPassport(false);
    else paintPassport(false);
  }

  async function makePostcard() {
    const choices = teachChoices();
    const pickedId = postcard.querySelector("[name=postcard-line]:checked")?.value || "";
    const picked = choices.find((row) => row.id === pickedId) || choices[0];
    if (!picked) return;
    const to = postcard.querySelector("[name=postcard-to]:checked")?.value || "family";
    const sign = $("postcard-sign").value.slice(0, 8);
    postcardCard.to = to;
    postcardCard.sign = sign;
    postcardCard = savePostcard(postcardCard);
    const date = cardDate(location.search);
    const canvas = document.createElement("canvas");
    await drawPostcard(canvas, {
      kind: postcardKind,
      greeting: t(postcardTo[to] || postcardTo.family),
      certTitle: t("postcardCertTitle"),
      patrol: t("postcardPatrol", { n: Object.keys(book.islands).length, k: game.total }),
      teachLead: t("postcardTeachLead"),
      line: picked.text,
      sign,
      date,
      footer: t("postcardFooter", { date: DATA_AS_OF }),
      url: t("postcardUrl"),
      islands: ordered.map((island) => ({
        id: island.id,
        no: island.no,
        nick: island.nick,
        accent: island.accent,
        col: island.col,
        row: island.row,
        visited: Boolean(book.islands[island.id]),
      })),
    });
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) return;
    if (postcardBlob) URL.revokeObjectURL(postcardBlob);
    postcardBlob = URL.createObjectURL(blob);
    const preview = postcard.querySelector(".postcard-preview");
    preview.src = postcardBlob;
    preview.alt = postcardKind === "certificate" ? t("postcardCertTitle") : t("postcardTitle");
    preview.hidden = false;
    preview.dataset.date = date;
    preview.dataset.kind = postcardKind;
    const name = `${postcardKind === "certificate" ? "pipi-certificate" : "pipi-postcard"}-${date}.png`;
    const download = postcard.querySelector("[data-postcard=download]");
    download.href = postcardBlob;
    download.download = name;
    const hold = holdToSave();
    download.hidden = hold;
    postcard.querySelector(".postcard-hold").hidden = !hold;
    const file = new File([blob], name, { type: "image/png" });
    const share = postcard.querySelector("[data-postcard=share]");
    let canShare = false;
    try { canShare = Boolean(navigator.canShare?.({ files: [file] })); } catch { canShare = false; }
    share.hidden = !canShare;
    share.dataset.fileName = name;
  }

  async function sharePostcard() {
    const preview = postcard.querySelector(".postcard-preview");
    if (!preview.src) return;
    const blob = await fetch(preview.src).then((res) => res.blob());
    const name = postcard.querySelector("[data-postcard=share]").dataset.fileName || "pipi-postcard.png";
    const file = new File([blob], name, { type: "image/png" });
    if (!navigator.canShare?.({ files: [file] })) return;
    try {
      await navigator.share({ files: [file] });
      rememberPostcard();
    } catch {
      /* The person closed the share sheet. */
    }
  }

  postcard.addEventListener("click", (event) => {
    const button = event.target.closest("[data-postcard]");
    if (!button) return;
    if (button.dataset.postcard === "close") closePostcard();
    else if (button.dataset.postcard === "make") makePostcard();
    else if (button.dataset.postcard === "download") rememberPostcard();
    else if (button.dataset.postcard === "share") sharePostcard();
  });
  postcard.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || postcard.hidden) return;
    event.preventDefault();
    closePostcard();
  });

  function paintPins() {
    const current = MISSIONS.find((row) => !book.missions[row.id]);
    const ping = Boolean(book.welcome) && current?.id === "m1";
    const themeId = board.theme?.island || "";
    for (const el of document.querySelectorAll(".pin")) {
      el.classList.toggle("stamped", Boolean(book.islands[el.dataset.island]));
      el.classList.toggle("ping", ping && el.dataset.island === "watch");
      el.classList.toggle("pin-season", el.dataset.island === themeId);
    }
  }

  function paintGuideCopy() {
    guide.querySelector("#guide-face").textContent = t("guideMark");
    guide.querySelector("#guide-title").textContent = t("guideTitle");
    guide.querySelector("#guide-say").textContent = pipiHome(seasonDate) === "summer" ? t("seasonSummerHello") : t("guideHello");
    guide.querySelector("#guide-go").textContent = t("guideGo");
    const capFace = $("caption-face");
    if (capFace) capFace.textContent = t("guideMark");
    if (!mile.hidden && mile.dataset.key) paintMile();
  }

  function showGuide() {
    const active = document.activeElement;
    lastFocus = active && active !== document.body ? active : null;
    guide.hidden = false;
    mission.hidden = true;
    paintGuideCopy();
    const titleCard = document.querySelector("#title-card");
    if (titleCard) {
      titleCard.classList.add("gone");
      titleCard.hidden = true;
    }
    $("guide-go").focus({ preventScroll: true });
  }

  function closeGuide() {
    if (guide.hidden) return;
    guide.hidden = true;
    $("help").focus({ preventScroll: true });
    showSeasonMile(false);
  }

  function paintMission() {
    const current = MISSIONS.find((row) => !book.missions[row.id]);
    const theme = board.theme;
    const seasonOpen = Boolean(theme) && !seasonCard.stickers[yearKey(seasonDate, theme.id)];
    const showMission = Boolean(book.welcome) && Boolean(current);
    mission.hidden = guide.hidden ? !(showMission || seasonOpen) : true;
    mission.dataset.id = current ? current.id : "";
    const line = mission.querySelector(".season-line");
    const rotator = mission.querySelector(".mission-rotator");
    if (line) {
      line.hidden = !seasonOpen;
      line.textContent = seasonOpen ? t(theme.taskKey, { year: String(seasonDate.getFullYear()) }) : "";
    }
    if (rotator) rotator.hidden = !showMission;
    if (!current) return;
    mission.querySelector(".mission-kicker").textContent = t("missionKicker");
    mission.querySelector(".mission-text").textContent = t(current.key);
  }

  function noteMosquito(value) {
    const q = String(value || "").toLowerCase();
    if (q.includes("蚊子") || q.includes("mosquito") || q.includes("蚊")) state.mosquito = true;
  }

  function notePipi(value) {
    const q = String(value || "").trim().toLowerCase();
    if (!q) return;
    const hit = q.includes("琵琵") || q.includes("黑面琵鷺") || q.includes("pipi") || q.includes("ピピ");
    if (!hit || !scene.flyPipi()) return;
    takeDex(noteEgg(dexCard, "pipi"), null);
    if (markEgg(book, "fly")) paintPassport(false);
    showMile("eggPipi");
  }

  function openFlock() {
    takeDex(noteEgg(dexCard, "flock"), null);
    if (markEgg(book, "flock")) paintPassport(false);
    showMile("eggFlock");
  }

  function noteFlock(value) {
    const q = String(value || "").trim().toLowerCase();
    if (!q) return;
    const hit = q.includes("候鳥") || q.includes("禽流感") || q.includes("雁鴨")
      || q.includes("avian") || q.includes("bird flu") || q.includes("渡り鳥");
    if (!hit) return;
    openFlock();
  }

  function firstSentence(text) {
    const raw = String(text || "").trim();
    const match = raw.match(/^[^。！？.!?]+[。！？.!?]?/);
    return match ? match[0] : raw;
  }

  function mileVars() {
    if (!mile.dataset.vars) return {};
    try {
      const parsed = JSON.parse(mile.dataset.vars);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }

  function mileWait(text) {
    const count = Array.from(text || "").length;
    const per = getLang() === "en" ? 55 : 160;
    return Math.min(9000, Math.max(3500, count * per));
  }

  function seasonBubble() {
    const theme = board.theme;
    if (!theme) return "";
    const year = String(seasonDate.getFullYear());
    const notes = board.notes.map((item) => t(seasonNoteKey(item, seasonDate), { year }));
    const gap = getLang() === "en" ? " " : "";
    return [t(theme.sayKey, { year }), ...notes].join(gap);
  }

  function mileCopy() {
    const key = mile.dataset.key;
    if (!key) return "";
    if (key === "say") {
      const island = byId.get(mile.dataset.ask);
      let text = firstSentence(island?.blurbKid || "");
      if (island?.id === "dengue") {
        const hint = t("eggSaucerHint");
        const gap = /[A-Za-z0-9.!?]$/.test(text) ? " " : "";
        text = `${text}${gap}${hint}`;
      }
      return text;
    }
    return t(key, mileVars());
  }

  function paintMile() {
    const key = mile.dataset.key;
    if (!key) return "";
    const text = key === "season" ? seasonBubble() : mileCopy();
    const action = key === "eggFlock"
      ? `<button type="button" class="btn btn--solid" data-flock-health>${esc(t("flockHealth"))}</button>`
      : key === "season"
        ? `<button type="button" class="btn btn--solid" data-season-look>${esc(t("seasonLook"))}</button>`
        : "";
    mile.classList.toggle("is-season", key === "season");
    mile.innerHTML = `<i class="caption-face">${esc(t("guideMark"))}</i><span>${esc(text)}</span>${action}`;
    return text;
  }

  function selectedIslandId() {
    const selected = state.selected;
    if (!selected) return null;
    if (selected.type === "island") return selected.id;
    if (selected.type === "item") return selected.islandId;
    return null;
  }

  function showSeasonMile(force) {
    const theme = board.theme;
    if (!theme) return;
    const key = yearKey(seasonDate, theme.id);
    if (!force && seasonCard.seen[key] === isoDate(seasonDate)) return;
    seasonCard.seen[key] = isoDate(seasonDate);
    seasonCard = saveSeason(seasonCard);
    mile.dataset.key = "season";
    mile.dataset.island = theme.island;
    delete mile.dataset.ask;
    delete mile.dataset.vars;
    mile.hidden = false;
    paintMile();
    window.clearTimeout(mileTimer);
    mileTimer = window.setTimeout(() => {
      mile.hidden = true;
      mile.classList.remove("is-season");
      flushChickQueue();
    }, 6000);
  }

  function grantSeason(silent) {
    const theme = board.theme;
    if (!theme) return false;
    const key = yearKey(seasonDate, theme.id);
    if (seasonCard.stickers[key] || !seasonDone(theme, book)) return false;
    seasonCard.stickers[key] = Date.now();
    seasonCard = saveSeason(seasonCard);
    paintPassport(false);
    paintMission();
    if (!silent && (mile.hidden || mile.dataset.key !== "season")) {
      showMile("seasonGot", { sticker: t(theme.stickerKey, { year: String(seasonDate.getFullYear()) }) });
    }
    return true;
  }

  function paintSeasonButton() {
    seasonBtn.hidden = !board.theme;
    seasonBtn.textContent = t("seasonGo");
    seasonBtn.setAttribute("aria-label", t("seasonGo"));
  }

  function motionStill() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function iconSvg(cell) {
    const icon = cell.icon;
    if (icon === "virus") {
      const body = cell.id === "entero" ? "#5aa86a" : "#d2694a";
      return `<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="11" fill="${body}"/><g stroke="#ffd0a8" stroke-width="3" stroke-linecap="round"><path d="M32 6v10M32 48v10M6 32h10M48 32h10M14 14l8 8M42 42l8 8M50 14l-8 8M14 50l8-8"/></g></svg>`;
    }
    if (icon === "spots") {
      return `<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="16" fill="#f2ede2"/><circle cx="24" cy="26" r="3" fill="#c45a3a"/><circle cx="36" cy="24" r="2.4" fill="#c45a3a"/><circle cx="40" cy="34" r="3" fill="#c45a3a"/><circle cx="28" cy="38" r="2.2" fill="#c45a3a"/><circle cx="34" cy="42" r="1.8" fill="#c45a3a"/></svg>`;
    }
    if (icon === "rod") {
      return `<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="18" y="26" width="28" height="12" rx="6" fill="#91bb70"/><path stroke="#e5ebd4" stroke-width="2" stroke-linecap="round" d="M46 28l10 2M46 32l12 1M46 36l10-1"/></svg>`;
    }
    if (icon === "mosquito" || icon === "round") {
      const belly = icon === "round" ? "#8a7a5c" : "#f2ede2";
      const dark = icon === "round" ? "#2a2026" : "#2a2630";
      const wing = icon === "round" ? "#8aa4b4" : "#dff3ff";
      const ry = icon === "round" ? 12 : 8;
      return `<svg viewBox="0 0 64 64" aria-hidden="true"><ellipse cx="18" cy="20" rx="12" ry="6" fill="${wing}" transform="rotate(-24 18 20)"/><ellipse cx="18" cy="44" rx="12" ry="6" fill="${wing}" transform="rotate(24 18 44)"/><ellipse cx="36" cy="32" rx="8" ry="${ry}" fill="${belly}"/><circle cx="22" cy="32" r="5" fill="${dark}"/><path stroke="${dark}" stroke-width="2" stroke-linecap="round" d="M16 32H8M30 40l-6 10M34 42l2 12M40 40l8 8"/></svg>`;
    }
    if (icon === "lantern") {
      return `<svg viewBox="0 0 64 64" aria-hidden="true"><path fill="#9a7d62" d="M24 14h16l-3 8H27z"/><path fill="#a67c52" d="M22 22h20l-3 24H25z"/><rect x="30" y="26" width="6" height="14" fill="#e7d3c4"/></svg>`;
    }
    if (icon === "rings") {
      return `<svg viewBox="0 0 64 64" aria-hidden="true"><ellipse cx="32" cy="40" rx="18" ry="7" fill="none" stroke="#7f9468" stroke-width="4"/><ellipse cx="32" cy="32" rx="14" ry="6" fill="none" stroke="#a67c52" stroke-width="4"/><ellipse cx="32" cy="24" rx="10" ry="5" fill="none" stroke="#7f9468" stroke-width="4"/></svg>`;
    }
    if (icon === "mite") {
      return `<svg viewBox="0 0 64 64" aria-hidden="true"><ellipse cx="34" cy="36" rx="10" ry="6" fill="#2a2026"/><circle cx="42" cy="32" r="2.5" fill="#8a7a5c"/></svg>`;
    }
    if (icon === "coil") {
      return `<svg viewBox="0 0 64 64" aria-hidden="true"><path fill="none" stroke="#91bb70" stroke-width="4" stroke-linecap="round" d="M16 40c6-14 26-14 32 0-6 10-26 10-32 0 4-8 18-8 22 0"/></svg>`;
    }
    if (icon === "flock") {
      return `<svg viewBox="0 0 64 64" aria-hidden="true"><path fill="none" stroke="#2a2630" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" d="M8 36l10-8 10 8M26 28l10-8 10 8M40 38l8-6 8 6"/></svg>`;
    }
    return `<svg viewBox="0 0 64 64" aria-hidden="true"><ellipse cx="30" cy="36" rx="10" ry="6" fill="#fbf8f2"/><path fill="#2a2630" d="M18 32c2-6 8-8 12-4 4-6 12-4 12 2-6 1-8 4-12 4s-8-2-12-2z"/><path fill="#2a2630" d="M16 34h-8l3 2z"/></svg>`;
  }

  function paintDexButton() {
    dexBtn.innerHTML = `${BOOK_ICON}<i class="dex-dot"${hasFresh(dexCard) ? "" : " hidden"}></i>`;
    dexBtn.setAttribute("aria-label", t("dexGo"));
  }

  function dexDoLines(cell) {
    if (cell.id === "aedes") return [actionLine("dengue"), actionLine("border")].filter(Boolean);
    if (cell.id === "measles") return [t("germDoMeasles")];
    if (cell.id === "dusk") return [t("germDoDusk")];
    if (cell.id === "flu" || cell.id === "entero" || cell.id === "tb") return [actionLine(cell.id)].filter(Boolean);
    if (cell.copy === "island") {
      const label = byId.get(cell.islandId)?.actions?.[0]?.label || "";
      return label ? [label] : [];
    }
    return [];
  }

  function dexWhatLines(cell) {
    if (cell.id === "aedes") return [t("germWhatDengue"), t("germWhatBorder")];
    if (cell.copy === "germ") {
      const suffix = { flu: "Flu", entero: "Entero", tb: "Tb", measles: "Measles", dusk: "Dusk" }[cell.id];
      return suffix ? [t(`germWhat${suffix}`)] : [];
    }
    if (cell.copy === "island") return [byId.get(cell.islandId)?.blurbKid || ""].filter(Boolean);
    if (cell.eggKey) return [t(cell.eggKey)];
    return [];
  }

  function dexHowLines(cell) {
    if (cell.id === "aedes") return [t("germHowDengue"), t("germHowBorder")];
    if (cell.copy !== "germ") return [];
    const suffix = { flu: "Flu", entero: "Entero", tb: "Tb", measles: "Measles", dusk: "Dusk" }[cell.id];
    return suffix ? [t(`germHow${suffix}`)] : [];
  }

  function dexDetail(cell) {
    if (!dexCard.seen[cell.id]) return `<p class="dex-clue">${esc(t(cell.clueKey))}</p>`;
    const group = GROUPS.find((item) => item.id === cell.group);
    const tag = group ? `<p class="dex-tag">${esc(t(group.nameKey))}</p>` : "";
    const note = cell.id === "flock" ? `<p class="dex-note">${esc(t("dexNotGerm"))}</p>` : "";
    const what = dexWhatLines(cell).map((line) => `<p>${esc(line)}</p>`).join("");
    const how = dexHowLines(cell);
    const howHtml = how.length ? `<p class="k">${esc(t("germHowLabel"))}</p>${how.map((line) => `<p>${esc(line)}</p>`).join("")}` : "";
    const dos = dexDoLines(cell);
    const doHtml = dos.length ? `<p class="k">${esc(t("germDoLabel"))}</p>${dos.map((line) => `<p>${esc(line)}</p>`).join("")}` : "";
    const whatHtml = cell.copy === "germ" || cell.copy === "island"
      ? `<p class="k">${esc(t("germWhatLabel"))}</p>${what}`
      : what;
    return `${tag}${note}<h3>${esc(t(cell.nameKey))}</h3>${whatHtml}${howHtml}${doHtml}`;
  }

  function cellClass(cell) {
    if (!dexCard.seen[cell.id]) return "dex-cell is-hide";
    if (cell.spots) return isGold(dexCard, cell.id) ? "dex-cell is-gold" : "dex-cell is-bronze";
    return "dex-cell is-open";
  }

  function paintDex() {
    dex.querySelector("#dex-title").textContent = t("dexTitle");
    dex.querySelector("[data-dex-close]").textContent = t("close");
    const grid = dex.querySelector(".dex-grid");
    const keep = document.activeElement?.classList?.contains("dex-cell") ? document.activeElement.dataset.dex : "";
    grid.innerHTML = CELLS.map((cell) => {
      const open = Boolean(dexCard.seen[cell.id]);
      const beat = Boolean(dexCard.beat[cell.id]);
      const label = open ? t(cell.nameKey) : t(cell.clueKey);
      const stamp = beat ? "" : " hidden";
      return `<button type="button" class="${cellClass(cell)}" data-dex="${esc(cell.id)}" aria-pressed="${cell.id === dexFocus}" aria-label="${esc(label)}"><span class="dex-ico">${iconSvg(cell)}</span><span class="dex-cap">${esc(open ? t(cell.nameKey) : t(cell.clueKey))}</span><span class="dex-stamp"${stamp}>${esc(t("dexBeat"))}</span></button>`;
    }).join("");
    const picked = CELLS.find((cell) => cell.id === dexFocus) || CELLS[0];
    dex.querySelector("#dex-detail").innerHTML = dexDetail(picked);
    const page = dex.querySelector("#dex-page");
    const done = allOpen(dexCard);
    page.hidden = !done;
    page.textContent = done ? `${t("dexPage")} ${t("dexDone")}` : "";
    if (keep) grid.querySelector(`[data-dex="${keep}"]`)?.focus();
  }

  function openDex() {
    dexCard = saveDex(markLooked(dexCard, Date.now()));
    paintDexButton();
    paintDex();
    dex.hidden = false;
    const first = dex.querySelector(".dex-cell");
    (first || dex.querySelector("[data-dex-close]")).focus();
  }

  function closeDex() {
    if (dex.hidden) return;
    dex.hidden = true;
    dexBtn.focus();
  }

  function flyDex(x, y) {
    if (motionStill() || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const fly = document.createElement("i");
    fly.className = "dex-fly";
    fly.setAttribute("aria-hidden", "true");
    const end = dexBtn.getBoundingClientRect();
    fly.style.left = `${x}px`;
    fly.style.top = `${y}px`;
    document.body.append(fly);
    const dx = end.left + end.width / 2 - x;
    const dy = end.top + end.height / 2 - y;
    const job = fly.animate(
      [
        { transform: "translate(0, 0) scale(1)", opacity: 1 },
        { transform: `translate(${dx}px, ${dy}px) scale(0.35)`, opacity: 0.15 },
      ],
      { duration: 400, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" },
    );
    const done = () => fly.remove();
    job.finished.then(done, done);
  }

  function takeDex(result, point) {
    if (!result.changed) return;
    let next = result.card;
    if (!dex.hidden) next = markLooked(next, Date.now());
    dexCard = saveDex(next);
    paintDexButton();
    paintPassport(false);
    if (!dex.hidden) paintDex();
    if (result.fresh) {
      playSfx("pop");
      flyDex(point?.x, point?.y);
    }
  }

  function openDexSticker(id) {
    const line = document.getElementById("sticker-line");
    if (!line || !readyGroups(dexCard).includes(id)) return;
    dexShown = id;
    seasonShown = "";
    stickerShown = "";
    line.hidden = false;
    const group = GROUPS.find((item) => item.id === id);
    line.textContent = group ? t(group.nameKey) : id;
    for (const button of document.querySelectorAll("#dex-row [data-dex-sticker]")) {
      button.setAttribute("aria-pressed", String(button.dataset.dexSticker === id));
    }
    for (const button of document.querySelectorAll("#season-row [data-season-sticker]")) {
      button.setAttribute("aria-pressed", "false");
    }
    for (const button of document.querySelectorAll("#sticker-row [data-sticker]")) {
      button.setAttribute("aria-pressed", "false");
    }
  }

  dex.addEventListener("click", (event) => {
    if (event.target === dex || event.target.closest("[data-dex-close]")) {
      closeDex();
      return;
    }
    const cellBtn = event.target.closest(".dex-cell");
    if (!cellBtn) return;
    dexFocus = cellBtn.dataset.dex;
    paintDex();
    dex.querySelector(`[data-dex="${dexFocus}"]`)?.focus();
  });
  dex.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeDex();
      return;
    }
    const cells = [...dex.querySelectorAll(".dex-cell")];
    const cols = window.matchMedia("(max-width: 700px)").matches ? 3 : 4;
    const index = cells.indexOf(document.activeElement);
    if (event.key === "ArrowRight" || event.key === "ArrowLeft" || event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (index < 0) return;
      event.preventDefault();
      const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : event.key === "ArrowDown" ? cols : -cols;
      cells[Math.max(0, Math.min(cells.length - 1, index + step))].focus();
      return;
    }
    if (event.key !== "Tab") return;
    const items = [dex.querySelector("[data-dex-close]"), ...cells].filter(Boolean);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  function showMile(key, vars) {
    mile.dataset.key = key;
    delete mile.dataset.ask;
    delete mile.dataset.island;
    if (vars) mile.dataset.vars = JSON.stringify(vars);
    else delete mile.dataset.vars;
    mile.hidden = false;
    const text = paintMile();
    window.clearTimeout(mileTimer);
    mileTimer = window.setTimeout(() => {
      mile.hidden = true;
      flushChickQueue();
    }, mileWait(text));
  }

  function showSay(islandId) {
    mile.dataset.key = "say";
    mile.dataset.ask = islandId;
    delete mile.dataset.vars;
    mile.hidden = false;
    const text = paintMile();
    window.clearTimeout(mileTimer);
    mileTimer = window.setTimeout(() => {
      mile.hidden = true;
      flushChickQueue();
    }, mileWait(text));
  }

  function noteNight(islandId) {
    if (!scene.syncPipi(state.minutes, islandId)) return false;
    if (markEgg(book, "night")) paintPassport(false);
    showMile("eggNight");
    return true;
  }

  const QUIZ_STOP = new Set("the and with your from that this when have been they them then into over also just than such only very more some what who where were was are for you not but its out after before about there their".split(" "));

  function quizSpans(text) {
    const spans = [];
    let start = -1;
    const isBreak = (ch) => "，。、；：！？,.!?;:「」『』\"'()（）【】 \t".includes(ch);
    for (let i = 0; i <= text.length; i += 1) {
      const brk = i === text.length || isBreak(text[i]);
      if (!brk && start < 0) start = i;
      if (brk && start >= 0) {
        const token = text.slice(start, i);
        if (token.length >= 2 && !token.includes("＿")) spans.push({ text: token, start, end: i });
        start = -1;
      }
    }
    return spans;
  }

  function quizKeywordOk(text) {
    if (/[\u3040-\u30ff\u3400-\u9fff]/.test(text)) return text.length >= 2 && text.length <= 16;
    if (!/[A-Za-z]/.test(text) || text.length < 4 || text.length > 16) return false;
    return !QUIZ_STOP.has(text.toLowerCase());
  }

  function quizDistractors(island, label, correct) {
    const found = [];
    const take = (rows) => {
      for (const action of rows) {
        for (const span of quizSpans(`${action.label || ""} ${action.detail || ""}`)) {
          if (!quizKeywordOk(span.text) || span.text === correct || label.includes(span.text)) continue;
          found.push(span.text);
        }
      }
    };
    take((island.actions ?? []).filter((action) => action.label !== label));
    if (found.length) return found;
    for (const other of islands) {
      if (other.id === island.id) continue;
      take(other.actions ?? []);
    }
    return found;
  }

  function makeQuiz(island) {
    const pool = [];
    for (const action of island.actions ?? []) {
      const label = action.label || "";
      for (const span of quizSpans(label)) {
        if (quizKeywordOk(span.text)) pool.push({ label, span });
      }
    }
    if (!pool.length) return null;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    const wrongs = quizDistractors(island, picked.label, picked.span.text);
    if (!wrongs.length) return null;
    const wrong = wrongs[Math.floor(Math.random() * wrongs.length)];
    const { start, end, text } = picked.span;
    return {
      prompt: `${picked.label.slice(0, start)}＿＿${picked.label.slice(end)}`,
      correct: text,
      wrong,
      label: picked.label,
    };
  }

  function openQuiz(islandId) {
    const island = byId.get(islandId);
    const row = sheet.querySelector(".ask-row");
    if (!island || !row) return;
    const quiz = makeQuiz(island);
    if (!quiz) return;
    row.querySelector(".quiz")?.remove();
    const choices = Math.random() < 0.5 ? [quiz.correct, quiz.wrong] : [quiz.wrong, quiz.correct];
    const box = document.createElement("div");
    box.className = "quiz";
    box.innerHTML = `<p class="quiz-q">${esc(quiz.prompt)}</p><div class="quiz-choices">${choices.map((text) => `<button type="button" class="btn" data-quiz-choice="${text === quiz.correct ? "right" : "wrong"}">${esc(text)}</button>`).join("")}</div><p class="quiz-note" role="status" hidden></p>`;
    row.append(box);
  }

  function answerQuiz(button) {
    const box = button.closest(".quiz");
    if (!box || box.dataset.answered) return;
    box.dataset.answered = "1";
    const right = button.dataset.quizChoice === "right";
    const note = box.querySelector(".quiz-note");
    if (note) {
      note.hidden = false;
      note.textContent = right ? `${t("quizRight")} ★` : t("quizWrong");
      note.classList.toggle("star", right);
    }
    if (right) button.append(document.createTextNode(" ★"));
    for (const choice of box.querySelectorAll("[data-quiz-choice]")) choice.disabled = true;
  }

  function noteSleep(islandId, nightShown) {
    if (nightShown || !islandId || slept) return;
    const island = byId.get(islandId);
    if (!island) return;
    const hour = state.minutes / 60;
    if (island.items.some((item) => hourCovers(item.hours, hour))) return;
    slept = true;
    showMile("eggSleep");
  }

  function hitHotline(prev, next) {
    if (!(next > prev) || !(prev < 1162)) return false;
    if (Math.floor(next) === 1162) return true;
    return next >= 1162 && next <= 1164 && next - prev <= 4;
  }

  function crossedDusk(prev, next) {
    if (!(next > prev)) return false;
    const prevHour = ((prev % 1440) + 1440) % 1440 / 60;
    const nextHour = ((next % 1440) + 1440) % 1440 / 60;
    return prevHour < 17 && nextHour >= 17;
  }

  function noteClockEggs(prev, next, nightShown) {
    const hotline = hitHotline(prev, next);
    if (hotline && markEgg(book, "hotline")) showMile("eggHotline");
    if (hotline || nightShown) return;
    if (crossedDusk(prev, next) && markEgg(book, "dusk")) showMile("eggDusk");
  }

  function playStamp() {
    document.dispatchEvent(new CustomEvent("cdc-cue", { detail: "stamp" }));
    playSfx("stamp");
  }

  function cancelStamp() {
    window.clearTimeout(stampTimer);
    stampTimer = 0;
  }

  function ribbonList() {
    return [...ordered].sort((a, b) => a.row - b.row || a.no.localeCompare(b.no)).map((island) => ({
      id: island.id,
      accent: island.accent,
      row: island.row,
    }));
  }

  function watchFirst(list) {
    const ids = list.map((island) => island.id);
    const at = ids.indexOf("watch");
    if (at > 0) {
      ids.splice(at, 1);
      ids.unshift("watch");
    }
    return ids;
  }

  function beginFinale() {
    cancelStamp();
    state.selected = null;
    scene.setHotItem?.(null);
    writeHash();
    renderList();
    renderSheet();
    paintRail();
    const list = ribbonList();
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    showMile(still ? "eggVoyageStill" : "eggVoyage");
    scene.celebrate(list, showGrad);
    scene.startVoyage(watchFirst(list));
  }

  function showGrad() {
    mission.hidden = true;
    modal.dataset.mode = "grad";
    $("modal-kicker").textContent = t("guideName");
    $("modal-title").textContent = t("gradTitle");
    const seals = ordered.map((island) => `<i class="seal" style="${toneStyle(island)}">${esc(island.pin)}</i>`).join("");
    const eggs = book.eggs || {};
    const stickerGot = STICKERS.filter(([id]) => eggs[id]).length;
    const stickerChips = STICKERS.map(([id, mark]) => (
      eggs[id]
        ? `<i class="sticker">${esc(t(mark))}</i>`
        : `<i class="sticker miss" aria-hidden="true">?</i>`
    )).join("");
    $("modal-body").innerHTML = `<div class="sheet-say"><div class="guide-face">${esc(t("guideMark"))}</div><p class="guide-say">${esc(t("chickFly"))}</p><p class="guide-say">${esc(t("gradBody"))}</p></div><div class="seals">${seals}</div><div class="grad-stickers" aria-label="${esc(t("stickerTotal", { n: stickerGot }))}">${stickerChips}</div><p>${esc(t("gradRepel", { n: game.total }))}</p><button type="button" class="btn btn--solid" data-certificate>${esc(t("postcardCert"))}</button>`;
    $("modal-next").textContent = t("gradAgain");
    $("modal-skip").hidden = false;
    $("modal-skip").textContent = t("home");
    $("modal-reset").hidden = false;
    $("modal-reset").textContent = t("gradReset");
    $("modal-dots").hidden = true;
    placeCoach();
    openModal();
  }

  function applyStamp(id) {
    const fresh = stampIsland(book, id);
    if (!fresh) return false;
    stampFreshId = id;
    paintPassport(true);
    paintPins();
    playStamp();
    const seen = Object.keys(book.islands).length;
    const mileKey = String(mile.dataset.key || "");
    const holdMile = !mile.hidden && (mileKey.startsWith("egg") || mileKey === "say" || mileKey === "season" || mileKey === "seasonGot");
    if ((seen === 1 || seen === 7) && !holdMile) showMile(seen === 1 ? "mile1" : "mile7");
    if (!chickCard.notes[id]) {
      chickCard.notes[id] = Date.now();
      saveChick(chickCard);
    }
    paintChick(true);
    queueChickBubble(`chick_${id}`);
    grantSeason(false);
    if (seen === 14 && !book.done) {
      book.done = true;
      savePassport(book);
      window.clearTimeout(finaleTimer);
      finaleTimer = window.setTimeout(beginFinale, 420);
    }
    return true;
  }

  function armStamp(id) {
    cancelStamp();
    stampTimer = window.setTimeout(() => {
      stampTimer = 0;
      if (selectedIslandId() !== id) return;
      if (applyStamp(id)) renderSheet();
      advanceMissions();
    }, 1500);
  }

  function missionUi() {
    return { minutes: state.minutes, mosquito: Boolean(state.mosquito) };
  }

  function advanceMissions() {
    if (flipping || !book.welcome) return;
    const current = MISSIONS.find((row) => !book.missions[row.id]);
    if (!current || !current.check(book, game, missionUi())) return;
    if (!markMission(book, current.id)) return;
    playSfx("mission");
    paintPins();
    const next = MISSIONS.find((row) => !book.missions[row.id]);
    flipping = true;
    mission.hidden = false;
    mission.querySelector(".mission-done").textContent = t("missionDone");
    mission.querySelector(".mission-next").textContent = next ? t(next.key) : t("gradTitle");
    mission.classList.remove("instant");
    mission.classList.add("flip");
    window.setTimeout(() => {
      mission.classList.add("instant");
      mission.classList.remove("flip");
      paintMission();
      paintPins();
      flipping = false;
      advanceMissions();
    }, 1320);
  }

  function buildFilters() {
    $("phase-buttons").innerHTML = phases.map((phase) => {
      const on = phase.id === state.phase;
      return `<button type="button" class="btn ${on ? "on" : ""}" data-phase="${phase.id}" aria-pressed="${on}">${esc(phase.label)}</button>`;
    }).join("");
    const allOn = state.pillars.size === 0;
    $("pillar-buttons").innerHTML = `<button type="button" class="btn ${allOn ? "on" : ""}" data-pillar="all" aria-pressed="${allOn}">${esc(t("allPillars"))}</button>` + pillars.map((pillar) => {
      const on = state.pillars.has(pillar.id);
      return `<button type="button" class="btn ${on ? "on" : ""}" data-pillar="${pillar.id}" aria-pressed="${on}" style="${toneStyle(pillar)}"><b>${esc(pillar.mark)}</b>${esc(pillar.name)}</button>`;
    }).join("");
  }

  function langName(code) {
    return t(code === "en" ? "langEn" : code === "ja" ? "langJa" : "langZh");
  }

  function paintLangButton() {
    const pop = $("lang-pop");
    const button = $("lang-btn");
    button.textContent = `${langName(getLang())} ▾`;
    button.setAttribute("aria-label", t("langLabel"));
    button.setAttribute("aria-expanded", String(!pop.hidden));
    pop.innerHTML = [["zh", "langZh"], ["en", "langEn"], ["ja", "langJa"]].map(([id, key]) => {
      const on = id === getLang();
      return `<button type="button" class="btn ${on ? "on" : ""}" data-lang="${id}" aria-pressed="${on}">${esc(t(key))}</button>`;
    }).join("");
  }

  function selectedIslandId() {
    if (state.selected?.type === "item") return state.selected.islandId;
    if (state.selected?.type === "island") return state.selected.id;
    return null;
  }

  function paintRail() {
    const picked = selectedIslandId();
    $("rail").innerHTML = ordered.map((island) => {
      const on = picked === island.id;
      return `<button type="button" class="btn ${on ? "on" : ""}" data-rail="${island.id}" data-name="${esc(island.nick)}" style="${toneStyle(island)}" aria-pressed="${on}" aria-label="${esc(island.nick)}">${esc(island.no)}</button>`;
    }).join("");
  }

  function syncDrawerButton() {
    const open = ledger.classList.contains("open") || ledger.classList.contains("half");
    const button = $("list");
    button.setAttribute("aria-controls", "ledger");
    button.setAttribute("aria-expanded", String(open));
  }

  function paintSound() {
    const button = $("sound");
    if (!button) return;
    const on = isOn();
    button.setAttribute("aria-pressed", String(on));
    button.setAttribute("aria-label", t("sound"));
    button.innerHTML = on ? SOUND_ON : SOUND_OFF;
  }

  const shiftGo = document.createElement("button");
  shiftGo.id = "shift-go";
  shiftGo.type = "button";
  shiftGo.className = "btn";
  shiftGo.hidden = true;
  const shiftBelt = document.createElement("section");
  shiftBelt.id = "shift-belt";
  shiftBelt.className = "shift-belt";
  shiftBelt.hidden = true;
  shiftBelt.setAttribute("aria-label", "");
  shiftBelt.innerHTML = `<p class="shift-read" id="shift-read"></p><div class="shift-pips" id="shift-pips"></div><div class="shift-tools" id="shift-tools"></div><p class="shift-rule" id="shift-rule"></p><p class="sr-only" id="shift-live" aria-live="polite"></p>`;
  const shiftResult = document.createElement("section");
  shiftResult.id = "shift-result";
  shiftResult.className = "shift-result";
  shiftResult.hidden = true;
  shiftResult.setAttribute("role", "dialog");
  shiftResult.setAttribute("aria-modal", "true");
  shiftResult.innerHTML = `<p class="shift-stars"></p><p class="shift-close"></p><button type="button" class="btn btn--solid" data-shift="close"></button>`;
  document.body.append(shiftGo, shiftBelt, shiftResult);
  const shiftTools = shiftBelt.querySelector("#shift-tools");
  const shiftPips = shiftBelt.querySelector("#shift-pips");
  const shiftRead = shiftBelt.querySelector("#shift-read");
  const shiftRule = shiftBelt.querySelector("#shift-rule");
  const shiftLive = shiftBelt.querySelector("#shift-live");
  let shiftEnds = 0;
  let shiftQuiz = false;
  let shiftClock = 0;
  let shiftTool = "";

  function paintShiftGo() {
    const busy = document.body.classList.contains("is-shift");
    shiftGo.hidden = busy || game.total < 3;
    shiftGo.textContent = t("arcadeShiftGo");
    shiftGo.setAttribute("aria-label", t("arcadeShiftGo"));
  }

  function paintShiftTools() {
    shiftBelt.setAttribute("aria-label", t("arcadeShiftRule"));
    shiftRule.textContent = shiftQuiz ? t("arcadeShiftQuiz") : t("arcadeShiftRule");
    shiftTools.innerHTML = BELT.map((item) => (
      `<button type="button" class="btn" data-tool="${item.id}" aria-pressed="${item.id === shiftTool ? "true" : "false"}">${esc(t(item.labelKey))}</button>`
    )).join("");
    shiftResult.querySelector("[data-shift=close]").textContent = t("gotIt");
  }

  function paintShiftPips(shields) {
    const n = Math.max(0, Math.min(SHIFT_SHIELDS, Number(shields) || 0));
    shiftPips.innerHTML = Array.from({ length: SHIFT_SHIELDS }, (_item, index) => (
      `<i class="${index < n ? "" : "off"}"></i>`
    )).join("");
    shiftPips.setAttribute("aria-label", t("arcadeShiftShields", { n }));
  }

  function paintShiftClock() {
    if (shiftQuiz) return;
    const left = Math.max(0, Math.ceil((shiftEnds - performance.now()) / 1000));
    shiftRead.textContent = t("arcadeSeconds", { n: left });
  }

  function selectShiftTool(tool) {
    shiftTool = tool;
    scene.setShiftTool(tool);
    for (const button of shiftTools.querySelectorAll("[data-tool]")) {
      button.setAttribute("aria-pressed", button.dataset.tool === tool ? "true" : "false");
    }
  }

  function closeShiftResult() {
    shiftResult.hidden = true;
    document.body.classList.remove("is-shift");
    paintShiftGo();
    measureSafe();
  }

  function showShiftResult(result) {
    const stars = shiftStars(result);
    record("shift", result.score, stars);
    paintPassport(false);
    const mark = "★".repeat(stars) + "☆".repeat(Math.max(0, 3 - stars));
    shiftResult.querySelector(".shift-stars").textContent = mark;
    shiftResult.querySelector(".shift-close").textContent = t("arcadeShiftClose");
    shiftResult.hidden = false;
    shiftResult.querySelector("[data-shift=close]").focus();
  }

  shiftGo.addEventListener("click", () => {
    shiftResult.hidden = true;
    clearSelection();
    scene.startShift();
  });
  shiftTools.addEventListener("click", (event) => {
    const button = event.target.closest("[data-tool]");
    if (!button) return;
    selectShiftTool(button.dataset.tool);
  });
  shiftResult.addEventListener("click", (event) => {
    if (event.target.closest("[data-shift=close]")) closeShiftResult();
  });
  scene.onShift((event) => {
    if (!event) return;
    if (event.type === "start") {
      shiftTool = "";
      shiftQuiz = Boolean(event.quiz);
      shiftEnds = performance.now() + (event.seconds || 0) * 1000;
      document.body.classList.add("is-shift");
      shiftBelt.hidden = false;
      shiftBelt.dataset.quiz = shiftQuiz ? "1" : "0";
      shiftResult.hidden = true;
      paintShiftGo();
      paintShiftTools();
      paintShiftPips(event.shields);
      if (shiftQuiz) shiftRead.textContent = t("arcadeShiftAsk", { n: 1, total: SHIFT_QUIZ });
      else paintShiftClock();
      if (shiftClock) clearInterval(shiftClock);
      shiftClock = shiftQuiz ? 0 : window.setInterval(paintShiftClock, 200);
      measureSafe();
      return;
    }
    if (event.type === "ask") {
      shiftRead.textContent = t("arcadeShiftAsk", { n: event.n, total: event.total });
      if (event.nameKey) shiftLive.textContent = t(event.nameKey);
      return;
    }
    if (event.type === "shield" || event.type === "score") {
      paintShiftPips(event.shields);
      return;
    }
    if (event.type === "need" && shiftLive) {
      shiftLive.textContent = t("arcadeShiftNeed");
      return;
    }
    if (event.type === "focus" && event.nameKey) {
      shiftLive.textContent = t(event.nameKey);
      return;
    }
    if (event.type === "end") {
      if (shiftClock) clearInterval(shiftClock);
      shiftClock = 0;
      shiftBelt.hidden = true;
      document.body.classList.remove("is-shift");
      paintShiftGo();
      showShiftResult(event.result);
      measureSafe();
    }
  });
  document.addEventListener("keydown", (event) => {
    if (shiftBelt.hidden) return;
    const tag = event.target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    if (event.key >= "1" && event.key <= "6") {
      const item = BELT[Number(event.key) - 1];
      if (!item) return;
      event.preventDefault();
      selectShiftTool(item.id);
      return;
    }
    if (event.key === "Tab") {
      event.preventDefault();
      const focused = scene.cycleShift(event.shiftKey ? -1 : 1);
      if (focused?.nameKey) shiftLive.textContent = t(focused.nameKey);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      scene.useShift();
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      scene.endShift("leave");
    }
  });

  function paintChrome() {
    if (shiftBelt) paintShiftTools();
    document.documentElement.lang = getLang() === "zh" ? "zh-Hant" : getLang();
    document.title = t("title");
    const description = document.querySelector('meta[name="description"]');
    if (description) description.content = t("description");
    $("brand-title").textContent = t("brandTitle");
    const badge = $("badge");
    badge.textContent = t("badge");
    badge.title = t("badgeLabel");
    badge.setAttribute("aria-label", t("badgeLabel"));
    $("disclaimer-short").textContent = t("disclaimerShort");
    $("disclaimer-peek").textContent = t("disclaimerShort");
    $("data-as-of").textContent = t("dataAsOf", { date: DATA_AS_OF });
    $("about").textContent = t("aboutTitle");
    $("compass-rose").querySelector("b").textContent = t("compass");
    $("compass-rose").parentElement.title = t("compassTitle");
    $("home").textContent = t("home");
    $("list").textContent = t("list");
    $("help").setAttribute("aria-label", t("help"));
    paintSound();
    $("hero-title").innerHTML = esc(t("heroTitle")).replaceAll("\n", "<br>");
    $("hero-lead").innerHTML = esc(t("heroLead")).replaceAll("\n", "<br>");
    search.placeholder = t("search");
    search.setAttribute("aria-label", t("searchLabel"));
    $("tab-life").textContent = t("tabLife");
    $("tab-islands").textContent = t("tabAll");
    $("tab-flows").textContent = t("tabFlows", { n: flows.length });
    $("tab-log").textContent = t("tabLog");
    $("tab-phase").textContent = t("tabPhase");
    $("tab-pillar").textContent = t("tabPillar");
    $("source-link").textContent = t("sourceLink");
    $("filter").textContent = t("filter");
    day.setAttribute("aria-label", t("dayLabel"));
    $("pillar-note").textContent = t("pillarNote");
    const phaseKicker = $("phase-kicker");
    if (phaseKicker) phaseKicker.textContent = t("panelPhase");
    const pillarKicker = $("pillar-kicker");
    if (pillarKicker) pillarKicker.textContent = t("panelPillar");
    $("rail")?.setAttribute("aria-label", t("tabIslands"));
    $("ledger")?.setAttribute("aria-label", t("ledgerTitle"));
    document.querySelector(".tools")?.setAttribute("aria-label", t("mapLabel"));
    $("view-btn")?.setAttribute("aria-label", t("viewMenu"));
    const veilText = $("veil-text");
    if (veilText) veilText.textContent = t("veil");
    const lostCard = $("gl-lost");
    if (lostCard) {
      const lostTitle = $("gl-lost-title");
      const lostBody = $("gl-lost-body");
      const lostReload = $("gl-lost-reload");
      const lostList = $("gl-lost-list");
      if (lostTitle) lostTitle.textContent = t("glLostTitle");
      if (lostBody) {
        const stuck = lostCard.dataset.stuck === "1";
        const boot = lostCard.dataset.mode === "boot";
        lostBody.textContent = stuck ? t("glLostStuck") : (boot ? t("glLostBoot") : t("glLostBody"));
      }
      if (lostReload) lostReload.textContent = t("glLostReload");
      if (lostList) lostList.textContent = t("glLostList");
    }
    paintScore();
    if (toastInfo && !toast.hidden) showToast(toastInfo);
    $("c")?.setAttribute("role", "img");
    $("c")?.setAttribute("aria-label", t("canvas"));
    document.querySelector(".tabs")?.setAttribute("aria-label", t("tabsLabel"));
    paintLangButton();
    for (const button of document.querySelectorAll("[data-toggle]")) {
      const key = toggleKey[button.dataset.toggle];
      if (!key) continue;
      if (button.id === "bird") button.setAttribute("aria-label", t(key));
      else button.textContent = t(key);
    }
    paintTicks();
    paintChapter();
    buildFilters();
    paintRail();
    paintPassport(false);
    paintGuideCopy();
    paintSeasonButton();
    paintDexButton();
    if (!dex.hidden) paintDex();
    paintMission();
    syncDrawerButton();
    markTabs(activeTabMark());
    armFactLine();
  }

  const factMedia = window.matchMedia("(prefers-reduced-motion: reduce)");
  let factIndex = 0;
  let factTimer = 0;
  function paintFactLine() {
    const button = $("fact-tick");
    const island = ordered[factIndex];
    if (!button || !island) return;
    button.dataset.island = island.id;
    button.querySelector("b").textContent = t("didYouKnow");
    button.querySelector("span").textContent = island.fact;
  }
  function armFactLine() {
    if (factTimer) clearInterval(factTimer);
    factTimer = 0;
    if (!ordered.length) return;
    if (factMedia.matches) factIndex = 0;
    if (factIndex >= ordered.length) factIndex = 0;
    paintFactLine();
    if (factMedia.matches || ordered.length < 2) return;
    factTimer = setInterval(() => {
      let next = factIndex;
      while (next === factIndex) next = Math.floor(Math.random() * ordered.length);
      factIndex = next;
      paintFactLine();
    }, 8000);
  }

  function writeHash() {
    const params = new URLSearchParams();
    const selected = state.selected;
    if (selected?.type === "island") params.set("island", selected.id);
    if (selected?.type === "item") {
      params.set("island", selected.islandId);
      params.set("item", selected.itemId);
    }
    if (selected?.type === "flow") params.set("flow", selected.id);
    const next = params.toString();
    history.replaceState(null, "", next ? `#${next}` : location.pathname + location.search);
  }

  function paintClock() {
    const note = dayNote(state.minutes);
    const hour = state.minutes / 60;
    const awake = islands.filter((island) => island.items.some((item) => hourCovers(item.hours, hour))).length;
    clock.textContent = fmt(state.minutes);
    const nextMinute = String(Math.floor(state.minutes));
    if (day.value !== nextMinute) day.value = nextMinute;
    const titled = /[。！？!?]$/.test(note.title);
    const gap = titled ? (getLang() === "en" ? " " : "") : (getLang() === "en" ? ". " : "。");
    const capFace = $("caption-face");
    if (capFace) capFace.textContent = t("guideMark");
    dayNoteEl.textContent = `${t("chapterBy")}${note.title}${gap}${note.text}`;
    status.textContent = t("onDuty", { n: awake });
    const prevMinutes = clockSeen;
    scene.setMinutes(state.minutes);
    const nightShown = noteNight(selectedIslandId());
    noteClockEggs(prevMinutes, state.minutes, nightShown);
    clockSeen = state.minutes;
    paintTicks();
    const theme = themeFromMinutes(state.minutes);
    document.documentElement.dataset.theme = theme;
    const themeColor = { morning: "#fbe3c8", noon: "#dff3f6", evening: "#3b2a5c", night: "#0b1426" };
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = themeColor[theme];
    pokeCaption();
    advanceMissions();
  }

  let lastTrigger = null;

  function rememberTrigger(node) {
    const button = node?.closest?.("button");
    if (!button) return;
    if (tree.contains(button)) {
      if (button.dataset.item) lastTrigger = { root: "tree", selector: `[data-item="${CSS.escape(button.dataset.item)}"]` };
      else if (button.dataset.flow) lastTrigger = { root: "tree", selector: `[data-flow="${CSS.escape(button.dataset.flow)}"]` };
      else if (button.classList.contains("head") && button.dataset.island) lastTrigger = { root: "tree", selector: `.head[data-island="${CSS.escape(button.dataset.island)}"]` };
      else if (button.dataset.scenario) lastTrigger = { root: "tree", selector: `[data-scenario="${CSS.escape(button.dataset.scenario)}"]` };
      return;
    }
    if (button.dataset.rail && $("rail")?.contains(button)) {
      lastTrigger = { root: "rail", selector: `[data-rail="${CSS.escape(button.dataset.rail)}"]` };
    }
  }

  function listFocusKey() {
    const current = document.activeElement;
    if (!current || !tree.contains(current)) return null;
    if (current.dataset.item) return `[data-item="${CSS.escape(current.dataset.item)}"]`;
    if (current.dataset.flow) return `[data-flow="${CSS.escape(current.dataset.flow)}"]`;
    if (current.classList.contains("head") && current.dataset.island) return `.head[data-island="${CSS.escape(current.dataset.island)}"]`;
    if (current.dataset.scenario) return `[data-scenario="${CSS.escape(current.dataset.scenario)}"]`;
    return null;
  }

  function restoreListFocus(key) {
    if (!key) return;
    tree.querySelector(key)?.focus({ preventScroll: true });
  }

  function sayStatus(text) {
    const el = $("sr-status");
    if (!el) return;
    const next = text || "";
    if (el.textContent === next) {
      el.textContent = "";
      requestAnimationFrame(() => { el.textContent = next; });
      return;
    }
    el.textContent = next;
  }

  function selectedLabel() {
    const selected = state.selected;
    if (!selected) return "";
    if (selected.type === "flow") return selected.flow.kidTitle || selected.flow.title;
    const id = selected.type === "item" ? selected.islandId : selected.id;
    return byId.get(id)?.nick || "";
  }

  function announceSelection() {
    const name = selectedLabel();
    if (name) sayStatus(t("selectedName", { name }));
  }

  function announceSearch() {
    const query = state.query.trim();
    if (!query || state.tab === "log") {
      sayStatus("");
      return;
    }
    if (state.tab === "flows") {
      sayStatus(t("foundFlows", { n: tree.querySelectorAll("[data-flow]").length }));
      return;
    }
    sayStatus(t("foundIslands", { n: tree.querySelectorAll(".island").length }));
  }

  function focusSheetHeading() {
    const title = sheet.querySelector("h2");
    if (!title) return;
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
  }

  function focusSheetIfNeeded(event) {
    const keyboard = !!event && event.detail === 0;
    const covered = window.matchMedia("(max-width: 980px)").matches;
    if (!keyboard && !covered) return;
    focusSheetHeading();
  }

  function renderList() {
    const focusKey = listFocusKey();
    const q = state.query.trim().toLowerCase().replace(/\s+/g, "");
    if (state.tab === "flows") {
      const rows = flows.filter((flow) => !q || [flow.title, flow.kidTitle, flow.text, flow.kid, flow.carried, flow._alias, byId.get(flow.a).name, byId.get(flow.b).name, byId.get(flow.a).nick, byId.get(flow.b).nick].join(" ").toLowerCase().replace(/\s+/g, "").includes(q));
      tree.innerHTML = rows.length ? rows.map((flow) => {
        const on = state.selected?.type === "flow" && state.selected.id === flow.id;
        return `<button type="button" class="btn flow ${on ? "on" : ""}" data-flow="${flow.id}"><b>${esc(flow.kidTitle || flow.title)}</b><span>${esc(byId.get(flow.a).nick)} → ${esc(byId.get(flow.b).nick)}</span><small>${esc(t("carry", { what: flow.carried }))}</small></button>`;
      }).join("") : `<p class="empty">${esc(t("emptyFlow"))}</p>`;
      restoreListFocus(focusKey);
      return;
    }
    if (state.tab === "log") {
      tree.innerHTML = state.log.length
        ? `<ol class="loglist">${state.log.map((row) => `<li><time>${esc(row.time)}</time>${esc(row.text)}</li>`).join("")}</ol>`
        : `<p class="empty">${esc(t("emptyLog"))}</p>`;
      restoreListFocus(focusKey);
      return;
    }
    if (state.tab === "life" && !q) {
      const buttons = scenarios.map((scenario) => {
        const on = state.scenario === scenario.id;
        return `<button type="button" class="btn scenario${on ? " on" : ""}" data-scenario="${scenario.id}">${SCENARIO_ICON[scenario.icon] ?? ""}<span>${esc(t(SCENARIO_KEY[scenario.id]))}</span></button>`;
      }).join("");
      const behind = backstageIds.map((id) => islandCard(byId.get(id))).join("");
      tree.innerHTML = `<p class="scenario-lead">${esc(t("scenarioLead"))}</p><div class="scenarios">${buttons}</div><h3 class="backstage-title">${esc(t("backstage"))}</h3>${behind}`;
      restoreListFocus(focusKey);
      return;
    }
    const cards = ordered.filter((island) => {
      if (!q) return true;
      const blob = [island.name, island.nick, island.pin, island.blurb, island.blurbKid, island.source, ...island.items.flatMap((item) => [item.name, item.kidName, item.detail, item.kid, ...(item.keywords ?? [])])].join(" ").toLowerCase().replace(/\s+/g, "");
      return blob.includes(q);
    });
    tree.innerHTML = cards.length ? cards.map((island) => islandCard(island)).join("") : emptySearch();
    restoreListFocus(focusKey);
  }

  function islandCard(island) {
    const open = state.selected && ((state.selected.type === "island" && state.selected.id === island.id) || (state.selected.type === "item" && state.selected.islandId === island.id) || (state.selected.type === "flow" && (state.selected.flow.a === island.id || state.selected.flow.b === island.id)));
    const items = island.items.map((item) => {
      const on = state.selected?.type === "item" && state.selected.itemId === item.id;
      return `<button type="button" class="btn sub ${on ? "on" : ""}" data-item="${item.id}" data-island="${island.id}"><span>${esc(item.kidName || item.name)}</span><small>${esc(phaseLabel[item.phase])}</small></button>`;
    }).join("");
    return `<section class="island ${open ? "open" : ""}"><button type="button" class="btn head ${open ? "on" : ""}" data-island="${island.id}" aria-expanded="${open ? "true" : "false"}"><i style="${toneStyle(island)}">${esc(island.no)}</i><span><b>${esc(island.nick)}</b><small class="official">${esc(island.name)}</small></span></button><div class="subs">${items}</div></section>`;
  }

  function emptySearch() {
    const tries = ["mosq", "travel", "shot"].map((id) => {
      const scenario = scenarios.find((item) => item.id === id);
      return `<button type="button" class="btn scenario" data-scenario="${id}">${SCENARIO_ICON[scenario.icon] ?? ""}<span>${esc(t(SCENARIO_KEY[id]))}</span></button>`;
    }).join("");
    return `<div class="empty-search"><p class="empty">${esc(t("emptyTry"))}</p><div class="scenarios">${tries}</div></div>`;
  }

  let personTimer = 0;

  function personStatus(info) {
    if (info.ambient) return t("personStay", { name: info.placeName });
    if (info.handing) return t("personHandoff", { name: info.placeName });
    return t("personGoing", { name: info.placeName });
  }

  function dismissPerson() {
    state.person = null;
    if (personTimer) {
      clearInterval(personTimer);
      personTimer = 0;
    }
    scene.clearPersonFocus?.();
  }

  function closePerson() {
    dismissPerson();
    renderSheet();
  }

  function closeGerm() {
    state.germ = null;
    germ.hidden = true;
    germ.innerHTML = "";
  }

  function renderGerm() {
    const info = state.germ;
    if (!info) return;
    const live = scene.threatInfo(info.index) || info;
    const suffix = germSuffix[live.key] || germSuffix[live.islandId];
    if (!suffix) return;
    germ.hidden = false;
    const doLine = live.key === "dusk" ? t("germDoDusk") : live.key === "measles" ? t("germDoMeasles") : actionLine(live.islandId);
    germ.innerHTML = `<button type="button" class="btn x" data-germ-close aria-label="${esc(t("close"))}">×</button><p class="k">${esc(t("germWhatLabel"))}</p><p>${esc(t(`germWhat${suffix}`))}</p><p class="k">${esc(t("germHowLabel"))}</p><p>${esc(t(`germHow${suffix}`))}</p><p class="k">${esc(t("germDoLabel"))}</p><p class="do">${esc(doLine)}</p>`;
    placeGerm(live);
  }

  function placeGerm(point) {
    const margin = 8;
    const viewW = window.innerWidth;
    const viewH = window.innerHeight;
    if (!point || !Number.isFinite(point.x)) {
      germ.style.left = "";
      germ.style.right = "";
      germ.style.top = "";
      germ.style.width = "";
      return;
    }
    const roomLeft = Math.max(0, point.x - margin * 2);
    const roomRight = Math.max(0, viewW - point.x - margin * 2);
    const onLeft = roomLeft >= roomRight;
    const room = onLeft ? roomLeft : roomRight;
    const width = Math.max(148, Math.min(viewW <= 980 ? 220 : 280, room - 12));
    const left = onLeft ? margin : Math.max(margin, viewW - margin - width);
    let top = viewW <= 980 ? 64 : 88;
    const cardH = Math.min(320, Math.max(120, viewH - top - margin));
    const covers = point.y >= top && point.y <= top + cardH && point.x >= left && point.x <= left + width;
    if (covers) {
      const below = point.y + 28;
      const above = point.y - cardH - 28;
      top = below + cardH < viewH - margin ? below : Math.max(margin, above);
    }
    germ.style.right = "auto";
    germ.style.width = `${Math.round(width)}px`;
    germ.style.left = `${Math.round(left)}px`;
    germ.style.top = `${Math.round(top)}px`;
  }

  function openGerm(index) {
    const info = scene.threatInfo(index);
    if (!info) return;
    dismissPerson();
    state.germ = info;
    renderGerm();
  }

  function paintPersonLive() {
    if (!state.person) return;
    const info = scene.personInfo(state.person.index);
    if (!info) return;
    state.person = info;
    const bar = sheet.querySelector(".person-bar span");
    const pct = sheet.querySelector(".person-pct");
    const status = sheet.querySelector(".person-status span");
    const n = Math.round(info.progress * 100);
    if (bar) bar.style.width = `${n}%`;
    if (pct) pct.textContent = t("personProgress", { n });
    if (status) status.textContent = personStatus(info);
  }

  function renderPerson(info) {
    document.body.classList.add("detail");
    sheet.hidden = false;
    const carried = info.carried || t(info.carryKey || "carrySit");
    const n = Math.round(info.progress * 100);
    const photo = scene.personPortrait(info.index) || "";
    const diaryPages = pagesForRole(roleFromKey(info.roleKey));
    const diarySeen = diaryPages.length ? `<p class="person-diary">${esc(t("diarySeen", { pages: diaryPages.join("、") }))}</p>` : "";
    sheet.innerHTML = `<button type="button" class="btn x" data-close aria-label="${esc(t("close"))}">×</button><img class="person-photo" width="160" height="160" alt="${esc(t(info.roleKey))}" ${photo ? `src="${photo}"` : ""}><p class="eyebrow">${esc(info.flowTitle || "")}</p><h2>${esc(t(info.roleKey))}</h2><p class="person-line">${esc(t(info.lineKey))}</p>${diarySeen}<div class="person-cells"><div style="--c:${esc(info.toAccent)}">${esc(t("personSending", { what: carried }))}</div><div style="--c:${esc(info.fromAccent)}">${esc(t("personFrom", { name: info.fromName }))}</div><div style="--c:${esc(info.toAccent)}">${esc(t("personTo", { name: info.toName }))}</div></div><p class="person-status"><i class="breathe"></i><span>${esc(personStatus(info))}</span></p><div class="person-bar"><span style="width:${n}%"></span></div><p class="person-pct">${esc(t("personProgress", { n }))}</p>`;
    measureSafe();
  }

  function openPerson(index) {
    const info = scene.personInfo(index);
    if (!info) return;
    closeGerm();
    state.person = info;
    scene.focusPerson(index);
    if (info.flowId) scene.markFlow(info.flowId);
    renderPerson(info);
    if (personTimer) clearInterval(personTimer);
    personTimer = setInterval(paintPersonLive, 250);
  }

  function renderSheet() {
    const keep = sheet.contains(document.activeElement);
    if (state.person) {
      const info = scene.personInfo(state.person.index) || state.person;
      state.person = info;
      renderPerson(info);
      if (keep) focusSheetHeading();
      return;
    }
    const selected = state.selected;
    if (!selected) {
      sheet.hidden = true;
      document.body.classList.remove("detail");
      measureSafe();
      return;
    }
    document.body.classList.add("detail");
    sheet.hidden = false;
    if (selected.type === "flow") {
      const flow = selected.flow;
      sheet.innerHTML = `<button type="button" class="btn x" data-close aria-label="${esc(t("close"))}">×</button><p class="eyebrow">${esc(t("flowEyebrow"))}</p><h2>${esc(flow.kidTitle || flow.title)}</h2><p class="route">${esc(byId.get(flow.a).nick)} → ${esc(byId.get(flow.b).nick)}</p><p>${esc(flow.kid || flow.text)}</p><p class="carried">${esc(t("carried", { what: flow.carried }))}</p><details class="adult"><summary>${esc(t("adultSummary"))}</summary><p><b>${esc(flow.title)}</b></p><p>${esc(flow.text)}</p></details>`;
      if (keep) focusSheetHeading();
      return;
    }
    const island = byId.get(selected.type === "item" ? selected.islandId : selected.id);
    const related = flows.filter((flow) => flow.a === island.id || flow.b === island.id);
    const items = island.items.map((item) => {
      const on = selected.type === "item" && selected.itemId === item.id;
      return `<button type="button" class="btn detail-item ${on ? "on" : ""}" data-item="${item.id}" data-island="${island.id}"><span><b>${esc(item.kidName || item.name)}</b></span><em>${esc(item.kid)}</em></button>`;
    }).join("");
    const links = related.map((flow) => `<button type="button" class="btn" data-flow="${flow.id}">${esc(flow.kidTitle || flow.title)}</button>`).join("");
    const actions = (island.actions ?? []).map((action) => {
      const icon = action.icon === "phone" ? ICON_PHONE : ICON_CHECK;
      const body = `<span><b>${esc(action.label)}</b>${action.detail ? `<small>${esc(action.detail)}</small>` : ""}</span>`;
      const inner = `${icon}${body}`;
      return action.href
        ? `<li><a href="${esc(action.href)}">${inner}</a></li>`
        : `<li><div class="act">${inner}</div></li>`;
    }).join("");
    const adultItems = island.items.map((item) => `<p><b>${esc(item.name)}</b><small>${esc(phaseLabel[item.phase])}</small><br>${esc(item.detail)}</p>`).join("");
    const fresh = stampFreshId === island.id;
    const seal = book.islands[island.id]
      ? `<i class="stamp${fresh ? " fresh" : ""}" style="${toneStyle(island)}">${esc(t("stampLabel"))}</i>`
      : "";
    const say = island.say
      ? `<div class="sheet-say"><div class="guide-face">${esc(t("guideMark"))}</div><p class="guide-say">${esc(island.say)}</p></div>`
      : "";
    sheet.style.setProperty("--c", island.accent);
    const whySources = importRoutes.map((route) => `<li><a href="${esc(route.source)}" target="_blank" rel="noopener noreferrer">${esc(route.label[getLang()] || route.label.zh)}</a></li>`).join("");
    const why = island.id === "border"
      ? `<section class="why-west"><h3>${esc(t("whyTitle"))}</h3><p>${esc(t("whyLead"))}</p><p>${esc(t("whyDo"))}</p><p>${esc(t("whyYou"))}</p></section>`
      : "";
    const whyAdult = island.id === "border" ? `<ul class="why-src">${whySources}</ul>` : "";
    const challengeKey = island.id === "dengue" ? "water" : island.id === "flu" ? "sneeze" : island.id === "amr" ? "rx" : island.id === "tb" ? "dots" : island.id === "entero" ? "wash" : "";
    const earned = challengeKey ? (bestOf(challengeKey)?.stars || 0) : 0;
    const challengeGo = challengeKey === "sneeze" ? "arcadeSneezeGo" : challengeKey === "rx" ? "arcadeRxGo" : challengeKey === "dots" ? "arcadeDotsGo" : challengeKey === "wash" ? "arcadeWashGo" : "arcadeWaterGo";
    const challenge = challengeKey
      ? `<div class="challenge-row"><button type="button" class="btn challenge" data-challenge="${challengeKey}">${esc(t(challengeGo))}</button><span class="challenge-stars" aria-label="${esc(t("arcadeStars", { n: earned }))}">${"★".repeat(earned)}${"☆".repeat(3 - earned)}</span></div>`
      : "";
    const homeBlock = homeCardHtml({
      island,
      home: homeCard,
      now: Date.now(),
      date: seasonDate,
      signing: homeSigning,
      stamped: Boolean(book.islands[island.id]),
    });
    const diaryMark = book.islands[island.id]
      ? `<button type="button" class="diary-mark" data-diary="${esc(island.id)}">${esc(t("diaryMark", { n: pageNo(island.id) }))}${diaryCard.read[island.id] ? "" : `<i class="diary-dot" aria-hidden="true"></i>`}</button>`
      : "";
    const body = `<button type="button" class="btn x" data-close aria-label="${esc(t("close"))}">×</button>${diaryMark}${seal}<p class="eyebrow">${esc(island.no)}　${pillarChips(island.pillars)}</p><div class="sheet-name"><h2>${esc(island.nick)}</h2></div><section class="todo"><h3>${esc(t("youCan"))}</h3><ol>${actions}</ol></section>${homeBlock}<div class="ask-row"><button type="button" class="btn ask" data-ask="${esc(island.id)}">${esc(t("askPipi"))}</button></div>${challenge}${why}<p class="official">${esc(island.name)}</p>${say}<aside class="fact"><h3>${esc(t("didYouKnow"))}</h3><p>${esc(island.fact)}</p></aside><p class="kid-blurb">${esc(island.blurbKid)}</p><div class="detail-items">${items}</div><h3 class="out-title">${esc(t("outTitle"))}</h3><div class="related">${links}</div><details class="adult"><summary>${esc(t("adultSummary"))}</summary><p class="asof">${esc(t("dataAsOf", { date: DATA_AS_OF }))}</p><p>${esc(island.blurb)}</p><p class="source">${linkedSource(island)}</p><div class="adult-items">${adultItems}</div>${whyAdult}<p class="jump"><a href="${esc(island.href)}" target="_blank" rel="noopener noreferrer">${esc(island.hrefLabel)}</a></p></details>`;
    sheet.innerHTML = `<div class="sheet-scroll">${body}</div><a class="hotline" href="tel:1922">${ICON_PHONE}<span>${esc(t("hotline"))}</span></a>`;
    if (fresh) {
      stampFreshId = null;
      sheet.classList.remove("bump");
      void sheet.offsetWidth;
      sheet.classList.add("bump");
    }
    const current = sheet.querySelector(".detail-item.on");
    current?.scrollIntoView({ block: "nearest" });
    if (keep) focusSheetHeading();
    measureSafe();
  }

  function selectScenario(id, event) {
    const scenario = scenarios.find((item) => item.id === id);
    if (!scenario) return;
    const first = scenario.islands[0];
    playSfx("select");
    dismissPerson();
    closeGerm();
    state.scenario = id;
    state.selected = { type: "island", id: first };
    scene.focusIslands(scenario.islands);
    scene.setSpotlight(scenario.islands);
    scene.setHotItem(null);
    writeHash();
    renderList();
    renderSheet();
    paintRail();
    armStamp(first);
    advanceMissions();
    noteSleep(first, noteNight(first));
    focusSheetIfNeeded(event);
    announceSelection();
  }

  function selectIsland(id, event) {
    if (!byId.has(id)) return;
    state.scenario = null;
    playSfx("select");
    dismissPerson();
    closeGerm();
    state.selected = { type: "island", id };
    scene.focusIslands([id]);
    scene.setHotItem(null);
    writeHash();
    renderList();
    renderSheet();
    paintRail();
    armStamp(id);
    advanceMissions();
    noteSleep(id, noteNight(id));
    focusSheetIfNeeded(event);
    announceSelection();
  }

  function selectItem(islandId, itemId, event) {
    const island = byId.get(islandId);
    if (!island?.items.some((item) => item.id === itemId)) return;
    state.scenario = null;
    playSfx("item");
    dismissPerson();
    closeGerm();
    cancelStamp();
    state.selected = { type: "item", islandId, itemId };
    scene.focusIslands([islandId]);
    noteGrownFind(itemId);
    scene.setHotItem(itemId);
    writeHash();
    if (stampItem(book, itemId)) paintPassport(false);
    applyStamp(islandId);
    renderList();
    renderSheet();
    paintRail();
    advanceMissions();
    noteSleep(islandId, noteNight(islandId));
    focusSheetIfNeeded(event);
    announceSelection();
  }

  function selectFlow(id, event) {
    const flow = flows.find((item) => item.id === id);
    if (!flow) return;
    state.scenario = null;
    dismissPerson();
    closeGerm();
    cancelStamp();
    state.selected = { type: "flow", id, flow };
    scene.syncPipi(state.minutes, null);
    const rode = event ? scene.rideFlow(id) : false;
    if (!event || rode === false) scene.focusIslands([flow.a, flow.b]);
    scene.setHotItem(null);
    writeHash();
    if (stampFlow(book, id)) paintPassport(false);
    renderList();
    renderSheet();
    paintRail();
    advanceMissions();
    focusSheetIfNeeded(event);
    announceSelection();
  }

  function clearSelection() {
    const active = document.activeElement;
    const returnFocus = !active || active === document.body || active === document.documentElement || sheet.contains(active);
    dismissPerson();
    closeGerm();
    cancelStamp();
    state.scenario = null;
    state.selected = null;
    scene.syncPipi(state.minutes, null);
    scene.overview();
    scene.setHotItem(null);
    writeHash();
    renderList();
    renderSheet();
    paintRail();
    if (!returnFocus || !lastTrigger) return;
    const root = lastTrigger.root === "rail" ? $("rail") : tree;
    root?.querySelector(lastTrigger.selector)?.focus({ preventScroll: true });
  }

  function paintTicks() {
    const host = $("chapter-ticks");
    if (!host) return;
    const decorative = window.matchMedia("(pointer: coarse)").matches;
    const want = decorative ? "SPAN" : "BUTTON";
    if (host.childElementCount !== dayNotes.length || host.firstElementChild?.tagName !== want) {
      host.innerHTML = dayNotes.map((_note, index) => (
        decorative
          ? `<span class="tick" aria-hidden="true"></span>`
          : `<button type="button" class="btn tick" data-chapter="${index}"></button>`
      )).join("");
    }
    const current = dayNote(state.minutes);
    dayNotes.forEach((note, index) => {
      const mark = host.children[index];
      const on = current === note;
      mark.style.left = `${(note.from / 24) * 100}%`;
      mark.classList.toggle("on", on);
      if (decorative) return;
      mark.setAttribute("aria-label", note.title);
      mark.setAttribute("aria-current", on ? "true" : "false");
    });
  }

  function paintChapter() {
    if (!chapterShown) return;
    $("chapter-face").textContent = t("guideMark");
    $("chapter-title").textContent = chapterShown.title;
    $("chapter-body").textContent = `${t("chapterBy")}${chapterShown.text}`;
  }

  function hideChapter() {
    const card = $("chapter");
    if (!card) return;
    chapterShown = null;
    card.classList.remove("show");
    window.clearTimeout(chapterTimer);
    chapterTimer = window.setTimeout(() => {
      if (!chapterShown) card.hidden = true;
    }, 240);
  }

  function showChapter(note) {
    const card = $("chapter");
    if (!card || !note) return;
    chapterShown = note;
    window.clearTimeout(chapterTimer);
    card.hidden = false;
    paintChapter();
    card.classList.remove("show");
    void card.offsetWidth;
    card.classList.add("show");
    if (note.focus) scene.focusIslands([note.focus]);
  }

  function jumpChapter(index) {
    const note = dayNotes[index];
    if (!note) return;
    state.minutes = note.from * 60;
    chapterHold = 1.8;
    showChapter(note);
    paintClock();
    syncToggles();
  }

  function syncToggles() {
    for (const button of document.querySelectorAll("[data-toggle]")) {
      button.setAttribute("aria-pressed", String(state[button.dataset.toggle]));
    }
    const play = $("play");
    play.textContent = state.playing ? "❚❚" : "▶";
    play.setAttribute("aria-label", state.playing ? t("pause") : t("play"));
    play.setAttribute("aria-pressed", String(state.playing));
  }

  function placeCoach() {
    const card = modal.querySelector(".modal-card");
    card.classList.remove("mode-static", "mode-grad");
    document.querySelectorAll(".head.pulse").forEach((el) => el.classList.remove("pulse"));
    card.classList.add("mode-static");
    if (modal.dataset.mode === "grad") card.classList.add("mode-grad");
    $("modal-dots").hidden = true;
    measureSafe();
  }

  function openModal() {
    if (modal.hidden) {
      const active = document.activeElement;
      lastFocus = active && active !== document.body ? active : null;
    }
    modal.hidden = false;
    $("modal-next").focus();
  }

  function showAbout() {
    modal.dataset.mode = "about";
    $("modal-kicker").textContent = t("aboutKicker");
    $("modal-title").textContent = t("aboutTitle");
    $("modal-body").innerHTML = `<ul class="about-lines"><li>${esc(t("about1"))}</li><li>${esc(t("about2"))}</li><li>${esc(t("about3"))}</li></ul>`;
    $("modal-next").textContent = t("gotIt");
    $("modal-skip").hidden = true;
    $("modal-reset").hidden = true;
    placeCoach();
    openModal();
  }

  function closeModal() {
    modal.hidden = true;
    modal.dataset.mode = "";
    $("modal-reset").hidden = true;
    document.querySelectorAll(".head.pulse").forEach((el) => el.classList.remove("pulse"));
    sessionStorage.setItem(INTRO_KEY, "1");
    const back = lastFocus && document.contains(lastFocus) ? lastFocus : $("help");
    back.focus();
    measureSafe();
  }

  function refreshModal() {
    if (modal.hidden) return;
    if (modal.dataset.mode === "help") {
      $("modal-kicker").textContent = t("helpKicker");
      $("modal-title").textContent = t("helpTitle");
      $("modal-body").innerHTML = helpHtml();
      $("modal-next").textContent = t("gotIt");
      $("modal-skip").hidden = true;
      $("modal-reset").hidden = true;
      placeCoach();
      return;
    }
    if (modal.dataset.mode === "grad") {
      showGrad();
      return;
    }
    if (modal.dataset.mode === "about") {
      showAbout();
    }
  }

  const cardAt = new Map();
  scene.onStrike((info) => {
    if (!info || info.shift) return;
    takeDex(noteStrike(dexCard, info), info);
    const cardId = info.key || info.islandId;
    const prev = cardAt.get(cardId);
    if (prev != null && performance.now() - prev < 20000) return;
    cardAt.set(cardId, performance.now());
    openGerm(info.index);
  });
  scene.onRepel((info) => {
    if (!info) return;
    if (info.shift) {
      takeDex(noteBeat(dexCard, info), info);
      return;
    }
    takeDex(noteBeat(dexCard, info), info);
    game.repelled[info.islandId] = (Number(game.repelled[info.islandId]) || 0) + 1;
    game.total += 1;
    if (markEgg(book, "repel")) paintPassport(false);
    writeGame(game);
    paintScore();
    advanceMissions();
    counter.classList.remove("pop");
    void counter.offsetWidth;
    counter.classList.add("pop");
    showToast(info);
  });
  scene.onMarkFlow((id) => {
    if (stampFlow(book, id)) {
      paintPassport(false);
      advanceMissions();
    }
  });
  scene.onPick((hit) => {
    if (!hit) {
      clearSelection();
      return;
    }
    if (hit.kind === "person") {
      openPerson(hit.index);
      return;
    }
    if (hit.kind === "egg") takeDex(noteEgg(dexCard, hit.id), hit);
    if (hit.kind === "egg" && hit.id === "saucer") {
      if (scene.tipSaucer()) {
        if (markEgg(book, "saucer")) paintPassport(false);
        showMile("eggSaucer");
      }
      return;
    }
    if (hit.kind === "egg" && hit.id === "flock") {
      openFlock();
      return;
    }
    if (hit.kind === "egg" && (hit.id === "mite" || hit.id === "lepto")) {
      markEgg(book, hit.id);
      paintPassport(false);
      scene.revealForest(hit.id);
      showMile(hit.id === "mite" ? "eggMite" : "eggLepto");
      if (hit.id === "lepto") grantSeason(false);
      return;
    }
    if (hit.kind === "egg") return;
    if (hit.kind === "item") selectItem(hit.islandId, hit.itemId);
    else selectIsland(hit.islandId);
  });
  scene.onDuty((event) => {
    if (!event) return;
    const island = byId.get(event.islandId);
    const text = t("dutyStart", { nick: island?.nick || "", item: event.item || "" });
    state.log.unshift({ time: fmt(state.minutes), text });
    if (state.log.length > 12) state.log.length = 12;
    if (state.tab === "log") renderList();
  });
  scene.onRide((carried) => {
    if (!carried) return;
    showMile("eggRide", { what: carried });
  });
  scene.onArrive((event) => {
    if (!event) return;
    if (event.flow?.id && state.selected?.type === "flow" && state.selected.id === event.flow.id) {
      if (stampFlow(book, event.flow.id)) {
        paintPassport(false);
        advanceMissions();
      }
    }
    const text = t("handoff", { from: byId.get(event.from).nick, what: event.carried, to: byId.get(event.to).nick });
    state.log.unshift({ time: fmt(state.minutes), text });
    if (state.log.length > 12) state.log.length = 12;
    if (state.tab === "log") renderList();
  });

  tree.addEventListener("click", (event) => {
    rememberTrigger(event.target);
    const scenario = event.target.closest("[data-scenario]");
    if (scenario) {
      selectScenario(scenario.dataset.scenario, event);
      return;
    }
    const item = event.target.closest("[data-item]");
    if (item) {
      selectItem(item.dataset.island, item.dataset.item, event);
      return;
    }
    const flow = event.target.closest("[data-flow]");
    if (flow) {
      selectFlow(flow.dataset.flow, event);
      return;
    }
    const island = event.target.closest("[data-island]");
    if (island) selectIsland(island.dataset.island, event);
  });
  const arcade = createArcade({
    setPaused,
    saucer: () => Boolean(book.eggs?.saucer),
    onReward(info) {
      if (info.firstStar) markEgg(book, "challenge");
      paintPassport(Boolean(info.firstStar));
    },
    onClose(info) {
      if (info?.firstStar && info.id === "water") showMile("arcadeWaterExtend");
      if (state.selected) renderSheet(false);
    },
  });
  document.getElementById("rush-go")?.addEventListener("click", () => arcade.open("rush"));
  document.getElementById("grown-go")?.addEventListener("click", () => openGrownQuiz());
  document.getElementById("chick-go")?.addEventListener("click", () => openChickBook());
  chickBook.addEventListener("click", (event) => {
    if (event.target.closest("[data-chick-close]")) closeChickBook();
  });
  chickBook.addEventListener("keydown", (event) => {
    if (event.key !== "Tab" || chickBook.hidden) return;
    const items = [...chickBook.querySelectorAll("button")].filter((el) => !el.hidden);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
  grownRoot.addEventListener("click", (event) => { onGrownClick(event); });
  let diaryOpenId = "";
  let diaryFrom = "";
  let diaryGen = 0;
  let diaryPainting = false;
  let diaryQueue = [];
  let diaryPointer = null;

  function diaryProp(name) {
    const box = `viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"`;
    if (name === "thermometer") return `<svg ${box}><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M10 14.2V6a2 2 0 1 1 4 0v8.2a3 3 0 1 1-4 0z"/></svg>`;
    if (name === "phone") return `<svg ${box}><rect x="8" y="3.5" width="8" height="17" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.8"/><path stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M11 17.5h2"/></svg>`;
    if (name === "swab") return `<svg ${box}><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M8 17 15.2 7.2"/><circle cx="16.4" cy="5.6" r="2" fill="currentColor"/></svg>`;
    if (name === "syringe") return `<svg ${box}><rect x="6" y="10" width="10" height="4" rx="1" fill="none" stroke="currentColor" stroke-width="1.8"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M4.5 12H6M16 12h3"/></svg>`;
    if (name === "soap") return `<svg ${box}><rect x="6.5" y="8.5" width="11" height="8" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M9.5 8.5V7a2.5 2.5 0 0 1 5 0v1.5"/></svg>`;
    if (name === "bag") return `<svg ${box}><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M8 9.5h8l-.8 10H8.8z"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M10 9.5V8a2 2 0 0 1 4 0v1.5"/></svg>`;
    if (name === "mask") return `<svg ${box}><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M5 10c2.2 1.1 4.4 1.6 7 1.6s4.8-.5 7-1.6v4.6c0 2.2-3.1 3.8-7 3.8s-7-1.6-7-3.8z"/></svg>`;
    return "";
  }

  function diaryLow() {
    try {
      const raw = JSON.parse(localStorage.getItem("cdc-island-gfx-v1") || "null");
      if (raw && (raw.rung === "nopost" || raw.rung === "rescue")) return true;
    } catch { /* a missing record still tries a portrait */ }
    try {
      return typeof scene.isLost === "function" && scene.isLost();
    } catch {
      return true;
    }
  }

  function ensureDiary() {
    let root = document.getElementById("diary");
    if (root) return root;
    root = document.createElement("section");
    root.id = "diary";
    root.hidden = true;
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-modal", "true");
    root.setAttribute("aria-labelledby", "diary-title");
    root.innerHTML = `<div class="diary-bar"><button type="button" data-diary-prev></button><h2 id="diary-title"></h2><button type="button" data-diary-next></button><button type="button" data-diary-close></button></div><div class="diary-grid"></div><p class="diary-flow"></p>`;
    document.body.append(root);
    root.addEventListener("click", (event) => {
      if (event.target.closest("[data-diary-close]")) {
        closeDiary();
        return;
      }
      if (event.target.closest("[data-diary-prev]")) {
        turnDiary(-1);
        return;
      }
      if (event.target.closest("[data-diary-next]")) {
        turnDiary(1);
        return;
      }
      const flowBtn = event.target.closest("[data-diary-flow]");
      if (!flowBtn) return;
      const flowId = flowBtn.dataset.diaryFlow;
      closeDiary();
      selectFlow(flowId);
    });
    root.addEventListener("keydown", onDiaryKey);
    root.addEventListener("pointerdown", (event) => {
      if (event.target.closest("button")) return;
      diaryPointer = { x: event.clientX, y: event.clientY, id: event.pointerId };
      root.setPointerCapture?.(event.pointerId);
    });
    root.addEventListener("pointerup", (event) => {
      if (!diaryPointer || event.pointerId !== diaryPointer.id) return;
      const dx = event.clientX - diaryPointer.x;
      const dy = event.clientY - diaryPointer.y;
      diaryPointer = null;
      if (Math.abs(dx) < 40 || Math.abs(dx) <= Math.abs(dy)) return;
      turnDiary(dx < 0 ? 1 : -1);
    });
    root.addEventListener("pointercancel", () => { diaryPointer = null; });
    return root;
  }

  function onDiaryKey(event) {
    const root = document.getElementById("diary");
    if (!root || root.hidden) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeDiary();
      return;
    }
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      event.stopPropagation();
      turnDiary(event.key === "ArrowRight" ? 1 : -1);
      return;
    }
    if (event.key !== "Tab") return;
    const items = [...root.querySelectorAll("button")].filter((el) => !el.disabled);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function openDiary(id) {
    if (!pageById(id) || !book.islands[id]) return;
    diaryFrom = id;
    const root = ensureDiary();
    root.hidden = false;
    paintDiary(id, "");
    root.querySelector("[data-diary-close]")?.focus();
  }

  function closeDiary() {
    const root = document.getElementById("diary");
    const back = diaryFrom || diaryOpenId;
    diaryOpenId = "";
    diaryFrom = "";
    diaryGen += 1;
    diaryQueue = [];
    diaryPointer = null;
    if (root) root.hidden = true;
    if (back) sheet.querySelector(`[data-diary="${back}"]`)?.focus();
  }

  function turnDiary(delta) {
    const open = unlockedPages(book);
    const index = open.findIndex((page) => page.island === diaryOpenId);
    if (index < 0) return;
    const next = open[index + delta];
    if (!next) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    paintDiary(next.island, reduced ? "" : (delta > 0 ? "is-next" : "is-prev"));
  }

  function paintDiary(id, motion) {
    const page = pageById(id);
    const root = ensureDiary();
    if (!page) return;
    diaryOpenId = id;
    diaryCard = markDiaryRead(diaryCard, id);
    sheet.querySelector(`[data-diary="${id}"] .diary-dot`)?.remove();
    const island = byId.get(id);
    const flow = flows.find((item) => item.id === page.flow);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    root.classList.toggle("is-reduced", reduced);
    root.querySelector("#diary-title").textContent = `${t("diaryTitle")} · ${t("diaryMark", { n: pageNo(id) })}`;
    root.querySelector("[data-diary-prev]").textContent = t("diaryPrev");
    root.querySelector("[data-diary-next]").textContent = t("diaryNext");
    root.querySelector("[data-diary-close]").textContent = t("diaryClose");
    const open = unlockedPages(book);
    const index = open.findIndex((item) => item.island === id);
    root.querySelector("[data-diary-prev]").disabled = index <= 0;
    root.querySelector("[data-diary-next]").disabled = index < 0 || index >= open.length - 1;
    const grid = root.querySelector(".diary-grid");
    grid.classList.remove("is-next", "is-prev");
    grid.innerHTML = page.panels.map((item, panelIndex) => {
      const act = item.you ? (island?.actions?.[0]?.label || "") : "";
      const prop = diaryProp(item.prop);
      const letter = [...t(roleKey(item.role))][0] || "";
      return `<article class="diary-cell" data-panel="${panelIndex}" data-role="${esc(item.role)}"><div class="diary-face" data-face="${item.index}"><span class="diary-fallback">${esc(letter)}</span></div>${prop ? `<span class="diary-prop">${prop}</span>` : ""}<p class="diary-say">${esc(t(item.say))}</p>${act ? `<p class="diary-act">${esc(act)}</p>` : ""}</article>`;
    }).join("");
    const flowSlot = root.querySelector(".diary-flow");
    flowSlot.innerHTML = flow
      ? `<button type="button" data-diary-flow="${esc(flow.id)}">${esc(t("classFlow"))}：${esc(flow.kidTitle || flow.title)}</button>`
      : "";
    if (motion) {
      requestAnimationFrame(() => {
        grid.classList.remove("is-next", "is-prev");
        void grid.offsetWidth;
        grid.classList.add(motion);
      });
    }
    queueFaces(page);
  }

  function queueFaces(page) {
    const gen = ++diaryGen;
    if (diaryLow()) {
      diaryQueue = [];
      return;
    }
    diaryQueue = page.panels.map((item, panelIndex) => ({ index: item.index, panelIndex }));
    if (!diaryPainting) pumpFaces(gen);
  }

  function pumpFaces(gen) {
    if (gen !== diaryGen || diaryPainting) return;
    const job = diaryQueue.shift();
    if (!job || !diaryOpenId) return;
    diaryPainting = true;
    requestAnimationFrame(() => {
      diaryPainting = false;
      if (gen !== diaryGen) {
        pumpFaces(diaryGen);
        return;
      }
      const face = document.querySelector(`#diary .diary-cell[data-panel="${job.panelIndex}"] .diary-face`);
      let url = "";
      let lost = false;
      try {
        if (typeof scene.isLost === "function" && scene.isLost()) lost = true;
      } catch {
        lost = true;
      }
      if (!lost) {
        try {
          url = scene.personPortrait(job.index) || "";
        } catch {
          url = "";
          lost = true;
        }
      }
      if (face && shotPlan({ low: false, lost, url }) === "photo") {
        const img = document.createElement("img");
        img.alt = "";
        img.width = 96;
        img.height = 96;
        img.src = url;
        face.replaceChildren(img);
      }
      pumpFaces(gen);
    });
  }

  sheet.addEventListener("click", (event) => {
    const diaryBtn = event.target.closest("[data-diary]");
    if (diaryBtn?.dataset.diary) {
      openDiary(diaryBtn.dataset.diary);
      return;
    }
    if (event.target.closest("[data-close]")) {
      if (state.person) closePerson();
      else clearSelection();
      return;
    }
    const choice = event.target.closest("[data-quiz-choice]");
    if (choice) {
      answerQuiz(choice);
      return;
    }
    const homeTake = event.target.closest("[data-home-take]");
    if (homeTake) {
      const islandId = selectedIslandId();
      homeCard = acceptHome(homeCard, homeTake.dataset.homeTake, Date.now(), seasonDate, Boolean(book.islands[islandId]));
      renderSheet();
      return;
    }
    const homePrint = event.target.closest("[data-home-print]");
    if (homePrint) {
      window.print();
      return;
    }
    const homeDid = event.target.closest("[data-home-did]");
    if (homeDid) {
      homeSigning = homeDid.dataset.homeDid;
      renderSheet();
      sheet.querySelector("[data-home-hold]")?.focus();
      return;
    }
    const ask = event.target.closest("[data-ask]");
    if (ask) {
      openQuiz(ask.dataset.ask);
      return;
    }
    const challenge = event.target.closest("[data-challenge]");
    if (challenge) {
      arcade.open(challenge.dataset.challenge);
      return;
    }
    const item = event.target.closest("[data-item]");
    if (item) {
      selectItem(item.dataset.island, item.dataset.item, event);
      return;
    }
    const flow = event.target.closest("[data-flow]");
    if (flow) selectFlow(flow.dataset.flow, event);
  });
  sheet.addEventListener("pointerdown", (event) => {
    const button = event.target.closest("[data-home-hold]");
    if (!button || event.button > 0) return;
    startHold(button);
  });
  sheet.addEventListener("pointerup", (event) => {
    if (!holdLive) return;
    if (event.target.closest("[data-home-hold]")) cancelHold();
  });
  sheet.addEventListener("pointercancel", () => { if (holdLive) cancelHold(); });
  sheet.addEventListener("keydown", (event) => {
    const button = event.target.closest?.("[data-home-hold]");
    if (!button) return;
    if (event.key !== " " && event.key !== "Enter") return;
    if (event.repeat) return;
    event.preventDefault();
    startHold(button);
  });
  sheet.addEventListener("keyup", (event) => {
    const button = event.target.closest?.("[data-home-hold]");
    if (!button) return;
    if (event.key !== " " && event.key !== "Enter") return;
    event.preventDefault();
    if (holdLive) cancelHold();
  });
  document.getElementById("home-toggle")?.addEventListener("click", () => {
    homeOpen = !homeExpanded();
    paintHome();
  });
  germ.addEventListener("click", (event) => {
    if (event.target.closest("[data-germ-close]")) closeGerm();
  });

  for (const button of document.querySelectorAll(".tabs button")) {
    button.addEventListener("click", () => {
      const tab = button.dataset.tab;
      if (tab === "phase" || tab === "pillar") {
        showFilter(tab);
        return;
      }
      setPane(tab);
    });
  }
  document.querySelector(".tabs")?.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const current = event.target.closest?.("[role=tab]");
    if (!current || !current.closest(".tabs")) return;
    const tabs = visibleTabs();
    const index = tabs.indexOf(current);
    if (index < 0 || !tabs.length) return;
    event.preventDefault();
    let next = current;
    if (event.key === "Home") next = tabs[0];
    else if (event.key === "End") next = tabs[tabs.length - 1];
    else if (event.key === "ArrowRight") next = tabs[(index + 1) % tabs.length];
    else next = tabs[(index - 1 + tabs.length) % tabs.length];
    if (next.dataset.tab === "phase" || next.dataset.tab === "pillar") showFilter(next.dataset.tab, { force: true });
    else setPane(next.dataset.tab);
    next.focus();
  });
  search.addEventListener("input", () => {
    state.query = search.value;
    noteMosquito(search.value);
    notePipi(search.value);
    noteFlock(search.value);
    scene.setQuery(search.value);
    renderList();
    announceSearch();
    advanceMissions();
  });
  $("phase-buttons").addEventListener("click", (event) => {
    const button = event.target.closest("[data-phase]");
    if (!button) return;
    state.phase = button.dataset.phase;
    for (const item of $("phase-buttons").querySelectorAll("button")) {
      const on = item === button;
      item.classList.toggle("on", on);
      item.setAttribute("aria-pressed", String(on));
    }
    phaseNote.textContent = phases.find((phase) => phase.id === state.phase).note;
    scene.setPhase(state.phase);
    renderList();
  });
  $("pillar-buttons").addEventListener("click", (event) => {
    const button = event.target.closest("[data-pillar]");
    if (!button) return;
    if (button.dataset.pillar === "all") state.pillars.clear();
    else if (state.pillars.has(button.dataset.pillar)) state.pillars.delete(button.dataset.pillar);
    else state.pillars.add(button.dataset.pillar);
    for (const item of $("pillar-buttons").querySelectorAll("button")) {
      const id = item.dataset.pillar;
      const on = id === "all" ? state.pillars.size === 0 : state.pillars.has(id);
      item.classList.toggle("on", on);
      item.setAttribute("aria-pressed", String(on));
    }
    scene.setPillars(state.pillars);
  });
  day.addEventListener("input", () => {
    state.playing = false;
    chapterHold = 0;
    hideChapter();
    state.minutes = Number(day.value);
    syncToggles();
    paintClock();
  });
  $("chapter-ticks").addEventListener("click", (event) => {
    const button = event.target.closest("[data-chapter]");
    if (!button) return;
    jumpChapter(Number(button.dataset.chapter));
  });
  $("play").addEventListener("click", () => {
    state.playing = !state.playing;
    syncToggles();
    pokeCaption();
  });
  for (const button of document.querySelectorAll("[data-toggle]")) {
    button.addEventListener("click", () => {
      const key = button.dataset.toggle;
      if (!toggleKey[key]) return;
      state[key] = !state[key];
      if (key === "names") scene.setNames(state.names);
      if (key === "flows") {
        state.cargo = state.flows;
        scene.setShowAllFlows(state.flows);
        scene.setCargo(state.flows);
      }
      if (key === "bird") scene.setBird(state.bird);
      syncToggles();
    });
  }
  $("home").addEventListener("click", clearSelection);
  factMedia.addEventListener("change", armFactLine);
  $("fact-tick").addEventListener("click", (event) => {
    const id = $("fact-tick").dataset.island;
    if (id) selectIsland(id, event);
  });
  $("list").addEventListener("click", () => {
    if (ledger.classList.contains("open")) {
      ledger.classList.remove("open", "half");
    } else {
      ledger.classList.remove("half");
      ledger.classList.add("open");
      if (window.matchMedia("(pointer: fine)").matches) search.focus();
    }
    syncDrawerButton();
    measureSafe();
    placeStickers();
  });
  $("rail").addEventListener("click", (event) => {
    const button = event.target.closest("[data-rail]");
    if (button) {
      rememberTrigger(button);
      selectIsland(button.dataset.rail, event);
    }
  });
  $("filter").addEventListener("click", (event) => {
    event.stopPropagation();
    showFilter("filter");
  });
  $("view-btn").addEventListener("click", (event) => {
    event.stopPropagation();
    const menu = $("view-menu");
    menu.hidden = !menu.hidden;
    $("view-btn").setAttribute("aria-expanded", String(!menu.hidden));
  });
  $("lang-btn").addEventListener("click", (event) => {
    event.stopPropagation();
    const pop = $("lang-pop");
    pop.hidden = !pop.hidden;
    paintLangButton();
  });
  function helpHtml() {
    const steps = introSteps().slice(1).map((step) => `<p><b>${esc(step.title)}</b><br>${esc(step.body)}</p>`).join("");
    const teach = classWanted(location.search) ? "" : `<p><button type="button" class="btn class-open" data-class-open>${esc(t("classGo"))}</button></p>`;
    return `<p>${esc(t("helpBody"))}</p>${steps}${teach}`;
  }
  $("sound").addEventListener("click", () => {
    toggleSound();
    paintSound();
  });
  $("help").addEventListener("click", () => {
    modal.dataset.mode = "help";
    $("modal-kicker").textContent = t("helpKicker");
    $("modal-title").textContent = t("helpTitle");
    $("modal-body").innerHTML = helpHtml();
    $("modal-next").textContent = t("gotIt");
    $("modal-skip").hidden = true;
    $("modal-reset").hidden = true;
    placeCoach();
    openModal();
  });
  $("about").addEventListener("click", showAbout);
  modal.addEventListener("click", (event) => {
    if (event.target.closest("[data-class-open]")) {
      const url = new URL(location.href);
      url.searchParams.set("class", "1");
      location.assign(url.toString());
      return;
    }
    if (!event.target.closest("[data-certificate]")) return;
    closeModal();
    openPostcard("certificate");
  });
  $("modal-skip").addEventListener("click", () => {
    if (modal.dataset.mode === "grad") {
      closeModal();
      clearSelection();
      paintMission();
      return;
    }
    closeModal();
  });
  $("modal-reset").addEventListener("click", () => {
    if (modal.dataset.mode !== "grad") return;
    if (!window.confirm(t("gradResetAsk"))) return;
    resetPassport(book);
    homeCard = clearHome();
    homeSigning = "";
    homeFresh = "";
    homeOpen = null;
    cancelHold();
    clearArcade();
    clearPostcard();
    postcardCard = { v: 1, to: "family", sign: "", sent: 0 };
    clearSeason();
    seasonCard = { v: 1, seen: {}, stickers: {} };
    clearDex();
    grownCard = clearQuiz();
    closeGrownQuiz();
    chickCard = saveChick(nextChick(chickCard));
    closeChickBook();
    clearClass();
    diaryCard = clearDiary();
    closeDiary();
    dexCard = emptyDex();
    dexShown = "";
    closeDex();
    seasonShown = "";
    scene.restoreSaucer();
    stampFreshId = null;
    cancelStamp();
    closeModal();
    clearSelection();
    paintPassport(false);
    paintPins();
    paintMission();
    showSeasonMile(false);
    queueChickBubble("chickNext");
  });
  modal.querySelector(".modal-card").addEventListener("keydown", (event) => {
    if (event.key === "Enter" && event.target.tagName !== "BUTTON") {
      event.preventDefault();
      $("modal-next").click();
      return;
    }
    if (event.key !== "Tab") return;
    const items = [...modal.querySelectorAll(".modal-card button")].filter((el) => !el.hidden);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
  $("modal-next").addEventListener("click", () => {
    const grad = modal.dataset.mode === "grad";
    closeModal();
    if (grad) {
      showChickBubble("chickNext");
      paintMission();
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "?" || (event.key === "/" && event.shiftKey)) {
      event.preventDefault();
      $("help").click();
    } else if (!event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && !event.isComposing && (event.key === "m" || event.key === "M")) {
      const el = event.target;
      const tag = el?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el?.isContentEditable) return;
      toggleSound();
      paintSound();
    } else if (event.key === "Escape") {
      if (arcade.isOpen()) return;
      if (!chickBook.hidden) {
        closeChickBook();
        return;
      }
      if (grownOpen) {
        closeGrownQuiz();
        return;
      }
      if (!dex.hidden) {
        closeDex();
        return;
      }
      if (!$("lang-pop").hidden) {
        $("lang-pop").hidden = true;
        paintLangButton();
      } else if (!$("view-menu").hidden) {
        $("view-menu").hidden = true;
        $("view-btn").setAttribute("aria-expanded", "false");
      } else if (!$("filter-pop").hidden) {
        $("filter-pop").hidden = true;
        $("filter").setAttribute("aria-expanded", "false");
        setPane(state.tab);
      } else if (!modal.hidden) closeModal();
      else if (!guide.hidden) closeGuide();
      else if (state.germ) closeGerm();
      else if (state.person) closePerson();
      else if (state.selected) clearSelection();
    }
  });
  $("lang-pop").addEventListener("click", (event) => {
    const button = event.target.closest("[data-lang]");
    if (!button || button.dataset.lang === getLang()) return;
    applyLocale(button.dataset.lang);
    $("lang-pop").hidden = true;
    scene.relabel?.();
    paintChrome();
    phaseNote.textContent = phases.find((phase) => phase.id === state.phase).note;
    syncToggles();
    paintClock();
    renderList();
    renderSheet();
    renderGerm();
    refreshModal();
    paintGrownQuiz();
  });

  function visibleBox(el) {
    if (!el || el.hidden) return null;
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return null;
    if (rect.right < 0 || rect.bottom < 0 || rect.left > innerWidth || rect.top > innerHeight) return null;
    return rect;
  }

  let safeFrame = 0;
  function measureSafe() {
    cancelAnimationFrame(safeFrame);
    safeFrame = requestAnimationFrame(() => {
      const width = innerWidth;
      const height = innerHeight;
      let top = 0;
      let bottom = height;
      let left = 0;
      let right = width;
      const nodes = [
        document.querySelector(".brand"),
        document.querySelector("#disclaimer-short"),
        document.querySelector(".passport-hud"),
        document.querySelector("#guide"),
        document.querySelector("#mission"),
        document.querySelector(".rail"),
        ledger,
        sheet,
        document.querySelector(".dial"),
        document.querySelector("#shift-belt"),
        document.querySelector("#shift-go"),
      ];
      for (const el of nodes) {
        const desktopDrawer = el === ledger && ledger.classList.contains("open") && !window.matchMedia("(max-width: 980px)").matches;
        let box = null;
        if (desktopDrawer) {
          const style = getComputedStyle(ledger);
          if (style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity) !== 0) {
            const wide = 360;
            box = { top: 16, bottom: height - 16, left: width - 16 - wide, right: width - 16, width: wide, height: height - 32 };
          }
        } else box = visibleBox(el);
        if (!box) continue;
        const tall = box.height > height * 0.45;
        const wide = box.width > width * 0.55;
        if (tall && !wide && box.left > width * 0.45) {
          right = Math.min(right, box.left - 8);
          continue;
        }
        if (tall && !wide && box.right < width * 0.55) {
          left = Math.max(left, box.right + 8);
          continue;
        }
        const midY = box.top + box.height / 2;
        if (midY > height * 0.55) {
          bottom = Math.min(bottom, box.top - 8);
          continue;
        }
        if (box.bottom < height * 0.42) top = Math.max(top, box.bottom + 8);
      }
      scene.setSafeRect?.({ top, right, bottom, left });
    });
  }

  function activeTabMark() {
    const pop = $("filter-pop");
    const from = pop?.dataset.from;
    if (pop && !pop.hidden && (from === "phase" || from === "pillar")) return from;
    return state.tab;
  }

  function visibleTabs() {
    return [...document.querySelectorAll(".tabs [role=tab]")].filter((button) => {
      if (button.hidden || button.closest("[hidden]")) return false;
      const style = getComputedStyle(button);
      return style.display !== "none" && style.visibility !== "hidden";
    });
  }

  function markTabs(active) {
    for (const item of document.querySelectorAll(".tabs button")) {
      const on = item.dataset.tab === active;
      item.setAttribute("role", "tab");
      const controls = item.dataset.tab === "phase" || item.dataset.tab === "pillar" ? "filter-pop" : "tree";
      item.setAttribute("aria-controls", controls);
      item.setAttribute("aria-selected", String(on));
      item.tabIndex = on ? 0 : -1;
      item.classList.toggle("on", on);
    }
    const content = active === "phase" || active === "pillar" ? state.tab : active;
    tree.setAttribute("role", "tabpanel");
    tree.setAttribute("aria-labelledby", `tab-${content}`);
    const pop = $("filter-pop");
    if (!pop) return;
    if (active === "phase" || active === "pillar") {
      pop.setAttribute("role", "tabpanel");
      pop.setAttribute("aria-labelledby", `tab-${active}`);
    } else {
      pop.removeAttribute("role");
      pop.removeAttribute("aria-labelledby");
      pop.setAttribute("aria-label", t("filter"));
    }
  }

  function setPane(tab) {
    state.tab = tab;
    ledger.dataset.pane = tab;
    const pop = $("filter-pop");
    pop.hidden = true;
    pop.dataset.from = "";
    $("filter").setAttribute("aria-expanded", "false");
    markTabs(tab);
    renderList();
  }

  function showFilter(from, options = {}) {
    const pop = $("filter-pop");
    const same = !pop.hidden && pop.dataset.from === from;
    const close = options.force ? false : same;
    pop.hidden = close;
    pop.dataset.from = close ? "" : from;
    $("filter").setAttribute("aria-expanded", String(!pop.hidden));
    const tab = !pop.hidden && (from === "phase" || from === "pillar") ? from : state.tab;
    markTabs(tab);
  }

  let captionTimer = 0;
  let captionText = "";
  function pokeCaption() {
    const cap = $("caption");
    if (!cap) return;
    const text = cap.textContent;
    const changed = text !== captionText;
    captionText = text;
    if (state.playing) {
      cap.classList.remove("idle");
      window.clearTimeout(captionTimer);
      captionTimer = 0;
      return;
    }
    if (!changed && captionTimer) return;
    cap.classList.remove("idle");
    window.clearTimeout(captionTimer);
    captionTimer = window.setTimeout(() => {
      captionTimer = 0;
      if (!state.playing) cap.classList.add("idle");
    }, 4000);
  }

  const titleCard = $("title-card");
  let titleGone = false;
  function dismissTitle() {
    if (titleGone || !titleCard) return;
    titleGone = true;
    titleCard.classList.add("gone");
    window.setTimeout(() => { titleCard.hidden = true; }, 700);
  }
  document.addEventListener("cdc-revealed", () => {
    window.setTimeout(dismissTitle, 3200);
  }, { once: true });
  document.addEventListener("pointerdown", dismissTitle, { once: true });

  let dragY = null;
  let dragId = null;
  ledger.addEventListener("pointerdown", (event) => {
    if (!window.matchMedia("(max-width: 980px)").matches) return;
    if (window.matchMedia("(max-height: 500px) and (orientation: landscape)").matches) return;
    if (event.target.closest("button, input, a, .ledger-scroll")) return;
    dragY = event.clientY;
    dragId = event.pointerId;
  });
  window.addEventListener("pointerup", (event) => {
    if (dragId == null || event.pointerId !== dragId) return;
    const dy = dragY - event.clientY;
    dragId = null;
    const levels = ["peek", "half", "open"];
    const index = levels.indexOf(ledger.classList.contains("open") ? "open" : ledger.classList.contains("half") ? "half" : "peek");
    if (Math.abs(dy) <= 24) {
      ledger.classList.remove("open", "half");
      const next = levels[(index + 1) % levels.length];
      if (next === "half") ledger.classList.add("half");
      if (next === "open") ledger.classList.add("open");
    } else if (dy > 40 && index < levels.length - 1) {
      const next = levels[index + 1];
      ledger.classList.remove("open", "half");
      if (next !== "peek") ledger.classList.add(next);
    } else if (dy < -40 && index > 0) {
      const next = levels[index - 1];
      ledger.classList.remove("open", "half");
      if (next !== "peek") ledger.classList.add(next);
    } else return;
    syncDrawerButton();
    measureSafe();
    placeStickers();
  });
  document.addEventListener("pointerdown", (event) => {
    if (!$("lang-pop").hidden && !event.target.closest("#lang-pop, #lang-btn")) {
      $("lang-pop").hidden = true;
      paintLangButton();
    }
    if (!$("filter-pop").hidden && !event.target.closest("#filter-pop, #filter, #tab-phase, #tab-pillar")) {
      $("filter-pop").hidden = true;
      $("filter").setAttribute("aria-expanded", "false");
      setPane(state.tab);
    }
    if (!$("view-menu").hidden && !event.target.closest("#view-menu, #view-btn")) {
      $("view-menu").hidden = true;
      $("view-btn").setAttribute("aria-expanded", "false");
    }
  });
  const watcher = new ResizeObserver(() => measureSafe());
  for (const el of [document.querySelector(".brand"), document.querySelector(".dial"), ledger, sheet, document.querySelector(".rail"), document.querySelector("#disclaimer-short"), guide, mission]) {
    if (el) watcher.observe(el);
  }
  window.addEventListener("resize", measureSafe);

  function startClass() {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const toneKey = { red: "classRed", yellow: "classYellow", blue: "classBlue" };
    let card = loadClass();
    let route = null;
    let stop = 0;
    let beat = 0;
    let timer = 0;
    let left = 0;
    const app = document.createElement("div");
    app.id = "class-app";
    app.className = "class-app";
    app.innerHTML = `<div class="class-panel"><p class="class-phone"></p><div data-class-view="pick"></div><div data-class-view="play" hidden></div><div data-class-view="end" hidden></div></div><div class="class-bar"><button type="button" data-class="prev"></button><button type="button" data-class="next"></button><button type="button" data-class="black"></button><button type="button" data-class="full"></button><button type="button" data-class="exit"></button><span data-class-step></span></div>`;
    const black = document.createElement("div");
    black.id = "class-black";
    black.className = "class-black";
    black.hidden = true;
    const sheet = document.createElement("section");
    sheet.id = "class-sheet";
    sheet.className = "class-sheet";
    document.body.append(app, black, sheet);
    app.querySelector(".class-phone").textContent = t("classPhone");
    const pick = app.querySelector("[data-class-view=pick]");
    const play = app.querySelector("[data-class-view=play]");
    const end = app.querySelector("[data-class-view=end]");
    const stepLabel = app.querySelector("[data-class-step]");

    function stopTimer() {
      window.clearInterval(timer);
      timer = 0;
      left = 0;
    }

    function show(name) {
      pick.hidden = name !== "pick";
      play.hidden = name !== "play";
      end.hidden = name !== "end";
      app.dataset.view = name;
      app.dataset.route = route ? route.id : "";
      app.dataset.stop = String(stop);
      app.dataset.beat = String(beat);
    }

    function paintBar() {
      app.querySelector("[data-class=prev]").textContent = t("classPrev");
      app.querySelector("[data-class=next]").textContent = t("classNext");
      app.querySelector("[data-class=black]").textContent = t("classBlack");
      app.querySelector("[data-class=full]").textContent = t("classFull");
      app.querySelector("[data-class=exit]").textContent = t("classExit");
      stepLabel.textContent = route ? t("classStop", { n: stop + 1 }) : "";
    }

    function paintSheet() {
      if (!route) {
        sheet.innerHTML = "";
        return;
      }
      const name = card.className || t("classNoName");
      const rows = sheetLines(route, ordered, flows).map((line) => `<li><b>${esc(line.nick)}</b> ${esc(line.pin)}<p>${esc(t("classBlank"))} __________</p><p>${esc(t("classHome"))}：${esc(line.act)}</p><p>${esc(t("classFlow"))}：${esc(line.flow)}</p></li>`).join("");
      sheet.innerHTML = `<h2>${esc(t(routeKey(route.id)))}</h2><p>${esc(t("classDone", { name, n: route.stops.length }))}</p><ol>${rows}</ol>`;
    }

    function paintPick() {
      stopTimer();
      route = null;
      const routes = routeList(seasonDate);
      pick.innerHTML = `<h2 class="class-q">${esc(t("classPick"))}</h2><div class="class-routes">${routes.map((item) => `<button type="button" data-class-route="${esc(item.id)}">${esc(t(routeKey(item.id)))}</button>`).join("")}</div>`;
      show("pick");
      paintBar();
      paintSheet();
    }

    function look(id) {
      scene.focusIslands([id]);
      scene.setHotItem(null);
    }

    function paintPlay() {
      const island = byId.get(route.stops[stop]);
      const revealed = beat > 0;
      const buttons = choicesFor(island, ordered).map((choice) => {
        const mark = revealed && choice.ok ? " is-right" : "";
        return `<div class="class-choice${mark}" data-tone="${choice.tone}"><i>${esc(t(toneKey[choice.tone]))}</i><b>${esc(choice.text)}</b></div>`;
      }).join("");
      const say = revealed ? `<p class="class-say">${esc(firstKidLine(island.blurbKid))}</p>` : "";
      const act = beat === 2
        ? `<p class="class-act">${esc(island.actions[0].label)}</p><button type="button" data-class="do">${esc(t("classDo"))}</button><b class="class-count${reduced ? " is-reduced" : ""}"${left ? "" : " hidden"}>${left ? String(Math.ceil(left / 1000)) : ""}</b>`
        : "";
      play.innerHTML = `<p class="class-kicker">${esc(island.nick)}</p><h2 class="class-q">${esc(t("classAsk"))}</h2><div class="class-choices">${buttons}</div>${say}${act}`;
      show("play");
      paintBar();
    }

    function paintEnd() {
      stopTimer();
      const name = card.className || t("classNoName");
      end.innerHTML = `<h2 class="class-q">${esc(t("classDone", { name, n: route.stops.length }))}</h2><label class="class-name">${esc(t("className"))}<input id="class-name" maxlength="16" autocomplete="off" value="${esc(card.className)}" placeholder="${esc(t("classNameHint"))}"></label><button type="button" data-class="print">${esc(t("classPrint"))}</button>`;
      show("end");
      paintBar();
      paintSheet();
    }

    function beginRoute(id) {
      route = routeList(seasonDate).find((item) => item.id === id) || null;
      if (!route) return;
      stop = 0;
      beat = 0;
      stopTimer();
      look(route.stops[0]);
      paintPlay();
      paintSheet();
    }

    function go(delta) {
      if (!route) {
        if (delta > 0) {
          const first = routeList(seasonDate)[0];
          if (first) beginRoute(first.id);
        }
        return;
      }
      stopTimer();
      let nextBeat = beat + delta;
      let nextStop = stop;
      if (nextBeat > 2) {
        nextBeat = 0;
        nextStop += 1;
      }
      if (nextBeat < 0) {
        nextBeat = 2;
        nextStop -= 1;
      }
      if (nextStop >= route.stops.length) {
        card = markClassDone(card, route.id);
        paintEnd();
        return;
      }
      if (nextStop < 0) {
        nextStop = 0;
        nextBeat = 0;
      }
      const moved = nextStop !== stop;
      stop = nextStop;
      beat = nextBeat;
      if (moved) look(route.stops[stop]);
      paintPlay();
    }

    function startCountdown() {
      stopTimer();
      left = COUNTDOWN_MS;
      paintPlay();
      if (isOn()) playSfx("tick");
      timer = window.setInterval(() => {
        left -= 1000;
        if (left <= 0) {
          stopTimer();
          paintPlay();
          return;
        }
        const node = play.querySelector(".class-count");
        if (node) {
          node.hidden = false;
          node.textContent = String(Math.ceil(left / 1000));
          if (!reduced) {
            node.classList.remove("is-live");
            void node.offsetWidth;
            node.classList.add("is-live");
          }
        }
        if (isOn()) playSfx("tick");
      }, 1000);
    }

    function fullscreen() {
      const node = document.documentElement;
      const ask = document.fullscreenElement ? document.exitFullscreen() : node.requestFullscreen?.();
      Promise.resolve(ask).catch(() => {});
    }

    app.addEventListener("click", (event) => {
      const routeBtn = event.target.closest("[data-class-route]");
      if (routeBtn) {
        beginRoute(routeBtn.dataset.classRoute);
        return;
      }
      const action = event.target.closest("[data-class]");
      if (!action) return;
      const kind = action.dataset.class;
      if (kind === "prev") go(-1);
      else if (kind === "next") go(1);
      else if (kind === "black") black.hidden = !black.hidden;
      else if (kind === "full") fullscreen();
      else if (kind === "exit") {
        const url = new URL(location.href);
        url.searchParams.delete("class");
        location.assign(url.toString());
      } else if (kind === "do") startCountdown();
      else if (kind === "print") window.print();
    });
    black.addEventListener("click", () => { black.hidden = true; });
    end.addEventListener("input", (event) => {
      if (event.target.id !== "class-name") return;
      card.className = event.target.value;
      card = saveClass(card);
      const title = end.querySelector(".class-q");
      if (title) title.textContent = t("classDone", { name: card.className || t("classNoName"), n: route.stops.length });
      paintSheet();
    });
    window.addEventListener("keydown", (event) => {
      if (!document.body.classList.contains("classroom")) return;
      const typing = event.target && (event.target.tagName === "INPUT" || event.target.tagName === "TEXTAREA");
      if (!black.hidden) {
        if (typing) return;
        black.hidden = true;
        event.preventDefault();
        return;
      }
      if (typing) return;
      const key = event.key;
      if (key === "b" || key === "B" || key === ".") {
        black.hidden = false;
        event.preventDefault();
        return;
      }
      if (key === "f" || key === "F") {
        fullscreen();
        event.preventDefault();
        return;
      }
      if (key === "PageDown" || key === "ArrowRight" || key === " ") {
        go(1);
        event.preventDefault();
        return;
      }
      if (key === "PageUp" || key === "ArrowLeft") {
        go(-1);
        event.preventDefault();
      }
    });
    paintPick();
  }

  const classMode = classWanted(location.search);
  if (classMode) document.body.classList.add("classroom");
  const params = new URLSearchParams(location.hash.replace(/^#/, ""));
  const deepLink = Boolean(params.get("item") || params.get("flow") || params.get("island"));
  if (deepLink && !book.welcome && !classMode) {
    book.welcome = Date.now();
    savePassport(book);
  }
  scene.setNames(state.names);
  scene.setCargo(state.flows);
  paintChrome();
  paintClock();
  phaseNote.textContent = phases[0].note;
  syncToggles();
  renderList();
  if (!classMode && params.get("item") && params.get("island")) selectItem(params.get("island"), params.get("item"));
  else if (!classMode && params.get("flow")) selectFlow(params.get("flow"));
  else if (!classMode && params.get("island")) selectIsland(params.get("island"));
  placePassport();
  placeBadge();
  window.addEventListener("resize", placePassport);
  window.addEventListener("resize", placeBadge);
  window.matchMedia("(pointer: coarse)").addEventListener("change", paintTicks);
  scene.applySeason(board.theme ? board.theme.island : "");
  scene.setPipiSeason(pipiHome(seasonDate));
  grantSeason(true);
  paintPins();
  if (classMode) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) scene.setFlightCut(true);
    startClass();
    paintMission();
  } else if (!quiet && !book.welcome && !deepLink) showGuide();
  else {
    paintMission();
    window.setTimeout(() => showSeasonMile(false), 1200);
  }

  $("source-link").href = SOURCE_INDEX;
  measureSafe();

  if (import.meta.env.DEV) {
    window.__day = {
      note: () => {
        const note = dayNote(state.minutes);
        return { from: note.from, focus: note.focus, title: note.title };
      },
      hold: () => chapterHold,
      wakes: () => scene.wakeState?.() ?? { live: [], queued: 0 },
    };
  }

  return {
    tick(dt) {
      if (chapterHold > 0) {
        chapterHold = Math.max(0, chapterHold - dt);
        if (chapterHold === 0) hideChapter();
      } else if (state.playing) {
        const prev = dayNote(state.minutes);
        let nextMin = state.minutes + dt * 30;
        if (nextMin >= 1440) nextMin %= 1440;
        const next = dayNote(nextMin);
        if (next !== prev) {
          state.minutes = next.from * 60;
          chapterHold = 1.8;
          showChapter(next);
        } else state.minutes = nextMin;
        paintClock();
      }
      if (!state.bird && scene.isBird()) state.bird = false;
      state.bird = scene.isBird();
      syncBirdOnly();
      compass.style.transform = `rotate(${scene.getTheta()}rad)`;
      paintPins();
    },
  };

  function syncBirdOnly() {
    const button = document.querySelector('[data-toggle="bird"]');
    if (button) button.setAttribute("aria-pressed", String(state.bird));
  }
}

// Original implementation for this project. Not derived from third-party source code.
import * as THREE from "three";
import { CSS2DObject, CSS2DRenderer } from "three/addons/renderers/CSS2DRenderer.js";
import { MESH_R, offsetToWorld } from "./hex.js";
import { hourCovers, importRoutes, importWidth } from "./data.js";
import { t } from "./i18n.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { createKit } from "./kit.js";
import * as P from "./palette.js";
import { addIslandDecor, addSeaDecor, buildingParts, decorReport, prepareLeaf, resetDecor, seaState } from "./decor.js";
import { createLife } from "./life.js";
import { createEnvironment } from "./environment.js";
import { step } from "./pace.js";
import { createPeople } from "./people.js";
import { bootQuality, gpuName, markQualityOk, noteQualityLoss, qualityText, settleQuality } from "./quality.js";
import { textureCanvas } from "./canvas2d.js";
import { play as playSfx } from "./sfx.js";
import { seasonSelfTest } from "./season.js";
import { dexSelfTest } from "./dex.js";
import {
  BELT,
  HINT_MS,
  ROSTER,
  SHIFT_AWAY,
  SHIFT_QUIZ,
  SHIFT_RATE,
  SHIFT_SECONDS,
  applyAnswer,
  applyBreach,
  freshShift,
  labelKey,
  quizOrder,
  rowByKey,
} from "./arcade/shift.js";
import { Line2 } from "three/addons/lines/Line2.js";
import { LineGeometry } from "three/addons/lines/LineGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Meeple front is local -z: the nose sits at z < 0, the pack sits at z > 0.
// rotation.y = atan2(-dir.x, -dir.z) turns that -z axis onto dir.
// Check: dir (1, 0, 0) => rotation.y = -π/2 => local -z lands on world +x.

const _threatDir = new THREE.Vector3();
const _laneA = new THREE.Vector3();
const _laneB = new THREE.Vector3();
const _laneSide = new THREE.Vector3();
const _crewDir = new THREE.Vector3();
const _crewFace = new THREE.Vector3();
const _crewAt = new THREE.Vector3();
const _pinWorld = new THREE.Vector3();
const _pinDir = new THREE.Vector3();
const _blobAt = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _saucerAt = new THREE.Vector3();
const _pipiAt = new THREE.Vector3();
const _pipiAhead = new THREE.Vector3();
const _pipiDir = new THREE.Vector3();
// Pipi's bill faces local -z, so local +x is the bird's right.
const _chickLocal = new THREE.Vector3(0.22, 0.06, 0.04);
const _chickWorld = new THREE.Vector3();
const _chickQuat = new THREE.Quaternion();
const mixA = new THREE.Color();
const mixB = new THREE.Color();
const ASLEEP = new THREE.Color(P.k8a8f93);
const ASLEEP_NIGHT = new THREE.Color(P.k8a8f93);
ASLEEP_NIGHT.offsetHSL(0, -1, -0.12);
const lookTop = new THREE.Color();
const lookHor = new THREE.Color();
const lookBot = new THREE.Color();
const lookSun = new THREE.Color();
const lookHemi = new THREE.Color();
const lookGround = new THREE.Color();
const lookFill = new THREE.Color();
const lookDeep = new THREE.Color();
const lookShallow = new THREE.Color();
const lookFoam = new THREE.Color();
const lookHaze = new THREE.Color();
const lookSunPos = new THREE.Vector3();

function layerGeo(base, bottomHex, topHex) {
  const geo = base.clone();
  const pos = geo.attributes.position;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const bottom = new THREE.Color(bottomHex);
  const top = new THREE.Color(topHex);
  const colors = new Float32Array(pos.count * 3);
  const tmp = new THREE.Color();
  const span = Math.max(0.0001, maxY - minY);
  for (let i = 0; i < pos.count; i += 1) {
    const t = (pos.getY(i) - minY) / span;
    const band = t < 0.72 ? 0 : (t - 0.72) / 0.28;
    tmp.copy(bottom).lerp(top, band);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geo;
}

function hexTopGeometry() {
  const radius = MESH_R * 0.88;
  const shape = new THREE.Shape();
  for (let k = 0; k < 6; k += 1) {
    const angle = (k * Math.PI) / 3;
    const x = radius * Math.cos(angle);
    const y = -radius * Math.sin(angle);
    if (k === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.05,
    bevelSegments: 1,
    curveSegments: 1,
  });
  // Vertex on +X stays on world +X, the same angles as coast.rotateY(PI/6).
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function groundMap(island) {
  const { canvas, g } = textureCanvas(256, 256);
  P.paintGround(g, island.id, island.land);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

// Time-of-day anchors. Color numbers are imported from palette.js.
// h:24 matches h:0. Knots at 05:45 and 16:00 are inserted below.
// hemiI is 70% of the earlier sky fill so the room environment does not stack a second full hemisphere.
const LOOKS = [
  { h: 0, top: P.k2a3f70, hor: P.k1b2a44, bot: P.k070d18, haze: P.k0f1c2e, deep: P.k071a2b, shallow: P.k12384a, foam: P.k3f6680, sun: P.k9fb4e8, hemi: P.k8aafd6, ground: P.k141c26, fill: P.k6a80c0, key: 0.45, fillI: 0.30, hemiI: 0.56, exposure: 1.52, sunPos: new THREE.Vector3(-10, 26, -14), stars: 1, night: 1 },
  { h: 5, top: P.k2a2440, hor: P.kc98a8a, bot: P.k1a2232, haze: P.k6a5a78, deep: P.k1a2f45, shallow: P.k4a6a80, foam: P.kb8a0b0, sun: P.kffb59a, hemi: P.k6a5a7a, ground: P.k2a2026, fill: P.k7a7ab0, key: 0.60, fillI: 0.35, hemiI: 0.28, exposure: 0.95, sunPos: new THREE.Vector3(24, 4, 12), stars: 0.5, night: 0.6 },
  { h: 8.33, top: P.k9fc8e6, hor: P.kfbe3c8, bot: P.ka9d3cf, haze: P.kf6e2c8, deep: P.k2a7f8f, shallow: P.k9edfcf, foam: P.kfff6e6, sun: P.kffd7a8, hemi: P.kfde8d0, ground: P.k8a7a5c, fill: P.k9cc4e8, key: 2.40, fillI: 0.35, hemiI: 0.455, exposure: 1.00, sunPos: new THREE.Vector3(22, 10, 14), stars: 0, night: 0 },
  { h: 12.5, top: P.k5fb0e0, hor: P.kdff3f6, bot: P.kbfe6e2, haze: P.kd8eef0, deep: P.k368093, shallow: P.k98e7da, foam: P.pureWhite, sun: P.pureWhite, hemi: P.ke6f4ff, ground: P.kb0a07c, fill: P.kcfe8f5, key: 2.80, fillI: 0.25, hemiI: 0.70, exposure: 0.95, sunPos: new THREE.Vector3(6, 30, 8), stars: 0, night: 0 },
  { h: 18.67, top: P.k3b2a5c, hor: P.kf39a6b, bot: P.k2a2f4a, haze: P.ke9a07e, deep: P.k2a3d66, shallow: P.kd98f6e, foam: P.kffd9b8, sun: P.kff9a5c, hemi: P.kd8c8e4, ground: P.k3a2a3a, fill: P.k7a68c0, key: 1.15, fillI: 0.70, hemiI: 0.63, exposure: 1.00, sunPos: new THREE.Vector3(-24, 6, 6), stars: 0.2, night: 0.3 },
  { h: 22, top: P.k2a3f70, hor: P.k1e3050, bot: P.k070d18, haze: P.k0f1c2e, deep: P.k071a2b, shallow: P.k12384a, foam: P.k3f6680, sun: P.k9fb4e8, hemi: P.k8aafd6, ground: P.k141c26, fill: P.k6a80c0, key: 0.45, fillI: 0.30, hemiI: 0.56, exposure: 1.52, sunPos: new THREE.Vector3(-10, 26, -14), stars: 0.95, night: 1 },
  { h: 24, top: P.k2a3f70, hor: P.k1b2a44, bot: P.k070d18, haze: P.k0f1c2e, deep: P.k071a2b, shallow: P.k12384a, foam: P.k3f6680, sun: P.k9fb4e8, hemi: P.k8aafd6, ground: P.k141c26, fill: P.k6a80c0, key: 0.45, fillI: 0.30, hemiI: 0.56, exposure: 1.52, sunPos: new THREE.Vector3(-10, 26, -14), stars: 1, night: 1 },
];

function spliceLookKnot(hour) {
  let i = 0;
  while (i < LOOKS.length - 1 && hour >= LOOKS[i + 1].h) i += 1;
  const a = LOOKS[i];
  const b = LOOKS[i + 1];
  const t = (hour - a.h) / (b.h - a.h);
  const colorOf = (key) => mixA.set(a[key]).lerp(mixB.set(b[key]), t).getHex();
  const num = (key) => a[key] + (b[key] - a[key]) * t;
  LOOKS.splice(i + 1, 0, {
    h: hour,
    top: colorOf("top"),
    hor: colorOf("hor"),
    bot: colorOf("bot"),
    haze: colorOf("haze"),
    deep: colorOf("deep"),
    shallow: colorOf("shallow"),
    foam: colorOf("foam"),
    sun: colorOf("sun"),
    hemi: colorOf("hemi"),
    ground: colorOf("ground"),
    fill: colorOf("fill"),
    key: num("key"),
    fillI: num("fillI"),
    hemiI: num("hemiI"),
    exposure: num("exposure"),
    sunPos: new THREE.Vector3().lerpVectors(a.sunPos, b.sunPos, t),
    stars: num("stars"),
    night: num("night"),
  });
}
spliceLookKnot(5.75);
spliceLookKnot(16);
// 06:00 sits just after 05:45. Hold that knot on mint shallows so the open sea stays lighter and greener than the night blue.
const dawnSea = LOOKS.find((row) => Math.abs(row.h - 5.75) < 1e-6);
dawnSea.deep = P.k3fa882;
dawnSea.shallow = P.kb4e6d2;

function norm(s) {
  return String(s ?? "").toLowerCase().replace(/\s+/g, "");
}

function damp(current, goal, dt, speed) {
  return current + (goal - current) * (1 - Math.exp(-speed * dt));
}

function easeInOutCubic(t) {
  const x = t < 0 ? 0 : t > 1 ? 1 : t;
  return x < 0.5 ? 4 * x * x * x : 1 - ((-2 * x + 2) ** 3) / 2;
}

function easeOutBack(t, s = 1.70158) {
  const x = t < 0 ? 0 : t > 1 ? 1 : t;
  const c1 = s;
  const c3 = c1 + 1;
  return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2;
}

function wrapAngle(d) {
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function mixHex(a, b, t, target) {
  return target.copy(mixA.set(a)).lerp(mixB.set(b), t);
}

function lookAtHour(hour) {
  let i = 0;
  while (i < LOOKS.length - 1 && hour >= LOOKS[i + 1].h) i += 1;
  const a = LOOKS[i];
  const b = LOOKS[Math.min(i + 1, LOOKS.length - 1)];
  const t = b.h === a.h ? 0 : THREE.MathUtils.clamp((hour - a.h) / (b.h - a.h), 0, 1);
  return {
    t,
    top: mixHex(a.top, b.top, t, lookTop),
    hor: mixHex(a.hor, b.hor, t, lookHor),
    bot: mixHex(a.bot, b.bot, t, lookBot),
    deep: mixHex(a.deep, b.deep, t, lookDeep),
    shallow: mixHex(a.shallow, b.shallow, t, lookShallow),
    foam: mixHex(a.foam, b.foam, t, lookFoam),
    haze: mixHex(a.haze, b.haze, t, lookHaze),
    sun: mixHex(a.sun, b.sun, t, lookSun),
    hemi: mixHex(a.hemi, b.hemi, t, lookHemi),
    ground: mixHex(a.ground, b.ground, t, lookGround),
    fill: mixHex(a.fill, b.fill, t, lookFill),
    exposure: a.exposure + (b.exposure - a.exposure) * t,
    hemiI: a.hemiI + (b.hemiI - a.hemiI) * t,
    key: a.key + (b.key - a.key) * t,
    fillI: a.fillI + (b.fillI - a.fillI) * t,
    night: a.night + (b.night - a.night) * t,
    stars: a.stars + (b.stars - a.stars) * t,
    sunPos: lookSunPos.lerpVectors(a.sunPos, b.sunPos, t),
  };
}

// A refused attribute set must not be followed by another getContext on the same
// canvas: the second call can succeed and then leave that canvas unusable.
// powerPreference "low-power" is one of the sets some phones reject outright.
function takeWebgl2(canvas, sets) {
  const ask = (attributes) => {
    try {
      return attributes ? canvas.getContext("webgl2", attributes) : canvas.getContext("webgl2");
    } catch {
      return null;
    }
  };
  for (const attributes of sets) {
    const gl = ask(attributes);
    if (gl && !gl.isContextLost()) return gl;
  }
  const gl = ask(null);
  if (gl && !gl.isContextLost()) return gl;
  return null;
}

// Pixel 10's PowerVR DXT resets the GPU when a shadow map is drawn, and the
// next attempt to open a WebGL context then fails. One context, no shadows.
function fragileGpu(gl) {
  try {
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const parts = [
      ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "",
      ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : "",
      gl.getParameter(gl.RENDERER),
      gl.getParameter(gl.VENDOR),
    ];
    return /PowerVR|Imagination/i.test(parts.join(" "));
  } catch {
    return false;
  }
}

function webglSets(plain) {
  const base = {
    alpha: false,
    depth: true,
    stencil: false,
    antialias: false,
    premultipliedAlpha: true,
    preserveDrawingBuffer: false,
    powerPreference: "default",
  };
  const fewer = { alpha: false, antialias: false, depth: true };
  const least = { antialias: false };
  if (plain) return [base, fewer, least];
  return [{ ...base, antialias: true }, base, fewer, least];
}

export async function createScene(canvas, data, { reduced = false, rescue = false, gfx = null } = {}) {
  let introAt = 0;
  const plan = gfx || bootQuality();
  rescue = Boolean(rescue || plan.rescue);
  // The short side is known before any GL call. PowerVR is not, and this canvas
  // cannot take a second attribute set, so only phoneLike may force antialias off.
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const phoneLike = coarse && Math.min(screen.width, screen.height) < 600;
  const narrowScreen = () => (canvas.clientWidth || window.innerWidth || 1200) < 980;
  const tight = rescue || narrowScreen();
  const gl = takeWebgl2(canvas, webglSets(phoneLike || tight));
  if (!gl) throw new Error("Error creating WebGL context.");
  const shadowShaders = new WeakSet();
  const shaderSource = gl.shaderSource.bind(gl);
  gl.shaderSource = function (shader, source) {
    if (typeof source === "string" && source.includes("#define USE_SHADOWMAP")) shadowShaders.add(shader);
    return shaderSource(shader, source);
  };
  const powervr = fragileGpu(gl);
  const deviceClass = powervr ? "fragile" : (phoneLike ? "phone" : "desktop");
  const gfxState = settleQuality(plan, gpuName(gl), { powervr, openedRescue: rescue });
  const noShadow = !gfxState.shadow;
  const usePost = gfxState.post;
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl });
  let scenePassCalls = 0;
  let watchScenePass = false;
  const renderScene = renderer.render.bind(renderer);
  renderer.render = (targetScene, targetCamera) => {
    renderScene(targetScene, targetCamera);
    if (!watchScenePass) return;
    scenePassCalls = renderer.info.render.calls;
    watchScenePass = false;
  };
  // A loss can arrive while createScene is still building later bindings.
  // Until lossReady, only record it and hide labels that already exist.
  let contextLost = false;
  let lossReady = false;
  let refreshCanvasMaps = () => {};
  let labelsEl = null;
  const lossListeners = new Set();
  if (!Array.isArray(window.__glEvents)) window.__glEvents = [];

  function noteGl(type) {
    const now = performance.now();
    const events = window.__glEvents;
    let ms = 0;
    if (type === "restored") {
      for (let i = events.length - 1; i >= 0; i -= 1) {
        if (events[i].type === "lost") {
          ms = now - events[i].t;
          break;
        }
      }
    }
    events.push({
      t: now,
      type,
      during: introAt ? "play" : "boot",
      ms,
    });
    if (events.length > 20) events.splice(0, events.length - 20);
  }

  function setLabelsHidden(hidden) {
    if (!labelsEl) return;
    labelsEl.style.visibility = hidden ? "hidden" : "";
  }

  function emitLoss(lost) {
    for (const fn of lossListeners) {
      try {
        fn(lost);
      } catch (error) {
        console.error(error);
      }
    }
  }

  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    contextLost = true;
    canvas.dataset.glLost = "1";
    noteGl("lost");
    setLabelsHidden(true);
    const action = noteQualityLoss();
    if (action.reload) {
      location.reload();
      return;
    }
    emitLoss(true);
  });

  canvas.addEventListener("webglcontextrestored", () => {
    contextLost = false;
    delete canvas.dataset.glLost;
    noteGl("restored");
    if (lossReady) {
      try {
        drawFailed = false;
        drawPost = Boolean(post);
        presentWatch = 0;
        if (!noShadow) renderer.shadowMap.needsUpdate = true;
        refreshCanvasMaps();
        kit.touch();
        holdRender = 1;
        resize();
        applyClock();
      } catch (error) {
        console.error(error);
      }
    }
    setLabelsHidden(false);
    emitLoss(false);
  });

  renderer.debug.onShaderError = (glContext, program, vertexShader, fragmentShader) => {
    let programLog = "";
    try {
      programLog = (glContext.getProgramInfoLog(program) || "").trim();
    } catch {
      programLog = "";
    }
    let lostNow = false;
    try {
      lostNow = Boolean(glContext.isContextLost?.());
    } catch {
      lostNow = true;
    }
    const recentLost = (window.__glEvents || []).some((event) => event.type === "lost" && performance.now() - event.t <= 1000);
    if (!programLog && (lostNow || recentLost || contextLost)) {
      console.error("GPU lost during link");
      return;
    }
    let vertexLog = "";
    let fragmentLog = "";
    try {
      vertexLog = (glContext.getShaderInfoLog(vertexShader) || "").trim();
      fragmentLog = (glContext.getShaderInfoLog(fragmentShader) || "").trim();
    } catch {
      vertexLog = "";
    }
    console.error(["WebGLProgram: Shader Error", programLog, vertexLog, fragmentLog].filter(Boolean).join("\n"));
  };

  const pixelLimit = rescue ? 1 : deviceClass === "fragile" ? 1 : deviceClass === "phone" ? 1.5 : (tight ? 1 : 2);
  let pixelCap = Math.min(window.devicePixelRatio || 1, pixelLimit);
  renderer.setPixelRatio(pixelCap);
  try {
    renderer.outputColorSpace = THREE.SRGBColorSpace;
  } catch (error) {
    console.error(error);
  }

  function touchContext() {
    const current = renderer.getContext();
    if (!current || current.isContextLost() || powervr) return;
    try {
      current.clear(current.COLOR_BUFFER_BIT);
    } catch (error) {
      console.error(error);
    }
  }

  function pauseSlice() {
    const pause = step();
    if (!pause) return null;
    touchContext();
    return pause;
  }

  function presentFrame() {
    const current = renderer.getContext();
    if (!current || current.isContextLost()) return;
    const { W, H } = viewSize();
    if (W > 2 && H > 2) {
      renderer.setPixelRatio(pixelCap);
      renderer.setSize(W, H, false);
      camera.aspect = W / Math.max(H, 1);
      camera.updateProjectionMatrix();
    }
    try {
      renderer.render(scene, camera);
    } catch (error) {
      console.error(error);
    }
  }
  // Noon starts on Neutral. applyClock multiplies LOOKS exposure by toneScale so the table itself stays unchanged.
  let toneName = "neutral";
  let toneScale = 0.9;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = !noShadow;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = !noShadow;

  const scene = new THREE.Scene();
  refreshCanvasMaps = () => {
    scene.traverse((obj) => {
      const material = obj.material;
      if (!material) return;
      const list = Array.isArray(material) ? material : [material];
      for (const item of list) {
        if (item.map && item.map.isCanvasTexture) item.map.needsUpdate = true;
      }
    });
  };
  scene.background = new THREE.Color(P.cf7e6cf);
  scene.fog = new THREE.FogExp2(P.kd8eef0, 0.013);
  let environmentExpected = !powervr;
  let pmrem = null;
  let room = null;
  if (!powervr) {
    try {
      pmrem = new THREE.PMREMGenerator(renderer);
      room = new RoomEnvironment();
      scene.environment = pmrem.fromScene(room, 0.04).texture;
      scene.environmentIntensity = 0.35;
    } catch (error) {
      console.error(error);
      scene.environment = null;
    }
  }
  if (room) room.dispose();
  if (pmrem) pmrem.dispose();
  {
    const pause = pauseSlice();
    if (pause) await pause;
  }

  let post = null;
  let drawPost = usePost;
  let proofFrames = 0;
  let proofAt = 0;
  let drawFailed = false;
  const tier = reduced
    ? "reduced"
    : (deviceClass !== "desktop" || (navigator.hardwareConcurrency || 8) <= 4 || narrowScreen() ? "lite" : "full");

  const skySunDir = new THREE.Vector3(0.45, 0.7, 0.3);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color(P.cf3c7a0) },
      horizon: { value: new THREE.Color(P.cf7e6cf) },
      bottom: { value: new THREE.Color(P.c7eaea8) },
      sunDir: { value: skySunDir },
      sunColor: { value: new THREE.Color(P.cffe6bf) },
      sunAmt: { value: 1 },
    },
    vertexShader: `
      varying float h;
      varying vec3 vDir;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vDir = world.xyz - cameraPosition;
        h = normalize(vDir).y;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      varying float h;
      varying vec3 vDir;
      uniform vec3 top;
      uniform vec3 horizon;
      uniform vec3 bottom;
      uniform vec3 sunDir;
      uniform vec3 sunColor;
      uniform float sunAmt;
      void main() {
        vec3 dir = normalize(vDir);
        vec3 col = mix(bottom, horizon, smoothstep(-0.45, 0.05, h));
        col = mix(col, top, smoothstep(0.0, 0.55, h));
        float d = max(dot(dir, normalize(sunDir)), 0.0);
        float disc = smoothstep(0.9975, 0.9992, d);
        float glow = pow(d, 36.0) * 0.45 + pow(d, 6.0) * 0.18;
        col += sunColor * (disc * 1.15 + glow) * sunAmt;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const sky = new THREE.Mesh(new THREE.IcosahedronGeometry(150, 3), skyMat);
  sky.frustumCulled = false;
  scene.add(sky);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 220);
  const labels = new CSS2DRenderer();
  labels.domElement.className = "labels";
  labelsEl = labels.domElement;
  if (contextLost) labelsEl.style.visibility = "hidden";
  canvas.parentElement.appendChild(labels.domElement);

  const hemi = new THREE.HemisphereLight(P.kd7efe8, P.c8d7348, 0.72);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(P.kfff3df, 1.35);
  sun.position.set(16, 22, 10);
  sun.castShadow = !noShadow;
  if (!noShadow) sun.shadow.mapSize.set(narrowScreen() ? 512 : 2048, narrowScreen() ? 512 : 2048);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 70;
  sun.shadow.camera.left = -20;
  sun.shadow.camera.right = 20;
  sun.shadow.camera.top = 20;
  sun.shadow.camera.bottom = -20;
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(P.k9ec9cf, 0.28);
  fill.position.set(-14, 8, -10);
  scene.add(fill);

  const waterGeo = new THREE.PlaneGeometry(200, 200, 160, 160);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        deepColor: { value: new THREE.Color(P.k1b86a0) },
        shallowColor: { value: new THREE.Color(P.k86e3d4) },
        foamColor: { value: new THREE.Color(P.pureWhite) },
        sunDir: { value: skySunDir },
        sunColor: { value: new THREE.Color(P.cffe6bf) },
        sunAmt: { value: 1 },
        stars: { value: 0 },
        uTime: { value: 0 },
        isle: { value: Array.from({ length: 14 }, () => new THREE.Vector2()) },
        isleRise: { value: new Float32Array(14) },
        hexR: { value: MESH_R },
      },
    ]),
    vertexShader: `
      #include <fog_pars_vertex>
      varying vec3 vWorld;
      varying vec3 vNormal;
      uniform float uTime;
      vec3 gerstner(vec2 p, vec2 dir, float steep, float wl, float speed, inout vec3 tx, inout vec3 tz) {
        float k = 6.28318 / wl;
        float c = sqrt(9.8 / k) * speed;
        vec2 d = normalize(dir);
        float f = k * (dot(d, p) - c * uTime);
        float a = steep / k;
        float s = sin(f);
        float co = cos(f);
        tx.x += -d.x * d.x * a * k * s;
        tx.y += a * co * k * d.x;
        tx.z += -d.y * d.x * a * k * s;
        tz.x += -d.x * d.y * a * k * s;
        tz.y += a * co * k * d.y;
        tz.z += -d.y * d.y * a * k * s;
        return vec3(d.x * a * co, a * s, d.y * a * co);
      }
      void main() {
        vec2 p = position.xz;
        vec3 tx = vec3(1.0, 0.0, 0.0);
        vec3 tz = vec3(0.0, 0.0, 1.0);
        vec3 disp = gerstner(p, vec2(1.0, 0.3), 0.10, 18.0, 0.12, tx, tz);
        disp += gerstner(p, vec2(-0.4, 1.0), 0.08, 9.0, 0.15, tx, tz);
        disp += gerstner(p, vec2(0.7, -0.6), 0.05, 4.0, 0.20, tx, tz);
        vec4 world = modelMatrix * vec4(position + disp, 1.0);
        vWorld = world.xyz;
        vNormal = normalize(mat3(modelMatrix) * normalize(cross(tz, tx)));
        vec4 mvPosition = viewMatrix * world;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: `
      #include <fog_pars_fragment>
      varying vec3 vWorld;
      varying vec3 vNormal;
      uniform vec3 deepColor;
      uniform vec3 shallowColor;
      uniform vec3 foamColor;
      uniform vec3 sunDir;
      uniform vec3 sunColor;
      uniform float sunAmt;
      uniform float stars;
      uniform float uTime;
      uniform vec2 isle[14];
      uniform float isleRise[14];
      uniform float hexR;
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float sdHex(vec2 p, float r) {
        p = abs(p);
        return max(dot(p, vec2(0.8660254, 0.5)), p.y) - r;
      }
      void main() {
        vec3 n = normalize(vNormal);
        vec3 viewDir = normalize(cameraPosition - vWorld);
        float d = 99.0;
        float rise = 0.0;
        for (int i = 0; i < 14; i++) {
          float di = sdHex(vWorld.xz - isle[i], hexR * 0.97);
          if (di < d) { d = di; rise = isleRise[i]; }
        }
        float depth = smoothstep(0.0, 3.0, d);
        vec3 col = mix(shallowColor, deepColor, depth);
        float swell = 0.5 + 0.5 * sin(vWorld.x * 0.46 + vWorld.z * 0.16 - uTime * 0.32);
        col *= 0.96 + swell * 0.08;
        float band = smoothstep(0.08, 0.14, d) * (1.0 - smoothstep(0.16, 0.46, d));
        float lines = smoothstep(0.42, 0.78, 0.5 + 0.5 * sin(d * 22.0 - uTime * 1.6));
        float foam = band * max(lines, 1.0 - smoothstep(0.08, 0.16, d)) * rise;
        foam *= step(0.45, noise(vWorld.xz * 3.0 + uTime * 0.3));
        col = mix(col, foamColor, foam * 0.85 * (1.0 - stars * 0.7));
        vec3 halfV = normalize(normalize(sunDir) + viewDir);
        float spec = pow(max(dot(n, halfV), 0.0), 64.0);
        col += sunColor * spec * 0.35 * sunAmt * (1.0 - stars * 0.8);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });
  waterMat.uniforms.sunDir.value = skySunDir;
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.receiveShadow = false;
  scene.add(water);
  {
    const pause = pauseSlice();
    if (pause) await pause;
  }

  const sandMat = new THREE.MeshBasicMaterial({ color: P.ce9d6a8, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide });
  const sandGeo = new THREE.CircleGeometry(0.6, 6);
  sandGeo.rotateX(-Math.PI / 2);
  const sand = new THREE.InstancedMesh(sandGeo, sandMat, 3);
  sand.castShadow = false;
  sand.receiveShadow = false;
  const sandDummy = new THREE.Object3D();
  for (let i = 0; i < 3; i += 1) {
    const ang = (i / 3) * Math.PI * 2 + 0.5;
    sandDummy.position.set(Math.cos(ang) * 16.5, 0.015, Math.sin(ang) * 16.5);
    sandDummy.updateMatrix();
    sand.setMatrixAt(i, sandDummy.matrix);
  }
  sand.instanceMatrix.needsUpdate = true;
  scene.add(sand);

  const starPositions = [];
  for (let i = 0; i < 90; i += 1) {
    const ang = i * 2.399;
    const rad = 30 + (i % 7) * 4;
    starPositions.push(Math.cos(ang) * rad, 8 + (i % 5) * 2.2, Math.sin(ang) * rad);
  }
  const stars = new THREE.Points(
    new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(starPositions, 3)),
    new THREE.PointsMaterial({ color: P.kfff8ea, size: 1.7, sizeAttenuation: false, transparent: true, opacity: 0 }),
  );
  scene.add(stars);

  const skirtGeo = new THREE.CylinderGeometry(MESH_R * 1.08, MESH_R * 1.18, 0.1, 6);
  const coastGeo = new THREE.CylinderGeometry(MESH_R, MESH_R * 0.94, 0.38, 6);
  const topGeo = hexTopGeometry();
  skirtGeo.rotateY(Math.PI / 6);
  coastGeo.rotateY(Math.PI / 6);
  const { canvas: shadeCanvas, g: shadeG } = textureCanvas(128, 128);
  const shadeGrad = shadeG.createRadialGradient(64, 64, 0, 64, 64, 64);
  shadeGrad.addColorStop(0, "rgba(11,42,53,0.35)");
  shadeGrad.addColorStop(1, "rgba(11,42,53,0)");
  shadeG.fillStyle = shadeGrad;
  shadeG.fillRect(0, 0, 128, 128);
  const shadeTex = new THREE.CanvasTexture(shadeCanvas);
  shadeTex.colorSpace = THREE.SRGBColorSpace;
  const shadeGeo = new THREE.PlaneGeometry(MESH_R * 3.2, MESH_R * 3.2);
  shadeGeo.rotateX(-Math.PI / 2);
  const shadeMat = new THREE.MeshBasicMaterial({ map: shadeTex, transparent: true, depthWrite: false });
  const box = new THREE.BoxGeometry(1, 1, 1);
  const unitCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
  const unitCone = new THREE.ConeGeometry(0.5, 1, 6);
  // Radius 0.5. Crew and walker heads scale it by 0.2, which is a 0.1 head.
  const unitSphere = new THREE.IcosahedronGeometry(0.5, 1);
  const unitTorus = new THREE.TorusGeometry(0.5, 0.1, 6, 16);
  const roofGeo = new THREE.ConeGeometry(0.24, 0.3, 4);
  roofGeo.rotateY(Math.PI / 4);
  const trunkGeo = new THREE.CylinderGeometry(0.035, 0.05, 0.16, 5);
  const crownGeo = new THREE.ConeGeometry(0.16, 0.34, 6);
  const glowGeo = new THREE.CircleGeometry(MESH_R * 1.72, 6);
  glowGeo.rotateX(-Math.PI / 2);
  // Outer rim stays short of the next island's coast. Centers are √3 * HEX_SIZE apart.
  const ringGeo = new THREE.RingGeometry(MESH_R * 0.985, MESH_R * 1.058, 6);

  const raw = data.islands.map((island) => ({ island, ...offsetToWorld(island.col, island.row) }));
  const mainland = raw.filter((p) => p.island.id !== "amr");
  const cx = mainland.reduce((s, p) => s + p.x, 0) / mainland.length;
  const cz = mainland.reduce((s, p) => s + p.z, 0) / mainland.length;

  const pickables = [];
  const views = new Map();
  const lamps = [];
  const motion = {
    uTime: waterMat.uniforms.uTime,
    uAmp: { value: reduced ? 0 : 1 },
    crowned: false,
    flagged: false,
  };
  const kit = createKit(motion);
  const life = createLife(scene, { motion, reduced });
  {
    const pause = pauseSlice();
    if (pause) await pause;
  }
  kit.geo("box", box);
  kit.geo("cyl", unitCyl);
  kit.geo("cone", unitCone);
  kit.geo("roof", roofGeo);
  kit.geo("sphere", unitSphere);
  kit.geo("torus", unitTorus);
  kit.geo("trunk", trunkGeo);
  kit.geo("crown", crownGeo);
  kit.geo("crown2", crownGeo);
  kit.geo("cone6", new THREE.ConeGeometry(0.5, 1, 6));
  kit.geo("rbox", new RoundedBoxGeometry(1, 1, 1, 2, 0.12));
  kit.geo("tetra", new THREE.TetrahedronGeometry(0.5));
  const sprigGeo = new THREE.BufferGeometry();
  sprigGeo.setAttribute("position", new THREE.Float32BufferAttribute([
    -0.5, 0, 0, 0.5, 0, 0, 0, 1, 0,
    -0.5, 0, 0, 0, 1, 0, 0.5, 0, 0,
  ], 3));
  sprigGeo.computeVertexNormals();
  kit.geo("sprig", sprigGeo);
  kit.geo("bole", new THREE.CylinderGeometry(0.32, 0.5, 1, 9));
  const leafGeo = new THREE.IcosahedronGeometry(0.5, 1);
  prepareLeaf(leafGeo);
  kit.geo("leaf", leafGeo);
  kit.geo("pine", new THREE.ConeGeometry(0.5, 1, 6));
  kit.geo("round", new THREE.IcosahedronGeometry(0.17, 0));
  kit.geo("frond", new THREE.ConeGeometry(0.05, 0.28, 3));
  kit.geo("flag", new THREE.PlaneGeometry(0.18, 0.1, 8, 1));
  const pathGeo = new THREE.PlaneGeometry(1, 1);
  pathGeo.rotateX(-Math.PI / 2);
  kit.geo("path", pathGeo);
  const hitGeo = new THREE.CylinderGeometry(MESH_R, MESH_R, 1.2, 6);
  hitGeo.rotateY(Math.PI / 6);
  const hitMat = new THREE.MeshBasicMaterial({ color: P.cffffff });
  const hitboxes = [];
  const itemHits = [];
  const itemHitGeo = new THREE.BoxGeometry(0.3, 0.78, 0.3);
  const itemHitMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

  function tag(mesh, islandId, cast = true) {
    mesh.userData = { kind: "island", islandId };
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    pickables.push(mesh);
    return mesh;
  }

  const recipeUsed = new Map();
  let recipeCursor = 0;
  function takeRecipe(islandId) {
    let used = recipeUsed.get(islandId);
    if (!used) {
      used = new Set();
      recipeUsed.set(islandId, used);
    }
    let id = recipeCursor % 40;
    let guard = 0;
    while (used.has(id) && guard < 40) {
      recipeCursor += 1;
      id = recipeCursor % 40;
      guard += 1;
    }
    used.add(id);
    recipeCursor += 1;
    return id;
  }

  function house(parent, item, x, z, index, island) {
    const group = new THREE.Group();
    group.position.set(x, 0.55, z);
    const windows = [];
    const alive = () => group.visible;
    const add = (kind, color, px, py, pz, sx = 1, sy = 1, sz = 1, rot = null, glow = false) => {
      const rec = kit.part({
        kind,
        parent: group,
        x: px,
        y: py,
        z: pz,
        sx,
        sy,
        sz,
        rx: rot?.x || 0,
        ry: rot?.y || 0,
        rz: rot?.z || 0,
        color,
        glow,
        alive,
      });
      if (glow) windows.push(rec);
      return rec;
    };
    const recipe = takeRecipe(island.id);
    void index;
    for (const part of buildingParts(recipe, island.accent)) {
      add(part.kind, part.color, part.x, part.y, part.z, part.sx, part.sy, part.sz, part.rot, part.glow);
    }
    const itemHit = new THREE.Mesh(itemHitGeo, itemHitMat);
    itemHit.position.y = 0.36;
    itemHit.visible = false;
    itemHit.castShadow = false;
    itemHit.receiveShadow = false;
    itemHit.userData = { kind: "item", islandId: island.id, itemId: item.id };
    group.add(itemHit);
    itemHits.push(itemHit);
    if (!reduced) {
      group.scale.setScalar(0);
      group.visible = false;
    }
    kit.contact(group, 0, 0.02, 0, 0.5);
    parent.add(group);
    return {
      group,
      item,
      windows,
      recipe,
      show: 1,
      shown: reduced ? 1 : 0,
      spring: 1,
      sv: 0,
      wasAwake: false,
      wakeAge: null,
      flash: 0,
      baseGlow: 0,
    };
  }

  const placed = raw.map((point) => ({
    id: point.island.id,
    x: point.x - cx,
    z: point.z - cz,
  }));
  resetDecor();

  for (const point of raw) {
    const island = point.island;
    const x = point.x - cx;
    const z = point.z - cz;
    const group = new THREE.Group();
    group.userData.islandId = island.id;
    group.userData.treeRecs = [];
    group.position.set(x, reduced ? 0 : -1.6, z);
    group.scale.setScalar(reduced ? 1 : 0.7);
    scene.add(group);

    const skirtMat = new THREE.MeshStandardMaterial({ color: P.pureWhite, roughness: 0.97, vertexColors: true });
    const coastMat = new THREE.MeshStandardMaterial({ color: P.pureWhite, roughness: 0.95, vertexColors: true });
    const landMat = new THREE.MeshStandardMaterial({ color: P.pureWhite, roughness: 0.92, map: groundMap(island) });
    const asleepUniform = { value: 0 };
    landMat.userData.asleep = asleepUniform;
    landMat.customProgramCacheKey = () => "asleep-land";
    landMat.onBeforeCompile = (shader) => {
      shader.uniforms.uAsleep = asleepUniform;
      shader.fragmentShader = `uniform float uAsleep;\n${shader.fragmentShader.replace(
        "#include <map_fragment>",
        "#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))), uAsleep);",
      )}`;
    };
    const skirt = new THREE.Mesh(layerGeo(skirtGeo, P.skirtSoil, P.skirtSoil), skirtMat);
    skirt.position.y = 0.04;
    const coast = new THREE.Mesh(layerGeo(coastGeo, P.cliff, P.beach), coastMat);
    coast.position.y = 0.22;
    const top = new THREE.Mesh(topGeo, landMat);
    top.position.y = 0.37;
    const shade = new THREE.Mesh(shadeGeo, shadeMat);
    shade.position.y = 0.01;
    shade.userData = { kind: "island", islandId: island.id };
    group.add(shade, skirt, coast, top);
    tag(skirt, island.id, false);
    tag(coast, island.id, false);
    tag(top, island.id, false);
    const hit = new THREE.Mesh(hitGeo, hitMat);
    hit.visible = false;
    hit.position.y = 0.55;
    hit.userData = { kind: "hitbox", islandId: island.id };
    group.add(hit);
    hitboxes.push(hit);

    const glowMat = new THREE.MeshBasicMaterial({
      color: island.accent,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const glow = new THREE.Mesh(glowGeo, glowMat);
    glow.position.y = 0.03;
    glow.renderOrder = 2;
    group.add(glow);

    const ring = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: island.accent,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    ring.visible = false;
    group.add(ring);

    const pinEl = document.createElement("div");
    pinEl.className = reduced ? "pin" : "pin hold";
    pinEl.dataset.island = island.id;
    pinEl.innerHTML = `<button type="button"><b>${island.no}</b></button><em></em>`;
    const pinButton = pinEl.querySelector("button");
    const pinBadge = pinButton.querySelector("b");
    pinBadge.addEventListener("animationend", () => pinBadge.classList.remove("pop"));
    pinBadge.style.setProperty("--c", island.accent);
    pinBadge.style.setProperty("--c-ink", island.accentInk);
    pinBadge.style.setProperty("--c-on-dark", island.accentOnDark);
    pinButton.setAttribute("aria-label", island.nick);
    pinButton.addEventListener("pointerenter", () => {
      pinHover = island.id;
      hoverItem = null;
      people.setHover(-1);
      if (hotIndex >= 0) {
        hotIndex = -1;
        for (const threat of threats) threat.hot = false;
      }
      if (assignHover(island.id)) refresh();
      holdRender = Math.max(holdRender, 0.3);
    });
    pinButton.addEventListener("pointerleave", () => {
      if (pinHover === island.id) pinHover = null;
      if (hoverId === island.id) {
        assignHover(null);
        refresh();
        holdRender = Math.max(holdRender, 0.3);
      }
    });
    pinButton.addEventListener("pointerdown", (event) => {
      if (event.button != null && event.button !== 0) return;
      const hit = pickHit(event);
      if (hit?.kind !== "threat") return;
      event.preventDefault();
      event.stopPropagation();
      pinButton.dataset.struck = "1";
      setTimeout(() => { delete pinButton.dataset.struck; }, 400);
      strike(threats[hit.index], event);
    });
    pinButton.addEventListener("click", (event) => {
      event.stopPropagation();
      if (pinButton.dataset.struck) {
        delete pinButton.dataset.struck;
        return;
      }
      pickCb({ kind: "island", islandId: island.id });
    });
    pinEl.querySelector("em").textContent = island.pin;
    const pin = new CSS2DObject(pinEl);
    pin.position.set(0, 1.25, 0);
    group.add(pin);

    const spots = [
      [-0.58, 0.22],
      [0.56, 0.26],
      [-0.22, 0.64],
      [0.32, 0.6],
      [0.02, -0.35],
    ];
    const buildings = [];
    for (let index = 0; index < island.items.length; index += 1) {
      const item = island.items[index];
      const [sx, sz] = spots[index] ?? spots[index % spots.length];
      buildings.push(house(group, item, sx, sz, index, island));
      const pause = pauseSlice();
      if (pause) await pause;
    }

    addKit(group, island, lamps, kit, life);
    addIslandDecor(group, island, kit, lamps, placed, spots.slice(0, island.items.length));
    group.traverse((child) => {
      if (!child.isMesh) return;
      if (!child.userData.kind) child.userData = { kind: "island", islandId: island.id };
      if (child.userData.kind === "island" && !pickables.includes(child)) pickables.push(child);
    });

    const hay = [island.name, island.nick, island.pin, island.blurb, island.blurbKid, island.source, ...island.items.flatMap((item) => [item.name, item.detail, item.kid, ...(item.keywords ?? [])])].join(" ");
    for (const item of island.items) item._hay = [item.name, item.detail, item.kid, ...(item.keywords ?? [])].join(" ");

    views.set(island.id, {
      island,
      group,
      top,
      coast,
      coastMat,
      landMat,
      skirtMat,
      skirt,
      glow,
      shade,
      ring,
      pinEl,
      buildings,
      lit: true,
      hover: 0,
      accent: new THREE.Color(island.accent),
      springY: 0,
      springV: 0,
      pulseT: null,
      pulseRing: null,
      fade: 1,
      fadeTarget: 1,
      awake: true,
      pinShown: Boolean(reduced),
      treeRecs: group.userData.treeRecs,
      introIndex: 0,
      base: new THREE.Vector3(x, 0.4, z),
      hay,
    });
    {
      const pause = pauseSlice();
      if (pause) await pause;
    }
  }

  const introOrder = [...views.values()].sort((a, b) => {
    const da = a.base.x * a.base.x + a.base.z * a.base.z;
    const db = b.base.x * b.base.x + b.base.z * b.base.z;
    if (Math.abs(da - db) > 1e-6) return da - db;
    return String(a.island.no).localeCompare(String(b.island.no));
  });
  introOrder.forEach((view, index) => {
    view.introIndex = index;
  });

  const FLOW_SPLIT = 63;
  const flowPaper = new THREE.Color(P.flowPaper);
  let flowBright = 1;
  const flowViews = data.flows.map((flow, index) => {
    const a = views.get(flow.a).base;
    const b = views.get(flow.b).base;
    const start = new THREE.Vector3(a.x, 0.78, a.z);
    const end = new THREE.Vector3(b.x, 0.78, b.z);
    const dir = end.clone().sub(start);
    dir.y = 0;
    const len = Math.max(0.001, dir.length());
    dir.multiplyScalar(1 / len);
    start.addScaledVector(dir, 1.05);
    end.addScaledVector(dir, -1.05);
    const mid = start.clone().lerp(end, 0.5);
    const bend = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar((index % 2 === 0 ? 1 : -1) * Math.min(0.7, len * 0.12));
    mid.add(bend);
    mid.y += Math.min(1.3, 0.5 + len * 0.06);
    if (mid.y > 2.2) mid.y = 2.2;
    const softA = new THREE.Color(views.get(flow.a).island.accent).lerp(flowPaper, 0.25);
    const softB = new THREE.Color(views.get(flow.b).island.accent).lerp(flowPaper, 0.25);
    const tip = new THREE.Color(views.get(flow.b).island.accent);
    const geo = new LineGeometry();
    const mat = new LineMaterial({
      vertexColors: true,
      linewidth: 3,
      worldUnits: false,
      dashed: true,
      dashSize: 0.18,
      gapSize: 0.12,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const line = new Line2(geo, mat);
    line.visible = false;
    line.userData.kind = "flow";
    line.raycast = () => {};
    line.renderOrder = 3;
    scene.add(line);
    const glowGeo = new LineGeometry();
    const glowMat = new LineMaterial({
      vertexColors: true,
      linewidth: 8,
      worldUnits: false,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const glowLine = new Line2(glowGeo, glowMat);
    glowLine.visible = false;
    glowLine.frustumCulled = false;
    glowLine.userData.kind = "flow-glow";
    glowLine.raycast = () => {};
    glowLine.renderOrder = 2;
    scene.add(glowLine);
    flow._hay = [flow.title, flow.kidTitle, flow.text, flow.kid, flow.carried, flow._alias, views.get(flow.a).island.name, views.get(flow.b).island.name, views.get(flow.a).island.nick, views.get(flow.b).island.nick].join(" ");
    return {
      flow,
      start,
      mid,
      end,
      len,
      softA,
      softB,
      tip,
      geo,
      mat,
      line,
      glowGeo,
      glowMat,
      glowLine,
      curve: new THREE.QuadraticBezierCurve3(start, mid.clone(), end),
      arch: 1,
      phase: "hidden",
      growT: 0,
      fadeT: 0,
      fadeFrom: 0,
      targetOpacity: 0,
      targetWidth: 1.5,
    };
  });

  function layoutRoute(route) {
    const mid = route.mid.clone();
    mid.y *= route.arch;
    const curve = new THREE.QuadraticBezierCurve3(route.start, mid, route.end);
    const pts = curve.getPoints(FLOW_SPLIT);
    const positions = new Float32Array(pts.length * 3);
    const colors = new Float32Array(pts.length * 3);
    const glowColors = new Float32Array(pts.length * 3);
    for (let i = 0; i < pts.length; i += 1) {
      positions[i * 3] = pts[i].x;
      positions[i * 3 + 1] = pts[i].y;
      positions[i * 3 + 2] = pts[i].z;
      const t = i / FLOW_SPLIT;
      const color = t >= 0.92 ? route.tip : route.softA.clone().lerp(route.softB, t);
      const open = flowBright > 1.5;
      colors[i * 3] = open ? color.r * flowBright : Math.min(1, color.r * flowBright);
      colors[i * 3 + 1] = open ? color.g * flowBright : Math.min(1, color.g * flowBright);
      colors[i * 3 + 2] = open ? color.b * flowBright : Math.min(1, color.b * flowBright);
      glowColors[i * 3] = color.r;
      glowColors[i * 3 + 1] = color.g;
      glowColors[i * 3 + 2] = color.b;
    }
    const drawn = Number.isFinite(route.geo.instanceCount) ? route.geo.instanceCount : 0;
    route.geo.setPositions(positions);
    route.geo.setColors(colors);
    route.line.computeLineDistances();
    route.geo.instanceCount = drawn;
    route.glowGeo.setPositions(positions);
    route.glowGeo.setColors(glowColors);
    route.glowGeo.instanceCount = drawn;
    route.curve = curve;
  }
  for (const route of flowViews) {
    layoutRoute(route);
    const pause = pauseSlice();
    if (pause) await pause;
  }

  const skinHex = [P.cf0c7a4, P.cd9a57a, P.cc48a6a, P.c8d5a3c];
  let cargoOn = false;
  const TOOL_KEY = {
    clean: "toolClean",
    check: "toolCheck",
    shield: "toolShield",
    wash: "toolWash",
    finish: "toolFinish",
  };

  function clockHour(mins = minutes) {
    return ((mins % 1440) + 1440) % 1440 / 60;
  }

  function hoursOpen(hours, mins = minutes) {
    if (!hours) return true;
    const hour = clockHour(mins);
    const spans = Array.isArray(hours[0]) ? hours : [hours];
    return spans.some((span) => hour >= span[0] && hour < span[1]);
  }

  function anchorFront(mesh, yHead, nosePos) {
    const head = new THREE.Object3D();
    head.position.y = yHead;
    const nose = new THREE.Object3D();
    nose.position.copy(nosePos);
    mesh.add(head, nose);
    return { head, nose };
  }

  let minutes = 8 * 60 + 20;
  let phase = "all";
  let pillarSet = new Set();
  let query = "";
  let showAllFlows = false;
  let namesOn = true;
  let frozen = false;
  let orbitHold = false;
  let flightCut = false;
  let bird = false;
  let hoverId = null;
  // Tick only when the pointer comes onto an island from empty space.
  function assignHover(next) {
    if (next === hoverId) return false;
    const prev = hoverId;
    hoverId = next;
    if (prev == null && next) playSfx("hover", next);
    return true;
  }
  let pinHover = null;
  let hoverItem = null;
  let hotItem = null;
  let selected = new Set();
  let spotlight = null;
  let elapsed = 0;
  const threats = [];
  const shiftMarks = [];
  let shiftState = null;
  let shiftStop = "";
  let shiftCb = () => {};
  const threatHits = [];
  const importLanes = [];
  let birdU = 0.42;
  let birdDir = 1;
  const plateMarks = [];
  let platesDirty = false;
  const ORIGINAL_FIVE = new Set(["dengue", "border", "flu", "entero", "tb"]);
  function actionLine(islandId) {
    return views.get(islandId)?.island.actions?.[0]?.label || "";
  }
  const routedOnce = new Set();
  let boastReady = false;
  let boastSpent = false;
  const eggHits = [];
  const forestEggs = [];
  const _forestAt = new THREE.Vector3();
  const _forestDir = new THREE.Vector3();
  let saucer = null;
  let pipi = null;
  let pipiMode = "hide";
  let pipiSeason = "winter";
  let pipiU = 0.28;
  let pipiFlash = 0;
  let pipiCam = null;
  let pipiWingT = 0;
  let chickMesh = null;
  let chickMat = null;
  let perchLamp = null;
  const crews = [];
  const crewMarks = [];
  const handoffPops = [];
  const handoffAt = new Map();

  function writeLane(out, points, u) {
    const n = points.length - 1;
    const x = Math.min(0.999, Math.max(0, u)) * n;
    const i = Math.min(n - 1, Math.floor(x));
    out.copy(points[i]).lerp(points[i + 1], x - i);
    return out;
  }

  function poseThreat(threat) {
    if (threat.local && threat.pad) {
      const ang = elapsed * 0.7 + threat.phase;
      const bob = actorsLive() ? Math.sin(elapsed * 1.15 + threat.phase) * 0.04 : 0;
      threat.mesh.position.set(
        threat.pad.x + Math.cos(ang) * threat.pad.radius,
        threat.pad.y + bob,
        threat.pad.z + Math.sin(ang) * threat.pad.radius,
      );
      threat.mesh.rotation.y = ang + Math.PI / 2;
      threat.mesh.updateWorldMatrix(true, true);
      platesDirty = true;
      return;
    }
    const bob = actorsLive() ? Math.sin(elapsed * 1.15 + threat.phase) * 0.06 : 0;
    if (threat.lane) {
      writeLane(_laneA, threat.lane, threat.u);
      writeLane(_laneB, threat.lane, Math.min(1, threat.u + 0.04));
      _threatDir.subVectors(_laneB, _laneA);
      _threatDir.y = 0;
      _laneSide.set(-_threatDir.z, 0, _threatDir.x);
      if (_laneSide.lengthSq() > 1e-8) _laneSide.normalize();
      else _laneSide.set(1, 0, 0);
      threat.mesh.position.copy(_laneA).addScaledVector(_laneSide, threat.side || 0);
      threat.mesh.position.y = threat.hover + bob;
      if (_threatDir.lengthSq() > 1e-8) {
        const yaw = Math.atan2(-_threatDir.x, -_threatDir.z);
        threat.mesh.rotation.y = yaw;
        if (threat.craft) {
          threat.craft.position.copy(_laneA);
          threat.craft.position.y = threat.craftY;
          threat.craft.rotation.y = yaw;
          threat.craft.visible = threat.mesh.visible;
          threat.craft.updateMatrixWorld(true);
        }
      }
    } else {
      threat.mesh.position.lerpVectors(threat.home, threat.halt, threat.u);
      threat.mesh.position.y = threat.hover + bob;
      _threatDir.subVectors(threat.halt, threat.home);
      _threatDir.y = 0;
      if (_threatDir.lengthSq() > 1e-8) threat.mesh.rotation.y = Math.atan2(-_threatDir.x, -_threatDir.z);
    }
    threat.mesh.updateWorldMatrix(true, true);
    platesDirty = true;
  }

  function poseBirds() {
    const lane = importLanes.find((item) => item.id === "north-birds");
    if (!lane?.craft) return;
    writeLane(_laneA, lane.points, birdU);
    writeLane(_laneB, lane.points, Math.min(1, birdU + 0.04));
    _threatDir.subVectors(_laneB, _laneA);
    _threatDir.y = 0;
    _laneSide.set(-_threatDir.z, 0, _threatDir.x);
    if (_laneSide.lengthSq() > 1e-8) _laneSide.normalize();
    else _laneSide.set(1, 0, 0);
    const yaw = _threatDir.lengthSq() > 1e-8 ? Math.atan2(-_threatDir.x, -_threatDir.z) : 0;
    lane.craft.position.copy(_laneA);
    lane.craft.position.y = 1.45;
    lane.craft.rotation.y = yaw;
    lane.germ.position.copy(_laneA).addScaledVector(_laneSide, 0.55);
    lane.germ.position.y = 1.45;
    lane.germ.rotation.y = yaw;
    lane.craft.updateMatrixWorld(true);
    lane.germ.updateMatrixWorld(true);
  }

  function poseCrew(crew, from, to, alpha) {
    crew.mesh.position.lerpVectors(from, to, alpha);
    crew.mesh.position.y = from.y + Math.abs(Math.sin(elapsed * 11 + crew.spread * 5)) * 0.035;
    _crewDir.subVectors(to, from);
    _crewDir.y = 0;
    if (_crewDir.lengthSq() > 1e-8) crew.mesh.rotation.y = Math.atan2(-_crewDir.x, -_crewDir.z);
    crew.mesh.updateWorldMatrix(true, true);
  }

  function faceThreat(crew) {
    crew.mesh.getWorldPosition(_crewAt);
    _crewFace.subVectors(crew.threat.mesh.position, _crewAt);
    _crewFace.y = 0;
    if (_crewFace.lengthSq() > 1e-8) crew.mesh.rotation.y = Math.atan2(-_crewFace.x, -_crewFace.z);
    crew.mesh.updateWorldMatrix(true, true);
  }

  function makeDrops(count, color) {
    const positions = new Float32Array(count * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({
      color,
      size: 0.055,
      transparent: true,
      depthWrite: false,
    }));
    pts.visible = false;
    pts.frustumCulled = false;
    return pts;
  }

  function writeDrops(points, count, rise, y0, y1) {
    const arr = points.geometry.attributes.position.array;
    for (let i = 0; i < count; i += 1) {
      arr[i * 3] = Math.sin(i * 1.7) * 0.14;
      arr[i * 3 + 1] = y0 + (y1 - y0) * rise + (i % 4) * 0.02;
      arr[i * 3 + 2] = Math.cos(i * 1.1) * 0.1 - 0.04;
    }
    points.geometry.attributes.position.needsUpdate = true;
    points.visible = true;
  }

  function playDefense(crew) {
    const threat = crew.threat;
    const tool = crew.actTool || threat.tool;
    if (crew.actTool && crew.actTool !== threat.tool) {
      crew.fx.visible = false;
      if (crew.t >= 0.45) {
        if (!crew.applied) noteDefense(crew);
        crew.actDone = true;
      }
      return;
    }
    crew.fx.visible = true;
    if (tool === "shield") {
      if (crew.t > 0.25 && threat.dir > 0) {
        threat.dir = -1;
        threat.slow = 0.35;
        if (!crew.applied) noteDefense(crew);
      }
      if (crew.t >= 0.9) crew.actDone = true;
      return;
    }
    if (tool === "clean") {
      const bucket = crew.fx.getObjectByName("bucket");
      const k = Math.min(1, crew.t / 0.6);
      if (bucket) bucket.rotation.z = -1.35 * k;
      const drops = crew.fx.getObjectByName("drops");
      if (drops) writeDrops(drops, 20, k, 0.42, -0.15);
      if (crew.t >= 0.6) {
        if (!crew.applied) {
          noteDefense(crew);
          threat.rate *= 0.6;
          threat.cleans += 1;
          if (threat.cleans >= 3) threat.fading = true;
        }
        crew.actDone = true;
      }
      return;
    }
    if (tool === "wash") {
      const bubbles = crew.fx.getObjectByName("bubbles");
      const k = Math.min(1, crew.t / 0.8);
      if (bubbles) writeDrops(bubbles, 12, k, 0.5, 0.95);
      if (crew.t >= 0.8) {
        if (!crew.applied) {
          noteDefense(crew);
          if (threat.dir > 0) threat.dir = -1;
        }
        crew.actDone = true;
      }
      return;
    }
    if (tool === "finish") {
      const cells = crew.fx.children;
      for (let i = 0; i < cells.length; i += 1) {
        cells[i].visible = crew.t >= i * 0.15;
      }
      if (crew.t >= 1.05) {
        if (!crew.applied) {
          noteDefense(crew);
          threat.fading = true;
        }
        crew.actDone = true;
      }
      return;
    }
    if (tool === "check") {
      if (crew.gate) crew.gate.visible = true;
      threat.hold = true;
      if (crew.t >= 0.4) {
        if (!crew.applied) noteDefense(crew);
        crew.actDone = true;
      }
      return;
    }
  }

  function stepCrew(crew, step) {
    const threat = crew.threat;
    if (threat.gone) {
      crew.mesh.visible = false;
      crew.labelAnchor.visible = false;
      crew.fx.visible = false;
      return;
    }
    if (crew.phase === "wait") {
      crew.mesh.visible = false;
      crew.labelAnchor.visible = false;
      crew.fx.visible = false;
      if (actorsLive() && elapsed > 0.7 && threat.dir > 0 && threat.u > 0.5) {
        crew.phase = "run";
        crew.t = 0;
        crew.mesh.visible = true;
        crew.labelAnchor.visible = true;
      }
      return;
    }
    crew.mesh.visible = true;
    crew.labelAnchor.visible = true;
    crew.t += step;
    if (crew.phase === "run") {
      const alpha = Math.min(1, crew.t / 0.62);
      poseCrew(crew, crew.home, crew.post, alpha);
      if (crew.t >= 0.62) {
        crew.phase = "act";
        crew.t = 0;
        crew.actDone = false;
        crew.applied = false;
      }
      return;
    }
    if (crew.phase === "act") {
      crew.mesh.position.copy(crew.post);
      faceThreat(crew);
      playDefense(crew);
      if (crew.actDone) {
        crew.phase = "back";
        crew.t = 0;
        if (threat.tool !== "check") crew.fx.visible = false;
      }
      return;
    }
    if (crew.phase === "back") {
      const alpha = Math.min(1, crew.t / 0.7);
      poseCrew(crew, crew.post, crew.home, alpha);
      if (crew.t >= 0.7) {
        crew.phase = "wait";
        crew.t = 0;
        crew.mesh.visible = false;
        crew.labelAnchor.visible = false;
        crew.fx.visible = false;
        crew.mesh.position.copy(crew.home);
        crew.actTool = "";
      }
    }
  }

  function makeCrew(threat, view, spread) {
    _crewDir.subVectors(threat.halt, view.base);
    _crewDir.y = 0;
    _crewDir.normalize();
    const sideX = -_crewDir.z;
    const sideZ = _crewDir.x;
    const home = new THREE.Vector3(
      _crewDir.x * 0.42 + sideX * spread * 0.45,
      0.62,
      _crewDir.z * 0.42 + sideZ * spread * 0.45,
    );
    const post = new THREE.Vector3(
      _crewDir.x * 1.28 + sideX * spread,
      0.62,
      _crewDir.z * 1.28 + sideZ * spread,
    );
    const mesh = new THREE.Group();
    mesh.scale.setScalar(1.15);
    mesh.visible = false;
    mesh.userData = { kind: "crew" };
    const skin = skinHex[crews.length % skinHex.length];
    const { head, nose } = anchorFront(mesh, 0.44, new THREE.Vector3(0, 0.43, -0.085));
    const fx = new THREE.Group();
    fx.visible = false;
    if (threat.tool === "shield") {
      const bubble = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.5, 1),
        new THREE.MeshBasicMaterial({ color: P.ke1992d, transparent: true, opacity: 0.35, depthWrite: false }),
      );
      bubble.position.y = 0.35;
      fx.add(bubble);
    } else if (threat.tool === "clean") {
      const bucket = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.06, 0.12, 8),
        new THREE.MeshStandardMaterial({ color: P.cd7e4ea, roughness: 0.55 }),
      );
      bucket.position.set(0.12, 0.32, -0.02);
      bucket.name = "bucket";
      const drops = makeDrops(20, P.cb7d7ea);
      drops.name = "drops";
      fx.add(bucket, drops);
    } else if (threat.tool === "wash") {
      const bubbles = makeDrops(12, P.cffffff);
      bubbles.name = "bubbles";
      fx.add(bubbles);
    } else if (threat.tool === "finish") {
      for (let i = 0; i < 7; i += 1) {
        const cell = new THREE.Mesh(
          new THREE.BoxGeometry(0.045, 0.03, 0.03),
          new THREE.MeshStandardMaterial({ color: P.cf4f0e6, roughness: 0.5 }),
        );
        cell.position.set((i - 3) * 0.05, 0.36, -0.06);
        fx.add(cell);
      }
    }
    const labelEl = document.createElement("div");
    labelEl.className = "crew-label";
    labelEl.textContent = t(TOOL_KEY[threat.tool]);
    const label = new CSS2DObject(labelEl);
    const labelAnchor = new THREE.Object3D();
    labelAnchor.position.set(_crewDir.x * 1.9 + sideX * spread, 1.15, _crewDir.z * 1.9 + sideZ * spread);
    labelAnchor.add(label);
    labelAnchor.visible = false;
    mesh.position.copy(home);
    fx.position.copy(post);
    view.group.add(mesh, labelAnchor, fx);
    let gate = null;
    if (threat.tool === "check") {
      gate = new THREE.Mesh(
        new THREE.PlaneGeometry(1.4, 0.9),
        new THREE.MeshBasicMaterial({ color: P.k0e8a80, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }),
      );
      gate.position.set(threat.halt.x, 0.7, threat.halt.z);
      const towardHome = new THREE.Vector3(threat.home.x - threat.halt.x, 0, threat.home.z - threat.halt.z);
      gate.rotation.y = Math.atan2(towardHome.x, towardHome.z);
      gate.visible = false;
      scene.add(gate);
    }
    crewMarks.push({ el: labelEl, key: TOOL_KEY[threat.tool] });
    return {
      labelEl,
      mesh,
      nose,
      head,
      fx,
      gate,
      labelAnchor,
      home,
      post,
      spread,
      threat,
      phase: "wait",
      t: 0,
      actDone: false,
      applied: false,
      skin,
    };
  }

  function placeCrews() {
    const groups = new Map();
    for (const threat of threats) {
      if (threat.local) continue;
      const list = groups.get(threat.islandId) ?? [];
      list.push(threat);
      groups.set(threat.islandId, list);
    }
    for (const [islandId, list] of groups) {
      const view = views.get(islandId);
      list.forEach((threat, index) => {
        const spread = (index - (list.length - 1) / 2) * 0.42;
        crews.push(makeCrew(threat, view, spread));
      });
    }
  }

  function markFront(group) {
    const head = new THREE.Object3D();
    head.name = "head";
    const nose = new THREE.Object3D();
    nose.name = "nose";
    nose.position.set(0, 0, -0.36);
    group.add(head, nose);
    return { head, nose };
  }

  function addThreat(mesh, head, nose, home, halt, rate, scale, tool, islandId) {
    const threatIndex = threats.length;
    mesh.userData = { kind: "threat", threatIndex };
    mesh.scale.setScalar(scale);
    const hit = new THREE.Mesh(
      new THREE.SphereGeometry(0.5 / scale, 12, 10),
      new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
    );
    hit.visible = false;
    hit.castShadow = false;
    hit.receiveShadow = false;
    mesh.add(hit);
    threatHits.push(hit);
    mesh.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = false;
      child.receiveShadow = false;
      child.userData.kind = "threat";
      child.userData.threatIndex = threatIndex;
    });
    scene.add(mesh);
    const threat = {
      mesh,
      head,
      nose,
      home,
      halt,
      u: 0.46 + (threats.length % 5) * 0.03,
      floor: 0.28,
      limit: 0.7,
      dir: 1,
      rate,
      phase: threats.length * 0.9,
      hover: 0.78,
      scale0: scale,
      tool,
      islandId,
      key: islandId,
      hours: null,
      plateKey: "",
      plateMode: "name",
      doUntil: 0,
      spin: null,
    };
    const mats = [];
    mesh.traverse((child) => {
      if (!child.isMesh || !child.material || mats.includes(child.material)) return;
      mats.push(child.material);
    });
    threat.mats = mats;
    threat.slow = 1;
    threat.hold = false;
    threat.holdAt = 0.86;
    threat.fading = false;
    threat.fadeT = 0;
    threat.gone = false;
    threat.cleans = 0;
    threat.rate0 = rate;
    threat.hit = hit;
    threat.hoverK = 1;
    threat.hot = false;
    threat.freeze = 0;
    threat.squashT = -1;
    threat.wobble = 0;
    threat.flash = 0;
    threat.coolUntil = 0;
    threat.hits = [];
    threat.sinking = false;
    threat.sinkT = 0;
    threat.rising = false;
    threat.riseT = 0;
    threat.away = 0;
    threat.playerPush = false;
    threat.taps = 0;
    threat.baseColors = mats.map((mat) => mat.color.clone());
    threats.push(threat);
    poseThreat(threat);
  }

  function setThreatOpacity(threat, opacity) {
    threat.mesh.visible = opacity > 0.02;
    for (const mat of threat.mats) {
      mat.transparent = opacity < 0.99;
      mat.opacity = opacity;
      mat.depthWrite = opacity > 0.85;
    }
  }

  function makeVirus(color) {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.55,
      flatShading: true,
    });
    group.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 1), bodyMat));
    const spikeGeo = new THREE.ConeGeometry(0.035, 0.09, 5);
    const spikeMat = new THREE.MeshStandardMaterial({ color: P.kffd0a8, roughness: 0.6, flatShading: true });
    const spikes = new THREE.InstancedMesh(spikeGeo, spikeMat, 12);
    const dummy = new THREE.Object3D();
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < 12; i += 1) {
      const y = 1 - (i / 11) * 2;
      const ring = Math.sqrt(Math.max(0, 1 - y * y));
      const ang = i * 2.399;
      const d = new THREE.Vector3(Math.cos(ang) * ring, y, Math.sin(ang) * ring).normalize();
      dummy.position.copy(d).multiplyScalar(0.17);
      dummy.quaternion.setFromUnitVectors(up, d);
      dummy.updateMatrix();
      spikes.setMatrixAt(i, dummy.matrix);
    }
    spikes.instanceMatrix.needsUpdate = true;
    group.add(spikes);
    return { group, ...markFront(group) };
  }

  function makeRod() {
    // Aligned span was 0.725. 0.883 brings it to 0.64, under 1.5× the shortest house.
    const fit = 0.883;
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: P.c8ed15a, roughness: 0.55 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.07 * fit, 0.32 * fit, 4, 12), mat);
    body.rotation.x = Math.PI / 2;
    group.add(body);
    const tailMat = new THREE.MeshStandardMaterial({ color: P.ce7f0cf, roughness: 0.45 });
    const tails = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.005 * fit, 0.003 * fit, 0.26 * fit, 4), tailMat, 4);
    const tailDummy = new THREE.Object3D();
    for (let i = 0; i < 4; i += 1) {
      tailDummy.position.set((i - 1.5) * 0.028 * fit, -0.015 * fit, 0.3 * fit);
      tailDummy.rotation.set(Math.PI / 2, 0, (i - 1.5) * 0.35);
      tailDummy.updateMatrix();
      tails.setMatrixAt(i, tailDummy.matrix);
    }
    tails.instanceMatrix.needsUpdate = true;
    tails.castShadow = false;
    tails.receiveShadow = false;
    group.add(tails);
    return { group, ...markFront(group) };
  }

  function mergeLocal(parts, material) {
    const originals = new Set();
    const geos = parts.map((mesh) => {
      mesh.updateMatrix();
      originals.add(mesh.geometry);
      const geo = mesh.geometry.clone();
      geo.applyMatrix4(mesh.matrix);
      return geo;
    });
    const merged = mergeGeometries(geos, false);
    for (const geo of geos) geo.dispose();
    for (const geo of originals) geo.dispose();
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    return mesh;
  }

  function makeMosquito(look = {}) {
    // Wings 0.28 and legs 0.16, then 0.858 so the aligned span stays under 0.66.
    const fit = 0.858;
    const s = (n) => n * fit;
    const round = Boolean(look.round);
    const group = new THREE.Group();
    const dark = new THREE.MeshStandardMaterial({ color: look.dark || P.k2a2630, roughness: 0.62, flatShading: true });
    const pale = new THREE.MeshStandardMaterial({ color: look.pale || P.cf2ede2, roughness: 0.55, flatShading: true });
    const darkParts = [];
    const paleParts = [];
    for (let i = 0; i < 5; i += 1) {
      const seg = new THREE.Mesh(new THREE.SphereGeometry(s(0.05 - i * 0.005), 8, 6), i % 2 ? pale : dark);
      seg.scale.set(1, 0.7, 1.2);
      seg.position.z = s(0.02 + i * 0.07);
      (i % 2 ? paleParts : darkParts).push(seg);
    }
    const thorax = new THREE.Mesh(new THREE.SphereGeometry(s(round ? 0.09 : 0.07), 10, 8), round ? pale : dark);
    thorax.position.z = s(-0.07);
    if (round) thorax.scale.set(1.15, 1.05, 1.2);
    const head = new THREE.Mesh(new THREE.SphereGeometry(s(0.048), 10, 8), dark);
    head.position.z = s(-0.16);
    const beak = new THREE.Mesh(new THREE.CylinderGeometry(s(0.008), s(0.008), s(0.16), 5), dark);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, s(-0.012), s(-0.28));
    darkParts.push(head, beak);
    if (round) paleParts.push(thorax);
    else darkParts.push(thorax);
    const legGeo = new THREE.CylinderGeometry(s(0.012), s(0.012), s(0.16), 5);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i += 1) {
        const leg = new THREE.Mesh(legGeo, dark);
        leg.position.set(s(side * 0.07), s(-0.05), s(-0.08 + i * 0.06));
        leg.rotation.z = side * 1.05;
        leg.rotation.x = -0.35 + i * 0.28;
        darkParts.push(leg);
      }
    }
    const wingMat = new THREE.MeshStandardMaterial({
      color: look.wing || P.kdff3ff,
      transparent: true,
      opacity: 0.35,
      roughness: 0.12,
      flatShading: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const wingL = new THREE.Mesh(new THREE.PlaneGeometry(s(0.28), s(0.11)), wingMat);
    wingL.position.set(s(-0.16), s(0.07), s(-0.02));
    wingL.rotation.z = 0.4;
    wingL.rotation.y = 0.25;
    const wingR = wingL.clone();
    wingR.position.x = s(0.16);
    wingR.rotation.z = -0.4;
    wingR.rotation.y = -0.25;
    group.add(mergeLocal(darkParts, dark), mergeLocal(paleParts, pale), mergeLocal([wingL, wingR], wingMat));
    const marks = markFront(group);
    marks.nose.position.set(0, -0.01, -0.4);
    return { group, ...marks };
  }

  function makeSpots() {
    const group = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 12, 10),
      new THREE.MeshStandardMaterial({ color: P.cf2ede2, roughness: 0.55, flatShading: true }),
    );
    group.add(body);
    const spotGeo = new THREE.SphereGeometry(0.032, 6, 5);
    const spotMat = new THREE.MeshStandardMaterial({ color: P.kc45a3a, roughness: 0.5, flatShading: true });
    const spots = new THREE.InstancedMesh(spotGeo, spotMat, 8);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 8; i += 1) {
      const y = 1 - (i / 7) * 2;
      const ring = Math.sqrt(Math.max(0, 1 - y * y));
      const ang = i * 2.399;
      const dir = new THREE.Vector3(Math.cos(ang) * ring, y, Math.sin(ang) * ring).normalize();
      dummy.position.copy(dir).multiplyScalar(0.145);
      dummy.scale.setScalar(0.85 + (i % 3) * 0.1);
      dummy.updateMatrix();
      spots.setMatrixAt(i, dummy.matrix);
    }
    spots.instanceMatrix.needsUpdate = true;
    spots.castShadow = false;
    spots.receiveShadow = false;
    group.add(spots);
    return { group, ...markFront(group) };
  }

  {
    const isle = waterMat.uniforms.isle.value;
    let isleIndex = 0;
    let span = 0;
    for (const view of views.values()) {
      isle[isleIndex++].set(view.base.x, view.base.z);
      span = Math.max(span, Math.hypot(view.base.x, view.base.z));
    }
    const ringR = span + 4;
    const gap = 2.7;
    function approach(index, focus) {
      const ang = (index * 72 + 18) * Math.PI / 180;
      const home = new THREE.Vector3(Math.cos(ang) * ringR, 0, Math.sin(ang) * ringR);
      const awayX = home.x - focus.x;
      const awayZ = home.z - focus.z;
      const len = Math.hypot(awayX, awayZ) || 1;
      const halt = new THREE.Vector3(focus.x + (awayX / len) * gap, 0, focus.z + (awayZ / len) * gap);
      return { home, halt };
    }
    const roster = [
      { make: () => makeMosquito(), id: "dengue", tool: "clean", rate: 0.046, plate: "plateAedes" },
      { make: () => makeMosquito(), id: "border", tool: "check", rate: 0.04, plate: "plateAedes" },
      { make: () => makeVirus(P.kd2694a), id: "flu", tool: "shield", rate: 0.038, plate: "plateFlu" },
      { make: () => makeVirus(P.c5aa86a), id: "entero", tool: "wash", rate: 0.04, plate: "plateEntero" },
      { make: () => makeRod(), id: "tb", tool: "finish", rate: 0.034, plate: "plateTb" },
      { make: () => makeSpots(), id: "vax", key: "measles", tool: "shield", rate: 0.036, plate: "plateMeasles" },
      { make: () => makeMosquito({ dark: P.k2a2026, pale: P.k8a7a5c, wing: P.k8aa4b4, round: true }), id: "vax", key: "dusk", tool: null, rate: 0, plate: "plateDusk", hours: [[5, 6.5], [17, 19]], local: true },
    ];
    function makePaddy(group) {
      const root = new THREE.Group();
      root.name = "paddy";
      root.position.set(0.15, 0.56, 1.12);
      const field = new THREE.Mesh(
        new THREE.PlaneGeometry(0.46, 0.32),
        new THREE.MeshStandardMaterial({ color: P.k6e9a66, roughness: 0.86 }),
      );
      const water = new THREE.Mesh(
        new THREE.PlaneGeometry(0.28, 0.16),
        new THREE.MeshStandardMaterial({ color: P.k98e7da, roughness: 0.28 }),
      );
      field.rotation.x = -Math.PI / 2;
      water.rotation.x = -Math.PI / 2;
      water.position.y = 0.015;
      field.castShadow = false;
      water.castShadow = false;
      field.receiveShadow = false;
      water.receiveShadow = false;
      field.raycast = () => {};
      water.raycast = () => {};
      root.add(field, water);
      group.add(root);
      return root;
    }
    roster.forEach((spec, index) => {
      const built = spec.make();
      const raid = approach(index, views.get(spec.id).base);
      addThreat(built.group, built.head, built.nose, raid.home, raid.halt, spec.rate, 1.1, spec.tool, spec.id);
      const threat = threats[threats.length - 1];
      threat.key = spec.key || spec.id;
      const shiftRow = rowByKey(threat.key);
      threat.accept = shiftRow ? shiftRow.accept.slice() : (spec.tool ? [spec.tool] : []);
      threat.bestTool = shiftRow?.best || spec.tool || "";
      threat.hours = spec.hours || null;
      threat.plateKey = spec.plate;
      threat.spin = built.spin || null;
      if (spec.local) {
        threat.local = true;
        threat.pad = { x: 0.15, y: 0.96, z: 1.12, radius: 0.16 };
        const view = views.get(spec.id);
        view.group.add(threat.mesh);
        if (!view.group.getObjectByName("paddy")) makePaddy(view.group);
        poseThreat(threat);
      }
      if (threat.hours && !hoursOpen(threat.hours)) threat.mesh.visible = false;
      const plateEl = document.createElement("div");
      plateEl.className = "threat-name";
      plateEl.dataset.plate = spec.plate;
      plateEl.dataset.key = spec.key || spec.id;
      plateEl.setAttribute("role", "img");
      plateEl.setAttribute("aria-label", t(spec.plate));
      plateEl.textContent = t(spec.plate);
      const plate = new CSS2DObject(plateEl);
      plate.position.set(0, 0.85, 0);
      threat.mesh.add(plate);
      threat.plateEl = plateEl;
      plateMarks.push({
        el: plateEl,
        key: spec.plate,
        threat,
      });
    });
    placeCrews();
  }

  const liftWhite = new THREE.Color(P.pureWhite);
  const toolKey = {
    clean: "toolClean",
    check: "toolCheck",
    shield: "toolShield",
    wash: "toolWash",
    finish: "toolFinish",
  };
  const sparkColor = {
    clean: P.k7ec8e0,
    wash: P.pureWhite,
    shield: P.ke1992d,
    finish: P.c8ed15a,
    check: P.k0e8a80,
  };
  const sparkGeo = new THREE.SphereGeometry(0.035, 8, 6);
  const sparkMat = new THREE.MeshBasicMaterial({ color: P.pureWhite, transparent: true, opacity: 1, depthWrite: false });
  const sparks = new THREE.InstancedMesh(sparkGeo, sparkMat, 16);
  sparks.frustumCulled = false;
  sparks.visible = false;
  sparks.castShadow = false;
  sparks.receiveShadow = false;
  scene.add(sparks);
  const sparkDummy = new THREE.Object3D();
  const sparkP = Array.from({ length: 16 }, () => new THREE.Vector3());
  const sparkV = Array.from({ length: 16 }, () => new THREE.Vector3());
  let sparkLife = 0;
  let shakeLeft = 0;
  const tipEl = document.createElement("div");
  tipEl.className = "threat-tip";
  const tipObj = new CSS2DObject(tipEl);
  tipObj.visible = false;
  scene.add(tipObj);
  let hotIndex = -1;
  const isleGeo = new THREE.BoxGeometry(0.05, 0.05, 0.05);
  const isleMat = new THREE.MeshBasicMaterial({ color: P.pureWhite, transparent: true, opacity: 1, depthWrite: false });
  const isleBits = new THREE.InstancedMesh(isleGeo, isleMat, 10);
  isleBits.frustumCulled = false;
  isleBits.visible = false;
  isleBits.castShadow = false;
  isleBits.receiveShadow = false;
  scene.add(isleBits);
  const isleDummy = new THREE.Object3D();
  const isleP = Array.from({ length: 10 }, () => new THREE.Vector3());
  const isleV = Array.from({ length: 10 }, () => new THREE.Vector3());
  let isleLife = 0;
  const itemTipEl = document.createElement("div");
  itemTipEl.className = "item-tip";
  const itemTip = new CSS2DObject(itemTipEl);
  itemTip.visible = false;
  scene.add(itemTip);

  const blobGeo = new THREE.CircleGeometry(0.28, 10);
  blobGeo.rotateX(-Math.PI / 2);
  const blobs = new THREE.InstancedMesh(
    blobGeo,
    new THREE.MeshBasicMaterial({ color: P.c041014, transparent: true, opacity: 0.25, depthWrite: false }),
    threats.length + crews.length,
  );
  blobs.frustumCulled = false;
  blobs.castShadow = false;
  blobs.receiveShadow = false;
  scene.add(blobs);
  const blobDummy = new THREE.Object3D();
  function poseBlobs() {
    let index = 0;
    const put = (object, show, scale) => {
      object.getWorldPosition(_blobAt);
      blobDummy.position.set(_blobAt.x, 0.03, _blobAt.z);
      blobDummy.scale.setScalar(show ? scale : 0);
      blobDummy.updateMatrix();
      blobs.setMatrixAt(index, blobDummy.matrix);
      index += 1;
    };
    for (const threat of threats) put(threat.mesh, threat.mesh.visible && !threat.gone, 1.15);
    for (const crew of crews) put(crew.mesh, crew.mesh.visible, 0.55);
    blobs.instanceMatrix.needsUpdate = true;
  }

  let pickCb = () => {};
  let arriveCb = () => {};
  let rideCb = () => {};
  let dutyCb = () => {};
  let glowReady = false;
  const wakeQueue = [];
  const liveWakes = [];
  let markCb = () => {};
  let strikeCb = () => {};
  let repelCb = () => {};
  {
    const pause = pauseSlice();
    if (pause) await pause;
  }
  const people = createPeople({
    scene,
    renderer,
    camera,
    views,
    flows: data.flows,
    crews,
    deviceClass,
    onArrive: (event) => {
      flashHandoff(event.to, event.carried);
      playSfx("arrive");
      arriveCb(event);
    },
  });
  {
    const pause = pauseSlice();
    if (pause) await pause;
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const view of views.values()) {
    minX = Math.min(minX, view.base.x);
    maxX = Math.max(maxX, view.base.x);
    minZ = Math.min(minZ, view.base.z);
    maxZ = Math.max(maxZ, view.base.z);
  }
  // The island group is a tall, narrow chain. Fitting its circumcircle
  // left the pin row under 300px on a 390-wide screen, so the distance
  // uses the horizontal and vertical half-extents separately.
  const overviewTarget = new THREE.Vector3((minX + maxX) / 2, 0.25, (minZ + maxZ) / 2);
  const overviewHalf = {
    x: (maxX - minX) / 2 + 0.95,
    z: (maxZ - minZ) / 2 + 2.05,
  };
  function viewSize() {
    return {
      W: canvas.clientWidth || window.innerWidth || 1,
      H: canvas.clientHeight || window.innerHeight || 1,
    };
  }
  const opening = viewSize();
  const safeGoal = { top: 48, right: opening.W - 16, bottom: opening.H - 48, left: 16 };
  let safeNow = { ...safeGoal };
  let safeFrom = { ...safeGoal };
  let safeT = 1;
  let focusHalf = null;
  let zoomed = false;
  let personFocus = -1;
  let rush = 0;
  let overviewRadius = 28;
  let maxR = Math.max(48, overviewRadius * 1.25);
  let badgeNudge = 0;
  const cam = { theta: 0.18, phi: 1.02, radius: overviewRadius, target: overviewTarget.clone() };
  const goal = { theta: cam.theta, radius: overviewRadius };
  let userPhi = cam.phi;
  const goalTarget = overviewTarget.clone();
  let flight = null;
  let ride = null;
  let voyage = null;
  const _rideAt = new THREE.Vector3();
  const _rideAhead = new THREE.Vector3();
  const _rideDir = new THREE.Vector3();
  let coasting = false;
  let lastInput = performance.now();
  let celebrateCb = null;
  let ribbon = null;
  const ribbonDummy = new THREE.Object3D();
  function noteInput() { lastInput = performance.now(); }
  let pinchGesture = false;
  const orbitVel = { theta: 0, phi: 0 };

  function actorsLive(now = performance.now()) {
    if (reduced) return true;
    if (!introAt) return false;
    return now - introAt >= 2400;
  }

  function introClock(now = performance.now()) {
    if (reduced) return 10000;
    if (!introAt) return 0;
    return now - introAt;
  }

  // Positive setViewOffset y lifts the frame: offsetY = H/2 - safeCenterY.
  // A safe rect in the upper half (UI along the bottom) therefore uses a positive y.
  function applyViewOffset() {
    const { W, H } = viewSize();
    const cx = (safeNow.left + safeNow.right) / 2;
    const cy = (safeNow.top + safeNow.bottom) / 2;
    const pan = !focusHalf && !zoomed ? badgeNudge : 0;
    camera.aspect = W / H;
    camera.setViewOffset(W, H, -(cx - W / 2) + pan, -(cy - H / 2), W, H);
  }

  function fitDistance(halfX, halfZ) {
    const { W, H } = viewSize();
    const fw = Math.max(0.18, (safeNow.right - safeNow.left) / Math.max(1, W));
    const fh = Math.max(0.18, (safeNow.bottom - safeNow.top) / Math.max(1, H));
    const vHalf = THREE.MathUtils.degToRad(camera.fov / 2);
    const hHalf = Math.atan(Math.tan(vHalf) * (W / Math.max(1, H)));
    const dH = Math.max(0.4, halfX) / Math.tan(hHalf) / fw;
    const dV = Math.max(0.4, halfZ) / Math.tan(vHalf) / fh * 0.62;
    return Math.max(dV, dH) * 1.06;
  }

  function applyFit() {
    overviewRadius = fitDistance(overviewHalf.x, overviewHalf.z);
    maxR = Math.max(48, overviewRadius * 1.25);
    const parked = !reduced && !introAt && !flight && !focusHalf && !zoomed;
    if (!zoomed && !parked) {
      if (bird) goal.radius = Math.min(maxR, overviewRadius + 8);
      else if (!focusHalf) goal.radius = overviewRadius;
      else goal.radius = Math.min(maxR, fitDistance(focusHalf.x, focusHalf.z));
    }
    applyViewOffset();
  }

  function stopCoast() {
    coasting = false;
    orbitVel.theta = 0;
    orbitVel.phi = 0;
  }

  function beginFlight(to, opts) {
    ride = null;
    if (flightCut) {
      cam.theta = to.theta;
      cam.phi = to.phi;
      cam.radius = to.radius;
      cam.target.copy(to.target);
      goal.theta = to.theta;
      goal.radius = to.radius;
      userPhi = to.phi;
      goalTarget.copy(to.target);
      flight = null;
      placeCamera();
      return;
    }
    flight = {
      t0: performance.now(),
      dur: opts.duration,
      arc: Boolean(opts.arc),
      intro: Boolean(opts.intro),
      trackFit: Boolean(opts.trackFit),
      person: Boolean(opts.person),
      distance: opts.distance || 0,
      from: {
        theta: cam.theta,
        phi: cam.phi,
        radius: cam.radius,
        target: cam.target.clone(),
      },
      to: {
        theta: to.theta,
        phi: to.phi,
        radius: to.radius,
        target: to.target.clone(),
      },
    };
  }

  function chickRungSkips() {
    return gfxState.rung === "nopost" || gfxState.rung === "rescue";
  }

  function placeChick() {
    if (!chickMesh || !pipi) return;
    pipi.group.updateWorldMatrix(true, false);
    _chickWorld.copy(_chickLocal);
    pipi.group.localToWorld(_chickWorld);
    chickMesh.position.copy(_chickWorld);
    pipi.group.getWorldQuaternion(_chickQuat);
    chickMesh.quaternion.copy(_chickQuat);
    chickMesh.scale.setScalar(0.55);
  }

  function clearCelebrateChick() {
    if (!chickMesh) return;
    chickMesh.removeFromParent();
    chickMat?.dispose();
    chickMesh = null;
    chickMat = null;
  }

  function mountCelebrateChick() {
    if (chickMesh || reduced || chickRungSkips() || !pipi) return;
    const body = pipi.group.getObjectByName("body");
    if (!body?.geometry) return;
    if (!pipi.group.visible && pipiMode !== "perch" && pipiMode !== "wood" && pipiMode !== "fly" && pipiMode !== "flash") {
      const lane = northLane();
      if (lane?.points?.length) poseSpoonbill(pipi.group, lane.points, 0.35);
    }
    chickMat = new THREE.MeshStandardMaterial({ color: P.cffffff, roughness: 0.7, flatShading: true });
    chickMesh = new THREE.Mesh(body.geometry, chickMat);
    chickMesh.name = "chick";
    chickMesh.castShadow = false;
    chickMesh.receiveShadow = false;
    scene.add(chickMesh);
    placeChick();
  }

  function finishCelebrate() {
    clearCelebrateChick();
    const cb = celebrateCb;
    celebrateCb = null;
    if (typeof cb === "function") cb();
  }

  function cancelFlight() {
    ride = null;
    if (!flight) return;
    const celebrate = Boolean(flight.celebrate);
    if ((flight.pipiOut || flight.pipiBack) && pipiCam) pipiCam.cancelled = true;
    flight = null;
    goal.theta = cam.theta;
    goal.radius = cam.radius;
    userPhi = cam.phi;
    goalTarget.copy(cam.target);
    if (celebrate) {
      voyage = null;
      finishCelebrate();
    }
  }

  function easeInOutSine(t) {
    const x = t < 0 ? 0 : t > 1 ? 1 : t;
    return -(Math.cos(Math.PI * x) - 1) / 2;
  }

  function stepFlight() {
    if (!flight) return;
    if (flight.person && personFocus >= 0) {
      const at = people.spot(personFocus);
      if (at) flight.to.target.set(at.x, at.y + 0.35, at.z);
    } else if (flight.intro) {
      flight.to.radius = overviewRadius;
      flight.to.target.copy(overviewTarget);
    } else if (flight.trackFit) {
      flight.to.radius = goal.radius;
      flight.to.target.copy(goalTarget);
    }
    const raw = (performance.now() - flight.t0) / Math.max(1, flight.dur);
    const done = raw >= 1;
    const e = done ? 1 : (flight.ease === "sine" ? easeInOutSine(raw) : easeInOutCubic(raw));
    const delta = flight.spin ? flight.to.theta - flight.from.theta : wrapAngle(flight.to.theta - flight.from.theta);
    const arc = !done && flight.arc ? Math.sin(Math.PI * e) * Math.min(6, flight.distance * 0.4) : 0;
    cam.theta = flight.from.theta + delta * e;
    cam.phi = THREE.MathUtils.clamp(flight.from.phi + (flight.to.phi - flight.from.phi) * e, 0.32, 1.22);
    cam.radius = flight.from.radius + (flight.to.radius - flight.from.radius) * e + arc;
    cam.target.lerpVectors(flight.from.target, flight.to.target, e);
    goal.theta = cam.theta;
    userPhi = cam.phi;
    if (!done) return;
    const celebrate = Boolean(flight.celebrate);
    const pipiBack = flight.pipiBack;
    cam.radius = flight.to.radius;
    cam.phi = THREE.MathUtils.clamp(flight.to.phi, 0.32, 1.22);
    cam.theta = flight.from.theta + delta;
    cam.target.copy(flight.to.target);
    goal.theta = cam.theta;
    goal.radius = cam.radius;
    userPhi = cam.phi;
    goalTarget.copy(cam.target);
    flight = null;
    if (celebrate) finishCelebrate();
    if (pipiBack) {
      zoomed = pipiBack.zoomed;
      bird = pipiBack.bird;
    }
  }

  function frameWide() {
    focusHalf = null;
    zoomed = false;
    personFocus = -1;
    stopCoast();
    goalTarget.copy(overviewTarget);
    applyFit();
    const endPhi = bird ? 0.58 : userPhi;
    const dist = Math.hypot(
      cam.target.x - goalTarget.x,
      cam.target.y - goalTarget.y,
      cam.target.z - goalTarget.z,
      (goal.radius - cam.radius) * 0.5,
    );
    if (dist < 0.05 && Math.abs(endPhi - cam.phi) < 0.02 && !flight) {
      cam.phi = endPhi;
      userPhi = endPhi;
      cam.radius = goal.radius;
      cam.target.copy(goalTarget);
      goal.theta = cam.theta;
      return;
    }
    beginFlight({
      theta: cam.theta,
      phi: endPhi,
      radius: goal.radius,
      target: goalTarget.clone(),
    }, { duration: 900, distance: dist, arc: true, trackFit: true });
  }

  function easeSafe(step) {
    if (safeT >= 1) return;
    safeT = Math.min(1, safeT + step / 0.4);
    const e = 1 - (1 - safeT) ** 2;
    safeNow.top = safeFrom.top + (safeGoal.top - safeFrom.top) * e;
    safeNow.right = safeFrom.right + (safeGoal.right - safeFrom.right) * e;
    safeNow.bottom = safeFrom.bottom + (safeGoal.bottom - safeFrom.bottom) * e;
    safeNow.left = safeFrom.left + (safeGoal.left - safeFrom.left) * e;
    applyFit();
  }

  function setSafeRect(rect) {
    const { W, H } = viewSize();
    const next = {
      top: Number(rect.top) || 0,
      right: Number(rect.right) || W,
      bottom: Number(rect.bottom) || H,
      left: Number(rect.left) || 0,
    };
    if (next.bottom - next.top < 120 || next.right - next.left < 80) {
      next.top = 48;
      next.bottom = Math.max(168, H - 48);
      next.left = 16;
      next.right = Math.max(96, W - 16);
    }
    const changed = ["top", "right", "bottom", "left"].some((key) => Math.abs(next[key] - safeGoal[key]) > 0.5);
    if (!changed) return;
    safeFrom = { ...safeNow };
    safeGoal.top = next.top;
    safeGoal.right = next.right;
    safeGoal.bottom = next.bottom;
    safeGoal.left = next.left;
    safeT = 0;
  }

  const pointers = new Map();
  let dragged = 0;

  function placeCamera() {
    const sp = Math.sin(cam.phi);
    let x = cam.target.x + cam.radius * sp * Math.sin(cam.theta);
    let y = cam.target.y + cam.radius * Math.cos(cam.phi);
    let z = cam.target.z + cam.radius * sp * Math.cos(cam.theta);
    let lx = cam.target.x;
    let ly = cam.target.y;
    let lz = cam.target.z;
    if (shakeLeft > 0) {
      const amp = 0.08 * (shakeLeft / 0.25);
      x += (Math.random() - 0.5) * 2 * amp;
      y += (Math.random() - 0.5) * 2 * amp;
      z += (Math.random() - 0.5) * 2 * amp;
      lx += (Math.random() - 0.5) * 2 * amp;
      ly += (Math.random() - 0.5) * 2 * amp;
      lz += (Math.random() - 0.5) * 2 * amp;
    }
    const look = camera.userData;
    if (shakeLeft <= 0 && camera.position.x === x && camera.position.y === y && camera.position.z === z
      && look._lx === lx && look._ly === ly && look._lz === lz) return;
    look._lx = lx;
    look._ly = ly;
    look._lz = lz;
    camera.position.set(x, y, z);
    camera.lookAt(lx, ly, lz);
    camera.updateMatrixWorld();
  }

  function phaseOk(id) {
    return phase === "all" || id === phase;
  }

  function pillarOk(island) {
    if (!pillarSet.size) return true;
    return island.pillars.some((id) => pillarSet.has(id));
  }

  function queryKind(view) {
    if (!query) return "all";
    if (norm(view.hay).includes(query)) return "island";
    if (view.island.items.some((item) => norm(item._hay).includes(query))) return "item";
    if (data.flows.some((flow) => (flow.a === view.island.id || flow.b === view.island.id) && norm(flow._hay).includes(query))) return "flow";
    return null;
  }

  function poseRing(view) {
    if (view.flashT != null) return;
    const picked = selected.has(view.island.id);
    view.ring.visible = picked || view.hover > 0.04;
    view.ring.material.opacity = 0.6;
    view.ring.scale.setScalar(1);
  }

  const _gradePt = new THREE.Vector3();

  function outlineMeshes(view) {
    const meshes = [view.skirt, view.coast, view.top];
    for (const building of view.buildings) {
      building.group.traverse((child) => {
        if (!child.isMesh || child.userData.kind === "item") return;
        meshes.push(child);
      });
    }
    return meshes;
  }

  function focusPose(view) {
    let minY = 1;
    let maxY = 0;
    let count = 0;
    const take = (x, y, z) => {
      _gradePt.set(x, y, z).project(camera);
      if (_gradePt.z > 1) return;
      const uv = _gradePt.y * 0.5 + 0.5;
      minY = Math.min(minY, uv);
      maxY = Math.max(maxY, uv);
      count += 1;
    };
    const base = view.base;
    take(base.x, 0.15, base.z);
    take(base.x, 1.7, base.z);
    take(base.x + MESH_R, 0.4, base.z);
    take(base.x - MESH_R, 0.4, base.z);
    take(base.x, 0.4, base.z + MESH_R);
    take(base.x, 0.4, base.z - MESH_R);
    if (!count) return { r: 0.45, band: 0.2 };
    const mid = (minY + maxY) * 0.5;
    const half = (maxY - minY) * 0.5 + 0.04;
    return {
      r: THREE.MathUtils.clamp(mid, 0.08, 0.92),
      band: THREE.MathUtils.clamp(half, 0.08, 0.36),
    };
  }

  function poseGrade() {
    if (!post) return;
    const ids = [...selected];
    if (ids.length) {
      const id = hoverId && selected.has(hoverId) ? hoverId : ids[0];
      const view = views.get(id);
      const meshes = [];
      for (const item of ids) {
        const entry = views.get(item);
        if (entry) meshes.push(...outlineMeshes(entry));
      }
      post.setOutline(meshes, { selected: true, accent: view?.island.accent || P.pureWhite });
      const posed = view ? focusPose(view) : { r: 0.45, band: 0.2 };
      post.setFocus(posed.r, posed.band);
    } else if (hoverId && views.get(hoverId)) {
      post.setOutline(outlineMeshes(views.get(hoverId)), { selected: false });
      post.setFocus(0.45, 0.2);
    } else {
      post.setOutline([], { selected: false });
      post.setFocus(0.45, 0.2);
    }
  }

  function refresh() {
    for (const view of views.values()) {
      const kind = queryKind(view);
      const on = Boolean(kind) && pillarOk(view.island) && (phase === "all" || view.island.items.some((item) => phaseOk(item.phase)));
      view.lit = on;
      view.group.userData.lit = on;
      view.fadeTarget = on ? 1 : 0.14;
      if (on && spotlight && !spotlight.has(view.island.id)) view.fadeTarget = 0.25;
      if (view.fadeTarget < 1 || view.fade < 0.999) {
        for (const mat of [view.coastMat, view.landMat, view.skirtMat]) {
          mat.transparent = true;
          mat.depthWrite = false;
        }
      }
      for (const building of view.buildings) {
        const itemHit = !query || kind !== "item" || norm(building.item._hay).includes(query);
        building.show = on && phaseOk(building.item.phase) && itemHit ? 1 : 0;
      }
      poseRing(view);
      view.group.traverse((child) => {
        if (!child.isMesh || child.userData.kind !== "island") return;
        if (child === view.top || child === view.coast || child === view.glow || child === view.ring) return;
        child.visible = on;
      });
      view.pinEl.classList.toggle("dim", !on);
      view.pinEl.classList.toggle("spot", Boolean(on && spotlight && !spotlight.has(view.island.id)));
      view.pinEl.classList.toggle("hot", hoverId === view.island.id || selected.has(view.island.id));
      view.pinEl.classList.toggle("named", namesOn || hoverId === view.island.id || selected.has(view.island.id));
    }
    paintGlow();
    kit.sync();
    const starsOn = flowBright > 1;
    let wave = 0;
    for (const route of flowViews) {
      const forced = Boolean(query) && norm(route.flow._hay).includes(query);
      const hovered = hoverId === route.flow.a || hoverId === route.flow.b;
      const picked = [...selected].some((id) => id === route.flow.a || id === route.flow.b);
      const related = hovered || picked;
      const ends = Boolean(views.get(route.flow.a).lit && views.get(route.flow.b).lit);
      const focusing = selected.size > 0;
      // Hover alone does not draw lines. The route switch or a selected island does.
      const want = Boolean(ends && (showAllFlows || forced || (focusing && related)) && !(focusing && !related && !forced));
      const arch = focusing && (related || forced) ? 0.6 : 1;
      if (arch !== route.arch) {
        route.arch = arch;
        layoutRoute(route);
      }
      let opacity = 0;
      let width = 2.5;
      if (want) {
        if (hoverId || focusing) {
          opacity = related || forced ? 1 : 0.06;
          width = related || forced ? 3 : 1.5;
        } else {
          opacity = 0.45;
          width = 2.5;
        }
        if (starsOn && opacity >= 0.18) opacity = 1;
      }
      route.targetOpacity = opacity;
      route.targetWidth = width;
      if (want && route.phase === "hidden") {
        route.phase = "grow";
        route.growT = -wave * 0.06;
        wave += 1;
        route.line.visible = true;
        route.geo.instanceCount = 0;
      } else if (want && route.phase === "fade") {
        route.phase = "shown";
        route.line.visible = true;
        route.geo.instanceCount = FLOW_SPLIT;
      } else if (!want && (route.phase === "grow" || route.phase === "shown")) {
        route.phase = "fade";
        route.fadeT = 0;
        route.fadeFrom = route.mat.opacity;
      }
    }
  }

  function pumpWakes() {
    while (liveWakes.length < 3 && wakeQueue.length) {
      const job = wakeQueue.shift();
      const el = document.createElement("div");
      el.className = "wake-label";
      const text = document.createElement("span");
      text.textContent = job.name;
      el.append(text);
      const obj = new CSS2DObject(el);
      obj.position.set(0, 0.95, 0);
      job.building.group.add(obj);
      liveWakes.push({ obj, el, name: job.name, age: 0 });
    }
  }

  function enqueueWake(building, name) {
    wakeQueue.push({ building, name });
    pumpWakes();
  }

  function stepWakes(step) {
    let changed = false;
    for (let i = liveWakes.length - 1; i >= 0; i -= 1) {
      const job = liveWakes[i];
      job.age += step;
      if (job.age < 1.6) continue;
      job.obj.removeFromParent();
      job.el.remove();
      liveWakes.splice(i, 1);
      changed = true;
    }
    if (changed) pumpWakes();
  }

  function wakeFactor(age) {
    if (age == null) return 1;
    const u = age / 0.26;
    if (u >= 1) return 1;
    const up = u <= 0.5 ? easeOutBack(u / 0.5) : 1;
    const down = u <= 0.5 ? 1 : 1 - (u - 0.5) / 0.5;
    return 1 + 0.18 * up * down;
  }

  function applyClock() {
    const hour = minutes / 60;
    const look = lookAtHour(hour);
    skyMat.uniforms.top.value.copy(look.top);
    skyMat.uniforms.horizon.value.copy(look.haze);
    skyMat.uniforms.bottom.value.copy(look.bot);
    scene.background.copy(look.haze);
    scene.fog.color.copy(look.haze);
    renderer.toneMappingExposure = look.exposure * toneScale;
    scene.environmentIntensity = look.night > 0.75 ? 0.12 : 0.35;
    hemi.color.copy(look.hemi);
    hemi.groundColor.copy(look.ground);
    hemi.intensity = look.hemiI;
    fill.color.copy(look.fill);
    fill.intensity = look.fillI;
    waterMat.uniforms.deepColor.value.copy(look.deep);
    waterMat.uniforms.shallowColor.value.copy(look.shallow);
    waterMat.uniforms.foamColor.value.copy(look.foam);
    waterMat.uniforms.stars.value = look.stars;
    environment.setTime(look);
    sun.intensity = look.key;
    sun.color.copy(look.sun);
    skyMat.uniforms.sunColor.value.copy(look.sun);
    const liveX = look.sunPos.x;
    const liveY = look.sunPos.y;
    const liveZ = look.sunPos.z;
    const night = look.night;
    fill.position.set(-liveX, 8, -liveZ);
    const qHour = THREE.MathUtils.clamp(Math.round(hour * 6) / 6, 0, 24);
    const qPos = lookAtHour(qHour).sunPos;
    const az = Math.atan2(qPos.x, qPos.z);
    const horiz = Math.hypot(liveX, liveZ);
    sun.position.set(Math.sin(az) * horiz, liveY, Math.cos(az) * horiz);
    skySunDir.copy(sun.position).normalize();
    const elev = skySunDir.y;
    skyMat.uniforms.sunAmt.value = night > 0.5 ? 0.9 : THREE.MathUtils.clamp(elev + 0.45, 0.35, 1);
    waterMat.uniforms.sunColor.value.copy(skyMat.uniforms.sunColor.value);
    waterMat.uniforms.sunAmt.value = skyMat.uniforms.sunAmt.value;
    stars.material.opacity = night * 0.9;
    const nextBright = look.stars > 0.8 ? 1.8 : (look.stars > 0.5 ? 1.15 : 1);
    if (nextBright !== flowBright) {
      flowBright = nextBright;
      for (const route of flowViews) layoutRoute(route);
      refresh();
    }
    paintGlow();
    if (post) post.setBloom(look.stars);
    renderer.shadowMap.needsUpdate = true;
  }

  function paintGlow() {
    const hour = minutes / 60;
    const night = lookAtHour(hour).night;
    kit.glowMat.emissiveIntensity = 1;
    for (const lamp of lamps) {
      lamp.glowAmount = lamp.role === "lighthouse" ? night * 4 : night * 1.4;
    }
    for (const view of views.values()) {
      const active = view.buildings.some((building) => building.group.visible && hourCovers(building.item.hours, hour));
      const disc = view.glow.material;
      disc.color.set(night > 0.5 ? P.kffcf8a : view.island.accent);
      disc.opacity = active ? 0.12 + night * 0.28 : 0;
      view.glow.visible = disc.opacity > 0.02;
      let islandAwake = false;
      for (const building of view.buildings) {
        const covers = hourCovers(building.item.hours, hour);
        if (covers) islandAwake = true;
        if (!glowReady) building.wasAwake = covers;
        else if (covers && !building.wasAwake) {
          building.wasAwake = true;
          if (!reduced) {
            building.wakeAge = 0;
            building.flash = 1;
          }
          enqueueWake(building, building.item.name);
          dutyCb({ islandId: view.island.id, item: building.item.name });
        } else if (!covers) building.wasAwake = false;
        const shown = building.group.visible && covers;
        const amount = shown ? 0.1 + night * 3.2 : night * 0.25;
        building.baseGlow = amount;
        const lift = building.flash > 0 ? 2 * building.flash : 0;
        for (const win of building.windows) win.glowAmount = Math.max(amount, lift);
      }
      view.awake = islandAwake;
    }
    glowReady = true;
    kit.touch();
  }

  function resize() {
    const { W, H } = viewSize();
    if (W < 2 || H < 2) return;
    const cap = Math.min(window.devicePixelRatio || 1, (W < 980 || rescue) ? 1 : 2, pixelLimit);
    if (cap < pixelCap) pixelCap = cap;
    renderer.setPixelRatio(pixelCap);
    if (noShadow) {
      renderer.shadowMap.enabled = false;
      scene.traverse((obj) => {
        if (obj.isLight) obj.castShadow = false;
      });
    } else {
      const shadow = W < 980 ? 512 : 2048;
      if (sun.shadow.mapSize.x !== shadow) {
        sun.shadow.mapSize.set(shadow, shadow);
        renderer.shadowMap.needsUpdate = true;
      }
    }
    renderer.setSize(W, H, false);
    if (post) post.resize(W, H, pixelCap);
    labels.setSize(W, H);
    for (const route of flowViews) {
      route.mat.resolution.set(W, H);
      route.glowMat.resolution.set(W, H);
    }
    for (const lane of importLanes) lane.mat.resolution.set(W, H);
    applyFit();
  }

  function easeOutElastic(amount) {
    if (amount <= 0) return 0;
    if (amount >= 1) return 1;
    const c4 = (2 * Math.PI) / 3;
    return 2 ** (-10 * amount) * Math.sin((amount * 10 - 0.75) * c4) + 1;
  }

  function noteDefense(crew) {
    crew.applied = true;
    const threat = crew.threat;
    if (threat.playerPush) {
      threat.playerPush = false;
      return;
    }
    threat.u = Math.max(threat.floor, threat.u - 0.16);
  }

  function parkThreat(threat) {
    threat.sinking = false;
    threat.fading = false;
    threat.gone = true;
    threat.away = shiftState && !shiftState.quiz ? SHIFT_AWAY : 20;
    threat.hot = false;
    if (hotIndex === threats.indexOf(threat)) hotIndex = -1;
    threat.mesh.visible = false;
    setThreatOpacity(threat, 0);
  }

  function startRise(threat) {
    threat.gone = false;
    threat.rising = true;
    threat.riseT = 0;
    threat.u = threat.floor;
    threat.dir = 1;
    threat.slow = 1;
    threat.hold = false;
    threat.cleans = 0;
    threat.rate = threat.rate0;
    threat.fadeT = 0;
    threat.hits = [];
    threat.playerPush = false;
    setThreatOpacity(threat, 0);
    threat.mesh.visible = !threat.hours || hoursOpen(threat.hours);
    if (threat.craft) threat.craft.visible = threat.mesh.visible;
  }

  function beginSink(threat) {
    threat.dir = 0;
    threat.hot = false;
    if (reduced) {
      parkThreat(threat);
      return;
    }
    threat.sinking = true;
    threat.sinkT = 0;
  }

  function burstAt(threat, extra) {
    const chosen = extra ? P.sail : (sparkColor[threat.shiftTool] || sparkColor[threat.tool] || P.pureWhite);
    sparkMat.color.set(chosen);
    sparkMat.opacity = 1;
    sparkLife = 0.6;
    sparks.visible = true;
    const origin = threat.mesh.position;
    for (let i = 0; i < 16; i += 1) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 1.5 + Math.random() * 1.5;
      sparkV[i].set(
        Math.sin(phi) * Math.cos(theta),
        Math.abs(Math.cos(phi)) * 0.35,
        Math.sin(phi) * Math.sin(theta),
      ).multiplyScalar(speed);
      sparkP[i].copy(origin);
    }
  }

  function kickShake() {
    if (reduced) return;
    shakeLeft = 0.25;
  }

  function placeTip() {
    const threat = threats[hotIndex];
    if (!threat || threat.gone || !threat.mesh.visible) {
      tipObj.visible = false;
      return;
    }
    tipEl.textContent = t("threatTip", { action: t(toolKey[threat.tool] || "toolClean") });
    threat.mesh.getWorldPosition(tipObj.position);
    tipObj.position.y += 0.62;
    tipObj.visible = true;
  }

  function applyLook(threat, step) {
    const hoverTarget = threat.hot ? 1.12 : 1;
    threat.hoverK = THREE.MathUtils.damp(threat.hoverK, hoverTarget, 12, step);
    let xz = 1;
    let y = 1;
    if (!reduced && threat.squashT >= 0) {
      const k = easeOutElastic(Math.min(1, threat.squashT / 0.32));
      xz = 1.3 + (1 - 1.3) * k;
      y = 0.7 + (1 - 0.7) * k;
      threat.squashT += step;
      if (threat.squashT >= 0.32) threat.squashT = -1;
    }
    const fitted = threat.scale0 * threat.hoverK;
    threat.mesh.scale.set(fitted * xz, fitted * y, fitted * xz);
    if (threat.flash > 0) threat.flash = Math.max(0, threat.flash - step);
    const lift = threat.hot ? 0.2 : (threat.flash > 0 ? 0.2 * (threat.flash / 0.3) : 0);
    threat.mats.forEach((mat, index) => {
      const base = threat.baseColors[index];
      if (!base || !mat.color) return;
      mat.color.copy(base);
      if (lift > 0) mat.color.lerp(liftWhite, lift);
    });
    if (threat.wobble > 0) {
      threat.mesh.position.x += Math.sin(threat.wobble * 84) * 0.06;
      threat.wobble = Math.max(0, threat.wobble - step);
    }
  }

  function stepThreats(step) {
    if (shakeLeft > 0) shakeLeft = Math.max(0, shakeLeft - step);
    if (sparkLife > 0) {
      sparkLife = Math.max(0, sparkLife - step);
      const fade = sparkLife / 0.6;
      sparkMat.opacity = fade;
      for (let i = 0; i < 16; i += 1) {
        sparkV[i].y -= 6 * step;
        sparkP[i].addScaledVector(sparkV[i], step);
        sparkDummy.position.copy(sparkP[i]);
        sparkDummy.scale.setScalar(fade > 0 ? 1 : 0);
        sparkDummy.updateMatrix();
        sparks.setMatrixAt(i, sparkDummy.matrix);
      }
      sparks.instanceMatrix.needsUpdate = true;
      sparks.visible = sparkLife > 0;
    }
    for (const threat of threats) {
      if (threat.quizHide) {
        threat.mesh.visible = false;
        if (threat.craft) threat.craft.visible = false;
        continue;
      }
      if (threat.hours && !hoursOpen(threat.hours) && !threat.gone && !threat.sinking && !threat.fading) {
        threat.mesh.visible = false;
        if (threat.craft) threat.craft.visible = false;
        continue;
      }
      if (threat.hours && hoursOpen(threat.hours) && !threat.gone && !threat.sinking && !threat.fading && !threat.mesh.visible) {
        threat.mesh.visible = true;
        if (threat.craft) threat.craft.visible = true;
      }
      if (threat.away > 0) {
        threat.away = Math.max(0, threat.away - step);
        if (threat.away <= 0) startRise(threat);
        else continue;
      }
      if (threat.sinking) {
        threat.sinkT += step;
        const k = Math.min(1, threat.sinkT / 0.7);
        setThreatOpacity(threat, 1 - k);
        if (k >= 1) {
          parkThreat(threat);
          continue;
        }
      } else if (threat.fading && !threat.gone) {
        threat.fadeT += step;
        const k = Math.min(1, threat.fadeT / 0.8);
        setThreatOpacity(threat, (1 - k) ** 3);
        if (k >= 1) {
          parkThreat(threat);
          continue;
        }
      }
      if (!threat.gone && !threat.sinking && !reduced && actorsLive()) {
        if (threat.freeze > 0) threat.freeze = Math.max(0, threat.freeze - step);
        else {
          const speed = threat.rate * threat.slow * (shiftState && !shiftState.quiz && !threat.local ? SHIFT_RATE : 1);
          if (threat.hold && threat.dir >= 0 && threat.u >= threat.holdAt) {
            threat.u = threat.holdAt;
            threat.dir = 0;
          } else if (threat.dir !== 0) {
            threat.u += step * speed * threat.dir;
            if (threat.u >= threat.limit) {
              if (shiftState && !shiftState.quiz && !threat.local && threat.dir > 0 && !threat.shiftHitLine) {
                threat.shiftHitLine = true;
                shiftState = applyBreach(shiftState);
                shiftCb({
                  type: "shield",
                  shields: shiftState.shields,
                  hits: shiftState.hits,
                  wrong: shiftState.wrong,
                  score: shiftState.score,
                  combo: shiftState.combo,
                });
                if (shiftState.shields <= 0) shiftStop = "shield";
              }
              threat.u = threat.limit;
              threat.dir = -1;
            } else if (threat.u <= threat.floor) {
              threat.u = threat.floor;
              threat.dir = threat.fading ? 0 : 1;
            }
          }
        }
      }
      if (threat.rising) {
        threat.riseT += step;
        const k = Math.min(1, threat.riseT / 0.9);
        setThreatOpacity(threat, k);
        if (k >= 1) threat.rising = false;
      }
      if (threat.shiftHitLine && threat.u < threat.limit - 0.08) threat.shiftHitLine = false;
      if ((threat.plateMode === "do" || threat.plateMode === "hint") && elapsed >= threat.doUntil) {
        threat.plateMode = "name";
        if (threat.plateEl) {
          threat.plateEl.textContent = t(threat.plateKey);
          threat.plateEl.setAttribute("aria-label", t(threat.plateKey));
        }
      }
      if (
        boastReady
        && !boastSpent
        && ORIGINAL_FIVE.has(threat.key)
        && !threat.gone
        && !threat.sinking
        && threat.mesh.visible
        && threat.u > 0.55
        && threat.dir >= 0
      ) {
        boastSpent = true;
        threat.freeze = 1.1;
        threat.plateMode = "do";
        threat.doUntil = elapsed + 2.6;
        if (threat.plateEl) threat.plateEl.textContent = t(TOOL_KEY[threat.tool] || threat.plateKey);
        strikeCb({
          index: threats.indexOf(threat),
          islandId: threat.islandId,
          tool: threat.tool,
          key: threat.key,
          routed: false,
        });
      }
      if (threat.gone) continue;
      poseThreat(threat);
      if (threat.spin) threat.spin.rotation.y = elapsed * 0.35;
      if (threat.sinking) {
        const k = Math.min(1, threat.sinkT / 0.7);
        threat.mesh.position.y = THREE.MathUtils.lerp(threat.hover, -1.2, k);
      } else if (threat.rising) {
        const k = Math.min(1, threat.riseT / 0.9);
        threat.mesh.position.y = THREE.MathUtils.lerp(-1.2, threat.hover, k);
      }
      applyLook(threat, step);
    }
    if (!reduced) {
      for (const crew of crews) stepCrew(crew, step);
    }
    for (const mark of shiftMarks) {
      if (!reduced && mark.wobble > 0) {
        mark.group.rotation.z = Math.sin(mark.wobble * 80) * 0.25;
        mark.wobble = Math.max(0, mark.wobble - step);
        if (mark.wobble === 0) mark.group.rotation.z = 0;
      } else if (mark.wobble > 0) {
        mark.wobble = 0;
        mark.group.rotation.z = 0;
      }
      if (mark.until && elapsed >= mark.until) {
        mark.until = 0;
        if (shiftState && mark.group.visible) {
          mark.label.visible = true;
          mark.plateEl.textContent = t(mark.nameKey);
          mark.plateEl.setAttribute("aria-label", t(mark.nameKey));
        } else {
          mark.label.visible = false;
          mark.plateEl.textContent = "";
        }
      }
      if (mark.backAt && elapsed >= mark.backAt && !shiftState?.quiz) {
        mark.backAt = 0;
        mark.group.visible = true;
      }
    }
    if (shiftStop) {
      const why = shiftStop;
      shiftStop = "";
      endShift(why);
    }
    if (!reduced && actorsLive()) {
      birdU += step * 0.04 * birdDir;
      if (birdU >= 0.7) {
        birdU = 0.7;
        birdDir = -1;
      } else if (birdU <= 0.28) {
        birdU = 0.28;
        birdDir = 1;
      }
    }
    poseBirds();
    placeTip();
  }

  function pointOf(point) {
    const x = Number(point?.clientX);
    const y = Number(point?.clientY);
    return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : {};
  }

  function shiftScoreEvent() {
    if (!shiftState) return;
    shiftCb({
      type: "score",
      shields: shiftState.shields,
      hits: shiftState.hits,
      wrong: shiftState.wrong,
      score: shiftState.score,
      combo: shiftState.combo,
    });
  }

  function hintFor(row) {
    if (!row) return "";
    if (row.hintKey) return t(row.hintKey);
    const tool = labelKey(row.best);
    return t("arcadeShiftHint", { name: t(row.nameKey), tool: tool ? t(tool) : "" });
  }

  function showThreatHint(threat, text) {
    threat.wobble = reduced ? 0 : 0.3;
    if (reduced) threat.flash = 0.3;
    threat.plateMode = "hint";
    threat.doUntil = elapsed + HINT_MS / 1000;
    holdRender = Math.max(holdRender, 0.45);
    if (!threat.plateEl) return;
    threat.plateEl.textContent = text;
    threat.plateEl.setAttribute("aria-label", text);
  }

  function markById(id) {
    return shiftMarks.find((mark) => mark.id === id) || null;
  }

  function showMarkHint(mark, text) {
    if (!mark) return;
    mark.wobble = reduced ? 0 : 0.3;
    mark.until = elapsed + HINT_MS / 1000;
    holdRender = Math.max(holdRender, 0.45);
    mark.label.visible = true;
    mark.plateEl.textContent = text;
    mark.plateEl.setAttribute("aria-label", text);
  }

  function shiftList() {
    if (!shiftState) return [];
    if (shiftState.quiz) {
      const key = shiftState.order[shiftState.cursor];
      return key ? [key] : [];
    }
    const keys = [];
    for (const threat of threats) {
      if (threat.quizHide || threat.gone || threat.sinking || !threat.mesh.visible) continue;
      if (threat.hours && !hoursOpen(threat.hours)) continue;
      keys.push(threat.key);
    }
    for (const mark of shiftMarks) {
      if (mark.group.visible) keys.push(mark.id);
    }
    return keys;
  }

  function presentQuiz() {
    if (!shiftState?.quiz) return;
    const key = shiftState.order[shiftState.cursor];
    for (const threat of threats) {
      const show = threat.key === key;
      threat.quizHide = !show;
      threat.mesh.visible = show;
      if (threat.craft) threat.craft.visible = show;
      if (threat.plateEl) {
        threat.plateEl.classList.toggle("offscreen", !show);
        threat.plateEl.style.display = show ? "" : "none";
      }
      if (!show) continue;
      threat.gone = false;
      threat.sinking = false;
      threat.fading = false;
      threat.away = 0;
      threat.dir = 0;
      threat.hold = true;
      threat.u = 0.5;
      threat.plateMode = "name";
      threat.doUntil = 0;
      setThreatOpacity(threat, 1);
      if (threat.plateEl) {
        threat.plateEl.textContent = t(threat.plateKey);
        threat.plateEl.setAttribute("aria-label", t(threat.plateKey));
      }
      poseThreat(threat);
    }
    for (const mark of shiftMarks) {
      const show = mark.id === key;
      mark.group.visible = show;
      mark.label.visible = show;
      mark.until = 0;
      mark.plateEl.classList.toggle("offscreen", !show);
      mark.plateEl.style.display = show ? "" : "none";
      if (!show) {
        mark.plateEl.textContent = "";
        continue;
      }
      mark.plateEl.textContent = t(mark.nameKey);
      mark.plateEl.setAttribute("aria-label", t(mark.nameKey));
    }
    shiftState.focus = 0;
    holdRender = Math.max(holdRender, 0.45);
    const row = rowByKey(key);
    shiftCb({ type: "ask", key, nameKey: row?.nameKey || "", n: shiftState.cursor + 1, total: SHIFT_QUIZ });
  }

  function advanceQuiz() {
    if (!shiftState?.quiz) return;
    shiftState.cursor += 1;
    if (shiftState.cursor >= shiftState.order.length) {
      endShift("quiz");
      return;
    }
    presentQuiz();
  }

  function restoreSnap() {
    const snap = shiftState?.snap;
    if (!snap) return;
    threats.forEach((threat, index) => {
      const prev = snap[index];
      if (!prev) return;
      threat.quizHide = false;
      threat.gone = prev.gone;
      threat.away = prev.away;
      threat.u = prev.u;
      threat.dir = prev.dir;
      threat.hold = prev.hold;
      threat.sinking = prev.sinking;
      threat.fading = prev.fading;
      threat.mesh.visible = prev.visible;
      setThreatOpacity(threat, prev.visible ? 1 : 0);
    });
  }

  function endShift(reason) {
    if (!shiftState) return null;
    const result = {
      reason,
      hits: shiftState.hits,
      wrong: shiftState.wrong,
      combo: shiftState.combo,
      score: shiftState.score,
      shields: shiftState.shields,
      shieldsMax: shiftState.shieldsMax,
      quiz: Boolean(shiftState.quiz),
      asked: shiftState.quiz ? Math.min(SHIFT_QUIZ, shiftState.cursor) : 0,
    };
    if (shiftState.quiz) restoreSnap();
    for (const threat of threats) {
      threat.quizHide = false;
      threat.shiftHitLine = false;
      threat.shiftTool = "";
      if (threat.plateMode === "hint") {
        threat.plateMode = "name";
        if (threat.plateEl) {
          threat.plateEl.textContent = t(threat.plateKey);
          threat.plateEl.setAttribute("aria-label", t(threat.plateKey));
        }
      }
      if (threat.plateEl) {
        threat.plateEl.classList.toggle("offscreen", !threat.mesh.visible);
        threat.plateEl.style.display = threat.mesh.visible ? "" : "none";
      }
    }
    for (const mark of shiftMarks) {
      mark.group.visible = true;
      mark.until = 0;
      mark.backAt = 0;
      mark.wobble = 0;
      mark.group.rotation.z = 0;
      mark.label.visible = false;
      mark.plateEl.textContent = "";
      mark.plateEl.classList.add("offscreen");
      mark.plateEl.style.display = "none";
    }
    shiftState = null;
    holdRender = Math.max(holdRender, 0.45);
    shiftCb({ type: "end", result });
    return result;
  }

  function startShift() {
    if (shiftState) return false;
    const quiz = Boolean(reduced);
    const openKeys = ROSTER.map((row) => row.key).filter((key) => {
      if (key !== "dusk") return true;
      const threat = threats.find((item) => item.key === "dusk");
      return Boolean(threat && (!threat.hours || hoursOpen(threat.hours)));
    });
    const base = freshShift();
    shiftState = {
      ...base,
      quiz,
      tool: "",
      order: quiz ? quizOrder(openKeys) : [],
      cursor: 0,
      focus: 0,
      endsAt: performance.now() + SHIFT_SECONDS * 1000,
      snap: quiz ? threats.map((threat) => ({
        gone: threat.gone,
        away: threat.away,
        u: threat.u,
        dir: threat.dir,
        hold: threat.hold,
        sinking: threat.sinking,
        fading: threat.fading,
        visible: threat.mesh.visible,
      })) : null,
    };
    frameWide();
    if (quiz) presentQuiz();
    else {
      for (const mark of shiftMarks) {
        mark.label.visible = true;
        mark.plateEl.textContent = t(mark.nameKey);
        mark.plateEl.setAttribute("aria-label", t(mark.nameKey));
      }
    }
    shiftCb({ type: "start", quiz, shields: base.shields, seconds: quiz ? 0 : SHIFT_SECONDS });
    return true;
  }

  function setShiftTool(tool) {
    if (!shiftState || !BELT.some((item) => item.id === tool)) return;
    shiftState.tool = tool;
    shiftCb({ type: "tool", tool });
  }

  function cycleShift(dir) {
    const keys = shiftList();
    if (!shiftState || !keys.length) return null;
    const step = dir < 0 ? keys.length - 1 : 1;
    shiftState.focus = (shiftState.focus + step) % keys.length;
    const key = keys[shiftState.focus];
    const row = rowByKey(key);
    for (const threat of threats) {
      const on = threat.key === key;
      if (threat.plateEl) threat.plateEl.setAttribute("aria-current", on ? "true" : "false");
    }
    for (const mark of shiftMarks) {
      mark.plateEl.setAttribute("aria-current", mark.id === key ? "true" : "false");
    }
    shiftCb({ type: "focus", key, nameKey: row?.nameKey || "" });
    return { key, nameKey: row?.nameKey || "" };
  }

  function rewardShift(info) {
    playSfx("shift", shiftState?.combo || 1);
    repelCb({ ...info, routed: true, shift: true });
    shiftScoreEvent();
  }

  function judgeKey(key) {
    if (!shiftState) return;
    const row = rowByKey(key);
    const threat = threats.find((item) => item.key === key) || null;
    const mark = markById(key);
    if (!shiftState.tool) {
      if (threat) threat.wobble = reduced ? 0 : 0.15;
      else if (mark) mark.wobble = reduced ? 0 : 0.15;
      shiftCb({ type: "need" });
      return;
    }
    const next = applyAnswer(shiftState, row, shiftState.tool);
    const tool = shiftState.tool;
    shiftState = next;
    if (!next.ok) {
      const text = hintFor(row);
      if (threat) showThreatHint(threat, text);
      else showMarkHint(mark, text);
      shiftScoreEvent();
      shiftCb({ type: "hint", key, text });
      return;
    }
    if (shiftState.quiz) {
      if (threat) threat.flash = 0.3;
      rewardShift({ islandId: threat?.islandId || (key === "lantern" ? "hepa" : "amr"), tool, key });
      advanceQuiz();
      return;
    }
    if (threat) {
      threat.shiftTool = tool;
      threat.playerPush = true;
      threat.freeze = 0.08;
      const crew = crews.find((item) => item.threat === threat);
      if (crew && !threat.local) {
        crew.actTool = tool === "rx" ? "finish" : tool;
        if (crew.phase === "wait") {
          crew.phase = "run";
          crew.t = 0;
          crew.applied = false;
          crew.actDone = false;
          crew.mesh.visible = true;
          crew.labelAnchor.visible = true;
        }
      }
      if (reduced) threat.flash = 0.3;
      else {
        threat.squashT = 0;
        burstAt(threat, next.combo >= 3);
        kickShake();
      }
      beginSink(threat);
      rewardShift({ islandId: threat.islandId, tool, key: threat.key });
      return;
    }
    if (mark) {
      mark.group.visible = false;
      mark.backAt = elapsed + SHIFT_AWAY;
      rewardShift({ islandId: key === "lantern" ? "hepa" : "amr", tool, key });
    }
  }

  function useShift() {
    const keys = shiftList();
    if (!keys.length) return;
    const index = shiftState.focus % keys.length;
    judgeKey(keys[index]);
  }

  function strike(threat, point) {
    if (shiftState) {
      if (!threat || threat.gone || threat.sinking || threat.away > 0) return;
      judgeKey(threat.key);
      holdRender = Math.max(holdRender, 0.45);
      return;
    }
    if (!threat || threat.gone || threat.sinking || threat.away > 0) return;
    const at = pointOf(point);
    if (threat.local) {
      playSfx("hit");
      strikeCb({
        index: threats.indexOf(threat),
        islandId: threat.islandId,
        tool: threat.tool,
        key: threat.key,
        routed: false,
        ...at,
      });
      holdRender = Math.max(holdRender, 0.3);
      return;
    }
    threat.taps += 1;
    const now = performance.now();
    if (now < threat.coolUntil) {
      threat.wobble = 0.15;
      holdRender = Math.max(holdRender, 0.2);
      return;
    }
    threat.coolUntil = now + 600;
    threat.freeze = 0.08;
    threat.playerPush = true;
    threat.hold = false;
    threat.dir = -1;
    threat.u = Math.max(threat.floor, threat.u - 0.26);
    const crew = crews.find((item) => item.threat === threat);
    if (crew && crew.phase === "wait") {
      crew.phase = "run";
      crew.t = 0;
      crew.applied = false;
      crew.actDone = false;
      crew.mesh.visible = true;
      crew.labelAnchor.visible = true;
    }
    if (reduced) threat.flash = 0.3;
    else {
      threat.squashT = 0;
      burstAt(threat);
      kickShake();
    }
    threat.hits.push(now);
    threat.hits = threat.hits.filter((stamp) => now - stamp <= 8000);
    const routed = threat.hits.length >= 3;
    if (routed) {
      threat.hits = [];
      beginSink(threat);
    }
    if (routed && ORIGINAL_FIVE.has(threat.key)) {
      routedOnce.add(threat.key);
      if (routedOnce.size >= ORIGINAL_FIVE.size) boastReady = true;
    }
    const info = {
      index: threats.indexOf(threat),
      islandId: threat.islandId,
      tool: threat.tool,
      key: threat.key,
      routed,
      ...at,
    };
    playSfx("hit");
    strikeCb(info);
    if (routed) {
      playSfx("repel");
      repelCb({ islandId: threat.islandId, tool: threat.tool, key: threat.key, routed: true });
    }
    holdRender = Math.max(holdRender, 0.45);
  }

  function poseIslandTrees(view, clock) {
    if (!view.treeRecs.length) return;
    const landStart = 200 + view.introIndex * 70;
    const groups = new Map();
    for (const rec of view.treeRecs) {
      const slot = rec.treeSlot ?? 0;
      const list = groups.get(slot);
      if (list) list.push(rec);
      else groups.set(slot, [rec]);
    }
    let index = 0;
    for (const slot of [...groups.keys()].sort((a, b) => a - b)) {
      const start = landStart + 680 + index * 40;
      index += 1;
      let mul = 1;
      if (!reduced && (!introAt || clock < start)) mul = 0;
      else if (!reduced && clock < start + 380) mul = Math.max(0, easeOutBack((clock - start) / 380, 2));
      for (const rec of groups.get(slot)) rec.scaleMul = mul;
    }
  }

  function tick(dt) {
    if (contextLost) return;
    const liveGl = renderer.getContext();
    if (!liveGl || liveGl.isContextLost()) return;
    if (gfxState.ok !== gfxState.rung && proofFrames >= 90 && proofAt && performance.now() - proofAt >= 5000) {
      markQualityOk();
    }
    const step = Math.min(dt, 0.05);
    easeSafe(step);
    if (!frozen) elapsed += step;
    const hoverK = 1 - Math.exp(-step * 14);
    const clock = introClock();
    let islandBusy = false;
    let glowPulse = false;
    const nightNow = lookAtHour(minutes / 60).night;
    stepWakes(step);
    if (liveWakes.length || wakeQueue.length) islandBusy = true;
    for (const view of views.values()) {
      const landStart = 200 + view.introIndex * 70;
      let isleE = 1;
      if (!reduced && (!introAt || clock < landStart)) isleE = 0;
      else if (!reduced && clock < landStart + 600) isleE = easeOutBack((clock - landStart) / 600, 1.6);
      const want = hoverId === view.island.id || selected.has(view.island.id) ? 1 : 0;
      view.hover += (want - view.hover) * hoverK;
      view.springY += view.springV * step;
      view.springV += (-220 * view.springY - 14 * view.springV) * step;
      if (Math.abs(view.springY) < 0.0004 && Math.abs(view.springV) < 0.008) {
        view.springY = 0;
        view.springV = 0;
      } else islandBusy = true;
      const lift = -1.6 * (1 - isleE) + view.hover * 0.28 + view.springY;
      if (view.group.position.y !== lift) view.group.position.y = lift;
      const grown = (0.7 + 0.3 * isleE) * (1 + view.hover * 0.035);
      if (view.group.scale.x !== grown) view.group.scale.setScalar(grown);
      if (!view.pinShown && (reduced || (introAt && clock >= landStart + 600))) {
        view.pinShown = true;
        view.pinEl.classList.remove("hold");
        if (!reduced) view.pinEl.querySelector("b")?.classList.add("pop");
      }
      poseIslandTrees(view, clock);
      const span = 0.86;
      const fadeStep = span * (step / 0.25);
      const fadeDelta = view.fadeTarget - view.fade;
      if (Math.abs(fadeDelta) <= fadeStep) view.fade = view.fadeTarget;
      else view.fade += Math.sign(fadeDelta) * fadeStep;
      if (Math.abs(view.fade - view.fadeTarget) > 0.001) islandBusy = true;
      for (const mat of [view.coastMat, view.landMat, view.skirtMat]) {
        if (view.fade >= 0.999 && view.fadeTarget >= 1) {
          mat.transparent = false;
          mat.depthWrite = true;
          mat.opacity = 1;
        } else {
          mat.transparent = true;
          mat.depthWrite = false;
          mat.opacity = view.fade;
        }
      }
      view.landMat.color.setRGB(1, 1, 1);
      const asleepUniform = view.landMat.userData.asleep;
      if (!view.awake && nightNow > 0.5) {
        mixHex(view.landMat.color, ASLEEP_NIGHT, 0.55, view.landMat.color);
        asleepUniform.value = 1;
      } else if (!view.awake) {
        mixHex(view.landMat.color, ASLEEP, 0.3, view.landMat.color);
        asleepUniform.value = 0;
      } else asleepUniform.value = 0;
      poseRing(view);
      if (view.pulseT != null && view.pulseRing) {
        islandBusy = true;
        view.pulseT += step;
        const k = Math.min(1, view.pulseT / 0.45);
        const e = 1 - (1 - k) ** 3;
        view.pulseRing.scale.setScalar(reduced ? 1 : 1 + 0.45 * e);
        view.pulseRing.material.opacity = 0.9 * (1 - (reduced ? k : e));
        if (k >= 1) {
          view.pulseRing.material.dispose();
          view.pulseRing.removeFromParent();
          view.pulseRing = null;
          view.pulseT = null;
        }
      }
      view.buildings.forEach((building, index) => {
        const bStart = landStart + 680 + index * 40;
        let presence;
        if (!reduced && (!introAt || clock < bStart)) {
          building.shown = 0;
          presence = 0;
        } else if (!reduced && clock < bStart + 380) {
          const u = (clock - bStart) / 380;
          building.shown = building.show > 0 ? Math.min(1, u) : 0;
          presence = building.show > 0 ? Math.max(0, easeOutBack(u, 2)) : 0;
        } else {
          building.shown = damp(building.shown, building.show, step, 14);
          presence = building.shown <= 0.001 ? 0 : easeOutBack(Math.min(1, Math.max(0, building.shown)));
        }
        const springTarget = building.item.id === hoverItem || building.item.id === hotItem ? 1.15 : 1;
        building.sv += (springTarget - building.spring) * 220 * step;
        building.sv *= Math.exp(-18 * step);
        building.spring += building.sv * step;
        if (Math.abs(building.spring - springTarget) < 0.0004 && Math.abs(building.sv) < 0.0008) {
          building.spring = springTarget;
          building.sv = 0;
        } else islandBusy = true;
        if (building.wakeAge != null) {
          building.wakeAge += step;
          if (building.wakeAge >= 0.26) building.wakeAge = null;
          else islandBusy = true;
        }
        if (building.flash > 0) {
          building.flash = Math.max(0, building.flash - step / 0.26);
          const lift = 2 * building.flash;
          for (const win of building.windows) win.glowAmount = Math.max(building.baseGlow, lift);
          islandBusy = true;
          glowPulse = true;
        }
        const wakeMul = reduced ? 1 : wakeFactor(building.wakeAge);
        const scale = Math.max(0, presence * building.spring * wakeMul);
        if (Math.abs(building.group.scale.x - scale) > 0.0001) {
          building.group.scale.setScalar(scale);
          islandBusy = true;
        }
        const visible = scale >= 0.01;
        if (building.group.visible !== visible) building.group.visible = visible;
      });
    }
    if (glowPulse) kit.touch();
    const riseU = waterMat.uniforms.isleRise.value;
    let riseI = 0;
    for (const view of views.values()) {
      riseU[riseI] = view.group.position.y < -0.2 ? 0 : 1;
      riseI += 1;
    }
    if (!frozen && !reduced) waterMat.uniforms.uTime.value = elapsed;
    if (!frozen) environment.update(step, { hold: reduced });
    life.step(step, { live: !reduced && !frozen, night: lookAtHour(minutes / 60).night });
    stepRibbons();
    stepVoyage();
    const idleFor = (performance.now() - lastInput) / 1000;
    const orbitQuiet = pointers.size === 0 && selected.size === 0 && personFocus < 0 && !flight && !coasting && !ride;
    if (!reduced && !frozen && !shiftState && !orbitHold && orbitQuiet && idleFor >= 6) goal.theta += step * 0.025;
    if (!frozen) {
      stepThreats(step);
      stepPipi(step);
      stepSaucer(step);
      stepForest(step);
    }
    if (shiftState && !shiftState.quiz && performance.now() >= shiftState.endsAt) endShift("time");
    if (!frozen && !reduced) stepIsleBits(step);
    if (personFocus >= 0 && !flight && !ride) {
      const at = people.spot(personFocus);
      if (at) goalTarget.set(at.x, at.y + 0.35, at.z);
    }
    if (flight) stepFlight();
    else if (ride) stepRide();
    else if (coasting && pointers.size === 0) {
      goal.theta += orbitVel.theta * step;
      userPhi = THREE.MathUtils.clamp(userPhi + orbitVel.phi * step, 0.32, 1.22);
      const decay = Math.exp(-step * 4.5);
      orbitVel.theta *= decay;
      orbitVel.phi *= decay;
      if (Math.abs(orbitVel.theta) < 0.001 && Math.abs(orbitVel.phi) < 0.001) {
        orbitVel.theta = 0;
        orbitVel.phi = 0;
        coasting = false;
      }
      cam.theta = goal.theta;
      cam.phi = userPhi;
      cam.radius = goal.radius;
      cam.target.copy(goalTarget);
    } else if (pointers.size || !zoomed) {
      const phiGoal = bird ? 0.58 : userPhi;
      cam.theta = goal.theta;
      cam.phi = phiGoal;
      cam.radius = goal.radius;
      cam.target.copy(goalTarget);
    } else {
      const phiGoal = bird ? 0.58 : userPhi;
      const easeSpeed = rush > 0 ? 8 : (reduced ? 28 : 3.4);
      if (rush > 0) rush = Math.max(0, rush - step);
      const k = 1 - Math.exp(-step * easeSpeed);
      const dTheta = wrapAngle(goal.theta - cam.theta);
      const dPhi = phiGoal - cam.phi;
      const dRadius = goal.radius - cam.radius;
      const dTarget = cam.target.distanceTo(goalTarget);
      if (Math.abs(dTheta) < 1e-4 && Math.abs(dPhi) < 1e-4 && Math.abs(dRadius) < 1e-3 && dTarget < 1e-3) {
        cam.theta = goal.theta;
        cam.phi = phiGoal;
        cam.radius = goal.radius;
        cam.target.copy(goalTarget);
      } else {
        cam.theta += dTheta * k;
        cam.phi += dPhi * k;
        cam.radius += dRadius * k;
        cam.target.lerp(goalTarget, k);
      }
    }
    placeCamera();
    noteSaucerFrame(step);
    scene.fog.density = 0.32 / cam.radius;
    people.update(step, { frozen: frozen || !actorsLive(), reduced, cargoOn, camera, present: actorsLive() });
    const bubbleSize = viewSize();
    people.placeBubbles(camera, bubbleSize.W, bubbleSize.H);
    if (!frozen) {
      for (const route of flowViews) {
        if (!reduced && route.line.visible) route.mat.uniforms.dashOffset.value -= step * 0.6;
        if (route.phase === "grow") {
          route.growT += step;
          const u = Math.min(1, Math.max(0, route.growT / 0.55));
          const eased = 1 - (1 - u) ** 3;
          route.geo.instanceCount = Math.round(eased * FLOW_SPLIT);
          route.mat.opacity = route.targetOpacity;
          route.mat.linewidth = route.targetWidth;
          if (u >= 1) route.phase = "shown";
        } else if (route.phase === "fade") {
          route.fadeT += step;
          const u = Math.min(1, route.fadeT / 0.2);
          route.mat.opacity = route.fadeFrom * (1 - u);
          if (u >= 1) {
            route.phase = "hidden";
            route.line.visible = false;
            route.geo.instanceCount = 0;
            route.mat.opacity = 0;
          }
        } else if (route.phase === "shown") {
          route.mat.opacity = route.targetOpacity;
          route.mat.linewidth = route.targetWidth;
        }
        const glowOn = flowBright > 1.5 && route.line.visible && route.mat.opacity > 0.2;
        route.glowLine.visible = glowOn;
        route.glowMat.opacity = glowOn ? 0.22 : 0;
        route.glowGeo.instanceCount = glowOn ? route.geo.instanceCount : 0;
      }
    }
    stepHandoffs(frozen ? 0 : step);
    hoverTick = (hoverTick + 1) % 2;
    if (hoverSample && hoverTick === 0 && pointers.size === 0) {
      const picked = pickHit(hoverSample);
      if (pinHover) {
        people.setHover(-1);
        hoverItem = null;
        if (hotIndex >= 0) {
          hotIndex = -1;
          for (const threat of threats) threat.hot = false;
        }
        if (assignHover(pinHover)) {
          refresh();
          holdRender = Math.max(holdRender, 0.3);
        }
        canvas.style.cursor = "pointer";
      } else if (picked?.kind === "threat") {
        people.setHover(-1);
        hoverItem = null;
        if (assignHover(null)) refresh();
        if (hotIndex !== picked.index) holdRender = 0.3;
        hotIndex = picked.index;
        for (const threat of threats) threat.hot = threats[hotIndex] === threat;
        canvas.style.cursor = "crosshair";
      } else if (picked?.kind === "person") {
        people.setHover(picked.index);
        hoverItem = null;
        if (hotIndex >= 0) holdRender = 0.3;
        hotIndex = -1;
        for (const threat of threats) threat.hot = false;
        if (assignHover(null)) {
          refresh();
          holdRender = 0.3;
        }
        canvas.style.cursor = "pointer";
      } else if (picked?.kind === "item") {
        people.setHover(-1);
        if (hotIndex >= 0) holdRender = 0.3;
        hotIndex = -1;
        for (const threat of threats) threat.hot = false;
        if (hoverItem !== picked.itemId || hoverId !== picked.islandId) {
          hoverItem = picked.itemId;
          assignHover(picked.islandId);
          refresh();
          holdRender = Math.max(holdRender, 0.3);
        }
        canvas.style.cursor = "pointer";
      } else if (picked?.kind === "egg") {
        people.setHover(-1);
        if (hotIndex >= 0) holdRender = 0.3;
        hotIndex = -1;
        for (const threat of threats) threat.hot = false;
        if (hoverId || hoverItem) {
          hoverItem = null;
          assignHover(null);
          refresh();
          holdRender = 0.3;
        }
        canvas.style.cursor = "pointer";
      } else {
        people.setHover(-1);
        if (hotIndex >= 0) holdRender = 0.3;
        hotIndex = -1;
        for (const threat of threats) threat.hot = false;
        const id = picked?.kind === "island" ? picked.islandId : null;
        if (id !== hoverId || hoverItem) {
          hoverItem = null;
          assignHover(id);
          refresh();
          holdRender = 0.3;
        }
        canvas.style.cursor = id ? "pointer" : "grab";
      }
    }
    placeItemTip();
    const introLive = !reduced && (!introAt || performance.now() - introAt < 2700);
    const moving = Math.abs(wrapAngle(goal.theta - cam.theta)) > 0.002
      || Math.abs((bird ? 0.58 : userPhi) - cam.phi) > 0.002
      || Math.abs(goal.radius - cam.radius) > 0.03
      || cam.target.distanceTo(goalTarget) > 0.03
      || safeT < 1
      || shakeLeft > 0
      || sparkLife > 0
      || isleLife > 0
      || islandBusy
      || coasting
      || Boolean(flight)
      || Boolean(ride)
      || Boolean(voyage)
      || Boolean(ribbon)
      || introLive;
    if (moving) holdRender = 0.3;
    if (minutes !== paintedMinutes) {
      applyClock();
      paintedMinutes = minutes;
      holdRender = 0.3;
    }
    if (shadowWarm) {
      renderer.shadowMap.needsUpdate = true;
      if (reduced || elapsed > 1.3) shadowWarm = false;
    }
    frameMs.push(step * 1000);
    if (frameMs.length >= 60) {
      const avg = frameMs.reduce((sum, ms) => sum + ms, 0) / frameMs.length;
      frameMs.length = 0;
      if (avg > 22 && pixelCap > 1 && elapsed > 2) {
        pixelCap = Math.max(1, pixelCap - 0.25);
        resize();
      }
    }
    const draw = (!reduced && !frozen) || moving || holdRender > 0;
    holdRender = Math.max(0, holdRender - step);
    if (!draw || drawFailed) {
      // Reduced motion stops redrawing once the picture is still. Those later
      // ticks are still a live page, so the quality proof can finish.
      if (reduced && !drawFailed && proofFrames > 0 && gfxState.ok !== gfxState.rung) proofFrames += 1;
      return;
    }
    poseBlobs();
    kit.sync();
    poseGrade();
    if (chickMesh) placeChick();
    watchScenePass = true;
    try {
      if (post && drawPost) {
        try {
          post.composer.render(step);
        } catch (err) {
          drawPost = false;
          renderer.render(scene, camera);
        }
        if (drawPost && presentWatch < 3) {
          presentWatch += 1;
          if (presentWatch === 3 && presentedBlank()) {
            drawPost = false;
            renderer.render(scene, camera);
          }
        }
      } else renderer.render(scene, camera);
      if (gfxState.ok !== gfxState.rung) {
        if (proofFrames === 0) proofAt = performance.now();
        proofFrames += 1;
      }
    } catch (error) {
      const current = renderer.getContext();
      if (!current || current.isContextLost()) {
        console.error(error);
        return;
      }
      drawFailed = true;
      document.dispatchEvent(new CustomEvent("cdc-webgl-failed", { detail: error }));
    }
    const labelsIdle = labelsStill();
    // Crews and pathogens keep moving after the camera settles. CSS2D still
    // has to follow them, but the pin nudge must not run every frame.
    if (!labelsIdle || actorsLive()) labels.render(scene, camera);
    if (!labelsIdle) {
      shadePins();
      markCrowding();
    }
    cullFloatingLabels();
    nudgePlates();
  }

  let hoverSample = null;
  let hoverTick = 0;
  let paintedMinutes = null;
  let holdRender = 0.4;
  let presentWatch = 0;

  function presentedBlank() {
    const gl = renderer.getContext();
    const w = gl.drawingBufferWidth;
    const h = gl.drawingBufferHeight;
    if (w < 2 || h < 2) return false;
    const prev = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const pix = new Uint8Array(4);
    const spots = [[0.5, 0.45], [0.25, 0.55], [0.75, 0.4], [0.5, 0.7]];
    let max = 0;
    for (const [u, v] of spots) {
      gl.readPixels((u * (w - 1)) | 0, (v * (h - 1)) | 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pix);
      max = Math.max(max, pix[0], pix[1], pix[2]);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, prev);
    return max < 8;
  }
  let shadowWarm = true;
  const frameMs = [];
  let occTick = 0;

  const labelCam = new Float64Array(16);
  let labelCamReady = false;
  let labelForce = false;

  function cullFloatingLabels() {
    const root = labels.domElement.getBoundingClientRect();
    const pad = 2;
    const nodes = labels.domElement.querySelectorAll(".wake-label, .crew-label, .threat-name, .threat-tip, .handoff-pop, .item-tip");
    for (const el of nodes) {
      if (el.classList.contains("plate-hidden")) continue;
      el.classList.remove("offscreen");
      if (el.style.display === "none") continue;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const outside = rect.width < 1
        || cx < root.left + pad
        || cx > root.right - pad
        || cy < root.top + pad
        || cy > root.bottom - pad;
      el.classList.toggle("offscreen", outside);
    }
  }

  function separateNameplates(nodes) {
    const items = [];
    for (const el of nodes) {
      if (el.classList.contains("offscreen") || el.style.display === "none") continue;
      // Forest and pipi names use the same class, and only the close rule may hide them.
      if (el.classList.contains("threat-name") && !el.dataset.key) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      items.push({
        el,
        dist: Number(el.dataset.camDist) || 0,
        pushes: 0,
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        right: rect.right,
      });
    }
    items.sort((a, b) => a.top - b.top || a.left - b.left);
    const read = (item) => {
      const rect = item.el.getBoundingClientRect();
      item.top = rect.top;
      item.bottom = rect.bottom;
      item.left = rect.left;
      item.right = rect.right;
    };
    const overlaps = (a, b) => {
      const x = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      return x > 4 && y > 4;
    };
    // A downward nudge moves the name off the 0.5-radius hit, so the later name
    // is pushed at most twice by a few pixels. Anything still overlapping hides the farther name.
    for (let i = 1; i < items.length; i += 1) {
      const plate = items[i];
      for (let j = 0; j < i; j += 1) {
        const other = items[j];
        if (plate.el.classList.contains("plate-hidden") || other.el.classList.contains("plate-hidden")) continue;
        read(plate);
        read(other);
        if (!overlaps(plate, other)) continue;
        const need = other.bottom - plate.top + 5;
        if (plate.pushes < 2 && need > 0 && need <= 4) {
          plate.pushes += 1;
          plate.el.style.marginTop = `${Math.round((parseFloat(plate.el.style.marginTop) || 0) + need)}px`;
          read(plate);
          if (!overlaps(plate, other)) continue;
        }
        const loser = plate.dist > other.dist ? plate : other;
        loser.el.classList.add("plate-hidden");
      }
    }
  }

  function nudgePlates() {
    const nameNodes = labels.domElement.querySelectorAll(".threat-name, .crew-label");
    for (const el of nameNodes) {
      el.classList.remove("plate-hidden");
      el.style.marginLeft = "0px";
      el.style.marginTop = "0px";
    }
    for (const threat of threats) {
      if (!threat.plateEl) continue;
      threat.mesh.getWorldPosition(_pinWorld);
      threat.plateEl.dataset.camDist = String(_pinWorld.distanceTo(camera.position));
    }
    for (const crew of crews) {
      if (!crew.labelEl) continue;
      crew.labelAnchor.getWorldPosition(_pinWorld);
      crew.labelEl.dataset.camDist = String(_pinWorld.distanceTo(camera.position));
    }
    if (pipi?.labelEl) {
      pipi.group.getWorldPosition(_pinWorld);
      pipi.labelEl.dataset.camDist = String(_pinWorld.distanceTo(camera.position));
    }
    for (const egg of forestEggs) {
      egg.group.getWorldPosition(_pinWorld);
      egg.labelEl.dataset.camDist = String(_pinWorld.distanceTo(camera.position));
    }
    const pins = [];
    for (const view of views.values()) {
      const mark = view.pinEl.querySelector("b");
      if (!mark) continue;
      const rect = mark.getBoundingClientRect();
      if (rect.width < 1) continue;
      pins.push({
        el: view.pinEl,
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      });
    }
    let topZ = 1;
    for (const threat of threats) {
      const el = threat.plateEl;
      if (!el) continue;
      topZ = Math.max(topZ, Number(el.style.zIndex) || 0);
      el.style.marginLeft = "0px";
      el.style.marginTop = "0px";
    }
    // Badge numbers stay above a crowded name. Moving the name would slide the
    // point under the label off the 0.5-radius hit.
    for (const pin of pins) pin.el.style.zIndex = String(topZ + 2);
    separateNameplates(nameNodes);
  }

  function labelsStill() {
    if (platesDirty) {
      platesDirty = false;
      return false;
    }
    if (liveWakes.length) {
      labelForce = true;
      return false;
    }
    if (tipObj.visible || itemTip.visible || hotIndex >= 0) return false;
    if (people.bubblesOn() || handoffPops.length) {
      labelForce = true;
      return false;
    }
    for (const view of views.values()) {
      if (view.group.position.y !== 0) {
        labelForce = true;
        return false;
      }
    }
    camera.updateMatrixWorld();
    const src = camera.matrixWorld.elements;
    if (!labelCamReady || labelForce) {
      labelCam.set(src);
      labelCamReady = true;
      labelForce = false;
      return false;
    }
    for (let i = 0; i < 16; i += 1) {
      if (labelCam[i] !== src[i]) {
        labelCam.set(src);
        return false;
      }
    }
    return true;
  }

  function shadePins() {
    occTick = (occTick + 1) % 6;
    if (occTick === 0) {
      const { W, H } = viewSize();
      const columns = [];
      for (const view of views.values()) {
        view.group.updateWorldMatrix(true, false);
        _pinWorld.set(0, 0.55, 0).applyMatrix4(view.group.matrixWorld);
        _pinDir.copy(_pinWorld);
        _pinDir.x += MESH_R;
        _proj.copy(_pinWorld).project(camera);
        const cx = (_proj.x * 0.5 + 0.5) * W;
        const cy = (-_proj.y * 0.5 + 0.5) * H;
        _proj.copy(_pinDir).project(camera);
        const radius = Math.hypot((_proj.x * 0.5 + 0.5) * W - cx, (-_proj.y * 0.5 + 0.5) * H - cy);
        _pinWorld.set(0, 1.25, 0).applyMatrix4(view.group.matrixWorld);
        const dist = _pinWorld.distanceTo(camera.position);
        _proj.copy(_pinWorld).project(camera);
        columns.push({
          view,
          dist,
          cx,
          cy,
          radius,
          px: (_proj.x * 0.5 + 0.5) * W,
          py: (-_proj.y * 0.5 + 0.5) * H,
        });
        view.pinScale = THREE.MathUtils.clamp(14 / Math.max(dist, 0.1), 0.75, 1.1);
      }
      for (const pin of columns) {
        // The click cylinders are shorter than the camera-to-pin ray, so a
        // nearer island covers a pin when its projected hex contains that badge.
        const blocked = columns.some((other) => other !== pin
          && other.dist + 0.4 < pin.dist
          && Math.hypot(pin.px - other.cx, pin.py - other.cy) < other.radius * 0.92);
        pin.view.pinEl.classList.toggle("occluded", blocked);
      }
    }
    for (const view of views.values()) {
      if (!view.pinScale) continue;
      view.pinEl.style.transform += ` scale(${view.pinScale})`;
    }
  }

  function markCrowding() {
    const narrow = viewSize().W <= 980;
    const pins = [];
    for (const view of views.values()) {
      view.pinEl.classList.remove("crowded");
      if (!narrow) continue;
      const mark = view.pinEl.querySelector("b");
      const rect = mark.getBoundingClientRect();
      if (rect.width < 1) continue;
      pins.push({ el: view.pinEl, no: view.island.no, cx: rect.left + rect.width / 2, cy: rect.top + rect.height / 2 });
    }
    pins.sort((a, b) => a.no.localeCompare(b.no));
    for (let i = 0; i < pins.length; i += 1) {
      for (let j = i + 1; j < pins.length; j += 1) {
        if (Math.hypot(pins[i].cx - pins[j].cx, pins[i].cy - pins[j].cy) < 26) pins[j].el.classList.add("crowded");
      }
    }
    // Oblique overview projection spills the near-side badges past the screen.
    // Pan in pixels until every badge center sits inside the safe rect. A focused
    // or pinched camera keeps its own framing and ignores this overview nudge.
    if (!narrow) {
      if (badgeNudge !== 0) {
        badgeNudge = 0;
        applyViewOffset();
      }
      return;
    }
    if (flight || focusHalf || zoomed || safeT < 1 || !pins.length) return;
    const { W } = viewSize();
    const leftLimit = Math.min(W - 40, Math.max(16, safeNow.left + 16));
    const rightLimit = Math.max(leftLimit + 40, Math.min(W - 16, safeNow.right - 16));
    const minX = Math.min(...pins.map((pin) => pin.cx));
    const maxX = Math.max(...pins.map((pin) => pin.cx));
    const leftOverflow = leftLimit - minX;
    const rightOverflow = maxX - rightLimit;
    if (leftOverflow > 1 && rightOverflow > 1) return;
    const error = rightOverflow > 1 ? rightOverflow : (leftOverflow > 1 ? -leftOverflow : 0);
    if (!error) return;
    badgeNudge = Math.max(-80, Math.min(80, badgeNudge + error));
    applyViewOffset();
  }

  function nearestPin(event) {
    let best = null;
    let bestD = 28;
    for (const view of views.values()) {
      if (view.pinEl.classList.contains("crowded")) continue;
      const mark = view.pinEl.querySelector("b");
      const rect = mark.getBoundingClientRect();
      if (rect.width < 1) continue;
      const dist = Math.hypot(event.clientX - (rect.left + rect.width / 2), event.clientY - (rect.top + rect.height / 2));
      if (dist <= bestD) {
        bestD = dist;
        best = { kind: "island", islandId: view.island.id };
      }
    }
    return best;
  }

  function flashHandoff(islandId, carried) {
    const view = views.get(islandId);
    if (!view) return;
    const last = handoffAt.get(islandId) ?? -10;
    if (elapsed - last < 1.5) return;
    handoffAt.set(islandId, elapsed);
    view.flashT = 0;
    while (handoffPops.length >= 4) {
      const old = handoffPops.shift();
      old.anchor.removeFromParent();
      old.el.remove();
    }
    const el = document.createElement("div");
    el.className = "handoff-pop";
    el.textContent = `+ ${carried}`;
    const anchor = new THREE.Object3D();
    anchor.position.set(0, 1.4, 0);
    anchor.add(new CSS2DObject(el));
    view.group.add(anchor);
    handoffPops.push({ el, anchor, t: 0 });
  }

  function stepHandoffs(step) {
    for (const view of views.values()) {
      if (view.flashT == null) continue;
      view.flashT += step;
      const k = Math.min(1, view.flashT / 0.4);
      const e = 1 - (1 - k) ** 3;
      view.ring.visible = true;
      view.ring.scale.setScalar(1 + 0.25 * e);
      view.ring.material.opacity = 0.9 * (1 - e);
      if (k >= 1) {
        view.flashT = null;
        poseRing(view);
      }
    }
    for (let i = handoffPops.length - 1; i >= 0; i -= 1) {
      const pop = handoffPops[i];
      pop.t += step;
      const k = Math.min(1, pop.t / 1.2);
      const eased = 1 - (1 - k) ** 3;
      pop.anchor.position.y = 1.4 + 0.6 * eased;
      const fade = pop.t > 0.9 ? Math.max(0, 1 - (pop.t - 0.9) / 0.3) : 1;
      pop.el.style.opacity = String(fade);
      if (pop.t >= 1.2) {
        pop.anchor.removeFromParent();
        pop.el.remove();
        handoffPops.splice(i, 1);
      }
    }
  }

  function ndc(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 2 - 1,
      y: -((event.clientY - rect.top) / rect.height) * 2 + 1,
    };
  }

  const raycaster = new THREE.Raycaster();

  function personNear(personHit, islandHit) {
    if (!personHit) return false;
    if (!islandHit?.point) return true;
    const at = people.spot(personHit.index);
    if (!at) return false;
    const dx = islandHit.point.x - at.x;
    const dy = islandHit.point.y - at.y;
    const dz = islandHit.point.z - at.z;
    return dx * dx + dy * dy + dz * dz < 4.84;
  }

  function pickThreat() {
    const roots = [];
    for (const threat of threats) {
      if (threat.gone || threat.sinking || !threat.mesh.visible || !threat.hit) continue;
      roots.push(threat.hit);
    }
    const hits = raycaster.intersectObjects(roots, false);
    for (const hit of hits) {
      let node = hit.object;
      while (node) {
        if (node.userData && node.userData.kind === "threat" && node.userData.threatIndex != null) {
          return node.userData.threatIndex;
        }
        node = node.parent;
      }
    }
    return -1;
  }

  function eggPickable(obj) {
    let node = obj.parent;
    while (node) {
      if (node.visible === false) return false;
      node = node.parent;
    }
    return true;
  }

  function pickHit(event) {
    const point = ndc(event);
    raycaster.far = Infinity;
    raycaster.setFromCamera(point, camera);
    const threatIndex = pickThreat();
    if (threatIndex >= 0) return { kind: "threat", index: threatIndex };
    const eggHit = raycaster.intersectObjects(eggHits.filter(eggPickable), false)[0];
    const personHit = people.pick(raycaster);
    const islandHit = raycaster.intersectObjects(hitboxes, false)[0];
    const eggBehind = eggHit && islandHit && eggHit.distance > islandHit.distance + 0.05;
    if (eggHit?.object.userData?.kind === "egg" && !eggBehind) return { kind: "egg", id: eggHit.object.userData.id };
    if (personNear(personHit, islandHit)) return { kind: "person", index: personHit.index };
    const itemHit = pickItem();
    if (itemHit) return itemHit;
    const islandId = islandHit?.object.userData.islandId;
    return islandId ? { kind: "island", islandId } : null;
  }

  function pickItem() {
    const hits = raycaster.intersectObjects(itemHits, false);
    for (const hit of hits) {
      const host = hit.object.parent;
      if (host && host.visible === false) continue;
      const data = hit.object.userData;
      if (data?.kind !== "item") continue;
      return { kind: "item", islandId: data.islandId, itemId: data.itemId };
    }
    return null;
  }

  canvas.addEventListener("pointerdown", (event) => {
    noteInput();
    cancelFlight();
    stopCoast();
    goal.theta = cam.theta;
    goal.radius = cam.radius;
    userPhi = cam.phi;
    goalTarget.copy(cam.target);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, d: 0, t: performance.now() });
    dragged = 0;
    if (pointers.size >= 2) pinchGesture = true;
    canvas.setPointerCapture(event.pointerId);
    canvas.style.cursor = "grabbing";
  });
  canvas.addEventListener("pointermove", (event) => {
    const prev = pointers.get(event.pointerId);
    if (!prev) {
      hoverSample = { clientX: event.clientX, clientY: event.clientY };
      return;
    }
    const now = performance.now();
    const dt = Math.max(1 / 120, (now - (prev.t || now)) / 1000);
    prev.t = now;
    const dx = event.clientX - prev.x;
    const dy = event.clientY - prev.y;
    prev.x = event.clientX;
    prev.y = event.clientY;
    prev.d += Math.abs(dx) + Math.abs(dy);
    dragged += Math.abs(dx) + Math.abs(dy);
    if (pointers.size >= 2) {
      pinchGesture = true;
      orbitVel.theta = 0;
      orbitVel.phi = 0;
      const pts = [...pointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (prev.pinch) {
        goal.radius = THREE.MathUtils.clamp(cam.radius * (prev.pinch / dist), 8, maxR);
        cam.radius = goal.radius;
        zoomed = true;
      }
      for (const item of pointers.values()) item.pinch = dist;
      return;
    }
    const dTheta = -dx * 0.0052;
    const dPhi = -dy * 0.0036;
    goal.theta += dTheta;
    userPhi = THREE.MathUtils.clamp(userPhi + dPhi, 0.32, 1.22);
    orbitVel.theta = dTheta / dt;
    orbitVel.phi = dPhi / dt;
    if (bird) bird = false;
  });
  function endPointer(event) {
    noteInput();
    const prev = pointers.get(event.pointerId);
    pointers.delete(event.pointerId);
    if (!prev || pointers.size) return;
    const pinching = pinchGesture;
    pinchGesture = false;
    if (dragged > 6) {
      coasting = !pinching;
      if (pinching) {
        orbitVel.theta = 0;
        orbitVel.phi = 0;
        coasting = false;
      }
      canvas.style.cursor = hoverId ? "pointer" : "grab";
      return;
    }
    orbitVel.theta = 0;
    orbitVel.phi = 0;
    coasting = false;
    let hit = pickHit(event);
    if (!shiftState && event.pointerType === "touch" && hit?.kind !== "person" && hit?.kind !== "threat" && hit?.kind !== "egg") {
      // The number sits above the mesh, so a ray through the badge often
      // hits the island in front. A badge within 28px is the one that was tapped.
      const pin = nearestPin(event);
      if (pin) hit = pin;
    }
    if (hit?.kind === "threat") {
      strike(threats[hit.index], event);
      canvas.style.cursor = "crosshair";
      return;
    }
    if (shiftState) {
      if (hit?.kind === "egg" && (hit.id === "lantern" || hit.id === "stripe")) judgeKey(hit.id);
      canvas.style.cursor = "crosshair";
      holdRender = Math.max(holdRender, 0.3);
      return;
    }
    canvas.style.cursor = hoverId ? "pointer" : "grab";
    if (hit) {
      hit.x = event.clientX;
      hit.y = event.clientY;
    }
    pickCb(hit);
  }
  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);
  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    noteInput();
    cancelFlight();
    stopCoast();
    zoomed = true;
    goal.theta = cam.theta;
    userPhi = cam.phi;
    goalTarget.copy(cam.target);
    goal.radius = THREE.MathUtils.clamp(cam.radius * Math.exp(event.deltaY * 0.0011), 8, maxR);
  }, { passive: false });

  // Orbit theta places the camera at (sin θ, cos θ). θ = yaw sits directly behind
  // a −z-fronted person. The extra 0.58 rad is the oblique rear seat. Of the two
  // shoulders, pick the one with the larger cos so a walker facing east or west
  // on the north rim is seen from the south, not from inside the north trees.
  function personTheta(yaw) {
    const bias = 0.58;
    const right = yaw + bias;
    const left = yaw - bias;
    return Math.cos(right) >= Math.cos(left) ? right : left;
  }

  function focusPerson(index) {
    noteInput();
    const at = people.spot(index);
    if (!at) return;
    personFocus = index;
    people.setSelected(index);
    zoomed = true;
    bird = false;
    stopCoast();
    const target = new THREE.Vector3(at.x, at.y + 0.35, at.z);
    const endTheta = personTheta(at.yaw);
    const endPhi = 0.9;
    const endRadius = 4;
    const dist = cam.target.distanceTo(target) + Math.abs(cam.radius - endRadius) * 0.25;
    goalTarget.copy(target);
    goal.theta = endTheta;
    goal.radius = endRadius;
    userPhi = endPhi;
    beginFlight({
      theta: endTheta,
      phi: endPhi,
      radius: endRadius,
      target,
    }, {
      duration: THREE.MathUtils.clamp(dist * 90, 700, 1200),
      distance: dist,
      arc: true,
      person: true,
    });
  }

  function focusIslands(ids) {
    noteInput();
    spotlight = null;
    selected = new Set(ids);
    personFocus = -1;
    stopCoast();
    refresh();
    zoomed = false;
    if (!ids.length) {
      frameWide();
      return;
    }
    const center = new THREE.Vector3();
    const bases = [];
    for (const id of ids) {
      const base = views.get(id).base;
      bases.push(base);
      center.add(base);
    }
    center.multiplyScalar(1 / bases.length);
    center.y = 0.35;
    if (bases.length === 1) focusHalf = { x: MESH_R * 2.2, z: MESH_R * 2.2 };
    else {
      let loX = Infinity;
      let hiX = -Infinity;
      let loZ = Infinity;
      let hiZ = -Infinity;
      for (const base of bases) {
        loX = Math.min(loX, base.x);
        hiX = Math.max(hiX, base.x);
        loZ = Math.min(loZ, base.z);
        hiZ = Math.max(hiZ, base.z);
      }
      focusHalf = { x: (hiX - loX) / 2 + MESH_R * 1.3, z: (hiZ - loZ) / 2 + MESH_R * 1.3 };
    }
    goalTarget.copy(center);
    applyFit();
    const dist = cam.target.distanceTo(center);
    beginFlight({
      theta: cam.theta,
      phi: bird ? 0.58 : 0.9,
      radius: goal.radius,
      target: center.clone(),
    }, {
      duration: THREE.MathUtils.clamp(dist * 90, 700, 1400),
      distance: dist,
      arc: true,
      trackFit: true,
    });
    if (ids.length === 1) pulse(ids[0]);
  }

  function playIntro() {
    if (reduced || introAt) {
      holdRender = Math.max(holdRender, 0.2);
      return;
    }
    introAt = performance.now();
    if (!flight) {
      beginFlight({
        theta: 0.18,
        phi: 1.02,
        radius: overviewRadius,
        target: overviewTarget.clone(),
      }, { duration: 2200, distance: 0, arc: false, intro: true });
    }
    holdRender = Math.max(holdRender, 2.8);
  }

  function trimTip(text) {
    const chars = Array.from(text || "");
    if (chars.length <= 12) return text || "";
    return `${chars.slice(0, 12).join("")}…`;
  }

  function placeItemTip() {
    if (!hoverItem) {
      itemTip.visible = false;
      return;
    }
    let found = null;
    for (const view of views.values()) {
      found = view.buildings.find((building) => building.item.id === hoverItem);
      if (found) break;
    }
    if (!found || !found.group.visible) {
      itemTip.visible = false;
      return;
    }
    found.group.getWorldPosition(itemTip.position);
    itemTip.position.y += 0.6;
    itemTipEl.textContent = trimTip(found.item.name);
    itemTip.visible = true;
  }

  function burstIsle(view) {
    isleMat.color.set(view.island.accent);
    isleMat.opacity = 1;
    isleLife = 0.7;
    isleBits.visible = true;
    const origin = view.group.position;
    for (let i = 0; i < 10; i += 1) {
      const ang = Math.random() * Math.PI * 2;
      const speed = 1.2 + Math.random() * 0.8;
      isleV[i].set(Math.cos(ang) * 0.28, speed, Math.sin(ang) * 0.28);
      isleP[i].set(origin.x, origin.y + 0.55, origin.z);
    }
  }

  function stepIsleBits(step) {
    if (isleLife <= 0) return;
    isleLife = Math.max(0, isleLife - step);
    const fade = isleLife / 0.7;
    isleMat.opacity = fade;
    for (let i = 0; i < 10; i += 1) {
      isleV[i].y -= 5 * step;
      isleP[i].addScaledVector(isleV[i], step);
      isleDummy.position.copy(isleP[i]);
      isleDummy.scale.setScalar(fade > 0 ? 1 : 0);
      isleDummy.updateMatrix();
      isleBits.setMatrixAt(i, isleDummy.matrix);
    }
    isleBits.instanceMatrix.needsUpdate = true;
    isleBits.visible = isleLife > 0;
  }

  function startPulseRing(view) {
    if (view.pulseRing) {
      view.pulseRing.material.dispose();
      view.pulseRing.removeFromParent();
    }
    const mesh = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: view.island.accent,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.5;
    mesh.raycast = () => {};
    mesh.userData = { kind: "pulse" };
    view.group.add(mesh);
    view.pulseRing = mesh;
    view.pulseT = 0;
  }

  function pulse(id) {
    const view = views.get(id);
    if (!view) return;
    if (!reduced) {
      view.springV = 2.2;
      burstIsle(view);
    }
    startPulseRing(view);
    holdRender = Math.max(holdRender, 0.85);
  }

  function placeImportLanes() {
    const border = views.get("border").base;
    const geom = {
      "west-air": { aim: [-1, -0.45], bias: { west: true, z: -0.5 }, seats: [{ id: "flu", side: 0.4, hover: 1.62, craft: "plane", craftY: 1.62 }] },
      "west-sea": { aim: [-1, 0.2], bias: { west: true, z: 0.45 }, seats: [{ id: "border", side: 0.6, hover: 0.55, craft: "ship", craftY: 0.28 }, { id: "tb", side: -0.6, hover: 0.72 }] },
      "south-dengue": { aim: [0.6, 1], bias: { x: 0.5 }, seats: [{ id: "dengue", side: 0.35, hover: 0.7 }] },
      "sw-measles": { aim: [-0.35, 1], bias: { x: -0.45 }, seats: [{ id: "entero", side: 0.35, hover: 0.7 }, { id: "measles", side: -0.42, hover: 1.15, craft: "plane", craftY: 1.15 }] },
      "north-birds": { aim: [0.05, -1], bias: { z: -0.85 }, seats: [], birds: true },
    };
    function outside(x, z) {
      if (environment.heightAt(x, z) >= -1) return false;
      for (const view of views.values()) {
        if (Math.hypot(x - view.base.x, z - view.base.z) < 2.75) return false;
      }
      for (let dx = -3; dx <= 3; dx += 1.5) {
        for (let dz = -3; dz <= 3; dz += 1.5) {
          if (dx * dx + dz * dz > 9.01) continue;
          if (environment.heightAt(x + dx, z + dz) > 0) return false;
        }
      }
      return true;
    }
    function seaGrid() {
      const found = [];
      for (let x = -22; x <= 12.6; x += 1.05) {
        for (let z = -15.6; z <= 12.4; z += 1.05) {
          if (outside(x, z)) found.push(new THREE.Vector3(x, 0, z));
        }
      }
      return found;
    }
    function islandsClear(a, b) {
      for (let i = 0; i <= 10; i += 1) {
        const t = i / 10;
        const x = a.x + (b.x - a.x) * t;
        const z = a.z + (b.z - a.z) * t;
        for (const view of views.values()) {
          if (Math.hypot(x - view.base.x, z - view.base.z) < 2.75) return false;
        }
      }
      return true;
    }
    const grid = seaGrid();
    const near = [];
    const far = [];
    for (const point of grid) {
      const dist = Math.hypot(point.x - border.x, point.z - border.z);
      if (dist >= 6.2) far.push(point);
      else if (dist >= 2.8 && dist <= 8) near.push(point);
    }
    const used = [];
    function separated(a, b, gap) {
      const mx = (a.x + b.x) * 0.5;
      const mz = (a.z + b.z) * 0.5;
      for (const seg of used) {
        if (Math.hypot(mx - (seg[0].x + seg[1].x) * 0.5, mz - (seg[0].z + seg[1].z) * 0.5) < gap) return false;
        if (Math.hypot(a.x - seg[0].x, a.z - seg[0].z) < 3.2) return false;
        if (Math.hypot(b.x - seg[1].x, b.z - seg[1].z) < 1.8) return false;
      }
      return true;
    }
    function findLane(aim, bias, gap) {
      const alen = Math.hypot(aim[0], aim[1]) || 1;
      const ax = aim[0] / alen;
      const az = aim[1] / alen;
      const ranked = [];
      for (const start of far) {
        const sx = start.x - border.x;
        const sz = start.z - border.z;
        const sl = Math.hypot(sx, sz);
        const dot = (sx / sl) * ax + (sz / sl) * az;
        if (dot < 0.4) continue;
        for (const end of near) {
          const tx = end.x - start.x;
          const tz = end.z - start.z;
          const span = Math.hypot(tx, tz);
          if (span < 5) continue;
          const el = Math.hypot(end.x - border.x, end.z - border.z);
          if (el > sl - 2.5) continue;
          const inbound = ((border.x - start.x) * tx + (border.z - start.z) * tz) / (sl * span);
          if (inbound < 0.7) continue;
          if (!separated(start, end, gap)) continue;
          if (!islandsClear(start, end)) continue;
          let score = span * 0.2 + dot * 4 + inbound * 2 - el * 0.35;
          if (bias.west) score += (border.x - start.x) * 0.16;
          if (bias.z) score += start.z * bias.z;
          if (bias.x) score += start.x * bias.x;
          ranked.push({ start, end, score });
        }
      }
      ranked.sort((a, b) => b.score - a.score);
      for (let i = 0; i < ranked.length && i < 40; i += 1) {
        const pair = ranked[i];
        if (!segmentOk(pair.start, pair.end)) continue;
        const chosen = [pair.start.clone(), pair.end.clone()];
        used.push(chosen);
        return chosen;
      }
      return null;
    }
    function farPoint(dx, dz) {
      const len = Math.hypot(dx, dz) || 1;
      let found = null;
      for (let d = 2.8; d <= 18; d += 0.35) {
        const px = border.x + (dx / len) * d;
        const pz = border.z + (dz / len) * d;
        if (outside(px, pz)) found = new THREE.Vector3(px, 0, pz);
      }
      return found;
    }
    function nearPoint(dx, dz) {
      const len = Math.hypot(dx, dz) || 1;
      for (let d = 2.8; d <= 8; d += 0.25) {
        const px = border.x + (dx / len) * d;
        const pz = border.z + (dz / len) * d;
        if (outside(px, pz)) return new THREE.Vector3(px, 0, pz);
      }
      return null;
    }
    function segmentOk(a, b) {
      for (let i = 0; i <= 12; i += 1) {
        const t = i / 12;
        if (!outside(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return false;
      }
      return true;
    }
    function makeHull(kind) {
      const mat = new THREE.MeshStandardMaterial({
        color: kind === "plane" ? P.kc5d0d4 : P.kb7c3be,
        roughness: 0.62,
        flatShading: true,
      });
      const body = new THREE.Mesh(new THREE.BoxGeometry(kind === "plane" ? 0.12 : 0.22, kind === "plane" ? 0.08 : 0.1, 0.72));
      body.position.set(0, kind === "plane" ? 0 : 0.08, -0.06);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(kind === "plane" ? 0.72 : 0.16, kind === "plane" ? 0.03 : 0.1, kind === "plane" ? 0.14 : 0.22));
      wing.position.set(0, kind === "plane" ? 0.02 : 0.16, kind === "plane" ? 0.02 : 0.1);
      const tail = kind === "plane" ? new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.08)) : null;
      if (tail) tail.position.set(0, 0.05, 0.26);
      const mesh = mergeLocal(tail ? [body, wing, tail] : [body, wing], mat);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.userData.kind = "craft";
      return mesh;
    }
    function makeFlock() {
      const geo = new THREE.ConeGeometry(0.045, 0.18, 5);
      geo.rotateX(Math.PI / 2);
      const mat = new THREE.MeshStandardMaterial({ color: P.ke4dcc8, roughness: 0.7, flatShading: true });
      const flock = new THREE.InstancedMesh(geo, mat, 7);
      const dummy = new THREE.Object3D();
      const spots = [[0, 0, 0], [-0.16, 0.02, 0.18], [0.16, 0.02, 0.18], [-0.3, 0, 0.36], [0.3, 0, 0.36], [-0.12, 0.05, 0.34], [0.12, -0.02, 0.32]];
      for (let i = 0; i < spots.length; i += 1) {
        dummy.position.set(spots[i][0], spots[i][1], spots[i][2]);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        flock.setMatrixAt(i, dummy.matrix);
      }
      flock.instanceMatrix.needsUpdate = true;
      flock.computeBoundingSphere();
      flock.castShadow = false;
      flock.receiveShadow = false;
      flock.frustumCulled = false;
      flock.userData.kind = "craft";
      return flock;
    }
    for (const route of importRoutes) {
      const spec = geom[route.id];
      if (!spec) continue;
      let points = findLane(spec.aim, spec.bias || {}, 1.8) || findLane(spec.aim, spec.bias || {}, 0.55);
      if (!points) {
        const fallbackEnd = nearPoint(spec.aim[0], spec.aim[1]);
        const fallbackStart = fallbackEnd && farPoint(spec.aim[0], spec.aim[1]);
        if (fallbackStart && fallbackStart.distanceTo(fallbackEnd) > 1 && segmentOk(fallbackStart, fallbackEnd)) {
          points = [fallbackStart, fallbackEnd];
        }
      }
      if (!points) continue;
      const start = points[0];
      const end = points[points.length - 1];
      const positions = [];
      for (const point of points) positions.push(point.x, 0.08, point.z);
      const geo = new LineGeometry();
      geo.setPositions(positions);
      const mat = new LineMaterial({
        color: P.k8d9a96,
        linewidth: importWidth(route.cases),
        worldUnits: false,
        dashed: true,
        dashSize: 0.22,
        gapSize: 0.16,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
      const line = new Line2(geo, mat);
      line.computeLineDistances();
      line.frustumCulled = false;
      line.raycast = () => {};
      line.renderOrder = 2;
      line.userData.kind = "import";
      scene.add(line);
      const lane = { ...route, points, line, mat, craft: null, germ: null };
      let craft = null;
      for (const seat of spec.seats) {
        const threat = threats.find((item) => item.key === seat.id);
        if (!threat) continue;
        threat.lane = points;
        threat.home = start;
        threat.halt = end;
        threat.side = seat.side;
        threat.hover = seat.hover;
        if (seat.craft && !craft) {
          craft = makeHull(seat.craft);
          scene.add(craft);
          threat.craft = craft;
          threat.craftY = seat.craftY;
          lane.craft = craft;
        }
        poseThreat(threat);
      }
      if (spec.birds) {
        lane.craft = makeFlock();
        lane.germ = makeVirus(P.kb7a07a).group;
        lane.germ.userData.kind = "import-germ";
        lane.craft.add(eggBall("flock", 0.7));
        lane.germ.add(eggBall("flock", 0.45));
        lane.germ.add(eggAnchor("flock"));
        scene.add(lane.craft, lane.germ);
      }
      importLanes.push(lane);
    }
    for (const crew of crews) {
      if (!crew.gate) continue;
      const halt = crew.threat.halt;
      const home = crew.threat.home;
      crew.gate.position.set(halt.x, 0.7, halt.z);
      crew.gate.rotation.y = Math.atan2(home.x - halt.x, home.z - halt.z);
    }
    poseBirds();
  }

  addSeaDecor(scene, kit, placed, lamps);
  const sea = seaState();
  life.mount(sea.boatGroups, [
    ...placed.map((point) => ({ x: point.x, z: point.z, r: MESH_R + 1.15 })),
    ...sea.islets.map((spot) => ({ x: spot.x, z: spot.z, r: 1.35 })),
  ]);
  presentFrame();
  let environment;
  try {
    environment = await createEnvironment(THREE, scene, {
      quality: narrowScreen() ? "mid" : "high",
      camera,
      clearings: placed.map((point) => ({ x: point.x, z: point.z, r: 4.2 })),
      motion,
      pulse: touchContext,
      contacts: (x, y, z, scale) => kit.contact(scene, x, y, z, Math.max(0.16, 0.34 * (scale || 1))),
    });
  } catch (error) {
    console.error(error);
    environment = {
      setTime() {},
      update() {},
      heightAt() { return -5; },
      info() { return { draws: 0, trees: 0, lights: 0 }; },
      cloudSample() { return []; },
    };
  }
  {
    const pause = pauseSlice();
    if (pause) await pause;
  }
  function poseSpoonbill(group, points, u) {
    writeLane(_pipiAt, points, u);
    writeLane(_pipiAhead, points, Math.min(1, u + 0.04));
    _pipiDir.subVectors(_pipiAhead, _pipiAt);
    _pipiDir.y = 0;
    const yaw = _pipiDir.lengthSq() > 1e-8 ? Math.atan2(-_pipiDir.x, -_pipiDir.z) : 0;
    group.position.copy(_pipiAt);
    group.position.y = 1.15;
    group.rotation.set(0, yaw, 0);
    group.updateMatrixWorld(true);
  }

  function makeSpoonbill() {
    const group = new THREE.Group();
    group.name = "pipi";
    const white = new THREE.MeshStandardMaterial({ color: P.cffffff, roughness: 0.7, flatShading: true });
    const black = new THREE.MeshStandardMaterial({ color: P.k2a2630, roughness: 0.62, flatShading: true });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), white);
    body.name = "body";
    body.scale.set(0.9, 0.62, 1.35);
    const neck = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 5), white);
    neck.position.set(0, 0.04, -0.11);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 6), black);
    head.position.set(0, 0.05, -0.17);
    const bill = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 0.14), black);
    bill.name = "bill";
    bill.position.set(0, 0.038, -0.26);
    const spoon = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.01, 8), black);
    spoon.name = "spoon";
    spoon.position.set(0, 0, -0.07);
    bill.add(spoon);
    const wingMat = new THREE.MeshStandardMaterial({ color: P.cffffff, roughness: 0.7, flatShading: true, side: THREE.DoubleSide });
    const wingL = new THREE.Group();
    wingL.name = "wingL";
    wingL.position.set(-0.05, 0.03, -0.01);
    const wingR = new THREE.Group();
    wingR.name = "wingR";
    wingR.position.set(0.05, 0.03, -0.01);
    for (const [pivot, side] of [[wingL, -1], [wingR, 1]]) {
      const wing = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.1), wingMat);
      wing.position.set(side * 0.14, 0, 0);
      wing.rotation.x = -Math.PI / 2;
      pivot.add(wing);
    }
    group.add(body, neck, head, bill, wingL, wingR);
    group.add(eggBall("pipi", 0.35));
    group.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = false;
      child.receiveShadow = false;
    });
    const labelEl = document.createElement("div");
    labelEl.className = "threat-name";
    labelEl.textContent = t("eggPipiName");
    const label = new CSS2DObject(labelEl);
    label.position.set(0, 0.18, 0);
    group.add(label);
    group.visible = false;
    scene.add(group);
    return { group, labelEl, wingL, wingR };
  }

  function makeSaucer(group) {
    const root = new THREE.Group();
    root.name = "saucer";
    root.position.set(0.18, 0.4, MESH_R * 0.82);
    const dish = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.11, 0.04, 10),
      new THREE.MeshStandardMaterial({ color: P.cc47a4a, roughness: 0.72, flatShading: true }),
    );
    const water = new THREE.Mesh(
      new THREE.CircleGeometry(0.1, 10),
      new THREE.MeshStandardMaterial({ color: P.k7ec8e0, roughness: 0.28, flatShading: true }),
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.022;
    const hit = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 8, 6),
      new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
    );
    hit.visible = false;
    hit.userData = { kind: "egg", id: "saucer" };
    const ripple = new THREE.Mesh(
      new THREE.RingGeometry(0.05, 0.08, 16),
      new THREE.MeshBasicMaterial({ color: P.k7ec8e0, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false }),
    );
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.y = 0.03;
    ripple.visible = false;
    ripple.raycast = () => {};
    root.add(dish, water, hit, ripple);
    root.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = false;
      child.receiveShadow = false;
    });
    group.add(root);
    eggHits.push(hit);
    return { root, water, ripple, tipped: false, pour: false, rippled: false, rippleT: 0 };
  }

  function installEggs() {
    pipi = makeSpoonbill();
    const watch = views.get("watch");
    perchLamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 8, 6),
      new THREE.MeshBasicMaterial({ color: P.kffcf8a }),
    );
    perchLamp.position.set(0.02, 1.42, 0.28);
    perchLamp.visible = false;
    perchLamp.castShadow = false;
    perchLamp.receiveShadow = false;
    watch.group.add(perchLamp);
    saucer = makeSaucer(views.get("dengue").group);
    installForest();
    installIslandMarks();
  }

  function addIslandMark(islandId, id, build) {
    const view = views.get(islandId);
    if (!view) return;
    const group = new THREE.Group();
    group.name = id;
    build(group);
    const hit = eggBall(id, 0.48);
    group.add(hit);
    // Same local frame as the saucer: +z is the near rim. The hit shares the group origin.
    group.position.set(id === "stripe" ? -0.42 : 0.36, 0.78, MESH_R * 0.9);
    group.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = false;
      child.receiveShadow = false;
    });
    view.group.add(group);
  }

  function installIslandMarks() {
    const wood = new THREE.MeshStandardMaterial({ color: P.wood, roughness: 0.72, flatShading: true });
    const cloth = new THREE.MeshStandardMaterial({ color: P.cloth, roughness: 0.8, flatShading: true });
    const board = new THREE.MeshStandardMaterial({ color: P.board, roughness: 0.7, flatShading: true });
    addIslandMark("hepa", "lantern", (group) => {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.22, 8), wood);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.08, 6), board);
      cap.position.y = 0.16;
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.12, 0.07), cloth);
      panel.position.set(0.09, 0, 0);
      group.add(body, cap, panel);
    });
    const ringA = new THREE.MeshStandardMaterial({ color: P.seasonFlag, roughness: 0.62, flatShading: true });
    const ringB = new THREE.MeshStandardMaterial({ color: P.wood, roughness: 0.62, flatShading: true });
    addIslandMark("amr", "stripe", (group) => {
      for (let i = 0; i < 3; i += 1) {
        const ring = new THREE.Mesh(unitTorus, i % 2 ? ringB : ringA);
        ring.scale.setScalar(0.28 + i * 0.08);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = i * 0.05;
        group.add(ring);
      }
    });
    tagShiftMark("lantern", "dexNameLantern");
    tagShiftMark("stripe", "dexNameStripe");
  }

  function tagShiftMark(id, nameKey) {
    const islandId = id === "lantern" ? "hepa" : "amr";
    const group = views.get(islandId)?.group.getObjectByName(id);
    if (!group || shiftMarks.some((mark) => mark.id === id)) return;
    const plateEl = document.createElement("div");
    plateEl.className = "threat-name";
    plateEl.dataset.key = id;
    plateEl.setAttribute("role", "img");
    plateEl.setAttribute("aria-label", t(nameKey));
    plateEl.textContent = "";
    const label = new CSS2DObject(plateEl);
    label.position.set(0, 0.55, 0);
    label.visible = false;
    group.add(label);
    shiftMarks.push({ id, group, plateEl, label, nameKey, wobble: 0, until: 0, backAt: 0 });
  }

  const eggHitGeo = new THREE.SphereGeometry(1, 8, 6);
  const eggHitMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

  function eggBall(id, radius) {
    const hit = new THREE.Mesh(eggHitGeo, eggHitMat);
    hit.scale.setScalar(radius);
    hit.visible = false;
    hit.castShadow = false;
    hit.receiveShadow = false;
    hit.userData = { kind: "egg", id };
    eggHits.push(hit);
    return hit;
  }

  function eggAnchor(id) {
    const el = document.createElement("div");
    el.dataset.egg = id;
    el.setAttribute("aria-hidden", "true");
    el.style.cssText = "width:8px;height:8px;pointer-events:none;opacity:0";
    return new CSS2DObject(el);
  }

  function findForestPad(seed) {
    const bases = [...views.values()].map((view) => view.base);
    for (let ring = 0; ring <= 10; ring += 1) {
      const radius = ring * 0.4;
      const steps = ring === 0 ? 1 : 12;
      for (let i = 0; i < steps; i += 1) {
        const ang = (i / steps) * Math.PI * 2;
        const x = seed.x + Math.cos(ang) * radius;
        const z = seed.z + Math.sin(ang) * radius;
        const ground = environment.heightAt(x, z);
        if (ground < 0.45 || ground > 6) continue;
        let blocked = false;
        for (const base of bases) {
          if (Math.hypot(x - base.x, z - base.z) < 5) blocked = true;
        }
        for (const egg of forestEggs) {
          if (Math.hypot(x - egg.group.position.x, z - egg.group.position.z) < 3) blocked = true;
        }
        if (!blocked) return { x, z, ground };
      }
    }
    return null;
  }

  function addForestEgg(id, nameKey, seed, build) {
    const pad = findForestPad(seed);
    if (!pad) return;
    const group = new THREE.Group();
    group.name = id;
    build(group);
    const hit = eggBall(id, 0.55);
    group.add(hit);
    group.add(eggAnchor(id));
    group.scale.setScalar(2.2);
    group.position.set(pad.x, pad.ground + 0.28, pad.z);
    group.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = false;
      child.receiveShadow = false;
    });
    const labelEl = document.createElement("div");
    labelEl.className = "threat-name";
    labelEl.textContent = t(nameKey);
    const label = new CSS2DObject(labelEl);
    label.position.set(0, 0.55, 0);
    label.visible = false;
    group.add(label);
    scene.add(group);
    forestEggs.push({
      id,
      nameKey,
      group,
      label,
      labelEl,
      named: false,
      seen: new THREE.Vector3(),
      baseY: group.position.y,
      phase: pad.x * 0.7,
    });
  }

  function forestClose(egg) {
    egg.group.getWorldPosition(_forestAt);
    const dist = camera.position.distanceTo(_forestAt);
    if (dist >= 12) return false;
    _forestDir.copy(_forestAt).sub(camera.position);
    if (_forestDir.dot(camera.getWorldDirection(_forestAt)) <= 0) return false;
    egg.group.getWorldPosition(_forestAt);
    _forestAt.project(camera);
    return _forestAt.z >= -1 && _forestAt.z <= 1 && _forestAt.x >= -1 && _forestAt.x <= 1 && _forestAt.y >= -1 && _forestAt.y <= 1;
  }

  function poseForestNames() {
    for (const egg of forestEggs) {
      const close = forestClose(egg);
      if (egg.named && egg.seen.distanceTo(camera.position) > 1.2 && !close) egg.named = false;
      egg.label.visible = egg.named || close;
    }
  }

  function revealForest(id) {
    const egg = forestEggs.find((item) => item.id === id);
    if (!egg) return;
    egg.named = true;
    egg.seen.copy(camera.position);
    egg.label.visible = true;
    holdRender = Math.max(holdRender, 0.3);
  }

  function installForest() {
    addForestEgg("mite", "eggMiteName", { x: 1.5, z: -20.2 }, (group) => {
      const body = new THREE.Mesh(
        unitSphere,
        new THREE.MeshStandardMaterial({ color: P.k2a2026, roughness: 0.72, flatShading: true }),
      );
      body.scale.set(0.5, 0.28, 0.38);
      const spot = new THREE.Mesh(
        unitSphere,
        new THREE.MeshStandardMaterial({ color: P.k8a7a5c, roughness: 0.6, flatShading: true }),
      );
      spot.scale.set(0.12, 0.08, 0.1);
      spot.position.set(0.16, 0.1, -0.12);
      group.add(body, spot);
    });
    const beside = { x: -6.5, z: -20.2 };
    addForestEgg("lepto", "eggLeptoName", beside, (group) => {
      const coil = new THREE.Mesh(
        unitTorus,
        new THREE.MeshStandardMaterial({ color: P.c8ed15a, roughness: 0.55, flatShading: true }),
      );
      coil.scale.setScalar(0.42);
      coil.rotation.x = Math.PI / 2.4;
      group.add(coil);
    });
  }

  function stepForest(step) {
    if (!reduced) {
      for (const egg of forestEggs) {
        egg.phase += step;
        egg.group.position.y = egg.baseY + Math.sin(egg.phase * 1.4) * 0.04;
      }
    }
    poseForestNames();
  }

  function northLane() {
    return importLanes.find((item) => item.id === "north-birds");
  }

  function restPipiBody() {
    if (!pipi) return;
    pipi.group.scale.setScalar(1);
    pipi.wingL.rotation.z = 0;
    pipi.wingR.rotation.z = 0;
  }

  function followPipi() {
    const at = pipi.group.position;
    if (flight && flight.pipiOut) {
      flight.to.target.set(at.x, at.y, at.z);
      flight.to.phi = 0.95;
      flight.to.radius = 7;
      return;
    }
    goalTarget.set(at.x, at.y, at.z);
    goal.radius = 7;
    userPhi = 0.95;
    cam.target.set(at.x, at.y, at.z);
    cam.radius = 7;
    cam.phi = 0.95;
  }

  function tintPipi(hex) {
    if (!pipi) return;
    pipi.group.traverse((child) => {
      const mat = child.material;
      if (!mat?.color) return;
      if (mat.userData.pipiHex == null) mat.userData.pipiHex = mat.color.getHex();
      mat.color.set(hex);
    });
  }

  function restorePipiMats() {
    if (!pipi) return;
    pipi.group.traverse((child) => {
      const mat = child.material;
      if (!mat || mat.userData.pipiHex == null) return;
      mat.color.setHex(mat.userData.pipiHex);
    });
  }

  function parkWood() {
    if (!pipi || pipiMode === "fly" || pipiMode === "flash") return false;
    const view = views.get("watch");
    if (!view) return false;
    view.group.attach(pipi.group);
    restPipiBody();
    pipi.group.position.set(0.16, 1.28, 0.55);
    pipi.group.rotation.set(0, 0, 0);
    pipi.group.visible = true;
    pipi.labelEl.textContent = t("eggPipiName");
    tintPipi(P.wood);
    if (perchLamp) perchLamp.visible = false;
    pipiMode = "wood";
    holdRender = Math.max(holdRender, 0.6);
    return true;
  }

  function setPipiSeason(mode) {
    pipiSeason = mode === "summer" ? "summer" : "winter";
    if (pipiSeason === "summer") return parkWood();
    if (pipiMode !== "wood") return false;
    restorePipiMats();
    pipiMode = "hide";
    scene.attach(pipi.group);
    pipi.group.visible = false;
    if (perchLamp) perchLamp.visible = false;
    return false;
  }

  function paintFlag(rec, hex, show) {
    if (!rec) return;
    rec.color.set(hex);
    rec._colored = false;
    // sync skips a record whose pose did not change, so a color-only write never lands.
    rec._gen = -1;
    if (show != null) rec.scaleMul = show ? 1 : 0;
  }

  function applySeason(islandId) {
    for (const view of views.values()) {
      const on = view.island.id === islandId;
      for (const rec of view.group.userData.baseFlags || []) paintFlag(rec, on ? P.seasonFlag : P.cloth, null);
      paintFlag(view.group.userData.seasonFlag, on ? P.seasonFlag : P.cloth, on);
    }
    kit.touch();
    kit.sync();
  }

  function seasonFlagState(id) {
    const view = views.get(id);
    const rec = view?.group.userData.seasonFlag;
    if (!rec) return null;
    const sample = new THREE.Color();
    const read = (item) => {
      if (!item?.mesh?.getColorAt) return item?.color ? `#${item.color.getHexString()}` : "";
      item.mesh.getColorAt(item.index, sample);
      return `#${sample.getHexString()}`;
    };
    return {
      mul: rec.scaleMul ?? 1,
      color: read(rec),
      bases: (view.group.userData.baseFlags || []).map(read),
      amp: motion.uAmp.value,
    };
  }

  function pipiState() {
    let parent = "";
    if (pipi) {
      for (const [id, view] of views) {
        if (view.group === pipi.group.parent) parent = id;
      }
    }
    const body = pipi?.group.getObjectByName("body");
    return {
      mode: pipiMode,
      season: pipiSeason,
      parent,
      visible: Boolean(pipi?.group.visible),
      color: body?.material?.color ? `#${body.material.color.getHexString()}` : "",
      y: pipi ? Number(pipi.group.position.y.toFixed(2)) : 0,
    };
  }

  function flyPipi() {
    if (!pipi) return false;
    if (pipiSeason === "summer") {
      if (pipiMode === "fly" || pipiMode === "flash") return false;
      return parkWood();
    }
    if (pipiMode === "fly" || pipiMode === "flash") return false;
    const lane = northLane();
    if (!lane?.points?.length) return false;
    if (pipiMode === "perch") {
      scene.attach(pipi.group);
      if (perchLamp) perchLamp.visible = false;
    }
    pipi.group.visible = true;
    pipi.labelEl.textContent = t("eggPipiName");
    restPipiBody();
    if (reduced) {
      pipiMode = "flash";
      pipiFlash = 1.6;
      poseSpoonbill(pipi.group, lane.points, 0.5);
      holdRender = Math.max(holdRender, 1.6);
      return true;
    }
    pipiMode = "fly";
    pipiU = 0.28;
    pipiWingT = 0;
    pipi.group.scale.setScalar(1.8);
    poseSpoonbill(pipi.group, lane.points, pipiU);
    pipiCam = {
      theta: cam.theta,
      phi: cam.phi,
      radius: cam.radius,
      target: cam.target.clone(),
      zoomed,
      bird,
      cancelled: false,
    };
    noteInput();
    bird = false;
    zoomed = true;
    stopCoast();
    environment.setCloudHold(0.25);
    beginFlight({
      theta: cam.theta,
      phi: 0.95,
      radius: 7,
      target: pipi.group.position.clone(),
    }, { duration: 900, distance: 0, arc: false });
    flight.pipiOut = true;
    holdRender = Math.max(holdRender, 1);
    return true;
  }

  function finishPipiFly() {
    if (!pipi) return;
    pipiMode = "hide";
    pipi.group.visible = false;
    restPipiBody();
    environment.setCloudHold(null);
    const back = pipiCam;
    pipiCam = null;
    if (!back || back.cancelled || reduced) return;
    noteInput();
    beginFlight({
      theta: back.theta,
      phi: back.phi,
      radius: back.radius,
      target: back.target,
    }, { duration: 900, distance: 0, arc: false });
    flight.pipiBack = back;
  }

  function stepPipi(step) {
    if (!pipi) return;
    if (pipiMode === "flash") {
      pipiFlash = Math.max(0, pipiFlash - step);
      if (pipiFlash <= 0) {
        pipiMode = "hide";
        pipi.group.visible = false;
      }
      holdRender = Math.max(holdRender, 0.3);
      return;
    }
    if (pipiMode !== "fly") return;
    const lane = northLane();
    if (!lane) {
      finishPipiFly();
      return;
    }
    pipiU = Math.min(0.7, pipiU + step * 0.11);
    poseSpoonbill(pipi.group, lane.points, pipiU);
    pipiWingT += step;
    const flap = Math.sin(pipiWingT * 8) * 0.5;
    pipi.wingL.rotation.z = -flap;
    pipi.wingR.rotation.z = flap;
    followPipi();
    holdRender = Math.max(holdRender, 0.3);
    if (pipiU >= 0.7) finishPipiFly();
  }

  function syncPipi(mins, islandId) {
    if (!pipi || pipiMode === "fly" || pipiMode === "flash") return false;
    const hour = clockHour(mins);
    const wantNight = islandId === "watch" && (hour >= 22 || hour < 5);
    if (wantNight) {
      if (pipiMode === "perch") return false;
      restorePipiMats();
      const view = views.get("watch");
      if (!view) return false;
      view.group.attach(pipi.group);
      restPipiBody();
      pipi.group.position.set(0.16, 1.28, 0.55);
      pipi.group.rotation.set(0, 0, 0);
      pipi.group.visible = true;
      pipi.labelEl.textContent = t("eggPipiName");
      if (perchLamp) perchLamp.visible = true;
      pipiMode = "perch";
      holdRender = Math.max(holdRender, 0.6);
      return true;
    }
    if (pipiSeason === "summer") {
      if (pipiMode === "wood") return false;
      parkWood();
      return false;
    }
    if (pipiMode === "perch" || pipiMode === "wood") {
      restorePipiMats();
      pipiMode = "hide";
      scene.attach(pipi.group);
      pipi.group.visible = false;
      if (perchLamp) perchLamp.visible = false;
    }
    return false;
  }

  function tipSaucer(instant) {
    if (!saucer || saucer.tipped) return false;
    saucer.tipped = true;
    if (instant || reduced) {
      saucer.root.rotation.z = 0.9;
      saucer.water.visible = false;
      saucer.pour = false;
      return true;
    }
    saucer.pour = true;
    holdRender = Math.max(holdRender, 0.8);
    return true;
  }

  function restoreSaucer() {
    if (!saucer) return;
    saucer.tipped = false;
    saucer.pour = false;
    saucer.root.rotation.z = 0;
    saucer.water.visible = true;
  }

  function noteSaucerFrame(step) {
    if (!saucer?.ripple) return;
    if (!reduced && !saucer.rippled) {
      saucer.root.getWorldPosition(_saucerAt);
      _saucerAt.project(camera);
      const onScreen = _saucerAt.z < 1 && Math.abs(_saucerAt.x) < 1 && Math.abs(_saucerAt.y) < 1;
      if (onScreen) {
        saucer.rippled = true;
        saucer.rippleT = 0;
        saucer.ripple.visible = true;
        holdRender = Math.max(holdRender, 0.7);
      }
    }
    if (!saucer.ripple.visible) return;
    saucer.rippleT += step;
    const k = Math.min(1, saucer.rippleT / 0.6);
    saucer.ripple.scale.setScalar(1 + k * 2.2);
    saucer.ripple.material.opacity = 0.65 * (1 - k);
    if (k >= 1) saucer.ripple.visible = false;
    else holdRender = Math.max(holdRender, 0.15);
  }

  function stepSaucer(step) {
    if (!saucer?.pour) return;
    const target = 0.9;
    saucer.root.rotation.z += (target - saucer.root.rotation.z) * Math.min(1, step * 6);
    if (saucer.root.rotation.z > 0.55) saucer.water.visible = false;
    holdRender = Math.max(holdRender, 0.3);
    if (Math.abs(target - saucer.root.rotation.z) < 0.02) {
      saucer.root.rotation.z = target;
      saucer.pour = false;
      saucer.water.visible = false;
    }
  }

  placeImportLanes();
  installEggs();
  if (!reduced) {
    for (const view of views.values()) {
      for (const rec of view.treeRecs) rec.scaleMul = 0;
    }
  }
  {
    const pause = pauseSlice();
    if (pause) await pause;
  }
  kit.setContacts(noShadow);
  kit.build(scene);
  scene.traverse((obj) => {
    if (obj.isLight && noShadow) obj.castShadow = false;
  });
  scene.traverse((obj) => {
    const mat = obj.material;
    if (mat && mat.isMeshStandardMaterial && !obj.userData.smooth) {
      mat.flatShading = true;
      mat.needsUpdate = true;
    }
  });
  {
    const pause = pauseSlice();
    if (pause) await pause;
  }
  refresh();
  applyClock();
  paintedMinutes = minutes;
  resize();
  if (!reduced) {
    cam.theta = 0.18 + 0.7;
    cam.phi = 0.62;
    cam.radius = overviewRadius + 14;
    goal.theta = cam.theta;
    goal.radius = cam.radius;
    userPhi = cam.phi;
  }
  placeCamera();
  presentFrame();
  function houseHeight(recipeId) {
    const geos = {
      box,
      cyl: unitCyl,
      cone: unitCone,
      roof: roofGeo,
      sphere: unitSphere,
      torus: unitTorus,
      rbox: box,
    };
    const group = new THREE.Group();
    for (const part of buildingParts(recipeId, P.pureWhite)) {
      const geo = geos[part.kind];
      if (!geo) continue;
      const mesh = new THREE.Mesh(geo);
      mesh.position.set(part.x, part.y, part.z);
      mesh.scale.set(part.sx, part.sy, part.sz);
      if (part.rot) mesh.rotation.set(part.rot.x || 0, part.rot.y || 0, part.rot.z || 0);
      group.add(mesh);
    }
    return new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3()).y;
  }

  function visibleBounds(root) {
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    const instance = new THREE.Matrix4();
    root.updateWorldMatrix(true, true);
    root.traverse((obj) => {
      if (!obj.isMesh || obj.visible === false) return;
      const pos = obj.geometry?.getAttribute("position");
      if (!pos) return;
      if (obj.isInstancedMesh) {
        for (let n = 0; n < obj.count; n += 1) {
          obj.getMatrixAt(n, instance);
          instance.premultiply(obj.matrixWorld);
          for (let i = 0; i < pos.count; i += 1) {
            v.fromBufferAttribute(pos, i).applyMatrix4(instance);
            box.expandByPoint(v);
          }
        }
      } else {
        for (let i = 0; i < pos.count; i += 1) {
          v.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
          box.expandByPoint(v);
        }
      }
    });
    return box;
  }

  function projectedRect(box) {
    const { W, H } = viewSize();
    const p = new THREE.Vector3();
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const x of [box.min.x, box.max.x]) {
      for (const y of [box.min.y, box.max.y]) {
        for (const z of [box.min.z, box.max.z]) {
          p.set(x, y, z).project(camera);
          const sx = (p.x * 0.5 + 0.5) * W;
          const sy = (-p.y * 0.5 + 0.5) * H;
          minX = Math.min(minX, sx);
          maxX = Math.max(maxX, sx);
          minY = Math.min(minY, sy);
          maxY = Math.max(maxY, sy);
        }
      }
    }
    return { w: maxX - minX, h: maxY - minY };
  }

  function meshScreen(mesh) {
    const { W, H } = viewSize();
    const pos = mesh.geometry?.getAttribute("position");
    if (!pos) return { w: 0, h: 0 };
    mesh.updateWorldMatrix(true, true);
    const v = new THREE.Vector3();
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < pos.count; i += 1) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).project(camera);
      const sx = (v.x * 0.5 + 0.5) * W;
      const sy = (-v.y * 0.5 + 0.5) * H;
      minX = Math.min(minX, sx);
      maxX = Math.max(maxX, sx);
      minY = Math.min(minY, sy);
      maxY = Math.max(maxY, sy);
    }
    return { w: maxX - minX, h: maxY - minY };
  }

  if (import.meta.env.DEV) {
    window.__island = Object.assign(window.__island ?? {}, {
      stats: () => {
        const decor = decorReport();
        const shapes = {};
        for (const [id, view] of views) shapes[id] = view.buildings.map((building) => building.recipe);
        const hour = minutes / 60;
        const look = lookAtHour(hour);
        const horiz = Math.hypot(sun.position.x, sun.position.z);
        return {
          draws: renderer.info.render.calls,
          drawCalls: renderer.info.render.calls,
          instances: kit.instanceCount(),
          triangles: renderer.info.render.triangles,
          meshes: kit.meshCount(),
          decorByIsland: decor.decorByIsland,
          decor,
          shapes,
          environment: environment.info(),
          hour,
          night: look.night,
          exposure: renderer.toneMappingExposure,
          hemiI: hemi.intensity,
          sun: [sun.position.x, sun.position.y, sun.position.z],
          shadowRatio: horiz / Math.max(0.001, sun.position.y),
          looks: LOOKS.length,
          flows: flowViews.filter((route) => route.line.visible === true).length,
          cargo: cargoOn,
          names: namesOn,
          flowDash: flowViews[0]?.mat.uniforms.dashOffset.value ?? 0,
          flowCount: flowViews[0]?.geo.instanceCount ?? -1,
          flowOpacity: flowViews[0]?.mat.opacity ?? -1,
          flowWidth: flowViews[0]?.mat.linewidth ?? -1,
          flowRes: flowViews[0]?.mat.resolution.toArray() ?? [],
          flowPeak: flowViews.reduce((peak, route) => Math.max(peak, route.curve.getPoint(0.5).y), 0),
          flowRows: flowViews.map((route) => {
            const size = viewSize();
            const p = new THREE.Vector3();
            const marks = [];
            for (let i = 2; i <= 8; i += 1) {
              route.curve.getPoint(i / 10, p);
              p.project(camera);
              marks.push([
                Math.round((p.x * 0.5 + 0.5) * size.W),
                Math.round((-p.y * 0.5 + 0.5) * size.H),
              ]);
            }
            return {
              id: route.flow.id,
              opacity: Math.round(route.mat.opacity * 1000) / 1000,
              width: route.mat.linewidth,
              n: route.geo.instanceCount,
              phase: route.phase,
              marks,
            };
          }),
          imports: importLanes.map((lane) => ({
            id: lane.id,
            dir: lane.dir,
            cases: lane.cases,
            width: lane.mat.linewidth,
            craft: Boolean(lane.craft),
            points: lane.points.map((p) => [Number(p.x.toFixed(2)), Number(p.z.toFixed(2))]),
          })),
          lit: [...views.values()].filter((view) => view.lit).map((view) => view.island.id),
          walkers: people.counts().walkers,
          ambient: people.counts().ambient,
          peopleDraws: people.counts().draws,
          peopleBounds: people.bounds(),
          hover: hoverId,
          cam: {
            radius: cam.radius,
            flight: Boolean(flight),
            introMs: introAt ? performance.now() - introAt : -1,
          },
          threatSpans: threats.map((threat) => {
            const box = visibleBounds(threat.mesh);
            const size = box.getSize(new THREE.Vector3());
            const screen = projectedRect(box);
            const rot = threat.mesh.rotation.clone();
            threat.mesh.rotation.set(0, 0, 0);
            const local = visibleBounds(threat.mesh).getSize(new THREE.Vector3());
            threat.mesh.rotation.copy(rot);
            threat.mesh.updateWorldMatrix(true, true);
            return {
              id: threat.islandId,
              scale: threat.mesh.scale.x,
              x: size.x,
              y: size.y,
              z: size.z,
              edge: Math.max(size.x, size.y, size.z),
              localEdge: Math.max(local.x, local.y, local.z),
              screenW: screen.w,
              screenH: screen.h,
            };
          }),
          islandHex: [...views.values()].map((view) => {
            const screen = meshScreen(view.coast);
            return { id: view.island.id, w: screen.w, h: screen.h };
          }),
        };
      },
      personProbe: (index) => {
        const at = people.spot(index);
        const card = people.info(index);
        if (!at || !card) return null;
        _proj.set(at.x, at.y + 0.35, at.z).project(camera);
        const size = viewSize();
        return {
          x: (_proj.x * 0.5 + 0.5) * size.W,
          y: (-_proj.y * 0.5 + 0.5) * size.H,
          progress: card.progress,
          roleKey: card.roleKey,
          flowId: card.flowId,
          yaw: at.yaw,
        };
      },
      threatProbe: (index) => {
        const threat = threats[index];
        if (!threat) return null;
        const box = new THREE.Box3().setFromObject(threat.mesh);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const { W, H } = viewSize();
        const px = (v) => {
          const p = v.clone().project(camera);
          return { x: (p.x * 0.5 + 0.5) * W, y: (-p.y * 0.5 + 0.5) * H };
        };
        const c = px(center);
        const reach = px(center.clone().add(new THREE.Vector3(size.x, size.y, size.z)));
        const island = views.get(threat.islandId).base;
        const left = px(new THREE.Vector3(island.x - MESH_R, 0.4, island.z));
        const right = px(new THREE.Vector3(island.x + MESH_R, 0.4, island.z));
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const x of [box.min.x, box.max.x]) {
          for (const y of [box.min.y, box.max.y]) {
            for (const z of [box.min.z, box.max.z]) {
              const p = px(new THREE.Vector3(x, y, z));
              minX = Math.min(minX, p.x);
              maxX = Math.max(maxX, p.x);
              minY = Math.min(minY, p.y);
              maxY = Math.max(maxY, p.y);
            }
          }
        }
        return {
          islandId: threat.islandId,
          tool: threat.tool,
          x: c.x,
          y: c.y,
          world: Math.max(size.x, size.y, size.z),
          worldH: size.y,
          screen: Math.hypot(reach.x - c.x, reach.y - c.y),
          screenW: maxX - minX,
          screenH: maxY - minY,
          islandScreen: Math.hypot(right.x - left.x, right.y - left.y),
          glow: threat.mats.some((mat) => mat.emissive && mat.emissiveIntensity > 0 && (mat.emissive.r + mat.emissive.g + mat.emissive.b) > 0),
        };
      },
      gameProbe: () => ({
        cursor: canvas.style.cursor,
        tip: tipEl.textContent,
        tipOn: tipObj.visible,
        spark: sparkLife,
        shake: shakeLeft,
        radius: cam.radius,
        rows: threats.map((threat) => ({
          id: threat.islandId,
          hot: threat.hot,
          scale: threat.mesh.scale.x,
          scaleY: threat.mesh.scale.y,
          crew: crews.find((crew) => crew.threat === threat)?.phase || "",
          taps: threat.taps,
          y: threat.mesh.position.y,
          gone: threat.gone,
          away: threat.away,
          sinking: threat.sinking,
          u: threat.u,
          opacity: threat.mats[0]?.opacity ?? 1,
        })),
      }),
      camProbe: () => ({
        theta: cam.theta,
        phi: cam.phi,
        radius: cam.radius,
        tx: cam.target.x,
        ty: cam.target.y,
        tz: cam.target.z,
        flight: Boolean(flight),
        flightMs: flight ? Math.round(flight.dur) : 0,
        intro: Boolean(flight?.intro),
        celebrate: Boolean(flight?.celebrate),
        coast: coasting,
        vel: Math.hypot(orbitVel.theta, orbitVel.phi),
        introMs: introAt ? performance.now() - introAt : -1,
        zoomed,
        idle: (performance.now() - lastInput) / 1000,
      }),
      lifeProbe: () => ({ ...life.probe(), clouds: environment.cloudSample() }),
      islandProbe: (id) => {
        const view = views.get(id);
        if (!view) return null;
        const { W, H } = viewSize();
        const projected = view.base.clone().project(camera);
        return {
          id,
          x: (projected.x * 0.5 + 0.5) * W,
          y: (-projected.y * 0.5 + 0.5) * H,
          lift: view.group.position.y,
          scale: view.group.scale.x,
          pinHold: view.pinEl.classList.contains("hold"),
          pop: view.pinEl.querySelector("b")?.classList.contains("pop") || false,
          fade: view.fade,
          awake: Boolean(view.awake),
          asleep: view.landMat.userData.asleep ? view.landMat.userData.asleep.value : 0,
          land: view.landMat.color.getHexString(),
          bx: view.base.x,
          bz: view.base.z,
          scales: view.buildings.map((building) => Math.round(building.group.scale.x * 1000) / 1000),
          tree: view.treeRecs[0]?.scaleMul ?? 1,
          introIndex: view.introIndex,
          ring: view.ring.visible,
          ringOpacity: view.ring.material.opacity,
          top: view.landMat.color.getHexString(),
          springY: view.springY,
          springV: view.springV,
          pulse: view.pulseT,
          pulseScale: view.pulseRing ? view.pulseRing.scale.x : 0,
          bits: isleLife,
          buildings: view.buildings.map((building) => {
            const at = new THREE.Vector3();
            building.group.getWorldPosition(at);
            const p = at.project(camera);
            return {
              id: building.item.id,
              name: building.item.name,
              scale: building.group.scale.x,
              x: (p.x * 0.5 + 0.5) * W,
              y: (-p.y * 0.5 + 0.5) * H,
            };
          }),
        };
      },
      postInfo() {
        const info = post
          ? post.info()
          : { tier, kinds: [], passes: 0, bloom: null, outline: null, vignette: null, focus: null, samples: 0 };
        return {
          ...info,
          tone: toneName,
          toneScale,
          draw: Boolean(post) && drawPost,
          rung: gfxState.rung,
          shadow: gfxState.shadow,
          pending: gfxState.pending,
          ok: gfxState.ok,
          stepped: gfxState.stepped,
          exposure: renderer.toneMappingExposure,
          environmentIntensity: scene.environmentIntensity,
          pixelRatio: renderer.getPixelRatio(),
        };
      },
      setPostDraw(on) { drawPost = Boolean(on); },
      setVignette(on) { if (post) post.setVignette(on); },
      setTilt(on) { if (post) post.setTilt(on); },
      holdFrame() { frozen = true; holdRender = 2; },
      thaw() { frozen = false; holdRender = 0.4; },
      threatAt(index) {
        const threat = threats[index];
        if (!threat || threat.gone || !threat.mesh.visible) return null;
        const rect = canvas.getBoundingClientRect();
        threat.mesh.getWorldPosition(_proj);
        _proj.project(camera);
        return {
          index,
          islandId: threat.islandId,
          taps: threat.taps,
          x: rect.left + (_proj.x * 0.5 + 0.5) * rect.width,
          y: rect.top + (-_proj.y * 0.5 + 0.5) * rect.height,
          behind: _proj.z < -1 || _proj.z > 1,
        };
      },
      cloudScreen() {
        const rect = canvas.getBoundingClientRect();
        return environment.cloudSample().map((cloud) => {
          _proj.set(cloud.x, cloud.y, cloud.z).project(camera);
          return {
            x: rect.left + (_proj.x * 0.5 + 0.5) * rect.width,
            y: rect.top + (-_proj.y * 0.5 + 0.5) * rect.height,
            behind: _proj.z < -1 || _proj.z > 1,
          };
        });
      },
      outlineProbe(id) {
        const view = views.get(id);
        if (!view) return null;
        const meshes = outlineMeshes(view);
        const picked = new Set(meshes);
        return {
          count: meshes.length,
          hasGlow: picked.has(view.glow),
          hasRing: picked.has(view.ring),
          hasShade: picked.has(view.shade),
          hasSkirt: picked.has(view.skirt),
          hasCoast: picked.has(view.coast),
          hasTop: picked.has(view.top),
          coast: meshScreen(view.coast),
          glow: meshScreen(view.glow),
        };
      },
      setTone(name) {
        const aces = name === "aces";
        toneName = aces ? "aces" : "neutral";
        toneScale = aces ? 1 : 0.9;
        renderer.toneMapping = aces ? THREE.ACESFilmicToneMapping : THREE.NeutralToneMapping;
        applyClock();
      },
      focus(id) { focusIslands(id ? [id] : []); },
      gradeSpots(id) {
        const view = views.get(id);
        if (!view) return null;
        const { W, H } = viewSize();
        const project = (x, y, z) => {
          _proj.set(x, y, z).project(camera);
          return {
            x: (_proj.x * 0.5 + 0.5) * W,
            y: (-_proj.y * 0.5 + 0.5) * H,
            behind: _proj.z > 1,
          };
        };
        const at = new THREE.Vector3();
        view.buildings[0].group.getWorldPosition(at);
        return {
          land: project(view.base.x + 1.05, 0.48, view.base.z - 0.15),
          wall: project(at.x, at.y + 0.35, at.z),
          base: project(view.base.x, view.base.y, view.base.z),
        };
      },
    });
  }

  if (usePost) {
    import("./post.js")
      .then((mod) => mod.mountPost({ renderer, scene, camera, tier, deviceClass }))
      .then((api) => {
        post = api;
        resize();
        applyClock();
      })
      .catch(() => {
        post = null;
        drawPost = false;
      });
  }

  function clearRibbon() {
    if (!ribbon) return;
    ribbon.mesh.removeFromParent();
    ribbon.mesh.geometry.dispose();
    ribbon.mesh.material.dispose();
    ribbon = null;
  }

  function armRibbons(list) {
    clearRibbon();
    if (!list?.length) return;
    const count = list.length * 24;
    const geo = new THREE.PlaneGeometry(0.06, 0.22);
    const mat = new THREE.MeshBasicMaterial({
      color: P.pureWhite,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.frustumCulled = false;
    mesh.raycast = () => {};
    mesh.count = count;
    ribbonDummy.position.set(0, -20, 0);
    ribbonDummy.scale.setScalar(0);
    ribbonDummy.updateMatrix();
    const plan = list.map((island, index) => {
      const view = views.get(island.id);
      const at = view ? view.base : new THREE.Vector3();
      const color = new THREE.Color(island.accent);
      for (let i = 0; i < 24; i++) mesh.setColorAt(index * 24 + i, color);
      mesh.setMatrixAt(index * 24, ribbonDummy.matrix);
      return { delay: index * 0.08, x: at.x, y: 0.55, z: at.z };
    });
    for (let i = 0; i < count; i++) mesh.setMatrixAt(i, ribbonDummy.matrix);
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    scene.add(mesh);
    ribbon = { mesh, t0: performance.now(), plan };
  }

  function stepRibbons() {
    if (!ribbon) return;
    const t = (performance.now() - ribbon.t0) / 1000;
    const { mesh, plan } = ribbon;
    let alive = 0;
    for (let n = 0; n < plan.length; n++) {
      const row = plan[n];
      for (let i = 0; i < 24; i++) {
        const age = t - row.delay - i * 0.012;
        const idx = n * 24 + i;
        if (age <= 0 || age > 1.6) {
          ribbonDummy.position.set(0, -20, 0);
          ribbonDummy.scale.setScalar(0);
        } else {
          alive += 1;
          const ang = (i / 24) * Math.PI * 2 + n * 0.4;
          const rad = 0.12 + age * (0.5 + (i % 4) * 0.06);
          const y = row.y + age * 1.35 - age * age * 0.42;
          ribbonDummy.position.set(row.x + Math.cos(ang) * rad, y, row.z + Math.sin(ang) * rad);
          ribbonDummy.rotation.set(0.2, ang, age * 3);
          const s = Math.max(0.05, 1 - age / 1.6);
          ribbonDummy.scale.set(0.85, s, 0.85);
        }
        ribbonDummy.updateMatrix();
        mesh.setMatrixAt(idx, ribbonDummy.matrix);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (alive === 0 && t > plan.length * 0.08 + 1.7) clearRibbon();
  }

  function revealRoute(route) {
    selected = new Set([route.flow.a, route.flow.b]);
    personFocus = -1;
    spotlight = null;
    focusHalf = null;
    stopCoast();
    refresh();
  }

  function stepRide() {
    if (!ride?.route?.curve) {
      ride = null;
      return;
    }
    const curve = ride.route.curve;
    const raw = (performance.now() - ride.t0) / 4200;
    const u = raw >= 1 ? 1 : raw < 0 ? 0 : raw;
    curve.getPoint(u, _rideAt);
    const ax = _rideAt.x;
    const ay = _rideAt.y;
    const az = _rideAt.z;
    const sample = u < 0.98 ? Math.min(1, u + 0.04) : Math.max(0, u - 0.04);
    curve.getPoint(sample, _rideAhead);
    if (u < 0.98) _rideDir.set(_rideAhead.x - ax, 0, _rideAhead.z - az);
    else _rideDir.set(ax - _rideAhead.x, 0, az - _rideAhead.z);
    if (_rideDir.lengthSq() < 1e-8) _rideDir.set(0, 0, -1);
    // Travel north (0, -1): atan2(0, 1) = 0, so the camera sits on +z.
    const theta = Math.atan2(-_rideDir.x, -_rideDir.z);
    const phi = 0.85;
    const radius = 9;
    cam.theta = theta;
    cam.phi = phi;
    cam.radius = radius;
    cam.target.set(ax, ay, az);
    goal.theta = theta;
    goal.radius = radius;
    userPhi = phi;
    goalTarget.set(ax, ay, az);
    holdRender = Math.max(holdRender, 0.35);
    if (u >= 1) {
      const carried = ride.route.flow?.carried || "";
      ride = null;
      rideCb(carried);
    }
  }

  function rideFlow(id) {
    if (flight?.celebrate || pipiMode === "fly" || pipiMode === "flash") return null;
    const route = flowViews.find((item) => item.flow.id === id);
    if (!route?.curve) return false;
    if (flight) {
      flight = null;
      goal.theta = cam.theta;
      goal.radius = cam.radius;
      userPhi = cam.phi;
      goalTarget.copy(cam.target);
    }
    revealRoute(route);
    if (reduced) {
      ride = null;
      holdRender = Math.max(holdRender, 0.45);
      rideCb(route.flow?.carried || "");
      return true;
    }
    noteInput();
    bird = false;
    zoomed = true;
    ride = { route, t0: performance.now() };
    holdRender = Math.max(holdRender, 4.2);
    stepRide();
    placeCamera();
    return true;
  }

  function startVoyage(ids) {
    voyage = null;
    if (reduced || !Array.isArray(ids) || !ids.length) return;
    voyage = { ids, i: 0, next: 0 };
    holdRender = Math.max(holdRender, 6);
  }

  function stepVoyage() {
    if (!voyage) return;
    const now = performance.now();
    if (voyage.next && now < voyage.next) return;
    const id = voyage.ids[voyage.i];
    voyage.i += 1;
    voyage.next = now + 380;
    if (id) pulse(id);
    if (voyage.i >= voyage.ids.length) voyage = null;
  }

  function celebrate(list, done) {
    ride = null;
    celebrateCb = typeof done === "function" ? done : null;
    if (reduced) {
      finishCelebrate();
      return;
    }
    mountCelebrateChick();
    noteInput();
    bird = false;
    selected.clear();
    personFocus = -1;
    people.setSelected(-1);
    focusHalf = null;
    zoomed = false;
    stopCoast();
    goalTarget.copy(overviewTarget);
    applyFit();
    beginFlight({
      theta: cam.theta + Math.PI * 2,
      phi: 1.02,
      radius: overviewRadius,
      target: overviewTarget.clone(),
    }, { duration: 6000, distance: 0, arc: false });
    flight.spin = true;
    flight.ease = "sine";
    flight.celebrate = true;
    armRibbons(list);
  }

  // Compiling every object here uploads the whole map before the first frame.
  // On a phone that spike can drop the WebGL context and abort startup. The
  // first tick compiles what it draws. Desktop still warms shaders up front.
  if (deviceClass === "desktop" && !narrowScreen()) {
    try {
      for (const child of scene.children) {
        renderer.compile(child, camera, scene);
        const pause = pauseSlice();
        if (pause) await pause;
      }
    } catch (error) {
      console.error(error);
    }
  }

  const liveGl = renderer.getContext();
  if (!liveGl || liveGl.isContextLost()) {
    contextLost = true;
    canvas.dataset.glLost = "1";
    setLabelsHidden(true);
  }
  lossReady = true;

  if (import.meta.env.DEV) {
    window.__island = Object.assign(window.__island ?? {}, {
      seasonFlag: seasonFlagState,
      pipiState,
      strikeKey(key) {
        const threat = threats.find((item) => item.key === key);
        if (!threat) return false;
        strike(threat, { clientX: 80, clientY: 80 });
        return true;
      },
      pickEgg(id) {
        pickCb({ kind: "egg", id, x: 120, y: 140 });
        return true;
      },
      chickState() {
        return { live: Boolean(chickMesh), sceneDraws: scenePassCalls, rung: gfxState.rung };
      },
      classCam() {
        return {
          flightCut,
          flight: Boolean(flight),
          theta: cam.theta,
          radius: cam.radius,
          target: [cam.target.x, cam.target.y, cam.target.z],
        };
      },
      measureChick() {
        if (!chickMesh) return { live: false, delta: 0 };
        const see = () => {
          renderScene(scene, camera);
          return renderer.info.render.calls;
        };
        placeChick();
        chickMesh.visible = true;
        const on = see();
        chickMesh.visible = false;
        const off = see();
        chickMesh.visible = true;
        return { live: true, on, off, delta: on - off };
      },
      playCelebrate() {
        celebrate([], () => {});
        return true;
      },
    });
  }

  return {
    tick,
    resize,
    onContextLoss(fn) {
      if (typeof fn !== "function") return () => {};
      lossListeners.add(fn);
      return () => lossListeners.delete(fn);
    },
    isLost() {
      const current = renderer.getContext();
      return contextLost || !current || Boolean(current.isContextLost?.());
    },
    diagnostics() {
      const current = renderer.getContext();
      const lost = contextLost || !current || Boolean(current.isContextLost?.());
      let attrs = null;
      let gpu = "unknown";
      let caps = "n/a";
      if (current && !lost) {
        try {
          attrs = current.getContextAttributes();
        } catch {
          attrs = null;
        }
        try {
          const ext = current.getExtension("WEBGL_debug_renderer_info");
          const rendererName = ext ? current.getParameter(ext.UNMASKED_RENDERER_WEBGL) : current.getParameter(current.RENDERER);
          const vendorName = ext ? current.getParameter(ext.UNMASKED_VENDOR_WEBGL) : current.getParameter(current.VENDOR);
          gpu = [rendererName, vendorName].filter(Boolean).join(" / ") || "unknown";
        } catch {
          gpu = "unknown";
        }
        try {
          const names = [
            ["MAX_SAMPLES", current.getParameter(current.MAX_SAMPLES)],
            ["MAX_TEXTURE_SIZE", current.getParameter(current.MAX_TEXTURE_SIZE)],
            ["MAX_RENDERBUFFER_SIZE", current.getParameter(current.MAX_RENDERBUFFER_SIZE)],
            ["EXT_color_buffer_half_float", Boolean(current.getExtension("EXT_color_buffer_half_float"))],
            ["EXT_color_buffer_float", Boolean(current.getExtension("EXT_color_buffer_float"))],
            ["OES_texture_float_linear", Boolean(current.getExtension("OES_texture_float_linear"))],
            ["KHR_parallel_shader_compile", Boolean(current.getExtension("KHR_parallel_shader_compile"))],
          ];
          caps = names.map(([name, value]) => `${name}=${value}`).join(" ");
        } catch {
          caps = "n/a";
        }
      }
      const programs = renderer.info.programs ?? [];
      const byKey = programs.filter((item) => typeof item.cacheKey === "string" && item.cacheKey.includes("shadowMapEnabled")).length;
      const bySource = programs.filter((item) => shadowShaders.has(item.vertexShader) || shadowShaders.has(item.fragmentShader)).length;
      let posted = { tier, kinds: [], samples: 0, half: false, deviceClass, depthTexture: false };
      if (post) {
        try {
          posted = post.info();
        } catch {
          posted = { tier, kinds: [], samples: 0, half: false, deviceClass, depthTexture: false };
        }
      }
      const attrText = attrs
        ? `antialias:${attrs.antialias} alpha:${attrs.alpha} powerPreference:${attrs.powerPreference || "default"}`
        : "n/a";
      return {
        build: typeof __BUILD_ID__ === "string" ? __BUILD_ID__ : "dev",
        builtAt: typeof __BUILD_AT__ === "string" ? __BUILD_AT__ : "",
        ua: navigator.userAgent || "unknown",
        gpu,
        fragileGpu: powervr,
        webgl: `webgl2, attrs = ${attrText}`,
        dpr: window.devicePixelRatio || 1,
        pixelRatio: renderer.getPixelRatio(),
        css: `${canvas.clientWidth || 0}×${canvas.clientHeight || 0}`,
        buffer: current ? `${current.drawingBufferWidth || 0}×${current.drawingBufferHeight || 0}` : "0×0",
        caps,
        tier: `tier=${posted.tier || tier} device=${posted.deviceClass || deviceClass} kinds=${(posted.kinds || []).join(",") || "none"} samples=${posted.samples ?? 0} half=${posted.half ?? false} depth=${posted.depthTexture ? "true" : "false"} draw=${Boolean(post) && drawPost}`,
        shadow: `${renderer.shadowMap.enabled ? "true" : "false"} cast=${sun.castShadow ? "true" : "false"} map=${sun.shadow.mapSize.x}`,
        programs: programs.length,
        shadowPrograms: byKey || bySource,
        draws: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        lost,
        events: (window.__glEvents || []).slice(),
        quality: qualityText(kit.contactInfo().count, kit.contactInfo().visible),
      };
    },
    setSafeRect,
    setMinutes(value) { minutes = value; },
    relabel() {
      for (const view of views.values()) {
        const island = view.island;
        const nameEl = view.pinEl.querySelector("em");
        if (nameEl) nameEl.textContent = island.pin;
        const badge = view.pinEl.querySelector("button");
        if (badge) badge.setAttribute("aria-label", island.nick);
        view.hay = [island.name, island.nick, island.pin, island.blurb, island.blurbKid, island.source, ...island.items.flatMap((item) => [item.name, item.detail, item.kid, ...(item.keywords ?? [])])].join(" ");
        for (const item of island.items) item._hay = [item.name, item.detail, item.kid, ...(item.keywords ?? [])].join(" ");
      }
      for (const route of flowViews) {
        const flow = route.flow;
        flow._hay = [flow.title, flow.kidTitle, flow.text, flow.kid, flow.carried, flow._alias, views.get(flow.a).island.name, views.get(flow.b).island.name, views.get(flow.a).island.nick, views.get(flow.b).island.nick].join(" ");
      }
      for (const mark of crewMarks) mark.el.textContent = t(mark.key);
      for (const mark of plateMarks) {
        const threat = mark.threat;
        const key = threat?.plateMode === "do" ? (TOOL_KEY[threat.tool] || mark.key) : threat?.plateMode === "hint" ? "" : mark.key;
        if (key) mark.el.textContent = t(key);
        if (threat?.plateMode !== "hint") mark.el.setAttribute("aria-label", t(mark.key));
      }
      if (pipi?.labelEl) pipi.labelEl.textContent = t("eggPipiName");
      for (const egg of forestEggs) egg.labelEl.textContent = t(egg.nameKey);
      people.relabel();
      placeTip();
      refresh();
    },
    revealForest,
    setPhase(value) { phase = value; refresh(); },
    setPillars(value) { pillarSet = value; refresh(); },
    setQuery(value) { query = norm(value); refresh(); },
    focusIslands,
    setSpotlight(ids) {
      spotlight = ids && ids.length ? new Set(ids) : null;
      refresh();
    },
    focusPerson,
    clearPersonFocus() {
      personFocus = -1;
      people.setSelected(-1);
    },
    personInfo: (index) => people.info(index),
    threatInfo(index) {
      const threat = threats[index];
      if (!threat || threat.gone) return null;
      const rect = canvas.getBoundingClientRect();
      const at = threat.mesh.getWorldPosition(_proj);
      at.project(camera);
      return {
        index,
        islandId: threat.islandId,
        tool: threat.tool,
        key: threat.key,
        x: rect.left + (at.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-at.y * 0.5 + 0.5) * rect.height,
      };
    },
    personPortrait: (index) => people.portrait(index),
    markFlow(id) { if (id) markCb(id); },
    onMarkFlow(fn) { markCb = fn; },
    overview() { focusIslands([]); },
    playIntro,
    setShowAllFlows(value) { showAllFlows = value; refresh(); },
    setFreeze(value) { frozen = value; },
    setOrbitHold(value) {
      orbitHold = Boolean(value);
      if (orbitHold) noteInput();
    },
    setFlightCut(value) { flightCut = Boolean(value); },
    setBird(value) {
      noteInput();
      bird = value;
      if (value) {
        frameWide();
        return;
      }
      if (selected.size) focusIslands([...selected]);
      else frameWide();
    },
    isBird() { return bird; },
    setNames(value) { namesOn = value; refresh(); },
    setCargo(value) { cargoOn = Boolean(value); },
    setHotItem(id) { hotItem = id; },
    onPick(fn) { pickCb = fn; },
    onArrive(fn) { arriveCb = fn; },
    onRide(fn) { rideCb = typeof fn === "function" ? fn : () => {}; },
    onDuty(fn) { dutyCb = typeof fn === "function" ? fn : () => {}; },
    wakeState() {
      return { live: liveWakes.map((job) => job.name), queued: wakeQueue.length };
    },
    onStrike(fn) { strikeCb = fn; },
    onRepel(fn) { repelCb = fn; },
    onShift(fn) { shiftCb = typeof fn === "function" ? fn : () => {}; },
    startShift,
    endShift,
    setShiftTool,
    cycleShift,
    useShift,
    isShift: () => Boolean(shiftState),
    flyPipi,
    syncPipi,
    applySeason,
    setPipiSeason,
    tipSaucer,
    restoreSaucer,
    rideFlow,
    startVoyage,
    celebrate,
    getTheta() { return cam.theta; },
    debugState() {
      const hour = minutes / 60;
      const look = lookAtHour(hour);
      const horiz = Math.hypot(sun.position.x, sun.position.z);
      return {
        flows: flowViews.filter((route) => route.line.visible === true).length,
        lit: [...views.values()].filter((view) => view.lit).map((view) => view.island.id),
        draws: renderer.info.render.calls,
        sceneDraws: scenePassCalls,
        chick: Boolean(chickMesh),
        instances: kit.instanceCount(),
        hour,
        night: look.night,
        exposure: renderer.toneMappingExposure,
        hemiI: hemi.intensity,
        sun: [sun.position.x, sun.position.y, sun.position.z],
        shadowRatio: horiz / Math.max(0.001, sun.position.y),
        looks: LOOKS.length,
        cargo: cargoOn,
        names: namesOn,
      };
    },
    selfTest() {
      const errors = [];
      errors.push(...seasonSelfTest());
      errors.push(...dexSelfTest());
      for (const [id, islandId] of [["lantern", "hepa"], ["stripe", "amr"]]) {
        const view = views.get(islandId);
        const mark = view?.group.getObjectByName(id);
        if (!mark || mark.parent !== view.group) {
          errors.push(`${id} is not on ${islandId}`);
          continue;
        }
        if (forestEggs.some((egg) => egg.id === id)) errors.push(`${id} is listed as a forest egg`);
        const radial = Math.hypot(mark.position.x, mark.position.z);
        if (radial < MESH_R * 0.75 || radial > MESH_R * 1.08) errors.push(`${id} radial ${radial.toFixed(2)}`);
        const hit = mark.children.find((child) => child.userData?.id === id);
        if (!hit || hit.position.lengthSq() > 1e-6) errors.push(`${id} hit left the body`);
        mark.traverse((child) => {
          const glow = child.material?.emissive;
          if (glow && child.material.emissiveIntensity > 0 && glow.r + glow.g + glow.b > 0) errors.push(`${id} glows`);
        });
      }
      if (ROSTER.length !== 9) errors.push(`shift roster ${ROSTER.length}`);
      for (const row of ROSTER) {
        if (!row.accept?.length) errors.push(`shift accept ${row.key}`);
      }
      for (const threat of threats) {
        const row = rowByKey(threat.key);
        if (!row) errors.push(`shift roster missed ${threat.key}`);
        else if (!threat.accept?.length || threat.accept.join(",") !== row.accept.join(",")) errors.push(`shift ${threat.key} accept`);
      }
      const shiftFlu = threats.find((threat) => threat.key === "flu");
      if (!shiftFlu?.accept?.includes("shield") || !shiftFlu?.accept?.includes("wash")) errors.push("shift flu tools");
      if (!shiftMarks.some((mark) => mark.id === "lantern") || !shiftMarks.some((mark) => mark.id === "stripe")) {
        errors.push("shift marks");
      }
      const pipiHit = eggHits.find((hit) => hit.userData?.id === "pipi");
      if (!pipiHit || pipiHit.parent !== pipi?.group) errors.push("pipi pick left the bird");
      let flagMeshes = 0;
      scene.traverse((obj) => { if (obj.name === "kit-flag") flagMeshes += 1; });
      if (flagMeshes !== 1) errors.push(`flag meshes ${flagMeshes}`);
      let seasonFlags = 0;
      for (const view of views.values()) if (view.group.userData.seasonFlag) seasonFlags += 1;
      if (seasonFlags !== 14) errors.push(`season flags ${seasonFlags}`);
      const strictFlows = flowViews.filter((route) => route.line.visible === true).length;
      let drawnLines = 0;
      for (const route of flowViews) {
        if (route.line.visible !== false) drawnLines += 1;
        if (route.curve.getPoint(0.5).y > 2.2) errors.push(`flow ${route.flow.id} peaks above 2.2`);
      }
      if (strictFlows !== drawnLines) errors.push(`flows ${strictFlows} disagree with drawn lines ${drawnLines}`);
      const banned = new Set(["hepa", "amr", "global"]);
      for (const threat of threats) {
        if (banned.has(threat.islandId) || banned.has(threat.key)) errors.push(`threat still targets ${threat.key || threat.islandId}`);
        for (const mat of threat.mats) {
          const glow = mat.emissive;
          if (glow && mat.emissiveIntensity > 0 && glow.r + glow.g + glow.b > 0) errors.push(`threat on ${threat.islandId} glows`);
        }
      }
      if (threats.length !== 7) errors.push(`expected 7 threats, saw ${threats.length}`);
      const threatKeys = threats.map((threat) => threat.key);
      if (new Set(threatKeys).size !== threatKeys.length) errors.push("threat keys collide");
      let minHouse = Infinity;
      const seenRecipe = new Set();
      for (const view of views.values()) {
        for (const building of view.buildings) {
          if (seenRecipe.has(building.recipe)) continue;
          seenRecipe.add(building.recipe);
          minHouse = Math.min(minHouse, houseHeight(building.recipe));
        }
      }
      for (const threat of threats) {
        const rot = threat.mesh.rotation.clone();
        threat.mesh.rotation.set(0, 0, 0);
        let edge = 0;
        try {
          const size = visibleBounds(threat.mesh).getSize(new THREE.Vector3());
          edge = Math.max(size.x, size.y, size.z);
        } finally {
          threat.mesh.rotation.copy(rot);
          threat.mesh.updateWorldMatrix(true, true);
        }
        const limit = minHouse * 1.5;
        if (edge > limit + 0.001) errors.push(`threat ${threat.key || threat.islandId} spans ${edge.toFixed(3)} over ${limit.toFixed(3)}`);
      }
      if (plateMarks.length !== 7) errors.push(`expected 7 nameplates, saw ${plateMarks.length}`);
      for (const threat of threats) {
        const radius = threat.hit?.geometry?.parameters?.radius ?? 0;
        if (radius * threat.scale0 < 0.499) errors.push(`hit sphere on ${threat.islandId} is under 0.5`);
      }
      const border = views.get("border");
      const dengue = views.get("dengue");
      if (!(border.base.z < dengue.base.z)) errors.push("border island is not north (-z) of dengue");
      const saved = { theta: cam.theta, phi: cam.phi, radius: cam.radius, target: cam.target.clone() };
      const savedSafe = { ...safeNow };
      cam.theta = 0;
      cam.phi = 0.95;
      cam.radius = overviewRadius;
      cam.target.set(0, 0.3, 0);
      camera.clearViewOffset();
      placeCamera();
      const northY = border.base.clone().project(camera).y;
      const southY = dengue.base.clone().project(camera).y;
      if (!(northY > southY)) errors.push(`north is not above south on screen (${northY.toFixed(2)} vs ${southY.toFixed(2)})`);
      const east = new THREE.Vector3(5, 0.4, 0).project(camera);
      if (east.x <= 0.05) errors.push("world +x is not screen-right at theta 0");
      const { W, H } = viewSize();
      const midY = new THREE.Vector3(0, 0.3, 0).project(camera).y;
      safeNow.top = 0;
      safeNow.left = 0;
      safeNow.right = W;
      safeNow.bottom = H * 0.5;
      applyViewOffset();
      const lifted = new THREE.Vector3(0, 0.3, 0).project(camera).y;
      if (!(lifted > midY + 0.02)) errors.push(`upper safe rect did not lift the frame (${midY.toFixed(2)} -> ${lifted.toFixed(2)})`);
      safeNow.top = savedSafe.top;
      safeNow.right = savedSafe.right;
      safeNow.bottom = savedSafe.bottom;
      safeNow.left = savedSafe.left;
      cam.theta = saved.theta;
      cam.phi = saved.phi;
      cam.radius = saved.radius;
      cam.target.copy(saved.target);
      applyViewOffset();
      placeCamera();

      const down = new THREE.Raycaster(new THREE.Vector3(border.base.x, 12, border.base.z), new THREE.Vector3(0, -1, 0));
      const topHit = down.intersectObject(border.top, false)[0];
      if (!topHit) errors.push("ray from above missed an island top");
      else if (topHit.face.normal.y <= 0) errors.push("island top normal faces down");
      const sea = new THREE.Raycaster(new THREE.Vector3(0, 20, 0), new THREE.Vector3(0, -1, 0));
      if (!sea.intersectObject(water, false).length) errors.push("water is not visible from above");

      const walked = people.proveMotion();
      if (walked.walkers < 50) errors.push(`walkers ${walked.walkers} < 50`);
      if (walked.ambient < 10) errors.push(`ambient ${walked.ambient} < 10`);
      if (walked.moved < 0.02) errors.push("walker did not move along the route");
      if (!walked.feetOk) errors.push("walker feet left the island surface");
      if (walked.facing < 0.9) errors.push(`walker faces away from travel (cos ${walked.facing.toFixed(2)})`);
      if (walked.draws > 25) errors.push(`people draws ${walked.draws} > 25`);

      const threat = threats[0];
      if (!threat) errors.push("no threat to face");
      else {
        const savedU = threat.u;
        const savedDir = threat.dir;
        threat.u = 0.2;
        poseThreat(threat);
        const from = threat.mesh.position.clone();
        threat.u = 0.55;
        poseThreat(threat);
        const travel = threat.mesh.position.clone().sub(from);
        travel.y = 0;
        if (travel.length() < 0.02) errors.push("threat did not move toward the islands");
        else {
          const nose = new THREE.Vector3();
          const head = new THREE.Vector3();
          threat.nose.getWorldPosition(nose);
          threat.head.getWorldPosition(head);
          const front = nose.sub(head);
          front.y = 0;
          const cos = front.normalize().dot(travel.normalize());
          if (cos < 0.9) errors.push(`threat faces away from travel (cos ${cos.toFixed(2)})`);
        }
        let nearest = Infinity;
        for (const view of views.values()) nearest = Math.min(nearest, threat.mesh.position.distanceTo(view.base));
        if (nearest < 1.9) errors.push(`threat landed on an island (${nearest.toFixed(2)})`);
        threat.u = savedU;
        threat.dir = savedDir;
        poseThreat(threat);
        threat.mesh.scale.setScalar(threat.scale0);
      }

      const crew = crews[0];
      if (!crew) errors.push("no crew to face");
      else {
        const savedCrew = {
          phase: crew.phase,
          t: crew.t,
          visible: crew.mesh.visible,
          fx: crew.fx.visible,
          pos: crew.mesh.position.clone(),
          rot: crew.mesh.rotation.y,
        };
        poseCrew(crew, crew.home, crew.post, 0.12);
        const w0 = new THREE.Vector3();
        crew.mesh.getWorldPosition(w0);
        poseCrew(crew, crew.home, crew.post, 0.7);
        const w1 = new THREE.Vector3();
        crew.mesh.getWorldPosition(w1);
        const move = w1.sub(w0);
        move.y = 0;
        if (move.length() < 0.02) errors.push("crew did not run toward the threat");
        else {
          const nose = new THREE.Vector3();
          const head = new THREE.Vector3();
          crew.nose.getWorldPosition(nose);
          crew.head.getWorldPosition(head);
          const front = nose.sub(head);
          front.y = 0;
          const cos = front.normalize().dot(move.normalize());
          if (cos < 0.9) errors.push(`crew faces away from travel (cos ${cos.toFixed(2)})`);
        }
        crew.phase = savedCrew.phase;
        crew.t = savedCrew.t;
        crew.mesh.visible = savedCrew.visible;
        crew.fx.visible = savedCrew.fx;
        crew.mesh.position.copy(savedCrew.pos);
        crew.mesh.rotation.y = savedCrew.rot;
      }

      for (const member of crews) {
        const parent = member.mesh.parent;
        const px = parent.position.x + member.post.x;
        const pz = parent.position.z + member.post.z;
        const ownD = Math.hypot(member.post.x, member.post.z);
        if (ownD < 0.9 || ownD > MESH_R * 0.98) errors.push(`crew post left its beach (${ownD.toFixed(2)})`);
        for (const view of views.values()) {
          if (view.group === parent) continue;
          const d = Math.hypot(px - view.base.x, pz - view.base.z);
          if (d < MESH_R * 1.05) errors.push(`crew stands on ${view.island.id}`);
        }
      }

      function rimAngles(mesh, minR) {
        mesh.updateWorldMatrix(true, false);
        const origin = new THREE.Vector3();
        mesh.getWorldPosition(origin);
        const attr = mesh.geometry.attributes.position;
        const v = new THREE.Vector3();
        const angles = [];
        for (let i = 0; i < attr.count; i += 1) {
          v.fromBufferAttribute(attr, i).applyMatrix4(mesh.matrixWorld);
          const dx = v.x - origin.x;
          const dz = v.z - origin.z;
          if (Math.hypot(dx, dz) < minR) continue;
          const a = Math.atan2(dz, dx);
          if (!angles.some((b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 0.02)) angles.push(a);
        }
        angles.sort((p, q) => p - q);
        return angles;
      }
      const sample = views.get("amr");
      const rimScale = Math.max(0.2, sample.group.scale.x);
      const coastA = rimAngles(sample.coast, MESH_R * 0.97 * rimScale);
      const ringA = rimAngles(sample.ring, MESH_R * 1.02 * rimScale);
      if (coastA.length !== 6 || ringA.length !== 6) errors.push(`hex rim count coast ${coastA.length} ring ${ringA.length}`);
      else {
        for (const a of coastA) {
          let best = Infinity;
          for (const b of ringA) {
            const d = Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
            if (d < best) best = d;
          }
          if (best > 0.05) errors.push(`selection hex is rotated ${(best * 180 / Math.PI).toFixed(1)}° off the island`);
        }
      }
      sample.shade.updateWorldMatrix(true, false);
      const shadeAt = new THREE.Vector3();
      const isleAt = new THREE.Vector3();
      sample.shade.getWorldPosition(shadeAt);
      sample.group.getWorldPosition(isleAt);
      if (Math.hypot(shadeAt.x - isleAt.x, shadeAt.z - isleAt.z) > 0.05) errors.push("contact shade left the island");
      const shadeW = sample.shade.geometry.parameters && sample.shade.geometry.parameters.width;
      if (!(shadeW >= MESH_R * 3)) errors.push("contact shade is not the wide plane");
      const seenMat = new Set();
      scene.traverse((obj) => {
        const geo = obj.geometry;
        if (geo && geo.type === "SphereGeometry") {
          const wide = geo.parameters?.widthSegments ?? 0;
          const tall = geo.parameters?.heightSegments ?? 0;
          if (wide > 12 || tall > 12) errors.push(`sphere segments ${wide}x${tall}`);
        }
        const mat = obj.material;
        if (!mat || !mat.isMeshStandardMaterial || obj.userData.smooth || seenMat.has(mat)) return;
        seenMat.add(mat);
        if (mat.flatShading !== true) errors.push("a standard material is still smooth");
      });
      if (LOOKS.length < 9) errors.push(`LOOKS has ${LOOKS.length} rows`);
      if (LOOKS.some((row) => typeof row.night !== "number")) errors.push("LOOKS row missing night");
      if (!LOOKS.some((row) => Math.abs(row.h - 5.75) < 1e-6)) errors.push("LOOKS missing 05:45");
      if (!LOOKS.some((row) => Math.abs(row.h - 16) < 1e-6)) errors.push("LOOKS missing 16:00");
      const dawn = LOOKS[0];
      const wrap = LOOKS[LOOKS.length - 1];
      const same = ["top", "hor", "bot", "haze", "deep", "shallow", "foam", "sun", "hemi", "ground", "fill", "key", "fillI", "hemiI", "exposure", "stars", "night"];
      for (const key of same) {
        if (dawn[key] !== wrap[key]) errors.push(`h:24 ${key} differs from h:0`);
      }
      if (dawn.sunPos.distanceTo(wrap.sunPos) > 1e-6) errors.push("h:24 sunPos differs from h:0");
      const envInfo = environment.info();
      if (envInfo.draws > 12) errors.push(`environment draws ${envInfo.draws}`);
      if (envInfo.trees < 3000) errors.push(`environment trees ${envInfo.trees}`);
      if (envInfo.lights < 200) errors.push(`village lights ${envInfo.lights} < 200`);
      if (environmentExpected && (!scene.environment || scene.environment.isTexture !== true)) errors.push("scene.environment is not a texture");
      if (sun.shadow.normalBias !== 0.02) errors.push(`sun normalBias ${sun.shadow.normalBias}`);

      // Sample offsets around the quarantine island, not a heading frame.
      const coast = border.base;
      const around = [
        [2.1, 0], [-2.1, 0], [0, 2.1], [0, -2.1],
        [3.4, 0], [-3.4, 0], [0, 3.4], [0, -3.4],
        [4.6, 1.2], [4.6, -1.2], [-4.6, 1.2], [-4.6, -1.2],
        [1.2, 4.6], [-1.2, 4.6], [1.2, -4.6], [-1.2, -4.6],
        [0, -8], [2, -10], [-2, -10],
      ];
      let dry = 0;
      for (const [dx, dz] of around) {
        if (environment.heightAt(coast.x + dx, coast.z + dz) > 0.02) dry += 1;
      }
      if (dry) errors.push(`border coast meets land at ${dry} samples`);

      const portClock = life.probe().port;
      if (!portClock) errors.push("quarantine port has no plane or ship");
      else {
        life.scrubPort(0);
        const parked = life.probe().port;
        const planeHome = Math.hypot(parked.plane.x - coast.x, parked.plane.z - coast.z);
        const shipHome = Math.hypot(parked.ship.x - coast.x, parked.ship.z - coast.z);
        if (planeHome > 1.3) errors.push("parked plane left the island");
        if (shipHome < planeHome * 2.2) errors.push("ship sits on the island");
        if (!(parked.ship.z < coast.z - 1.4)) errors.push("ship is not off the north coast");
        if (environment.heightAt(parked.ship.x, parked.ship.z) > 0.02) errors.push("ship berth is on land");
        const face = (t0, t1, craft) => {
          life.scrubPort(t0);
          const a = life.probe().port[craft];
          life.scrubPort(t1);
          const b = life.probe().port[craft];
          const mx = b.x - a.x;
          const mz = b.z - a.z;
          const travel = Math.hypot(mx, mz);
          const front = Math.hypot(b.fx, b.fz) || 1;
          const cos = (b.fx * mx + b.fz * mz) / (front * (travel || 1));
          return { travel, cos };
        };
        const flown = face(5, 5.35, "plane");
        if (flown.travel < 0.08) errors.push("plane did not move");
        else if (flown.cos < 0.85) errors.push(`plane faces away from travel (cos ${flown.cos.toFixed(2)})`);
        const sailed = face(8, 8.35, "ship");
        if (sailed.travel < 0.08) errors.push("ship did not move");
        else if (sailed.cos < 0.85) errors.push(`ship faces away from travel (cos ${sailed.cos.toFixed(2)})`);
        life.scrubPort(portClock.portTime);
      }

      const savedU = threats.map((threat) => threat.u);
      const savedBird = birdU;
      function diskHitsLand(x, z) {
        if (environment.heightAt(x, z) >= -1) return true;
        for (let dx = -3; dx <= 3; dx += 1.5) {
          for (let dz = -3; dz <= 3; dz += 1.5) {
            if (dx * dx + dz * dz > 9.01) continue;
            if (environment.heightAt(x + dx, z + dz) > 0) return true;
          }
        }
        return false;
      }
      const dirCount = {};
      let widthSum = {};
      if (importLanes.length !== importRoutes.length) errors.push(`import lanes ${importLanes.length} do not match the published routes`);
      for (const lane of importLanes) {
        dirCount[lane.dir] = (dirCount[lane.dir] || 0) + 1;
        widthSum[lane.dir] = (widthSum[lane.dir] || 0) + lane.mat.linewidth;
        const published = importWidth(lane.cases);
        if (typeof lane.cases !== "number" || !Number.isFinite(lane.cases) || !lane.source) {
          errors.push(`lane ${lane.id} is missing a count or a source`);
        }
        if (Math.abs(lane.mat.linewidth - published) > 0.05) {
          errors.push(`lane ${lane.id} width ${lane.mat.linewidth} is not ${published}`);
        }
        if (lane.points.length < 2) errors.push(`lane ${lane.id} is short`);
        for (const point of lane.points) {
          if (diskHitsLand(point.x, point.z)) errors.push(`lane ${lane.id} meets land`);
        }
      }
      if (!(dirCount.west > (dirCount.south || 0) && dirCount.west > (dirCount.southwest || 0) && dirCount.west > (dirCount.north || 0))) {
        errors.push("west does not have the most import lanes");
      }
      // Width follows the published count, so the south dengue line stays thicker than the two west lines together.
      if (!(widthSum.south > widthSum.west)) errors.push("south import line is not thicker than the west lines together");
      const laneMates = new Map();
      for (const threat of threats) {
        if (!threat.lane || threat.local) continue;
        const mates = laneMates.get(threat.lane) || [];
        mates.push(threat);
        laneMates.set(threat.lane, mates);
      }
      for (const mates of laneMates.values()) {
        for (let i = 0; i < mates.length; i += 1) {
          for (let j = i + 1; j < mates.length; j += 1) {
            const gap = Math.abs((mates[i].side || 0) - (mates[j].side || 0));
            if (gap < 0.6) errors.push(`${mates[i].key} and ${mates[j].key} share a lane closer than 0.6`);
          }
        }
      }
      for (const threat of threats) {
        if (threat.local) {
          if (threat.lane) errors.push(`local threat ${threat.key} has a sea lane`);
          continue;
        }
        if (!threat.lane) errors.push(`threat ${threat.key || threat.islandId} has no sea lane`);
        else {
          for (const point of threat.lane) {
            if (diskHitsLand(point.x, point.z)) errors.push(`threat ${threat.islandId} lane meets land`);
          }
        }
      }
      const flu = threats.find((threat) => threat.islandId === "flu");
      const gate = threats.find((threat) => threat.islandId === "border");
      const faceAlong = (object, before, after) => {
        const delta = after.clone().sub(before);
        delta.y = 0;
        if (delta.length() < 0.02) return 0;
        const front = new THREE.Vector3(0, 0, -1).applyQuaternion(object.quaternion);
        front.y = 0;
        if (front.lengthSq() < 1e-8) return 0;
        return front.normalize().dot(delta.normalize());
      };
      if (!flu?.craft) errors.push("import plane is missing");
      else {
        flu.u = 0.35;
        poseThreat(flu);
        const before = flu.craft.position.clone();
        flu.u = 0.55;
        poseThreat(flu);
        const cos = faceAlong(flu.craft, before, flu.craft.position.clone());
        if (cos < 0.85) errors.push(`import plane faces away (${cos.toFixed(2)})`);
      }
      if (!gate?.craft) errors.push("import ship is missing");
      else {
        gate.u = 0.35;
        poseThreat(gate);
        const before = gate.craft.position.clone();
        gate.u = 0.55;
        poseThreat(gate);
        const cos = faceAlong(gate.craft, before, gate.craft.position.clone());
        if (cos < 0.85) errors.push(`import ship faces away (${cos.toFixed(2)})`);
      }
      const birds = importLanes.find((lane) => lane.id === "north-birds");
      if (!birds?.craft || !birds.germ) errors.push("migratory flock is missing");
      else {
        birdU = 0.35;
        poseBirds();
        const before = birds.craft.position.clone();
        const germBefore = birds.germ.position.clone();
        birdU = 0.55;
        poseBirds();
        const cos = faceAlong(birds.craft, before, birds.craft.position.clone());
        if (cos < 0.85) errors.push(`flock faces away (${cos.toFixed(2)})`);
        if (birds.germ.position.distanceTo(germBefore) < 0.02) errors.push("flock germ did not move");
        if (diskHitsLand(birds.germ.position.x, birds.germ.position.z)) errors.push("flock germ is on land");
      }
      const dengueGroup = views.get("dengue")?.group;
      if (!saucer || saucer.root.parent !== dengueGroup) errors.push("saucer is not on the dengue shore");
      else if (saucer.root.position.z < 0.6) errors.push("saucer sits on the dengue center");
      const duskThreat = threats.find((threat) => threat.key === "dusk");
      if (!duskThreat) errors.push("dusk mosquito is missing");
      else {
        if (duskThreat.lane) errors.push("dusk mosquito is on a sea lane");
        if (!duskThreat.local) errors.push("dusk mosquito is not on the vaccine paddy");
        const paddy = views.get("vax")?.group.getObjectByName("paddy");
        if (!paddy || paddy.parent !== views.get("vax").group) errors.push("vaccine paddy is missing");
        if (crews.some((crew) => crew.threat === duskThreat)) errors.push("dusk mosquito has a shield crew");
        if (hoursOpen(duskThreat.hours, 5.5 * 60) !== true) errors.push("dusk is closed at 05:30");
        if (hoursOpen(duskThreat.hours, 6.5 * 60) !== false) errors.push("dusk is open at 06:30");
        if (hoursOpen(duskThreat.hours, 12 * 60) !== false) errors.push("dusk is open at 12:00");
        if (hoursOpen(duskThreat.hours, 18 * 60) !== true) errors.push("dusk is closed at 18:00");
        if (hoursOpen(duskThreat.hours, 19 * 60) !== false) errors.push("dusk is open at 19:00");
        if (hoursOpen(duskThreat.hours, 8 * 60 + 20) !== false) errors.push("dusk is open at 08:20");
        if (duskThreat.mesh.visible) errors.push("dusk mosquito is visible at 08:20");
      }
      if (pipi && birds?.points) {
        const parent = pipi.group.parent;
        const pos = pipi.group.position.clone();
        const rot = pipi.group.rotation.clone();
        const vis = pipi.group.visible;
        scene.attach(pipi.group);
        poseSpoonbill(pipi.group, birds.points, 0.35);
        const atA = pipi.group.position.clone();
        poseSpoonbill(pipi.group, birds.points, 0.55);
        const atB = pipi.group.position.clone();
        const travel = atB.clone().sub(atA);
        travel.y = 0;
        if (travel.length() < 0.02) errors.push("spoonbill did not move along the north lane");
        else {
          const bill = pipi.group.getObjectByName("bill");
          const body = pipi.group.getObjectByName("body");
          if (!bill || !body) errors.push("spoonbill bill is missing");
          else {
            const billAt = new THREE.Vector3();
            const bodyAt = new THREE.Vector3();
            bill.getWorldPosition(billAt);
            body.getWorldPosition(bodyAt);
            const nose = billAt.sub(bodyAt);
            nose.y = 0;
            const along = nose.normalize().dot(travel.clone().normalize());
            if (along < 0.85) errors.push(`spoonbill bill faces away (${along.toFixed(2)})`);
          }
        }
        if (parent) parent.attach(pipi.group);
        pipi.group.position.copy(pos);
        pipi.group.rotation.copy(rot);
        pipi.group.visible = vis;
      } else errors.push("spoonbill is missing");
      threats.forEach((threat, index) => {
        threat.u = savedU[index];
        poseThreat(threat);
      });
      birdU = savedBird;
      poseBirds();
      if (Object.keys(widthSum).length < 3) errors.push("import lanes cover fewer than 3 directions");
      if (forestEggs.length !== 2) errors.push(`expected 2 forest creatures, saw ${forestEggs.length}`);
      for (const egg of forestEggs) {
        const ground = environment.heightAt(egg.group.position.x, egg.group.position.z);
        if (ground < 0.4) errors.push(`${egg.id} is off the forest floor`);
        for (const view of views.values()) {
          const dist = Math.hypot(egg.group.position.x - view.base.x, egg.group.position.z - view.base.z);
          if (dist < 4.5) errors.push(`${egg.id} overlaps ${view.island.id}`);
        }
        const hit = egg.group.children.find((child) => child.userData?.id === egg.id);
        if (!hit || hit.position.lengthSq() > 1e-6) errors.push(`${egg.id} hit left the body`);
        egg.group.getWorldPosition(_forestAt);
        const dist = camera.position.distanceTo(_forestAt);
        if (egg.label.visible) errors.push(`${egg.id} name is visible at overview (${dist.toFixed(1)})`);
        egg.group.traverse((child) => {
          const glow = child.material?.emissive;
          if (glow && child.material.emissiveIntensity > 0 && glow.r + glow.g + glow.b > 0) errors.push(`${egg.id} glows`);
        });
      }
      const flockHits = eggHits.filter((hit) => hit.userData?.id === "flock");
      if (flockHits.length !== 2) errors.push("flock egg needs the birds and the virus");
      return errors;
    },
  };
}

function addKit(group, island, lamps, kit, life) {
  const alive = () => group.userData.lit !== false;
  const put = (kind, color, x, y, z, sx, sy, sz, rot = null, glow = false) => {
    const rec = kit.part({
      kind,
      parent: group,
      x,
      y,
      z,
      sx,
      sy,
      sz,
      rx: rot?.x || 0,
      ry: rot?.y || 0,
      rz: rot?.z || 0,
      color,
      glow,
      alive,
    });
    if (glow) lamps.push(rec);
    return rec;
  };
  const baseFlags = [];
  group.userData.baseFlags = baseFlags;
  function putFlag(x, y, z) {
    const rec = kit.part({
      kind: "flag",
      parent: group,
      x: x + 0.09,
      y,
      z,
      color: P.cloth,
      alive,
    });
    baseFlags.push(rec);
    return rec;
  }
  if (island.kit === "port") {
    put("box", P.c8d6244, 0, 0.22, -MESH_R * 0.15, 0.36, 0.08, 1.35);
    put("cyl", P.cf7f4ee, 0.02, 0.7, -MESH_R - 0.15, 0.22, 0.72, 0.22);
    const beacon = put("sphere", P.cffe1a8, 0.02, 1.12, -MESH_R - 0.15, 0.15, 0.15, 0.15, null, true);
    beacon.role = "lighthouse";
    life.addBeam(group, 0.02, 1.12, -MESH_R - 0.15);
    put("box", P.cc4473a, 0.42, 0.66, -0.2, 0.28, 0.22, 0.22);
    put("box", P.c2f6f9e, -0.4, 0.64, -0.05, 0.26, 0.2, 0.24);
    put("cyl", P.board, 0.72, 0.58, -0.55, 0.025, 0.64, 0.025);
    putFlag(0.72, 0.92, -0.55);
    // East-west strip on the island. It does not leave the shore.
    put("box", P.c5c6670, -0.05, 0.405, 0.42, 1.55, 0.02, 0.22);
    put("box", P.cf4f0e6, 0.2, 0.42, 0.42, 0.08, 0.012, 0.1);
    put("box", P.cf4f0e6, -0.28, 0.42, 0.42, 0.08, 0.012, 0.1);
    life.addPort(group);
  } else if (island.kit === "tower") {
    put("box", P.cf7f4ee, 0, 0.95, -0.2, 0.26, 0.9, 0.26);
    put("torus", P.cd9e2e4, 0, 1.5, -0.2, 0.32, 0.32, 0.32, { x: Math.PI / 2.4 });
  } else if (island.kit === "lab") {
    put("box", P.cf7f4ee, 0, 0.78, -0.25, 0.72, 0.5, 0.42);
    put("box", P.cb7e0e4, 0, 0.86, -0.02, 0.5, 0.22, 0.04, null, true);
    put("box", P.chimneyClay, 0.22, 1.12, -0.36, 0.05, 0.14, 0.05);
    life.addChimney(group, 0.22, 1.2, -0.36);
    put("cyl", P.board, -0.2, 1.2, -0.36, 0.02, 0.28, 0.02);
    putFlag(-0.2, 1.36, -0.36);
  } else if (island.kit === "clinic" || island.kit === "hospital") {
    const tall = island.kit === "hospital" ? 0.72 : 0.48;
    put("box", P.cf7f4ee, 0, 0.52 + tall / 2, -0.28, 0.55, tall, 0.4);
    put("box", P.cd4544a, 0, 0.52 + tall * 0.72, -0.06, 0.06, 0.22, 0.04);
    put("box", P.cd4544a, 0, 0.52 + tall * 0.72, -0.06, 0.2, 0.06, 0.04);
    if (island.kit === "hospital") {
      put("box", P.chimneyClay, 0.16, 1.34, -0.4, 0.05, 0.14, 0.05);
      life.addChimney(group, 0.16, 1.42, -0.4);
    }
  } else if (island.kit === "warehouse") {
    put("box", P.cd7c7a2, 0, 0.74, -0.2, 0.9, 0.4, 0.46);
    put("box", P.cb98348, 0.55, 0.64, 0.15, 0.2, 0.16, 0.2);
    put("box", P.c8d6244, 0.32, 0.66, 0.18, 0.18, 0.2, 0.18);
  } else if (island.kit === "school") {
    put("box", P.cf3efe2, 0, 0.7, -0.3, 0.8, 0.36, 0.4);
    put("cyl", P.c5c6670, 0.55, 0.8, 0.15, 0.04, 0.55, 0.04);
    putFlag(0.55, 1.02, 0.15);
  } else if (island.kit === "rings") {
    [P.c2a9a90, P.ce0a04a, P.c6a8f4e].forEach((color, index) => {
      const scale = (0.16 + index * 0.05) / 0.5;
      put("torus", color, 0, 0.85 + index * 0.08, -0.15, scale, scale, scale, { x: Math.PI / 2.2, y: index * 0.6 });
    });
  } else if (island.kit === "dots") {
    for (let i = 0; i < 5; i += 1) put("sphere", P.cf4efe4, -0.28 + i * 0.14, 0.58, -0.35, 0.1, 0.1, 0.1);
  } else if (island.kit === "ribbon") {
    put("torus", P.cc4546a, 0, 0.9, -0.2, 0.36, 0.36, 0.36, { x: Math.PI / 2.5 });
  } else if (island.kit === "tent") {
    for (const x of [-0.22, 0.22]) put("cone", P.cf7f4ee, x, 0.72, -0.25, 0.44, 0.38, 0.44);
  } else if (island.kit === "yard") {
    for (let i = 0; i < 4; i += 1) {
      const x = -0.24 + (i % 2) * 0.28;
      const z = -0.4 + Math.floor(i / 2) * 0.24;
      put("cyl", P.cc47a4a, x, 0.6, z, 0.16, 0.14, 0.16);
      if (i !== 1) put("box", P.c6e8f62, x, 0.69, z, 0.12, 0.03, 0.12);
    }
  } else if (island.kit === "antenna") {
    put("cyl", P.cd5dbde, 0, 1.0, -0.2, 0.065, 0.9, 0.065);
    put("sphere", P.cf2f6ff, 0, 1.5, -0.2, 0.12, 0.12, 0.12, null, true);
  } else if (island.kit === "houses") {
    put("box", P.cefe6d4, 0, 0.66, -0.32, 0.7, 0.28, 0.34);
  }
  const seasonFlag = kit.part({
    kind: "flag",
    parent: group,
    x: 0.42,
    y: 1.22,
    z: 0.28,
    color: P.cloth,
    alive,
  });
  seasonFlag.scaleMul = 0;
  group.userData.seasonFlag = seasonFlag;
}

import { daylight, CLOUD_SHAPE } from "./daylight.mjs?v=9";
import * as THREE from "three";
import { STAGES, LENSES, judgeCut, MAX_CUT_BONUS, COMBO_TIMEOUT, STORAGE_KEY, normalizeProgress, scorePaper, HOLE, COOL_SECONDS, MAX_COINS, recordAttempt, SCORCH_WARMTH, remainingWarmth, HEAT_RADIUS, surroundingWarmth, expose } from "./rules.mjs?v=17";

const $ = (id) => document.getElementById(id);
const SIZE = 256;
const PAPER_SIZE = 3.6;
const canvas = $("game-canvas");
let progress;
try { progress = normalizeProgress(JSON.parse(localStorage.getItem(STORAGE_KEY))); }
catch { progress = normalizeProgress(null); }
let stageIndex = progress.selected;
let mode = "ready";
let timeLeft = STAGES[stageIndex].seconds;
let pointerBurn = false;
let keyboardBurn = false;
let lastFrame = performance.now();
let lastTexture = 0;
let lastHud = 0;
let sunStrength = 0.8;
let sky;
const holdOffset = new THREE.Vector3();
const lightOffset = new THREE.Vector3();
const cloudNodes = daylight(0, 90).clouds.map(() => {
  const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
  for (const [cx, cy, r] of CLOUD_SHAPE) {
    const circle = document.createElementNS(group.namespaceURI, "circle");
    for (const [key, value] of Object.entries({cx, cy, r})) circle.setAttribute(key, value);
    group.append(circle);
  }
  $("wind").append(group);
  return group;
});
let damage;
const warmth = new Float32Array(SIZE * SIZE);
const lastLit = new Float32Array(SIZE * SIZE);
let lastExposure = -Infinity;
const gauge = $("focus-meter");
let char = new Float32Array(SIZE * SIZE);
let targetMask, nearMask, centerMask, innerMask, basePixels, parts;
let lastCut;
const maxRadius = Math.max(...LENSES.map(lens => lens.radius));
const maxPower = Math.max(...LENSES.map(lens => lens.power));
let cursor = new THREE.Vector3(0, 0.15, 0);
let spot = new THREE.Vector3(0, 0.15, 0);
let currentLens;

function save() { localStorage.setItem(STORAGE_KEY, JSON.stringify(progress)); }
function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }
function formatTime(seconds) { const s = Math.max(0, Math.ceil(seconds)); return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; }

let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" }); }
catch { $("scene-instruction").textContent = "3D を開始できませんでした。WebGL 対応ブラウザで開いてね。"; throw new Error("WebGL unavailable"); }
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
camera.position.set(0, 4.7, 5.7);
camera.lookAt(0, 0.05, 0);
scene.add(new THREE.HemisphereLight(0xffffff, 0x2c3028, 1.55));
const sunlight = new THREE.DirectionalLight(0xfff6de, 2.4);
sunlight.position.set(4, 8, -3);
sunlight.castShadow = true;
sunlight.shadow.mapSize.set(1024, 1024);
sunlight.shadow.camera.left = -6; sunlight.shadow.camera.right = 6;
sunlight.shadow.camera.top = 6; sunlight.shadow.camera.bottom = -6;
sunlight.shadow.bias = -0.0004;
scene.add(sunlight);
function textureCanvas(width, height, draw) {
  const source = document.createElement("canvas"); source.width = width; source.height = height;
  draw(source.getContext("2d"), width, height);
  const texture = new THREE.CanvasTexture(source); texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
const paperCanvas = document.createElement("canvas"); paperCanvas.width = paperCanvas.height = SIZE;
const paperCtx = paperCanvas.getContext("2d", { willReadFrequently: true });
const paperTexture = new THREE.CanvasTexture(paperCanvas); paperTexture.colorSpace = THREE.SRGBColorSpace;
paperTexture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
const paper = new THREE.Mesh(new THREE.PlaneGeometry(PAPER_SIZE, PAPER_SIZE), new THREE.MeshStandardMaterial({ map: paperTexture, transparent: true, alphaTest: .5, side: THREE.DoubleSide, roughness: 1 }));
paper.rotation.x = -Math.PI / 2; paper.position.y = .052; paper.receiveShadow = true; scene.add(paper);
const lensGroup = new THREE.Group(); lensGroup.position.set(0, 1.22, 0); scene.add(lensGroup);
const ringMaterial = new THREE.MeshStandardMaterial({ metalness: .38, roughness: .22 });
const ring = new THREE.Mesh(new THREE.TorusGeometry(.32, .044, 12, 48), ringMaterial);
ring.rotation.x = -Math.PI / 2; lensGroup.add(ring);
const glass = new THREE.Mesh(new THREE.CylinderGeometry(.29, .29, .018, 48), new THREE.MeshPhysicalMaterial({ color: 0x79d6ff, transparent: true, opacity: .48, metalness: .1, roughness: .05, transmission: 0, thickness: .1, side: THREE.DoubleSide }));
lensGroup.add(glass);
// 指で隠れる範囲をレンズ内に拡大表示する。
const previewTexture = textureCanvas(128, 128, () => {});
const preview = new THREE.Mesh(new THREE.CircleGeometry(.284, 48), new THREE.MeshBasicMaterial({ map: previewTexture, toneMapped: false }));
preview.rotation.x = -Math.PI / 2;
preview.position.y = .018;
preview.visible = false;
lensGroup.add(preview);
function updatePreview() {
  const ctx = previewTexture.image.getContext("2d");
  ctx.fillStyle = "#83caff";
  ctx.fillRect(0, 0, 128, 128);
  ctx.drawImage(paperCanvas, (spot.x / PAPER_SIZE + .5) * SIZE - 20, (spot.z / PAPER_SIZE + .5) * SIZE - 20, 40, 40, 0, 0, 128, 128);
  ctx.strokeStyle = "#ff5218";
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(64, 64, 10, 0, 2 * Math.PI); ctx.stroke();
  previewTexture.needsUpdate = true;
}
const glint = new THREE.Mesh(new THREE.TorusGeometry(.19, .009, 8, 32, 1.2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .8 }));
glint.rotation.set(-Math.PI / 2, 0, -.5); glint.position.y = .026; lensGroup.add(glint);
ring.castShadow = true;

// [レンズ中心からの距離，半径，この区間の色] を軸回転して柄を作る。
const handles = new Map();
function makeHandle(id) {
  const navy = 0x13396d, silver = 0xc7ecff, gold = 0xffae24;
  const mint = 0x32f4d5, violet = 0x742cff;
  const profiles = {
    starter: [
      [.30, .055, 0xb98c56], [.38, .082, 0xff541d], [.45, .09, 0xff541d],
      [1.04, .082, 0xff541d], [1.09, .075, 0xb98c56], [1.135, .05, 0xb98c56], [1.15, 0],
    ],
    fine: [
      [.30, .044, silver], [.48, .044, silver], [.52, .065, navy], [.61, .065, navy],
      ...[.62, .70, .78].flatMap(y => [[y, .07, silver], [y + .032, .07, navy]]),
      [.83, .064, navy], [1.13, .052, silver], [1.18, .052, silver], [1.20, 0],
    ],
    warm: [
      [.30, .058, 0xaa4b21], [.43, .07, gold], [.48, .111, 0xffcd31],
      [.56, .134, 0xffce27], [.68, .144, 0xffb722], [.82, .14, gold],
      [.92, .12, 0xa74719], [.97, .115, 0xffdc61], [1.04, .118, gold],
      [1.10, .092, gold], [1.13, .05, gold], [1.14, 0],
    ],
    prism: [
      [.30, .052, 0x18307a], [.44, .06, mint], [.50, .12, 0x2a6aff],
      [.60, .105, violet], [.91, .092, 0x422aa2], [.96, .115, mint],
      [1.02, .115, 0x088fc3], [1.10, .13, mint], [1.22, 0],
    ],
    needle: [
      [.30, .045, silver], [.51, .038, 0x10489f], [.57, .078, 0x1f8ded],
      [.65, .045, 0x10489f], [1.03, .056, silver], [1.11, .08, 0x23c9ff], [1.23, 0],
    ],
    coral: [
      [.30, .06, gold], [.43, .078, 0xf03c49],
      ...[.50, .66, .82].flatMap(y => [[y, .14, 0xff6964], [y + .08, .09, 0xc02442]]),
      [.98, .13, gold], [1.02, .116, 0xf55767], [1.08, .102, 0xff8182], [1.14, 0],
    ],
    comet: [
      [.30, .053, navy], [.50, .076, mint], [.54, .09, 0x008477],
      [.89, .105, mint], [.94, .12, 0x006464], [1.04, .15, mint], [1.23, 0],
    ],
    eclipse: [
      [.30, .05, gold], [.43, .061, 0x261942], [.49, .118, gold],
      [.53, .118, 0x49236a], [.76, .075, 0x241336], [.98, .13, gold],
      [1.04, .13, 0x49236a], [1.12, .093, 0x341445], [1.15, 0],
    ],
  };
  const profile = profiles[id];
  const facets = ({ prism: 6, comet: 5, eclipse: 8 })[id] ?? 24;
  const geometry = new THREE.LatheGeometry(profile.map(([y, r]) => new THREE.Vector2(r, y)), facets).toNonIndexed();
  // 区間ごとに頂点を分け，金属の帯とグリップの境界をくっきり描く。
  const colors = new Float32Array(geometry.attributes.position.count * 3);
  const color = new THREE.Color();
  for (let vertex = 0; vertex < colors.length / 3; vertex += 6) {
    const segment = (vertex / 6) % (profile.length - 1);
    color.setHex(profile[segment][2]);
    for (let i = 0; i < 6; i++) color.toArray(colors, (vertex + i) * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, flatShading: facets < 24,
    metalness: ["fine", "needle", "eclipse"].includes(id) ? .52 : .14, roughness: id === "warm" ? .65 : .32,
  });
  const grip = new THREE.Mesh(geometry, material);
  grip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 1).normalize());
  grip.castShadow = true;
  return grip;
}

function equipLens(lens) {
  if (currentLens === lens) return;
  if (currentLens) lensGroup.remove(handles.get(currentLens.id));
  if (!handles.has(lens.id)) handles.set(lens.id, makeHandle(lens.id));
  lensGroup.add(handles.get(lens.id));
  ringMaterial.color.setHex(lens.color);
  currentLens = lens;
  progress.equipped = lens.id;
}
equipLens(LENSES.find(lens => lens.id === progress.equipped));
const beam = new THREE.Mesh(new THREE.CylinderGeometry(.27, .018, 1, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xffbb14, transparent: true, opacity: .24, side: THREE.DoubleSide, depthWrite: false }));
scene.add(beam);
const focusTexture = textureCanvas(128, 128, (ctx) => {
  const gradient = ctx.createRadialGradient(64, 64, 2, 64, 64, 63);
  gradient.addColorStop(0, "#fffdfaff"); gradient.addColorStop(.16, "#fff2b9ee");
  gradient.addColorStop(.48, "#ffc35d88"); gradient.addColorStop(1, "#ffb74c00");
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, 128, 128);
});
const focusGlow = new THREE.Mesh(new THREE.PlaneGeometry(.34, .34), new THREE.MeshBasicMaterial({ map: focusTexture, transparent: true, opacity: .8, depthWrite: false, side: THREE.DoubleSide }));
focusGlow.rotation.x = -Math.PI / 2; focusGlow.position.y = .067; scene.add(focusGlow);
const focusRing = new THREE.Mesh(new THREE.TorusGeometry(.074, .013, 8, 32), new THREE.MeshBasicMaterial({ color: 0xff5200, transparent: true, opacity: .7, depthWrite: false }));
focusRing.rotation.x = -Math.PI / 2; focusRing.position.y = .071; scene.add(focusRing);
const sunRayGeometry = new THREE.BufferGeometry();
const sunRayPositions = new THREE.BufferAttribute(new Float32Array(6), 3);
sunRayGeometry.setAttribute("position", sunRayPositions);
const sunRay = new THREE.Line(sunRayGeometry, new THREE.LineBasicMaterial({ color: 0xfff1b8, transparent: true, opacity: .3 }));
scene.add(sunRay);
const smokeTexture = textureCanvas(64, 64, (ctx) => {
  const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  gradient.addColorStop(0, "#d6c9ac99"); gradient.addColorStop(1, "#d6c9ac00");
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, 64, 64);
});
const smoke = Array.from({ length: 12 }, () => {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTexture, color: 0xd9d0b8, transparent: true, opacity: 0, depthWrite: false }));
  sprite.visible = false; scene.add(sprite);
  return { sprite, age: 0, drift: 0 };
});
let smokeClock = 0;
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

function maskFor(path, width) {
  const c = document.createElement("canvas"); c.width = c.height = SIZE;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.strokeStyle = "#fff"; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.stroke(path);
  const rgba = ctx.getImageData(0, 0, SIZE, SIZE).data;
  const result = new Uint8Array(SIZE * SIZE);
  for (let i = 0; i < result.length; i++) result[i] = rgba[i * 4 + 3] > 128 ? 1 : 0;
  return result;
}

function stagePath(stage) {
  return (stage.sections ?? [stage.outline, ...(stage.face ?? [])]).join(" ");
}

function buildPaper() {
  const stage = STAGES[stageIndex];
  const { lineScale = 1 } = stage;
  const path = new Path2D(stagePath(stage));
  targetMask = maskFor(path, 14 * lineScale);
  centerMask = maskFor(path, 3.5 * lineScale);
  innerMask = maskFor(path, 9 * lineScale);
  lastCut = { time: -Infinity, x: -Infinity, y: -Infinity, combo: 0, bonus: 0 };
  $("cut-bonus").textContent = "+0";
  $("combo").textContent = "";
  nearMask = maskFor(path, 31 * lineScale);
  parts = (stage.sections ?? stage.face ?? []).map(part => {
    const mask = maskFor(new Path2D(part), 14 * lineScale);
    const indices = [];
    mask.forEach((value, index) => { if (value) indices.push(index); });
    return indices;
  });
  damage = new Float32Array(SIZE * SIZE);
  warmth.fill(0); lastLit.fill(0);
  lastExposure = -Infinity; gauge.hidden = true;
  char = new Float32Array(SIZE * SIZE);
  smoke.forEach((puff) => { puff.sprite.visible = false; puff.age = 0; });
  const image = paperCtx.createImageData(SIZE, SIZE);
  for (let i = 0; i < SIZE * SIZE; i++) {
    const grain = ((i * 37 + (i >>> 4) * 17) % 13) - 6;
    image.data[i * 4] = 246 + grain;
    image.data[i * 4 + 1] = 240 + grain;
    image.data[i * 4 + 2] = 221 + grain;
    image.data[i * 4 + 3] = 255;
  }
  paperCtx.putImageData(image, 0, 0);
  paperCtx.save();
  if (stage.shape === "pleading") {
    paperCtx.fillStyle = "#486ba569";
    paperCtx.fill(new Path2D([stage.face[0], stage.face[1], stage.face[5], stage.face[6]].join(" ")), "evenodd");
  }
  paperCtx.strokeStyle = "#224eaa";
  paperCtx.lineWidth = stage.sections ? 1.6 : 2;
  paperCtx.setLineDash(stage.sections ? [4, 2] : [5, 4]);
  paperCtx.stroke(path); paperCtx.restore();
  paperCtx.strokeStyle = "#9aa8bb"; paperCtx.lineWidth = .7;
  for (const x of [14, 242]) for (const y of [14, 242]) {
    paperCtx.beginPath(); paperCtx.moveTo(x - 4, y); paperCtx.lineTo(x + 4, y);
    paperCtx.moveTo(x, y - 4); paperCtx.lineTo(x, y + 4); paperCtx.stroke();
  }
  paperCtx.fillStyle = "#5975a3"; paperCtx.font = "bold 8px sans-serif";
  paperCtx.fillText(String(stageIndex + 1).padStart(2, "0"), 123, 245);
  basePixels = paperCtx.getImageData(0, 0, SIZE, SIZE).data.slice();
  paperTexture.needsUpdate = true;
}

function currentWarmth(i, litDuration = 0) {
  return remainingWarmth(warmth[i], Math.max(0, lastLit[i] - timeLeft - litDuration));
}

function paintPaper() {
  const image = paperCtx.createImageData(SIZE, SIZE);
  image.data.set(basePixels);
  for (let i = 0; i < damage.length; i++) {
    const h = damage[i], c = char[i]; if (!h && c < .04) continue;
    const p = i * 4;
    if (h >= HOLE) { image.data[p + 3] = 0; continue; }
    const t = clamp(Math.max(h / HOLE, c), 0, 1);
    const tint = Math.min(1, t * 5);
    image.data[p] += (195 - 114 * t + currentWarmth(i) * 95 - basePixels[p]) * tint;
    image.data[p + 1] += (148 - 103 * t - basePixels[p + 1]) * tint;
    image.data[p + 2] += (91 - 61 * t - basePixels[p + 2]) * tint;
  }
  paperCtx.putImageData(image, 0, 0); paperTexture.needsUpdate = true;
}

function updateSun(elapsed) {
  const stage = STAGES[stageIndex];
  const time = stage.seconds - timeLeft;
  sky = daylight(time, stage.seconds);
  sunStrength = sky.strength;
  $("solar-disc").setAttribute("transform", `translate(${sky.x} ${sky.y})`);
  sky.clouds.forEach(({ x, y, scale }, i) => {
    cloudNodes[i].setAttribute("transform", `translate(${x} ${y}) scale(${scale})`);
  });
  sunlight.position.set(-5 * sky.east, 8, -3.5 + sky.altitude * 1.6);
  sunlight.intensity = 2.65 * sunStrength;
  sunlight.shadow.intensity = 1 - sky.shade * .86;
  const source = sunlight.position.clone().normalize();
  lightOffset.copy(source).multiplyScalar(1.13 / source.y);
  spot.set(cursor.x, .065, cursor.z);
  // 照射開始時のレンズ位置を基準にし，太陽が動いた分だけ焦点をずらす。
  if (pointerBurn || keyboardBurn) {
    spot.x = clamp(spot.x + holdOffset.x - lightOffset.x, -1.75, 1.75);
    spot.z = clamp(spot.z + holdOffset.z - lightOffset.z, -1.75, 1.75);
  }
  // 紙の端でも，照射位置を変えずにレンズを画角内に収める。
  const lensZ = clamp(spot.z + source.z / source.y * 1.13, lensBounds.back, lensBounds.front);
  const lensX = clamp(spot.x + source.x / source.y * 1.13, -lensBounds.side, lensBounds.side);
  const direction = sky.east;
  const room = lensBounds.side + Math.sign(direction) * lensX;
  const tilt = Math.min(.78, room * .8 + .12);
  // 正午は柄を奥側へ回し，手前の焦点を隠さない。
  const rotation = Math.sin(clamp(direction / .52, -1, 1) * Math.PI / 2);
  lensGroup.rotation.y = -Math.PI / 4 - Math.PI + (Math.PI - tilt) * rotation;
  if (preview.visible) {
    preview.rotation.order = "YXZ";
    preview.rotation.y = -lensGroup.rotation.y;
    updatePreview();
  }
  lensGroup.position.set(lensX, 1.21, lensZ);
  const top = new THREE.Vector3(lensX, 1.18, lensZ);
  const middle = top.clone().add(spot).multiplyScalar(.5);
  beam.position.copy(middle);
  beam.scale.y = top.distanceTo(spot);
  beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(spot).normalize());
  focusGlow.position.x = spot.x; focusGlow.position.z = spot.z;
  focusGlow.material.opacity = (pointerBurn || keyboardBurn) && mode === "playing" ? .75 * sunStrength : .25 * sunStrength;
  focusRing.position.x = spot.x; focusRing.position.z = spot.z;
  focusRing.material.opacity = (pointerBurn || keyboardBurn) && mode === "playing" ? 1 : .85;
  beam.material.opacity = (pointerBurn || keyboardBurn) && mode === "playing" ? .58 * sunStrength : .34 * sunStrength;
  const incoming = source.multiplyScalar(3).add(top);
  sunRayPositions.setXYZ(0, incoming.x, incoming.y, incoming.z);
  sunRayPositions.setXYZ(1, top.x, top.y, top.z);
  sunRayPositions.needsUpdate = true;
  sunRay.material.opacity = (pointerBurn || keyboardBurn) && mode === "playing" ? .6 * sunStrength : .28 * sunStrength;
  lensGroup.visible = beam.visible = focusGlow.visible = focusRing.visible = sunRay.visible = mode !== "result";
  if (mode !== "playing" || shop.open) return;
  const lit = pointerBurn || keyboardBurn;
  if (lit && elapsed > 0) {
    burn(Math.min(elapsed, .07));
    lastExposure = timeLeft;
  }
  gauge.hidden = !progress.debug || (!lit && lastExposure - timeLeft > COOL_SECONDS);
  if (!gauge.hidden) showGauge(lit);
  beam.visible = sunRay.visible = focusGlow.visible = lit;
}

function showGauge(lit) {
  const x = Math.round((spot.x / PAPER_SIZE + .5) * SIZE);
  const y = Math.round((spot.z / PAPER_SIZE + .5) * SIZE);
  const i = y * SIZE + x;
  const percent = Math.min(100, Math.floor(100 * damage[i] / HOLE));
  const effective = currentWarmth(i);
  const temp = Math.floor(effective * 100);
  $("hole-fill").style.width = `${percent}%`;
  $("heat-fill").style.width = `${temp}%`;
  $("hole-value").textContent = `${percent}%`;
  $("heat-value").textContent = `${temp}%`;
  $("heat-label").textContent = !lit ? "余熱" : effective < SCORCH_WARMTH ? "予熱" : "熱";
  const point = spot.clone().project(camera);
  const left = (point.x + 1) * canvas.clientWidth / 2;
  const top = (1 - point.y) * canvas.clientHeight / 2;
  const side = left + 143 <= canvas.clientWidth ? 24 : -140;
  gauge.style.transform = `translate(${left + side}px,${Math.max(0, top - 55)}px)`;

}

function endCombo() {
  if (lastCut) lastCut.combo = 0;
  $("combo").textContent = "";
}

function showCut(cut) {
  lastCut = cut;
  $("combo").textContent = cut.combo + " 連続";
  $("cut-bonus").textContent = cut.bonus === MAX_CUT_BONUS ? "+" + cut.bonus + " MAX" : "+" + cut.bonus;
  const label = $("cut-grade");
  const point = spot.clone().project(camera);
  label.style.left = Math.max(74, Math.min(canvas.clientWidth - 74, (point.x + 1) * canvas.clientWidth / 2)) + "px";
  const top = (1 - point.y) * canvas.clientHeight / 2;
  label.style.top = (top < 76 ? top + 36 : top - 74) + "px";
  label.dataset.grade = cut.grade;
  label.textContent = cut.grade + (cut.earned ? ` +${cut.earned}` : "");
  label.hidden = false;
  label.getAnimations().forEach(animation => animation.cancel());
  const rise = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 14;
  label.animate([
    {opacity: 1, offset: 0}, {opacity: 1, offset: .68},
    {opacity: 0, transform: `translateY(-${rise}px)`},
  ], {duration: 440});
}

function burn(dt) {
  const px = (spot.x / PAPER_SIZE + .5) * SIZE;
  const py = (spot.z / PAPER_SIZE + .5) * SIZE;
  const lineScale = STAGES[stageIndex].lineScale ?? 1;
  const radius = currentLens.radius * lineScale;
  const input = dt * currentLens.power * sunStrength / Math.sqrt(lineScale);
  // 更新前の中心温度を固定し，同じフレーム内で熱が連鎖しないようにする。
  const centerIndex = Math.round(py) * SIZE + Math.round(px);
  if (lastCut.combo && !targetMask[centerIndex]) endCombo();
  const center = currentWarmth(centerIndex, dt);
  const reach = radius * HEAT_RADIUS;
  let fresh = false, scorched = 0, illuminated = 0;
  const minX = Math.max(0, Math.floor(px - reach)), maxX = Math.min(SIZE - 1, Math.ceil(px + reach));
  const minY = Math.max(0, Math.floor(py - reach)), maxY = Math.min(SIZE - 1, Math.ceil(py + reach));
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
    const distance = Math.hypot(x - px, y - py) / radius;
    if (distance >= HEAT_RADIUS) continue;
    const i = y * SIZE + x;
    if (distance >= 1) {
      const conducted = surroundingWarmth(center, distance);
      if (conducted > currentWarmth(i)) {
        warmth[i] = conducted;
        lastLit[i] = timeLeft;
      }
      continue;
    }
    illuminated++;
    const previous = damage[i];
    if (previous > 1.75 || (!nearMask[i] && previous >= .2)) scorched++;
    const energy = input * (1 - distance * .54);
    const result = expose(previous, currentWarmth(i, dt), energy, center, distance);
    damage[i] = result.damage;
    warmth[i] = result.warmth;
    lastLit[i] = timeLeft;
    if (previous < HOLE && damage[i] >= HOLE) {
      if (targetMask[i]) fresh = true;
      markChar(x, y, .75);
    }
    else if (previous >= 1.4 && damage[i] > previous) markChar(x, y, dt * .5);
  }
  if (fresh) {
    // 太陽の移動だけでは判定を繰り返さないよう，入力位置の変化も見る。
    const cut = judgeCut(lastCut, {
      time: STAGES[stageIndex].seconds - timeLeft,
      x: cursor.x * SIZE / PAPER_SIZE, y: cursor.z * SIZE / PAPER_SIZE, scale: lineScale,
      fresh, onLine: targetMask[centerIndex], centered: centerMask[centerIndex],
      nearCenter: innerMask[centerIndex], scorch: scorched / illuminated,
    });
    if (cut) showCut(cut);
  }
  smokeClock += dt;
  if (smokeClock > .17 && damage[centerIndex] > .18) {
    smokeClock = 0;
    const puff = smoke.find((item) => !item.sprite.visible) || smoke[0];
    puff.age = 0; puff.drift = (Math.random() - .5) * .18;
    puff.sprite.position.set(spot.x, .13, spot.z); puff.sprite.scale.set(.12, .12, .12); puff.sprite.visible = true;
  }
}

function markChar(x, y, amount) {
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE) continue;
    const distance = Math.hypot(dx, dy);
    if (distance > 3) continue;
    const i = ny * SIZE + nx;
    char[i] = clamp(char[i] + amount * (1 - distance / 4), 0, 1);
  }
}

function stopExposure() {
  endCombo();
  if (pointerBurn || keyboardBurn) cursor.copy(spot);
  preview.visible = pointerBurn = keyboardBurn = false;
  smokeClock = 0;
  if (mode === "playing") paintPaper();
}

function stopPointer(event) {
  if (event?.isPrimary === false || !pointerBurn) return;
  stopExposure();
}

function aimPointer(event) {
  if (mode !== "playing" || shop.open || !event.isPrimary) return;
  const mouse = event.pointerType === "mouse";
  if (!mouse && !canvas.hasPointerCapture(event.pointerId)) return;
  const bounds = canvas.getBoundingClientRect();
  pointer.set(((event.clientX - bounds.left) / bounds.width) * 2 - 1, -((event.clientY - bounds.top) / bounds.height) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -.052), new THREE.Vector3());
  if (!hit || Math.max(Math.abs(hit.x), Math.abs(hit.z)) > PAPER_SIZE / 2) {
    stopPointer(event);
    return;
  }
  cursor.set(clamp(hit.x, -1.75, 1.75), .15, clamp(hit.z, -1.75, 1.75));
  holdOffset.copy(lightOffset);
  pointerBurn = true;
  keyboardBurn = false;
  preview.visible = event.pointerType === "touch";
}

canvas.addEventListener("pointerdown", (event) => {
  if (mode !== "playing" || !event.isPrimary || event.button !== 0) return;
  event.preventDefault();
  if (event.pointerType !== "mouse") canvas.setPointerCapture(event.pointerId);
  aimPointer(event);
});
canvas.addEventListener("pointermove", aimPointer);
canvas.addEventListener("pointerup", event => {
  if (event.pointerType !== "mouse") stopPointer(event);
});
for (const type of ["pointerleave", "pointercancel", "lostpointercapture"]) {
  canvas.addEventListener(type, stopPointer);
}
window.addEventListener("blur", stopExposure);
canvas.addEventListener("keydown", (event) => {
  if (mode !== "playing") return;
  if (event.key.startsWith("Arrow") || event.code === "Space") stopPointer();
  const step = event.shiftKey ? .035 : .075;
  if (event.key === "ArrowLeft") cursor.x = clamp(cursor.x - step, -1.75, 1.75);
  else if (event.key === "ArrowRight") cursor.x = clamp(cursor.x + step, -1.75, 1.75);
  else if (event.key === "ArrowUp") cursor.z = clamp(cursor.z - step, -1.75, 1.75);
  else if (event.key === "ArrowDown") cursor.z = clamp(cursor.z + step, -1.75, 1.75);
  else if (event.code === "Space") {
    if (!keyboardBurn) holdOffset.copy(lightOffset);
    keyboardBurn = true;
  }
  else return;
  event.preventDefault();
});
canvas.addEventListener("keyup", (event) => { if (event.code === "Space" && keyboardBurn) { stopExposure(); event.preventDefault(); } });


function renderHistory(stage) {
  const records = progress.history?.[stage.shape] ?? [];
  const rows = ["前回", "2回前"].map((label, index) => {
    const row = document.createElement("tr");
    const heading = document.createElement("th");
    heading.scope = "row";
    heading.textContent = label;
    row.append(heading);
    const record = records[index];
    if (!record) {
      const cell = row.insertCell();
      cell.colSpan = 5;
      cell.textContent = "記録なし";
    } else {
      const {cleared, coverage, match, clean, coins} = record;
      row.insertCell().textContent = cleared ? "クリア" : "失敗";
      if (cleared) row.className = "cleared";
      for (const value of [coverage, match, clean]) row.insertCell().textContent = value + "%";
      row.insertCell().textContent = "+" + coins;
    }
    return row;
  });
  $("history-rows").replaceChildren(...rows);
}

function updateStageUI() {
  const stage = STAGES[stageIndex];
  $("wallet").textContent = progress.coins === MAX_COINS ? "MAX" : progress.coins.toLocaleString("ja-JP");
  $("debug-badge").hidden = !progress.debug;
  $("stage-index").textContent = `${String(stageIndex + 1).padStart(2, "0")} / ${String(STAGES.length).padStart(2, "0")}`;
  $("stage-name").textContent = stage.name;
  renderHistory(stage);
  $("scene-instruction").textContent = stage.sections
    ? "太陽の光を表す「曦」を一画ずつなぞろう。全体の 70% と，各部の 60% で完成。"
    : window.matchMedia("(pointer: coarse)").matches
    ? "指で点線をゆっくりなぞろう。離すと余熱が冷め，開いた穴は残るよ。"
    : "クリックせずに点線をゆっくりなぞろう。紙から離すと余熱が冷め，穴は残るよ。";
  $("equipped-name").textContent = currentLens.name;
  $("time-label").textContent = formatTime(timeLeft);
}

function showMode(next) {
  mode = document.body.dataset.mode = next;
  gauge.hidden = true;
  $("cut-grade").hidden = true;
  stopExposure();
  $("start-overlay").hidden = mode !== "ready";
  $("playing").hidden = mode !== "playing";
  $("pause-overlay").hidden = mode !== "paused";
  $("result-overlay").hidden = mode !== "result";
  canvas.tabIndex = mode === "playing" ? 0 : -1;
  const focus = { ready:"start-button", playing:"game-canvas", paused:"resume-button", result:$("result-button").hidden ? "retry-result-button" : "result-button" };
  if (document.activeElement !== document.body || mode !== "ready") $(focus[mode]).focus({ preventScroll:true });
}

function renderStageList() {
  const list = $("stage-list"); list.replaceChildren();
  STAGES.forEach((stage, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `stage-choice${index === stageIndex ? " is-active" : ""}`;
    button.disabled = index > progress.unlocked || mode === "playing" || mode === "paused";
    button.setAttribute("aria-label", `${index + 1}番目のお題 ${stage.name}${index > progress.unlocked ? " 未解放" : ""}`);
    if (index === stageIndex) button.setAttribute("aria-current", "step");
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("viewBox", "20 20 216 216");
    icon.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(icon.namespaceURI, "path");
    path.setAttribute("d", stagePath(stage));
    if (stage.sections) {
      icon.setAttribute("viewBox", "8 8 240 240");
      icon.style.strokeWidth = "9";
    }
    icon.append(path); button.append(icon);
    button.addEventListener("click", () => { stageIndex = index; progress.selected = index; save(); prepareStage(); list.children[index].focus({preventScroll:true}); });
    list.append(button);
  });
}

function prepareStage() {
  timeLeft = STAGES[stageIndex].seconds;
  buildPaper(); updateStageUI();
  // 細かな表情を隠さないよう，顔は左下の輪郭から始める。
  const stage = STAGES[stageIndex];
  const guide = maskFor(new Path2D(stage.outline ?? stagePath(stage)), 2);
  focusRing.scale.setScalar(stage.lineScale ?? 1);
  focusGlow.scale.setScalar(stage.lineScale ?? 1);
  const column = stage.sections ? 116 : stage.partPercent ? 81 : SIZE / 2;
  let row = SIZE - 1;
  while (row > 0 && !guide[row * SIZE + column]) row--;
  cursor.set((column / SIZE - .5) * PAPER_SIZE, .15, (row / SIZE - .5) * PAPER_SIZE);
  $("start-button").disabled = false;
  showMode("ready");
  renderStageList();
  updateSun(0); updateHud();
}

function startStage() {
  lastFrame = performance.now();
  showMode("playing");
}

function pauseStage() {
  if (mode === "playing") showMode("paused");
}

function resumeStage() {
  if (mode !== "paused") return;
  lastFrame = performance.now();
  showMode("playing");
}

function finishStage() {
  if (mode !== "playing") return;
  paintPaper();
  const result = scorePaper(damage, targetMask, nearMask, timeLeft, stageIndex, parts, lastCut.bonus);
  progress = recordAttempt(progress, stageIndex, result);
  $("result-kicker").textContent = result.cleared ? "STAGE CLEAR" : "TRY AGAIN";
  $("result-title").textContent = result.cleared ? (stageIndex === STAGES.length - 1 ? "全ステージ制覇！" : "きれいに焼けた！") : timeLeft <= 0 ? "時間切れ" : "あと一歩！";
  $("result-description").textContent = result.cleared
    ? `基本 ${result.base} · 形 ${result.shapeBonus} · 焦げなし ${result.cleanBonus} · 時間 ${result.timeBonus}\n判定 +${result.cutBonus} コイン`
    : result.missingParts ? `${result.nextPart}の線を ${result.partPercent}% 以上焼こう。残り ${result.missingParts} か所。`
    : result.coverage < .7 ? `切り抜き ${Math.floor(result.coverage * 100)}%。点線の 70% 以上を焼こう。` : "線の外に穴が多すぎたよ。点線に光を合わせよう。";
  $("result-match").textContent = `${result.match}%`;
  $("result-clean").textContent = `${result.clean}%`;
  $("result-coins").textContent = result.cleared && progress.coins === MAX_COINS ? "MAX" : `+${result.coins}`;
  $("result-button").hidden = !result.cleared;
  $("result-button").textContent = stageIndex === STAGES.length - 1 ? "もう一周遊ぶ " : "次のステージへ ";
  $("retry-result-button").className = result.cleared ? "quiet" : "primary";
  updateStageUI(); showMode("result");
  save();
}

function updateHud() {
  $("time-label").textContent = formatTime(timeLeft);
  const score = scorePaper(damage, targetMask, nearMask, timeLeft, stageIndex, parts);
  $("progress-label").textContent = `${Math.floor(score.coverage * 100)}%`;
  $("progress-bar").style.width = `${score.coverage * 100}%`;
  $("goal").textContent = score.cleared ? "クリア可能！ 判定でコインを獲得" : score.missingParts ? `全体 70%・各部 ${score.partPercent}%　残り ${score.missingParts}（${score.nextPart}）` : score.coverage >= .7 ? "線の外に穴が多すぎます" : "点線の 70% 以上を正確に切り抜こう";
  $("finish-button").classList.toggle("ready", score.cleared);
  $("sun-bar").style.width = `${sunStrength / 1.25 * 100}%`;
  const duration = STAGES[stageIndex].seconds;
  if (lastCut.combo && duration - timeLeft - lastCut.time >= COMBO_TIMEOUT) endCombo();
  const soon = daylight(duration - timeLeft + 2, duration);
  const direction = sky.east > .3 ? "東" : sky.east < -.3 ? "西" : "南";
  const weather = sky.shade > .72 ? "雲の中" : sky.shade > .1 ? "薄曇り" : "晴れ";
  $("sun-state").textContent = `${direction}・${weather}`;
  $("speed").textContent = sky.shade > .36 ? "ゆっくり" : soon.shade > .4 ? "雲が来るよ" : sunStrength > 1.1 ? "少し速めに" : sunStrength < .82 ? "ゆっくり" : "一定の速さで";
  $("sun-bar").style.backgroundColor = sky.shade > .36 ? "#547bb0" : "#ffac00";

}

function renderShop() {
  $("shop-wallet").textContent = progress.coins.toLocaleString("ja-JP");
  const list = $("shop-list"); list.replaceChildren();
  for (const lens of LENSES) {
    const owned = progress.owned.includes(lens.id), equipped = progress.equipped === lens.id;
    const row = document.createElement("div"); row.className = `shop-item${equipped ? " is-equipped" : ""}`;
    row.dataset.lens = lens.id;
    row.style.setProperty("--lens-color", `#${lens.color.toString(16).padStart(6, "0")}`);
    const icon = document.createElement("span"); icon.className = "shop-item-icon";
    icon.setAttribute("aria-hidden", "true");
    const info = document.createElement("div");
    const name = document.createElement("strong"); name.textContent = lens.name;
    const detail = document.createElement("p"); detail.textContent = lens.detail;
    const specs = document.createElement("div"); specs.className = "shop-specs";
    for (const [label, value] of [["焦点の幅", lens.radius / maxRadius], ["火力", lens.power / maxPower]]) {
      const line = document.createElement("span"); line.textContent = label;
      const track = document.createElement("i");
      const fill = document.createElement("b"); fill.style.width = `${Math.round(value * 100)}%`;
      track.append(fill); line.append(track); specs.append(line);
    }
    const price = document.createElement("small"); price.textContent = owned ? "購入済み" : `${lens.price} コイン`;
    info.append(name, detail, specs, price);
    const button = document.createElement("button"); button.type = "button";
    button.textContent = equipped ? "装備中" : owned ? "装備する" : "購入する";
    button.disabled = equipped || (!owned && progress.coins < lens.price);
    button.addEventListener("click", () => {
      if (!progress.owned.includes(lens.id)) {
        if (progress.coins < lens.price) return;
        progress.coins -= lens.price; progress.owned.push(lens.id);
      }
      equipLens(lens);
      save(); updateStageUI(); renderShop();
    });
    row.append(icon, info, button); list.append(row);
  }
}

const lensBounds = {};
function resize() {
  const bounds = canvas.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;
  renderer.setSize(bounds.width, bounds.height, false);
  camera.aspect = bounds.width / bounds.height;
  camera.fov = 34;
  const distance = 7.6 / Math.min(camera.aspect, 1);
  camera.position.set(0, distance * .9659, distance * .2588);
  camera.lookAt(0, .05, 0); camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const edge = (x, y) => {
    raycaster.setFromCamera(new THREE.Vector2(x, y), camera);
    return raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.21), new THREE.Vector3());
  };
  lensBounds.back = edge(0, 1).z + .41;
  lensBounds.front = edge(0, -1).z - .41;
  lensBounds.side = edge(1, -1).x - .41;
  // setSize で描画バッファが消えるため，次のフレームを待たずに紙を描き直す。
  if (basePixels) renderer.render(scene, camera);
}
new ResizeObserver(resize).observe(canvas); resize();
document.addEventListener("visibilitychange", () => { lastFrame = performance.now(); if (document.hidden) stopExposure(); });
$("start-button").addEventListener("click", startStage);
$("finish-button").addEventListener("click", finishStage);
$("restart-button").addEventListener("click", prepareStage);
$("pause-button").addEventListener("click", pauseStage);
$("resume-button").addEventListener("click", resumeStage);
window.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || shop.open) return;
  if (mode === "playing") pauseStage();
  else if (mode === "paused") resumeStage();
});
$("choose").addEventListener("click", prepareStage);
$("retry-result-button").addEventListener("click", () => { prepareStage(); startStage(); });
$("result-button").addEventListener("click", () => { stageIndex = stageIndex === STAGES.length - 1 ? 0 : stageIndex + 1; progress.selected = stageIndex; save(); prepareStage(); });
const shop = $("shop-dialog");
function openShop() { stopExposure(); $("cut-grade").hidden = true; renderShop(); shop.showModal(); }
$("shop-button").addEventListener("click", openShop);
shop.addEventListener("close", () => { if (mode === "playing") canvas.focus({preventScroll:true}); });
$("shop-close").addEventListener("click", () => shop.close());
shop.addEventListener("click", (event) => { if (event.target === shop) shop.close(); });

const debugPresses = [];
let debugTimer;
window.addEventListener("blur", () => { debugPresses.length = 0; });
window.addEventListener("keydown", event => {
  if (event.repeat) return;
  const editable = event.target.isContentEditable || event.target.closest?.("input,textarea,select,[role=textbox]");
  if (event.key.toLowerCase() !== "d" || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.isComposing || editable) {
    debugPresses.length = 0;
    return;
  }
  const now = performance.now();
  while (debugPresses.length && now - debugPresses[0] > 12_000) debugPresses.shift();
  debugPresses.push(now);
  if (debugPresses.length < 22) return;
  debugPresses.length = 0;
  progress = normalizeProgress({ ...progress, debug: true });
  save();
  updateStageUI();
  renderStageList();
  if (shop.open) renderShop();
  const notice = $("debug-notice");
  (shop.open ? shop : document.body).append(notice);
  notice.hidden = false;
  clearTimeout(debugTimer);
  debugTimer = setTimeout(() => { notice.hidden = true; }, 2600);
});

prepareStage();
function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = document.hidden ? 0 : Math.max(0, (now - lastFrame) / 1000);
  lastFrame = now;
  if (mode === "playing" && !shop.open && elapsed) {
    timeLeft = Math.max(0, timeLeft - elapsed);
    if (timeLeft === 0) finishStage();
  }
  updateSun(elapsed);
  for (const puff of smoke) {
    if (!puff.sprite.visible) continue;
    puff.age += Math.min(elapsed, .07);
    if (puff.age > .75) { puff.sprite.visible = false; continue; }
    puff.sprite.position.y += elapsed * .35;
    puff.sprite.position.x += puff.drift * elapsed;
    const size = .12 + puff.age * .34;
    puff.sprite.scale.set(size, size, size);
    puff.sprite.material.opacity = .38 * (1 - puff.age / .75);
  }
  if (now - lastTexture > 65 && mode === "playing" && !shop.open && lastExposure - timeLeft < COOL_SECONDS + .15) { paintPaper(); lastTexture = now; }
  if (now - lastHud > 160 && mode === "playing" && !shop.open) {
    lastHud = now; updateHud();
  }
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

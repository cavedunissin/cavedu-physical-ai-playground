import * as T from 'three';
import { ColladaLoader } from 'three/addons/loaders/ColladaLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const $ = id => document.getElementById(id);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

const objects = {
  balloon: [0xe97182, 0.64, 0.68, 0.27, 0.14, 0.28],
  berry:   [0xd94156, 0.48, 0.60, 0.55, 0.10, 0.34],
  sponge:  [0xe5bc48, 0.60, 0.48, 0.15, 0.22, 0.85],
  tofu:    [0xece2cc, 0.58, 0.48, 0.45, 0.17, 0.23],
  egg:     [0xf2e0c5, 0.47, 0.67, 0.96, 0.12, 0.13],
  water:   [0x62b9dd, 0.61, 0.54, 0.20, 0.19, 0.45]
};

const grippers = {
  franka:  [0xdce4e7, 1.00, 0.19, 1.00],
  robotiq: [0x536779, 0.78, 0.27, 0.85],
  onrobot: [0x4fa99c, 0.46, 0.39, 0.65],
  festo:   [0x7bb8aa, 0.55, 0.36, 0.72],
  so101:   [0xe2b56f, 1.12, 0.13, 0.80]
};

const CAMERA_VIEWS = {
  iso:   { pos: [3.6, 2.75, 5.2], target: [0.15, 1.1, 0] },
  front: { pos: [0.15, 1.55, 5.8], target: [0.15, 1.1, 0] },
  side:  { pos: [5.6, 1.65, 0.2], target: [0.15, 1.1, 0] }
};

// --- Three.js Dark PBR Studio Scene ---
const scene = new T.Scene();
scene.background = new T.Color(0x0b121b);
scene.fog = new T.FogExp2(0x0b121b, 0.045);

const cam = new T.PerspectiveCamera(40, 1, 0.1, 100);
cam.position.set(...CAMERA_VIEWS.iso.pos);

const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
$('scene').append(renderer.domElement);

// Studio IBL environment map
const pmrem = new T.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
scene.environment = envRT.texture;
scene.environmentIntensity = 0.65;
pmrem.dispose();

let camAnim = null;

const controls = new OrbitControls(cam, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.075;
controls.target.set(...CAMERA_VIEWS.iso.target);
controls.minDistance = 2.2;
controls.maxDistance = 14;
controls.maxPolarAngle = Math.PI * 0.492;
controls.addEventListener('start', () => {
  camAnim = null;
});
controls.update();

// Studio 3-point lighting
scene.add(new T.HemisphereLight(0xe0f2fe, 0x162230, 0.75));

const keyLight = new T.DirectionalLight(0xfff7ed, 2.1);
keyLight.position.set(4.5, 8.0, 5.0);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 22;
const shadowBound = 4.2;
keyLight.shadow.camera.left = -shadowBound;
keyLight.shadow.camera.right = shadowBound;
keyLight.shadow.camera.top = shadowBound;
keyLight.shadow.camera.bottom = -shadowBound;
keyLight.shadow.bias = -0.0004;
keyLight.shadow.normalBias = 0.02;
scene.add(keyLight);

const rimLight = new T.DirectionalLight(0x38bdf8, 1.05);
rimLight.position.set(-5.0, 4.2, -4.5);
scene.add(rimLight);

const fillLight = new T.DirectionalLight(0xcbd5e1, 0.45);
fillLight.position.set(-3.5, 2.8, 4.0);
scene.add(fillLight);

// Matte workbench floor
const floor = new T.Mesh(
  new T.PlaneGeometry(24, 24),
  new T.MeshStandardMaterial({ color: 0x0d1620, roughness: 0.9, metalness: 0.12 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.015;
floor.receiveShadow = true;
scene.add(floor);

// Subtle metric workbench grid
const grid = new T.GridHelper(12, 24, 0x2c465c, 0x162634);
grid.position.y = -0.002;
grid.material.transparent = true;
grid.material.opacity = 0.48;
scene.add(grid);

// Precision circular stage pad under pickup zone
const stagePad = new T.Mesh(
  new T.CylinderGeometry(1.05, 1.12, 0.024, 64),
  new T.MeshStandardMaterial({ color: 0x162230, roughness: 0.45, metalness: 0.55 })
);
stagePad.position.set(0, -0.014, 0);
stagePad.receiveShadow = true;
scene.add(stagePad);

const stageRing = new T.Mesh(
  new T.RingGeometry(1.08, 1.12, 64),
  new T.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35, side: T.DoubleSide })
);
stageRing.rotation.x = -Math.PI / 2;
stageRing.position.set(0, 0.002, 0);
scene.add(stageRing);

// Subtle drop-off target ring at carry destination (x = 0.8)
const dropRing = new T.Mesh(
  new T.RingGeometry(0.40, 0.44, 48),
  new T.MeshBasicMaterial({ color: 0xa9ec70, transparent: true, opacity: 0.32, side: T.DoubleSide })
);
dropRing.rotation.x = -Math.PI / 2;
dropRing.position.set(0.8, 0.002, 0);
scene.add(dropRing);

function animateCameraTo(viewKey) {
  const view = CAMERA_VIEWS[viewKey];
  if (!view) return;
  camAnim = {
    startPos: cam.position.clone(),
    endPos: new T.Vector3(...view.pos),
    startTarget: controls.target.clone(),
    endTarget: new T.Vector3(...view.target),
    t: 0
  };
  document.querySelectorAll('.cam-preset').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.view === viewKey);
  });
}

document.querySelectorAll('.cam-preset').forEach(btn => {
  btn.addEventListener('click', () => animateCameraTo(btn.dataset.view));
});

// --- Simulation State ---
let mesh, geo, rest, points, edges, jaws, rig, mat, kind, profile;
let so101Pivot = null;
let damage = 0, load = 0, gap = 1.8, height = 0, travel = 0, goal = 0;
let held = false, broken = false;
let history = [];
let tick = 0;

const v = (x, y, z) => new T.Vector3(x, y, z);

function enableShadows(obj) {
  obj.traverse(child => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

function box(w, h, d, color, roughness = 0.42, metalness = 0.18) {
  const m = new T.Mesh(
    new T.BoxGeometry(w, h, d),
    new T.MeshStandardMaterial({ color, roughness, metalness })
  );
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function buildRig() {
  if (rig) scene.remove(rig);
  rig = new T.Group();
  scene.add(rig);
  const [col, , pad] = profile;
  const base = box(1.8, 0.22, 0.55, col);
  base.position.y = 1.57;
  rig.add(base);

  const wrist = new T.Mesh(
    new T.CylinderGeometry(0.23, 0.3, 0.4, 24),
    new T.MeshStandardMaterial({ color: col, roughness: 0.38, metalness: 0.28 })
  );
  wrist.position.y = 1.88;
  wrist.castShadow = true;
  wrist.receiveShadow = true;
  rig.add(wrist);

  jaws = [-1, 1].map(sign => {
    const g = new T.Group();
    rig.add(g);
    const finger = box(0.16, 1.04, 0.35, col);
    finger.position.y = 0.92;
    g.add(finger);

    const p = box(pad, 0.52, 0.48, 0x65a79a, 0.62, 0.06);
    p.position.set(-sign * pad / 2, 0.67, 0);
    g.add(p);

    if ($('gripper').value === 'robotiq' || $('gripper').value === 'festo') {
      const joint = box(0.23, 0.23, 0.4, 0x263545, 0.32, 0.45);
      joint.position.y = 1.18;
      g.add(joint);
    }
    return g;
  });
}

let assetEpoch = 0;

async function loadFranka() {
  const epoch = ++assetEpoch;
  if ($('gripper').value !== 'franka') return;
  const root = 'https://raw.githubusercontent.com/frankarobotics/franka_description/main/meshes/robot_ee/franka_hand_white/visual/';
  const loader = new ColladaLoader();
  try {
    const [hand, finger] = await Promise.all([
      loader.loadAsync(root + 'hand.dae'),
      loader.loadAsync(root + 'finger.dae')
    ]);
    if (epoch !== assetEpoch) return;
    const orient = o => {
      o.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
      o.updateMatrixWorld(true);
      return o;
    };
    function fit(o, w, h, d) {
      orient(o);
      const b = new T.Box3().setFromObject(o);
      const sz = b.getSize(new T.Vector3());
      const ct = b.getCenter(new T.Vector3());
      const holder = new T.Group();
      o.position.sub(ct);
      holder.add(o);
      holder.scale.setScalar(
        Math.min(w / Math.max(sz.x, 0.0001), h / Math.max(sz.y, 0.0001), d / Math.max(sz.z, 0.0001))
      );
      enableShadows(holder);
      return holder;
    }
    const body = fit(hand.scene, 1.8, 0.55, 0.9);
    body.position.y = 1.65;
    rig.children.filter(o => o.isMesh).forEach(o => { o.visible = false; });
    rig.add(body);
    jaws.forEach((j, i) => {
      const f = fit(finger.scene.clone(true), 0.42, 1.04, 0.55);
      f.position.y = 0.85;
      if (i === 1) f.rotation.y = Math.PI;
      j.children.forEach(o => { o.visible = false; });
      j.add(f);
    });
    $('assetstatus').textContent = 'Franka 原廠白色 Hand / finger DAE 已載入（視覺比例近似，碰撞仍使用教學模型）';
  } catch (e) {
    if (epoch === assetEpoch) $('assetstatus').textContent = '原廠模型載入失敗，保留程序化夾爪';
  }
}

async function loadSO101() {
  const epoch = ++assetEpoch;
  if ($('gripper').value !== 'so101') return;
  const root = 'https://raw.githubusercontent.com/TheRobotStudio/SO-ARM100/main/Simulation/SO101/assets/';
  const loader = new STLLoader();
  try {
    const [folGeo, jawGeo] = await Promise.all([
      loader.loadAsync(root + 'wrist_roll_follower_so101_v1.stl'),
      loader.loadAsync(root + 'moving_jaw_so101_v1.stl')
    ]);
    if (epoch !== assetEpoch) return;
    const S = 12;
    const matBody = new T.MeshStandardMaterial({ color: 0xe2b56f, roughness: 0.42, metalness: 0.14 });
    const matJaw = new T.MeshStandardMaterial({ color: 0xd9a44f, roughness: 0.42, metalness: 0.14 });
    const toScene = o => {
      const holder = new T.Group();
      const inner = new T.Group();
      inner.rotation.x = -Math.PI / 2;
      inner.add(o);
      holder.add(inner);
      holder.scale.setScalar(S);
      enableShadows(holder);
      return holder;
    };
    const fol = new T.Mesh(folGeo, matBody);
    fol.rotation.x = -Math.PI;
    fol.position.set(0, -0.0002, 0.0009);
    const folHolder = toScene(fol);
    folHolder.position.set(0.03, 1.62, 0);
    rig.add(folHolder);

    const jaw = new T.Mesh(jawGeo, matJaw);
    jaw.position.z = 0.0189;
    const jawInner = new T.Group();
    jawInner.rotation.x = Math.PI / 2;
    jawInner.position.set(0.0202, 0.0188, -0.0234);
    jawInner.add(jaw);
    so101Pivot = new T.Group();
    so101Pivot.position.set(0.0202 * S + 0.03, 1.62 + 0.0234 * S, 0.0188 * S);
    const jawHolder = toScene(jawInner);
    jawHolder.position.set(-0.0202 * S, -0.0234 * S, -0.0188 * S);
    so101Pivot.add(jawHolder);
    rig.add(so101Pivot);

    rig.children.filter(o => o.isMesh).forEach(o => { o.visible = false; });
    jaws.forEach(j => j.children.forEach(o => { o.visible = false; }));
    $('assetstatus').textContent = 'SO-101 官方 STL 已載入（Wrist Roll Follower 固定顎＋Moving Jaw，Apache-2.0；碰撞仍使用教學模型）';
  } catch (e) {
    if (epoch === assetEpoch) $('assetstatus').textContent = 'SO-101 模型載入失敗，保留程序化夾爪';
  }
}

function syncModePill() {
  const pill = $('mode-pill');
  if (!pill || pill.classList.contains('hand')) return;
  pill.textContent = $('mode').value === 'force' ? '力回授' : '手動開合';
}

function init() {
  so101Pivot = null;
  kind = $('target').value;
  profile = grippers[$('gripper').value];
  const [, rx, ry] = objects[kind];
  if (mesh) {
    scene.remove(mesh);
    geo.dispose();
    mat.dispose();
  }
  geo = new T.SphereGeometry(1, 24, 16);
  const a = geo.attributes.position;
  rest = [];
  points = [];
  for (let i = 0; i < a.count; i++) {
    const p = v(a.getX(i), a.getY(i), a.getZ(i));
    if (kind === 'sponge' || kind === 'tofu') {
      p.set(
        Math.sign(p.x) * Math.pow(Math.abs(p.x), 0.32),
        Math.sign(p.y) * Math.pow(Math.abs(p.y), 0.32),
        Math.sign(p.z) * Math.pow(Math.abs(p.z), 0.32)
      );
    }
    if (kind === 'berry') {
      const q = 0.78 + 0.22 * p.y;
      p.x *= q;
      p.z *= q;
    }
    p.multiply(v(rx, ry, rx * 0.83));
    rest.push(p);
    points.push(p.clone());
  }
  edges = [];
  const seen = new Set();
  const idx = geo.index.array;
  for (let i = 0; i < idx.length; i += 3) {
    for (const [ia, ib] of [[idx[i], idx[i + 1]], [idx[i + 1], idx[i + 2]], [idx[i + 2], idx[i]]]) {
      const k = Math.min(ia, ib) + ':' + Math.max(ia, ib);
      if (!seen.has(k)) {
        seen.add(k);
        const d = rest[ia].distanceTo(rest[ib]);
        if (d > 0.00001) edges.push([ia, ib, d]);
      }
    }
  }
  geo.setAttribute('color', new T.BufferAttribute(new Float32Array(a.count * 3), 3));
  mat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: kind === 'water' || kind === 'balloon' ? 0.28 : 0.56,
    metalness: 0.04
  });
  mesh = new T.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);

  gap = 1.8;
  height = travel = goal = damage = load = 0;
  held = broken = false;
  history = [];
  $('force').value = 0;
  $('fv').value = 0;
  $('results').textContent = '';
  buildRig();
  $('assetstatus').textContent = '程序化夾爪';
  syncModePill();
  loadFranka();
  loadSO101();
  drawPlot();
}

function predict(f, g, fr) {
  const o = objects[kind];
  const p = grippers[g];
  const stress = (f / 100) * p[1];
  const support = (f / 100) * fr * p[3];
  return { stress, success: stress < o[5] && support >= o[4] };
}

function best(g) {
  const safe = [];
  for (let f = 1; f <= 100; f++) {
    if (predict(f, g, +$('friction').value).success) safe.push(f);
  }
  return safe.length ? safe[Math.floor(safe.length / 2)] : null;
}

function step() {
  const [color, rx, ry, stiff, weight, limit] = objects[kind];
  const [, stressScale, pad, supportScale] = profile;
  const f = +$('force').value / 100;
  const fr = +$('friction').value;
  $('fv').value = Math.round(f * 100);

  const boundOf = g => Math.max(0.04, g / 2 - pad);
  const loadTarget = () => clamp((rx - boundOf(gap)) / rx, 0, 1);
  load += (loadTarget() - load) * 0.25;

  const desired = $('mode').value === 'force'
    ? (f <= 0.001 ? 1.8 : gap + clamp((load - f) * 0.25, -0.04, 0.04))
    : 2 * (pad + (rx + 0.08) + f * (0.04 - rx - 0.08));
  gap = clamp(gap + (desired - gap) * 0.35, 0.18, 1.8);
  const bound = boundOf(gap);

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    p.lerp(rest[i], 0.065 * stiff);
    p.x = clamp(p.x, -bound, bound);
  }
  for (let k = 0; k < 4; k++) {
    for (const [i, j, d] of edges) {
      const a = points[i], b = points[j];
      const delta = b.clone().sub(a);
      const len = delta.length();
      if (len > 1e-7) {
        delta.multiplyScalar(((len - d) / len) * 0.22 * stiff);
        a.add(delta);
        b.sub(delta);
      }
    }
    for (const p of points) {
      p.x = clamp(p.x, -bound, bound);
      p.y = Math.max(-ry, p.y);
    }
  }

  load += (loadTarget() - load) * 0.35;
  const stress = load * stressScale;
  damage = clamp(damage + Math.max(0, stress - limit) * 0.045, 0, 1);
  if (damage >= 0.95) broken = true;

  const supported = !broken && load * fr * supportScale >= weight;
  held = supported && goal > 0;
  if (goal > 0 && held) {
    height += (1 - height) * 0.035;
    travel += (0.8 - travel) * 0.02;
  } else {
    height += (0 - height) * 0.07;
    travel += (0 - travel) * 0.07;
  }

  rig.position.set(travel, height, 0);
  jaws[0].position.x = -gap / 2;
  jaws[1].position.x = gap / 2;
  if (so101Pivot) so101Pivot.rotation.z = -(1 - gap / 1.8) * 0.8;
  mesh.position.set(travel, ry + height, 0);

  const a = geo.attributes.position;
  const c = geo.attributes.color;
  const base = new T.Color(color);
  const red = new T.Color(0xff2615);
  let strain = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    strain = Math.max(strain, p.distanceTo(rest[i]));
    a.setXYZ(i, p.x, p.y, p.z);
    const hot = $('heat').checked
      ? clamp(stress * Math.pow(Math.abs(p.x) / Math.max(bound, 0.01), 4) * 2 + damage * 0.45, 0, 1)
      : 0;
    const cc = base.clone().lerp(red, hot);
    c.setXYZ(i, cc.r, cc.g, cc.b);
  }
  a.needsUpdate = c.needsUpdate = true;
  geo.computeVertexNormals();
  mesh.visible = !(broken && kind === 'balloon');

  $('metrics').textContent =
    '接觸負荷 ' + (load * 100).toFixed(1) + ' / 100 ｜ 變形 ' + (strain * 100).toFixed(1) + '（相對值）｜ 損傷 ' + (damage * 100).toFixed(1) + '%\n' +
    (broken ? '物體破損' : goal ? (held ? '成功抬升／搬運' : '夾力不足，滑落或無法抬升') : '調整夾爪後按抬升');

  const simDot = $('sim-dot');
  const simHud = $('sim-hud');
  if (simDot && simHud) {
    simDot.classList.toggle('warn', broken);
    simDot.classList.toggle('live', !broken);
    const stateLabel = broken ? 'DAMAGED' : held ? 'HOLDING' : goal ? 'SLIP' : 'READY';
    simHud.textContent = `${stateLabel} · ${kind.toUpperCase()} · ${$('gripper').value.toUpperCase()}`;
  }

  if (tick++ % 5 === 0) {
    history.push([load, damage, strain]);
    if (history.length > 160) history.shift();
    drawPlot();
  }
}

function drawPlot() {
  const c = $('plot');
  if (!c) return;
  const ctx = c.getContext('2d');
  const w = c.width;
  const h = c.height;
  const padL = 38;
  const padR = 14;
  const padT = 16;
  const padB = 20;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  ctx.clearRect(0, 0, w, h);

  // Subtle dark studio background gradient
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0c1520');
  bg.addColorStop(1, '#081018');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Crisp horizontal & vertical gridlines
  ctx.save();
  ctx.font = '10.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';

  const yTicks = [0, 0.25, 0.5, 0.75, 1.0];
  for (const frac of yTicks) {
    const py = Math.round(padT + (1 - frac) * plotH) + 0.5;
    ctx.strokeStyle = frac === 0 ? 'rgba(148, 184, 209, 0.24)' : 'rgba(148, 184, 209, 0.10)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, py);
    ctx.lineTo(w - padR, py);
    ctx.stroke();

    if (frac === 0 || frac === 0.5 || frac === 1.0) {
      ctx.fillStyle = 'rgba(147, 167, 184, 0.75)';
      ctx.fillText(String(Math.round(frac * 100)), padL - 7, py);
    }
  }

  for (let i = 1; i <= 4; i++) {
    const px = Math.round(padL + (plotW * i) / 5) + 0.5;
    ctx.strokeStyle = 'rgba(148, 184, 209, 0.06)';
    ctx.beginPath();
    ctx.moveTo(px, padT);
    ctx.lineTo(px, padT + plotH);
    ctx.stroke();
  }

  // Series curves with subtle vertical gradient area fill
  const series = [
    { idx: 0, color: '#a9ec70', fillTop: 'rgba(169, 236, 112, 0.22)', fillBot: 'rgba(169, 236, 112, 0.0)' },
    { idx: 2, color: '#38bdf8', fillTop: 'rgba(56, 189, 248, 0.18)', fillBot: 'rgba(56, 189, 248, 0.0)' },
    { idx: 1, color: '#ff697a', fillTop: 'rgba(255, 105, 122, 0.22)', fillBot: 'rgba(255, 105, 122, 0.0)' }
  ];

  if (history.length > 0) {
    const stepX = plotW / 159;
    const baseY = padT + plotH;

    for (const s of series) {
      ctx.beginPath();
      let lastX = padL;
      let lastY = baseY;
      history.forEach((pt, i) => {
        const px = padL + i * stepX;
        const py = baseY - clamp(pt[s.idx], 0, 1) * plotH;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
        lastX = px;
        lastY = py;
      });

      // Area fill
      if (history.length > 1) {
        ctx.save();
        ctx.lineTo(lastX, baseY);
        ctx.lineTo(padL, baseY);
        ctx.closePath();
        const areaGrad = ctx.createLinearGradient(0, padT, 0, baseY);
        areaGrad.addColorStop(0, s.fillTop);
        areaGrad.addColorStop(1, s.fillBot);
        ctx.fillStyle = areaGrad;
        ctx.fill();
        ctx.restore();
      }

      // Stroke line
      ctx.beginPath();
      history.forEach((pt, i) => {
        const px = padL + i * stepX;
        const py = baseY - clamp(pt[s.idx], 0, 1) * plotH;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();

      // Live endpoint dot
      ctx.beginPath();
      ctx.arc(lastX, lastY, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = s.color;
      ctx.fill();
    }
  }
  ctx.restore();
}

// --- Event Bindings ---
$('target').onchange = init;
$('gripper').onchange = init;
$('mode').onchange = syncModePill;
$('reset').onclick = () => {
  init();
  animateCameraTo('iso');
};
$('lift').onclick = () => { goal = 1; };
$('place').onclick = () => {
  goal = 0;
  $('force').value = 0;
  $('fv').value = 0;
};
$('auto').onclick = () => {
  const f = best($('gripper').value);
  $('results').textContent = f === null
    ? '假設模型中無安全夾力區間'
    : '策略搜尋建議 ' + f + ' / 100（安全區間中點）；請觀察實際近似接觸回授';
  if (f !== null) $('force').value = f;
};
$('benchmark').onclick = () => {
  $('results').textContent =
    Object.keys(grippers).map(g => g + ': ' + (best(g) ?? '無安全區間')).join('\n') +
    '\n離散代理模型比較，非實測或訓練結果。';
};

function resize() {
  const el = $('scene');
  if (!el) return;
  const w = Math.max(1, el.clientWidth);
  const h = Math.max(1, el.clientHeight);
  renderer.setSize(w, h, false);
  cam.aspect = w / h;
  cam.updateProjectionMatrix();
}

window.addEventListener('resize', resize);
init();
resize();

let prevFrame = 0;
let simAcc = 0;
const FIXED_DT = 1 / 60;

function frame(t) {
  const rawDt = prevFrame ? (t - prevFrame) / 1000 : FIXED_DT;
  prevFrame = t;
  const dtFrame = Math.min(0.05, Math.max(0, rawDt));

  if (camAnim) {
    camAnim.t = Math.min(1, camAnim.t + dtFrame * 3.0);
    const ease = 1 - Math.pow(1 - camAnim.t, 3);
    cam.position.lerpVectors(camAnim.startPos, camAnim.endPos, ease);
    controls.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, ease);
    if (camAnim.t >= 1) camAnim = null;
  }

  // Fixed 60Hz physics catch-up so PBD & gripper converge at real-time speed even under low-FPS software WebGL
  simAcc = Math.min(simAcc + Math.min(0.25, Math.max(0, rawDt)), 0.25);
  let substeps = 0;
  while (simAcc >= FIXED_DT && substeps < 15) {
    step();
    simAcc -= FIXED_DT;
    substeps++;
  }

  controls.update();
  renderer.render(scene, cam);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

addEventListener('pagehide', () => {
  envRT.dispose();
  renderer.dispose();
});

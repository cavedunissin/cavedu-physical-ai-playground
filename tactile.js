import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const $ = id => document.getElementById(id);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

const SURFACES = {
  screw: {
    name: '螺絲紋',
    mu: 0.62,
    stiffness: 1.0,
    note: '金屬螺牙在矽膠上壓出清晰斜向條紋，具有高咬合摩擦。'
  },
  strawberry: {
    name: '草莓表面',
    mu: 0.42,
    stiffness: 0.72,
    note: '柔韌果面與微凹籽坑（瘦果），過度加壓易造成局部變形。'
  },
  pcb: {
    name: '電路板焊點',
    mu: 0.50,
    stiffness: 1.0,
    note: '焊錫圓頂與 SMD 封裝呈現鮮明 RGB 邊緣法向量對比。'
  },
  glass: {
    name: '光滑玻璃',
    mu: 0.18,
    stiffness: 1.0,
    note: '極低摩擦係數且幾乎無微紋理；關閉防滑控制時極易產生切向滑移！'
  }
};

const CAMERA_VIEWS = {
  iso: { pos: [0.42, 0.30, 0.44], target: [0, 0.08, 0] },
  side: { pos: [0.02, 0.14, 0.52], target: [0, 0.09, 0] },
  close: { pos: [0.22, 0.14, 0.24], target: [0, 0.08, 0] },
  top: { pos: [0.02, 0.54, 0.12], target: [0, 0.06, 0] }
};

// --- Simulation State ---
let running = true;
let autoDemo = false;
let surfaceId = 'screw';
let baseFn = 5.5;
let baseFt = 2.4;
let muScale = 1.0;
let antiSlipEnabled = true;
let showFlow = true;
let ledMode = 'rgb';

let fnBoost = 0;       // Closed-loop anti-slip extra normal force (N)
let pulseFt = 0;       // Decaying transient tangential pull impulse (N)
let slipVel = 0;       // Instantaneous tangential slip speed (mm/s)
let slipDisp = 0;      // Accumulated specimen slip displacement (mm)
let shearStrain = 0;   // Elastic gel tangential shear (mm)
let demoTime = 0;
let camAnim = null;

// Telemetry waveform ring buffer
const HIST_LEN = 160;
const history = {
  fn: new Float32Array(HIST_LEN),
  ft: new Float32Array(HIST_LEN),
  limit: new Float32Array(HIST_LEN),
  slip: new Float32Array(HIST_LEN)
};

// --- GelSight 2D Photometric Stereo Canvas ---
const gelCanvas = $('gelsight');
const gelCtx = gelCanvas.getContext('2d');
const GEL_W = gelCanvas.width;
const GEL_H = gelCanvas.height;
const gelImg = gelCtx.createImageData(GEL_W, GEL_H);

const chartCanvas = $('chart');
const chartCtx = chartCanvas.getContext('2d');

// Precomputed 3 directional LED unit vectors (120 deg spacing, low grazing angle for crisp photometric shading)
const LED_R = normalize3(0.84, 0.0, 0.54);
const LED_G = normalize3(-0.42, 0.73, 0.54);
const LED_B = normalize3(-0.42, -0.73, 0.54);

function normalize3(x, y, z) {
  const m = Math.hypot(x, y, z) || 1;
  return [x / m, y / m, z / m];
}

// Analytical micro-heightfield h(u, v) in [-1, 1]^2
function sampleSurfaceHeight(id, u, v) {
  if (id === 'screw') {
    // Diagonal machined screw thread ridges + subtle secondary flank
    const phase = (u * 5.8 + v * 1.4) * Math.PI * 2;
    const ridge = 0.5 + 0.5 * Math.sin(phase);
    const sharp = Math.pow(ridge, 1.35);
    const micro = 0.06 * Math.sin(phase * 3.0);
    const cylinderEnvelope = Math.max(0, 1 - v * v * 1.15);
    return (0.28 + 0.72 * sharp + micro) * cylinderEnvelope;
  }
  if (id === 'strawberry') {
    // Soft dome with repeating achenes (seed dimples + small seed bump in center)
    const dome = Math.max(0, 1 - (u * u + v * v) * 0.75);
    const gx = u * 4.2;
    const gy = v * 4.2;
    const cellX = gx - Math.round(gx);
    const cellY = gy - Math.round(gy);
    const r2 = cellX * cellX + cellY * cellY;
    const pit = -0.34 * Math.exp(-r2 * 18);
    const seed = 0.22 * Math.exp(-r2 * 65);
    return Math.max(0, dome * (0.72 + pit + seed));
  }
  if (id === 'pcb') {
    // Central SMD IC + two rows of domed solder pads + copper trace ridges
    let h = 0.12;
    // Copper traces
    if (Math.abs(Math.sin(u * 24)) > 0.82 && Math.abs(v) < 0.72) h = Math.max(h, 0.22);
    // Central rectangular SMD IC package
    const dx = Math.abs(u) - 0.34;
    const dy = Math.abs(v) - 0.24;
    const chipMask = clamp(1 - Math.max(dx, dy) * 16, 0, 1);
    h = Math.max(h, 0.12 + 0.68 * chipMask);
    // 2x4 domed solder balls
    for (const sy of [-0.52, 0.52]) {
      for (const sx of [-0.54, -0.18, 0.18, 0.54]) {
        const d2 = (u - sx) * (u - sx) + (v - sy) * (v - sy);
        if (d2 < 0.025) {
          h = Math.max(h, 0.15 + 0.82 * Math.sqrt(Math.max(0, 1 - d2 / 0.025)));
        }
      }
    }
    return h;
  }
  // Smooth glass prism: flat plateau with subtle beveled edge
  const edge = clamp(1 - Math.max(Math.abs(u) - 0.68, Math.abs(v) - 0.68) * 9, 0, 1);
  return 0.45 * edge + 0.015 * Math.sin(u * 9 + v * 7);
}

function renderGelSight(fnEff, ftEff, slipRate) {
  const indent = clamp(fnEff / 11.0, 0, 1.15);
  const shiftU = (slipDisp * 0.045) % 2;
  const data = gelImg.data;
  const eps = 2.0 / GEL_W;

  // Heightmap cache for central differences
  const half = GEL_W / 2;
  const invHalf = 1 / half;

  for (let py = 0; py < GEL_H; py++) {
    const v = (py - half) * invHalf;
    const v2 = v * v;
    for (let px = 0; px < GEL_W; px++) {
      const u = (px - half) * invHalf;
      const r2 = u * u + v2;
      const idx = (py * GEL_W + px) * 4;

      if (r2 > 0.98) {
        // Dark sensor housing bezel outside circular gel window
        data[idx] = 8;
        data[idx + 1] = 14;
        data[idx + 2] = 22;
        data[idx + 3] = 255;
        continue;
      }

      const contactMask = Math.max(0, 1 - r2) * indent;
      const su = u + shiftU;
      const hC = sampleSurfaceHeight(surfaceId, su, v) * contactMask;

      if (ledMode === 'height') {
        const t = clamp(hC * 1.15, 0, 1);
        data[idx] = Math.round(255 * clamp(2 * t - 0.3, 0, 1));
        data[idx + 1] = Math.round(215 * Math.sin(Math.PI * t) + 25);
        data[idx + 2] = Math.round(230 * (1 - t));
        data[idx + 3] = 255;
      } else {
        const hX = sampleSurfaceHeight(surfaceId, su + eps, v) * Math.max(0, 1 - ((u + eps) * (u + eps) + v2)) * indent;
        const hY = sampleSurfaceHeight(surfaceId, su, v + eps) * Math.max(0, 1 - (u * u + (v + eps) * (v + eps))) * indent;
        const gx = (hX - hC) / eps * 0.65;
        const gy = (hY - hC) / eps * 0.65;
        const [nx, ny, nz] = normalize3(-gx, -gy, 1.0);

        const dR = Math.max(0, nx * LED_R[0] + ny * LED_R[1] + nz * LED_R[2]);
        const dG = Math.max(0, nx * LED_G[0] + ny * LED_G[1] + nz * LED_G[2]);
        const dB = Math.max(0, nx * LED_B[0] + ny * LED_B[1] + nz * LED_B[2]);

        // Ambient gray reflective elastomer + vibrant RGB photometric LED illumination
        const vignette = 0.72 + 0.28 * Math.sqrt(Math.max(0, 1 - r2));
        const rCol = (38 + 215 * Math.pow(dR, 1.15)) * vignette;
        const gCol = (42 + 210 * Math.pow(dG, 1.15)) * vignette;
        const bCol = (48 + 215 * Math.pow(dB, 1.15)) * vignette;

        data[idx] = clamp(Math.round(rCol), 0, 255);
        data[idx + 1] = clamp(Math.round(gCol), 0, 255);
        data[idx + 2] = clamp(Math.round(bCol), 0, 255);
        data[idx + 3] = 255;
      }
    }
  }

  gelCtx.putImageData(gelImg, 0, 0);

  // Subtle circular sensor ring
  gelCtx.strokeStyle = 'rgba(148, 184, 209, 0.35)';
  gelCtx.lineWidth = 1.5;
  gelCtx.beginPath();
  gelCtx.arc(half, half, half - 2, 0, Math.PI * 2);
  gelCtx.stroke();

  // 9x9 Silicone Marker Array & Tangential Optical-Flow Vectors
  const gridN = 9;
  const step = (GEL_W - 44) / (gridN - 1);
  const arrowScale = clamp(shearStrain * 5.2 + slipRate * 1.6, 0, 26);

  for (let iy = 0; iy < gridN; iy++) {
    for (let ix = 0; ix < gridN; ix++) {
      const mx = 22 + ix * step;
      const my = 22 + iy * step;
      const nu = (mx - half) * invHalf;
      const nv = (my - half) * invHalf;
      const r2 = nu * nu + nv * nv;
      if (r2 > 0.84) continue;

      // Radial outward expansion from normal indentation + tangential shear/slip flow
      const radialExp = indent * 3.8 * (1 - r2);
      const dx = nu * radialExp + arrowScale * (0.65 + 0.35 * (1 - r2));
      const dy = nv * radialExp + (slipRate > 0.4 ? Math.sin(mx * 0.2 + demoTime * 18) * 1.2 : 0);

      // Black marker dot on elastomer membrane
      gelCtx.fillStyle = 'rgba(7, 11, 16, 0.82)';
      gelCtx.beginPath();
      gelCtx.arc(mx + dx * 0.35, my + dy * 0.35, 2.3, 0, Math.PI * 2);
      gelCtx.fill();

      if (showFlow && Math.hypot(dx, dy) > 1.2) {
        const color = slipRate > 1.0 ? '#f87171' : slipRate > 0.15 ? '#f59e0b' : '#a9ec70';
        const ex = mx + dx;
        const ey = my + dy;
        gelCtx.strokeStyle = color;
        gelCtx.lineWidth = 1.4;
        gelCtx.beginPath();
        gelCtx.moveTo(mx, my);
        gelCtx.lineTo(ex, ey);
        const ang = Math.atan2(dy, dx);
        gelCtx.moveTo(ex, ey);
        gelCtx.lineTo(ex - 4.2 * Math.cos(ang - 0.5), ey - 4.2 * Math.sin(ang - 0.5));
        gelCtx.moveTo(ex, ey);
        gelCtx.lineTo(ex - 4.2 * Math.cos(ang + 0.5), ey - 4.2 * Math.sin(ang + 0.5));
        gelCtx.stroke();
      }
    }
  }

  // Corner optical HUD tag
  gelCtx.fillStyle = 'rgba(8, 14, 22, 0.76)';
  gelCtx.fillRect(8, 8, 134, 18);
  gelCtx.fillStyle = '#eef4f8';
  gelCtx.font = '600 10px monospace';
  gelCtx.fillText(
    (ledMode === 'rgb' ? 'RGB STEREO' : 'HEIGHTMAP') + ' · ' + (fnEff > 0.2 ? 'CONTACT' : 'AIR'),
    14,
    20
  );
}

function renderChart() {
  const W = chartCanvas.width;
  const H = chartCanvas.height;
  chartCtx.fillStyle = '#081018';
  chartCtx.fillRect(0, 0, W, H);

  // Horizontal gridlines (0, 5, 10, 15, 20 N)
  chartCtx.strokeStyle = 'rgba(148, 184, 209, 0.12)';
  chartCtx.lineWidth = 1;
  chartCtx.fillStyle = '#7c92a6';
  chartCtx.font = '10px monospace';
  for (let val = 0; val <= 20; val += 5) {
    const y = H - 16 - ((H - 28) * val) / 20;
    chartCtx.beginPath();
    chartCtx.moveTo(34, y);
    chartCtx.lineTo(W - 8, y);
    chartCtx.stroke();
    chartCtx.fillText(val + 'N', 6, y + 3);
  }

  const plotLine = (arr, color, scaleMax, dashed = false) => {
    chartCtx.save();
    chartCtx.strokeStyle = color;
    chartCtx.lineWidth = 2;
    if (dashed) chartCtx.setLineDash([5, 4]);
    chartCtx.beginPath();
    for (let i = 0; i < HIST_LEN; i++) {
      const x = 34 + ((W - 44) * i) / (HIST_LEN - 1);
      const y = H - 16 - ((H - 28) * clamp(arr[i] / scaleMax, 0, 1));
      if (i === 0) chartCtx.moveTo(x, y);
      else chartCtx.lineTo(x, y);
    }
    chartCtx.stroke();
    chartCtx.restore();
  };

  plotLine(history.limit, '#f59e0b', 20, true);
  plotLine(history.fn, '#a9ec70', 20, false);
  plotLine(history.ft, '#38bdf8', 20, false);
  plotLine(history.slip, '#f87171', 12, false);
}

// --- Three.js PBR Studio Scene ---
let renderer;
let camera;
let orbit;
let threeScene;
let fingertipGroup;
let gelPadMesh;
let gelPadBasePos;
let specimenStage;
let specimenMeshes = {};
let fnArrow;
let ftArrow;

function initThree() {
  const sceneCanvas = $('scene');
  threeScene = new THREE.Scene();
  threeScene.background = new THREE.Color(0x0b121b);
  threeScene.fog = new THREE.FogExp2(0x0b121b, 0.55);

  camera = new THREE.PerspectiveCamera(38, sceneCanvas.clientWidth / Math.max(1, sceneCanvas.clientHeight), 0.01, 20);
  camera.position.set(...CAMERA_VIEWS.iso.pos);

  try {
    renderer = new THREE.WebGLRenderer({ canvas: sceneCanvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(sceneCanvas.clientWidth || 800, sceneCanvas.clientHeight || 480, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  } catch (e) {
    $('status').textContent = 'WebGL 不可用，仍可使用 2D GelSight 視觸覺與防滑模擬';
    return;
  }

  const pmrem = new THREE.PMREMGenerator(renderer);
  threeScene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  orbit = new OrbitControls(camera, renderer.domElement);
  orbit.enableDamping = true;
  orbit.dampingFactor = 0.06;
  orbit.target.set(...CAMERA_VIEWS.iso.target);
  orbit.minDistance = 0.16;
  orbit.maxDistance = 1.6;
  orbit.maxPolarAngle = Math.PI * 0.49;

  // 3-Point Studio Lighting
  const key = new THREE.DirectionalLight(0xfff6e8, 2.2);
  key.position.set(0.8, 1.4, 0.9);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 0.1;
  key.shadow.camera.far = 4;
  key.shadow.camera.left = -0.6;
  key.shadow.camera.right = 0.6;
  key.shadow.camera.top = 0.6;
  key.shadow.camera.bottom = -0.6;
  key.shadow.bias = -0.0005;
  threeScene.add(key);

  const rim = new THREE.DirectionalLight(0x38bdf8, 1.1);
  rim.position.set(-0.9, 0.7, -0.6);
  threeScene.add(rim);

  const fill = new THREE.HemisphereLight(0xcbe6ff, 0x16202c, 0.7);
  threeScene.add(fill);

  // Dark Matte Studio Workbench + Circular Pad + Metric Grid
  const bench = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 4),
    new THREE.MeshStandardMaterial({ color: 0x0d1620, roughness: 0.85, metalness: 0.1 })
  );
  bench.rotation.x = -Math.PI / 2;
  bench.receiveShadow = true;
  threeScene.add(bench);

  const grid = new THREE.GridHelper(2.0, 24, 0x264057, 0x152230);
  grid.position.y = 0.001;
  threeScene.add(grid);

  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.25, 0.008, 48),
    new THREE.MeshStandardMaterial({ color: 0x13202e, roughness: 0.55, metalness: 0.35 })
  );
  pad.position.y = 0.004;
  pad.receiveShadow = true;
  threeScene.add(pad);

  const padRing = new THREE.Mesh(
    new THREE.RingGeometry(0.235, 0.242, 48),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.45 })
  );
  padRing.rotation.x = -Math.PI / 2;
  padRing.position.y = 0.009;
  threeScene.add(padRing);

  // --- Linear Shear Specimen Stage ---
  specimenStage = new THREE.Group();
  specimenStage.position.y = 0.008;
  threeScene.add(specimenStage);

  const stageBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.024, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x1e2c3a, roughness: 0.4, metalness: 0.65 })
  );
  stageBase.position.y = 0.012;
  stageBase.castShadow = true;
  stageBase.receiveShadow = true;
  specimenStage.add(stageBase);

  buildSpecimens();

  // --- Articulated GelSight Tactile Fingertip Assembly ---
  fingertipGroup = new THREE.Group();
  fingertipGroup.position.set(0, 0.13, 0);
  threeScene.add(fingertipGroup);

  const chassisMat = new THREE.MeshStandardMaterial({ color: 0x24313f, roughness: 0.32, metalness: 0.72 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xa9ec70, roughness: 0.35, metalness: 0.3 });

  // Vertical actuator rod
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.24, 24), chassisMat);
  rod.position.y = 0.16;
  rod.castShadow = true;
  fingertipGroup.add(rod);

  // Sensor camera housing body
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.068, 0.088), chassisMat);
  housing.position.y = 0.044;
  housing.castShadow = true;
  fingertipGroup.add(housing);

  // Accent collar
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.008, 0.092), accentMat);
  collar.position.y = 0.068;
  fingertipGroup.add(collar);

  // Translucent acrylic lightguide block
  const acrylic = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.042, 0.016, 32),
    new THREE.MeshPhysicalMaterial({ color: 0xdbeafe, roughness: 0.08, transmission: 0.72, transparent: true, opacity: 0.78 })
  );
  acrylic.position.y = 0.002;
  fingertipGroup.add(acrylic);

  // 3 Glowing Directional RGB LED Strips around perimeter
  const ledColors = [0xff3b3b, 0x39ff7a, 0x3b82ff];
  for (let i = 0; i < 3; i++) {
    const ang = (i * Math.PI * 2) / 3;
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.022, 0.007, 0.006),
      new THREE.MeshBasicMaterial({ color: ledColors[i] })
    );
    led.position.set(Math.cos(ang) * 0.043, 0.002, Math.sin(ang) * 0.043);
    led.rotation.y = -ang + Math.PI / 2;
    fingertipGroup.add(led);
  }

  // Deformable Reflective Silicone Gel Pad
  const gelGeo = new THREE.SphereGeometry(0.042, 28, 16, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55);
  gelGeo.scale(1, 0.46, 1);
  gelPadBasePos = Float32Array.from(gelGeo.attributes.position.array);
  const gelMat = new THREE.MeshPhysicalMaterial({
    color: 0x9fb2c4,
    roughness: 0.24,
    metalness: 0.45,
    clearcoat: 0.85,
    clearcoatRoughness: 0.15
  });
  gelPadMesh = new THREE.Mesh(gelGeo, gelMat);
  gelPadMesh.position.y = -0.004;
  gelPadMesh.castShadow = true;
  fingertipGroup.add(gelPadMesh);

  // 3D Force Vector Arrows (Fn cyan, Ft amber/red)
  fnArrow = new THREE.ArrowHelper(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0.24, 0), 0.08, 0x38bdf8, 0.022, 0.014);
  threeScene.add(fnArrow);

  ftArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0.09, 0.032, 0), 0.08, 0xf59e0b, 0.022, 0.014);
  threeScene.add(ftArrow);

  window.addEventListener('resize', () => {
    if (!renderer) return;
    const w = sceneCanvas.clientWidth || 800;
    const h = sceneCanvas.clientHeight || 480;
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  });
}

function buildSpecimens() {
  // 1. Screw thread cylinder
  const screwGroup = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xb0bec5, roughness: 0.28, metalness: 0.86 });
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.13, 28), steelMat);
  core.rotation.z = Math.PI / 2;
  core.position.y = 0.048;
  core.castShadow = true;
  screwGroup.add(core);
  for (let i = -6; i <= 6; i++) {
    const thread = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.0038, 10, 28), steelMat);
    thread.rotation.y = Math.PI / 2 + 0.12;
    thread.position.set(i * 0.0095, 0.048, 0);
    thread.castShadow = true;
    screwGroup.add(thread);
  }
  specimenMeshes.screw = screwGroup;

  // 2. Strawberry
  const berryGroup = new THREE.Group();
  const berryMat = new THREE.MeshStandardMaterial({ color: 0xe53955, roughness: 0.42, metalness: 0.05 });
  const berryBody = new THREE.Mesh(new THREE.SphereGeometry(0.038, 28, 22), berryMat);
  berryBody.scale.set(1.18, 0.78, 0.95);
  berryBody.position.y = 0.048;
  berryBody.castShadow = true;
  berryGroup.add(berryBody);
  const seedMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });
  for (let i = 0; i < 28; i++) {
    const phi = Math.acos(1 - (2 * (i + 0.5)) / 28);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    const sx = Math.sin(phi) * Math.cos(theta) * 0.044;
    const sy = Math.cos(phi) * 0.029 + 0.048;
    const sz = Math.sin(phi) * Math.sin(theta) * 0.036;
    if (sy < 0.035) continue;
    const seed = new THREE.Mesh(new THREE.SphereGeometry(0.0024, 8, 8), seedMat);
    seed.position.set(sx, sy, sz);
    berryGroup.add(seed);
  }
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.55 });
  for (let k = 0; k < 5; k++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.022, 6), leafMat);
    leaf.position.set(-0.042, 0.05, 0);
    leaf.rotation.z = Math.PI / 2 + (k - 2) * 0.25;
    leaf.rotation.x = (k - 2) * 0.35;
    berryGroup.add(leaf);
  }
  specimenMeshes.strawberry = berryGroup;

  // 3. PCB with solder domes & SMD IC
  const pcbGroup = new THREE.Group();
  const fr4 = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.012, 0.11),
    new THREE.MeshStandardMaterial({ color: 0x0f5132, roughness: 0.45, metalness: 0.2 })
  );
  fr4.position.y = 0.030;
  fr4.castShadow = true;
  pcbGroup.add(fr4);
  const ic = new THREE.Mesh(
    new THREE.BoxGeometry(0.046, 0.014, 0.036),
    new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.35, metalness: 0.4 })
  );
  ic.position.y = 0.043;
  ic.castShadow = true;
  pcbGroup.add(ic);
  const solderMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.16, metalness: 0.92 });
  for (const sz of [-0.032, 0.032]) {
    for (const sx of [-0.042, -0.014, 0.014, 0.042]) {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 14, 12), solderMat);
      dome.scale.set(1, 0.7, 1);
      dome.position.set(sx, 0.037, sz);
      pcbGroup.add(dome);
    }
  }
  specimenMeshes.pcb = pcbGroup;

  // 4. Smooth Glass Block
  const glassGroup = new THREE.Group();
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(0.13, 0.034, 0.095),
    new THREE.MeshPhysicalMaterial({
      color: 0xcbeeff,
      roughness: 0.05,
      metalness: 0.05,
      transmission: 0.78,
      transparent: true,
      opacity: 0.82,
      ior: 1.5
    })
  );
  glass.position.y = 0.041;
  glass.castShadow = true;
  specimenMeshes.glass = glassGroup;
  glassGroup.add(glass);

  for (const [key, grp] of Object.entries(specimenMeshes)) {
    grp.visible = key === surfaceId;
    specimenStage.add(grp);
  }
}

function selectSurface(id) {
  if (!SURFACES[id]) return;
  surfaceId = id;
  $('surface').value = id;
  for (const btn of document.querySelectorAll('.surf-btn')) {
    btn.classList.toggle('is-active', btn.dataset.surface === id);
  }
  for (const [k, grp] of Object.entries(specimenMeshes)) {
    grp.visible = k === id;
  }
  slipDisp = 0;
  slipVel = 0;
  fnBoost = 0;
  $('status').textContent = SURFACES[id].name + '：' + SURFACES[id].note;
}

function updateThree(dt, fnEff, ftEff, slipRate) {
  if (!renderer) return;

  // Smooth camera preset transition
  if (camAnim) {
    camAnim.t = Math.min(1, camAnim.t + dt * 3.5);
    const e = 1 - Math.pow(1 - camAnim.t, 3);
    camera.position.lerpVectors(camAnim.fromPos, camAnim.toPos, e);
    orbit.target.lerpVectors(camAnim.fromTarget, camAnim.toTarget, e);
    if (camAnim.t >= 1) camAnim = null;
  }
  orbit.update();

  // Fingertip vertical indentation from effective normal force
  const indentM = clamp(fnEff / 14, 0, 1) * 0.022;
  const targetY = 0.092 - indentM;
  fingertipGroup.position.y += (targetY - fingertipGroup.position.y) * Math.min(1, dt * 14);

  // Deform silicone gel pad vertices (flatten bottom + shear shift)
  const posAttr = gelPadMesh.geometry.attributes.position;
  const shearOffset = clamp(shearStrain * 0.0022, -0.008, 0.008);
  for (let i = 0; i < posAttr.count; i++) {
    const bx = gelPadBasePos[i * 3];
    const by = gelPadBasePos[i * 3 + 1];
    const bz = gelPadBasePos[i * 3 + 2];
    const flatten = by < -0.006 ? (-0.006 - by) * clamp(fnEff / 12, 0, 0.85) : 0;
    const ny = by + flatten;
    const nx = bx + (by < 0 ? shearOffset * (-by / 0.02) : 0);
    posAttr.setXYZ(i, nx, ny, bz);
  }
  posAttr.needsUpdate = true;
  gelPadMesh.geometry.computeVertexNormals();

  // Specimen stage tangential slip displacement (visual cyclic slide)
  const slideX = clamp(Math.sin(slipDisp * 0.35) * 0.032 + shearStrain * 0.002, -0.045, 0.045);
  specimenStage.position.x = slideX;

  // Update 3D force arrows
  const fnLen = clamp(0.03 + fnEff * 0.009, 0.02, 0.18);
  fnArrow.position.set(0, fingertipGroup.position.y + 0.15 + fnLen, 0);
  fnArrow.setLength(fnLen, 0.022, 0.013);
  fnArrow.setColor(fnBoost > 0.25 ? 0xa9ec70 : 0x38bdf8);

  const ftLen = clamp(0.025 + ftEff * 0.011, 0.02, 0.16);
  ftArrow.position.set(slideX + 0.095, 0.032, 0);
  ftArrow.setLength(ftLen, 0.022, 0.013);
  ftArrow.setColor(slipRate > 0.6 ? 0xf87171 : 0xf59e0b);

  renderer.render(threeScene, camera);
}

function updateUI(fnEff, ftEff, fMax, slipRate) {
  const dot = $('sim-dot');
  const hud = $('sim-hud');
  const boostHud = $('boost-hud');
  const modePill = $('mode-pill');

  const isSlipping = slipRate > 0.25;
  const isNearSlip = !isSlipping && ftEff > fMax * 0.82 && fnEff > 0.2;

  if (dot) {
    dot.classList.toggle('live', !isSlipping && !isNearSlip && fnEff > 0.2);
    dot.classList.toggle('warn', isNearSlip);
    dot.classList.toggle('slip', isSlipping);
  }
  if (hud) {
    if (fnEff <= 0.2) hud.textContent = 'NO CONTACT · AIR';
    else if (isSlipping) hud.textContent = antiSlipEnabled ? 'SLIP DETECTED · BOOSTING Fn' : 'GROSS SLIP · OBJECT SLIDING';
    else if (isNearSlip) hud.textContent = 'INCIPIENT SLIP · MARGIN LOW';
    else hud.textContent = 'STABLE CONTACT · ' + SURFACES[surfaceId].name;
  }
  if (boostHud) {
    boostHud.hidden = fnBoost < 0.15;
    boostHud.textContent = 'ANTI-SLIP +' + fnBoost.toFixed(1) + ' N';
  }
  if (modePill) {
    modePill.textContent = antiSlipEnabled ? '防滑回饋 ON' : '開迴路手動';
    modePill.classList.toggle('manual', !antiSlipEnabled);
  }

  const ratio2 = fMax > 0.05 ? ftEff / fMax : 0;
  const tug = $('tugbar'), tugL = $('tuglabel'), verdict = $('verdict');
  if (tug) { tug.style.width = Math.min(100, ratio2 * 100) + '%'; tug.style.background = isSlipping ? '#f87171' : isNearSlip ? '#f59e0b' : '#38bdf8'; }
  if (tugL) tugL.textContent = '拉力 ' + ftEff.toFixed(1) + ' N / 摩擦上限 ' + fMax.toFixed(1) + ' N = ' + Math.round(ratio2 * 100) + '%（超過 100% 就滑）';
  if (verdict) verdict.textContent = fnEff <= 0.2 ? '👆 還沒碰到東西 — 把夾力拉大' : isSlipping ? (antiSlipEnabled ? '⚠️ 開始滑了！防滑自動加壓中 +' + fnBoost.toFixed(1) + ' N' : '💥 滑掉了！防滑關著，沒人救') : isNearSlip ? '😬 快滑了 — 拉力接近摩擦上限' : '✅ 抓穩了（拉力只用掉摩擦上限 ' + Math.round(ratio2 * 100) + '%）';
  const slipCls = slipRate > 0.5 ? 'danger' : slipRate > 0.1 ? 'warn' : '';
  $('metrics').innerHTML =
    '<div class="metric-tile"><span>有效正向力 Fn</span><b>' + fnEff.toFixed(2) + ' N</b></div>' +
    '<div class="metric-tile"><span>切向拉力 Ft</span><b>' + ftEff.toFixed(2) + ' N</b></div>' +
    '<div class="metric-tile"><span>靜摩擦上限 μFn</span><b>' + fMax.toFixed(2) + ' N</b></div>' +
    '<div class="metric-tile"><span>滑移速率 |v|</span><b class="' + slipCls + '">' + slipRate.toFixed(2) + ' mm/s</b></div>';
}

// --- Main Loop ---
let prevTime = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - prevTime) / 1000);
  prevTime = now;

  if (running) {
    demoTime += dt;
    if (autoDemo) {
      // Smoothly sweep tangential pull to showcase incipient slip & anti-slip boost
      const wave = 4.6 + 3.8 * Math.sin(demoTime * 1.15);
      baseFt = clamp(Number(wave.toFixed(1)), 0, 12);
      $('shearForce').value = baseFt;
      $('ftVal').value = baseFt.toFixed(1);
    }

    // Decay transient pull impulse
    if (pulseFt > 0.01) pulseFt *= Math.exp(-dt * 2.4);
    else pulseFt = 0;

    const surf = SURFACES[surfaceId];
    const muEff = surf.mu * muScale;
    const ftEff = baseFt + pulseFt;
    const fnEff = clamp(baseFn + fnBoost, 0, 20);
    const fMax = muEff * fnEff;

    // Incipient & gross Coulomb slip dynamics
    const ratio = fMax > 0.05 ? ftEff / fMax : (ftEff > 0.05 ? 2.5 : 0);
    const targetShear = clamp(ftEff / Math.max(1.5, fnEff * 0.65), 0, 2.8);
    shearStrain += (targetShear - shearStrain) * Math.min(1, dt * 10);

    if (ftEff > fMax && fnEff > 0.05) {
      const excess = ftEff - fMax;
      slipVel += (excess * 4.5 - slipVel * 2.2) * dt;
    } else if (ratio > 0.85 && fnEff > 0.05) {
      // Micro incipient slip before full breakaway
      const inc = (ratio - 0.85) * 4.2;
      slipVel += (inc - slipVel * 3.0) * dt;
    } else {
      slipVel *= Math.exp(-dt * 9);
    }
    slipVel = Math.max(0, slipVel);
    slipDisp += slipVel * dt;

    // Closed-loop Anti-Slip Feedback Controller
    if (antiSlipEnabled && fnEff > 0.1) {
      if (slipVel > 0.08 || ratio > 0.86) {
        const gain = (slipVel * 2.8 + Math.max(0, ratio - 0.84) * 14) * dt;
        fnBoost = clamp(fnBoost + gain, 0, Math.max(0, 20 - baseFn));
      } else if (ratio < 0.68 && fnBoost > 0) {
        // Slowly relax boost once safe margin is restored
        fnBoost = Math.max(0, fnBoost - dt * 1.1);
      }
    } else {
      fnBoost = Math.max(0, fnBoost - dt * 6);
    }

    // Shift telemetry history
    for (const key of Object.keys(history)) {
      history[key].copyWithin(0, 1);
    }
    history.fn[HIST_LEN - 1] = clamp(baseFn + fnBoost, 0, 20);
    history.ft[HIST_LEN - 1] = ftEff;
    history.limit[HIST_LEN - 1] = muEff * clamp(baseFn + fnBoost, 0, 20);
    history.slip[HIST_LEN - 1] = slipVel;

    renderGelSight(clamp(baseFn + fnBoost, 0, 20), ftEff, slipVel);
    renderChart();
    updateUI(clamp(baseFn + fnBoost, 0, 20), ftEff, muEff * clamp(baseFn + fnBoost, 0, 20), slipVel);
    updateThree(dt, clamp(baseFn + fnBoost, 0, 20), ftEff, slipVel);
  } else if (renderer) {
    orbit.update();
    renderer.render(threeScene, camera);
  }

  requestAnimationFrame(tick);
}

// --- Event Bindings ---
$('normalForce').oninput = e => {
  baseFn = +e.target.value;
  $('fnVal').value = baseFn.toFixed(1);
};
$('shearForce').oninput = e => {
  autoDemo = false;
  $('autoDemo').textContent = '自動掃描示範';
  baseFt = +e.target.value;
  $('ftVal').value = baseFt.toFixed(1);
};
$('muScale').oninput = e => {
  muScale = +e.target.value;
  $('muVal').value = muScale.toFixed(2) + '×';
};
$('surface').onchange = e => selectSurface(e.target.value);
for (const btn of document.querySelectorAll('.surf-btn')) {
  btn.onclick = () => selectSurface(btn.dataset.surface);
}
$('antislip').onchange = e => {
  antiSlipEnabled = e.target.checked;
  $('status').textContent = antiSlipEnabled
    ? '已啟用閉迴路防滑回饋：偵測到初發滑移時自動加大正向夾力'
    : '已切為開迴路手動模式：切向力超過 μFn 將發生滑落';
};
$('showFlow').onchange = e => { showFlow = e.target.checked; };
$('ledMode').onchange = e => {
  ledMode = e.target.value;
  $('gel-tag').textContent = ledMode === 'rgb' ? 'RGB LED' : 'HEIGHTMAP';
};

$('play').onclick = () => {
  running = !running;
  $('play').textContent = running ? '暫停' : '繼續';
};
$('pullTest').onclick = () => {
  pulseFt = 5.5;
  $('status').textContent = '施加 +5.5 N 切向脈衝拉扯！觀察光流箭頭與防滑加壓反應';
};
$('autoDemo').onclick = () => {
  autoDemo = !autoDemo;
  $('autoDemo').textContent = autoDemo ? '停止自動示範' : '自動掃描示範';
};
$('reset').onclick = () => {
  autoDemo = false;
  $('autoDemo').textContent = '自動掃描示範';
  baseFn = 5.5;
  baseFt = 2.4;
  muScale = 1.0;
  fnBoost = 0;
  pulseFt = 0;
  slipVel = 0;
  slipDisp = 0;
  shearStrain = 0;
  $('normalForce').value = baseFn;
  $('fnVal').value = baseFn.toFixed(1);
  $('shearForce').value = baseFt;
  $('ftVal').value = baseFt.toFixed(1);
  $('muScale').value = muScale;
  $('muVal').value = '1.00×';
  selectSurface('screw');
};

for (const btn of document.querySelectorAll('.cam-preset')) {
  btn.onclick = () => {
    const view = CAMERA_VIEWS[btn.dataset.view];
    if (!view || !camera || !orbit) return;
    for (const b of document.querySelectorAll('.cam-preset')) {
      b.classList.toggle('is-active', b === btn);
    }
    camAnim = {
      t: 0,
      fromPos: camera.position.clone(),
      toPos: new THREE.Vector3(...view.pos),
      fromTarget: orbit.target.clone(),
      toTarget: new THREE.Vector3(...view.target)
    };
  };
}

for (const btn of document.querySelectorAll('[data-preset]')) {
  btn.onclick = () => {
    const P = { glass: ['glass', 4, 2.2], egg: ['strawberry', 2.5, 1.2], screw: ['screw', 5.5, 2.4], heavy: ['screw', 5.5, 6.5] }[btn.dataset.preset];
    if (!P) return;
    selectSurface(P[0]); baseFn = P[1]; baseFt = P[2]; fnBoost = 0;
    $('normalForce').value = baseFn; $('fnVal').value = baseFn.toFixed(1);
    $('shearForce').value = baseFt; $('ftVal').value = baseFt.toFixed(1);
  };
}
initThree();
selectSurface('screw');
requestAnimationFrame(tick);

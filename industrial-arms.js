import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';

const $ = id => document.getElementById(id);
const canvas = $('scene');
const simDot = $('sim-dot');
const simHud = $('sim-hud');
const modePill = $('mode-pill');
const statusEl = $('status');
const controlsWrap = $('controls');
const consoleTitle = $('console-title');
const armDescEl = $('arm-desc');
const overlay = $('scene-overlay');
const overlayChip = $('overlay-chip');
const overlayTitle = $('overlay-title');
const overlayDesc = $('overlay-desc');
const loadSpinner = $('load-spinner');
const cuHudPill = $('cumotion-hud-pill');
const hudClearanceWrap = $('hud-clearance-wrap');
const hudClearanceEl = $('hud-clearance');
const cuCard = $('cumotion-card');
const cuBadge = $('cumotion-badge');
const cuMetrics = $('cumotion-metrics');
const panelClearanceEl = $('panel-clearance');
const panelPlannerEl = $('panel-planner');
const btnToggleCuMotion = $('toggle-cumotion');
const btnPlanLinear = $('btn-plan-linear');
const btnPlanCuMotion = $('btn-plan-cumotion');

const MENAGERIE = 'https://raw.githubusercontent.com/google-deepmind/mujoco_menagerie/main/';

// --- Material Presets (PBR tuned for dark studio IBL + ACESFilmic) ---
function createMat(hex, roughness = 0.34, metalness = 0.25) {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(hex),
    roughness,
    metalness
  });
}

const MAT_PALETTES = {
  ur10e: {
    black: createMat('#171c23', 0.36, 0.44),
    jointgray: createMat('#4a535e', 0.32, 0.56),
    linkgray: createMat('#d4dbe3', 0.22, 0.78),
    urblue: createMat('#66a9dc', 0.28, 0.26)
  },
  iiwa14: {
    gray: createMat('#6d7580', 0.35, 0.48),
    light_gray: createMat('#aeb7c2', 0.26, 0.65),
    black: createMat('#14181f', 0.42, 0.32),
    orange: createMat('#ff6c0a', 0.28, 0.18)
  },
  fr3: {
    white: createMat('#f1f5f9', 0.26, 0.08),
    black: createMat('#1d232b', 0.34, 0.38),
    gray: createMat('#cfd7e0', 0.30, 0.46),
    red: createMat('#e52922', 0.30, 0.16),
    button_green: createMat('#22a82a', 0.32, 0.12),
    button_red: createMat('#bd161c', 0.32, 0.12),
    button_blue: createMat('#1484d6', 0.32, 0.12)
  },
  irb1200: {
    white: createMat('#e4eaf0', 0.28, 0.22),
    orange: createMat('#f05a1a', 0.27, 0.20),
    cast: createMat('#262e38', 0.42, 0.68),
    steel: createMat('#c5ced8', 0.22, 0.86),
    cable: createMat('#151920', 0.62, 0.18)
  }
};

// --- Official Robot Specifications & Exact MuJoCo Menagerie Kinematic Trees ---
const ROBOTS = {
  ur10e: {
    id: 'ur10e',
    name: 'UR10e',
    fullName: 'Universal Robots UR10e',
    dof: 6,
    reachMm: 1300,
    payloadKg: 12.5,
    massKg: 33.5,
    shoulderZ: 0.181,
    colorHex: '#6aa8d6',
    sourceTag: 'MUJOCO MENAGERIE · UR10e OBJ PBR',
    desc: 'UR10e 為 6 軸大臂展協作機械手臂，1300 mm 工作半徑與 12.5 kg 負載廣泛應用於棧板堆疊、機台上下料與自動焊接。',
    assetBase: `${MENAGERIE}universal_robots_ur10e/assets/`,
    cameraViews: {
      iso: { pos: [1.65, 1.35, 1.65], target: [0, 0.55, 0] },
      front: { pos: [2.15, 0.72, 0.0], target: [0, 0.55, 0] },
      side: { pos: [0.0, 0.72, 2.15], target: [0, 0.55, 0] },
      top: { pos: [0.05, 2.55, 0.35], target: [0, 0.25, 0] }
    },
    poses: {
      home: [-1.5708, -1.5708, 1.5708, -1.5708, -1.5708, 0],
      pick: [-0.85, -0.82, 1.48, -2.22, -1.5708, 0.45],
      inspect: [-2.25, -1.2, 0.82, -0.88, -1.05, 1.15]
    },
    cuMotion: {
      waypointA: [-0.88, -0.78, 1.56, -2.35, -1.5708, 0.25],
      waypointB: [-2.26, -0.78, 1.56, -2.35, -1.5708, -0.25],
      archOffset: [0, -0.76, -0.46, 0.68, 0, 0]
    },
    waveAmp: [0.55, 0.22, 0.34, 0.38, 0.42, 0.85],
    waveFreq: [0.65, 0.9, 1.1, 1.3, 0.8, 1.5],
    tree: {
      pos: [0, 0, 0],
      quat: [0, 0, 0, -1],
      meshes: [
        { file: 'base_0.obj', mat: 'black' },
        { file: 'base_1.obj', mat: 'jointgray' }
      ],
      child: {
        pos: [0, 0, 0.181],
        joint: { label: '底座旋轉', axis: [0, 0, 1], range: [-6.2832, 6.2832] },
        meshes: [
          { file: 'shoulder_0.obj', mat: 'urblue' },
          { file: 'shoulder_1.obj', mat: 'black' },
          { file: 'shoulder_2.obj', mat: 'jointgray' }
        ],
        child: {
          pos: [0, 0.176, 0],
          quat: [1, 0, 1, 0],
          joint: { label: '肩部抬升', axis: [0, 1, 0], range: [-6.2832, 6.2832] },
          meshes: [
            { file: 'upperarm_0.obj', mat: 'black' },
            { file: 'upperarm_1.obj', mat: 'jointgray' },
            { file: 'upperarm_2.obj', mat: 'urblue' },
            { file: 'upperarm_3.obj', mat: 'linkgray' }
          ],
          child: {
            pos: [0, -0.137, 0.613],
            joint: { label: '肘部彎曲', axis: [0, 1, 0], range: [-3.1415, 3.1415] },
            meshes: [
              { file: 'forearm_0.obj', mat: 'urblue' },
              { file: 'forearm_1.obj', mat: 'black' },
              { file: 'forearm_2.obj', mat: 'jointgray' },
              { file: 'forearm_3.obj', mat: 'linkgray' }
            ],
            child: {
              pos: [0, 0, 0.571],
              quat: [1, 0, 1, 0],
              joint: { label: '腕部 1', axis: [0, 1, 0], range: [-6.2832, 6.2832] },
              meshes: [
                { file: 'wrist1_0.obj', mat: 'black' },
                { file: 'wrist1_1.obj', mat: 'urblue' },
                { file: 'wrist1_2.obj', mat: 'jointgray' }
              ],
              child: {
                pos: [0, 0.135, 0],
                joint: { label: '腕部 2', axis: [0, 0, 1], range: [-6.2832, 6.2832] },
                meshes: [
                  { file: 'wrist2_0.obj', mat: 'black' },
                  { file: 'wrist2_1.obj', mat: 'urblue' },
                  { file: 'wrist2_2.obj', mat: 'jointgray' }
                ],
                child: {
                  pos: [0, 0, 0.12],
                  joint: { label: '腕部 3 旋轉', axis: [0, 1, 0], range: [-6.2832, 6.2832] },
                  meshes: [{ file: 'wrist3.obj', mat: 'linkgray' }],
                  tcp: [0, 0.1, 0]
                }
              }
            }
          }
        }
      }
    }
  },

  iiwa14: {
    id: 'iiwa14',
    name: 'KUKA iiwa 14',
    fullName: 'KUKA LBR iiwa 14 R820',
    dof: 7,
    reachMm: 820,
    payloadKg: 14.0,
    massKg: 29.5,
    shoulderZ: 0.36,
    colorHex: '#ff6c0a',
    sourceTag: 'MUJOCO MENAGERIE · KUKA iiwa 14 OBJ PBR',
    desc: 'KUKA LBR iiwa 14 具備 7 軸冗餘自由度與全關節力矩感測器，820 mm 臂展可承載 14 kg，擅長精密柔順裝配與人機協作。',
    assetBase: `${MENAGERIE}kuka_iiwa_14/assets/`,
    cameraViews: {
      iso: { pos: [1.35, 1.05, 1.35], target: [0, 0.48, 0] },
      front: { pos: [1.75, 0.62, 0.0], target: [0, 0.48, 0] },
      side: { pos: [0.0, 0.62, 1.75], target: [0, 0.48, 0] },
      top: { pos: [0.05, 2.05, 0.25], target: [0, 0.22, 0] }
    },
    poses: {
      home: [0, 0.62, 0, -1.42, 0, 0.85, 0],
      pick: [0.38, 1.12, 0.12, -1.28, -0.15, 0.72, 0.45],
      inspect: [-0.68, 0.35, 0.55, -1.65, -0.58, 1.12, 0.85]
    },
    cuMotion: {
      waypointA: [0.72, 1.18, 0.08, -1.24, -0.10, 0.72, 0.35],
      waypointB: [-0.72, 1.18, -0.08, -1.24, 0.10, 0.72, -0.35],
      archOffset: [0, -0.78, 0, -0.46, 0, 0.26, 0]
    },
    waveAmp: [0.55, 0.25, 0.35, 0.32, 0.45, 0.40, 0.85],
    waveFreq: [0.65, 0.9, 0.8, 1.1, 1.25, 1.4, 1.6],
    tree: {
      pos: [0, 0, 0],
      meshes: [{ file: 'link_0.obj', mat: 'gray' }],
      child: {
        pos: [0, 0, 0.1575],
        joint: { label: 'A1 底座旋轉', axis: [0, 0, 1], range: [-2.9671, 2.9671] },
        meshes: [{ file: 'link_1.obj', mat: 'gray' }],
        child: {
          pos: [0, 0, 0.2025],
          quat: [0, 0, 1, 1],
          joint: { label: 'A2 肩部俯仰', axis: [0, 0, 1], range: [-2.0944, 2.0944] },
          meshes: [
            { file: 'link_2_orange.obj', mat: 'orange' },
            { file: 'link_2_grey.obj', mat: 'gray' }
          ],
          child: {
            pos: [0, 0.2045, 0],
            quat: [0, 0, 1, 1],
            joint: { label: 'A3 上臂冗餘軸', axis: [0, 0, 1], range: [-2.9671, 2.9671] },
            meshes: [
              { file: 'link_3.obj', mat: 'gray' },
              { file: 'band.obj', mat: 'light_gray' },
              { file: 'kuka.obj', mat: 'black' }
            ],
            child: {
              pos: [0, 0, 0.2155],
              quat: [1, 1, 0, 0],
              joint: { label: 'A4 肘部彎曲', axis: [0, 0, 1], range: [-2.0944, 2.0944] },
              meshes: [
                { file: 'link_4_orange.obj', mat: 'orange' },
                { file: 'link_4_grey.obj', mat: 'gray' }
              ],
              child: {
                pos: [0, 0.1845, 0],
                quat: [0, 0, 1, 1],
                joint: { label: 'A5 前臂旋轉', axis: [0, 0, 1], range: [-2.9671, 2.9671] },
                meshes: [
                  { file: 'link_5.obj', mat: 'gray' },
                  { file: 'band.obj', mat: 'light_gray' },
                  { file: 'kuka.obj', mat: 'black' }
                ],
                child: {
                  pos: [0, 0, 0.2155],
                  quat: [1, 1, 0, 0],
                  joint: { label: 'A6 腕部俯仰', axis: [0, 0, 1], range: [-2.0944, 2.0944] },
                  meshes: [
                    { file: 'link_6_orange.obj', mat: 'orange' },
                    { file: 'link_6_grey.obj', mat: 'gray' }
                  ],
                  child: {
                    pos: [0, 0.081, 0],
                    quat: [0, 0, 1, 1],
                    joint: { label: 'A7 法蘭旋轉', axis: [0, 0, 1], range: [-3.0543, 3.0543] },
                    meshes: [{ file: 'link_7.obj', mat: 'gray' }],
                    tcp: [0, 0, 0.045]
                  }
                }
              }
            }
          }
        }
      }
    }
  },

  fr3: {
    id: 'fr3',
    name: 'Franka FR3',
    fullName: 'Franka Research 3 (FR3)',
    dof: 7,
    reachMm: 855,
    payloadKg: 3.0,
    massKg: 17.8,
    shoulderZ: 0.333,
    colorHex: '#e2e8f0',
    sourceTag: 'MUJOCO MENAGERIE · FRANKA FR3 OBJ PBR',
    desc: 'Franka Research 3 (FR3) 是全球 Physical AI 與機器人學習實驗室首選 7 軸研究臂，支援 1 kHz 扭矩控制與精細靈巧操作。',
    assetBase: `${MENAGERIE}franka_fr3/assets/`,
    cameraViews: {
      iso: { pos: [1.32, 1.02, 1.32], target: [0, 0.45, 0] },
      front: { pos: [1.7, 0.58, 0.0], target: [0, 0.45, 0] },
      side: { pos: [0.0, 0.58, 1.7], target: [0, 0.45, 0] },
      top: { pos: [0.05, 1.98, 0.25], target: [0, 0.2, 0] }
    },
    poses: {
      home: [0, 0, 0, -1.5708, 0, 1.5708, -0.7853],
      pick: [0.32, 0.56, -0.08, -2.05, 0.12, 2.62, 0.42],
      inspect: [-0.62, -0.32, 0.42, -1.92, -0.52, 2.15, 0.65]
    },
    cuMotion: {
      waypointA: [0.70, 0.78, -0.06, -1.92, 0.08, 2.65, 0.35],
      waypointB: [-0.70, 0.78, 0.06, -1.92, -0.08, 2.65, -0.35],
      archOffset: [0, -0.82, 0, 0.58, 0, -0.72, 0]
    },
    waveAmp: [0.52, 0.24, 0.32, 0.32, 0.45, 0.38, 0.78],
    waveFreq: [0.68, 0.92, 0.82, 1.15, 1.3, 1.45, 1.65],
    tree: {
      pos: [0, 0, 0],
      meshes: [
        { file: 'link0_0.obj', mat: 'black' },
        { file: 'link0_1.obj', mat: 'white' },
        { file: 'link0_2.obj', mat: 'white' },
        { file: 'link0_3.obj', mat: 'white' },
        { file: 'link0_4.obj', mat: 'white' },
        { file: 'link0_5.obj', mat: 'red' },
        { file: 'link0_6.obj', mat: 'black' }
      ],
      child: {
        pos: [0, 0, 0.333],
        joint: { label: '底座旋轉', axis: [0, 0, 1], range: [-2.9007, 2.9007] },
        meshes: [{ file: 'link1.obj', mat: 'white' }],
        child: {
          pos: [0, 0, 0],
          quat: [1, -1, 0, 0],
          joint: { label: '肩部俯仰', axis: [0, 0, 1], range: [-1.8361, 1.8361] },
          meshes: [{ file: 'link2.obj', mat: 'white' }],
          child: {
            pos: [0, -0.316, 0],
            quat: [1, 1, 0, 0],
            joint: { label: '上臂冗餘軸', axis: [0, 0, 1], range: [-2.9007, 2.9007] },
            meshes: [
              { file: 'link3_0.obj', mat: 'white' },
              { file: 'link3_1.obj', mat: 'black' }
            ],
            child: {
              pos: [0.0825, 0, 0],
              quat: [1, 1, 0, 0],
              joint: { label: '肘部彎曲', axis: [0, 0, 1], range: [-3.0770, -0.1169] },
              meshes: [
                { file: 'link4_0.obj', mat: 'white' },
                { file: 'link4_1.obj', mat: 'black' }
              ],
              child: {
                pos: [-0.0825, 0.384, 0],
                quat: [1, -1, 0, 0],
                joint: { label: '前臂旋轉', axis: [0, 0, 1], range: [-2.8763, 2.8763] },
                meshes: [
                  { file: 'link5_0.obj', mat: 'white' },
                  { file: 'link5_1.obj', mat: 'white' },
                  { file: 'link5_2.obj', mat: 'black' }
                ],
                child: {
                  pos: [0, 0, 0],
                  quat: [1, 1, 0, 0],
                  joint: { label: '腕部俯仰', axis: [0, 0, 1], range: [0.4398, 4.6216] },
                  meshes: [
                    { file: 'link6_0.obj', mat: 'button_green' },
                    { file: 'link6_1.obj', mat: 'white' },
                    { file: 'link6_2.obj', mat: 'white' },
                    { file: 'link6_3.obj', mat: 'gray' },
                    { file: 'link6_4.obj', mat: 'button_red' },
                    { file: 'link6_5.obj', mat: 'white' },
                    { file: 'link6_6.obj', mat: 'black' },
                    { file: 'link6_7.obj', mat: 'button_blue' }
                  ],
                  child: {
                    pos: [0.088, 0, 0],
                    quat: [1, 1, 0, 0],
                    joint: { label: '法蘭旋轉', axis: [0, 0, 1], range: [-3.0508, 3.0508] },
                    meshes: [
                      { file: 'link7_0.obj', mat: 'black' },
                      { file: 'link7_1.obj', mat: 'white' },
                      { file: 'link7_2.obj', mat: 'white' },
                      { file: 'link7_3.obj', mat: 'black' }
                    ],
                    tcp: [0, 0, 0.107]
                  }
                }
              }
            }
          }
        }
      }
    }
  },

  irb1200: {
    id: 'irb1200',
    name: 'ABB IRB 1200',
    fullName: 'ABB IRB 1200-5/0.9',
    dof: 6,
    reachMm: 900,
    payloadKg: 5.0,
    massKg: 54.0,
    shoulderZ: 0.399,
    colorHex: '#f05a1a',
    sourceTag: 'PROCEDURAL INDUSTRIAL PBR · ABB IRB 1200',
    desc: 'ABB IRB 1200-5/0.9 為緊湊高速 6 軸工業機械手臂，採用鑄鋁肩座、整合式管線包與高剛性減速機，重複定位精度達 ±0.025 mm。',
    procedural: true,
    cameraViews: {
      iso: { pos: [1.42, 1.08, 1.42], target: [0.1, 0.5, 0] },
      front: { pos: [1.85, 0.64, 0.0], target: [0.1, 0.5, 0] },
      side: { pos: [0.1, 0.64, 1.85], target: [0.1, 0.5, 0] },
      top: { pos: [0.1, 2.1, 0.25], target: [0.1, 0.22, 0] }
    },
    poses: {
      home: [0, 0.05, 0.05, 0, 0.55, 0],
      pick: [0.42, 0.72, 0.18, 0.0, 0.66, 0.45],
      inspect: [-0.68, -0.24, -0.35, 0.85, 0.72, -0.65]
    },
    cuMotion: {
      waypointA: [0.72, 0.78, 0.24, 0, 0.58, 0.35],
      waypointB: [-0.72, 0.78, 0.24, 0, 0.58, -0.35],
      archOffset: [0, -0.78, -0.45, 0, 0.25, 0]
    },
    waveAmp: [0.58, 0.26, 0.28, 0.65, 0.42, 0.9],
    waveFreq: [0.7, 0.95, 1.15, 1.35, 1.1, 1.6],
    joints: [
      { label: '軸 1 底座旋轉', axis: [0, 0, 1], range: [-2.9671, 2.9671] },
      { label: '軸 2 下臂俯仰', axis: [0, 1, 0], range: [-1.7453, 2.2689] },
      { label: '軸 3 上臂俯仰', axis: [0, 1, 0], range: [-3.4907, 1.2217] },
      { label: '軸 4 前臂自轉', axis: [1, 0, 0], range: [-4.7124, 4.7124] },
      { label: '軸 5 腕部擺動', axis: [0, 1, 0], range: [-2.2689, 2.2689] },
      { label: '軸 6 法蘭旋轉', axis: [1, 0, 0], range: [-6.2832, 6.2832] }
    ]
  }
};

// --- Three.js Studio 3D Scene ---
const threeScene = new THREE.Scene();
threeScene.background = new THREE.Color(0x0b121b);
threeScene.fog = new THREE.FogExp2(0x0b121b, 0.11);

const camera = new THREE.PerspectiveCamera(38, 800 / 560, 0.02, 30);
camera.position.set(...ROBOTS.ur10e.cameraViews.iso.pos);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
threeScene.environment = envRT.texture;
threeScene.environmentIntensity = 0.72;
pmrem.dispose();

const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.dampingFactor = 0.075;
orbit.target.set(...ROBOTS.ur10e.cameraViews.iso.target);
orbit.minDistance = 0.45;
orbit.maxDistance = 5.5;
orbit.maxPolarAngle = Math.PI * 0.492;
let camAnim = null;
orbit.addEventListener('start', () => {
  camAnim = null;
});
orbit.update();

// Studio 3-point lighting
threeScene.add(new THREE.HemisphereLight(0xe0f2fe, 0x162230, 0.8));

const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.15);
keyLight.position.set(2.2, 3.4, 2.4);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.5;
keyLight.shadow.camera.far = 9.0;
const shadowBound = 1.85;
keyLight.shadow.camera.left = -shadowBound;
keyLight.shadow.camera.right = shadowBound;
keyLight.shadow.camera.top = shadowBound;
keyLight.shadow.camera.bottom = -shadowBound;
keyLight.shadow.bias = -0.0004;
keyLight.shadow.normalBias = 0.006;
threeScene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.1);
rimLight.position.set(-2.4, 1.8, -2.0);
threeScene.add(rimLight);

const fillLight = new THREE.DirectionalLight(0xcbd5e1, 0.45);
fillLight.position.set(-1.6, 1.2, 2.0);
threeScene.add(fillLight);

// Industrial Studio Floor & Pedestal
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(14, 14),
  new THREE.MeshStandardMaterial({ color: 0x0d1620, roughness: 0.88, metalness: 0.14 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.002;
floor.receiveShadow = true;
threeScene.add(floor);

const grid = new THREE.GridHelper(4.8, 48, 0x2c465c, 0x162634);
grid.position.y = 0.0005;
grid.material.transparent = true;
grid.material.opacity = 0.52;
threeScene.add(grid);

// Heavy Steel Mounting Plinth
const basePad = new THREE.Mesh(
  new THREE.CylinderGeometry(0.24, 0.265, 0.016, 64),
  new THREE.MeshStandardMaterial({ color: 0x182433, roughness: 0.42, metalness: 0.62 })
);
basePad.position.set(0, -0.008, 0);
basePad.receiveShadow = true;
threeScene.add(basePad);

const baseRing = new THREE.Mesh(
  new THREE.RingGeometry(0.245, 0.258, 64),
  new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.42, side: THREE.DoubleSide })
);
baseRing.rotation.x = -Math.PI / 2;
baseRing.position.y = 0.0012;
threeScene.add(baseRing);

// 8 Anchor Bolts around Mounting Plate
const boltGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.012, 6);
const boltMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.25, metalness: 0.85 });
for (let i = 0; i < 8; i++) {
  const a = (i / 8) * Math.PI * 2;
  const bolt = new THREE.Mesh(boltGeo, boltMat);
  bolt.position.set(Math.cos(a) * 0.215, 0.004, Math.sin(a) * 0.215);
  bolt.castShadow = true;
  threeScene.add(bolt);
}

// MuJoCo Z-up -> Three.js Y-up Root Container
const worldGroup = new THREE.Group();
worldGroup.rotation.x = -Math.PI / 2;
threeScene.add(worldGroup);

// --- 3D Reach Envelope Sphere Group (in Three.js Y-up space) ---
const envelopeGroup = new THREE.Group();
envelopeGroup.visible = false;
threeScene.add(envelopeGroup);

const envSphereMat = new THREE.MeshStandardMaterial({
  color: 0x38bdf8,
  emissive: 0x0c4a6e,
  emissiveIntensity: 0.35,
  roughness: 0.2,
  metalness: 0.1,
  transparent: true,
  opacity: 0.075,
  side: THREE.DoubleSide,
  depthWrite: false
});
const envWireMat = new THREE.MeshBasicMaterial({
  color: 0x38bdf8,
  wireframe: true,
  transparent: true,
  opacity: 0.12,
  depthWrite: false
});
const envRingMat = new THREE.MeshBasicMaterial({
  color: 0x38bdf8,
  transparent: true,
  opacity: 0.42,
  side: THREE.DoubleSide,
  depthWrite: false
});

const envSphere = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), envSphereMat);
const envWire = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), envWireMat);
const envEqRing = new THREE.Mesh(new THREE.RingGeometry(0.992, 1.0, 72), envRingMat);
envEqRing.rotation.x = -Math.PI / 2;
const envFloorRing = new THREE.Mesh(new THREE.RingGeometry(0.992, 1.0, 72), envRingMat);
envFloorRing.rotation.x = -Math.PI / 2;

envelopeGroup.add(envSphere, envWire, envEqRing, envFloorRing);

function updateReachEnvelope(robot) {
  const r = robot.reachMm / 1000;
  const h = robot.shoulderZ;
  const accentColor = new THREE.Color(robot.colorHex);
  envSphereMat.color.copy(accentColor);
  envWireMat.color.copy(accentColor);
  envRingMat.color.copy(accentColor);

  envSphere.scale.setScalar(r);
  envSphere.position.set(0, h, 0);
  envWire.scale.setScalar(r);
  envWire.position.set(0, h, 0);
  envEqRing.scale.setScalar(r);
  envEqRing.position.set(0, h, 0);
  envFloorRing.scale.setScalar(r);
  envFloorRing.position.set(0, 0.0025, 0);
}

// --- NVIDIA Isaac ROS cuMotion Obstacle Avoidance Group (Three.js Y-up) ---
const cuMotionGroup = new THREE.Group();
cuMotionGroup.visible = false;
threeScene.add(cuMotionGroup);

let cuObstacle = null;
let cuVisuals = null;
let cuMotionVisible = false;
let cuMotionPlaying = false;
let cuMotionPlanner = 'cumotion'; // 'linear' | 'cumotion'
let cuMotionTime = 0;

function clearCuMotionGroup() {
  while (cuMotionGroup.children.length > 0) {
    const obj = cuMotionGroup.children.pop();
    obj.traverse(child => {
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
        else child.material.dispose();
      }
    });
  }
  cuVisuals = null;
  cuObstacle = null;
}

function sampleCuMotionJoints(robot, joints, mode, s, out) {
  const { waypointA, waypointB, archOffset } = robot.cuMotion;
  const bell = Math.sin(Math.PI * s);
  for (let i = 0; i < joints.length; i++) {
    let q = waypointA[i] + (waypointB[i] - waypointA[i]) * s;
    if (mode === 'cumotion') {
      q += archOffset[i] * bell;
    }
    const [minR, maxR] = joints[i].range;
    out[i] = Math.max(minR, Math.min(maxR, q));
  }
}

function buildWaypointMarker(pos, colorHex) {
  const g = new THREE.Group();
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.022, 20, 14),
    new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 0.7,
      roughness: 0.25,
      metalness: 0.1
    })
  );
  sphere.position.copy(pos);
  g.add(sphere);

  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.03, 0.042, 32),
    new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.copy(pos);
  g.add(halo);

  // Vertical projection beacon to floor
  const dropGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(pos.x, 0.004, pos.z),
    pos.clone()
  ]);
  const dropLine = new THREE.Line(
    dropGeo,
    new THREE.LineDashedMaterial({ color: colorHex, dashSize: 0.02, gapSize: 0.015, transparent: true, opacity: 0.45 })
  );
  dropLine.computeLineDistances();
  g.add(dropLine);

  const floorRing = new THREE.Mesh(
    new THREE.RingGeometry(0.036, 0.052, 32),
    new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
  );
  floorRing.rotation.x = -Math.PI / 2;
  floorRing.position.set(pos.x, 0.003, pos.z);
  g.add(floorRing);

  return g;
}

function updateCuMotionVisualEmphasis() {
  if (!cuVisuals) return;
  const isLinear = cuMotionPlanner === 'linear';
  cuVisuals.linearLineMat.opacity = isLinear ? 0.98 : 0.45;
  cuVisuals.linearGlowMat.opacity = isLinear ? 0.55 : 0.12;
  cuVisuals.cuTubeMat.opacity = isLinear ? 0.34 : 0.96;
  cuVisuals.cuTubeMat.emissiveIntensity = isLinear ? 0.25 : 0.95;
}

function rebuildCuMotionScene(robot) {
  clearCuMotionGroup();
  if (!activeBuild || !activeBuild.tcpNode || !robot.cuMotion) return;

  const savedJoints = jointValues.slice();
  const sampleQ = new Array(activeBuild.joints.length);
  const steps = 48;
  const linearPts = [];
  const cuPts = [];
  const tmp = new THREE.Vector3();

  for (let k = 0; k <= steps; k++) {
    const s = k / steps;
    sampleCuMotionJoints(robot, activeBuild.joints, 'linear', s, sampleQ);
    for (let i = 0; i < activeBuild.joints.length; i++) {
      activeBuild.joints[i].pivot.quaternion.setFromAxisAngle(activeBuild.joints[i].axis, sampleQ[i]);
    }
    worldGroup.updateMatrixWorld(true);
    activeBuild.tcpNode.getWorldPosition(tmp);
    linearPts.push(tmp.clone());

    sampleCuMotionJoints(robot, activeBuild.joints, 'cumotion', s, sampleQ);
    for (let i = 0; i < activeBuild.joints.length; i++) {
      activeBuild.joints[i].pivot.quaternion.setFromAxisAngle(activeBuild.joints[i].axis, sampleQ[i]);
    }
    worldGroup.updateMatrixWorld(true);
    activeBuild.tcpNode.getWorldPosition(tmp);
    cuPts.push(tmp.clone());
  }

  // Restore active joint pose
  jointValues = savedJoints;
  applyJointAngles();
  worldGroup.updateMatrixWorld(true);

  const midIdx = Math.floor(steps / 2);
  const midLinear = linearPts[midIdx];
  const midCu = cuPts[midIdx];
  const reachM = robot.reachMm / 1000;
  const radius = Math.max(0.068, reachM * 0.082);
  const safetyPad = Math.max(0.032, reachM * 0.032);
  const liftDelta = Math.max(0.12, midCu.y - midLinear.y);
  const height = Math.max(0.28, midLinear.y + Math.min(0.14, liftDelta * 0.42));

  cuObstacle = { x: midLinear.x, z: midLinear.z, radius, height, safetyPad };

  // 1. Cylindrical Obstacle Pylon
  const pylonGroup = new THREE.Group();
  pylonGroup.position.set(cuObstacle.x, 0, cuObstacle.z);
  cuMotionGroup.add(pylonGroup);

  const pylonMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    emissive: 0x0f172a,
    emissiveIntensity: 0.25,
    roughness: 0.36,
    metalness: 0.58
  });
  const pylonBody = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius * 1.05, height, 36),
    pylonMat
  );
  pylonBody.position.y = height / 2;
  pylonBody.castShadow = true;
  pylonBody.receiveShadow = true;
  pylonGroup.add(pylonBody);

  const bandMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.55,
    roughness: 0.28,
    metalness: 0.2
  });
  const topBand = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 1.025, radius * 1.025, 0.024, 36),
    bandMat
  );
  topBand.position.y = height - 0.036;
  pylonGroup.add(topBand);

  const baseBand = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 1.06, radius * 1.07, 0.022, 36),
    bandMat
  );
  baseBand.position.y = 0.011;
  pylonGroup.add(baseBand);

  // Translucent safety-radius shell
  const safetyMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.12,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const safetyShell = new THREE.Mesh(
    new THREE.CylinderGeometry(radius + safetyPad, radius + safetyPad, height + safetyPad, 32, 1, true),
    safetyMat
  );
  safetyShell.position.y = (height + safetyPad) / 2;
  pylonGroup.add(safetyShell);

  // Pulsing warning rings (top + floor)
  const warnRingMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide
  });
  const topWarnRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius + safetyPad, 0.0055, 12, 48),
    warnRingMat
  );
  topWarnRing.rotation.x = Math.PI / 2;
  topWarnRing.position.y = height;
  pylonGroup.add(topWarnRing);

  const floorWarnRing = new THREE.Mesh(
    new THREE.RingGeometry(radius + safetyPad * 0.82, radius + safetyPad * 1.14, 48),
    warnRingMat
  );
  floorWarnRing.rotation.x = -Math.PI / 2;
  floorWarnRing.position.y = 0.0035;
  pylonGroup.add(floorWarnRing);

  // 2. Waypoint A (Left Pick) & Waypoint B (Right Place)
  cuMotionGroup.add(buildWaypointMarker(linearPts[0], 0x38bdf8));
  cuMotionGroup.add(buildWaypointMarker(linearPts[linearPts.length - 1], 0xa9ec70));

  // 3. Red Dashed Straight-Line Path (passes through obstacle)
  const linearLineMat = new THREE.LineDashedMaterial({
    color: 0xf87171,
    dashSize: 0.032,
    gapSize: 0.018,
    transparent: true,
    opacity: 0.92
  });
  const linearLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(linearPts),
    linearLineMat
  );
  linearLine.computeLineDistances();
  cuMotionGroup.add(linearLine);

  const linearGlowMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.45,
    depthWrite: false
  });
  const linearGlowTube = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(linearPts), 40, 0.0038, 8, false),
    linearGlowMat
  );
  cuMotionGroup.add(linearGlowTube);

  // 4. Glowing Lime/Cyan Arched cuMotion Collision-Free Trajectory
  const cuTubeMat = new THREE.MeshStandardMaterial({
    color: 0xa9ec70,
    emissive: 0x22d3ee,
    emissiveIntensity: 0.9,
    roughness: 0.18,
    metalness: 0.1,
    transparent: true,
    opacity: 0.95
  });
  const cuTube = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cuPts), 56, 0.0065, 10, false),
    cuTubeMat
  );
  cuMotionGroup.add(cuTube);

  cuVisuals = {
    pylonMat,
    bandMat,
    safetyMat,
    warnRingMat,
    topWarnRing,
    floorWarnRing,
    linearLineMat,
    linearGlowMat,
    cuTubeMat
  };
  updateCuMotionVisualEmphasis();
}

function updateCuMotionUI() {
  const robot = ROBOTS[activeRobotId];
  if (btnToggleCuMotion) btnToggleCuMotion.classList.toggle('is-on', cuMotionVisible);
  if (cuCard) cuCard.classList.toggle('is-active', cuMotionVisible);
  if (cuMetrics) cuMetrics.hidden = !cuMotionVisible;
  if (cuHudPill) cuHudPill.hidden = !cuMotionVisible;
  if (hudClearanceWrap) hudClearanceWrap.hidden = !cuMotionVisible;
  if (btnPlanLinear) btnPlanLinear.classList.toggle('is-active', cuMotionVisible && cuMotionPlanner === 'linear');
  if (btnPlanCuMotion) btnPlanCuMotion.classList.toggle('is-active', cuMotionVisible && cuMotionPlanner === 'cumotion');

  if (!cuMotionVisible) {
    if (cuCard) cuCard.classList.remove('is-collision');
    if (cuBadge) {
      cuBadge.textContent = '未啟用';
      cuBadge.className = 'cumotion-badge';
    }
    if (modePill && !waveDemo && robot) {
      modePill.textContent = `${robot.dof}-DOF 滑桿`;
      modePill.classList.remove('demo');
    }
  } else if (modePill) {
    if (cuMotionPlaying) {
      modePill.textContent = cuMotionPlanner === 'cumotion' ? 'cuMotion 避障規劃' : '直線插值撞擊測試';
      modePill.classList.toggle('demo', cuMotionPlanner === 'cumotion');
    } else if (robot) {
      modePill.textContent = `${robot.dof}-DOF 滑桿`;
      modePill.classList.remove('demo');
    }
  }
}

function setCuMotionMode(visible, planner = cuMotionPlanner, startPlayback = true) {
  cuMotionVisible = visible;
  cuMotionPlanner = planner;
  cuMotionGroup.visible = visible;

  if (visible) {
    if (waveDemo) setWaveMode(false);
    poseAnim = null;
    setPoseButtonsUI('');
    if (!cuObstacle && activeBuild) rebuildCuMotionScene(ROBOTS[activeRobotId]);
    updateCuMotionVisualEmphasis();
    if (startPlayback) {
      cuMotionPlaying = true;
      cuMotionTime = 0;
    }
    const robot = ROBOTS[activeRobotId];
    if (statusEl && robot) {
      statusEl.textContent =
        planner === 'cumotion'
          ? `Isaac ROS cuMotion：${robot.name} 正以無碰撞弧線軌跡越過障礙物（A ↔ B）`
          : `撞擊對照測試：${robot.name} 正以直線插值穿越障礙物半徑（A ↔ B）`;
    }
  } else {
    cuMotionPlaying = false;
  }
  updateCuMotionUI();
}

function updateCuMotionClearance(nowSec) {
  if (!cuMotionVisible || !cuObstacle || !cuVisuals) return;

  const dx = tmpTcpVec.x - cuObstacle.x;
  const dz = tmpTcpVec.z - cuObstacle.z;
  const dr = Math.hypot(dx, dz) - cuObstacle.radius;
  const dy = tmpTcpVec.y - cuObstacle.height;

  let dist;
  if (dr > 0 && dy > 0) dist = Math.hypot(dr, dy);
  else if (dr > 0) dist = dr;
  else if (dy > 0) dist = dy;
  else dist = Math.max(dr, dy);

  const clearanceMm = Math.round((dist - cuObstacle.safetyPad) * 1000);
  const isColliding = clearanceMm <= 0;
  const clrText = `${clearanceMm >= 0 ? '+' : ''}${clearanceMm} mm`;

  if (cuHudPill) {
    cuHudPill.classList.toggle('is-collision', isColliding);
    cuHudPill.textContent = isColliding
      ? `⚠ COLLISION 碰撞警示 · ${clrText}`
      : `cuMotion · 障礙物淨空 ${clrText}`;
  }
  if (hudClearanceWrap && hudClearanceEl) {
    hudClearanceWrap.classList.toggle('is-collision', isColliding);
    hudClearanceEl.textContent = `${clearanceMm >= 0 ? '+' : ''}${clearanceMm}`;
  }
  if (cuCard) cuCard.classList.toggle('is-collision', isColliding);
  if (cuBadge) {
    cuBadge.textContent = isColliding ? 'COLLISION' : cuMotionPlanner === 'cumotion' ? '無碰撞通過' : '安全距離';
    cuBadge.className = `cumotion-badge ${isColliding ? 'collision' : 'safe'}`;
  }
  if (panelClearanceEl) {
    panelClearanceEl.textContent = clrText;
    panelClearanceEl.className = isColliding ? 'collision' : 'safe';
  }
  if (panelPlannerEl) {
    panelPlannerEl.textContent = cuMotionPlanner === 'cumotion' ? 'cuMotion 避障' : '直線插值';
    panelPlannerEl.className = isColliding ? 'collision' : cuMotionPlanner === 'cumotion' ? 'safe' : '';
  }

  // Pulse obstacle ring & glow when TCP enters obstacle safety radius
  if (isColliding) {
    const pulse = 0.5 + 0.5 * Math.sin(nowSec * 14);
    cuVisuals.bandMat.color.setHex(0xef4444);
    cuVisuals.bandMat.emissive.setHex(0xdc2626);
    cuVisuals.bandMat.emissiveIntensity = 0.9 + pulse * 1.1;
    cuVisuals.pylonMat.emissive.setHex(0x7f1d1d);
    cuVisuals.pylonMat.emissiveIntensity = 0.35 + pulse * 0.55;
    cuVisuals.safetyMat.color.setHex(0xef4444);
    cuVisuals.safetyMat.opacity = 0.22 + pulse * 0.2;
    cuVisuals.warnRingMat.color.setHex(0xf87171);
    cuVisuals.warnRingMat.opacity = 0.72 + pulse * 0.28;
    const ringScale = 1.0 + pulse * 0.14;
    cuVisuals.topWarnRing.scale.setScalar(ringScale);
    cuVisuals.floorWarnRing.scale.setScalar(ringScale);
  } else {
    const idlePulse = 0.5 + 0.5 * Math.sin(nowSec * 3);
    cuVisuals.bandMat.color.setHex(0xf59e0b);
    cuVisuals.bandMat.emissive.setHex(0xd97706);
    cuVisuals.bandMat.emissiveIntensity = 0.45 + idlePulse * 0.15;
    cuVisuals.pylonMat.emissive.setHex(0x0f172a);
    cuVisuals.pylonMat.emissiveIntensity = 0.25;
    cuVisuals.safetyMat.color.setHex(0x38bdf8);
    cuVisuals.safetyMat.opacity = 0.08 + idlePulse * 0.03;
    cuVisuals.warnRingMat.color.setHex(0x38bdf8);
    cuVisuals.warnRingMat.opacity = 0.52;
    cuVisuals.topWarnRing.scale.setScalar(1);
    cuVisuals.floorWarnRing.scale.setScalar(1);
  }
}

// --- TCP 3D Axes Marker ---
function buildTcpTriad() {
  const g = new THREE.Group();
  const len = 0.095;
  const rad = 0.0032;
  const makeAxis = (color, rotAxis, angle, offset) => {
    const cyl = new THREE.Mesh(
      new THREE.CylinderGeometry(rad, rad, len, 10),
      new THREE.MeshBasicMaterial({ color })
    );
    if (rotAxis) cyl.rotateOnAxis(rotAxis, angle);
    cyl.position.set(...offset);
    return cyl;
  };
  g.add(makeAxis(0xf87171, new THREE.Vector3(0, 0, 1), -Math.PI / 2, [len / 2, 0, 0])); // +X
  g.add(makeAxis(0xa9ec70, null, 0, [0, len / 2, 0]));                                  // +Y
  g.add(makeAxis(0x38bdf8, new THREE.Vector3(1, 0, 0), Math.PI / 2, [0, 0, len / 2]));  // +Z
  const tip = new THREE.Mesh(
    new THREE.SphereGeometry(0.011, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  g.add(tip);
  return g;
}

// --- OBJ Loader + Cache ---
const objLoader = new OBJLoader();
const objCache = new Map();

async function fetchObjGroup(url) {
  if (objCache.has(url)) return objCache.get(url);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`網格下載失敗 (${res.status}): ${url.split('/').pop()}`);
  const text = await res.text();
  const parsed = objLoader.parse(text);
  parsed.traverse(child => {
    if (child.isMesh && child.geometry && !child.geometry.attributes.normal) {
      child.geometry.computeVertexNormals();
    }
  });
  objCache.set(url, parsed);
  return parsed;
}

function collectMeshFiles(node, out = new Set()) {
  if (node.meshes) {
    for (const m of node.meshes) out.add(m.file);
  }
  if (node.child) collectMeshFiles(node.child, out);
  return out;
}

function mjQuat(q) {
  // MuJoCo quat is [w, x, y, z]; Three.js Quaternion is (x, y, z, w)
  return new THREE.Quaternion(q[1], q[2], q[3], q[0]).normalize();
}

// --- Build MuJoCo Menagerie Robot Hierarchy ---
async function buildMenagerieRobot(robot, onProgress) {
  const files = [...collectMeshFiles(robot.tree)];
  let loaded = 0;
  await Promise.all(
    files.map(async file => {
      await fetchObjGroup(robot.assetBase + file);
      loaded++;
      if (onProgress) onProgress(loaded, files.length);
    })
  );

  const root = new THREE.Group();
  const joints = [];
  let tcpNode = null;
  const palette = MAT_PALETTES[robot.id];

  function buildNode(spec, parent) {
    const frame = new THREE.Group();
    if (spec.pos) frame.position.set(...spec.pos);
    if (spec.quat) frame.quaternion.copy(mjQuat(spec.quat));
    parent.add(frame);

    let host = frame;
    if (spec.joint) {
      const pivot = new THREE.Group();
      frame.add(pivot);
      joints.push({
        pivot,
        axis: new THREE.Vector3(...spec.joint.axis).normalize(),
        label: spec.joint.label,
        range: spec.joint.range
      });
      host = pivot;
    }

    if (spec.meshes) {
      for (const mSpec of spec.meshes) {
        const cached = objCache.get(robot.assetBase + mSpec.file);
        const clone = cached.clone(true);
        const mat = palette[mSpec.mat] || palette.gray || palette.white;
        clone.traverse(child => {
          if (child.isMesh) {
            child.material = mat;
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });
        host.add(clone);
      }
    }

    if (spec.tcp) {
      tcpNode = new THREE.Group();
      tcpNode.position.set(...spec.tcp);
      tcpNode.add(buildTcpTriad());
      host.add(tcpNode);
    }

    if (spec.child) buildNode(spec.child, host);
  }

  buildNode(robot.tree, root);
  return { root, joints, tcpNode, meshCount: files.length };
}

// --- Procedural Industrial PBR Sculpture: ABB IRB 1200-5/0.9 (Z-up meters) ---
function addPart(parent, geo, mat, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos);
  m.rotation.set(...rot);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function buildAbbIrb1200(robot) {
  const M = MAT_PALETTES.irb1200;
  const root = new THREE.Group();
  const joints = [];
  const jDefs = robot.joints;

  // Base pedestal (fixed)
  const base = new THREE.Group();
  root.add(base);
  addPart(base, new THREE.CylinderGeometry(0.145, 0.165, 0.04, 36), M.cast, [0, 0, 0.02], [Math.PI / 2, 0, 0]);
  addPart(base, new THREE.CylinderGeometry(0.118, 0.135, 0.15, 36), M.cast, [0, 0, 0.115], [Math.PI / 2, 0, 0]);
  addPart(base, new THREE.CylinderGeometry(0.123, 0.123, 0.014, 36), M.orange, [0, 0, 0.185], [Math.PI / 2, 0, 0]);
  // Rear electrical connector housing
  addPart(base, new THREE.BoxGeometry(0.095, 0.11, 0.11), M.cast, [-0.125, 0, 0.085]);
  addPart(base, new THREE.CylinderGeometry(0.016, 0.016, 0.04, 16), M.steel, [-0.178, -0.025, 0.085], [0, 0, Math.PI / 2]);
  addPart(base, new THREE.CylinderGeometry(0.014, 0.014, 0.04, 16), M.steel, [-0.178, 0.025, 0.085], [0, 0, Math.PI / 2]);

  // J1 Turret (Base rotation at z = 0.195, J2 axis at z = 0.399)
  const j1Frame = new THREE.Group();
  j1Frame.position.set(0, 0, 0.195);
  base.add(j1Frame);
  const j1Pivot = new THREE.Group();
  j1Frame.add(j1Pivot);
  joints.push({ pivot: j1Pivot, axis: new THREE.Vector3(...jDefs[0].axis), label: jDefs[0].label, range: jDefs[0].range });

  addPart(j1Pivot, new THREE.CylinderGeometry(0.112, 0.118, 0.105, 36), M.white, [0, 0, 0.052], [Math.PI / 2, 0, 0]);
  // Cast shoulder yoke
  addPart(j1Pivot, new THREE.BoxGeometry(0.175, 0.165, 0.175), M.white, [0.0, 0, 0.165]);
  // Side harmonic drive & servo housing
  addPart(j1Pivot, new THREE.CylinderGeometry(0.086, 0.086, 0.215, 32), M.white, [0, 0, 0.204]);
  addPart(j1Pivot, new THREE.CylinderGeometry(0.068, 0.068, 0.228, 32), M.cast, [0, 0, 0.204]);
  addPart(j1Pivot, new THREE.CylinderGeometry(0.052, 0.052, 0.06, 24), M.cast, [-0.115, 0.035, 0.155], [0, 0, Math.PI / 2]);
  // ABB Orange shoulder accent cap
  addPart(j1Pivot, new THREE.CylinderGeometry(0.052, 0.052, 0.236, 28), M.orange, [0, 0, 0.204]);

  // J2 Lower Arm (length = 0.448m along +Z)
  const j2Frame = new THREE.Group();
  j2Frame.position.set(0, 0, 0.204);
  j1Pivot.add(j2Frame);
  const j2Pivot = new THREE.Group();
  j2Frame.add(j2Pivot);
  joints.push({ pivot: j2Pivot, axis: new THREE.Vector3(...jDefs[1].axis), label: jDefs[1].label, range: jDefs[1].range });

  // Sculpted cast-aluminum lower arm beam with tapered side ribs
  addPart(j2Pivot, new THREE.BoxGeometry(0.118, 0.095, 0.448), M.white, [0, 0, 0.224]);
  addPart(j2Pivot, new THREE.BoxGeometry(0.132, 0.034, 0.36), M.white, [0, 0, 0.224]);
  // ABB Orange Foundry Stripe along lower arm
  addPart(j2Pivot, new THREE.BoxGeometry(0.122, 0.018, 0.28), M.orange, [0, 0.044, 0.23]);
  addPart(j2Pivot, new THREE.BoxGeometry(0.122, 0.018, 0.28), M.orange, [0, -0.044, 0.23]);
  // Corrugated black dress-pack cable loop on side of lower arm
  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.065, -0.068, 0.02),
    new THREE.Vector3(-0.092, -0.088, 0.16),
    new THREE.Vector3(-0.088, -0.082, 0.32),
    new THREE.Vector3(-0.055, -0.064, 0.44)
  ]);
  addPart(j2Pivot, new THREE.TubeGeometry(cableCurve, 28, 0.015, 12, false), M.cable);
  // Cable clamps
  addPart(j2Pivot, new THREE.CylinderGeometry(0.021, 0.021, 0.018, 16), M.cast, [-0.091, -0.086, 0.16], [Math.PI / 2, 0, 0]);
  addPart(j2Pivot, new THREE.CylinderGeometry(0.021, 0.021, 0.018, 16), M.cast, [-0.088, -0.082, 0.32], [Math.PI / 2, 0, 0]);

  // J3 Elbow & Upper Arm Housing (z = 0.448, offset z = +0.042, forearm length = 0.451 along +X)
  const j3Frame = new THREE.Group();
  j3Frame.position.set(0, 0, 0.448);
  j2Pivot.add(j3Frame);
  const j3Pivot = new THREE.Group();
  j3Frame.add(j3Pivot);
  joints.push({ pivot: j3Pivot, axis: new THREE.Vector3(...jDefs[2].axis), label: jDefs[2].label, range: jDefs[2].range });

  // Elbow drum + rear motor pack
  addPart(j3Pivot, new THREE.CylinderGeometry(0.072, 0.072, 0.155, 28), M.white, [0, 0, 0]);
  addPart(j3Pivot, new THREE.CylinderGeometry(0.052, 0.052, 0.168, 28), M.orange, [0, 0, 0]);
  addPart(j3Pivot, new THREE.BoxGeometry(0.165, 0.118, 0.118), M.white, [0.03, 0, 0.036]);
  // Rear J4/J5 motor cylinders
  addPart(j3Pivot, new THREE.CylinderGeometry(0.038, 0.038, 0.135, 20), M.cast, [-0.105, 0.028, 0.042], [0, 0, Math.PI / 2]);
  addPart(j3Pivot, new THREE.CylinderGeometry(0.034, 0.034, 0.12, 20), M.cast, [-0.10, -0.03, 0.042], [0, 0, Math.PI / 2]);
  // Forearm collar
  addPart(j3Pivot, new THREE.CylinderGeometry(0.056, 0.064, 0.12, 24), M.white, [0.145, 0, 0.042], [0, 0, Math.PI / 2]);

  // J4 Forearm Roll (at x = 0.20, z = 0.042)
  const j4Frame = new THREE.Group();
  j4Frame.position.set(0.20, 0, 0.042);
  j3Pivot.add(j4Frame);
  const j4Pivot = new THREE.Group();
  j4Frame.add(j4Pivot);
  joints.push({ pivot: j4Pivot, axis: new THREE.Vector3(...jDefs[3].axis), label: jDefs[3].label, range: jDefs[3].range });

  // Tapered cylindrical forearm tube (to J5 at x = 0.251 -> total 0.451 from J3)
  addPart(j4Pivot, new THREE.CylinderGeometry(0.041, 0.054, 0.235, 28), M.white, [0.118, 0, 0], [0, 0, -Math.PI / 2]);
  addPart(j4Pivot, new THREE.CylinderGeometry(0.055, 0.055, 0.014, 28), M.cast, [0.008, 0, 0], [0, 0, Math.PI / 2]);
  addPart(j4Pivot, new THREE.CylinderGeometry(0.045, 0.045, 0.012, 28), M.orange, [0.21, 0, 0], [0, 0, Math.PI / 2]);
  // Top pneumatic dress conduit
  addPart(j4Pivot, new THREE.CylinderGeometry(0.011, 0.011, 0.19, 12), M.cable, [0.11, 0, 0.058], [0, 0, Math.PI / 2]);

  // J5 Wrist Pitch (at x = 0.251)
  const j5Frame = new THREE.Group();
  j5Frame.position.set(0.251, 0, 0);
  j4Pivot.add(j5Frame);
  const j5Pivot = new THREE.Group();
  j5Frame.add(j5Pivot);
  joints.push({ pivot: j5Pivot, axis: new THREE.Vector3(...jDefs[4].axis), label: jDefs[4].label, range: jDefs[4].range });

  addPart(j5Pivot, new THREE.CylinderGeometry(0.042, 0.042, 0.092, 24), M.cast, [0, 0, 0]);
  addPart(j5Pivot, new THREE.BoxGeometry(0.052, 0.056, 0.068), M.white, [0.032, 0, 0]);

  // J6 Tool Flange Roll (at x = 0.064, TCP at x = 0.082 from J5)
  const j6Frame = new THREE.Group();
  j6Frame.position.set(0.064, 0, 0);
  j5Pivot.add(j6Frame);
  const j6Pivot = new THREE.Group();
  j6Frame.add(j6Pivot);
  joints.push({ pivot: j6Pivot, axis: new THREE.Vector3(...jDefs[5].axis), label: jDefs[5].label, range: jDefs[5].range });

  addPart(j6Pivot, new THREE.CylinderGeometry(0.032, 0.034, 0.018, 28), M.steel, [0.009, 0, 0], [0, 0, Math.PI / 2]);
  // 6 ISO flange mounting bolts
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    addPart(
      j6Pivot,
      new THREE.CylinderGeometry(0.0032, 0.0032, 0.006, 8),
      M.cast,
      [0.019, Math.cos(a) * 0.022, Math.sin(a) * 0.022],
      [0, 0, Math.PI / 2]
    );
  }

  const tcpNode = new THREE.Group();
  tcpNode.position.set(0.018, 0, 0);
  tcpNode.add(buildTcpTriad());
  j6Pivot.add(tcpNode);

  return { root, joints, tcpNode, meshCount: 28 };
}

// --- Application State ---
let activeRobotId = 'ur10e';
let activeBuild = null;
let loadToken = 0;
let jointValues = [];
let sliderPairs = [];
let poseAnim = null;
let waveDemo = false;
let waveTime = 0;
let showTcp = true;
let activeView = 'iso';

let prevTime = 0;
let fpsFrames = 0;
let fpsTimer = 0;
let fpsValue = 60;
const tmpTcpVec = new THREE.Vector3();

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const radToDeg = r => Math.round((r * 180) / Math.PI);
const formatAngle = r => `${radToDeg(r) >= 0 ? '+' : ''}${radToDeg(r)}°`;

function applyJointAngles() {
  if (!activeBuild) return;
  const { joints } = activeBuild;
  for (let i = 0; i < joints.length; i++) {
    joints[i].pivot.quaternion.setFromAxisAngle(joints[i].axis, jointValues[i]);
  }
}

function syncSlidersUI() {
  for (let i = 0; i < sliderPairs.length; i++) {
    sliderPairs[i][0].value = jointValues[i];
    sliderPairs[i][1].value = formatAngle(jointValues[i]);
  }
}

function setPoseButtonsUI(activePose) {
  document.querySelectorAll('.pose-btn').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.pose === activePose);
  });
}

function setWaveMode(enabled) {
  waveDemo = enabled;
  if (enabled) {
    poseAnim = null;
    cuMotionPlaying = false;
    waveTime = 0;
  }
  const robot = ROBOTS[activeRobotId];
  if (modePill) {
    modePill.textContent = enabled ? 'Wave Demo 自動展示' : `${robot.dof}-DOF 滑桿`;
    modePill.classList.toggle('demo', enabled);
  }
  const waveBtn = $('toggle-wave');
  if (waveBtn) waveBtn.classList.toggle('is-on', enabled);
  if (enabled) setPoseButtonsUI('wave');
}

function rebuildJointSliders(robot, joints) {
  controlsWrap.innerHTML = '';
  sliderPairs = [];
  for (let i = 0; i < joints.length; i++) {
    const j = joints[i];
    const row = document.createElement('label');
    row.className = 'joint-row';

    const head = document.createElement('span');
    head.className = 'slider-head';

    const title = document.createElement('span');
    title.className = 'joint-title';
    const tag = document.createElement('span');
    tag.className = 'joint-tag';
    tag.textContent = `J${i + 1}`;
    title.append(tag, document.createTextNode(j.label));

    const out = document.createElement('output');
    out.value = formatAngle(jointValues[i]);
    head.append(title, out);

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = j.range[0];
    slider.max = j.range[1];
    slider.step = 0.01;
    slider.value = jointValues[i];
    slider.style.width = '100%';
    slider.oninput = () => {
      poseAnim = null;
      if (waveDemo) setWaveMode(false);
      if (cuMotionPlaying) {
        cuMotionPlaying = false;
        updateCuMotionUI();
      }
      setPoseButtonsUI('');
      jointValues[i] = +slider.value;
      out.value = formatAngle(jointValues[i]);
      applyJointAngles();
    };

    row.append(head, slider);
    controlsWrap.append(row);
    sliderPairs.push([slider, out]);
  }
}

function animateCameraTo(viewKey, immediate = false) {
  const robot = ROBOTS[activeRobotId];
  const view = robot.cameraViews[viewKey] || robot.cameraViews.iso;
  activeView = viewKey;
  document.querySelectorAll('.cam-preset').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.view === viewKey);
  });
  if (immediate) {
    camAnim = null;
    camera.position.set(...view.pos);
    orbit.target.set(...view.target);
    orbit.update();
    return;
  }
  camAnim = {
    startPos: camera.position.clone(),
    endPos: new THREE.Vector3(...view.pos),
    startTarget: orbit.target.clone(),
    endTarget: new THREE.Vector3(...view.target),
    t: 0
  };
}

function updateTcpReadout() {
  if (!activeBuild || !activeBuild.tcpNode) return;
  worldGroup.updateMatrixWorld(true);
  activeBuild.tcpNode.getWorldPosition(tmpTcpVec);
  // Convert Three.js Y-up (m) -> Robot Base Z-up (mm)
  const xMm = Math.round(tmpTcpVec.x * 1000);
  const yMm = Math.round(-tmpTcpVec.z * 1000);
  const zMm = Math.round(tmpTcpVec.y * 1000);

  const fmt = v => (v >= 0 ? `+${v}` : `${v}`);
  $('tcp-x').textContent = fmt(xMm);
  $('tcp-y').textContent = fmt(yMm);
  $('tcp-z').textContent = fmt(zMm);
  $('hud-tcp-x').textContent = fmt(xMm);
  $('hud-tcp-y').textContent = fmt(yMm);
  $('hud-tcp-z').textContent = fmt(zMm);
}

// --- Switch Active Robot ---
async function selectRobot(robotId) {
  const robot = ROBOTS[robotId];
  if (!robot) return;
  const token = ++loadToken;
  activeRobotId = robotId;
  poseAnim = null;
  setWaveMode(false);

  // Update switcher cards UI
  document.querySelectorAll('.arm-card').forEach(card => {
    const isSel = card.dataset.arm === robotId;
    card.classList.toggle('is-active', isSel);
    card.setAttribute('aria-selected', isSel ? 'true' : 'false');
  });

  consoleTitle.textContent = `${robot.name} 關節致動器控制台`;
  armDescEl.textContent = robot.desc;
  updateReachEnvelope(robot);

  // Check if OBJ assets need downloading
  const needsFetch =
    !robot.procedural &&
    [...collectMeshFiles(robot.tree)].some(f => !objCache.has(robot.assetBase + f));

  if (needsFetch) {
    simDot.className = 'hud-dot loading';
    simHud.textContent = `LOADING · ${robot.name}`;
    overlay.hidden = false;
    loadSpinner.hidden = false;
    overlayChip.textContent = robot.sourceTag;
    overlayTitle.textContent = `正在載入 ${robot.fullName} 原廠 3D 模型…`;
    overlayDesc.textContent = '從 Google DeepMind MuJoCo Menagerie 並行下載高解析度 OBJ 網格中…';
    statusEl.textContent = `正在下載 ${robot.name} 原廠網格資產…`;
  }

  try {
    const built = robot.procedural
      ? buildAbbIrb1200(robot)
      : await buildMenagerieRobot(robot, (done, total) => {
          if (token !== loadToken) return;
          overlayDesc.textContent = `已下載 ${done} / ${total} 個原廠 MuJoCo Menagerie OBJ 網格…`;
        });

    if (token !== loadToken) return;

    // Remove previous robot from worldGroup
    if (activeBuild) {
      worldGroup.remove(activeBuild.root);
    }

    activeBuild = built;
    if (activeBuild.tcpNode) activeBuild.tcpNode.visible = showTcp;
    worldGroup.add(activeBuild.root);

    jointValues = robot.poses.home.slice();
    applyJointAngles();
    rebuildJointSliders(robot, activeBuild.joints);
    rebuildCuMotionScene(robot);
    if (cuMotionVisible) {
      cuMotionGroup.visible = true;
      cuMotionPlaying = true;
      cuMotionTime = 0;
      setPoseButtonsUI('');
      updateCuMotionUI();
    } else {
      setPoseButtonsUI('home');
    }
    animateCameraTo(activeView, false);
    updateTcpReadout();

    overlay.hidden = true;
    simDot.className = 'hud-dot live';
    simHud.textContent = `LIVE · ${robot.name} · ${robot.dof}-DOF`;
    statusEl.textContent = robot.procedural
      ? `已載入 ${robot.fullName}（${robot.dof}-DOF · 臂展 ${robot.reachMm} mm · PBR 工業精雕模型）`
      : `已載入 ${robot.fullName} 原廠 Menagerie 實模（${built.meshCount} 個 OBJ 網格 · ${robot.dof}-DOF）`;
  } catch (err) {
    if (token !== loadToken) return;
    simDot.className = 'hud-dot';
    simHud.textContent = `ERROR · ${robot.name}`;
    loadSpinner.hidden = true;
    overlay.hidden = false;
    overlayTitle.textContent = `${robot.name} 模型載入失敗`;
    overlayDesc.textContent = err.message;
    statusEl.textContent = `載入失敗：${err.message}`;
  }
}

// --- Event Listeners ---
document.querySelectorAll('.arm-card').forEach(card => {
  card.addEventListener('click', () => {
    if (card.dataset.arm === activeRobotId && activeBuild) return;
    selectRobot(card.dataset.arm);
  });
});

document.querySelectorAll('.cam-preset').forEach(btn => {
  btn.addEventListener('click', () => animateCameraTo(btn.dataset.view));
});

document.querySelectorAll('.pose-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const poseKey = btn.dataset.pose;
    const robot = ROBOTS[activeRobotId];
    if (!robot || !activeBuild) return;
    if (poseKey === 'wave') {
      setWaveMode(!waveDemo);
      if (!waveDemo) setPoseButtonsUI('');
      return;
    }
    const goal = robot.poses[poseKey];
    if (!goal) return;
    setWaveMode(false);
    if (cuMotionPlaying) {
      cuMotionPlaying = false;
      updateCuMotionUI();
    }
    setPoseButtonsUI(poseKey);
    poseAnim = { from: jointValues.slice(), to: goal.slice(), t: 0 };
  });
});

btnToggleCuMotion.addEventListener('click', () => {
  if (!activeBuild) return;
  setCuMotionMode(!cuMotionVisible, cuMotionPlanner, true);
});

btnPlanLinear.addEventListener('click', () => {
  if (!activeBuild) return;
  setCuMotionMode(true, 'linear', true);
});

btnPlanCuMotion.addEventListener('click', () => {
  if (!activeBuild) return;
  setCuMotionMode(true, 'cumotion', true);
});

$('toggle-envelope').addEventListener('click', e => {
  envelopeGroup.visible = !envelopeGroup.visible;
  e.currentTarget.classList.toggle('is-on', envelopeGroup.visible);
});

$('toggle-tcp').addEventListener('click', e => {
  showTcp = !showTcp;
  e.currentTarget.classList.toggle('is-on', showTcp);
  if (activeBuild?.tcpNode) activeBuild.tcpNode.visible = showTcp;
});

$('toggle-wave').addEventListener('click', () => {
  if (!activeBuild) return;
  setWaveMode(!waveDemo);
  if (!waveDemo) setPoseButtonsUI('');
});

$('reset').addEventListener('click', () => {
  const robot = ROBOTS[activeRobotId];
  if (!robot || !activeBuild) return;
  setWaveMode(false);
  if (cuMotionVisible) setCuMotionMode(false);
  setPoseButtonsUI('home');
  poseAnim = { from: jointValues.slice(), to: robot.poses.home.slice(), t: 0 };
  animateCameraTo('iso');
});

function resize() {
  const parent = canvas.parentElement;
  if (!parent) return;
  const w = Math.max(1, parent.clientWidth);
  const h = Math.max(1, parent.clientHeight);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

window.addEventListener('resize', resize);
resize();

// --- Main Render & Kinematics Loop ---
function frame(now) {
  const dt = prevTime ? Math.min(0.05, (now - prevTime) / 1000) : 0.016;
  prevTime = now;

  if (activeBuild) {
    const robot = ROBOTS[activeRobotId];

    if (cuMotionVisible && cuMotionPlaying && robot.cuMotion) {
      cuMotionTime += dt;
      // Smooth back-and-forth cycle (A -> B -> A) with brief dwell at waypoints
      const halfCycle = 3.2;
      const phase = (cuMotionTime % (halfCycle * 2)) / halfCycle;
      const raw = phase <= 1 ? phase : 2 - phase;
      const s = 0.5 - 0.5 * Math.cos(Math.PI * clamp((raw - 0.08) / 0.84, 0, 1));
      sampleCuMotionJoints(robot, activeBuild.joints, cuMotionPlanner, s, jointValues);
      applyJointAngles();
      syncSlidersUI();
    } else if (waveDemo) {
      waveTime += dt;
      const basePose = robot.poses.home;
      for (let i = 0; i < activeBuild.joints.length; i++) {
        const [minR, maxR] = activeBuild.joints[i].range;
        const target = basePose[i] + Math.sin(waveTime * robot.waveFreq[i] + i * 0.7) * robot.waveAmp[i];
        jointValues[i] = clamp(target, minR, maxR);
      }
      applyJointAngles();
      syncSlidersUI();
    } else if (poseAnim) {
      poseAnim.t = Math.min(1, poseAnim.t + dt * 2.3);
      const ease = 1 - Math.pow(1 - poseAnim.t, 3);
      for (let i = 0; i < jointValues.length; i++) {
        jointValues[i] = poseAnim.from[i] + (poseAnim.to[i] - poseAnim.from[i]) * ease;
      }
      applyJointAngles();
      syncSlidersUI();
      if (poseAnim.t >= 1) poseAnim = null;
    }

    updateTcpReadout();
    updateCuMotionClearance(now / 1000);

    fpsFrames++;
    fpsTimer += dt;
    if (fpsTimer >= 0.5) {
      fpsValue = Math.round(fpsFrames / fpsTimer);
      fpsFrames = 0;
      fpsTimer = 0;
      simHud.textContent = `LIVE · ${robot.name} · ${fpsValue} FPS · ${robot.dof}-DOF`;
    }
  }

  if (camAnim) {
    camAnim.t = Math.min(1, camAnim.t + dt * 3.0);
    const ease = 1 - Math.pow(1 - camAnim.t, 3);
    camera.position.lerpVectors(camAnim.startPos, camAnim.endPos, ease);
    orbit.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, ease);
    if (camAnim.t >= 1) camAnim = null;
  }

  orbit.update();
  renderer.render(threeScene, camera);
  requestAnimationFrame(frame);
}

// Boot studio with UR10e (or URL ?arm=...&cumotion=1)
const _urlParams = new URLSearchParams(location.search);
const _armParam = _urlParams.get('arm');
const _initialArm = ['ur10e', 'iiwa14', 'fr3', 'irb1200'].includes(_armParam) ? _armParam : 'ur10e';
const _cuMotionParam = _urlParams.get('cumotion') === '1';

selectRobot(_initialArm).then(() => {
  if (_cuMotionParam && !cuMotionVisible && btnToggleCuMotion) {
    btnToggleCuMotion.click();
  }
});
requestAnimationFrame(frame);

addEventListener('pagehide', () => {
  envRT.dispose();
  renderer.dispose();
});

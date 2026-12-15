const $ = id => document.getElementById(id);

const canvas = $('arm');
const ctx = canvas.getContext('2d');
const video = $('video');
const camWrap = $('cam-wrap');
const handCanvas = $('hand-overlay');
const handCtx = handCanvas ? handCanvas.getContext('2d') : null;
const camBadge = $('cam-badge');
const pinchFill = $('pinch-fill');
const simDot = $('sim-dot');
const simHud = $('sim-hud');
const modePill = $('mode-pill');
const gripInput = $('grip');
const gripVal = $('grip-val');
const metricScore = $('metric-score');
const metricSamples = $('metric-samples');
const metricJoints = $('metric-joints');
const metricEE = $('metric-ee');
const recordBtn = $('record');

const BASE_X = 300;
const BASE_Y = 400;
const LINK_1 = 180;
const LINK_2 = 155;
const DROP_ZONE = { x: 635, y: 330, w: 130, h: 80 };

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17]
];
const FINGERTIPS = new Set([4, 8, 12, 16, 20]);

let target = [520, 210];
let grip = 1;
let trace = [];
let record = false;
let replay = false;
let start = 0;
let stream = null;
let detector = null;
let lastVideo = -1;
let lastDetect = 0;
let epoch = 0;
let held = false;
let object = [560, 380];
let score = 0;
let handActive = false;
let lastHudUpdate = 0;

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const radToDeg = r => Math.round((r * 180) / Math.PI);

function ik(x, y) {
  const dx = x - BASE_X;
  const dy = y - BASE_Y;
  const d = clamp(Math.hypot(dx, dy), 26, LINK_1 + LINK_2 - 0.1);
  const b = -Math.acos(clamp((d * d - LINK_1 * LINK_1 - LINK_2 * LINK_2) / (2 * LINK_1 * LINK_2), -1, 1));
  const a = Math.atan2(dy, dx) - Math.atan2(LINK_2 * Math.sin(b), LINK_1 + LINK_2 * Math.cos(b));
  const ex = BASE_X + LINK_1 * Math.cos(a);
  const ey = BASE_Y + LINK_1 * Math.sin(a);
  const wx = ex + LINK_2 * Math.cos(a + b);
  const wy = ey + LINK_2 * Math.sin(a + b);
  return [a, b, ex, ey, wx, wy];
}

function syncGripUI() {
  if (gripInput) gripInput.value = grip.toFixed(2);
  if (gripVal) gripVal.textContent = `${Math.round(grip * 100)}%`;
  if (pinchFill) pinchFill.style.width = `${Math.round(grip * 100)}%`;
}

function set(x, y, p) {
  target = [target[0] * 0.65 + x * 0.35, target[1] * 0.65 + y * 0.35];
  grip = grip * 0.65 + p * 0.35;
  syncGripUI();
}

function updateModeUI() {
  if (modePill) {
    modePill.classList.remove('hand', 'replay');
    if (replay) {
      modePill.textContent = '重播示範中';
      modePill.classList.add('replay');
    } else if (handActive) {
      modePill.textContent = '手勢遙操作中';
      modePill.classList.add('hand');
    } else {
      modePill.textContent = '滑鼠控制';
    }
  }
  if (camWrap) camWrap.classList.toggle('tracking', handActive);
  if (simDot) {
    simDot.classList.toggle('rec', record);
    simDot.classList.toggle('live', !record && (handActive || replay));
  }
  if (simHud) {
    if (record) {
      simHud.textContent = `REC · ${trace.length} SAMPLES`;
    } else if (replay) {
      simHud.textContent = `REPLAY · ${trace.length} SAMPLES`;
    } else if (handActive) {
      simHud.textContent = 'HAND TRACK · 2-DOF IK';
    } else {
      simHud.textContent = 'POINTER · 2-DOF IK';
    }
  }
}

// --- Pointer & Slider Controls ---
canvas.onpointerdown = canvas.onpointermove = e => {
  if (e.type === 'pointermove' && !e.buttons) return;
  const r = canvas.getBoundingClientRect();
  target = [
    clamp(((e.clientX - r.left) * 800) / r.width, 16, 784),
    clamp(((e.clientY - r.top) * 480) / r.height, 16, 464)
  ];
};

gripInput.oninput = e => {
  grip = +e.target.value;
  syncGripUI();
};

// --- 21-Point MediaPipe Hand Overlay ---
function clearHandOverlay() {
  if (handCtx && handCanvas) {
    handCtx.clearRect(0, 0, handCanvas.width, handCanvas.height);
  }
}

function drawHandOverlay(landmarks, pinchRatio) {
  if (!handCtx || !handCanvas) return;
  const vw = video.videoWidth || 320;
  const vh = video.videoHeight || 240;
  if (handCanvas.width !== vw || handCanvas.height !== vh) {
    handCanvas.width = vw;
    handCanvas.height = vh;
  }
  handCtx.clearRect(0, 0, vw, vh);
  if (!landmarks) return;

  const px = i => (1 - landmarks[i].x) * vw;
  const py = i => landmarks[i].y * vh;
  const scale = Math.max(1, vw / 320);

  handCtx.save();
  handCtx.lineCap = 'round';
  handCtx.lineJoin = 'round';

  // Glowing cyan 21-point skeleton connections
  handCtx.shadowColor = 'rgba(56, 189, 248, 0.7)';
  handCtx.shadowBlur = 6 * scale;
  handCtx.strokeStyle = 'rgba(56, 189, 248, 0.92)';
  handCtx.lineWidth = 2.4 * scale;
  handCtx.beginPath();
  for (const [a, b] of HAND_CONNECTIONS) {
    handCtx.moveTo(px(a), py(a));
    handCtx.lineTo(px(b), py(b));
  }
  handCtx.stroke();
  handCtx.shadowBlur = 0;

  // Dashed pinch line between thumb tip (4) and index tip (8)
  const pinched = pinchRatio < 0.35;
  handCtx.strokeStyle = pinched ? '#a9ec70' : '#f59e0b';
  handCtx.lineWidth = 2.8 * scale;
  handCtx.setLineDash([4 * scale, 3 * scale]);
  handCtx.beginPath();
  handCtx.moveTo(px(4), py(4));
  handCtx.lineTo(px(8), py(8));
  handCtx.stroke();
  handCtx.setLineDash([]);

  // Palm control anchor ring (landmark 9)
  handCtx.strokeStyle = '#38bdf8';
  handCtx.lineWidth = 1.8 * scale;
  handCtx.beginPath();
  handCtx.arc(px(9), py(9), 9.5 * scale, 0, Math.PI * 2);
  handCtx.stroke();

  // All 21 landmark keypoints
  for (let i = 0; i < landmarks.length; i++) {
    const x = px(i);
    const y = py(i);
    const isTip = FINGERTIPS.has(i);
    const isWrist = i === 0;
    const r = (isTip ? 4.8 : isWrist ? 5.2 : 3.4) * scale;

    handCtx.beginPath();
    handCtx.arc(x, y, r, 0, Math.PI * 2);
    handCtx.fillStyle = isTip ? '#a9ec70' : isWrist ? '#38bdf8' : '#eef4f8';
    handCtx.fill();
    handCtx.lineWidth = 1.4 * scale;
    handCtx.strokeStyle = '#070b10';
    handCtx.stroke();
  }
  handCtx.restore();
}

async function stop() {
  epoch++;
  if (stream) stream.getTracks().forEach(t => t.stop());
  stream = null;
  video.srcObject = null;
  detector?.close();
  detector = null;
  handActive = false;
  clearHandOverlay();
  if (camWrap) camWrap.hidden = true;
  if (camBadge) {
    camBadge.textContent = '等待手部進入畫面…';
    camBadge.classList.remove('active');
  }
  updateModeUI();
  $('state').textContent = '攝影機已關閉';
}

$('stop').onclick = stop;

$('camera').onclick = async () => {
  await stop();
  const token = epoch;
  try {
    if (!navigator.mediaDevices) throw Error('需要 HTTPS 與支援攝影機的瀏覽器');
    $('state').textContent = '正在載入 MediaPipe 手部辨識模型…';
    const lib = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/+esm');
    const files = await lib.FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm');
    const d = await lib.HandLandmarker.createFromOptions(files, {
      baseOptions: {
        modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'
      },
      runningMode: 'VIDEO',
      numHands: 1
    });
    if (token !== epoch) {
      d.close();
      return;
    }
    detector = d;
    const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
    if (token !== epoch) {
      st.getTracks().forEach(t => t.stop());
      return;
    }
    stream = st;
    video.srcObject = st;
    if (camWrap) camWrap.hidden = false;
    await video.play();
    $('state').textContent = '攝影機已啟用：請將手放入右下角預覽畫面';
  } catch (e) {
    if (token === epoch) {
      await stop();
      $('state').textContent = '攝影機或模型載入失敗：' + e.message;
    }
  }
};

recordBtn.onclick = () => {
  record = !record;
  if (record) {
    trace = [];
    start = performance.now();
    replay = false;
  }
  recordBtn.textContent = record ? '停止錄製' : '開始錄製';
  recordBtn.classList.toggle('is-recording', record);
  updateModeUI();
};

$('replay').onclick = () => {
  if (!trace.length) {
    $('state').textContent = '尚未有錄製樣本，請先按「開始錄製」';
    return;
  }
  record = false;
  replay = true;
  start = performance.now();
  recordBtn.textContent = '開始錄製';
  recordBtn.classList.remove('is-recording');
  updateModeUI();
};

$('export').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify({ format: 'cavedu-planar-demo-v1', samples: trace }, null, 2)], {
      type: 'application/json'
    })
  );
  a.download = 'hand-demo.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

$('reset').onclick = () => {
  target = [520, 210];
  grip = 1;
  held = false;
  object = [560, 380];
  score = 0;
  replay = false;
  syncGripUI();
  updateModeUI();
};

// --- Industrial 2D Robot Arm Studio Renderer ---
function roundRectPath(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBackdropAndGrid() {
  // Studio radial vignette backdrop
  const bg = ctx.createRadialGradient(400, 190, 40, 400, 240, 520);
  bg.addColorStop(0, '#142233');
  bg.addColorStop(0.65, '#0c1622');
  bg.addColorStop(1, '#070d14');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 800, 480);

  // Subtle metric workbench grid (minor 20px, major 80px)
  ctx.save();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(148, 184, 209, 0.045)';
  ctx.beginPath();
  for (let gx = 20; gx < 800; gx += 20) {
    ctx.moveTo(gx + 0.5, 0);
    ctx.lineTo(gx + 0.5, 410);
  }
  for (let gy = 20; gy < 410; gy += 20) {
    ctx.moveTo(0, gy + 0.5);
    ctx.lineTo(800, gy + 0.5);
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(148, 184, 209, 0.1)';
  ctx.beginPath();
  for (let gx = 80; gx < 800; gx += 80) {
    ctx.moveTo(gx + 0.5, 0);
    ctx.lineTo(gx + 0.5, 410);
  }
  for (let gy = 80; gy < 410; gy += 80) {
    ctx.moveTo(0, gy + 0.5);
    ctx.lineTo(800, gy + 0.5);
  }
  ctx.stroke();

  // Workspace reach-envelope arc around base
  ctx.setLineDash([5, 6]);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.arc(BASE_X, BASE_Y, LINK_1 + LINK_2, Math.PI * 1.04, Math.PI * 1.98);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function drawWorkbench() {
  // Brushed dark metal workbench deck
  const deckGrad = ctx.createLinearGradient(0, 410, 0, 480);
  deckGrad.addColorStop(0, '#1c2b3a');
  deckGrad.addColorStop(0.18, '#131f2b');
  deckGrad.addColorStop(1, '#0b121a');
  ctx.fillStyle = deckGrad;
  ctx.fillRect(0, 410, 800, 70);

  // Machined top rail bevel
  ctx.fillStyle = 'rgba(148, 184, 209, 0.25)';
  ctx.fillRect(0, 410, 800, 1.5);
  ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
  ctx.fillRect(0, 411.5, 800, 2);

  // Subtle horizontal bench grooves
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 434.5);
  ctx.lineTo(800, 434.5);
  ctx.moveTo(0, 458.5);
  ctx.lineTo(800, 458.5);
  ctx.stroke();
}

function drawDropZone(now) {
  const { x, y, w, h } = DROP_ZONE;
  const inZone = object[0] > x && object[0] < x + w && object[1] > y && object[1] < y + h;
  const pulse = 0.5 + 0.5 * Math.sin(now * 0.0045);

  ctx.save();
  // Ambient glow pad
  const padGrad = ctx.createLinearGradient(x, y, x, y + h);
  const topAlpha = inZone ? 0.24 : held ? 0.14 + pulse * 0.08 : 0.09;
  padGrad.addColorStop(0, `rgba(169, 236, 112, ${topAlpha})`);
  padGrad.addColorStop(1, `rgba(56, 189, 248, ${topAlpha * 0.45})`);

  roundRectPath(x, y, w, h, 8);
  ctx.fillStyle = padGrad;
  ctx.fill();

  // Outer glowing border
  ctx.shadowColor = inZone ? 'rgba(169, 236, 112, 0.7)' : 'rgba(169, 236, 112, 0.35)';
  ctx.shadowBlur = inZone ? 16 : held ? 10 + pulse * 6 : 6;
  ctx.strokeStyle = inZone ? '#a9ec70' : `rgba(169, 236, 112, ${held ? 0.65 + pulse * 0.25 : 0.48})`;
  ctx.lineWidth = inZone ? 2 : 1.5;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Inner dashed frame
  ctx.setLineDash([4, 4]);
  roundRectPath(x + 6, y + 6, w - 12, h - 12, 5);
  ctx.strokeStyle = 'rgba(169, 236, 112, 0.22)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.setLineDash([]);

  // Precision corner L-brackets
  const br = 10;
  ctx.strokeStyle = '#a9ec70';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  // Top-left
  ctx.moveTo(x, y + br); ctx.lineTo(x, y); ctx.lineTo(x + br, y);
  // Top-right
  ctx.moveTo(x + w - br, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + br);
  // Bottom-left
  ctx.moveTo(x, y + h - br); ctx.lineTo(x, y + h); ctx.lineTo(x + br, y + h);
  // Bottom-right
  ctx.moveTo(x + w - br, y + h); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, y + h - br);
  ctx.stroke();

  // Pad label
  ctx.fillStyle = inZone ? '#a9ec70' : 'rgba(169, 236, 112, 0.85)';
  ctx.font = '600 10.5px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('DROP ZONE · 放置區', x + w / 2, y + 20);
  ctx.restore();
}

function drawTrajectoryTrail() {
  if (trace.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const count = trace.length;
  const maxPoints = 240;
  const startIdx = Math.max(0, count - maxPoints);

  // Soft outer glow
  ctx.beginPath();
  for (let i = startIdx; i < count; i++) {
    const pt = trace[i].target;
    if (i === startIdx) ctx.moveTo(pt[0], pt[1]);
    else ctx.lineTo(pt[0], pt[1]);
  }
  ctx.strokeStyle = record ? 'rgba(248, 113, 113, 0.3)' : 'rgba(56, 189, 248, 0.25)';
  ctx.lineWidth = 5;
  ctx.stroke();

  // Crisp segmented fading path
  for (let i = startIdx + 1; i < count; i++) {
    const alpha = 0.15 + 0.85 * ((i - startIdx) / Math.max(1, count - startIdx - 1));
    const p0 = trace[i - 1].target;
    const p1 = trace[i].target;
    ctx.strokeStyle = record
      ? `rgba(248, 113, 113, ${(alpha * 0.92).toFixed(2)})`
      : replay
        ? `rgba(169, 236, 112, ${(alpha * 0.9).toFixed(2)})`
        : `rgba(56, 189, 248, ${(alpha * 0.55).toFixed(2)})`;
    ctx.lineWidth = record || replay ? 2.2 : 1.6;
    ctx.beginPath();
    ctx.moveTo(p0[0], p0[1]);
    ctx.lineTo(p1[0], p1[1]);
    ctx.stroke();
  }

  // Waypoint sample dots during active recording
  if (record) {
    ctx.fillStyle = '#fecaca';
    for (let i = startIdx; i < count; i += 6) {
      const pt = trace[i].target;
      ctx.beginPath();
      ctx.arc(pt[0], pt[1], 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawTargetReticle() {
  const [tx, ty] = target;
  ctx.save();
  ctx.strokeStyle = handActive ? 'rgba(169, 236, 112, 0.5)' : 'rgba(56, 189, 248, 0.45)';
  ctx.lineWidth = 1.25;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.arc(tx, ty, 11, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.beginPath();
  ctx.moveTo(tx - 5, ty);
  ctx.lineTo(tx + 5, ty);
  ctx.moveTo(tx, ty - 5);
  ctx.lineTo(tx, ty + 5);
  ctx.stroke();
  ctx.restore();
}

function drawPayloadCube() {
  const [ox, oy] = object;
  const size = 30;
  const half = size / 2;

  ctx.save();
  // Ground shadow on workbench when near floor
  const shadowScale = clamp(1 - Math.max(0, 395 - oy) / 280, 0.35, 1);
  ctx.fillStyle = `rgba(0, 0, 0, ${(0.38 * shadowScale).toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(ox, 412, 18 * shadowScale, 4.5 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Gripped halo
  if (held) {
    ctx.shadowColor = 'rgba(169, 236, 112, 0.75)';
    ctx.shadowBlur = 14;
  }

  // Beveled metallic amber payload block
  const cubeGrad = ctx.createLinearGradient(ox - half, oy - half, ox + half, oy + half);
  cubeGrad.addColorStop(0, '#fbbf24');
  cubeGrad.addColorStop(0.5, '#f59e0b');
  cubeGrad.addColorStop(1, '#b45309');

  roundRectPath(ox - half, oy - half, size, size, 5);
  ctx.fillStyle = cubeGrad;
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.strokeStyle = held ? '#a9ec70' : '#fde68a';
  ctx.lineWidth = held ? 2 : 1.2;
  ctx.stroke();

  // Top bevel highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  roundRectPath(ox - half + 3, oy - half + 2.5, size - 6, 5, 2.5);
  ctx.fill();

  // Center alignment cross
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(ox - 5, oy + 1);
  ctx.lineTo(ox + 5, oy + 1);
  ctx.moveTo(ox, oy - 4);
  ctx.lineTo(ox, oy + 6);
  ctx.stroke();
  ctx.restore();
}

function drawBasePedestal() {
  ctx.save();
  // Pedestal drop shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(BASE_X, 414, 52, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Bolted flange plate
  const plateGrad = ctx.createLinearGradient(BASE_X - 46, 404, BASE_X + 46, 416);
  plateGrad.addColorStop(0, '#334155');
  plateGrad.addColorStop(0.5, '#475569');
  plateGrad.addColorStop(1, '#1e293b');
  roundRectPath(BASE_X - 46, 405, 92, 11, 3);
  ctx.fillStyle = plateGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 184, 209, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Trapezoidal turret housing
  const turretGrad = ctx.createLinearGradient(BASE_X - 30, 388, BASE_X + 30, 406);
  turretGrad.addColorStop(0, '#273545');
  turretGrad.addColorStop(0.45, '#3b4e63');
  turretGrad.addColorStop(1, '#182330');
  ctx.beginPath();
  ctx.moveTo(BASE_X - 34, 405);
  ctx.lineTo(BASE_X - 24, 386);
  ctx.lineTo(BASE_X + 24, 386);
  ctx.lineTo(BASE_X + 34, 405);
  ctx.closePath();
  ctx.fillStyle = turretGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 184, 209, 0.3)';
  ctx.stroke();

  // Mounting bolts
  for (const bx of [BASE_X - 36, BASE_X + 36]) {
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(bx, 410.5, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawMetallicLink(x1, y1, x2, y2, wStart, wEnd, accentColor) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);

  ctx.save();
  ctx.translate(x1, y1);
  ctx.rotate(angle);

  // Soft drop shadow
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 5;

  // Tapered structural beam silhouette
  const r1 = wStart / 2;
  const r2 = wEnd / 2;
  ctx.beginPath();
  ctx.moveTo(0, -r1);
  ctx.lineTo(len, -r2);
  ctx.arc(len, 0, r2, -Math.PI / 2, Math.PI / 2);
  ctx.lineTo(0, r1);
  ctx.arc(0, 0, r1, Math.PI / 2, -Math.PI / 2);
  ctx.closePath();

  // Brushed metallic cross-section gradient
  const grad = ctx.createLinearGradient(0, -r1, 0, r1);
  grad.addColorStop(0, '#5a738a');
  grad.addColorStop(0.22, '#9fb6c8');
  grad.addColorStop(0.45, '#5b7287');
  grad.addColorStop(0.78, '#293949');
  grad.addColorStop(1, '#1a2633');
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Outer machined edge stroke
  ctx.strokeStyle = 'rgba(226, 238, 248, 0.35)';
  ctx.lineWidth = 1.25;
  ctx.stroke();

  // Inner specular top highlight
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(14, -r1 + 4);
  ctx.lineTo(len - 14, -r2 + 4);
  ctx.stroke();

  // Recessed CNC weight-reduction channel
  const slotPad = 28;
  if (len > slotPad * 2 + 12) {
    const slotW = len - slotPad * 2;
    const slotH = Math.max(5, Math.min(r1, r2) * 0.62);
    roundRectPath(slotPad, -slotH / 2, slotW, slotH, slotH / 2);
    ctx.fillStyle = '#0e1722';
    ctx.fill();
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  ctx.restore();
}

function drawServoJoint(jx, jy, radius, ringColor) {
  ctx.save();
  // Outer dark anodized servo housing
  ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.arc(jx, jy, radius, 0, Math.PI * 2);
  const housingGrad = ctx.createRadialGradient(jx - radius * 0.3, jy - radius * 0.3, 1, jx, jy, radius);
  housingGrad.addColorStop(0, '#475569');
  housingGrad.addColorStop(0.6, '#1e293b');
  housingGrad.addColorStop(1, '#0f172a');
  ctx.fillStyle = housingGrad;
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.strokeStyle = 'rgba(148, 184, 209, 0.45)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Accent status ring
  ctx.beginPath();
  ctx.arc(jx, jy, radius * 0.68, 0, Math.PI * 2);
  ctx.strokeStyle = ringColor;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Inner machined cap
  ctx.beginPath();
  ctx.arc(jx, jy, radius * 0.36, 0, Math.PI * 2);
  ctx.fillStyle = '#cbd5e1';
  ctx.fill();

  // 4 micro fastener dots
  ctx.fillStyle = 'rgba(203, 213, 225, 0.55)';
  for (let k = 0; k < 4; k++) {
    const ang = (k * Math.PI) / 2 + Math.PI / 4;
    ctx.beginPath();
    ctx.arc(jx + Math.cos(ang) * radius * 0.82, jy + Math.sin(ang) * radius * 0.82, 1.35, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawParallelGripper(wx, wy) {
  const spread = 8 + grip * 12;
  const activeColor = held ? '#a9ec70' : grip < 0.25 ? '#f59e0b' : '#38bdf8';

  ctx.save();
  // Linear rail crossbar
  const railW = Math.max(36, spread * 2 + 16);
  const railGrad = ctx.createLinearGradient(wx - railW / 2, wy - 5, wx - railW / 2, wy + 7);
  railGrad.addColorStop(0, '#475569');
  railGrad.addColorStop(0.5, '#1e293b');
  railGrad.addColorStop(1, '#0f172a');
  roundRectPath(wx - railW / 2, wy - 4, railW, 10, 3);
  ctx.fillStyle = railGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 184, 209, 0.4)';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // Articulated left & right jaws
  for (const dir of [-1, 1]) {
    const jx = wx + dir * spread;
    ctx.beginPath();
    ctx.moveTo(jx - dir * 3, wy + 5);
    ctx.lineTo(jx + dir * 4.5, wy + 5);
    ctx.lineTo(jx + dir * 4.5, wy + 17);
    ctx.lineTo(jx + dir * 1.5, wy + 26);
    ctx.lineTo(jx - dir * 2.5, wy + 26);
    ctx.lineTo(jx - dir * 2.5, wy + 15);
    ctx.closePath();

    const jawGrad = ctx.createLinearGradient(jx - 4, wy + 5, jx + 4, wy + 26);
    jawGrad.addColorStop(0, '#cbd5e1');
    jawGrad.addColorStop(1, '#64748b');
    ctx.fillStyle = jawGrad;
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Inner rubberized grip pad
    ctx.fillStyle = activeColor;
    ctx.fillRect(dir < 0 ? jx + 0.5 : jx - 2.5, wy + 15, 2, 10);
  }

  // Gripper status LED on rail center
  ctx.fillStyle = activeColor;
  ctx.shadowColor = activeColor;
  ctx.shadowBlur = 7;
  ctx.beginPath();
  ctx.arc(wx, wy + 1, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCanvasHud(now) {
  ctx.save();
  const label = `SCORE ${score}  ·  SAMPLES ${trace.length}`;
  ctx.font = '600 11.5px "JetBrains Mono", ui-monospace, monospace';
  const tw = ctx.measureText(label).width;
  const padX = 12;
  const boxW = tw + padX * 2 + (record ? 16 : 0);
  const boxH = 26;
  const bx = 800 - boxW - 14;
  const by = 14;

  roundRectPath(bx, by, boxW, boxH, 13);
  ctx.fillStyle = 'rgba(8, 14, 22, 0.76)';
  ctx.fill();
  ctx.strokeStyle = record ? 'rgba(248, 113, 113, 0.55)' : 'rgba(148, 184, 209, 0.24)';
  ctx.lineWidth = 1;
  ctx.stroke();

  let textX = bx + padX;
  if (record) {
    const blink = Math.sin(now * 0.008) > -0.2;
    ctx.fillStyle = blink ? '#f87171' : 'rgba(248, 113, 113, 0.25)';
    ctx.beginPath();
    ctx.arc(bx + 12, by + boxH / 2, 3.5, 0, Math.PI * 2);
    ctx.fill();
    textX += 12;
  }

  ctx.fillStyle = '#eef4f8';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, textX, by + boxH / 2 + 0.5);
  ctx.restore();
}

// --- Main Loop ---
function frame(now) {
  if (detector && video.readyState >= 2 && video.currentTime !== lastVideo && now - lastDetect > 40 && !replay) {
    lastVideo = video.currentTime;
    lastDetect = now;
    try {
      const p = detector.detectForVideo(video, now).landmarks[0];
      if (p) {
        handActive = true;
        const dist = (a, b) => Math.hypot(p[a].x - p[b].x, p[a].y - p[b].y, p[a].z - p[b].z);
        const pinchRatio = dist(4, 8) / Math.max(0.001, dist(0, 9));
        drawHandOverlay(p, pinchRatio);
        set(
          100 + (1 - p[9].x) * 620,
          40 + p[9].y * 390,
          clamp((pinchRatio - 0.15) / 0.8, 0, 1)
        );
        if (camBadge) {
          camBadge.textContent = '21 關鍵點追蹤中';
          camBadge.classList.add('active');
        }
        $('state').textContent = '手部追蹤中（21 關鍵點）';
      } else {
        handActive = false;
        clearHandOverlay();
        if (camBadge) {
          camBadge.textContent = '等待手部進入畫面…';
          camBadge.classList.remove('active');
        }
        $('state').textContent = '未偵測到手部，保持最後姿態';
      }
      updateModeUI();
    } catch (e) {
      $('state').textContent = e.message;
    }
  }

  if (replay) {
    const t = now - start;
    const i = trace.findIndex(item => item.t >= t);
    if (i < 0) {
      replay = false;
      updateModeUI();
    } else {
      target = trace[i].target.slice();
      grip = trace[i].grip;
      syncGripUI();
    }
  }

  const [a, b, ex, ey, wx, wy] = ik(...target);

  if (record && (!trace.length || now - start - trace.at(-1).t >= 50) && trace.length < 12000) {
    trace.push({ t: now - start, target: target.slice(), grip, joints: [a, b] });
  }

  if (grip < 0.25 && !held && Math.hypot(wx - object[0], wy - object[1]) < 36) {
    held = true;
  }
  if (held) {
    object = [wx, wy];
    if (grip > 0.6) {
      held = false;
      if (object[0] > DROP_ZONE.x && object[1] > DROP_ZONE.y) score++;
    }
  }

  // Render studio scene
  drawBackdropAndGrid();
  drawWorkbench();
  drawDropZone(now);
  drawTrajectoryTrail();
  drawTargetReticle();
  drawBasePedestal();
  drawMetallicLink(BASE_X, BASE_Y, ex, ey, 30, 24, 'rgba(56, 189, 248, 0.5)');
  drawMetallicLink(ex, ey, wx, wy, 23, 18, 'rgba(169, 236, 112, 0.5)');
  drawParallelGripper(wx, wy);
  drawServoJoint(BASE_X, BASE_Y, 17, '#38bdf8');
  drawServoJoint(ex, ey, 14, '#38bdf8');
  drawServoJoint(wx, wy, 10.5, held ? '#a9ec70' : '#38bdf8');
  drawPayloadCube();
  drawCanvasHud(now);

  // Throttled panel telemetry DOM updates (~15 Hz)
  if (now - lastHudUpdate > 66) {
    lastHudUpdate = now;
    if (metricScore) metricScore.textContent = String(score);
    if (metricSamples) metricSamples.textContent = String(trace.length);
    if (metricJoints) metricJoints.textContent = `${radToDeg(a)}° / ${radToDeg(b)}°`;
    if (metricEE) metricEE.textContent = `${Math.round(wx)}, ${Math.round(wy)}`;
    if (record && simHud) simHud.textContent = `REC · ${trace.length} SAMPLES`;
  }

  requestAnimationFrame(frame);
}

syncGripUI();
updateModeUI();
requestAnimationFrame(frame);
addEventListener('pagehide', stop);

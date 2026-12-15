const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17]
];
const FINGERTIPS = new Set([4, 8, 12, 16, 20]);

const camWrap = $('cam-wrap');
const handCanvas = $('hand-overlay');
const handCtx = handCanvas ? handCanvas.getContext('2d') : null;
const camBadge = $('cam-badge');
const pinchFill = $('pinch-fill');
const modePill = $('mode-pill');

let stream = null;
let detector = null;
let epoch = 0;
let last = -1;
let raf = 0;

function clearHandOverlay() {
  if (handCanvas && handCtx) {
    handCtx.clearRect(0, 0, handCanvas.width, handCanvas.height);
  }
}

function drawHandOverlay(landmarks, video, pinchRatio) {
  if (!handCanvas || !handCtx) return;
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

  // Soft outer glow for 21-point skeleton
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

  // Pinch line between thumb tip (4) and index tip (8)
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

function setHandModeUI(active) {
  if (modePill) {
    modePill.classList.toggle('hand', active);
    if (active) {
      modePill.textContent = '手勢控力中';
    } else {
      const m = $('mode');
      modePill.textContent = m && m.value === 'manual' ? '手動開合' : '力回授';
    }
  }
  if (camWrap) camWrap.classList.toggle('tracking', active);
}

async function stop() {
  epoch++;
  cancelAnimationFrame(raf);
  stream?.getTracks().forEach(t => t.stop());
  stream = null;
  detector?.close();
  detector = null;
  const v = $('handvideo');
  if (v) v.srcObject = null;
  clearHandOverlay();
  setHandModeUI(false);
  if (camWrap) camWrap.hidden = true;
  if (camBadge) {
    camBadge.textContent = '等待手部進入畫面…';
    camBadge.classList.remove('active');
  }
  if (pinchFill) pinchFill.style.width = '0%';
  $('camstatus').textContent = '攝影機已關閉';
}

$('stopcam').onclick = stop;

$('camera').onclick = async () => {
  await stop();
  const e = epoch;
  try {
    $('camstatus').textContent = '正在載入 MediaPipe 手部辨識模型…';
    const lib = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/+esm');
    const files = await lib.FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm');
    const d = await lib.HandLandmarker.createFromOptions(files, {
      baseOptions: {
        modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'
      },
      runningMode: 'VIDEO',
      numHands: 1
    });
    if (e !== epoch) {
      d.close();
      return;
    }
    detector = d;
    const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
    if (e !== epoch) {
      st.getTracks().forEach(t => t.stop());
      return;
    }
    stream = st;
    const v = $('handvideo');
    v.srcObject = st;
    if (camWrap) camWrap.hidden = false;
    await v.play();
    if (e !== epoch) return;
    last = -1;

    function frame(t) {
      if (e !== epoch) return;
      try {
        if (v.readyState >= 2 && v.currentTime !== last) {
          last = v.currentTime;
          const p = detector.detectForVideo(v, t).landmarks[0];
          if (p) {
            const dist = (a, b) => Math.hypot(p[a].x - p[b].x, p[a].y - p[b].y, p[a].z - p[b].z);
            const pinchRatio = dist(4, 8) / Math.max(0.001, dist(0, 9));
            const f = clamp(1 - (pinchRatio - 0.15) / 0.8, 0, 1);
            drawHandOverlay(p, v, pinchRatio);
            setHandModeUI(true);
            const nextForce = Math.round(0.65 * (+$('force').value) + 35 * f);
            $('force').value = nextForce;
            if ($('fv')) $('fv').value = nextForce;
            if (pinchFill) pinchFill.style.width = `${Math.round(f * 100)}%`;
            if (camBadge) {
              camBadge.textContent = '21 關鍵點追蹤中';
              camBadge.classList.add('active');
            }
            $('camstatus').textContent = '手勢追蹤：捏合增加夾力';
          } else {
            clearHandOverlay();
            setHandModeUI(false);
            if (camBadge) {
              camBadge.textContent = '等待手部進入畫面…';
              camBadge.classList.remove('active');
            }
            $('camstatus').textContent = '未偵測到手，保持最後指令';
          }
        }
      } catch (err) {
        $('camstatus').textContent = err.message;
      }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
  } catch (err) {
    if (e === epoch) {
      await stop();
      $('camstatus').textContent = '啟用失敗：' + err.message;
    }
  }
};

addEventListener('pagehide', stop);

const targets = {
  balloon: [0.14, 0.28],
  berry:   [0.10, 0.34],
  sponge:  [0.22, 0.85],
  tofu:    [0.17, 0.23],
  egg:     [0.12, 0.13],
  water:   [0.19, 0.45]
};
const grips = {
  franka:  [1.00, 1.00],
  robotiq: [0.78, 0.85],
  onrobot: [0.46, 0.65],
  festo:   [0.55, 0.72],
  so101:   [1.12, 0.80]
};

$('learn').onclick = () => {
  const [weight, limit] = targets[$('target').value];
  const [stress, support] = grips[$('gripper').value];
  const mu = +$('friction').value;
  const q = Array.from({ length: 21 }, () => [0, 0, 0]);
  const reward = s => {
    const f = s / 20;
    return f * stress >= limit
      ? -12
      : f * mu * support >= weight
        ? 6 + 4 * clamp(Math.min((f * mu * support) / weight - 1, (limit - f * stress) / limit), 0, 1)
        : -5 + ((f * mu * support) / weight) * 2;
  };
  let seed = 41;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const argmax = a => a.indexOf(Math.max(...a));
  let successes = 0;
  for (let ep = 0; ep < 2000; ep++) {
    let s = 0;
    for (let k = 0; k < 32; k++) {
      const a = rnd() < Math.max(0.06, 0.7 * (1 - ep / 2000)) ? Math.floor(rnd() * 3) : argmax(q[s]);
      const ns = clamp(s + (a === 0 ? -1 : a === 1 ? 1 : 0), 0, 20);
      const done = a === 2 || k === 31;
      const r = done ? reward(ns) : -0.08;
      q[s][a] += 0.18 * (r + (done ? 0 : 0.95 * Math.max(...q[ns])) - q[s][a]);
      s = ns;
      if (done) {
        if (r > 0) successes++;
        break;
      }
    }
  }
  let s = 0;
  for (let i = 0; i < 32; i++) {
    const a = argmax(q[s]);
    if (a === 2) break;
    s = clamp(s + (a === 0 ? -1 : 1), 0, 20);
  }
  $('mode').value = 'force';
  $('force').value = s * 5;
  if ($('fv')) $('fv').value = s * 5;
  $('results').textContent =
    'Q-learning：2000 回合；訓練成功 ' + successes + ' 回合；策略輸出 ' + (s * 5) +
    ' / 100；代理獎勵 ' + reward(s).toFixed(2) + '。離散假設環境，非真實接觸訓練。';
};

const $ = (id) => document.getElementById(id);
const canvas = $('el-canvas');
const ctx = canvas.getContext('2d');

let latencyMs = 18;
let controlHz = 50;
let chunkH = 16;
let targetSpeed = 1.0;

let simTime = 0;
let lastInferTime = -999;
const targetHistory = [];
let armPos = { x: 380, y: 210 };
let plannedTarget = { x: 380, y: 210 };
const errHist = [];

function getTargetPos(t) {
  return {
    x: 380 + Math.cos(t * 1.45 * targetSpeed) * 210,
    y: 210 + Math.sin(t * 2.15 * targetSpeed) * 115
  };
}

function updateSliders() {
  $('lat-slider').value = latencyMs; $('lat-val').textContent = `${latencyMs} ms`;
  $('hz-slider').value = controlHz; $('hz-val').textContent = `${controlHz} Hz`;
  $('chunk-slider').value = chunkH; $('chunk-val').textContent = String(chunkH);
  $('spd-slider').value = targetSpeed; $('spd-val').textContent = `${targetSpeed.toFixed(1)}x`;
  $('perf-pill').textContent = latencyMs <= 30 ? 'ORIN REALTIME' : latencyMs <= 70 ? 'MODERATE LAG' : 'HIGH LATENCY LAG';
}

document.querySelectorAll('.preset-btn').forEach(b => {
  b.onclick = () => {
    document.querySelectorAll('.preset-btn').forEach(x => x.classList.remove('is-active'));
    b.classList.add('is-active');
    latencyMs = +b.dataset.lat;
    controlHz = +b.dataset.hz;
    chunkH = +b.dataset.chunk;
    updateSliders();
  };
});

$('lat-slider').oninput = () => { latencyMs = +$('lat-slider').value; updateSliders(); };
$('hz-slider').oninput = () => { controlHz = +$('hz-slider').value; updateSliders(); };
$('chunk-slider').oninput = () => { chunkH = +$('chunk-slider').value; updateSliders(); };
$('spd-slider').oninput = () => { targetSpeed = +$('spd-slider').value; updateSliders(); };

let prev = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - prev) / 1000);
  prev = now;
  simTime += dt;

  const curTarget = getTargetPos(simTime);
  targetHistory.push({ t: simTime, pos: curTarget });
  while (targetHistory.length > 240) targetHistory.shift();

  // Sample delayed observation according to inference period (1/controlHz) + latencyMs
  const period = 1 / Math.max(1, controlHz);
  if (simTime - lastInferTime >= period) {
    lastInferTime = simTime;
    const obsTime = simTime - latencyMs / 1000;
    const delayed = targetHistory.find(h => h.t >= obsTime) || targetHistory[0];
    if (delayed) {
      // Action chunk extrapolation degrades when chunkH is large under high latency
      const chunkJitter = (chunkH > 12 && latencyMs > 60) ? (Math.random() - 0.5) * (latencyMs * 0.28) : 0;
      plannedTarget = { x: delayed.pos.x + chunkJitter, y: delayed.pos.y + chunkJitter };
    }
  }

  // Arm servo tracks plannedTarget
  const servoRate = Math.min(1, dt * (controlHz * 0.32));
  armPos.x += (plannedTarget.x - armPos.x) * servoRate;
  armPos.y += (plannedTarget.y - armPos.y) * servoRate;

  const errPx = Math.hypot(curTarget.x - armPos.x, curTarget.y - armPos.y);
  errHist.push(errPx);
  if (errHist.length > 90) errHist.shift();

  // Render
  const w = canvas.width, h = canvas.height;
  ctx.fillStyle = '#091018';
  ctx.fillRect(0, 0, w, h);

  // Target figure-8 guide
  ctx.strokeStyle = 'rgba(148,184,209,0.14)';
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  for (let i = 0; i <= 80; i++) {
    const pt = getTargetPos((i / 80) * 6.28);
    if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // True moving target (Green)
  ctx.fillStyle = '#a9ec70';
  ctx.beginPath(); ctx.arc(curTarget.x, curTarget.y, 14, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#a9ec70'; ctx.font = 'bold 12px monospace';
  ctx.fillText('TRUE TARGET', curTarget.x + 18, curTarget.y + 4);

  // Delayed Arm End-Effector (Cyan/Amber/Red)
  const errColor = errPx < 25 ? '#38bdf8' : errPx < 65 ? '#f59e0b' : '#ef4444';
  ctx.strokeStyle = errColor; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(curTarget.x, curTarget.y); ctx.lineTo(armPos.x, armPos.y); ctx.stroke();

  ctx.strokeStyle = '#facc15'; ctx.lineWidth = 8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(380, 410); ctx.lineTo(380 + (armPos.x - 380) * 0.5, 310); ctx.lineTo(armPos.x, armPos.y); ctx.stroke();

  ctx.fillStyle = errColor;
  ctx.beginPath(); ctx.arc(armPos.x, armPos.y, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillText(`ARM TCP (誤差 ${errPx.toFixed(1)} px)`, armPos.x + 14, armPos.y - 8);

  // Telemetry
  $('m-err').textContent = `${errPx.toFixed(1)} px`;
  $('m-err').style.color = errColor;
  $('m-lag').textContent = `${latencyMs} ms + ${(period * 1000).toFixed(0)} ms 週期`;
  $('m-stab').textContent = errPx < 25 ? '✅ 精準即時追蹤' : errPx < 65 ? '⚠️ 中度相位滯後' : '❌ 高延遲追丟震盪！';
}
updateSliders();
requestAnimationFrame(loop);

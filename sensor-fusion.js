const $ = (id) => document.getElementById(id);
const canvas = $('sf-canvas');
const ctx = canvas.getContext('2d');

let env = 'normal';
let wCam = 0.4, wLid = 0.4, wImu = 0.2;
let t = 0;
let imuDriftX = 0, imuDriftY = 0;

document.querySelectorAll('.env-btn').forEach(b => {
  b.onclick = () => {
    document.querySelectorAll('.env-btn').forEach(x => x.classList.remove('is-active'));
    b.classList.add('is-active');
    env = b.dataset.env;
    imuDriftX = 0; imuDriftY = 0;
  };
});

$('w-cam').oninput = () => { wCam = +$('w-cam').value; $('w-cam-v').textContent = wCam.toFixed(2); };
$('w-lid').oninput = () => { wLid = +$('w-lid').value; $('w-lid-v').textContent = wLid.toFixed(2); };
$('w-imu').oninput = () => { wImu = +$('w-imu').value; $('w-imu-v').textContent = wImu.toFixed(2); };

let prev = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - prev) / 1000);
  prev = now;
  t += dt;

  // True robot path
  const trueX = 380 + Math.cos(t * 0.7) * 200;
  const trueY = 220 + Math.sin(t * 1.1) * 110;

  // Sensor measurements under environmental degradation
  const camValid = env !== 'dark';
  const camX = camValid ? trueX + (Math.random() - 0.5) * (env === 'fog' ? 28 : 6) : 120;
  const camY = camValid ? trueY + (Math.random() - 0.5) * (env === 'fog' ? 28 : 6) : 120;

  const lidNoise = env === 'fog' ? 42 : 4;
  const lidX = trueX + (Math.random() - 0.5) * lidNoise;
  const lidY = trueY + (Math.random() - 0.5) * lidNoise;

  if (env === 'slip') {
    imuDriftX += 24 * dt;
    imuDriftY += 16 * dt;
  } else {
    imuDriftX += 4 * dt;
    imuDriftY += 3 * dt;
  }
  const imuX = trueX + Math.sin(t * 2) * 8 + imuDriftX;
  const imuY = trueY + Math.cos(t * 2) * 8 + imuDriftY;

  // Effective weighted fusion (automatically down-weights failed camera if fusion > 0)
  const effCam = camValid ? wCam : wCam * 0.2;
  const sumW = Math.max(0.001, effCam + wLid + wImu);
  const estX = (camX * effCam + lidX * wLid + imuX * wImu) / sumW;
  const estY = (camY * effCam + lidY * wLid + imuY * wImu) / sumW;
  const err = Math.hypot(estX - trueX, estY - trueY);

  // Render
  const w = canvas.width, h = canvas.height;
  ctx.fillStyle = env === 'dark' ? '#04070c' : env === 'fog' ? '#16222f' : '#0b121b';
  ctx.fillRect(0, 0, w, h);

  // LiDAR beams
  ctx.strokeStyle = 'rgba(56,189,248,0.22)';
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + t * 0.5;
    ctx.beginPath(); ctx.moveTo(trueX, trueY); ctx.lineTo(trueX + Math.cos(a) * 140, trueY + Math.sin(a) * 140); ctx.stroke();
  }

  // True robot
  ctx.fillStyle = '#a9ec70';
  ctx.beginPath(); ctx.arc(trueX, trueY, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#a9ec70'; ctx.font = 'bold 11px monospace';
  ctx.fillText('TRUE POSE', trueX + 16, trueY - 6);

  // Fused estimate
  ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(estX, estY, 18, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#38bdf8';
  ctx.fillText(`FUSED ESTIMATE (誤差 ${err.toFixed(1)} px)`, estX + 20, estY + 14);

  $('sf-err').textContent = `${err.toFixed(1)} px`;
  $('sf-err').style.color = err < 18 ? '#a9ec70' : err < 45 ? '#f59e0b' : '#ef4444';
  $('sf-cam-st').textContent = camValid ? (env === 'fog' ? '🌫️ 低對比' : '🟢 正常') : '🔴 全黑失明';
  $('sf-lid-st').textContent = env === 'fog' ? '🟡 散射雜訊' : '🟢 正常';
}
requestAnimationFrame(loop);

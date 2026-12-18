// Sensor Fusion:四個感測器各說各話,融合 = 依可信度加權平均。
// 畫面上每個感測器都有自己的「它以為機器人在哪」幽靈點 + 誤差數字。
const $ = (id) => document.getElementById(id);
const canvas = $('sf-canvas');
const ctx = canvas.getContext('2d');

let env = 'normal';
let t = 0;

// 每個感測器:顏色、圖示、中文名、基礎雜訊(px)、是否參與融合、平滑後估計、誤差
const sensors = {
  cam: { icon: '📷', name: '攝影機', color: '#f472b6', noise: 5,  on: true, x: 380, y: 220, err: 0, note: '看得準,但怕黑' },
  lid: { icon: '📡', name: 'LiDAR',  color: '#38bdf8', noise: 4,  on: true, x: 380, y: 220, err: 0, note: '測距準,但怕霧' },
  imu: { icon: '🧭', name: 'IMU',    color: '#fbbf24', noise: 3,  on: true, x: 380, y: 220, err: 0, note: '反應快,但會漂移' },
  gps: { icon: '🛰️', name: 'GPS',    color: '#a78bfa', noise: 22, on: true, x: 380, y: 220, err: 0, note: '不怕黑霧,但很粗' },
};
let imuDriftX = 0, imuDriftY = 0;
let gpsHoldX = 380, gpsHoldY = 220, gpsTimer = 0;
let fused = { x: 380, y: 220, err: 0 };
const trails = { cam: [], lid: [], imu: [], gps: [], fused: [], true: [] };

document.querySelectorAll('.env-btn').forEach(b => {
  b.onclick = () => {
    document.querySelectorAll('.env-btn').forEach(x => x.classList.remove('is-active'));
    b.classList.add('is-active');
    env = b.dataset.env;
    imuDriftX = 0; imuDriftY = 0;
  };
});

// 感測器開關
Object.keys(sensors).forEach(k => {
  const el = $('on-' + k);
  if (el) el.onchange = () => { sensors[k].on = el.checked; };
});

// 一鍵對照:只用一個 vs 全部融合
document.querySelectorAll('[data-preset]').forEach(b => {
  b.onclick = () => {
    const p = b.dataset.preset;
    Object.keys(sensors).forEach(k => {
      sensors[k].on = (p === 'all') || (p === k);
      const el = $('on-' + k); if (el) el.checked = sensors[k].on;
    });
  };
});

function gauss() { return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5; } // -1..1 近似常態

let prev = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - prev) / 1000);
  prev = now;
  t += dt;

  // 真實位置:機器人沿橢圓軌跡走
  const trueX = 380 + Math.cos(t * 0.55) * 215;
  const trueY = 225 + Math.sin(t * 0.9) * 115;

  // --- 各感測器的量測(原始值含雜訊,再低通平滑,免得點亂跳看不懂) ---
  // 📷 攝影機:正常很準;濃霧變差;關燈 = 完全沒訊號(停在最後位置,標紅叉)
  const camValid = env !== 'dark';
  if (camValid) {
    const n = env === 'fog' ? 26 : sensors.cam.noise;
    sensors.cam.x += (trueX + gauss() * n - sensors.cam.x) * 0.35;
    sensors.cam.y += (trueY + gauss() * n - sensors.cam.y) * 0.35;
  }
  // 📡 LiDAR:正常最準;濃霧散射,雜訊爆增
  const lidN = env === 'fog' ? 46 : sensors.lid.noise;
  sensors.lid.x += (trueX + gauss() * lidN - sensors.lid.x) * 0.35;
  sensors.lid.y += (trueY + gauss() * lidN - sensors.lid.y) * 0.35;
  // 🧭 IMU:短期準,但漂移一直累積(打滑時漂更快),永遠不自己修正
  const driftRate = env === 'slip' ? 26 : 5;
  imuDriftX += driftRate * dt; imuDriftY += driftRate * 0.65 * dt;
  if (Math.hypot(imuDriftX, imuDriftY) > 150) { imuDriftX *= 0.98; imuDriftY *= 0.98; }
  sensors.imu.x += (trueX + gauss() * sensors.imu.noise + imuDriftX - sensors.imu.x) * 0.5;
  sensors.imu.y += (trueY + gauss() * sensors.imu.noise + imuDriftY - sensors.imu.y) * 0.5;
  // 🛰️ GPS:每 0.8 秒才更新一次,而且粗(±22px),但不受黑/霧影響
  gpsTimer += dt;
  if (gpsTimer > 0.8) {
    gpsTimer = 0;
    gpsHoldX = trueX + gauss() * sensors.gps.noise;
    gpsHoldY = trueY + gauss() * sensors.gps.noise;
  }
  sensors.gps.x += (gpsHoldX - sensors.gps.x) * 0.2;
  sensors.gps.y += (gpsHoldY - sensors.gps.y) * 0.2;

  Object.values(sensors).forEach(s => { s.err = Math.hypot(s.x - trueX, s.y - trueY); });

  // --- 融合:可信度權重 = 1/(雜訊²),失效的感測器權重歸零 ---
  // 這就是 Kalman 的精神:誰現在比較可信,就聽誰多一點。
  const trust = {
    cam: camValid ? 1 / Math.pow(env === 'fog' ? 26 : 5, 2) : 0,
    lid: 1 / Math.pow(env === 'fog' ? 46 : 4, 2),
    imu: 1 / Math.pow(3 + Math.hypot(imuDriftX, imuDriftY) * 0.6, 2),
    gps: 1 / Math.pow(22, 2),
  };
  let sumW = 0, fx = 0, fy = 0;
  Object.keys(sensors).forEach(k => {
    if (!sensors[k].on) return;
    sumW += trust[k]; fx += sensors[k].x * trust[k]; fy += sensors[k].y * trust[k];
  });
  if (sumW > 0) { fused.x = fx / sumW; fused.y = fy / sumW; }
  fused.err = Math.hypot(fused.x - trueX, fused.y - trueY);

  // 軌跡
  const push = (arr, x, y) => { arr.push([x, y]); if (arr.length > 90) arr.shift(); };
  push(trails.true, trueX, trueY); push(trails.fused, fused.x, fused.y);
  Object.keys(sensors).forEach(k => push(trails[k], sensors[k].x, sensors[k].y));

  // --- 畫面 ---
  const w = canvas.width, h = canvas.height;
  ctx.fillStyle = env === 'dark' ? '#03060a' : env === 'fog' ? '#1a2634' : '#0b121b';
  ctx.fillRect(0, 0, w, h);
  if (env === 'fog') { // 霧:幾團半透明白
    ctx.fillStyle = 'rgba(203,225,245,0.10)';
    for (let i = 0; i < 7; i++) {
      const fx2 = ((i * 137 + t * 14) % (w + 160)) - 80, fy2 = 60 + (i % 3) * 140;
      ctx.beginPath(); ctx.ellipse(fx2, fy2, 120, 42, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  // 地面格線
  ctx.strokeStyle = 'rgba(148,184,209,0.10)'; ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 38) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
  for (let y = 0; y < h; y += 38) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

  const drawTrail = (arr, color, width) => {
    if (arr.length < 2) return;
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath();
    arr.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.stroke();
  };
  drawTrail(trails.true, 'rgba(169,236,112,0.55)', 2.5);

  // 連線:每個感測器點到真實位置的虛線 = 它的誤差,一眼看誰偏最遠
  Object.keys(sensors).forEach(k => {
    const s = sensors[k];
    ctx.strokeStyle = s.color + '88'; ctx.setLineDash([4, 5]); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(trueX, trueY); ctx.stroke();
    ctx.setLineDash([]);
  });

  // 各感測器幽靈點 + 標籤
  ctx.font = 'bold 13px sans-serif';
  Object.keys(sensors).forEach(k => {
    const s = sensors[k];
    const dead = (k === 'cam' && !camValid);
    ctx.globalAlpha = s.on ? 1 : 0.28;
    ctx.fillStyle = s.color;
    ctx.beginPath(); ctx.arc(s.x, s.y, 9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#0b121b'; ctx.lineWidth = 2; ctx.stroke();
    if (dead) { // 紅叉:沒訊號
      ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(s.x - 11, s.y - 11); ctx.lineTo(s.x + 11, s.y + 11);
      ctx.moveTo(s.x + 11, s.y - 11); ctx.lineTo(s.x - 11, s.y + 11);
      ctx.stroke();
    }
    ctx.fillStyle = s.color;
    const label = dead ? `${s.icon} ${s.name}:沒訊號!` : `${s.icon} ${s.name} 誤差 ${s.err.toFixed(0)}px`;
    ctx.fillText(label, s.x + 14, s.y - 10);
    ctx.globalAlpha = 1;
  });

  // 融合結果:大白圈
  drawTrail(trails.fused, 'rgba(255,255,255,0.5)', 2);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.arc(fused.x, fused.y, 17, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 15px sans-serif';
  ctx.fillText(`◎ 融合結果 誤差 ${fused.err.toFixed(0)}px`, fused.x + 22, fused.y + 22);

  // 真實機器人
  ctx.fillStyle = '#a9ec70';
  ctx.beginPath(); ctx.arc(trueX, trueY, 12, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#14532d'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = '#a9ec70'; ctx.font = 'bold 14px sans-serif';
  ctx.fillText('🤖 真實位置', trueX + 16, trueY - 14);

  // --- 右側數字面板 ---
  Object.keys(sensors).forEach(k => {
    const s = sensors[k];
    const el = $('err-' + k);
    if (el) {
      el.textContent = (k === 'cam' && !camValid) ? '沒訊號' : `${s.err.toFixed(0)} px`;
      el.style.color = (k === 'cam' && !camValid) ? '#ef4444'
        : s.err < 12 ? '#a9ec70' : s.err < 35 ? '#f59e0b' : '#ef4444';
    }
    const bar = $('bar-' + k);
    if (bar) bar.style.width = Math.min(100, s.err) + '%';
  });
  const fe = $('sf-err');
  fe.textContent = `${fused.err.toFixed(0)} px`;
  fe.style.color = fused.err < 12 ? '#a9ec70' : fused.err < 35 ? '#f59e0b' : '#ef4444';
  const fb = $('bar-fused'); if (fb) fb.style.width = Math.min(100, fused.err) + '%';
  $('sf-verdict').textContent =
    sumW === 0 ? '⚠️ 全部感測器都關了,機器人瞎了!'
    : fused.err < 12 ? '✅ 融合後很準,比任何單一感測器都穩'
    : fused.err < 35 ? '🟡 還行,但有感測器在拖後腿,試著關掉它'
    : '🔴 誤差很大!檢查哪個感測器失效了';
}
requestAnimationFrame(loop);

const $ = (id) => document.getElementById(id);
const canvas = $('jb-canvas');
const ctx = canvas.getContext('2d');

const MODELS = {
  cnn:  { name: 'RESNET-18', fps: 60, delayMs: 16 },
  yolo: { name: 'NANOOWL / YOLO', fps: 24, delayMs: 42 },
  vlm:  { name: 'VLM 7B EDGE', fps: 4, delayMs: 250 }
};

let activeModel = 'cnn';
let autoDrive = true;
let speed = 130;
let offTrackCount = 0;
let lapCount = 0;
let lapStart = performance.now();

// Oval Duckietown track center & radii
const CX = 380, CY = 220, RX = 250, RY = 135;
let car = { x: CX + RX, y: CY, angle: Math.PI / 2, targetSteer: 0 };
let lastInferAt = 0;
let wasOff = false;
const keys = new Set();

window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
    if (!autoDrive) e.preventDefault();
    keys.add(k);
  }
});
window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));

function resetCar() {
  car = { x: CX + RX, y: CY, angle: Math.PI / 2, targetSteer: 0 };
  offTrackCount = 0;
  wasOff = false;
  lapStart = performance.now();
  $('m-off').textContent = '0 次';
}

document.querySelectorAll('.model-btn').forEach(b => {
  b.onclick = () => {
    document.querySelectorAll('.model-btn').forEach(x => x.classList.remove('is-active'));
    b.classList.add('is-active');
    activeModel = b.dataset.m;
    const mod = MODELS[activeModel];
    $('hud-model').textContent = `${mod.name} · ${mod.fps} FPS`;
    $('fps-pill').textContent = `${mod.fps} FPS`;
    $('m-fps').textContent = `${mod.fps} FPS (${mod.delayMs}ms)`;
  };
});

$('btn-auto').onclick = () => { autoDrive = true; $('status-msg').textContent = 'AI 自動循跡模式：依選中模型 FPS 更新轉向角度'; };
$('btn-manual').onclick = () => { autoDrive = false; $('status-msg').textContent = '手動模式：請用 WASD 或方向鍵駕駛 JetBot！'; };
$('btn-reset').onclick = resetCar;
$('spd-slider').oninput = () => { speed = +$('spd-slider').value; $('spd-val').textContent = String(speed); };

// Duckie pedestrians along track
const duckies = [
  { a: 0.9, off: -22 },
  { a: 3.4, off: 20 }
];

let prev = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - prev) / 1000);
  prev = now;
  const mod = MODELS[activeModel];

  if (autoDrive) {
    // Only update steering command at model's inference FPS!
    if (now - lastInferAt >= mod.delayMs) {
      lastInferAt = now;
      const theta = Math.atan2((car.y - CY) / RY, (car.x - CX) / RX);
      const lookTheta = theta + 0.22;
      const tx = CX + Math.cos(lookTheta) * RX;
      const ty = CY + Math.sin(lookTheta) * RY;
      const desired = Math.atan2(ty - car.y, tx - car.x);
      let diff = desired - car.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      car.targetSteer = Math.max(-3.2, Math.min(3.2, diff * 4.2));
    }
    car.angle += car.targetSteer * dt;
    car.x += Math.cos(car.angle) * speed * dt;
    car.y += Math.sin(car.angle) * speed * dt;
  } else {
    let v = 0, w = 0;
    if (keys.has('w') || keys.has('arrowup')) v = speed;
    if (keys.has('s') || keys.has('arrowdown')) v = -speed * 0.6;
    if (keys.has('a') || keys.has('arrowleft')) w = -2.8;
    if (keys.has('d') || keys.has('arrowright')) w = 2.8;
    car.angle += w * dt;
    car.x += Math.cos(car.angle) * v * dt;
    car.y += Math.sin(car.angle) * v * dt;
  }

  // Check distance to track centerline
  const normR = Math.hypot((car.x - CX) / RX, (car.y - CY) / RY);
  const offTrack = Math.abs(normR - 1.0) > 0.16;
  if (offTrack && !wasOff) {
    offTrackCount++;
    $('m-off').textContent = `${offTrackCount} 次`;
  }
  wasOff = offTrack;

  const blindPx = (speed * (mod.delayMs / 1000)).toFixed(1);
  $('m-blind').textContent = `${blindPx} px / 幀`;
  $('hud-lap').textContent = `LAP ${lapCount} · ${((now - lapStart) / 1000).toFixed(1)} s`;

  // Draw Duckietown Road
  const w = canvas.width, h = canvas.height;
  ctx.fillStyle = '#0c1622';
  ctx.fillRect(0, 0, w, h);

  // Asphalt outer & inner
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 76;
  ctx.beginPath(); ctx.ellipse(CX, CY, RX, RY, 0, 0, Math.PI * 2); ctx.stroke();

  // White outer lane edges
  ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(CX, CY, RX + 36, RY + 36, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(CX, CY, RX - 36, RY - 36, 0, 0, Math.PI * 2); ctx.stroke();

  // Yellow dashed Duckietown center line
  ctx.strokeStyle = '#facc15'; ctx.lineWidth = 3; ctx.setLineDash([16, 12]);
  ctx.beginPath(); ctx.ellipse(CX, CY, RX, RY, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);

  // Red stop line
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(CX + RX - 36, CY - 4, 72, 8);

  // Duckies
  duckies.forEach(d => {
    const dx = CX + Math.cos(d.a) * (RX + d.off);
    const dy = CY + Math.sin(d.a) * (RY + d.off);
    ctx.fillStyle = '#facc15';
    ctx.beginPath(); ctx.arc(dx, dy, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f97316';
    ctx.fillRect(dx + 6, dy - 2, 5, 4);
  });

  // JetBot Chassis
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  ctx.fillStyle = offTrack ? '#ef4444' : '#38bdf8';
  ctx.fillRect(-16, -12, 32, 24);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-12, -15, 10, 4);
  ctx.fillRect(-12, 11, 10, 4);
  ctx.fillStyle = '#a9ec70';
  ctx.fillRect(10, -6, 6, 12); // Camera nose
  ctx.restore();

  if (offTrack) {
    ctx.fillStyle = '#fca5a5';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('⚠️ 推論延遲過高：車速超過彎道反應極限，衝出車道！', 180, 34);
  }
}
requestAnimationFrame(loop);

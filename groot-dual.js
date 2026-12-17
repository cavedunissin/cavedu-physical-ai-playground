const $ = (id) => document.getElementById(id);
const canvas = $('gr-canvas');
const ctx = canvas.getContext('2d');

let s2Hz = 8, s1Hz = 120;
let goal = { x: 560, y: 180 };
let s2LatentGoal = { x: 560, y: 180 };
let arm = { x: 180, y: 180 };
let obs = { active: false, x: 370, y: 180 };
let lastS2 = 0;

$('s2-hz').oninput = () => { s2Hz = +$('s2-hz').value; $('s2-hz-v').textContent = `${s2Hz} Hz`; $('m-s2').textContent = `${Math.round(1000 / s2Hz)} ms`; };
$('s1-hz').oninput = () => { s1Hz = +$('s1-hz').value; $('s1-hz-v').textContent = `${s1Hz} Hz`; $('m-s1').textContent = `${(1000 / s1Hz).toFixed(1)} ms`; };

$('btn-move-obj').onclick = () => {
  goal.x = 460 + Math.random() * 180;
  goal.y = 80 + Math.random() * 200;
  $('s1-status').textContent = '⚡ S1 偵測到目標瞬移！不等 S2 重新思考，先於 8 ms 內平滑調整手臂速度向量！';
};
$('btn-add-obs').onclick = () => {
  obs.active = !obs.active;
  $('btn-add-obs').textContent = obs.active ? '✅ 移除障礙物' : '🚧 突然放入障礙物';
};
$('btn-reset').onclick = () => {
  goal = { x: 560, y: 180 };
  s2LatentGoal = { x: 560, y: 180 };
  arm = { x: 180, y: 180 };
  obs.active = false;
};

let prev = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - prev) / 1000);
  prev = now;

  // System 2 updates latent goal at slow frequency
  if (now - lastS2 >= 1000 / s2Hz) {
    lastS2 = now;
    s2LatentGoal.x = goal.x;
    s2LatentGoal.y = goal.y;
    $('s2-status').textContent = `更新潛在目標 z_goal=(${Math.round(goal.x)}, ${Math.round(goal.y)}) 傳送給 S1 Diffusion 層`;
  }

  // System 1 high-frequency smooth tracking + reactive obstacle repulsion
  let vx = (s2LatentGoal.x - arm.x) * 2.2;
  let vy = (s2LatentGoal.y - arm.y) * 2.2;
  if (obs.active) {
    const d = Math.hypot(arm.x - obs.x, arm.y - obs.y);
    if (d < 85) {
      const push = (85 - d) * 8;
      vx += ((arm.x - obs.x) / Math.max(1, d)) * push;
      vy += ((arm.y - obs.y) / Math.max(1, d)) * push;
    }
  }
  const s1Gain = Math.min(1, dt * (s1Hz / 20));
  arm.x += vx * s1Gain * 0.4;
  arm.y += vy * s1Gain * 0.4;

  // Render
  const w = canvas.width, h = canvas.height;
  ctx.fillStyle = '#091018';
  ctx.fillRect(0, 0, w, h);

  // S2 dashed intent line
  ctx.strokeStyle = 'rgba(168,85,247,0.6)'; ctx.setLineDash([6, 4]); ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(arm.x, arm.y); ctx.lineTo(s2LatentGoal.x, s2LatentGoal.y); ctx.stroke();
  ctx.setLineDash([]);

  // Goal
  ctx.fillStyle = '#a9ec70';
  ctx.beginPath(); ctx.arc(goal.x, goal.y, 16, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#a9ec70'; ctx.font = 'bold 12px monospace';
  ctx.fillText('TARGET', goal.x + 20, goal.y + 4);

  if (obs.active) {
    ctx.fillStyle = 'rgba(239,68,68,0.35)';
    ctx.beginPath(); ctx.arc(obs.x, obs.y, 55, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath(); ctx.arc(obs.x, obs.y, 16, 0, Math.PI * 2); ctx.fill();
    ctx.fillText('OBSTACLE (S1 排斥場)', obs.x - 60, obs.y - 26);
  }

  // Arm
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath(); ctx.arc(arm.x, arm.y, 14, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.fillText('S1 END-EFFECTOR', arm.x - 45, arm.y + 28);
}
requestAnimationFrame(loop);

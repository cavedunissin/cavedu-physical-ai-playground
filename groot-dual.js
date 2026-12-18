const $ = (id) => document.getElementById(id);
const canvas = $('gr-canvas');
const ctx = canvas.getContext('2d');

let s2Hz = 8, s1Hz = 120;
let goal = { x: 560, y: 180 };
let s2LatentGoal = { x: 560, y: 180 };
let arm = { x: 180, y: 180 };
let obstacles = []; // {x,y,r}
const W=760,H=360;
function randomLayout(){
  arm={x:120+Math.random()*80,y:120+Math.random()*120};
  goal={x:520+Math.random()*160,y:70+Math.random()*220};
  s2LatentGoal={...goal};
  obstacles=[];
  const n=2+Math.floor(Math.random()*3); // 2-4
  let tries=0;
  while(obstacles.length<n && tries++<500){
    const o={x:220+Math.random()*360,y:60+Math.random()*240,r:14+Math.random()*10};
    // solvable: keep clear of arm & goal, not overlapping, leave gaps
    if(Math.hypot(o.x-arm.x,o.y-arm.y)<130) continue;
    if(Math.hypot(o.x-goal.x,o.y-goal.y)<130) continue;
    if(obstacles.some(q=>Math.hypot(o.x-q.x,o.y-q.y)<110)) continue;
    obstacles.push(o);
  }
  $('btn-add-obs').textContent='✅ 移除障礙物';
  $('s1-status').textContent=`🎲 新局：${obstacles.length} 個隨機障礙，S1 即時排斥閃避，S2 慢思考更新目標`;
}

let lastS2 = 0;

$('s2-hz').oninput = () => { s2Hz = +$('s2-hz').value; $('s2-hz-v').textContent = `${s2Hz} Hz`; $('m-s2').textContent = `${Math.round(1000 / s2Hz)} ms`; };
$('s1-hz').oninput = () => { s1Hz = +$('s1-hz').value; $('s1-hz-v').textContent = `${s1Hz} Hz`; $('m-s1').textContent = `${(1000 / s1Hz).toFixed(1)} ms`; };

$('btn-move-obj').onclick = () => {
  for(let i=0;i<50;i++){ goal.x=460+Math.random()*220; goal.y=60+Math.random()*240;
    if(!obstacles.some(o=>Math.hypot(goal.x-o.x,goal.y-o.y)<110)) break; }
  $('s1-status').textContent = '⚡ S1 偵測到目標瞬移！不等 S2 重新思考，先於 8 ms 內平滑調整手臂速度向量！';
};
$('btn-add-obs').onclick = () => {
  if(obstacles.length){ obstacles=[]; $('btn-add-obs').textContent='🚧 突然放入障礙物'; }
  else { // drop one random obstacle near the path, clear of arm/goal
    for(let i=0;i<100;i++){ const o={x:240+Math.random()*320,y:60+Math.random()*240,r:16};
      if(Math.hypot(o.x-arm.x,o.y-arm.y)>110 && Math.hypot(o.x-goal.x,o.y-goal.y)>110){ obstacles=[o]; break; } }
    $('btn-add-obs').textContent='✅ 移除障礙物';
  }
};
$('btn-new').onclick = randomLayout;
$('btn-reset').onclick = randomLayout;
randomLayout();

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
  for(const o of obstacles){
    const d=Math.hypot(arm.x-o.x,arm.y-o.y), R=o.r+70;
    if(d<R){ const push=(R-d)*8, ux=(arm.x-o.x)/Math.max(1,d), uy=(arm.y-o.y)/Math.max(1,d);
      let tx=-uy, ty=ux; if(tx*(s2LatentGoal.x-arm.x)+ty*(s2LatentGoal.y-arm.y)<0){tx=-tx;ty=-ty;} // slide around goal side
      vx+=ux*push+tx*push*0.9; vy+=uy*push+ty*push*0.9; }
  }
  arm.x=Math.max(20,Math.min(W-20,arm.x)); arm.y=Math.max(20,Math.min(H-20,arm.y));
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

  obstacles.forEach((o,i)=>{
    ctx.fillStyle='rgba(239,68,68,0.30)';
    ctx.beginPath(); ctx.arc(o.x,o.y,o.r+42,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#ef4444';
    ctx.beginPath(); ctx.arc(o.x,o.y,o.r,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#fca5a5'; ctx.fillText('🚧'+(i+1),o.x-12,o.y-o.r-10);
  });
  if(obstacles.length){ ctx.fillStyle='#fca5a5'; ctx.fillText('OBSTACLES ×'+obstacles.length+' (S1 排斥場)',16,22); }

  // Arm
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath(); ctx.arc(arm.x, arm.y, 14, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.fillText('S1 END-EFFECTOR', arm.x - 45, arm.y + 28);
}
requestAnimationFrame(loop);

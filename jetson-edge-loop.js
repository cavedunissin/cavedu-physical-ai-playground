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
let armPos = { x: 380, y: 245 };
let plannedTarget = { x: 380, y: 245 };
const errHist = [];

function getTargetPos(t) {
  return {
    x: 380 + Math.cos(t * 1.45 * targetSpeed) * 210,
    y: 245 + Math.sin(t * 2.15 * targetSpeed) * 115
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


// ---------- SO-101 + edge-loop diagram ----------
function rr(x,y,w,h,r){ctx.beginPath();ctx.roundRect(x,y,w,h,r);}
function drawLoopDiagram(t){
  const boxes=[
    {x:18, icon:'📷', title:'CAMERA', sub:'RGB 觀察'},
    {x:208,icon:'🟩', title:'JETSON ORIN', sub:'π0.5 policy 推論'},
    {x:398,icon:'🦾', title:'SO-101', sub:'6× Feetech 伺服'},
    {x:588,icon:'🌍', title:'WORLD', sub:'移動目標'},
  ];
  const bw=154,bh=46,y=12;
  // return path (world -> camera) along top
  ctx.strokeStyle='rgba(148,184,209,.35)';ctx.lineWidth=1.5;ctx.setLineDash([4,4]);
  ctx.beginPath();ctx.moveTo(588+bw/2,y);ctx.lineTo(588+bw/2,4);ctx.lineTo(18+bw/2,4);ctx.lineTo(18+bw/2,y);ctx.stroke();ctx.setLineDash([]);
  boxes.forEach((b,i)=>{
    const hot = i===1;
    rr(b.x,y,bw,bh,10);
    ctx.fillStyle=hot?'rgba(118,185,0,.18)':'rgba(15,23,42,.85)';ctx.fill();
    ctx.strokeStyle=hot?'#76b900':'rgba(148,184,209,.4)';ctx.lineWidth=hot?2:1;ctx.stroke();
    ctx.font='17px sans-serif';ctx.fillText(b.icon,b.x+10,y+29);
    ctx.fillStyle='#e2e8f0';ctx.font='bold 12px monospace';ctx.fillText(b.title,b.x+36,y+20);
    ctx.fillStyle='#94a3b8';ctx.font='11px sans-serif';ctx.fillText(b.sub,b.x+36,y+37);
    if(i<3){
      const ax=b.x+bw+4, ay=y+bh/2;
      ctx.strokeStyle='#38bdf8';ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(ax+28,ay);ctx.stroke();
      ctx.fillStyle='#38bdf8';ctx.beginPath();ctx.moveTo(ax+28,ay);ctx.lineTo(ax+20,ay-4);ctx.lineTo(ax+20,ay+4);ctx.closePath();ctx.fill();
      // pulse: slower + redder when latency high
      const speed=1400/Math.max(20,latencyMs);
      const ph=((t*speed)+i*0.33)%1;
      ctx.fillStyle=latencyMs>70?'#ef4444':latencyMs>30?'#f59e0b':'#a9ec70';
      ctx.beginPath();ctx.arc(ax+ph*28,ay,3.5,0,Math.PI*2);ctx.fill();
    }
  });
  ctx.fillStyle='#94a3b8';ctx.font='11px monospace';
  ctx.fillText(`loop: ${latencyMs} ms 推論 + ${(1000/controlHz).toFixed(0)} ms 週期 · chunk ${chunkH}`,18,y+bh+16);
}
function servo(x,y,r){
  const g=ctx.createRadialGradient(x-r*0.3,y-r*0.3,r*0.2,x,y,r);
  g.addColorStop(0,'#f8fafc');g.addColorStop(1,'#94a3b8');
  ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#334155';ctx.lineWidth=1.5;ctx.stroke();
  ctx.fillStyle='#475569';
  for(let i=0;i<6;i++){const a=i*Math.PI/3;ctx.beginPath();ctx.arc(x+Math.cos(a)*r*0.68,y+Math.sin(a)*r*0.68,1.8,0,Math.PI*2);ctx.fill();}
  ctx.fillStyle='#f97316';ctx.beginPath();ctx.arc(x,y,r*0.28,0,Math.PI*2);ctx.fill();
}
function link(x1,y1,x2,y2,w1,w2){
  const a=Math.atan2(y2-y1,x2-x1),px=Math.cos(a+Math.PI/2),py=Math.sin(a+Math.PI/2);
  const g=ctx.createLinearGradient(x1-px*w1,y1-py*w1,x1+px*w1,y1+py*w1);
  g.addColorStop(0,'#e2e8f0');g.addColorStop(0.5,'#f8fafc');g.addColorStop(1,'#94a3b8');
  ctx.fillStyle=g;ctx.beginPath();
  ctx.moveTo(x1+px*w1,y1+py*w1);ctx.lineTo(x2+px*w2,y2+py*w2);
  ctx.lineTo(x2-px*w2,y2-py*w2);ctx.lineTo(x1-px*w1,y1-py*w1);ctx.closePath();ctx.fill();
  ctx.strokeStyle='rgba(51,65,85,.6)';ctx.lineWidth=1;ctx.stroke();
  // orange stripe (SO-101 accent)
  ctx.strokeStyle='#f97316';ctx.lineWidth=3;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(x1+(x2-x1)*0.15,y1+(y2-y1)*0.15);ctx.lineTo(x1+(x2-x1)*0.85,y1+(y2-y1)*0.85);ctx.stroke();
}
function drawSO101(tcp){
  const base={x:380,y:398},L1=175,L2=165;
  let dx=tcp.x-base.x,dy=tcp.y-base.y,d=Math.hypot(dx,dy);
  const maxD=L1+L2-6;
  if(d>maxD){dx*=maxD/d;dy*=maxD/d;d=maxD;}
  const tx=base.x+dx,ty=base.y+dy;
  const cosE=Math.max(-1,Math.min(1,(d*d-L1*L1-L2*L2)/(2*L1*L2)));
  const elbowA=Math.acos(cosE);
  const shoulderA=Math.atan2(dy,dx)-Math.atan2(L2*Math.sin(elbowA),L1+L2*Math.cos(elbowA));
  const ex=base.x+Math.cos(shoulderA)*L1,ey=base.y+Math.sin(shoulderA)*L1;
  // cable
  ctx.strokeStyle='rgba(15,23,42,.9)';ctx.lineWidth=3;
  ctx.beginPath();ctx.moveTo(base.x-14,base.y);ctx.quadraticCurveTo((base.x+ex)/2-26,(base.y+ey)/2,ex,ey);ctx.stroke();
  // base pedestal
  ctx.fillStyle='#1e293b';rr(base.x-46,base.y-6,92,18,5);ctx.fill();
  ctx.strokeStyle='#f97316';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(base.x-46,base.y-6);ctx.lineTo(base.x+46,base.y-6);ctx.stroke();
  ctx.fillStyle='#cbd5e1';ctx.font='bold 11px monospace';ctx.textAlign='center';
  ctx.fillText('SO-101',base.x,base.y+26);ctx.textAlign='left';
  link(base.x,base.y-8,ex,ey,15,11);
  link(ex,ey,tx,ty,11,7);
  servo(base.x,base.y-8,17);servo(ex,ey,14);
  // wrist cam module
  const wa=Math.atan2(ty-ey,tx-ex);
  ctx.save();ctx.translate(tx,ty);ctx.rotate(wa);
  ctx.fillStyle='#0f172a';rr(-16,-20,20,11,3);ctx.fill();
  ctx.fillStyle='#38bdf8';ctx.beginPath();ctx.arc(0,-14.5,3.4,0,Math.PI*2);ctx.fill();
  // parallel gripper, opens when close to target handled by caller via gripOpen
  const go=window.__gripOpen??8;
  ctx.fillStyle='#334155';rr(0,-9,12,18,3);ctx.fill();
  ctx.strokeStyle='#e2e8f0';ctx.lineWidth=4;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(10,-go);ctx.lineTo(28,-go);ctx.lineTo(34,-go+4);ctx.stroke();
  ctx.beginPath();ctx.moveTo(10,go);ctx.lineTo(28,go);ctx.lineTo(34,go-4);ctx.stroke();
  ctx.restore();
  servo(tx,ty,10);
  return {x:tx+Math.cos(wa)*30,y:ty+Math.sin(wa)*30};
}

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

  window.__gripOpen = errPx < 30 ? 4 : 9;
  drawSO101(armPos);
  drawLoopDiagram(simTime);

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

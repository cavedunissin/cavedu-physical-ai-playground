const $=id=>document.getElementById(id),canvas=$('jb-canvas'),ctx=canvas.getContext('2d');
const MODELS={cnn:{name:'RESNET-18',fps:60,delayMs:16},yolo:{name:'NANOOWL / YOLO',fps:24,delayMs:42},vlm:{name:'VLM 7B EDGE',fps:4,delayMs:250}};
let activeModel='cnn',autoDrive=true,speed=130,offTrackCount=0,lapCount=0,lapStart=performance.now(),camMode='top';
const CX=380,CY=220,RX=250,RY=135;
let TRACK=[];
function genTrack(){const ph=[0,0,0].map(()=>Math.random()*6.28),amp=[.10+Math.random()*.08,.05+Math.random()*.07,.03+Math.random()*.05];TRACK=[];for(let i=0;i<200;i++){const a=i/200*Math.PI*2;const f=1+amp[0]*Math.cos(2*a+ph[0])+amp[1]*Math.cos(3*a+ph[1])+amp[2]*Math.cos(4*a+ph[2]);TRACK.push({x:CX+Math.cos(a)*RX*f,y:CY+Math.sin(a)*RY*f});}}
genTrack();
function nearestIdx(){let bi=0,bd=1e9;TRACK.forEach((t,i)=>{const d=(t.x-car.x)**2+(t.y-car.y)**2;if(d<bd){bd=d;bi=i;}});return{idx:bi,dist:Math.sqrt(bd)};}
let car={x:TRACK[0].x,y:TRACK[0].y,angle:Math.PI/2,targetSteer:0},lastInferAt=0,wasOff=false,shake=0,score=0,combo=0,comboUntil=0,prevIdx=0,cleanTimer=0,dodged=0,hits=0;
function showScore(){$('hud-score').textContent=`🏁 ${score} 分 · 閃鴨 ${dodged} · 撞鴨 ${hits}`+(combo>1?` · 連閃 ×${combo}`:'');}
const keys=new Set(),particles=[];
let audio=null;
function quack(){try{audio=audio||new(window.AudioContext||window.webkitAudioContext)();const t=audio.currentTime,o=audio.createOscillator(),g=audio.createGain(),f=audio.createBiquadFilter();o.type='sawtooth';o.frequency.setValueAtTime(620,t);o.frequency.exponentialRampToValueAtTime(180,t+.22);f.type='bandpass';f.frequency.value=900;g.gain.setValueAtTime(.18,t);g.gain.exponentialRampToValueAtTime(.001,t+.28);o.connect(f).connect(g).connect(audio.destination);o.start(t);o.stop(t+.3);}catch(e){}}
addEventListener('keydown',e=>{const k=e.key.toLowerCase();if(k==='c')cycleCam();if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(k)){if(!autoDrive)e.preventDefault();keys.add(k);}});
addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
function resetCar(){const t=TRACK[2];car={x:TRACK[0].x,y:TRACK[0].y,angle:Math.atan2(t.y-TRACK[0].y,t.x-TRACK[0].x),targetSteer:0};offTrackCount=0;wasOff=false;score=0;combo=0;dodged=0;hits=0;prevIdx=0;cleanTimer=0;lapStart=performance.now();$('m-off').textContent='0 次';showScore();duckies.forEach(d=>{d.passed=false;});}
document.querySelectorAll('.model-btn').forEach(b=>b.onclick=()=>{document.querySelectorAll('.model-btn').forEach(x=>x.classList.remove('is-active'));b.classList.add('is-active');activeModel=b.dataset.m;const m=MODELS[activeModel];$('hud-model').textContent=`${m.name} · ${m.fps} FPS`;$('fps-pill').textContent=`${m.fps} FPS`;$('m-fps').textContent=`${m.fps} FPS (${m.delayMs}ms)`;});
$('btn-auto').onclick=()=>{autoDrive=true;$('status-msg').textContent='AI 自動循跡：目標閃鴨＋不出界！YOLO 模型會主動避鴨';};
$('btn-manual').onclick=()=>{autoDrive=false;$('status-msg').textContent='手動：WASD／方向鍵／觸控，C 切鏡頭。閃過鴨 +100，撞鴨 −150，出界 −50！';};
$('btn-reset').onclick=resetCar;
$('spd-slider').oninput=()=>{speed=+$('spd-slider').value;$('spd-val').textContent=speed;};
const CAMS=['top','chase','fpv'],CAMNAME={top:'🗺️ 俯視',chase:'🎥 追車',fpv:'📷 第一人稱 FPV'};
function setCam(m){camMode=m;$('btn-cam').textContent='鏡頭：'+CAMNAME[m]+'（C）';}
function cycleCam(){setCam(CAMS[(CAMS.indexOf(camMode)+1)%3]);}
$('btn-cam').onclick=cycleCam;
document.querySelectorAll('[data-key]').forEach(b=>{const k=b.dataset.key;const on=e=>{e.preventDefault();autoDrive=false;keys.add(k);},off=()=>keys.delete(k);b.addEventListener('pointerdown',on);b.addEventListener('pointerup',off);b.addEventListener('pointerleave',off);b.addEventListener('pointercancel',off);});
const duckies=[.12,.32,.5,.68,.86].map((f,i)=>({f,off:[-18,16,-12,20,0][i],hx:0,hy:0,x:0,y:0,vx:0,vy:0,rot:0,vr:0,state:'idle',t:0,cool:0}));
function placeDucks(){duckies.forEach(d=>{const i=Math.floor(d.f*200)%200,t=TRACK[i],n=TRACK[(i+1)%200];let nx=-(n.y-t.y),ny=n.x-t.x;const L=Math.hypot(nx,ny)||1;d.hx=t.x+nx/L*d.off;d.hy=t.y+ny/L*d.off;d.x=d.hx;d.y=d.hy;d.state='idle';d.pop='';d.passed=false;});}
placeDucks();
$('btn-random').onclick=()=>{genTrack();placeDucks();resetCar();$('status-msg').textContent='🎲 新賽道生成！DeepRacer 風隨機環形賽道，鴨子重新就位 🦆';};
function hitDuck(d,now){combo=0;comboUntil=0;hits++;score-=150;d.passed=true;shake=14;d.state='fly';d.t=0;const dir=car.angle+(Math.random()-.5)*1.2;d.vx=Math.cos(dir)*(180+speed);d.vy=Math.sin(dir)*(180+speed)-60;d.vr=(Math.random()-.5)*18;quack();for(let i=0;i<16;i++)particles.push({x:d.x,y:d.y,vx:(Math.random()-.5)*220,vy:(Math.random()-.8)*220,life:1,c:i%3?'#fde047':'#fff'});showScore();$('status-msg').textContent='💥 撞到鴨了！呱！−150 分，連閃中斷——目標是閃鴨不是撞鴨！';d.pop='−150';d.popColor='#f87171';}
function dodgeDuck(d,now){const nowS=now/1000;combo=nowS<comboUntil?combo+1:1;comboUntil=nowS+6;dodged++;const pts=100*combo;score+=pts;d.passed=true;d.pop='+'+pts+' 閃!';d.popColor='#a9ec70';d.popUntil=nowS+1.6;showScore();$('status-msg').textContent=`✨ 漂亮閃過鴨子！+${pts} 分（連閃 ×${combo}）繼續保持不出界！`;}
function drawDuck(x,y,s,rot){ctx.save();ctx.translate(x,y);ctx.rotate(rot);ctx.scale(s,s);ctx.fillStyle='#facc15';ctx.beginPath();ctx.ellipse(0,0,13,10,0,0,7);ctx.fill();ctx.beginPath();ctx.arc(10,-7,7,0,7);ctx.fill();ctx.fillStyle='#f97316';ctx.beginPath();ctx.moveTo(16,-8);ctx.lineTo(24,-5);ctx.lineTo(16,-2);ctx.fill();ctx.fillStyle='#111';ctx.beginPath();ctx.arc(12,-9,1.8,0,7);ctx.fill();ctx.fillStyle='#eab308';ctx.beginPath();ctx.ellipse(-2,0,7,4.5,-.4,0,7);ctx.fill();ctx.restore();}
function drawJetBot(x,y,angle,s,off){ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(s,s);
 // wheels (two drive wheels) + caster
 ctx.fillStyle='#111827';[-1,1].forEach(side=>{ctx.beginPath();ctx.roundRect(-13,side*17-5,26,10,5);ctx.fill();ctx.fillStyle='#374151';ctx.beginPath();ctx.arc(0,side*17,4,0,7);ctx.fill();ctx.fillStyle='#111827';});
 ctx.fillStyle='#9ca3af';ctx.beginPath();ctx.arc(-20,0,5,0,7);ctx.fill(); // caster ball
 // chassis plate
 ctx.fillStyle=off?'#7f1d1d':'#1f2937';ctx.beginPath();ctx.roundRect(-22,-16,44,32,6);ctx.fill();ctx.strokeStyle='#4b5563';ctx.stroke();
 // Jetson Nano board (green) + heatsink
 ctx.fillStyle='#16a34a';ctx.beginPath();ctx.roundRect(-16,-12,26,24,3);ctx.fill();
 ctx.fillStyle='#d1d5db';for(let i=0;i<5;i++)ctx.fillRect(-12,-9+i*4,16,2); // heatsink fins
 ctx.fillStyle='#052e16';ctx.font='bold 5px monospace';ctx.fillText('JETSON NANO',-15,15);
 ctx.fillStyle='#facc15';ctx.fillRect(4,-11,4,4);ctx.fillStyle='#38bdf8';ctx.fillRect(4,7,4,4); // ports
 // battery + wires
 ctx.fillStyle='#0ea5e9';ctx.fillRect(-20,-6,5,12);ctx.strokeStyle='#ef4444';ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(-15,0);ctx.quadraticCurveTo(-6,-10,8,-6);ctx.stroke();
 // camera mast + module at front
 ctx.strokeStyle='#9ca3af';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(14,0);ctx.lineTo(20,0);ctx.stroke();
 ctx.fillStyle='#111827';ctx.beginPath();ctx.roundRect(18,-8,9,16,2);ctx.fill();ctx.fillStyle='#38bdf8';ctx.beginPath();ctx.arc(25,0,4.5,0,7);ctx.fill();ctx.fillStyle='#e0f2fe';ctx.beginPath();ctx.arc(26,-1.5,1.6,0,7);ctx.fill();
 ctx.fillStyle='#fff';ctx.font='bold 6px sans-serif';ctx.fillText('JetBot',-8,-18);ctx.restore();}
function drawWorld(off){ctx.fillStyle='#3f9e2c';ctx.fillRect(-900,-900,2600,2200);
 ctx.fillStyle='#379126';for(let i=0;i<260;i++){const gx=((i*173)%1500)-400,gy=((i*291)%1100)-300;ctx.fillRect(gx,gy,26,5);}
 const path=(off)=>{ctx.beginPath();TRACK.forEach((t,i)=>{const n=TRACK[(i+1)%200];let nx=-(n.y-t.y),ny=n.x-t.x;const L=Math.hypot(nx,ny)||1;const x=t.x+nx/L*off,y=t.y+ny/L*off;i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.closePath();};
 ctx.strokeStyle='#2b2f36';ctx.lineWidth=80;ctx.lineJoin='round';path(0);ctx.stroke();
 ctx.strokeStyle='#f8fafc';ctx.lineWidth=4;[38,-38].forEach(o=>{path(o);ctx.stroke();});
 ctx.strokeStyle='#f97316';ctx.lineWidth=4;ctx.setLineDash([18,14]);path(0);ctx.stroke();ctx.setLineDash([]);
 {const t=TRACK[0],n=TRACK[2],ang=Math.atan2(n.y-t.y,n.x-t.x);ctx.save();ctx.translate(t.x,t.y);ctx.rotate(ang);for(let r=0;r<4;r++)for(let c=0;c<10;c++){ctx.fillStyle=(r+c)%2?'#111':'#fff';ctx.fillRect(-8+r*4,-40+c*8,4,8);}ctx.restore();}
 [[70,60],[690,70],[80,390],[680,385],[380,60]].forEach(([tx,ty])=>{ctx.fillStyle='#7c4a21';ctx.fillRect(tx-3,ty,6,16);ctx.fillStyle='#166534';ctx.beginPath();ctx.arc(tx,ty-8,17,0,7);ctx.fill();ctx.fillStyle='#22c55e';ctx.beginPath();ctx.arc(tx-8,ty-16,11,0,7);ctx.fill();});
 duckies.forEach(d=>{drawDuck(d.x,d.y,1,d.rot);if(d.pop&&(d.state==='fly'||performance.now()/1000<(d.popUntil||0))){ctx.fillStyle=d.popColor||'#fde047';ctx.font='bold 16px sans-serif';ctx.fillText(d.pop,d.x-14,d.y-24);}});
 particles.forEach(p=>{ctx.globalAlpha=Math.max(0,p.life);ctx.fillStyle=p.c;ctx.beginPath();ctx.ellipse(p.x,p.y,5,2.5,p.x,0,7);ctx.fill();ctx.globalAlpha=1;});
 drawJetBot(car.x,car.y,car.angle,1,off);}
function project(wx,wy){const dx=wx-car.x,dy=wy-car.y,c=Math.cos(-car.angle),s=Math.sin(-car.angle);const fwd=dx*c-dy*s,lat=dx*s+dy*c;if(fwd<8)return null;const focal=520;return{x:380+lat/fwd*focal,y:250+900/fwd,scale:focal/fwd,fwd};}
function drawFPV(off){const w=760,h=440;const sky=ctx.createLinearGradient(0,0,0,250);sky.addColorStop(0,'#0ea5e9');sky.addColorStop(1,'#bae6fd');ctx.fillStyle=sky;ctx.fillRect(0,0,w,250);ctx.fillStyle='#3f9e2c';ctx.fillRect(0,250,w,h-250);
 // road ribbon from centerline samples sorted by angle around track
 const pts=TRACK.map(t=>[t.x,t.y]);
 // draw segments far-to-near
 const segs=[];for(let i=0;i<200;i++){const p1=pts[i],p2=pts[(i+1)%200];let nx=-(p2[1]-p1[1]),ny=p2[0]-p1[0];const NL=Math.hypot(nx,ny)||1;nx/=NL;ny/=NL;
  const L1=project(p1[0]-nx*38,p1[1]-ny*38),R1=project(p1[0]+nx*38,p1[1]+ny*38),L2=project(p2[0]-nx*38,p2[1]-ny*38),R2=project(p2[0]+nx*38,p2[1]+ny*38);
  if(L1&&R1&&L2&&R2)segs.push({d:(L1.fwd+L2.fwd)/2,L1,R1,L2,R2,i});}
 segs.sort((a,b)=>b.d-a.d).forEach(sg=>{ctx.fillStyle='#2b2f36';ctx.beginPath();ctx.moveTo(sg.L1.x,sg.L1.y);ctx.lineTo(sg.R1.x,sg.R1.y);ctx.lineTo(sg.R2.x,sg.R2.y);ctx.lineTo(sg.L2.x,sg.L2.y);ctx.fill();
  if(sg.i%4<2){ctx.strokeStyle='#f97316';ctx.lineWidth=Math.max(1,sg.L1.scale*.06);ctx.beginPath();ctx.moveTo((sg.L1.x+sg.R1.x)/2,(sg.L1.y+sg.R1.y)/2);ctx.lineTo((sg.L2.x+sg.R2.x)/2,(sg.L2.y+sg.R2.y)/2);ctx.stroke();}});
 duckies.map(d=>({d,p:project(d.x,d.y)})).filter(o=>o.p).sort((a,b)=>b.p.fwd-a.p.fwd).forEach(o=>{const s=Math.min(3,o.p.scale*.09);drawDuck(o.p.x,o.p.y-14*s,s,o.d.rot);if(o.d.pop&&(o.d.state==='fly'||performance.now()/1000<(o.d.popUntil||0))){ctx.fillStyle=o.d.popColor||'#fde047';ctx.font='bold 22px sans-serif';ctx.fillText(o.d.pop,o.p.x-20,o.p.y-60*s);}});
 // JetBot nose / camera housing at bottom (you ARE the JetBot camera)
 ctx.fillStyle='#111827';ctx.beginPath();ctx.roundRect(300,392,160,60,14);ctx.fill();ctx.fillStyle='#16a34a';ctx.fillRect(330,402,100,10);ctx.fillStyle='#fff';ctx.font='bold 13px monospace';ctx.fillText('JetBot CAM · Jetson Nano',292,432);
 ctx.strokeStyle='rgba(255,255,255,.7)';ctx.lineWidth=2;ctx.strokeRect(14,14,w-28,h-28);ctx.fillStyle='#ef4444';ctx.beginPath();ctx.arc(36,36,7,0,7);ctx.fill();ctx.fillStyle='#fff';ctx.font='bold 14px monospace';ctx.fillText('REC  FPV',50,41);
 if(off){ctx.fillStyle='#fca5a5';ctx.font='bold 18px sans-serif';ctx.fillText('⚠️ 衝出車道！',320,80);}}
let prev=performance.now();
function loop(now){requestAnimationFrame(loop);const dt=Math.min(.05,(now-prev)/1000);prev=now;const mod=MODELS[activeModel];
 if(autoDrive){if(now-lastInferAt>=mod.delayMs){lastInferAt=now;const ni=nearestIdx().idx,lt=TRACK[(ni+14)%200];let tx=lt.x,ty=lt.y;if(activeModel==='yolo'){duckies.forEach(d=>{if(d.state!=='idle')return;const dd=Math.hypot(d.x-car.x,d.y-car.y);if(dd<110){tx+=(tx-d.x)/Math.max(20,Math.hypot(tx-d.x,ty-d.y))*46;ty+=(ty-d.y)/Math.max(20,Math.hypot(tx-d.x,ty-d.y))*46;}});}let diff=Math.atan2(ty-car.y,tx-car.x)-car.angle;while(diff>Math.PI)diff-=Math.PI*2;while(diff<-Math.PI)diff+=Math.PI*2;car.targetSteer=Math.max(-3.2,Math.min(3.2,diff*4.2));}
  car.angle+=car.targetSteer*dt;car.x+=Math.cos(car.angle)*speed*dt;car.y+=Math.sin(car.angle)*speed*dt;}
 else{let v=0,w2=0;if(keys.has('w')||keys.has('arrowup'))v=speed;if(keys.has('s')||keys.has('arrowdown'))v=-speed*.6;if(keys.has('a')||keys.has('arrowleft'))w2=-2.8;if(keys.has('d')||keys.has('arrowright'))w2=2.8;car.angle+=w2*dt;car.x+=Math.cos(car.angle)*v*dt;car.y+=Math.sin(car.angle)*v*dt;}
 duckies.forEach(d=>{d.cool-=dt;if(d.state==='fly'){d.t+=dt;d.x+=d.vx*dt;d.y+=d.vy*dt;d.vx*=.96;d.vy=d.vy*.96+160*dt;d.rot+=d.vr*dt;if(d.t>2.2){d.state='back';}}else if(d.state==='back'){d.x+=(d.hx-d.x)*dt*2;d.y+=(d.hy-d.y)*dt*2;d.rot*=.9;if(Math.hypot(d.x-d.hx,d.y-d.hy)<4){d.state='idle';d.pop='';d.cool=1;}}
  if(d.state==='idle'&&d.cool<=0&&Math.hypot(d.x-car.x,d.y-car.y)<30)hitDuck(d,now);});
 for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=200*dt;p.life-=dt*.8;if(p.life<=0)particles.splice(i,1);}
 if(now/1000>comboUntil&&combo){combo=0;showScore();}
 const ni2=nearestIdx(),off=ni2.dist>42;
 // 閃鴨判定：車通過鴨子所在賽道位置、沒撞到、且在界內
 duckies.forEach(d=>{const di=Math.floor(d.f*200)%200;const crossed=(prevIdx<di&&ni2.idx>=di)||(prevIdx>150&&ni2.idx<50&&di<50);if(crossed&&!d.passed&&d.state==='idle'&&!off)dodgeDuck(d,now);if(Math.abs(ni2.idx-di)>60&&!(prevIdx>150&&ni2.idx<50))d.passed=d.passed&&Math.abs(ni2.idx-di)<100;});
 if(ni2.idx<50&&prevIdx>150){lapCount++;duckies.forEach(d=>d.passed=false);}
 prevIdx=ni2.idx;
 if(off&&!wasOff){offTrackCount++;score-=50;combo=0;$('m-off').textContent=offTrackCount+' 次';showScore();$('status-msg').textContent='⚠️ 出界了！−50 分，連閃中斷，快回賽道！';}wasOff=off;
 if(!off){cleanTimer+=dt;if(cleanTimer>=2){cleanTimer=0;score+=10;showScore();}}else cleanTimer=0;
 $('m-blind').textContent=(speed*mod.delayMs/1000).toFixed(1)+' px / 幀';
 $('hud-lap').textContent=`LAP ${lapCount} · ${((now-lapStart)/1000).toFixed(1)} s`;
 ctx.save();if(shake>0){ctx.translate((Math.random()-.5)*shake,(Math.random()-.5)*shake);shake*=.85;if(shake<.5)shake=0;}
 if(camMode==='fpv')drawFPV(off);
 else if(camMode==='chase'){ctx.fillStyle='#3f9e2c';ctx.fillRect(0,0,760,440);ctx.translate(380,300);ctx.scale(1.7,1.7);ctx.rotate(-car.angle-Math.PI/2);ctx.translate(-car.x,-car.y);drawWorld(off);}
 else drawWorld(off);
 ctx.restore();
 if(off&&camMode!=='fpv'){ctx.fillStyle='#fca5a5';ctx.font='bold 14px monospace';ctx.fillText('⚠️ 推論延遲過高：衝出車道！',250,34);}}
setCam('top');requestAnimationFrame(loop);

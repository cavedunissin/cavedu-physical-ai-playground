(() => {
  const $ = id => document.getElementById(id);
  const canvas = $('view');
  const mainCtx = canvas.getContext('2d');
  // Scene is rendered once to an offscreen canvas; the main view then
  // composites it per selected camera (front / wrist / side), while the
  // three 224x224 observation panels crop from the same scene render.
  const sceneCanvas = document.createElement('canvas');
  sceneCanvas.width = canvas.width;
  sceneCanvas.height = canvas.height;
  const sceneCtx = sceneCanvas.getContext('2d');
  let ctx = sceneCtx;
  let mainView = 'front'; // 'front' | 'wrist' | 'side'
  const obsCanvas = $('obs');
  const obsCtx = obsCanvas.getContext('2d');
  const wristCtx = $('wrist').getContext('2d');
  const sideCtx = $('side').getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  // Shoulder sits above the table line (y=405) on a pedestal, so the base
  // servo never dips below the table. Link lengths keep every plan waypoint
  // (incl. retract over the far bins) inside reach, avoiding the fully
  // stretched straight-line pose.
  const BASE = { x: 280, y: 368 };
  const L1 = 240;
  const L2 = 220;

  const MODES = [
    {
      id: 'vla',
      label: '01 指令到動作',
      heading: 'VLA 指令到動作沙盒',
      desc: '輸入自然語言指令，由規則式代理拆解目標物體與容器，透過平面雙連桿 IK 驅動 SO-101 風格桌面手臂（Feetech 舵機＋平行夾爪）執行抓取與放置。'
    },
    {
      id: 'chunk',
      label: '02 Action Chunking',
      heading: 'Action Chunking 動作塊視野',
      desc: '調整 Action Horizon（1–16 步），觀察一次預測多步動作塊與逐幀閉迴路重新規劃的差異。'
    },
    {
      id: 'obs',
      label: '03 RGB 觀測管線',
      heading: '虛擬 224×224 RGB 觀測',
      desc: '將工作空間即時渲染為標準 224×224 視覺輸入張量，對照真實場景狀態與語意條件。'
    },
    {
      id: 'soft',
      label: '04 語意輕柔夾取',
      heading: '語意條件化安全夾取',
      desc: '當指令含 gently / strawberry / balloon 等語意時，自動調降末端速度與夾持力門檻。'
    },
    {
      id: 'dataset',
      label: '05 軌跡資料匯出',
      heading: 'VLA Episode 資料收集與匯出',
      desc: '執行任務時自動記錄每步的指令、關節角度、夾爪開合與 Action Chunk，可匯出 JSON 供教學分析。'
    },
    {
      id: 'remote',
      label: '06 遠端推論介面',
      heading: 'Remote JSON Adapter 模式',
      desc: '將目前狀態與指令以 HTTPS POST 送往自備推論轉接器（如 OpenPI / OpenVLA / GR00T 包裝服務）。'
    }
  ];

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  let activeMode = new URLSearchParams(location.search).get('mode') || 'vla';
  if (!MODES.some(m => m.id === activeMode)) activeMode = 'vla';

  let running = false;
  let taskDone = false; // plan finished: stop, do not rebuild/re-grasp
  let raf = 0;
  let tickCount = 0;
  let ee = { x: 430, y: 200, grip: 1 }; // grip: 1 open, 0 closed
  let heldId = null;
  let objects = [];
  let bins = [];
  let planQueue = []; // array of { x, y, grip, gentle, label }
  let currentChunk = [];
  let episodeLog = [];

  function syncHud() {
    const dot = $('sim-dot');
    const hud = $('sim-hud');
    const stepHud = $('step-hud');
    const policyPill = $('policy-pill');
    const isRemote = $('policy').value === 'remote';
    if (dot) dot.classList.toggle('live', running);
    if (hud) {
      hud.textContent = (running ? 'RUNNING' : taskDone ? 'DONE ✓' : 'STANDBY') + ' · ' + activeMode.toUpperCase() + (heldId ? ' · HOLDING' : '');
    }
    if (stepHud) {
      stepHud.textContent = 'STEP ' + tickCount + ' · H=' + $('horizon').value;
    }
    if (policyPill) {
      policyPill.textContent = isRemote ? 'REMOTE JSON' : 'RULE POLICY';
      policyPill.classList.toggle('remote', isRemote);
    }
  }

  function initScene(randomize = false) {
    const jitter = () => (randomize ? (Math.random() - 0.5) * 70 : 0);
    objects = [
      { id: 'red_cube', name: 'red cube', colorName: 'red', color: '#ef5350', x: clamp(390 + jitter(), 310, 560), y: 382, r: 17, kind: 'cube', fragile: false },
      { id: 'green_cube', name: 'green cube', colorName: 'green', color: '#66bb6a', x: clamp(465 + jitter(), 310, 560), y: 382, r: 17, kind: 'cube', fragile: false },
      { id: 'strawberry', name: 'strawberry', color: '#f06292', x: clamp(530 + jitter(), 330, 580), y: 384, r: 15, kind: 'berry', fragile: true },
      { id: 'balloon', name: 'balloon', color: '#ffb74d', x: clamp(335 + jitter(), 300, 540), y: 378, r: 20, kind: 'balloon', fragile: true }
    ];
    // Containers match cube colours so "sort by color" is literal:
    // red cube -> red container, green cube -> green container.
    bins = [
      { id: 'red_bin', name: 'red container', colorName: 'red', color: '#ef5350', x: 655, y: 365, w: 96, h: 48 },
      { id: 'green_bin', name: 'green container', colorName: 'green', color: '#66bb6a', x: 655, y: 270, w: 96, h: 48 },
      { id: 'safe_area', name: 'safe area', color: '#94a3b8', x: 110, y: 365, w: 100, h: 48 }
    ];
    ee = { x: 430, y: 185, grip: 1 };
    heldId = null;
    planQueue = [];
    currentChunk = [];
    episodeLog = [];
    tickCount = 0;
    running = false;
    taskDone = false;
    $('status').textContent = '場景已就緒';
    render();
    updateOutput();
    syncHud();
  }

  function solveIK(tx, ty) {
    const dx = tx - BASE.x;
    const dy = ty - BASE.y;
    const raw = Math.hypot(dx, dy);
    const d = clamp(raw, Math.abs(L1 - L2) + 1, L1 + L2 - 1);
    const cosB = clamp((d * d - L1 * L1 - L2 * L2) / (2 * L1 * L2), -1, 1);
    // Elbow-up: evaluate both IK branches and keep the elbow higher on
    // screen (smaller y) so the arm does not dip through the table.
    let best = null;
    for (const sign of [1, -1]) {
      const b = sign * Math.acos(cosB);
      const a = Math.atan2(dy, dx) - Math.atan2(L2 * Math.sin(b), L1 + L2 * Math.cos(b));
      const ex = BASE.x + L1 * Math.cos(a);
      const ey = BASE.y + L1 * Math.sin(a);
      if (!best || ey < best.ey) best = { a, b, ex, ey };
    }
    const { a, b, ex, ey } = best;
    const fx = ex + L2 * Math.cos(a + b);
    const fy = ey + L2 * Math.sin(a + b);
    return { a, b, ex, ey, fx, fy };
  }

  function parseInstruction(text) {
    const t = text.toLowerCase();
    const gentle = t.includes('gently') || t.includes('soft') || t.includes('strawberry') || t.includes('balloon');
    const tasks = [];

    if (t.includes('sort')) {
      // Sort by colour = each cube into the container of the SAME colour.
      for (const o of objects.filter(o => o.kind === 'cube')) {
        const bin = bins.find(b => b.colorName && b.colorName === o.colorName);
        if (bin) tasks.push({ objId: o.id, binId: bin.id, gentle: false });
      }
      return tasks;
    }

    let objId = 'red_cube';
    if (t.includes('green cube')) objId = 'green_cube';
    else if (t.includes('straw') || t.includes('berry')) objId = 'strawberry';
    else if (t.includes('balloon')) objId = 'balloon';

    // Explicit "<colour> container" wins; otherwise a cube defaults to its
    // own colour's container, fragile items to the safe area.
    const named = t.match(/(red|green)\s+container/);
    const obj = objects.find(o => o.id === objId);
    let binId = 'safe_area';
    if (named) binId = named[1] + '_bin';
    else if (t.includes('safe') || t.includes('left')) binId = 'safe_area';
    else if (obj && obj.colorName) binId = obj.colorName + '_bin';

    tasks.push({ objId, binId, gentle });
    return tasks;
  }

  function buildPlanFromPrompt() {
    const tasks = parseInstruction($('prompt').value || '');
    const steps = [];
    for (const task of tasks) {
      const obj = objects.find(o => o.id === task.objId);
      const bin = bins.find(b => b.id === task.binId);
      if (!obj || !bin) continue;
      const gripClosed = task.gentle ? 0.22 : 0.12;
      steps.push({ x: obj.x, y: obj.y - 118, grip: 1, gentle: task.gentle, label: 'Approach ' + obj.name });
      steps.push({ x: obj.x, y: obj.y - 38, grip: 1, gentle: task.gentle, label: 'Descend to ' + obj.name });
      steps.push({ x: obj.x, y: obj.y - 38, grip: gripClosed, gentle: task.gentle, label: (task.gentle ? 'Gentle grasp ' : 'Grasp ') + obj.name });
      steps.push({ x: obj.x, y: 168, grip: gripClosed, gentle: task.gentle, label: 'Lift ' + obj.name });
      steps.push({ x: bin.x, y: Math.min(168, bin.y - 108), grip: gripClosed, gentle: task.gentle, label: 'Move to ' + bin.name });
      steps.push({ x: bin.x, y: bin.y - 38, grip: gripClosed, gentle: task.gentle, label: 'Lower into ' + bin.name });
      steps.push({ x: bin.x, y: bin.y - 38, grip: 1, gentle: task.gentle, label: 'Release ' + obj.name });
      steps.push({ x: bin.x, y: 168, grip: 1, gentle: task.gentle, label: 'Retract' });
    }
    return steps;
  }

  function generateRuleChunk() {
    const horizon = +$('horizon').value;
    const speed = +$('speed').value;
    if (!planQueue.length) return [];
    const chunk = [];
    let cx = ee.x;
    let cy = ee.y;
    let cg = ee.grip;
    let qIdx = 0;

    for (let k = 0; k < horizon; k++) {
      if (qIdx >= planQueue.length) break;
      const wp = planQueue[qIdx];
      const stepDist = wp.gentle ? Math.max(4, speed * 1.4) : speed * 2.4;
      const dx = wp.x - cx;
      const dy = wp.y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > stepDist) {
        cx += (dx / dist) * stepDist;
        cy += (dy / dist) * stepDist;
      } else {
        cx = wp.x;
        cy = wp.y;
        cg += clamp(wp.grip - cg, -0.25, 0.25);
        if (Math.abs(wp.grip - cg) < 0.05) {
          cg = wp.grip;
          qIdx++;
        }
      }
      chunk.push({ x: Math.round(cx), y: Math.round(cy), grip: Number(cg.toFixed(2)), label: wp.label });
    }
    return chunk;
  }

  async function fetchRemoteChunk() {
    const url = $('endpoint').value.trim();
    if (!url) throw Error('請先填寫遠端 HTTPS endpoint，或切回 Browser rule-based policy。');
    const ik = solveIK(ee.x, ee.y);
    const payload = {
      prompt: $('prompt').value,
      horizon: +$('horizon').value,
      state: { ee: [ee.x, ee.y], grip: ee.grip, joints: [ik.a, ik.b] },
      objects: objects.map(o => ({ id: o.id, x: o.x, y: o.y, fragile: o.fragile })),
      bins: bins.map(b => ({ id: b.id, x: b.x, y: b.y }))
    };
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw Error('遠端推論服務回傳 HTTP ' + res.status);
    const data = await res.json();
    if (!Array.isArray(data.actions) || !data.actions.length) {
      throw Error('遠端回應缺少非空的 actions 陣列');
    }
    return data.actions.slice(0, +$('horizon').value);
  }

  async function executeStep() {
    try {
      if (!currentChunk.length) {
        if ($('policy').value === 'remote') {
          $('status').textContent = '正在向遠端推論介面請求 Action Chunk…';
          currentChunk = await fetchRemoteChunk();
        } else {
          // Never rebuild the plan here: an empty queue means the task is
          // finished. Rebuilding caused the arm to loop and re-grasp the
          // object already placed in the container. A fresh plan is built
          // only when the user presses 執行任務 / 單步 again.
          currentChunk = generateRuleChunk();
        }
      }

      if (!currentChunk.length) {
        running = false;
        taskDone = true;
        $('status').textContent = `✅ 任務完成（共 ${tickCount} 步）— 再按「執行任務」可重新執行，或按「重置」回到初始場景`;
        render();
        updateOutput();
        syncHud();
        return;
      }

      const act = currentChunk.shift();
      ee.x = clamp(act.x, 40, W - 40);
      ee.y = clamp(act.y, 40, H - 55);
      ee.grip = clamp(act.grip, 0, 1);

      // Pop satisfied waypoints from rule queue
      if (planQueue.length) {
        const wp = planQueue[0];
        if (Math.hypot(wp.x - ee.x, wp.y - ee.y) < 6 && Math.abs(wp.grip - ee.grip) < 0.08) {
          planQueue.shift();
        }
      }

      // Grasp / release attachment approximation
      if (!heldId && ee.grip < 0.5) {
        const target = objects.find(o => Math.hypot(o.x - ee.x, o.y - (ee.y + 38)) < 26);
        if (target) heldId = target.id;
      } else if (heldId && ee.grip > 0.7) {
        const obj = objects.find(o => o.id === heldId);
        if (obj) {
          const inBin = bins.find(b => Math.abs(obj.x - b.x) < b.w / 2 && Math.abs(obj.y - b.y) < b.h);
          obj.y = inBin ? inBin.y : 382;
        }
        heldId = null;
      }

      if (heldId) {
        const obj = objects.find(o => o.id === heldId);
        if (obj) {
          obj.x = ee.x;
          obj.y = ee.y + 38;
        }
      }

      tickCount++;
      const ik = solveIK(ee.x, ee.y);
      episodeLog.push({
        step: tickCount,
        prompt: $('prompt').value,
        action: act,
        joints: [Number(ik.a.toFixed(3)), Number(ik.b.toFixed(3))],
        held: heldId
      });

      $('status').textContent = `執行中（步數 ${tickCount}）：${act.label || 'Action Chunk'}`;
      render();
      updateOutput();
      syncHud();
    } catch (e) {
      running = false;
      $('status').textContent = '執行失敗：' + e.message;
      syncHud();
    }
  }

  function render() {
    ctx = sceneCtx;
    // Studio radial backdrop
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.35, 40, W * 0.5, H * 0.5, W * 0.72);
    bg.addColorStop(0, '#132131');
    bg.addColorStop(1, '#091119');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle workspace coordinate grid
    ctx.strokeStyle = 'rgba(148, 184, 209, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, 405);
      ctx.stroke();
    }
    for (let y = 0; y < 405; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(W, y + 0.5);
      ctx.stroke();
    }

    // Subtle arm reachability arc
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
    ctx.setLineDash([4, 6]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(BASE.x, BASE.y, L1 + L2 - 1, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Table surface with beveled top rail
    const tableGrad = ctx.createLinearGradient(0, 405, 0, H);
    tableGrad.addColorStop(0, '#1e3040');
    tableGrad.addColorStop(1, '#101b26');
    ctx.fillStyle = tableGrad;
    ctx.fillRect(0, 405, W, 75);
    ctx.fillStyle = 'rgba(148, 184, 209, 0.28)';
    ctx.fillRect(0, 405, W, 2);

    // Pedestal column from shoulder down to the table surface (y=405)
    ctx.fillStyle = '#25384a';
    ctx.strokeStyle = 'rgba(148, 184, 209, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.fillRect(BASE.x - 22, BASE.y - 6, 44, 405 - (BASE.y - 6));
    ctx.strokeRect(BASE.x - 22, BASE.y - 6, 44, 405 - (BASE.y - 6));

    // Bins with corner brackets
    for (const b of bins) {
      const bx = b.x - b.w / 2;
      const by = b.y - b.h / 2;
      ctx.fillStyle = b.color + '20';
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 1.75;
      ctx.fillRect(bx, by, b.w, b.h);
      ctx.strokeRect(bx, by, b.w, b.h);

      // Corner accent ticks
      const cLen = 8;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(bx, by + cLen); ctx.lineTo(bx, by); ctx.lineTo(bx + cLen, by);
      ctx.moveTo(bx + b.w - cLen, by); ctx.lineTo(bx + b.w, by); ctx.lineTo(bx + b.w, by + cLen);
      ctx.stroke();

      ctx.fillStyle = '#e8eff4';
      ctx.font = '600 11.5px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(b.name, b.x, b.y + b.h / 2 + 16);
    }

    // Action chunk trajectory preview
    if (currentChunk.length) {
      ctx.save();
      ctx.strokeStyle = 'rgba(169, 236, 112, 0.8)';
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ee.x, ee.y);
      for (const act of currentChunk) ctx.lineTo(act.x, act.y);
      ctx.stroke();
      ctx.setLineDash([]);
      currentChunk.forEach((act, idx) => {
        ctx.fillStyle = idx === 0 ? '#38bdf8' : '#a9ec70';
        ctx.beginPath();
        ctx.arc(act.x, act.y, idx === 0 ? 4.5 : 3.5, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();
    }

    // Objects (held one is redrawn between the gripper fingers below)
    const drawObject=(o)=>{
      // contact shadow on table, shrinks/fades as object is lifted
      const lift=clamp((382-o.y)/220,0,1);
      ctx.fillStyle=`rgba(0,0,0,${0.38-lift*0.22})`;
      ctx.beginPath();ctx.ellipse(o.x,404,o.r*(1.15-lift*0.45),5-lift*2,0,0,Math.PI*2);ctx.fill();
      ctx.save();
      ctx.shadowColor='rgba(0,0,0,0.45)';ctx.shadowBlur=8;ctx.shadowOffsetY=3;
      ctx.fillStyle=o.color;
      if(o.kind==='cube'){
        // slight 3D bevel: top + side faces
        ctx.fillRect(o.x-o.r,o.y-o.r,o.r*2,o.r*2);
        ctx.shadowColor='transparent';
        ctx.fillStyle='rgba(255,255,255,0.35)';
        ctx.beginPath();ctx.moveTo(o.x-o.r,o.y-o.r);ctx.lineTo(o.x-o.r+7,o.y-o.r-6);ctx.lineTo(o.x+o.r+7,o.y-o.r-6);ctx.lineTo(o.x+o.r,o.y-o.r);ctx.closePath();ctx.fill();
        ctx.fillStyle='rgba(0,0,0,0.22)';
        ctx.beginPath();ctx.moveTo(o.x+o.r,o.y-o.r);ctx.lineTo(o.x+o.r+7,o.y-o.r-6);ctx.lineTo(o.x+o.r+7,o.y+o.r-6);ctx.lineTo(o.x+o.r,o.y+o.r);ctx.closePath();ctx.fill();
        ctx.strokeStyle='rgba(255,255,255,0.3)';ctx.lineWidth=1.2;
        ctx.strokeRect(o.x-o.r+0.5,o.y-o.r+0.5,o.r*2-1,o.r*2-1);
      }else{
        ctx.beginPath();ctx.arc(o.x,o.y,o.r,0,Math.PI*2);ctx.fill();
        ctx.shadowColor='transparent';
        ctx.fillStyle='rgba(255,255,255,0.28)';
        ctx.beginPath();ctx.arc(o.x-o.r*0.3,o.y-o.r*0.3,o.r*0.28,0,Math.PI*2);ctx.fill();
        if(o.kind==='berry'){
          ctx.fillStyle='#4ade80';
          ctx.beginPath();ctx.ellipse(o.x,o.y-o.r+2,7,3.5,0,0,Math.PI*2);ctx.fill();
          ctx.strokeStyle='#2f9e44';ctx.lineWidth=2;
          ctx.beginPath();ctx.moveTo(o.x,o.y-o.r);ctx.quadraticCurveTo(o.x+3,o.y-o.r-7,o.x+7,o.y-o.r-8);ctx.stroke();
        }
      }
      ctx.restore();
      ctx.fillStyle='#eef4f8';ctx.font='600 11px system-ui';ctx.textAlign='center';
      ctx.fillText(o.name,o.x,o.y-o.r-12);
    };
    for(const o of objects) if(o.id!==heldId) drawObject(o);

    // ---- SO-101 arm: white printed links, black Feetech servo housings ----
    const ik=solveIK(ee.x,ee.y);
    const rr=(x,y,w,h,r)=>{ctx.beginPath();ctx.roundRect(x,y,w,h,r);};
    // link = two white side plates + black servo box at the driving end
    const link=(x1,y1,x2,y2,w)=>{
      const ang=Math.atan2(y2-y1,x2-x1),px=Math.cos(ang+Math.PI/2),py=Math.sin(ang+Math.PI/2);
      ctx.fillStyle='rgba(0,0,0,.35)';ctx.beginPath();
      ctx.moveTo(x1+px*w/2,y1+py*w/2+6);ctx.lineTo(x2+px*w/2,y2+py*w/2+6);
      ctx.lineTo(x2-px*w/2,y2-py*w/2+6);ctx.lineTo(x1-px*w/2,y1-py*w/2+6);ctx.closePath();ctx.fill();
      const g=ctx.createLinearGradient(x1+px*w/2,y1+py*w/2,x1-px*w/2,y1-py*w/2);
      g.addColorStop(0,'#ffffff');g.addColorStop(.5,'#e6ebf0');g.addColorStop(1,'#aebbc7');
      ctx.fillStyle=g;ctx.beginPath();
      ctx.moveTo(x1+px*w/2,y1+py*w/2);ctx.lineTo(x2+px*w/2,y2+py*w/2);
      ctx.lineTo(x2-px*w/2,y2-py*w/2);ctx.lineTo(x1-px*w/2,y1-py*w/2);ctx.closePath();ctx.fill();
      ctx.strokeStyle='rgba(20,30,42,.55)';ctx.lineWidth=1.3;ctx.stroke();
      // lightening slot along the plate (SO-101 printed-link look)
      ctx.strokeStyle='rgba(90,110,130,.55)';ctx.lineWidth=Math.max(4,w*.2);ctx.lineCap='round';
      ctx.beginPath();
      ctx.moveTo(x1+Math.cos(ang)*30,y1+Math.sin(ang)*30);
      ctx.lineTo(x2-Math.cos(ang)*26,y2-Math.sin(ang)*26);ctx.stroke();
      ctx.strokeStyle='rgba(255,255,255,.8)';ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(x1+px*w*.36,y1+py*w*.36);ctx.lineTo(x2+px*w*.36,y2+py*w*.36);ctx.stroke();
      return ang;
    };
    // Feetech STS3215-style servo: black box + round horn + screws
    const servo=(x,y,ang,w,h)=>{
      ctx.save();ctx.translate(x,y);ctx.rotate(ang);
      const g=ctx.createLinearGradient(0,-h/2,0,h/2);
      g.addColorStop(0,'#3a4552');g.addColorStop(.5,'#161d26');g.addColorStop(1,'#05090f');
      ctx.fillStyle=g;rr(-w/2,-h/2,w,h,5);ctx.fill();
      ctx.strokeStyle='rgba(200,220,240,.35)';ctx.lineWidth=1.2;ctx.stroke();
      ctx.fillStyle='rgba(255,255,255,.14)';ctx.fillRect(-w/2+3,-h/2+3,w-6,4);
      // output horn disc
      ctx.fillStyle='#d7dee6';ctx.beginPath();ctx.arc(0,0,h*.3,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle='#5b6b7c';ctx.lineWidth=1.4;ctx.stroke();
      ctx.fillStyle='#1c2836';ctx.beginPath();ctx.arc(0,0,h*.11,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='rgba(220,232,244,.85)';
      for(const [sx,sy] of [[-w/2+6,-h/2+6],[w/2-6,-h/2+6],[-w/2+6,h/2-6],[w/2-6,h/2-6]]){
        ctx.beginPath();ctx.arc(sx,sy,2,0,Math.PI*2);ctx.fill();
      }
      ctx.restore();
    };
    // cable loom along the back
    ctx.strokeStyle='#10161f';ctx.lineWidth=5;ctx.lineCap='round';ctx.beginPath();
    ctx.moveTo(BASE.x-18,BASE.y-4);
    ctx.quadraticCurveTo((BASE.x+ik.ex)/2-30,(BASE.y+ik.ey)/2-14,ik.ex-16,ik.ey-10);
    ctx.quadraticCurveTo((ik.ex+ik.fx)/2-20,(ik.ey+ik.fy)/2-10,ik.fx-10,ik.fy-12);ctx.stroke();
    ctx.strokeStyle='rgba(56,189,248,.8)';ctx.lineWidth=1.5;ctx.stroke();
    // base: mounting plate bolted on the table surface (top at y=405)
    ctx.fillStyle='#232f3d';rr(BASE.x-46,393,92,12,3);ctx.fill();
    ctx.strokeStyle='rgba(148,184,209,.45)';ctx.lineWidth=1.2;ctx.stroke();
    ctx.fillStyle='#c8d4e0';
    for(const bx of [-38,-14,14,38]){ctx.beginPath();ctx.arc(BASE.x+bx,399,2.6,0,Math.PI*2);ctx.fill();}
    const upperAng=link(BASE.x,BASE.y,ik.ex,ik.ey,40);
    const foreAng=link(ik.ex,ik.ey,ik.fx,ik.fy,30);
    // SO-101 label on upper link
    ctx.save();
    ctx.translate((BASE.x+ik.ex)/2,(BASE.y+ik.ey)/2);ctx.rotate(upperAng);
    ctx.fillStyle='#22303f';ctx.font='800 13px system-ui';ctx.textAlign='center';
    ctx.fillText('SO-101',0,-13);
    ctx.restore();
    servo(BASE.x,BASE.y,upperAng,54,42);          // shoulder pitch servo
    servo(ik.ex,ik.ey,foreAng,46,36);             // elbow servo
    servo(ik.fx,ik.fy,foreAng,36,28);             // wrist pitch servo
    // wrist camera module (feeds WRIST CAM panel)
    const wcx=ik.fx-Math.cos(foreAng)*40,wcy=ik.fy-Math.sin(foreAng)*40-18;
    ctx.save();ctx.translate(wcx,wcy);ctx.rotate(foreAng);
    ctx.fillStyle='#16222f';ctx.fillRect(-12,-8,24,16);
    ctx.strokeStyle='#38bdf8';ctx.lineWidth=1.4;ctx.strokeRect(-12,-8,24,16);
    ctx.fillStyle='#0b1420';ctx.beginPath();ctx.arc(5,0,5.5,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#7dd3fc';ctx.beginPath();ctx.arc(5,0,3,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(4,-1.3,1.1,0,Math.PI*2);ctx.fill();
    ctx.restore();
    ctx.fillStyle='rgba(125,211,252,.9)';ctx.font='700 9.5px monospace';ctx.textAlign='center';
    ctx.fillText('WRIST CAM',wcx,wcy-14);
    // ---- Parallel gripper: palm + two flat fingers, pads contact object sides ----
    // inner pad face offset: open 34 (clears cube r=17), closed 18.2 (pad on cube face)
    const inner=16+ee.grip*18;
    const palmY=ik.fy+10;
    ctx.fillStyle='#161d26';rr(ik.fx-24,palmY,48,14,3);ctx.fill();
    ctx.strokeStyle='rgba(220,232,244,.4)';ctx.lineWidth=1.1;ctx.stroke();
    ctx.fillStyle='#38bdf8';ctx.fillRect(ik.fx-24,palmY,48,3);
    // held object between palm and finger tips, drawn before fingers
    const held=objects.find(o=>o.id===heldId);
    if(held) drawObject(held);
    for(const sgn of [-1,1]){
      const ix=ik.fx+sgn*inner;                    // inner pad face x
      const ox=ix+sgn*8;                           // outer face x
      const top=palmY+12, tip=ik.fy+58;
      const g=ctx.createLinearGradient(Math.min(ix,ox),0,Math.max(ix,ox),0);
      g.addColorStop(0,'#f2f5f8');g.addColorStop(1,'#93a6b8');
      ctx.fillStyle=g;ctx.beginPath();
      ctx.moveTo(ix,top);ctx.lineTo(ox,top);ctx.lineTo(ox,tip-6);
      ctx.lineTo(ix+sgn*2,tip);ctx.lineTo(ix,tip-10);ctx.closePath();ctx.fill();
      ctx.strokeStyle='rgba(20,30,42,.6)';ctx.lineWidth=1.2;ctx.stroke();
      // rubber pad on inner face
      ctx.fillStyle='#10161f';
      ctx.fillRect(sgn<0?ix-3:ix,top+8,3,tip-top-20);
      // finger root slider on palm rail
      ctx.fillStyle='#2b3949';ctx.fillRect(Math.min(ix,ox)-1,palmY+8,10,8);
    }

    // ---- Multi-camera VLA observation: FRONT / WRIST / SIDE ----
    const camLabel=(c,text,color)=>{
      c.fillStyle='rgba(8,14,22,.8)';c.fillRect(6,6,158,19);
      c.fillStyle=color;c.font='700 10.5px monospace';c.textAlign='left';
      c.fillText(text,10,19);
      c.fillStyle='#ef4444';c.beginPath();c.arc(208,15,4.5,0,Math.PI*2);c.fill();
      c.strokeStyle=color;c.lineWidth=2;c.strokeRect(1,1,222,222);
    };
    // FRONT: full workspace
    obsCtx.fillStyle='#0a121a';obsCtx.fillRect(0,0,224,224);
    obsCtx.drawImage(sceneCanvas,60,40,680,420,0,0,224,224);
    camLabel(obsCtx,'FRONT 224x224 t='+tickCount,'#a9ec70');
    // WRIST: tight crop centred on gripper, slight roll with forearm
    wristCtx.fillStyle='#0a121a';wristCtx.fillRect(0,0,224,224);
    wristCtx.save();wristCtx.translate(112,112);wristCtx.rotate(clamp((foreAng+Math.PI/2)*.25,-.35,.35));
    wristCtx.drawImage(sceneCanvas,ik.fx-105,ik.fy-85,210,210,-112,-112,224,224);
    wristCtx.restore();
    wristCtx.strokeStyle='rgba(125,211,252,.85)';wristCtx.lineWidth=1.4;
    wristCtx.beginPath();wristCtx.moveTo(112,86);wristCtx.lineTo(112,138);wristCtx.moveTo(86,112);wristCtx.lineTo(138,112);wristCtx.stroke();
    wristCtx.beginPath();wristCtx.arc(112,112,26,0,Math.PI*2);wristCtx.stroke();
    camLabel(wristCtx,'WRIST 224x224 t='+tickCount,'#7dd3fc');
    // SIDE: vertically compressed perspective + depth tint
    sideCtx.fillStyle='#081018';sideCtx.fillRect(0,0,224,224);
    sideCtx.save();sideCtx.translate(0,34);sideCtx.transform(1,0,-.14,.72,16,0);
    sideCtx.drawImage(sceneCanvas,40,30,720,430,0,0,224,224);
    sideCtx.restore();
    sideCtx.fillStyle='rgba(56,189,248,.10)';sideCtx.fillRect(0,0,224,224);
    sideCtx.strokeStyle='rgba(125,211,252,.35)';sideCtx.lineWidth=1;
    for(let i=1;i<4;i++){sideCtx.beginPath();sideCtx.moveTo(0,56*i);sideCtx.lineTo(224,56*i-14);sideCtx.stroke();}
    camLabel(sideCtx,'SIDE 224x224 t='+tickCount,'#facc15');

    // ---- Composite main view per selected camera ----
    const m = mainCtx;
    m.setTransform(1,0,0,1,0,0);
    m.fillStyle = '#091119';
    m.fillRect(0,0,W,H);
    let viewLabel = 'FRONT CAM · 全景';
    let viewColor = '#a9ec70';
    if (mainView === 'wrist') {
      // Zoom 2.6x following the gripper, slight roll with the forearm.
      const zoom = 2.6;
      const cx = ik.fx, cy = ik.fy + 34;
      m.translate(W/2, H/2);
      m.rotate(clamp((foreAng + Math.PI/2) * .18, -.25, .25));
      m.scale(zoom, zoom);
      m.translate(-cx, -cy);
      m.drawImage(sceneCanvas, 0, 0);
      m.setTransform(1,0,0,1,0,0);
      // Crosshair on the gripper centre
      m.strokeStyle = 'rgba(125,211,252,.9)'; m.lineWidth = 1.6;
      m.beginPath();
      m.moveTo(W/2, H/2 - 46); m.lineTo(W/2, H/2 + 46);
      m.moveTo(W/2 - 46, H/2); m.lineTo(W/2 + 46, H/2);
      m.stroke();
      m.beginPath(); m.arc(W/2, H/2, 44, 0, Math.PI*2); m.stroke();
      viewLabel = 'WRIST CAM · 腕部近看夾爪（跟隨）';
      viewColor = '#7dd3fc';
    } else if (mainView === 'side') {
      // Side perspective: vertical compression + shear + depth tint/lines.
      m.translate(10, 46);
      m.transform(0.88, 0, -0.14, 0.78, 60, 0);
      m.drawImage(sceneCanvas, 0, 0);
      m.setTransform(1,0,0,1,0,0);
      m.fillStyle = 'rgba(56,189,248,.10)';
      m.fillRect(0,0,W,H);
      m.strokeStyle = 'rgba(125,211,252,.35)'; m.lineWidth = 1;
      for (let i = 1; i < 5; i++) {
        m.beginPath(); m.moveTo(0, 96*i); m.lineTo(W, 96*i - 26); m.stroke();
      }
      viewLabel = 'SIDE CAM · 側面深度';
      viewColor = '#facc15';
    } else {
      m.drawImage(sceneCanvas, 0, 0);
    }
    // View badge (bottom-left, clear of the HUD pills)
    m.font = '700 12px monospace';
    const tw = m.measureText(viewLabel).width;
    m.fillStyle = 'rgba(8,14,22,.82)';
    m.beginPath(); m.roundRect(14, H - 40, tw + 34, 26, 8); m.fill();
    m.strokeStyle = viewColor; m.lineWidth = 1.4; m.stroke();
    m.fillStyle = '#ef4444';
    m.beginPath(); m.arc(28, H - 27, 4.5, 0, Math.PI*2); m.fill();
    m.fillStyle = viewColor; m.textAlign = 'left';
    m.fillText(viewLabel, 38, H - 23);
  }

  function setMainView(view) {
    mainView = view;
    document.querySelectorAll('[data-view]').forEach(btn => {
      const active = btn.dataset.view === view;
      btn.classList.toggle('view-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    render();
  }

  function updateOutput() {
    const ik = solveIK(ee.x, ee.y);
    $('output').textContent = JSON.stringify(
      {
        mode: activeMode,
        policy: $('policy').value,
        horizon: +$('horizon').value,
        step: tickCount,
        held: heldId,
        joints_rad: [Number(ik.a.toFixed(3)), Number(ik.b.toFixed(3))],
        ee: { x: Math.round(ee.x), y: Math.round(ee.y), grip: Number(ee.grip.toFixed(2)) },
        next_chunk: currentChunk.slice(0, 4)
      },
      null,
      2
    );
  }

  function renderTabs() {
    const root = $('tabs');
    root.innerHTML = '';
    for (const m of MODES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = m.id === activeMode ? '' : 'secondary';
      btn.textContent = m.label;
      btn.onclick = () => {
        activeMode = m.id;
        if (m.id === 'remote') $('policy').value = 'remote';
        else $('policy').value = 'rule';
        applyModeUI();
      };
      root.append(btn);
    }
  }

  function applyModeUI() {
    const m = MODES.find(x => x.id === activeMode) || MODES[0];
    $('heading').textContent = m.heading;
    $('desc').textContent = m.desc;
    renderTabs();

    const spec = $('specific');
    spec.innerHTML = '';
    if (activeMode === 'dataset') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'secondary';
      btn.textContent = '匯出 Episode JSON（' + episodeLog.length + ' 步）';
      btn.onclick = () => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(
          new Blob([JSON.stringify({ format: 'cavedu-vla-episode-v1', steps: episodeLog }, null, 2)], {
            type: 'application/json'
          })
        );
        a.download = 'vla-episode.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      };
      spec.append(btn);
    } else if (activeMode === 'soft') {
      $('prompt').value = 'Pick up the strawberry gently.';
    }
    updateOutput();
    syncHud();
  }

  async function loop() {
    if (!running) return;
    await executeStep();
    if (running) {
      raf = setTimeout(loop, Math.max(40, 220 - +$('speed').value * 14));
    }
  }

  $('preset').onchange = () => {
    $('prompt').value = $('preset').value;
    planQueue = [];
    currentChunk = [];
    taskDone = false;
  };
  $('policy').onchange = syncHud;
  $('horizon').oninput = () => {
    $('hv').value = $('horizon').value;
    currentChunk = [];
    updateOutput();
    syncHud();
  };
  $('run').onclick = () => {
    if (!running) {
      if (!planQueue.length && !currentChunk.length) {
        planQueue = buildPlanFromPrompt();
        taskDone = false;
      }
      running = true;
      syncHud();
      loop();
    }
  };
  $('step').onclick = () => {
    running = false;
    clearTimeout(raf);
    if (!planQueue.length && !currentChunk.length && $('policy').value !== 'remote') {
      planQueue = buildPlanFromPrompt();
      taskDone = false;
    }
    syncHud();
    executeStep();
  };
  $('stop').onclick = () => {
    running = false;
    clearTimeout(raf);
    $('status').textContent = '已停止';
    syncHud();
  };
  $('reset').onclick = () => {
    clearTimeout(raf);
    initScene(false);
  };
  $('random').onclick = () => {
    clearTimeout(raf);
    initScene(true);
  };

  document.querySelectorAll('[data-view]').forEach(btn => {
    btn.onclick = () => setMainView(btn.dataset.view);
  });

  initScene(false);
  applyModeUI();
})();

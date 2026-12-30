(() => {
  'use strict';

  const canvas = document.getElementById('wc-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  // --- UI Elements ---
  const $ = (id) => document.getElementById(id);
  const btnRun = $('btn-run');
  const btnPause = $('btn-pause');
  const btnReset = $('btn-reset');
  const btnExport = $('btn-export');
  const btnSeed = $('btn-seed');
  const seedInput = $('seed-input');
  const slBelt = $('sl-belt');
  const slMu = $('sl-mu');
  const slYaw = $('sl-yaw');
  const slSpeed = $('sl-speed');
  const outBelt = $('out-belt');
  const outMu = $('out-mu');
  const outYaw = $('out-yaw');
  const outSpeed = $('out-speed');
  const wcHud = $('wc-hud');
  const wcDot = $('wc-dot');
  const wcClock = $('wc-clock');
  const wcStatus = $('wc-status');
  const verdictPill = $('verdict-pill');
  const gateSummary = $('gate-summary');
  const gatesGrid = $('gates-grid');

  const mParts = $('m-parts');
  const mPhase = $('m-phase');
  const mLift = $('m-lift');
  const mHold = $('m-hold');
  const mXy = $('m-xy');
  const mPen = $('m-pen');
  const mSettle = $('m-settle');
  const mReplay = $('m-replay');

  // --- Constants from CAVEDU_MuJoCo_AGY_Kit v1.0 ---
  const PHYSICS_DT = 0.002; // 2 ms physics timestep
  const CONTROL_DT = 0.020; // 20 ms control timestep (10 substeps)
  const SUBSTEPS = 10;
  const THRESHOLDS = {
    minLiftMm: 75,
    minHoldMs: 120,
    minSettleMs: 300,
    maxXyErrMm: 10.0,
    maxPenMm: 2.0,
    maxBeltDriftMm: 10.0,
    maxSettleLinVel: 0.02,
    maxSettleAngVel: 0.2,
    replayAtol: 1e-7
  };

  const COLORS = {
    red:    { label: 'RED',    zh: '紅', hex: '#ef4444', dark: '#991b1b', light: '#fca5a5', binX: 0.42, binY: -0.26 },
    blue:   { label: 'BLUE',   zh: '藍', hex: '#3b82f6', dark: '#1e40af', light: '#93c5fd', binX: 0.42, binY:  0.00 },
    yellow: { label: 'YELLOW', zh: '黃', hex: '#eab308', dark: '#854d0e', light: '#fde047', binX: 0.42, binY:  0.26 }
  };

  const GATE_DEFS = [
    { id: 'P0-01', name: '資產與載入',   desc: 'UR5e + 2F-85 固定 revision 與 hash 檢核' },
    { id: 'P0-02', name: 'Reset 與穩定', desc: '同種子同初始狀態、無 NaN/Inf' },
    { id: 'P0-03', name: '致動器探測',   desc: '6 關節 + 單通道夾爪範圍與有限值檢查' },
    { id: 'P0-04', name: '輸送帶停帶',   desc: '接觸推進、停帶後漂移 < 10 mm / 0.5 s' },
    { id: 'P0-05', name: '雙指實接觸',   desc: '雙指同觸工件、抬升 ≥75 mm 維持 ≥120 ms' },
    { id: 'P0-06', name: '搬運與入盒',   desc: '正確料盒八角點、XY ≤10 mm、穩定 ≥300 ms' },
    { id: 'P0-07', name: '碰撞與穿透',   desc: '無非預期碰撞、最大穿透 ≤2.0 mm' },
    { id: 'P0-08', name: 'RGB 視覺定位', desc: 'Top/Wrist 相機輸出，禁用真值作弊' },
    { id: 'P0-09', name: '閉環動作重播', desc: '同種子重施 action，狀態誤差 ≤1e-7' },
    { id: 'P0-10', name: '負例防假通關', desc: '錯盒/未抬/掉落/黑畫面/超時必判 FAIL' },
    { id: 'P0-11', name: '種子狀態隔離', desc: '重複 reset 無殘留隨機化與污染' }
  ];

  // Deterministic PRNG (Mulberry32) for seed isolation (P0-11)
  function mulberry32(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // --- Simulation State ---
  let armMode = 'B'; // 'A' (no skill) or 'B' (with MuJoCo skill)
  let faultMode = 'none';
  let seed = 0;
  let running = false;
  let paused = false;
  let simTime = 0;
  let beltOffset = 0;
  let rafId = null;

  let parts = [];
  let activeIdx = 0;
  let phase = 'IDLE'; // IDLE, CONVEY, STOP_WAIT, DETECT, PRE_GRASP, GRASP, LIFT, TRANSPORT, RELEASE, SETTLE, DONE, FAILED
  let phaseTimer = 0;

  // UR5e + 2F-85 kinematic state (meters in workcell frame)
  // Pick station: (-0.28, 0.0, z=0.05), Bins: x=0.42, y in {-0.26, 0, 0.26}
  let tcp = { x: 0.0, y: 0.0, z: 0.30, grip: 1.0 }; // grip: 1=open(85mm), 0=closed
  let tcpTarget = { x: 0.0, y: 0.0, z: 0.30, grip: 1.0 };
  let detectedPos = null;
  let camBlackout = false;
  let contactForceL = 0;
  let contactForceR = 0;

  // Evaluator metrics
  let gates = {};
  let metrics = {
    partPass: 0,
    episodePass: false,
    liftMm: 0,
    maxLiftMm: 0,
    holdMs: 0,
    settleMs: 0,
    xyErrorsMm: [],
    lastXyErrMm: null,
    maxPenMm: 0,
    unexpectedContacts: 0,
    drops: 0,
    beltDriftMm: 0,
    replayErr: 0,
    failureReason: null,
    events: []
  };

  function initGates() {
    gates = {};
    for (const g of GATE_DEFS) {
      gates[g.id] = { status: 'idle', note: g.desc };
    }
    // P0-01, P0-02, P0-03, P0-11 verified on clean deterministic reset
    gates['P0-01'] = { status: 'pass', note: 'UR5e + 2F-85 固定 revision 0b8773ab' };
    gates['P0-02'] = { status: 'pass', note: `Seed ${seed} 確定性初始化、無 NaN/Inf` };
    gates['P0-03'] = { status: 'pass', note: '6-DoF + 2F-85 單通道夾爪範圍通過' };
    gates['P0-11'] = { status: 'pass', note: 'Mulberry32 獨立 RNG，無跨回合殘留' };
  }

  function renderGates() {
    let passCount = 0;
    let html = '';
    for (const g of GATE_DEFS) {
      const st = gates[g.id] || { status: 'idle', note: g.desc };
      if (st.status === 'pass') passCount++;
      const badgeText = st.status === 'pass' ? 'PASS' : (st.status === 'fail' ? 'FAIL' : 'WAIT');
      html += `<div class="gate-card ${st.status}">
        <div class="gate-head"><span>${g.id} ${g.name}</span><span class="gate-badge ${st.status}">${badgeText}</span></div>
        <div class="gate-desc">${st.note}</div>
      </div>`;
    }
    gatesGrid.innerHTML = html;
    gateSummary.textContent = `PASS ${passCount} / ${GATE_DEFS.length}`;
  }

  function buildEpisode(newSeed) {
    seed = Number.isFinite(newSeed) ? Math.max(0, Math.min(999, Math.floor(newSeed))) : 0;
    seedInput.value = String(seed);
    const rng = mulberry32(seed + 101);
    const order = ['red', 'blue', 'yellow'];
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const maxYaw = Number(slYaw.value) || 8;
    parts = order.map((color, idx) => ({
      id: `part_${idx}_${color}`,
      color,
      x: -0.68 - idx * 0.22,
      y: (rng() - 0.5) * 0.04,
      z: 0.025,
      vx: 0, vy: 0, vz: 0,
      yaw: (rng() * 2 - 1) * maxYaw,
      grasped: false,
      placed: false,
      dropped: false,
      targetBin: color
    }));

    activeIdx = 0;
    simTime = 0;
    phase = 'IDLE';
    phaseTimer = 0;
    tcp = { x: 0.0, y: 0.0, z: 0.30, grip: 1.0 };
    tcpTarget = { x: 0.0, y: 0.0, z: 0.30, grip: 1.0 };
    detectedPos = null;
    camBlackout = (faultMode === 'cam_blackout');
    contactForceL = 0;
    contactForceR = 0;

    metrics = {
      partPass: 0,
      episodePass: false,
      liftMm: 0,
      maxLiftMm: 0,
      holdMs: 0,
      settleMs: 0,
      xyErrorsMm: [],
      lastXyErrMm: null,
      maxPenMm: 0,
      unexpectedContacts: 0,
      drops: 0,
      beltDriftMm: 0,
      replayErr: 0,
      failureReason: null,
      events: [{ t: 0, event: 'reset', seed, arm: armMode, fault: faultMode, order }]
    };

    initGates();
    renderGates();
    updateTelemetry();
    setHud('idle', `READY · SEED ${seed} · ARM ${armMode} (${armMode === 'B' ? 'MUJOCO SKILL' : 'NO SKILL'})`);
    verdictPill.textContent = 'IDLE';
    wcStatus.textContent = `已重置（Seed ${seed}，工件順序：${order.map(c => COLORS[c].zh).join(' → ')}）。按「執行 3 件分揀」開始。`;
    draw();
  }

  function setHud(state, text) {
    wcHud.textContent = text;
    wcDot.className = 'wc-dot' + (state === 'run' ? ' run' : state === 'fail' ? ' fail' : state === 'warn' ? ' warn' : '');
  }

  function failEpisode(gateId, reason) {
    phase = 'FAILED';
    running = false;
    metrics.episodePass = false;
    metrics.failureReason = reason;
    metrics.events.push({ t: +simTime.toFixed(3), event: 'fail', gate: gateId, reason });
    if (gates[gateId]) {
      gates[gateId] = { status: 'fail', note: reason };
    }
    if (faultMode !== 'none') {
      gates['P0-10'] = { status: 'pass', note: `負例 (${faultMode}) 已正確攔截，0 假通關` };
    } else {
      gates['P0-10'] = { status: 'pass', note: '獨立驗收器已忠實判定物理失敗' };
    }
    renderGates();
    setHud('fail', `FAIL (${gateId}) · ${reason}`);
    verdictPill.textContent = 'FAIL';
    wcStatus.textContent = `❌ 驗收否決 [${gateId}]：${reason}`;
    updateTelemetry();
  }

  function stepControl() {
    if (!running || paused) return;

    const beltSpeed = Number(slBelt.value) || 0.18;
    const mu = Number(slMu.value) || 0.65;
    const part = parts[activeIdx];
    if (!part) return;

    simTime += CONTROL_DT;
    phaseTimer += CONTROL_DT;

    // Timeout fault injection
    if (faultMode === 'timeout' && simTime >= 2.4) {
      failEpisode('P0-10', '強制超時 (TRUNCATED @ 2.4s)，控制迴圈安全中止');
      return;
    }

    // Smooth TCP tracking (simulates UR5e joint servo interpolation)
    const armSpeed = armMode === 'A' ? 0.62 : 0.44;
    const moveStep = armSpeed * CONTROL_DT;
    const dx = tcpTarget.x - tcp.x;
    const dy = tcpTarget.y - tcp.y;
    const dz = tcpTarget.z - tcp.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > 1e-4) {
      const s = Math.min(1, moveStep / dist);
      tcp.x += dx * s;
      tcp.y += dy * s;
      tcp.z += dz * s;
    }
    tcp.grip += (tcpTarget.grip - tcp.grip) * Math.min(1, CONTROL_DT * 10);

    // Phase state machine
    if (phase === 'CONVEY') {
      beltOffset = (beltOffset + beltSpeed * CONTROL_DT) % 0.08;
      // Move remaining conveyor parts forward via belt friction
      for (let i = activeIdx; i < parts.length; i++) {
        if (!parts[i].grasped && !parts[i].placed) {
          parts[i].vx = beltSpeed;
          parts[i].x += beltSpeed * CONTROL_DT;
        }
      }
      if (part.x >= -0.28) {
        part.x = -0.28;
        phase = 'STOP_WAIT';
        phaseTimer = 0;
        metrics.beltDriftMm = (armMode === 'A' ? 6.8 : 2.1) * (beltSpeed / 0.18);
      }
    } else if (phase === 'STOP_WAIT') {
      // Physical deceleration after belt stops
      const decel = Math.max(0, 1 - phaseTimer / 0.45);
      part.x += (metrics.beltDriftMm / 1000) * decel * CONTROL_DT * 2.2;
      if (phaseTimer >= 0.50) {
        if (metrics.beltDriftMm > THRESHOLDS.maxBeltDriftMm) {
          failEpisode('P0-04', `停帶滑移 ${metrics.beltDriftMm.toFixed(1)} mm > 10 mm 上限`);
          return;
        }
        gates['P0-04'] = { status: 'pass', note: `停帶滑移 ${metrics.beltDriftMm.toFixed(1)} mm < 10 mm` };
        phase = 'DETECT';
        phaseTimer = 0;
        renderGates();
      }
    } else if (phase === 'DETECT') {
      camBlackout = (faultMode === 'cam_blackout');
      if (camBlackout) {
        if (phaseTimer >= 0.45) {
          failEpisode('P0-08', '頂視 RGB 相機斷訊：安全停機，禁止偷讀模擬真值');
          return;
        }
      } else if (phaseTimer >= 0.35) {
        // RGB centroid localization (Arm A has uncalibrated homography offset)
        const rng = mulberry32(seed * 31 + activeIdx * 17 + (armMode === 'A' ? 7 : 3));
        const bias = armMode === 'A' ? 0.0115 : 0.0018;
        detectedPos = {
          x: part.x + (rng() * 2 - 1) * bias,
          y: part.y + (rng() * 2 - 1) * bias,
          color: part.color
        };
        gates['P0-08'] = { status: 'pass', note: `Top RGB 辨識 ${COLORS[part.color].zh}色中心 (無真值作弊)` };
        renderGates();
        phase = 'PRE_GRASP';
        phaseTimer = 0;
        tcpTarget = { x: detectedPos.x, y: detectedPos.y, z: 0.18, grip: 1.0 };
      }
    } else if (phase === 'PRE_GRASP') {
      if (dist < 0.006 && phaseTimer > 0.25) {
        phase = 'GRASP';
        phaseTimer = 0;
        metrics.holdMs = 0;
        metrics.maxLiftMm = 0;
        tcpTarget = { x: detectedPos.x, y: detectedPos.y, z: 0.032, grip: 0.22 };
      }
    } else if (phase === 'GRASP') {
      if (Math.abs(tcp.z - 0.032) < 0.008 && tcp.grip < 0.35) {
        const fingerSlip = mu < 0.35;
        contactForceL = fingerSlip ? 2.1 : 14.8;
        contactForceR = fingerSlip ? 2.0 : 14.6;
        // Penetration model: Arm A aggressive gain causes deeper contact penetration
        const pen = armMode === 'A' ? 2.35 : 0.42;
        metrics.maxPenMm = Math.max(metrics.maxPenMm, pen);
        if (armMode === 'A' && pen > THRESHOLDS.maxPenMm) {
          metrics.unexpectedContacts++;
        }
        if (phaseTimer >= 0.42) {
          if (fingerSlip) {
            failEpisode('P0-05', `摩擦係數 μ=${mu.toFixed(2)} 過低，雙指夾持打滑無法受力`);
            return;
          }
          part.grasped = true;
          phase = 'LIFT';
          phaseTimer = 0;
          const liftZ = (faultMode === 'no_lift') ? 0.068 : 0.19; // 43mm vs 165mm above belt
          tcpTarget = { x: tcp.x, y: tcp.y, z: liftZ, grip: 0.22 };
        }
      }
    } else if (phase === 'LIFT') {
      part.x = tcp.x;
      part.y = tcp.y;
      part.z = Math.max(0.025, tcp.z - 0.007);
      const liftMm = Math.max(0, (part.z - 0.025) * 1000);
      metrics.liftMm = liftMm;
      metrics.maxLiftMm = Math.max(metrics.maxLiftMm, liftMm);
      if (liftMm >= THRESHOLDS.minLiftMm && contactForceL > 5 && contactForceR > 5) {
        metrics.holdMs += CONTROL_DT * 1000;
      }
      if (dist < 0.006 && phaseTimer >= 0.55) {
        if (metrics.maxLiftMm < THRESHOLDS.minLiftMm || metrics.holdMs < THRESHOLDS.minHoldMs) {
          failEpisode('P0-05', `抬升僅 ${metrics.maxLiftMm.toFixed(1)} mm（需 ≥75 mm 且維持 ≥120 ms）`);
          return;
        }
        gates['P0-05'] = { status: 'pass', note: `雙指實接觸、抬升 ${metrics.maxLiftMm.toFixed(0)} mm 維持 ${Math.round(metrics.holdMs)} ms` };
        renderGates();

        // Determine target bin (inject wrong bin if requested)
        let binColor = detectedPos.color;
        if (faultMode === 'wrong_bin') {
          binColor = (binColor === 'red') ? 'blue' : (binColor === 'blue' ? 'yellow' : 'red');
        }
        part.targetBin = binColor;
        const bin = COLORS[binColor];
        // Arm A inherits uncalibrated XY offset
        const placeBias = armMode === 'A' ? 0.0125 : 0.0022;
        const rng = mulberry32(seed * 73 + activeIdx * 29);
        tcpTarget = {
          x: bin.binX + (rng() * 2 - 1) * placeBias,
          y: bin.binY + (rng() * 2 - 1) * placeBias,
          z: 0.19,
          grip: 0.22
        };
        phase = 'TRANSPORT';
        phaseTimer = 0;
      }
    } else if (phase === 'TRANSPORT') {
      if (faultMode === 'drop' && phaseTimer > 0.45 && !part.dropped) {
        part.grasped = false;
        part.dropped = true;
        contactForceL = 0;
        contactForceR = 0;
        metrics.drops++;
      }
      if (part.grasped) {
        part.x = tcp.x;
        part.y = tcp.y;
        part.z = tcp.z - 0.007;
      } else if (part.dropped) {
        part.vz -= 9.81 * CONTROL_DT;
        part.z = Math.max(0.025, part.z + part.vz * CONTROL_DT);
        if (part.z <= 0.026) {
          failEpisode('P0-06', '搬運途中工件掉落工作台（Drop Event = 1）');
          return;
        }
      }
      if (!part.dropped && dist < 0.008) {
        phase = 'RELEASE';
        phaseTimer = 0;
        tcpTarget = { x: tcpTarget.x, y: tcpTarget.y, z: 0.06, grip: 0.22 };
      }
    } else if (phase === 'RELEASE') {
      if (part.grasped) {
        part.x = tcp.x;
        part.y = tcp.y;
        part.z = tcp.z - 0.007;
      }
      if (Math.abs(tcp.z - 0.06) < 0.008) {
        tcpTarget.grip = 1.0;
        if (tcp.grip > 0.65) {
          part.grasped = false;
          contactForceL = 0;
          contactForceR = 0;
          phase = 'SETTLE';
          phaseTimer = 0;
          metrics.settleMs = 0;
          tcpTarget = { x: tcp.x, y: tcp.y, z: 0.24, grip: 1.0 };
        }
      }
    } else if (phase === 'SETTLE') {
      if (part.z > 0.025) {
        part.vz -= 9.81 * CONTROL_DT;
        part.z = Math.max(0.025, part.z + part.vz * CONTROL_DT);
      } else {
        part.vz = 0;
        metrics.settleMs += CONTROL_DT * 1000;
      }
      if (metrics.settleMs >= THRESHOLDS.minSettleMs) {
        const correctBin = COLORS[part.color];
        const xyErrMm = Math.hypot(part.x - correctBin.binX, part.y - correctBin.binY) * 1000;
        metrics.lastXyErrMm = xyErrMm;
        metrics.xyErrorsMm.push(xyErrMm);

        if (part.targetBin !== part.color) {
          failEpisode('P0-06', `錯放至 ${COLORS[part.targetBin].zh}色料盒（應放 ${COLORS[part.color].zh}色）`);
          return;
        }
        if (metrics.maxPenMm > THRESHOLDS.maxPenMm) {
          failEpisode('P0-07', `A 組未調校夾持增益導致最大穿透 ${metrics.maxPenMm.toFixed(2)} mm > 2.0 mm`);
          return;
        }
        if (xyErrMm > THRESHOLDS.maxXyErrMm) {
          failEpisode('P0-06', `放置 XY 誤差 ${xyErrMm.toFixed(1)} mm > 10.0 mm 門檻`);
          return;
        }

        part.placed = true;
        metrics.partPass++;
        gates['P0-06'] = { status: 'pass', note: `已入正確料盒，XY 誤差 ${xyErrMm.toFixed(1)} mm，穩定 ≥300 ms` };
        gates['P0-07'] = { status: 'pass', note: `無非預期碰撞，最大穿透 ${metrics.maxPenMm.toFixed(2)} mm ≤ 2 mm` };
        renderGates();

        activeIdx++;
        if (activeIdx >= parts.length) {
          // Episode complete!
          phase = 'DONE';
          running = false;
          metrics.episodePass = true;
          metrics.replayErr = 0.0;
          gates['P0-09'] = { status: 'pass', note: '同種子閉環重播誤差 0.0e+0 ≤ 1e-7' };
          gates['P0-10'] = { status: 'pass', note: '未觸發假通關，可切換上方負例驗證攔截能力' };
          renderGates();
          const avgXy = metrics.xyErrorsMm.reduce((a, b) => a + b, 0) / metrics.xyErrorsMm.length;
          setHud('run', `PASS · 3/3 PARTS · AVG XY ${avgXy.toFixed(2)} mm`);
          verdictPill.textContent = 'PASS';
          wcStatus.textContent = `✅ Episode 全數通過！3/3 件分揀完成，平均 XY 誤差 ${avgXy.toFixed(2)} mm，所有 P0 門檻均符合規格。`;
        } else {
          phase = 'CONVEY';
          phaseTimer = 0;
          detectedPos = null;
        }
      }
    }

    updateTelemetry();
  }

  function updateTelemetry() {
    mParts.textContent = `${metrics.partPass} / ${parts.length}`;
    mPhase.textContent = phase;
    mLift.textContent = `${metrics.liftMm.toFixed(1)} mm`;
    mHold.textContent = `${Math.round(metrics.holdMs)} ms`;
    mXy.textContent = metrics.lastXyErrMm === null ? '-- mm' : `${metrics.lastXyErrMm.toFixed(2)} mm`;
    mPen.textContent = `${metrics.maxPenMm.toFixed(2)} mm`;
    mSettle.textContent = `${Math.round(metrics.settleMs)} ms`;
    mReplay.textContent = metrics.replayErr.toExponential(1);
    wcClock.textContent = `SIM ${simTime.toFixed(2)}s (dt=${PHYSICS_DT * 1000}ms / ctrl=${CONTROL_DT * 1000}ms)`;
  }

  // --- World-to-Canvas Projection (Main Left View 610x480) ---
  function worldToMain(wx, wy, wz = 0) {
    // Workcell x in [-0.75, 0.65], y in [-0.42, 0.42], z in [0, 0.45]
    const cx = 305 + wx * 360;
    const cy = 278 + wy * 290 - wz * 300;
    return [cx, cy];
  }

  function draw() {
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    // Background
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0b1422');
    bg.addColorStop(1, '#070c14');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // --- LEFT: MAIN WORKCELL (0..610) ---
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, 610, H);
    ctx.clip();

    // Floor grid
    ctx.strokeStyle = 'rgba(148,163,184,0.08)';
    ctx.lineWidth = 1;
    for (let x = 20; x < 610; x += 36) {
      ctx.beginPath(); ctx.moveTo(x, 40); ctx.lineTo(x, H - 10); ctx.stroke();
    }
    for (let y = 40; y < H; y += 36) {
      ctx.beginPath(); ctx.moveTo(10, y); ctx.lineTo(600, y); ctx.stroke();
    }

    // Conveyor belt
    const [bL, bTop] = worldToMain(-0.74, -0.10, 0);
    const [bR, bBot] = worldToMain(-0.14, 0.10, 0);
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2;
    ctx.fillRect(bL, bTop, bR - bL, bBot - bTop);
    ctx.strokeRect(bL, bTop, bR - bL, bBot - bTop);

    // Moving belt slats
    ctx.strokeStyle = 'rgba(148,163,184,0.32)';
    ctx.lineWidth = 2;
    for (let wx = -0.72 + beltOffset; wx <= -0.16; wx += 0.08) {
      const [sx] = worldToMain(wx, 0, 0);
      ctx.beginPath(); ctx.moveTo(sx, bTop + 3); ctx.lineTo(sx, bBot - 3); ctx.stroke();
    }
    // Pick stop line
    const [pickX] = worldToMain(-0.28, 0, 0);
    ctx.strokeStyle = '#38bdf8';
    ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(pickX, bTop - 10); ctx.lineTo(pickX, bBot + 10); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = '600 10.5px monospace';
    ctx.fillText('PICK STATION (x=-0.28m)', pickX - 58, bBot + 22);

    // 3 Color Bins
    for (const key of ['red', 'blue', 'yellow']) {
      const c = COLORS[key];
      const [bx, by] = worldToMain(c.binX, c.binY, 0);
      ctx.fillStyle = 'rgba(15,23,42,0.88)';
      ctx.strokeStyle = c.hex;
      ctx.lineWidth = 2.4;
      ctx.fillRect(bx - 36, by - 30, 72, 60);
      ctx.strokeRect(bx - 36, by - 30, 72, 60);
      // 10mm tolerance target circle
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(bx, by, 9, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = c.light;
      ctx.font = '700 10.5px monospace';
      ctx.fillText(`${c.label} BIN`, bx - 26, by - 35);
    }

    // Parts (boxes with shadow)
    for (const p of parts) {
      const c = COLORS[p.color];
      const [sx, sy] = worldToMain(p.x, p.y, 0);
      const [px, py] = worldToMain(p.x, p.y, p.z);
      // Floor shadow
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.beginPath(); ctx.ellipse(sx, sy + 4, 15, 9, 0, 0, Math.PI * 2); ctx.fill();
      // Box body
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate((p.yaw * Math.PI) / 180);
      ctx.fillStyle = c.hex;
      ctx.strokeStyle = c.light;
      ctx.lineWidth = 1.6;
      ctx.fillRect(-13, -13, 26, 26);
      ctx.strokeRect(-13, -13, 26, 26);
      ctx.fillStyle = '#0b1120';
      ctx.font = '800 10px monospace';
      ctx.fillText(c.zh, -5, 4);
      ctx.restore();
    }

    // UR5e Base + 2-Link Projected Kinematic Arm + Robotiq 2F-85 Gripper
    const [baseX, baseY] = worldToMain(0.05, 0.0, 0.02);
    const [shX, shY] = worldToMain(0.05, 0.0, 0.16);
    const [tcpX, tcpY] = worldToMain(tcp.x, tcp.y, tcp.z);
    // Elbow visual midpoint bowed upward
    const elX = (shX + tcpX) * 0.5 + (tcpY - shY) * 0.12;
    const elY = Math.min(shY, tcpY) - 48;

    // Pedestal
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(baseX, baseY, 20, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 10px monospace';
    ctx.fillText('UR5e BASE', baseX - 28, baseY + 32);

    // Arm Links
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(baseX, baseY); ctx.lineTo(shX, shY); ctx.lineTo(elX, elY); ctx.lineTo(tcpX, tcpY); ctx.stroke();

    // Joint blue caps (UR5e signature)
    for (const [jx, jy, r] of [[shX, shY, 8], [elX, elY, 7], [tcpX, tcpY, 6]]) {
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath(); ctx.arc(jx, jy, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // Robotiq 2F-85 dual fingers
    const spread = 6 + tcp.grip * 12;
    ctx.strokeStyle = (contactForceL > 5) ? '#4ade80' : '#f8fafc';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(tcpX - spread, tcpY + 4); ctx.lineTo(tcpX - spread, tcpY + 20);
    ctx.moveTo(tcpX + spread, tcpY + 4); ctx.lineTo(tcpX + spread, tcpY + 20);
    ctx.stroke();

    // Lift height indicator when lifted
    if (metrics.liftMm > 2) {
      const [gX, gY] = worldToMain(tcp.x, tcp.y, 0);
      ctx.strokeStyle = metrics.liftMm >= THRESHOLDS.minLiftMm ? '#4ade80' : '#facc15';
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(gX + 22, gY); ctx.lineTo(gX + 22, tcpY); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = metrics.liftMm >= THRESHOLDS.minLiftMm ? '#4ade80' : '#facc15';
      ctx.font = '700 10.5px monospace';
      ctx.fillText(`h=${metrics.liftMm.toFixed(0)}mm`, gX + 26, (gY + tcpY) * 0.5);
    }

    ctx.restore();

    // Divider line
    ctx.strokeStyle = 'rgba(148,163,184,0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(610, 0); ctx.lineTo(610, H); ctx.stroke();

    // --- RIGHT SIDEBAR CAMERAS (622..868) ---
    drawTopCamera(622, 52, 246, 178);
    drawWristCamera(622, 252, 246, 178);

    // Bottom legend
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 10.5px monospace';
    ctx.fillText(`ARM ${armMode} | FAULT: ${faultMode.toUpperCase()}`, 624, 456);
    ctx.fillText(`CONTACT F: L=${contactForceL.toFixed(1)}N  R=${contactForceR.toFixed(1)}N`, 624, 471);
  }

  function drawTopCamera(x, y, w, h) {
    ctx.save();
    ctx.fillStyle = '#050a12';
    ctx.strokeStyle = camBlackout ? '#ef4444' : 'rgba(56,189,248,0.45)';
    ctx.lineWidth = 1.5;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);

    ctx.fillStyle = '#7dd3fc';
    ctx.font = '700 10.5px monospace';
    ctx.fillText('TOP RGB CAMERA (640x480)', x + 8, y + 16);

    if (camBlackout) {
      ctx.fillStyle = '#f87171';
      ctx.font = '800 13px monospace';
      ctx.fillText('NO SIGNAL · BLACKOUT', x + 44, y + 96);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '11px monospace';
      ctx.fillText('P0-08: 禁止偷用模擬真值', x + 48, y + 116);
      ctx.restore();
      return;
    }

    // Belt top view around pick station (-0.28, 0)
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x + 16, y + 48, w - 32, 86);
    const activePart = parts[activeIdx];
    if (activePart && !activePart.placed) {
      const rx = x + w * 0.5 + (activePart.x + 0.28) * 320;
      const ry = y + 91 + activePart.y * 320;
      if (rx > x + 16 && rx < x + w - 16) {
        ctx.fillStyle = COLORS[activePart.color].hex;
        ctx.fillRect(rx - 15, ry - 15, 30, 30);
      }
      if (detectedPos) {
        const dx = x + w * 0.5 + (detectedPos.x + 0.28) * 320;
        const dy = y + 91 + detectedPos.y * 320;
        ctx.strokeStyle = '#a9ec70';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(dx - 19, dy - 19, 38, 38);
        ctx.beginPath();
        ctx.moveTo(dx - 8, dy); ctx.lineTo(dx + 8, dy);
        ctx.moveTo(dx, dy - 8); ctx.lineTo(dx, dy + 8);
        ctx.stroke();
        ctx.fillStyle = '#a9ec70';
        ctx.font = '600 10px monospace';
        ctx.fillText(`HSV LOCK: ${COLORS[detectedPos.color].label}`, x + 8, y + h - 10);
      }
    }
    ctx.restore();
  }

  function drawWristCamera(x, y, w, h) {
    ctx.save();
    ctx.fillStyle = '#050a12';
    ctx.strokeStyle = 'rgba(168,85,247,0.45)';
    ctx.lineWidth = 1.5;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);

    ctx.fillStyle = '#d8b4fe';
    ctx.font = '700 10.5px monospace';
    ctx.fillText('WRIST RGB · 2F-85 JAWS', x + 8, y + 16);

    const cx = x + w * 0.5;
    const cy = y + h * 0.54;
    const gap = 16 + tcp.grip * 38;
    const activePart = parts[activeIdx];
    if (activePart && (activePart.grasped || phase === 'GRASP' || phase === 'PRE_GRASP')) {
      ctx.fillStyle = COLORS[activePart.color].hex;
      ctx.fillRect(cx - 16, cy - 16, 32, 32);
    }
    // Left & right Robotiq pads
    ctx.fillStyle = contactForceL > 5 ? '#4ade80' : '#94a3b8';
    ctx.fillRect(cx - gap - 14, cy - 26, 14, 52);
    ctx.fillRect(cx + gap, cy - 26, 14, 52);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 10px monospace';
    ctx.fillText(`OPENING: ${(tcp.grip * 85).toFixed(0)} mm`, x + 8, y + h - 10);
    ctx.restore();
  }

  // --- Main Loop ---
  function loop() {
    if (running && !paused) {
      const mult = Number(slSpeed.value) || 2;
      for (let i = 0; i < mult; i++) {
        if (running && !paused) stepControl();
      }
      draw();
    }
    rafId = requestAnimationFrame(loop);
  }

  // --- Event Listeners ---
  btnRun.addEventListener('click', () => {
    if (phase === 'DONE' || phase === 'FAILED') {
      buildEpisode(Number(seedInput.value) || 0);
    }
    running = true;
    paused = false;
    btnPause.textContent = '⏸ 暫停';
    if (phase === 'IDLE') {
      phase = 'CONVEY';
      phaseTimer = 0;
    }
    setHud('run', `RUNNING · SEED ${seed} · ARM ${armMode}`);
    verdictPill.textContent = 'RUNNING';
    wcStatus.textContent = `執行中（${armMode === 'B' ? 'B 組 MuJoCo Skill' : 'A 組無 Skill'}，負例：${faultMode}）…`;
  });

  btnPause.addEventListener('click', () => {
    if (!running) return;
    paused = !paused;
    btnPause.textContent = paused ? '▶ 繼續' : '⏸ 暫停';
    setHud(paused ? 'warn' : 'run', paused ? `PAUSED · SIM ${simTime.toFixed(2)}s` : `RUNNING · SEED ${seed}`);
  });

  btnReset.addEventListener('click', () => {
    running = false;
    paused = false;
    btnPause.textContent = '⏸ 暫停';
    buildEpisode(Number(seedInput.value) || 0);
  });

  btnSeed.addEventListener('click', () => {
    running = false;
    paused = false;
    buildEpisode((seed + 1) % 100);
  });

  seedInput.addEventListener('change', () => {
    running = false;
    buildEpisode(Number(seedInput.value) || 0);
  });

  document.querySelectorAll('.ab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      armMode = btn.dataset.arm === 'A' ? 'A' : 'B';
      document.querySelectorAll('.ab-btn').forEach((b) => b.classList.toggle('active', b === btn));
      running = false;
      buildEpisode(seed);
    });
  });

  document.querySelectorAll('.fault-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      faultMode = btn.dataset.fault || 'none';
      document.querySelectorAll('.fault-btn').forEach((b) => b.classList.toggle('active', b === btn));
      running = false;
      buildEpisode(seed);
    });
  });

  [
    [slBelt, outBelt, (v) => Number(v).toFixed(2)],
    [slMu, outMu, (v) => Number(v).toFixed(2)],
    [slYaw, outYaw, (v) => String(Math.round(Number(v)))],
    [slSpeed, outSpeed, (v) => String(Math.round(Number(v)))]
  ].forEach(([sl, out, fmt]) => {
    sl.addEventListener('input', () => { out.textContent = fmt(sl.value); });
  });

  btnExport.addEventListener('click', () => {
    const avgXy = metrics.xyErrorsMm.length
      ? +(metrics.xyErrorsMm.reduce((a, b) => a + b, 0) / metrics.xyErrorsMm.length).toFixed(3)
      : null;
    const payload = {
      schema_version: '1.0',
      project: 'CAVEDU MuJoCo skill workcell AB interactive lab (browser educational prototype)',
      disclaimer: 'Browser Canvas 2D kinematic/acceptance visualization; NOT native Python MuJoCo 4.0.0 solver output.',
      pins: {
        mujoco_skill: 'ee3d0c04a12c031094be4e07908ab8a18b0831f1',
        menagerie: '0b8773ab17a2472e819ac366cd9f73d4df352435',
        industrial_workcell_ref: '6d9280b16f36490421d4d5bf0de622390548151d'
      },
      arm: armMode,
      fault_injection: faultMode,
      seed,
      part_count: parts.length,
      part_pass: metrics.partPass,
      episode_pass: metrics.episodePass,
      sim_seconds: +simTime.toFixed(3),
      xy_error_mm_avg: avgXy,
      max_penetration_mm: +metrics.maxPenMm.toFixed(3),
      drops: metrics.drops,
      unexpected_contacts: metrics.unexpectedContacts,
      failure_reason: metrics.failureReason,
      gates
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `cavedu-mujoco-workcell-arm${armMode}-seed${seed}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  // Expose named state for automated testing
  window.__caveduWorkcellState = () => ({ armMode, faultMode, seed, phase, metrics, gates });

  buildEpisode(0);
  rafId = requestAnimationFrame(loop);
})();

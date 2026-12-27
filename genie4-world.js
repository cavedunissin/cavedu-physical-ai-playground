(() => {
  const $ = (id) => document.getElementById(id);
  const canvas = $('genie-canvas');
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  const KEY_MAP = {
    KeyW: 'key_w',
    KeyA: 'key_a',
    KeyS: 'key_s',
    KeyD: 'key_d',
    ArrowUp: 'arrow_up',
    ArrowDown: 'arrow_down',
    ArrowLeft: 'arrow_left',
    ArrowRight: 'arrow_right',
    KeyE: 'key_e',
    Space: 'space'
  };

  const PRESETS = {
    classroom: {
      name: 'CAVEDU 機器人創客教室',
      skyTop: '#162840',
      skyBot: '#294866',
      floorA: '#1e293b',
      floorB: '#263449',
      accent: '#38bdf8',
      prompt: 'First-person walk inside a sunlit CAVEDU robotics classroom with workbenches and robot arms. Audio: footsteps on linoleum tile, subtle servo hum.'
    },
    warehouse: {
      name: '智慧倉儲物流走道',
      skyTop: '#1c1917',
      skyBot: '#3f362c',
      floorA: '#27272a',
      floorB: '#323236',
      accent: '#f59e0b',
      prompt: 'First-person walk down a smart warehouse aisle lined with pallet racks and AMR floor markers. Audio: footsteps on polished concrete.'
    },
    cyber: {
      name: '夜間賽博實驗走廊',
      skyTop: '#0f0722',
      skyBot: '#2b124c',
      floorA: '#111827',
      floorB: '#1a2338',
      accent: '#a855f7',
      prompt: 'First-person walk through a neon-lit robotics test corridor at night. Audio: footsteps on metallic grating, gentle rain on glass roof.'
    }
  };

  let currentPreset = 'classroom';
  let customPhotoImg = null;
  let refBase64Jpeg = '';
  let refByteKB = 0;

  const world = {
    x: 0,
    z: 0,
    yaw: 0,
    bob: 0,
    snow: false,
    warmLight: false,
    cones: [
      { x: -1.4, z: 4.5, color: '#38bdf8', label: 'SO-101 Bench' },
      { x: 1.6, z: 6.2, color: '#a9ec70', label: 'Jetson Rack' },
      { x: -0.6, z: 8.8, color: '#facc15', label: 'Duckietown Mat' }
    ],
    sessionSec: 0,
    foleyOn: true,
    stepAccum: 0
  };

  const heldKeys = new Set();
  let rtcPc = null;
  let rtcDc = null;
  let audioCtx = null;

  function playFootstep() {
    if (!world.foleyOn) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const bufSize = Math.floor(audioCtx.sampleRate * 0.045);
      const buf = audioCtx.createBuffer(1, bufSize, audioCtx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.28));
      }
      const src = audioCtx.createBufferSource();
      src.buffer = buf;
      const filter = audioCtx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 320 + Math.random() * 90;
      const gain = audioCtx.createGain();
      gain.gain.value = 0.09;
      src.connect(filter).connect(gain).connect(audioCtx.destination);
      src.start();
    } catch {}
  }

  function logWire(obj) {
    const el = $('wire-log');
    if (!el) return;
    const clone = JSON.parse(JSON.stringify(obj));
    if (clone.reference_image?.data) {
      clone.reference_image.data = `<base64 16:9 JPEG · ${refByteKB.toFixed(1)} KB raw (<42KB SCTP safe)>`;
    }
    el.textContent = JSON.stringify(clone, null, 2);
  }

  // Compress current 16:9 backdrop or uploaded photo strictly below 42 KB raw bytes (<56 KB base64)
  function compressReferenceImage(sourceEl) {
    const off = document.createElement('canvas');
    off.width = 640;
    off.height = 360;
    const octx = off.getContext('2d');
    octx.drawImage(sourceEl, 0, 0, 640, 360);
    let q = 0.72;
    let b64 = '';
    while (q >= 0.25) {
      const url = off.toDataURL('image/jpeg', q);
      b64 = url.split(',')[1] || '';
      const rawBytes = Math.floor(b64.length * 0.75);
      if (rawBytes <= 41500) {
        refByteKB = rawBytes / 1024;
        break;
      }
      q -= 0.12;
    }
    refBase64Jpeg = b64;
    $('ref-size-tag').textContent = `REF JPEG: ${refByteKB.toFixed(1)} KB (<42KB OK)`;
  }

  function emitWorldSetup() {
    renderWorldFrame(0);
    compressReferenceImage(canvas);
    const ev = {
      event_type: 'world_setup',
      world_prompt: { text: ($('world-prompt').value || '').trim() },
      reference_image: {
        mime_type: 'image/jpeg',
        data: refBase64Jpeg
      }
    };
    logWire(ev);
    if (rtcDc && rtcDc.readyState === 'open') {
      rtcDc.send(JSON.stringify(ev));
    }
    world.sessionSec = 0;
    $('genie-status').textContent = '✓ 已發送 world_setup（含頂層 reference_image < 42KB），請按 WASD 探索世界！';
  }

  function sendKeyAction(action, input) {
    const ev = { event_type: 'user_action', action, input };
    logWire(ev);
    if (rtcDc && rtcDc.readyState === 'open') {
      rtcDc.send(JSON.stringify(ev));
    }
    $('tele-keys').textContent = heldKeys.size ? Array.from(heldKeys).join(', ') : 'none';
    document.querySelectorAll('.kbtn').forEach((btn) => {
      const mapped = KEY_MAP[btn.dataset.code];
      btn.classList.toggle('held', heldKeys.has(mapped));
    });
  }

  function pressCode(code) {
    const input = KEY_MAP[code];
    if (!input || heldKeys.has(input)) return;
    heldKeys.add(input);
    sendKeyAction('key_down', input);
  }

  function releaseCode(code) {
    const input = KEY_MAP[code];
    if (!input || !heldKeys.delete(input)) return;
    sendKeyAction('key_up', input);
  }

  function releaseAllKeys() {
    for (const input of Array.from(heldKeys)) {
      heldKeys.delete(input);
      sendKeyAction('key_up', input);
    }
  }

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
    if (KEY_MAP[e.code]) {
      e.preventDefault();
      pressCode(e.code);
    }
  });
  window.addEventListener('keyup', (e) => {
    if (KEY_MAP[e.code]) {
      e.preventDefault();
      releaseCode(e.code);
    }
  });
  window.addEventListener('blur', releaseAllKeys);

  document.querySelectorAll('.kbtn').forEach((btn) => {
    const code = btn.dataset.code;
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); pressCode(code); });
    btn.addEventListener('pointerup', () => releaseCode(code));
    btn.addEventListener('pointerleave', () => releaseCode(code));
  });

  function applySteering(text) {
    const s = (text || '').trim();
    if (!s) return;
    const ev = {
      event_type: 'input',
      content: [{ type: 'text', text: s }]
    };
    logWire(ev);
    if (rtcDc && rtcDc.readyState === 'open') {
      rtcDc.send(JSON.stringify(ev));
    }
    if (/snow|雪/i.test(s)) world.snow = !world.snow;
    if (/cone|三角錐|障礙/i.test(s)) {
      world.cones.push({
        x: world.x + Math.sin(world.yaw) * 3.2,
        z: world.z + Math.cos(world.yaw) * 3.2,
        color: '#f97316',
        label: 'Safety Cone'
      });
    }
    if (/warm|sunset|夕陽|暖|黃/i.test(s)) world.warmLight = !world.warmLight;
    $('genie-status').textContent = `✨ 已發送中途引導 (input)：${s}`;
  }

  $('btn-steer').onclick = () => {
    applySteering($('steer-input').value);
    $('steer-input').value = '';
  };
  $('steer-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') $('btn-steer').click();
  });
  document.querySelectorAll('.steer-chip').forEach((b) => {
    b.addEventListener('click', () => applySteering(b.dataset.steer));
  });

  document.querySelectorAll('.scene-preset').forEach((b) => {
    b.addEventListener('click', () => {
      currentPreset = b.dataset.scene;
      customPhotoImg = null;
      world.x = 0;
      world.z = 0;
      world.yaw = 0;
      $('world-prompt').value = PRESETS[currentPreset].prompt;
      emitWorldSetup();
    });
  });

  $('photo-upload').onchange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const img = new Image();
    img.onload = () => {
      customPhotoImg = img;
      world.x = 0;
      world.z = 0;
      world.yaw = 0;
      emitWorldSetup();
    };
    img.src = URL.createObjectURL(file);
  };

  $('btn-world-setup').onclick = emitWorldSetup;
  $('btn-foley').onclick = () => {
    world.foleyOn = !world.foleyOn;
    $('btn-foley').textContent = world.foleyOn ? '🔊 腳步音效: 開' : '🔇 腳步音效: 關';
  };

  // --- Optional Real Genie 4 Paid Tier WebRTC Connection ---
  $('btn-genie-connect').onclick = async () => {
    const rawKey = ($('genie-token').value || '').trim();
    let intId = ($('genie-int-id').value || '').trim();
    if (!rawKey) {
      $('genie-status').textContent = '請先貼上後端簽發之 auth_tokens/... 或 Paid Tier API Key';
      return;
    }
    $('genie-status').textContent = '正在連線 models/genie-4 (v1beta WebRTC)…';
    try {
      let authVal = rawKey;
      if (!rawKey.startsWith('auth_tokens/') && !intId) {
        const cr = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': rawKey },
          body: JSON.stringify({ model: 'models/genie-4' })
        });
        if (!cr.ok) throw new Error(`Create Genie 4 Interaction HTTP ${cr.status} (需 Paid Tier)`);
        const cd = await cr.json();
        intId = cd.id;
        $('genie-int-id').value = intId;

        const tr = await fetch(`https://generativelanguage.googleapis.com/v1beta/interactions/${encodeURIComponent(intId)}/auth_tokens`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': rawKey },
          body: JSON.stringify({})
        });
        if (tr.ok) {
          const td = await tr.json();
          if (td.auth_token) authVal = td.auth_token;
        }
      }

      rtcPc = new RTCPeerConnection();
      rtcPc.addTransceiver('video', { direction: 'recvonly' });
      rtcPc.addTransceiver('audio', { direction: 'recvonly' });
      const vid = $('genie-video');
      rtcPc.ontrack = (ev) => {
        if (vid && ev.streams[0]) {
          vid.srcObject = ev.streams[0];
          vid.classList.add('active');
        }
      };
      rtcDc = rtcPc.createDataChannel('events');
      rtcDc.onopen = () => emitWorldSetup();
      rtcDc.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.event_type === 'interaction.completed') {
            $('genie-status').textContent = 'Genie 4 互動會話已結束 (interaction.completed)';
          }
        } catch {}
      };

      const offer = await rtcPc.createOffer();
      await rtcPc.setLocalDescription(offer);
      const sdpHeaders = { 'Content-Type': 'application/json' };
      if (authVal.startsWith('auth_tokens/')) sdpHeaders['Authorization'] = `Token ${authVal}`;
      else sdpHeaders['x-goog-api-key'] = authVal;

      const sr = await fetch(`https://generativelanguage.googleapis.com/v1beta/interactions/${encodeURIComponent(intId)}:webrtc`, {
        method: 'POST',
        headers: sdpHeaders,
        body: JSON.stringify({ offer_sdp: offer.sdp })
      });
      if (!sr.ok) throw new Error(`Genie 4 WebRTC SDP HTTP ${sr.status}`);
      const { answer_sdp } = await sr.json();
      await rtcPc.setRemoteDescription({ type: 'answer', sdp: answer_sdp });

      $('genie-conn-pill').textContent = 'LIVE GENIE 4';
      $('genie-mode-pill').textContent = '🟢 GENIE 4 WEBRTC · 720P 24FPS';
    } catch (err) {
      $('genie-status').textContent = `Genie 4 雲端連線未啟用（${err.message}），維持本機 2.5D 互動世界探索`;
    }
  };

  $('btn-genie-complete').onclick = () => {
    releaseAllKeys();
    if (rtcDc && rtcDc.readyState === 'open') {
      try {
        const ev = { event_type: 'interaction.complete' };
        rtcDc.send(JSON.stringify(ev));
        logWire(ev);
      } catch {}
    }
    if (rtcPc) {
      try { rtcPc.close(); } catch {}
      rtcPc = null;
      rtcDc = null;
    }
    $('genie-video').classList.remove('active');
    $('genie-conn-pill').textContent = 'ZERO-KEY';
    $('genie-mode-pill').textContent = '🟣 LOCAL 2.5D WORLD SIM · 24 FPS';
    $('genie-status').textContent = '✓ 已送出 interaction.complete 終止伺服器會話與計費';
  };

  // --- Local 24 FPS First-Person 2.5D World Renderer ---
  const snowflakes = Array.from({ length: 75 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: 1.5 + Math.random() * 2.5, s: 28 + Math.random() * 42 }));

  function renderWorldFrame(dt) {
    const p = PRESETS[currentPreset];
    const horizon = H * 0.48 + Math.sin(world.bob) * 4.5;

    // Sky / Photo backdrop with first-person parallax yaw + zoom depth!
    if (customPhotoImg) {
      ctx.save();
      const zoom = 1.15 + Math.min(0.35, Math.max(-0.1, world.z * 0.025));
      const panX = -world.yaw * 220 - world.x * 28;
      const dw = W * zoom;
      const dh = H * zoom;
      ctx.drawImage(customPhotoImg, (W - dw) * 0.5 + panX, (H - dh) * 0.5 + Math.sin(world.bob) * 5, dw, dh);
      ctx.fillStyle = 'rgba(7, 11, 18, 0.24)';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    } else {
      const sky = ctx.createLinearGradient(0, 0, 0, horizon);
      sky.addColorStop(0, world.warmLight ? '#451a03' : p.skyTop);
      sky.addColorStop(1, world.warmLight ? '#9a3412' : p.skyBot);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, horizon);

      const flr = ctx.createLinearGradient(0, horizon, 0, H);
      flr.addColorStop(0, p.floorA);
      flr.addColorStop(1, p.floorB);
      ctx.fillStyle = flr;
      ctx.fillRect(0, horizon, W, H - horizon);
    }

    // Perspective 3D ground grid lines
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, horizon, W, H - horizon);
    ctx.clip();
    ctx.strokeStyle = customPhotoImg ? 'rgba(56,189,248,0.28)' : 'rgba(148,184,209,0.2)';
    ctx.lineWidth = 1.2;

    const fov = 420;
    for (let gz = 1; gz <= 18; gz++) {
      const relZ = gz - (world.z % 1);
      if (relZ <= 0.25) continue;
      const sy = horizon + (1.35 * fov) / relZ;
      if (sy > H) continue;
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.lineTo(W, sy);
      ctx.stroke();
    }
    for (let gx = -10; gx <= 10; gx++) {
      const wx = gx - (world.x % 1);
      const xNear = W * 0.5 + ((wx - Math.tan(world.yaw) * 0.4) * fov) / 0.4;
      const xFar = W * 0.5 + ((wx - Math.tan(world.yaw) * 18) * fov) / 18;
      ctx.beginPath();
      ctx.moveTo(xFar, horizon);
      ctx.lineTo(xNear, H);
      ctx.stroke();
    }
    ctx.restore();

    // Render 3D landmarks / cones sorted back-to-front
    const cosY = Math.cos(-world.yaw);
    const sinY = Math.sin(-world.yaw);
    const projected = [];
    for (const c of world.cones) {
      const dx = c.x - world.x;
      const dz = c.z - world.z;
      const rx = dx * cosY - dz * sinY;
      const rz = dx * sinY + dz * cosY;
      if (rz > 0.45 && rz < 24) {
        projected.push({ ...c, rx, rz });
      }
    }
    projected.sort((a, b) => b.rz - a.rz);

    for (const item of projected) {
      const scale = fov / item.rz;
      const sx = W * 0.5 + item.rx * scale;
      const sy = horizon + 1.35 * scale;
      const bw = Math.max(12, 0.75 * scale);
      const bh = Math.max(16, 0.95 * scale);

      ctx.save();
      ctx.fillStyle = item.color;
      if (item.label === 'Safety Cone') {
        ctx.beginPath();
        ctx.moveTo(sx, sy - bh);
        ctx.lineTo(sx - bw * 0.55, sy);
        ctx.lineTo(sx + bw * 0.55, sy);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.roundRect(sx - bw * 0.5, sy - bh, bw, bh, 6);
        ctx.fill();
      }
      ctx.fillStyle = '#f8fafc';
      ctx.font = `${Math.max(10, Math.min(14, Math.round(scale * 0.12)))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(item.label, sx, sy - bh - 6);
      ctx.restore();
    }

    if (world.warmLight) {
      ctx.fillStyle = 'rgba(251, 146, 60, 0.16)';
      ctx.fillRect(0, 0, W, H);
    }

    if (world.snow) {
      ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
      for (const f of snowflakes) {
        f.y = (f.y + f.s * dt) % H;
        f.x = (f.x + Math.sin(f.y * 0.03) * 0.7 + W) % W;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 24 FPS Genie 4 cadence loop
  let lastFrame = performance.now();
  const FRAME_INTERVAL = 1000 / 24;

  function tick(now) {
    requestAnimationFrame(tick);
    const elapsed = now - lastFrame;
    if (elapsed < FRAME_INTERVAL) return;
    const dt = Math.min(0.1, elapsed / 1000);
    lastFrame = now - (elapsed % FRAME_INTERVAL);

    world.sessionSec = Math.min(120, world.sessionSec + dt);
    $('genie-timer-pill').textContent = `⏱ SESSION: ${world.sessionSec.toFixed(1)} / 120.0s`;

    let moving = false;
    const moveSpd = 2.6 * dt;
    const turnSpd = 1.45 * dt;
    if (heldKeys.has('key_a') || heldKeys.has('arrow_left')) world.yaw -= turnSpd;
    if (heldKeys.has('key_d') || heldKeys.has('arrow_right')) world.yaw += turnSpd;
    if (heldKeys.has('key_w') || heldKeys.has('arrow_up')) {
      world.x += Math.sin(world.yaw) * moveSpd;
      world.z += Math.cos(world.yaw) * moveSpd;
      moving = true;
    }
    if (heldKeys.has('key_s') || heldKeys.has('arrow_down')) {
      world.x -= Math.sin(world.yaw) * moveSpd;
      world.z -= Math.cos(world.yaw) * moveSpd;
      moving = true;
    }

    if (moving) {
      world.bob += dt * 9.5;
      world.stepAccum += dt;
      if (world.stepAccum >= 0.42) {
        world.stepAccum = 0;
        playFootstep();
      }
    }

    $('tele-pos').textContent = `(${world.x.toFixed(1)}, ${world.z.toFixed(1)})`;
    $('tele-yaw').textContent = `${Math.round((world.yaw * 180) / Math.PI)}°`;

    renderWorldFrame(dt);
  }

  emitWorldSetup();
  requestAnimationFrame(tick);
})();

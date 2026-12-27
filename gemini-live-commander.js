(() => {
  const $ = (id) => document.getElementById(id);
  const canvas = $('live-canvas');
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  const ZONES = {
    A: { x: 610, y: 145, r: 58, label: 'Zone A (藍色托盤)', color: '#38bdf8' },
    B: { x: 610, y: 315, r: 58, label: 'Zone B (綠色安全區)', color: '#a9ec70' }
  };

  function initialItems() {
    return [
      { id: 'red_cube', name: '紅方塊', x: 255, y: 140, color: '#ef4444', r: 18 },
      { id: 'strawberry', name: '草莓', x: 315, y: 245, color: '#fb7185', r: 16 },
      { id: 'blue_cube', name: '藍方塊', x: 240, y: 335, color: '#60a5fa', r: 18 }
    ];
  }

  let items = initialItems();
  const arm = {
    baseX: 110,
    baseY: 230,
    eeX: 195,
    eeY: 230,
    targetX: 195,
    targetY: 230,
    holding: null,
    phase: 'IDLE', // IDLE | TO_PICK | TO_ZONE | PATROL | E_STOP
    destZone: null,
    pickItem: null,
    bargeFlash: 0,
    voiceWave: 0
  };

  let captions = [
    { role: 'FOLA · LIVE', cls: 'cap-model', text: '指揮官你好！請下達搬運指令，或在動作途中按下「插話急停 (mode: immediate)」測試即時中斷。' }
  ];

  let micActive = false;
  let recognition = null;
  let camStream = null;
  let videoSendTimer = null;
  let rtcPc = null;
  let rtcDc = null;
  let activeInteractionId = null;
  let activeToken = null;
  let audioCtx = null;

  function playTone(freq, dur = 0.09, type = 'sine') {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = type;
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.07, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      o.connect(g).connect(audioCtx.destination);
      o.start();
      o.stop(audioCtx.currentTime + dur + 0.01);
    } catch {}
  }

  function speakLocal(text) {
    arm.voiceWave = 1.2;
    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'zh-TW';
        u.rate = 1.08;
        u.onend = () => { arm.voiceWave = 0; };
        window.speechSynthesis.speak(u);
      }
    } catch {}
  }

  function pushCaption(role, cls, text) {
    captions.push({ role, cls, text });
    if (captions.length > 3) captions.shift();
    const box = $('captions-box');
    if (!box) return;
    box.innerHTML = captions.map((c) =>
      `<div class="cap-row"><span class="cap-role ${c.cls}">${c.role}</span><span>${c.text.replace(/[<>&]/g, (m) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[m]))}</span></div>`
    ).join('');
  }

  function setWireEvent(evName) {
    $('tele-event').textContent = evName;
    $('wire-pill').textContent = `WIRE: ${evName}`;
  }

  function triggerBargeIn(reasonText = '停！立刻急停！') {
    const t0 = performance.now();
    try {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      const ra = $('remote-audio');
      if (ra && !ra.paused) ra.pause();
    } catch {}

    if (rtcDc && rtcDc.readyState === 'open') {
      rtcDc.send(JSON.stringify({
        event_type: 'input',
        content: [{ type: 'text', text: reasonText }],
        mode: 'immediate'
      }));
    }

    arm.phase = 'E_STOP';
    arm.targetX = arm.eeX;
    arm.targetY = arm.eeY;
    arm.bargeFlash = 1.0;
    arm.voiceWave = 0;
    playTone(260, 0.16, 'sawtooth');

    const dtMs = Math.max(1, Math.round(performance.now() - t0));
    $('tele-barge').textContent = `${dtMs} ms`;
    $('tele-arm').textContent = 'E-STOP LOCKED';
    $('live-dot').className = 'live-dot barge';
    $('live-hud').textContent = 'OUTPUT.INTERRUPTED · BARGE-IN E-STOP';
    $('live-status').textContent = '⚡ 已送出 mode="immediate" 插話中斷並清空音訊緩衝，手臂原地鎖定！';
    setWireEvent('output.interrupted');
    pushCaption('USER · IMMEDIATE', 'cap-barge', reasonText);
    pushCaption('SYSTEM · GUARD', 'cap-barge', '收到 output.interrupted：已中斷模型語音與軌跡，手臂安全急停。');
  }

  function executeRobotTool(itemKey, zoneKey, rawText) {
    const item = items.find((it) => it.id === itemKey) || items[0];
    const zone = ZONES[zoneKey] ? zoneKey : 'A';
    arm.pickItem = item;
    arm.destZone = zone;
    arm.phase = 'TO_PICK';
    arm.targetX = item.x;
    arm.targetY = item.y;
    $('live-dot').className = 'live-dot on';
    $('tele-arm').textContent = `PICK -> ${zone}`;
    $('live-hud').textContent = `EXECUTING · move_robot(${item.id}, ${zone})`;
    setWireEvent('function_call:move_robot');
    const reply = `收到，正在夾取${item.name}並前往 ${zone} 區，途中可隨時插話急停。`;
    pushCaption('FOLA · LIVE', 'cap-model', reply);
    speakLocal(reply);
    $('live-status').textContent = `執行中：${rawText || `${item.name} → ${zone} 區`}`;
  }

  function handleNaturalCommand(text) {
    const s = (text || '').trim();
    if (!s) return;
    if (/停|急停|stop|halt|wait|等一下/i.test(s)) {
      triggerBargeIn(s);
      return;
    }

    pushCaption('USER · VOICE/TEXT', 'cap-user', s);
    setWireEvent('input (mode="queue")');

    if (rtcDc && rtcDc.readyState === 'open') {
      rtcDc.send(JSON.stringify({
        event_type: 'input',
        content: [{ type: 'text', text: s }],
        mode: 'queue'
      }));
    }

    if (/盤點|視覺|看|回報|巡視/i.test(s)) {
      arm.phase = 'PATROL';
      $('tele-arm').textContent = 'VISION SCAN';
      const summary = `工作台目前有：${items.map((i) => `${i.name}(${Math.round(i.x)},${Math.round(i.y)})`).join('、')}。`;
      pushCaption('FOLA · LIVE', 'cap-model', summary);
      speakLocal(summary);
      setWireEvent('output.transcript.stop');
      return;
    }

    let itemKey = 'red_cube';
    if (/草莓|berry/i.test(s)) itemKey = 'strawberry';
    else if (/藍|blue/i.test(s)) itemKey = 'blue_cube';
    else if (/紅|red/i.test(s)) itemKey = 'red_cube';

    const zoneKey = /B\s*區|zone\s*b|綠/i.test(s) ? 'B' : 'A';
    playTone(660, 0.07);
    executeRobotTool(itemKey, zoneKey, s);
  }

  // --- Optional Live Interactions API (v1beta WebRTC) ---
  async function connectLiveWebRTC() {
    const rawKey = ($('ephemeral-token').value || '').trim();
    const model = $('live-model').value || 'gemini-live-1';
    let intId = ($('interaction-id').value || '').trim();
    if (!rawKey) {
      $('live-status').textContent = '請先貼上 auth_tokens/... 短效權杖或測試用 Gemini API Key';
      return;
    }

    $('live-status').textContent = `正在建立 ${model} (v1beta) WebRTC Live Interaction…`;
    try {
      let authHeaderVal = rawKey;
      if (!rawKey.startsWith('auth_tokens/') && !intId) {
        const createResp = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': rawKey },
          body: JSON.stringify({
            model,
            store: false,
            system_instruction: 'You command a tabletop SO-101 robot arm in Traditional Chinese. Call move_robot(item, zone) or emergency_stop(). Keep replies under 25 words.',
            tools: [
              {
                type: 'function',
                name: 'move_robot',
                description: 'Pick an item (red_cube, strawberry, blue_cube) and place it into zone A or B.',
                parameters: {
                  type: 'object',
                  properties: {
                    item: { type: 'string' },
                    zone: { type: 'string' }
                  },
                  required: ['item', 'zone']
                }
              },
              {
                type: 'function',
                name: 'emergency_stop',
                description: 'Immediately stop the robot arm.',
                parameters: { type: 'object', properties: {} }
              }
            ],
            generation_config: {
              thinking_level: 'low',
              speech_config: [{ voice: 'Fola', language: 'zh-TW' }]
            }
          })
        });
        if (!createResp.ok) throw new Error(`Create Interaction HTTP ${createResp.status}`);
        const created = await createResp.json();
        intId = created.id;
        $('interaction-id').value = intId;

        const tokResp = await fetch(`https://generativelanguage.googleapis.com/v1beta/interactions/${encodeURIComponent(intId)}/auth_tokens`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': rawKey },
          body: JSON.stringify({})
        });
        if (tokResp.ok) {
          const tokData = await tokResp.json();
          if (tokData.auth_token) authHeaderVal = tokData.auth_token;
        }
      }

      activeInteractionId = intId;
      activeToken = authHeaderVal;

      rtcPc = new RTCPeerConnection();
      const remoteAudio = $('remote-audio');
      rtcPc.ontrack = (ev) => {
        if (remoteAudio && ev.streams[0]) remoteAudio.srcObject = ev.streams[0];
      };

      const userAudio = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
      userAudio.getTracks().forEach((t) => rtcPc.addTrack(t, userAudio));

      rtcDc = rtcPc.createDataChannel('events');
      rtcDc.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.event_type) setWireEvent(msg.event_type);
          if (msg.event_type === 'output.interrupted') {
            triggerBargeIn('Voice VAD Barge-in');
          } else if (msg.event_type === 'output.transcript.stop' && msg.text) {
            pushCaption(msg.source === 'user' ? 'USER · LIVE' : 'FOLA · LIVE', msg.source === 'user' ? 'cap-user' : 'cap-model', msg.text);
          } else if (msg.event_type === 'function_call') {
            if (msg.name === 'emergency_stop') triggerBargeIn('Tool: emergency_stop()');
            if (msg.name === 'move_robot') {
              const args = msg.arguments || {};
              executeRobotTool(args.item || 'red_cube', args.zone || 'A', `Live Tool: ${args.item} -> ${args.zone}`);
            }
            rtcDc.send(JSON.stringify({
              event_type: 'function_result',
              call_id: msg.call_id,
              name: msg.name,
              is_error: false,
              result: { status: 'ok' }
            }));
          }
        } catch {}
      };

      const offer = await rtcPc.createOffer();
      await rtcPc.setLocalDescription(offer);

      const sdpHeaders = { 'Content-Type': 'application/json' };
      if (authHeaderVal.startsWith('auth_tokens/')) sdpHeaders['Authorization'] = `Token ${authHeaderVal}`;
      else sdpHeaders['x-goog-api-key'] = authHeaderVal;

      const sdpResp = await fetch(`https://generativelanguage.googleapis.com/v1beta/interactions/${encodeURIComponent(intId)}:webrtc`, {
        method: 'POST',
        headers: sdpHeaders,
        body: JSON.stringify({ offer_sdp: offer.sdp })
      });
      if (!sdpResp.ok) throw new Error(`WebRTC SDP HTTP ${sdpResp.status}`);
      const { answer_sdp } = await sdpResp.json();
      await rtcPc.setRemoteDescription({ type: 'answer', sdp: answer_sdp });

      $('session-pill').textContent = `LIVE · ${model}`;
      $('live-status').textContent = `✓ 已連上 ${model} WebRTC Live Interaction (${intId.slice(0, 12)}…)`;
      setWireEvent('interaction.connected');
    } catch (err) {
      $('live-status').textContent = `Live WebRTC 連線失敗（${err.message}），維持本機免金鑰互動模式`;
    }
  }

  function disconnectLiveWebRTC() {
    if (rtcDc && rtcDc.readyState === 'open') {
      try { rtcDc.send(JSON.stringify({ event_type: 'interaction.complete' })); } catch {}
    }
    if (rtcPc) {
      try { rtcPc.close(); } catch {}
      rtcPc = null;
      rtcDc = null;
    }
    $('session-pill').textContent = 'LOCAL DEMO';
    setWireEvent('interaction.completed');
    $('live-status').textContent = '已送出 interaction.complete 結束 Live 會話並停止計費';
  }

  // --- Microphone (Web Speech API for Zero-Key Mode) & Webcam (1 FPS <42KB JPEG) ---
  $('btn-mic').onclick = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      $('live-status').textContent = '此瀏覽器不支援內建 SpeechRecognition，請改用右側按鈕、文字輸入或連線 WebRTC Live API';
      return;
    }
    if (micActive && recognition) {
      micActive = false;
      recognition.stop();
      $('btn-mic').textContent = '🎙️ 開啟麥克風語音';
      return;
    }
    recognition = new SR();
    recognition.lang = 'zh-TW';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = (ev) => {
      const last = ev.results[ev.results.length - 1];
      const txt = last[0].transcript.trim();
      if (/停|急停|stop/i.test(txt)) {
        triggerBargeIn(txt);
        return;
      }
      if (last.isFinal) handleNaturalCommand(txt);
    };
    recognition.onend = () => {
      if (micActive) {
        try { recognition.start(); } catch {}
      }
    };
    micActive = true;
    recognition.start();
    $('btn-mic').textContent = '🎙️ 麥克風聆聽中（說「停」即急停）';
    $('live-status').textContent = '麥克風已啟動：請直接說「把紅方塊搬到 A 區」，動作中說「停」測試插話急停！';
  };

  $('btn-cam').onclick = async () => {
    const pip = $('pip-box');
    const vid = $('webcam-video');
    if (camStream) {
      // Stop video tracks completely (never just track.enabled=false per Gemini Live Duplex rules!)
      camStream.getTracks().forEach((t) => t.stop());
      camStream = null;
      if (videoSendTimer) { clearInterval(videoSendTimer); videoSendTimer = null; }
      vid.srcObject = null;
      pip.classList.remove('active');
      $('btn-cam').textContent = '📷 開啟 Webcam 視覺';
      return;
    }
    try {
      camStream = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 180, frameRate: 5 } });
      vid.srcObject = camStream;
      pip.classList.add('active');
      $('btn-cam').textContent = '📷 關閉 Webcam（徹底釋放軌道）';
      const snapCvs = document.createElement('canvas');
      snapCvs.width = 320;
      snapCvs.height = 180;
      const snapCtx = snapCvs.getContext('2d');
      videoSendTimer = setInterval(() => {
        if (!camStream) return;
        snapCtx.drawImage(vid, 0, 0, 320, 180);
        const jpegUrl = snapCvs.toDataURL('image/jpeg', 0.55); // strictly < 42 KB raw for 64 KB SCTP DataChannel
        const b64 = jpegUrl.split(',')[1] || '';
        const kb = ((b64.length * 0.75) / 1024).toFixed(1);
        $('wire-pill').textContent = `WIRE: input.video.append · 1 FPS (${kb} KB < 48KB)`;
        if (rtcDc && rtcDc.readyState === 'open') {
          rtcDc.send(JSON.stringify({ event_type: 'input.video.append', data: b64, mime_type: 'image/jpeg' }));
        }
      }, 1000);
    } catch (e) {
      $('live-status').textContent = '無法開啟攝影機：' + e.message;
    }
  };

  $('btn-send').onclick = () => {
    handleNaturalCommand($('cmd-input').value);
    $('cmd-input').value = '';
  };
  $('cmd-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') $('btn-send').click();
  });
  $('btn-barge').onclick = () => triggerBargeIn('🛑 停！立刻急停！(mode="immediate")');
  $('btn-reset').onclick = () => {
    items = initialItems();
    arm.holding = null;
    arm.phase = 'IDLE';
    arm.eeX = 195;
    arm.eeY = 230;
    arm.targetX = 195;
    arm.targetY = 230;
    $('live-dot').className = 'live-dot on';
    $('tele-arm').textContent = 'IDLE';
    $('live-hud').textContent = 'READY · WORKCELL RESET';
    setWireEvent('idle');
    $('live-status').textContent = '工作台已重置回初始位置';
  };
  document.querySelectorAll('.qcmd').forEach((b) => {
    b.addEventListener('click', () => handleNaturalCommand(b.dataset.cmd));
  });
  $('btn-connect-live').onclick = connectLiveWebRTC;
  $('btn-disconnect-live').onclick = disconnectLiveWebRTC;

  // --- 2D Workcell Physics & Render Loop ---
  let lastT = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;

    if (arm.bargeFlash > 0) arm.bargeFlash = Math.max(0, arm.bargeFlash - dt * 1.8);
    if (arm.voiceWave > 0) arm.voiceWave = Math.max(0, arm.voiceWave - dt * 0.45);

    if (arm.phase === 'PATROL') {
      arm.targetX = 320 + Math.cos(now * 0.002) * 110;
      arm.targetY = 230 + Math.sin(now * 0.002) * 95;
    }

    if (arm.phase !== 'E_STOP') {
      const dx = arm.targetX - arm.eeX;
      const dy = arm.targetY - arm.eeY;
      const d = Math.hypot(dx, dy);
      const speed = 155; // deliberately paced so user has ~2.5s to test Barge-in!
      if (d > 3) {
        arm.eeX += (dx / d) * Math.min(d, speed * dt);
        arm.eeY += (dy / d) * Math.min(d, speed * dt);
      } else if (arm.phase === 'TO_PICK' && arm.pickItem) {
        arm.holding = arm.pickItem;
        const z = ZONES[arm.destZone || 'A'];
        arm.targetX = z.x + (Math.random() - 0.5) * 24;
        arm.targetY = z.y + (Math.random() - 0.5) * 24;
        arm.phase = 'TO_ZONE';
        playTone(784, 0.07);
      } else if (arm.phase === 'TO_ZONE') {
        arm.holding = null;
        arm.phase = 'IDLE';
        $('tele-arm').textContent = 'DONE';
        $('live-hud').textContent = 'COMPLETED · AWAITING VOICE';
        setWireEvent('interaction.status_update (idle)');
        playTone(988, 0.09);
      }
    }

    if (arm.holding) {
      arm.holding.x = arm.eeX;
      arm.holding.y = arm.eeY;
    }

    // Draw background grid
    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(148,184,209,0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y <= H; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

    if (arm.bargeFlash > 0) {
      ctx.fillStyle = `rgba(239, 68, 68, ${arm.bargeFlash * 0.22})`;
      ctx.fillRect(0, 0, W, H);
    }

    // Draw Zones
    Object.entries(ZONES).forEach(([k, z]) => {
      ctx.save();
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.r, 0, Math.PI * 2);
      ctx.fillStyle = k === 'A' ? 'rgba(56,189,248,0.12)' : 'rgba(169,236,112,0.12)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = z.color;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = z.color;
      ctx.font = 'bold 12px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(z.label, z.x, z.y + z.r + 18);
      ctx.restore();
    });

    // Draw items
    items.forEach((it) => {
      ctx.save();
      ctx.fillStyle = it.color;
      ctx.beginPath();
      if (it.id === 'strawberry') ctx.arc(it.x, it.y, it.r, 0, Math.PI * 2);
      else ctx.roundRect(it.x - it.r, it.y - it.r, it.r * 2, it.r * 2, 5);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.font = '12px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(it.name, it.x, it.y - it.r - 7);
      ctx.restore();
    });

    // Draw 2-link SO-101 top-down articulated arm
    const midX = (arm.baseX + arm.eeX) * 0.5 - (arm.eeY - arm.baseY) * 0.18;
    const midY = (arm.baseY + arm.eeY) * 0.5 + (arm.eeX - arm.baseX) * 0.18;

    ctx.lineCap = 'round';
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 14;
    ctx.beginPath(); ctx.moveTo(arm.baseX, arm.baseY); ctx.lineTo(midX, midY); ctx.stroke();
    ctx.strokeStyle = arm.phase === 'E_STOP' ? '#ef4444' : '#facc15';
    ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(midX, midY); ctx.lineTo(arm.eeX, arm.eeY); ctx.stroke();

    // Base & joints
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(arm.baseX, arm.baseY, 22, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath(); ctx.arc(midX, midY, 8, 0, Math.PI * 2); ctx.fill();

    // Gripper end-effector
    ctx.strokeStyle = arm.phase === 'E_STOP' ? '#f87171' : '#a9ec70';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(arm.eeX, arm.eeY, arm.holding ? 14 : 19, 0, Math.PI * 2);
    ctx.stroke();

    // Audio waveform visualizer at bottom-left
    ctx.save();
    ctx.fillStyle = 'rgba(15,23,42,0.78)';
    ctx.beginPath();
    ctx.roundRect(14, H - 54, 210, 40, 10);
    ctx.fill();
    ctx.fillStyle = '#94a3b8';
    ctx.font = '10.5px "JetBrains Mono", monospace';
    ctx.fillText('FOLA 24kHz', 24, H - 30);
    for (let i = 0; i < 16; i++) {
      const amp = arm.voiceWave > 0 ? (4 + Math.abs(Math.sin(now * 0.018 + i * 0.7)) * 14) : 3;
      ctx.fillStyle = arm.phase === 'E_STOP' ? '#f87171' : '#a9ec70';
      ctx.fillRect(102 + i * 7, H - 34 - amp * 0.5, 4, amp);
    }
    ctx.restore();

    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();

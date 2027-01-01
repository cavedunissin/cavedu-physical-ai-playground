(() => {
  const qs = new URLSearchParams(location.search);
  if (qs.get('embed') === '1') return;

  const techScript = document.querySelector('script[src*="tech-info.js"]');
  let id = techScript?.dataset?.lab || 'home';
  if (id === 'dynamic') id = qs.get('id') || 'arm';
  if (id === 'thermal-mode') id = qs.get('mode') || 'thermal';

  const EGGS = {
    gemini_live: { label: '🎤 Fola 饒舌指揮官模式', sound: 'chime', effect: 'neon', quote: 'Fola 切換 Beatbox 語氣：Yo 指揮官，紅方塊已就位，隨時喊停 Barge-in！' },
    genie4_world: { label: '🌌 全面啟動摺疊教室', sound: 'laser', effect: 'snow', quote: 'Genie 4 收到中途引導：教室走廊開始下起像素雪花啦！' },
    mujoco_workcell: { label: '🕵️ 嚴格驗收官模式', sound: 'laser', effect: 'neon', quote: '獨立 Evaluator 上線：禁止瞬移工件、禁止偷看真值，穿透超過 2 mm 直接退貨！' },
    microduck_sim2real: { label: '🧊 冰上小鴨滑步模式', sound: 'quack', effect: 'snow', quote: '摩擦係數驟降！看看 baseline 策略怎麼在冰上劈腿，快換 robust 策略救場 🦆' },
    heuristic_learning: { label: '🧪 嚴謹論文審稿人模式', sound: 'chime', effect: 'neon', quote: 'Reviewer #2：B 組全部都是 3 ticks，請補上 C 組固定 3 ticks 消融實驗再來談自適應！' },
    jetbot_race: { label: '🦆 黃色小鴨極速漂移', sound: 'quack', effect: 'confetti', quote: 'JetBot 切換 60 FPS 狂飆模式：鴨鴨賽車手準備過彎超車！' },
    sensor_fusion: { label: '🦇 蝙蝠超音波模式', sound: 'laser', effect: 'neon', quote: '攝影機全黑也沒關係！LiDAR + IMU 蝙蝠雷達接管全場！' },
    groot_dual: { label: '⚡ 反射神經覺醒', sound: 'laser', effect: 'neon', quote: 'System 1 速度拉滿：System 2 還在想中午吃什麼，手已經閃完障礙了！' },
    robotics_timeline: { label: '🧱 1999 RCX 懷舊嗶聲', sound: 'chime', effect: 'confetti', quote: '還記得 1999 年紅外線傳輸頭對著 LEGO RCX 上傳 NQC 程式的感動嗎？' },
    gripper_prompt: { label: '🍎 蘋果夾取大成功', sound: 'quack', effect: 'confetti', quote: '夾爪加長 2 公分、指尖防滑、夾力拉滿——蘋果表示：這次真的夾起來了！🍎🦾' },
    so101: { label: '💥 機械手臂大爆炸', sound: 'boom', effect: 'boom', quote: '砰！SO-101 炸成卡通煙火（無害版），3 秒後自動復原 🦾' },
    microduck: { label: '🦆 一鍵讓鴨子跌倒', sound: 'fall', effect: 'fall', quote: '呱！MicroDuck 跌倒了……沒事，牠自己爬起來了 🦆' },
    quadruped: { label: '🦾 鋼鐵人 HUD 模式', sound: 'power', effect: 'ironman', quote: 'J.A.R.V.I.S. 上線：Go2 方舟反應爐全功率，目標鎖定！' },
    xlerobot: { label: '🕶️ 居家摸魚派對模式', sound: 'boing', effect: 'confetti', quote: 'XLeRobot 戴上墨鏡：今天不擦桌子，直接開冰箱慶祝！' },
    gemini: { label: '🤪 中二病翻譯模式', sound: 'laser', effect: 'neon', quote: '「這不是橘色方塊，這是封印著強大重力的遠古聖物！」' },
    parallel_rl: { label: '👑 黃金作弊鴨模式', sound: 'quack', effect: 'confetti', quote: '256 隻小鴨同時發現：只要原地抽搐就能刷到 +999 分！' },
    beat_party: { label: '🪩 霓虹失控迪斯可', sound: 'chime', effect: 'neon', quote: 'BPM 突破天際！全體機器人進入週末狂熱狀態！' },
    mug_haptics: { label: '☕ 咖啡拉花彩蛋盃', sound: 'chime', effect: 'confetti', quote: '小心別摔破！這杯模擬拿鐵裡有滿滿的彈簧阻尼泡沫！' },
    perception_grasp: { label: '🔍 萬物皆可框模式', sound: 'laser', effect: 'neon', quote: 'NanoOWL 回報：發現 99% 可能是草莓，也有 1% 是外星聖物！' },
    live_vlm: { label: '👀 老闆來了偵測器', sound: 'boing', effect: 'confetti', quote: 'Live VLM 警告：偵測到背後有人影，自動幫你切換回工作畫面！' },
    vss_agent: { label: '🎬 精彩重播剪輯師', sound: 'chime', effect: 'confetti', quote: 'VSS 已幫你把所有翻車畫面剪成 10 秒精華短片！' },
    jetson_edge_loop: { label: '🐢 撥接上網延遲體驗', sound: 'boing', effect: 'neon', quote: '把延遲拉到 160ms：體會機械臂在太空打太極的感覺！' },
    world_models: { label: '🔮 平行宇宙開掛眼鏡', sound: 'laser', effect: 'neon', quote: 'V-JEPA 2 表示：第 3 條時間線裡方塊自己飛進去了！' },
    simready_pipeline: { label: '🧱 零重力漂浮資產檢查', sound: 'boing', effect: 'confetti', quote: 'DROP & SETTLE 警告：有人忘記開重力，馬克杯飄走啦！' },
    softgrasp: { label: '🍓 超Q彈果凍草莓', sound: 'boing', effect: 'confetti', quote: '草莓硬度調成 Q 彈軟糖模式，夾太大力會彈飛喔！' },
    tactile: { label: '🖐️ 觸覺搔癢模式', sound: 'boing', effect: 'confetti', quote: 'GelSight 回報：物體表示好癢，請輕拿輕放！' },
    dexhand: { label: '🤘 搖滾手勢彩蛋', sound: 'laser', effect: 'neon', quote: '16 自由度全部比出 🤘 搖滾手勢（心意已送達）！' },
    bimanual: { label: '💥 雙臂一起大爆炸', sound: 'boom', effect: 'boom', quote: '砰砰！左右手猜拳猜到爆炸（卡通版），馬上復原 🥢' },
    umi: { label: '🎥 Vlog 網美手持模式', sound: 'chime', effect: 'confetti', quote: 'Diffusion Policy 已學會用最優雅的角度自拍夾爪！' },
    humanoid_arena: { label: '🕺 人形機器人熱身操', sound: 'chime', effect: 'confetti', quote: 'G1 × Apollo × H1 聯合宣布：工程師也要記得起來伸展！' },
    industrial_arms: { label: '💥 工業手臂大爆炸', sound: 'boom', effect: 'boom', quote: '轟！產線卡通大爆炸，老闆表示這是模擬的所以沒關係 🦾' },
    air: { label: '🌈 極光彩虹風場', sound: 'chime', effect: 'neon', quote: '這不是層流，這是極光在風洞裡跳舞！' },
    thermal: { label: '🔥 過熱泡麵模式', sound: 'boing', effect: 'snow', quote: '警告：伺服器太燙了，可以順便泡一碗來一客！' },
    hvac: { label: '❄️ 凍僵企鵝冷氣房', sound: 'chime', effect: 'snow', quote: '冷氣開太強啦！室內飄雪中（冷氣費由老闆支付）❄️' },
    wind: { label: '🌬️ 超級颱風風洞', sound: 'laser', effect: 'snow', quote: '雷諾數爆表！卡門渦街正在幫圓柱吹吹風！' },
    thermal3d: { label: '🧊 WebGPU 賽博霓虹方塊', sound: 'laser', effect: 'neon', quote: 'GPU 核心表示：算這麼漂亮的三維熱傳好溫暖呀！' },
    photo: { label: '📸 靈魂畫師虛擬風洞', sound: 'chime', effect: 'confetti', quote: '不管是馬克杯還是貓咪照片，通通丟進風洞測風阻！' },
    engineering: { label: '🧑‍🔬 神秘咒語 solver 模式', sound: 'laser', effect: 'neon', quote: '殘差不收斂？試著對螢幕誠心喊三次 simpleFoam！' },
    arm: { label: '🤖 機器手臂伸懶腰', sound: 'boing', effect: 'confetti', quote: '連桿說：我今天就是不想碰到那個目標點 😜' },
    drive: { label: '🏎️ 拓海排水溝過彎', sound: 'laser', effect: 'neon', quote: 'PID 增益調滿！自動駕駛正在表演極限飄移！' },
    human: { label: '🤸 雜技平衡挑戰', sound: 'boing', effect: 'confetti', quote: '重心投影警告：再往前傾 1 度就要表演前滾翻囉！' },
    drone: { label: '🐝 蜜蜂採蜜定高模式', sound: 'boing', effect: 'confetti', quote: 'PD 控制器嗡嗡叫：起風了，快抓住我的高度誤差！' },
    gap: { label: '🌀 平行宇宙重力誤差', sound: 'laser', effect: 'neon', quote: '模擬器裡都很完美，直到你把電池裝上真機的那一刻…' },
    slam: { label: '🗺️ 路痴機器人探險', sound: 'boing', effect: 'confetti', quote: '佔據網格已繪製 80%，但機器人依然不知道自己在找什麼。' },
    learn: { label: '🎰 拉霸機 Q-learning', sound: 'chime', effect: 'confetti', quote: 'Exploration = 1.0！今天全憑直覺亂走就對了！' },
    data: { label: '📦 找不到貓咪的標註框', sound: 'chime', effect: 'confetti', quote: 'Domain Randomization 啟動：連地板都換成賽博龐克色！' },
    fleet: { label: '🚗 台北忠孝東路塞車模擬', sound: 'boing', effect: 'confetti', quote: '8 台機器人決定在十字路口互相禮讓到天荒地老…' },
    factory: { label: '🏭 週一症候群產線', sound: 'boing', effect: 'confetti', quote: '工作站 2 號宣布喝咖啡休息 5 分鐘，請改派其他線！' },
    vla: { label: '🗣️ 聽不懂人話 VLA', sound: 'laser', effect: 'neon', quote: '使用者說「拿蘋果」，VLA 決定先原地思考人生 3 秒。' },
    incontext: { label: '🧙 魔法少樣本記憶', sound: 'chime', effect: 'neon', quote: 'Skild S1 看一眼就會：比期末考前抱佛腳還強！' },
    leisaac: { label: '🧪 凌晨三點訓練夜', sound: 'chime', effect: 'snow', quote: 'Isaac Lab 跑 4096 個環境，電腦風扇正在起飛中 🛫' },
    hand: { label: '🪄 隔空施法控制術', sound: 'chime', effect: 'confetti', quote: 'MediaPipe 偵測到你的雙手：去吧，機械臂，使出抓抓功！' },
    quadrotor: { label: '🛸 外星飛碟穿環秀', sound: 'laser', effect: 'neon', quote: '這不是四軸無人機，這是剛從 51 區飛出來的飛碟！' },
    lab01: { label: '🧱 積木拆遷大隊', sound: 'boing', effect: 'confetti', quote: 'Rapier3D 物理引擎：沒有什麼是一次暴力碰撞解決不了的！' },
    world: { label: '🗺️ 迷宮設計師之怒', sound: 'boing', effect: 'confetti', quote: '把整個世界塞滿障礙物，考驗 A* 演算法的極限！' },
    asset: { label: '🪶 超輕量羽毛鐵塊', sound: 'boing', effect: 'confetti', quote: '把鐵塊質量設成 0.01 kg，看它被輕輕一碰就飛上天！' }
  };

  const EXTRA = {
    microduck: { label: '✨ 聖衣著裝', sound: 'cloth', effect: 'cloth', quote: '燃燒吧小宇宙！黃金聖衣零件飛來著裝——鴨子聖鬥士參上 ✨' },
    so101: { label: '🦾 鋼鐵人裝甲模式', sound: 'power', effect: 'ironman', quote: 'J.A.R.V.I.S.：SO-101 紅金裝甲著裝完成，方舟反應爐亮起！' },
    bimanual: { label: '🦾 鋼鐵人 HUD 模式', sound: 'power', effect: 'ironman', quote: '雙臂 HUD 鎖定完成，反應爐出力 100%！' },
    industrial_arms: { label: '🦾 鋼鐵人 HUD 模式', sound: 'power', effect: 'ironman', quote: '產線裝甲模式啟動，J.A.R.V.I.S. 接管監控！' }
  };
  const egg = EGGS[id] || { label: '🎁 神秘無用彩蛋', sound: 'chime', effect: 'confetti', quote: '恭喜觸發無用趣味彩蛋！實驗心情 +100 ✨' };
  let active = false;
  let audioCtx = null;
  let particleInterval = null;

  function playFunSound(type) {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const t = audioCtx.currentTime;

      if (type === 'quack') {
        for (let k = 0; k < 2; k++) {
          const t0 = t + k * 0.14;
          const osc = audioCtx.createOscillator();
          const g = audioCtx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(340, t0);
          osc.frequency.exponentialRampToValueAtTime(190, t0 + 0.1);
          g.gain.setValueAtTime(0.14, t0);
          g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.11);
          osc.connect(g).connect(audioCtx.destination);
          osc.start(t0);
          osc.stop(t0 + 0.12);
        }
      } else if (type === 'laser') {
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(880, t);
        osc.frequency.exponentialRampToValueAtTime(160, t + 0.22);
        g.gain.setValueAtTime(0.15, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
        osc.connect(g).connect(audioCtx.destination);
        osc.start(t);
        osc.stop(t + 0.25);
      } else if (type === 'boing') {
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(180, t);
        osc.frequency.exponentialRampToValueAtTime(520, t + 0.18);
        g.gain.setValueAtTime(0.18, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        osc.connect(g).connect(audioCtx.destination);
        osc.start(t);
        osc.stop(t + 0.24);
      } else if (type === 'boom') {
        const osc = audioCtx.createOscillator(); const g = audioCtx.createGain();
        osc.type = 'sine'; osc.frequency.setValueAtTime(160, t);
        osc.frequency.exponentialRampToValueAtTime(38, t + 0.45);
        g.gain.setValueAtTime(0.32, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
        osc.connect(g).connect(audioCtx.destination); osc.start(t); osc.stop(t + 0.52);
      } else if (type === 'fall') {
        const osc = audioCtx.createOscillator(); const g = audioCtx.createGain();
        osc.type = 'triangle'; osc.frequency.setValueAtTime(620, t);
        osc.frequency.exponentialRampToValueAtTime(140, t + 0.42);
        g.gain.setValueAtTime(0.16, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.46);
        osc.connect(g).connect(audioCtx.destination); osc.start(t); osc.stop(t + 0.48);
        setTimeout(() => playFunSound('quack'), 650);
      } else if (type === 'cloth') {
        [392, 523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, i) => {
          const t0 = t + i * 0.11; const osc = audioCtx.createOscillator(); const g = audioCtx.createGain();
          osc.type = 'triangle'; osc.frequency.setValueAtTime(freq, t0);
          g.gain.setValueAtTime(0.14, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.34);
          osc.connect(g).connect(audioCtx.destination); osc.start(t0); osc.stop(t0 + 0.36);
        });
      } else if (type === 'power') {
        const osc = audioCtx.createOscillator(); const g = audioCtx.createGain();
        osc.type = 'sawtooth'; osc.frequency.setValueAtTime(90, t);
        osc.frequency.exponentialRampToValueAtTime(720, t + 0.55);
        g.gain.setValueAtTime(0.05, t); g.gain.linearRampToValueAtTime(0.16, t + 0.4);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
        osc.connect(g).connect(audioCtx.destination); osc.start(t); osc.stop(t + 0.72);
      } else {
        // 3-note chime
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
          const t0 = t + i * 0.08;
          const osc = audioCtx.createOscillator();
          const g = audioCtx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, t0);
          g.gain.setValueAtTime(0.12, t0);
          g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.25);
          osc.connect(g).connect(audioCtx.destination);
          osc.start(t0);
          osc.stop(t0 + 0.26);
        });
      }
    } catch {}
  }

  const st = document.createElement('style');
  st.textContent =
    '.fun-egg-fab{white-space:nowrap;flex:none;display:inline-flex;align-items:center;gap:6px;padding:5px 11px;border-radius:999px;background:rgba(15,23,42,.92);border:1px solid rgba(250,204,21,.55);color:#fef08a;font-size:12px;font-weight:700;cursor:pointer;transition:transform .15s,background .15s,border-color .15s}' +
    '.fun-egg-fab:hover{transform:translateY(-1px);border-color:#fde047}' +
    '.fun-egg-fab.active{background:linear-gradient(135deg,#b45309,#facc15);color:#1c1917;color:#fff;border-color:#fef08a}' +
    '.fun-egg-toast{position:fixed;right:18px;bottom:24px;z-index:9999;max-width:300px;padding:10px 14px;border-radius:12px;background:rgba(15,23,42,.95);border:1px solid rgba(56,189,248,.45);color:#f8fafc;font-size:12.5px;line-height:1.45;box-shadow:0 10px 28px rgba(0,0,0,.5);opacity:0;transform:translateY(8px);pointer-events:none;transition:opacity .2s,transform .2s}' +
    '.fun-egg-toast.show{opacity:1;transform:translateY(0)}' +
    '.fun-particle{position:fixed;top:-24px;z-index:9998;pointer-events:none;font-size:18px;animation:fun-fall 3.2s linear forwards}' +
    '@keyframes fun-fall{to{transform:translateY(105vh) rotate(360deg);opacity:.2}}' +
    'body.fun-neon-filter canvas{filter:hue-rotate(155deg) saturate(1.45) contrast(1.08)}' +
    '.fun-fall{animation:fun-fall-over 1.9s ease-in-out}' +
    '@keyframes fun-fall-over{0%{transform:rotate(0)}18%{transform:rotate(-7deg) translateY(4px)}32%{transform:rotate(72deg) translateY(26px)}55%{transform:rotate(78deg) translateY(30px)}72%{transform:rotate(-6deg) translateY(0)}86%{transform:rotate(3deg)}100%{transform:rotate(0)}}' +
    '.fun-boom-shake{animation:fun-boom-shake .7s ease-in-out}' +
    '@keyframes fun-boom-shake{0%,100%{transform:translate(0)}15%{transform:translate(-9px,5px) rotate(-1.2deg)}30%{transform:translate(8px,-6px) rotate(1.2deg)}45%{transform:translate(-7px,-4px)}60%{transform:translate(6px,5px)}78%{transform:translate(-3px,2px)}}' +
    '.fun-boom-flash{position:fixed;inset:0;z-index:9997;pointer-events:none;background:radial-gradient(circle at 50% 45%,rgba(254,240,138,.95),rgba(249,115,22,.55) 42%,transparent 72%);animation:fun-flash .65s ease-out forwards}' +
    '@keyframes fun-flash{from{opacity:1}to{opacity:0}}' +
    '.fun-boom-emoji{position:fixed;left:50%;top:42%;z-index:9999;pointer-events:none;font-size:96px;transform:translate(-50%,-50%);animation:fun-pop .9s ease-out forwards}' +
    '@keyframes fun-pop{0%{transform:translate(-50%,-50%) scale(.3);opacity:0}35%{opacity:1}100%{transform:translate(-50%,-58%) scale(1.5) rotate(10deg);opacity:0}}' +
    '.fun-cloth-piece{position:fixed;z-index:9999;pointer-events:none;font-size:34px;filter:drop-shadow(0 0 10px gold);transition:all .85s cubic-bezier(.2,.9,.25,1.2)}' +
    '.fun-cosmos{position:fixed;inset:0;z-index:9996;pointer-events:none;background:radial-gradient(circle at 50% 45%,rgba(250,204,21,.38),rgba(30,27,75,.35) 55%,transparent 78%);animation:fun-flash 1.6s ease-out forwards}' +
    '.fun-hud{position:fixed;inset:12px;z-index:9996;pointer-events:none;border:2px solid rgba(56,189,248,.75);border-radius:18px;box-shadow:inset 0 0 60px rgba(56,189,248,.25);color:#7dd3fc;font:700 13px monospace;padding:14px}' +
    '.fun-reactor{position:fixed;left:50%;top:44%;z-index:9999;pointer-events:none;width:74px;height:74px;margin:-37px;border-radius:50%;background:radial-gradient(circle,#fff 0 18%,#bae6fd 32%,#0284c7 58%,transparent 72%);box-shadow:0 0 42px 14px rgba(56,189,248,.8);animation:fun-pop 1.5s ease-out forwards}';
  document.head.append(st);

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'fun-egg-fab';
  btn.textContent = egg.label;
  // Mount inline inside header nav or tech-info panel so it NEVER overlaps panels or links!
  const mountTarget = document.querySelector('header nav') || document.querySelector('header .header-right') || document.querySelector('.tech-info-panel');
  if (mountTarget) {
    mountTarget.prepend(btn);
  } else {
    btn.style.margin = '12px auto';
    btn.style.display = 'flex';
    (document.querySelector('main') || document.body).append(btn);
  }

  const toast = document.createElement('div');
  toast.className = 'fun-egg-toast';
  document.body.append(toast);

  let toastTimer = null;
  function showFunToast(msg) {
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 3600);
  }

  function spawnParticle(mode) {
    const el = document.createElement('span');
    el.className = 'fun-particle';
    const glyphs = mode === 'snow' ? ['❄️', '✨', '⭐', '🪐'] : ['🦆', '🎉', '✨', '⭐', '🪩'];
    el.textContent = glyphs[Math.floor(Math.random() * glyphs.length)];
    el.style.left = Math.random() * 96 + 'vw';
    el.style.animationDuration = (2.2 + Math.random() * 1.8) + 's';
    document.body.append(el);
    setTimeout(() => el.remove(), 4000);
  }

  function runEgg(egg, btnEl) {
    if (egg.effect === 'cloth' || egg.effect === 'ironman') {
      active = !active; btnEl.classList.toggle('active', active);
      playFunSound(egg.sound); showFunToast(active ? egg.quote : '裝甲解除，恢復嚴肅科學家模式 🔬');
      if (typeof window.__CAVEDU_FUN_HOOK__ === 'function') { try { window.__CAVEDU_FUN_HOOK__(active); } catch {} }
      if (active && egg.effect === 'cloth') {
        const glow = document.createElement('div'); glow.className = 'fun-cosmos'; document.body.append(glow);
        setTimeout(() => glow.remove(), 1700);
        ['🪖','🛡️','⚜️','✨','👑','🥾','🧤','⭐'].forEach((glyph, i) => {
          const el = document.createElement('span'); el.className = 'fun-cloth-piece'; el.textContent = glyph;
          const ang = i / 8 * Math.PI * 2;
          el.style.left = (50 + Math.cos(ang) * 46) + 'vw'; el.style.top = (45 + Math.sin(ang) * 42) + 'vh';
          document.body.append(el);
          requestAnimationFrame(() => { el.style.left = (50 + Math.cos(ang) * 7) + 'vw'; el.style.top = (45 + Math.sin(ang) * 8) + 'vh'; el.style.transform = 'scale(1.35) rotate(360deg)'; });
          setTimeout(() => { el.style.opacity = '0'; }, 1050); setTimeout(() => el.remove(), 1500);
        });
      }
      if (active && egg.effect === 'ironman') {
        const hud = document.createElement('div'); hud.className = 'fun-hud';
        hud.textContent = 'J.A.R.V.I.S. // ARC REACTOR 100% // TARGET LOCK';
        const reactor = document.createElement('div'); reactor.className = 'fun-reactor';
        document.body.append(hud, reactor);
        setTimeout(() => { hud.remove(); reactor.remove(); }, 2600);
      }
      return;
    }
    if (egg.effect === 'fall' || egg.effect === 'boom') {
      const stage = document.querySelector('.canvas-shell') || document.querySelector('canvas');
      playFunSound(egg.sound);
      showFunToast(egg.quote);
      if (egg.effect === 'fall' && stage) {
        stage.classList.remove('fun-fall'); void stage.offsetWidth; stage.classList.add('fun-fall');
        setTimeout(() => stage.classList.remove('fun-fall'), 2000);
        for (let i = 0; i < 6; i++) setTimeout(() => spawnParticle('confetti'), 500 + i * 90);
      }
      if (egg.effect === 'boom') {
        const flash = document.createElement('div'); flash.className = 'fun-boom-flash'; document.body.append(flash);
        const bang = document.createElement('div'); bang.className = 'fun-boom-emoji'; bang.textContent = '💥'; document.body.append(bang);
        setTimeout(() => { flash.remove(); bang.remove(); }, 950);
        if (stage) { stage.classList.remove('fun-boom-shake'); void stage.offsetWidth; stage.classList.add('fun-boom-shake'); setTimeout(() => stage.classList.remove('fun-boom-shake'), 750); }
        for (let i = 0; i < 10; i++) setTimeout(() => spawnParticle('confetti'), i * 70);
      }
      return;
    }
    active = !active;
    btnEl.classList.toggle('active', active);

    // Trigger 3D scene hook if available
    if (typeof window.__CAVEDU_FUN_HOOK__ === 'function') {
      try { window.__CAVEDU_FUN_HOOK__(active); } catch {}
    }

    if (egg.effect === 'neon') {
      document.body.classList.toggle('fun-neon-filter', active);
    }

    clearInterval(particleInterval);
    if (active) {
      playFunSound(egg.sound);
      showFunToast(egg.quote);
      for (let i = 0; i < 8; i++) setTimeout(() => spawnParticle(egg.effect), i * 110);
      particleInterval = setInterval(() => spawnParticle(egg.effect), 420);
    } else {
      showFunToast('已恢復正常嚴肅科學家模式 🔬');
    }
  }
  btn.addEventListener('click', () => runEgg(egg, btn));
  if (EXTRA[id]) {
    const btn2 = document.createElement('button');
    btn2.type = 'button'; btn2.className = 'fun-egg-fab'; btn2.textContent = EXTRA[id].label;
    btn.after(btn2);
    btn2.addEventListener('click', () => runEgg(EXTRA[id], btn2));
  }
})();

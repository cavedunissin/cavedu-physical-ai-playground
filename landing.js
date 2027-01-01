(() => {
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const VISITED_KEY = 'cavedu_visited_labs_v1';

  function loadVisited() {
    try {
      return new Set(JSON.parse(localStorage.getItem(VISITED_KEY) || '[]'));
    } catch {
      return new Set();
    }
  }

  function markVisited(id) {
    visitedLabs.add(id);
    try {
      localStorage.setItem(VISITED_KEY, JSON.stringify([...visitedLabs]));
    } catch {
      // ignore storage quota errors
    }
  }

  const visitedLabs = loadVisited();

  // Sync dynamic LABS.length across homepage badges and copy
  if (typeof LABS !== 'undefined' && Array.isArray(LABS)) {
    const n = LABS.length;
    const navPill = document.getElementById('nav-lab-count');
    const heroCnt = document.getElementById('hero-lab-count');
    const leadCnt = document.getElementById('hero-lead-count');
    const browseBtn = document.getElementById('hero-browse-btn');
    if (navPill) navPill.textContent = `${n} LABS · IN-BROWSER`;
    if (heroCnt) heroCnt.textContent = String(n);
    if (leadCnt) leadCnt.textContent = String(n);
    if (browseBtn) browseBtn.textContent = `瀏覽全部 ${n} 個實驗 ↓`;

    // Real pageview counter via GoatCounter public counts.
    // Requires "Allow public access to counts" enabled in GoatCounter settings;
    // until then the stat is hidden rather than showing a fake number.
    const gcCount = async (path) => {
      const r = await fetch(`https://cavedu.goatcounter.com/counter/${encodeURIComponent(path)}.json`);
      if (!r.ok) return null;
      const d = await r.json();
      const n = Number(String(d.count || '').replace(/[^0-9]/g, ''));
      return Number.isFinite(n) ? n : null;
    };
    gcCount('/cavedu-physical-ai-playground/').then((val) => {
      const vc = document.getElementById('hero-visit-count');
      if (!vc) return;
      if (val !== null) vc.textContent = val.toLocaleString();
      else { const box = vc.closest('.hero-stat'); if (box) box.style.display = 'none'; }
    }).catch(() => {
      const vc = document.getElementById('hero-visit-count');
      const box = vc && vc.closest('.hero-stat'); if (box) box.style.display = 'none';
    });

  }

  // ---------------------------------------------------------------------------
  // 0. Mobile Navigation Drawer + Scroll Progress + Scroll-Spy + Back to Top
  // ---------------------------------------------------------------------------
  const header = document.getElementById('site-header');
  const navToggle = document.getElementById('nav-toggle');
  const primaryNav = document.getElementById('primary-nav');
  const scrollBar = document.getElementById('scroll-progress');
  const backTopBtn = document.getElementById('back-top');

  function setNavOpen(open) {
    if (!header || !navToggle) return;
    header.classList.toggle('nav-open', open);
    navToggle.setAttribute('aria-expanded', String(open));
  }

  if (navToggle && header) {
    navToggle.addEventListener('click', () => {
      setNavOpen(!header.classList.contains('nav-open'));
    });
    primaryNav?.querySelectorAll('a').forEach(a => {
      a.addEventListener('click', () => setNavOpen(false));
    });
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape' && header.classList.contains('nav-open')) {
        setNavOpen(false);
      }
    });
  }

  const spySections = ['labs', 'tracks']
    .map(id => document.getElementById(id))
    .filter(Boolean);
  const spyLinks = new Map(
    spySections.map(sec => [sec.id, primaryNav?.querySelector(`a[href="#${sec.id}"]`)])
  );

  let scrollTicking = false;
  function onScroll() {
    if (scrollTicking) return;
    scrollTicking = true;
    requestAnimationFrame(() => {
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      if (scrollBar) {
        scrollBar.style.transform = `scaleX(${ratio.toFixed(4)})`;
      }
      if (backTopBtn) {
        backTopBtn.hidden = window.scrollY < 480;
      }
      let currentId = null;
      for (const sec of spySections) {
        if (sec.getBoundingClientRect().top <= 140) currentId = sec.id;
      }
      for (const [id, link] of spyLinks.entries()) {
        link?.classList.toggle('is-current', id === currentId);
      }
      scrollTicking = false;
    });
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  backTopBtn?.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  });

  // ---------------------------------------------------------------------------
  // 1. Interactive Hero Stage (4 live modes, pointer-reactive, visibility-aware)
  // ---------------------------------------------------------------------------
  const heroStage = document.getElementById('hero-stage');
  const heroCanvas = document.getElementById('hero-canvas');
  const heroHud = document.getElementById('hero-hud-text');
  const heroPauseBtn = document.getElementById('hero-pause');
  const heroOpenLab = document.getElementById('hero-open-lab');
  const stageTabs = [...document.querySelectorAll('.stage-tab')];

  const MODE_LINKS = {
    fleet: { href: 'lab.html?id=fleet', label: '開啟群體智慧實驗 ↗' },
    wind: { href: 'thermal.html?mode=wind', label: '開啟虛擬風洞實驗 ↗' },
    arm: { href: 'lab.html?id=arm', label: '開啟機械手臂實驗 ↗' },
    soft: { href: 'soft-grasping.html', label: '開啟柔體夾取實驗 ↗' }
  };

  let heroMode = 'fleet';
  let heroPointer = { x: 0.62, y: 0.45, active: false };
  let heroFrame = 0;
  let heroPaused = prefersReducedMotion;
  let heroVisible = true;
  let heroRafId = 0;

  const swarmAgents = Array.from({ length: 14 }, (_, i) => ({
    x: 80 + (i % 5) * 110,
    y: 70 + Math.floor(i / 5) * 110,
    vx: Math.cos(i * 1.3) * 1.1,
    vy: Math.sin(i * 1.7) * 1.1,
    gx: 100 + ((i * 137) % 440),
    gy: 60 + ((i * 89) % 260),
    trail: []
  }));

  const windParticles = Array.from({ length: 52 }, (_, i) => ({
    x: (i / 52) * 720,
    y: 32 + ((i * 73) % 386),
    speed: 2.2 + (i % 5) * 0.45
  }));

  let armState = { tx: 420, ty: 180, trail: [] };
  let softGrip = 0.35;

  function setupHeroCanvas() {
    if (!heroCanvas) return;
    const rect = heroCanvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(320, Math.round(rect.width));
    const h = Math.max(200, Math.round(rect.height));
    if (heroCanvas.width !== Math.round(w * dpr) || heroCanvas.height !== Math.round(h * dpr)) {
      heroCanvas.width = Math.round(w * dpr);
      heroCanvas.height = Math.round(h * dpr);
    }
  }

  function updateStageLink() {
    if (!heroOpenLab) return;
    const meta = MODE_LINKS[heroMode] || MODE_LINKS.fleet;
    heroOpenLab.href = meta.href;
    heroOpenLab.textContent = meta.label;
  }

  function renderHero(now = performance.now()) {
    if (!heroCanvas) return;
    setupHeroCanvas();
    const ctx = heroCanvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = heroCanvas.width / dpr;
    const H = heroCanvas.height / dpr;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Background + precision grid
    ctx.fillStyle = '#091119';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(148, 184, 209, 0.075)';
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 0; y < H; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    const px = heroPointer.x * W;
    const py = heroPointer.y * H;
    const t = heroFrame * 0.025;
    const stepPhysics = !heroPaused && !prefersReducedMotion;

    if (heroMode === 'fleet') {
      const racks = [
        [W * 0.14, H * 0.17, W * 0.2, H * 0.12],
        [W * 0.44, H * 0.17, W * 0.2, H * 0.12],
        [W * 0.14, H * 0.69, W * 0.2, H * 0.12],
        [W * 0.44, H * 0.69, W * 0.2, H * 0.12]
      ];
      for (const [rx, ry, rw, rh] of racks) {
        ctx.fillStyle = 'rgba(32, 52, 68, 0.85)';
        ctx.strokeStyle = 'rgba(91, 128, 152, 0.42)';
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeRect(rx, ry, rw, rh);
      }

      if (heroPointer.active) {
        ctx.strokeStyle = 'rgba(169, 236, 112, 0.35)';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(px, py, 56, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      for (let i = 0; i < swarmAgents.length; i++) {
        const a = swarmAgents[i];
        const targetX = heroPointer.active ? px + Math.cos(i * 0.9 + t) * 56 : (a.gx / 600) * W;
        const targetY = heroPointer.active ? py + Math.sin(i * 0.9 + t) * 56 : (a.gy / 380) * H;
        const dx = targetX - a.x;
        const dy = targetY - a.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d < 16 && !heroPointer.active) {
          a.gx = 60 + Math.random() * 480;
          a.gy = 50 + Math.random() * 280;
        }
        let ax = (dx / d) * 0.15;
        let ay = (dy / d) * 0.15;
        for (let j = 0; j < swarmAgents.length; j++) {
          if (i === j) continue;
          const b = swarmAgents[j];
          const sx = a.x - b.x;
          const sy = a.y - b.y;
          const sd = Math.hypot(sx, sy);
          if (sd > 0.1 && sd < 44) {
            ax += (sx / sd) * (44 - sd) * 0.016;
            ay += (sy / sd) * (44 - sd) * 0.016;
          }
        }
        if (stepPhysics) {
          a.vx = (a.vx + ax) * 0.92;
          a.vy = (a.vy + ay) * 0.92;
          a.x = Math.max(18, Math.min(W - 18, a.x + a.vx));
          a.y = Math.max(18, Math.min(H - 18, a.y + a.vy));
          a.trail.push([a.x, a.y]);
          if (a.trail.length > 14) a.trail.shift();
        }

        // Motion trail
        if (a.trail.length > 1) {
          ctx.strokeStyle = i % 3 === 0 ? 'rgba(56, 189, 248, 0.3)' : 'rgba(169, 236, 112, 0.25)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          a.trail.forEach(([tx, ty], k) => (k === 0 ? ctx.moveTo(tx, ty) : ctx.lineTo(tx, ty)));
          ctx.stroke();
        }

        ctx.strokeStyle = 'rgba(169, 236, 112, 0.16)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(a.x, a.y, 17, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = i % 3 === 0 ? '#38bdf8' : '#a9ec70';
        ctx.beginPath();
        ctx.arc(a.x, a.y, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      if (heroHud) {
        heroHud.innerHTML = `MODE <b>FLEET_NAV</b> · AGENTS <b>${swarmAgents.length}</b> · ${
          heroPointer.active ? 'CURSOR ATTRACTOR' : '移動游標引導群體'
        }`;
      }
    } else if (heroMode === 'wind') {
      const ox = heroPointer.active ? Math.max(W * 0.2, Math.min(W * 0.68, px)) : W * 0.34;
      const oy = heroPointer.active ? Math.max(H * 0.2, Math.min(H * 0.8, py)) : H * 0.5;
      const R = Math.min(W, H) * 0.11;

      const glow = ctx.createRadialGradient(ox + R * 2.3, oy, 6, ox + R * 2.3, oy, R * 3.8);
      glow.addColorStop(0, 'rgba(56, 189, 248, 0.24)');
      glow.addColorStop(0.55, 'rgba(169, 236, 112, 0.08)');
      glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(ox + R * 2.3, oy, R * 3.8, 0, Math.PI * 2);
      ctx.fill();

      for (let s = -5; s <= 5; s++) {
        const y0 = oy + s * (H * 0.075);
        if (y0 < 14 || y0 > H - 14) continue;
        ctx.strokeStyle = Math.abs(s) <= 1 ? 'rgba(169, 236, 112, 0.78)' : 'rgba(56, 189, 248, 0.42)';
        ctx.lineWidth = Math.abs(s) <= 1 ? 1.8 : 1.15;
        ctx.beginPath();
        for (let x = 10; x <= W - 10; x += 6) {
          const dx = x - ox;
          const dy = y0 - oy;
          const distSq = dx * dx + dy * dy + 120;
          const push = (R * R * 1.45 * dy) / distSq;
          const wake =
            dx > R * 0.6
              ? Math.sin(dx * 0.045 - t * 3.2 + s * 0.7) *
                Math.exp(-Math.abs(dy) / (R * 1.8)) *
                Math.min(1, (dx - R * 0.6) / 90) *
                18
              : 0;
          const yy = y0 + push + wake;
          x === 10 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }

      // Advecting glowing tracer particles
      for (const p of windParticles) {
        if (stepPhysics) {
          p.x += p.speed;
          if (p.x > W - 8) {
            p.x = 8;
            p.y = 20 + Math.random() * (H - 40);
          }
        }
        const dx = p.x - ox;
        const dy = p.y - oy;
        const distSq = dx * dx + dy * dy + 120;
        const push = (R * R * 1.45 * dy) / distSq;
        const wake =
          dx > R * 0.6
            ? Math.sin(dx * 0.045 - t * 3.2) *
              Math.exp(-Math.abs(dy) / (R * 1.8)) *
              Math.min(1, (dx - R * 0.6) / 90) *
              18
            : 0;
        const pyDraw = p.y + push + wake;
        const speedBoost = Math.min(1, Math.abs(push) / 28);
        ctx.fillStyle = speedBoost > 0.45 ? '#a9ec70' : '#7dd3fc';
        ctx.beginPath();
        ctx.arc(p.x, pyDraw, 2.2 + speedBoost * 1.4, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = '#152533';
      ctx.strokeStyle = '#a9ec70';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ox, oy, R, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (heroHud) {
        heroHud.innerHTML = `MODE <b>VIRTUAL_WIND</b> · BODY <b>(${Math.round(ox)}, ${Math.round(
          oy
        )})</b> · 拖曳游標移動障礙物`;
      }
    } else if (heroMode === 'arm') {
      const bx = W * 0.36;
      const by = H * 0.78;
      const l1 = Math.min(W, H) * 0.36;
      const l2 = Math.min(W, H) * 0.32;
      const goalX = heroPointer.active ? px : bx + Math.cos(t * 0.9) * (l1 * 0.85) + 70;
      const goalY = heroPointer.active ? py : by - 110 + Math.sin(t * 1.3) * 65;

      if (stepPhysics) {
        armState.tx += (goalX - armState.tx) * 0.16;
        armState.ty += (goalY - armState.ty) * 0.16;
      } else {
        armState.tx = goalX;
        armState.ty = goalY;
      }

      ctx.strokeStyle = 'rgba(169, 236, 112, 0.15)';
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(bx, by, l1 + l2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      const dx = armState.tx - bx;
      const dy = armState.ty - by;
      const rawD = Math.hypot(dx, dy);
      const D = Math.max(Math.abs(l1 - l2) + 2, Math.min(l1 + l2 - 2, rawD));
      const cosB = Math.max(-1, Math.min(1, (D * D - l1 * l1 - l2 * l2) / (2 * l1 * l2)));
      const b = -Math.acos(cosB);
      const a = Math.atan2(dy, dx) - Math.atan2(l2 * Math.sin(b), l1 + l2 * Math.cos(b));
      const ex = bx + l1 * Math.cos(a);
      const ey = by + l1 * Math.sin(a);
      const fx = ex + l2 * Math.cos(a + b);
      const fy = ey + l2 * Math.sin(a + b);

      if (stepPhysics) {
        armState.trail.push([fx, fy]);
        if (armState.trail.length > 26) armState.trail.shift();
      }
      if (armState.trail.length > 1) {
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.38)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        armState.trail.forEach(([x, y], k) => (k === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
        ctx.stroke();
      }

      // Base pedestal
      ctx.fillStyle = '#1b2d3d';
      ctx.fillRect(bx - 22, by, 44, 14);

      ctx.lineCap = 'round';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      ctx.strokeStyle = '#a9ec70';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(fx, fy);
      ctx.stroke();

      for (const [jx, jy] of [[bx, by], [ex, ey], [fx, fy]]) {
        ctx.fillStyle = '#091119';
        ctx.strokeStyle = '#eef4f8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(jx, jy, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Target reticle
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(goalX, goalY, 12 + Math.sin(t * 4) * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(goalX, goalY, 5, 0, Math.PI * 2);
      ctx.fill();

      if (heroHud) {
        heroHud.innerHTML = `MODE <b>PLANAR_IK</b> · θ1 <b>${((a * 180) / Math.PI).toFixed(
          1
        )}°</b> · θ2 <b>${((b * 180) / Math.PI).toFixed(1)}°</b> · 移動游標指定目標`;
      }
    } else {
      // Soft-Body Strawberry Gripper Preview
      const cx = W * 0.5;
      const cy = H * 0.56;
      const baseR = Math.min(W, H) * 0.22;
      const targetGrip = heroPointer.active
        ? Math.max(0.05, Math.min(0.92, 1 - Math.abs(heroPointer.x - 0.5) * 2.1))
        : 0.38 + Math.sin(t * 1.4) * 0.26;
      if (stepPhysics) {
        softGrip += (targetGrip - softGrip) * 0.14;
      } else {
        softGrip = targetGrip;
      }

      const squeeze = softGrip * 0.36;
      const rx = baseR * (1 - squeeze);
      const ry = baseR * (1 + squeeze * 0.68);
      const stress = Math.min(1, Math.max(0, (softGrip - 0.15) / 0.72));
      const statusText = stress < 0.25 ? '未夾穩' : stress < 0.72 ? '安全夾取區間' : '過壓損傷風險';
      const stressColor =
        stress < 0.25 ? '#38bdf8' : stress < 0.72 ? '#a9ec70' : '#f87171';

      // Gripper gantry + fingers
      const jawGap = rx + 10;
      ctx.fillStyle = '#1b2d3d';
      ctx.strokeStyle = 'rgba(148, 184, 209, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.fillRect(cx - jawGap - 26, cy - ry - 48, (jawGap + 26) * 2, 18);
      ctx.strokeRect(cx - jawGap - 26, cy - ry - 48, (jawGap + 26) * 2, 18);

      // Left & right jaws
      for (const side of [-1, 1]) {
        const jx = side < 0 ? cx - jawGap - 18 : cx + jawGap;
        ctx.fillStyle = '#243a4d';
        ctx.strokeStyle = stressColor;
        ctx.fillRect(jx, cy - ry - 30, 18, ry * 2 + 24);
        ctx.strokeRect(jx, cy - ry - 30, 18, ry * 2 + 24);
      }

      // Deformable strawberry body (PBD node ring)
      const nodes = 24;
      const pts = [];
      for (let i = 0; i < nodes; i++) {
        const ang = (i / nodes) * Math.PI * 2;
        const taper = ang > 0 && ang < Math.PI ? 1 - Math.sin(ang) * 0.22 : 1;
        const nx = cx + Math.cos(ang) * rx * taper;
        const ny = cy + Math.sin(ang) * ry;
        pts.push([nx, ny, Math.abs(Math.cos(ang))]);
      }

      const bodyGrad = ctx.createRadialGradient(cx, cy - ry * 0.2, 8, cx, cy, ry * 1.15);
      bodyGrad.addColorStop(0, stress > 0.72 ? '#fb7185' : '#f43f5e');
      bodyGrad.addColorStop(1, '#881337');
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.closePath();
      ctx.fill();

      // Contact stress heat glow on left/right edges
      for (const side of [-1, 1]) {
        const hg = ctx.createRadialGradient(cx + side * rx, cy, 4, cx + side * rx, cy, rx * 0.75);
        hg.addColorStop(0, stress > 0.72 ? 'rgba(248, 113, 113, 0.75)' : 'rgba(169, 236, 112, 0.55)');
        hg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.arc(cx + side * rx, cy, rx * 0.75, 0, Math.PI * 2);
        ctx.fill();
      }

      // Wireframe PBD spring mesh overlay
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < nodes; i += 2) {
        ctx.moveTo(cx, cy);
        ctx.lineTo(pts[i][0], pts[i][1]);
      }
      ctx.stroke();

      // Calyx (green leaves)
      ctx.fillStyle = '#a9ec70';
      ctx.beginPath();
      ctx.ellipse(cx, cy - ry + 4, rx * 0.42, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      // Force bar
      const forcePct = Math.round(softGrip * 100);
      if (heroHud) {
        heroHud.innerHTML = `MODE <b>SOFT_GRASP</b> · FORCE <b>${forcePct}%</b> · <b style="color:${stressColor}">${statusText}</b>`;
      }
    }

    ctx.restore();
    if (stepPhysics) heroFrame++;


    if (!heroPaused && !prefersReducedMotion && heroVisible && !document.hidden) {
      heroRafId = requestAnimationFrame(renderHero);
    } else {
      heroRafId = 0;
    }
  }

  function kickHeroLoop() {
    if (!heroCanvas) return;
    if (!heroRafId && !heroPaused && !prefersReducedMotion && heroVisible && !document.hidden) {
      heroRafId = requestAnimationFrame(renderHero);
    } else if (heroPaused || prefersReducedMotion) {
      renderHero();
    }
  }

  if (heroCanvas) {
    heroCanvas.addEventListener('pointermove', e => {
      const r = heroCanvas.getBoundingClientRect();
      heroPointer = {
        x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
        y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
        active: true
      };
      if (heroPaused || prefersReducedMotion) renderHero();
    });
    heroCanvas.addEventListener('pointerleave', () => {
      heroPointer.active = false;
    });
    stageTabs.forEach(btn => {
      btn.addEventListener('click', () => {
        heroMode = btn.dataset.mode;
        stageTabs.forEach(b => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-selected', String(active));
        });
        updateStageLink();
        renderHero();
      });
    });
    heroPauseBtn?.addEventListener('click', () => {
      heroPaused = !heroPaused;
      heroPauseBtn.textContent = heroPaused ? '繼續' : '暫停';
      heroPauseBtn.setAttribute('aria-pressed', String(heroPaused));
      kickHeroLoop();
    });
    window.addEventListener('resize', () => {
      setupHeroCanvas();
      renderHero();
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) kickHeroLoop();
    });
    if ('IntersectionObserver' in window && heroStage) {
      const io = new IntersectionObserver(
        entries => {
          heroVisible = entries[0]?.isIntersecting ?? true;
          if (heroVisible) kickHeroLoop();
        },
        { threshold: 0.05 }
      );
      io.observe(heroStage);
    }
    updateStageLink();
    kickHeroLoop();
  }

  // ---------------------------------------------------------------------------
  // 2. Catalog card thumbnail hover animation
  // ---------------------------------------------------------------------------
  let hoverRafId = 0;

  function ensureHoverLoop() {
    if (prefersReducedMotion || hoverRafId) return;
    const hasHover = hoverTargets.size > 0;
    if (!hasHover) return;
    hoverRafId = requestAnimationFrame(animateHovered);
  }

  function animateHovered() {
    hoverRafId = 0;
    if (prefersReducedMotion || document.hidden) return;
    let active = false;
    for (const [cv, state] of hoverTargets.entries()) {
      state.tick += 1.5;
      thumbnail(cv, state.id, state.tick);
      active = true;
    }
    if (active) {
      hoverRafId = requestAnimationFrame(animateHovered);
    }
  }

  function bindSpotlight(el) {
    el.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - r.left}px`);
      el.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
  }

  // Update Learning Pathways counts dynamically from LABS
  document.querySelectorAll('[data-track-count]').forEach(el => {
    const grp = el.getAttribute('data-track-count');
    const n = LABS.filter(l => l.group === grp).length;
    el.textContent = `檢視 ${n} 個實驗 →`;
  });

  // ---------------------------------------------------------------------------
  // 3. Interactive Lab Catalog Explorer (Filter + Search + Tag Filter + Random)
  // ---------------------------------------------------------------------------
  const filterRoot = document.getElementById('filter-pills');
  const cardsRoot = document.getElementById('cards');
  const searchInput = document.getElementById('lab-search');
  const searchClear = document.getElementById('search-clear');
  const searchKbd = document.getElementById('search-kbd');
  const countLabel = document.getElementById('lab-count');
  const randomBtn = document.getElementById('random-lab');

  let activeGroup = 'all';
  let query = '';
  let lastFiltered = LABS;
  const hoverTargets = new Map();

  function syncSearchChrome() {
    const hasText = Boolean(query.trim());
    if (searchClear) searchClear.hidden = !hasText;
    if (searchKbd) searchKbd.hidden = hasText;
  }

  function renderFilters() {
    if (!filterRoot) return;
    filterRoot.innerHTML = '';
    for (const grp of LAB_GROUPS) {
      const count = grp.id === 'all' ? LABS.length : LABS.filter(l => l.group === grp.id).length;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'tab';
      btn.setAttribute('aria-selected', String(grp.id === activeGroup));
      btn.className = 'filter-btn' + (grp.id === activeGroup ? ' is-active' : '');
      btn.innerHTML = `${grp.label} <span class="count">${count}</span>`;
      btn.addEventListener('click', () => {
        activeGroup = grp.id;
        renderFilters();
        renderCards();
      });
      filterRoot.append(btn);
    }
  }

  function renderCards() {
    if (!cardsRoot) return;
    hoverTargets.clear();
    syncSearchChrome();
    const q = query.trim().toLowerCase();
    const filtered = LABS.map((lab, idx) => ({ lab, idx })).filter(({ lab }) => {
      if (activeGroup !== 'all' && lab.group !== activeGroup) return false;
      if (!q) return true;
      const hay = [lab.name, lab.category, lab.desc, ...(lab.tags || [])].join(' ').toLowerCase();
      return hay.includes(q);
    });
    lastFiltered = filtered.map(x => x.lab);

    if (countLabel) {
      const visitedNote = visitedLabs.size ? ` · 已體驗 ${visitedLabs.size} 個` : '';
      countLabel.textContent = `顯示 ${filtered.length} / ${LABS.length} 個互動實驗${visitedNote}`;
    }

    cardsRoot.innerHTML = '';
    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.innerHTML = `
        <span>找不到符合「${query.replace(/[<>&"]/g, '')}」的實驗，請嘗試其他關鍵字或切換分類。</span>
        <button type="button" class="btn secondary" id="reset-filters-btn">重設篩選條件</button>
      `;
      cardsRoot.append(empty);
      empty.querySelector('#reset-filters-btn')?.addEventListener('click', () => {
        activeGroup = 'all';
        query = '';
        if (searchInput) searchInput.value = '';
        renderFilters();
        renderCards();
      });
      return;
    }

    for (const { lab, idx } of filtered) {
      const article = document.createElement('article');
      article.className = 'lab-card';
      bindSpotlight(article);

      const mainLink = document.createElement('a');
      mainLink.className = 'lab-card-main tile';
      mainLink.href = lab.href || 'lab.html?id=' + lab.id;

      const tagsHtml = (lab.tags || [])
        .slice(0, 3)
        .map(t => `<span class="tag is-clickable" data-tag="${t}" title="以「${t}」篩選">${t}</span>`)
        .join('');
      const badgeHtml = lab.badge ? `<span class="lab-badge">${lab.badge}</span>` : '';
      const visitedHtml = visitedLabs.has(lab.id) ? '<span class="visited-pill">已體驗</span>' : '';

      const DIFF_STARS = {
        lab01: 1, arm: 1, beat_party: 1, robotics_timeline: 1, drive: 2, human: 2, drone: 2, hand: 2, softgrasp: 2, jetbot_race: 2,
        microduck: 2, mug_haptics: 2, air: 2, thermal: 2, wind: 2, photo: 2, slam: 2, data: 2, world: 2,
        gap: 3, so101: 3, quadruped: 3, bimanual: 3, quadrotor: 3, dexhand: 3, umi: 3, sensor_fusion: 3, microduck_sim2real: 3,
        humanoid_arena: 3, industrial_arms: 3, hvac: 3, learn: 3, tactile: 3, asset: 3, fleet: 3, factory: 3, perception_grasp: 3, live_vlm: 3, vss_agent: 3, jetson_edge_loop: 3, gemini_live: 3,
        xlerobot: 4, thermal3d: 4, vla: 4, gemini: 4, incontext: 4, leisaac: 4, simready_pipeline: 4, groot_dual: 4, genie4_world: 4, mujoco_workcell: 4, heuristic_learning: 4,
        engineering: 5, world_models: 5, parallel_rl: 5
      };
      const stCount = DIFF_STARS[lab.id] || 2;
      const diffPill = '<span style="color:#fde047;margin-left:6px;font-family:var(--font-mono)">' + '★'.repeat(stCount) + '☆'.repeat(5 - stCount) + '</span>';

      mainLink.innerHTML = `
        <div class="lab-thumb-wrap">
          <canvas width="360" height="155"></canvas>
          <span class="lab-index">LAB ${String(idx + 1).padStart(2, '0')}</span>
          ${badgeHtml}
          ${visitedHtml}
        </div>
        <div class="lab-card-body">
          <span class="lab-cat">${lab.category} ${diffPill}</span>
          <h3>${lab.name}</h3>
          <p>${lab.desc}</p>
          <div class="tag-row">${tagsHtml}</div>
          <span class="lab-launch">開啟互動實驗 ↗</span>
        </div>
      `;

      mainLink.addEventListener('click', e => {
        const tagEl = e.target.closest?.('.tag[data-tag]');
        if (tagEl) {
          e.preventDefault();
          query = tagEl.dataset.tag;
          activeGroup = 'all';
          if (searchInput) searchInput.value = query;
          renderFilters();
          renderCards();
          return;
        }
        markVisited(lab.id);
      });

      const footer = document.createElement('div');
      footer.className = 'lab-card-footer';
      footer.innerHTML = resourceLinks(lab.id);

      article.append(mainLink, footer);
      cardsRoot.append(article);

      const cv = mainLink.querySelector('canvas');
      thumbnail(cv, lab.id, 0);

      article.addEventListener('pointerenter', () => {
        hoverTargets.set(cv, { id: lab.id, tick: 0 });
        ensureHoverLoop();
      });
      article.addEventListener('pointerleave', () => {
        hoverTargets.delete(cv);
      });
    }
  }

  if (searchInput) {
    searchInput.addEventListener('input', e => {
      query = e.target.value;
      renderCards();
    });
    searchClear?.addEventListener('click', () => {
      query = '';
      searchInput.value = '';
      searchInput.focus();
      renderCards();
    });
    window.addEventListener('keydown', e => {
      const tag = document.activeElement?.tagName;
      if (e.key === '/' && document.activeElement !== searchInput && !['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) {
        e.preventDefault();
        e.stopPropagation();
        requestAnimationFrame(() => {
          searchInput.focus();
          searchInput.select();
        });
      } else if (e.key === 'Escape' && document.activeElement === searchInput) {
        if (query) {
          query = '';
          searchInput.value = '';
          renderCards();
        } else {
          searchInput.blur();
        }
      }
    });
  }

  randomBtn?.addEventListener('click', () => {
    const pool = lastFiltered.length ? lastFiltered : LABS;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (!pick) return;
    markVisited(pick.id);
    window.location.href = pick.href || 'lab.html?id=' + pick.id;
  });

  // Learning track jump buttons
  document.querySelectorAll('.track-card[data-group]').forEach(btn => {
    btn.addEventListener('click', () => {
      activeGroup = btn.dataset.group;
      renderFilters();
      renderCards();
      document.getElementById('labs')?.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
    });
  });

  renderFilters();
  renderCards();
})();

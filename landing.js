(() => {
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------------------------------------------------------------------------
  // 1. Interactive Hero Stage (3 live modes, pointer-reactive)
  // ---------------------------------------------------------------------------
  const heroCanvas = document.getElementById('hero-canvas');
  const heroHud = document.getElementById('hero-hud-text');
  const stageTabs = [...document.querySelectorAll('.stage-tab')];
  let heroMode = 'fleet';
  let heroPointer = { x: 0.62, y: 0.45, active: false };
  let heroFrame = 0;

  const swarmAgents = Array.from({ length: 14 }, (_, i) => ({
    x: 80 + (i % 5) * 110,
    y: 70 + Math.floor(i / 5) * 110,
    vx: Math.cos(i * 1.3) * 1.1,
    vy: Math.sin(i * 1.7) * 1.1,
    gx: 100 + ((i * 137) % 440),
    gy: 60 + ((i * 89) % 260)
  }));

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

  function renderHero() {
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
    ctx.strokeStyle = 'rgba(148, 184, 209, 0.08)';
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

    if (heroMode === 'fleet') {
      // Interactive warehouse racks + AMR swarm
      const racks = [
        [W * 0.16, H * 0.18, W * 0.18, H * 0.12],
        [W * 0.44, H * 0.18, W * 0.18, H * 0.12],
        [W * 0.16, H * 0.68, W * 0.18, H * 0.12],
        [W * 0.44, H * 0.68, W * 0.18, H * 0.12]
      ];
      for (const [rx, ry, rw, rh] of racks) {
        ctx.fillStyle = 'rgba(36, 56, 72, 0.85)';
        ctx.strokeStyle = 'rgba(91, 128, 152, 0.45)';
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeRect(rx, ry, rw, rh);
      }

      for (let i = 0; i < swarmAgents.length; i++) {
        const a = swarmAgents[i];
        const targetX = heroPointer.active ? px + Math.cos(i * 0.9 + t) * 56 : (a.gx / 600) * W;
        const targetY = heroPointer.active ? py + Math.sin(i * 0.9 + t) * 56 : (a.gy / 380) * H;
        let dx = targetX - a.x;
        let dy = targetY - a.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d < 16 && !heroPointer.active) {
          a.gx = 60 + Math.random() * 480;
          a.gy = 50 + Math.random() * 280;
        }
        let ax = (dx / d) * 0.14;
        let ay = (dy / d) * 0.14;
        for (let j = 0; j < swarmAgents.length; j++) {
          if (i === j) continue;
          const b = swarmAgents[j];
          const sx = a.x - b.x;
          const sy = a.y - b.y;
          const sd = Math.hypot(sx, sy);
          if (sd > 0.1 && sd < 44) {
            ax += (sx / sd) * (44 - sd) * 0.015;
            ay += (sy / sd) * (44 - sd) * 0.015;
          }
        }
        if (!prefersReducedMotion) {
          a.vx = (a.vx + ax) * 0.92;
          a.vy = (a.vy + ay) * 0.92;
          a.x = Math.max(18, Math.min(W - 18, a.x + a.vx));
          a.y = Math.max(18, Math.min(H - 18, a.y + a.vy));
        }

        ctx.strokeStyle = 'rgba(56, 189, 248, 0.2)';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(targetX, targetY);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(169, 236, 112, 0.18)';
        ctx.beginPath();
        ctx.arc(a.x, a.y, 18, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = i % 3 === 0 ? '#38bdf8' : '#a9ec70';
        ctx.beginPath();
        ctx.arc(a.x, a.y, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      if (heroHud) {
        heroHud.innerHTML = `MODE <b>FLEET_NAV</b> · AGENTS <b>${swarmAgents.length}</b> · ${
          heroPointer.active ? 'CURSOR ATTRACTOR ACTIVE' : 'MOVE CURSOR TO GUIDE SWARM'
        }`;
      }
    } else if (heroMode === 'wind') {
      // Interactive virtual wind tunnel streamlines + Karman wake
      const ox = heroPointer.active ? Math.max(W * 0.22, Math.min(W * 0.65, px)) : W * 0.34;
      const oy = heroPointer.active ? Math.max(H * 0.22, Math.min(H * 0.78, py)) : H * 0.5;
      const R = Math.min(W, H) * 0.11;

      // Wake glow
      const glow = ctx.createRadialGradient(ox + R * 2.2, oy, 6, ox + R * 2.2, oy, R * 3.4);
      glow.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
      glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(ox + R * 2.2, oy, R * 3.4, 0, Math.PI * 2);
      ctx.fill();

      for (let s = -5; s <= 5; s++) {
        const y0 = oy + s * (H * 0.075);
        if (y0 < 14 || y0 > H - 14) continue;
        ctx.strokeStyle = Math.abs(s) <= 1 ? '#a9ec70' : 'rgba(56, 189, 248, 0.55)';
        ctx.lineWidth = Math.abs(s) <= 1 ? 2 : 1.3;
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

      ctx.fillStyle = '#182836';
      ctx.strokeStyle = '#a9ec70';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ox, oy, R, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (heroHud) {
        heroHud.innerHTML = `MODE <b>VIRTUAL_WIND</b> · OBSTACLE <b>(${Math.round(ox)}, ${Math.round(
          oy
        )})</b> · MOVE CURSOR TO SHIFT BODY`;
      }
    } else {
      // Interactive 2-link planar IK robotic arm
      const bx = W * 0.36;
      const by = H * 0.78;
      const l1 = Math.min(W, H) * 0.36;
      const l2 = Math.min(W, H) * 0.32;
      const tx = heroPointer.active ? px : bx + Math.cos(t * 0.9) * (l1 * 0.85) + 70;
      const ty = heroPointer.active ? py : by - 110 + Math.sin(t * 1.3) * 65;

      // Workspace ring
      ctx.strokeStyle = 'rgba(169, 236, 112, 0.14)';
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(bx, by, l1 + l2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      const dx = tx - bx;
      const dy = ty - by;
      const rawD = Math.hypot(dx, dy);
      const D = Math.max(Math.abs(l1 - l2) + 2, Math.min(l1 + l2 - 2, rawD));
      const cosB = Math.max(-1, Math.min(1, (D * D - l1 * l1 - l2 * l2) / (2 * l1 * l2)));
      const b = -Math.acos(cosB);
      const a = Math.atan2(dy, dx) - Math.atan2(l2 * Math.sin(b), l1 + l2 * Math.cos(b));
      const ex = bx + l1 * Math.cos(a);
      const ey = by + l1 * Math.sin(a);
      const fx = ex + l2 * Math.cos(a + b);
      const fy = ey + l2 * Math.sin(a + b);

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

      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(tx, ty, 6, 0, Math.PI * 2);
      ctx.fill();

      if (heroHud) {
        heroHud.innerHTML = `MODE <b>PLANAR_IK</b> · θ1 <b>${((a * 180) / Math.PI).toFixed(
          1
        )}°</b> · θ2 <b>${((b * 180) / Math.PI).toFixed(1)}°</b> · MOVE CURSOR TO TARGET`;
      }
    }

    ctx.restore();
    heroFrame++;
    if (!prefersReducedMotion) {
      requestAnimationFrame(renderHero);
    }
  }

  if (heroCanvas) {
    heroCanvas.addEventListener('pointermove', e => {
      const r = heroCanvas.getBoundingClientRect();
      heroPointer = {
        x: (e.clientX - r.left) / r.width,
        y: (e.clientY - r.top) / r.height,
        active: true
      };
      if (prefersReducedMotion) renderHero();
    });
    heroCanvas.addEventListener('pointerleave', () => {
      heroPointer.active = false;
    });
    stageTabs.forEach(btn => {
      btn.addEventListener('click', () => {
        heroMode = btn.dataset.mode;
        stageTabs.forEach(b => b.classList.toggle('is-active', b === btn));
        if (prefersReducedMotion) renderHero();
      });
    });
    window.addEventListener('resize', () => {
      setupHeroCanvas();
      if (prefersReducedMotion) renderHero();
    });
    renderHero();
  }

  // ---------------------------------------------------------------------------
  // 2. Flagship Spotlight Grid
  // ---------------------------------------------------------------------------
  const flagshipRoot = document.getElementById('flagship-grid');
  const flagshipCanvases = [];
  if (flagshipRoot) {
    const featuredLabs = LABS.filter(l => l.featured);
    for (const lab of featuredLabs) {
      const card = document.createElement('a');
      card.className = 'flagship-card';
      card.href = lab.href || 'lab.html?id=' + lab.id;
      const tagsHtml = (lab.tags || []).map(t => `<span class="tag">${t}</span>`).join('');
      card.innerHTML = `
        <div class="flagship-media">
          <canvas width="480" height="270"></canvas>
          <span class="flagship-badge">${lab.badge || lab.category}</span>
        </div>
        <div class="flagship-body">
          <h3>${lab.name}</h3>
          <p>${lab.desc}</p>
          <div class="tag-row">${tagsHtml}</div>
          <span class="flagship-cta"><span>立即進入實驗</span><span>↗</span></span>
        </div>
      `;
      flagshipRoot.append(card);
      const cv = card.querySelector('canvas');
      thumbnail(cv, lab.id, 0);
      flagshipCanvases.push({ cv, id: lab.id, hover: false, tick: 0 });
      card.addEventListener('pointerenter', () => {
        flagshipCanvases.find(x => x.cv === cv).hover = true;
      });
      card.addEventListener('pointerleave', () => {
        flagshipCanvases.find(x => x.cv === cv).hover = false;
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 3. Interactive 22-Lab Explorer (Filter + Search + Hover Animation)
  // ---------------------------------------------------------------------------
  const filterRoot = document.getElementById('filter-pills');
  const cardsRoot = document.getElementById('cards');
  const searchInput = document.getElementById('lab-search');
  const countLabel = document.getElementById('lab-count');

  let activeGroup = 'all';
  let query = '';
  const hoverTargets = new Map();

  function renderFilters() {
    if (!filterRoot) return;
    filterRoot.innerHTML = '';
    for (const grp of LAB_GROUPS) {
      const count = grp.id === 'all' ? LABS.length : LABS.filter(l => l.group === grp.id).length;
      const btn = document.createElement('button');
      btn.type = 'button';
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
    const q = query.trim().toLowerCase();
    const filtered = LABS.map((lab, idx) => ({ lab, idx })).filter(({ lab }) => {
      if (activeGroup !== 'all' && lab.group !== activeGroup) return false;
      if (!q) return true;
      const hay = [lab.name, lab.category, lab.desc, ...(lab.tags || [])].join(' ').toLowerCase();
      return hay.includes(q);
    });

    if (countLabel) {
      countLabel.textContent = `顯示 ${filtered.length} / ${LABS.length} 個互動實驗`;
    }

    cardsRoot.innerHTML = '';
    if (!filtered.length) {
      cardsRoot.innerHTML = '<div class="empty-state">找不到符合條件的實驗，請嘗試其他關鍵字或切換分類。</div>';
      return;
    }

    for (const { lab, idx } of filtered) {
      const article = document.createElement('article');
      article.className = 'lab-card';

      const mainLink = document.createElement('a');
      mainLink.className = 'lab-card-main tile';
      mainLink.href = lab.href || 'lab.html?id=' + lab.id;

      const tagsHtml = (lab.tags || []).slice(0, 3).map(t => `<span class="tag">${t}</span>`).join('');
      const badgeHtml = lab.badge ? `<span class="lab-badge">${lab.badge}</span>` : '';

      mainLink.innerHTML = `
        <div class="lab-thumb-wrap">
          <canvas width="360" height="155"></canvas>
          <span class="lab-index">LAB ${String(idx + 1).padStart(2, '0')}</span>
          ${badgeHtml}
        </div>
        <div class="lab-card-body">
          <span class="lab-cat">${lab.category}</span>
          <h3>${lab.name}</h3>
          <p>${lab.desc}</p>
          <div class="tag-row">${tagsHtml}</div>
          <span class="lab-launch">開啟互動實驗 ↗</span>
        </div>
      `;

      const footer = document.createElement('div');
      footer.className = 'lab-card-footer';
      footer.innerHTML = resourceLinks(lab.id);

      article.append(mainLink, footer);
      cardsRoot.append(article);

      const cv = mainLink.querySelector('canvas');
      thumbnail(cv, lab.id, 0);

      article.addEventListener('pointerenter', () => {
        hoverTargets.set(cv, { id: lab.id, tick: 0 });
      });
      article.addEventListener('pointerleave', () => {
        hoverTargets.delete(cv);
      });
    }
  }

  // Subtle hover animation loop for cards + flagship
  function animateHovered() {
    if (!prefersReducedMotion) {
      for (const item of flagshipCanvases) {
        if (item.hover) {
          item.tick += 1.4;
          thumbnail(item.cv, item.id, item.tick);
        }
      }
      for (const [cv, state] of hoverTargets.entries()) {
        state.tick += 1.5;
        thumbnail(cv, state.id, state.tick);
      }
      requestAnimationFrame(animateHovered);
    }
  }

  if (searchInput) {
    searchInput.addEventListener('input', e => {
      query = e.target.value;
      renderCards();
    });
    window.addEventListener('keydown', e => {
      if (e.key === '/' && document.activeElement !== searchInput && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        searchInput.focus();
      }
    });
  }

  // Learning track jump buttons
  document.querySelectorAll('.track-card[data-group]').forEach(btn => {
    btn.addEventListener('click', () => {
      activeGroup = btn.dataset.group;
      renderFilters();
      renderCards();
      document.getElementById('labs')?.scrollIntoView({ behavior: 'smooth' });
    });
  });

  renderFilters();
  renderCards();
  animateHovered();
})();

/* Educational D2Q9 lattice Boltzmann + passive scalar transport. No engineering validation. */
class Flow {
  constructor(nx = 96, ny = 56, mode = 'thermal', opts = {}) {
    Object.assign(
      this,
      {
        nx,
        ny,
        mode,
        inlet: 0.045,
        nu: 0.075,
        alpha: 0.045,
        supply: 22,
        heat: 6,
        fans: 2,
        layout: 'left',
        ...opts
      }
    );
    this.n = nx * ny;
    this.f = new Float32Array(this.n * 9);
    this.next = new Float32Array(this.n * 9);
    this.u = new Float32Array(this.n);
    this.v = new Float32Array(this.n);
    this.rho = new Float32Array(this.n);
    this.T = new Float32Array(this.n).fill(this.supply);
    this.tmp = new Float32Array(this.n);
    this.solid = new Uint8Array(this.n);
    this.hot = new Uint8Array(this.n);
    this.stepCount = 0;
    this.cx = [0, 1, 0, -1, 0, 1, -1, -1, 1];
    this.cy = [0, 0, 1, 0, -1, 1, 1, -1, -1];
    this.w = [4 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 36, 1 / 36, 1 / 36, 1 / 36];
    this.opp = [0, 3, 4, 1, 2, 7, 8, 5, 6];
    for (let i = 0; i < this.n; i++) {
      for (let k = 0; k < 9; k++) this.f[i * 9 + k] = this.w[k];
    }
    this.geometry();
  }

  geometry() {
    const { nx, ny } = this;
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const i = y * nx + x;
        if (y === 0 || y === ny - 1) this.solid[i] = 1;

        if (this.mode === 'wind') {
          const a = (x - nx * 0.35) / (nx * 0.085);
          const b = (y - ny * 0.5) / (ny * 0.14);
          if (a * a + b * b < 1) this.solid[i] = 1;
        } else if (this.mode === 'air') {
          // Staggered channel baffles + equipment block to emphasize airflow deflection
          if (Math.abs(x - nx * 0.32) <= nx * 0.025 && y < ny * 0.58) {
            this.solid[i] = 1;
            this.hot[i] = 1;
          }
          if (Math.abs(x - nx * 0.62) <= nx * 0.025 && y > ny * 0.42) {
            this.solid[i] = 1;
            this.hot[i] = 1;
          }
        } else if (this.mode === 'hvac') {
          // Asymmetric room partition + server racks near right/center for left-vs-right HVAC comparison
          if (Math.abs(x - nx * 0.52) <= nx * 0.02 && y > ny * 0.25 && y < ny * 0.75) {
            this.solid[i] = 1;
          }
          for (const [rx, ry] of [[0.28, 0.34], [0.28, 0.66], [0.74, 0.5]]) {
            if (Math.abs(x - nx * rx) <= nx * 0.04 && Math.abs(y - ny * ry) <= ny * 0.1) {
              this.solid[i] = 1;
              this.hot[i] = 1;
            }
          }
        } else {
          // Default 'thermal': 2x4 heated equipment rack array
          for (let j = 0; j < 8; j++) {
            const X = Math.floor(nx * (0.24 + (j % 4) * 0.16));
            const Y = Math.floor(ny * (0.28 + Math.floor(j / 4) * 0.4));
            if (Math.abs(x - X) <= nx * 0.035 && Math.abs(y - Y) <= ny * 0.085) {
              this.solid[i] = 1;
              this.hot[i] = 1;
            }
          }
        }
      }
    }
  }

  eq(k, r, u, v) {
    const e = this.cx[k] * u + this.cy[k] * v;
    return this.w[k] * r * (1 + 3 * e + 4.5 * e * e - 1.5 * (u * u + v * v));
  }

  inletAt(y) {
    if (this.mode === 'wind') return true;
    for (let k = 0; k < this.fans; k++) {
      if (Math.abs(y - ((k + 0.5) * this.ny) / this.fans) < this.ny / (this.fans * 4)) {
        return true;
      }
    }
    return false;
  }

  step() {
    const { nx, ny, f, next, solid, cx, cy, opp, u, v, rho, T, tmp } = this;
    const omega = 1 / (3 * this.nu + 0.5);
    next.fill(0);

    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const i = y * nx + x;
        if (solid[i]) continue;
        let r = 0;
        let a = 0;
        let b = 0;
        for (let k = 0; k < 9; k++) {
          const q = f[i * 9 + k];
          r += q;
          a += q * cx[k];
          b += q * cy[k];
        }
        if (!Number.isFinite(r) || r < 0.01) {
          throw Error('數值不穩定，請重置或降低流速');
        }
        a /= r;
        b /= r;
        rho[i] = r;
        u[i] = a;
        v[i] = b;
        for (let k = 0; k < 9; k++) {
          const q = f[i * 9 + k] + omega * (this.eq(k, r, a, b) - f[i * 9 + k]);
          const X = x + cx[k];
          const Y = y + cy[k];
          const j = Y * nx + X;
          if (X < 0 || X >= nx || Y < 0 || Y >= ny || solid[j]) {
            next[i * 9 + opp[k]] += q;
          } else {
            next[j * 9 + k] += q;
          }
        }
      }
    }

    // Approximate inlet/outlet reservoirs: equilibrium inlet, zero-gradient outlet.
    for (let y = 1; y < ny - 1; y++) {
      const left = y * nx;
      const right = left + nx - 1;
      const rev = this.layout === 'right';
      const a = rev ? right : left;
      const b = rev ? left : right;
      const sign = rev ? -1 : 1;
      if (this.inletAt(y)) {
        for (let k = 0; k < 9; k++) {
          next[a * 9 + k] = this.eq(k, 1, sign * this.inlet, 0);
        }
      }
      for (let k = 0; k < 9; k++) {
        next[b * 9 + k] = next[(b - sign) * 9 + k];
      }
    }
    this.f = next;
    this.next = f;

    // Upwind advection, explicit diffusion, prescribed hot-surface flux proxy.
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const i = y * nx + x;
        if (solid[i]) {
          tmp[i] = T[i];
          continue;
        }
        const c = T[i];
        const nL = x > 0 ? i - 1 : i;
        const nR = x < nx - 1 ? i + 1 : i;
        const nU = y > 0 ? i - nx : i;
        const nD = y < ny - 1 ? i + nx : i;
        const zL = solid[nL] ? c : T[nL];
        const zR = solid[nR] ? c : T[nR];
        const zU = solid[nU] ? c : T[nU];
        const zD = solid[nD] ? c : T[nD];
        const heat = (this.hot[nL] + this.hot[nR] + this.hot[nU] + this.hot[nD]) * this.heat * 0.0015;
        const adv =
          -u[i] * (u[i] >= 0 ? c - zL : zR - c) -
          v[i] * (v[i] >= 0 ? c - zU : zD - c);
        tmp[i] = c + adv + this.alpha * (zL + zR + zU + zD - 4 * c) + heat;
        if ((this.layout === 'right' ? x === nx - 1 : x === 0) && this.inletAt(y)) {
          tmp[i] = this.supply;
        }
      }
    }
    this.T = tmp;
    this.tmp = T;
    this.stepCount++;
  }

  stats() {
    let sum = 0;
    let max = -Infinity;
    let speed = 0;
    let count = 0;
    for (let i = 0; i < this.n; i++) {
      if (!this.solid[i]) {
        sum += this.T[i];
        if (this.T[i] > max) max = this.T[i];
        speed += Math.hypot(this.u[i], this.v[i]);
        count++;
      }
    }
    return { mean: sum / count, max, speed: speed / count, steps: this.stepCount };
  }
}

if (typeof module !== 'undefined') module.exports = Flow;

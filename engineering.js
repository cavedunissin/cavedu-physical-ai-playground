const $ = id => document.getElementById(id);
const CHANNEL_HEIGHT = 4; // meters in blockMeshDict

function drawSchematic(u, nu, re) {
  const cv = $('schematic');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  const W = cv.width;
  const H = cv.height;

  // Radial dark studio background
  const bg = ctx.createRadialGradient(W * 0.5, H * 0.4, 30, W * 0.5, H * 0.5, W * 0.65);
  bg.addColorStop(0, '#132030');
  bg.addColorStop(1, '#091018');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const valid = Number.isFinite(re) && re > 0;
  const laminar = valid && re <= 2300;
  const accent = !valid ? '#f87171' : laminar ? '#a9ec70' : '#f59e0b';

  // Channel geometry box representing 10 m x 4 m blockMesh domain
  const x0 = 110;
  const y0 = 86;
  const cw = 548;
  const ch = 196;

  // Mesh interior fill
  ctx.fillStyle = 'rgba(15, 29, 44, 0.85)';
  ctx.fillRect(x0, y0, cw, ch);

  // Representative structured hex grid (20x8 display of 100x40 blockMesh)
  ctx.strokeStyle = 'rgba(148, 184, 209, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 1; i < 20; i++) {
    const x = x0 + (cw * i) / 20;
    ctx.moveTo(x, y0);
    ctx.lineTo(x, y0 + ch);
  }
  for (let j = 1; j < 8; j++) {
    const y = y0 + (ch * j) / 8;
    ctx.moveTo(x0, y);
    ctx.lineTo(x0 + cw, y);
  }
  ctx.stroke();

  // Top & bottom noSlip walls with hatching
  ctx.strokeStyle = '#94b8d1';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x0 + cw, y0);
  ctx.moveTo(x0, y0 + ch);
  ctx.lineTo(x0 + cw, y0 + ch);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(148, 184, 209, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let hx = x0; hx <= x0 + cw - 8; hx += 14) {
    ctx.moveTo(hx, y0);
    ctx.lineTo(hx + 8, y0 - 8);
    ctx.moveTo(hx, y0 + ch);
    ctx.lineTo(hx + 8, y0 + ch + 8);
  }
  ctx.stroke();

  // Inlet (left) and Outlet (right) boundary highlights
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x0, y0 + ch);
  ctx.stroke();

  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(x0 + cw, y0);
  ctx.lineTo(x0 + cw, y0 + ch);
  ctx.stroke();
  ctx.setLineDash([]);

  // Velocity profile arrows (uniform at inlet, developed parabolic or flattened downstream)
  const drawArrow = (ax, ay, len, color) => {
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(ax + len, ay);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ax + len, ay);
    ctx.lineTo(ax + len - 6, ay - 3.5);
    ctx.lineTo(ax + len - 6, ay + 3.5);
    ctx.closePath();
    ctx.fill();
  };

  for (let k = 1; k <= 7; k++) {
    const frac = k / 8;
    const py = y0 + ch * frac;
    // Uniform inlet vectors
    drawArrow(x0 - 44, py, 36, '#38bdf8');
    // Developed profile inside channel
    const norm = 4 * frac * (1 - frac); // parabolic Poiseuille factor 0..1
    const profile = laminar ? norm : Math.pow(norm, 0.28);
    const vecLen = 28 + profile * 68;
    drawArrow(x0 + cw * 0.56, py, vecLen, accent);
  }

  // Profile envelope curve
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let s = 0; s <= 40; s++) {
    const frac = s / 40;
    const py = y0 + ch * frac;
    const norm = 4 * frac * (1 - frac);
    const profile = laminar ? norm : Math.pow(norm, 0.28);
    const px = x0 + cw * 0.56 + 28 + profile * 68;
    if (s === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // Labels & dimension callouts
  ctx.fillStyle = '#38bdf8';
  ctx.font = '600 12px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('INLET', x0 - 26, y0 - 12);
  ctx.fillStyle = '#93a7b8';
  ctx.font = '11px monospace';
  ctx.fillText('fixedValue U', x0 - 26, y0 + ch + 22);

  ctx.fillStyle = accent;
  ctx.font = '600 12px monospace';
  ctx.fillText('OUTLET', x0 + cw + 34, y0 - 12);
  ctx.fillStyle = '#93a7b8';
  ctx.font = '11px monospace';
  ctx.fillText('p = 0', x0 + cw + 34, y0 + ch + 22);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 11.5px monospace';
  ctx.fillText('walls (noSlip) · L = 10 m', x0 + cw / 2, y0 - 18);
  ctx.fillText('simpleFoam · steadyState · laminar template', x0 + cw / 2, y0 + ch + 34);

  // Vertical H = 4 m dimension indicator
  ctx.save();
  ctx.translate(x0 + cw + 64, y0 + ch / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#93a7b8';
  ctx.font = '600 11.5px monospace';
  ctx.fillText('H = 4 m', 0, 0);
  ctx.restore();
}

function updateReynolds() {
  const u = +$('u').value;
  const nu = +$('nu').value;
  const el = $('reynolds');
  const dot = $('re-dot');
  const hud = $('re-hud');
  if (!el) return;
  if (!Number.isFinite(u) || !Number.isFinite(nu) || u <= 0 || nu <= 0) {
    el.textContent = '雷諾數 Re：請輸入正值';
    if (dot) { dot.classList.remove('warn'); dot.classList.add('err'); }
    if (hud) hud.textContent = 'INVALID INPUT';
    drawSchematic(u, nu, NaN);
    return;
  }
  const re = (u * CHANNEL_HEIGHT) / nu;
  const laminar = re <= 2300;
  const regime = laminar
    ? '層流區間（符合 laminar 範本假設）'
    : '已超過層流臨界值（Re > 2300），實務工程需改用紊流模型（如 k-omega SST）或降低流速／縮減流道尺寸';
  const reText = re.toLocaleString('en-US', { maximumFractionDigits: 1 });
  el.textContent = `估計雷諾數 Re = uH/ν ≈ ${reText} ｜ ${regime}`;
  el.style.color = laminar ? 'var(--accent)' : 'var(--amber)';
  if (dot) {
    dot.classList.remove('err');
    dot.classList.toggle('warn', !laminar);
  }
  if (hud) {
    hud.textContent = (laminar ? 'LAMINAR' : 'Re > 2300 WARNING') + ' · Re = ' + reText;
  }
  drawSchematic(u, nu, re);
}

function build(u, nu) {
  const head = (cls, obj, loc) =>
    'FoamFile\n{\n version 2.0;\n format ascii;\n class ' +
    cls + ';\n location "' + loc + '";\n object ' + obj + ';\n}\n';
  const files = {};
  files['system/blockMeshDict'] =
    head('dictionary', 'blockMeshDict', 'system') +
    'convertToMeters 1;\nvertices ((0 0 0)(10 0 0)(10 4 0)(0 4 0)(0 0 .1)(10 0 .1)(10 4 .1)(0 4 .1));\n' +
    'blocks (hex (0 1 2 3 4 5 6 7) (100 40 1) simpleGrading (1 1 1));\nedges ();\n' +
    'boundary (inlet {type patch; faces ((0 4 7 3));} outlet {type patch; faces ((1 2 6 5));} walls {type wall; faces ((0 1 5 4)(3 7 6 2));} frontAndBack {type empty; faces ((0 3 2 1)(4 5 6 7));});\nmergePatchPairs ();\n';
  files['0/U'] =
    head('volVectorField', 'U', '0') +
    'dimensions [0 1 -1 0 0 0 0];\ninternalField uniform (' + u + ' 0 0);\n' +
    'boundaryField {inlet {type fixedValue; value uniform (' + u + ' 0 0);} outlet {type zeroGradient;} walls {type noSlip;} frontAndBack {type empty;}}\n';
  files['0/p'] =
    head('volScalarField', 'p', '0') +
    'dimensions [0 2 -2 0 0 0 0];\ninternalField uniform 0;\n' +
    'boundaryField {inlet {type zeroGradient;} outlet {type fixedValue; value uniform 0;} walls {type zeroGradient;} frontAndBack {type empty;}}\n';
  files['constant/transportProperties'] =
    head('dictionary', 'transportProperties', 'constant') +
    'transportModel Newtonian;\nnu [0 2 -1 0 0 0 0] ' + nu + ';\n';
  files['constant/turbulenceProperties'] =
    head('dictionary', 'turbulenceProperties', 'constant') +
    'simulationType laminar;\n';
  files['system/controlDict'] =
    head('dictionary', 'controlDict', 'system') +
    'application simpleFoam; startFrom startTime; startTime 0; stopAt endTime; endTime 1000; deltaT 1; writeControl timeStep; writeInterval 100; purgeWrite 0; writeFormat ascii; writePrecision 8; runTimeModifiable true;\n';
  files['system/fvSchemes'] =
    head('dictionary', 'fvSchemes', 'system') +
    'ddtSchemes {default steadyState;} gradSchemes {default Gauss linear;} divSchemes {default none; div(phi,U) bounded Gauss upwind; div((nuEff*dev2(T(grad(U))))) Gauss linear;} laplacianSchemes {default Gauss linear corrected;} interpolationSchemes {default linear;} snGradSchemes {default corrected;}\n';
  files['system/fvSolution'] =
    head('dictionary', 'fvSolution', 'system') +
    'solvers {p {solver GAMG; tolerance 1e-7; relTol .05; smoother GaussSeidel;} U {solver smoothSolver; smoother symGaussSeidel; tolerance 1e-8; relTol .1;}} SIMPLE {nNonOrthogonalCorrectors 0; residualControl {p 1e-5; U 1e-6;}} relaxationFactors {fields {p .3;} equations {U .7;}}\n';
  return files;
}

$('u').oninput = updateReynolds;
$('nu').oninput = updateReynolds;
updateReynolds();

$('generate').onclick = () => {
  const u = +$('u').value;
  const n = +$('nu').value;
  if (!Number.isFinite(u) || !Number.isFinite(n) || u <= 0 || n <= 0) {
    $('preview').textContent = '請輸入正值';
    return;
  }
  const f = build(u, n);
  const py =
    'from pathlib import Path\nimport json\nfiles = json.loads(' +
    JSON.stringify(JSON.stringify(f)) +
    ')\nroot = Path("cavedu-channel-case")\nfor name, content in files.items():\n    path = root / name\n    path.parent.mkdir(parents=True, exist_ok=True)\n    if path.exists():\n        raise FileExistsError(path)\n    path.write_text(content, encoding="utf-8")\nprint(root.resolve())\n';
  $('preview').textContent = Object.keys(f).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([py], { type: 'text/x-python' }));
  a.download = 'make_openfoam_case.py';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

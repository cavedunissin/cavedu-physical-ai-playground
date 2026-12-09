const $ = id => document.getElementById(id);
const CHANNEL_HEIGHT = 4; // meters in blockMeshDict

function updateReynolds() {
  const u = +$('u').value;
  const nu = +$('nu').value;
  const el = $('reynolds');
  if (!el) return;
  if (!Number.isFinite(u) || !Number.isFinite(nu) || u <= 0 || nu <= 0) {
    el.textContent = '雷諾數 Re：請輸入正值';
    return;
  }
  const re = (u * CHANNEL_HEIGHT) / nu;
  const regime = re <= 2300
    ? '層流區間（符合 laminar 範本假設）'
    : '已超過層流臨界值（Re > 2300），實務工程需改用紊流模型（如 k-omega SST）或降低流速／縮減流道尺寸';
  el.textContent = `估計雷諾數 Re = uH/ν ≈ ${re.toLocaleString('en-US', { maximumFractionDigits: 1 })} ｜ ${regime}`;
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

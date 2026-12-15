import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

function applyStudioLighting(scene) {
  if (!scene || scene.userData._studioLit) return;
  scene.userData._studioLit = true;

  // Cool cyan rim light + warm key accent to give PBR assets crisp studio separation
  const rim = new THREE.DirectionalLight(0x7dd3fc, 0.95);
  rim.position.set(-14, 10, -12);
  scene.add(rim);

  const fill = new THREE.DirectionalLight(0xfff1dc, 0.55);
  fill.position.set(10, 6, 14);
  scene.add(fill);
}

export function cup(color = 0xd2e1ea) {
  const g = new THREE.Group();
  const mat = new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.22,
    metalness: 0.04,
    clearcoat: 0.65,
    clearcoatRoughness: 0.14
  });

  const p = [
    [0, 0], [0.75, 0], [0.88, 0.06], [1, 1.85], [0.98, 1.9],
    [0.89, 1.9], [0.86, 1.82], [0.66, 0.15], [0, 0.15]
  ].map(([x, y]) => new THREE.Vector2(x, y));

  const bodyMesh = new THREE.Mesh(new THREE.LatheGeometry(p, 72), mat);
  g.add(bodyMesh);

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.95, 1.55, 0),
    new THREE.Vector3(1.44, 1.61, 0),
    new THREE.Vector3(1.66, 1.13, 0),
    new THREE.Vector3(1.46, 0.58, 0),
    new THREE.Vector3(0.87, 0.43, 0)
  ]);
  const handleMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.12, 16, false), mat);
  g.add(handleMesh);

  g.userData.kind = 'cup';
  return g;
}

export async function readModel(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  let g;
  if (ext === 'glb' || ext === 'gltf') {
    g = (await new GLTFLoader().parseAsync(await file.arrayBuffer(), '')).scene;
  } else if (ext === 'obj') {
    g = new OBJLoader().parse(await file.text());
  } else if (ext === 'stl') {
    const geom = new STLLoader().parse(await file.arrayBuffer());
    if (!geom.attributes.normal) geom.computeVertexNormals();
    g = new THREE.Mesh(
      geom,
      new THREE.MeshStandardMaterial({ color: 0xb4cad8, roughness: 0.32, metalness: 0.35 })
    );
  } else {
    throw Error('Select GLB, self-contained glTF, OBJ or STL');
  }
  return g;
}

export async function photoCup(file) {
  const bitmap = await createImageBitmap(file);
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const ctx = c.getContext('2d');
  ctx.drawImage(bitmap, 0, 0, 32, 32);
  const { data } = ctx.getImageData(0, 0, 32, 32);
  let rgb = [0, 0, 0];
  let n = 0;
  for (let y = 10; y < 23; y++) {
    for (let x = 10; x < 22; x++) {
      const k = (y * 32 + x) * 4;
      for (let j = 0; j < 3; j++) rgb[j] += data[k + j];
      n++;
    }
  }
  const color = new THREE.Color().setRGB(...rgb.map(v => v / (n * 255)), THREE.SRGBColorSpace);
  bitmap.close();
  return cup(color);
}

export function normalized(source, height) {
  const model = source.clone(true);
  model.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(model);
  const s = b.getSize(new THREE.Vector3());
  if (!Number.isFinite(s.y) || s.y < 1e-6) throw Error('Model has no valid height');
  const scale = height / s.y;
  const center = b.getCenter(new THREE.Vector3());
  model.scale.multiplyScalar(scale);
  model.position.sub(center.multiplyScalar(scale));
  const root = new THREE.Group();
  root.add(model);
  root.updateMatrixWorld(true);
  return { root, scale, center: b.getCenter(new THREE.Vector3()), kind: source.userData.kind };
}

function points(root) {
  const p = [];
  root.updateMatrixWorld(true);
  root.traverse(o => {
    if (!o.isMesh) return;
    const a = o.geometry.attributes.position;
    if (!a) return;
    const v = new THREE.Vector3();
    for (let i = 0; i < a.count; i++) {
      v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld);
      p.push(v.x, v.y, v.z);
    }
  });
  return new Float32Array(p);
}

export function makeAsset(R, world, scene, source, opt) {
  applyStudioLighting(scene);
  const { root, scale, center, kind } = normalized(source, opt.height);
  const b = new THREE.Box3().setFromObject(root);
  const size = b.getSize(new THREE.Vector3());
  if (!Number.isFinite(size.x + size.y + size.z) || size.length() > 30) {
    throw Error('Invalid model dimensions');
  }
  const body = world.createRigidBody(
    R.RigidBodyDesc.dynamic()
      .setTranslation(opt.x, opt.y + size.y / 2, opt.z)
      .setCcdEnabled(true)
  );
  const descs = [];
  const box = (x, y, z, w, h, d, angle = 0) => {
    const desc = R.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z);
    if (angle) desc.setRotation({ x: 0, y: Math.sin(angle / 2), z: 0, w: Math.cos(angle / 2) });
    descs.push(desc);
  };

  if (opt.collider === 'compound' && kind === 'cup') {
    const n = 24;
    for (let i = 0; i < n; i++) {
      const a = i * 2 * Math.PI / n;
      const r = 0.91;
      box(
        (r * Math.cos(a) - center.x) * scale,
        (1.0 - center.y) * scale,
        (r * Math.sin(a) - center.z) * scale,
        0.16 * scale,
        1.75 * scale,
        0.26 * scale,
        -a
      );
    }
    const base = R.ColliderDesc.cylinder(0.075 * scale, 0.76 * scale)
      .setTranslation(-center.x * scale, (0.075 - center.y) * scale, -center.z * scale);
    descs.push(base);
    for (const [x, y] of [[1.18, 1.55], [1.49, 1.42], [1.59, 1.12], [1.47, 0.79], [1.19, 0.53]]) {
      descs.push(
        R.ColliderDesc.ball(0.16 * scale)
          .setTranslation((x - center.x) * scale, (y - center.y) * scale, -center.z * scale)
      );
    }
  } else if (opt.collider === 'hull') {
    const h = R.ColliderDesc.convexHull(points(root));
    if (h) descs.push(h);
    else {
      world.removeRigidBody(body);
      throw Error('Convex hull unavailable for this mesh');
    }
  } else if (opt.collider === 'compound') {
    world.removeRigidBody(body);
    throw Error('Compound currently supports the built-in cup only; select hull or box for imported models');
  } else {
    box(0, 0, 0, Math.max(0.001, size.x), Math.max(0.001, size.y), Math.max(0.001, size.z));
  }

  try {
    for (const d of descs) {
      world.createCollider(
        d.setMass(opt.mass / descs.length).setFriction(opt.friction).setRestitution(opt.restitution),
        body
      );
    }
  } catch (e) {
    world.removeRigidBody(body);
    throw e;
  }

  scene.add(root);
  return { m: root, body, opt: { ...opt }, size: size.toArray() };
}

export function setupPanel({ spawn, debug, clear }) {
  let source = cup();
  let fileName = 'Ceramic cup · procedural';
  const $ = id => document.getElementById(id);
  $('assetName').textContent = fileName;
  const status = s => { $('assetStatus').textContent = s; };
  let photoURL;

  const set = (s, n) => {
    source = s;
    fileName = n;
    $('assetName').textContent = n;
    $('assetCollider').value = s.userData.kind === 'cup' ? 'compound' : 'hull';
  };

  $('assetPhoto').onchange = async e => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      set(await photoCup(f), f.name + ' · approximate cup');
      if (photoURL) URL.revokeObjectURL(photoURL);
      photoURL = URL.createObjectURL(f);
      $('assetPreview').src = photoURL;
      $('assetPreview').hidden = false;
      status('Photo sampled for color; geometry is a cup template, not AI reconstruction.');
    } catch (err) {
      status(err.message);
    }
  };

  $('assetFile').onchange = async e => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      set(await readModel(f), f.name);
      $('assetPreview').hidden = true;
      status('Model loaded. Set real-world height before spawning.');
    } catch (err) {
      status(err.message);
    }
  };

  $('assetCup').onclick = () => {
    set(cup(), 'Ceramic cup · procedural');
    $('assetPreview').hidden = true;
    status('Hollow cup template ready');
  };

  const opt = () => ({
    height: +$('assetHeight').value,
    mass: +$('assetMass').value,
    friction: +$('assetFriction').value,
    restitution: +$('assetBounce').value,
    drop: +$('assetDrop').value,
    collider: $('assetCollider').value
  });

  $('assetSpawn').onclick = async () => {
    try {
      const o = opt();
      if (!(o.height >= 0.03 && o.height <= 3 && o.mass >= 0.01 && o.mass <= 100 && o.drop >= 0 && o.drop <= 5 && o.friction >= 0 && o.friction <= 2 && o.restitution >= 0 && o.restitution <= 1)) {
        throw Error('Check physical parameter ranges');
      }
      await spawn(source, o);
      status('Asset inserted · ' + o.collider);
    } catch (err) {
      status(err.message);
    }
  };

  $('assetDebug').onchange = e => debug(e.target.checked);
  $('assetClear').onclick = clear;

  $('assetExport').onclick = async () => {
    try {
      const { root } = normalized(source, opt().height);
      const glb = await new GLTFExporter().parseAsync(root, { binary: true });
      download(glb, 'asset.glb', 'model/gltf-binary');
      download(
        JSON.stringify({ name: fileName, ...opt(), units: 'm, kg', geometry: source.userData.kind || 'imported' }, null, 2),
        'asset.physics.json',
        'application/json'
      );
      status('Exported geometry and physics metadata separately.');
    } catch (err) {
      status(err.message);
    }
  };
}

function download(data, name, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

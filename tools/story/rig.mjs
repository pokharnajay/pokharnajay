/* Him as plain triangles and strands, for the renderer: metres, z up, facing the viewer is -y. */
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { createFigure, unpack } from "../../components/site/home/devFigure.js";

export const U = 1.95; // the rig's units in a metre
const NAMES = ["hair", "beard", "brow", "lash", "shut", "eye", "eye2", "frame", "lens", "pods", "skin", "cloth"], ANKLE = 0.22;
const figure = await unpack(new Response(readFileSync(new URL("../../public/figure.bin", import.meta.url)))), him = createFigure(figure), meshes = [];
const arms = new Set(figure.bones.flatMap((name, i) => (/^(clav|upper|elbow|fore|hand|thumb|index|middle|ring|pinky|finger)/.test(name) ? [i] : [])));
him.group.traverse((o) => o.isMesh && meshes.push(o));
const v = new THREE.Vector3(), w = new THREE.Vector3(), m = new THREE.Matrix4(), ball = new THREE.Vector3(), shut = new THREE.Vector3(), open = new THREE.Vector3();

/* ---------- his slides: a foot-shaped sole, its footbed, and the strap with its print ---------- */
const outline = (sx, sz, depth, bevel, size) => {
  const f = new THREE.Shape(), P = (x, z) => [x * sx, z * sz], c = (a, b, d) => f.bezierCurveTo(...P(...a), ...P(...b), ...P(...d));
  f.moveTo(...P(0, -0.275));
  c([0.07, -0.275], [0.12, -0.23], [0.12, -0.16]); c([0.12, -0.08], [0.118, -0.02], [0.135, 0.06]); c([0.158, 0.14], [0.152, 0.21], [0.11, 0.255]); c([0.07, 0.295], [-0.02, 0.315], [-0.08, 0.295]);
  c([-0.145, 0.27], [-0.152, 0.18], [-0.135, 0.1]); c([-0.115, 0.02], [-0.092, -0.06], [-0.108, -0.14]); c([-0.122, -0.22], [-0.08, -0.275], [0, -0.275]);
  return new THREE.ExtrudeGeometry(f, { depth, curveSegments: 24, bevelEnabled: true, bevelThickness: bevel, bevelSize: size, bevelSegments: 5 }).rotateX(Math.PI / 2);
};
const arch = new THREE.Shape(); arch.absellipse(0, 0, 0.14, 0.125, 0, Math.PI, false); arch.absellipse(0, 0, 0.115, 0.104, Math.PI, 0, true);
const strap = new THREE.PlaneGeometry(1, 1, 40, 8), sp = strap.attributes.position;
for (let i = 0; i < sp.count; i++) { const a = Math.PI * (0.5 - sp.getX(i)), z = 0.5 - sp.getY(i); sp.setXYZ(i, Math.cos(a) * 0.1495, 0.078 + Math.sin(a) * 0.1345, -0.008 + z * 0.146); }
const SHOE = [["sole", outline(1, 1, 0.045, 0.018, 0.016).translate(0, 0.063, 0), 1], ["sole", outline(0.85, 0.9, 0.004, 0.004, 0.006).translate(0, 0.085, 0), 1],
  ["sole", new THREE.ExtrudeGeometry(arch, { depth: 0.15, curveSegments: 32, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.008, bevelSegments: 4 }).translate(0, 0.078, -0.01), 0], ["strap", strap, 0]];
const flexed = (p, bend) => { // the sole bends across the ball as the heel lifts
  if (!bend) return p;
  const k = Math.min(1, Math.max(0, (p.z - 0.05) / 0.15)), a = bend * k * k * (3 - 2 * k), c = Math.cos(a), s = Math.sin(a), y = p.y - 0.03, z = p.z - 0.12;
  return p.set(p.x, 0.03 + c * y + s * z, 0.12 + c * z - s * y);
};
function shoes(places) {
  const out = { sole: { position: [], index: [] }, strap: { position: [], index: [], uv: [] } };
  places.forEach(({ matrix, bend }, i) => SHOE.forEach(([name, geo, isSole]) => {
    const { position, uv } = geo.attributes, o = out[name], base = o.position.length / 3;
    for (let k = 0; k < position.count; k++) {
      v.fromBufferAttribute(position, k); if (isSole) { v.y *= 0.78; if (!i) v.x *= -1; }
      flexed(v, bend).applyMatrix4(matrix).divideScalar(U); o.position.push(v.x, -v.z, v.y); if (o.uv) o.uv.push(uv.getX(k), uv.getY(k));
    }
    const idx = geo.index ? [...geo.index.array] : [...Array(position.count).keys()]; for (const k of idx) o.index.push(base + k);
  }));
  return out;
}
const euler = new THREE.Euler();
const worn = (pose) => pose.feet.map(([, , , pitch, yaw, bend = 0], i) => { // under his ankles, however the feet are held
  euler.set(pitch, yaw, 0, "YXZ"); v.set(0, ANKLE, -0.14).applyEuler(euler); const at = him.sides[i].ankle.clone().sub(v);
  return { bend, matrix: new THREE.Matrix4().makeRotationFromEuler(euler).setPosition(at).premultiply(him.group.matrixWorld) };
});
/* left on the floor where he will stand */
export const waiting = (stand) => stand.feet.map(([x, , z, , yaw]) => { const at = new THREE.Vector3(x, 0, z + 0.11).applyAxisAngle(new THREE.Vector3(0, 1, 0), stand.yaw).add(new THREE.Vector3(stand.x, 0, stand.z)); return { bend: 0, matrix: new THREE.Matrix4().makeRotationY(stand.yaw + yaw).setPosition(at) }; });

/* ---------- him ---------- */
const visible = (o) => !o || (o.visible && visible(o.parent));
export const fixed = {}; // what never changes: triangles, colours, the cloth's own coordinates
/* pose: as in devDay, with `up` (how far off the floor), `taps`, and `slides` (places, or worn) */
export function snapshot(pose) {
  him.apply(pose, [0, 0], pose.breath ?? 0); him.curl(pose.taps ?? (() => 0)); him.dressed(pose.specs ?? 1, pose.hands); him.eyes(pose.lids ?? 0, ...(pose.gaze ?? [0, 0]));
  him.group.position.set(pose.x, pose.up ?? 0, pose.z); him.group.rotation.y = pose.yaw; him.group.updateMatrixWorld(true);
  const parts = {};
  meshes.forEach((mesh, i) => {
    if (!visible(mesh)) return;
    const name = NAMES[i], { position, color, along, shut: lid, skinIndex, skinWeight } = mesh.geometry.attributes, n = position.count, p = new Float32Array(n * 3);
    if (mesh.isSkinnedMesh) mesh.skeleton.update();
    for (let k = 0; k < n; k++) {
      v.fromBufferAttribute(position, k);
      if (lid && pose.lids > 0 && shut.fromBufferAttribute(lid, k).lengthSq() > 0) { // a lid slides round the ball
        const eye = meshes[5].position; ball.set(Math.abs(eye.x) * Math.sign(v.x), eye.y, eye.z); open.copy(v).sub(ball); shut.add(open);
        const far = THREE.MathUtils.lerp(open.length(), shut.length(), pose.lids); v.copy(open.lerp(shut, pose.lids).normalize().multiplyScalar(far)).add(ball);
      }
      if (mesh.isSkinnedMesh) {
        w.set(0, 0, 0); let sum = 0;
        for (let j = 0; j < 4; j++) { const q = skinWeight.getComponent(k, j); if (!q) continue; sum += q; w.addScaledVector(ball.copy(v).applyMatrix4(m.fromArray(mesh.skeleton.boneMatrices, skinIndex.getComponent(k, j) * 16)), q); }
        v.copy(w.divideScalar(sum));
      }
      v.applyMatrix4(mesh.matrixWorld).divideScalar(U); p[k * 3] = v.x; p[k * 3 + 1] = -v.z; p[k * 3 + 2] = v.y;
    }
    parts[name] = p;
    if (fixed[name]) return;
    const f = (fixed[name] = {});
    if (along) f.points = [...mesh.geometry.attributes.edge.array].findIndex((e, k) => k % 2 === 1 && e === 1) / 4 + 0.75; // points in one strand
    else f.index = new Uint32Array(mesh.geometry.index.array);
    if (color) { f.color = new Float32Array(n * color.itemSize); for (let k = 0; k < f.color.length; k++) f.color[k] = color.normalized ? color.array[k] / 255 : color.array[k]; f.channels = color.itemSize; }
    if (mesh.isSkinnedMesh) { f.rest = Float32Array.from(position.array, (x) => x / U); f.arm = Float32Array.from({ length: n }, (_, k) => [0, 1, 2, 3].reduce((sum, j) => sum + (arms.has(skinIndex.getComponent(k, j)) ? skinWeight.getComponent(k, j) : 0), 0)); }
  });
  const s = shoes(pose.slides ?? worn(pose));
  for (const k in s) { parts[k] = new Float32Array(s[k].position); fixed[k] ??= { index: new Uint32Array(s[k].index), ...(s[k].uv && { uv: new Float32Array(s[k].uv) }) }; }
  const joints = him.joints().map((j) => Object.fromEntries(Object.entries(j).map(([k, [x, y, z]]) => { v.set(x, y, z).applyMatrix4(him.group.matrixWorld).divideScalar(U); return [k, [v.x, -v.z, v.y]]; })));
  return { parts, joints };
}

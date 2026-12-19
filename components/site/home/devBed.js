import * as THREE from "three";
import { weave } from "./devBody";
import { BED } from "./devDay";

/* The bed, its duvet (a live surface that follows the body under it), and
   the nightstand lamp. The head end is at -x. */

const HALF = 0.885; // half the mattress width
const FOOT = 2.14, TOP = BED.top;
const step = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function createBed({ add, mat, box, cyl }) {
  const bed = new THREE.Group();
  const fabric = mat(0x1f3d30, { roughness: 0.95, bumpMap: weave(6, false), bumpScale: 1.2 });
  const linen = mat(0xf1f4f1, { roughness: 0.9 });
  const { z } = BED;

  add(bed, box(4.32, 0.3, 1.9, 0.06), fabric, 0, 0.32, z);
  for (const x of [-1.95, 1.95]) for (const s of [-1, 1]) add(bed, cyl(0.045, 0.035, 0.2), 0x2b211a, x, 0.1, z + 0.75 * s);
  add(bed, box(4.2, 0.3, 1.77, 0.1), linen, 0, TOP - 0.15, z);
  /* channelled headboard */
  for (let i = 0; i < 7; i++) add(bed, box(0.17, 1.36, 0.285, 0.07), fabric, -2.2, 0.85, z + (i - 3) * 0.275);

  /* pillow, dented where his head goes */
  const pillow = new THREE.SphereGeometry(1, 64, 40);
  const pos = pillow.attributes.position;
  const soft = (v, k) => Math.sign(v) * Math.abs(v) ** k;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), w = pos.getZ(i);
    const r = Math.hypot(x, w) || 1, a = Math.atan2(w, x);
    const square = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) ** 0.72;
    const dent = y > 0 ? 0.5 * Math.exp(-((x * 1.3) ** 2 + (w * 2.1) ** 2)) : 0;
    const h = soft(y, 0.85) * (1 - 0.25 * r ** 6) * (1 - dent);
    pos.setXYZ(i, x * square * 0.38 + 0.008 * Math.sin(w * 14), h * 0.27, w * square * 0.66 + 0.008 * Math.sin(x * 12));
  }
  pillow.computeVertexNormals();
  add(bed, pillow, linen, -1.62, TOP + 0.2, z).rotation.z = 0.1;

  /* nightstand and lamp */
  const stand = new THREE.Group();
  stand.position.set(-2.5, 0, -1.72);
  add(stand, box(0.42, 0.46, 0.42, 0.03), 0xf6f8f7, 0, 0.36, 0);
  add(stand, box(0.34, 0.15, 0.012, 0.005), 0xe6ebe8, 0, 0.44, -0.212);
  add(stand, new THREE.SphereGeometry(0.016, 12, 10), 0x9aa39e, 0, 0.44, -0.226);
  for (const x of [-0.15, 0.15]) for (const w of [-0.15, 0.15]) add(stand, cyl(0.018, 0.014, 0.14), 0x2b211a, x, 0.07, w);
  add(stand, cyl(0.085, 0.095, 0.03), 0x9c7b4d, 0, 0.605, 0);
  add(stand, cyl(0.014, 0.014, 0.3), 0x9c7b4d, 0, 0.75, 0);
  const shade = mat(0xf5e6cd, { roughness: 0.9, side: THREE.DoubleSide, emissive: 0xffb765, emissiveIntensity: 0 });
  add(stand, new THREE.CylinderGeometry(0.11, 0.175, 0.23, 40, 1, true), shade, 0, 0.94, 0).castShadow = false;
  bed.add(stand);
  const lamp = new THREE.PointLight(0xffb468, 0, 7, 1.6);
  lamp.position.set(-2.42, 1.12, -1.68);
  bed.add(lamp);

  /* ----- duvet ----- */
  const NU = 88, NV = 64;
  const duvet = new THREE.PlaneGeometry(1, 1, NU, NV);
  const p = duvet.attributes.position, uv = duvet.attributes.uv;
  duvet.setAttribute("color", new THREE.BufferAttribute(new Float32Array(p.count * 3), 3));
  const green = new THREE.Color(0x1c7a50), hem = new THREE.Color(0xeef4f0), tint = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    tint.copy(green).lerp(hem, step(0.885, 0.9, uv.getX(i)));
    duvet.attributes.color.setXYZ(i, tint.r, tint.g, tint.b);
  }
  const cover = add(bed, duvet, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, bumpMap: weave(10, false), bumpScale: 1.2,
  }));
  cover.frustumCulled = false;
  cover.userData.live = true;

  /* edge: where the turned-down edge lies (x); legs, body: how much of him
     is underneath, 0 → 1 */
  let still = "";
  const update = ({ edge, legs, body, breath }) => {
    const now = [edge, legs, body, body && breath].map((v) => v.toFixed(4)).join();
    if (now === still) return;
    still = now;
    const length = FOOT - edge + 0.3;
    const bunch = step(-0.4, 1.4, edge);
    for (let i = 0; i < p.count; i++) {
      const u = uv.getX(i), c = (uv.getY(i) * 2 - 1) * (HALF + 0.34);
      const d = u * length;
      const x = d < 0.3 ? FOOT + 0.03 : FOOT + 0.03 - (d - 0.3);
      let y = TOP + 0.045 - Math.max(0, 0.3 - d);
      const over = Math.abs(c) - HALF;
      const w = over > 0 ? Math.sign(c) * (HALF + 0.035 + 0.02 * Math.sin(x * 11)) : c;
      const inside = step(0, 0.22, -over) * step(0.28, 0.6, d);
      const a = Math.abs(w);
      const shin = step(0.1, 1.75, x);
      const limbs = legs * step(-0.3, 0.0, x) * (0.62 - 0.24 * shin + 0.3 * Math.exp(-(((x - 1.8) / 0.22) ** 2))) * (1 - step(0.42, 0.74, a)) * (1 - step(1.95, 2.12, x));
      const chest = body * (1 - step(0.05, 0.45, x)) * (0.66 + breath) * (1 - step(0.5, 0.84, a));
      y += inside * Math.max(limbs, chest, 0);
      y += inside * (0.014 * Math.sin(x * 9 + w * 4) + 0.012 * Math.sin(w * 13 - x * 5) + 0.01 * Math.sin(x * 21 + w * 9));
      y += inside * bunch * (0.1 + 0.075 * Math.sin(x * 19 + 1.6 * Math.sin(w * 3.1)) + 0.03 * Math.sin(x * 33 + w * 6));
      if (over > 0) y = Math.min(y, TOP + 0.03) - over * (1 + 0.06 * Math.sin(x * 8));
      y -= 0.06 * step(0.975, 1, u) * (over > 0 ? 0 : 1);
      p.setXYZ(i, x + 0.02 * bunch * Math.sin(w * 7), y, z + w);
    }
    p.needsUpdate = true;
    duvet.computeVertexNormals();
  };

  return {
    bed,
    update,
    light: (v) => {
      lamp.intensity = v * 5;
      shade.emissiveIntensity = v * 1.1;
    },
  };
}

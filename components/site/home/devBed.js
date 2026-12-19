import * as THREE from "three";
import { createBedside } from "./devBedside";
import { creases, weave } from "./devCloth";
import { BED } from "./devDay";

/* The bed, its duvet (a live surface that follows the body under it), and
   the table beside it. It stands along the wall, head end at -x. */

const HALF = 0.885; // half the mattress width
const FOOT = 2.14, TOP = BED.top;
const step = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function createBed({ add, mat, box, cyl, font }) {
  const bed = new THREE.Group();
  const fabric = mat(0x1f3d30, { roughness: 0.95, bumpMap: weave(6, false), bumpScale: 1.2 });
  const linen = mat(0xf1f2ee, { roughness: 0.95, bumpMap: creases(1, 1), bumpScale: 1.6 });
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

  const bedside = createBedside({ add, mat, box, cyl, font });
  bed.add(bedside.table);

  /* ----- duvet ----- */
  const NU = 150, NV = 100;
  const duvet = new THREE.PlaneGeometry(1, 1, NU, NV);
  const p = duvet.attributes.position, uv = duvet.attributes.uv;
  duvet.setAttribute("color", new THREE.BufferAttribute(new Float32Array(p.count * 3), 3));
  const green = new THREE.Color(0x1c7a50), hem = new THREE.Color(0xeef4f0), tint = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    tint.copy(green).lerp(hem, step(0.885, 0.9, uv.getX(i)));
    duvet.attributes.color.setXYZ(i, tint.r, tint.g, tint.b);
  }
  const cover = add(bed, duvet, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.92, side: THREE.DoubleSide, bumpMap: creases(1.8, 1.5), bumpScale: 5,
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
      /* long folds, from the hips outward */
      y += inside * (0.02 * Math.sin(x * 5.2 + w * 3.1 + 0.8 * Math.sin(w * 4)) + 0.013 * Math.sin(w * 9.5 - x * 4.2) + 0.006 * Math.sin(x * 15 + w * 8));
      /* pushed down the bed it heaps: round backs, narrow valleys, none alike */
      const along = x * 8.2 + 0.9 * Math.sin(w * 2.6 + 0.5) + 0.5 * Math.sin(w * 5.3), heap = Math.abs(Math.sin(along)) ** 0.72;
      const uneven = 0.72 + 0.28 * Math.sin(w * 3.7 + Math.floor(along / Math.PI) * 2.1);
      y += inside * bunch * (0.05 + 0.15 * heap * uneven + 0.016 * Math.sin(w * 11 + x * 7));
      if (over > 0) y = Math.min(y, TOP + 0.03) - over * (1 + 0.06 * Math.sin(x * 8));
      y -= 0.06 * step(0.975, 1, u) * (over > 0 ? 0 : 1);
      p.setXYZ(i, x + 0.02 * bunch * Math.sin(w * 7), y, z + w);
    }
    p.needsUpdate = true;
    duvet.computeVertexNormals();
  };

  return { bed, parts: bedside.parts, update, light: bedside.light, clock: bedside.tell };
}

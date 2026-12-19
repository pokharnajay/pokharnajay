import * as THREE from "three";
import { createBedside } from "./devBedside";
import { creases, weave } from "./devCloth";
import { BED } from "./devDay";
import { createDuvet } from "./devDuvet";

/* The bed with its duvet, and the table beside it. It stands along the wall, head end at -x. */

const TOP = BED.top;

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
  add(bed, pillow, linen, -1.62, TOP + 0.16, z).rotation.z = 0.1;

  const bedside = createBedside({ add, mat, box, cyl, font });
  bed.add(bedside.table);

  const duvet = createDuvet();
  const cover = add(bed, duvet.geometry, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.92, side: THREE.DoubleSide, bumpMap: creases(1.8, 1.5), bumpScale: 3.4,
  }), 0, 0, z);
  cover.frustumCulled = false;
  cover.userData.live = true;

  return { bed, parts: bedside.parts, cover: duvet.update, light: bedside.light, clock: bedside.tell };
}

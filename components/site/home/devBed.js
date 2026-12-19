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
  add(bed, pillow, linen, -1.62, TOP + 0.16, z).rotation.z = 0.1;

  const bedside = createBedside({ add, mat, box, cyl, font });
  bed.add(bedside.table);

  /* ----- duvet -----
     A sheet of points laid over whatever is under it: his legs and body as a
     few rounded limbs. It drapes between them, gives way under his arms, and
     heaps at the foot of the bed when he throws it off. */
  const NU = 120, NV = 84, ROW = NU + 1;
  const duvet = new THREE.PlaneGeometry(1, 1, NU, NV);
  const p = duvet.attributes.position, uv = duvet.attributes.uv, normal = duvet.attributes.normal;
  duvet.setAttribute("color", new THREE.BufferAttribute(new Float32Array(p.count * 3), 3));
  const green = new THREE.Color(0x1c7a50), hem = new THREE.Color(0xeef4f0), tint = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    tint.copy(green).lerp(hem, step(0.885, 0.9, uv.getX(i)));
    duvet.attributes.color.setXYZ(i, tint.r, tint.g, tint.b);
  }
  const cover = add(bed, duvet, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.92, side: THREE.DoubleSide, bumpMap: creases(1.8, 1.5), bumpScale: 3.4,
  }));
  cover.frustumCulled = false;
  cover.userData.live = true;

  const LAID = TOP + 0.045, THICK = 0.035;
  const X = new Float32Array(ROW), W = new Float32Array(NV + 1), Y = new Float32Array(p.count), under = new Float32Array(p.count);
  /* the nearest point of a limb to (x, w) from above: t along it, d away */
  let t = 0, d = 0;
  const nearestOn = ([ax, , aw, bx, , bw], x, w) => {
    const ux = bx - ax, uw = bw - aw, l = ux * ux + uw * uw;
    t = l < 1e-6 ? 0 : Math.max(0, Math.min(1, ((x - ax) * ux + (w - aw) * uw) / l));
    d = Math.hypot(x - ax - ux * t, w - aw - uw * t);
  };

  /* edge: where its turned-down edge lies (x); below and above: the limbs it
     covers and those that lie on it, each [x, y, z, x, y, z, radius, radius]
     with z from the middle of the bed */
  let still = "";
  const update = ({ edge, below, above }) => {
    const now = `${edge.toFixed(3)}|${[...below, ...above].map((l) => l.map((v) => v.toFixed(3)).join()).join("|")}`;
    if (now === still) return;
    still = now;
    const length = FOOT - edge + 0.3, bunch = step(0.5, 1.36, edge);
    for (let i = 0; i < ROW; i++) {
      const along = (i / NU) * length;
      X[i] = FOOT + 0.03 - Math.max(0, along - 0.3);
    }
    for (let j = 0; j <= NV; j++) W[j] = (1 - (2 * j) / NV) * (HALF + 0.34);

    /* what holds it up, with the cloth falling away steeply beside it */
    for (let j = 0; j <= NV; j++) for (let i = 0; i < ROW; i++) {
      const k = j * ROW + i, x = X[i], w = Math.max(-HALF, Math.min(HALF, W[j]));
      let top = LAID;
      for (const limb of below) {
        nearestOn(limb, x, w);
        const r = limb[6] + (limb[7] - limb[6]) * t, e = d / r;
        if (e > 2.2) continue;
        const y = limb[1] + (limb[4] - limb[1]) * t + THICK + (e < 0.8 ? r * Math.sqrt(1 - e * e) : r * (0.6 - 1.33 * (e - 0.8)));
        if (y > top) top = y;
      }
      under[k] = Y[k] = top;
    }
    /* pull it taut: it spans the hollows instead of lining them */
    for (let n = 0; n < 10; n++) for (let j = 1; j < NV; j++) for (let i = 1; i < NU; i++) {
      const k = j * ROW + i, mean = (Y[k - 1] + Y[k + 1] + Y[k - ROW] + Y[k + ROW]) / 4;
      Y[k] = Math.max(under[k], mean);
    }
    /* and round off what is left of any peak */
    for (let n = 0; n < 2; n++) for (let j = 1; j < NV; j++) for (let i = 1; i < NU; i++) {
      const k = j * ROW + i;
      Y[k] = Math.max(Y[k], 0.5 * Y[k] + (Y[k - 1] + Y[k + 1] + Y[k - ROW] + Y[k + ROW]) / 8);
    }
    for (let j = 0; j <= NV; j++) for (let i = 0; i < ROW; i++) {
      const k = j * ROW + i, x = X[i], c = W[j], over = Math.abs(c) - HALF, along = (i / NU) * length;
      const w = over > 0 ? Math.sign(c) * (HALF + 0.035 + 0.02 * Math.sin(x * 11)) : c;
      const inside = step(0, 0.22, -over) * step(0.28, 0.6, along);
      let y = Y[k];
      /* long soft folds, from the hips outward; only ever upward, off his body */
      y += inside * (0.018 * (1 + Math.sin(x * 5.2 + w * 3.1 + 0.8 * Math.sin(w * 4))) + 0.009 * (1 + Math.sin(w * 9.5 - x * 4.2)));
      /* thrown down the bed it heaps in round folds, none alike */
      const fold = x * 10.5 + 1.2 * Math.sin(w * 2.3 + 0.5) + 0.55 * Math.sin(w * 5.1);
      y += inside * bunch * (0.05 + 0.13 * (0.5 + 0.5 * Math.sin(fold)) * (0.75 + 0.25 * Math.sin(w * 3.7 + x * 2.1)) + 0.02 * Math.sin(w * 8 + x * 5));
      if (along < 0.3) y = Math.min(y, LAID - (0.3 - along));
      if (over > 0) y = Math.min(y, LAID - 0.015) - over * (1 + 0.06 * Math.sin(x * 8));
      else if (i === NU) y = Math.max(under[k] - THICK * 0.6, y - 0.05);
      for (const limb of above) {
        nearestOn(limb, x, w);
        const r = limb[6] + (limb[7] - limb[6]) * t;
        if (d < r) y = Math.min(y, limb[1] + (limb[4] - limb[1]) * t - Math.sqrt(r * r - d * d));
      }
      p.setXYZ(k, x + 0.02 * bunch * Math.sin(w * 7), y, z + w);
    }
    /* which way each point faces, from its neighbours */
    const at = p.array;
    for (let j = 0; j <= NV; j++) for (let i = 0; i < ROW; i++) {
      const l = 3 * (j * ROW + Math.max(0, i - 1)), r = 3 * (j * ROW + Math.min(NU, i + 1)), u = 3 * (Math.max(0, j - 1) * ROW + i), v = 3 * (Math.min(NV, j + 1) * ROW + i);
      const ax = at[r] - at[l], ay = at[r + 1] - at[l + 1], az = at[r + 2] - at[l + 2], bx = at[u] - at[v], by = at[u + 1] - at[v + 1], bz = at[u + 2] - at[v + 2];
      const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, s = 1 / (Math.hypot(nx, ny, nz) || 1);
      normal.setXYZ(j * ROW + i, nx * s, ny * s, nz * s);
    }
    p.needsUpdate = normal.needsUpdate = true;
  };

  return { bed, parts: bedside.parts, update, light: bedside.light, clock: bedside.tell };
}

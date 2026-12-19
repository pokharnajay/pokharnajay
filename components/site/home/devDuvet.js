import * as THREE from "three";
import { BED } from "./devDay";

/* The duvet: a sheet of points laid over the real surface of whatever is
   under it. It spans the hollows between his legs, gives way under his arms,
   and heaps at the foot of the bed when he throws it off.
   Along the bed it is measured by x, across it from the middle. */

export const HALF = 0.885; // half the mattress width
const FOOT = 2.14, SIDE = HALF + 0.34; // how far it reaches either side, the last of it hanging
const NU = 120, NV = 84, ROW = NU + 1, N = ROW * (NV + 1);
const LAID = BED.top + 0.045, THICK = 0.035, STEEP = 1.5;
const step = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function createDuvet() {
  const geometry = new THREE.PlaneGeometry(1, 1, NU, NV);
  const { position: p, uv, normal } = geometry.attributes;
  const color = new THREE.BufferAttribute(new Float32Array(N * 3), 3);
  geometry.setAttribute("color", color);
  const green = new THREE.Color(0x1c7a50), hem = new THREE.Color(0xeef4f0), tint = new THREE.Color();
  for (let i = 0; i < N; i++) {
    tint.copy(green).lerp(hem, step(0.885, 0.9, uv.getX(i)));
    color.setXYZ(i, tint.r, tint.g, tint.b);
  }

  const X = new Float32Array(ROW), W = new Float32Array(NV + 1), under = new Float32Array(N), Y = new Float32Array(N), Z = new Float32Array(N), lid = new Float32Array(N);
  for (let j = 0; j <= NV; j++) W[j] = (1 - (2 * j) / NV) * SIDE;

  /* edge: where its turned-down edge lies; body: points on his clothes and
     feet, x, y, w each; arms: what lies on it, each [x, y, w, x, y, w,
     radius, radius] */
  const update = ({ edge, body, arms }) => {
    const length = FOOT - edge + 0.3, bunch = step(0.5, 1.36, edge), du = length / NU, dv = (2 * SIDE) / NV;
    for (let i = 0; i < ROW; i++) X[i] = FOOT + 0.03 - Math.max(0, i * du - 0.3);

    /* every point of him pushes up the few points of the sheet round it */
    under.fill(LAID);
    for (let n = 0; n < body.length; n += 3) {
      const y = body[n + 1] + THICK, i = Math.round((FOOT + 0.33 - body[n]) / du), j = Math.round((SIDE - body[n + 2]) / dv);
      if (y <= LAID || i > NU + 1 || i < 1 || j < 1 || j >= NV) continue;
      for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= Math.min(NU, i + 1); a++) if (y > under[b * ROW + a]) under[b * ROW + a] = y;
    }
    /* beside him it falls away steeply, never straight down */
    Y.set(under);
    const fu = STEEP * du, fv = STEEP * dv;
    for (let j = 0; j <= NV; j++) for (let i = 0; i < ROW; i++) {
      const k = j * ROW + i;
      if (i && Y[k - 1] - fu > Y[k]) Y[k] = Y[k - 1] - fu;
      if (j && Y[k - ROW] - fv > Y[k]) Y[k] = Y[k - ROW] - fv;
    }
    for (let j = NV; j >= 0; j--) for (let i = NU; i >= 0; i--) {
      const k = j * ROW + i;
      if (i < NU && Y[k + 1] - fu > Y[k]) Y[k] = Y[k + 1] - fu;
      if (j < NV && Y[k + ROW] - fv > Y[k]) Y[k] = Y[k + ROW] - fv;
    }
    /* pulled taut, it spans the hollows instead of lining them */
    for (let n = 0; n < 12; n++) for (let j = 1; j < NV; j++) for (let i = 1; i < ROW; i++) {
      const k = j * ROW + i, mean = (Y[k - 1] + Y[i < NU ? k + 1 : k] + Y[k - ROW] + Y[k + ROW]) / 4;
      Y[k] = Math.max(under[k], mean);
    }
    /* and what is left of any peak is rounded off */
    for (let n = 0; n < 3; n++) for (let j = 1; j < NV; j++) for (let i = 1; i < NU; i++) {
      const k = j * ROW + i;
      Y[k] = Math.max(under[k] - THICK * 0.4, 0.5 * Y[k] + (Y[k - 1] + Y[k + 1] + Y[k - ROW] + Y[k + ROW]) / 8);
    }

    for (let j = 0; j <= NV; j++) for (let i = 0; i < ROW; i++) {
      const k = j * ROW + i, x = X[i], c = W[j], over = Math.abs(c) - HALF, down = i * du;
      const w = over > 0 ? Math.sign(c) * (HALF + 0.035 + 0.02 * Math.sin(x * 11)) : c;
      const inside = step(0, 0.22, -over) * step(0.28, 0.6, down);
      let y = Y[k];
      /* long soft folds, from the hips outward; only ever upward, off his body */
      y += inside * (0.018 * (1 + Math.sin(x * 5.2 + w * 3.1 + 0.8 * Math.sin(w * 4))) + 0.009 * (1 + Math.sin(w * 9.5 - x * 4.2)));
      /* thrown down the bed it heaps in round folds, none alike */
      const fold = x * 10.5 + 1.2 * Math.sin(w * 2.3 + 0.5) + 0.55 * Math.sin(w * 5.1);
      y += inside * bunch * (0.05 + 0.13 * (0.5 + 0.5 * Math.sin(fold)) * (0.75 + 0.25 * Math.sin(w * 3.7 + x * 2.1)) + 0.02 * Math.sin(w * 8 + x * 5));
      if (down < 0.3) y = Math.min(y, LAID - (0.3 - down));
      if (over > 0) y = Math.min(y, LAID - 0.015) - over * (1 + 0.06 * Math.sin(x * 8));
      else if (i === NU) y = Math.max(under[k] - THICK * 0.6, y - 0.05);
      /* his arms press it down: by how much, and within what reach */
      lid[k] = Infinity;
      if (over <= 0 && down >= 0.3) {
        for (const [ax, ay, aw, bx, by, bw, ra, rb] of arms) {
          const ux = bx - ax, uw = bw - aw, l = ux * ux + uw * uw, t = l < 1e-6 ? 0 : Math.max(0, Math.min(1, ((x - ax) * ux + (w - aw) * uw) / l));
          const d = Math.hypot(x - ax - ux * t, w - aw - uw * t), r = ra + (rb - ra) * t;
          if (d < r * 1.8) lid[k] = Math.min(lid[k], ay + (by - ay) * t + (d < r ? -Math.sqrt(r * r - d * d) : 2.5 * (d - r)));
        }
        y = Math.max(Math.min(y, lid[k]), under[k] - THICK * 0.7); // but never through him
      }
      Z[k] = y;
      p.setXYZ(k, x + 0.02 * bunch * Math.sin(w * 7), y, w);
    }
    /* no hard creases round the arms */
    for (let n = 0; n < 3; n++) for (let j = 1; j < NV; j++) for (let i = 1; i < ROW; i++) {
      const k = j * ROW + i;
      if (lid[k] === Infinity) continue;
      const soft = 0.4 * Z[k] + 0.15 * (Z[k - 1] + Z[i < NU ? k + 1 : k] + Z[k - ROW] + Z[k + ROW]);
      Z[k] = Math.max(under[k] - THICK * 0.7, Math.min(lid[k] + 0.012, soft));
      p.array[3 * k + 1] = Z[k];
    }
    /* which way each point faces, from its neighbours */
    const at = p.array;
    for (let j = 0; j <= NV; j++) for (let i = 0; i < ROW; i++) {
      const l = 3 * (j * ROW + Math.max(0, i - 1)), r = 3 * (j * ROW + Math.min(NU, i + 1)), u = 3 * (Math.max(0, j - 1) * ROW + i), v = 3 * (Math.min(NV, j + 1) * ROW + i);
      const ax = at[r] - at[l], ay = at[r + 1] - at[l + 1], az = at[r + 2] - at[l + 2], bx = at[u] - at[v], by = at[u + 1] - at[v + 1], bz = at[u + 2] - at[v + 2];
      /* at the corners it hangs straight both ways, and there only the lean outward says which way it faces */
      const nx = ay * bz - az * by + (i * du < 0.3 ? 2e-5 : 0), ny = az * bx - ax * bz + 2e-6, nz = ax * by - ay * bx + (Math.abs(W[j]) > HALF ? Math.sign(W[j]) * 2e-5 : 0), s = 1 / Math.hypot(nx, ny, nz);
      normal.setXYZ(j * ROW + i, nx * s, ny * s, nz * s);
    }
    p.needsUpdate = normal.needsUpdate = true;
  };

  return { geometry, update };
}

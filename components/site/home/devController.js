import * as THREE from "three";
import { psMark } from "./devConsole";

/* A PS5 (DualSense) controller. The shell is one sculpted volume (a signed
   distance field turned into a mesh), so the body swells, the grips drop and
   arch under it, and every control sits on the curved surface. The black
   centre and inner grips are painted by a shader, for crisp edges. +x is the
   player's right, +z points toward the player, and it rests on y = 0. */

export const PS_BLUE = 0x0070cc;

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* ---------- the shell's shape ---------- */

const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const roundBox = (x, y, z, hx, hy, hz, r) => {
  const qx = Math.abs(x) - hx + r, qy = Math.abs(y) - hy + r, qz = Math.abs(z) - hz + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
};
const taper = (x, y, z, a, ra, b, rb) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) / (bx * bx + by * by + bz * bz)));
  return Math.hypot(x - a[0] - bx * t, y - a[1] - by * t, z - a[2] - bz * t) - (ra + (rb - ra) * t);
};

function shell(x, y, z) {
  const ax = Math.abs(x);
  let d = roundBox(x, y - 0.172, z + 0.108, 0.37, 0.074, 0.13, 0.062);
  d = smin(d, roundBox(x, y - 0.158, z - 0.015, 0.25, 0.064, 0.11, 0.055), 0.05);
  /* the round shoulders that carry the d-pad and face buttons */
  d = smin(d, (Math.hypot((ax - 0.325) / 0.155, (y - 0.172) / 0.092, (z + 0.082) / 0.155) - 1) * 0.092, 0.05);
  /* grips: down and back toward the hands */
  d = smin(d, taper(ax, y, z, [0.34, 0.165, -0.06], 0.125, [0.425, 0.115, 0.16], 0.094), 0.055);
  d = smin(d, taper(ax, y, z, [0.425, 0.115, 0.16], 0.094, [0.47, 0.064, 0.355], 0.062), 0.03);
  return d;
}

/* Height of the top surface, and the way it faces, at a point on the plan. */
function topAt(x, z) {
  let y = 0.45;
  while (y > 0 && shell(x, y, z) > 0.001) y -= 0.0015;
  return y;
}
function normalAt(x, y, z) {
  const e = 0.004;
  return V(
    shell(x + e, y, z) - shell(x - e, y, z),
    shell(x, y + e, z) - shell(x, y - e, z),
    shell(x, y, z + e) - shell(x, y, z - e),
  ).normalize();
}

/* Surface nets: one smooth vertex per grid cell that the surface crosses. */
function meshFrom(sdf, min, max, cell) {
  const n = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / cell) + 1);
  const [nx, ny, nz] = n;
  const at = (i, j, k) => i + nx * (j + ny * k);
  const values = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) values[at(i, j, k)] = sdf(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell);

  const index = new Int32Array(nx * ny * nz).fill(-1);
  const points = [], normals = [], faces = [];
  const corner = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let inside = 0;
        for (let c = 0; c < 8; c++) {
          corner[c] = values[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))];
          if (corner[c] < 0) inside++;
        }
        if (inside === 0 || inside === 8) continue;
        let sx = 0, sy = 0, sz = 0, count = 0;
        for (let c = 0; c < 8; c++)
          for (const bit of [1, 2, 4]) {
            if (c & bit) continue;
            const a = corner[c], b = corner[c | bit];
            if (a < 0 === b < 0) continue;
            const t = a / (a - b);
            sx += (c & 1) + (bit === 1 ? t : 0);
            sy += ((c >> 1) & 1) + (bit === 2 ? t : 0);
            sz += (c >> 2) + (bit === 4 ? t : 0);
            count++;
          }
        const x = min[0] + (i + sx / count) * cell, y = min[1] + (j + sy / count) * cell, z = min[2] + (k + sz / count) * cell;
        index[at(i, j, k)] = points.length / 3;
        points.push(x, y, z);
        normalAt(x, y, z).toArray(normals, normals.length);
      }

  /* a quad around every grid edge that changes sign */
  const step = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++)
        for (let axis = 0; axis < 3; axis++) {
          const a = values[at(i, j, k)] < 0;
          const next = step[axis];
          if (a === values[at(i + next[0], j + next[1], k + next[2])] < 0) continue;
          const u = step[(axis + 1) % 3], v = step[(axis + 2) % 3];
          const q = [[1, 1], [0, 1], [0, 0], [1, 0]].map(([du, dv]) =>
            index[at(i - du * u[0] - dv * v[0], j - du * u[1] - dv * v[1], k - du * u[2] - dv * v[2])]);
          if (q.includes(-1)) continue;
          if (!a) q.reverse();
          faces.push(q[0], q[1], q[2], q[0], q[2], q[3]);
        }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(faces);
  return geo;
}

/* White shell with the black centre section and inner faces of the grips. */
function shellMaterial() {
  const material = new THREE.MeshStandardMaterial({ color: 0xf3f4f7, roughness: 0.4, shadowSide: THREE.FrontSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.dark = { value: new THREE.Color(0x15161a) };
    shader.vertexShader = "varying vec3 vShell;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvShell = position;");
    shader.fragmentShader = "uniform vec3 dark;\nvarying vec3 vShell;\n" + shader.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
      float ax = abs(vShell.x), z = vShell.z;
      float grip = z < 0.16 ? mix(0.34, 0.425, clamp((z + 0.06) / 0.22, 0.0, 1.0)) : mix(0.425, 0.47, (z - 0.16) / 0.2);
      float inner = z < 0.06 ? 0.262 : min(grip - 0.034, 0.262 + (z - 0.06) * 0.9);
      float upper = mix(-0.05, 0.015, smoothstep(0.15, 0.27, ax));
      float black = smoothstep(-0.003, 0.003, z - upper) * smoothstep(-0.003, 0.003, inner - ax);
      diffuseColor.rgb = mix(diffuseColor.rgb, dark, black);`,
    );
  };
  return material;
}

/* ---------- printed marks ---------- */

function symbol(kind) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 96;
  const c = canvas.getContext("2d");
  c.strokeStyle = c.fillStyle = "#4a505b";
  c.lineWidth = 7;
  c.lineJoin = "round";
  c.beginPath();
  if (kind === "arrow") {
    c.moveTo(48, 28);
    c.lineTo(66, 60);
    c.lineTo(30, 60);
    c.fill();
  } else {
    if (kind === "triangle") {
      c.moveTo(48, 20);
      c.lineTo(76, 68);
      c.lineTo(20, 68);
      c.closePath();
    } else if (kind === "circle") c.arc(48, 48, 26, 0, Math.PI * 2);
    else if (kind === "square") c.rect(24, 24, 48, 48);
    else {
      c.moveTo(25, 25);
      c.lineTo(71, 71);
      c.moveTo(71, 25);
      c.lineTo(25, 71);
    }
    c.stroke();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
}

export function createController({ add, mat, cyl, box }) {
  const pad = new THREE.Group();
  const white = mat(0xf3f4f7, { roughness: 0.38 });
  const black = mat(0x15161a, { roughness: 0.42 });
  const rubber = mat(0x1e2026, { roughness: 0.9 });
  const clear = mat(0xcfd3db, { roughness: 0.08 });
  const blue = new THREE.MeshBasicMaterial({ color: PS_BLUE });

  add(pad, meshFrom(shell, [-0.6, -0.01, -0.3], [0.6, 0.3, 0.45], 0.0115), shellMaterial());

  /* stands a control on the surface, tilted to match it */
  const mount = (x, z, lift = 0) => {
    const y = topAt(x, z);
    const group = new THREE.Group();
    const n = normalAt(x, y, z);
    group.position.set(x, y, z).addScaledVector(n, lift);
    group.quaternion.setFromUnitVectors(V(0, 1, 0), n);
    pad.add(group);
    return group;
  };
  const print = (parent, material, size, y, z = 0) => {
    const mark = add(parent, new THREE.PlaneGeometry(size, size), material, 0, y, z);
    mark.rotation.x = -Math.PI / 2;
    mark.castShadow = false;
  };

  /* touchpad: a raised pane following the curve, rimmed, lit down both sides */
  const pane = (u, v, lift) => {
    const s = 2 * u - 1;
    const half = 0.2 - 0.052 * v * v;
    const x = s * half;
    const z = -0.232 + v * 0.184 + 0.014 * s ** 6 * (v < 0.5 ? 1 - 2 * v : 1 - 2 * v);
    return V(x, topAt(x, z) + lift, z);
  };
  const top = new THREE.PlaneGeometry(1, 1, 24, 16);
  const pos = top.attributes.position, uv = top.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const p = pane(uv.getX(i), 1 - uv.getY(i), 0.016);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  top.computeVertexNormals();
  add(pad, top, white);
  const edge = [];
  for (let i = 0; i < 16; i++) edge.push(pane(i / 16, 0, 0.01));
  for (let i = 0; i < 16; i++) edge.push(pane(1, i / 16, 0.01));
  for (let i = 0; i < 16; i++) edge.push(pane(1 - i / 16, 1, 0.01));
  for (let i = 0; i < 16; i++) edge.push(pane(0, 1 - i / 16, 0.01));
  add(pad, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge, true), 160, 0.0085, 8, true), white);
  for (const u of [-0.035, 1.035]) {
    const points = [];
    for (let i = 0; i <= 14; i++) points.push(pane(u, 0.04 + (i / 14) * 0.92, 0.008));
    add(pad, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 40, 0.0065, 8), blue).castShadow = false;
  }

  for (const s of [-1, 1]) {
    /* sticks: a socket, a stem and a dished rubber cap */
    const stick = mount(0.167 * s, 0.056);
    add(stick, new THREE.TorusGeometry(0.077, 0.014, 14, 48), black, 0, 0.004, 0).rotation.x = Math.PI / 2;
    add(stick, new THREE.SphereGeometry(0.066, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), black).scale.y = 0.55;
    stick.quaternion.identity();
    add(stick, cyl(0.026, 0.034, 0.07), black, 0, 0.055, 0);
    add(stick, cyl(0.064, 0.05, 0.026, 48), rubber, 0, 0.1, 0);
    add(stick, new THREE.TorusGeometry(0.052, 0.0135, 16, 48), rubber, 0, 0.114, 0).rotation.x = Math.PI / 2;

    /* create and options */
    const small = mount(0.236 * s, -0.176, 0.004);
    add(small, box(0.026, 0.016, 0.06, 0.008), clear).rotation.y = -0.2 * s;

    /* L1 and R1 wrap the back corners, L2 and R2 hang below them */
    add(pad, box(0.18, 0.058, 0.09, 0.028), black, 0.322 * s, 0.208, -0.218).rotation.set(-0.12, -0.14 * s, 0);
    add(pad, box(0.155, 0.095, 0.1, 0.04), black, 0.322 * s, 0.128, -0.228).rotation.set(0.22, -0.14 * s, 0);
  }

  /* d-pad */
  for (const [dx, dz, turn] of [[0, -1, 0], [-1, 0, 1], [0, 1, 2], [1, 0, 3]]) {
    const key = mount(-0.322 + dx * 0.058, -0.078 + dz * 0.058, 0.006);
    const cap = new THREE.Group();
    cap.rotation.y = (turn * Math.PI) / 2;
    add(cap, box(0.05, 0.022, 0.066, 0.011), clear, 0, 0, 0);
    print(cap, symbol("arrow"), 0.04, 0.0125, -0.006);
    key.add(cap);
  }
  /* face buttons with their symbols */
  [["triangle", 0, -1], ["circle", 1, 0], ["cross", 0, 1], ["square", -1, 0]].forEach(([kind, dx, dz]) => {
    const button = mount(0.322 + dx * 0.072, -0.078 + dz * 0.072, 0.008);
    add(button, cyl(0.035, 0.039, 0.024, 40), clear);
    add(button, new THREE.SphereGeometry(0.035, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), clear, 0, 0.012, 0).scale.y = 0.14;
    print(button, symbol(kind), 0.055, 0.0178);
  });

  /* speaker holes, PS button, mute */
  for (let i = -3; i <= 3; i++)
    for (let k = 0; k < 2; k++) add(mount(i * 0.0145, -0.022 + k * 0.015, 0.001), cyl(0.0042, 0.0042, 0.004, 8), rubber);
  const home = psMark("#d9dce2", 0.062);
  home.rotation.x = -Math.PI / 2;
  home.position.y = 0.006;
  mount(0, 0.047).add(home);
  add(mount(0, 0.098, 0.004), box(0.052, 0.012, 0.016, 0.005), rubber);

  /* USB-C on the back edge */
  add(pad, box(0.046, 0.018, 0.012, 0.006), black, 0, 0.19, -0.237);
  return pad;
}

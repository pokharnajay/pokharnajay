import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/* The body under the head: hoodie torso and sleeves with fabric folds, hands
   with jointed fingers that type, and jeans. */

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const bump = (u, at, width) => Math.exp(-(((u - at) / width) ** 2));

/* A tube through `points` whose radius follows radius(u), u running 0 → 1. */
function sweep(points, radius, along = 64, around = 24) {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, along, 1, around);
  const pos = geo.attributes.position;
  const centre = V(0, 0, 0), v = V(0, 0, 0);
  for (let i = 0; i < pos.count; i++) {
    const u = Math.floor(i / (around + 1)) / along;
    curve.getPointAt(u, centre);
    v.fromBufferAttribute(pos, i).sub(centre).multiplyScalar(radius(u, ((i % (around + 1)) / around) * Math.PI * 2)).add(centre);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/* Linear steps between radius stops along a limb. */
const stops = (list) => (u) => {
  const x = u * (list.length - 1);
  const i = Math.min(list.length - 2, Math.floor(x));
  return list[i] + (list[i + 1] - list[i]) * (x - i);
};

/* Grain for cloth and denim, used as a bump map. */
function weave(repeat, twill) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const n = ((Math.sin(x * 127.1 + y * 311.7) * 43758.5453) % 1 + 1) % 1;
      const line = twill ? ((x + y) % 4 < 2 ? 45 : 0) : (x % 3 === 0 ? 35 : 0);
      const g = 90 + n * 110 + line;
      ctx.fillStyle = `rgb(${g},${g},${g})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  return tex;
}

function torsoGeometry() {
  const profile = new THREE.SplineCurve(
    [[0.33, 0.98], [0.41, 1.06], [0.385, 1.3], [0.41, 1.55], [0.485, 1.8], [0.505, 1.93], [0.42, 2.07], [0.25, 2.165], [0.14, 2.2]]
      .map(([x, y]) => new THREE.Vector2(x, y)),
  );
  const geo = new THREE.LatheGeometry(profile.getPoints(90), 96);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const a = Math.atan2(x, z);
    const fold = 0.014 * Math.sin(y * 42 + 3.2 * Math.sin(a * 3)) * bump(y, 1.22, 0.17)
      + 0.008 * Math.sin(a * 9 + y * 17) * bump(y, 1.55, 0.3);
    const r = Math.hypot(x, z) || 1;
    pos.setXYZ(i, x * (1 + fold / r), y, z * (1 + fold / r) * 0.68);
  }
  geo.computeVertexNormals();
  return geo;
}

/* One hand, built along +z from the wrist; `s` is which side of the body. */
function hand({ add, skin, nail }, s) {
  const group = new THREE.Group();

  const palm = new THREE.SphereGeometry(1, 48, 32);
  const pos = palm.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const knuckles = y > 0 ? 0.009 * bump(z, 0.6, 0.25) * (0.5 + 0.5 * Math.cos(x * Math.PI * 4)) : 0;
    pos.setXYZ(i, x * (0.062 + 0.014 * z), y * 0.034 * (1 - 0.22 * z) + knuckles, 0.068 + z * 0.08);
  }
  palm.computeVertexNormals();
  add(group, palm, skin);
  add(group, sweep([V(0, 0, -0.08), V(0, 0, -0.02), V(0, -0.002, 0.04)], (u) => 0.045 + 0.008 * u, 12), skin).scale.y = 0.85;

  const finger = (points, r) => {
    const parts = [
      sweep(points, (u) => r * (1 - 0.3 * u + 0.09 * bump(u, 0.42, 0.06) + 0.07 * bump(u, 0.72, 0.05)), 24, 16),
      new THREE.SphereGeometry(r * 0.7, 16, 12).translate(...points[points.length - 1].toArray()),
      new THREE.SphereGeometry(r, 16, 12).translate(...points[0].toArray()),
    ];
    const merged = mergeGeometries(parts);
    parts.forEach((p) => p.dispose());
    return merged;
  };

  const fingers = [[0.118, 0.019], [0.132, 0.0195], [0.122, 0.0185], [0.098, 0.0165]].map(([length, r], i) => {
    const f = new THREE.Group();
    f.position.set((-0.046 + i * 0.031) * s, 0.004, 0.128 - Math.abs(i - 1) * 0.006);
    const points = [V(0, 0, 0), V(0, -0.004, length * 0.45), V(0, -0.022, length * 0.76), V(0, -0.05, length * 0.93)];
    add(f, finger(points, r), skin);
    const tip = add(f, new THREE.SphereGeometry(r * 0.6, 14, 10), nail, 0, -0.035, length * 0.89);
    tip.scale.set(0.95, 0.4, 1.35);
    tip.rotation.x = 0.75;
    group.add(f);
    return f;
  });

  add(group, finger([V(-0.05 * s, -0.008, 0.035), V(-0.082 * s, -0.022, 0.085), V(-0.088 * s, -0.045, 0.135)], 0.024), skin);
  return { group, fingers };
}

export function createBody({ add, mat, person, world, skin }) {
  const cloth = mat(0x1b211e, { roughness: 0.96, bumpMap: weave(9, false), bumpScale: 1.6 });
  const rib = mat(0x121714, { roughness: 1 });
  const denim = mat(0x3b5270, { roughness: 0.9, bumpMap: weave(7, true), bumpScale: 2 });
  const nail = mat(0xe4b3a2, { roughness: 0.3 });
  const fingers = [];

  add(person, torsoGeometry(), cloth);
  add(person, new THREE.TorusGeometry(0.38, 0.035, 16, 64), rib, 0, 1.03, 0).rotation.x = Math.PI / 2;
  person.children[person.children.length - 1].scale.y = 0.68;

  for (const s of [-1, 1]) {
    const arm = [V(0.4 * s, 1.96, -0.01), V(0.64 * s, 1.76, 0.03), V(0.73 * s, 1.52, 0.19), V(0.54 * s, 1.475, 0.42), V(0.315 * s, 1.49, 0.585)];
    const width = stops([0.155, 0.142, 0.128, 0.098, 0.064]);
    add(person, sweep(arm, (u, a) => width(u)
      * (1 + 0.075 * Math.sin(u * 75 + Math.sin(a) * 2) * bump(u, 0.53, 0.1) + 0.06 * Math.sin(u * 110 + a) * bump(u, 0.9, 0.06)), 120, 32), cloth);
    add(person, new THREE.SphereGeometry(0.157, 32, 24), cloth, 0.4 * s, 1.955, -0.01);
    /* ribbed cuff */
    const end = arm[4], dir = end.clone().sub(arm[3]).normalize();
    const cuff = sweep([end.clone().addScaledVector(dir, -0.045), end.clone().addScaledVector(dir, 0.03)],
      (u, a) => 0.064 * (1 + 0.05 * Math.sin(a * 10)), 8, 40);
    add(person, cuff, rib);

    const h = hand({ add, skin, nail }, s);
    h.group.position.set(0.298 * s, 1.493, 0.625);
    h.group.rotation.set(0.1, -0.2 * s, -0.06 * s);
    person.add(h.group);
    fingers.push(...h.fingers);

    /* jeans: thigh, knee folds, calf, hem */
    const leg = [V(0.22 * s, 0.98, -0.03), V(0.34 * s, 0.99, 0.36), V(0.42 * s, 0.965, 0.71), V(0.445 * s, 0.67, 0.78), V(0.45 * s, 0.36, 0.8), V(0.45 * s, 0.15, 0.805)];
    const girth = stops([0.19, 0.165, 0.148, 0.136, 0.128, 0.134]);
    add(world, sweep(leg, (u, a) => girth(u)
      * (1 + 0.055 * Math.sin(u * 80 + a) * bump(u, 0.5, 0.07) + 0.07 * Math.sin(u * 120 + a) * bump(u, 0.91, 0.06)), 120, 32), denim);
    add(world, new THREE.TorusGeometry(0.13, 0.011, 10, 40), denim, 0.45 * s, 0.15, 0.805).rotation.x = Math.PI / 2;
    add(world, new THREE.SphereGeometry(0.19, 32, 24), denim, 0.22 * s, 0.98, -0.03);
  }
  add(world, new THREE.SphereGeometry(1, 40, 28), denim, 0, 0.99, -0.04).scale.set(0.37, 0.17, 0.26);

  return { fingers };
}

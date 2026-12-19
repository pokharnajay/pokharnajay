import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/* The body under the head: hoodie torso, sleeves and jeans with fabric folds,
   and hands with jointed fingers. Arms and legs are posed by two-bone IK, so
   the same figure can lie, walk and sit. */

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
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
export function weave(repeat, twill) {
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

/* A sleeve or trouser leg: a tube whose centre line can move every frame.
   radius(u, a, bend) gives the cloth's shape, folds included. */
function cloth(add, parent, material, count, radius, along = 72, around = 26) {
  const row = around + 1;
  const position = new Float32Array((along + 1) * row * 3), normal = new Float32Array(position.length);
  const uv = new Float32Array((along + 1) * row * 2), index = [];
  for (let j = 0; j <= along; j++) {
    for (let i = 0; i <= around; i++) {
      uv.set([j / along, i / around], (j * row + i) * 2);
      if (j < along && i < around) {
        const a = j * row + i, b = a + row;
        index.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geo.setIndex(index);
  const mesh = add(parent, geo, material);
  mesh.frustumCulled = false;
  mesh.userData.live = true;

  const points = Array.from({ length: count }, () => V());
  const curve = new THREE.CatmullRomCurve3(points);
  const centre = V(), tangent = V(), n = V();
  const ring = new Float32Array(row), next = new Float32Array(row);
  /* `b` is the normal of the plane the limb bends in: a steady frame. */
  const update = (b, bend) => {
    for (let i = 0; i <= around; i++) next[i] = radius(0, (i / around) * Math.PI * 2, bend);
    for (let j = 0; j <= along; j++) {
      const u = j / along;
      curve.getPoint(u, centre);
      curve.getPoint(Math.min(1, u + 0.01), tangent);
      curve.getPoint(Math.max(0, u - 0.01), n);
      const step = tangent.distanceTo(n) / (Math.min(1, u + 0.01) - Math.max(0, u - 0.01)) / along;
      tangent.sub(n).normalize();
      n.crossVectors(b, tangent).normalize();
      ring.set(next);
      for (let i = 0; i <= around; i++) {
        const a = (i / around) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        next[i] = radius(Math.min(1, (j + 1) / along), a, bend);
        const r = ring[i], slope = (next[i] - r) / step, k = (j * row + i) * 3;
        for (let d = 0; d < 3; d++) {
          const out = c * n.getComponent(d) + s * b.getComponent(d);
          position[k + d] = centre.getComponent(d) + out * r;
          normal[k + d] = out - slope * tangent.getComponent(d);
        }
      }
    }
    geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true;
  };
  return { points, update };
}

/* Two bones from `from` toward `to`, the joint pushed toward `pole`.
   Writes the joint and the reached end; returns how bent the limb is, 0 → 1. */
const line = V(), side = V();
function reach(from, to, pole, l1, l2, joint, end, plane) {
  line.subVectors(to, from);
  const d = Math.min(line.length(), (l1 + l2) * 0.999);
  line.normalize();
  end.copy(from).addScaledVector(line, d);
  plane.crossVectors(line, pole).normalize();
  side.crossVectors(plane, line);
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  joint.copy(from).addScaledVector(line, along).addScaledVector(side, Math.sqrt(Math.max(0, l1 * l1 - along * along)));
  return 1 - d / (l1 + l2);
}

/* `root` stands at the hips' spot on the floor, facing +z; `torso` carries
   everything above the hips in seated coordinates (hips at y 0.98). */
export function createBody({ add, mat, torso, root, skin }) {
  const hoodie = mat(0x1b211e, { roughness: 0.96, bumpMap: weave(9, false), bumpScale: 1.6 });
  const rib = mat(0x121714, { roughness: 1 });
  const denim = mat(0x3b5270, { roughness: 0.9, bumpMap: weave(7, true), bumpScale: 2 });
  const nail = mat(0xe4b3a2, { roughness: 0.3 });

  add(torso, torsoGeometry(), hoodie);
  const hem = add(torso, new THREE.TorusGeometry(0.38, 0.035, 16, 64), rib, 0, 1.03, 0);
  hem.rotation.x = Math.PI / 2;
  hem.scale.y = 0.68;

  const pelvis = new THREE.Group();
  root.add(pelvis);
  add(pelvis, new THREE.SphereGeometry(1, 40, 28), denim, 0, 0.01, -0.04).scale.set(0.37, 0.17, 0.26);

  const sleeve = stops([0.155, 0.142, 0.128, 0.098, 0.064]);
  const girth = stops([0.19, 0.165, 0.148, 0.136, 0.128, 0.134]);
  const cuffGeo = sweep([V(0, 0, -0.045), V(0, 0, 0.03)], (u, a) => 0.064 * (1 + 0.05 * Math.sin(a * 10)), 8, 40);

  const sides = [-1, 1].map((s) => {
    const arm = cloth(add, torso, hoodie, 5, (u, a, bend) => sleeve(u)
      * (1 + (0.02 + 0.16 * bend) * Math.sin(u * 75 + Math.sin(a) * 2) * bump(u, 0.5, 0.1) + 0.06 * Math.sin(u * 110 + a) * bump(u, 0.9, 0.06)));
    add(torso, new THREE.SphereGeometry(0.157, 32, 24), hoodie, 0.4 * s, 1.955, -0.01);
    const cuff = add(torso, cuffGeo, rib);
    cuff.userData.live = true;
    const h = hand({ add, skin, nail }, s);
    h.group.userData.live = true;
    torso.add(h.group);

    const leg = cloth(add, root, denim, 6, (u, a, bend) => girth(u)
      * (1 + (0.015 + 0.16 * bend) * Math.sin(u * 80 + a) * bump(u, 0.4, 0.07) + 0.07 * Math.sin(u * 120 + a) * bump(u, 0.91, 0.06)));
    const turnUp = add(root, new THREE.TorusGeometry(0.13, 0.011, 10, 40), denim);
    turnUp.userData.live = true;
    const hip = add(root, new THREE.SphereGeometry(0.19, 32, 24), denim);
    hip.userData.live = true;
    return { s, arm, cuff, hand: h, leg, turnUp, hip, elbow: V(), wrist: V(), knee: V(), ankle: V() };
  });

  const shoulder = V(), target = V(), pole = V(), plane = V(), dir = V(), up = V(0, 0, 1);
  const x = V(), y = V(), basis = new THREE.Matrix4();

  /* pose.hands[i]: wrist xyz, pointing xyz, palm xyz, how fixed the wrist is, curl
     pose.feet[i]: ankle xyz, pitch, yaw */
  const apply = (pose) => {
    pelvis.position.y = pose.y;
    pelvis.rotation.set(0, pose.hipTurn, pose.list / 0.17);
    const across = Math.cos(pose.hipTurn) * pose.stance, ahead = Math.sin(pose.hipTurn) * pose.stance;
    sides.forEach((p, i) => {
      const { s } = p;
      /* arm */
      const h = pose.hands[i];
      shoulder.set(0.4 * s, 1.96, -0.01);
      target.fromArray(h);
      let bend = reach(shoulder, target, pole.fromArray(pose.elbows[i]), 0.61, 0.64, p.elbow, p.wrist, plane);
      dir.subVectors(p.wrist, p.elbow).normalize();
      const a = p.arm.points;
      a[0].copy(shoulder);
      a[1].lerpVectors(shoulder, p.elbow, 0.52);
      a[1].x += 0.06 * s;
      a[2].copy(p.elbow).lerp(target.lerpVectors(shoulder, p.wrist, 0.5), 0.08);
      a[3].lerpVectors(p.elbow, p.wrist, 0.5);
      a[4].copy(p.wrist).addScaledVector(dir, -0.04);
      p.arm.update(plane, bend);
      p.cuff.position.copy(a[4]);
      p.cuff.quaternion.setFromUnitVectors(up, dir);
      target.set(h[3], h[4], h[5]).normalize();
      dir.lerp(target, h[9]).normalize();
      y.set(-h[6], -h[7], -h[8]).addScaledVector(dir, dir.x * h[6] + dir.y * h[7] + dir.z * h[8]).normalize();
      x.crossVectors(y, dir);
      p.hand.group.position.copy(p.wrist);
      p.hand.group.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, dir));
      p.curl = h[10];

      /* leg */
      p.hip.position.set(across * s, pose.y + pose.list * s, -0.03 - ahead * s);
      target.fromArray(pose.feet[i]);
      bend = reach(p.hip.position, target, pole.fromArray(pose.knees[i]), 0.82, 0.76, p.knee, p.ankle, plane);
      dir.subVectors(p.ankle, p.knee).normalize();
      const l = p.leg.points;
      l[0].copy(p.hip.position);
      l[1].lerpVectors(p.hip.position, p.knee, 0.47);
      l[2].copy(p.knee).lerp(target.lerpVectors(p.hip.position, p.ankle, 0.5), 0.06);
      l[3].lerpVectors(p.knee, p.ankle, 0.37);
      l[4].lerpVectors(p.knee, p.ankle, 0.74);
      l[5].copy(p.ankle).addScaledVector(dir, 0.05);
      p.leg.update(plane, bend);
      p.turnUp.position.copy(l[5]);
      p.turnUp.quaternion.setFromUnitVectors(up, dir);
    });
  };
  return { sides, apply };
}

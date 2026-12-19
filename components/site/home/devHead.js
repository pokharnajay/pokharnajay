import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/* The head: a face sculpted from a sphere (brow, eye sockets, nose, lips,
   jaw and chin), real eyes with lids, thin glasses and a textured quiff made
   of fine strands. */

export const SKIN = [218, 171, 140];
const HAIR = [22, 17, 15];
const LIP = [166, 96, 88];
const BEARD = true; // short trimmed beard and moustache, as in his photos

const clamp = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const spot = (x, y, cx, cy, wx, wy) => Math.exp(-(((x - cx) / wx) ** 2) - ((y - cy) / wy) ** 2);

/* Unit-sphere direction → a point on the head. */
function shape(x, y, z, out) {
  const low = smooth(-0.1, -1, y);
  const jaw = smooth(-0.35, -0.75, y) * (1 - smooth(-0.82, -1, y));
  out.x = x * 0.308 * (1 - 0.19 * low * low + 0.12 * jaw) * (1 + 0.04 * smooth(0.15, 0.75, y));
  out.y = (y < -0.76 ? -0.76 + (y + 0.76) * 0.6 : y) * 0.495; // a flat underside reads as a jaw
  /* the back of the head draws in toward the neck */
  out.z = z * 0.372 * (1 - 0.07 * smooth(-0.2, 0.6, -z)) * (z < 0 ? 1 - 0.34 * smooth(-0.05, -0.85, y) : 1);
  if (z <= 0) return out;
  const ax = Math.abs(x);
  const front = smooth(0, 0.45, z);
  /* the face is flatter than a ball, with a firm chin */
  let depth = 0.016 * smooth(-0.25, -0.7, y) * (1 - smooth(-0.8, -1, y)) * (1 - smooth(0.25, 0.65, ax));
  depth += 0.058 * spot(x, y, 0, -0.84, 0.23, 0.12);
  depth += 0.026 * spot(ax, y, 0.3, 0.23, 0.27, 0.07); // brow ridge
  depth -= 0.044 * spot(ax, y, 0.37, 0.055, 0.16, 0.11); // deep-set eyes
  depth += 0.014 * spot(ax, y, 0.62, -0.14, 0.18, 0.16); // cheekbones
  /* nose: a bridge that grows to a rounded tip, with wings */
  const along = smooth(0.17, -0.2, y);
  depth += (0.034 + 0.066 * along) * Math.exp(-((x / (0.056 + 0.052 * along)) ** 2)) * smooth(-0.32, -0.23, y) * smooth(0.26, 0.1, y);
  depth += 0.026 * spot(ax, y, 0.115, -0.22, 0.062, 0.052);
  /* lips and the line between them */
  depth += 0.019 * spot(x, y, 0, -0.405, 0.19, 0.038) + 0.022 * spot(x, y, 0, -0.5, 0.17, 0.042);
  depth -= 0.014 * spot(x, y, 0, -0.452, 0.21, 0.016);
  depth -= 0.008 * spot(x, y, 0, -0.6, 0.18, 0.05);
  out.z += depth * front;
  return out;
}

/* How thick the beard is at a point, 0 → 1: moustache, chin, jaw, sideburns. */
function beard(x, y, z) {
  if (!BEARD || z <= 0) return 0;
  const ax = Math.abs(x);
  const moustache = smooth(0.31, 0.2, ax) * smooth(0.046, 0.016, Math.abs(y - (-0.368 - 1.1 * ax * ax)));
  const chin = smooth(0.36, 0.2, ax) * smooth(-0.55, -0.63, y) + spot(x, y, 0, -0.565, 0.06, 0.045);
  const corners = 0.75 * spot(ax, y, 0.265, -0.48, 0.045, 0.1);
  const line = -0.8 + 0.62 * smooth(0.45, 0.97, ax);
  const jaw = 0.62 * smooth(0.2, 0.07, Math.abs(y - line)) * smooth(0.2, 0.38, ax);
  const side = 0.7 * smooth(0.86, 0.94, ax) * smooth(0.36, 0.24, z) * smooth(-0.42, -0.25, y) * smooth(0.34, 0.2, y);
  return Math.min(1, Math.max(moustache, chin, corners, jaw, side)) * smooth(0, 0.1, z);
}

/* Short hairs standing off the skin, so the beard has texture. */
function stubble(material) {
  const mesh = new THREE.InstancedMesh(new THREE.ConeGeometry(0.0026, 0.014, 4), material, 3200);
  const at = new THREE.Vector3(), dir = new THREE.Vector3(), one = new THREE.Object3D();
  let n = 0;
  for (let i = 0; n < 3200 && i < 90000; i++) {
    /* an even spiral over the front half of the head */
    const z = random(i + 0.37);
    const turn = i * 2.399963;
    const r = Math.sqrt(1 - z * z);
    const x = Math.cos(turn) * r, y = Math.sin(turn) * r;
    if (random(i * 3 + 1) > beard(x, y, z)) continue;
    shape(x, y, z, at);
    dir.copy(at).normalize();
    dir.y -= 0.9;
    one.position.copy(at).multiplyScalar(1.004);
    one.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    one.updateMatrix();
    mesh.setMatrixAt(n++, one.matrix);
  }
  mesh.count = n;
  return mesh;
}

/* Where hair grows: high hairline in front, lower at the sides and back. */
function hairline(x, z) {
  const front = clamp(z);
  const back = clamp(-z);
  return 0.66 * front + 0.24 * (1 - front - back) - 0.46 * back + 0.05 * front * smooth(0.2, 0.5, Math.abs(x)) - 0.16 * front * smooth(0.62, 0.85, Math.abs(x));
}

function paintSkin() {
  const W = 1024, H = 512;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(W, H);
  for (let py = 0; py < H; py++) {
    const th = ((py + 0.5) / H) * Math.PI;
    const y = Math.cos(th), r = Math.sin(th);
    for (let px = 0; px < W; px++) {
      const ph = ((px + 0.5) / W) * Math.PI * 2;
      const x = -Math.cos(ph) * r, z = Math.sin(ph) * r;
      const ax = Math.abs(x);
      const noise = ((Math.sin(px * 127.1 + py * 311.7) * 43758.5453) % 1 + 1) % 1;
      let red = SKIN[0], green = SKIN[1], blue = SKIN[2];
      const mix = (to, k) => {
        if (k <= 0) return;
        const a = Math.min(1, k);
        red += (to[0] - red) * a;
        green += (to[1] - green) * a;
        blue += (to[2] - blue) * a;
      };
      /* skin grain */
      red += (noise - 0.5) * 9;
      green += (noise - 0.5) * 8;
      blue += (noise - 0.5) * 7;
      if (z > 0) {
        mix([206, 128, 112], 0.3 * spot(ax, y, 0.55, -0.22, 0.18, 0.13)); // cheeks
        mix([200, 130, 112], 0.22 * spot(x, y, 0, -0.2, 0.09, 0.07)); // nose tip
        mix([128, 84, 70], 0.4 * spot(ax, y, 0.37, -0.02, 0.14, 0.05)); // under eyes
        mix([150, 98, 76], 0.45 * spot(ax, y, 0.3, 0.12, 0.17, 0.07)); // eye hollows
        mix([104, 62, 46], 0.8 * smooth(0.014, 0.004, Math.abs(y - (0.158 - 1.1 * (ax - 0.36) ** 2))) * smooth(0.18, 0.26, ax) * smooth(0.58, 0.48, ax)); // lid crease
        /* a clean shave still leaves a shadow */
        const shadow = smooth(-0.3, -0.42, y) * smooth(0.82, 0.5, ax) * smooth(-0.98, -0.82, y) + 0.8 * spot(ax, y, 0.14, -0.33, 0.15, 0.035);
        mix([96, 82, 76], 0.24 * Math.min(1, shadow) * (0.55 + noise * 0.9));
        mix(HAIR, beard(x, y, z) * (0.55 + noise * 0.55));
        mix([92, 52, 46], 0.85 * spot(ax, y, 0.065, -0.268, 0.034, 0.015)); // nostrils
        /* lips: a bowed upper lip and a fuller lower one */
        const seam = -0.452 - 0.012 * spot(x, y, 0, y, 0.05, 1) + 0.16 * x * x;
        const upper = seam + 0.052 * (1 - (ax / 0.26) ** 2) - 0.012 * spot(x, y, 0, y, 0.04, 1);
        const lower = seam - 0.07 * (1 - (ax / 0.24) ** 2);
        const inLips = smooth(upper + 0.008, upper - 0.008, y) * smooth(lower - 0.01, lower + 0.012, y) * smooth(0.265, 0.21, ax);
        mix(LIP, inLips);
        mix([112, 62, 58], spot(0, y, 0, seam, 1, 0.008) * smooth(0.25, 0.2, ax));
        /* brows: thick, nearly straight, made of short hairs */
        const browY = 0.222 + 0.05 * ax - 0.36 * Math.max(0, ax - 0.4);
        const thick = 0.048 - 0.028 * smooth(0.3, 0.66, ax);
        const hairs = 0.72 + 0.34 * noise + 0.12 * Math.sin((x * 120 - y * 70) + noise * 4);
        mix(HAIR, smooth(thick * 1.35, thick * 0.5, Math.abs(y - browY)) * smooth(0.07, 0.15, ax) * smooth(0.68, 0.54, ax) * hairs);
      }
      /* faded sides and back */
      const above = y - hairline(x, z);
      mix(HAIR, smooth(-0.14, 0.1, above + (noise - 0.5) * 0.09) * (0.85 + noise * 0.15));

      const o = (py * W + px) * 4;
      img.data[o] = red;
      img.data[o + 1] = green;
      img.data[o + 2] = blue;
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function sculpt(deform) {
  const geo = new THREE.SphereGeometry(1, 150, 120);
  const p = geo.attributes.position;
  const v = new THREE.Vector3(), out = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    deform(v.x, v.y, v.z, out);
    p.setXYZ(i, out.x, out.y, out.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/* The volume under the strands, lifted at the front and swept to one side. */
function quiff(x, y, z, out) {
  const inside = smooth(-0.02, 0.24, y - hairline(x, z));
  shape(x, y, z, out);
  if (inside <= 0) return out.multiplyScalar(0.97);
  const top = smooth(0.35, 0.95, y);
  const front = smooth(-0.3, 0.75, z);
  const wave = Math.sin(x * 9 + z * 5) * Math.sin(z * 8 - y * 4);
  out.multiplyScalar(0.97 + inside * (0.058 + 0.012 * top + 0.014 * top * wave));
  out.x *= 1 + inside * top * 0.1;
  out.y += inside * top * (0.002 + 0.022 * front) * (1 + 0.45 * x);
  out.z += inside * top * front * 0.022;
  return out;
}

const random = (n) => ((Math.sin(n * 91.7) * 4375.85) % 1 + 1) % 1;

/* Hundreds of fine strands in small clumps: each rises from the scalp,
   lifts into a wave and flows back and to one side. */
function strands(from, clumps, perClump) {
  const parts = [];
  const p = new THREE.Vector3();
  for (let c = 0; c < clumps; c++) {
    const i = from + c * 13;
    /* spread the clumps evenly over the top of the head */
    const t = (c + 0.5) / clumps;
    const turn = c * 2.399963;
    const x0 = Math.sin(turn) * Math.sqrt(t) * 0.82;
    const start = 0.95 - Math.cos(turn) * Math.sqrt(t) * 1.05; // angle: front → back
    const sweepX = 0.2 + 0.32 * random(i);
    const lift = 0.008 + 0.034 * random(i + 1) * smooth(1.6, 0.8, start);
    const run = 0.55 + 0.45 * random(i + 2);
    for (let s = 0; s < perClump; s++) {
      const a = random(i * 7 + s) - 0.5, b = random(i * 11 + s + 3) - 0.5;
      const points = [];
      for (let k = 0; k <= 6; k++) {
        const u = k / 6;
        const x = Math.max(-0.9, Math.min(0.9, x0 + a * 0.09 * (1 - 0.6 * u) + sweepX * Math.pow(u, 1.4) + 0.07 * Math.sin(u * 5 + c) * u));
        const r = Math.sqrt(1 - x * x);
        const first = Math.asin(Math.min(0.98, (hairline(x, r * 0.7) + 0.035) / r));
        const angle = Math.max(first, start + b * 0.12) + u * run;
        quiff(x, Math.sin(angle) * r, Math.cos(angle) * r, p);
        p.multiplyScalar(1.004 + Math.sin(u * Math.PI) * (0.02 + 0.03 * Math.abs(b)));
        p.y += Math.sin(Math.min(1, u * 1.5) * Math.PI) * lift;
        points.push(p.clone());
      }
      const curve = new THREE.CatmullRomCurve3(points);
      const geo = new THREE.TubeGeometry(curve, 12, 0.0065 + 0.0035 * random(i + s), 4);
      const pos = geo.attributes.position;
      const centre = new THREE.Vector3(), v = new THREE.Vector3();
      for (let j = 0; j < pos.count; j++) {
        const u = Math.floor(j / 5) / 12;
        if (j % 5 === 0) curve.getPointAt(u, centre);
        v.fromBufferAttribute(pos, j).sub(centre).multiplyScalar(1 - 0.93 * u * u).add(centre);
        pos.setXYZ(j, v.x, v.y, v.z);
      }
      geo.computeVertexNormals();
      parts.push(geo);
    }
  }
  const merged = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  return merged;
}

export function createHead({ add, mat }) {
  const head = new THREE.Group();
  const face = new THREE.Group();
  face.position.y = 0.4;
  head.add(face);

  const skin = mat(new THREE.Color().setRGB(SKIN[0] / 255, SKIN[1] / 255, SKIN[2] / 255, THREE.SRGBColorSpace).getHex(), { roughness: 0.6 });
  const frame = mat(0x17110e, { roughness: 0.28 });

  add(face, sculpt(shape), mat(0xffffff, { map: paintSkin(), roughness: 0.62 }));
  add(face, sculpt(quiff), mat(0x130f0e, { roughness: 0.75 }));
  add(face, strands(5, 100, 7), mat(0x161110, { roughness: 0.42 })).castShadow = false;
  add(face, strands(311, 34, 4), mat(0x2e231d, { roughness: 0.4 })).castShadow = false;

  if (BEARD) face.add(stubble(mat(0x17100d, { roughness: 0.7 })));

  /* ears with a rolled rim and hollow, each holding an AirPod */
  const deep = mat(0x9a6248, { roughness: 0.7 });
  const pod = mat(0xf7f7f5, { roughness: 0.18 });
  const metal = mat(0xb9bdc3, { roughness: 0.25, metalness: 0.7 });
  const grille = mat(0x26282b, { roughness: 0.6 });
  const outline = new THREE.Shape();
  outline.moveTo(0.012, -0.08);
  outline.bezierCurveTo(-0.022, -0.086, -0.048, -0.04, -0.05, 0.02);
  outline.bezierCurveTo(-0.052, 0.072, -0.026, 0.096, 0.004, 0.092);
  outline.bezierCurveTo(0.034, 0.088, 0.046, 0.062, 0.036, 0.034);
  outline.bezierCurveTo(0.028, 0.008, 0.034, -0.016, 0.028, -0.036);
  outline.bezierCurveTo(0.026, -0.064, 0.024, -0.078, 0.012, -0.08);
  const flap = new THREE.ExtrudeGeometry(outline, {
    depth: 0.014, curveSegments: 20, bevelEnabled: true, bevelThickness: 0.007, bevelSize: 0.006, bevelSegments: 4,
  }).translate(0, 0, -0.007).rotateY(-Math.PI / 2);
  const worn = []; // what he takes off to sleep
  for (const s of [-1, 1]) {
    const ear = new THREE.Group();
    ear.position.set(0.31 * s, -0.035, -0.015);
    ear.rotation.y = -0.26 * s;
    const p = (x, y, z) => new THREE.Vector3(x * s, y, z);
    add(ear, flap, skin);
    const rim = new THREE.CatmullRomCurve3([p(0.014, 0.05, 0.028), p(0.016, 0.082, 0), p(0.016, 0.058, -0.036), p(0.016, 0.006, -0.042), p(0.012, -0.048, -0.022)]);
    add(ear, new THREE.TubeGeometry(rim, 40, 0.0085, 10), skin);
    add(ear, new THREE.SphereGeometry(1, 20, 16), deep, 0.011 * s, 0, -0.004).scale.set(0.006, 0.034, 0.022);
    add(ear, new THREE.SphereGeometry(0.011, 16, 12), skin, 0.014 * s, -0.016, 0.024);
    /* AirPod: bud in the ear, stem running down toward the mouth */
    const bud = new THREE.Group();
    ear.add(bud);
    worn.push(bud);
    add(bud, new THREE.SphereGeometry(1, 28, 20), pod, 0.03 * s, -0.006, 0.006).scale.set(0.022, 0.025, 0.028);
    const from = p(0.036, -0.012, 0.014), to = p(0.04, -0.108, 0.052);
    const d = to.clone().sub(from);
    const stem = add(bud, new THREE.CylinderGeometry(0.0098, 0.0088, d.length(), 16), pod);
    stem.position.copy(from).addScaledVector(d, 0.5);
    stem.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    add(bud, new THREE.SphereGeometry(0.0098, 16, 12), pod, from.x, from.y, from.z);
    add(bud, new THREE.SphereGeometry(0.009, 16, 12), metal, to.x, to.y, to.z);
    add(bud, new THREE.SphereGeometry(1, 16, 12), grille, 0.051 * s, 0, 0.01).scale.set(0.0025, 0.012, 0.006);
    face.add(ear);
  }

  /* eyes: white, brown iris, pupil, a catch of light, and two lids */
  const lids = [], gaze = [], lashes = [];
  const white = mat(0xede7e2, { roughness: 0.25 });
  const iris = mat(0x2c190e, { roughness: 0.15 });
  const lidSkin = mat(0xc98f70, { roughness: 0.7 });
  for (const s of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(0.113 * s, 0.028, 0.283);
    add(eye, new THREE.SphereGeometry(0.04, 32, 24), white);
    const open = new THREE.Group(); // gone when the lids shut
    eye.add(open);
    gaze.push(open);
    add(open, new THREE.SphereGeometry(0.0205, 24, 18), iris, 0, -0.001, 0.0262);
    add(open, new THREE.SphereGeometry(0.0092, 16, 12), mat(0x070504, { roughness: 0.1 }), 0, -0.001, 0.0404);
    add(open, new THREE.SphereGeometry(0.0035, 10, 8), mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 1 }), 0.007 * s, 0.007, 0.0465);
    const lid = (rest, size) => {
      const l = add(eye, new THREE.SphereGeometry(0.0438, 32, 16, 0, Math.PI * 2, 0, size), lidSkin);
      l.rotation.x = l.userData.rest = rest;
      l.scale.z = 1.04;
      return l;
    };
    lids.push(lid(0.4, Math.PI * 0.34));
    lid(Math.PI - 0.1, Math.PI * 0.32);
    /* lash line */
    const lash = add(eye, new THREE.TorusGeometry(0.034, 0.0036, 8, 28, Math.PI * 0.8), mat(0x1c120e), 0, 0.0065, 0.0335);
    lash.rotation.z = Math.PI * 0.1;
    /* and where the lids meet when the eye is shut */
    const meet = Array.from({ length: 15 }, (_, i) => {
      const a = (i / 7 - 1) * 1.15, e = -0.16 - 0.3 * Math.cos(a * 1.25);
      return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e) * 1.04).multiplyScalar(0.0446);
    });
    const shut = add(eye, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(meet), 40, 0.0032, 8), mat(0x1c120e));
    shut.visible = false;
    lashes.push([lash, shut]);
    eye.scale.set(1.24, 1.04, 1.08);
    face.add(eye);
  }

  /* thin rectangular glasses */
  const specs = new THREE.Group();
  face.add(specs);
  worn.push(specs);
  const rrect = (p, w, h, r) => {
    p.moveTo(-w / 2 + r, -h / 2);
    p.lineTo(w / 2 - r, -h / 2);
    p.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
    p.lineTo(w / 2, h / 2 - r);
    p.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
    p.lineTo(-w / 2 + r, h / 2);
    p.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
    p.lineTo(-w / 2, -h / 2 + r);
    p.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
    return p;
  };
  const rim = rrect(new THREE.Shape(), 0.208, 0.14, 0.046);
  rim.holes.push(rrect(new THREE.Path(), 0.195, 0.127, 0.041));
  const rimGeo = new THREE.ExtrudeGeometry(rim, { depth: 0.007, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.0018, bevelSegments: 2 });
  const lensGeo = new THREE.ShapeGeometry(rrect(new THREE.Shape(), 0.197, 0.129, 0.042));
  const glass = mat(0xdfeee8, { transparent: true, opacity: 0.08, roughness: 0.02, depthWrite: false });
  const bar = (a, b, r) => {
    const d = b.clone().sub(a);
    const m = add(specs, new THREE.CylinderGeometry(r, r, d.length(), 10), frame);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  };
  for (const s of [-1, 1]) {
    const lens = new THREE.Group();
    lens.position.set(0.12 * s, 0.012, 0.397);
    lens.rotation.y = 0.2 * s;
    add(lens, rimGeo, frame);
    add(lens, lensGeo, glass, 0, 0, 0.006).castShadow = false;
    specs.add(lens);
    const hinge = new THREE.Vector3(0.224 * s, 0.048, 0.374);
    const temple = new THREE.Vector3(0.326 * s, 0.045, 0.16);
    bar(hinge, temple, 0.006);
    bar(temple, new THREE.Vector3(0.345 * s, 0.028, -0.03), 0.006);
  }
  bar(new THREE.Vector3(-0.018, 0.042, 0.417), new THREE.Vector3(0.018, 0.042, 0.417), 0.0055);

  return { head, lids, gaze, lashes, worn };
}

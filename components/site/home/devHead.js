import * as THREE from "three";

/* The head, sculpted from a deformed sphere: longer oval face with a firm
   jaw, short beard and faded sides painted on, a swept-up quiff as its own
   shell, and thin black rectangular glasses. */

export const SKIN = [232, 188, 158];
const HAIR = [34, 25, 21];
const LIP = [196, 118, 112];

const clamp = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/* Unit-sphere direction → a point on the head. */
function shape(x, y, z, out) {
  const low = smooth(-0.15, -1, y);
  out.x = x * 0.37 * (1 - 0.2 * low * low) * (1 + 0.04 * smooth(0.2, 0.8, y));
  out.y = y * 0.455;
  out.z = z * 0.385 * (1 - 0.06 * smooth(-0.2, 0.6, -z)) + 0.035 * smooth(0.55, 0.95, -y) * clamp(z * 2);
  return out;
}

/* Where hair grows: high hairline in front, lower at the sides and back. */
function hairline(x, z) {
  const front = clamp(z);
  const back = clamp(-z);
  return 0.66 * front + 0.3 * (1 - front - back) - 0.3 * back - 0.06 * front * smooth(0.3, 0.75, Math.abs(x));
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
      let c = SKIN;
      const mix = (to, k) => {
        k = clamp(k);
        c = c.map((v, i) => v + (to[i] - v) * k);
      };
      const front = smooth(0.0, 0.35, z);

      /* faded sides and back */
      mix(HAIR, smooth(-0.1, 0.16, y - hairline(x, z)) * (0.9 + noise * 0.1));
      if (z > 0) {
        /* lips, under everything else */
        mix(LIP, 1 - smooth(0.85, 1.1, Math.hypot(x / 0.23, (y + 0.445) / (0.066 - 0.012 * ax))));
        mix([138, 78, 72], (1 - smooth(0.006, 0.016, Math.abs(y + 0.437 + 0.12 * x * x))) * (1 - smooth(0.17, 0.23, ax)));
        /* brows: thick and straight */
        const browY = 0.285 + 0.05 * ax - 0.16 * Math.max(0, ax - 0.45);
        mix(HAIR, (1 - smooth(0.026, 0.048, Math.abs(y - browY))) * smooth(0.09, 0.14, ax) * (1 - smooth(0.55, 0.63, ax)));
      }
      /* short beard along the jaw, up into the sideburns */
      const jaw = -0.64 + 0.55 * Math.pow(ax, 2.4);
      let beard = (1 - smooth(jaw - 0.07, jaw + 0.07, y)) * front;
      beard = Math.max(beard, smooth(0.86, 0.91, ax) * smooth(-0.55, -0.35, y) * (1 - smooth(0.12, 0.24, y)) * smooth(-0.12, 0.02, z));
      /* soul patch, moustache and the links down to the chin */
      beard = Math.max(beard, (1 - smooth(0.06, 0.11, ax)) * (1 - smooth(0.035, 0.06, Math.abs(y + 0.565))) * front);
      const tache = -0.345 - 0.42 * x * x;
      beard = Math.max(beard, (1 - smooth(0.04, 0.062, Math.abs(y - tache))) * (1 - smooth(0.34, 0.42, ax)) * front);
      beard = Math.max(beard, (1 - smooth(0.035, 0.07, Math.abs(ax - 0.35))) * smooth(-0.66, -0.6, y) * (1 - smooth(-0.42, -0.37, y)) * front);
      mix(HAIR, beard * (0.62 + noise * 0.22));
      /* a soft shadow of stubble on the rest of the jaw */
      mix(HAIR, front * (1 - smooth(-0.45, -0.25, y)) * smooth(0.3, 0.55, ax) * 0.1 * noise);

      const i = (py * W + px) * 4;
      img.data[i] = c[0];
      img.data[i + 1] = c[1];
      img.data[i + 2] = c[2];
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function sculpt(deform) {
  const geo = new THREE.SphereGeometry(1, 160, 120);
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

/* Thick hair, lifted at the front and swept to one side, with comb ridges. */
function quiff(x, y, z, out) {
  const above = y - hairline(x, z);
  const inside = smooth(-0.04, 0.22, above);
  shape(x, y, z, out);
  if (inside <= 0) return out.multiplyScalar(0.975);
  const top = smooth(0.35, 0.95, y);
  const front = smooth(-0.3, 0.75, z);
  const ridge = Math.sin((x * 1.6 + z * 0.55 + Math.sin(y * 5) * 0.12) * 17) * 0.55 + Math.sin((x * 0.9 - z) * 31) * 0.25;
  out.multiplyScalar(0.975 + inside * (0.065 + 0.035 * top) + ridge * 0.016 * inside * inside * (0.35 + top));
  out.y += inside * top * (0.04 + 0.075 * front) * (1 + 0.25 * x);
  out.z += inside * top * front * 0.035;
  out.x += inside * top * front * 0.045;
  return out;
}

export function createHead({ add, mat }) {
  const head = new THREE.Group();
  const face = new THREE.Group();
  face.position.y = 0.4;
  head.add(face);

  const skin = mat(new THREE.Color().setRGB(SKIN[0] / 255, SKIN[1] / 255, SKIN[2] / 255, THREE.SRGBColorSpace).getHex());
  const hair = mat(0x16110f, { roughness: 0.55 });
  const frame = mat(0x0b0d0c, { roughness: 0.3 });

  add(face, sculpt(shape), mat(0xffffff, { map: paintSkin(), roughness: 0.8 }));
  add(face, sculpt(quiff), hair);

  for (const s of [-1, 1]) {
    const ear = add(face, new THREE.TorusGeometry(0.06, 0.028, 12, 24), skin, 0.372 * s, -0.01, -0.02);
    ear.rotation.y = s * 1.25;
    ear.scale.set(0.85, 1.35, 1);
    add(face, new THREE.SphereGeometry(0.06, 20, 16), skin, 0.368 * s, -0.01, -0.025).scale.set(0.35, 1.3, 0.9);
  }

  /* calm, half-lidded eyes */
  const eyes = [];
  const lidGeo = new THREE.SphereGeometry(0.05, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.36);
  for (const s of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(0.128 * s, 0.035, 0.34);
    add(eye, new THREE.SphereGeometry(0.043, 24, 16), 0xf2ede8);
    add(eye, new THREE.SphereGeometry(0.027, 20, 16), 0x3b2418, 0, -0.004, 0.03);
    add(eye, lidGeo, skin).rotation.x = 0.3;
    eye.scale.set(1.2, 0.85, 0.85);
    face.add(eye);
    eyes.push(eye);
  }

  /* straight nose: bridge, tip and nostrils */
  const bridge = add(face, new THREE.CylinderGeometry(0.022, 0.042, 0.17, 20), skin, 0, -0.03, 0.378);
  bridge.rotation.x = -0.3;
  add(face, new THREE.SphereGeometry(0.043, 24, 20), skin, 0, -0.11, 0.4);
  for (const s of [-1, 1]) add(face, new THREE.SphereGeometry(0.028, 16, 12), skin, 0.036 * s, -0.12, 0.38);

  /* glasses */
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
  const rim = rrect(new THREE.Shape(), 0.23, 0.15, 0.038);
  rim.holes.push(rrect(new THREE.Path(), 0.202, 0.122, 0.03));
  const rimGeo = new THREE.ExtrudeGeometry(rim, { depth: 0.018, bevelEnabled: false });
  const lensGeo = new THREE.ShapeGeometry(rrect(new THREE.Shape(), 0.206, 0.126, 0.03));
  const glass = mat(0xcfe8dc, { transparent: true, opacity: 0.12, roughness: 0.05, depthWrite: false });
  const bar = (a, b, r) => {
    const d = b.clone().sub(a);
    const m = add(face, new THREE.CylinderGeometry(r, r, d.length(), 10), frame);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  };
  for (const s of [-1, 1]) {
    const lens = new THREE.Group();
    lens.position.set(0.138 * s, 0.033, 0.418);
    lens.rotation.y = 0.16 * s;
    add(lens, rimGeo, frame);
    add(lens, lensGeo, glass, 0, 0, 0.008).castShadow = false;
    face.add(lens);
    const hinge = new THREE.Vector3(0.25 * s, 0.075, 0.4);
    const temple = new THREE.Vector3(0.39 * s, 0.06, 0.2);
    bar(hinge, temple, 0.01);
    bar(temple, new THREE.Vector3(0.39 * s, 0.04, -0.03), 0.01);
  }
  bar(new THREE.Vector3(-0.026, 0.065, 0.437), new THREE.Vector3(0.026, 0.065, 0.437), 0.009);

  return { head, eyes, openY: 0.85 };
}

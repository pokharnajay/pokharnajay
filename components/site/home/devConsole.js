import * as THREE from "three";

/* A PS5 Pro standing upright: glossy black core, two flared white covers cut
   by the diagonal fins, blue light lines, front ports, rear vents and a ring
   stand. Built 0.87 tall, with +z as its front and the covers facing ±x. */

/* The PlayStation mark: an upright P over a flat S. */
export function psMark(color, width = 0.1) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 208;
  const c = canvas.getContext("2d");
  c.fillStyle = c.strokeStyle = color;
  c.beginPath();
  c.moveTo(98, 12);
  c.bezierCurveTo(170, 30, 196, 52, 192, 90);
  c.bezierCurveTo(189, 122, 168, 126, 152, 116);
  c.lineTo(152, 68);
  c.bezierCurveTo(152, 52, 130, 46, 130, 62);
  c.lineTo(130, 196);
  c.lineTo(98, 186);
  c.closePath();
  c.fill();
  c.lineWidth = 17;
  c.lineJoin = c.lineCap = "round";
  c.beginPath();
  c.moveTo(88, 128);
  c.bezierCurveTo(30, 148, 6, 168, 46, 178);
  c.bezierCurveTo(62, 182, 78, 178, 92, 173);
  c.moveTo(152, 132);
  c.bezierCurveTo(214, 116, 260, 138, 224, 160);
  c.lineTo(150, 188);
  c.stroke();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, width * (208 / 256)),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  );
  return mesh;
}

/* A box whose every vertex is placed by map(a, b, c), each running 0 → 1. */
function warp(map, ny = 48, nz = 32) {
  const geo = new THREE.BoxGeometry(1, 1, 1, 2, ny, nz);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = map(p.getX(i) + 0.5, p.getY(i) + 0.5, p.getZ(i) + 0.5);
    p.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

const HEIGHT = 0.87;
const lerp = (a, b, t) => a + (b - a) * t;
const flare = (y) => Math.pow(Math.max(0, y) / HEIGHT, 2.6);
const zFront = (y) => 0.214 + 0.038 * flare(y);
const zBack = (y) => -0.212 - 0.024 * flare(y);
const coreHalf = (y) => 0.05 + 0.03 * flare(y);
const coverInner = (y) => 0.06 + 0.042 * flare(y);
const SLOPE = 0.55; // the fins rise toward the front
const fin = (z) => 0.43 + SLOPE * z;
const THICK = 0.022;

export function createConsole({ add, mat, box }) {
  const tower = new THREE.Group();
  const white = mat(0xf2f3f7, { roughness: 0.3 });
  const gloss = mat(0x0d0f14, { roughness: 0.08, metalness: 0.25 });
  const vent = mat(0x1c1e23, { roughness: 0.6 });
  const chrome = mat(0xc9ced4, { roughness: 0.2, metalness: 0.55 });
  const port = mat(0x9aa0a8, { roughness: 0.3, metalness: 0.5 });
  const light = new THREE.MeshBasicMaterial({ color: 0x0070cc });

  /* ring stand */
  add(tower, new THREE.TorusGeometry(0.158, 0.011, 14, 72), chrome, 0, 0.012, 0).rotation.x = Math.PI / 2;
  add(tower, box(0.13, 0.03, 0.16, 0.012), chrome, 0, 0.025, 0);

  /* core, with a dipped top */
  add(tower, warp((a, b, c) => {
    const top = 0.842 - 0.022 * Math.sin(c * Math.PI);
    const y = lerp(0.04, top, b);
    return [(a - 0.5) * 2 * coreHalf(y), y, lerp(zBack(y) + 0.024, zFront(y) - 0.022, c)];
  }), gloss);

  /* each cover is two panels, parted by the fins */
  for (const s of [-1, 1]) {
    for (const upper of [false, true]) {
      add(tower, warp((a, b, c) => {
        const corner = Math.pow(Math.abs(2 * c - 1), 10);
        const zMid = lerp(-0.212, 0.214, c);
        const lo = upper ? fin(zMid) + 0.046 : 0.035 + 0.03 * corner;
        const hi = upper ? 0.868 - 0.012 * Math.sin(c * Math.PI) - 0.022 * corner : fin(zMid) - 0.046;
        const y = lerp(lo, hi, b);
        const belly = 0.008 * (1 - (2 * c - 1) ** 2);
        return [s * (coverInner(y) + belly + THICK * (s > 0 ? a : 1 - a)), y, lerp(zBack(y), zFront(y), c)];
      }), white);
    }
    const run = 0.43 * Math.sqrt(1 + SLOPE * SLOPE);
    for (let i = 0; i < 4; i++) {
      const y = fin(0) + (i - 1.5) * 0.023;
      add(tower, box(0.028, 0.012, run, 0.005), gloss, s * (coverInner(y) + 0.008), y, 0).rotation.x = -Math.atan(SLOPE);
    }
    /* the light line down each front edge of the core */
    const points = [];
    for (let k = 0; k <= 20; k++) {
      const y = lerp(0.1, 0.81, k / 20);
      points.push(new THREE.Vector3(s * (coreHalf(y) - 0.002), y, zFront(y) - 0.022));
    }
    add(tower, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 48, 0.0045, 6), light).castShadow = false;

    const y = 0.75;
    const mark = psMark("#8b9099", 0.07);
    mark.position.set(s * (coverInner(y) + THICK + 0.0075), y, -0.13);
    mark.rotation.order = "YXZ";
    mark.rotation.set(Math.atan((0.042 * 2.6 * Math.pow(y / HEIGHT, 1.6)) / HEIGHT), (s * Math.PI) / 2, 0);
    tower.add(mark);
  }

  /* front: two USB-C ports and the power button */
  const front = (y) => zFront(y) - 0.021;
  for (const y of [0.3, 0.23]) {
    add(tower, box(0.016, 0.036, 0.006, 0.0028), port, 0, y, front(y));
    add(tower, box(0.007, 0.024, 0.006, 0.0025), gloss, 0, y, front(y) + 0.0015);
  }
  add(tower, box(0.005, 0.05, 0.005, 0.002), port, 0, 0.14, front(0.14));
  add(tower, new THREE.TorusGeometry(0.009, 0.0022, 8, 24), port, 0, 0.09, front(0.09) + 0.001);

  /* rear: vent slats, then HDMI, LAN, USB and power */
  for (let y = 0.09; y < 0.8; y += 0.031) add(tower, box(coreHalf(y) * 1.85, 0.009, 0.012, 0.003), vent, 0, y, zBack(y) + 0.022);
  add(tower, box(0.042, 0.27, 0.01, 0.004), vent, 0, 0.37, zBack(0.37) + 0.015);
  [[0.022, 0.045, 0.47], [0.028, 0.032, 0.4], [0.014, 0.034, 0.33], [0.014, 0.034, 0.27], [0.034, 0.042, 0.12]].forEach(([w, h, y]) => {
    add(tower, box(w, h, 0.008, 0.002), port, 0, y, zBack(y) + 0.012);
    add(tower, box(w * 0.65, h * 0.75, 0.008, 0.002), gloss, 0, y, zBack(y) + 0.0105);
  });
  return tower;
}

import * as THREE from "three";

/* A mesh-back task chair in the Aeron mould: framed mesh back, seat and
   headrest, curved arms with soft pads, five tapered spokes on casters. */

const lerp = (a, b, t) => a + (b - a) * t;

function weave(repeatX, repeatY) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "rgba(70,76,82,.38)";
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = "rgba(26,29,32,.95)";
  for (let x = 0; x < 64; x += 8) ctx.fillRect(x, 0, 3, 64);
  for (let y = 0; y < 64; y += 16) ctx.fillRect(0, y, 64, 2);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.7 });
}

export function createChair({ add, mat, box, cyl }) {
  const chair = new THREE.Group();
  const frame = mat(0x2a2e32, { roughness: 0.42, metalness: 0.25 });
  const soft = mat(0x1d2023, { roughness: 0.85 });
  const V = (p) => new THREE.Vector3(...p);
  const tube = (points, r, closed = false) =>
    add(chair, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(V), closed), points.length * 12, r, 14, closed), frame);
  const joint = (p, r) => add(chair, new THREE.SphereGeometry(r, 16, 12), frame, ...p);

  /* a framed mesh panel described by surface(u, v), each 0 → 1 */
  const panel = (surface, repeatX, repeatY, rim) => {
    const geo = new THREE.PlaneGeometry(1, 1, 32, 40);
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) pos.setXYZ(i, ...surface(uv.getX(i), uv.getY(i)));
    geo.computeVertexNormals();
    add(chair, geo, weave(repeatX, repeatY)).castShadow = false;
    const edge = [];
    const n = 14;
    for (let i = 0; i < n; i++) edge.push(surface(i / n, 0));
    for (let i = 0; i < n; i++) edge.push(surface(1, i / n));
    for (let i = 0; i < n; i++) edge.push(surface(1 - i / n, 1));
    for (let i = 0; i < n; i++) edge.push(surface(0, 1 - i / n));
    tube(edge, rim, true);
  };

  /* back: narrow at the waist, broad and rounded at the shoulders */
  const widths = [0.44, 0.4, 0.45, 0.57, 0.63, 0.55];
  panel((u, v) => {
    const at = v * (widths.length - 1), i = Math.min(widths.length - 2, Math.floor(at));
    const w = lerp(widths[i], widths[i + 1], at - i), s = 2 * u - 1;
    return [
      s * w,
      1.06 + v * 1.32 - 0.14 * s ** 4 * v ** 5 + 0.07 * s ** 4 * (1 - v) ** 5,
      -0.57 + 0.15 * s * s + 0.07 * Math.exp(-(((v - 0.22) / 0.18) ** 2)),
    ];
  }, 14, 20, 0.042);

  /* headrest on two stalks */
  panel((u, v) => {
    const s = 2 * u - 1;
    return [s * 0.36 * (0.86 + 0.14 * v), 2.55 + v * 0.33 - 0.035 * s ** 4 * v + 0.03 * s ** 4 * (1 - v), -0.6 + 0.13 * s * s];
  }, 9, 6, 0.034);
  for (const s of [-1, 1]) tube([[0.09 * s, 2.33, -0.61], [0.09 * s, 2.46, -0.66], [0.09 * s, 2.58, -0.62]], 0.022);

  /* seat, rolling down at the front edge */
  panel((u, v) => {
    const s = 2 * u - 1;
    return [s * (0.6 + 0.04 * Math.sin(v * Math.PI)), 0.79 + 0.06 * s ** 4 - 0.08 * v ** 6, -0.46 + v * 0.84];
  }, 16, 12, 0.05);

  /* the Y brace and spine behind the back */
  tube([[0, 0.7, -0.4], [0, 0.82, -0.66], [0, 1.12, -0.68], [0, 1.35, -0.64]], 0.055);
  for (const s of [-1, 1]) tube([[0, 1.3, -0.65], [0.22 * s, 1.56, -0.62], [0.52 * s, 1.93, -0.47]], 0.034);

  /* arms sweep out from the back and carry a soft pad */
  for (const s of [-1, 1]) {
    const arm = [[0.5 * s, 1.12, -0.5], [0.72 * s, 1.08, -0.43], [0.77 * s, 1.17, -0.25], [0.77 * s, 1.33, -0.13]];
    tube(arm, 0.044);
    joint(arm[0], 0.072);
    add(chair, box(0.19, 0.075, 0.54, 0.036), soft, 0.77 * s, 1.362, -0.09);
    tube([[0.5 * s, 0.72, -0.12], [0.6 * s, 0.76, -0.34], [0.5 * s, 1.1, -0.5]], 0.038);
  }

  /* tilt mechanism, lever and gas lift */
  add(chair, box(0.56, 0.15, 0.42, 0.06), frame, 0, 0.66, -0.08);
  tube([[0.26, 0.66, -0.06], [0.52, 0.64, -0.02]], 0.024);
  add(chair, cyl(0.042, 0.042, 0.11), soft, 0.55, 0.64, -0.015).rotation.z = Math.PI / 2;
  add(chair, cyl(0.055, 0.055, 0.36), mat(0x15171a, { roughness: 0.2, metalness: 0.6 }), 0, 0.45, -0.08);
  add(chair, cyl(0.1, 0.13, 0.17), frame, 0, 0.25, -0.08);

  /* five tapered spokes on twin-wheel casters */
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const from = V([0, 0.27, -0.08]);
    const to = V([Math.sin(angle) * 0.72, 0.19, Math.cos(angle) * 0.72 - 0.08]);
    const dir = to.clone().sub(from);
    const spoke = add(chair, cyl(0.038, 0.07, dir.length(), 16), frame);
    spoke.position.copy(from).addScaledVector(dir, 0.5);
    spoke.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    const caster = new THREE.Group();
    caster.position.set(to.x, 0, to.z);
    caster.rotation.y = angle + 0.7;
    add(caster, cyl(0.032, 0.032, 0.1), frame, 0, 0.16, 0);
    add(caster, box(0.07, 0.07, 0.14, 0.03), frame, 0, 0.13, 0);
    for (const side of [-1, 1]) {
      add(caster, cyl(0.092, 0.092, 0.05), soft, 0.045 * side, 0.092, 0).rotation.z = Math.PI / 2;
      add(caster, cyl(0.045, 0.045, 0.012), frame, 0.073 * side, 0.092, 0).rotation.z = Math.PI / 2;
    }
    chair.add(caster);
  }
  return chair;
}

import * as THREE from "three";

/* A mesh-back task chair in the Aeron mould: framed mesh back, seat and
   headrest, curved arms with soft pads, five tapered spokes on casters.
   Sized to him as the real one would be: 68 cm over the arms, its back just
   wider than his and its top level with his ears. */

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
    add(chair, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(V), closed), points.length * 7, r, 10, closed), frame);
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
  const widths = [0.37, 0.345, 0.385, 0.465, 0.505, 0.44];
  panel((u, v) => {
    const at = v * (widths.length - 1), i = Math.min(widths.length - 2, Math.floor(at));
    const w = lerp(widths[i], widths[i + 1], at - i), s = 2 * u - 1;
    return [
      s * w,
      1.04 + v * 1.0 - 0.12 * s ** 4 * v ** 5 + 0.06 * s ** 4 * (1 - v) ** 5,
      -0.55 + 0.13 * s * s + 0.07 * Math.exp(-(((v - 0.22) / 0.18) ** 2)),
    ];
  }, 12, 16, 0.033);

  /* headrest on two stalks */
  panel((u, v) => {
    const s = 2 * u - 1;
    return [s * 0.27 * (0.88 + 0.12 * v), 2.17 + v * 0.24 - 0.028 * s ** 4 * v + 0.024 * s ** 4 * (1 - v), -0.56 + 0.1 * s * s];
  }, 7, 5, 0.026);
  for (const s of [-1, 1]) tube([[0.07 * s, 2.01, -0.56], [0.07 * s, 2.09, -0.61], [0.07 * s, 2.19, -0.58]], 0.018);

  /* seat, rolling down at the front edge */
  panel((u, v) => {
    const s = 2 * u - 1;
    return [s * (0.5 + 0.03 * Math.sin(v * Math.PI)), 0.79 + 0.06 * s ** 4 - 0.08 * v ** 6, -0.46 + v * 0.84];
  }, 13, 12, 0.04);

  /* the Y brace and spine behind the back */
  tube([[0, 0.7, -0.38], [0, 0.82, -0.62], [0, 1.08, -0.65], [0, 1.28, -0.61]], 0.044);
  for (const s of [-1, 1]) tube([[0, 1.24, -0.62], [0.18 * s, 1.44, -0.59], [0.415 * s, 1.7, -0.46]], 0.027);

  /* arms sweep out from the back and carry a soft pad */
  for (const s of [-1, 1]) {
    const arm = [[0.41 * s, 1.1, -0.48], [0.6 * s, 1.07, -0.42], [0.65 * s, 1.15, -0.25], [0.65 * s, 1.27, -0.13]];
    tube(arm, 0.035);
    joint(arm[0], 0.056);
    add(chair, box(0.16, 0.06, 0.46, 0.029), soft, 0.655 * s, 1.295, -0.09);
    tube([[0.42 * s, 0.72, -0.12], [0.5 * s, 0.76, -0.33], [0.41 * s, 1.08, -0.48]], 0.03);
  }

  /* tilt mechanism, lever and gas lift */
  add(chair, box(0.46, 0.13, 0.38, 0.055), frame, 0, 0.66, -0.08);
  tube([[0.22, 0.66, -0.06], [0.43, 0.64, -0.02]], 0.019);
  add(chair, cyl(0.034, 0.034, 0.09), soft, 0.455, 0.64, -0.015).rotation.z = Math.PI / 2;
  add(chair, cyl(0.048, 0.048, 0.36), mat(0x15171a, { roughness: 0.2, metalness: 0.6 }), 0, 0.45, -0.08);
  add(chair, cyl(0.085, 0.11, 0.16), frame, 0, 0.25, -0.08);

  /* five tapered spokes on twin-wheel casters */
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const from = V([0, 0.27, -0.08]);
    const to = V([Math.sin(angle) * 0.62, 0.17, Math.cos(angle) * 0.62 - 0.08]);
    const dir = to.clone().sub(from);
    const spoke = add(chair, cyl(0.032, 0.058, dir.length(), 16), frame);
    spoke.position.copy(from).addScaledVector(dir, 0.5);
    spoke.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    const caster = new THREE.Group();
    caster.position.set(to.x, 0, to.z);
    caster.rotation.y = angle + 0.7;
    add(caster, cyl(0.027, 0.027, 0.09), frame, 0, 0.14, 0);
    add(caster, box(0.058, 0.058, 0.115, 0.025), frame, 0, 0.112, 0);
    for (const side of [-1, 1]) {
      add(caster, cyl(0.077, 0.077, 0.042), soft, 0.038 * side, 0.077, 0).rotation.z = Math.PI / 2;
      add(caster, cyl(0.037, 0.037, 0.01), frame, 0.061 * side, 0.077, 0).rotation.z = Math.PI / 2;
    }
    chair.add(caster);
  }
  return chair;
}

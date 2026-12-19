import * as THREE from "three";
import { bake } from "./devBake";
import { pile, weave } from "./devCloth";
import { AGENTS, calendar, motto, portrait, print } from "./devPosters";
import { contacts } from "./devLight";
import { WALL, nearest } from "./devView";

/* The room: one long wall, an oak floor, a window over the bed and one over
   the desk, and his things in between. Both windows look at the same sky, so
   the bed sees the night and the desk sees the day go by. The wall itself is
   the page's background: only shadows and light are drawn on it, over the
   page's text. */

const WINDOWS = {
  bed: { x: 0.35, y: 3.2, w: 2.7, h: 2.0, panes: 2 },
  desk: { x: 0, y: 3.32, w: 4.7, h: 2.2, panes: 3 },
};

const random = (seed) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};
const P2 = (points) => points.map(([a, b]) => new THREE.Vector2(a, b));

/* ----- the sky through the day: [p, high, low, far hills, near hills] ----- */
const SKY = [
  [0, 0x071225, 0x1b3552, 0x14283c, 0x0a1722],
  [0.015, 0x0b1930, 0x2a4668, 0x182d44, 0x0c1a26],
  [0.045, 0x37568c, 0xf0a483, 0x5a5a7c, 0x232f40],
  [0.085, 0x79aee0, 0xffd9ae, 0x9aa7b4, 0x4f6a5c],
  [0.27, 0x66b0ee, 0xdcf0fb, 0xa3bfca, 0x5d8a69],
  [0.53, 0x4aa0ea, 0xcfe9fb, 0x9dbdcc, 0x568a64],
  [0.61, 0x6c9fd6, 0xffe0ab, 0xb0a79c, 0x5b7a55],
  [0.668, 0x5d64a8, 0xff9458, 0x8c5e6c, 0x3a3f44],
  [0.735, 0x1f2c58, 0x9a5670, 0x3a3455, 0x171f2e],
  [0.805, 0x0b1830, 0x2a3f60, 0x182a40, 0x0c1824],
  [1, 0x071225, 0x1b3552, 0x14283c, 0x0a1722],
].map(([p, ...colors]) => [p, colors.map((c) => new THREE.Color(c))]);

const skyMaterial = () => new THREE.ShaderMaterial({
  uniforms: {
    cam: { value: 0 }, time: { value: 0 }, night: { value: 1 }, day: { value: 0 }, moon: { value: 1 },
    sun: { value: new THREE.Vector2() }, glow: { value: new THREE.Color() },
    high: { value: new THREE.Color() }, low: { value: new THREE.Color() },
    far: { value: new THREE.Color() }, near: { value: new THREE.Color() },
  },
  vertexShader: `
    varying vec2 at;
    uniform float cam;
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.0);
      at = vec2(w.x - cam, w.y); // endlessly far away: it stays put as he walks
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: `
    varying vec2 at;
    uniform float time, night, day, moon;
    uniform vec2 sun;
    uniform vec3 high, low, far, near, glow;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
    }
    float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 7.0) * 0.28 + noise(p * 4.3 + 3.0) * 0.17; }
    void main() {
      vec3 c = mix(low, high, smoothstep(2.35, 4.5, at.y));

      /* stars and a crescent moon */
      vec2 cell = floor(at * 9.0), in9 = fract(at * 9.0) - 0.5;
      float star = hash(cell);
      vec2 off = (vec2(hash(cell + 3.1), hash(cell + 9.7)) - 0.5) * 0.7;
      float twinkle = 0.65 + 0.35 * sin(time * (0.8 + star * 2.0) + star * 40.0);
      c += night * step(0.74, star) * smoothstep(0.10, 0.02, length(in9 - off)) * twinkle * vec3(0.75, 0.85, 1.0) * (star - 0.55) * 2.0;
      vec2 m = at - vec2(moon, 3.74);
      float disc = smoothstep(0.205, 0.19, length(m)) * smoothstep(0.17, 0.2, length(m - vec2(-0.085, 0.05)));
      c += night * (disc * vec3(1.0, 0.95, 0.82) + 0.16 * exp(-dot(m, m) * 5.0) * vec3(0.6, 0.75, 1.0));

      /* the sun, then clouds across it, bright on the side that faces it */
      float d = distance(at, sun);
      c += day * glow * (0.75 * exp(-d * d * 5.0) + 0.25 * exp(-d * 1.4));
      c = mix(c, vec3(1.0, 0.97, 0.88), day * smoothstep(0.2, 0.165, d));
      vec2 q = vec2(at.x * 0.62 + time * 0.014, at.y * 1.75);
      float warp = fbm(q * 1.3 + 4.0);
      float thick = fbm(q + warp * 0.55) * 0.72 + fbm(q * 3.4 + warp) * 0.28;
      float toward = fbm(q + warp * 0.55 + normalize(sun - at + 0.001) * vec2(0.1, 0.17)) * 0.72 + fbm(q * 3.4 + warp + 0.1) * 0.28;
      float cloud = smoothstep(0.47, 0.72, thick) * smoothstep(2.5, 3.3, at.y);
      float bright = clamp(0.62 + (thick - toward) * 3.2 - smoothstep(0.6, 0.9, thick) * 0.25, 0.0, 1.0);
      vec3 under = mix(high, low, 0.55) * 0.86, crown = mix(vec3(1.0), low + glow * 0.35, 0.22);
      c = mix(c, mix(under, crown, bright), cloud * (0.86 * day + 0.1));

      /* hills behind hills, each paler than the one in front */
      vec3 air = mix(low, far, 0.35);
      for (int i = 0; i < 4; i++) {
        float k = float(i), s = k * 7.3;
        float ridge = 2.95 - k * 0.135 + (0.24 - k * 0.025) * (fbm(vec2(at.x * (0.42 + k * 0.17) + s, s)) - 0.5) * 2.0 + 0.016 * (noise(vec2(at.x * 11.0 + s, s)) - 0.5);
        vec3 tone = mix(air, mix(far, near, k * 0.22), 0.42 + k * 0.17);
        float below = ridge - at.y;
        tone = mix(tone, air, smoothstep(0.0, 0.42, below) * (0.5 - k * 0.07)); // mist in the valleys
        tone *= 1.0 + day * 0.14 * (fbm(vec2(at.x * 5.0 + s, at.y * 9.0)) - 0.5);
        c = mix(c, tone, smoothstep(-0.008, 0.008, below));
      }

      /* the town, two streets deep, then the trees this side of it */
      for (int i = 0; i < 2; i++) {
        float k = float(i), size = 0.15 + k * 0.07, gx = at.x / size + k * 3.7;
        float lot = floor(gx), across = fract(gx), s = 11.0 + k * 31.0;
        float wide = 0.06 + 0.16 * hash(vec2(lot, s + 2.0));
        float roof = 2.36 - k * 0.09 + (0.3 - k * 0.04) * pow(hash(vec2(lot, s)), 1.6) * step(0.34, hash(vec2(lot, s + 5.0)));
        roof += step(0.5, hash(vec2(lot, s + 7.0))) * 0.035 * step(0.38, across) * step(across, 0.6);
        float wall = smoothstep(0.0, 0.03, across - wide) * smoothstep(0.0, 0.03, 1.0 - wide - across) * smoothstep(-0.004, 0.004, roof - at.y);
        float lean = smoothstep(0.35, 0.75, across) * 2.0 - 1.0; // one side of each is in shade
        float side = mix(1.0, 1.0 + 0.16 * lean * sign(sun.x - at.x), day);
        vec3 tone = mix(air, mix(near, vec3(0.86, 0.84, 0.8) * (0.25 + 0.75 * day), 0.34 * day * hash(vec2(lot, s + 9.0))), 0.6 + k * 0.22) * side;
        vec2 pane = vec2((across - wide) / (1.0 - 2.0 * wide) * (4.0 + k), at.y * (26.0 - k * 6.0)), in4 = fract(pane);
        float glass = smoothstep(0.2, 0.3, in4.x) * smoothstep(0.82, 0.72, in4.x) * smoothstep(0.24, 0.34, in4.y) * smoothstep(0.8, 0.7, in4.y) * step(at.y, roof - 0.03);
        float lit = step(0.6, hash(vec2(lot * 5.0 + floor(pane.x), floor(pane.y) + s)));
        tone = mix(tone, mix(tone * 0.72, high, 0.3), glass * day * 0.55);
        tone = mix(tone, mix(vec3(1.0, 0.7, 0.34), vec3(1.0, 0.88, 0.66), hash(vec2(lot, floor(pane.y)))), glass * lit * night * 0.9);
        c = mix(c, tone, wall);
      }
      for (int i = 0; i < 2; i++) {
        float k = float(i);
        float crowns = 2.3 - k * 0.1 + 0.075 * noise(vec2(at.x * (5.5 - k) + k * 9.0, 2.0)) + 0.035 * noise(vec2(at.x * 17.0 + k * 5.0, 5.0)) + 0.014 * noise(vec2(at.x * 47.0, 8.0)) + 0.05 * sin(at.x * 1.1 + 4.0 + k);
        float tuft = fbm(at * vec2(15.0, 20.0) + k * 13.0), depth = crowns - at.y;
        vec3 tone = mix(near, air, 0.16 - k * 0.12) * (0.72 + 0.62 * tuft * (0.35 + 0.65 * day) + day * 0.22 * smoothstep(0.1, 0.0, depth));
        c = mix(c, tone, smoothstep(-0.006, 0.01, depth));
      }

      /* the pane itself: a faint slant of reflected light */
      c += day * 0.035 * smoothstep(0.35, 0.65, sin(at.x * 1.15 + at.y * 1.5 + 0.6) * 0.5 + 0.5);
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`,
});

/* What the window throws on the floor: each point looks back up the light's
   path and asks whether it came through a pane. */
const patchMaterial = ({ x, y, w, h, panes }) => new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: { slope: { value: new THREE.Vector2(0.2, 1) }, tint: { value: new THREE.Color() }, power: { value: 0 } },
  vertexShader: `
    varying vec3 at;
    void main() {
      at = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    varying vec3 at;
    uniform vec2 slope;
    uniform vec3 tint;
    uniform float power;
    void main() {
      float deep = at.z;
      vec2 p = vec2(at.x - slope.x * deep, slope.y * deep) - vec2(${x.toFixed(3)}, ${y.toFixed(3)});
      float soft = 0.03 + deep * 0.02;
      vec2 q = vec2(${(w / 2).toFixed(3)}, ${(h / 2).toFixed(3)}) - abs(p);
      float pane = smoothstep(0.0, soft * 2.0, q.x) * smoothstep(0.0, soft * 2.0, q.y);
      float bar = abs(fract((p.x / ${w.toFixed(3)} + 0.5) * ${panes.toFixed(1)} + 0.5) - 0.5) * ${(w / panes).toFixed(3)};
      pane *= smoothstep(0.02, 0.02 + soft * 1.5, bar);
      gl_FragColor = vec4(tint, pane * power * (1.0 - smoothstep(3.0, 6.0, deep)));
    }`,
});

/* Light on the wall itself. It only adds to the page behind the canvas. */
const glowMaterial = (color) => new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor,
  uniforms: { tint: { value: new THREE.Color(color) }, power: { value: 0 } },
  vertexShader: "varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `
    varying vec2 vUv;
    uniform vec3 tint;
    uniform float power;
    void main() {
      float r = length(vUv);
      float fall = pow(max(0.0, 1.0 - r), 2.2);
      gl_FragColor = vec4(tint * fall * power, 1.0);
    }`,
});

export function createRoom({ add, mat, box, cyl, font, oak }) {
  const room = new THREE.Group();
  const flat = (m) => {
    m.castShadow = false;
    return m;
  };
  const lathe = (points, around = 40) => new THREE.LatheGeometry(P2(points), around);

  /* ----- the floor ----- */
  const WIDTH = 64, DEPTH = 20;
  const floor = flat(add(room, new THREE.PlaneGeometry(WIDTH, DEPTH), oak.material, 0, 0, WALL + DEPTH / 2));
  floor.rotation.x = -Math.PI / 2;
  floor.userData.flat = true;

  /* ----- the wall: nothing but the shadows that fall on it ----- */
  const shade = new THREE.ShadowMaterial({ color: 0x0a1a12, opacity: 0.2, depthWrite: false });
  const wall = flat(add(room, new THREE.PlaneGeometry(WIDTH, 16), shade, 0, 8, WALL));
  wall.userData.flat = true;
  /* it darkens a little toward the floor, as corners do */
  const corners = flat(add(room, new THREE.PlaneGeometry(WIDTH, 9), new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { power: { value: 1 } },
    vertexShader: "varying vec3 at; void main() { at = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0); }",
    fragmentShader: `
      varying vec3 at;
      uniform float power;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        float low = exp(-(at.y - 0.2) * 1.2) * 0.17;
        gl_FragColor = vec4(0.05, 0.05, 0.03, low * power + (hash(floor(gl_FragCoord.xy)) - 0.5) * 0.008);
      }`,
  }), 0, 4.5, WALL + 0.003));
  corners.userData.flat = true;
  const trim = mat(0xfafcfb, { roughness: 0.6 });
  const skirting = flat(add(room, box(WIDTH, 0.24, 0.05, 0.012), trim, 0, 0.12, WALL + 0.02));

  const linen = mat(0xeeece4, { roughness: 1, side: THREE.DoubleSide, bumpMap: weave(8, false), bumpScale: 1, vertexColors: true, emissive: 0xfff1dc, emissiveIntensity: 0 });
  const dark = mat(0x1b2420, { roughness: 0.6 });
  const ash = mat(0xd9c3a0, { roughness: 0.7 });
  const sky = skyMaterial();
  const patches = [], places = [];
  const place = (key) => {
    const group = new THREE.Group();
    room.add(group);
    places.push([group, key]);
    return group;
  };

  const windowAt = (group, { x, y, w, h, panes }, curtains) => {
    const view = flat(add(group, new THREE.PlaneGeometry(w, h), sky, x, y, WALL + 0.012));
    view.receiveShadow = false;
    for (const s of [-1, 1]) {
      flat(add(group, box(0.12, h + 0.22, 0.16, 0.015), trim, x + s * (w / 2 + 0.05), y, WALL + 0.08));
      add(group, box(w + 0.1, 0.11, 0.16, 0.015), trim, x, y + s * (h / 2 + 0.05), WALL + 0.08);
      flat(add(group, box(0.05, h, 0.05, 0.01), trim, x + s * (w / 2 - 0.025), y, WALL + 0.045));
      flat(add(group, box(w, 0.05, 0.05, 0.01), trim, x, y + s * (h / 2 - 0.025), WALL + 0.045));
    }
    add(group, box(w + 0.5, 0.07, 0.3, 0.015), trim, x, y - h / 2 - 0.12, WALL + 0.14);
    for (let i = 1; i < panes; i++) flat(add(group, box(0.07, h, 0.07, 0.012), trim, x - w / 2 + (w * i) / panes, y, WALL + 0.05));

    if (curtains) {
      const top = y + h / 2 + 0.3, long = h + 0.9;
      add(group, cyl(0.022, 0.022, w + 1.5, 12), dark, x, top, WALL + 0.24).rotation.z = Math.PI / 2;
      for (const s of [-1, 1]) {
        flat(add(group, new THREE.SphereGeometry(0.045, 16, 12), dark, x + s * (w / 2 + 0.76), top, WALL + 0.24));
        const cloth = new THREE.PlaneGeometry(1, long, 170, 36), p = cloth.attributes.position, tones = [];
        const PLEATS = 7;
        for (let i = 0; i < p.count; i++) {
          const v = p.getX(i) + 0.5, fall = 0.5 - p.getY(i) / long, loose = THREE.MathUtils.smoothstep(fall, 0.02, 0.4);
          /* pinched tight under the rod; lower down the folds open, wander and differ */
          const drift = 0.2 * Math.sin(v * 9 + s * 2) * loose + 0.1 * Math.sin(fall * 5 + v * 4 + s) * loose;
          const phase = (v * PLEATS + drift) * Math.PI * 2, wave = Math.sin(phase);
          const deep = 0.034 + 0.034 * loose + 0.016 * loose * Math.sin(v * 13 + s * 3);
          const x = (v - 0.5) * (0.62 + 0.06 * fall) + 0.021 * loose * Math.sin(phase * 2); // folds lean over their own valleys
          const z = deep * Math.sign(wave) * Math.abs(wave) ** (1 - 0.3 * loose) + 0.006 * Math.sin(v * 31 + fall * 17) * loose;
          p.setXYZ(i, x, p.getY(i), z);
          const shade = (0.6 + 0.4 * THREE.MathUtils.smoothstep(z, -0.06, 0.035)) * (fall < 0.014 || fall > 0.974 ? 0.93 : 1);
          tones.push(shade, shade, shade * 0.99);
        }
        cloth.setAttribute("color", new THREE.Float32BufferAttribute(tones, 3));
        cloth.computeVertexNormals();
        add(group, cloth, linen, x + s * (w / 2 + 0.36), top - 0.02 - long / 2, WALL + 0.24);
      }
    }

    const light = patchMaterial({ x, y, w, h, panes });
    patches.push(light);
    const pool = flat(add(group, new THREE.PlaneGeometry(9, 6).rotateX(-Math.PI / 2).translate(0, 0, 3), light, 0, 0.016, WALL));
    pool.receiveShadow = false;
    pool.renderOrder = 1;
  };

  /* a print behind glass in a thin frame */
  const picture = (group, map, w, h, x, y, frame = dark, mount = 0) => {
    add(group, box(w + mount * 2 + 0.08, h + mount * 2 + 0.08, 0.07, 0.012), frame, x, y, WALL + 0.036);
    if (mount) flat(add(group, new THREE.PlaneGeometry(w + mount * 2, h + mount * 2), 0xfbfcfb, x, y, WALL + 0.0725));
    flat(add(group, new THREE.PlaneGeometry(w, h), mat(0xffffff, { map, roughness: 0.45 }), x, y, WALL + 0.074));
  };

  /* ----- by the bed ----- */
  const byBed = place("bed");
  windowAt(byBed, WINDOWS.bed, true);
  const rug = flat(add(byBed, cyl(1.5, 1.5, 0.014, 96), mat(0xf3f1e9, { roughness: 1, map: pile(3.4), bumpMap: pile(3.4), bumpScale: 4 }), 0.35, 0.007, -0.25));
  rug.scale.set(1.15, 1, 0.56);
  const lampWash = glowMaterial(0xff9c4a);
  const wash = flat(add(byBed, new THREE.PlaneGeometry(6.4, 6.4), lampWash, -2.6, 1.5, WALL + 0.006));
  wash.receiveShadow = false;

  picture(place("poster"), motto(font), 0.93, 1.24, 0, 3.32);

  const plant = place("plant");
  const green = new THREE.Group();
  green.position.set(0, 0, WALL + 0.66);
  plant.add(green);
  add(green, lathe([[0, 0], [0.22, 0], [0.25, 0.03], [0.31, 0.5], [0.3, 0.53], [0.27, 0.53], [0.26, 0.46], [0, 0.46]]), mat(0xf2f4f1, { roughness: 0.55 }));
  add(green, cyl(0.262, 0.262, 0.01), mat(0x2d2119, { roughness: 1, bumpMap: weave(3, false), bumpScale: 6 }), 0, 0.465, 0);
  const blade = new THREE.PlaneGeometry(1, 1, 12, 18), bp = blade.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const u = bp.getY(i) + 0.5, a = bp.getX(i) * 2;
    /* broad toward the tip, waisted near the stalk, wavy at the rim */
    const wide = 0.128 * Math.sin(Math.PI * Math.min(1, u * 0.96 + 0.035) ** 1.35) ** 0.62 * (0.78 + 0.34 * u);
    const rim = Math.abs(a) ** 3 * 0.014 * Math.sin(u * 19 + (a > 0 ? 1.3 : 0));
    bp.setXYZ(i, a * wide, u * 0.4, 0.05 * a * a * Math.sin(Math.PI * u) - 0.12 * u ** 2.2 + rim + 0.004 * Math.cos(a * 4) );
  }
  blade.computeVertexNormals();
  const veins = print(256, 384, (ctx, w, h) => {
    const fill = ctx.createLinearGradient(0, 0, w, 0);
    [[0, "#8fa68c"], [0.5, "#ffffff"], [1, "#8fa68c"]].forEach(([at, c]) => fill.addColorStop(at, c));
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#e9ffd2";
    ctx.lineCap = "round";
    const line = (width, alpha, ...pts) => {
      ctx.lineWidth = width;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(pts[0], pts[1]);
      ctx.quadraticCurveTo(...pts.slice(2));
      ctx.stroke();
    };
    ctx.globalCompositeOperation = "lighter";
    line(9, 0.8, w / 2, h, w / 2, h / 2, w / 2, 8);
    for (let i = 0; i < 8; i++) for (const s of [-1, 1]) {
      const y = h - 34 - i * 43;
      line(4, 0.55, w / 2, y, w / 2 + s * w * 0.28, y - 16, w / 2 + s * w * 0.47, y - 62);
      for (let k = 1; k < 4; k++) line(1.5, 0.3, w / 2 + s * k * 30, y - 8 * k, w / 2 + s * (k * 30 + 6), y - 8 * k - 18, w / 2 + s * (k * 30 + 4), y - 8 * k - 38);
    }
  });
  const leaf = mat(0x2f6d3a, { map: veins, roughness: 0.38, side: THREE.DoubleSide, bumpMap: veins, bumpScale: 1.5 });
  const old = mat(0x24592f, { map: veins, roughness: 0.42, side: THREE.DoubleSide, bumpMap: veins, bumpScale: 1.5 });
  const young = mat(0x5b9a48, { map: veins, roughness: 0.4, side: THREE.DoubleSide, bumpMap: veins, bumpScale: 1.2 });
  const bark = mat(0x6b543c, { roughness: 0.9 });
  const sprout = (parent, stems, y0, size) => stems.forEach(([out, turn, tall, count], k) => {
    const c = Math.cos(turn), s = Math.sin(turn);
    const stem = new THREE.CatmullRomCurve3([
      new THREE.Vector3(c * 0.03, y0, s * 0.03),
      new THREE.Vector3(c * out * 1.2 + 0.02 * Math.sin(k * 5), y0 + tall * 0.5, s * out * 1.2),
      new THREE.Vector3(c * out * 2.2, y0 + tall, s * out * 2.2),
    ]);
    add(parent, new THREE.TubeGeometry(stem, 24, 0.017 * size, 10), bark);
    for (let i = 0; i < count; i++) {
      const u = 0.2 + (0.8 * i) / (count - 1), wobble = Math.sin(i * 7.3 + k * 3.1);
      const l = add(parent, blade, i > count - 4 ? young : (i + k) % 3 ? leaf : old);
      l.position.copy(stem.getPoint(u));
      l.rotation.set(0.22 + (1 - u) * 1.05 + 0.2 * wobble, i * 2.4 + k + 0.3 * wobble, 0.14 * wobble, "YXZ");
      l.scale.setScalar(size * (0.74 + 0.36 * Math.sin(Math.PI * Math.min(1, u * 0.95)) + 0.08 * wobble));
    }
  });
  sprout(green, [[0.01, 0, 1.4, 17], [0.1, 1.9, 1.08, 13], [0.09, 4.1, 0.9, 12]], 0.45, 1);

  /* ----- the agents' portraits, two rows of three ----- */
  const gallery = place("gallery");
  const brass = mat(0xc79a4b, { metalness: 0.55, roughness: 0.35 });
  AGENTS.forEach((agent, i) => {
    const x = ((i % 3) - 1) * 1.26, y = i < 3 ? 3.46 : 2.02;
    picture(gallery, portrait(agent, font), 0.86, 1.04, x, y, i ? dark : brass, 0.07);
  });

  /* ----- over the desk ----- */
  windowAt(place("desk"), WINDOWS.desk, false);

  /* ----- the calendar, on its nail ----- */
  const month = place("calendar");
  const sheets = new THREE.Group();
  sheets.position.set(0, 3.22, WALL);
  month.add(sheets);
  for (let i = 0; i < 3; i++) add(sheets, box(1.16, 1.45, 0.012, 0.004), 0xf1f3f1, 0.004 * i, -0.006 * i, 0.014 + i * 0.013);
  flat(add(sheets, new THREE.PlaneGeometry(1.16, 1.45), mat(0xffffff, { map: calendar(font), roughness: 0.7 }), 0, 0, 0.056));
  for (let i = 0; i < 15; i++) flat(add(sheets, new THREE.TorusGeometry(0.026, 0.006, 8, 18), 0x2a3630, -0.49 + i * 0.07, 0.725, 0.045)).rotation.y = Math.PI / 2;
  flat(add(sheets, cyl(0.014, 0.014, 0.06, 12), 0x2a3630, 0, 0.86, 0.03)).rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) {
    const cord = add(sheets, cyl(0.004, 0.004, 0.29, 6), 0x2a3630, 0.13 * s, 0.79, 0.045);
    cord.rotation.z = s * 1.09;
  }

  /* ----- the bookshelf: three by three ----- */
  const shelf = place("shelf");
  const unit = new THREE.Group();
  unit.position.set(0, 0, WALL + 0.27);
  shelf.add(unit);
  const W = 3.5, rows = [0.1, 0.66, 1.22], topAt = 1.78;
  for (const x of [-W / 2, -W / 6, W / 6, W / 2]) add(unit, box(0.05, topAt + 0.02, 0.44, 0.01), ash, x, topAt / 2 + 0.01, 0);
  for (const y of [...rows, topAt]) add(unit, box(W + 0.05, 0.05, 0.44, 0.01), ash, 0, y, 0);
  flat(add(unit, box(W, topAt, 0.02, 0.004), 0xbfa780, 0, topAt / 2, -0.2));
  const rnd = random(29);
  const covers = [0x087443, 0x0d1b14, 0xf4f1ea, 0x12b76a, 0x2f4a3d, 0xd8e6dc, 0xb0563a, 0x1c2b4a];
  /* how full each compartment is, bottom row first */
  [[0.98, 0.5, 0.9], [0.62, 0.98, 0.42], [0.98, 0.46, 0.98]].forEach((line, row) => line.forEach((full, col) => {
    const from = -W / 2 + (col * W) / 3 + 0.045, room = W / 3 - 0.09;
    let x = from;
    while (x < from + room * full - 0.05) {
      const thick = 0.035 + rnd() * 0.05, tall = 0.31 + rnd() * 0.15;
      const book = add(unit, box(thick - 0.004, tall, 0.27 + rnd() * 0.05, 0.006), covers[Math.floor(rnd() * covers.length)], x + thick / 2, rows[row] + 0.025 + tall / 2, 0.02);
      x += thick;
      if (full < 0.9 && x >= from + room * full - 0.05) { // the last one leans
        book.rotation.z = 0.2;
        book.position.x += 0.05;
      }
    }
  }));
  const metal = mat(0xb9c0c4, { metalness: 0.6, roughness: 0.35 });
  [-0.04, 0.12].forEach((z, i) => {
    const bar = new THREE.Group();
    bar.position.set(0.28 + i * 0.03, rows[0] + 0.11, z);
    add(bar, cyl(0.018, 0.018, 0.34, 12), metal).rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) add(bar, cyl(0.085, 0.085, 0.1, 6), 0x1c2320, 0.14 * s, 0, 0).rotation.z = Math.PI / 2;
    unit.add(bar);
  });
  /* headphones' case, a small cactus, a framed flow */
  const pot = new THREE.Group();
  pot.position.set(1.42, rows[1] + 0.025, 0.04);
  add(pot, lathe([[0, 0], [0.075, 0], [0.095, 0.13], [0, 0.13]], 28), 0x12b76a);
  add(pot, new THREE.CapsuleGeometry(0.05, 0.11, 6, 16), 0x2f6b45, 0, 0.22, 0);
  add(pot, new THREE.CapsuleGeometry(0.025, 0.04, 6, 12), 0x2f6b45, 0.06, 0.24, 0).rotation.z = -0.7;
  unit.add(pot);
  const flow = print(420, 300, (ctx, w, h) => {
    ctx.fillStyle = "#0d1b14";
    ctx.fillRect(0, 0, w, h);
    const dots = [[70, 150], [180, 150], [300, 75], [300, 225]];
    ctx.strokeStyle = "#6f8f7f";
    ctx.lineWidth = 6;
    ctx.setLineDash([2, 13]);
    ctx.lineCap = "round";
    [[0, 1], [1, 2], [1, 3]].forEach(([a, b]) => {
      ctx.beginPath();
      ctx.moveTo(...dots[a]);
      ctx.lineTo(...dots[b]);
      ctx.stroke();
    });
    dots.forEach(([x, y], i) => {
      ctx.fillStyle = ["#12b76a", "#ffffff", "#8ee0b4", "#ea4b71"][i];
      ctx.beginPath();
      ctx.arc(x, y, 36, 0, 7);
      ctx.fill();
    });
  });
  const desktop = new THREE.Group();
  desktop.position.set(0.28, rows[2] + 0.2, 0.04);
  desktop.rotation.x = -0.16;
  add(desktop, box(0.48, 0.35, 0.025, 0.006), dark);
  flat(add(desktop, new THREE.PlaneGeometry(0.44, 0.31), mat(0xffffff, { map: flow, roughness: 0.4 }), 0, 0, 0.0135));
  unit.add(desktop);
  /* on top: a cup, a pile to read, something green */
  const gold = mat(0xd9a441, { metalness: 0.7, roughness: 0.28, side: THREE.DoubleSide });
  const cup = new THREE.Group();
  cup.position.set(-1.35, topAt + 0.025, 0.02);
  add(cup, cyl(0.1, 0.12, 0.08), 0x1b2420, 0, 0.04, 0);
  add(cup, lathe([[0.02, 0.08], [0.03, 0.16], [0.11, 0.24], [0.14, 0.4], [0.125, 0.4], [0.1, 0.26], [0, 0.2]], 32), gold);
  for (const s of [-1, 1]) add(cup, new THREE.TorusGeometry(0.05, 0.011, 10, 24), gold, 0.145 * s, 0.32, 0);
  unit.add(cup);
  [[0.1, 0x087443, 0.1], [0.07, 0xf4f1ea, -0.12], [0.06, 0x0d1b14, 0.05]].reduce((y, [tall, color, turn]) => {
    add(unit, box(0.42, tall, 0.28, 0.008), color, -0.72, y + tall / 2, 0.02).rotation.y = turn;
    return y + tall;
  }, topAt + 0.025);
  const small = new THREE.Group();
  small.position.set(1.36, topAt + 0.025, 0);
  add(small, lathe([[0, 0], [0.09, 0], [0.12, 0.19], [0.1, 0.19], [0, 0.17]], 28), mat(0xf2f4f1, { roughness: 0.55 }));
  sprout(small, [[0.05, 0.4, 0.26, 5], [0.06, 2.6, 0.22, 5], [0.05, 4.6, 0.18, 4]], 0.17, 0.5);
  unit.add(small);

  /* ----- a floor lamp for the evening ----- */
  const corner = place("lamp");
  const tripod = new THREE.Group();
  tripod.position.set(0, 0, WALL + 0.62);
  corner.add(tripod);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5, leg = add(tripod, cyl(0.02, 0.026, 2.0, 12), ash, Math.cos(a) * 0.17, 0.98, Math.sin(a) * 0.17);
    leg.rotation.set(Math.sin(a) * -0.17, 0, Math.cos(a) * 0.17);
  }
  add(tripod, cyl(0.06, 0.06, 0.08), dark, 0, 1.96, 0);
  const lit = mat(0xf7ead4, { roughness: 0.9, side: THREE.DoubleSide, emissive: 0xffb765, emissiveIntensity: 0 });
  flat(add(tripod, new THREE.CylinderGeometry(0.27, 0.38, 0.52, 48, 1, true), lit, 0, 2.2, 0));
  const evening = new THREE.PointLight(0xffb873, 0, 9, 1.3);
  evening.position.set(0, 2.2, 0.35);
  tripod.add(evening);
  const cornerWash = glowMaterial(0xffa45c);
  flat(add(corner, new THREE.PlaneGeometry(9, 7.5), cornerWash, 0, 2.3, WALL + 0.006)).receiveShadow = false;

  plant.add(contacts([[0, 0.009, WALL + 0.66, 0.3, 0.3, 0.2, 0.6], [0, 0.009, WALL + 0.66, 0.6, 0.6, 0.5, 0.2]]));
  shelf.add(contacts([[0, 0.009, WALL + 0.27, 3.5, 0.44, 0.12, 0.6], [0, 0.009, WALL + 0.35, 3.5, 0.7, 0.5, 0.22]]));
  corner.add(contacts([0, 1, 2].map((i) => {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    return [Math.cos(a) * 0.34, 0.009, WALL + 0.62 + Math.sin(a) * 0.34, 0.04, 0.04, 0.09, 0.6];
  })));
  patches.forEach((m) => (m.userData.pool = true));
  places.forEach(([group]) => bake(group));
  room.traverse((o) => {
    if (o.isMesh && o.material.isShaderMaterial && o.material !== sky) o.userData.flat = true;
  });

  const FRAME = { night: new THREE.Color(0x6f8a7d), day: new THREE.Color(0xffffff) };
  const OAK = { night: new THREE.Color(0x7f97a4), day: new THREE.Color(0xffffff) };
  const tones = ["high", "low", "far", "near"];
  const u = sky.uniforms, warm = new THREE.Color(0xff9a4d), clear = new THREE.Color(0xfff3d6);
  const moonlight = new THREE.Color(0x8fb4ff), sunlight = new THREE.Color(0xfff0d2), low = new THREE.Color(0xffa869);
  const { clamp, smoothstep, lerp } = THREE.MathUtils;

  return {
    room,
    /* cam: where along the wall we stand */
    place: (cam, layout, time) => {
      places.forEach(([group, key]) => (group.position.x = nearest(layout.items[key] ?? (key === "desk" ? layout.desk : 0), cam, layout.loop)));
      oak.uniforms.tile.value = layout.loop / layout.boards;
      floor.position.x = wall.position.x = corners.position.x = skirting.position.x = cam;
      u.cam.value = cam;
      u.moon.value = layout.moon;
      u.time.value = time;
    },
    light: (p, { cam, daylight: d, golden, lamp, evening: on }, layout) => {
      const g = Math.min(1, golden);
      let i = 0;
      while (i < SKY.length - 2 && p > SKY[i + 1][0]) i++;
      const k = (p - SKY[i][0]) / (SKY[i + 1][0] - SKY[i][0]);
      tones.forEach((name, j) => u[name].value.lerpColors(SKY[i][1][j], SKY[i + 1][1][j], k));
      const moon = 1 - smoothstep(d, 0.05, 0.5);
      u.night.value = moon;
      u.day.value = smoothstep(d, 0.15, 0.6);
      /* the sun comes up in the bed's window, then crosses the desk's while he
         works; it moves from one to the other while neither shows it */
      const up = smoothstep(p, 0.022, 0.12), arc = clamp((p - 0.28) / (0.705 - 0.28), 0, 1);
      const on2 = p > 0.5 ? 1 : smoothstep(cam, 4, layout.desk - 6);
      const dawn = { x: layout.dawn + up * 0.25, y: 2.3 + up * 1.25 };
      u.sun.value.set(lerp(dawn.x, -2.05 + 4.1 * arc, on2), lerp(dawn.y, 2.55 + 1.62 * Math.sin(Math.PI * arc), on2));
      u.glow.value.lerpColors(clear, warm, g);

      trim.color.lerpColors(FRAME.night, FRAME.day, d);
      linen.emissiveIntensity = 0.16 * d;
      oak.uniforms.tint.value.lerpColors(OAK.night, OAK.day, d);
      corners.material.uniforms.power.value = lerp(0.5, 1, d);
      shade.opacity = lerp(0.42, 0.16, d);
      lampWash.uniforms.power.value = lamp * (1 - d * 0.9) * 0.34;
      evening.intensity = on * 13;
      lit.emissiveIntensity = on * 1.05;
      cornerWash.uniforms.power.value = on * 0.3;
      patches.forEach(({ uniforms }, i) => {
        const dim = moon > 0.5, x = i ? u.sun.value.x : 1.3, y = i ? u.sun.value.y : dawn.y;
        uniforms.slope.value.set(dim ? 0.22 : -x * 0.34, dim ? 1.05 : 0.62 + (y - 2.4) * 0.42);
        uniforms.tint.value.lerpColors(sunlight, low, g).lerp(moonlight, moon);
        uniforms.power.value = dim ? 0.2 * (moon - 0.5) * 2 : 0.2 * u.day.value;
      });
    },
  };
}

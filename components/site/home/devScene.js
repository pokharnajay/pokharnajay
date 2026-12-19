import * as THREE from "three";
import { createHead } from "./devHead";
import { screenMaterials } from "./devScreens";
import { createController } from "./devController";
import { createBody } from "./devBody";
import { createConsole } from "./devConsole";
import { createChair } from "./devChair";
import { createBed } from "./devBed";
import { bake } from "./devBake";
import { day, DESK_Z } from "./devDay";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/* A stylised developer living one day on a round platform, built from
   primitives (no model download). Scroll drives the day (devDay.js): asleep,
   up, a run to the desk, work, and back to bed. At the desk his head follows
   the pointer; dragging turns the platform. */

const C = {
  skin: 0xdaab8c, hoodie: 0x18201c, hoodieDark: 0x0f1612,
  ink: 0x0d1b14, green: 0x12b76a, jade: 0x087443, wash: 0xdcefe4,
  white: 0xf6f8f7, jeans: 0x3d5268, metal: 0x2a3630, coffee: 0x4a2b18,
};

export function createDevScene(host, { track, days, copy, onDay }) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  const world = new THREE.Group();
  scene.add(world);

  const mats = new Map();
  const mat = (color, extra) => {
    if (extra) return new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...extra });
    if (!mats.has(color)) mats.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.75 }));
    return mats.get(color);
  };
  const add = (parent, geo, material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, typeof material === "number" ? mat(material) : material);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const ball = (r, s = 32) => new THREE.SphereGeometry(r, s, s);
  const box = (w, h, d, r = 0.04) => new RoundedBoxGeometry(w, h, d, 3, r);
  const cyl = (a, b, h, s = 32) => new THREE.CylinderGeometry(a, b, h, s);
  const capsule = (r, l) => new THREE.CapsuleGeometry(r, l, 6, 20);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  /* A rounded limb from one point to another. */
  const limb = (parent, a, b, r, material) => {
    const d = b.clone().sub(a);
    const m = add(parent, capsule(r, d.length()), material);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
    return m;
  };

  /* ----- platform ----- */
  add(world, cyl(3.4, 3.5, 0.14, 96), C.wash, 0, -0.07, 0).castShadow = false;
  const set = new THREE.Group(); // the desk and what stands on it
  set.position.z = DESK_Z;
  world.add(set);

  const chair = createChair({ add, mat, box, cyl });
  world.add(chair);
  const { bed, update: cover, light: lampLight } = createBed({ add, mat, box, cyl });
  world.add(bed);

  /* him: hips, legs and feet stand on the floor; the spine leans above them */
  const root = new THREE.Group();
  const spine = new THREE.Group();
  const person = new THREE.Group();
  person.position.y = -0.98; // the upper body is modelled seated, hips at 0.98
  world.add(root);
  root.add(spine);
  spine.add(person);

  /* The strap's printed top: black with a white swoosh. */
  const strapMaterial = (() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 212;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#101311";
    ctx.fillRect(0, 0, 512, 212);
    ctx.fillStyle = "#f6f8f7";
    ctx.beginPath();
    ctx.moveTo(414, 46);
    ctx.bezierCurveTo(305, 112, 232, 160, 184, 170);
    ctx.bezierCurveTo(132, 182, 100, 160, 108, 124);
    ctx.bezierCurveTo(113, 98, 134, 72, 163, 50);
    ctx.bezierCurveTo(146, 86, 146, 116, 170, 122);
    ctx.bezierCurveTo(200, 130, 252, 110, 414, 46);
    ctx.fill();
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.55, side: THREE.DoubleSide });
  })();
  /* wraps the print over the strap's arch */
  const strapGeo = new THREE.PlaneGeometry(1, 1, 40, 4);
  const sp = strapGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const u = sp.getX(i) + 0.5, v = sp.getY(i) + 0.5;
    const a = Math.PI * (1 - u);
    sp.setXYZ(i, Math.cos(a) * 0.1495, 0.078 + Math.sin(a) * 0.1345, -0.008 + (1 - v) * 0.146);
  }
  strapGeo.computeVertexNormals();

  /* A foot-shaped slab: round heel, narrow arch, wide ball, slanted toes. */
  const outline = (sx, sz, depth, bevel, size) => {
    const f = new THREE.Shape();
    const P = (x, z) => [x * sx, z * sz];
    const curve = (a, b, c) => f.bezierCurveTo(...P(...a), ...P(...b), ...P(...c));
    f.moveTo(...P(0, -0.275));
    curve([0.07, -0.275], [0.12, -0.23], [0.12, -0.16]);
    curve([0.12, -0.08], [0.118, -0.02], [0.135, 0.06]);
    curve([0.158, 0.14], [0.152, 0.21], [0.11, 0.255]);
    curve([0.07, 0.295], [-0.02, 0.315], [-0.08, 0.295]);
    curve([-0.145, 0.27], [-0.152, 0.18], [-0.135, 0.1]);
    curve([-0.115, 0.02], [-0.092, -0.06], [-0.108, -0.14]);
    curve([-0.122, -0.22], [-0.08, -0.275], [0, -0.275]);
    const geo = new THREE.ExtrudeGeometry(f, {
      depth, curveSegments: 24, bevelEnabled: true, bevelThickness: bevel, bevelSize: size, bevelSegments: 5,
    });
    return geo.rotateX(Math.PI / 2); // shape y → z, extruded downward
  };

  /* ----- bare feet, and the slides they step into ----- */
  const feet = [-1, 1].map((s) => {
    const foot = new THREE.Group();
    foot.userData.live = true;
    const bare = new THREE.Group();
    bare.scale.x = s; // big toe toward the middle
    foot.add(bare);
    add(bare, outline(0.56, 0.68, 0.022, 0.032, 0.024), C.skin, 0, 0.138, -0.025);
    add(foot, cyl(0.07, 0.08, 0.2), C.skin, 0, 0.22, -0.11);
    add(foot, ball(0.085, 20), C.skin, 0, 0.16, -0.12).scale.set(0.9, 0.8, 1.1);
    [[0.033, -0.062, 0.19], [0.025, -0.019, 0.196], [0.023, 0.018, 0.184], [0.021, 0.051, 0.168], [0.019, 0.08, 0.149]].forEach(([r, x, z]) => {
      add(foot, capsule(r, 0.035), C.skin, x * s, 0.086 + r, z).rotation.x = Math.PI / 2;
      add(foot, ball(r * 0.55, 12), 0xe6b9a5, x * s, 0.086 + r * 1.75, z + r * 0.75).scale.set(1, 0.35, 1.2);
    });

    const slide = new THREE.Group();
    slide.userData.live = true;
    const sole = new THREE.Group();
    sole.scale.x = s;
    slide.add(sole);
    add(sole, outline(1, 1, 0.045, 0.018, 0.016), C.ink, 0, 0.063, 0);
    add(sole, outline(0.85, 0.9, 0.004, 0.004, 0.006), 0x232b27, 0, 0.085, 0);
    const arch = new THREE.Shape();
    arch.absellipse(0, 0, 0.14, 0.125, 0, Math.PI, false);
    arch.absellipse(0, 0, 0.115, 0.104, Math.PI, 0, true);
    add(slide, new THREE.ExtrudeGeometry(arch, {
      depth: 0.15, curveSegments: 32, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.008, bevelSegments: 4,
    }), C.ink, 0, 0.078, -0.01);
    add(slide, strapGeo, strapMaterial);
    root.add(foot);
    world.add(slide);
    bake(foot);
    bake(slide);
    return { foot, slide };
  });

  /* ----- body ----- */
  add(person, cyl(0.145, 0.165, 0.38), C.skin, 0, 2.28, 0.02);
  const collar = add(person, new THREE.TorusGeometry(0.22, 0.085, 16, 40), C.hoodieDark, 0, 2.14, 0);
  collar.rotation.x = Math.PI / 2 - 0.22;
  const hood = add(person, ball(0.3), C.hoodieDark, 0, 1.93, -0.22);
  hood.scale.set(1.2, 0.62, 0.45); // lies flat on his back
  for (const s of [-1, 1]) {
    limb(person, V(0.09 * s, 2.05, 0.3), V(0.11 * s, 1.62, 0.33), 0.009, 0xd9e2dd);
    add(person, cyl(0.014, 0.014, 0.05), 0xb9c0c4, 0.11 * s, 1.59, 0.332);
  }
  const body = createBody({ add, mat, torso: person, root, skin: mat(C.skin, { roughness: 0.62 }) });

  /* ----- head (pivots at the neck) ----- */
  const { head, lids, gaze, lashes, worn } = createHead({
    add,
    mat,
  });
  head.position.set(0, 2.29, 0.03);
  person.add(head);
  for (const part of [head, ...lids, ...gaze, ...lashes, ...worn]) part.userData.live = true;

  /* ----- desk, laptop, coffee, controller ----- */
  add(set, box(4.3, 0.11, 1.3, 0.04), C.white, 0, 1.3, 1.02);
  for (const x of [-2, 2]) add(set, box(0.1, 1.28, 1.1, 0.03), C.ink, x, 0.64, 1.02);
  const alu = mat(0xd5d9dc, { metalness: 0.3, roughness: 0.38 });
  add(set, box(1.06, 0.04, 0.66, 0.018), alu, 0, 1.38, 0.79);
  add(set, box(0.92, 0.006, 0.34, 0.003), C.ink, 0, 1.402, 0.86);
  add(set, box(0.34, 0.006, 0.18, 0.003), 0xbfc4c8, 0, 1.402, 0.57);
  /* key caps: five rows, the space bar nearest him */
  const keyMat = mat(0x262b2e, { roughness: 0.55 });
  for (let row = 0; row < 5; row++) {
    const widths = row === 0 ? [1, 1, 1, 1.2, 5.6, 1.2, 1, 1, 1] : Array(14).fill(1);
    let x = -0.448;
    for (const w of widths) {
      const width = w * 0.064;
      add(set, new RoundedBoxGeometry(width - 0.009, 0.012, 0.052, 1, 0.004), keyMat, x + width / 2, 1.406, 0.73 + row * 0.064).castShadow = false;
      x += width;
    }
  }
  /* A flat slab with rounded corners, centred. */
  const slab = (w, h, r, depth) => {
    const s = new THREE.Shape();
    const x = w / 2, y = h / 2;
    s.moveTo(-x + r, -y);
    s.lineTo(x - r, -y);
    s.quadraticCurveTo(x, -y, x, -y + r);
    s.lineTo(x, y - r);
    s.quadraticCurveTo(x, y, x - r, y);
    s.lineTo(-x + r, y);
    s.quadraticCurveTo(-x, y, -x, y - r);
    s.lineTo(-x, -y + r);
    s.quadraticCurveTo(-x, -y, -x + r, -y);
    return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
  };
  const apple = new THREE.Shape();
  apple.moveTo(0, 0.3);
  apple.bezierCurveTo(0.07, 0.3, 0.16, 0.38, 0.27, 0.38);
  apple.bezierCurveTo(0.37, 0.38, 0.45, 0.31, 0.49, 0.24);
  apple.bezierCurveTo(0.27, 0.12, 0.28, -0.13, 0.51, -0.2);
  apple.bezierCurveTo(0.46, -0.34, 0.34, -0.52, 0.22, -0.52);
  apple.bezierCurveTo(0.13, -0.52, 0.09, -0.45, 0, -0.45);
  apple.bezierCurveTo(-0.09, -0.45, -0.13, -0.52, -0.22, -0.52);
  apple.bezierCurveTo(-0.37, -0.52, -0.52, -0.22, -0.52, 0.02);
  apple.bezierCurveTo(-0.52, 0.23, -0.4, 0.38, -0.25, 0.38);
  apple.bezierCurveTo(-0.15, 0.38, -0.07, 0.3, 0, 0.3);
  const leaf = new THREE.Shape();
  leaf.moveTo(-0.01, 0.42);
  leaf.bezierCurveTo(-0.02, 0.57, 0.1, 0.69, 0.25, 0.69);
  leaf.bezierCurveTo(0.26, 0.54, 0.14, 0.42, -0.01, 0.42);
  const appleGeo = new THREE.ShapeGeometry([apple, leaf], 24);
  const appleMat = mat(0x2b2f33, { roughness: 0.25 });
  const lid = new THREE.Group();
  lid.position.set(0, 1.39, 1.11);
  lid.rotation.x = 0.16;
  add(lid, slab(1.06, 0.68, 0.05, 0.026), alu, 0, 0.34, 0);
  const logo = add(lid, appleGeo, appleMat, 0, 0.33, 0.0145);
  logo.scale.setScalar(0.17);
  logo.castShadow = false;
  set.add(lid);

  add(set, ball(0.1), alu, 0.72, 1.372, 0.74).scale.set(0.72, 0.3, 1.15);

  const mug = new THREE.Group();
  mug.position.set(1.18, 1.36, 0.6); // within his reach
  mug.rotation.y = Math.PI / 2; // handle toward him
  add(mug, cyl(0.16, 0.14, 0.34), C.jade, 0, 0.17, 0);
  add(mug, cyl(0.138, 0.138, 0.01), C.coffee, 0, 0.342, 0);
  add(mug, new THREE.TorusGeometry(0.09, 0.028, 12, 28), C.jade, 0.17, 0.18, 0);
  set.add(mug);
  const time = { value: 0 };
  const wisp = new THREE.PlaneGeometry(0.26, 0.85, 16, 48).translate(0, 0.425, 0);
  const steam = add(mug, wisp, new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { time },
    vertexShader: `
      uniform float time;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float h = uv.y;
        p.x *= 0.55 + h * 0.9;
        p.x += (sin(h * 7.0 - time * 1.5) * 0.06 + sin(h * 15.0 - time * 2.4) * 0.025) * h;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      uniform float time;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
      }
      void main() {
        vec2 uv = vUv;
        uv.x += (noise(vec2(vUv.y * 3.5 - time * 0.7, 1.3)) - 0.5) * 0.5 * vUv.y;
        float n = noise(uv * vec2(5.0, 3.5) - vec2(0.0, time * 1.2)) * 0.65
                + noise(uv * vec2(11.0, 8.0) - vec2(0.0, time * 2.1)) * 0.35;
        float edge = smoothstep(0.0, 0.34, vUv.x) * smoothstep(1.0, 0.66, vUv.x);
        float fade = smoothstep(0.0, 0.1, vUv.y) * (1.0 - smoothstep(0.4, 1.0, vUv.y));
        gl_FragColor = vec4(0.56, 0.63, 0.60, smoothstep(0.32, 0.8, n) * edge * fade * 0.9);
      }`,
  }), 0, 0.35, 0);
  steam.castShadow = steam.receiveShadow = false;
  steam.userData.live = true;

  /* the controller, on the far side of the desk, grips toward him */
  const pad = createController({ add, mat, cyl, box });
  pad.position.set(1.7, 1.357, 1.3);
  pad.rotation.y = Math.atan2(-1.7, -1.3);
  pad.scale.setScalar(0.64);
  set.add(pad);

  const screens = screenMaterials();
  const laptopScreen = add(lid, new THREE.PlaneGeometry(0.98, 0.6), screens.laptop, 0, 0.34, -0.0145);
  laptopScreen.rotation.y = Math.PI;
  laptopScreen.castShadow = false;

  /* ----- two Studio Display XDR style monitors: aluminium backs toward the
     viewer, black glass and screens toward him, flat L-shaped stands ----- */
  /* the stand plate, with its cable hole */
  const plate = (() => {
    const w = 0.31, h = 0.6, r = 0.035;
    const f = new THREE.Shape();
    f.moveTo(-w / 2, 0);
    f.lineTo(w / 2, 0);
    f.lineTo(w / 2, h - r);
    f.quadraticCurveTo(w / 2, h, w / 2 - r, h);
    f.lineTo(-w / 2 + r, h);
    f.quadraticCurveTo(-w / 2, h, -w / 2, h - r);
    const cable = new THREE.Path();
    cable.absellipse(0, 0.33, 0.045, 0.072, 0, Math.PI * 2, true);
    f.holes.push(cable);
    return new THREE.ExtrudeGeometry(f, { depth: 0.022, bevelEnabled: false, curveSegments: 24 });
  })();
  /* the perforated speaker strip along the top edge */
  const vents = (() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 24;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#c6cbce";
    ctx.fillRect(0, 0, 1024, 24);
    ctx.fillStyle = "#5c6266";
    for (let x = 6; x < 1024; x += 9) for (let y = 6; y < 22; y += 8) ctx.fillRect(x + (y > 8 ? 4 : 0), y, 4, 4);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.4 });
  })();
  for (const s of [-1, 1]) {
    const g = new THREE.Group();
    g.position.set(0.98 * s, 2.07, 1.3);
    g.rotation.y = 0.32 * s;
    add(g, slab(1.26, 0.76, 0.018, 0.048), alu);
    add(g, new THREE.PlaneGeometry(1.18, 0.028), vents, 0, 0.3805, 0).rotation.x = -Math.PI / 2;
    add(g, new THREE.PlaneGeometry(1.24, 0.74), C.ink, 0, 0, -0.0246).rotation.y = Math.PI;
    const screen = add(g, new THREE.PlaneGeometry(1.2, 0.7), s > 0 ? screens.claude : screens.make, 0, 0, -0.0255);
    screen.rotation.y = Math.PI;
    screen.castShadow = false;
    const mark = add(g, appleGeo, appleMat, 0, 0.07, 0.0246);
    mark.scale.setScalar(0.14);
    mark.castShadow = false;
    for (let port = 0; port < 4; port++) add(g, box(0.012, 0.034, 0.004, 0.002), C.ink, -0.47 + port * 0.035, -0.31, 0.025);
    add(g, box(0.1, 0.07, 0.06, 0.02), alu, 0, -0.17, 0.05); // tilt hinge
    add(g, plate, alu, 0, -0.715, 0.078);
    add(g, cyl(0.026, 0.026, 0.03), C.ink, 0, -0.33, 0.092).rotation.x = Math.PI / 2;
    add(g, box(0.31, 0.02, 0.33, 0.008), alu, 0, -0.705, -0.06);
    set.add(g);
  }

  /* the PS5 Pro, standing where the old pad was */
  const ps5 = createConsole({ add, mat, box });
  ps5.position.set(-1.84, 1.355, 1.3);
  ps5.rotation.y = -0.85; // cover and front ports both in view
  set.add(ps5);

  /* two USB-C cables: laptop sides → behind each stand → the display */
  const cableMat = mat(0x17181b, { roughness: 0.6 });
  for (const s of [-1, 1]) {
    add(set, box(0.07, 0.022, 0.035, 0.008), cableMat, 0.566 * s, 1.381, 0.93);
    add(set, box(0.02, 0.012, 0.022, 0.004), 0xc4c9cd, 0.525 * s, 1.381, 0.93);
    const path = new THREE.CatmullRomCurve3([
      V(0.6 * s, 1.381, 0.93), V(0.7 * s, 1.366, 0.95), V(0.75 * s, 1.366, 1.2), V(0.76 * s, 1.366, 1.45),
      V(0.92 * s, 1.37, 1.55), V(1.0 * s, 1.55, 1.5), V(1.008 * s, 1.74, 1.4), V(1.0 * s, 1.77, 1.33),
    ]);
    add(set, new THREE.TubeGeometry(path, 80, 0.011, 10), cableMat);
  }

  /* one draw call per material for everything that stays put */
  [...worn, ...gaze, head, person, chair, bed, set].forEach(bake);

  /* ----- light ----- */
  const sky = new THREE.HemisphereLight(0xffffff, 0xcfc6bf, 1.9);
  scene.add(sky);
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -4.6, right: 4.6, top: 4.8, bottom: -3.4, near: 1, far: 20 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);
  const glow = new THREE.PointLight(0xbfe9d6, 0, 6, 1.4); // the monitors, on him
  glow.position.set(0, 2.1, 0.75);
  set.add(glow);

  const NIGHT = { sky: new THREE.Color(0x8fb0d6), floor: new THREE.Color(0x1d2b33), moon: new THREE.Color(0xa9c4ff) };
  const DAY = { sky: new THREE.Color(0xffffff), floor: new THREE.Color(0xcfc6bf), sun: new THREE.Color(0xffffff), low: new THREE.Color(0xffa766) };
  const screenList = [screens.make, screens.claude, screens.laptop];

  /* ----- input ----- */
  const look = { x: 0, y: 0 };
  let spin = 0, drag = null, raf = 0, on = true, last = 0, shown = -1, want = 0, gazeX = 0, gazeY = 0;
  let drawn = -1e9, posed = -1, view = { left: 0, top: 0, w: 1, h: 1 };
  const onMove = (e) => {
    const r = host.getBoundingClientRect();
    look.x = Math.max(-1, Math.min(1, (e.clientX - (r.left + view.left + view.w / 2)) / (window.innerWidth / 2)));
    look.y = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height * 0.35)) / (window.innerHeight / 2)));
    if (drag !== null) {
      spin += (e.clientX - drag) * 0.01; // no limit: a full turn and on
      drag = e.clientX;
      if (reduce) frameAt(last);
    }
  };
  const onDown = (e) => (drag = e.clientX);
  const onUp = () => (drag = null);
  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
  host.addEventListener("pointerdown", onDown);

  /* how far through the day the page has scrolled; the track holds several
     identical days, so only the part after the point counts */
  const progress = () => {
    if (reduce) return 0.49; // at the desk, in daylight
    const r = track.getBoundingClientRect(), top = host.getBoundingClientRect();
    return (Math.max(0, top.top - r.top) / Math.max(1, (r.height - top.height) / days)) % 1;
  };

  /* his slides wait by the bed until he stands in them */
  const bedside = day(0.232).pose;
  let wearing = null;
  const wear = (yes) => {
    if (wearing === yes) return;
    wearing = yes;
    feet.forEach(({ foot, slide }, i) => {
      if (yes) {
        foot.add(slide);
        slide.position.set(0, 0, 0);
        slide.rotation.set(0, 0, 0);
      } else {
        world.add(slide);
        const [x, , z, , yaw] = bedside.feet[i];
        slide.position.set(x, 0, z + 0.11).applyAxisAngle(V(0, 1, 0), bedside.yaw).add(V(bedside.x, 0, bedside.z));
        slide.rotation.set(0, bedside.yaw + yaw, 0);
      }
    });
  };

  const lerp = THREE.MathUtils.lerp, ankle = V(0, 0, 0);
  function pose(now, t) {
    const { pose: p } = now;
    root.position.set(p.x, 0, p.z);
    root.rotation.y = p.yaw;
    spine.position.y = p.y;
    spine.rotation.x = p.lean;
    body.apply(p);
    feet.forEach(({ foot }, i) => {
      const [, , , pitch, yaw] = p.feet[i];
      foot.rotation.set(pitch, yaw, 0, "YXZ");
      ankle.set(0, 0.2, -0.11).applyEuler(foot.rotation);
      foot.position.copy(body.sides[i].ankle).sub(ankle);
    });
    wear(now.up > 0.86);
    worn.forEach((part) => (part.visible = now.up > 0.33));
    chair.position.z = now.chair.z;
    chair.rotation.y = now.chair.yaw;
    const under = 1 - THREE.MathUtils.smoothstep(now.up, 0.6, 0.72);
    cover({
      edge: lerp(lerp(-0.62, 0.5, THREE.MathUtils.smoothstep(now.up, 0.02, 0.28)), 1.2, THREE.MathUtils.smoothstep(now.up, 0.56, 0.72)),
      legs: under,
      body: 1 - THREE.MathUtils.smoothstep(now.up, 0, 0.16),
      breath: 0.012 * Math.sin(t * 1.5),
    });
  }

  function light(now) {
    const d = now.daylight, g = Math.min(1, now.golden);
    sky.intensity = lerp(0.6, 1.9, d ** 0.6); // no dark gap between moon and sun
    sky.color.lerpColors(NIGHT.sky, DAY.sky, d);
    sky.groundColor.lerpColors(NIGHT.floor, DAY.floor, d);
    const moon = Math.max(0, 1 - d / 0.25), noon = Math.min(1, Math.max(0, (d - 0.25) / 0.4));
    sun.intensity = moon * 0.95 + noon * 1.8;
    if (moon > 0) {
      sun.color.copy(NIGHT.moon);
      sun.position.set(-4, 6.5, 3.5);
    } else {
      sun.color.lerpColors(DAY.sun, DAY.low, g * 0.75);
      sun.position.set(3 + g * 2, 6 - g * 2.4, 5);
    }
    glow.intensity = lerp(3.2, 0, d);
    lampLight(now.lamp * (1 - d * 0.8));
    screenList.forEach((m, i) => m.color.setScalar(i === 0 ? 1 : lerp(0.1, 1, Math.max(d, now.up > 0.9 ? 1 : 0))));
  }

  function aim(now) {
    const { w, h, y, z, tilt } = now.shot;
    const H = host.clientHeight, W = host.clientWidth;
    const tall = Math.max(((view.left ? w : w * 1.06) * H) / view.w, (h * H) / view.h); // world units top to bottom
    const dist = tall / (2 * Math.tan((camera.fov * Math.PI) / 360));
    camera.position.set(0, y + dist * Math.sin(tilt), z + dist * Math.cos(tilt));
    camera.lookAt(0, y, z);
    camera.setViewOffset(W, H, W / 2 - (view.left + view.w / 2), H / 2 - (view.top + view.h / 2), W, H);
  }

  function frameAt(t) {
    const now = day(shown);
    if (Math.abs(shown - posed) > 1e-6 || now.up < 0.3) {
      posed = shown;
      pose(now, t);
      light(now);
      aim(now);
      onDay?.(now, shown);
    }
    const awake = now.typing;
    const ease = reduce ? 1 : 0.09;
    gazeX += (look.x * awake - gazeX) * ease;
    gazeY += (look.y * awake - gazeY) * ease;
    const turn = now.turn + spin + gazeX * 0.12;
    world.rotation.y = turn;
    head.rotation.set(now.pose.head[0] + gazeY * 0.22, now.pose.head[1] + gazeX * 0.45, 0, "YXZ");
    person.position.y = -0.98 + (reduce ? 0 : Math.sin(t * 1.6) * 0.008 * awake);
    const blink = !reduce && t % 4.2 > 4.05 ? 1 : 0;
    const shut = Math.max(blink, now.pose.lids) * 0.95;
    lids.forEach((l) => (l.rotation.x = l.userData.rest + shut));
    const closed = shut > 0.7;
    gaze.forEach((g) => (g.visible = !closed));
    lashes.forEach((l) => { // the lash line rides down with the lid
      l.rotation.z = Math.PI * (closed ? 1.1 : 0.1);
      l.position.y = closed ? 0.012 : 0.0065;
    });
    body.sides.forEach((side, k) => side.hand.fingers.forEach((f, j) => {
      const i = k * 4 + j;
      const tap = reduce ? 0 : Math.max(0, Math.sin(t * 11 + i * 2.4) * Math.sin(t * 3.1 + i)) * 0.24 * awake;
      f.rotation.x = side.curl * 1.5 + tap;
    }));
    time.value = t;
    steam.rotation.y = -turn - mug.rotation.y; // face the viewer
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
  }

  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    /* Stand beside the words on wide screens, under them on narrow ones. */
    const r = host.getBoundingClientRect(), c = copy.getBoundingClientRect();
    const room = w - (c.right - r.left);
    if (room > w * 0.35) view = { left: w - room, top: 0, w: room - Math.min(40, w * 0.03), h: h - 52 };
    else view = { left: 0, top: c.bottom - r.top, w, h: Math.max(160, h - (c.bottom - r.top) - 34) };
    camera.updateProjectionMatrix();
    posed = -1;
    shown = progress();
    frameAt(last);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  ro.observe(copy);
  resize();

  const t0 = performance.now();
  let before = t0;
  const loop = () => {
    const now = performance.now();
    want = progress();
    /* glide to where the page is; idle at 30 fps */
    let gap = want - shown;
    gap -= Math.round(gap); // the short way round midnight
    const moving = drag !== null || Math.abs(gap) > 0.00005;
    if (moving || now - drawn > 30) {
      shown = Math.abs(gap) < 0.00005 ? want : (shown + gap * (1 - Math.exp(-(now - before) / 110)) + 1) % 1;
      if (drag === null && moving) spin *= Math.exp(-(now - before) / 400); // scrolling squares it up again
      before = drawn = now;
      last = (now - t0) / 1000;
      frameAt(last);
    }
    raf = on ? requestAnimationFrame(loop) : 0;
  };
  const io = new IntersectionObserver(([e]) => {
    on = e.isIntersecting;
    if (on && !raf && !reduce) {
      before = performance.now();
      raf = requestAnimationFrame(loop);
    }
  });
  io.observe(host);

  return () => {
    cancelAnimationFrame(raf);
    io.disconnect();
    ro.disconnect();
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
    host.removeEventListener("pointerdown", onDown);
    scene.traverse((o) => {
      o.geometry?.dispose();
      if (o.material) {
        o.material.map?.dispose();
        o.material.dispose();
      }
    });
    renderer.dispose();
    renderer.domElement.remove();
  };
}

import * as THREE from "three";
import { createHead } from "./devHead";
import { screenMaterials } from "./devScreens";
import { createController } from "./devController";
import { createBody } from "./devBody";
import { createConsole } from "./devConsole";
import { createChair } from "./devChair";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/* A stylised developer at a desk, built from primitives (no model download).
   Head follows the pointer, hands type, the coffee
   steams, and dragging turns the whole scene. */

const C = {
  skin: 0xdaab8c, hoodie: 0x18201c, hoodieDark: 0x0f1612,
  ink: 0x0d1b14, green: 0x12b76a, jade: 0x087443, wash: 0xdcefe4,
  white: 0xf6f8f7, jeans: 0x3d5268, metal: 0x2a3630, coffee: 0x4a2b18,
};

export function createDevScene(host) {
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
  const platform = add(world, cyl(2.5, 2.6, 0.14, 72), C.wash, 0, -0.07, 0);
  platform.castShadow = false;

  /* ----- chair ----- */
  world.add(createChair({ add, mat, box, cyl }));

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

  /* ----- feet in slides ----- */
  for (const s of [-1, 1]) {
    /* bare foot in a slide: a foot-shaped moulded sole and a padded strap;
       the foot shapes are mirrored for the other side */
    const foot = new THREE.Group();
    foot.position.set(0.45 * s, 0, 0.94);
    foot.rotation.y = 0.14 * s;
    const sole = new THREE.Group();
    sole.scale.x = s; // big toe toward the middle
    foot.add(sole);
    add(sole, outline(1, 1, 0.045, 0.018, 0.016), C.ink, 0, 0.063, 0);
    add(sole, outline(0.85, 0.9, 0.004, 0.004, 0.006), 0x232b27, 0, 0.085, 0);
    add(sole, outline(0.6, 0.68, 0.03, 0.035, 0.028), C.skin, 0, 0.152, -0.025);
    add(foot, cyl(0.07, 0.08, 0.2), C.skin, 0, 0.22, -0.11);
    [[0.033, -0.062, 0.19], [0.025, -0.019, 0.196], [0.023, 0.018, 0.184], [0.021, 0.051, 0.168], [0.019, 0.08, 0.149]].forEach(([r, x, z]) => {
      add(foot, capsule(r, 0.035), C.skin, x * s, 0.086 + r, z).rotation.x = Math.PI / 2;
      add(foot, ball(r * 0.55, 12), 0xe6b9a5, x * s, 0.086 + r * 1.75, z + r * 0.75).scale.set(1, 0.35, 1.2);
    });
    const arch = new THREE.Shape();
    arch.absellipse(0, 0, 0.14, 0.125, 0, Math.PI, false);
    arch.absellipse(0, 0, 0.115, 0.104, Math.PI, 0, true);
    add(foot, new THREE.ExtrudeGeometry(arch, {
      depth: 0.15, curveSegments: 32, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.008, bevelSegments: 4,
    }), C.ink, 0, 0.078, -0.01);
    add(foot, strapGeo, strapMaterial);
    world.add(foot);
  }

  /* ----- body ----- */
  const person = new THREE.Group();
  world.add(person);
  add(person, cyl(0.145, 0.165, 0.38), C.skin, 0, 2.28, 0.02);
  const collar = add(person, new THREE.TorusGeometry(0.22, 0.085, 16, 40), C.hoodieDark, 0, 2.14, 0);
  collar.rotation.x = Math.PI / 2 - 0.22;
  const hood = add(person, ball(0.3), C.hoodieDark, 0, 1.93, -0.22);
  hood.scale.set(1.2, 0.62, 0.45); // lies flat on his back
  for (const s of [-1, 1]) {
    limb(person, V(0.09 * s, 2.05, 0.3), V(0.11 * s, 1.62, 0.33), 0.009, 0xd9e2dd);
    add(person, cyl(0.014, 0.014, 0.05), 0xb9c0c4, 0.11 * s, 1.59, 0.332);
  }
  const { fingers } = createBody({ add, mat, person, world, skin: mat(C.skin, { roughness: 0.62 }) });

  /* ----- head (pivots at the neck) ----- */
  const { head, lids } = createHead({
    add,
    mat,
  });
  head.position.set(0, 2.29, 0.03);
  person.add(head);

  /* ----- desk, laptop, coffee, controller ----- */
  add(world, box(4.3, 0.11, 1.3, 0.04), C.white, 0, 1.3, 1.02);
  for (const x of [-2, 2]) add(world, box(0.1, 1.28, 1.1, 0.03), C.ink, x, 0.64, 1.02);
  const alu = mat(0xd5d9dc, { metalness: 0.3, roughness: 0.38 });
  add(world, box(1.06, 0.04, 0.66, 0.018), alu, 0, 1.38, 0.79);
  add(world, box(0.92, 0.006, 0.34, 0.003), C.ink, 0, 1.402, 0.86);
  add(world, box(0.34, 0.006, 0.18, 0.003), 0xbfc4c8, 0, 1.402, 0.57);
  /* key caps: five rows, the space bar nearest him */
  const keyMat = mat(0x262b2e, { roughness: 0.55 });
  for (let row = 0; row < 5; row++) {
    const widths = row === 0 ? [1, 1, 1, 1.2, 5.6, 1.2, 1, 1, 1] : Array(14).fill(1);
    let x = -0.448;
    for (const w of widths) {
      const width = w * 0.064;
      add(world, box(width - 0.009, 0.012, 0.052, 0.005), keyMat, x + width / 2, 1.406, 0.73 + row * 0.064).castShadow = false;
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
  world.add(lid);

  add(world, ball(0.1), alu, 0.72, 1.372, 0.74).scale.set(0.72, 0.3, 1.15);

  const mug = new THREE.Group();
  mug.position.set(1.18, 1.36, 0.6); // within his reach
  mug.rotation.y = Math.PI / 2; // handle toward him
  add(mug, cyl(0.16, 0.14, 0.34), C.jade, 0, 0.17, 0);
  add(mug, cyl(0.138, 0.138, 0.01), C.coffee, 0, 0.342, 0);
  add(mug, new THREE.TorusGeometry(0.09, 0.028, 12, 28), C.jade, 0.17, 0.18, 0);
  world.add(mug);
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

  /* the controller, on the far side of the desk, grips toward him */
  const pad = createController({ add, mat, cyl, box });
  pad.position.set(1.7, 1.357, 1.3);
  pad.rotation.y = Math.atan2(-1.7, -1.3);
  pad.scale.setScalar(0.64);
  world.add(pad);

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
    world.add(g);
  }

  /* the PS5 Pro, standing where the old pad was */
  const ps5 = createConsole({ add, mat, box });
  ps5.position.set(-1.84, 1.355, 1.3);
  ps5.rotation.y = -0.85; // cover and front ports both in view
  world.add(ps5);

  /* two USB-C cables: laptop sides → behind each stand → the display */
  const cableMat = mat(0x17181b, { roughness: 0.6 });
  for (const s of [-1, 1]) {
    add(world, box(0.07, 0.022, 0.035, 0.008), cableMat, 0.566 * s, 1.381, 0.93);
    add(world, box(0.02, 0.012, 0.022, 0.004), 0xc4c9cd, 0.525 * s, 1.381, 0.93);
    const path = new THREE.CatmullRomCurve3([
      V(0.6 * s, 1.381, 0.93), V(0.7 * s, 1.366, 0.95), V(0.75 * s, 1.366, 1.2), V(0.76 * s, 1.366, 1.45),
      V(0.92 * s, 1.37, 1.55), V(1.0 * s, 1.55, 1.5), V(1.008 * s, 1.74, 1.4), V(1.0 * s, 1.77, 1.33),
    ]);
    add(world, new THREE.TubeGeometry(path, 80, 0.011, 10), cableMat);
  }

  /* sit the whole set in the middle of the platform, so it turns in place */
  const set = new THREE.Group();
  set.position.z = -0.38;
  set.add(...world.children.filter((child) => child !== platform));
  world.add(set);

  /* ----- light ----- */
  scene.add(new THREE.HemisphereLight(0xffffff, 0xcfc6bf, 1.9));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(3, 6, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4.5, bottom: -2, near: 1, far: 18 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);
  const glow = new THREE.PointLight(C.green, 0.4, 5);
  glow.position.set(0, 2.6, -1.2);
  world.add(glow);

  /* ----- input ----- */
  const look = { x: 0, y: 0 };
  let spin = 0, drag = null, raf = 0, on = true, last = 0;
  let scrolled = -1e9, drawn = -1e9, shadowAt = 1e9;
  const onMove = (e) => {
    const r = host.getBoundingClientRect();
    look.x = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (window.innerWidth / 2)));
    look.y = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height * 0.3)) / (window.innerHeight / 2)));
    if (drag !== null) {
      spin += (e.clientX - drag) * 0.01; // no limit: a full turn and on
      drag = e.clientX;
      if (reduce) frameAt(1);
    }
  };
  const onDown = (e) => (drag = e.clientX);
  const onUp = () => (drag = null);
  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
  host.addEventListener("pointerdown", onDown);
  const onScroll = () => (scrolled = performance.now());
  window.addEventListener("scroll", onScroll, { passive: true });

  function frameAt(t) {
    const ease = reduce ? 1 : 0.07;
    world.rotation.y += (spin + look.x * 0.12 - world.rotation.y) * ease;
    if (!reduce) {
      head.rotation.y += (look.x * 0.45 - head.rotation.y) * 0.08;
      head.rotation.x += (look.y * 0.22 - head.rotation.x) * 0.08;
      person.position.y = Math.sin(t * 1.6) * 0.008;
      const blink = t % 4.2 > 4.05 ? 0.75 : 0;
      lids.forEach((l) => (l.rotation.x = l.userData.rest + blink));
      fingers.forEach((f, i) => (f.rotation.x = Math.max(0, Math.sin(t * 11 + i * 2.4) * Math.sin(t * 3.1 + i)) * 0.24));
    }
    time.value = t;
    steam.rotation.y = -world.rotation.y - mug.rotation.y; // face the viewer
    /* Shadows are the costly pass: redo them only when something turns. */
    if (Math.abs(world.rotation.y - shadowAt) > 0.004) {
      shadowAt = world.rotation.y;
      renderer.shadowMap.needsUpdate = true;
    }
    renderer.render(scene, camera);
  }

  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    /* Step back on narrow boxes so the whole desk stays in frame. */
    const dist = Math.max(8.4, 10 / camera.aspect);
    camera.position.set(0, 1.75 + dist * 0.2, dist);
    camera.lookAt(0, 1.55, 0);
    camera.updateProjectionMatrix();
    frameAt(last);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  const t0 = performance.now();
  const loop = () => {
    const now = performance.now();
    /* Stand still while the page scrolls, and idle at 30 fps. */
    const turning = drag !== null || Math.abs(spin - world.rotation.y) > 0.15;
    if (now - scrolled > 140 && (turning || now - drawn > 30)) {
      drawn = now;
      last = (now - t0) / 1000;
      frameAt(last);
    }
    raf = on ? requestAnimationFrame(loop) : 0;
  };
  const io = new IntersectionObserver(([e]) => {
    on = e.isIntersecting;
    if (on && !raf && !reduce) raf = requestAnimationFrame(loop);
  });
  io.observe(host);

  return () => {
    cancelAnimationFrame(raf);
    io.disconnect();
    ro.disconnect();
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
    window.removeEventListener("scroll", onScroll);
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

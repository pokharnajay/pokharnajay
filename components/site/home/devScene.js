import * as THREE from "three";
import { createHead } from "./devHead";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/* A stylised developer at a desk, built from primitives (no model download).
   Head follows the pointer, hands type, the screens fill with code, the
   coffee steams, and dragging turns the whole scene. */

const C = {
  skin: 0xe8bc9e, hoodie: 0x18201c, hoodieDark: 0x0f1612,
  ink: 0x0d1b14, green: 0x12b76a, jade: 0x087443, wash: 0xdcefe4,
  white: 0xf6f8f7, metal: 0x2a3630, coffee: 0x4a2b18,
};

export function createDevScene(host) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  const world = new THREE.Group();
  /* Seen from the side and slightly behind, so the screens face him. */
  const BASE = -2.18, LOOK = 1.5;
  world.rotation.y = BASE;
  world.position.x = 0.12;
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
  add(world, cyl(2.5, 2.6, 0.14, 72), C.wash, 0, -0.07, -0.1).castShadow = false;

  /* ----- chair ----- */
  add(world, box(1.45, 1.6, 0.22, 0.1), C.metal, 0, 1.7, -0.55);
  add(world, box(0.7, 0.34, 0.2, 0.1), C.hoodieDark, 0, 2.6, -0.55);
  add(world, box(1.3, 0.18, 1, 0.08), C.metal, 0, 0.82, -0.1);
  add(world, cyl(0.09, 0.09, 0.75), C.ink, 0, 0.42, -0.1);
  add(world, cyl(0.6, 0.65, 0.09), C.ink, 0, 0.06, -0.1);

  /* ----- body ----- */
  const person = new THREE.Group();
  world.add(person);
  const profile = [[0, 0.9], [0.5, 0.9], [0.52, 1.25], [0.56, 1.65], [0.6, 1.88], [0.5, 2.06], [0.22, 2.16], [0, 2.17]];
  const torso = add(person, new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 40), C.hoodie);
  torso.scale.z = 0.68;
  add(person, cyl(0.145, 0.165, 0.38), C.skin, 0, 2.28, 0.02);
  const collar = add(person, new THREE.TorusGeometry(0.22, 0.085, 16, 40), C.hoodieDark, 0, 2.14, 0);
  collar.rotation.x = Math.PI / 2 - 0.22;
  const hood = add(person, ball(0.36), C.hoodieDark, 0, 2.02, -0.25);
  hood.scale.set(1.25, 0.7, 0.7);
  for (const s of [-1, 1]) limb(person, V(0.09 * s, 2.05, 0.38), V(0.11 * s, 1.62, 0.43), 0.012, 0xd9e2dd);
  /* headphones resting on the neck */
  const band = add(person, new THREE.TorusGeometry(0.3, 0.035, 12, 40, Math.PI), C.ink, 0, 2.13, -0.02);
  band.rotation.x = -Math.PI / 2 - 0.1;
  for (const s of [-1, 1]) {
    const cup = add(person, cyl(0.13, 0.13, 0.11), C.ink, 0.31 * s, 2.09, 0.13);
    cup.rotation.set(Math.PI / 2 - 0.5, 0, 0);
    add(cup, cyl(0.075, 0.075, 0.12), C.green);
  }

  /* arms and typing hands */
  const hands = [];
  for (const s of [-1, 1]) {
    limb(person, V(0.5 * s, 1.92, 0), V(0.76 * s, 1.5, 0.18), 0.15, mat(C.hoodie));
    limb(person, V(0.76 * s, 1.5, 0.18), V(0.38 * s, 1.47, 0.62), 0.125, mat(C.hoodie));
    const hand = new THREE.Group();
    hand.position.set(0.3 * s, 1.45, 0.7);
    add(hand, box(0.17, 0.08, 0.2, 0.035), C.skin);
    for (let f = 0; f < 4; f++) add(hand, capsule(0.018, 0.08), C.skin, -0.06 + f * 0.04, -0.02, 0.12).rotation.x = Math.PI / 2;
    person.add(hand);
    hands.push(hand);
  }

  /* ----- head (pivots at the neck) ----- */
  const { head, eyes, openY } = createHead({ add, mat });
  head.position.set(0, 2.29, 0.03);
  person.add(head);

  /* ----- desk, laptop, coffee, controller ----- */
  add(world, box(4.3, 0.11, 1.3, 0.04), C.white, 0, 1.3, 1.02);
  for (const x of [-2, 2]) add(world, box(0.1, 1.28, 1.1, 0.03), C.ink, x, 0.64, 1.02);
  add(world, box(1.05, 0.04, 0.6, 0.02), C.metal, 0, 1.38, 0.82);
  const lid = new THREE.Group();
  lid.position.set(0, 1.39, 1.11);
  lid.rotation.x = 0.16;
  add(lid, box(1.05, 0.6, 0.035, 0.018), C.metal, 0, 0.3, 0);
  add(lid, ball(0.055), mat(C.green, { emissive: C.green, emissiveIntensity: 0.9 }), 0, 0.31, 0.022).scale.z = 0.25;
  world.add(lid);

  const mug = new THREE.Group();
  mug.position.set(1.5, 1.36, 0.8);
  add(mug, cyl(0.16, 0.14, 0.34), C.jade, 0, 0.17, 0);
  add(mug, cyl(0.138, 0.138, 0.01), C.coffee, 0, 0.342, 0);
  add(mug, new THREE.TorusGeometry(0.09, 0.028, 12, 28), C.jade, 0.17, 0.18, 0);
  world.add(mug);
  const steam = [0, 1, 2, 3].map(() => {
    const p = add(mug, ball(0.05, 12), mat(0x9fb8ab, { transparent: true, opacity: 0.4, depthWrite: false }));
    p.castShadow = false;
    return p;
  });

  const pad = new THREE.Group();
  pad.position.set(-1.45, 1.43, 0.85);
  pad.rotation.y = 0.45;
  add(pad, box(0.46, 0.1, 0.24, 0.05), C.ink);
  for (const s of [-1, 1]) {
    add(pad, capsule(0.075, 0.14), C.ink, 0.2 * s, -0.01, 0.09).rotation.set(Math.PI / 2, 0, -0.35 * s);
    add(pad, cyl(0.035, 0.035, 0.03), s < 0 ? C.metal : C.green, 0.12 * s, 0.065, -0.01);
  }
  world.add(pad);

  /* ----- two monitors on the same desk ----- */
  const screens = [-1, 1].map((s) => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 320;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const g = new THREE.Group();
    g.position.set(0.8 * s, 2.04, 1.36);
    g.rotation.y = Math.PI + (s > 0 ? 0.15 : -0.6);
    add(g, ball(0.05), mat(C.green, { emissive: C.green, emissiveIntensity: 0.9 }), 0, 0, -0.04).scale.z = 0.2;
    add(g, box(1.3, 0.86, 0.07, 0.03), C.ink);
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 0.77), new THREE.MeshBasicMaterial({ map: tex }));
    plane.position.z = 0.04;
    g.add(plane);
    add(g, cyl(0.045, 0.045, 0.3), C.metal, 0, -0.52, -0.05);
    add(g, box(0.46, 0.04, 0.26, 0.02), C.metal, 0, -0.66, 0);
    world.add(g);
    return { ctx: canvas.getContext("2d"), tex };
  });

  const lcd = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.52), new THREE.MeshBasicMaterial({ map: screens[0].tex }));
  lcd.position.set(0, 0.3, -0.02);
  lcd.rotation.y = Math.PI;
  lid.add(lcd);

  const widths = [52, 34, 68, 45, 26, 60, 38, 72, 30, 55, 42, 64];
  const paint = (t) => {
    const [a, b] = screens;
    let x = a.ctx;
    x.fillStyle = "#0b1610";
    x.fillRect(0, 0, 512, 320);
    const typed = Math.floor(t * 14) % 240;
    for (let i = 0; i < 12; i++) {
      const indent = 24 + [0, 1, 2, 2, 1, 2, 3, 3, 2, 1, 1, 0][i] * 30;
      const chars = Math.max(0, Math.min(widths[i], typed - i * 20));
      const w = (chars / 72) * 300;
      x.fillStyle = i % 4 === 0 ? "#2ee59d" : i % 3 === 0 ? "#e9f1ec" : "#4d7a63";
      x.fillRect(indent, 22 + i * 24, w, 9);
    }
    a.tex.needsUpdate = true;
    x = b.ctx;
    x.fillStyle = "#0b1610";
    x.fillRect(0, 0, 512, 320);
    for (let i = 0; i < 14; i++) {
      const h = 30 + 90 * Math.abs(Math.sin(t * 0.9 + i * 0.55));
      x.fillStyle = i % 4 === 0 ? "#2ee59d" : "#1f7a50";
      x.fillRect(26 + i * 33, 140 - h, 20, h);
    }
    x.strokeStyle = "#2ee59d";
    x.lineWidth = 4;
    x.beginPath();
    for (let i = 0; i <= 90; i++) {
      const y = 235 + Math.sin(i * 0.7 + t * 4) * 42 * Math.abs(Math.sin(i * 0.11 + t));
      i ? x.lineTo(26 + i * 5.1, y) : x.moveTo(26, y);
    }
    x.stroke();
    b.tex.needsUpdate = true;
  };

  /* ----- light ----- */
  scene.add(new THREE.HemisphereLight(0xffffff, 0xcfc6bf, 1.9));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(3, 6, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4.5, bottom: -2 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);
  const glow = new THREE.PointLight(C.green, 2.5, 5);
  glow.position.set(0, 2.6, -1.2);
  world.add(glow);

  /* ----- input ----- */
  const look = { x: 0, y: 0 };
  let spin = 0, drag = null, raf = 0, on = true, last = 0, painted = -1;
  const onMove = (e) => {
    const r = host.getBoundingClientRect();
    look.x = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (window.innerWidth / 2)));
    look.y = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height * 0.3)) / (window.innerHeight / 2)));
    if (drag !== null) {
      spin = Math.max(-0.9, Math.min(0.9, spin + (e.clientX - drag) * 0.006));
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

  head.rotation.y = LOOK;

  function frameAt(t) {
    const ease = reduce ? 1 : 0.07;
    world.rotation.y += (BASE + spin + look.x * 0.12 - world.rotation.y) * ease;
    if (!reduce) {
      head.rotation.y += (LOOK + look.x * 0.35 - head.rotation.y) * 0.08;
      head.rotation.x += (look.y * 0.22 - head.rotation.x) * 0.08;
      person.position.y = Math.sin(t * 1.6) * 0.008;
      hands.forEach((h, i) => (h.position.y = 1.45 + Math.max(0, Math.sin(t * 13 + i * Math.PI)) * 0.035));
      const blink = t % 4.2 > 4.05 ? 0.1 : openY;
      eyes.forEach((e) => (e.scale.y = blink));
    }
    steam.forEach((p, i) => {
      const k = (t * 0.35 + i / steam.length) % 1;
      p.position.set(Math.sin(k * 7 + i) * 0.05, 0.4 + k * 0.55, 0);
      p.scale.setScalar(0.5 + k);
      p.material.opacity = 0.45 * Math.sin(k * Math.PI);
    });
    if (t - painted > 0.1 || painted < 0) {
      painted = t;
      paint(reduce ? 16 : t);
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
    last = (performance.now() - t0) / 1000;
    frameAt(last);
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

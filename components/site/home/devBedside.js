import * as THREE from "three";
import { BED, CLOCK } from "./devDay";

/* The bedside table: a lamp, his phone on its stand, and the twin-bell alarm
   clock that wakes him. Both clocks tell the time of the page's day. */

const X = -2, WIDTH = 0.86;

export function createBedside({ add, mat, box, cyl, font }) {
  const table = new THREE.Group();
  table.position.set(X, 0, CLOCK.z);
  const top = CLOCK.y, white = mat(0xf6f8f7, { roughness: 0.6 }), brass = mat(0x9c7b4d, { metalness: 0.3, roughness: 0.45 });

  add(table, box(WIDTH, 0.04, 0.5, 0.015), mat(0xd9c3a0, { roughness: 0.7 }), 0, top - 0.02, 0);
  add(table, box(WIDTH - 0.06, 0.25, 0.44, 0.02), white, 0, top - 0.165, 0);
  add(table, box(WIDTH - 0.14, 0.17, 0.012, 0.006), 0xe6ebe8, 0, top - 0.165, 0.222);
  add(table, new THREE.SphereGeometry(0.018, 14, 12), brass, 0, top - 0.165, 0.24);
  for (const x of [-1, 1]) for (const z of [-1, 1]) add(table, cyl(0.022, 0.015, top - 0.28, 14), 0x2b211a, x * (WIDTH / 2 - 0.08), (top - 0.28) / 2, z * 0.17);

  /* lamp */
  add(table, cyl(0.085, 0.095, 0.03), brass, -0.27, top + 0.015, -0.06);
  add(table, cyl(0.014, 0.014, 0.34), brass, -0.27, top + 0.18, -0.06);
  const shade = mat(0xf5e6cd, { roughness: 0.9, side: THREE.DoubleSide, emissive: 0xffb765, emissiveIntensity: 0 });
  add(table, new THREE.CylinderGeometry(0.1, 0.155, 0.22, 40, 1, true), shade, -0.27, top + 0.4, -0.06).castShadow = false;
  const lamp = new THREE.PointLight(0xffb468, 0, 7, 1.6);
  lamp.position.set(-0.2, top + 0.5, 0.12);
  table.add(lamp);

  /* phone, leaning on its stand */
  const canvas = document.createElement("canvas");
  canvas.width = 220;
  canvas.height = 460;
  const ctx = canvas.getContext("2d"), glass = new THREE.CanvasTexture(canvas);
  glass.colorSpace = THREE.SRGBColorSpace;
  glass.anisotropy = 8;
  const phone = new THREE.Group();
  phone.userData.live = true;
  phone.position.set(-0.01, top + 0.21, 0.07);
  phone.rotation.x = -0.28;
  add(phone, box(0.172, 0.352, 0.02, 0.009), mat(0x1c1f22, { metalness: 0.5, roughness: 0.3 }));
  const screen = add(phone, new THREE.PlaneGeometry(0.158, 0.338), new THREE.MeshBasicMaterial({ map: glass, toneMapped: false }), 0, 0, 0.0106);
  screen.castShadow = false;
  table.add(phone);
  add(table, cyl(0.07, 0.075, 0.016), 0xd5dad7, -0.01, top + 0.008, 0.02);
  add(table, cyl(0.012, 0.012, 0.2, 14), 0xd5dad7, -0.01, top + 0.11, -0.01).rotation.x = -0.1;

  /* ----- alarm clock ----- */
  const clock = new THREE.Group();
  clock.userData.live = true;
  clock.position.set(CLOCK.x - X, top, 0);
  table.add(clock);
  const red = mat(0xdf4a36, { roughness: 0.35 }), steel = mat(0xd9dee0, { metalness: 0.75, roughness: 0.25 });
  const R = 0.145, mid = 0.2;
  const still = new THREE.Group(); // everything on it that has no motion of its own
  clock.add(still);
  const body = add(still, cyl(R, R, 0.1, 56), red, 0, mid, 0);
  body.rotation.x = Math.PI / 2;
  add(still, new THREE.TorusGeometry(R, 0.013, 14, 56), steel, 0, mid, 0.05);
  const dial = document.createElement("canvas");
  dial.width = dial.height = 256;
  const d = dial.getContext("2d");
  d.fillStyle = "#ffffff";
  d.fillRect(0, 0, 256, 256);
  d.fillStyle = d.strokeStyle = "#0d1b14";
  d.textAlign = "center";
  d.textBaseline = "middle";
  d.font = `700 34px ${font}`;
  for (let i = 1; i <= 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    d.fillText(i, 128 + Math.sin(a) * 90, 130 - Math.cos(a) * 90);
  }
  const face = new THREE.CanvasTexture(dial);
  face.colorSpace = THREE.SRGBColorSpace;
  face.anisotropy = 8;
  add(still, new THREE.CircleGeometry(R - 0.008, 56), mat(0xffffff, { map: face, roughness: 0.5 }), 0, mid, 0.0515).castShadow = false;
  for (const s of [-1, 1]) {
    const leg = add(still, cyl(0.012, 0.018, 0.09, 14), steel, 0.085 * s, 0.045, 0);
    leg.rotation.z = 0.42 * s;
    const bell = add(still, new THREE.SphereGeometry(0.07, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), steel, 0.088 * s, mid + 0.135, 0);
    bell.rotation.z = -0.55 * s;
    add(still, cyl(0.008, 0.008, 0.05, 10), steel, 0.08 * s, mid + 0.125, 0).rotation.z = -0.55 * s;
  }
  const handle = add(still, new THREE.TorusGeometry(0.1, 0.009, 10, 32, Math.PI), steel, 0, mid + 0.16, 0);
  handle.scale.y = 0.75;
  const pointer = (length, thick, z, color) => {
    const g = new THREE.Group();
    g.position.set(0, mid, z);
    add(g, box(thick, length, 0.004, 0.0015), color, 0, length / 2 - 0.015, 0).castShadow = false;
    clock.add(g);
    return g;
  };
  const hourHand = pointer(0.085, 0.014, 0.056, 0x0d1b14), minuteHand = pointer(0.12, 0.009, 0.061, 0x0d1b14);
  add(still, cyl(0.011, 0.011, 0.016, 20), red, 0, mid, 0.06).rotation.x = Math.PI / 2;
  const hammer = new THREE.Group();
  hammer.position.set(0, mid + 0.14, 0);
  add(hammer, cyl(0.005, 0.005, 0.07, 8), steel, 0, 0.035, 0);
  add(hammer, new THREE.SphereGeometry(0.017, 16, 12), steel, 0, 0.072, 0);
  clock.add(hammer);

  /* the ringing, drawn: three arcs off each bell */
  const waves = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const ink = new THREE.MeshBasicMaterial({ color: 0xdf4a36, transparent: true, opacity: 0, depthWrite: false });
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.2 + i * 0.07, 0.0085, 8, 24, 0.85), ink);
      arc.position.set(CLOCK.x - X + 0.03 * s, top + mid + 0.09, 0.02);
      arc.rotation.z = (s > 0 ? 0.62 : Math.PI - 0.62) - 0.425;
      arc.visible = false;
      arc.userData.live = true;
      table.add(arc);
      waves.push([arc, i]);
    }
  }

  let shown = "";
  const draw = (time, ring) => {
    const g = ctx.createLinearGradient(0, 0, 0, 460);
    g.addColorStop(0, ring ? "#123f2b" : "#0c1a14");
    g.addColorStop(1, "#05090a");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 220, 460);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.font = `600 74px ${font}`;
    ctx.fillText(time, 110, 150);
    ctx.font = `500 24px ${font}`;
    ctx.fillStyle = "#b9c9c0";
    ctx.fillText(ring ? "Alarm" : "agents running", 110, 190);
    if (ring) {
      ctx.fillStyle = "#12b76a";
      ctx.beginPath();
      ctx.roundRect(34, 340, 152, 60, 30);
      ctx.fill();
      ctx.fillStyle = "#05140c";
      ctx.font = `600 28px ${font}`;
      ctx.fillText("Get up", 110, 380);
    } else {
      ctx.fillStyle = "#12b76a";
      [0, 1, 2].forEach((i) => ctx.fillRect(40, 330 + i * 26, 140 - i * 34, 9));
    }
    glass.needsUpdate = true;
  };

  const tell = (hour, ring, t) => {
    const minutes = Math.floor((hour * 60) / 5) * 5, h = Math.floor(minutes / 60);
    const time = `${h % 12 || 12}:${String(minutes % 60).padStart(2, "0")}`;
    if (shown !== time + ring) draw(time, ring);
    shown = time + ring;
    minuteHand.rotation.z = -(hour % 1) * Math.PI * 2;
    hourHand.rotation.z = -((hour % 12) / 12) * Math.PI * 2;

    /* it rings in bursts, hopping about on its feet */
    const loud = ring && t % 1.5 < 1.05 ? 1 : 0;
    clock.rotation.z = loud * 0.075 * Math.sin(t * 71);
    clock.position.x = CLOCK.x - X + loud * 0.007 * Math.sin(t * 53);
    clock.position.y = top + loud * 0.014 * Math.abs(Math.sin(t * 37));
    hammer.rotation.z = loud * 0.5 * Math.sin(t * 64);
    phone.position.x = -0.01 + loud * 0.003 * Math.sin(t * 90);
    waves.forEach(([arc, i]) => {
      arc.visible = Boolean(loud);
      arc.material.opacity = loud * Math.max(0, Math.sin(t * 13 - i * 1.1)) ** 0.8;
    });
  };
  tell(3, 0, 0);

  return {
    table,
    parts: [still, hammer, hourHand, minuteHand],
    tell,
    light: (v) => {
      lamp.intensity = v * 5;
      shade.emissiveIntensity = v * 1.1;
    },
  };
}

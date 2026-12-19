import * as THREE from "three";

/* Creases of slept-in cotton, as a height map that tiles: long soft folds that
   run into one another, with finer ones between. */
let creased = null;
export function creases(across, along) {
  if (!creased) {
    const N = 512, data = new Uint8ClampedArray(N * N * 4), TAU = Math.PI * 2;
    const hash = (x, y) => ((Math.sin(x * 127.1 + y * 311.7) * 43758.5453) % 1 + 1) % 1;
    const noise = (x, y, n) => {
      x = ((x % 1) + 1) % 1 * n;
      y = ((y % 1) + 1) % 1 * n;
      const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b);
      const g = (p, q) => hash((i + p) % n + n * 3, (j + q) % n + n * 7);
      return (g(0, 0) * (1 - s) + g(1, 0) * s) * (1 - t) + (g(0, 1) * (1 - s) + g(1, 1) * s) * t;
    };
    const ridge = (v) => 1 - Math.abs(v * 2 - 1);
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const u = i / N, v = j / N, w = 0.06 * Math.sin(TAU * (v + noise(u, v, 4)));
        const h = 0.55 * ridge(noise(u + w, v * 1 + w * 0.5, 5)) ** 2 + 0.3 * ridge(noise(u - w, v + w, 11)) ** 2.4 + 0.15 * ridge(noise(u + w, v - w, 23)) ** 2;
        data.set([h * 255, h * 255, h * 255, 255], (j * N + i) * 4);
      }
    }
    creased = document.createElement("canvas");
    creased.width = creased.height = N;
    creased.getContext("2d").putImageData(new ImageData(data, N, N), 0, 0);
  }
  const tex = new THREE.CanvasTexture(creased);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(across, along);
  tex.anisotropy = 4;
  return tex;
}

/* The pile of a wool rug: tufts in slightly uneven rows, each shaded on one side. */
export function pile(repeat) {
  const N = 512, canvas = document.createElement("canvas");
  canvas.width = canvas.height = N;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#b9b9b9";
  ctx.fillRect(0, 0, N, N);
  const rnd = (i) => ((Math.sin(i * 91.7) * 43758.5453) % 1 + 1) % 1;
  const ROW = 12.8, TUFT = 8;
  for (let j = -1; j <= N / ROW + 1; j++) {
    for (let i = -1; i <= N / TUFT; i++) {
      const n = ((j + 40) % 40) * 64 + ((i + 64) % 64), x = i * TUFT + (j % 2 ? 4 : 0) + rnd(n) * 3, y = j * ROW + rnd(n + 5e3) * 3;
      const l = 205 + rnd(n + 9e3) * 50, r = 6.4 + rnd(n + 2e3) * 1.6;
      const g = ctx.createRadialGradient(x - 1.5, y - 2, 0.5, x, y, r);
      g.addColorStop(0, `rgba(${l},${l},${l},1)`);
      g.addColorStop(0.6, `rgba(${l - 14},${l - 14},${l - 14},1)`);
      g.addColorStop(1, `rgba(${l - 62},${l - 62},${l - 62},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 8;
  return tex;
}

/* Grain for cloth and denim, used as a bump map. */
export function weave(repeat, twill) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const n = ((Math.sin(x * 127.1 + y * 311.7) * 43758.5453) % 1 + 1) % 1;
      const line = twill ? ((x + y) % 4 < 2 ? 45 : 0) : (x % 3 === 0 ? 35 : 0);
      const g = 90 + n * 110 + line;
      ctx.fillStyle = `rgb(${g},${g},${g})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  return tex;
}

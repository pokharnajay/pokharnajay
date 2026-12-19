import * as THREE from "three";

/* What makes the room look lit rather than drawn: light from all round it,
   shadows that soften with distance, darkness where things touch, and an oak
   floor that mirrors the room. */

/* Shadows as a window makes them: sharp at the foot of a thing, soft further
   off. Replaces three's fixed blur; `few` halves the work for phones. */
export function softShadows(few) {
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
  if (chunk.includes("penumbra")) return;
  const from = chunk.indexOf("vec2 texelSize"), to = chunk.indexOf("#elif defined( SHADOWMAP_TYPE_PCF_SOFT )");
  const search = few ? 8 : 10, taps = few ? 10 : 16;
  THREE.ShaderChunk.shadowmap_pars_fragment = `${chunk.slice(0, from)}
    vec2 world = 1.0 / vec2(17.2, 10.6); // one unit of the room, in the shadow map
    float turn = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float nearer = 0.0, count = 0.0;
    for (int i = 0; i < ${search}; i++) {
      float r = sqrt((float(i) + 0.5) / ${search}.0) * 0.3, a = float(i) * 2.39996;
      vec2 o = vec2(cos(a), sin(a)) * r * world;
      float d = unpackRGBAToDepth(texture2D(shadowMap, shadowCoord.xy + o));
      float at = shadowCoord.z + dot(o, slope);
      if (d < at) { nearer += at - d; count += 1.0; }
    }
    if (count > ${search}.0 - 0.5) shadow = 0.0; // deep inside
    else if (count > 0.5) {
      float penumbra = clamp(nearer / count * 23.0 * 0.13, 0.012, 0.3);
      turn *= smoothstep(0.03, 0.16, penumbra); // grain only where it is too soft to show steps
      float lit = 0.0;
      for (int i = 0; i < ${taps}; i++) {
        float r = sqrt((float(i) + 0.5) / ${taps}.0) * penumbra, a = float(i) * 2.39996 + turn;
        vec2 o = vec2(cos(a), sin(a)) * r * world;
        lit += texture2DCompare(shadowMap, shadowCoord.xy + o, shadowCoord.z + dot(o, slope));
      }
      shadow = mix(1.0, lit / ${taps}.0, smoothstep(0.0, 0.25, count / ${search}.0));
    }
  ${chunk.slice(to)}`.replace("shadowCoord.z += shadowBias;", `shadowCoord.z += shadowBias;
    /* how the surface itself leans away from the light */
    vec3 sx = dFdx(shadowCoord.xyz), sy = dFdy(shadowCoord.xyz);
    float area = sx.x * sy.y - sx.y * sy.x;
    vec2 slope = abs(area) < 1e-12 ? vec2(0.0) : clamp(vec2(sy.y * sx.z - sx.y * sy.z, sx.x * sy.z - sy.x * sx.z) / area, -2.0, 2.0);`);
  /* what faces away from the sun is dark already */
  THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replaceAll(
    "( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap",
    "( directLight.visible && receiveShadow && dot( geometryNormal, directLight.direction ) > -0.35 ) ? getShadow( directionalShadowMap",
  );
}

/* Highlights ease into white, as they do on film, instead of hitting it. */
export function filmic(renderer) {
  THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace("vec3 CustomToneMapping( vec3 color ) { return color; }", `
    vec3 CustomToneMapping(vec3 color) {
      color *= toneMappingExposure;
      float peak = max(color.r, max(color.g, color.b));
      const float knee = 0.74, room = 0.26;
      if (peak > knee) {
        float held = knee + room * (1.0 - exp(-(peak - knee) / room));
        color = mix(color * held / peak, vec3(held), 0.12 * (1.0 - held) / (1.0 - knee) * step(1.0, peak)); // very bright things lose colour
      }
      return color;
    }`);
  renderer.toneMapping = THREE.CustomToneMapping;
}

/* A small bright room to be lit by and to reflect. */
export function surroundings(renderer) {
  const scene = new THREE.Scene(), made = [];
  const panel = (w, h, color, power, x, y, z, rx = 0, ry = 0) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, 0);
    scene.add(mesh);
    made.push(mesh);
  };
  const q = Math.PI / 2;
  panel(14, 14, 0xd9b98e, 0.4, 0, -2, 0, q); // oak
  panel(14, 14, 0xffffff, 0.78, 0, 4, 0, q);
  for (const s of [-1, 1]) {
    panel(14, 6, 0xeef4f0, 0.46, 0, 1, 7 * s);
    panel(14, 6, 0xeef4f0, 0.42, 7 * s, 1, 0, 0, q);
  }
  panel(4.6, 2.6, 0xdcebff, 3.6, -0.6, 1.5, -6.9); // the window behind him
  panel(4.2, 2.6, 0xfff4e4, 4.2, -3.6, 2.2, 6.6, 0, 0.3); // soft daylight on his face
  panel(0.9, 3.4, 0xffffff, 3.4, 6.8, 1.4, 2.5, 0, q);
  const pmrem = new THREE.PMREMGenerator(renderer), target = pmrem.fromScene(scene, 0.03);
  pmrem.dispose();
  made.forEach((m) => {
    m.geometry.dispose();
    m.material.dispose();
  });
  return target;
}

/* Soft darkness under things. Each spot: [x, y, z, width, depth, softness, strength]. */
const contactMaterial = () => new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -2,
  uniforms: { power: { value: 1 } },
  vertexShader: `
    attribute vec2 half2;
    attribute vec2 look;
    varying vec2 at, vHalf, vLook;
    void main() {
      at = uv;
      vHalf = half2;
      vLook = look;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    varying vec2 at, vHalf, vLook;
    uniform float power;
    void main() {
      vec2 d = (vHalf - abs(at)) / vLook.x;
      vec2 k = smoothstep(-1.0, 1.0, d);
      gl_FragColor = vec4(vec3(0.035, 0.03, 0.025), k.x * k.y * vLook.y * power);
    }`,
});
let shared = null;
export function contacts(spots, own = false) {
  shared ??= contactMaterial();
  const n = spots.length, pos = new Float32Array(n * 12), uv = new Float32Array(n * 8), half = new Float32Array(n * 8), look = new Float32Array(n * 8), index = [];
  spots.forEach(([x, y, z, w, d, soft, power], i) => {
    [[-1, 1], [1, 1], [1, -1], [-1, -1]].forEach(([a, b], k) => {
      const u = a * (w / 2 + soft), v = b * (d / 2 + soft);
      pos.set([x + u, y, z + v], i * 12 + k * 3);
      uv.set([u, v], i * 8 + k * 2);
      half.set([w / 2, d / 2], i * 8 + k * 2);
      look.set([soft, power], i * 8 + k * 2);
    });
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geo.setAttribute("half2", new THREE.BufferAttribute(half, 2));
  geo.setAttribute("look", new THREE.BufferAttribute(look, 2));
  geo.setIndex(index);
  const mesh = new THREE.Mesh(geo, own ? contactMaterial() : shared);
  mesh.renderOrder = 2;
  mesh.userData.live = mesh.userData.flat = true;
  return mesh;
}

/* ----- oak, drawn once by the graphics card: colour in rgb, polish in a ----- */
export const ROWS = 8; // boards to a tile
export function oakTexture(renderer, size = 2048) {
  const target = new THREE.WebGLRenderTarget(size, size, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false });
  target.texture.wrapS = target.texture.wrapT = THREE.RepeatWrapping;
  target.texture.anisotropy = 8;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `
      varying vec2 vUv;
      float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      /* noise that repeats every 'per' cells, so the tile has no seam */
      float noise(vec2 p, vec2 per) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        vec2 a = mod(i, per), b = mod(i + 1.0, per);
        return mix(mix(hash(a), hash(vec2(b.x, a.y)), f.x), mix(hash(vec2(a.x, b.y)), hash(b), f.x), f.y);
      }
      void main() {
        float row = floor(vUv.y * ${ROWS}.0), v = fract(vUv.y * ${ROWS}.0);
        float start = hash(vec2(row, 3.7)), u = fract(vUv.x + start), cut = 0.42 + 0.2 * hash(vec2(row, 9.1));
        float second = step(cut, u), id = row * 2.0 + second;
        float from = second > 0.5 ? u - cut : u, to = second > 0.5 ? 1.0 - u : cut - u;
        float seed = hash(vec2(id, 1.3)), seed2 = hash(vec2(id, 7.9));
        vec2 p = vec2(u + seed * 5.0, v + seed2 * 7.0);
        /* growth rings: cathedral arches in some boards, straight grain in others */
        float bow = (v - 0.5 + 0.25 * (seed2 - 0.5)) * mix(1.0, 2.6, seed);
        float wander = noise(vec2(p.x * 9.0, p.y * 2.0), vec2(900.0)) + 0.5 * noise(vec2(p.x * 24.0, p.y * 5.0), vec2(900.0));
        float ring = bow * bow * 9.0 * step(0.35, seed) + (1.0 - step(0.35, seed)) * v * 7.0 + (u - 0.5) * 3.0 * (seed - 0.2) + wander * 1.5;
        float rings = 0.5 + 0.5 * sin(ring * 6.2832);
        rings = pow(rings, 2.2);
        float fibre = noise(vec2(p.x * 46.0, p.y * 190.0), vec2(9000.0)) * 0.6 + noise(vec2(p.x * 110.0, p.y * 420.0), vec2(9000.0)) * 0.4;
        float pores = smoothstep(0.66, 0.9, noise(vec2(p.x * 70.0, p.y * 330.0), vec2(9000.0))) * (0.35 + 0.65 * rings);
        float cloud = noise(p * vec2(5.0, 2.0), vec2(900.0));
        vec3 pale = vec3(0.80, 0.665, 0.50), deep = vec3(0.615, 0.45, 0.29);
        vec3 c = mix(pale, deep, 0.16 + 0.34 * rings + 0.22 * (fibre - 0.5) + 0.20 * (cloud - 0.5));
        c *= 0.93 + 0.15 * seed2;
        c = mix(c, c * vec3(1.03, 0.97, 0.9), seed);
        c *= 1.0 - 0.34 * pores;
        /* eased edges between boards */
        float side = min(v, 1.0 - v) / ${ROWS}.0, end = min(from, to), gap = min(side, end);
        float seam = smoothstep(0.0009, 0.0002, gap), bevel = smoothstep(0.0028, 0.0008, gap);
        c *= (1.0 - 0.72 * seam) * (1.0 - 0.16 * bevel);
        float polish = (0.80 - 0.3 * pores - 0.18 * rings + 0.25 * (cloud - 0.5) + 0.12 * (seed - 0.5)) * (1.0 - 0.8 * bevel);
        gl_FragColor = vec4(sqrt(max(c, 0.0)), clamp(polish, 0.0, 1.0));
      }`,
  }));
  const scene = new THREE.Scene(), eye = new THREE.Camera();
  scene.add(quad);
  quad.frustumCulled = false;
  renderer.setRenderTarget(target);
  renderer.render(scene, eye);
  renderer.setRenderTarget(null);
  quad.geometry.dispose();
  quad.material.dispose();
  return target;
}

/* The floor's material: oak under satin varnish. `mirror` holds the room seen
   from below the floor; behind everything in it is the wall, in the page's own
   colour. */
export function floorMaterial(oak, mirror) {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.5, envMapIntensity: 0.8 });
  const uniforms = { oak: { value: oak.texture }, tile: { value: 1 }, tint: { value: new THREE.Color(1, 1, 1) }, mirror: { value: mirror.texture }, mirrored: { value: mirror.matrix }, backdrop: { value: mirror.wall }, shine: { value: mirror.on ? 1 : 0 } };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform mat4 mirrored;\nvarying vec3 vAt;\nvarying vec4 vMirror;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvMirror = mirrored * vec4(vAt, 1.0);");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform sampler2D oak, mirror;
        uniform float tile, shine;
        uniform vec3 tint, backdrop;
        varying vec3 vAt;
        varying vec4 vMirror;`)
      .replace("#include <map_fragment>", `vec4 board = texture2D(oak, vec2(vAt.x, -vAt.z) / tile);
        diffuseColor.rgb = board.rgb * board.rgb * tint;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(0.72, 0.4, board.a);")
      .replace("#include <opaque_fragment>", `
        float facing = saturate(dot(normal, normalize(vViewPosition)));
        float sheen = (0.04 + 0.96 * pow(1.0 - facing, 5.0)) * mix(0.35, 1.0, board.a);
        vec2 spot = vMirror.xy / vMirror.w + (board.rg - 0.7) * vec2(0.012, 0.02);
        vec4 seen = vec4(0.0);
        for (int i = 0; i < 7; i++) {
          float k = (float(i) - 3.0) / 3.0;
          vec4 part = textureLod(mirror, spot + vec2(k * 0.0035, k * 0.016), 1.6);
          if (!any(isnan(part)) && !any(isinf(part))) seen += part / 7.0; // one bad value would blur into a black patch
        }
        vec3 room = seen.rgb + backdrop * (1.0 - seen.a);
        outgoingLight = mix(outgoingLight, room, shine * min(sheen * 1.15, 0.5));
        #include <opaque_fragment>`);
  };
  return { material, uniforms };
}

/* The room as the floor sees it, at half size. */
export function createMirror(on) {
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const eye = new THREE.PerspectiveCamera(), matrix = new THREE.Matrix4(), look = new THREE.Vector3();
  const mirror = {
    on, matrix, texture: target.texture, wall: new THREE.Color(1, 1, 1),
    resize: (w, h) => mirror.on && target.setSize(Math.round(w / 2), Math.round(h / 2)),
    render: (renderer, scene, camera, hidden) => {
      if (!mirror.on) return;
      camera.updateMatrixWorld();
      eye.position.copy(camera.position);
      look.set(0, 0, -1).applyQuaternion(camera.quaternion).add(camera.position);
      eye.position.y *= -1;
      look.y *= -1;
      eye.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      eye.up.y *= -1;
      eye.lookAt(look);
      eye.updateMatrixWorld();
      eye.projectionMatrix.copy(camera.projectionMatrix);
      eye.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
      const were = hidden.map((o) => o.visible);
      hidden.forEach((o) => (o.visible = false));
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, eye);
      renderer.setRenderTarget(null);
      hidden.forEach((o, i) => (o.visible = were[i]));
    },
    dispose: () => target.dispose(),
  };
  return mirror;
}

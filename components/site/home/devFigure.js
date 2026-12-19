import * as THREE from "three";
import { RIG } from "./devRig";

/* Him: one sculpted body in real clothes, packed by tools/figure into
   public/figure.bin. Every vertex sits in the bind pose; each frame the pose
   (wrists, ankles, hips, spine) is solved into one matrix per bone, which
   carries that part of him from the bind pose to where it belongs. */

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const { clamp, smoothstep } = THREE.MathUtils;

/* Opens the packed file from its response. */
export async function unpack(res) {
  if (!res.ok) throw new Error(`figure: ${res.status}`);
  const raw = await new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const size = new DataView(raw).getUint32(0, true);
  const info = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, size)));
  return { ...info, at: ([from, length]) => new Uint8Array(raw, 4 + size + from, length) };
}

/* Columns of differences, low bytes first: back to rows of numbers. */
const wide = (bytes, n, c) => {
  const out = new Uint16Array(n * c), high = n * c;
  for (let j = 0; j < c; j++) for (let i = 0, v = 0, k = j * n; i < n; i++, k++) out[i * c + j] = v = (v + bytes[k] + (bytes[high + k] << 8)) & 0xffff;
  return out;
};
const narrow = (bytes, n, c, Type = Uint8Array) => {
  const out = new Type(n * c);
  for (let j = 0; j < c; j++) for (let i = 0, v = 0, k = j * n; i < n; i++, k++) out[i * c + j] = v = (v + bytes[k]) & 0xff;
  return out;
};
const place = (grid, n, lo, scale) => {
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) out[i] = grid[i] * scale + lo[i % 3];
  return out;
};

function surface(data, part) {
  const { n, t, lo, sc } = part, geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(place(wide(data.at(part.pos), n, 3), n, lo, sc), 3));
  geo.setIndex(new THREE.BufferAttribute(wide(data.at(part.idx), t * 3, 1), 1));
  geo.setAttribute("color", new THREE.BufferAttribute(narrow(data.at(part.col), n, 4), 4, true));
  if (part.bi) {
    geo.setAttribute("skinIndex", new THREE.BufferAttribute(narrow(data.at(part.bi), n, 4), 4));
    geo.setAttribute("skinWeight", new THREE.BufferAttribute(narrow(data.at(part.bw), n, 4), 4, true));
  }
  if (part.blink) {
    const shut = new Float32Array(narrow(data.at(part.blink), n, 3, Int8Array)).map((v) => v * part.bs);
    geo.setAttribute("shut", new THREE.BufferAttribute(shut, 3));
  }
  geo.computeVertexNormals();
  return geo;
}

/* Hair, brows, beard and lashes: each strand is a ribbon that always faces
   the viewer and never gets thinner than a pixel can show. */
function strands(data, part, skull) {
  const { n, s, lo, sc, st } = part, root = place(wide(data.at(part.root), n, 3), n, lo, sc);
  const steps = new Int8Array(data.at(part.step).slice().buffer);
  const pos = new Float32Array(n * s * 6), along = new Float32Array(n * s * 6), out = new Float32Array(n * s * 6), edge = new Float32Array(n * s * 4);
  const index = new Uint32Array(n * (s - 1) * 6), line = new Float32Array(s * 3), d = V(), o = V();
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < s; k++) for (let c = 0; c < 3; c++) line[k * 3 + c] = k ? line[k * 3 - 3 + c] + steps[((k - 1) * 3 + c) * n + i] * st : root[i * 3 + c];
    for (let k = 0; k < s; k++) {
      const a = Math.max(0, k - 1) * 3, b = Math.min(s - 1, k + 1) * 3;
      d.set(line[b] - line[a], line[b + 1] - line[a + 1], line[b + 2] - line[a + 2]).normalize();
      o.fromArray(line, k * 3).sub(skull);
      o.addScaledVector(d, -o.dot(d)).normalize();
      for (let e = 0; e < 2; e++) {
        const v = (i * s + k) * 2 + e;
        pos.set([line[k * 3], line[k * 3 + 1], line[k * 3 + 2]], v * 3);
        d.toArray(along, v * 3);
        o.toArray(out, v * 3);
        edge[v * 2] = e * 2 - 1;
        edge[v * 2 + 1] = k / (s - 1);
      }
      if (k < s - 1) {
        const v = (i * s + k) * 2;
        index.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], (i * (s - 1) + k) * 6);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(out, 3));
  geo.setAttribute("along", new THREE.BufferAttribute(along, 3));
  geo.setAttribute("edge", new THREE.BufferAttribute(edge, 2));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  return geo;
}

/* ----- materials ----- */
const LINEAR = "vec3 tone = vColor.rgb; tone *= tone * (tone * 0.305306011 + 0.682171111) + 0.012522878;";
const occlude = (direct) => `#include <aomap_fragment>
  reflectedLight.indirectDiffuse *= vColor.a;
  reflectedLight.indirectSpecular *= vColor.a;
  reflectedLight.directDiffuse *= mix(1.0, vColor.a, ${direct});
  reflectedLight.directSpecular *= vColor.a;`;

function skinMaterial(shut, eye) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52 });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.lidsShut = shut;
    shader.uniforms.eyeAt = { value: eye };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 shut;\nuniform float lidsShut;\nuniform vec3 eyeAt;")
      /* a lid slides round the ball, so it never cuts through it half way */
      .replace("#include <begin_vertex>", `vec3 transformed = position;
       if (lidsShut > 0.0 && dot(shut, shut) > 0.0) {
         vec3 ball = eyeAt * vec3(sign(position.x), 1.0, 1.0), open = position - ball, closed = open + shut;
         transformed = ball + normalize(mix(open, closed, lidsShut)) * mix(length(open), length(closed), lidsShut);
       }`);
    /* light soaks into skin and comes out redder round the edge of the shade */
    const soft = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
      "reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );",
      `vec3 wrap = vec3(0.34, 0.15, 0.09);
       vec3 through = max((dot(geometryNormal, directLight.direction) + wrap) / (1.0 + wrap), 0.0);
       reflectedLight.directDiffuse += through * through * (1.0 + wrap) * directLight.color * BRDF_Lambert(material.diffuseColor);`,
    );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <lights_physical_pars_fragment>", soft)
      .replace("#include <color_fragment>", `${LINEAR}\ndiffuseColor.rgb *= tone;`)
      .replace("#include <aomap_fragment>", occlude("0.3").replaceAll("indirectDiffuse *= vColor.a", "indirectDiffuse *= pow(vec3(vColor.a), vec3(0.75, 1.0, 1.1))"));
  };
  return m;
}

function clothMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, side: THREE.DoubleSide }); // the hoodie hangs open at the hem
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vRest;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRest = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vRest;
        float grain(vec3 p) {
          vec3 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          vec4 h = i.x + vec4(0.0, 1.0, 0.0, 1.0) + (i.y + vec4(0.0, 0.0, 1.0, 1.0)) * 57.0 + i.z * 113.0;
          vec4 a = fract(sin(h) * 43758.5453), b = fract(sin(h + 113.0) * 43758.5453), m = mix(a, b, f.z);
          return mix(mix(m.x, m.y, f.x), mix(m.z, m.w, f.x), f.y);
        }`)
      .replace("#include <color_fragment>", `if (!gl_FrontFacing && vRest.y > 1.45) discard; // only the hem shows its inside
        ${LINEAR}
        float fuzz = grain(vRest * 95.0) * 0.6 + grain(vRest * 31.0) * 0.4;
        diffuseColor.rgb *= tone * (0.82 + 0.36 * fuzz);`)
      .replace("#include <aomap_fragment>", `${occlude("0.45")}
        float rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0); // the nap catches light edge-on
        reflectedLight.indirectDiffuse *= 1.0 + 1.6 * rim;
        reflectedLight.directDiffuse *= 1.0 + 0.8 * rim;`);
  };
  return m;
}

function hairMaterial(color, width, pixel, shade) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.42, side: THREE.DoubleSide });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.pixel = pixel;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 along;\nattribute vec2 edge;\nuniform float pixel;\nvarying float vUp;")
      .replace("#include <project_vertex>", `#include <project_vertex>
        vec3 strand = normalize((modelViewMatrix * vec4(along, 0.0)).xyz);
        vec3 across = normalize(cross(strand, -mvPosition.xyz));
        float broad = max(${width.toFixed(5)} * (1.0 - 0.8 * edge.y * edge.y), pixel * -mvPosition.z);
        mvPosition.xyz += across * edge.x * broad;
        gl_Position = projectionMatrix * mvPosition;
        vNormal = normalize(normalize(vNormal) + across * edge.x * 0.8);
        vUp = edge.y;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vUp;")
      .replace("float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;", "float faceDirection = 1.0;")
      .replace("#include <normal_fragment_begin>", "float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;")
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>
        float open = mix(${shade.toFixed(2)}, 1.0, smoothstep(0.0, 0.8, vUp));
        reflectedLight.indirectDiffuse *= open;
        reflectedLight.directDiffuse *= open;
        reflectedLight.directSpecular *= open * 0.8;`);
  };
  return m;
}

/* An eye, looking along +z: white, limbal ring, brown iris, pupil. */
function eyeGeometry(r) {
  const geo = new THREE.SphereGeometry(r, 40, 72).rotateX(Math.PI / 2);
  const pos = geo.attributes.position, color = new Float32Array(pos.count * 3), c = new THREE.Color();
  const white = new THREE.Color(0xe9e1da), pink = new THREE.Color(0xc98f80), ring = new THREE.Color(0x1a0d08), dark = new THREE.Color(0x3a1d0f), light = new THREE.Color(0x6b3b1d);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / r, y = pos.getY(i) / r, z = pos.getZ(i) / r, a = Math.acos(clamp(z, -1, 1)), k = a / 0.5;
    if (k < 0.4) c.set(0x050303);
    else if (k < 1) c.copy(light).lerp(dark, smoothstep(k, 0.45, 0.85) * 0.8 + 0.12 * Math.sin(Math.atan2(y, x) * 18)).lerp(ring, smoothstep(k, 0.8, 1));
    else c.copy(white).lerp(pink, 0.55 * smoothstep(a, 0.75, 1.25)).lerp(ring, 1 - smoothstep(k, 1, 1.12));
    c.multiplyScalar(1 - 0.5 * smoothstep(y, 0.02, 0.36)); // the upper lid's shadow
    c.toArray(color, i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(color, 3));
  return geo;
}

/* Two bones from `from` toward `to`, the joint pushed toward `pole`. */
const line = V(), side = V();
function reach(from, to, pole, l1, l2, joint, end, plane) {
  line.subVectors(to, from);
  const d = Math.min(line.length(), (l1 + l2) * 0.9985);
  line.normalize();
  end.copy(from).addScaledVector(line, d);
  plane.crossVectors(line, pole).normalize();
  side.crossVectors(plane, line);
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  joint.copy(from).addScaledVector(line, along).addScaledVector(side, Math.sqrt(Math.max(0, l1 * l1 - along * along)));
}

/* The turn that points z along `dir` with x as near `hinge` as it can be. */
const fx = V(), fy = V(), basis = new THREE.Matrix4();
const frame = (out, dir, hinge) => {
  fy.crossVectors(dir, hinge).normalize();
  fx.crossVectors(fy, dir).normalize();
  return out.setFromRotationMatrix(basis.makeBasis(fx, fy, dir));
};

const FINGERS = ["thumb", "index", "middle", "ring", "pinky"];

export function createFigure(data) {
  const group = new THREE.Group(), head = new THREE.Group();
  head.matrixAutoUpdate = false;
  group.add(head);
  const shut = { value: 0 }, pixel = { value: 0.001 };
  const index = Object.fromEntries(data.bones.map((name, i) => [name, i]));
  const D = data.bones.map(() => new THREE.Matrix4());
  const skeleton = new THREE.Skeleton(data.bones.map(() => new THREE.Bone()), data.bones.map(() => new THREE.Matrix4()));
  skeleton.update = () => {
    D.forEach((m, i) => m.toArray(skeleton.boneMatrices, i * 16));
    if (skeleton.boneTexture) skeleton.boneTexture.needsUpdate = true;
  };
  const dress = (part, material) => {
    const mesh = new THREE.SkinnedMesh(surface(data, data.parts[part]), material);
    mesh.bindMode = "detached";
    mesh.bind(skeleton, new THREE.Matrix4());
    mesh.frustumCulled = false;
    mesh.boundingSphere = new THREE.Sphere();
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const skin = dress("skin", skinMaterial(shut, V(...data.eye.at)));
  const cloth = dress("cloth", clothMaterial());

  const skull = V(...data.skull);
  const fur = (part, color, width, shade, parent = head) => {
    const mesh = new THREE.Mesh(strands(data, data.parts[part], skull), hairMaterial(color, width, pixel, shade));
    mesh.frustumCulled = false;
    mesh.userData.flat = true; // too fine for the floor to mirror
    parent.add(mesh);
    return mesh;
  };
  fur("hair", 0x1d1512, 0.0019, 0.35);
  fur("beard", 0x2a1f1b, 0.0008, 0.7);
  fur("brow", 0x1b1310, 0.0008, 0.8);
  const lashes = fur("lash", 0x0d0908, 0.0006, 1), closed = fur("shut", 0x0d0908, 0.0006, 1);

  const ball = eyeGeometry(data.eye.r), wet = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12 });
  const eyes = [-1, 1].map((s) => {
    const eye = new THREE.Mesh(ball, wet);
    eye.position.set(data.eye.at[0] * s, data.eye.at[1], data.eye.at[2]);
    head.add(eye);
    return eye;
  });

  const worn = new THREE.Group();
  head.add(worn);
  const acetate = new THREE.Mesh(surface(data, data.parts.frame), new THREE.MeshStandardMaterial({ color: 0x141516, roughness: 0.28 }));
  const glass = new THREE.Mesh(surface(data, data.parts.lens), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, roughness: 0.05, depthWrite: false, side: THREE.DoubleSide }));
  const pods = new THREE.Mesh(surface(data, data.parts.pods), new THREE.MeshStandardMaterial({ color: 0xf4f5f6, roughness: 0.22 }));
  acetate.castShadow = true;
  const specs = new THREE.Group();
  specs.add(acetate, glass);
  worn.add(specs, pods);

  /* ----- the bind pose ----- */
  const J = data.joints, at = (name, s) => V(J[name][0] * s, J[name][1], J[name][2]);
  const hipAt = V(0, 0.98, 0), spineAt = V(...J.spine), neckAt = V(...J.neck), headAt = V(...J.head);
  const sides = [-1, 1].map((s) => {
    const S = s > 0 ? "L" : "R", id = (b) => D[index[`${b}.${S}`]];
    const limb = (a, b, c) => {
      const p = [at(a, s), at(b, s), at(c, s)], u = V().subVectors(p[1], p[0]), f = V().subVectors(p[2], p[1]);
      return { p, u: u.clone().normalize(), f: f.clone().normalize(), lu: u.length(), lf: f.length() };
    };
    const arm = limb("upper", "fore", "hand"), leg = limb("thigh", "shin", "foot");
    const bent = V().crossVectors(arm.f, arm.u).normalize(); // the way the elbow folds
    const knee = V().crossVectors(V().subVectors(leg.p[2], leg.p[0]).normalize(), V(0.25 * s, 0, 1)).normalize();
    const joints = Object.fromEntries(FINGERS.map((f) => [f, data.fingers[f].map(([x, y, z]) => V(x * s, y, z))]));
    const wrist = arm.p[2], point = V().subVectors(joints.middle[0], wrist).normalize();
    const back = V().crossVectors(V().subVectors(joints.index[0], joints.pinky[0]), point).multiplyScalar(s).normalize();
    const ahead = (j) => V().subVectors(j[1], j[0]).projectOnPlane(back).normalize();
    const palm = back.clone().negate(), inward = V().subVectors(joints.index[0], joints.thumb[0]).normalize();
    const fingers = FINGERS.map((f) => ({
      name: f,
      bones: [0, 1, 2].map((i) => id(`${f}${i}`)),
      joints: joints[f],
      axis: V().crossVectors(V().subVectors(joints[f][2], joints[f][0]).normalize(), f === "thumb" ? palm.clone().lerp(inward, 0.6).normalize() : palm).normalize(),
      /* sculpted spread wide: how far each is from its neighbour in the middle */
      close: f === "thumb" ? 0 : -0.7 * Math.asin(clamp(V().crossVectors(ahead(joints.middle), ahead(joints[f])).dot(palm), -1, 1)),
    }));
    const inverse = (dir, hinge) => frame(Q(), dir, hinge).invert();
    const toe = Math.atan2(J.toe[0] - J.foot[0], J.toe[2] - J.foot[2]) * s;
    return {
      s, arm, leg, wristAt: wrist, fingers, palm, curl: 0, tap: [0, 0, 0, 0], ankle: V(),
      clavAt: at("clav", s), clavTo: V().subVectors(arm.p[0], at("clav", s)), shoulder: V(RIG.shoulder[0] * s, RIG.shoulder[1], RIG.shoulder[2]),
      upper0: inverse(arm.u, bent), fore0: inverse(arm.f, bent), hand0: inverse(point, V().crossVectors(back, point)),
      thigh0: inverse(leg.u, knee), shin0: inverse(leg.f, knee),
      toeAt: at("toe", s), straight: Q().setFromAxisAngle(V(0, 1, 0), -toe), across: V(Math.cos(toe), 0, -Math.sin(toe)),
      bone: Object.fromEntries(["clav", "upper", "upperT", "elbow", "fore", "foreT", "hand", "thigh", "thighT", "knee", "shin", "foot", "toe"].map((b) => [b, id(b)])),
    };
  });

  /* ----- posing ----- */
  const m3 = new THREE.Matrix4(), torso = new THREE.Matrix4(), v = V();
  /* carry `from` to `to`, turned by q, and stretched by k along `dir` */
  const carry = (out, from, to, q, dir, k = 1) => {
    out.makeRotationFromQuaternion(q);
    if (k !== 1) {
      const e = m3.identity().elements, a = [dir.x, dir.y, dir.z];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) e[i * 4 + j] += (k - 1) * a[i] * a[j];
      out.multiply(m3);
    }
    v.copy(from).applyMatrix4(out);
    return out.setPosition(to.x - v.x, to.y - v.y, to.z - v.z);
  };
  const spread = new THREE.Matrix4();
  const hinge = (out, parent, about, axis, angle) => {
    out.makeRotationAxis(axis, angle);
    v.copy(about).applyMatrix4(out);
    out.setPosition(about.x - v.x, about.y - v.y, about.z - v.z);
    return out.premultiply(parent);
  };

  const euler = new THREE.Euler(), qT = Q(), qP = Q(), q1 = Q(), q2 = Q(), q3 = Q(), qH = Q(), none = Q();
  const a = V(), b = V(), to = V(), pole = V(), plane = V(), joint = V(), end = V(), u = V(), f = V(), up = V(), hips = V(), local = V();

  /* pose as in devDay; look: the head's extra pitch and yaw; breath: rise of the chest */
  const tall = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.2, 0, 0)); // holds his head over his shoulders
  const apply = (pose, look = [0, 0], breath = 0) => {
    hips.set(0, pose.y, 0);
    qT.setFromEuler(euler.set(pose.lean, pose.twist, pose.roll, "XYZ"));
    qP.setFromEuler(euler.set(pose.lean * 0.86, pose.hipTurn, pose.list / 0.17, "XYZ"));
    const chest = D[index.chest], pelvis = D[index.hips];
    carry(chest, hipAt, a.set(0, breath, 0).applyQuaternion(qT).add(hips), qT);
    carry(pelvis, hipAt, hips, qP);
    a.copy(spineAt).applyMatrix4(chest);
    b.copy(spineAt).applyMatrix4(pelvis);
    carry(D[index.spine], spineAt, a.lerp(b, 0.5), q1.copy(qP).slerp(qT, 0.5));

    /* neck and head share the turn */
    qH.setFromEuler(euler.set(pose.head[0] + look[0], pose.head[1] + look[1], 0, "YXZ"));
    q1.copy(qT).multiply(q2.copy(none).slerp(qH, 0.42)).multiply(tall);
    carry(D[index.neck], neckAt, a.copy(neckAt).applyMatrix4(chest), q1);
    carry(D[index.head], headAt, a.copy(headAt).applyMatrix4(D[index.neck]), q1.copy(qT).multiply(qH));
    head.matrix.copy(D[index.head]);
    head.matrixWorldNeedsUpdate = true;

    let flex = 0;
    sides.forEach((p, i) => {
      const { s, arm, leg, bone } = p, hand = pose.hands[i];
      /* arm, in the chest's own space; the shoulder gives a little to reach */
      to.fromArray(hand);
      a.subVectors(to, p.shoulder);
      const far = a.length(), full = RIG.upper + RIG.fore;
      a.divideScalar(far);
      b.copy(p.shoulder).addScaledVector(a, clamp(far - full * 0.9, 0, 0.11) * (1 - smoothstep(-a.y, 0.62, 0.85))); // an arm that hangs just hangs
      b.y += 0.1 * smoothstep(a.y, -0.1, 0.9);
      b.x -= 0.05 * s * smoothstep(a.y, 0.2, 1);
      u.subVectors(b, p.clavAt);
      const k = u.length() / p.clavTo.length();
      q1.setFromUnitVectors(v.copy(p.clavTo).normalize(), u.normalize());
      carry(bone.clav, p.clavAt, p.clavAt, q1, v.copy(p.clavTo).normalize().clone(), k);
      reach(b, to, pole.fromArray(pose.elbows[i]), RIG.upper, RIG.fore, joint, end, plane);
      u.subVectors(joint, b).normalize();
      f.subVectors(end, joint).normalize();
      carry(bone.upper, arm.p[0], b, q1.setFromUnitVectors(arm.u, u), arm.u, RIG.upper / arm.lu);
      carry(bone.upperT, arm.p[0], b, q1.copy(frame(q2, u, plane)).multiply(p.upper0), arm.u, RIG.upper / arm.lu);
      frame(q3, f, plane).multiply(p.fore0);
      carry(bone.fore, arm.p[1], joint, q3, arm.f, RIG.fore / arm.lf);
      carry(bone.elbow, arm.p[1], joint, q1.slerp(q3, 0.5));
      /* hand */
      up.set(-hand[6], -hand[7], -hand[8]);
      to.copy(f).lerp(a.set(hand[3], hand[4], hand[5]).normalize(), hand[9]).normalize();
      up.addScaledVector(to, -up.dot(to)).normalize();
      frame(q2, to, a.crossVectors(up, to)).multiply(p.hand0);
      carry(bone.hand, p.wristAt, end, q2);
      /* what the hand turns, the far end of the forearm turns with it */
      q1.copy(q3).invert().premultiply(q2);
      const along = (q1.x * f.x + q1.y * f.y + q1.z * f.z) * Math.sign(q1.w || 1), twist = 2 * Math.atan2(along, Math.abs(q1.w));
      carry(bone.foreT, arm.p[1], joint, q1.setFromAxisAngle(f, clamp(twist, -1.5, 1.5)).multiply(q3), arm.f, RIG.fore / arm.lf);
      for (const b of ["clav", "upper", "upperT", "elbow", "fore", "foreT", "hand"]) bone[b].premultiply(chest);
      p.curl = hand[10];

      /* leg */
      a.copy(leg.p[0]).applyMatrix4(pelvis);
      reach(a, to.fromArray(pose.feet[i]), pole.fromArray(pose.knees[i]), leg.lu, leg.lf, joint, end, plane);
      u.subVectors(joint, a).normalize();
      f.subVectors(end, joint).normalize();
      local.copy(u).applyQuaternion(q1.copy(qP).invert());
      flex += Math.acos(clamp(-local.y, -1, 1)) * (local.z > 0 ? 0.5 : 0);
      carry(bone.thigh, leg.p[0], a, q1.setFromUnitVectors(leg.u, local).premultiply(qP));
      carry(bone.thighT, leg.p[0], a, q1.copy(frame(q2, u, plane)).multiply(p.thigh0));
      frame(q3, f, plane).multiply(p.shin0);
      carry(bone.shin, leg.p[1], joint, q3);
      carry(bone.knee, leg.p[1], joint, q1.slerp(q3, 0.5));
      const [, , , pitch, yaw, bend = 0] = pose.feet[i];
      p.ankle.copy(end);
      carry(bone.foot, leg.p[2], end, q1.setFromEuler(euler.set(pitch, yaw, 0, "YXZ")).multiply(p.straight));
      hinge(bone.toe, bone.foot, p.toeAt, p.across, -bend);
    });
    /* sitting down pushes the hem of the hoodie up into his lap */
    const lap = smoothstep(flex, 0.25, 1.5);
    D[index.hem].copy(pelvis).premultiply(m3.makeTranslation(up.set(0, 0.16 * lap, 0.05 * lap).applyQuaternion(qP)));
  };

  /* fingers, after the hands: curl 0 rests them on the keys, 1 is a fist */
  const curl = (taps) => sides.forEach((p, k) => p.fingers.forEach((finger, i) => {
    const thumb = i === 0, c = p.curl, tap = thumb ? 0 : taps(k * 4 + i - 1);
    const bends = thumb ? [0.1 + c * 0.35, 0.05 + c * 0.5, c * 0.6] : [c * 0.95 + tap, 0.22 + c * 1.15, 0.12 + c * 0.75];
    let parent = p.bone.hand;
    if (!thumb) parent = hinge(spread, parent, finger.joints[0], p.palm, finger.close);
    finger.bones.forEach((out, j) => parent = hinge(out, parent, finger.joints[j], finger.axis, bends[j]));
  }));

  /* where the joints of his arms are, from the floor under his hips */
  const where = (bone, at) => v.copy(at).applyMatrix4(bone).toArray();
  const joints = () => sides.map(({ arm, wristAt, fingers, bone }) => ({
    shoulder: where(bone.upper, arm.p[0]), elbow: where(bone.fore, arm.p[1]), wrist: where(bone.hand, wristAt), tip: where(bone.hand, fingers[2].joints[2]),
  }));

  /* points spread evenly over his clothes and feet, all but the arms: what a
     duvet lies on. Returned as he stands at (x, z), turned by yaw. */
  const hull = [];
  const limbs = new Set(data.bones.flatMap((name, i) => (/^(clav|upper|elbow|fore|hand)/.test(name) ? [i] : [])));
  for (const mesh of [skin, cloth]) {
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes, taken = new Set();
    for (let i = 0; i < position.count; i++) {
      const at = [position.getX(i), position.getY(i), position.getZ(i)];
      if (mesh === skin && at[1] > -0.2) continue; // his feet are all that is bare
      const cell = at.map((n) => Math.round(n / 0.034)).join(), bones = [0, 1, 2, 3].map((k) => [skinIndex.getComponent(i, k), skinWeight.getComponent(i, k)]).filter(([, w]) => w > 0.02);
      if (taken.has(cell) || bones.reduce((sum, [b, w]) => sum + (limbs.has(b) ? w : 0), 0) > 0.5) continue;
      taken.add(cell);
      hull.push([at, bones]);
    }
  }
  const points = new Float32Array(hull.length * 3);
  const outline = (x, z, yaw) => {
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    hull.forEach(([[px, py, pz], bones], n) => {
      let qx = 0, qy = 0, qz = 0, sum = 0;
      for (const [b, w] of bones) {
        const e = D[b].elements;
        qx += w * (e[0] * px + e[4] * py + e[8] * pz + e[12]);
        qy += w * (e[1] * px + e[5] * py + e[9] * pz + e[13]);
        qz += w * (e[2] * px + e[6] * py + e[10] * pz + e[14]);
        sum += w;
      }
      points[n * 3] = (qx * cos + qz * sin) / sum + x;
      points[n * 3 + 1] = qy / sum;
      points[n * 3 + 2] = (qz * cos - qx * sin) / sum + z;
    });
    return points;
  };

  /* his glasses: 0 in his hands, 1 on; and the earbuds, which go in with them */
  const bridge = V(0, data.eye.at[1], data.eye.at[2] + 0.05); // they turn about the bridge of his nose
  const dressed = (on, hands) => {
    specs.visible = on > 0.02;
    pods.visible = on > 0.9;
    const k = 1 - on, tip = (n) => hands.reduce((sum, h) => sum + h[n] + (0.31 * h[n + 3]) / Math.hypot(h[3], h[4], h[5]), 0) / 2; // where his fingers hold them
    specs.rotation.x = 0.5 * k;
    if (k > 0) specs.position.copy(bridge).applyEuler(specs.rotation).negate().add(bridge).add(v.set(0, tip(1) - 2.43, tip(2) - 0.27));
    else specs.position.set(0, 0, 0);
  };

  return {
    group, sides, pixel, apply, curl, joints, outline, dressed,
    /* 0 open → 1 shut, and where he looks */
    eyes: (lids, x, y) => {
      shut.value = lids;
      lashes.visible = lids < 0.75;
      closed.visible = !lashes.visible;
      lashes.position.set(0, -0.95 * data.eye.r * lids, 0.5 * data.eye.r * Math.sin(Math.min(1, lids) * Math.PI) * 0.5);
      eyes.forEach((eye) => {
        eye.rotation.set(y, x, 0, "YXZ");
        eye.scale.setScalar(1 - 0.1 * smoothstep(lids, 0.5, 1)); // clear of the lids once they cover it
      });
    },
  };
}

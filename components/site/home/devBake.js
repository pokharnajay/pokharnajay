import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/* Merges the still meshes under `group` into one mesh per material. Anything
   marked userData.live (with all it holds) keeps moving on its own. `all`
   rewrites lone meshes too, so every vertex is in the group's own space. */
export function bake(group, all = false) {
  group.updateMatrixWorld(true);
  const inverse = group.matrixWorld.clone().invert();
  const batches = new Map(), matrix = new THREE.Matrix4();
  const visit = (o) => {
    if (o !== group && (o.userData.live || !o.visible)) return;
    const m = o.material;
    if (o.isMesh && !o.children.length && !o.isInstancedMesh && !m.isShaderMaterial && !m.vertexColors && m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile) {
      const key = `${m.uuid}|${o.castShadow}|${o.receiveShadow}`;
      if (!batches.has(key)) batches.set(key, []);
      batches.get(key).push(o);
    }
    o.children.forEach(visit);
  };
  visit(group);

  for (const meshes of batches.values()) {
    if (meshes.length < 2 && !all) continue;
    const parts = meshes.map((o) => {
      const source = o.geometry, geo = new THREE.BufferGeometry();
      const count = source.attributes.position.count;
      geo.setAttribute("position", source.attributes.position.clone());
      geo.setAttribute("normal", source.attributes.normal.clone());
      geo.setAttribute("uv", source.attributes.uv?.clone() ?? new THREE.BufferAttribute(new Float32Array(count * 2), 2));
      const index = source.index ? Array.from(source.index.array) : Array.from({ length: count }, (_, i) => i);
      matrix.multiplyMatrices(inverse, o.matrixWorld);
      if (matrix.determinant() < 0) for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]];
      geo.setIndex(index);
      return geo.applyMatrix4(matrix);
    });
    const merged = new THREE.Mesh(mergeGeometries(parts), meshes[0].material);
    merged.castShadow = meshes[0].castShadow;
    merged.receiveShadow = meshes[0].receiveShadow;
    merged.renderOrder = meshes[0].renderOrder;
    parts.forEach((g) => g.dispose());
    meshes.forEach((o) => o.parent.remove(o));
    group.add(merged);
  }
  return group;
}

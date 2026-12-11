import { methods, registerLook } from '../index.mjs';

const overlays = new Set(['surface', 'meter', 'hint']);
const renderedScenes = new WeakMap();

export const sceneForLook = (look) => renderedScenes.get(look);

export function createThreeLook(pack, { THREE, scene, content } = {}) {
  const objects = new Map();
  const geometries = new Map();
  const materials = new Map();
  let matrix;
  const api = {
    geometry(key, create) {
      if (!geometries.has(key)) geometries.set(key, create());
      return geometries.get(key);
    },
    material(key, create) {
      if (!materials.has(key)) materials.set(key, create());
      return materials.get(key);
    },
    remove(id) {
      objects.get(id)?.removeFromParent();
      objects.delete(id);
    },
    dispose() {
      for (const id of objects.keys()) api.remove(id);
      for (const geometry of geometries.values()) geometry.dispose();
      for (const material of materials.values()) material.dispose();
    },
  };

  for (const method of methods) {
    api[method] = (descriptor) => {
      const { role, element, contentRole, id, parent = scene, at, size, rotation, visible } = descriptor;
      const { roles, fallback } = pack[method];
      const entry = Object.hasOwn(roles, role) ? roles[role] : undefined;
      if (contentRole !== undefined && !content) throw new Error(`Missing content binding for role "${contentRole}"`);
      const binding = contentRole === undefined ? content?.get(role) : content.require(contentRole);
      if (element && overlays.has(method)) {
        Object.assign(element.dataset, { look: method, lookRole: role, lookVariant: descriptor.variant ?? '', lookState: descriptor.state ?? '' });
        element.toggleAttribute('data-look-fallback', !entry);
        return element;
      }
      const recipe = (entry?.paint ?? fallback)(api, THREE, binding ? { ...descriptor, content: binding } : descriptor);
      if (descriptor.recipe) return recipe;
      if (id === undefined || !recipe.geometry || !recipe.material) throw new Error(`Three look ${method}/${role} needs a stable id, geometry and material`);
      let object = objects.get(id);
      if (!object) {
        object = descriptor.capacity === undefined
          ? new THREE.Mesh(recipe.geometry, recipe.material)
          : new THREE.InstancedMesh(recipe.geometry, recipe.material, descriptor.capacity);
        if (descriptor.capacity !== undefined) {
          object.count = 0;
          object.frustumCulled = false;
          object.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        }
        objects.set(id, object);
        object.userData.lookId = id;
      } else {
        object.geometry = recipe.geometry;
        object.material = recipe.material;
      }
      if (parent && object.parent !== parent) parent.add(object);
      if (at) object.position.set(...at);
      if (size) object.scale.set(...size);
      if (rotation) object.rotation.set(...rotation);
      if (visible !== undefined) object.visible = visible;
      if (descriptor.instances) {
        matrix ??= new THREE.Object3D();
        object.count = Math.min(object.instanceMatrix.count, descriptor.instances.length);
        for (let i = 0; i < object.count; i++) {
          const part = descriptor.instances[i];
          matrix.position.set(...part.at);
          matrix.scale.set(...part.size);
          matrix.rotation.set(...(part.rotation ?? [0, 0, 0]));
          matrix.updateMatrix();
          object.setMatrixAt(i, matrix.matrix);
          if (part.color !== undefined) object.setColorAt(i, part.color);
        }
        object.instanceMatrix.needsUpdate = true;
        if (object.instanceColor) object.instanceColor.needsUpdate = true;
      }
      return object;
    };
  }
  registerLook(api, pack);
  if (scene) renderedScenes.set(api, scene);
  return api;
}

export function createThreeOverlay(pack, root) {
  const look = createThreeLook(pack);
  root.dataset.lookPack = pack.id;
  const apply = (method, role, nodes) => {
    for (const element of root.querySelectorAll(nodes)) look[method]({ element, role });
  };
  apply('surface', 'mast', '#mast h1');
  apply('surface', 'plate', 'main .ga-menu, #dispatch, #track');
  apply('meter', 'instrument', '[data-ga-meter]');
  apply('hint', 'control', 'button');
  apply('hint', 'cue', '[data-ga-feedback]');
  return look;
}

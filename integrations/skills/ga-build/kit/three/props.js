// Resolve from the module so nested pages and offline packages use the same assets.
export async function loadProp(entry) {
  if (entry.kind !== 'model' || !entry.path?.endsWith('.glb')) throw new TypeError('Expected a GLB manifest entry.');
  const { GLTFLoader } = await import('../vendor/three/addons/loaders/GLTFLoader.js');
  const loader = new GLTFLoader();
  if (entry.codec === 'meshopt') {
    const { MeshoptDecoder } = await import('../vendor/meshopt_decoder.js');
    await MeshoptDecoder.ready;
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  const root = new URL('../assets/', import.meta.url);
  const url = new URL(entry.path, root);
  if (!url.href.startsWith(root.href)) throw new Error('Expected an asset within game/assets');
  return loader.loadAsync(url.href);
}

# Offline Three.js surfaces

Copy `textures.js` into the game and use the game's own Three.js import. Provide UVs and light
the scene. For brushed metal, include an environment map or broad reflected light source.

```js
import { threeSurface } from './textures.js';

const oak = threeSurface(THREE, 'wood', {
  seed: 3, size: 128, repeat: [4, 2], palette: { base: '#b37b55' },
});
floor.material = oak;
```

Choose wood, stone, brick, plaster, fabric, metal, grass, water or paper. A single procedural pass
makes the sRGB colour and a separate relief field. The relief sets linear roughness and tangent
normals, so changing the palette preserves the geometry of grooves. Water is an opaque stylized
surface. Metallic response is enabled for metal only.

Build once at load time and share the material across matching meshes. The default 128×128 tile
uses three RGBA maps (192 KiB before mipmaps). Use 64 for distant surfaces and 256 for close-ups
of fine fabric. The material accepts 8–1024 pixels per side. On teardown, dispose of the map,
normalMap and roughnessMap and then the material after their last use. For unlit scenes use
`threeTexture` alone.

import {clouds} from './source.js';
function release(root){const geometries=new Set(),materials=new Set(),textures=new Set();root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});root.removeFromParent();for(const x of textures)x.dispose();for(const x of geometries)x.dispose();for(const x of materials)x.dispose();root.clear();}
export function create(ctx){const root=new ctx.THREE.Group();root.name='Reusable brushwalk clouds';ctx.scene?.add(root);root.fog=ctx.scene?.fog;const update=clouds(ctx.THREE,root);return {root,update,dispose(){release(root)}};
}

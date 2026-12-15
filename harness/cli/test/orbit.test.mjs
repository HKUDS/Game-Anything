import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from '../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import { earthAtlas } from '../../tools/art-kits/cinematic/orbit.js';

test('offline orbital atlas has stable coastlines and independent weather channels', () => {
  const atlas = earthAtlas(THREE);
  const repeat = earthAtlas(THREE);
  const { data, width, height } = atlas.image;
  assert.deepEqual(data, repeat.image.data);
  assert.equal(atlas.wrapS, THREE.RepeatWrapping);
  assert.equal(atlas.wrapT, THREE.RepeatWrapping);
  assert.equal(atlas.minFilter, THREE.LinearFilter);
  assert.equal(width, height * 2);
  const land = (longitude,latitude) => {
    const x = Math.floor((longitude/360+0.5)*width);
    const y = Math.floor((latitude/180+0.5)*height);
    return data[4*(y*width+x)];
  };
  for (const [x,y] of [[14,21],[36,-4],[133,-24],[80,20],[-63,-7],[-110,45]]) {
    assert.equal(land(x,y),255);
  }
  for (const [x,y] of [[-28,23],[72,-15],[-132,-24],[160,20]]) assert.equal(land(x,y),0);
  for (const channel of [1,2,3]) {
    const histogram = new Set();
    for(let i=channel; i<4096*4; i+=4) histogram.add(data[i]);
    assert.equal(histogram.size,256);
  }
  atlas.dispose();
  repeat.dispose();
});

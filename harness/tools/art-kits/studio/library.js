import {items as cast} from './cast.js';
import {items as fx} from './fx.js';
import {items as world} from './world.js';
import {items as sound} from './sound.js';
import {items as ui} from './ui.js';
import {items as materials} from './materials.js';
import {items as camera} from './camera.js';

import {items as landscapes} from './landscapes.js';
export const groups={
  landscapes:'三维风景',
  people:'人物',motion:'动作',creatures:'生物',props:'物品',buildings:'建筑',vehicles:'载具',
  nature:'自然特效',effects:'动态特效',feedback:'交互反馈',materials:'材质',ui:'界面',camera:'镜头',audio:'音频'
};
export const sources={cast,world,fx,materials,ui,camera,sound,landscapes};
export const items=Object.values(sources).flat();

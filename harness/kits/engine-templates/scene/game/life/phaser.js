import { actorFrame, depthBasis } from './stage.js';

export function phaserStage(camera, project, mode = 'isometric', pixelRatio = 1) {
  const screen = (x, y) => {
    const point = camera.matrixCombined.transformPoint(x, y);
    return { x: point.x / pixelRatio, y: point.y / pixelRatio };
  };
  const ground = (x, y, z) => {
    const p = project(x, y, z);
    return screen(p.x, p.y);
  };
  return {
    ground,
    actor(actor, sprite, headHeight) {
      const head = screen(sprite.x, sprite.y - headHeight);
      const foot = screen(sprite.x, sprite.y);
      const onScreen = head.x > 0 && head.x < camera.width / pixelRatio &&
        head.y < camera.height / pixelRatio && foot.y > 0;
      return actorFrame(actor, head, foot.y - head.y, { visible: onScreen && sprite.visible && sprite.alpha > 0 });
    },
    depth(at) { return depthBasis(mode, ground, [...at, 0]); },
  };
}

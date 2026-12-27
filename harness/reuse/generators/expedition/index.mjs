import { camera } from './camera.mjs';
import { landscape } from './world.mjs';
import { instrument } from './audio.mjs';
import { scout } from './actor.mjs';
import { dispatch } from './queue.mjs';

export function create(ctx, options = {}) {
  const draw = landscape(ctx.scene, options);
  const actor = scout(options);
  const sound = ctx.audioContext && instrument(ctx.audioContext, options);
  const model = dispatch(options.theme ?? 'rescue');
  let elapsed = 0, paused = false, shot = null, disposed = false;
  function update(time, delta) {
    if (paused || disposed) return;
    elapsed += delta;
    const view = shot ? camera(shot, elapsed, { strength: options.strength ?? .4 }) : { x:0, y:0, zoom:1 };
    const c = ctx.scene;
    c.save();
    try {
      c.translate(480-view.x,270-view.y);
      c.scale(view.zoom,view.zoom);
      c.translate(-480,-270);
      draw();
      if (options.actor !== false) {
        c.translate(110,165);
        c.scale(.66,.66);
        actor.update(elapsed);
        actor.draw(c);
      }
    } finally { c.restore(); }
  }
  return {
    update, sound, goal: model.goal,
    allocate(seconds) {
      if (disposed) throw Error('Disposed scene');
      const result = model.step(seconds);
      const event = result.success ? 'cleared' : 'waiting';
      actor.react(event);
      shot = result.success ? 'dolly' : 'shake';
      elapsed = 0;
      sound?.play(event);
      return result;
    },
    pause(value = true) { paused = value; if (paused) sound?.stop(); },
    replay() { elapsed = 0; paused = false; },
    dispose() { disposed = true; sound?.dispose(); },
  };
}

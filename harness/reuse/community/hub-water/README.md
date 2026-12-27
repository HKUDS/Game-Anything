# 动态水面 · 涟漪与倒影 / Rippling water & planar reflections

Reflect a scene on a horizontal surface with animated waves and raindrop ripples at adjustable resolution.


`createWater({THREE, ripple:1, speed:1}) → {object, update(seconds,renderer,scene,camera), dispose()}`

Call update before drawing. Costs one extra scene pass. Horizontal plane, perspective camera above water, no underwater clipping.

MIT · Game-Anything · https://agx.cool/#/gamehub/assets/182ddb919c027b25

Use the returned example path for the local preview. The shared renderer, if needed, is installed alongside the part.

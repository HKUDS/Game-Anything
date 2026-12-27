# Shake the camera on impact and decay the kick

Shake the camera on impact and decay the kick

```js
import { cameraKick } from './behavior.mjs';
for (const args of [[42, 0.016, 0], [42, 0.016, 0.8]]) console.log(cameraKick(...args));
```

Advance seed each frame, feed back remaining shake and add offsets to the base camera.

Serve this folder over local HTTP. Open demo.html and switch inputs.

Game-Anything Team · MIT · https://github.com/HKUDS/Game-Anything/tree/fa5a35315061762c60baa1bb9da56aff36297f93/games/traffic

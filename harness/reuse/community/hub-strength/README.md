# Calculate thermal updraft strength and dusk fade

Calculate thermal updraft strength and dusk fade

```js
import { strength } from './behavior.mjs';
for (const args of [[{"tDusk": 500}, {"tb": 0, "L": 100, "W": 4}, 10], [{"tDusk": 500}, {"tb": 0, "L": 100, "W": 4}, 50]]) console.log(strength(...args));
```

Use seconds and positive lifetime before dusk.

Serve this folder over local HTTP. Open demo.html and switch inputs.

Game-Anything Team · MIT · https://github.com/HKUDS/Game-Anything/tree/fa5a35315061762c60baa1bb9da56aff36297f93/games/glider

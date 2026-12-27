# Sample ridge terrain elevation and flat runways

Sample ridge terrain elevation and flat runways

```js
import { ground } from './behavior.mjs';
for (const args of [[{"base": 100, "a1": 50, "p1": 0, "a2": 10, "p2": 0, "a3": 20, "p3": 0, "ridgeH": 250, "ridgeX": 3000, "goal": 10000, "field": 25}, 0], [{"base": 100, "a1": 50, "p1": 0, "a2": 10, "p2": 0, "a3": 20, "p3": 0, "ridgeH": 250, "ridgeX": 3000, "goal": 10000, "field": 25}, 3000]]) console.log(ground(...args));
```

One-dimensional height profile in metres. Supply your own mesh.

Serve this folder over local HTTP. Open demo.html and switch inputs.

Game-Anything Team · MIT · https://github.com/HKUDS/Game-Anything/tree/fa5a35315061762c60baa1bb9da56aff36297f93/games/glider

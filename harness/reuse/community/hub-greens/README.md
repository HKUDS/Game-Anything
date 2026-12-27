# Split green light time between main road and cross traffic

Split green light time between main road and cross traffic

```js
import { greens } from './behavior.mjs';
for (const args of [[{"cycle": 60, "junctions": [{"share": 50}]}, 0], [{"cycle": 60, "junctions": [{"share": 70}]}, 0]]) console.log(greens(...args));
```

Two phases. Cycle above eight seconds. Share in percent.

Serve this folder over local HTTP. Open demo.html and switch inputs.

Game-Anything Team · MIT · https://github.com/HKUDS/Game-Anything/tree/fa5a35315061762c60baa1bb9da56aff36297f93/games/traffic

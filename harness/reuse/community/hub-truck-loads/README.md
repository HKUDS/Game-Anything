# Distribute moving truck axle loads across a bridge

Distribute moving truck axle loads across a bridge

```js
import { truckLoads } from './behavior.mjs';
for (const args of [[[{"deck": true}, {"deck": true}, {"deck": true}], 2, {"axles": [0.4, 0.6], "spacing": 2, "weight": 20}, 2], [[{"deck": true}, {"deck": true}, {"deck": true}], 2, {"axles": [0.4, 0.6], "spacing": 2, "weight": 20}, 6]]) console.log(truckLoads(...args));
```

Four-unit spans and deck dead load 4. Host moves vehicle.

Serve this folder over local HTTP. Open demo.html and switch inputs.

Game-Anything Team · MIT · https://github.com/HKUDS/Game-Anything/tree/fa5a35315061762c60baa1bb9da56aff36297f93/games/bridge

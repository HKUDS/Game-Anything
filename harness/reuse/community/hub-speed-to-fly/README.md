# Choose glider airspeed for headwind and lift

Choose glider airspeed for headwind and lift

```js
import { speedToFly } from './behavior.mjs';
for (const args of [[{"wind": 0}, 0], [{"wind": -20}, 0]]) console.log(speedToFly(...args));
```

Wind and lift in m/s. Returns discrete km/h for a fixed polar.

Serve this folder over local HTTP. Open demo.html and switch inputs.

Game-Anything Team · MIT · https://github.com/HKUDS/Game-Anything/tree/fa5a35315061762c60baa1bb9da56aff36297f93/games/glider

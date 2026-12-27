# Follow cars, brake at red lights and accelerate on green

Follow cars, brake at red lights and accelerate on green

```js
import { driveLane } from './behavior.mjs';
for (const args of [[[{"u": 8, "v": 7, "len": 2}, {"u": 4, "v": 6, "len": 2}], [10], 0.05, "red"], [[{"u": 8, "v": 7, "len": 2}, {"u": 4, "v": 6, "len": 2}], [10], 0.05, "green"]]) console.log(driveLane(...args));
```

Front first, ascending stops with one light. Steps up to 0.05 s. No steering.

Serve this folder over local HTTP. Open demo.html and switch inputs.

Game-Anything Team · MIT · https://github.com/HKUDS/Game-Anything/tree/fa5a35315061762c60baa1bb9da56aff36297f93/games/traffic

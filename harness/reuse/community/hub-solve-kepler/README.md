# Solve eccentric anomaly for elliptical orbit motion

Solve eccentric anomaly for elliptical orbit motion

```js
import { solveKepler } from './behavior.mjs';
for (const args of [[1, 0.2], [1, 0.6]]) console.log(solveKepler(...args));
```

Radians, elliptical orbits, 12 iterations. Check residual near eccentricity one.

Serve this folder over local HTTP. Open demo.html and switch inputs.

Game-Anything Team · MIT · https://github.com/HKUDS/Game-Anything/tree/fa5a35315061762c60baa1bb9da56aff36297f93/games/orbit

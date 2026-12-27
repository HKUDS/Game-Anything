# Test character or pointer collision with rectangular zones

Test character or pointer collision with rectangular zones

```js
import { contains } from './behavior.mjs';
for (const args of [[[[0, 0, 4, 4]], 2, 1], [[[0, 0, 4, 4]], 6, 1]]) console.log(contains(...args));
```

Inclusive point test on [left,bottom,right,top] boxes. No swept motion.

Serve this folder over local HTTP. Open demo.html and switch inputs.

TAN-Yiyang · MIT · https://github.com/HKUDS/Game-Anything/tree/fa5a35315061762c60baa1bb9da56aff36297f93/games/wreck-it

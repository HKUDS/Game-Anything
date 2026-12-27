# Calculate a looping attack beat after approach

Calculate a looping attack beat after approach

```js
import { swingBeat } from './behavior.mjs';
for (const args of [[{"tick": 12, "approach": 10, "tempo": {"rapid": false, "cycle": 8}}], [{"tick": 17, "approach": 10, "tempo": {"rapid": false, "cycle": 8}}]]) console.log(swingBeat(...args));
```

Positive cycle in ticks. Can be negative before approach ends.

Serve this folder over local HTTP. Open demo.html and switch inputs.

TAN-Yiyang · MIT · https://github.com/HKUDS/Game-Anything/tree/fa5a35315061762c60baa1bb9da56aff36297f93/games/wreck-it

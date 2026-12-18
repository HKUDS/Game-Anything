import assert from 'node:assert/strict';
import { test } from 'node:test';
import { actOf, focusDistrict, routeLabel, townLayout } from '../game/camera.mjs';

for (const layout of [{ w: 1280, h: 800, phone: false }, { w: 390, h: 844, phone: true }]) {
  test(`district pan keeps the subject and signs in view at ${layout.w}px`, () => {
    const start = townLayout(layout, 0);
    const end = townLayout(layout, 7);
    const midway = townLayout(layout, 0, 7, .5);
    assert.deepEqual(townLayout(layout, 0, 7, 0).lots[0].center, start.lots[0].center);
    assert.deepEqual(townLayout(layout, 0, 7, 1).lots[7].center, end.lots[7].center);
    assert.notDeepEqual(midway.lots[7].center, end.lots[7].center);
    assert.ok(end.size > start.size);
    for (let i = 0; i < 10; i++) {
      const frame = townLayout(layout, i);
      const [x, y] = frame.lots[i].center;
      assert.ok(x > layout.w * .19 && x < layout.w * .81);
      assert.ok(y > layout.h * .30 && y < layout.h * .67);
      for (const side of ['low', 'ridge']) {
        const label = routeLabel(frame[side], layout.w, layout.h, layout.phone, side);
        assert.ok(label.x - label.w / 2 > 0 && label.x + label.w / 2 < layout.w);
      }
    }
  });
}

test('result frame selects the district that missed service and keeps the final act', () => {
  const districts = Array.from({ length: 10 }, () => ({ permits: [1, 1, 1] }));
  const lots = districts.map((_, i) => [{ served: 2 }, { served: i === 3 ? 0 : 2 }, { served: 0 }]);
  const S = { round: 10, lots, lastFailure: 'districtShort' };
  assert.equal(focusDistrict(S, 'lost', districts), 3);
  assert.equal(focusDistrict(S, 'won', districts), 9);
  assert.deepEqual([2, 3, 6, 7].map(actOf), [0, 1, 1, 2]);
});

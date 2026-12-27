// Shared physical keyboard input for local game playback.
export function validChord(keys) {
  return Array.isArray(keys)&&keys.length>=1&&keys.length<=6&&new Set(keys).size===keys.length&&
    keys.every(key=>typeof key==='string'&&key.length>=1&&key.length<=40&&!/[\x00-\x1f\x7f]/.test(key));
}

export async function playChord(page,keys,hold) {
  const pressed=[];
  try {
    for(const key of keys) {
      await page.keyboard.down(key);
      pressed.push(key);
    }
    if(hold)await page.waitForTimeout(hold);
  } finally {
    for(const key of pressed.reverse())await page.keyboard.up(key).catch(()=>{});
  }
}

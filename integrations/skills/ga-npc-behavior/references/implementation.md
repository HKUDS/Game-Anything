# Perception, hysteresis and blocked plans

A rival can be both predictable and responsive if it reacts to information that the player can see it receive. Freeze two histories before the rival loses sight of the player. Move the hidden player in opposite directions. With identical memories and randomness, the rival should make the same initial search decision unless another sense provides evidence.

```js
function pursuit(memory, sight, now) {
  if (sight) return {goal:'follow', last:[...sight], seen:now};
  if (memory.last && now - memory.seen < 2.5)
    return {...memory, goal:'search'};
  return {goal:'patrol'};
}
```

The caller supplies simulation seconds and a position only when visible. Copy coordinates. Keeping a reference to a moving position leaks future motion. A searching actor might look toward a doorway before moving, giving the player time to exploit uncertainty.

For competing tasks, let a worker keep a valid current task until another exceeds its utility by a margin. Immediately release impossible tasks. Simulate two equal claims on one station, close the preferred route, then reopen it. Check that both workers eventually act, the claim clears exactly once, and a waiting worker has a readable reason to wait.

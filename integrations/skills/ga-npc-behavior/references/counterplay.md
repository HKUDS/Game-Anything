# Give the opponent a commitment

Build one opponent whose intention a player can learn. Decide what it senses, when it commits, how to interrupt it and what opportunity follows a miss.

## A charging rival

| State | What the player can read | Exit and memory |
| --- | --- | --- |
| Observe | Head turns toward visible movement | When the path is clear, store a target point |
| Wind up | Feet brace and a lane appears | Freeze the lane when it appears. A stun clears it |
| Charge | Body follows the lane | Stop on the first wall or target, apply contact once |
| Recover | Guard drops | Release the attack slot and reacquire after recovery |

Start with the player's actual escape time. If it takes 90 pixels to clear the lane at 300 px/s, movement alone costs 0.30 s. A 0.25 s warning cannot work from rest without another escape. Add time for recognition and acceleration, then test at the narrowest legal approach. Move just before and just after the cue. If the telegraph follows the second move, inspect target updates during windup.

Run straight into a wall, stun at commitment and lure two rivals into the same corridor. A blocked charge should leave an opening. A cancelled attack must release its slot. If simultaneous attacks cover every legal escape, stagger commitments before reducing damage.

## When a state machine is too predictable

Vary the decision before commitment. A guard can investigate noise or protect a door. Score both from perceived events, then require a meaningful advantage to abandon the current plan. Replay two nearly equal noises and check for turning in place. Move the hidden player while preserving the noises. A guard that follows the unseen route is reading information it should lack. Keep its last heard location until it searches or the memory expires.

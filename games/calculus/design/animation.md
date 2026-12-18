# Animation plan — Pencil Line Express

## Feedback for the first playable

| Scene | Target | Visible before | Visible after | Reduced equivalent |
| --- | --- | --- | --- | --- |
| decision | Pencil node at the end of the speed line, and the train on the track | Pencil tip resting on the last node, ghost column of reachable nodes, train standing at its position | A new pencil segment is drawn, the trapezoid under it fills with blue ink from left to right while the train rolls forward by exactly that many metres and the tea glass tilts with the slope | Segment, full ink trapezoid, train at the new position and tilted glass appear at once |
| mistake | The same node when the line is still too high near the platform | Speed line high, remaining track shorter than the braking triangle, platform end ahead | The next segment is clamped at the service-brake slope, the ink keeps filling, the train runs past the platform end into the buffer stop, which bursts into pencil scribble; a ticket is torn from the ticket book | Train shown against the buffer with a static scribble mark and the torn ticket |
| ending | Platform chalk mark and the ticket book | Train crawling toward the chalk mark with the last sliver of ink to fill; tickets left in the book | Win: the line touches zero, the cab halts on the mark, the platform cat peeks out and a GOLD/SILVER/BRONZE stamp lands; after the last leg the route card is stamped. Loss: the last ticket tears, the clock or buffer cause is circled in red and the run card shows the cause | Final train position, stamp or torn ticket and circled cause shown without motion |

## States and timing

| Event | Duration (normal) | Notes |
| --- | --- | --- |
| commit segment | 700 ms ink fill + train roll | rules commit synchronously; view tweens from previous state |
| stop on mark | 900 ms stamp drop + bell | stamp scale 1.4→1.0 |
| overrun | 600 ms scribble burst + thud | buffer stop shakes 4 px |
| violation (speed, signal, late) | 500 ms red circle drawn around cause | ticket tear 400 ms |
| idle | continuous | pencil tip bobs 2 px, platform cat blinks, lantern sways |

Sound IDs follow the same contact times: `scratch` (commit), `bell` (gold stop), `thud` (overrun), `tear` (ticket), `tick` (late warning), `splash` (tea spill).

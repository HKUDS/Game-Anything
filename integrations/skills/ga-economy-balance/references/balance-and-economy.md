# Balance and economy

Balance is what a systems designer owns: the numbers and flows that decide whether the
interesting choices really are choices. **Account for how the long-run returns depend on
the domain rules and quantify the cost of shortcuts.**

## 1. Internal economy: sources, sinks, converters

Do this for every game with a resource:

1. List every resource the player can see (money, cash, confidence, time, health, actions per
   turn, cards).
2. For each one, list its sources, sinks and converters, with the rate per turn or day at the
   start, middle and end of the game.
3. Mark the feedback loops:
   - **positive** (more → more): compounding, snowballing. It creates excitement and decides
     games early. Brake it (caps, rising costs, diminishing returns) or the lame-duck phase
     appears.
   - **negative** (more → less): catch-up and stability. Too much, and good play stops
     mattering (rubber-banding).
4. Tie each knowledge rule to a flow. The misconception should be a policy that *looks* like a
   source but is a drain over time (high deposit rates bring cash in but drain capital every
   night), or a source that *looks* safe but has a delayed drain (risky loans).
5. Check the steady state: with informed play, does each resource stay in a range where
   decisions still matter? A resource that only grows stops being a constraint by mid-game and
   the game goes slack. A resource that only shrinks makes the end feel like a death march.

Hunicke and Chapman's Hamlet (2004) frames difficulty itself as supply and demand of inventory
(health, ammunition). Tuning supply against demand is the economy designer's main difficulty
lever, and it is visible to the player as abundance or scarcity.

## 2. Cost curves

In transitive systems, where some options are simply stronger, balance comes from cost: stronger
options cost more. Schreiber and Romero’s *Game Balance* (CRC Press, 2021, chapter
“Transitive Mechanics and Cost Curves”) describes the method. Express every option’s benefits and
costs in one currency, fit the curve that maps benefit to cost, and look for options above it
(undercosted, overpowered) or below it (overcosted, dead). The curve's shape sets the pacing. A
rising curve rewards saving for later, and a flat or falling one rewards acting early. An option
that offers a choice of benefit X or Y should cost more than X alone or Y alone.

When comparing policies:

- Put the rule-relevant options on the curve with their **true long-run value**, including
  expected losses (EL = PD × LGD in the bank example). The misconception option should sit
  *above* the naive curve, so it looks cheap, and *below* the true curve, so it really costs.
  Trace the gap to the state transition that creates it.
- Every non-misconception option should be on or near the true curve. An option far below it
  is dead content. An option far above it is a dominant strategy.
- For intransitive sets (rock-paper-scissors counters, unit types), check the payoff matrix:
  every option must be the best reply to something the game actually presents.

## 3. Dominant strategies and restricted play

A *dominant strategy* wins regardless of circumstances, so it removes decisions. In a learning
game the worst case is a dominant strategy that ignores the rule, such as always declining
every loan, always holding maximum cash, or spamming one action.

- If the mono policy for some action type wins often, the action is undercosted or its
  counter-pressure never comes. Add the situation where spamming it fails (the run that
  punishes zero reserves, the customer who needs a loan), rather than nerfing the number.
- If *never use T* barely hurts, either cut *T* or give it a situation where it is the best
  reply.
- If greedy depth-1 play wins nearly as often as informed play, the rule has no delayed
  consequence. Revisit the knowledge → mechanic table.

## 4. Randomness: input, not output

Input randomness gives the player information before a decision, such as a new map, face-up
market or customer queue. Output randomness changes the result after the player commits, such
as a roll to hit. The less time the player has to respond to a random event, the harder it is to
connect the outcome to their decision.

Make it possible to attribute an outcome to the decision and to the risk implied by it. Treat
a single random outcome as one draw from a visible range.

## A purchase with no possible return

A supplier charges 18 tokens for a faster workstation. It saves one turn per delivery. A saved turn can earn at most 4 tokens, and only when another order is waiting. With four orders left the upper bound is 16, so a score-only purchase is dominated. With six orders the upper bound is 24. Now check the queue, storage and closing time before assuming a benefit.

Compare skipping, buying early and buying just before congestion on the same arrivals. Record idle time, lost orders and leftover stock alongside money. If the upgrade never helps, lower its price only after checking whether the bottleneck is actually storage. If it always helps, make the competing use of cash visible before purchase. A player may still prefer a quieter station over maximum profit.

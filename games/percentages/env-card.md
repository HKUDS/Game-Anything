# Env card — Percentages, Decimals and Discounts

## What the environment is

A shop counter. The learner is shown one arithmetic question about a
percentage and must type the numeric answer. Nothing else is on screen: no
world to explore, no avatar, no timer. The learning IS the interaction.

## The three question kinds

| kind | difficulty | what it asks | what it teaches |
|---|---|---|---|
| `of` | 1 | "25% of £80 is how much?" | percent-as-decimal; percent-of-base |
| `discount` | 2 | "A jacket costs £60. It is 20% off. What do you pay?" | the discount base is the ORIGINAL price (K4) |
| `chain` | 3 | "25% off, then 10% tax, on £100. Total?" | the second rate applies to the price as it stands after the first (K3/K5) |

## The skill ids

| id | meaning | how it is tested |
|---|---|---|
| K1 | a percent IS a decimal (20% = 0.2) | every round |
| K2 | percent-of-base | every round |
| K3 | chaining: the second base is the reduced price | `chain` rounds |
| K4 | a discount's base is the original price | `discount` rounds |
| K5 | tax applies to the price as it stands | `chain` rounds |

## Rules the learner must internalise

1. **Name the base before you compute.** "What is this percentage a percentage
   OF?" is the whole game.
2. **The order of a discount and a tax is stated, and it matters.** 25% off
   then 10% tax on £100 is £82.50, because the tax is 10% of £75. If the tax
   were on £100 it would be £85 — and that is the mistake the chain round is
   built to catch.
3. **Rounding to the cent is not a wrong method.** A half-cent difference is
   accepted; two cents is not.

## What the environment does NOT do

- No score multiplier for speed, no timer pressure, no leaderboard. The
  pressure is the 60% pass rate, which is enough to stop a guesser.
- No random art, no particles. The screen is a ledger and a counter.

## Determinism

The rules are pure: no `Math.random`, no clock, no DOM. A given seed produces a
given question, so a run can be replayed exactly. `?seed=N` replays a campaign.

## For agents

The action space is `answer` (with a numeric `params.value`) and `next` /
`finish` / `pass`. An agent should read the prompt from `env.observe()`,
compute the answer itself, and submit it as a number — there is no partial
credit for a plausible-looking wrong answer, so the base must be reasoned
about rather than guessed.

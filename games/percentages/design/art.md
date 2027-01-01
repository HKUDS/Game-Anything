# Percentages art bible

## Identity

A 1950s shop-counter price board, pulled as a screen print. Flat shapes in a
small set of inks on warm cream paper, ink rules instead of drop shadows, a
little misregistration, paper grain over the whole card. Never photoreal,
never 3D, never neon, never a cold pure black.

The screen is a LEDGER, not a world: one big question on a cream card, an
answer field, and a teal band that appears only when you get it wrong and
shows the working. There is no character and no scenery — the arithmetic is
the picture.

**Type:** Barlow Condensed Bold for the nameplate, contract, meters and buttons,
set in capitals with wide tracking like price-board type; Chinese falls back to
the system CJK sans. Sizes, spacing and tracking are tokens in
`design/palette.json`.

**Motion:** the answer field takes focus with a one-beat ink underline; a
correct answer flips the feedback line to deep teal; a wrong answer slides the
teal worked-example band in. Reduced motion lands every change in one frame.

**UI:** a cream nameplate with an ink rule under it, a hot-orange question
card, cream meter chips with ink shadows, square print buttons. All text sits
on opaque cream, teal or ink.

## Palette

Five inks, from `design/palette.json`:

| ink | hex | used for |
|---|---|---|
| `ink` | `#1E3346` | type, rules, borders |
| `paper` | `#F2E3C2` | page ground |
| `paper-hi` | `#FFF4DA` | the question card |
| `hot` | `#E0592A` | the Submit button, the round counter, emphasis |
| `warm` | `#EDB23C` | the streak meter fill |
| `cool` | `#2F8C86` | the worked-example band, the correct-answer line |
| `deep-red` | `#A8341A` | the wrong-answer line |

## Surfaces

- **The question card** is the only large surface. It is `paper-hi` with a
  2px ink border and a 16px radius — a price card.
- **The answer field** is a sunken well: `paper` ground, ink border, a
  `type-lead` numeral. It is the only thing that looks editable, so the eye
  goes to it.
- **The worked-example band** is `meet` (a pale teal) with no border, set
  below the feedback line. It appears ONLY after a wrong answer — the band
  appearing is the lesson, so it must not be there when you are right.
- **Meters** are ledger chips: a label, a bordered bar, a number. The bar is
  `cool` for score and `warm` for streak.

## Do not

- Do not put the answer in a colour that also marks a wrong answer.
- Do not animate the numbers. A price board does not count up.
- Do not use the `%` sign in the answer field's label — the learner must not
  think a percentage is wanted.

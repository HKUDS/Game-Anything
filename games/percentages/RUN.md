# Percentages, Decimals and Discounts

Run `npx ga serve .` from the package directory and open the printed URL, or serve
the package with any static server and open `game/index.html`. Add `?lang=en` or
`?lang=zh-CN` to pick the language.

You work the counter at a shop that only deals in percentages. Each question
asks for an amount; you type the number and check it. There are three kinds of
question, and the third is the one that catches people:

1. **A percentage of an amount** — 25% of 80 is 20.
2. **A discount** — a jacket at $60, 20% off, so you pay $48. The discount is a
   percentage of the ORIGINAL price, not of a price you have already reduced.
3. **A discount and a tax, in the order given** — 25% off then 10% tax on $100
   is 82.50, because the tax applies to the price as it stands after the
   discount ($75), not to the original $100. Getting the ORDER right means
   asking "what is this percentage a percentage OF?" every time.

You need 60% correct to clear the shop, so guessing does not pass. A wrong
answer shows the calculation as a worked example, because the arithmetic is
easy and the base is the hard part.

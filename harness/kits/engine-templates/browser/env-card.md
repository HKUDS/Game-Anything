# Harvest budgeting

Read each plot's growth and the water left today. Tend a plot to spend one unit of water.
A crop is harvested when it reaches its third growth stage. Use `wait` to end the day.
The observation includes the day, season length, harvest target, harvest count, growth and
water left. The next day's delivery stays private.

Start the runner with `ga env .`. The training split uses seeds 100000–199999 and the held-out
split uses 400000–499999. Try held-out seed 400001 at difficulties 1, 2 and 3. The headless task
varies season length and target. The browser teaching scenario uses fixed checkpoint quotas.

Compare uniform legal-action sampling with `agents/informed.mjs`, which tends the ripest
available plot first. The terminal verifier checks the harvest target, reports total crops
and awards +1 for a win or −1 for a loss.

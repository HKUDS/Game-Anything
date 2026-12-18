# Concepts — calculus (round 1)

Kickoff: the player changes a quantity only through its rate of change and must make the
accumulated amount hit a target (net change: new value = old value + integral of the rate).
Solo, desktop, about five minutes, graph-paper-and-pencil look, zh-CN and en, sound on.

## Activity first

Who lives with "rate in, amount out"? A train driver stopping at a platform (speed in, distance
out), a dam keeper (flow in, stored water out), a pilot on a descent (sink rate in, height out), a
cyclist pacing a climb. The best verb belongs to the train driver: they only ever set speed, yet
the job is judged in metres — stop on the mark, on time, without spilling anyone's tea.

Friction from the driver's world: the platform stopping mark; overrunning the platform end; a
red signal that clears at a fixed minute; temporary speed restrictions on a stretch of track;
the timetable; passengers standing with hot drinks; braking that must start far earlier than it
feels it should, because braking distance grows with the square of speed.

Banned obvious designs: derivative flashcards; "drag the slider to the right answer"; a
function-plotting quiz; a Riemann-sum calculator; a car-driving game with a normal brake pedal
(the calculus would be invisible).

## Calibration (the obvious design, must fail)

A function such as f(x) = 3x² appears with four answer buttons for f′(x). Pick the right one to
earn a point; a hint button shows the power rule; ten questions make a round.

## Concept A — Pencil Line Express (鉛筆快車)

**Role.** The night driver of a pencil-sketched commuter train on a railway drawn in a maths
notebook. Five stations, one ticket book with three tickets.

**Experience target (Challenge, Sensation).** The moment a player would retell: "I was doing
12 metres a second with 72 metres to go, pulled the line down as steep as the service brake allowed,
and the last sliver of ink filled in exactly as the cab stopped on the chalk mark."

**Hook.** You never touch a brake. The top half of the page is a speed-time chart; you pull the
pencil line for the next four seconds, and the train can only travel as far as the ink you shade
under that line. The tea glass on the dashboard tilts with the slope of your line.

**Dynamics → visible behaviour.** Tension that rises and releases: players lean in as the inked
area creeps toward the mark. Planning ahead because a move now changes options later: a player who
climbs to top speed early is seen pulling the line down hard three turns before the platform and
still sliding past it. Risk against reward: shading more ink now saves timetable seconds but every
extra metre per second at the end costs a much bigger braking triangle.

**Mechanics.**
- The chart advances in four-second columns. Each turn the player drags the next pencil node up or
  down; the motor limits how steeply the line can rise and the service brake how steeply it can fall.
  A steeper fall is an emergency stop: allowed, but the tea glass spills and the leg loses its star.
- Distance covered in a column is the area of the trapezoid under the line (the integral of
  speed); the train advances exactly that far and the area is inked as it moves.
- A leg ends when the line reaches zero speed. Stopping within the chalk tolerance of the mark
  earns gold, silver or bronze; stopping short lets you creep on; passing the platform end is an
  overrun and costs a ticket.
- Each leg may carry a speed restriction on a stretch of track (by position, not by time) and a
  red signal that clears at a printed second. Exceeding the restriction or passing the red signal
  costs a ticket. Arriving after the timetable plus grace misses the connection and costs a ticket.
- Lose all three tickets and the run ends. Finish five legs to win; stars rank the run.

**Choice in a typical turn.** Pull the line up to 16 m/s to gain time on the timetable, which
puts the train past the signal two columns earlier but needs 128 metres of ink just to stop.
Or hold the line at 12 m/s and begin the brake triangle one column later, which arrives later on
the timetable but leaves room to correct. The payoff is the stop: the cab halts on the chalk mark
as the last sliver of ink fills.

**Novice mistake made visible.** Reading distance as top speed × time ignores the sloped parts;
the real distance of a ramp is only half of that rectangle. A driver who brakes when the platform
"looks close" overruns, because the braking triangle from 16 m/s covers four times the area of the
triangle from 8 m/s.

**Place, cast, screenshot.** A spiral-bound notebook at night under a desk lamp. Pencil-hatched
hills, a level-crossing keeper who waves a lantern, a platform cat that ducks when the train comes
in fast, commuters drawn as stick figures who cheer a gold stop. First screenshot: the empty chart
above, the train at the first station below, the chalk mark 520 m away, a red signal at 300 m with
"clears 0:24". Best ten seconds: the train coasting in at 2 m/s while the ink sliver closes, the
cat peeking out, the stop landing on the chalk mark with a pencil-stamped GOLD.

**First minute.** Leg one has only the chalk mark and the timetable clock: drag the first node,
watch the ink push the train, stop. The speed restriction first appears on leg two and the red
signal on leg three; the ticket book is explained the first time a ticket is torn out.

**Watchability.** A watcher sees the area and the remaining distance at once and shouts
"brake now!"; overruns end with the buffer stop sketched in a burst of scribble.

**Replay.** Seeded lines vary the leg lengths, restrictions and signal times; a gold run demands
a different braking plan for each, and the hard tier tightens tolerance and timetable.

## Concept B — Floodgate Ledger (閘門帳本)

**Role.** The night keeper of a small reservoir above a market town, writing the gate log in an
ink ledger while a storm comes down the valley.

**Experience target (Challenge).** The moment a player would retell: "The storm forecast said
the inflow peaks at 03:00, I opened the gate early, the level dipped right down to the fishing
pier and then rose to one hand under the flood line just as the peak passed."

**Hook.** You never see a level gauge you can set. You turn the gate wheel, which fixes the
outflow rate; the water level is the running integral of inflow minus outflow, inked hour by hour
as the area between the two curves in the ledger.

**Dynamics → visible behaviour.** Planning ahead under a forecast: players open the gate hours
before the rain arrives and are seen hesitating as the level drops toward the drought line.
Risk against reward: releasing early protects the town from the peak but can empty the morning
reserve if the storm comes in weaker than the forecast band.

**Mechanics.**
- Hourly turns from 20:00 to 06:00. The gate wheel has six notches and can move only one notch per
  hour (a cap on the slope of the outflow curve), so a late decision cannot catch up with a peak.
- Inflow follows a seeded storm curve; the ledger shows the forecast band, and the true curve is
  inked in as each hour passes.
- The level changes each hour by the area between the inflow and outflow curves.
- Lose a ticket if the level crosses the flood line (water over the spillway into the market) or
  falls below the drought line (the pier stands dry and the town's morning water is cut).
- Win the night by also releasing the farmers' irrigation quota by 06:00 (the total area under
  the outflow curve) and ending inside the morning band.

**Choice in a typical turn.** Open a notch now so the wheel is already high when the peak
arrives, which drains the lake toward the pier for three hours. Or keep the gate low to hold the
morning reserve, which is safe if the storm is weak but leaves only one notch per hour to chase a
strong peak. The payoff is the peak passing with the level one hand under the flood line.

**First minute.** Night one shows only the wheel, the level and the flood line, with a gentle
storm; the forecast band arrives on night two and the irrigation quota on night three.

**Place, cast, screenshot.** A stone dam house above a market town, rain on the window, a ferryman
who moors and unmoors his boat as the level moves, market stalls whose awnings start to flap when
the spillway runs. First screenshot: the ledger chart with the forecast inflow band, the gate wheel
on notch two, the level line at the pier. Best ten seconds: the peak passing while the level stops
one hand short of the flood line and the ferryman raises his lantern.

**Watchability.** A watcher sees the peak in the forecast band coming toward the present hour and
shouts "open it now!"; a flood sends water over the spillway into the lit market stalls.

**Replay.** Seeded storms differ in shape: a fast flash peak rewards opening early, a long soaking
storm punishes it by draining the reserve, so each night asks for a different release plan.

## Concept C — Surveyor's Stakes (測量木樁)

**Role.** A land surveyor pricing an oddly shaped meadow with a limited bundle of stakes.

**Experience target (Discovery).** "I finally saw that putting the stakes where the boundary
bends saves more than spreading them evenly."

**Mechanics.** Place stakes along the meadow's edge; each pair of stakes forms a strip whose
area is estimated as a rectangle or trapezoid. Fewer stakes earn more money; an estimate off by
more than the tolerance loses the sale. The buyer's and seller's surveyors argue the price.

**Choice in a typical turn.** Spend a stake on the bend or save it for a later meadow.

**Place, cast, screenshot.** A meadow under a summer sky with a buyer and a seller watching;
first screenshot: the meadow boundary and the stake bundle. Best ten seconds: the final strip
closing the estimate inside tolerance.

**Replay.** Seeded meadow shapes.

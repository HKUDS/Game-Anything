# Comparing Native and Guided

Use a versioned local package and one generation model. Freeze the request, effort,
seconds per game and repeats before inspecting any results. The same playable
contract, device sizes, seed and scoring code apply to both arms. The pilot is a
pipeline check. Even the two cases in roster.json do not represent all genres.

## Prepare and capture

From the checkout, set RUN to a new directory. For an installation rehearsal use
the following command. It exercises the packed installer without model calls.

```sh
RUN=.ga-tmp/paired-setup
python3 -m eval.harness_ab.generate --out "$RUN" --mode native --control guided \
  --model gpt-6.3-astra --roster eval/comparative/roster.json --prepare-only
```

For an authorized generation run use a fresh directory and replace --prepare-only
with `--repeats 3 --seconds 900`. Use `python3 -m eval.harness_ab.evaluate capture --run "$RUN"`
to create blinded packets. Keep plan.json and the installation logs away from reviewers.

## Watch and listen

Use a packet ID from blind/ as CELL. Have the reviewer watch each build before
revealing its arm. Run the muted pass first to avoid teaching the timing through sound.

```sh
python3 -m eval.comparative.watch --run "$RUN" --cell "$CELL" --muted
python3 -m eval.comparative.watch --run "$RUN" --cell "$CELL"
python3 -m eval.comparative.watch --run "$RUN" --cell "$CELL" --phone --muted
```

Playback checks the submission inventory and uses the submitted inputs. The
desktop trace may not fit a mobile layout. Record that limitation separately.
Watch the first playable frame, action anticipation, contact, two outcomes and
recovery. Note the input and visible consequence of a failure. Listen for late,
missing or masked cues and rough musical transitions. Report motion and sound
separately from the screenshot score. Unobserved evidence remains pending.
Record a preference or tie per pair with reasons before unblinding. Report the
number of complete pairs, disagreements and missing evidence alongside results.

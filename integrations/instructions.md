# Game-Anything

Start a new game with `npx --no-install ga start <dir> "<the request>" --mode auto`.
Pass the actual active model through --model when known. An explicit --mode native or
--mode guided takes priority. Resume with `npx --no-install ga next <dir>`.

For new creation flows, aim for a playable first loop in 3–5 minutes.
Run `ga serve <dir> --json` in a live session and share the unverified URL
as soon as the loop is playable. Keep building the remaining requested content.
Restart the frozen preview after edits. Skip screenshots and verification
for local play unless requested. Use `ga next <dir> --all` for formal delivery
and retain its checks. Respect explicit checkpoints and older project workflows.

Resolve paths from `npx --no-install ga where`. Follow the printed mode and current step.
For Native, read only modes/native/SKILL.md and its shared interfaces. Create directly
from the request. For Guided use ga-start at modes/guided/skills/ga-start/SKILL.md.
Host-specific setup is in integrations/HOSTS.md.

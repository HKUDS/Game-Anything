# Game-Anything

Start a new game with `npx --no-install ga start <dir> "<the request>" --mode auto`.
Pass the actual active model through --model when known. An explicit --mode native or
--mode guided takes priority. Resume with `npx --no-install ga next <dir>`.

Resolve paths from `npx --no-install ga where`. Follow the printed mode and current step.
For Native, read only modes/native/SKILL.md and its shared interfaces. Create directly
from the request. For Guided use ga-start at modes/guided/skills/ga-start/SKILL.md.
Host-specific setup is in integrations/HOSTS.md.

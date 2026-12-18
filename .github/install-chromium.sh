#!/usr/bin/env bash
# Only Ubuntu packages are needed. An unrelated vendor feed returning 403
# otherwise aborts Playwright's apt update on hosted ubuntu-24.04 runners.
set -euo pipefail
if [[ -s /etc/apt/sources.list.d/ubuntu.sources ]]; then
  config=$(sudo mktemp /etc/apt/apt.conf.d/99ga-chromium-XXXXXXXX)
  trap 'sudo rm -f "$config"' EXIT
  printf '%s\n' 'Dir::Etc::sourcelist "sources.list.d/ubuntu.sources";' \
    'Dir::Etc::sourceparts "-";' | sudo tee "$config" >/dev/null
fi

installer=(npx --no-install playwright)
if [[ ${1:-} == python ]]; then installer=(python -m playwright); fi
for attempt in 1 2 3; do
  if "${installer[@]}" install --with-deps chromium; then exit 0; fi
  if (( attempt < 3 )); then sleep 20; fi
done
exit 1

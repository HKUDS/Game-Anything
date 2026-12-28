FROM node:24-bookworm
WORKDIR /harness
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/ms-playwright HOME=/tmp
COPY package.json npm-shrinkwrap.json ./
RUN npm ci --ignore-scripts && npx --no-install playwright install --with-deps chromium
# The 3D verifier selects branded Chrome on the hosted Linux x86-64 runner.
RUN if [ "$(dpkg --print-architecture)" = amd64 ]; then npx --no-install playwright install chrome; fi
COPY harness/py/ ./harness/py/
RUN apt-get update && apt-get install -y --no-install-recommends python3-venv && rm -rf /var/lib/apt/lists/* \
    && python3 -m venv /opt/ga-python && /opt/ga-python/bin/pip install --no-cache-dir numpy playwright \
    && /opt/ga-python/bin/playwright install chromium
ENV GA_PYTHON=/opt/ga-python/bin/python
COPY harness/cli/ ./harness/cli/
COPY harness/agent-api/ ./harness/agent-api/
COPY modes/ ./modes/
COPY integrations/ ./integrations/
COPY harness/capabilities/ ./harness/capabilities/
COPY harness/core/ ./harness/core/
COPY harness/tools/ ./harness/tools/
COPY harness/feedback/ ./harness/feedback/
COPY harness/reuse/ ./harness/reuse/
COPY harness/evaluation/ ./harness/evaluation/
COPY gamehub/ ./gamehub/
COPY .github/verify-games.mjs ./.github/verify-games.mjs
COPY .github/reviewed-policies.json ./.github/reviewed-policies.json
COPY .github/check-verifier-environment.mjs ./.github/check-verifier-environment.mjs
RUN if [ "$(dpkg --print-architecture)" = amd64 ]; then test -x /opt/google/chrome/chrome; fi \
    && node harness/cli/ga.mjs help \
    && node --input-type=module -e "import './harness/cli/lib/flow.mjs'"

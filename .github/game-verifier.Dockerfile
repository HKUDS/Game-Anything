FROM node:24-bookworm
WORKDIR /harness
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/ms-playwright HOME=/tmp
COPY package.json npm-shrinkwrap.json ./
RUN npm ci --ignore-scripts && npx --no-install playwright install --with-deps chromium
COPY harness/py/ ./harness/py/
RUN apt-get update && apt-get install -y --no-install-recommends python3-venv && rm -rf /var/lib/apt/lists/* \
    && python3 -m venv /opt/ga-python && /opt/ga-python/bin/pip install --no-cache-dir numpy playwright \
    && /opt/ga-python/bin/playwright install chromium
ENV GA_PYTHON=/opt/ga-python/bin/python
COPY harness/cli/ ./harness/cli/
COPY harness/agent-api/ ./harness/agent-api/
COPY modes/ ./modes/
COPY harness/core/ ./harness/core/
COPY harness/tools/ ./harness/tools/
COPY harness/feedback/ ./harness/feedback/
COPY harness/evaluation/ ./harness/evaluation/
COPY gamehub/ ./gamehub/
COPY .github/verify-games.mjs ./.github/verify-games.mjs
RUN node harness/cli/ga.mjs help

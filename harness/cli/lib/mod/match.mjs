// Shared by the CLI and the GameHub mods section: no Node imports.
export const LOCALES = ['zh-CN', 'en'];
const MAX_TOPIC_CANDIDATES = 3;

const clean = (value) => String(value ?? '').toLowerCase().normalize('NFKC').replace(/\s+/g, ' ').trim();
const cjk = /[㐀-鿿]/;

function hit(text, term) {
  const needle = clean(term);
  if (!needle || !text) return false;
  if (text.includes(needle)) return true;
  if (/^[a-z]{3}$/.test(text)) return needle.split(/\W+/).includes(text);
  // A short query such as "logic" or "电路" may sit inside a longer catalogue term.
  const minimum = cjk.test(text) ? 2 : 4;
  return text.length >= minimum && needle.includes(text);
}

/** Checks a mod request. Returns a list of problems; empty means valid. */
export function requestProblems(request, catalog) {
  const problems = [];
  if (!request || typeof request !== 'object' || Array.isArray(request)) return ['request must be a JSON object'];
  if (request.schemaVersion !== 1) problems.push('schemaVersion must be 1');
  if (!['topic', 'game'].includes(request.entry)) problems.push('entry must be "topic" or "game"');
  if (!LOCALES.includes(request.locale)) problems.push(`locale must be one of ${LOCALES.join(', ')}`);
  const ids = new Set(catalog.hosts.map((host) => host.gameId));
  if (request.entry === 'topic' && !clean(request.topic)) problems.push('a topic request needs a nonempty topic');
  if (request.entry === 'game' && !ids.has(request.gameId)) problems.push(`gameId must be one of ${[...ids].join(', ')}`);
  if (request.gameId !== undefined && !ids.has(request.gameId)) problems.push(`unknown gameId "${request.gameId}"`);
  if (request.ownedGames !== undefined && (!Array.isArray(request.ownedGames) || request.ownedGames.some((id) => !ids.has(id)))) {
    problems.push('ownedGames must list known game IDs');
  }
  if (request.minutes !== undefined && !(Number.isInteger(request.minutes) && request.minutes > 0)) problems.push('minutes must be a positive integer');
  if (request.templateId !== undefined && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(request.templateId))) {
    problems.push('templateId must be a template ID, not a path');
  }
  for (const key of ['topic', 'notes', 'edition', 'gameVersion', 'gameBuild', 'platform', 'loader', 'loaderVersion', 'installRole']) {
    if (request[key] === null && ['loader', 'loaderVersion'].includes(key)) continue;
    if (!['notes', 'topic'].includes(key) && request[key] !== undefined && !clean(request[key])) problems.push(`${key} must be a nonempty string`);
    else if (request[key] !== undefined && typeof request[key] !== 'string') problems.push(`${key} must be a string`);
  }
  if (request.requiredContent !== undefined && (!Array.isArray(request.requiredContent)
    || request.requiredContent.some((id) => typeof id !== 'string'))) problems.push('requiredContent must list installed content IDs');
  return problems;
}

// Every distinct matching term counts, with more weight for objective tags.
function relevance(template, text) {
  if (!text) return { score: 0, why: null };
  let score = 0;
  let why = null;
  const seen = new Set();
  for (const [weight, field] of [[3, 'objectiveTags'], [2, 'aliases'], [1, 'actions']]) {
    for (const locale of LOCALES) {
      for (const term of (template[field]?.[locale] ?? []).filter((value) => hit(text, value))) {
        if (seen.has(term)) continue;
        seen.add(term);
        score += weight;
        why ??= { field, term };
      }
    }
  }
  return { score, why };
}

/** Matches the exact pinned version, a declared x series, or a supported two-part version line. */
export function versionFits(actual, supported) {
  if (actual === supported) return true;
  if (typeof actual !== 'string' || typeof supported !== 'string') return false;
  if (/^\d+\.x$/.test(supported)) {
    return actual.startsWith(supported.slice(0, -1)) && /^\d+(?:\.\d+)*$/.test(actual);
  }
  return /^\d+\.\d+$/.test(supported) && actual.startsWith(supported + '.')
    && /^\d+(?:\.\d+){2,}(?:[-+]?[a-zA-Z0-9]+)?$/.test(actual);
}

/** One intake decision used for search, workspace creation and existing plans. */
export function compatibility(request, host, { template, baseHost, baseProblem } = {}) {
  const target = { gameId: host.gameId, edition: host.edition, ...host.target };
  const reject = (reason, detail) => ({ compatible: false, reason, detail, target });
  if (baseHost && (baseHost.gameId !== host.gameId || baseHost.edition !== host.edition)) {
    return reject('base-host-mismatch', `the mod is for ${baseHost.gameId}/${baseHost.edition}`);
  }
  if (baseProblem) return reject('base-version-unsupported', baseProblem);
  if (request.gameId && request.gameId !== host.gameId) return reject('game-mismatch', `the request is for ${request.gameId}`);
  if (request.ownedGames && !request.ownedGames.includes(host.gameId)) return reject('game-not-owned', 'the requested host is absent from ownedGames');
  for (const [field, reason] of [['edition', 'edition-unsupported'], ['platform', 'platform-unsupported'],
    ['gameVersion', 'version-unsupported'], ['loader', 'loader-unsupported'], ['loaderVersion', 'loader-version-unsupported'],
    ['installRole', 'install-role-unsupported']]) {
    if (request[field] !== undefined && !((field === 'gameVersion' || field === 'loaderVersion')
      ? versionFits(request[field], target[field]) : request[field] === target[field])) {
      return reject(reason, `${field} ${request[field]} is incompatible with ${target[field] ?? 'no loader'}`);
    }
  }
  const missingContent = (target.requiredContent ?? []).filter(({ id }) => !request.requiredContent?.includes(id));
  if (request.requiredContent && missingContent.length) {
    return reject('content-missing', `requires ${missingContent.map(({ name }) => name).join(', ')}`);
  }
  const confirm = [!request.ownedGames && 'ownership', ...['edition', 'platform', 'gameVersion'].filter((key) => !request[key]),
    target.loader && (!request.loader || !request.loaderVersion) && 'loader',
    target.gameVersion === 'fxserver' && !request.gameBuild && 'gameBuild',
    missingContent.length > 0 && 'requiredContent', target.installRole === 'server-host' && !request.installRole && 'server-host',
    'save-copy'].filter(Boolean);
  return { compatible: true, target, preflight: {
    target, confirm, copiedSave: true, newTerrain: Boolean(template?.newTerrain),
  } };
}

export function compatibilityMessage({ reason, detail, target }) {
  return `${reason} — ${detail}. Compatible target ${target.gameId}/${target.edition}, ${target.platform}, version ${target.gameVersion}`
    + (target.loader ? ` with ${target.loader} ${target.loaderVersion}` : '');
}

function testedForRequest(row, request) {
  if (!row.testedTarget) return false;
  return ['gameVersion', 'loaderVersion', 'gameBuild'].every((field) => request[field] === undefined
    || request[field] === row.testedTarget[field] || request[field] === row.target[field]);
}

function release(template, request, host, list) {
  return list?.find((row) => row.templateId === template.id && row.gameId === host.gameId && row.edition === host.edition
    && row.locales.includes(request.locale)
    && ['platform', 'gameVersion', 'loader', 'loaderVersion'].every((key) => row.target[key] === host.target[key])) ?? null;
}

export function match(request, catalog, options = {}) {
  const text = clean([request.topic, request.notes].filter(Boolean).join(' '));
  const rows = catalog.templates
    .filter((template) => request.templateId ? template.id === request.templateId
      : !request.gameId || template.gameId === request.gameId)
    .flatMap((template) => {
      const host = catalog.hosts.find((row) => row.gameId === template.gameId && row.edition === template.edition);
      if (!host) return [];
      const fit = compatibility(request, host, { template, ...options });
      const { score, why } = relevance(template, text);
      return [{ host, template, fit, score, why }];
    })
    .sort((a, b) => b.score - a.score || a.template.id.localeCompare(b.template.id));
  const relevant = rows.filter(({ score }) => request.templateId || !text || score > 0);
  const viable = relevant.filter(({ fit }) => fit.compatible);
  if (!viable.length) {
    const considered = request.gameId && !relevant.length ? rows : relevant;
    const rejection = considered.find(({ fit }) => !fit.compatible)?.fit;
    if (rejection) return { candidates: [], reason: rejection.reason, incompatibility: rejection, nextAction: 'confirm-compatible-target' };
    const nearest = (request.gameId || options.baseHost) ? rows.find(({ fit }) => fit.compatible)?.template : null;
    return { candidates: [], reason: request.templateId ? 'unknown-template' : nearest ? 'topic-not-covered' : 'no-match',
      nextAction: 'ask-agent', ...(text && { topic: request.topic ?? request.notes }),
      ...(nearest && { optInTemplate: nearest.id }) };
  }
  const candidates = viable.map(({ host, template, fit, score, why }) => {
    const found = release(template, request, host, catalog.releases?.filter((row) => testedForRequest(row, request)));
    const preview = release(template, request, host, catalog.previews);
    const canGenerate = template.stage !== 'planned' && Boolean(host.adapter);
    return {
      gameId: host.gameId, edition: host.edition, templateId: template.id, releaseId: found?.id ?? null,
      previewId: preview?.id ?? null, canPreview: Boolean(preview), ...(found && { testedTarget: found.testedTarget }),
      stage: template.stage, score, matched: why, owned: Boolean(request.ownedGames?.includes(host.gameId)),
      canGenerate, canDownload: Boolean(found),
      reason: found ? 'verified-release' : preview ? 'untested-preview' : canGenerate ? 'agent-can-generate' : 'planned',
      delivery: found ? 'installed-and-tested-zip' : preview ? 'available-untested-zip'
        : host.sourceForTester ? 'source-for-tester' : canGenerate ? 'generatable' : 'planned',
      title: template.card[request.locale].title,
      action: template.actions[request.locale][0],
      feedback: template.card[request.locale].feedback,
      preflight: fit.preflight,
    };
  });
  candidates.sort((a, b) => b.score - a.score || Number(b.canDownload) - Number(a.canDownload)
    || Number(b.canPreview) - Number(a.canPreview) || Number(b.canGenerate) - Number(a.canGenerate));
  const best = candidates[0];
  return { candidates: request.entry === 'topic' ? candidates.slice(0, MAX_TOPIC_CANDIDATES) : candidates,
    reason: null, preflight: best.preflight,
    nextAction: best.canDownload ? 'download' : best.canPreview ? 'download-preview' : best.canGenerate ? 'generate' : 'save-request' };
}

const record = (value) => value && typeof value === 'object' && !Array.isArray(value);
const text = (value) => typeof value === 'string' && value.trim() !== '';

function localized(value, field) {
  if (!record(value) || !Object.keys(value).length || !Object.values(value).every(text)) {
    throw new TypeError(`${field} needs nonempty locale strings`);
  }
  return Object.freeze({ ...value });
}

function binding(role, entry, fallback) {
  if (!record(entry)) throw new TypeError(`Invalid content binding for role "${role}"`);
  const { noun, visual, cues = {} } = entry;
  const [key, other] = Object.keys(record(visual) ? visual : {});
  if (other !== undefined || !['asset', 'symbol'].includes(key) || !text(visual[key])) {
    throw new TypeError(`Content role "${role}" needs one visual asset or symbol`);
  }
  if (!record(cues)) throw new TypeError(`Invalid cues for content role "${role}"`);
  const entries = Object.entries(cues).map(([id, cue]) => {
    const field = `${role}.cues.${id}`;
    if (!record(cue)) throw new TypeError(`Invalid cue ${field}`);
    return [id, Object.freeze({ text: localized(cue.text, field),
      unit: cue.unit === undefined ? undefined : localized(cue.unit, `${field}.unit`) })];
  });
  return Object.freeze({ role, noun: localized(noun, `${role}.noun`), visual: Object.freeze({ ...visual }),
    cues: Object.freeze(Object.fromEntries(entries)), fallback });
}

// A fallback is a complete, intentional binding for one role. It never masks a malformed entry.
export function createContentBindings({ roles = {} }, { required = [], fallbacks = {} } = {}) {
  if (!record(roles) || !record(fallbacks)) throw new TypeError('Content roles and fallbacks must be mappings');
  const bindings = new Map(Object.entries(fallbacks).filter(([role]) => !Object.hasOwn(roles, role))
    .map(([role, entry]) => [role, binding(role, entry, true)]));
  for (const [role, entry] of Object.entries(roles)) bindings.set(role, binding(role, entry, false));

  function requireRole(role) {
    const result = bindings.get(role);
    if (!result) throw new Error(`Missing content binding for role "${role}"`);
    return result;
  }

  required.forEach(requireRole);
  return Object.freeze({ get: (role) => bindings.get(role), require: requireRole });
}

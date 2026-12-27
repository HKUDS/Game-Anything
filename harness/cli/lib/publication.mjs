/** Map explicit author metadata to a listing, without inventing attribution or capabilities. */
export function publicationEntry(manifest, { relative, digest, level = 'basic' }) {
  return { id: manifest.id, title: manifest.title, domain: manifest.domain ?? manifest.subject,
    genre: manifest.genre, engine: manifest.engine, version: manifest.version, digest,
    entry: manifest.entry, cover: manifest.cover, contributors: manifest.contributors,
    license: manifest.license, source: { kind: 'in-repo', path: relative },
    contentRating: manifest.contentRating, original: manifest.original,
    capabilities: level === 'basic' ? [] : manifest.env?.capabilities?.map(({ id }) => id) ?? [],
    verification: { report: 'qa/verification.json', level } };
}

/** A retained package needs a durable withdrawal marker before its listing is removed. */
export function publicationRemovalProblems(before, after, config, exists) {
  const remaining = new Set(after.games.map(entry => entry.id));
  const withdrawn = new Set(config.withdrawn ?? []);
  return before.games.filter(entry => !remaining.has(entry.id) && entry.source.kind === 'in-repo' &&
    exists(entry.source.path) && !withdrawn.has(entry.id)).map(entry =>
    `${entry.id}: removing a listing while retaining its package would automatically republish it. Keep the listing, or add its ID to gamehub/catalog.config.json withdrawn and remove the listing, or remove the package.`);
}

export function compatibility(resource, available = {}) {
  const declared = resource.runtime?.dependencies ?? resource.dependencies;
  const requirements = Array.isArray(declared)
    ? declared.filter(dep=>!['local','asset'].includes(dep.type)).map(dep=>[dep.name,dep.version ?? '*'])
    : Object.entries(declared ?? {});
  const limitations = [];
  let conflict = false;
  for (const [name, version] of requirements) {
    const actual = Object.hasOwn(available,name) && available[name];
    if (actual && (version === '*' || actual === version)) continue;
    if (actual && /^\d+(\.\d+)*$/.test(version) && /^\d+(\.\d+)*$/.test(actual)) conflict = true;
    limitations.push(name + ' requires ' + version + ', found ' + (actual || 'unknown'));
  }
  if (!declared || resource.runtime?.shared?.length && resource.runtime.shared.some(name=>!Object.hasOwn(available,name))) limitations.push('Runtime requirements unknown');
  return {compatibility: conflict ? 'incompatible' : limitations.length ? 'unknown' : 'compatible', limitations};
}

export function resources(index) {
  const result = [...(index.capabilities ?? [])];
  for (const row of [...index.modules,...(index.starters ?? [])]) {
    const game = Boolean(row.source?.buildDigest);
    const revision = game ? row.source.buildDigest : row.revision;
    if (result.some(c => c.id === row.id && c.source.revision === revision)) continue;
    result.push({id:row.id, kind:game ? 'game' : row.kind === 'simulation' ? 'system' : 'generator',
      domain:row.kind, title:row.description, source:{revision, game:row.game ?? row.id,
        author:row.author ?? row.source?.author ?? null, entry:row.entry, editable:false}, license:row.license});
  }
  return result;
}

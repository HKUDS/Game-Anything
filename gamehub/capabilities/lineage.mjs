import { sha256 } from '../../harness/cli/lib/reuse-files.mjs';

export function lineage(rule, code) {
  return { upstream: rule.identity, author: rule.author, license: rule.license, licenseDigest: rule.licenseDigest,
    file: rule.file, digest: rule.digest, symbol: rule.symbol, dependencies: rule.dependencies,
    derivedDigest: sha256(code), changes: ['normalize declarations', 'retain dependency closure', 'inject ' + rule.inputs.join(', ')],
    reviewed: false, localOnly: true };
}

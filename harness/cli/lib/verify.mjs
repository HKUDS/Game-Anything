import { readdirSync } from 'node:fs';
import { packageJSON } from './blind.mjs';
import { nativePlayer } from './qualifications.mjs';
import { suiteApplicability } from './registry.mjs';

// Keep the runner's eager-browser classification and subset prerequisites together.
export const STATIC_SUITES = new Set(['packageSafety', 'production', 'blind', 'mastery', 'coverage', 'audio', 'experience']);

function needsLaunch(pkg, names, options) {
  if (nativePlayer(pkg.manifest) || names.includes('launch')) return false;
  return names.some((name) => !STATIC_SUITES.has(name) &&
    // These two suites intentionally retain useful static diagnostics without a browser.
    !['assets', 'spec'].includes(name) &&
    !suiteApplicability(pkg.manifest, name, { portfolio: options.portfolio, root: pkg.root }));
}

export async function verificationReports(pkg, { buildDigest, runtimeDigest }) {
  const paths = ['qa/verification.json'];
  try {
    for (const item of readdirSync(pkg.path('qa', 'subsets'), { withFileTypes: true })) {
      if (item.isDirectory()) paths.push(`qa/subsets/${item.name}/verification.json`);
    }
  } catch { /* A new project has no subset reports. */ }
  const reports = await Promise.all(paths.map(async (relative) => {
    try {
      const report = await packageJSON(pkg.evidenceRoot, relative);
      const matches = report.version === 1 && ['full', 'subset'].includes(report.scope) &&
        report.game === pkg.manifest.id && report.gameVersion === pkg.manifest.version &&
        report.buildDigest === buildDigest && report.runtimeDigest === runtimeDigest &&
        !report.infrastructureError && Number.isFinite(Date.parse(report.at));
      return { report, relative, matches };
    } catch { /* Missing, invalid or non-regular evidence cannot prove startup. */ }
  }));
  return reports.filter(Boolean).sort((a,b)=>(Date.parse(b.report?.at)||0)-(Date.parse(a.report?.at)||0));
}

async function currentLaunch(pkg, identity) {
  const latest = (await verificationReports(pkg,identity)).find(r=>r.matches && r.report.suites?.launch);
  return latest?.report.suites.launch.status === 'PASS' ? latest : undefined;
}

export async function runVerificationSubset(pkg, names, options, identity, runSuites) {
  if (!needsLaunch(pkg, names, options)) return runSuites(pkg, names, options);
  const cached = await currentLaunch(pkg, identity);
  let prerequisite;
  if (cached) {
    const launch = cached.report.suites.launch;
    const details = { ...launch.details };
    // Layout warnings are added by the caller for the current package, rather than cached startup evidence.
    delete details.packageLayout;
    prerequisite = { suites: { launch: { ...launch, summary: 'Current build and runtime already passed launch', details: { ...details,
      cachedFrom: { report: cached.relative, at: launch.details?.cachedFrom?.at ?? cached.report.at } } } } };
  } else {
    prerequisite = await runSuites(pkg, ['launch'], { ...options, pathShots: false });
    if (prerequisite.suites.launch?.status !== 'PASS') return prerequisite;
  }
  const result = await runSuites(pkg, names, options);
  return { ...result, suites: { ...prerequisite.suites, ...result.suites } };
}

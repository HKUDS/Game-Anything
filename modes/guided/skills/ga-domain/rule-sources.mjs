import { pathToFileURL } from 'node:url';
import { runSourceCheck } from '../../../../harness/evaluation/rule-sources.mjs';
export * from '../../../../harness/evaluation/rule-sources.mjs';

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await runSourceCheck();

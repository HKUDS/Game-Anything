// Local CI entry. The manifest is data, never a source of executable commands.
import fs from 'node:fs';
import path from 'node:path';
import { execute } from './collab.mjs';

const [project, manifest] = process.argv.slice(2);
if (!project || !manifest) throw Error('Usage: node ci.mjs PROJECT MANIFEST.json');
const input = JSON.parse(fs.readFileSync(manifest, 'utf8'));
const receipt = execute('build', input, path.resolve(project));
console.log(JSON.stringify(receipt, null, 2));

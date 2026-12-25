import fs from 'node:fs';
import path from 'node:path';
import { executeJob } from './index.mjs';

const folder=process.argv[2];
executeJob(folder,JSON.parse(fs.readFileSync(path.join(folder,'request.json'),'utf8')));

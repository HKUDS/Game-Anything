import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
export const FLOW_FILE = 'production/flow.json';
export const read = (root, file) => {
  const full = path.join(root, file);
  if (!existsSync(full)) return undefined;
  try { return JSON.parse(readFileSync(full, 'utf8')); } catch (error) { return { __error: error.message }; }
};

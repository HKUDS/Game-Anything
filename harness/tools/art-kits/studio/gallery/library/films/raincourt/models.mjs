import {movie} from './main.js';
import {exportModels} from '../../atlas/export.mjs';
import {fileURLToPath} from 'node:url';
const parts=['door','gate','hall'];
await exportModels(movie(1,1,'model'),parts,fileURLToPath(new URL('../../media/',import.meta.url)),parts.map(k=>['raincourt-'+k,[k]]));

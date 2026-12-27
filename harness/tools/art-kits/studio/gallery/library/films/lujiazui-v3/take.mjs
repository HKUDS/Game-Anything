// Match the reference tilt over eight seconds or fly the original twelve-second path.
import {fileURLToPath} from 'node:url';

export const lapse = process.argv.includes('--timelapse');
const short = lapse || process.argv.includes('--reference-speed');
export const duration = short ? 8 : 12;
export const folder = fileURLToPath(new URL(
  lapse ? '../../media/studies/timelapse/' : short ? '../../media/studies/reference-speed/' : '../../media/studies/',
  import.meta.url
));

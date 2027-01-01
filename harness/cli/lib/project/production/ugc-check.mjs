import {createHash} from 'node:crypto';

export function verify(manifest,release){
  const hash=createHash('sha256').update(JSON.stringify(release)).digest('hex');
  if(hash!==manifest.digest||manifest.map!==release.map||manifest.live!==release.version||
     manifest.license!==release.license||JSON.stringify(manifest.credits)!==JSON.stringify(release.credits))
    throw Error('Map, license or attribution mismatch');
  return release.layout;
}

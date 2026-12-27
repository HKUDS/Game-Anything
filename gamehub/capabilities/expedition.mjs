import { readFileSync } from 'node:fs';
import { regularFile, sha256 } from '../../harness/cli/lib/reuse-files.mjs';
import { inspectCapability } from '../../harness/cli/lib/capabilities/index.mjs';

// Pin only the local example. A changed tree requires explicit review and a new revision.
export const expeditionRevision = '0f134019fcdd7c2687ab668f42a23ac5c6d5221653f2badf7155d24f915277c7';
export async function expedition(root, archive) {
  return Promise.all([
    ['expedition', 'scene', 'world', 'index', 'Compose the rescue scene with a host clock and optional audio'],
    ['expedition-relief', 'algorithm', 'terrain', 'terrain', 'Sample elevation or generate alpine geometry'],
    ['expedition-scout', 'generator', 'actor', 'actor', 'Draw a poseable scout on Canvas 2D'],
    ['expedition-texture', 'generator', 'texture', 'texture', 'Generate seeded tileable RGBA surfaces'],
    ['expedition-light', 'generator', 'shader', 'world', 'Create a Three.js sunlight material or a Canvas landscape'],
    ['expedition-score', 'generator', 'audio', 'audio', 'Play adaptive bells and a two-syllable synthetic greeting'],
    ['expedition-camera', 'system', 'camera', 'camera', 'Calculate shot offsets from host time'],
    ['expedition-dispatch', 'mechanic', 'simulation', 'queue', 'Balance dock time or evacuate a rescue queue'],
    ['expedition-video', 'generator', 'video', 'record', 'Record timed canvas frames with MediaRecorder'],
  ].map(([id,kind,domain,file,title]) => inspectCapability({ root, capability: {
    schemaVersion: 1, id, kind, domain, title, capabilities: [title],
    source: { game: 'expedition', entry: file + '.mjs', fileDigest: sha256(readFileSync(regularFile(root, file + '.mjs'))),
      revision: expeditionRevision, author: 'Game-Anything contributors', editable: true },
    runtime: { requires: ({ audio: ['AudioContext or OfflineAudioContext'], actor: ['CanvasRenderingContext2D'],
      index: ['CanvasRenderingContext2D'], record: ['MediaRecorder', 'canvas.captureStream'] })[file] ?? [] },
    examples: ['README.md'], license: { code: 'MIT', file: 'LICENSE' }, archive,
    lineage: ['queue','index'].includes(file) ? [{ id: 'traffic-queues', revision: 'a0eda954b0c8811df8e9b48ddbbbd654f7f307aa6ede0ca6718d756055c814e8', author: 'Game-Anything Team' }] : [],
  } })));
}

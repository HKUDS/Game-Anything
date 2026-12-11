import { createReadStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { addExportControl, exportControlDir, exportControlScript, exportControlSource } from './export-control.mjs';
import { exportGame } from './export.mjs';
import { loadPackage, UsageError } from './runtime.mjs';

const exportRoute = `/${exportControlDir}/download`;

export function previewExport(pkg) {
  const { id, entry } = pkg.manifest;
  const filename = /^[a-z0-9-]+$/.test(id) ? `${id}.zip` : 'game.zip';
  let exporting = false;
  return {
    htmlInjection: {
      entry,
      transform: (html) => addExportControl(html, { download: exportRoute, filename, local: true }),
    },
    async handleRequest(req, res) {
      const target = req.url.split('?')[0];
      if (target === exportControlScript && ['GET', 'HEAD'].includes(req.method)) {
        res.writeHead(200, {
          'content-type': 'text/javascript; charset=utf-8',
          'content-length': exportControlSource.length,
          'cache-control': 'no-store',
          'x-content-type-options': 'nosniff',
        }).end(req.method === 'HEAD' ? undefined : exportControlSource);
        return true;
      }
      if (target !== exportRoute) return false;

      const reply = (code, body, headers) => res.writeHead(code, {
        'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...headers,
      }).end(body);
      if (req.method !== 'POST') {
        reply(405, 'Use the Export ZIP button to start a download.', { allow: 'POST' });
        return true;
      }
      if (req.headers.origin !== `http://127.0.0.1:${req.socket.localPort}`) {
        reply(403, 'Export is only available from this game preview.');
        return true;
      }
      if (exporting) {
        reply(409, 'An export is already in progress. Try again when it finishes.');
        return true;
      }

      exporting = true;
      let scratch;
      try {
        scratch = await mkdtemp(path.join(tmpdir(), 'ga-preview-export-'));
        const result = await exportGame(loadPackage(pkg.root), { out: path.join(scratch, filename) });
        if (result.error) {
          reply(422, result.error);
        } else {
          res.writeHead(200, {
            'content-type': 'application/zip',
            'content-disposition': `attachment; filename="${filename}"`,
            'content-length': result.bytes,
            'cache-control': 'no-store',
            'x-content-type-options': 'nosniff',
          });
          await pipeline(createReadStream(result.zip), res);
        }
      } catch (error) {
        if (!res.headersSent && !res.destroyed) {
          const expected = error instanceof UsageError || error.gateStatus === 'NOT_RUN';
          if (!expected) console.error('[ga] preview export failed:', error);
          reply(expected ? 422 : 500, expected ? error.message : 'Could not build the ZIP. See the ga serve terminal.');
        }
      } finally {
        exporting = false;
        if (scratch) await rm(scratch, { recursive: true, force: true });
      }
      return true;
    },
  };
}

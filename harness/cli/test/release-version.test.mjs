import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const cwd = new URL('../../../', import.meta.url);
const read = name => readFileSync(new URL(name, cwd), 'utf8');
const {version, bin} = JSON.parse(read('package.json'));

test('npm, Python and citation metadata agree on the software release', () => {
  const lock = JSON.parse(read('npm-shrinkwrap.json'));
  assert.equal(lock.version, version);
  assert.equal(lock.packages[''].version, version);
  for (const dir of ['harness/py', 'harness/agent-api/python']) {
    assert.equal(read(dir + '/pyproject.toml').match(/^version = "([^"]+)"/m)?.[1], version);
  }
  assert.equal(read('CITATION.cff').match(/^version: "([^"]+)"/m)?.[1], version);
});

test('both commands and the MCP handshake report the package version', () => {
  for (const cli of Object.values(bin)) {
    assert.equal(execFileSync(process.execPath, [cli, '--version'], {cwd, encoding:'utf8'}).trim(), version);
  }
  const input = JSON.stringify({jsonrpc:'2.0', id:1, method:'initialize', params:{protocolVersion:'2025-06-18'}}) + '\n';
  const response = execFileSync(process.execPath, [bin['game-anything'], 'play-host'], {cwd, input});
  assert.equal(JSON.parse(response).result.serverInfo.version, version);
});

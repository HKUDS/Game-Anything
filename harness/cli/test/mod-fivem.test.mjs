import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import * as fivem from '../lib/mod/adapters/fivem.mjs';
import { HOST_STEPS } from '../lib/mod/verify.mjs';
import { checkParams, content } from '../../tools/mods/templates/gta-v/fivem/real-grip/content.mjs';

const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));
const kit = new URL('../../tools/mods/templates/gta-v/fivem/real-grip/', import.meta.url);
const template = JSON.parse(readFileSync(new URL('template.json', kit)));
const run = (cwd, args, status = 0) => {
  const result = spawnSync(process.execPath, [cli, 'mod', ...args, '--json'], { cwd, encoding: 'utf8' });
  assert.equal(result.status, status, result.stderr + result.stdout);
  return JSON.parse(result.stdout);
};
const unzip = (zip, name) => execFileSync('unzip', ['-p', zip, name], { encoding: 'utf8' });
const writeJson = (name, body) => writeFileSync(name, JSON.stringify(body));

function workspace(t, request) {
  const dir = mkdtempSync(path.join(tmpdir(), 'ga-real-grip-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeJson(path.join(dir, 'request.json'), { schemaVersion: 1, ...request });
  return dir;
}

test('FiveM topic goes through match, init, two independent builds and verification', (t) => {
  const request = { entry: 'topic', locale: 'en', topic: 'tire grip and stopping distance', ownedGames: ['gta-v'] };
  const first = workspace(t, request);
  const second = workspace(t, request);
  const dirs = [first, second];
  const match = run(first, ['match', 'request.json']);
  assert.equal(match.candidates[0].templateId, 'real-grip');
  const [candidate] = match.candidates;
  assert.equal(match.nextAction, candidate.canDownload ? 'download' : candidate.canPreview ? 'download-preview' : 'generate');
  if (candidate.canPreview && !candidate.canDownload) assert.equal(candidate.delivery, 'available-untested-zip');
  const builds = dirs.map((dir) => {
    assert.equal(run(dir, ['init', 'request.json', 'grip']).templateId, 'real-grip');
    assert.equal(run(dir, ['plan', 'grip']).status, 'pass');
    return run(dir, ['build', 'grip']);
  });
  assert.equal(builds[0].status, 'pass');
  assert.equal(builds[0].sha256, builds[1].sha256);
  assert.deepEqual(readFileSync(builds[0].zip), readFileSync(builds[1].zip));
  assert.deepEqual(run(first, ['verify', 'grip'], 1).checks.map(({ status }) => status), ['pass', 'pass', 'not_run']);
  assert.match(unzip(builds[0].zip, 'INSTALL.md'), /drive as usual/);
  assert.equal(unzip(builds[0].zip, 'ga-real-grip/grip_model.lua'), content(template.defaults, 'en')['grip_model.lua']);
  assert.equal(unzip(builds[0].zip, 'ga-real-grip/real_grip.lua'), content(template.defaults, 'en')['real_grip.lua']);
  assert.match(unzip(builds[0].zip, 'ga-real-grip/grip_config.lua'), /passengers = true,\n  looseCargo = false,\n  vanillaWetFactor = 0\.90/);
  assert.deepEqual(template.automation, []);
  for (const locale of ['en', 'zh-CN']) {
    const check = template.hostCheck[locale];
    assert.deepEqual(Object.keys(check), HOST_STEPS);
    assert.match(check.decision, /F8/);
    assert.match(check.transfer, /F8.*vanillaWetFactor/);
  }
  assert.equal(existsSync(new URL('../depot-dispatch/template.json', kit)), false);
});

test('FiveM remix carries the base script byte-for-byte and loads the prefixed Lua in order', (t) => {
  const dir = workspace(t, { entry: 'game', locale: 'zh-CN', gameId: 'gta-v' });
  mkdirSync(path.join(dir, 'my-server-mod'));
  const base = 'fx_version "cerulean"\ngame "gta5"\nserver_script "base.lua"\n';
  const script = "print('base')\n";
  writeFileSync(path.join(dir, 'my-server-mod', 'fxmanifest.lua'), base);
  writeFileSync(path.join(dir, 'my-server-mod', 'base.lua'), script);
  assert.equal(run(dir, ['remix', 'request.json', 'my-server-mod', 'grip']).templateId, 'real-grip');
  writeJson(path.join(dir, 'grip', 'parameters.json'), { strength: 50, hud: 'off', stopLine: 'off', passengers: 'off', looseCargo: 'on' });
  const { zip } = run(dir, ['build', 'grip']);
  const root = 'my-server-mod-ga';
  assert.equal(unzip(zip, `${root}/base.lua`), script);
  const manifest = unzip(zip, `${root}/fxmanifest.lua`);
  assert.ok(manifest.startsWith(base));
  assert.deepEqual([...manifest.matchAll(/^client_script '([^']+)'/gm)].map((row) => row[1]),
    ['ga_grip_config.lua', 'ga_grip_model.lua', 'ga_real_grip.lua']);
  assert.match(unzip(zip, `${root}/ga_grip_config.lua`), /strength = 50[^\n]*\n  hud = false,\n  stopLine = false,\n  passengers = false,\n  looseCargo = true,\n  vanillaWetFactor = 0\.90[^\n]*\n  stopKeyLabel = '显示预计停车线'/);
  assert.match(unzip(zip, 'INSTALL.md'), /ga_grip_config\.lua/);
  assert.deepEqual(run(dir, ['verify', 'grip'], 1).checks.map(({ status }) => status), ['pass', 'pass', 'not_run']);
});

test('invalid config cannot reach the packager', (t) => {
  const dir = workspace(t, { entry: 'game', locale: 'en', gameId: 'gta-v' });
  assert.deepEqual(checkParams(template.defaults), []);
  for (const bad of [0, 49, 100.1, 101, '95', null]) {
    assert.match(checkParams({ ...template.defaults, strength: bad }).join('\n'), /strength/);
  }
  assert.match(checkParams({ ...template.defaults, mu: 0 }).join('\n'), /mu is not a template parameter/);
  for (const key of ['passengers', 'looseCargo']) assert.match(checkParams({ ...template.defaults, [key]: true }).join('\n'), new RegExp(key));
  run(dir, ['init', 'request.json', 'grip']);
  writeJson(path.join(dir, 'grip', 'parameters.json'), { ...template.defaults, strength: 0, hud: 'maybe' });
  const failed = run(dir, ['build', 'grip'], 1);
  assert.equal(failed.status, 'fail');
  assert.match(failed.problems.join('\n'), /strength[\s\S]*hud/);
});

test('FiveM content check catches missing, malformed, misordered and server-side grip scripts', () => {
  const plan = { templateId: 'real-grip' };
  const { files, root } = fivem.files({ plan, content: content(template.defaults, 'en') });
  assert.deepEqual(fivem.check(files, plan, root), []);
  const cases = [
    ['grip_model.lua', () => undefined, /missing grip_model\.lua/],
    ['real_grip.lua', (body) => body.replace(/end\)\s*$/, ')'), /block/],
    ['fxmanifest.lua', (body) => body.replace("client_script 'grip_model.lua'", "server_script 'grip_model.lua'"), /once each on the client/],
    ['fxmanifest.lua', (body) => body.replace("'grip_model.lua'\nclient_script 'real_grip.lua'", "'real_grip.lua'\nclient_script 'grip_model.lua'"), /once each on the client/],
  ];
  for (const [name, change, diagnostic] of cases) {
    const changed = new Map(files);
    const file = `${root}/${name}`;
    const result = change(changed.get(file));
    if (result === undefined) changed.delete(file);
    else changed.set(file, result);
    assert.match(fivem.check(changed, plan, root).join('\n'), diagnostic);
  }
  assert.throws(() => fivem.merge({ base: new Map([['ga_real_grip.lua', 'kept']]), ours: { root, files }, baseName: 'collision' }),
    /base already contains ga_real_grip.lua/);
});

// Fixed sample traces, in seconds and world m/s, are constructed regression fixtures.
const g = 9.80665;
const dry = [4, 4, 4, 4];
const traces = [
  { name: 'steer with constant world velocity', before: [0, 20], after: [0, 20], forward: [1, 0], wheels: dry, rain: 0, expected: [0, 0, 0.70, 0, 0.70] },
  { name: 'brake straight', before: [0, 20], after: [0, 19.5], forward: [0, 1], wheels: dry, rain: 0, expected: [-5, 0, 0.70, 0.728369, 0.70] },
  { name: 'brake and turn', before: [0, 20], after: [0.5, 19.5], forward: [0, 1], wheels: dry, rain: 0, expected: [-5, 5, 0.70, 1.030068, 0.616] },
  { name: 'same mild turn, wet', before: [0, 20], after: [0.3, 19.6], forward: [0, 1], wheels: dry, rain: 0.2, expected: [-4, 3, 0.50, 1.019716, 0.44] },
  { name: 'cross one puddle and one grass wheel', before: [20, 0], after: [19.6, -0.3], forward: [1, 0], wheels: [4, 4, 173, 47], rain: 0, expected: [-4, 3, 0.5375, 0.948573, 0.495113] },
];

function replay({ before, after, forward, wheels, rain }) {
  const [ax, ay] = after.map((velocity, axis) => (velocity - before[axis]) / 0.1);
  const [fx, fy] = forward;
  const heading = Math.hypot(fx, fy);
  const along = (ax * fx + ay * fy) / heading;
  const side = (ax * fy - ay * fx) / heading;
  const road = rain >= 0.65 ? 0.3 : rain > 0 ? 0.5 : 0.7;
  const loose = rain >= 0.65 ? 0.3 : rain > 0 ? 0.35 : 0.45;
  const surfaces = { 4: road, 35: loose, 47: loose, 173: 0.3 };
  const mu = wheels.reduce((total, wheel) => total + surfaces[wheel], 0) / wheels.length;
  const used = Math.hypot(along, side) / (mu * g);
  const slip = Math.max(0, Math.min(1, (used - 0.85) / 0.15));
  return [along, side, mu, used, mu * (1 - 0.12 * slip)];
}

const close = (actual, expected, tolerance = 1e-5) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} ≠ ${expected}`);
const stop = (kmh, mu, reacting = true) => {
  const speed = kmh / 3.6;
  return (reacting ? 1.1 * speed : 0) + speed ** 2 / (2 * mu * g);
};
const distances = [
  [50, 0.7, 29.33], [100, 0.7, 86.76], [50, 0.5, 34.95], [100, 0.5, 109.24],
  [50, 0.3, 48.06], [100, 0.3, 161.69], [50, 0.45, 37.13], [100, 0.45, 117.98],
];

test('JS trace replay and FHWA stopping-distance cases', () => {
  for (const trace of traces) replay(trace).forEach((value, i) => close(value, trace.expected[i]));
  const reaction50 = (50 / 3.6) * 1.1;
  for (const [speed, mu, distance] of distances) close(stop(speed, mu), distance, 0.005);
  close(stop(100, 0.5) - 2 * reaction50, 4 * (stop(50, 0.5) - reaction50));
  close(stop(100, 0.5, false), 4 * stop(50, 0.5, false));
  close(replay({ ...traces[0], rain: 0.65 })[2], 0.30);
  close(replay({ ...traces[0], wheels: [4, 4, 35, 47] })[2], 0.575);
});

test('JS handling reference leaves dry stock values exact and applies only the remaining rain loss', () => {
  const multiplier = (cap, vanilla) => Math.min(1, (cap / 0.70) / vanilla);
  const dryCap = replay(traces[0])[4];
  for (const original of [2.50, 2.38, 2.05]) assert.equal(original * multiplier(dryCap, 1), original);
  const wetCap = replay({ ...traces[0], rain: 0.2 })[4];
  const soakedCap = replay({ ...traces[0], rain: 0.65 })[4];
  close(0.90 * multiplier(wetCap, 0.90), 0.50 / 0.70);
  close(0.90 * multiplier(soakedCap, 0.90), 0.30 / 0.70);
  assert.equal(multiplier(wetCap, 0.70), 1);
});

test('optional Lua 5.4 replay checks the shipped model against the JS traces', { skip: !process.env.GA_LUA_BIN }, () => {
  const model = fileURLToPath(new URL('grip_model.lua', kit));
  const array = (values) => '{' + values.join(',') + '}';
  const samples = traces.map(({ before, after, forward, wheels, rain }) =>
    array([array(before), array(after), array(forward), array(wheels), rain]));
  const lines = execFileSync(process.env.GA_LUA_BIN, ['-'], { encoding: 'utf8', input: `
local grip = dofile(${JSON.stringify(model)})
for _, sample in ipairs(${array(samples)}) do
  local a, b, f, wheels, rain = table.unpack(sample)
  local along, side = grip.acceleration(b[1], b[2], a[1], a[2], 0.1, f[1], f[2])
  local mu = grip.coefficient(wheels, rain, 1)
  local used, cap = grip.circle(along, side, mu, 1)
  print(along, side, mu, used, cap)
end
for _, pair in ipairs(${array(distances.map(array))}) do
  print(grip.stopDistance(pair[1] / 3.6, pair[2], true))
end
for _, count in ipairs({0, 3, 4, 6}) do
  local wheels = {}
  for i = 1, count do wheels[i] = 4 end
  local mu = grip.coefficient(wheels, 0, 1)
  local _, cap = grip.circle(0, 0, mu, 1)
  assert(2.50 * grip.tractionScale(cap, 1) == 2.50)
  assert(2.38 * grip.tractionScale(cap, 1) == 2.38)
end
assert(math.abs(0.90 * grip.tractionScale(0.50, 0.90) - 0.50 / 0.70) < 1e-10)
assert(math.abs(0.90 * grip.tractionScale(0.30, 0.90) - 0.30 / 0.70) < 1e-10)
assert(grip.tractionScale(0.50, 0.70) == 1)
assert(math.abs(grip.brakeScale(0.70, 0.56, 1.25) - 1.5625) < 1e-10)
assert(grip.brakeScale(0.70, 0.15, 1) == 2 and grip.brakeScale(0.30, 0.90, 1) == 0.5)
assert(math.abs(grip.stopDistance(50 / 3.6, 0.70) - ${stop(50, 0.7, false)}) < 1e-10)
assert(grip.coefficient({4, 4, 4, 4}, 0.65, 1) == 0.30)
assert(math.abs(grip.coefficient({4, 4, 35, 47}, 0, 1) - 0.575) < 1e-10)
assert(math.abs(grip.coefficient({4, 4, 4, 4}, 0.2, 0.5) - 0.60) < 1e-10)
assert(grip.coefficient({35, 47}, 0.2, 1) == 0.35)
local x, y = grip.cargoVelocity(-0.40 * grip.g, 0, 0, 0, 0.1)
assert(x == 0 and y == 0)
x, y = grip.cargoVelocity(-0.60 * grip.g, 0, 0, 0, 0.1)
assert(x == 0 and y > 0)
x, y = grip.cargoVelocity(0, 0.60 * grip.g, 0, 0, 0.1)
assert(x < 0 and y == 0)
x, y = grip.cargoVelocity(0, 0, x, y, 0.1)
assert(x == 0 and y == 0)
` }).trim().split('\n');
  assert.equal(lines.length, traces.length + distances.length);
  traces.forEach((trace, row) => lines[row].split('\t').map(Number).forEach((value, i) => close(value, replay(trace)[i], 1e-10)));
  distances.forEach(([speed, mu], row) => close(Number(lines[row + traces.length]), stop(speed, mu), 1e-10));
});

test('Lua client starts at stock brakes and learns per model and surface from straight stops', { skip: !process.env.GA_LUA_BIN }, () => {
  const scripts = content(template.defaults, 'en');
  execFileSync(process.env.GA_LUA_BIN, ['-'], { encoding: 'utf8', input: `
${scripts['grip_config.lua']}
assert(GARealGripConfig.passengers and not GARealGripConfig.looseCargo)
assert(load(${JSON.stringify(scripts['grip_model.lua'])}, '@grip_model.lua'))()
local peak, slide, brake = 'fTractionCurveMax', 'fTractionCurveMin', 'fBrakeForce'
local fields = { [peak] = 2.50, [slide] = 2.38, [brake] = 0.55 }
local sameModel = { [peak] = 2.50, [slide] = 2.38, [brake] = 0.65 }
local otherModel = { [peak] = 2.50, [slide] = 2.38, [brake] = 0.55 }
local cars = { [10] = fields, [11] = sameModel, [20] = otherModel }
local sim = { t = 0, rain = 0, pedal = 0, vehicle = 10, speed = 0, y = 0, x = 0, writes = 0, logs = {} }
local thread, onStop, marker
GetHashKey = function(name) return name end
RegisterCommand = function() end
RegisterKeyMapping = function() end
AddEventHandler = function(_, callback) onStop = callback end
CreateThread = function(callback) thread = coroutine.create(callback) end
Wait = coroutine.yield
PlayerPedId = function() return 12 end
GetVehiclePedIsIn = function() return sim.vehicle end
GetEntityModel = function(vehicle) return vehicle == 20 and 'bison' or 'sadler' end
GetPedInVehicleSeat = function() return 12 end
IsThisModelACar = function() return true end
GetVehicleHandlingFloat = function(vehicle, _, key) return cars[vehicle][key] end
SetVehicleHandlingFloat = function(vehicle, _, key, value) cars[vehicle][key] = value; sim.writes = sim.writes + 1 end
DoesEntityExist = function() return true end
GetCurrentResourceName = function() return 'real-grip' end
GetGameTimer = function() return sim.t end
GetEntityVelocity = function() return { x = 0, y = sim.speed } end
GetEntityForwardVector = function() return { x = 0, y = 1 } end
GetEntityCoords = function() return { x = sim.x, y = sim.y, z = 0 } end
GetVehicleNumberOfWheels = function() return 4 end
GetVehicleWheelSurfaceMaterial = function() return 4 end
GetRainLevel = function() return sim.rain end
IsEntityInAir = function() return false end
IsEntityInWater = function() return false end
IsPauseMenuActive = function() return false end
IsControlPressed = function() return false end
HasEntityCollidedWithAnything = function() return false end
GetControlNormal = function() return sim.pedal end
GetVehicleMaxNumberOfPassengers = function() return 0 end
GetGroundZFor_3dCoord = function() return true, 0 end
GetHeadingFromVector_2d = function() return 0 end
DrawMarker = function(_, _, y) marker = y end
GetAspectRatio = function() return 1 end
DrawRect = function() end
print = function(line) table.insert(sim.logs, line) end
assert(load(${JSON.stringify(scripts['real_grip.lua'])}, '@real_grip.lua'))()
local function tick(ms)
  sim.t = sim.t + ms
  local ok, message = coroutine.resume(thread)
  assert(ok, message)
end
tick(0)
tick(50)
assert(sim.writes == 0 and fields[peak] == 2.50 and fields[slide] == 2.38 and fields[brake] == 0.55)
sim.rain = 0.2
tick(50)
assert(math.abs(fields[peak] * 0.90 / 2.50 - 0.50 / 0.70) < 1e-10)
assert(fields[brake] == 0.55)
sim.rain = 0
tick(50)
assert(fields[peak] == 2.50 and fields[slide] == 2.38)

local startSpeed, measured, predicted = ${50 / 3.6}, 20, ${stop(50, 0.7, false)}
local decel = startSpeed ^ 2 / (2 * measured)
local writesBeforeBrake = sim.writes
sim.speed, sim.pedal = startSpeed, 1
tick(300)
assert(fields[brake] == 0.55 and sim.writes == writesBeforeBrake, 'first brake must leave stock handling alone')
assert(math.abs(marker - predicted) < 1e-10)
for i = 1, 60 do
  local t = math.min(i * 0.05, startSpeed / decel)
  sim.speed = math.max(0, startSpeed - decel * t)
  sim.y = startSpeed * t - decel * t ^ 2 / 2
  tick(50)
  assert(fields[brake] == 0.55)
end
assert(#sim.logs == 1 and sim.logs[1]:find('start_kmh=50.0 mu=0.700 predicted_m=14.05 measured_m=20.00', 1, true))
assert(sim.logs[1]:find('brake_scale=1.000 full_pedal=true', 1, true))
assert(fields[brake] == 0.55)

sim.pedal, sim.vehicle = 0, 0
tick(50)
sim.vehicle, sim.speed, sim.pedal = 10, startSpeed, 1
tick(50)
local learned = fields[brake] / 0.55
assert(math.abs(learned - measured / predicted) < 1e-10, 're-entry must reuse the measured correction')
assert(math.abs(decel * learned - 0.70 * GARealGripModel.g) < 1e-10)
sim.x, sim.speed = 1, 0
tick(50)
assert(#sim.logs == 1)

sim.speed, sim.rain, sim.pedal = startSpeed, 0.2, 0
tick(50)
sim.pedal = 1
tick(50)
assert(fields[brake] == 0.55 and fields[peak] ~= 2.50, 'an unmeasured surface must start at stock brakes')
fields[slide] = 1.9
sim.vehicle = 0
tick(50)
assert(fields[brake] == 0.55 and fields[peak] == 2.50 and fields[slide] == 1.9)

sim.vehicle, sim.rain = 20, 0
tick(50)
assert(otherModel[brake] == 0.55, 'another model must start at stock brakes')
sim.vehicle = 11
tick(50)
assert(math.abs(sameModel[brake] - 0.65 * learned) < 1e-10, 'same model must use the scale with its own stock force')
onStop('real-grip')
assert(sameModel[brake] == 0.65 and sameModel[peak] == 2.50 and sameModel[slide] == 2.38)
` });
});

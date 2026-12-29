// Run from the candidate with an unmodified baseline checkout as argument.
// Feed both runtime wrappers the same solver output. This isolates contact,
// forecast and runway logic from solver and renderer cost.
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

assert(process.argv[2], 'Pass the baseline aster-coast-source directory');
const current = fileURLToPath(new URL('../../', import.meta.url));
async function load(base) {
  const dir = resolve(base, 'src/fdm');
  const source = await readFile(resolve(dir, 'ac07-runtime.js'), 'utf8');
  const imports = source.slice(0, source.indexOf('const url='));
  assert.match(imports, /ac07-bridge\.js/);
  assert.match(imports, /ac07-assist\.js/);
  assert.match(imports, /world-frame\.js/);
  const fixture = `import {toProjected} from '${pathToFileURL(resolve(dir, '../data/world-frame.js'))}';
    const createAc07Assist = () => null;
    const createCivilianFdmBridge = async () => ({
      initialize: () => ({}), dispose() {}, step: cmd => cmd.sample
    });`;
  const code = Buffer.from(fixture + source.slice(imports.length)).toString('base64');
  const {createRuntime} = await import('data:text/javascript;base64,' + code);
  const state = {phase:'airborne'};
  return {state, runtime:await createRuntime(state, world, {})};
}

const air = {x:0, z:0, heading:0, runwayWidth:30, runwayLength:900, slope:0, id:'test', name:'Test'};
let obstacleX, obstacleZ, terrain, probes;
const world = {
  nearestAirfield: () => air,
  terrainHeight(x, z) {
    probes++;
    if (terrain === 1) return 10 + .2 * Math.sin(x * .2);
    if (terrain === 2 && z < 0) return 140;
    return terrain === 3 ? 0 : 10;
  },
  inAirfield: (x, z) => Math.abs(x) < 20 && Math.abs(z) < 480,
  onRunway: (x, z) => Math.abs(x) < 15 && Math.abs(z) < 450
};
function obstacleTop(x, z) {
  return Math.abs(x - obstacleX) < 1 && Math.abs(z - obstacleZ) < 10 ? 60 : -Infinity;
}
let seed = 42;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
function sample(i) {
  const b = i % 12;
  let x = b === 9 ? 11000 + random() * 1300 : (random() - .5) * (b === 2 ? 20 : 40);
  let z = (random() - .5) * 1800;
  let y = b === 0 ? 500 : b === 2 ? 11.255 + .08 : b === 3 ? 10 + random() : 11 + random() * 58;
  if (b === 1) { x = 0; z = 220; y = 11.5 + random() * 20; }
  return {
    terrain:b === 4 ? 1 : b === 5 ? 2 : b === 6 ? 3 : 0,
    obstacleX:b === 7 ? x + 5.34 : 5000, obstacleZ:z - random() * 210, obstacleTop,
    sample:{
      x, z, y, heading:0, vx:0, vz:-39, vertical:b === 2 ? 0 : -random() * 3,
      phase:'airborne', wow:b === 6 || b === 8, iasKnots:b === 10 ? 44 : 80,
      tas:39, groundSpeed:39, alpha:0, roll:b === 11 ? random() - .5 : 0,
      pitch:0, rpm:100, time:1
    }
  };
}
function replay({runtime, state}, cmd) {
  ({terrain, obstacleX, obstacleZ} = cmd);
  // Each case is independent. A prior ground sample suppresses creation of a
  // persistent touchdown record when testing water and off-runway contact.
  Object.assign(state, {
    phase:'airborne', x:0, y:0, z:0, vertical:-1, departed:true, time:0,
    collided:false, crashes:0, warning:'', propPhase:0, maxAlt:0, wow:true
  });
  return runtime.step(state, cmd, 1/60);
}
const builds = await Promise.all([load(process.argv[2]), load(current)]);
const counts = [0, 0], outcomes = {};
const cases = 12000;
for (let i = 0; i < cases; i++) {
  const cmd = sample(i);
  const [before, after] = builds.map((build, j) => {
    probes = 0;
    const state = replay(build, cmd);
    counts[j] += probes;
    return state;
  });
  assert.deepEqual(after, before, 'Frame mismatch in case ' + i);
  const label = before.warning || 'clear';
  outcomes[label] = (outcomes[label] || 0) + 1;
}
builds.forEach(({runtime}) => runtime.dispose());
assert.equal(Object.keys(outcomes).length, 8);
assert(counts[1] < counts[0], 'Expected fewer terrain probes');
console.log(JSON.stringify({cases, outcomes, terrainProbes:counts}));

// Optional slower check. Compare both campaign engines on every tick of the
// same live accessible AC-07 and J-12 streams, including an optional beacon.
if (process.argv.includes('--missions')) {
  const base = pathToFileURL(resolve(process.argv[2], 'src/story/campaign-engine.js'));
  const {createCampaignEngine} = await import(base);
  const {f, w, campaign, dep, createRuntime} = await import('../native-fdm/native-harness.mjs');
  const {createAccessibleController} = await import('../../src/core/accessible-command.js');
  const {pilotCommand} = await import('../../src/core/pilot-command.js');
  const {pilot} = await import('../../tests/campaign-pilot.mjs');
  for (const index of [1, 2]) {
    const previous = createCampaignEngine(w);
    const {day, leg} = campaign.legs[index];
    const before = {...previous.newCampaign(), day, leg};
    const after = {...campaign.newCampaign(), day, leg};
    const {departure, recommendedAircraft:aircraft, weather} = campaign.currentMission(after);
    const mode = 'accessible', state = f.spawn({departure, aircraft, mode});
    const runtime = aircraft === 'prop'
      ? await createRuntime(Object.assign(state, {physicsMode:mode}), w, dep)
      : null;
    try {
      const fly = pilot(f.airfields, w.terrainHeight, departure, aircraft);
      const control = createAccessibleController(name => w.aircraftProfiles[name]);
      assert.deepEqual(campaign.startSortie(after, {aircraft}), previous.startSortie(before, {aircraft}));
      assert.deepEqual(campaign.updateSortie(after, state), previous.updateSortie(before, state));
      let result;
      for (let i = 0; i < 60 * 2200; i++) {
        const cmd = {...f.environmentCommand(state, {weather}), ...control(state, pilotCommand(fly(state)))};
        (runtime || f).step(state, cmd, 1/60);
        result = campaign.updateSortie(after, state);
        assert.deepEqual(result, previous.updateSortie(before, state));
        assert.deepEqual(after, before);
        assert(!result.failed, result.reason);
        if (result.legCompleted) break;
      }
      assert(result.legCompleted, 'No verified receipt');
      console.log(JSON.stringify(result.record));
    } finally {
      runtime?.dispose();
    }
  }
}

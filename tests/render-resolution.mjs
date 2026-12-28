/**
 * WORLD-01 regression: test the shipped visual bundle's resize method and
 * the actual wrapper's resize method against the same simulated renderer.
 * Run from repository root: node tests/render-resolution.mjs [runtime-dir]
 * This is a pure source/function unit test, not a WebGL or physical FPS test.
 */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../', import.meta.url));
const runtime = process.argv[2] ? path.resolve(process.argv[2]) : fs.readdirSync(repo)
  .filter(n => /^runtime-v\d+$/.test(n) && fs.existsSync(path.join(repo, n, 'world-render-resolution.js')))
  .sort((a, b) => Number(b.slice(9)) - Number(a.slice(9)))
  .map(n => path.join(repo, n))[0];
assert(runtime, 'No runtime containing the WORLD-01 wrapper was found');

const wrapperSource = fs.readFileSync(path.join(runtime, 'world-render-resolution.js'), 'utf8');
const baseImport = wrapperSource.match(/import\s*\{\s*WebGLView\s+as\s+BaseWebGLView\s*\}\s*from\s*['"](\.\/[^'"]+)['"]\s*;/);
assert(baseImport, 'The wrapper must extend the existing named WebGLView export');
const baseSource = fs.readFileSync(path.join(runtime, baseImport[1]), 'utf8');
// Extract the genuine shipped resize implementation; fail closed if its
// source shape or export contract changes (future upstream changes need review).
assert(baseSource.includes('as WebGLView}'), 'Expected WebGLView named export absent');
const start = baseSource.indexOf('resize(){let e=Math.max(1,innerWidth),t=Math.max(1,innerHeight);this.camera.aspect=e/t');
const end = baseSource.indexOf('}setQuality(e)', start);
assert(start >= 0 && end > start, 'Expected original resize source not found');
const baseMethod = baseSource.slice(start, end + 1);
const executableWrapper = wrapperSource.replace(baseImport[0], '').replace(/\bexport\s+/g, '');
const original = '({' + baseMethod + '}).resize';
const wrapped = 'class BaseWebGLView{' + baseMethod + '}\n' + executableWrapper + '\nWebGLView.prototype.resize';

function run(code, config) {
  let result, pixelRatio = 1, width = 1, height = 1, ratioCalls = 0, projectionUpdates = 0;
  const view = {
    camera: {
      aspect: NaN,
      updateProjectionMatrix() { projectionUpdates += 1; },
    },
    renderer: {
      getPixelRatio() { return pixelRatio; },
      setPixelRatio(ratio) {
        ratioCalls += 1;
        pixelRatio = ratio;
        // Models the bundled Three.js behavior: setPixelRatio invokes
        // setSize(current width,current height,false) immediately.
        this.setSize(width, height, false);
      },
      setSize(w, h, style) {
        assert.equal(style, false, 'Canvas CSS sizing must remain managed by the original page');
        width = w; height = h;
        result = { dpr: pixelRatio, width: Math.floor(w * pixelRatio), height: Math.floor(h * pixelRatio) };
      },
    },
    settings: { quality: config.quality },
    detail: config.detail,
    interactiveLite: config.interactiveLite,
    software: config.software,
    renderScale: config.scale,
  };
  vm.runInNewContext(code, { innerWidth: config.width, innerHeight: config.height, devicePixelRatio: config.dpr, Math }).call(view);
  assert.equal(projectionUpdates, 1, 'The original projection update must happen exactly once');
  assert.equal(view.camera.aspect, config.width / config.height, 'Camera aspect changed');
  return { ...result, ratioCalls };
}

const sizes = [[320,180],[568,320],[667,320],[844,390],[932,430],[1280,720],[1440,900],[1920,1080],[3840,2160]];
const dprs = [.5,1,1.25,2,3,4];
let checks = 0;
for (const [width,height] of sizes) for (const dpr of dprs) for (const software of [true,false]) for (const quality of ['low','auto','medium','high']) for (const scale of [.35,.55,.68,1]) {
  const config = { width,height,dpr,software,quality,scale,interactiveLite:['low','auto'].includes(quality),detail:quality === 'auto' ? 'low' : quality };
  const before = run(original, config), after = run(wrapped, config);
  const key = JSON.stringify(config);
  // The test oracle uses the independent written requirement, not the wrapper's exported helper.
  const maxDensity = software ? .60 : .72, maxPixels = software ? 180000 : 240000;
  const floor = Math.min(dpr, maxDensity, Math.sqrt(maxPixels / (width*height)));
  const expected = quality === 'low' ? Math.max(before.dpr, floor) : before.dpr;
  assert.equal(after.dpr, expected, `wrong effective DPR: ${key}`);
  assert.equal(after.width, Math.floor(width * expected), `wrong backing width: ${key}`);
  assert.equal(after.height, Math.floor(height * expected), `wrong backing height: ${key}`);
  if (quality !== 'low' || expected === before.dpr) {
    assert.deepEqual(after, before, `unexpected non-Low or already-sufficient buffer change: ${key}`);
  } else {
    assert(after.dpr <= dpr, `device DPR exceeded: ${key}`);
    assert(after.dpr <= maxDensity, `effective density cap exceeded: ${key}`);
    assert(after.width * after.height <= maxPixels, `pixel area cap exceeded: ${key}`);
    assert.equal(after.ratioCalls, before.ratioCalls + 1, `wrapper did more than one additional resize: ${key}`);
  }
  checks += 1;
}
assert.equal(checks, 1728);
// Explicit Low on a capable non-interactive GPU must retain original behavior.
for (const [width,height] of sizes) for (const software of [true,false]) {
  const config = {width,height,dpr:2,software,quality:'low',scale:1,interactiveLite:false,detail:'low'};
  assert.deepEqual(run(wrapped,config),run(original,config),'non-interactive Low changed');
}
console.log(`WORLD-01: ${checks} bounded resolution cases PASS; 18 non-interactive Low cases PASS; Auto/Medium/High unchanged; original projection and CSS sizing preserved.`);

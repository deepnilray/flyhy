import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {LOCAL_PHOTOS,chooseLocalPhoto,localPhotoSize} from '../src/data/coastal-render-contract.js';
import {toWorld} from '../src/data/world-frame.js';
const p=(e,n)=>toWorld(e,n),h=p(486288,7569949),w=p(423200,7538000),l=p(440000,7556000);
for(const q of ['low','medium']){assert.equal(chooseLocalPhoto(h,'leknes',q),'leknes');assert.equal(chooseLocalPhoto(h,'helle',q),'leknes');assert.equal(chooseLocalPhoto(w,'leknes',q),'reine');assert.equal(chooseLocalPhoto(l,'leknes',q),'leknes');}
for(const q of ['high','ultra']){assert.equal(chooseLocalPhoto(h,'leknes',q),'helle');assert.equal(chooseLocalPhoto(w,'leknes',q),'reine');assert.equal(chooseLocalPhoto(l,'leknes',q),'leknes');assert.equal(localPhotoSize('helle',q),1600);}
assert.equal(chooseLocalPhoto(p(475500,7570000),'leknes','high'),'leknes');
assert.equal(chooseLocalPhoto(p(475500,7570000),'helle','high'),'helle');
assert.equal(chooseLocalPhoto(p(473800,7570000),'helle','high'),'leknes');
assert.equal(chooseLocalPhoto(null,'helle','high'),'leknes');
const file=fs.readFileSync(new URL('../src/data/coast-assets/helle-sentinel2-relief.webp',import.meta.url));assert.equal(file.byteLength,856402);assert.equal(crypto.createHash('sha256').update(file).digest('hex'),'682771a006ad078a68f6a070b6c58ba5dd204ed6ba7f1125d6ca6bb94169eabe');
assert.equal(LOCAL_PHOTOS.helle.kind,2);assert.equal(LOCAL_PHOTOS.helle.native,1600);
console.log('PASS Helle measured crop integrity, High-only region selection, enter/exit hysteresis, and unchanged Low/Medium/Reine/Leknes policy');

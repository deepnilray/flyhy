import assert from 'node:assert/strict';
import {solarChromaticity} from '../source-v19/sky-radiance.js';
let previous=Infinity,maxLumaDelta=0,checks=0;
for(let i=0;i<=9000;i++){
 const elevation=Math.sin(i/100*Math.PI/180),rgb=solarChromaticity(elevation);assert(rgb.every(x=>Number.isFinite(x)&&x>0));const rb=rgb[0]/rgb[2];assert(rb<=previous+1e-8);previous=rb;
 maxLumaDelta=Math.max(maxLumaDelta,Math.abs(rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722-1));checks++;
}
assert(maxLumaDelta<1e-12);console.log(JSON.stringify({checks,maxLumaDelta}));

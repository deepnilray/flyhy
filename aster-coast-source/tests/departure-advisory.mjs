import assert from 'node:assert/strict';
import {departureAdvisory} from '../src/core/departure-advisory.js';
const base={aircraft:'prop',phase:'airborne',warning:'PULL UP',departed:true,time:20,near:8,vertical:3,vx:0,vz:-45,x:0,z:0};
const flat={surfaceHeight:()=>5,obstacleTop:()=>-Infinity};
assert.equal(departureAdvisory(base,flat,16),true);
for(const s of [{...base,near:1},{...base,vertical:-1},{...base,stall:true},{...base,warning:'TERRAIN AHEAD'},{...base,physicsMode:'full'},{...base,departed:false},{...base,time:75}])assert.equal(departureAdvisory(s,flat,16),false);
assert.equal(departureAdvisory(base,{surfaceHeight:(_,z)=>z<-50?18:5},16),false);
assert.equal(departureAdvisory(base,{surfaceHeight:()=>5,obstacleTop:(x,z)=>x>5&&z<-25?25:-Infinity},16),false);
assert.equal(base.warning,'PULL UP');console.log('PASS display-only departure caution; genuine positive terrain/obstacle threat remains PULL UP')

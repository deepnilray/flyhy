import {createStoryUI} from './story-ui.js';
const report=await fetch('./report.json').then(r=>r.json()),mission=report.flight.mission;
const state={status:'ready',completed:[]}; const ui=createStoryUI({engine:{currentMission:()=>mission,legs:Array(8),navigationTarget:()=>({x:0,z:0,d:44800,type:'route'})},store:{state},flight:{worldToProjected:()=>({east:0,north:0})}});
const get=id=>document.getElementById(id); const mode=new URLSearchParams(location.search).get('mode')||'menu';
document.body.dataset.running='false';
get('start').disabled=false;
if(mode==='loading'){get('loading-text').textContent='Verifying terrain 75 / 140';document.querySelector('.load-stage-label').textContent='VALIDATING TERRAIN';document.querySelector('.load-count').textContent='75 / 140 TILES';get('loadingCinema').dataset.progress='determinate';get('loadingCinema').style.setProperty('--load-progress','54%')}
else {get('loading').hidden=true;get('scene').style.background='linear-gradient(180deg,#405662,#87989c 46%,#25383e 47%,#0c1d24)'}
if(mode==='hud'){document.body.dataset.running='true';ui.setRunning(true);get('start').hidden=true;get('pause').disabled=false;get('reset').disabled=false;const vals={'ias':'72','hdg':'262','alt':'667','vs':'+019','trim-state':'0%','pitch-readout':'+11°','bank-readout':'L13°','phase':'CLIMB','power':'82%','story-cue-route':'ENLK · 44.8 km','story-cue-info':'259° · DAY 1'};for(const [id,v] of Object.entries(vals))get(id).textContent=v;get('pilot-cue').hidden=false;get('pilot-cue').textContent='CLIMB TO CRUISE';get('cockpit-controls-visible').checked=true}
window.fixtureReady=true;

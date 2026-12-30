import {readFile,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {createManualInceptors} from '../../src/core/manual-flight-input.js';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const read=n=>readFile(new URL('../../'+n,import.meta.url),'utf8');
const html=(await read('index.html')).replace(/<script[^>]*>.*?<\/script>/gs,'').replace(/<link[^>]*>/g,'');
const css=await read('src/style.css'),input=await read('src/core/manual-flight-input.js');
const browser=await chromium.launch({executablePath:'/tmp/aster-chromium/extracted/usr/lib/chromium/chromium-headless-shell',headless:true,args:['--no-sandbox','--disable-gpu']});
const data=[];
const ctx=await browser.newContext({viewport:{width:1280,height:720},hasTouch:false});let page=await ctx.newPage();
await page.setContent(html);await page.addStyleTag({content:css});
await page.evaluate(async input=>{window.pad=null;Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]});const m=await import('data:text/javascript;charset=utf-8,'+encodeURIComponent(input));window.I=m.createTraditionalInput(document);document.body.dataset.running='true';document.querySelector('#loading').hidden=true;},input);
const readCommand=()=>page.evaluate(()=>I.read());
for(const [key,axis,sign] of [['KeyW','pitch',-1],['KeyS','pitch',1],['KeyA','roll',-1],['KeyD','roll',1],['KeyQ','rudder',-1],['KeyE','rudder',1]]){
 await page.keyboard.down(key);let held;for(let k=0;k<6;k++)held=await readCommand();
 assert(Math.sign(held[axis])===sign&&Math.abs(held[axis])<.21);await page.keyboard.up(key);
 let released;for(let k=0;k<8;k++)released=await readCommand();assert.equal(released[axis],0);data.push({key,held:held[axis],released:released[axis]});
}
await page.keyboard.down('Shift');let p=await readCommand();assert.equal(p.powerNudge,.05);assert.equal(p.throttle,1);await page.keyboard.up('Shift');assert.equal((await readCommand()).throttle,0);
await page.keyboard.press('BracketRight');assert.equal((await readCommand()).trim,1);assert.equal((await readCommand()).trim,0);
await page.keyboard.press('KeyF');assert.equal((await readCommand()).flapsToggle,true);assert.equal((await readCommand()).flapsToggle,false);
await page.keyboard.down('Comma');p=await readCommand();assert.equal(p.leftBrake,1);assert.equal(p.rightBrake,0);await page.keyboard.up('Comma');
await page.keyboard.down('Period');p=await readCommand();assert.equal(p.leftBrake,0);assert.equal(p.rightBrake,1);await page.keyboard.up('Period');
await page.keyboard.down('KeyD');await readCommand();await page.evaluate(()=>window.dispatchEvent(new Event('blur')));assert.equal((await readCommand()).roll,0);await page.keyboard.up('KeyD');
await page.keyboard.down('KeyD');assert((await readCommand()).roll>0);await page.keyboard.up('KeyD');await page.evaluate(()=>I.releaseAll());
await page.evaluate(()=>{pad={index:0,id:'test-pad',connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:16},()=>({value:0,pressed:false}))};I.read();pad.axes=[.4,-.5,0,0]});
p=await readCommand();assert(p.roll>0&&p.pitch<0);await page.evaluate(()=>I.releaseAll());p=await readCommand();assert.equal(p.roll,0);assert.equal(p.pitch,0);
await page.evaluate(()=>{pad.axes=[0,0,0,0];I.read();pad.axes=[-.5,.4,0,0]});p=await readCommand();assert(p.roll<0&&p.pitch>0);
await ctx.close();
// Actual touch-shaped browser event dispatch; no claim of physical Android sampling.
const touch=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true});page=await touch.newPage();await page.setContent(html);await page.addStyleTag({content:css});
await page.evaluate(async input=>{const m=await import('data:text/javascript;charset=utf-8,'+encodeURIComponent(input));window.I=m.createTraditionalInput(document);document.body.dataset.running='true';document.querySelector('#loading').hidden=true;},input);
const touchData=await page.evaluate(()=>{
 const stick=document.querySelector('[data-joystick]'),throttle=document.querySelector('[data-throttle]'),rud=document.querySelector('[data-rudder]');const a=stick.getBoundingClientRect(),b=throttle.getBoundingClientRect(),d=rud.getBoundingClientRect();
 const send=(el,ev,id,x,y)=>el.dispatchEvent(new PointerEvent(ev,{pointerId:id,button:0,pointerType:'touch',clientX:x,clientY:y,bubbles:true,cancelable:true}));
 send(stick,'pointerdown',1,a.left+a.width*.72,a.top+a.height*.63);send(throttle,'pointerdown',2,b.left+b.width*.5,b.top+b.height*.2);send(rud,'pointerdown',3,d.left+d.width*.75,d.top+d.height*.5);
 const mixed=I.read();send(stick,'pointercancel',1,0,0);send(throttle,'pointerup',2,0,0);send(rud,'pointercancel',3,0,0);const centered=I.read();return{mixed,centered};
});
assert(touchData.mixed.roll>0&&touchData.mixed.pitch>0&&touchData.mixed.rudder>0&&Math.abs(touchData.mixed.throttleSet-.8)<.001);
assert.equal(touchData.centered.roll,0);assert.equal(touchData.centered.pitch,0);assert.equal(touchData.centered.rudder,0);assert(!Object.hasOwn(touchData.centered,'throttleSet'));await touch.close();await browser.close();
function run(dt){const c=createManualInceptors();let r;for(let i=0;i<.4/dt;i++)r=c.sample({held:new Set(['right','pull'])},dt);return r}
assert(Math.abs(run(1/60).roll-run(1/120).roll)<1e-10);
await writeFile(new URL('./manual-flight-input-browser-result.json',import.meta.url),JSON.stringify({keyboard:data,touch:touchData,frameRateInvariant:true,focusRelease:true,padRearm:true,differentialBrakes:true,trimTap:true,flapsEdge:true},null,2)+'\n');
console.log('PASS independent real-browser WASD/QE gradual deflection, release/blur, power, trim, flap, differential brake, standard pad rearm, touch pointer independence and fixed-step invariance',JSON.stringify(data),JSON.stringify(touchData));

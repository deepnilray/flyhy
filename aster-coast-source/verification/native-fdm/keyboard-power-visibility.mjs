import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,writeFile} from 'node:fs/promises';
import {f,w,dep,createRuntime} from './native-harness.mjs';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const read=n=>readFile(new URL('../../'+n,import.meta.url),'utf8');
const html=(await read('index.html')).replace(/<script[^>]*>.*?<\/script>/gs,'').replace(/<link[^>]*>/g,'');
const css=await read('src/style.css'),hud=await read('src/ui/hud.js'),input=await read('src/core/input.js');
const browser=await chromium.launch({executablePath:'/tmp/aster-chromium/extracted/usr/lib/chromium/chromium-headless-shell',headless:true,args:['--no-sandbox','--disable-gpu']});
const configs=[{width:1280,height:720,hasTouch:false},{width:568,height:320,hasTouch:false},{width:844,height:390,hasTouch:true},{width:390,height:844,hasTouch:true}],arr=[];
for(const {width,height,hasTouch} of configs){
 const context=await browser.newContext({viewport:{width,height},hasTouch,isMobile:hasTouch,deviceScaleFactor:1});const page=await context.newPage();
 await page.setContent(html);await page.addStyleTag({content:css});
 await page.evaluate(async({hud,input})=>{const h=await import('data:text/javascript;charset=utf-8,'+encodeURIComponent(hud));const i=await import('data:text/javascript;charset=utf-8,'+encodeURIComponent(input));window.H=h.createHUD();window.I=i.createInput(document);H.ready();H.setRunning(true);},{hud,input});
 // Actual production keyboard keydown with real browser events, fed to actual original AC-07 engine.
 const st=f.spawn({aircraft:'prop',departure:'airport',mode:'full'});st.physicsMode='full';
 const rt=await createRuntime(st,w,dep);
 const metric={speedKind:'IAS',speedKnots:0,altitudeFeet:0,headingDeg:0,verticalFpm:0};
 await page.keyboard.down('Shift');
 const first=await page.evaluate(()=>I.read());rt.step(st,{weather:'clear',...first},1/60);
 for(let k=0;k<60;k++)rt.step(st,{weather:'clear',throttle:1},1/60);
 await page.keyboard.up('Shift');
 const release=await page.evaluate(()=>I.read());rt.step(st,{weather:'clear',...release},1/60);
 const state=structuredClone(st);rt.dispose();
 assert(state.throttle>.6 && state.throttle<.75);
 const result=await page.evaluate(({state,metric})=>{H.update(state,metric,{paused:false});const k=document.querySelector('.keyboard-power-status'),p=document.querySelector('#power'),box=document.querySelector('#cockpit-controls-visible');
 const visible=e=>!!e.getClientRects().length&&getComputedStyle(e).display!=='none';
 const rect=e=>{const r=e.getBoundingClientRect();return{x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height}};
 const first={keyboard:visible(k),touch:visible(p),text:k.querySelector('output').textContent,touchText:p.textContent,box:rect(k)};
 box.checked=true;const checked={keyboard:visible(k),touch:visible(p)};
 return{first,checked,coarse:matchMedia('(pointer:coarse)').matches};
 },{state,metric});
 assert.equal(result.first.text,Math.round(state.throttle*100)+'%');assert.equal(result.first.touchText,result.first.text);
 assert.equal(result.first.keyboard,!hasTouch);assert.equal(result.first.touch,hasTouch);
 assert.equal(result.checked.keyboard,false);assert.equal(result.checked.touch,true);
 if(!hasTouch)assert(result.first.box.x>=0&&result.first.box.y>=0&&result.first.box.right<=width&&result.first.box.bottom<=height);
 arr.push({width,height,hasTouch,actualThrottle:state.throttle,...result});await context.close();
}
await browser.close();await writeFile(new URL('./keyboard-power-visibility-result.json',import.meta.url),JSON.stringify(arr,null,2)+'\n');console.log(JSON.stringify(arr,null,2));

// Preserve the legacy briefing camera and radio cues after the new pre-render.
// A missing WebGL camera must never prevent an available film from playing.
import {createOpeningFilm} from '../aster-coast-source/src/story/opening-film.js';
import {directorCuts} from '../aster-coast-source/src/story/directors-cuts.js';
import {sceneFilms} from '../aster-coast-source/src/story/offline-media.js';

export function createDirectorPlayer(){
 let current=null;
 function play(key,done){
  const cut=key==='reunion'?sceneFilms.epilogue:directorCuts[key];
  if(!cut){done('error');return}
  const media={...cut,src:'aster-coast/'+cut.src};
  if(cut.captions)media.captions='aster-coast/'+cut.captions;
  let completed=false;
  function finish(reason){
   if(completed)return;
   completed=true;
   const player=current;
   current=null;
   player?.dispose();
   done(reason);
  }
  try{
   current=createOpeningFilm(document,media);
   if(!current.show(finish))finish('error');
  }catch(error){console.warn('Film unavailable',key,error);finish('error')}
 }
 return {play,get active(){return !!current},get snapshot(){return current?.snapshot()??null}};
}

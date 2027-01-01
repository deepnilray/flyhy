const heading=h=>String(Math.round((h*180/Math.PI+360)%360)%360).padStart(3,'0');
export function updateFreeFlightAutopilotButton(button,info){
 const cruise=info.kind==='cruise',done=info.phase==='complete';
 // Show cruise hold only when the aircraft is eligible or engaged.
 // The existing one-shot AC-07 demonstration keeps its original visibility.
 button.dataset.kind=info.kind??'';
 button.hidden=!info.allowed||(!info.available&&!info.enabled&&!done);
 button.disabled=!info.enabled&&!info.available;
 button.textContent=info.enabled?'AP ON':cruise?'AP HOLD':done?'AP DONE':'AP DEMO';
 button.setAttribute('aria-pressed',String(info.enabled));
 if(cruise){
  const target=info.target;
  button.title=info.enabled&&target?'Holding heading '+heading(target.heading)+'°, altitude '+Math.round(target.altitude*3.28084)+' ft. Manual controls disengage.':info.available?'Hold current heading, altitude and speed.':'Cruise hold is available after the aircraft is stable in flight, clear of terrain.';
 }else button.title=info.enabled?'Disengage autopilot. Manual flight input also disengages it.':'Demonstration available in Free Flight only: AC-07, Full physics, clear weather, before departure at Helle. Restart the flight if unavailable.';
 button.setAttribute('aria-label',button.title);
}

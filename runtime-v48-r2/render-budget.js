// Budget only the scene buffer. The map, flight instruments, inputs and
// simulator retain their native resolution and update cadence.
export function constrainedDevice(query,device,quality,software=false) {
  if(quality!=='auto'&&quality!=='low')return false
  if(query.get('budget')==='native')return false
  const memory=Number(device.deviceMemory)
  return query.get('budget')==='4gb'||software||(memory>0&&memory<=4)
}

export function bufferRatio(width,height,ratio,limit){
  return Math.min(ratio,Math.sqrt(limit/(Math.max(1,width)*Math.max(1,height))))
}

// Use the actual target canvas for capability detection. Never create a
// throwaway WebGL context, or load the 3D asset bundle after a null result.
export function primeContext(canvas,query,device,quality){
  if(!constrainedDevice(query,device,quality))return true
  try{return !!canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'low-power'})}
  catch{return false}
}

export function installBudget(view,query,device,viewport){
  const renderer=view.renderer
  if(!renderer)return
  const state={active:false,maxPixels:0,slow:0,healthy:0}
  const original=view.resize
  function enabled(){return constrainedDevice(query,device,view.settings.quality,view.software)}
  function clampBuffer(){
    const current=renderer.getPixelRatio()
    const next=bufferRatio(viewport.innerWidth,viewport.innerHeight,current,state.maxPixels)
    if(next<current-1e-8)renderer.setPixelRatio(next)
  }
  function resize(){
    original.call(view)
    state.active=enabled()
    if(!state.active){state.maxPixels=state.slow=state.healthy=0;return}
    state.maxPixels||=view.software?180000:320000
    clampBuffer()
  }
  view.resize=resize
  view.drawBudget=state
  view.sampleFrameRate=fps=>{
    if(!state.active||!Number.isFinite(fps))return
    const target=view.software?15:30
    state.slow=fps<target*.76?state.slow+1:0
    state.healthy=fps>=target*.96?state.healthy+1:0
    const old=state.maxPixels
    if(state.slow>=2){
      state.maxPixels=Math.max(view.software?96000:144000,Math.floor(old*.72))
      state.slow=0
    }
    if(state.healthy>=6){
      state.maxPixels=Math.min(view.software?180000:320000,Math.ceil(old*1.15))
      state.healthy=0
    }
    if(state.maxPixels<old)clampBuffer()
    if(state.maxPixels>old)resize()
  }
  if(enabled()){
    state.active=true
    state.maxPixels=view.software?180000:320000
    clampBuffer()
  }
}

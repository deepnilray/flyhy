// Optional live inspection. Only reads the renderer counters at HUD cadence.
const number=new Intl.NumberFormat('en-US')
export function drawLines(view){
  const c=view.terrainDrawStats, b=view.renderer, canvas=b?.domElement||view.canvas
  if(!canvas)return ''
  const pixel=canvas.width+' × '+canvas.height
  if(!b){
    const lines=['Canvas 2D   '+pixel]
    if(c?.kind==='canvas')lines.push('Terrain quads   '+number.format(c.quads),
      'Samples skipped   '+number.format(c.skipped)+' / '+number.format(c.samples+c.skipped))
    return lines.join('\n')
  }
  const info=b.info.render
  const rows=['WEBGL 2   '+pixel,number.format(info.triangles)+' triangles · '+info.calls+' draws']
  if(c&&c.candidates&&c.frame===info.frame){
    const pct=Math.round(100*c.rejected/c.candidates)
    rows.push('Terrain saved   '+pct+'%', 'Outside view   '+number.format(c.rejected-c.ridgeRejected),
      'Behind ridges   '+number.format(c.ridgeRejected))
  }else rows.push(c?'Terrain pass pending':'Extra culling off')
  return rows.join('\n')
}
export function createMeter(active) {
  if(!active)return ()=>{}
  const panel=document.createElement('output')
  panel.setAttribute('aria-label','Render statistics')
  panel.setAttribute('aria-live','off')
  panel.id='renderMeter'
  panel.hidden=true
  document.body.append(panel)
  return (view,visible)=>{
    panel.hidden=!visible
    if(!visible)return
    const value=drawLines(view)
    if(panel.textContent!==value)panel.textContent=value
  }
}

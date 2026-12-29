// Canvas fallback. In the original perspective projection, horizontal
// displacement grows with depth and px divides it back out. All 24 rows
// therefore share the same screen-space column boundaries before bank.
const count=42
const row=()=>Array.from({length:count+1},()=>({px:0,py:0,x:0,z:0,y:0,kind:0}))
const dayFog=[.61,.63,.62],nightFog=[.12,.17,.24],duskFog=[.38,.43,.56]
const dayGain=[1,1,1],nightGain=[.24,.3,.4],duskGain=[.54,.57,.7]
const lake=[.025,.083,.119]

// Inverse-rotate the padded viewport corners about the horizon, so
// banking never exposes a hole. Coordinates here are CSS pixels. Keep
// extra room for antialiasing and the canvas backing store rounding.
export function windowBounds(w,h,origin,angle,pad){
  const c=Math.cos(angle),s=Math.sin(angle)
  const rx=Math.abs(c)*(w/2+pad)+Math.abs(s)*(h/2+pad)
  const ry=Math.abs(s)*(w/2+pad)+Math.abs(c)*(h/2+pad)
  const mid=h/2-origin
  const width=1.4*w*.64*.76
  const toIndex=x=>(x/width+1)*count/2
  const first=Math.max(0,Math.floor(toIndex(s*mid-rx)))
  const last=Math.min(count,Math.ceil(toIndex(s*mid+rx)))
  return {first,last,top:c*mid-ry,bottom:c*mid+ry}
}

export function createCanvasTerrain(elevation,surface,shade,smooth,enabled){
  let prev=row(),curr=row()
  const stats={kind:'canvas',samples:0,skipped:0,quads:0,vertical:0}
  function draw(ctx,state,w,h,horizon,sin,cos,night,dusk,scale){
    const {first,last,top,bottom}=enabled?
      windowBounds(w,h,horizon,state.roll*.18,3/scale):
      {first:0,last:count,top:-Infinity,bottom:Infinity}
    const fog=night?nightFog:dusk?duskFog:dayFog
    const gain=night?nightGain:dusk?duskGain:dayGain
    const f=h*.76
    stats.samples=stats.skipped=stats.quads=stats.vertical=0
    for(let dist=18000;dist>180;dist*=.82){
      stats.samples+=last-first+1
      stats.skipped+=first+count-last
      for(let j=first;j<=last;j++){
        const p=curr[j],x=(j/count*2-1)*1.4*dist*(w/h)*.64
        p.x=state.x+sin*dist+cos*x
        p.z=state.z-cos*dist+sin*x
        const y=elevation(p.x,p.z),cover=surface(p.x,p.z)
        p.kind=cover.kind
        p.y=cover.lake!==null?cover.lake:y
        p.px=x*f/dist
        p.py=(state.y-Math.max(0,p.y))*f/dist
      }
      if(dist!==18000){
        const haze=smooth(2000,18000,dist)
        for(let j=first;j<last;j++){
          const a=curr[j],b=curr[j+1],c=prev[j],d=prev[j+1]
          if(a.y<1&&b.y<1&&c.y<1&&d.y<1)continue
          if(Math.min(a.py,b.py,c.py,d.py)>bottom||Math.max(a.py,b.py,c.py,d.py)<top){
            stats.vertical++
            continue
          }
          const wet=(a.kind===3)+(b.kind===3)+(c.kind===3)+(d.kind===3)>=3
          const color=wet?lake:shade(a.x,a.z,a.y,Math.min(1,Math.abs(a.y-b.y)/130))
          const r=Math.round((Math.pow(color[0],.58)*(1-haze)*gain[0]+fog[0]*haze)*255)
          const g=Math.round((Math.pow(color[1],.58)*(1-haze)*gain[1]+fog[1]*haze)*255)
          const blue=Math.round((Math.pow(color[2],.58)*(1-haze)*gain[2]+fog[2]*haze)*255)
          ctx.fillStyle='rgb('+r+','+g+','+blue+')'
          ctx.beginPath()
          ctx.moveTo(a.px,a.py)
          ctx.lineTo(b.px,b.py)
          ctx.lineTo(d.px,d.py)
          ctx.lineTo(c.px,c.py)
          ctx.closePath()
          ctx.fill()
          stats.quads++
        }
      }
      const swap=prev
      prev=curr
      curr=swap
    }
    return stats
  }
  return draw
}

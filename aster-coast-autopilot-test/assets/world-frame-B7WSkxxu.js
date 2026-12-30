const t=Object.freeze({east:486288.521882,north:7569949741299e-6,rotation:.22313345317671715,headingCorrectionDeg:12.47,scale:1}),e=Math.cos(t.rotation),r=Math.sin(t.rotation);function c(o,n){const a=o-t.east,s=n-t.north;return{x:e*a-r*s,z:-r*a-e*s}}function i(o,n){return{east:t.east+e*o-r*n,north:t.north-r*o-e*n}}export{t as F,c as a,i as t};
//# sourceMappingURL=world-frame-B7WSkxxu.js.map

let r=null;function i(e){if(r)throw Error("Render terrain cannot change mid-session");for(const n of["rawHeight","mappedSurface","detailResolution"])if(typeof e?.[n]!="function")throw Error("Terrain provider missing "+n);r=Object.freeze(e)}const o=()=>r;export{i as b,o as r};
//# sourceMappingURL=render-terrain-binding-DJVN99nt.js.map

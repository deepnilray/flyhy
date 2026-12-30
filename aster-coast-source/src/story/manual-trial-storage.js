// Separate disposable manual-simulator trial. No production story,
// history, or journal records are read/written, even on the same origin.
export function makeTrialStorage(){
 const m=new Map();
 return Object.freeze({
  get length(){return m.size;},
  key(i){return [...m.keys()][i]??null;},
  getItem(k){return m.get(String(k))??null;},
  setItem(k,v){m.set(String(k),String(v));},
  removeItem(k){m.delete(String(k));},
  clear(){m.clear();}
 });
}

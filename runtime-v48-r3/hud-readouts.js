// Keep labels, units and value nodes alive between updates. The HUD still
// samples at its normal rate. Never invalidate an unchanged text subtree.
export function label(node,value){
  if(node.textContent!==value)node.textContent=value
}
export function caption(node,title){
  if(node.title!==title)node.title=title
}
export function readout(node,value,tag,unit,title=''){
  const first=node.firstChild,last=node.lastChild
  if(node.childNodes.length!==2||first.nodeType!==3||last.localName!==tag){
    const doc=node.ownerDocument
    const symbol=doc.createElement(tag)
    symbol.textContent=unit
    if(title)symbol.title=title
    node.replaceChildren(doc.createTextNode(String(value)),symbol)
    return
  }
  const next=String(value)
  if(first.data!==next)first.data=next
  label(last,unit)
  caption(last,title)
}

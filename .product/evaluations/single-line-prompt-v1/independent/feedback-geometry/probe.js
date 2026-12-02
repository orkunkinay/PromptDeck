() => {
 const host=document.getElementById('promptdeck-root'),shadow=host?.shadowRoot,root=shadow?.querySelector('.pd-root');
 const rect=r=>({x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom});
 const measure=selector=>{
  const el=shadow?.querySelector(selector);if(!el)return null;const box=el.getBoundingClientRect(),style=getComputedStyle(el),range=document.createRange();range.selectNodeContents(el);
  const runs=[...range.getClientRects()].map(rect),shown=Boolean(root&&!root.hidden&&!el.hidden&&style.display!=='none'&&style.visibility!=='hidden'&&box.width&&box.height);
  const point={x:Math.min(innerWidth-1,Math.max(0,box.x+Math.min(box.width,30)/2)),y:Math.min(innerHeight-1,Math.max(0,box.y+box.height/2))};
  const top=document.elementFromPoint(point.x,point.y),inner=shadow?.elementFromPoint(point.x,point.y);
  // Range-prefix observation estimates visible DOM text within the element's horizontal clip.
  let prefix='';if(shown&&el.firstChild?.nodeType===Node.TEXT_NODE){for(let i=1;i<=el.firstChild.textContent.length;i++){const r=document.createRange();r.setStart(el.firstChild,0);r.setEnd(el.firstChild,i);if(r.getBoundingClientRect().right>box.right+0.5)break;prefix=el.firstChild.textContent.slice(0,i);}}
  return{text:el.textContent,visible:shown,box:rect(box),clientWidth:el.clientWidth,scrollWidth:el.scrollWidth,overflowX:style.overflowX,textOverflow:style.textOverflow,whiteSpace:style.whiteSpace,textRuns:runs,estimatedVisiblePrefix:prefix,point,topmostHost:top===host,topmostInner:inner?.className??null,insideViewport:box.left>=0&&box.right<=innerWidth&&box.top>=0&&box.bottom<=innerHeight};
 };
 return{viewport:{width:innerWidth,height:innerHeight,documentWidth:document.documentElement.clientWidth},rootHidden:root?.hidden??null,rootBox:root?rect(root.getBoundingClientRect()):null,title:measure('.pd-title'),hint:measure('.pd-hint'),ask:measure('.pd-ask'),note:'Range prefix is geometric DOM observation, not an accessibility or human comprehension result; ellipsis may consume additional glyph width.'};
}

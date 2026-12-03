// Neutral document only. The coordinator invokes this prospectively in an owned headless page.
export function installNeutralGlyphFixture() {
  if (location.href !== 'about:blank') throw Error('Neutral blank document required');
  const facts=[];
  for (const [index,id] of ['space-only','glyph-clipped','covered'].entries()) {
    const outer=document.createElement('div');
    Object.assign(outer.style,{position:'absolute',left:'20px',top:(20+index*170)+'px',overflow:'hidden',height:'145px'});
    const wrap=document.createElement('div');
    Object.assign(wrap.style,{width:'95px',font:'16px monospace',lineHeight:'24px',whiteSpace:'pre-wrap'});
    const target=document.createElement('span');
    target.id=id;
    target.setAttribute('role','alert');
    target.textContent='ALPHA BETA GAMMA';
    wrap.append(target);outer.append(wrap);document.body.append(outer);
    const node=target.firstChild;
    const glyph=document.createRange();glyph.setStart(node,0);glyph.setEnd(node,5);
    const glyphRect=glyph.getBoundingClientRect();
    const space=document.createRange();space.setStart(node,5);space.setEnd(node,6);
    const spaceRects=[...space.getClientRects()].map(rect=>({left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom}));
    glyph.detach();space.detach();
    const trailing=spaceRects.find(rect=>rect.right>glyphRect.right&&rect.top===glyphRect.top);
    if (!trailing) throw Error('Required actual wrapped trailing-space geometry absent');
    const edge=glyphRect.right+(trailing.right-glyphRect.right)*0.25;
    outer.style.width=(edge-20)+'px';
    if(id==='glyph-clipped') {
      // Preserve the exact same clip edge and move real glyphs across it.
      wrap.style.position='relative';wrap.style.left='12px';
    }
    if(id==='covered'){
      const cover=document.createElement('div');
      Object.assign(cover.style,{position:'absolute',left:'20px',top:(20+index*170)+'px',width:'100px',height:'145px',zIndex:'10',background:'white'});
      cover.id='owned-overlay';document.body.append(cover);
    }
    facts.push({id,text:target.textContent,expectedVisible:id==='space-only',originalGlyphRight:glyphRect.right,realGlyphShift:id==='glyph-clipped'?12:0,spaceRects,clipRight:edge});
  }
  return facts;
}

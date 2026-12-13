'use strict';
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeURL=value=>/^(https?:\/\/|\.\.\/document-atlas\/pages\/|originals\/|documents\/|pages\/|images\/|objects\/)/.test(value||'')?value:'#';
const records=new Map(ARCHIVE.records.map(r=>[r.id,r]));
const docs=new Map(ARCHIVE.documents.map(d=>[d.key,d]));
const scenePages=PAGE_MAP;
const countable=ARCHIVE.records.filter(r=>!r.unverified);
const cases=countable.filter(r=>r.record_type==='Legal matter');
const objects=OBJECTS.map((object,index)=>({...object,number:String(index+1).padStart(2,'0'),record:records.get(object.case_id)}));
let opener=null,objectOpener=null,view='wall',scale=1,fitScale=1,drag=null,movedUntil=0;
const tiles=new Map();
const paperTiles=new Map();
let itemIndex=0;
function placeItem(tile,isPaper=false){const index=itemIndex++,column=index%10,row=Math.floor(index/10);tile.style.left=(75+column*270+Math.sin(index*2.37)*30)+'px';tile.style.top=(60+row*260+Math.cos(index*1.91)*25)+'px';tile.style.setProperty('--rotation',(isPaper?Math.sin(index*1.7)*8:Math.sin(index)*3)+'deg');if(isPaper)tile.style.width=(145+(index%4)*10)+'px';}
function objectVisual(object,detail=false){return object.image?`<img src="${esc(safeURL(object.image))}" alt="${esc(object.alt||'Object representing '+object.record.name)}" draggable="false">`:`<div class="placeholder${detail?' detail-placeholder':''}" aria-hidden="true"><span class="registration top-left"></span><span class="registration bottom-right"></span><span class="placeholder-label">OBJECT</span><span class="placeholder-number">${object.number}</span>${detail?'<span class="placeholder-caption">PHOTOGRAPH TO FOLLOW</span>':''}</div>`;}
objects.forEach((object,index)=>{
  const tile=document.createElement('button');tile.className='object-tile';tile.dataset.case=object.case_id;placeItem(tile);
  tile.setAttribute('aria-label',`Object ${object.number}: ${object.record.name}. ${object.image?'Photograph available':'Photograph to follow'}`);
  tile.innerHTML=`<div class="tile-image">${objectVisual(object)}</div><div class="tile-caption"><span>${object.number} <i>/</i> ${esc(object.case_id)}</span><span class="tile-title">${esc(object.record.name)}</span><span class="tile-arrow" aria-hidden="true">↗</span></div>`;
  tile.title=object.record.name;tile.onclick=event=>{if(event.detail===0||performance.now()>movedUntil)openObject(object,tile);};
  $('board').append(tile);tiles.set(object.case_id,tile);
  for(const key of object.record.document_keys){const doc=docs.get(key);if(!doc)continue;const paper=document.createElement('button');paper.className='paper';paper.dataset.case=object.case_id;paper.dataset.doc=key;placeItem(paper,true);paper.setAttribute('aria-label',`${doc.case_name}: ${doc.title}. Open original case document`);paper.innerHTML=`<img src="${esc(safeURL(doc.image))}" alt="First page of ${esc(doc.title)}" draggable="false" decoding="async"><span class="paper-caption">${esc(doc.case_id)} <i>/</i> ${esc(doc.type)} <span aria-hidden="true">↗</span></span>`;paper.onclick=event=>{if(event.detail===0||performance.now()>movedUntil)openCase(doc.case_id,doc.key,paper);};$('board').append(paper);paperTiles.set(key,paper);}
});
$('photo-count').textContent=String(objects.filter(o=>o.image).length).padStart(2,'0');
$('subject').innerHTML+=ARCHIVE.issues.map(issue=>`<option value="${esc(issue)}">${esc(issue)}</option>`).join('');
function matches(object){const r=object.record,query=$('search').value.trim().toLowerCase(),issue=$('subject').value;return (!issue||r.issues.includes(issue))&&(!query||[object.number,object.case_id,r.name,r.topic,r.note,object.caption,...r.issues,...r.courts].join(' ').toLowerCase().includes(query));}
function render(){
  const result=objects.filter(matches),ids=new Set(result.map(o=>o.case_id));
  for(const [id,tile] of tiles){const match=ids.has(id);tile.classList.toggle('dimmed',!match);tile.disabled=!match;}
  for(const [key,tile] of paperTiles){const match=ids.has(docs.get(key).case_id);tile.classList.toggle('dimmed',!match);tile.disabled=!match;}
  $('match-count').textContent=`${result.length} / ${objects.length}`;$('clear').hidden=!$('search').value&&!$('subject').value;
  $('list-view').innerHTML=result.map(object=>`<button class="list-row" data-case="${esc(object.case_id)}"><span class="list-number">${object.number}</span><span>${esc(object.record.name)}<small>${esc(object.record.issues.join(' · '))}</small></span><span class="list-id">${esc(object.case_id)}</span><span class="list-photo">${object.image?'Photographed':'Photograph to follow'}</span><span aria-hidden="true">↗</span></button>`).join('');
  $('empty').hidden=result.length>0;$('collection').hidden=view!=='wall'||result.length===0;$('list-view').hidden=view!=='list'||result.length===0;
}
function reset(){ $('search').value='';$('subject').value='';render(); }
$('search').oninput=render;$('subject').onchange=render;$('clear').onclick=reset;$('empty-reset').onclick=reset;
document.querySelectorAll('[data-view]').forEach(button=>button.onclick=()=>{view=button.dataset.view;document.querySelectorAll('[data-view]').forEach(el=>el.setAttribute('aria-pressed',String(el===button)));document.querySelector('.zoom').hidden=view==='list';$('interaction-hint').textContent=view==='wall'?'Select a space to explore its case':'Select a case to explore its object space';render();if(view==='wall')fit();});
function applyScale(){const board=$('board');board.style.transform=`scale(${scale})`;$('board-wrap').style.width=board.offsetWidth*scale+'px';$('board-wrap').style.height=board.offsetHeight*scale+'px';$('zoom-level').textContent=Math.round(scale*100)+'%';$('zoom-out').disabled=scale<=fitScale+.001;}
function fit(){if(view!=='wall'||$('collection').hidden)return;fitScale=Math.min(1,($('collection').clientWidth-36)/$('board').offsetWidth,($('collection').clientHeight-36)/$('board').offsetHeight);scale=Math.max(.1,fitScale);applyScale();$('collection').scrollTop=0;$('collection').scrollLeft=0;}
function zoom(factor){const viewport=$('collection'),bounds=$('board').getBoundingClientRect(),v=viewport.getBoundingClientRect(),x=(v.left+viewport.clientWidth/2-bounds.left)/scale,y=(v.top+viewport.clientHeight/2-bounds.top)/scale;scale=Math.max(fitScale,Math.min(1.8,scale*factor));applyScale();viewport.scrollLeft=$('board-wrap').offsetLeft+x*scale-viewport.clientWidth/2;viewport.scrollTop=$('board-wrap').offsetTop+y*scale-viewport.clientHeight/2;}
$('zoom-in').onclick=()=>zoom(1.4);$('zoom-out').onclick=()=>zoom(1/1.4);$('fit').onclick=fit;
$('collection').addEventListener('pointerdown',event=>{if(event.button!==0||event.pointerType!=='mouse')return;drag={id:event.pointerId,x:event.clientX,y:event.clientY,left:$('collection').scrollLeft,top:$('collection').scrollTop,moved:false};});
$('collection').addEventListener('pointermove',event=>{if(!drag||drag.id!==event.pointerId)return;const dx=event.clientX-drag.x,dy=event.clientY-drag.y;if(Math.hypot(dx,dy)>5){drag.moved=true;$('collection').setPointerCapture(event.pointerId);$('collection').classList.add('dragging');$('collection').scrollLeft=drag.left-dx;$('collection').scrollTop=drag.top-dy;}});
function endDrag(event){if(drag?.moved)movedUntil=performance.now()+300;drag=null;$('collection').classList.remove('dragging');if($('collection').hasPointerCapture(event.pointerId))$('collection').releasePointerCapture(event.pointerId);}
for(const event of ['pointerup','pointercancel','lostpointercapture'])$('collection').addEventListener(event,endDrag);
$('collection').addEventListener('keydown',event=>{if(event.target!==$('collection'))return;if(event.key==='+'||event.key==='='){event.preventDefault();zoom(1.4);}if(event.key==='-'){event.preventDefault();zoom(1/1.4);}if(event.key==='Home'){event.preventDefault();fit();}});
function openObject(object,element){
  objectOpener=element;const r=object.record;
  $('object-label').textContent=`OBJECT ${object.number} / ${object.case_id}`;
  $('object-content').innerHTML=`<div class="object-photograph">${objectVisual(object,true)}</div><div class="object-information"><p class="eyebrow">${object.image?'OBJECT IN THE COLLECTION':'A SPACE IN THE COLLECTION'}</p><h2 id="object-title">${esc(r.name)}</h2><p class="object-note">${esc(object.caption||'The object and its photograph will be added here, together with a note explaining its connection to this case.')}</p><dl class="object-meta"><div><dt>Archive record</dt><dd>${esc(r.id)}</dd></div><div><dt>Indexed year</dt><dd>${esc(r.start_year||'To verify')}</dd></div><div><dt>Subjects</dt><dd>${esc(r.issues.join(' / '))}</dd></div></dl><p class="object-case-summary">${esc(r.note)}</p><button id="case-open">Read case file & sources <span>↗</span></button></div>`;
  $('case-open').onclick=()=>openCase(r.id,null,$('case-open'));
  $('object-dialog').showModal();
}
$('list-view').onclick=event=>{const button=event.target.closest('[data-case]');if(button)openObject(objects.find(o=>o.case_id===button.dataset.case),button);};
$('object-close').onclick=()=>$('object-dialog').close();
$('object-dialog').addEventListener('close',()=>{if(objectOpener?.isConnected)objectOpener.focus({preventScroll:true});});
$('object-dialog').addEventListener('click',event=>{if(event.target!==$('object-dialog'))return;const b=$('object-dialog').getBoundingClientRect();if(event.clientX<b.left||event.clientX>b.right||event.clientY<b.top||event.clientY>b.bottom)$('object-dialog').close();});
document.addEventListener('keydown',event=>{if(event.key==='/'&&!event.target.closest('input,textarea,select,dialog')){event.preventDefault();$('search').focus();}});
function openingView(){fit();scale=Math.max(fitScale,.72);applyScale();const paper=$('board').querySelector('.paper');if(paper)$('collection').scrollLeft=Math.max(0,paper.offsetLeft*scale-$('collection').clientWidth*.5);$('collection').scrollTop=0;}
window.addEventListener('resize',fit);render();requestAnimationFrame(openingView);

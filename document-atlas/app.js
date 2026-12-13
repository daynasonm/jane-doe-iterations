'use strict';
const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeURL = value => /^(https?:\/\/|\.\.\/document-atlas\/pages\/|originals\/|documents\/|pages\/)/.test(value || '') ? value : '#';
const records = new Map(ARCHIVE.records.map(record => [record.id, record]));
const docs = new Map(ARCHIVE.documents.map(doc => [doc.key, doc]));
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const countable = ARCHIVE.records.filter(record => !record.unverified);
const tiles = new Map();
const scenePages=PAGE_MAP.map(page=>({...docs.get(page.doc_key),...page}));
let layout = 'subjects', visible = [], groups = [], bounds = {width:1,height:1};
let orbit={pitch:64,yaw:-4}, spatial=true, orbitDrag=false;
let camera = {x:0,y:0,scale:1,targetX:0,targetY:0}, drag = null, pinch = null, movedUntil = 0;
let tourStep = 0, opener = null, restoringFocus = false;
const pointers = new Map();
const unit = {width:72,height:96};

for (const doc of scenePages) {
  const tile = document.createElement('button');
  tile.className = 'doc'; tile.dataset.key = doc.key;
  const colors=['#78998b','#bfa687','#97a0b9','#b68d88','#9caa80','#b795a5','#7eaaa7','#a6a6a0','#91a7bd'];
  tile.style.setProperty('--topic-color',colors[Math.max(0,ARCHIVE.issues.indexOf(records.get(doc.case_id).issues[0]))%colors.length]);
  tile.setAttribute('aria-label', `${doc.case_name}: ${doc.title}, page ${doc.page} of ${doc.pages}, ${doc.year || 'year not indexed'}`);
  tile.innerHTML = `<img src="${esc(safeURL(doc.image))}" alt="Page ${doc.page} of ${esc(doc.title)}" decoding="async" draggable="false"><span class="folio"><span>${esc(doc.case_id)}</span><span>${doc.page} / ${doc.pages}</span></span>`;
  tile.addEventListener('click', event => { if(event.detail===0 || performance.now() > movedUntil) openCase(doc.case_id,doc.doc_key,tile,doc.page); });
  tile.addEventListener('pointerenter', () => inspect(doc));
  tile.addEventListener('pointerleave', () => { $('hover-label').hidden = true; });
  tile.addEventListener('focus', () => {
    if (!restoringFocus && tile.matches(':focus-visible')) {focusItems([doc],1.2);inspect(doc);}
  });
  tile.addEventListener('blur', () => { $('hover-label').hidden = true; });
  $('world').append(tile); tiles.set(doc.key,tile);
}
function inspect(doc) {
  if (drag || !$('tour').hidden) return;
  $('hover-label').innerHTML = `${esc(doc.case_name)}<small>${esc(doc.title)} · Page ${doc.page} of ${doc.pages} · ${esc(doc.case_id)}</small>`;
  $('hover-label').hidden = false;
}
function groupKey(doc) {
  if (layout === 'years') return doc.year ? `${Math.floor(doc.year/10)*10}s` : 'Year to verify';
  if (layout === 'types') return doc.type;
  return records.get(doc.case_id).issues[0] || 'Subject to verify';
}
function scatterPoints(count) {
  const width=Math.max(1100,Math.sqrt(count)*220),height=Math.max(1000,Math.sqrt(count)*240);
  let seed=7391;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const points=[];
  // A repeatable, irregular field with enough space to select individual pages.
  while(points.length<count){
    const x=random()*width,y=random()*height;
    const nx=(x-width/2)/(width*.57),ny=(y-height/2)/(height*.58);
    if(nx*nx+ny*ny>1+.12*Math.sin(nx*8))continue;
    if(points.some(point=>((point.x-x)/115)**2+((point.y-y)/150)**2<1))continue;
    points.push({x,y,z:380+140*Math.sin(x*.0014)+110*Math.cos(y*.0011)+75*Math.sin((x+y)*.0018)});
  }
  return {points,width,height};
}
function renderMap() {
  const query = $('search').value.trim().toLowerCase();
  visible = scenePages.filter(doc => {
    if($('page-scope').value==='covers'&&doc.page!==1)return false;
    const record = records.get(doc.case_id);
    return !record.unverified && (!query || [record.id,record.name,record.topic,record.note,...record.issues,...record.courts,doc.title,doc.type,doc.docket,doc.year].join(' ').toLowerCase().includes(query));
  });
  const active = new Set(visible.map(doc => doc.key));
  for (const [key,tile] of tiles) tile.hidden = !active.has(key);
  $('group-labels').replaceChildren();
  const grouped = new Map();
  for (const doc of visible) {const key = groupKey(doc);if(!grouped.has(key)) grouped.set(key,[]);grouped.get(key).push(doc);}
  let entries = [...grouped];
  entries.sort((a,b) => layout === 'years' ? a[0].localeCompare(b[0]) : b[1].length-a[1].length || a[0].localeCompare(b[0]));
  const field=scatterPoints(visible.length),remaining=[...field.points];
  groups=entries.map(([label,items],index)=>{
    const angle=index*2.39996,radius=index===0?.25:.45;
    const anchor={x:field.width*(.5+Math.cos(angle+Math.PI)*radius),y:field.height*(.5+Math.sin(angle+Math.PI)*radius)};
    remaining.sort((a,b)=>layout==='years'?a.x-b.x:Math.hypot(a.x-anchor.x,a.y-anchor.y)-Math.hypot(b.x-anchor.x,b.y-anchor.y));
    const points=remaining.splice(0,items.length);
    const left=Math.min(...points.map(p=>p.x)),top=Math.min(...points.map(p=>p.y));
    const width=Math.max(...points.map(p=>p.x))-left+unit.width,height=Math.max(...points.map(p=>p.y))-top+unit.height;
    const colors=['#719384','#b09a7b','#8a98b2','#b28b86','#94a178','#ac8a9a','#75a19e','#99998f','#849eb7','#9b8db0','#b5a16d','#8caa94','#ac9280'];
    return {label,items,points,left,top,width,height,labelX:points.reduce((sum,p)=>sum+p.x,0)/points.length,labelY:points.reduce((sum,p)=>sum+p.y,0)/points.length,labelZ:points.reduce((sum,p)=>sum+p.z,0)/points.length+140,color:colors[index%colors.length]};
  });
  groups.forEach(group=>{
    const label=document.createElement('button');label.className='group-label';
    label.style.setProperty('--group-color',group.color);
    label.innerHTML=`<span>${esc(group.label)}</span><small>${group.items.length} pages · ${new Set(group.items.map(doc=>doc.doc_key)).size} documents <span aria-hidden="true">↗</span></small>`;
    label.setAttribute('aria-label',`Zoom to ${group.label}`);
    label.onclick=()=>focusGroup(groups.indexOf(group));
    $('group-labels').append(label);group.labelElement=label;
    group.items.forEach((doc,index)=>{
      const tile=tiles.get(doc.key),{x,y,z}=group.points[index];
      tile.dataset.x=x;tile.dataset.y=y;tile.dataset.z=z;tile.style.left=x+'px';tile.style.top=y+'px';tile.style.setProperty('--elevation',z+'px');
      tile.style.setProperty('--topic-color',group.color);
    });
  });
  bounds={width:Math.max(500,...groups.map(group=>group.left+group.width+120)),height:Math.max(400,...groups.map(group=>group.top+group.height+120))};
  $('world').style.width=bounds.width+'px';$('world').style.height=bounds.height+'px';
  $('world').classList.toggle('flat',!spatial);
  $('terrain').replaceChildren();
  $('count').textContent=`${visible.length} pages / ${new Set(visible.map(doc=>doc.doc_key)).size} documents / ${new Set(visible.map(doc=>doc.case_id)).size} cases`;
  $('map-note').textContent={subjects:'Grouped by primary subject',years:'Grouped by document decade',types:'Grouped by document type'}[layout]+' · Select a group to zoom in';
  $('reset').hidden=!query;$('empty').hidden=visible.length>0;$('hover-label').hidden=true;
  $('category-title').textContent={subjects:'Subjects',years:'Decades',types:'Document types'}[layout];
  $('point-list').innerHTML=groups.map((group,index)=>`<button data-group="${index}" style="--group-color:${group.color}"><span>${esc(group.label)}</span><small>${group.items.length}<span class="sr-only"> pages</span></small></button>`).join('');
  fit();
  if(spatial&&visible.length>200)zoom(1.3,$('atlas').clientWidth/2,$('atlas').clientHeight*.6);
}
function viewRect() {
  const width=$('atlas').clientWidth,height=$('atlas').clientHeight;
  return {width,height,top:width<650?185:150,bottom:width<650?155:110};
}
function applyCamera(animate=false) {
  // Screen-space labels track the same camera without shrinking or tilting the type.
  $('world').style.transition='none';
  const pitch=spatial?orbit.pitch:0,yaw=spatial?orbit.yaw:0;
  $('world').style.setProperty('--billboard-pitch',-pitch+'deg');
  $('world').style.setProperty('--billboard-yaw',-yaw+'deg');
  $('world').style.transform=`translate(${camera.x}px,${camera.y}px) perspective(1600px) rotateX(${pitch}deg) rotateZ(${yaw}deg) scale3d(${camera.scale},${camera.scale},${camera.scale}) translate(${-camera.targetX}px,${-camera.targetY}px)`;
  $('world').classList.toggle('flat',!spatial);
  $('world').classList.toggle('close-view',camera.scale>.38);
  $('zoom-level').textContent=Math.round(camera.scale*100)+'%';
  for(const group of groups){
    const point=projected(group.labelX,group.labelY,group.labelZ);
    group.labelElement.style.left=(camera.x+point.x)+'px';group.labelElement.style.top=(camera.y+point.y)+'px';
    group.labelElement.hidden=$('atlas').clientWidth<=750&&camera.scale<.1;
  }
}
function projected(x,y,z=0) {
  const yaw=(spatial?orbit.yaw:0)*Math.PI/180,pitch=(spatial?orbit.pitch:0)*Math.PI/180;
  const dx=(x-camera.targetX)*camera.scale,dy=(y-camera.targetY)*camera.scale,dz=spatial?z*camera.scale:0;
  const rx=dx*Math.cos(yaw)-dy*Math.sin(yaw),ry=dx*Math.sin(yaw)+dy*Math.cos(yaw);
  const py=ry*Math.cos(pitch)-dz*Math.sin(pitch),pz=ry*Math.sin(pitch)+dz*Math.cos(pitch),perspective=1600/Math.max(100,1600-pz);
  return {x:rx*perspective,y:py*perspective};
}
function pageCorner(tile,dx,dy){
  const pitch=(spatial?orbit.pitch:0)*Math.PI/180,yaw=(spatial?orbit.yaw:0)*Math.PI/180;
  const x=dx-unit.width/2,y=dy-unit.height;
  return projected(+tile.dataset.x+unit.width/2+x*Math.cos(yaw)+y*Math.cos(pitch)*Math.sin(yaw),+tile.dataset.y+unit.height-x*Math.sin(yaw)+y*Math.cos(pitch)*Math.cos(yaw),+tile.dataset.z-y*Math.sin(pitch));
}
function focusItems(items,maxScale=1.5) {
  const positions=items.filter(doc=>!tiles.get(doc.key).hidden).map(doc=>tiles.get(doc.key));
  if(!positions.length)return;
  const box=viewRect(),tourVisible=!$('tour').hidden;
  const left=tourVisible&&box.width>750?380:25,right=25,top=box.top,bottom=box.bottom+(tourVisible&&box.width<=750?250:0);
  const width=Math.max(120,box.width-left-right),height=Math.max(150,box.height-top-bottom);
  const minX=Math.min(...positions.map(tile=>+tile.dataset.x)),minY=Math.min(...positions.map(tile=>+tile.dataset.y));
  const maxX=Math.max(...positions.map(tile=>+tile.dataset.x+unit.width)),maxY=Math.max(...positions.map(tile=>+tile.dataset.y+unit.height));
  camera.targetX=(minX+maxX)/2;camera.targetY=(minY+maxY)/2;
  camera.scale=Math.min(maxScale,width/(maxX-minX+150),height/(maxY-minY+150));
  let extent;
  for(let step=0;step<6;step++){
    const points=positions.flatMap(tile=>[[0,0],[unit.width,0],[0,unit.height],[unit.width,unit.height]].map(([dx,dy])=>pageCorner(tile,dx,dy)));
    extent={left:Math.min(...points.map(p=>p.x)),right:Math.max(...points.map(p=>p.x)),top:Math.min(...points.map(p=>p.y)),bottom:Math.max(...points.map(p=>p.y))};
    const factor=Math.min(width/(extent.right-extent.left+40),height/(extent.bottom-extent.top+40));
    if(step<5)camera.scale=Math.min(maxScale,camera.scale*factor*.97);
  }
  camera.x=left+width/2-(extent.left+extent.right)/2;camera.y=top+height/2-(extent.top+extent.bottom)/2;applyCamera(true);
}
function fit(){if(visible.length)focusItems(visible,1.1);else{camera.x=$('atlas').clientWidth/2;camera.y=$('atlas').clientHeight/2;applyCamera(true);}markGroup(null);}
function markGroup(index){$('point-list').querySelectorAll('[data-group]').forEach(button=>button.setAttribute('aria-pressed',String(+button.dataset.group===index)));}
function focusGroup(index){endTour(false);focusItems(groups[index].items);markGroup(index);}
function zoom(factor,x=$('atlas').clientWidth/2,y=$('atlas').clientHeight/2) {
  const scale=Math.max(.025,Math.min(4,camera.scale*factor));
  camera.x=x-(x-camera.x)*scale/camera.scale;camera.y=y-(y-camera.y)*scale/camera.scale;camera.scale=scale;applyCamera();
}
$('atlas').addEventListener('wheel',event=>{event.preventDefault();const rect=$('atlas').getBoundingClientRect();zoom(Math.exp(-event.deltaY*.0015),event.clientX-rect.left,event.clientY-rect.top);},{passive:false});
$('atlas').addEventListener('pointerdown',event=>{
  if(event.button!==0)return;
  pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
  if(pointers.size===2){const [a,b]=[...pointers.values()];pinch={distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};drag=null;$('atlas').setPointerCapture(event.pointerId);}
  else drag={id:event.pointerId,startX:event.clientX,startY:event.clientY,x:camera.x,y:camera.y,pitch:orbit.pitch,yaw:orbit.yaw,rotate:spatial&&(event.shiftKey||orbitDrag),moved:false};
});
$('atlas').addEventListener('pointermove',event=>{
  if(!pointers.has(event.pointerId))return;
  pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
  if(pointers.size===2&&pinch){const [a,b]=[...pointers.values()],distance=Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),rect=$('atlas').getBoundingClientRect();zoom(distance/pinch.distance,(a.x+b.x)/2-rect.left,(a.y+b.y)/2-rect.top);pinch.distance=distance;movedUntil=performance.now()+300;$('hover-label').hidden=true;return;}
  if(!drag||drag.id!==event.pointerId)return;
  const dx=event.clientX-drag.startX,dy=event.clientY-drag.startY;
  if(Math.hypot(dx,dy)>5){drag.moved=true;$('atlas').setPointerCapture(event.pointerId);$('atlas').classList.add('dragging');if(drag.rotate){orbit.yaw=drag.yaw+dx*.2;orbit.pitch=Math.max(8,Math.min(76,drag.pitch-dy*.18));}else{camera.x=drag.x+dx;camera.y=drag.y+dy;}applyCamera();$('hover-label').hidden=true;}
});
function endPointer(event) {
  if(drag?.moved||pinch)movedUntil=performance.now()+300;
  pointers.delete(event.pointerId);drag=null;pinch=null;$('atlas').classList.remove('dragging');
  if($('atlas').hasPointerCapture(event.pointerId))$('atlas').releasePointerCapture(event.pointerId);
}
for(const type of ['pointerup','pointercancel','lostpointercapture'])$('atlas').addEventListener(type,endPointer);
$('atlas').addEventListener('keydown',event=>{
  if(event.target!==$('atlas'))return;
  const move={ArrowLeft:[60,0],ArrowRight:[-60,0],ArrowUp:[0,60],ArrowDown:[0,-60]}[event.key];
  if(move){event.preventDefault();if(event.shiftKey&&spatial){orbit.yaw+=move[0]*.1;orbit.pitch=Math.max(8,Math.min(76,orbit.pitch+move[1]*.1));}else{camera.x+=move[0];camera.y+=move[1];}applyCamera();}
  if(event.key==='+'||event.key==='='){event.preventDefault();zoom(1.3);}
  if(event.key==='-'){event.preventDefault();zoom(1/1.3);}
  if(event.key==='Home'){event.preventDefault();fit();}
});
$('zoom-in').onclick=()=>zoom(1.3);$('zoom-out').onclick=()=>zoom(1/1.3);$('fit').onclick=fit;
$('dimensions').onclick=()=>{spatial=!spatial;$('dimensions').setAttribute('aria-pressed',String(spatial));$('dimensions').innerHTML=spatial?'3D <span>↔ 2D</span>':'2D <span>↔ 3D</span>';if(!spatial){orbitDrag=false;$('rotate').setAttribute('aria-pressed','false');}$('rotate').disabled=!spatial;fit();};
$('rotate').onclick=()=>{orbitDrag=!orbitDrag;$('rotate').setAttribute('aria-pressed',String(orbitDrag));$('atlas').classList.toggle('orbiting',orbitDrag);};
$('page-scope').onchange=()=>{endTour(false);renderMap();};
$('search').oninput=()=>{endTour(false);renderMap();};
function reset(){endTour(false);$('search').value='';renderMap();}
$('reset').onclick=reset;$('empty-reset').onclick=reset;
document.querySelectorAll('[data-layout]').forEach(button=>button.onclick=()=>{
  endTour(false);layout=button.dataset.layout;
  document.querySelectorAll('[data-layout]').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));renderMap();
});
$('point-list').onclick=event=>{const button=event.target.closest('[data-group]');if(button)focusGroup(+button.dataset.group);};
document.addEventListener('keydown',event=>{
  if(event.key==='/'&&!event.target.closest('input,textarea,dialog')){event.preventDefault();$('search').focus();}
  if(event.key==='Escape'){if(!document.querySelector('dialog[open]'))endTour();}
});
const tourStops=[
  {title:'A landscape of records.',text:'869 actual pages, from 46 PDFs and 40 cases. Drag to move through the landscape. Shift-drag or use Orbit to change your viewpoint. Select a page to enter its case file.',match:()=>true},
  {title:'A name used for privacy.',text:'Legal records use Jane Doe in different contexts. Explore the documents indexed under health and medical privacy, then select a page to read the specific naming context.',match:doc=>records.get(doc.case_id).issues.includes('Health & medical privacy')},
  {title:'Look across the record.',text:'Some cases have several documents: a complaint, a ruling, or a settlement. These have different roles. The case file keeps selected pages together and preserves their review limits.',match:doc=>records.get(doc.case_id).document_keys.length>1},
  {title:'Follow your own question.',text:'Search a name, issue, or court. Change the arrangement to compare decades or document types. The case index also includes records without a downloaded PDF.',match:()=>true}
];
function showTour() {
  const stop=tourStops[tourStep];$('tour').hidden=false;$('hover-label').hidden=true;$('tour-progress').textContent=`GUIDED TOUR / ${String(tourStep+1).padStart(2,'0')} — 04`;
  $('tour-title').textContent=stop.title;$('tour-text').textContent=stop.text;$('tour-prev').disabled=tourStep===0;$('tour-next').textContent=tourStep===tourStops.length-1?'Explore freely ↗':'Next stop →';
  focusItems(visible.filter(stop.match),tourStep===0||tourStep===3?.8:1);$('tour-title').focus({preventScroll:true});
}
function endTour(reframe=true){const wasOpen=!$('tour').hidden;$('tour').hidden=true;if(wasOpen&&reframe){fit();$('tour-start').focus();}}
$('tour-start').onclick=()=>{reset();tourStep=0;showTour();};$('tour-close').onclick=()=>endTour();
$('tour-next').onclick=()=>{if(tourStep===tourStops.length-1)endTour();else{tourStep++;showTour();}};
$('tour-prev').onclick=()=>{tourStep=Math.max(0,tourStep-1);showTour();};
function documentEntry(doc){return `<div class="document-entry"><a href="${esc(safeURL(doc.pdf))}" target="_blank" rel="noopener"><img src="${esc(safeURL(doc.image))}" alt="First page"></a><div><a href="${esc(safeURL(doc.pdf))}" target="_blank" rel="noopener">${esc(doc.title)} ↗</a><p>${esc(doc.type)} · ${esc(doc.date||doc.year||'Date not indexed')} · ${doc.pages} pages</p><p>${esc(doc.court||'Court not indexed')}${doc.docket?' · '+esc(doc.docket):''}</p></div></div>`;}
function openCase(id,key=null,element=null,page=1) {
  const record=records.get(id);if(!record)return;
  $('hover-label').hidden=true;
  opener=element;const selected=docs.get(key),pageImage=scenePages.find(item=>item.doc_key===key&&item.page===page)?.image,related=record.document_keys.map(docKey=>docs.get(docKey)).filter(Boolean);
  for(const tile of tiles.values())tile.classList.toggle('selected',tile===element);
  $('reader-id').textContent=record.id+' / CASE FILE';
  $('reader-content').innerHTML=`<p class="eyebrow">${esc(record.record_type)} / ${esc(record.topic)}</p><h2 id="reader-title">${esc(record.name)}</h2><p class="case-summary">${esc(record.note)}</p>${selected?`<figure class="document-preview"><a href="${esc(safeURL(selected.pdf+'#page='+page))}" target="_blank" rel="noopener"><img src="${esc(safeURL(page===1?selected.image:pageImage))}" alt="Page ${page} of ${esc(selected.title)}"></a><figcaption>${esc(selected.title)} · Page ${page} of ${selected.pages}<a href="${esc(safeURL(selected.pdf+'#page='+page))}" target="_blank" rel="noopener">Open source PDF at page ${page} ↗</a></figcaption></figure>`:''}<dl class="case-meta"><dt>Indexed year</dt><dd>${esc(record.start_year||"Not indexed")}</dd><dt>Court / tribunal</dt><dd>${esc(record.courts.join("; ")||"Not indexed")}</dd></dl><h3 class="section-title">Sources</h3>${related.map(documentEntry).join("")||'<a href="'+esc(safeURL(record.link))+'" target="_blank" rel="noopener">Open public source ↗</a>'}<div class="reader-note">This archive reflects the October 2026 research. Allegations are distinct from court findings.</div>`;
  if(!$('reader').open)$('reader').showModal();$('reader').scrollTop=0;
}
$('reader-close').onclick=()=>{$('reader').close();};
$('reader').addEventListener('close',()=>{for(const tile of tiles.values())tile.classList.remove('selected');restoringFocus=true;if(opener?.isConnected)opener.focus({preventScroll:true});restoringFocus=false;});
function renderIndex(){const query=$('index-search').value.trim().toLowerCase();const result=countable.filter(record=>!query||[record.id,record.name,record.topic,record.note,...record.issues].join(' ').toLowerCase().includes(query));
  $('index-count').textContent=`${result.length} matching records`;
  $('index-list').innerHTML=result.map(record=>`<button class="index-row" data-case="${esc(record.id)}"><small>${esc(record.id)}</small><span>${esc(record.name)}<small>${esc(record.issues.join(' · '))}</small></span><small>${esc(record.record_type)}<br>${record.document_keys.length} documents</small><i aria-hidden="true">↗</i></button>`).join('')||'<p>No matching records.</p>';
}
$('index-open').onclick=()=>{renderIndex();$('index').showModal();};$('index-search').oninput=renderIndex;
$('index-list').onclick=event=>{const button=event.target.closest('[data-case]');if(button)openCase(button.dataset.case,null,button);};
$('about-open').onclick=()=>$('about').showModal();
document.querySelectorAll('[data-close]').forEach(button=>button.onclick=()=>$(button.dataset.close).close());
for(const id of ['reader','index','about'])$(id).addEventListener('click',event=>{if(event.target!==$(id))return;const box=$(id).getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)$(id).close();});
$('atlas-tab').onclick=()=>{reset();$('atlas').focus();};
let resizeTimer;window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(!$('tour').hidden)showTour();else fit();},150);});
renderMap();

'use strict';
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeURL=value=>/^(https?:\/\/|\.\.\/document-atlas\/pages\/|originals\/|documents\/|pages\/)/.test(value||'')?value:'#';
const records=new Map(ARCHIVE.records.map(r=>[r.id,r]));
const docs=new Map(ARCHIVE.documents.map(d=>[d.key,d]));
const scenePages=PAGE_MAP;
const countable=ARCHIVE.records.filter(r=>!r.unverified);
const cases=countable.filter(r=>r.record_type==='Legal matter');
const subjects=ARCHIVE.issues;
const colors=['#ec5950','#e9bb23','#4c86c5','#9b70b2','#4ea47a','#e88ca8','#e58c35','#748d90','#4ab5b3','#5778c5','#b3ab53','#8b8580','#cc7359'];
const NS='http://www.w3.org/2000/svg';
let subject=null,selected=null,opener=null,zoomLevel=1;
const spokes=new Map();
function svgNode(tag,attrs,parent=$('wheel')){const el=document.createElementNS(NS,tag);for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);parent.append(el);return el;}
function point(radius,angle){return [450+radius*Math.cos(angle),450+radius*Math.sin(angle)];}
function cell(inner,outer,start,end){const a=point(inner,start),b=point(outer,start),c=point(outer,end),d=point(inner,end);return `M${a}L${b}A${outer},${outer} 0 0 1 ${c}L${d}A${inner},${inner} 0 0 0 ${a}Z`;}
const inner=179,band=15,outer=inner+band*subjects.length,step=2*Math.PI/cases.length;
for(let ring=0;ring<=subjects.length;ring++)svgNode('circle',{cx:450,cy:450,r:inner+band*ring,class:'grid-ring'});
cases.forEach((record,index)=>{
  const start=-Math.PI/2+index*step+.018,end=-Math.PI/2+(index+1)*step-.018;
  const group=svgNode('g',{class:'spoke',tabindex:'0',role:'button','data-case':record.id,'aria-label':`${index+1}. ${record.name}. ${record.issues.join('; ')}`,'aria-pressed':'false'});
  svgNode('path',{d:cell(inner,outer+22,start-.016,end+.016),class:'spoke-hit'},group);
  const [x,y]=point(inner,start-.018),[xx,yy]=point(outer+5,start-.018);
  svgNode('line',{x1:x,y1:y,x2:xx,y2:yy,class:'grid-spoke'},group);
  subjects.forEach((issue,ring)=>{if(record.issues.includes(issue))svgNode('path',{d:cell(inner+band*ring+.6,inner+band*(ring+1)-.6,start,end),fill:colors[ring],class:'subject-cell','data-subject':ring},group);});
  const angle=(start+end)/2,[tx,ty]=point(outer+17,angle);
  svgNode('text',{x:tx,y:ty,class:'case-number','text-anchor':'middle','dominant-baseline':'middle',transform:`rotate(${angle*180/Math.PI+90} ${tx} ${ty})`},group).textContent=String(index+1).padStart(2,'0');
  group.addEventListener('click',()=>selectCase(record.id));
  group.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();selectCase(record.id);}if(event.key==='ArrowRight'||event.key==='ArrowLeft'){event.preventDefault();const active=cases.filter(matches),current=active.findIndex(r=>r.id===record.id),next=(current+(event.key==='ArrowRight'?1:active.length-1))%active.length;if(active[next])spokes.get(active[next].id).focus();}});
  spokes.set(record.id,group);
});
// Ring letters link the chart to the subject key without relying on color alone.
subjects.forEach((_,i)=>{const y=450-inner-band*(i+.5);svgNode('rect',{x:443,y:y-6,width:14,height:12,fill:'var(--paper)','pointer-events':'none'});svgNode('text',{x:450,y,class:'ring-letter','text-anchor':'middle','dominant-baseline':'central','pointer-events':'none'}).textContent=String.fromCharCode(65+i);});
$('subject-key').innerHTML=subjects.map((issue,i)=>`<button data-subject="${i}" aria-pressed="false"><span class="swatch" style="--color:${colors[i]}"></span><span class="letter">${String.fromCharCode(65+i)}</span><span>${esc(issue)}</span><small>${cases.filter(r=>r.issues.includes(issue)).length}</small></button>`).join('');
function matches(record){const query=$('search').value.trim().toLowerCase();return (subject===null||record.issues.includes(subjects[subject]))&&(!query||[record.id,record.name,record.topic,record.note,record.start_year,...record.issues,...record.courts].join(' ').toLowerCase().includes(query));}
function render(){
  const visible=cases.filter(matches),active=new Set(visible.map(r=>r.id));
  for(const [id,group] of spokes){const match=active.has(id);group.classList.toggle('muted',!match);group.setAttribute('tabindex',match?'0':'-1');group.setAttribute('aria-disabled',String(!match));}
  $('count').textContent=`${visible.length} / ${cases.length}`;
  $('case-list').innerHTML=visible.map(r=>`<button class="case-row${r.id===selected?' selected':''}" data-case="${r.id}" aria-pressed="${r.id===selected}"><span class="row-number">${String(cases.indexOf(r)+1).padStart(2,'0')}</span><span class="row-name">${esc(r.name)}<span class="row-tags">${r.issues.map(issue=>`<i style="background:${colors[subjects.indexOf(issue)]}" title="${esc(issue)}"></i>`).join('')}<small>${esc(r.id)}</small></span></span><span class="row-year">${r.start_year||'—'}</span></button>`).join('');
  $('empty').hidden=visible.length>0;$('clear-subject').hidden=subject===null;
  $('subject-key').querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed',String(+button.dataset.subject===subject)));
  if(selected&&!active.has(selected))clearSelection();
}
function clearSelection(){selected=null;$('selection').hidden=true;$('center-kicker').textContent='THE LEGAL COLLECTION';$('center-number').textContent='53';$('center-title').textContent='Legal matters';$('center-description').innerHTML='One spoke, one case.<br>Read the colors from the inside out.';$('center-open').hidden=true;for(const group of spokes.values()){group.classList.remove('selected');group.setAttribute('aria-pressed','false');}}
function selectCase(id){
  const r=records.get(id);if(!r||!matches(r))return;selected=id;
  for(const [key,group] of spokes){group.classList.toggle('selected',key===id);group.setAttribute('aria-pressed',String(key===id));}
  $('center-kicker').textContent=`${id} / ${r.start_year||'YEAR TO VERIFY'}`;
  $('center-number').textContent=String(cases.findIndex(r=>r.id===id)+1).padStart(2,'0');$('center-title').textContent=r.name;$('center-description').textContent=r.issues.join(' / ');$('center-open').hidden=false;
  $('selection').innerHTML=`<div class="selection-top"><span>SELECTED / ${esc(id)}</span><button id="selection-clear" aria-label="Clear selected case">×</button></div><h3>${esc(r.name)}</h3><p>${esc(r.topic)}</p><button id="selection-open">Read case file <span>↗</span></button>`;
  $('selection').hidden=false;$('selection-clear').onclick=()=>{clearSelection();render();};$('selection-open').onclick=()=>readSelected($('selection-open'));
  $('case-list').querySelectorAll('button').forEach(button=>{button.classList.toggle('selected',button.dataset.case===id);button.setAttribute('aria-pressed',String(button.dataset.case===id));});
}
function readSelected(element){if(!selected)return;const key=records.get(selected).document_keys[0]||null;openCase(selected,key,element);}
$('center-open').onclick=()=>readSelected($('center-open'));
$('case-list').onclick=event=>{const button=event.target.closest('[data-case]');if(button)selectCase(button.dataset.case);};
$('subject-key').onclick=event=>{const button=event.target.closest('[data-subject]');if(button){subject=subject===+button.dataset.subject?null:+button.dataset.subject;render();}};
$('clear-subject').onclick=()=>{subject=null;render();};$('search').oninput=render;
$('reset').onclick=()=>{subject=null;$('search').value='';render();};
document.addEventListener('keydown',event=>{if(event.key==='/'&&!event.target.closest('input,textarea,dialog')){event.preventDefault();$('search').focus();}if(event.key==='Escape'&&!document.querySelector('dialog[open]')){clearSelection();render();}});
function zoom(factor){zoomLevel=Math.max(1,Math.min(2.5,zoomLevel*factor));const viewport=document.querySelector('.wheel-viewport');$('wheel-stage').style.width=`${Math.min(viewport.clientWidth,viewport.clientHeight)*zoomLevel}px`;$('zoom-out').disabled=zoomLevel===1;if(zoomLevel===1){viewport.scrollTop=0;viewport.scrollLeft=0;}}
$('zoom-in').onclick=()=>zoom(1.25);$('zoom-out').onclick=()=>zoom(1/1.25);$('fit').onclick=()=>{zoomLevel=1;zoom(1);};
window.addEventListener('resize',()=>zoom(1));
render();zoom(1);

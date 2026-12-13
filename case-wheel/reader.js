function documentEntry(doc){return `<div class="document-entry"><a href="${esc(safeURL(doc.pdf))}" target="_blank" rel="noopener"><img src="${esc(safeURL(doc.image))}" alt="First page"></a><div><a href="${esc(safeURL(doc.pdf))}" target="_blank" rel="noopener">${esc(doc.title)} ↗</a><p>${esc(doc.type)} · ${esc(doc.date||doc.year||'Date not indexed')} · ${doc.pages} pages</p><p>${esc(doc.court||'Court not indexed')}${doc.docket?' · '+esc(doc.docket):''}</p></div></div>`;}
function openCase(id,key=null,element=null,page=1) {
  const record=records.get(id);if(!record)return;
  opener=element;const selected=docs.get(key),pageImage=scenePages.find(item=>item.doc_key===key&&item.page===page)?.image,related=record.document_keys.map(docKey=>docs.get(docKey)).filter(Boolean);

  $('reader-id').textContent=record.id+' / CASE FILE';
  $('reader-content').innerHTML=`<p class="eyebrow">${esc(record.record_type)} / ${esc(record.topic)}</p><h2 id="reader-title">${esc(record.name)}</h2><p class="case-summary">${esc(record.note)}</p>${selected?`<figure class="document-preview"><a href="${esc(safeURL(selected.pdf+'#page='+page))}" target="_blank" rel="noopener"><img src="${esc(safeURL(page===1?selected.image:pageImage))}" alt="Page ${page} of ${esc(selected.title)}"></a><figcaption>${esc(selected.title)} · Page ${page} of ${selected.pages}<a href="${esc(safeURL(selected.pdf+'#page='+page))}" target="_blank" rel="noopener">Open source PDF at page ${page} ↗</a></figcaption></figure>`:''}<dl class="case-meta"><dt>Indexed year</dt><dd>${esc(record.start_year||"Not indexed")}</dd><dt>Court / tribunal</dt><dd>${esc(record.courts.join("; ")||"Not indexed")}</dd></dl><h3 class="section-title">Sources</h3>${related.map(documentEntry).join("")||'<a href="'+esc(safeURL(record.link))+'" target="_blank" rel="noopener">Open public source ↗</a>'}<div class="reader-note">This archive reflects the October 2026 research. Allegations are distinct from court findings.</div>`;
  if(!$('reader').open)$('reader').showModal();$('reader').scrollTop=0;
}
$('reader-close').onclick=()=>{$('reader').close();};
$('reader').addEventListener('close',()=>{if(opener?.isConnected)opener.focus({preventScroll:true});});
function renderIndex(){const query=$('index-search').value.trim().toLowerCase();const result=countable.filter(record=>!query||[record.id,record.name,record.topic,record.note,...record.issues].join(' ').toLowerCase().includes(query));
  $('index-count').textContent=`${result.length} matching records`;
  $('index-list').innerHTML=result.map(record=>`<button class="index-row" data-case="${esc(record.id)}"><small>${esc(record.id)}</small><span>${esc(record.name)}<small>${esc(record.issues.join(' · '))}</small></span><small>${esc(record.record_type)}<br>${record.document_keys.length} documents</small><i aria-hidden="true">↗</i></button>`).join('')||'<p>No matching records.</p>';
}
$('index-open').onclick=()=>{renderIndex();$('index').showModal();};$('index-search').oninput=renderIndex;
$('index-list').onclick=event=>{const button=event.target.closest('[data-case]');if(button)openCase(button.dataset.case,null,button);};

document.querySelectorAll('[data-close]').forEach(button=>button.onclick=()=>$(button.dataset.close).close());
for(const id of ['reader','index','about'])$(id).addEventListener('click',event=>{if(event.target!==$(id))return;const box=$(id).getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)$(id).close();});
$('about-open').onclick=()=>$('about').showModal();

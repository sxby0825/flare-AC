/* Lazy, table-only adapter over the same working document as the list. */
(function () {
  'use strict';
  const t = window.FlareEditorI18n?.t || ((text,...args)=>text.replace(/\{(\d+)\}/g,(_,i)=>String(args[i]??'')));
  const $=id=>document.getElementById(id);
  let ui,table=null,active=false,loading=false,baseline='',selected=[],column=0,assets;
  const clone=value=>JSON.parse(JSON.stringify(value));
  const trusted=document.querySelector('meta[name=trusted-mode]')?.content==='true';
  function appCategories(){return ui.store.working.appCategories||[];}
  // An application row names its category in the Location column: "apps"
  // is an application without one, "app:<ID>" one in that category.
  function rowLocation(item,location){return location==='apps'&&item.Category&&appCategories().some(c=>c.ID===item.Category)?'app:'+item.Category:location;}
  function snapshotRows(){return ui.store.viewEntries().map(({item,location})=>({...clone(item),Location:rowLocation(item,location)}));}
  function rows(){return Array.from({length:table.countRows()},(_,r)=>({...table.getSourceDataAtRow(table.toPhysicalRow(r))}));}
  function serial(data){return JSON.stringify(data.map(r=>[r._key||'',r.Name||'',r.URL||'',r.Location||'',r.Icon||'',r.Desc||'',!!r.Private]));}
  function notify(){if(!loading&&ui)ui.syncStatus();}
  function finish(){const editor=table?.getActiveEditor();if(editor?.isOpened())editor.finishEditing(false);}
  // Every place reads "应用区 · 分类" or "书签区 · 分类", so both kinds can be told apart in one list.
  function labels(){const bookmarks=ui.store.working.categories;return Object.fromEntries([['apps',t('editor.applications_uncategorized')],...appCategories().map(c=>['app:'+c.ID,t('editor.applications_in_category',{name:c.Name})]),['category:',t('editor.bookmarks_in_category',{name:bookmarks.length?t('editor.default_category',{name:bookmarks[0].Name}):t('editor.uncategorized_bookmarks')})],...bookmarks.map(c=>['category:'+c.ID,t('editor.bookmarks_in_category',{name:c.Name})])]);}
  // Pasted place names become the place they name: the full label, the bare
  // category name when it is unique, or the bare area names.
  function fromLabels(changes){const known=labels(),byName=new Map(),bare=new Map();for(const [key,label] of Object.entries(known))byName.set(label,key);
    for(const c of appCategories())bare.set(c.Name,bare.has(c.Name)?null:'app:'+c.ID);for(const c of ui.store.working.categories)bare.set(c.Name,bare.has(c.Name)?null:'category:'+c.ID);
    bare.set(t('editor.applications'),'apps');
    let created=false;
    for(const change of changes||[]){if(!change||change[1]!=='Location'||Object.hasOwn(known,change[3]))continue;const text=String(change[3]??'').trim().replace(/\s*[·・]\s*/g,' · ');let key=byName.get(text)??bare.get(text);
      // "应用区 · 新分类" or "书签区 · 新分类" of a category that does not exist yet creates it,
      // so rows pasted from another Flare keep their categories.
      if(!key){const named=newCategory(text);if(named){key=named;created=true;}}
      if(key)change[3]=key;}
    if(created){moveOptions();setTimeout(()=>{if(table&&active){table.updateSettings({columns:columns()});ui.render();}},0);}}
  function areaPrefix(key){const marker='\u0000';const label=t(key,{name:marker});const at=label.indexOf(marker);return at>0&&at===label.length-1?label.slice(0,at).replace(/\s*[·・]\s*$/,''):null;}
  function newCategory(text){
    for(const [key,app] of [['editor.applications_in_category',true],['editor.bookmarks_in_category',false]]){
      const prefix=areaPrefix(key);if(!prefix||!text.startsWith(prefix+' · '))continue;
      const name=text.slice(prefix.length+3).trim();if(!name||name.length>256)return null;
      const list=app?(ui.store.working.appCategories||(ui.store.working.appCategories=[])):ui.store.working.categories;
      const existing=list.find(c=>c.Name.trim()===name);if(existing)return (app?'app:':'category:')+existing.ID;
      if(!app&&name==='[Flare 应用]')return null;
      const category={ID:ui.store.categoryID(),Name:name};if(!app)category.Private=!trusted;list.push(category);
      return (app?'app:':'category:')+category.ID;
    }
    return null;
  }
  function columns(){const list=[{data:'Name'},{data:'URL'},{data:'Location',editor:'select',selectOptions:labels(),renderer(instance,td,row,col,prop,value,properties){Handsontable.renderers.TextRenderer(instance,td,row,col,prop,labels()[value]||t('editor.missing_category',{location:value}),properties);}},{data:'Icon'},{data:'Desc'}];if(!trusted)list.push({data:'Private',type:'checkbox',className:'htCenter'});return list;}
  function headers(){const list=[t('editor.name'),t('editor.address'),t('editor.location'),t('editor.icon'),t('editor.description')];if(!trusted)list.push(t('editor.batch_private_column'));return list;}
  // The rows of every selected range, once each, in table order.
  function selectedRows(){const rows=new Set();for(const [r1,,r2] of table?.getSelected()||[])for(let r=Math.max(0,Math.min(r1,r2));r<=Math.max(r1,r2);r++)if(r<table.countRows())rows.add(r);return [...rows].sort((a,b)=>a-b);}
  function moveOptions(){const select=$('batch-move');select.replaceChildren();const first=document.createElement('option');first.value='';first.textContent=t('editor.batch_move_to');select.append(first);for(const [key,label] of Object.entries(labels())){const o=document.createElement('option');o.value=key;o.textContent=label;select.append(o);}select.value='';}
  function bulkState(){const none=!table||!selectedRows().length;$('batch-move').disabled=none;for(const id of ['batch-private','batch-public']){$(id).disabled=none;$(id).hidden=trusted;}}
  function bulkSet(prop,value){finish();const rows=selectedRows();if(!rows.length)return;table.setDataAtRowProp(rows.map(r=>[r,prop,value]),'flare-bulk');table.render();notify();ui.setStatus(t('editor.batch_rows_updated',{count:rows.length}));}
  function select(r1,c1,r2){selected=Array.from({length:Math.abs(r2-r1)+1},(_,i)=>Math.min(r1,r2)+i).filter(r=>r>=0&&r<table.countRows());column=Math.max(0,c1);$('batch-selection').textContent=t('editor.row_selection_count',{total:table.countRows(),selected:selected.length});$('batch-delete').disabled=!selected.length;$('batch-edit').disabled=!selected.length;$('batch-up').disabled=selected.length!==1||selected[0]===0;$('batch-down').disabled=selected.length!==1||selected[0]===table.countRows()-1;bulkState();}
  function buildDocument(data){const doc=ui.store.toJSON();doc.apps=[];doc.bookmarks=[];for(const row of data){const {Location,...item}=row;if(item.Private===undefined||item.Private===null)delete item.Private;else item.Private=item.Private===true;const place=String(Location||''),app=place==='apps'||place.startsWith('app:');item.Category=place==='apps'?'':place.startsWith('app:')?(appCategories().some(c=>c.ID===place.slice(4))?place.slice(4):''):place.startsWith('category:')?place.slice(9):place;(app?doc.apps:doc.bookmarks).push(item);}return doc;}
  function validate(data){const known=labels();for(let r=0;r<data.length;r++){const row=data[r];if(!String(row.Name||'').trim())return{row:r,col:0,error:t('editor.enter_a_name_or_delete_the_empty_row')};if(!String(row.URL||'').trim())return{row:r,col:1,error:t('editor.enter_an_address_or_delete_the_empty_row')};if(!Object.hasOwn(known,row.Location))return{row:r,col:2,error:t('editor.choose_a_valid_location')};}}
  function focusError(error){table.selectCell(error.row,error.col);table.scrollViewportTo(error.row,error.col);ui.setStatus(t('editor.row_error',{row:error.row+1,error:error.error}),true);}
  const adapter={
    get active(){return active;},
    get dirty(){if(!active||!table)return false;const editor=table.getActiveEditor();return !!(editor?.isOpened()&&String(editor.getValue())!==String(editor.originalValue))||serial(rows())!==baseline;},
    flush(){if(!active||!table)return true;finish();const data=rows(),invalid=validate(data);if(invalid){focusError(invalid);return false;}ui.store.working=FlareEditorState.normalize(buildDocument(data));baseline=serial(data);ui.syncStatus();return true;},
    refresh(){if(!active||!table)return;loading=true;table.updateSettings({columns:columns(),colHeaders:headers()});moveOptions();table.loadData(snapshotRows());baseline=serial(rows());selected=[];$('batch-selection').textContent=t('editor.row_count',{count:table.countRows()});for(const id of ['batch-edit','batch-delete','batch-up','batch-down'])$(id).disabled=true;bulkState();loading=false;notify();},
    exportDraft(){finish();return active?FlareEditorState.payload(buildDocument(rows())):ui.store.toJSON();},
    locateError(result){const [collection,index,field]=result.field.split('.');const item=ui.store.working[collection]?.[Number(index)];const row=rows().findIndex(r=>r._key===item?._key);focusError({row:Math.max(0,row),col:{Name:0,URL:1,Category:2}[field]||0,error:result.error});}
  };
  function loadAssets(){
    const version=document.documentElement.dataset.editorAssetVersion || '';
    const assetURL=name=>'/assets/editor/'+name+'?v='+encodeURIComponent(version);
    if(assets)return assets;
    if(!document.querySelector('link[data-flare-batch-style]')){const css=document.createElement('link');css.rel='stylesheet';css.dataset.flareBatchStyle='';css.href=assetURL('handsontable.full.min.css');document.head.append(css);}
    const load=src=>new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=src;script.onload=resolve;script.onerror=()=>{script.remove();reject(Error(t('editor.cannot_load_batch_editing_please_retry')));};document.head.append(script);});
    assets=load(assetURL('handsontable.full.min.js')).then(()=>load(assetURL('zh-CN.min.js'))).catch(error=>{assets=null;throw error;});return assets;

  }

  async function enter(){if(!ui?.store||ui.saving||ui.hasOpenDialog||active)return;try{ui.setStatus(t('editor.loading_batch_editing'));await loadAssets();if(ui.saving||ui.hasOpenDialog)return;active=true;$('list-view').hidden=true;$('batch-view').hidden=false;document.querySelector('.menu').open=false;if(table){adapter.refresh();table.render();$('leave-batch').focus();return;}loading=true;
    table=new Handsontable($('batch-table'),{data:snapshotRows(),dataSchema:{Name:'',URL:'',Location:'apps',Icon:'',Desc:'',Private:document.querySelector('meta[name=trusted-mode]')?.content!=='true'},columns:columns(),language:document.documentElement.lang==='en'?'en-US':'zh-CN',colHeaders:headers(),colWidths:trusted?[180,300,200,160,260]:[180,300,200,160,260,70],rowHeaders:true,height:'auto',manualRowMove:true,outsideClickDeselects:false,licenseKey:'non-commercial-and-evaluation',contextMenu:['row_above','row_below','---------','undo','redo','---------','cut','copy'],beforeChange:fromLabels,afterSelectionEnd:select,afterDeselect:bulkState,afterChange:notify,afterCreateRow:notify,afterRemoveRow:notify,afterRowMove:notify});
    baseline=serial(rows());moveOptions();bulkState();loading=false;$('batch-selection').textContent=t('editor.row_count',{count:table.countRows()});$('leave-batch').focus();notify();
  }catch(error){active=false;loading=false;$('list-view').hidden=false;$('batch-view').hidden=true;ui.setStatus(error.message,true);}}
  function leave(){if(ui.saving||!adapter.flush())return;active=false;table.deselectCell();table.unlisten();$('batch-view').hidden=true;$('list-view').hidden=false;ui.render();document.querySelector('.menu summary').focus();}
  function init(){ui=window.FlareEditorUI;ui.registerBatch(adapter);window.FlareEditorBatch=adapter;
    $('open-batch').onclick=enter;$('leave-batch').onclick=leave;
    $('batch-add').onclick=()=>{finish();const row=table.countRows();table.alter('insert_row',row,1);table.selectCell(row,0);const editor=table.getActiveEditor();if(editor){editor.beginEditing();editor.focus();}notify();};
    $('batch-edit').onclick=()=>{finish();if(!selected.length)return;table.selectCell(selected[0],column);const editor=table.getActiveEditor();if(editor){editor.beginEditing();editor.focus();}notify();};
    $('batch-delete').onclick=()=>{finish();if(!selected.length||!confirm(t('editor.confirm_delete_selected_rows',{count:selected.length})))return;[...selected].sort((a,b)=>b-a).forEach(r=>table.alter('remove_row',r,1));selected=[];for(const id of ['batch-edit','batch-delete','batch-up','batch-down'])$(id).disabled=true;notify();};
    for(const [id,offset]of[['batch-up',-1],['batch-down',1]])$(id).onclick=()=>{finish();if(selected.length!==1)return;const target=selected[0]+offset;table.getPlugin('manualRowMove').moveRow(selected[0],target);table.render();table.selectCell(target,column);notify();};
    $('batch-move').onchange=()=>{const value=$('batch-move').value;if(value)bulkSet('Location',value);$('batch-move').value='';};
    $('batch-private').onclick=()=>bulkSet('Private',true);
    $('batch-public').onclick=()=>bulkSet('Private',false);
    $('batch-categories').onclick=()=>{if(adapter.flush())$('manage-categories').click();};
    $('batch-reset').onclick=()=>{if(!adapter.dirty||confirm(t('editor.discard_table_edits_not_yet_synchronized_changes_already_in')))adapter.refresh();};
    $('batch-table').addEventListener('input',notify);
    if(location.pathname==='/settings/content/batch'||new URLSearchParams(location.search).get('view')==='batch')enter();
  }
  document.addEventListener('flare-editor-ready',init,{once:true});if(window.FlareEditorUI?.store)init();
})();

// Application categories, privacy and bulk changes in the content editor,
// and the import / export page, against the production client and mocked services.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require(require.resolve('playwright',{paths:[__dirname,path.join(__dirname,'../clock')]}));
const root=path.resolve(__dirname,'../..');

async function serve(handler){const server=http.createServer(handler);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));return server;}
const launch=()=>chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox']});

test('every message the editor client uses is sent to it',async()=>{
 // The service sends only the listed messages; the fixture sends all of them.
 const go=await fs.readFile(path.join(root,'internal/pages/editor/i18n.go'),'utf8');
 const sent=new Set([...go.matchAll(/"((?:editor|privacy)\.[a-z0-9_]+)"/g)].map(m=>m[1]));
 for(const file of ['app.js','batch.js','app-categories.js']){
  const source=await fs.readFile(path.join(root,'internal/pages/editor/client',file),'utf8');
  for(const [,key] of source.matchAll(/\bt\('((?:editor|privacy)\.[a-z0-9_]+)'/g))assert.ok(sent.has(key),`${file}: ${key} is not sent to the editor`);
 }
});

async function editorPage(doc,{trusted=false}={}){
 const {messages,render}=await require('./fixture.cjs').editorFixture(root);
 const server=await serve(async(req,res)=>{
  if(req.url==='/settings/content/csrf'){res.setHeader('content-type','application/json');res.end(JSON.stringify({csrfToken:'t'}));return;}
  if(req.url==='/settings/content/document'){res.setHeader('content-type','application/json');res.end(JSON.stringify(doc));return;}
  const pathname=new URL(req.url,'http://flare.test').pathname;
  let file=null;
  if(pathname==='/settings/content')file=path.join(root,'embed/templates/editor.html');
  else if(pathname.startsWith('/assets/editor-ui/'))file=path.join(root,'internal/pages/editor/client',path.basename(pathname));
  else if(pathname.startsWith('/assets/editor/'))file=path.join(root,'embed/assets/vendor/editor-assets',path.basename(pathname));
  if(!file){res.writeHead(404);res.end();return;}
  res.setHeader('content-type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':'text/html');
  let content=await fs.readFile(file);
  if(pathname==='/settings/content'){content=render(content.toString('utf8'));if(trusted)content=content.replace('<head>','<head><meta name="trusted-mode" content="true">');}
  res.end(content);
 });
 const browser=await launch();
 const page=await browser.newPage({viewport:{width:1280,height:900}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto(`http://127.0.0.1:${server.address().port}/settings/content`);
 await page.waitForFunction(()=>window.FlareEditorUI?.store);
 return {page,messages,errors,async close(){await browser.close();server.close();}};
}
const fill=(text,values)=>Object.entries(values).reduce((s,[k,v])=>s.replace('{'+k+'}',v),text);

test('the list, the filter and the batch table know areas, categories and privacy',async()=>{
 const doc={version:'initial',categories:[{ID:'one',Name:'First'},{ID:'two',Name:'Second'}],appCategories:[{ID:'net',Name:'网络'},{ID:'sys',Name:'系统'}],
  apps:[{Name:'Alpha',URL:'http://a',Category:'net',Private:true},{Name:'Beta',URL:'http://b',Category:''},{Name:'Gamma',URL:'http://c',Category:'sys'}],bookmarks:[{Name:'Mark',URL:'http://m',Category:'one'}]};
 const {page,messages,errors,close}=await editorPage(doc);
 try{
  const names=()=>page.locator('#entry-list .entry .entry-name').allTextContents();
  const row=name=>page.locator('.entry').filter({has:page.getByRole('button',{name,exact:true})});
  // The menu leads to the import of applications.
  assert.equal(await page.locator('.menu nav a[href="/settings/transfer?collection=apps"]').textContent(),messages['editor.import_export_apps']);
  // A private entry is marked; its place text is unchanged.
  assert.equal(await row('Alpha').locator('.entry-location').getAttribute('data-badge'),messages['editor.private_badge']);
  assert.equal(await row('Alpha').locator('.entry-location').textContent(),fill(messages['editor.applications_in_category'],{name:'网络'}));
  assert.equal(await row('Beta').locator('.entry-location').getAttribute('data-badge'),null);
  // The filter groups the places into applications and bookmarks.
  const groups=await page.locator('#location-filter optgroup').evaluateAll(list=>list.map(g=>[g.label,[...g.children].map(o=>o.value)]));
  assert.deepEqual(groups,[[messages['editor.applications'],['apps','app:net','app:sys']],[messages['editor.bookmark_area'],['category:','category:one','category:two']]]);
  // The entry form groups its places too.
  await row('Mark').getByRole('button',{name:'Mark',exact:true}).click();
  assert.deepEqual(await page.locator('#entry-location optgroup').evaluateAll(list=>list.map(g=>g.label)),[messages['editor.applications'],messages['editor.bookmark_area']]);
  assert.equal(await page.locator('#entry-location').inputValue(),'category:one');
  await page.keyboard.press('Escape');
  await page.locator('#location-filter').selectOption('app:net');
  assert.deepEqual(await names(),['Alpha']);
  await page.locator('#kind-tabs [data-kind="apps"]').click();
  assert.equal(await page.locator('#location-filter').isDisabled(),false);
  await page.locator('#location-filter').selectOption('app:sys');
  assert.deepEqual(await names(),['Gamma']);
  await page.locator('#location-filter').selectOption('category:one');
  assert.deepEqual(await names(),['Mark']);
  assert.equal(await page.locator('#kind-tabs [data-kind="all"]').getAttribute('aria-pressed'),'true');
  await page.locator('#location-filter').selectOption('all');

  // Batch editing.
  await page.locator('.menu summary').click();
  await page.locator('#open-batch').click();
  await page.waitForSelector('#batch-table .htCore tbody tr');
  const cell=(r,c)=>page.locator('#batch-table .ht_master .htCore tbody tr').nth(r).locator('td').nth(c);
  const headers=await page.locator('#batch-table .ht_clone_top thead th').allTextContents();
  assert.ok(headers.includes(messages['editor.batch_private_column']),headers.join('|'));
  // Places read "应用区 · …" and "书签区 · …".
  assert.equal(await cell(0,2).textContent(),fill(messages['editor.applications_in_category'],{name:'网络'}));
  assert.equal(await cell(1,2).textContent(),messages['editor.applications_uncategorized']);
  assert.equal(await cell(3,2).textContent(),fill(messages['editor.bookmarks_in_category'],{name:'First'}));
  // The Private column shows the state of each row.
  assert.deepEqual(await page.locator('#batch-table .ht_master .htCore tbody tr td input[type=checkbox]').evaluateAll(list=>list.map(i=>i.checked)),[true,false,false,false]);
  // The Location editor lists every place with its area.
  await cell(1,2).dblclick();
  const select=page.locator('.htSelectEditor');await select.waitFor();
  const choices=await select.locator('option').evaluateAll(list=>list.map(o=>[o.value,o.textContent]));
  assert.deepEqual(choices.map(c=>c[0]),['apps','app:net','app:sys','category:','category:one','category:two']);
  assert.equal(choices[4][1],fill(messages['editor.bookmarks_in_category'],{name:'First'}));
  await select.selectOption('app:sys');await cell(0,0).click();
  assert.equal(await cell(1,2).textContent(),fill(messages['editor.applications_in_category'],{name:'系统'}));
  // Without a selection the bulk tools are off.
  await page.locator('#batch-table .ht_master .htCore tbody tr').nth(0).locator('td').nth(0).click();
  assert.equal(await page.locator('#batch-private').isDisabled(),false);
  // Select rows 2-4 (Beta, Gamma, Mark) and change them at once.
  await cell(1,0).click();await cell(3,0).click({modifiers:['Shift']});
  assert.match(await page.locator('#batch-selection').textContent(),/3/);
  await page.locator('#batch-private').click();
  assert.deepEqual(await page.locator('#batch-table .ht_master .htCore tbody tr td input[type=checkbox]').evaluateAll(list=>list.map(i=>i.checked)),[true,true,true,true]);
  assert.equal(await page.locator('#save-status').textContent(),fill(messages['editor.batch_rows_updated'],{count:3}));
  // The move list holds every place; moving takes the rows to that place.
  const moves=await page.locator('#batch-move option').evaluateAll(list=>list.map(o=>o.value));
  assert.deepEqual(moves,['','apps','app:net','app:sys','category:','category:one','category:two']);
  await page.locator('#batch-move').selectOption('category:two');
  assert.equal(await page.locator('#batch-move').inputValue(),'');
  assert.equal(await cell(1,2).textContent(),fill(messages['editor.bookmarks_in_category'],{name:'Second'}));
  // Making one row public again.
  await cell(0,0).click();await page.locator('#batch-public').click();
  // Ctrl adds a separate row to the selection.
  await cell(1,0).click();await cell(3,0).click({modifiers:['Control']});
  await page.locator('#batch-move').selectOption('app:net');
  const draft=await page.evaluate(()=>window.FlareEditorBatch.exportDraft());
  assert.deepEqual(draft.apps.map(a=>[a.Name,a.Category,a.Private]),[['Alpha','net',false],['Beta','net',true],['Mark','net',true]]);
  assert.deepEqual(draft.bookmarks.map(b=>[b.Name,b.Category,b.Private]),[['Gamma','two',true]]);
  await page.locator('#leave-batch').click();
  const working=await page.evaluate(()=>JSON.parse(JSON.stringify(window.FlareEditorUI.store.toJSON())));
  assert.deepEqual(working.apps.map(a=>[a.Name,a.Category,a.Private]),[['Alpha','net',false],['Beta','net',true],['Mark','net',true]]);
  assert.equal(await page.locator('#save-changes').isDisabled(),false);
  if(process.env.EDITOR_SCREENSHOT_DIR)await page.screenshot({path:path.join(process.env.EDITOR_SCREENSHOT_DIR,'list.png'),fullPage:true});
  assert.deepEqual(errors,[]);
 }finally{await close();}
});

test('pasted places of categories that do not exist create them',async()=>{
 const doc={version:'initial',categories:[{ID:'one',Name:'First'}],appCategories:[],apps:[{Name:'Alpha',URL:'http://a',Category:''},{Name:'Beta',URL:'http://b',Category:''}],bookmarks:[{Name:'Mark',URL:'http://m',Category:'one'}]};
 const {page,messages,errors,close}=await editorPage(doc);
 try{
  await page.locator('.menu summary').click();await page.locator('#open-batch').click();
  await page.waitForSelector('#batch-table .htCore tbody tr');
  const cell=(r,c)=>page.locator('#batch-table .ht_master .htCore tbody tr').nth(r).locator('td').nth(c);
  // Paste the Location column of three rows, as copied from another Flare.
  await cell(0,2).click();await cell(2,2).click({modifiers:['Shift']});
  const app=name=>fill(messages['editor.applications_in_category'],{name}),mark=name=>fill(messages['editor.bookmarks_in_category'],{name});
  const text=[app('网络工具'),app('网络工具').replace(' · ','·'),mark('新书签')].join('\n');
  await page.evaluate(text=>{const data=new DataTransfer();data.setData('text/plain',text);document.activeElement.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));},text);
  await page.waitForFunction(()=>document.querySelectorAll('#batch-table .ht_master tbody tr')[2]?.children[3]?.textContent.includes('新书签'));
  assert.equal(await cell(0,2).textContent(),app('网络工具'));
  assert.equal(await cell(1,2).textContent(),app('网络工具'));
  const working=await page.evaluate(()=>JSON.parse(JSON.stringify(window.FlareEditorUI.store.toJSON())));
  assert.deepEqual(working.appCategories.map(c=>c.Name),['网络工具']);
  assert.deepEqual(working.categories.map(c=>c.Name),['First','新书签']);
  const draft=await page.evaluate(()=>window.FlareEditorBatch.exportDraft());
  const net=working.appCategories[0].ID,fresh=working.categories[1].ID;
  assert.deepEqual(draft.apps.map(a=>[a.Name,a.Category]),[['Alpha',net],['Beta',net]]);
  assert.deepEqual(draft.bookmarks.map(b=>[b.Name,b.Category]),[['Mark',fresh]]);
  // The Location choices list the new categories as well.
  await new Promise(r=>setTimeout(r,50));
  assert.ok((await page.locator('#batch-move option').evaluateAll(l=>l.map(o=>o.value))).includes('app:'+net));
  assert.deepEqual(errors,[]);
 }finally{await close();}
});

test('the icon field reports addresses that will not show',async()=>{
 const doc={version:'initial',categories:[],appCategories:[],apps:[{Name:'Alpha',URL:'http://a',Category:''}],bookmarks:[]};
 const {page,messages,errors,close}=await editorPage(doc);
 try{
  await page.getByRole('button',{name:'Alpha',exact:true}).click();
  await page.locator('#entry-dialog details').evaluate(d=>d.open=true);
  const warning=()=>page.locator('#icon-warning').textContent();
  await page.locator('#entry-icon').fill('//cdn.example/a.png');
  assert.equal(await warning(),messages['editor.icon_invalid']);
  await page.locator('#entry-icon').fill('http://127.0.0.1:9/missing.png');
  await page.waitForFunction(()=>document.querySelector('#icon-warning').textContent!=='');
  assert.equal(await warning(),messages['editor.icon_load_failed']);
  await page.locator('#entry-icon').fill('github');
  assert.equal(await warning(),'');
  assert.deepEqual(errors,[]);
 }finally{await close();}
});

test('leaving the batch table unchanged leaves nothing to save',async()=>{
 const doc={version:'initial',categories:[{ID:'one',Name:'First'}],appCategories:[],apps:[{Name:'Alpha',URL:'http://a',Category:''}],bookmarks:[{Name:'Mark',URL:'http://m',Category:'one',Private:false}]};
 const {page,errors,close}=await editorPage(doc);
 try{
  await page.locator('.menu summary').click();await page.locator('#open-batch').click();
  await page.waitForSelector('#batch-table .htCore tbody tr');
  await page.locator('#leave-batch').click();
  assert.equal(await page.locator('#save-changes').isDisabled(),true);
  assert.deepEqual(errors,[]);
 }finally{await close();}
});

test('the trusted mode has no privacy column or tools',async()=>{
 const doc={version:'initial',categories:[{ID:'one',Name:'First'}],appCategories:[],apps:[{Name:'Alpha',URL:'http://a',Category:''}],bookmarks:[]};
 const {page,messages,errors,close}=await editorPage(doc,{trusted:true});
 try{
  await page.locator('.menu summary').click();await page.locator('#open-batch').click();
  await page.waitForSelector('#batch-table .htCore tbody tr');
  const headers=await page.locator('#batch-table .ht_clone_top thead th').allTextContents();
  assert.ok(!headers.includes(messages['editor.batch_private_column']),headers.join('|'));
  assert.equal(await page.locator('#batch-private').isHidden(),true);
  assert.equal(await page.locator('#batch-public').isHidden(),true);
  assert.deepEqual(errors,[]);
 }finally{await close();}
});

test('the import page imports applications with their categories',async()=>{
 const messages=JSON.parse(await fs.readFile(path.join(root,'internal/i18n/locales/zh.json'),'utf8'));
 const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const source=await fs.readFile(path.join(root,'embed/templates/transfer.html'),'utf8');
 const html=source.replace(/\{\{ ?T \.Locale "([^"]+)" ?\}\}/g,(_,key)=>{assert.ok(Object.hasOwn(messages,key),'missing '+key);return escape(messages[key]);})
  .replace(/\{\{ if \.DebugMode \}\}.*?\{\{ end \}\}\{\{ if \.PageThemeRules \}\}.*?\{\{ end \}\}/s,'')
  .replace(/\{\{ template "[^"]+" \. \}\}/g,'').replace(/\{\{[^}]*\}\}/g,'');
 const requests=[];
 const server=await serve(async(req,res)=>{
  const url=new URL(req.url,'http://flare.test');
  if(url.pathname==='/settings/transfer'){res.setHeader('content-type','text/html');res.end(html);return;}
  if(url.pathname==='/settings/content/csrf'){res.setHeader('content-type','application/json');res.end(JSON.stringify({csrfToken:'t'}));return;}
  if(url.pathname==='/settings/transfer/preview'){let body='';for await(const chunk of req)body+=chunk;requests.push(body);res.setHeader('content-type','application/json');
   res.end(JSON.stringify({token:'tok',plan:{rows:[{source:'网络工具',target:'网络工具',name:'',url:'',action:'category',reason:''},{source:'',target:'',name:'motty',url:'https://m',action:'add',reason:''}],added:1,updated:0,skipped:0,invalid:0,categories:1,public:0}}));return;}
  if(url.pathname==='/settings/transfer/export'){requests.push(url.search);res.setHeader('content-type','application/yaml');res.setHeader('content-disposition','attachment; filename="flare-apps.yml"');res.end('categories: []\n');return;}
  res.writeHead(404);res.end();
 });
 const browser=await launch();
 try{
  const page=await browser.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.goto(`http://127.0.0.1:${server.address().port}/settings/transfer?collection=apps`);
  assert.equal(await page.locator('#collection').inputValue(),'apps');
  assert.equal(await page.locator('#import-title').textContent(),messages['transfer.import_apps']);
  assert.equal(await page.locator('#folder-label').textContent(),messages['transfer.apps_target_category']);
  assert.equal(await page.locator('#folder').inputValue(),'');
  await page.locator('#collection').selectOption('bookmarks');
  assert.equal(await page.locator('#folder').inputValue(),messages['transfer.import_bookmarks']);
  await page.locator('#collection').selectOption('apps');
  assert.equal(await page.locator('#folder').inputValue(),'');
  await page.locator('#export-yaml').click();await new Promise(r=>setTimeout(r,300));
  assert.ok(requests.some(r=>r.includes('collection=apps')&&r.includes('format=yaml')),requests.join());
  await page.locator('#file').setInputFiles({name:'apps.yml',mimeType:'application/yaml',buffer:Buffer.from('categories:\n  - id: n\n    title: 网络工具\n')});
  await page.locator('#preview-button').click();await page.locator('#preview').waitFor();
  assert.ok(requests.some(r=>r.includes('name="collection"\r\n\r\napps')),'collection not sent');
  const rows=await page.locator('#rows tr').evaluateAll(list=>list.map(tr=>[...tr.children].map(td=>td.textContent)));
  assert.deepEqual(rows[0],['网络工具','网络工具','—','—',messages['transfer.category_row']]);
  assert.equal(rows[1][1],messages['transfer.uncategorized']);
  assert.equal(await page.locator('#commit').isDisabled(),false);
  assert.equal(await page.locator('#commit').textContent(),messages['transfer.confirm_apps'].replace('{0}','1').replace('{1}','1'));
  assert.deepEqual(errors,[]);
 }finally{await browser.close();server.close();}
});

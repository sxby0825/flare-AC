// Application categories in the editor, against the production client and
// a mocked document service (no Go binary needed).
const {test}=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require(require.resolve('playwright',{paths:[__dirname,path.join(__dirname,'../clock')]}));

test('applications keep, change and lose their application category',async()=>{
 const root=path.resolve(__dirname,'../..');
 const {messages,render:renderEditor}=await require('./fixture.cjs').editorFixture(root);
 const doc={version:'initial',categories:[{ID:'one',Name:'First'}],appCategories:[{ID:'net',Name:'网络'}],
  apps:[{Name:'Alpha',URL:'http://a',Category:'net'},{Name:'Beta',URL:'http://b',Category:''}],bookmarks:[]};
 let posted=null;
 const server=http.createServer(async(req,res)=>{
  if(req.url==='/settings/content/csrf'){res.setHeader('content-type','application/json');res.end(JSON.stringify({csrfToken:'fixture-token'}));return;}
  if(req.url==='/settings/content/document'){
   if(req.method==='POST'){let body='';for await(const chunk of req)body+=chunk;posted=JSON.parse(body);res.setHeader('content-type','application/json');res.end(JSON.stringify({saved:true,document:{...posted,version:'next'}}));return;}
   res.setHeader('content-type','application/json');res.end(JSON.stringify(doc));return;}
  const pathname=new URL(req.url,'http://flare.test').pathname;
  const file=pathname==='/settings/content'?path.join(root,'embed/templates/editor.html'):pathname.startsWith('/assets/editor-ui/')?path.join(root,'internal/pages/editor/client',path.basename(pathname)):null;
  if(!file){res.writeHead(404);res.end();return;}
  res.setHeader('content-type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':'text/html');const content=await fs.readFile(file);res.end(pathname==='/settings/content'?renderEditor(content.toString('utf8')):content);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try{
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:1100,height:900}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',d=>d.accept());
  await page.goto(`http://127.0.0.1:${server.address().port}/settings/content`);
  await page.waitForFunction(()=>window.FlareEditorUI?.store);
  const row=name=>page.locator('.entry').filter({has:page.getByRole('button',{name,exact:true})});
  const working=()=>page.evaluate(()=>JSON.parse(JSON.stringify(window.FlareEditorUI.store.toJSON())));
  // The list names the application category of an application.
  assert.equal(await row('Alpha').locator('.entry-location').textContent(),messages['editor.applications_in_category'].replace('{name}','网络'));
  assert.equal(await row('Beta').locator('.entry-location').textContent(),messages['editor.applications_uncategorized']);
  // An application gets a category in the form.
  await row('Beta').getByRole('button',{name:'Beta',exact:true}).click();
  assert.equal(await page.locator('#entry-app-category-field').isVisible(),true);
  assert.deepEqual(await page.locator('#entry-app-category option').allTextContents(),[messages['editor.app_category_none'],'网络']);
  await page.locator('#entry-app-category').selectOption('net');
  await page.locator('#entry-form').getByRole('button',{name:messages['editor.done'],exact:true}).click();
  assert.equal((await working()).apps[1].Category,'net');
  // Editing something else keeps the category.
  await row('Alpha').getByRole('button',{name:'Alpha',exact:true}).click();
  assert.equal(await page.locator('#entry-app-category').inputValue(),'net');
  await page.locator('#entry-name').fill('Alpha 2');
  await page.locator('#entry-form').getByRole('button',{name:messages['editor.done'],exact:true}).click();
  assert.deepEqual((await working()).apps.map(a=>[a.Name,a.Category]),[['Alpha 2','net'],['Beta','net']]);
  // A bookmark location hides the field and the entry leaves the applications.
  await row('Beta').getByRole('button',{name:'Beta',exact:true}).click();
  await page.locator('#entry-location').selectOption('category:one');
  assert.equal(await page.locator('#entry-app-category-field').isVisible(),false);
  await page.locator('#entry-form').getByRole('button',{name:messages['editor.done'],exact:true}).click();
  let state=await working();
  assert.deepEqual(state.bookmarks.map(b=>[b.Name,b.Category]),[['Beta','one']]);
  // Managing application categories: add, rename, count, delete.
  await page.locator('#manage-categories').click();
  assert.equal(await page.locator('#app-category-section').isVisible(),true);
  assert.equal(await page.locator('#app-category-list .category').count(),1);
  assert.equal(await page.locator('#app-category-list .category-tools span').first().textContent(),messages['editor.app_count'].replace('{count}','1'));
  await page.locator('#new-app-category-name').fill('系统');await page.locator('#app-category-add-form button').click();
  await page.locator('#new-app-category-name').fill('网络');await page.locator('#app-category-add-form button').click();
  assert.equal(await page.locator('#app-category-error').textContent(),messages['editor.the_name_must_not_be_empty_duplicated_or_reserved']);
  await page.locator('#new-app-category-name').fill('');
  await page.locator('#app-category-list input').first().fill('网络工具');await page.locator('#app-category-list input').first().dispatchEvent('change');
  await page.locator('#app-category-list .category').nth(1).getByRole('button',{name:messages['editor.move_up'],exact:true}).click();
  state=await working();
  assert.deepEqual(state.appCategories.map(c=>c.Name),['系统','网络工具']);
  // Deleting a category leaves its applications uncategorized.
  await page.locator('#app-category-list .category').nth(1).getByRole('button',{name:messages['editor.delete'],exact:true}).click();
  state=await working();
  assert.deepEqual(state.appCategories.map(c=>c.Name),['系统']);
  assert.equal(state.apps[0].Category,'');
  await page.locator('#close-categories').click();
  // The bookmark categories are untouched.
  assert.deepEqual(state.categories,[{ID:'one',Name:'First'}]);
  // Saving sends the application categories.
  await page.locator('#save-changes').click();
  await page.waitForFunction(()=>!document.getElementById('save-changes').disabled===false);
  await page.waitForTimeout(300);
  assert.ok(posted,'nothing was saved');
  assert.deepEqual(posted.appCategories.map(c=>c.Name),['系统']);
  assert.deepEqual(posted.apps.map(a=>[a.Name,a.Category]),[['Alpha 2','']]);
  // A reference to a missing application category is refused before saving.
  posted=null;
  await page.evaluate(()=>{window.FlareEditorUI.store.working.apps[0].Category='missing';window.FlareEditorUI.render();});
  await page.locator('#save-changes').click();await page.waitForTimeout(300);
  assert.equal(posted,null);
  assert.equal(await page.locator('#error-location').textContent(),messages['editor.application_category_missing']);
  assert.deepEqual(errors,[]);
 }finally{await browser?.close();server.close();}
});

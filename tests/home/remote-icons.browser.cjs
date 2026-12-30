// Remote icons on the homepage: a custom image address and a favicon
// service. Renders the production stylesheet with the markup of
// fn.RemoteIcon and checks proportions and the placeholder of a failed image.
// Run: node tests/home/remote-icons.browser.cjs  (CHROMIUM_EXECUTABLE optional;
// SCREENSHOT=path saves a picture).
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const zlib=require('node:zlib');
const {chromium}=require(require.resolve('playwright',{paths:[__dirname,path.join(__dirname,'../clock')]}));
const root=path.resolve(__dirname,'../..');

// The generated inline stylesheet, as the homepage sends it.
const source=fs.readFileSync(path.join(root,'config/define/style.go'),'utf8');
const style=JSON.parse(source.slice(source.indexOf('"'),source.lastIndexOf('"')+1));
assert.ok(style.includes('flare-remote-icon'),'style.go is not regenerated: run go run build/build.go');

// A 64x16 red PNG: wider than high.
function png(w,h,[r,g,b]){const crcTable=[...Array(256)].map((_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
 const crc=buf=>{let c=0xffffffff;for(const x of buf)c=crcTable[(c^x)&255]^(c>>>8);return (c^0xffffffff)>>>0;};
 const chunk=(type,data)=>{const len=Buffer.alloc(4);len.writeUInt32BE(data.length);const td=Buffer.concat([Buffer.from(type),data]);const c=Buffer.alloc(4);c.writeUInt32BE(crc(td));return Buffer.concat([len,td,c]);};
 const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(w,0);ihdr.writeUInt32BE(h,4);ihdr[8]=8;ihdr[9]=2;
 const raw=Buffer.alloc((w*3+1)*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const o=y*(w*3+1)+1+x*3;raw[o]=r;raw[o+1]=g;raw[o+2]=b;}
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);}
const icon=src=>`<img class="flare-remote-icon" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="${src}"/>`;
const app=(name,src)=>`<div class="app-container"><a rel="noopener" href="#" class="app-item" title="${name}"><div class="app-icon">${icon(src)}</div><div class="app-text"><p class="app-title">${name}</p><p class="app-desc">${name}</p></div></a></div>`;

(async()=>{
 const server=http.createServer((req,res)=>{
  if(req.url==='/wide.png'){res.setHeader('content-type','image/png');res.end(png(64,16,[220,40,40]));return;}
  if(req.url==='/'){res.setHeader('content-type','text/html');res.end(`<!DOCTYPE html><html><head><style>${style}</style></head><body style="--flare-background:#2b3a45;--flare-primary:#ffffff;--flare-accent:#a3e635;--flare-icon:#c0d6e4;--flare-radius:6px;background:#2b3a45">
<div class="plugin-container" id="container-apps"><div class="apps-container clearfix">${app('wide','/wide.png')}${app('missing','/missing.png')}${app('unreachable','http://127.0.0.1:9/a.png')}</div></div>
<div class="plugin-container clearfix" id="container-bookmarks"><div class="bookmark-groups"><div class="bookmark-group-container pull-left"><h3 class="bookmark-group-title">B</h3><ul class="bookmark-list"><li><a class="bookmark" href="#">${icon('/wide.png')}<span>wide</span></a></li><li><a class="bookmark" href="#">${icon('/missing.png')}<span>missing</span></a></li></ul></div></div></div></body></html>`);return;}
  res.writeHead(404);res.end();
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:900,height:400}});
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(()=>[...document.images].every(i=>i.complete));
  const facts=await page.$$eval('img.flare-remote-icon',list=>list.map(i=>({src:i.getAttribute('src'),loaded:i.naturalWidth>0,w:i.getBoundingClientRect().width,h:i.getBoundingClientRect().height,fit:getComputedStyle(i).objectFit,app:!!i.closest('#container-apps')})));
  for(const f of facts){
   assert.equal(f.fit,'contain',f.src);
   assert.equal(f.loaded,f.src==='/wide.png',f.src);
   // The size of the layout applies to remote icons as to bundled ones.
   assert.deepEqual([f.w,f.h],f.app?[32,32]:[20,20],f.src);
  }
  // A failed image draws the placeholder: the tile and the mark of the
  // pseudo-elements exist only for an image that cannot be shown.
  const pseudo=await page.$$eval('img.flare-remote-icon',list=>list.map(i=>[getComputedStyle(i,'::before').backgroundColor,getComputedStyle(i,'::after').backgroundColor]));
  assert.ok(pseudo.every(([tile,mark])=>tile!=='rgba(0, 0, 0, 0)'&&mark==='rgb(192, 214, 228)'),JSON.stringify(pseudo));
  if(process.env.SCREENSHOT)await page.screenshot({path:process.env.SCREENSHOT});
  console.log('PASS: remote icons keep proportions and failed images show the placeholder');
 }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);process.exit(1);});

import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
process.env.NEXA_API_KEY='test-key'; process.env.PORT='0';
const originalFetch=global.fetch; const valid={title:'O bosque secreto',text:'Uma luz surgiu.',choices:[{id:'a',label:'Seguir',hint:'Perigo'}],isEnding:false};
let upstream=async()=>new Response(JSON.stringify({content:[{text:JSON.stringify(valid)}]}),{status:200});
global.fetch=(url,...args)=>String(url).includes('/v1/messages')?upstream(url,...args):originalFetch(url,...args); const {server}=await import('../server.js'); await once(server,'listening'); const base=`http://localhost:${server.address().port}`;
const req=(path,opts)=>fetch(base+path,opts); const story=(body)=>req('/api/story',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
test.after(()=>{global.fetch=originalFetch;server.close()});
test('serves page and assets',async()=>{const [h,j,c]=await Promise.all([req('/'),req('/app.js'),req('/styles.css')]);assert.equal(h.status,200);assert.equal(j.status,200);assert.equal(c.status,200);assert.match(await h.text(),/Entrelinhas/)});
test('rejects empty premise',async()=>{const r=await story({premise:' '});assert.equal(r.status,400);assert.deepEqual(await r.json(),{error:'Descreva a história base.'})});
test('returns valid chapter and sends context',async()=>{let received;upstream=async(url,opts)=>{received=JSON.parse(opts.body);return new Response(JSON.stringify({content:[{text:JSON.stringify(valid)}]}),{status:200})};const r=await story({premise:'Uma princesa',genre:'Fantasia',history:[{text:'Portão rangeu',choice:'Abrir'}]});assert.equal(r.status,200);assert.deepEqual(await r.json(),valid);assert.match(received.messages[0].content,/Portão rangeu/);assert.equal(received.model,'claude-fable-5-2')});
test('parses markdown JSON and handles provider failure',async()=>{upstream=async()=>new Response(JSON.stringify({content:[{text:'```json\n'+JSON.stringify(valid)+'\n```'}]}),{status:200});assert.deepEqual(await (await story({premise:'ponte'})).json(),valid);upstream=async()=>new Response('{}',{status:429});const r=await story({premise:'torre'});assert.equal(r.status,500)});
test('frontend exposes all current features',async()=>{const [h,j,c]=await Promise.all([readFile('public/index.html','utf8'),readFile('public/app.js','utf8'),readFile('public/styles.css','utf8')]);for(const x of ['id="library"','id="theme-toggle"','id="font-up"','id="save"'])assert.match(h,new RegExp(x));for(const x of ['entrelinhas-stories','renderFullStory','chapter-bar','dataset.font'])assert.match(j,new RegExp(x));assert.match(c,/\.dark/);assert.match(c,/\.chapter-bar/)})

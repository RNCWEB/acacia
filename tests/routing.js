import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import worker from "../worker.js";

globalThis.assets = {};
globalThis.cssHash = "";
const sqlite = new DatabaseSync(":memory:");
sqlite.exec(readFileSync(new URL("../schema.sql", import.meta.url), "utf8"));
const DB = {
  prepare(q) {
    return { bind(...args) {
      const st = sqlite.prepare(q);
      return {
        async all() { return { results: st.all(...args) }; },
        async first(key) { const row = st.get(...args); return key ? row?.[key] : row; },
        async run() { return { meta: st.run(...args) }; },
      };
    }};
  },
  async batch(stmts) { return Promise.all(stmts.map(s => s.all())); }
};
const query = (sql,...args) => sqlite.prepare(sql).run(...args);
query("INSERT INTO settings VALUES(1,'Olá','11990000000')");
for (const [id,name] of [["b","Buquês"],["e","Plantas externas (sol)"],["i","Plantas internas"]])
  query("INSERT INTO categories VALUES(?,?,0)",id,name);
for (const [id,name,phone] of [["old","Setor antigo","11991111111"],["bou","Buques","11992222222"],["ext","Plantas externas (sol)","11993333333"]])
  query("INSERT INTO sectors VALUES(?,?,0,'',?,'','',1,'Olá','')",id,name,phone);
for (const [id,cat] of [["p1","b"],["p2","b"],["p3","e"],["p4","i"]])
  query("INSERT INTO products VALUES(?,?,'',1000,NULL,?,'old','Disponível',1,0,'[]','')",id,id,cat);
const origin = "https://test.invalid";
async function api(path,data,status=200) {
  const response = await worker.fetch(new Request(origin+"/api/"+path,{
    method:data?"POST":"GET",
    headers:{Origin:origin,"X-Acacia":"1","Content-Type":"application/json","Content-Length":String(data?Buffer.byteLength(JSON.stringify(data)):0)},
    body:data?JSON.stringify(data):undefined,
  }),{DB},{waitUntil(){}});
  const value=await response.json();
  assert.equal(response.status,status,JSON.stringify(value));
  return value;
}
const line=id=>({id,qty:1,price:1000,status:"Disponível"});
const quote=(sector,ids,status=200)=>api("quote",{sector,lines:ids.map(line)},status);
const original=sqlite.prepare("SELECT * FROM products ORDER BY id").all();
const catalog=await api("catalog");
assert.deepEqual(catalog.products.map(p=>p.sector),["bou","bou","ext","routing-main"]);
assert.equal((await quote("bou",["p1","p2"])).phone,"11992222222");
assert.equal((await quote("ext",["p3"])).phone,"11993333333");
assert.equal((await quote("routing-main",["p4"])).phone,"11990000000");
await quote("old",["p1"],409);
await quote("bou",["p1","p3"],409);
// Exercise the actual storefront card, quick-order and checkout code without navigating.
const shop=readFileSync(new URL("../public/shop.js",import.meta.url),"utf8");
const cut=(a,b)=>shop.slice(shop.indexOf(a),shop.indexOf(b));
const navigations=[];
const ctx=vm.createContext({
  db:catalog, cart:{p1:1,p2:1,p3:1,p4:1}, Map, Object, JSON,
  encodeURIComponent, h:s=>String(s), price:p=>p.price, money:p=>String(p),
  find:(xs,id)=>xs.find(x=>x.id===id), api:(path,data)=>api(path,data),
  track(){}, warn:e=>{throw e}, refresh:async()=>{}, location:{assign:u=>navigations.push(u)},
  paymentText:()=>"Pix", FormData:class { *[Symbol.iterator](){yield* Object.entries({name:"Teste",mode:"Retirada",date:"2026-12-24",notes:"",card:""});} },
  $:()=>({}), contacts:()=>"",
});
vm.runInContext(cut("const product =","function contacts(")+cut("async function quickOrder(","let saved=")+cut("function grouped()","function basket()")+cut('$("checkout").onsubmit =','$("stock").insertAdjacentHTML'),ctx);
const evaluate=code=>vm.runInContext(code,ctx);
assert.match(evaluate('card(product("p1"),true)'),/wa\.me\/5511992222222/);
assert.match(evaluate('card(product("p3"),true)'),/wa\.me\/5511993333333/);
assert.match(evaluate('card(product("p4"),true)'),/wa\.me\/5511990000000/);
assert.equal(evaluate('grouped().get("bou").length'),2);
assert.equal(evaluate('grouped().size'),3);
await evaluate('quickOrder("p1","Pix")');
assert.match(navigations.pop(),/wa\.me\/5511992222222/);
// Checkout handler is installed on a stable form stand-in.
const form={};
ctx.$=()=>form;
vm.runInContext(cut('$("checkout").onsubmit =','$("stock").insertAdjacentHTML'),ctx);
for(const [id,phone] of [["bou","11992222222"],["ext","11993333333"],["routing-main","11990000000"]]){
  await form.onsubmit({preventDefault(){},submitter:{value:id},target:{}});
  assert.match(navigations.pop(),new RegExp("wa\\.me/55"+phone));
}
query("UPDATE sectors SET phone='11994444444' WHERE id='bou'");
assert.equal((await quote("bou",["p1"])).phone,"11994444444");
query("UPDATE sectors SET active=0 WHERE id='bou'");
assert.equal((await api("catalog")).products[0].sector,"routing-main");
await quote("bou",["p1"],409);
assert.equal((await quote("routing-main",["p1","p4"])).total,2000);
assert.deepEqual(sqlite.prepare("SELECT * FROM products ORDER BY id").all(),original);
sqlite.close();
console.log("OK: roteamento por categoria, fallback, links, pedido direto, carrinho misto, checkout, atualização e dados preservados.");

import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import worker from "../worker.js";

globalThis.assets = {};
globalThis.cssHash = "";
const sqlite = new DatabaseSync(":memory:");
sqlite.exec("PRAGMA foreign_keys=ON");
sqlite.exec(readFileSync(new URL("../schema.sql", import.meta.url), "utf8"));
const run = (q,...args) => sqlite.prepare(q).run(...args);
const all = (q,...args) => sqlite.prepare(q).all(...args);
const DB = {
  prepare(q) {
    return {bind(...args) {
      const st = sqlite.prepare(q);
      return {
        async all() { return {results: st.all(...args)}; },
        async first(key) { const row=st.get(...args); return key ? row?.[key] : row; },
        async run() { return {meta: st.run(...args)}; },
      };
    }};
  },
  async batch(stmts) {
    sqlite.exec("BEGIN");
    try {
      const res=[];
      for (const s of stmts) res.push(await s.all());
      sqlite.exec("COMMIT");
      return res;
    } catch (e) { sqlite.exec("ROLLBACK"); throw e; }
  }
};
const session="local-test";
run("INSERT INTO sessions VALUES(?,?)",createHash("sha256").update(session).digest("hex"),Date.now()+600000);
run("INSERT INTO settings VALUES(1,'Olá','11990000000')");
for (const [id,name] of [["b","Buquês"],["e","Plantas externas"],["i","Plantas internas"]])
  run("INSERT INTO categories VALUES(?,?,0)",id,name);
const addSector=(id,name,phone)=>run("INSERT INTO sectors VALUES(?,?,0,'',?,'','',1,'Olá','')",id,name,phone);
for (const [id,name,phone] of [["old","Antigo","11991111111"],["bou","Buques","11992222222"],["ext","Plantas externas","11993333333"],["empty","Vazio","11994444444"],["old2","Antigo 2","11995555555"],["blocked","Bloqueado","11996666666"],["rollback","Rollback","11997777777"]]) addSector(id,name,phone);
for (const [id,cat,sector,visible] of [["p1","b","old",1],["p2","b","old",0],["p3","e","old",1],["p4","i","old",1],["p5","b","old2",1],["p6","i","rollback",1],["p7","i","blocked",1]])
  run("INSERT INTO products VALUES(?,?,'descrição',1700,1000,?,?,'Disponível',?,1,'[\"foto\"]','🌷')",id,id,cat,sector,visible);
const origin="https://test.invalid";
async function api(path,data,status=200,auth=true) {
  const body=data?JSON.stringify(data):undefined;
  const response=await worker.fetch(new Request(origin+"/api/"+path,{
    method:data?"POST":"GET",
    headers:{Origin:origin,"X-Acacia":"1","Content-Type":"application/json","Content-Length":String(Buffer.byteLength(body||"")),Cookie:auth?"__Host-acacia="+session:""},
    body
  }),{DB},{waitUntil(){}});
  const result=await response.json();
  assert.equal(response.status,status,JSON.stringify(result));
  return result;
}
const deleteSector=(id,status=200,auth=true)=>api("delete",{table:"sectors",id},status,auth);
const snapshot=()=>({products:all("SELECT * FROM products ORDER BY id"),sectors:all("SELECT * FROM sectors ORDER BY id"),categories:all("SELECT * FROM categories ORDER BY id"),settings:all("SELECT * FROM settings")});
const original=snapshot();
await deleteSector("old",401,false);
assert.deepEqual(snapshot(),original);
// Forced failure at the final delete must roll back updates AND insertion of fallback.
sqlite.exec("CREATE TRIGGER deny_delete BEFORE DELETE ON sectors WHEN OLD.id='old' BEGIN SELECT RAISE(ABORT,'constraint rollback test'); END");
await deleteSector("old",409);
assert.deepEqual(snapshot(),original);
sqlite.exec("DROP TRIGGER deny_delete");
assert.equal((await deleteSector("old")).reassigned,4);
const updated=snapshot();
assert.deepEqual(updated.products.map(({sector,...p})=>p),original.products.map(({sector,...p})=>p));
assert.deepEqual(updated.categories,original.categories);
assert.deepEqual(updated.settings,original.settings);
assert.deepEqual(updated.products.map(p=>p.sector),["bou","bou","ext","routing-main","old2","rollback","blocked"]);
assert.ok(!updated.sectors.some(s=>s.id==="old"));
assert.deepEqual(updated.sectors.filter(s=>s.id!=="routing-main"),original.sectors.filter(s=>s.id!=="old"));
let catalog=await api("catalog");
assert.equal(catalog.sectors.filter(s=>s.id==="routing-main").length,1);
const quote=(sector,id,status=200)=>api("quote",{sector,lines:[{id,qty:1,price:1000,status:"Disponível"}]},status);
assert.equal((await quote("bou","p1")).phone,"11992222222");
assert.equal((await quote("ext","p3")).phone,"11993333333");
assert.equal((await quote("routing-main","p4")).phone,"11990000000");
run("UPDATE settings SET alternative='11998888888'");
assert.equal((await quote("routing-main","p4")).phone,"11998888888");
assert.equal((await deleteSector("old2")).reassigned,1);
assert.equal((await deleteSector("empty")).reassigned,0);
assert.equal((await deleteSector("rollback")).reassigned,1);
assert.equal(all("SELECT * FROM sectors WHERE id='routing-main'").length,1);
await deleteSector("routing-main",409);
await api("save",{table:"sectors",id:"routing-main",name:"X"},409);
run("UPDATE settings SET alternative=''");
const beforeBlocked=snapshot();
await deleteSector("blocked",409);
assert.deepEqual(snapshot(),beforeBlocked);
// Category deletion still cannot remove products.
await api("delete",{table:"categories",id:"i"},409);
assert.deepEqual(snapshot(),beforeBlocked);
assert.equal(all("PRAGMA foreign_key_check").length,0);
assert.equal(all("SELECT * FROM products").length,original.products.length);
sqlite.close();
console.log("OK: sessão, exclusão confirmada, reassociação de produtos visíveis/ocultos, fallback, rollback integral, bloqueios, integridade e roteamento.");

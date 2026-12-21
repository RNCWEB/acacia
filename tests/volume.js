import { local } from "../scripts/local.js";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const { mf, url, db } = await local();
const browser = await chromium.launch({ executablePath: process.env.CHROME });
try {
  await db.exec(
    "WITH RECURSIVE n(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM n WHERE x<500) INSERT INTO products SELECT 'volume'||x,'Teste de flores '||x,'Teste de busca',100,NULL,'plantas','plantas','Disponível',1,0,'[]','🌹' FROM n;",
  );
  const p = await browser.newPage({ viewport: { width: 375, height: 812 } });
  await p.goto(url);
  await p.waitForSelector(".product");
  assert.equal(await p.locator(".product").count(), 24);
  await p.click("#more");
  assert.equal(await p.locator(".product").count(), 48);
  const times = await p.evaluate(() => {
    const times = [],
      search = document.querySelector("#search");
    for (let i = 0; i < 30; i++) {
      let t = performance.now();
      search.value = i % 2 ? "flores 500" : "flores";
      search.dispatchEvent(new Event("input", { bubbles: true }));
      void document.body.offsetHeight;
      times.push(performance.now() - t);
    }
    return times.sort((a, b) => a - b);
  });
  assert.equal(await p.locator(".product").count(), 1);
  console.log(
    "506 produtos, 30 filtros, tempo mediano e máximo em ms",
    times[15],
    times[29],
  );
} finally {
  await browser.close();
  await mf.dispose();
}

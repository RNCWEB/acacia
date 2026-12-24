import assert from "node:assert/strict";
import { chromium } from "playwright";
import { local } from "../scripts/local.js";
const { mf, url, db } = await local(false, 0, true);
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME, args: ["--no-sandbox"] });
  const p = await browser.newPage({ ignoreHTTPSErrors: true, viewport: { width: 390, height: 844 } });
  const errors = [];
  p.on("pageerror", e => errors.push(e.message));
  await p.goto(url);
  await p.waitForSelector("#categories a");
  assert.equal(await p.locator("#categories a").count(), 4);
  assert.equal(await p.locator("#heading").textContent(), "Encontre seu produto");
  assert.equal(await p.locator("#search").getAttribute("placeholder"), "Buscar produtos");
  await p.locator('#categories a[href="#categoria/plantas"]').click();
  await p.waitForFunction(() => document.querySelectorAll(".product").length === 2);
  assert.equal(await p.locator('#categories a[aria-current="true"]').textContent(), "Plantas internas");
  await p.locator('#categories a[href="#catalogo"]').click();
  await p.waitForFunction(() => document.querySelectorAll(".product").length === 6);
  await p.locator('[data-save="1"]').click();
  await p.locator('[data-add="1"]').click();
  assert.equal(await p.locator("#cartCount").textContent(), "1");
  await p.locator('#dock a[href="#favoritos"]').click();
  await p.waitForFunction(() => document.querySelectorAll(".product").length === 1);
  await p.locator('#dock a[href="#catalogo"]').click();
  await p.waitForFunction(() => document.querySelectorAll(".product").length === 6);
  await db.prepare("INSERT INTO categories VALUES('externas','Plantas externas (sol)',4)").run();
  await db.prepare("UPDATE products SET category='externas' WHERE id='4'").run();
  await p.reload();
  await p.locator('#categories a[href="#categoria/externas"]').click();
  await p.waitForFunction(() => document.querySelectorAll(".product").length === 1);
  assert.equal(await p.locator(".product h3").textContent(), "Zamioculca");
  await p.locator("#tune").click();
  assert.equal(await p.locator('#dialogCategories a[href="#categoria/externas"]').textContent(), "Plantas externas (sol)");
  await p.keyboard.press("Escape");
  for (const width of [320, 390, 768, 1280]) {
    await p.setViewportSize({ width, height: 844 });
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "overflow " + width);
    assert(await p.locator('#categories a[href="#categoria/externas"]').isVisible());
  }
  const img = await p.request.get(url + "/acacia-original.jpg");
  assert.equal(img.status(), 200);
  assert.equal(img.headers()["content-type"], "image/jpeg");
  assert.deepEqual(errors, []);
  console.log("OK categorias dinâmicas, filtros, favoritos, sacola, logo e responsividade");
} finally { await browser?.close(); await mf.dispose(); }

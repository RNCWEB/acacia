import { chromium } from "playwright";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { local } from "../scripts/local.js";
const { mf, url, password } = await local(false, 0, true);
const b = await chromium.launch({ executablePath: process.env.CHROME });
try {
  const p = await b.newPage({ ignoreHTTPSErrors: true });
  p.setDefaultTimeout(9000);
  const alerts = [];
  p.on("dialog", async (d) => {
    alerts.push(d.message());
    await d.accept();
  });
  const login = async (pw) => {
    await p.fill("#auth input", pw);
    await p.click("#auth button");
    await p.waitForSelector("#app:visible");
  };
  await p.goto(url + "/admin");
  await login(password);
  for (const [section, key, value] of [
    ["service", "alternative", "11988888888"],
    ["settings", "greeting", "Mensagem teste"],
  ]) {
    await p.click('[href="#' + section + '"]');
    await p.fill("#config [name=" + key + "]", value);
    const done = p.waitForEvent("dialog");
    await p.click('#config button:has-text("Salvar")');
    await done;
    await p.reload();
    await p.waitForSelector("#config");
    assert.equal(await p.inputValue("#config [name=" + key + "]"), value);
  }
  assert.deepEqual(alerts, ["Alterações salvas.", "Alterações salvas."]);
  const shop = await b.newPage({ ignoreHTTPSErrors: true });
  await shop.goto(url + "/#produto/6");
  await shop.waitForSelector("dialog[open]");
  const alt = shop.locator("dialog a[data-contact]");
  assert.equal(await alt.count(), 1);
  assert.equal(
    new URL(await alt.getAttribute("href")).pathname,
    "/5511988888888",
  );
  await shop.click("dialog [data-add]");
  await shop.click('a[href="#cart"]');
  await shop.waitForSelector("#send a");
  assert.equal(await shop.locator("#send button").count(), 0);
  await shop.click("#cart [data-remove]");
  await shop.waitForSelector("#checkout", { state: "hidden" });
  await shop.goto(url + "/#produto/1");
  const link = shop.waitForRequest("https://wa.me/**");
  await shop.route("https://wa.me/**", (r) => r.fulfill({ status: 204 }));
  await shop.click("dialog [data-quick]");
  assert.equal(new URL((await link).url()).pathname, "/5547997162666");
  await p.click('[href="#security"]');
  const next = randomUUID() + "Aa!Aa!01";
  await p.fill("#password [name=password]", password);
  await p.fill("#password [name=next]", next);
  await p.click("#password button");
  await p.waitForSelector("#auth:visible");
  await login(next);
  console.log(
    "OK Chrome HTTPS configuração, atendimento alternativo, produto sem telefone, remover, pedido direto e senha",
  );
} finally {
  await b.close();
  await mf.dispose();
}

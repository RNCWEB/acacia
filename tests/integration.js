import { local } from "../scripts/local.js";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

for (const r2 of [true, false]) {
  const { mf, url, password, db } = await local(r2);
  let cookie = "";
  async function call(path, data, status = 200, origin = url) {
    const binary = Buffer.isBuffer(data);
    const res = await fetch(url + "/api/" + path, {
      method: data ? "POST" : "GET",
      headers: {
        cookie,
        Origin: origin,
        "X-Acacia": "1",
        "Content-Type": binary ? "image/webp" : "application/json",
      },
      body: binary ? data : JSON.stringify(data),
    });
    const result = await res.json();
    assert.equal(
      res.status,
      status,
      path + " " + JSON.stringify(result).slice(0, 90),
    );
    if (res.headers.has("set-cookie")) {
      const header = res.headers.get("set-cookie");
      assert.match(header, /Secure; HttpOnly; SameSite=Strict/);
      cookie = header.split(";")[0];
    }
    return result;
  }
  try {
    await call("admin", undefined, 401);
    await call("save", {}, 401);
    await call("login", { password }, 403, "https://example.org");
    await call("login", { password });
    const photo = Buffer.from(
      "UklGRkwAAABXRUJQVlA4IEAAAABwAwCdASoUABQAPm00lkekIyIhKAgAgA2JZQDKLoB+AABBlBAA/vCbQ//ILlhdcjX/8gP+QH/ID/+PfYwoMAAA",
      "base64",
    );
    await call("upload", Buffer.alloc(80), 400);
    await call("upload", Buffer.alloc(500001), 413);
    const { id: image } = await call("upload", photo);
    assert.deepEqual(
      Buffer.from(await (await fetch(url + "/img/" + image)).arrayBuffer()),
      photo,
    );
    const catalog = () => call("catalog");
    const initial = await call("admin");
    assert.equal(initial.storage, r2 ? "R2" : "D1");
    const category = (
      await call("save", { table: "categories", name: "Flores" })
    ).id;
    const sect = {
      ...initial.sectors[0],
      table: "sectors",
      name: "Novo",
      phone: "11999999999",
      id: null,
    };
    const sector = (await call("save", sect)).id;
    for (const [table, id] of [
      ["sectors", sector],
      ["categories", category],
    ])
      await call("sort", { table, id, dir: -1 });
    await call("save", { table: "categories", id: category, name: "D'água" });
    const prod = {
      ...initial.products[0],
      table: "products",
      id: null,
      name: "<b>Teste</b>",
      sector,
      category,
      images: [image],
      promo: 100,
    };
    const { id } = await call("save", prod);
    prod.id = id;
    await call("delete", { table: "categories", id: category }, 409);
    const quote = {
      sector,
      lines: [{ id, qty: 2, status: prod.status, price: 100 }],
    };
    assert.equal((await call("quote", quote)).total, 200);
    await call("quote", { ...quote, sector: "plantas" }, 409);
    await call("save", { ...sect, id: sector, phone: "55988888888" });
    assert.equal((await call("quote", quote)).phone, "55988888888");
    await call("save", { ...prod, promo: 120 });
    await call("quote", quote, 409);
    await call("save", { ...prod, status: "Esgotado" });
    await call("quote", quote, 409);
    await call("save", { ...prod, visible: false });
    assert(!(await catalog()).products.some((x) => x.id === id));
    await call("quote", quote, 409);
    for (const [table, key] of [
      ["products", id],
      ["categories", category],
      ["sectors", sector],
    ])
      await call("delete", { table, id: key });
    const event = { kind: "view", item: "loja", sid: randomUUID() };
    await call("event", event);
    await call("logout", {});
    await call("admin", undefined, 401);
    await call("event", event);
    await call("event", event);
    await call("event", { ...event, kind: "contact", item: "plantas" });
    await call("event", { ...event, kind: "source", item: "Instagram" });
    await call("event", { ...event, kind: "order", item: "plantas" });
    await call("login", { password });
    const day = new Date(Date.now() - 10800000).toISOString().slice(0, 10);
    const stats = await call("stats?from=" + day + "&to=" + day);
    assert.equal(stats.sessions, 1);
    assert.equal(stats.contacts, 1);
    assert.equal(stats.counts.find((x) => x.kind === "view").n, 1);
    assert.equal(
      stats.counts.find((x) => x.kind === "source").item,
      "Instagram",
    );
    assert.deepEqual(stats.daily, [
      { day, kind: "order", n: 1 },
      { day, kind: "view", n: 1 },
    ]);
    assert.deepEqual(stats.visitsDaily, [{ day, n: 1 }]);
    // Multiple views in one session do not inflate visits, even across midnight.
    const previous = new Date(Date.now() - 10800000 - 86400000)
      .toISOString()
      .slice(0, 10);
    const second = randomUUID();
    await db
      .prepare("INSERT INTO events VALUES(?,?,?,?,?)")
      .bind(day, event.sid, "view", "produto", 1)
      .run();
    await db
      .prepare("INSERT INTO events VALUES(?,?,?,?,?)")
      .bind(previous, event.sid, "view", "loja", 2)
      .run();
    await db
      .prepare("INSERT INTO events VALUES(?,?,?,?,?)")
      .bind(day, second, "view", "loja", 3)
      .run();
    const corrected = await call("stats?from=" + previous + "&to=" + day);
    assert.equal(
      corrected.counts
        .filter((x) => x.kind === "view")
        .reduce((sum, x) => sum + x.n, 0),
      4,
    );
    assert.deepEqual(corrected.visitsDaily, [
      { day: previous, n: 1 },
      { day, n: 1 },
    ]);
    const todayOnly = await call("stats?from=" + day + "&to=" + day);
    assert.deepEqual(todayOnly.visitsDaily, [{ day, n: 2 }]);
    const next = randomUUID() + "Aa!!99AA";
    await call("password", { password, next: "weak" }, 400);
    const old = cookie;
    await call("password", { password, next });
    cookie = old;
    await call("admin", undefined, 401);
    await call("login", { password: next });
    await db.prepare("UPDATE sessions SET expires=0").run();
    await call("admin", undefined, 401);
    for (let i = 0; i < 3; i++) await call("login", { password }, 401);
    await call("login", { password: next }, 429);
    console.log(
      "OK API, autenticação, fotos, catálogo, pedidos e eventos",
      initial.storage,
    );
  } finally {
    await mf.dispose();
  }
}

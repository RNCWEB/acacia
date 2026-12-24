const enc = new TextEncoder(),
  uuid = () => crypto.randomUUID();
const ok = (
  condition,
  message = "Confira os dados informados.",
  status = 400,
) => {
  if (!condition) throw Response.json({ error: message }, { status });
};
const str = (value, max = 100, required = false) => {
  ok(
    typeof value === "string" &&
      value.length <= max &&
      !/[\x00-\x08\x0b-\x1f\x7f]/.test(value),
  );
  if (required) ok(value.trim().length);
  return value.trim();
};
const phone = (v) => {
  const n = str(v, 20).replace(/[ ()+-]/g, "");
  ok(
    !n || /^[1-9]\d(?:9\d{8}|[2-5]\d{7})$/.test(n),
    "Use DDD e número brasileiro, sem +55.",
  );
  return n;
};
const hex = (a) =>
  Array.from(new Uint8Array(a), (x) => x.toString(16).padStart(2, "0")).join(
    "",
  );
const digest = async (s) =>
  hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
async function hash(password, salt) {
  ok(typeof password === "string" && password.length <= 128);
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return hex(
    await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        hash: "SHA-256",
        iterations: 100000,
        salt: enc.encode(salt),
      },
      key,
      256,
    ),
  );
}
function constantTimeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const x = enc.encode(a), y = enc.encode(b);
  let difference = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++)
    difference |= (x[i] || 0) ^ (y[i] || 0);
  return difference === 0;
}
const json = Response.json.bind(Response);
const cookie = (v, seconds) =>
  json(
    { ok: true },
    {
      headers: {
        "Set-Cookie":
          "__Host-acacia=" +
          v +
          "; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=" +
          seconds,
      },
    },
  );
const date = (t) => new Date(t - 10800000).toISOString().slice(0, 10);
const types = {
  js: "text/javascript",
  html: "text/html",
  css: "text/css",
  svg: "image/svg+xml",
};
// Category routing is resolved at read/quote time; stored product links stay intact.
const MAIN_SECTOR = "routing-main";
const routeName = (name) => String(name || "").normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").trim().replace(/\s+/g, " ").toLowerCase();
const usableSector = (s) => !!(s?.active && s.phone);
function routing(categories, sectors, settings) {
  const main = settings?.alternative ? {
    id: MAIN_SECTOR, name: "Atendimento geral", active: 1,
    phone: settings.alternative, alternative: "", message: "", description: "", hours: "",
  } : null;
  const byId = new Map(sectors.map(s => [s.id, s]));
  // A persisted general-contact link is never a category-specific destination.
  const specific = sectors.filter(s => s.id !== MAIN_SECTOR);
  const byCategory = new Map(categories.map(c => {
    const exact = specific.find(s => s.name === c.name);
    const candidates = specific.filter(s => routeName(s.name) === routeName(c.name));
    return [c.id, exact || (candidates.length === 1 ? candidates[0] : null)];
  }));
  return {
    main,
    sectorFor(product) {
      const assigned = byCategory.get(product.category);
      if (usableSector(assigned)) return assigned;
      if (main) return main;
      // No general contact configured: retain legacy links for unmatched categories.
      return assigned || byId.get(product.sector);
    }
  };
}
async function route(r, { DB, PHOTOS }, ctx) {
  const url = new URL(r.url),
    p = url.pathname,
    now = Date.now(),
    post = r.method === "POST";
  const sql = (q, ...a) => DB.prepare(q).bind(...a);
  const all = async (q, ...a) => (await sql(q, ...a).all()).results;
  const key = await digest(
    (r.headers.get("Cookie") || "").match(
      /(?:^|; )__Host-acacia=([^;]+)/,
    )?.[1] || "",
  );
  const logged = () =>
    sql("SELECT 1 FROM sessions WHERE token=? AND expires>?", key, now).first();
  if (r.method === "GET") {
    const file =
      p === "/"
        ? "/index.html"
        : ["/admin", "/admin/"].includes(p)
          ? "/admin.html"
          : p;
    if (Object.hasOwn(assets, file) && /\.(jpg|webp)$/.test(file))
      return new Response(Uint8Array.from(atob(assets[file]), c => c.charCodeAt(0)), {
        headers: {"Content-Type": file.endsWith(".jpg") ? "image/jpeg" : "image/webp", "Cache-Control": "public, max-age=86400"},
      });
    if (Object.hasOwn(assets, file))
      return new Response(assets[file], {
        headers: {
          "Content-Type": types[file.split(".").pop()] + "; charset=utf-8",
        },
      });
    if (/^\/img\/[a-f0-9-]{36}$/.test(p)) {
      const id = p.slice(5);
      const body =
        (await PHOTOS?.get(id))?.body ||
        (await sql("SELECT data FROM photos WHERE id=?", id).raw())[0]?.[0];
      ok(body, "Foto ausente", 404);
      const bytes = Array.isArray(body) ? new Uint8Array(body) : new Uint8Array(await new Response(body).arrayBuffer());
      const mime = bytes[0] === 0xff && bytes[1] === 0xd8 ? "image/jpeg" : "image/webp";
      return new Response(bytes, {
        headers: {
          "Content-Type": mime,
          "Cache-Control": "public,max-age=31536000,immutable",
        },
      });
    }
    if (p === "/api/catalog") return json(await catalog(false));
  } else {
    ok(
      post &&
        r.headers.get("Origin") === url.origin &&
        r.headers.get("X-Acacia") === "1",
      "Requisição recusada",
      403,
    );
  }
  async function catalog(admin) {
    const [categories, sectors, products, settings] = (
      await DB.batch([
        sql("SELECT * FROM categories ORDER BY pos,name"),
        sql(
          "SELECT " +
            (admin
              ? "*"
              : "id,name,description,hours,active,message,alternative,CASE WHEN active THEN phone ELSE '' END AS phone") +
            " FROM sectors ORDER BY pos,name",
        ),
        sql(
          "SELECT * FROM products " +
            (admin ? "" : "WHERE visible=1") +
            " ORDER BY featured DESC,name",
        ),
        sql("SELECT " + (admin ? "*" : "alternative") + " FROM settings"),
      ])
    ).map((x) => x.results);
    const routes = routing(categories, sectors, settings[0]);
    return {
      categories,
      sectors: !admin && routes.main
        ? [...sectors.filter(s => s.id !== MAIN_SECTOR), routes.main]
        : admin ? sectors.map(s => s.id === MAIN_SECTOR && routes.main
          ? { ...s, phone: routes.main.phone, active: 1 } : s) : sectors,
      products: products.map((x) => ({
        ...x,
        sector: admin ? x.sector : routes.sectorFor(x)?.id || x.sector,
        images: JSON.parse(x.images),
      })),
      settings: settings[0],
      storage: PHOTOS ? "R2" : "D1",
    };
  }
  async function limit(scope, max, seconds, global = false) {
    const k =
      scope +
      (global
        ? ""
        : await digest(
            date(now) + (r.headers.get("CF-Connecting-IP") || "local"),
          ));
    const row = await sql(
      "INSERT INTO limits VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET n=CASE WHEN until<=? THEN 1 ELSE n+1 END,until=CASE WHEN until<=? THEN excluded.until ELSE until END RETURNING n",
      k,
      now + seconds * 1000,
      now,
      now,
    ).first();
    ok(row.n <= max, "Muitas tentativas. Aguarde e tente novamente.", 429);
    return k;
  }
  async function read() {
    ok(
      r.headers.get("Content-Type") === "application/json" &&
        Number(r.headers.get("Content-Length") || Infinity) <= 16384,
      "Formato ou tamanho inválido",
      413,
    );
    const data = await r.json().catch(() => null);
    ok(data && typeof data === "object" && !Array.isArray(data));
    return data;
  }
  if (post && p === "/api/event") {
    if (
      /bot|crawler|spider|headless|preview/i.test(
        r.headers.get("User-Agent") || "",
      ) ||
      (await logged())
    )
      return json({});
    await limit("event", 90, 60);
    const { kind, item, sid } = await read();
    ok(
      [
        "view",
        "product",
        "category",
        "add",
        "contact",
        "order",
        "source",
      ].includes(kind) &&
        /^[a-f0-9-]{36}$/.test(sid) &&
        /^[a-zA-Z0-9-]{1,40}$/.test(item),
    );
    if (["product", "add", "category", "contact", "order"].includes(kind)) {
      const table =
        kind === "category"
          ? "categories"
          : ["contact", "order"].includes(kind)
            ? "sectors"
            : "products";
      ok(table === "sectors" && item === MAIN_SECTOR
        ? await sql("SELECT 1 FROM settings WHERE alternative<>''").first()
        : await sql("SELECT 1 FROM " + table + " WHERE id=?", item).first());
    } else
      ok(
        (kind === "source"
          ? ["Instagram", "WhatsApp", "Google", "Anuncio", "Outro", "Direto"]
          : ["loja", "cart", "produto"]
        ).includes(item),
      );
    await sql(
      "INSERT OR IGNORE INTO events VALUES(?,?,?,?,?)",
      date(now),
      sid,
      kind,
      item,
      Math.floor(now / (kind === "order" ? 60000 : 5000)),
    ).run();
    if (Math.random() < 0.01)
      ctx.waitUntil(
        DB.batch([
          sql("DELETE FROM events WHERE day<?", date(now - 100 * 86400000)),
          sql("DELETE FROM limits WHERE until<?", now),
          sql("DELETE FROM sessions WHERE expires<?", now),
        ]),
      );
    return json({});
  }
  if (post && p === "/api/quote") {
    await limit("quote", 30, 60);
    const { lines, sector } = await read();
    ok(
      Array.isArray(lines) &&
        lines.length &&
        lines.length <= 80 &&
        typeof sector === "string",
    );
     const ids = lines.map((x) => x?.id);
    ok(
      ids.every((x) => typeof x === "string") &&
        new Set(ids).size === lines.length,
    );
    const [categories, sectors, settings, rows] = (await DB.batch([
      sql("SELECT id,name FROM categories"),
      sql("SELECT id,phone,active,name,message FROM sectors"),
      sql("SELECT alternative FROM settings"),
      sql("SELECT * FROM products WHERE visible=1 AND id IN (" +
        ids.map(() => "?").join() + ")", ...ids),
    ])).map(x => x.results);
    const routes = routing(categories, sectors, settings[0]);
    const s = sector === MAIN_SECTOR ? routes.main : sectors.find(x => x.id === sector);
    ok(usableSector(s), "Setor indisponível ou sem WhatsApp.", 409);
    let total = 0;
    const items = lines.map(({ id, qty, price, status }) => {
      const x = rows.find((v) => v.id === id);
      ok(
        x &&
          routes.sectorFor(x)?.id === sector &&
          x.status !== "Esgotado" &&
          x.status === status &&
          (x.promo ?? x.price) === price,
        "O catálogo mudou. Confira os itens e preços novamente.",
        409,
      );
      ok(Number.isInteger(qty) && qty > 0 && qty <= 99);
      total += qty * price;
      return { name: x.name, qty, price, status };
    });
    return json({ items, total, phone: s.phone, active: s.active, name: s.name, message: s.message });
  }
  if (post && ["/api/login", "/api/password"].includes(p)) {
    const change = p === "/api/password";
    if (change) ok(await logged(), "Entre novamente.", 401);
    await limit("auth", 12, 900);
    const b = await read();
    const failures = await sql("SELECT n,until FROM limits WHERE key=?", "fail").first();
    ok(!failures || failures.until <= now || failures.n < 3, "Muitas tentativas. Aguarde e tente novamente.", 429);
    const a = await sql("SELECT * FROM admin").first();
    const valid = a && constantTimeEqual(a.hash, await hash(b.password, a.salt));
    if (!valid) {
      await limit("fail", 3, 900, true);
      ok(false, "Senha incorreta.", 401);
    }
    await sql("DELETE FROM limits WHERE key=?", "fail").run();
    if (change) {
      const n = b.next;
      ok(
        typeof n === "string" &&
          n.length >= 12 &&
          n !== b.password &&
          [/\p{Lu}/gu, /\p{Ll}/gu, /\d/g, /[^\p{L}\p{N}\s]/gu].every(
            (re) => n.match(re)?.length >= 2,
          ),
        "Confira as regras e escolha uma senha diferente.",
      );
      const salt = uuid();
      const [updated] = await DB.batch([
        sql(
          "UPDATE admin SET hash=?,salt=? WHERE hash=?",
          await hash(n, salt),
          salt,
          a.hash,
        ),
        sql("DELETE FROM sessions"),
      ]);
      ok(updated.meta.changes, "Entre novamente.", 401);
      return cookie("", 0);
    }
    const token = uuid() + uuid();
    const result = await sql(
      "INSERT INTO sessions SELECT ?,? FROM admin WHERE hash=?",
      await digest(token),
      now + 28800000,
      a.hash,
    ).run();
    ok(result.meta.changes, "Entre novamente.", 401);
    return cookie(token, 28800);
  }
  ok(await logged(), "Entre novamente.", 401);
  if (!post && p === "/api/admin") return json(await catalog(true));
  if (!post && p === "/api/stats") {
    const range = ["from", "to"].map((k) => url.searchParams.get(k));
    ok(
      range.every((x) => /^\d{4}-\d\d-\d\d$/.test(x)) &&
        range[0] <= range[1] &&
        Date.parse(range[1]) - Date.parse(range[0]) <= 99 * 86400000,
    );
    const filter = " FROM events WHERE day BETWEEN ? AND ?";
    return json({
      counts: await all(
        "SELECT kind,item,count(*) n" +
          filter +
          " GROUP BY kind,item ORDER BY n DESC",
        ...range,
      ),
      visitsDaily: await all(
        "SELECT day,count(*) n FROM (SELECT sid,min(day) day" + filter +
          " AND kind='view' GROUP BY sid) GROUP BY day ORDER BY day",
        ...range,
      ),
      daily: await all(
        "SELECT day,kind,count(*) n" + filter +
          " AND kind IN ('view','order') GROUP BY day,kind ORDER BY day",
        ...range,
      ),
      ...(await sql(
        "SELECT count(distinct sid) sessions,count(distinct CASE WHEN kind='contact' THEN sid END) contacts" +
          filter,
        ...range,
      ).first()),
    });
  }
  ok(post, "Não encontrado", 404);
  if (p === "/api/logout") {
    await sql("DELETE FROM sessions WHERE token=?", key).run();
    return cookie("", 0);
  }
  await limit("edit", 100, 60);
  if (p === "/api/upload") {
    const size = Number(r.headers.get("Content-Length"));
    const type = r.headers.get("Content-Type");
    ok(["image/webp", "image/jpeg"].includes(type) && size >= 30 && size <= 500000,
      "Use JPEG ou WebP de até 500 KB.", 413);
    const data = await r.arrayBuffer(),
      v = new DataView(data),
      tag = (i) => String.fromCharCode(...new Uint8Array(data, i, 4));
    ok(size === data.byteLength, "Tamanho de foto inválido.");
    let clean = data;
    if (type === "image/webp") {
      ok(tag(0) === "RIFF" && v.getUint32(4, true) === size - 8 && tag(8) === "WEBP",
        "WebP inválido.");
      let offset = 12;
      while (offset + 8 < size && ["VP8X", "ICCP"].includes(tag(offset))) {
        const length = v.getUint32(offset + 4, true);
        offset += 8 + length + (length % 2);
      }
      ok(offset + 18 <= size && tag(offset) === "VP8 ", "Use uma foto WebP sem animação.");
      const frame = v.getUint32(offset + 4, true);
      ok(frame >= 10 && frame + (frame % 2) + offset + 8 === size &&
        new Uint8Array(data)[offset + 11] === 0x9d &&
        new Uint8Array(data)[offset + 12] === 0x01 &&
        new Uint8Array(data)[offset + 13] === 0x2a &&
        [14, 16].every(i => v.getUint16(offset + i, true) > 0 &&
          v.getUint16(offset + i, true) <= 1600), "WebP inválido.");
      clean = data.slice(offset - 12);
      const bytes = new Uint8Array(clean);
      bytes.set(enc.encode("RIFF"), 0);
      bytes.set(enc.encode("WEBP"), 8);
      new DataView(clean).setUint32(4, clean.byteLength - 8, true);
    } else {
      const bytes = new Uint8Array(data);
      ok(bytes[0] === 0xff && bytes[1] === 0xd8 &&
        bytes[size - 2] === 0xff && bytes[size - 1] === 0xd9, "JPEG inválido.");
      let pos = 2, dimensionsValid = false;
      while (pos + 4 < size && bytes[pos] === 0xff) {
        const marker = bytes[pos + 1];
        if (marker === 0xda) break;
        const length = v.getUint16(pos + 2, false);
        ok(length >= 2 && pos + 2 + length <= size, "JPEG inválido.");
        if ([0xc0, 0xc1, 0xc2].includes(marker)) {
          const height = v.getUint16(pos + 5, false);
          const width = v.getUint16(pos + 7, false);
          dimensionsValid = width > 0 && height > 0 && width <= 1600 && height <= 1600;
        }
        pos += 2 + length;
      }
      ok(dimensionsValid, "Dimensões JPEG inválidas.");
    }
    const id = uuid();
    if (PHOTOS)
      await PHOTOS.put(id, clean, {
        httpMetadata: { contentType: type },
      });
    else await sql("INSERT INTO photos VALUES(?,?)", id, clean).run();
    return json({ id });
  }
  const b = await read();
  if (p === "/api/settings") {
    await sql(
      "UPDATE settings SET greeting=?,alternative=?",
      str(b.greeting, 700, true),
      phone(b.alternative),
    ).run();
    return json({});
  }
  const table = b.table;
  ok(["categories", "products", "sectors"].includes(table));
  const id = b.id ? str(b.id, 40, true) : uuid();
  if (p === "/api/delete") {
    if (table !== "sectors") {
      await sql("DELETE FROM " + table + " WHERE id=?", id).run();
      return json({});
    }
    ok(id !== MAIN_SECTOR, "O atendimento geral é gerenciado em Atendimento.", 409);
    const [categories, sectors, settings, linked] = (await DB.batch([
      sql("SELECT id,name FROM categories"),
      sql("SELECT id,name,phone,active FROM sectors ORDER BY pos,name"),
      sql("SELECT alternative FROM settings"),
      sql("SELECT category,count(*) AS n FROM products WHERE sector=? GROUP BY category", id),
    ])).map(x => x.results);
    ok(sectors.some(s => s.id === id), "Setor não encontrado.", 404);
    const remaining = sectors.filter(s => s.id !== id);
    const routes = routing(categories, remaining, settings[0]);
    const destinations = linked.map(({ category, n }) => {
      const target = routes.sectorFor({ category, sector: id });
      ok(usableSector(target), "Cadastre um setor ativo para cada categoria ou configure o WhatsApp principal em Atendimento antes de excluir.", 409);
      return { category, n, id: target.id };
    });
    const statements = [];
    // Only created on an explicitly confirmed deletion needing general routing.
    // Its actual number always comes from settings, never from a copied phone.
    if (destinations.some(x => x.id === MAIN_SECTOR) &&
        !remaining.some(x => x.id === MAIN_SECTOR)) {
      let name = "Atendimento geral (principal)", suffix = 2;
      while (remaining.some(s => s.name === name)) name = "Atendimento geral (principal " + suffix++ + ")";
      statements.push(sql(
        "INSERT INTO sectors(id,name,pos,description,phone,owner,hours,active,message,alternative) SELECT ?,?,coalesce(max(pos),-1)+1,'','','','',0,'','' FROM sectors",
        MAIN_SECTOR, name,
      ));
    }
    for (const target of destinations) {
      statements.push(sql("UPDATE products SET sector=? WHERE sector=? AND category=?", target.id, id, target.category));
    }
    // D1 batch is atomic: if any transfer or the deletion fails, all are rolled back.
    statements.push(sql("DELETE FROM sectors WHERE id=?", id));
    await DB.batch(statements);
    return json({ reassigned: destinations.reduce((sum, x) => sum + x.n, 0) });
  }
  if (p === "/api/sort") {
    ok(table !== "products" && [1, -1].includes(b.dir));
    const ids = (
      await all("SELECT id FROM " + table + " ORDER BY pos,name")
    ).map((x) => x.id);
    const i = ids.indexOf(id),
      j = i + b.dir;
    ok(i >= 0 && ids[j]);
    [ids[i], ids[j]] = [ids[j], ids[i]];
    await DB.batch(
      ids.map((x, k) => sql("UPDATE " + table + " SET pos=? WHERE id=?", k, x)),
    );
    return json({});
  }
  ok(p === "/api/save", "Não encontrado", 404);
  ok(table !== "sectors" || id !== MAIN_SECTOR, "Altere o WhatsApp principal em Atendimento.", 409);
  const fields = { name: str(b.name, 90, true) };
  if (table !== "products" && !b.id)
    fields.pos = await sql(
      "SELECT coalesce(max(pos),-1)+1 AS n FROM " + table,
    ).first("n");
  if (table === "sectors")
    Object.assign(fields, {
      phone: phone(b.phone),
      owner: str(b.owner),
      hours: str(b.hours, 180),
      active: +!!b.active,
      message: str(b.message, 400),
      description: str(b.description, 500),
      alternative: phone(b.alternative),
    });
  if (table === "products") {
    ok(
      Number.isSafeInteger(b.price) &&
        b.price >= 0 &&
        b.price <= 99999999 &&
        (b.promo === null ||
          (Number.isSafeInteger(b.promo) && b.promo >= 0 && b.promo < b.price)),
      "Confira o preço e a promoção.",
    );
    ok(
      ["Disponível", "Esgotado", "Sob encomenda"].includes(b.status) &&
        Array.isArray(b.images) &&
        b.images.length <= 6 &&
        b.images.every(
          (x) => typeof x === "string" && /^[a-f0-9-]{36}$/.test(x),
        ),
    );
    Object.assign(fields, {
      price: b.price,
      promo: b.promo,
      status: b.status,
      images: JSON.stringify(b.images),
      category: str(b.category, 40, true),
      sector: str(b.sector, 40, true),
      description: str(b.description, 500),
      visible: +!!b.visible,
      featured: +!!b.featured,
      emoji: str(b.emoji, 12),
    });
  }
  const keys = Object.keys(fields);
  const result = b.id
    ? await sql(
        "UPDATE " +
          table +
          " SET " +
          keys.map((k) => k + "=?").join() +
          " WHERE id=?",
        ...Object.values(fields),
        id,
      ).run()
    : await sql(
        "INSERT INTO " +
          table +
          " (id," +
          keys.join() +
          ") VALUES (?," +
          keys.map(() => "?").join() +
          ")",
        id,
        ...Object.values(fields),
      ).run();
  ok(result.meta.changes, "Registro não encontrado.", 404);
  return json({ id });
}
export default {
  async fetch(r, env, ctx) {
    let out;
    try {
      out = await route(r, env, ctx);
    } catch (e) {
      out =
        e instanceof Response
          ? e
          : /constraint/i.test(e.message)
            ? json(
                {
                  error:
                    "Nome repetido ou vínculo com produtos. Confira o cadastro.",
                },
                { status: 409 },
              )
            : json(
                { error: "Falha no servidor. Tente novamente." },
                { status: 500 },
              );
    }
    const h = out.headers;
    if (!h.has("Cache-Control")) h.set("Cache-Control", "no-store");
    h.set(
      "Content-Security-Policy",
      "default-src 'self'; style-src 'self' 'sha256-" +
        cssHash +
        "'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; img-src 'self' blob:; connect-src 'self'",
    );
    h.set("X-Content-Type-Options", "nosniff");
    h.set("Referrer-Policy", "no-referrer");
    h.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    h.set("Strict-Transport-Security", "max-age=31536000");
    return out;
  },
};

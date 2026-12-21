import { Miniflare } from "miniflare";
import { readFileSync } from "node:fs";
import { randomUUID, pbkdf2Sync } from "node:crypto";
export async function local(r2 = true, port = 0, https = false) {
  const mf = new Miniflare({
    https,
    modules: true,
    scriptPath: "dist/worker.js",
    compatibilityDate: "2026-04-01",
    d1Databases: ["DB"],
    r2Buckets: r2 ? ["PHOTOS"] : [],
    port,
    host: "127.0.0.1",
  });
  const db = await mf.getD1Database("DB");
  for (const file of ["schema.sql", "seed.sql"])
    await db.exec(readFileSync(file, "utf8").trim());
  const password = randomUUID() + "!Aa9!Aa9",
    salt = randomUUID();
  await db
    .prepare("INSERT INTO admin VALUES(1,?,?)")
    .bind(
      salt,
      pbkdf2Sync(password, salt, 100000, 32, "sha256").toString("hex"),
    )
    .run();
  return { mf, db, password, url: (await mf.ready).origin };
}

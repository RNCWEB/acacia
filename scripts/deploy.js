// Publish the generated Worker with existing resources only.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { Blob } from "node:buffer";
const {
  CLOUDFLARE_API_TOKEN: token,
  CLOUDFLARE_ACCOUNT_ID: account,
  ACACIA_DATABASE_ID: id,
  ACACIA_BUCKET: bucket,
} = process.env;
if (!token || !account || !id)
  throw Error("Configure o acesso Cloudflare e o banco D1.");
if (!bucket && process.env.ACACIA_USE_D1_PHOTOS !== "1")
  throw Error("Informe ACACIA_BUCKET ou confirme o modo temporário D1.");
if (execFileSync("git", ["status", "--porcelain"], { encoding: "utf8" }).trim())
  throw Error("Revise e registre as alterações antes de publicar.");
const commit = execFileSync("git", ["rev-parse", "HEAD"], {
  encoding: "utf8",
}).trim();
const bindings = [{ name: "DB", type: "d1", id }];
if (bucket)
  bindings.push({ name: "PHOTOS", type: "r2_bucket", bucket_name: bucket });
const body = new FormData();
body.set(
  "metadata",
  JSON.stringify({
    main_module: "worker.js",
    compatibility_date: "2026-04-01",
    bindings,
    annotations: { "workers/message": "Acácia RNCWEB " + commit },
  }),
);
body.set(
  "worker.js",
  new Blob([readFileSync("dist/worker.js")], {
    type: "application/javascript+module",
  }),
  "worker.js",
);
const res = await fetch(
  "https://api.cloudflare.com/client/v4/accounts/" +
    encodeURIComponent(account) +
    "/workers/scripts/acacia-demo",
  { method: "PUT", headers: { Authorization: "Bearer " + token }, body },
);
const data = await res.json();
if (!res.ok || !data.success)
  throw Error("Falha na publicação. HTTP " + res.status);
console.log("Publicação", data.result.deployment_id, commit);

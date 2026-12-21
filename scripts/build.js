import fs from "node:fs";
import { createHash } from "node:crypto";
fs.mkdirSync("dist", { recursive: true });
const assets = Object.fromEntries(
  fs
    .readdirSync("public")
    .map((f) => ["/" + f, fs.readFileSync("public/" + f, "utf8")]),
);
// The public page can paint immediately. CSP authorizes only this exact stylesheet.
const css = assets["/base.css"].replace(/\r\n/g, "\n");
const hash = createHash("sha256").update(css).digest("base64");
assets["/index.html"] = assets["/index.html"].replace(
  /<link\s+rel="stylesheet"\s+href="\/base.css"\s*\/?>/,
  "<style>" + css + "</style>",
);
fs.writeFileSync(
  "dist/worker.js",
  'const cssHash="' +
    hash +
    '",assets=' +
    JSON.stringify(assets) +
    ";\n" +
    fs.readFileSync("worker.js", "utf8"),
);

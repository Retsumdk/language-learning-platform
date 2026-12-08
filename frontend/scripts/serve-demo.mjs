#!/usr/bin/env node
/**
 * Serves `frontend/dist-demo` exactly the way GitHub Pages serves it: under the demo's sub-path and
 * with `index.html` answering unknown paths, so a browser check of the built bundle sees the same
 * site a stranger does. No dependencies — the demo itself has none it can borrow a server from.
 */
import { createServer } from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";

const PORT = Number(process.argv[2] ?? 4311);
const BASE = "/language-learning-demo/";
const ROOT = resolve(process.cwd(), "frontend/dist-demo");

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webmanifest": "application/manifest+json",
  ".ico": "image/x-icon"
};

function send(res, status, body, type = "text/plain; charset=utf-8") {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store" });
  res.end(body);
}

createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  if (!url.pathname.startsWith(BASE) && url.pathname !== "/") return send(res, 404, "not found");
  if (url.pathname === "/") {
    res.writeHead(302, { location: BASE });
    return res.end();
  }

  const relative = normalize(decodeURIComponent(url.pathname.slice(BASE.length)));
  const candidate = join(ROOT, relative);
  if (!candidate.startsWith(ROOT)) return send(res, 403, "forbidden");
  const file = existsSync(candidate) && statSync(candidate).isFile() ? candidate : join(ROOT, "index.html");
  if (!existsSync(file)) return send(res, 404, "not built — run npm run build:demo -w frontend");

  res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
  createReadStream(file).pipe(res);
}).listen(PORT, "127.0.0.1", () => {
  console.log(`demo served at http://127.0.0.1:${PORT}${BASE} from ${ROOT}`);
});

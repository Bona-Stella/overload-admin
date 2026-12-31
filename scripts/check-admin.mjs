import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

// Checks a deployment build. With a port it also checks the running container.
const environment = process.env.OVERLOAD_ADMIN_ENVIRONMENT;
assert(environment, "Set OVERLOAD_ADMIN_ENVIRONMENT to the label used for the build");
const policy = readFileSync("deploy/Caddyfile", "utf8").match(/Content-Security-Policy "([^"]+)"/)[1];
const files = new Map();
for (const entry of readdirSync("dist", { recursive: true, withFileTypes: true })) {
  if (entry.isDirectory()) continue;
  const path = join(entry.parentPath, entry.name);
  const name = relative("dist", path).split(sep).join("/");
  assert(/^(index\.html|favicon-32\.png|assets\/[\w-]+-[\w-]{8}\.(js|css|png))$/.test(name), "Unexpected file " + name);
  files.set("/" + name, readFileSync(path));
}
const index = files.get("/index.html");
assert(index, "dist/index.html");
const html = index.toString("utf8");
assert(!/<style\b|\sstyle=|\son\w+=/i.test(html), "Inline code is blocked by the policy");
const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
assert(scripts.length > 0);
for (const [, attributes, body] of scripts) {
  assert(/\ssrc="\/assets\/[^"]+\.js"/.test(attributes) && !body.trim(), "Unexpected script");
}
const code = [...files].filter(([name]) => /\.(js|css|html)$/.test(name)).map(([, bytes]) => bytes.toString("utf8")).join("\n");
assert(code.includes(environment), "The build does not carry the label " + environment);
for (const review of ["로컬 검수", "__review", "review-login", "admin-review@", "127.0.0.1"]) {
  assert(!code.includes(review), "Review code in the build: " + review);
}
console.log("Verified", files.size, "files for", environment);

const port = process.argv[2];
if (port !== undefined) {
  assert(/^\d+$/.test(port) && Number(port) > 0 && Number(port) <= 65535);
  const get = (route, headers = {}) =>
    fetch("http://127.0.0.1:" + port + route, { redirect: "manual", signal: AbortSignal.timeout(5000), headers });
  const secured = (res, route) => {
    assert.equal(res.headers.get("content-security-policy"), policy, route);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff", route);
    assert.equal(res.headers.get("x-frame-options"), "DENY", route);
  };
  for (const [route, bytes] of files) {
    if (route === "/index.html") continue;
    const res = await get(route);
    assert.equal(res.status, 200, route);
    secured(res, route);
    assert.equal(res.headers.get("cache-control"),
      route.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache", route);
    assert(Buffer.from(await res.arrayBuffer()).equals(bytes), route + ": body mismatch");
  }
  for (const route of ["/", "/users", "/users/00000000-0000-4000-8000-000000000000", "/notices/new", "/unknown"]) {
    const res = await get(route);
    assert.equal(res.status, 200, route);
    secured(res, route);
    assert.equal(res.headers.get("cache-control"), "no-cache", route);
    assert(Buffer.from(await res.arrayBuffer()).equals(index), route + ": app shell expected");
  }
  for (const route of ["/api", "/api/v1/admin/me", "/api/v1/auth/session", "/assets/missing-00000000.js", "/.env", "/users/.git"]) {
    const res = await get(route);
    assert.equal(res.status, 404, route);
    secured(res, route);
    assert.equal(res.headers.get("cache-control"), "no-store", route);
  }
  const compressed = await get("/", { "accept-encoding": "gzip" });
  assert.equal(compressed.headers.get("content-encoding"), "gzip");
  console.log("HTTP file, route, cache, header, 404 and compression checks passed");
}

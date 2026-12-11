import http from "node:http";
import { readFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const port = Number(process.env.SILNEE_PORT || 4173);
const testMode = process.argv.includes("--test-mode");
const updates = new Map();
const types = {
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  png: "image/png",
  webmanifest: "application/manifest+json; charset=utf-8",
};
const allowed =
  /^(?:index\.html|manifest\.webmanifest|sw\.js|assets\/(?:js\/[a-z]+\.js|css\/styles\.css|icons\/[a-z\d-]+\.png))$/;
const server = http.createServer(async (request, response) => {
  const { pathname, searchParams } = new URL(request.url, "http://127.0.0.1");
  const scope = pathname.match(
    /^\/(stronger(?:-update-(?:chromium|firefox|webkit))?)\//,
  );
  const scopeName = scope?.[1];
  if (
    testMode &&
    request.method === "POST" &&
    /^\/__test\/stronger-update-(chromium|firefox|webkit)$/.test(pathname)
  ) {
    const version = searchParams.get("version") || "1.0.0";
    if (!/^\d+\.\d+\.\d+$/.test(version)) return response.writeHead(400).end();
    updates.set(pathname.split("/").at(-1), version);
    return response.writeHead(204).end();
  }
  if (!["GET", "HEAD"].includes(request.method))
    return response.writeHead(405).end();
  if (pathname === "/stronger")
    return response.writeHead(308, { Location: "/stronger/" }).end();
  const path =
    (scope ? pathname.slice(scope[0].length) : pathname.slice(1)) ||
    "index.html";
  if (!allowed.test(path)) return response.writeHead(404).end();
  try {
    let data = await readFile(new URL(path, root));
    if (path === "sw.js" && updates.has(scopeName)) {
      data = data
        .toString()
        .replace(
          /const VERSION = "[\d.]+"/,
          "const VERSION = '" + updates.get(scopeName) + "'",
        );
    }
    const type = types[path.split(".").at(-1)];
    response.writeHead(200, {
      "Content-Type": type,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    response.end(request.method === "HEAD" ? undefined : data);
  } catch (error) {
    response.writeHead(error.code === "ENOENT" ? 404 : 500).end();
  }
});
server.listen(port, "127.0.0.1", () =>
  console.log("Дневник доступен на http://127.0.0.1:" + port + "/stronger/"),
);
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"])
  process.on(signal, () => server.close());

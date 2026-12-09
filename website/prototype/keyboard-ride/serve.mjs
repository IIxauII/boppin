// PROTOTYPE (#255). Serves index.html as a top-level page a phone can open, and keeps what the page
// measured, one line per batch:
//
//   node website/prototype/keyboard-ride/serve.mjs [host] [port] [log file]
import { appendFileSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [host = "127.0.0.1", port = "8255", log = join(tmpdir(), "keyboard-ride.jsonl")] = process.argv.slice(2);
const page = new URL("./index.html", import.meta.url);

createServer((request, response) => {
  const { pathname } = new URL(request.url ?? "/", "http://prototype");
  if (request.method === "GET" && pathname === "/") {
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    response.end(readFileSync(page));
    return;
  }
  if (request.method === "POST" && pathname === "/log") {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) request.destroy();
    });
    request.on("end", () => {
      appendFileSync(log, `${JSON.stringify({ at: new Date().toISOString(), batch: body })}\n`);
      response.writeHead(204);
      response.end();
    });
    return;
  }
  response.writeHead(404);
  response.end();
}).listen(Number(port), host, () => console.log(`http://${host}:${port}/  readings: ${log}`));

// PROTOTYPE, never merged. Writes index.html: boppin.de's real landing page as the Worker answers it
// (rendered as the page checks render it), with proto.css and proto.js on top. From the repo root:
//
//   website/node_modules/.bin/esbuild website/prototype/keyboard-ride/build.ts --bundle --platform=node --format=esm --outfile=/tmp/keyboard-ride-build.mjs
//   node /tmp/keyboard-ride-build.mjs website/prototype/keyboard-ride
//
// The question (#255): does a Paste box that rests at the bottom and rides the keyboard hold up on
// boppin.de in phone browsers? Five forms of the page, picked by ?form=:
//   script  the box is moved by script on visualViewport
//   meta    the box is moved by the viewport setting interactive-widget=resizes-content
//   top     fallback: the box goes to the top once it is used, Suggestions below it
//   scroll  fallback: the box rests low and the browser scrolls it into view
//   today   the page as it is on main
//   lab     not a design: one way of bringing the box up per tap, to learn what the browser does
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { renderLanding, renderSuggestions, SUGGESTED_ROWS } from "../../checks/render";

const dir = process.argv[2];
if (dir === undefined) throw new Error("usage: node build.mjs <folder with proto.css and proto.js>");

function swap(text: string, from: string | RegExp, to: string, times = 1): string {
  const found = typeof from === "string" ? text.split(from).length - 1 : (text.match(from) ?? []).length;
  if (found !== times) throw new Error(`expected ${times} of ${from}, found ${found}`);
  return typeof from === "string" ? text.split(from).join(to) : text.replace(from, to);
}

let page = (await renderLanding("https://boppin.de/")).body;
const rows = (await renderSuggestions("blinding lights", SUGGESTED_ROWS)).body;

const HEAD = `<script>
(function () {
  var forms = ["script", "meta", "top", "scroll", "today", "lab"];
  var form = new URLSearchParams(location.search).get("form");
  if (forms.indexOf(form) < 0) form = "script";
  window.PROTO_FORM = form;
  // The lab is the script form's page, with one way of bringing the box up per tap.
  var look = form === "lab" ? "script" : form;
  var stage = look === "script" || look === "meta" || look === "top", up = look === "script" || look === "meta" || look === "scroll";
  document.documentElement.className = "proto f-" + look + (form === "lab" ? " f-lab" : "") + (stage ? " stage" : "") + (up ? " up" : "");
  // Written while the head is parsed, so the browser reads it as it reads a page's own viewport setting.
  document.write('<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover' + (form === "meta" ? ", interactive-widget=resizes-content" : "") + '">');
})();
</script>
<meta name="robots" content="noindex">`;

// No Worker behind the page: the Suggestions and the paste are answered here, and nothing is made.
const STUBS = `<script>
(function () {
  var ROWS = ${JSON.stringify(rows)};
  var real = window.fetch;
  window.fetch = function (url) {
    var path = String(url);
    var later = function (ms, body, type) { return new Promise(function (done) { setTimeout(function () { done(new Response(body, { headers: { "Content-Type": type } })); }, ms); }); };
    if (/\\/api\\/v1\\/suggestion-rows$/.test(path)) return later(250, ROWS, "text/html");
    if (/\\/api\\/v1\\/paste$/.test(path)) return later(2500, JSON.stringify({ error: "" }), "application/json");
    return real.apply(this, arguments);
  };
  // The page's own reveal() scrolls and caps Suggestions that open under the box. Above the box, the styles cap them.
  if (document.documentElement.classList.contains("up")) window.protoReveal = function () {};
})();
</script>`;

page = swap(page, /<meta name="viewport"[^>]*>/, HEAD);
page = swap(page, /<title>[^<]*<\/title>/, "<title>boppin · keyboard prototype</title>");
page = page.replace(/<meta (property="og:|name="twitter:)[^>]*>\n?/g, "").replace(/<link rel="(icon|apple-touch-icon)"[^>]*>\n?/g, "");
page = swap(page, "if (open) reveal(panel, input);", "if (open) (window.protoReveal || reveal)(panel, input);");
page = swap(page, 'if (panel && !panel.hidden) reveal(panel, document.getElementById("url"));', 'if (panel && !panel.hidden) (window.protoReveal || reveal)(panel, document.getElementById("url"));');
page = swap(page, "</style>", `</style>\n<style>\n${readFileSync(join(dir, "proto.css"), "utf8")}</style>`);
page = swap(page, /<script nonce=/, `${STUBS}\n<script nonce=`);
page = swap(page, "</body>", `<script>\n${readFileSync(join(dir, "proto.js"), "utf8")}</script>\n</body>`);

writeFileSync(join(dir, "index.html"), page);
console.log(`wrote ${join(dir, "index.html")} (${page.length} characters)`);

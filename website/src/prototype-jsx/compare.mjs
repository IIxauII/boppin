// PROTOTYPE for #482, not production. Draws every case both ways in Chromium and reports every difference:
//   mise x -- node website/src/prototype-jsx/compare.mjs <folder for the bundles and pictures>
import { build } from "esbuild";
import { chromium } from "@playwright/test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { mkdirSync } from "node:fs";

const here = (name) => fileURLToPath(new URL(name, import.meta.url));
const out = resolve(process.argv[2]);
mkdirSync(out, { recursive: true });
await build({
  entryPoints: [here("cases.ts")],
  bundle: true,
  format: "esm",
  platform: "node",
  keepNames: true,
  outfile: join(out, "cases.mjs"),
  logLevel: "warning",
});
const { CASES, options, landing, renderPage, suggestAnswer, ROWS, rowsInJsx } = await import(
  pathToFileURL(join(out, "cases.mjs")).href
);

// The browser's bundles of the one row component.
const browser = {};
for (const [name, entry, more] of [
  ["row, hono/jsx runtime", "suggestion-rows.browser.tsx", {}],
  [
    "row, hono/jsx/dom runtime",
    "suggestion-rows.browser.tsx",
    { tsconfigRaw: { compilerOptions: { jsx: "react-jsx", jsxImportSource: "hono/jsx/dom" } } },
  ],
  ["row, plain DOM", "plain-rows.browser.ts", {}],
]) {
  const { outputFiles } = await build({
    entryPoints: [here(entry)],
    bundle: true,
    format: "iife",
    minify: true,
    target: "es2022",
    write: false,
    ...more,
  });
  browser[name] = outputFiles[0].text;
  console.log(
    `${name}: ${outputFiles[0].contents.length} B minified, ${gzipSync(outputFiles[0].contents, { level: 9 }).length} B gzipped`,
  );
}

const PAGES = [
  ...Object.keys(CASES).map((name) => [name, (today) => renderPage(options(name, today), "n0nce")]),
  ["landing", (today) => renderPage(landing(today), "n0nce")],
];

const chrome = await chromium.launch();
const context = await chrome.newContext({ deviceScaleFactor: 2, reducedMotion: "reduce" });
const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
let markup = "";
await context.route("**/*", (route) => {
  const type = route.request().resourceType();
  if (type === "document") return route.fulfill({ contentType: "text/html; charset=utf-8", body: markup });
  return type === "image" ? route.fulfill({ contentType: "image/png", body: PIXEL }) : route.abort();
});

// Elements, attributes and text, without the whitespace between elements, which the pictures judge.
const tree = () => {
  const walk = (node) => {
    if (node.nodeType === 3) return node.data.trim() === "" ? null : node.data.replace(/\s+/g, " ").trim();
    if (node.nodeType !== 1) return null;
    const attributes = [...node.attributes].map((a) => `${a.name}=${a.value}`).sort();
    return [
      node.namespaceURI.slice(-4) + " " + node.localName,
      attributes,
      [...node.childNodes].map(walk).filter((one) => one !== null),
    ];
  };
  return walk(document.documentElement);
};
function differences(a, b, path = "") {
  if (typeof a === "string" || typeof b === "string" || a === undefined || b === undefined)
    return a === b ? [] : [`${path}: ${JSON.stringify(a)?.slice(0, 120)} | ${JSON.stringify(b)?.slice(0, 120)}`];
  const found = [];
  if (a[0] !== b[0])
    found.push(`${path}: <${a[0]} ${a[1].join(" ").slice(0, 60)}> | <${b[0]} ${b[1].join(" ").slice(0, 60)}>`);
  else if (a[1].join() !== b[1].join())
    found.push(`${path}/${a[0]}: ${a[1].filter((x) => !b[1].includes(x))} | ${b[1].filter((x) => !a[1].includes(x))}`);
  for (let i = 0; i < Math.max(a[2].length, b[2].length); i++)
    found.push(...differences(a[2][i], b[2][i], `${path}/${a[0].slice(5)}[${i}]`));
  return found;
}

const page = await context.newPage();
const draw = async (html, width, scheme, script) => {
  markup = script ? html : html.replaceAll(/<script[\s\S]*?<\/script>/g, "");
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
  await page.goto("https://boppin.de/s/Ab3dE9xZ");
  await page.evaluate(() =>
    document.querySelectorAll("details").forEach((one) => {
      one.open = true;
    }),
  );
};
for (const [name, html] of PAGES.filter(([one]) => process.argv[3] === undefined || one === process.argv[3])) {
  const [today, jsx] = [html(true), html(false)];
  markup = today;
  await draw(today, 390, "light", false);
  const before = await page.evaluate(tree);
  await draw(jsx, 390, "light", false);
  const after = await page.evaluate(tree);
  const apart = differences(before, after);
  const pictures = [];
  for (const width of [390, 1280])
    for (const scheme of ["light", "dark"]) {
      const shots = [];
      for (const [kind, one] of [
        ["today", today],
        ["jsx", jsx],
      ]) {
        await draw(one, width, scheme, false);
        shots.push(
          await page.screenshot({
            fullPage: true,
            path: join(out, `${name.replaceAll(/\W+/g, "-")}-${width}-${scheme}-${kind}.png`),
          }),
        );
      }
      pictures.push(`${width} ${scheme} ${shots[0].equals(shots[1]) ? "same" : "DIFFERENT"}`);
    }
  const gz = (text) => gzipSync(text, { level: 6 }).length;
  console.log(
    `\n${name}: ${pictures.join(", ")}; bytes ${Buffer.byteLength(today)} -> ${Buffer.byteLength(jsx)}, gzipped ${gz(today)} -> ${gz(jsx)}`,
  );
  for (const line of apart.slice(0, 8)) console.log("  DOM", line);
  if (apart.length > 8) console.log("  … and", apart.length - 8, "more");
}

// The row: today's server markup, JSX's server markup, and JSX drawn in the browser.
markup = "<!doctype html><body><ul id=a></ul><ul id=b></ul><ul id=c></ul>";
await page.goto("https://boppin.de/rows");
const todayRows = await suggestAnswer(ROWS).text();
for (const [name, code] of Object.entries(browser)) {
  await page.evaluate(code);
  console.log(
    `\n${name}:`,
    await page.evaluate(
      ([today, server, rows]) => {
        const [a, b, c] = ["a", "b", "c"].map((id) => document.getElementById(id));
        a.innerHTML = today;
        b.innerHTML = server;
        c.replaceChildren();
        const fresh = c.cloneNode(false);
        c.replaceWith(fresh);
        window.drawRows(fresh, rows);
        return new Promise((done) =>
          setTimeout(() => {
            const same = (x, y) =>
              x.childNodes.length === y.childNodes.length &&
              [...x.childNodes].every((one, i) => one.isEqualNode(y.childNodes[i]));
            done({
              "server JSX = today": same(a, b),
              "browser = today": same(a, fresh),
              browser: fresh.innerHTML.slice(0, 260),
            });
          }, 50),
        );
      },
      [todayRows, rowsInJsx(), ROWS],
    ),
  );
}
await chrome.close();

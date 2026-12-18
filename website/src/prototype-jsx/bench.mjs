// PROTOTYPE for #482, not production. CPU time of a Bop page drawn both ways, in fresh workerd processes (Linux only):
//   mise x -- node website/src/prototype-jsx/bench.mjs [runs]
import { build } from "esbuild";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { readdirSync, readFileSync, realpathSync } from "node:fs";

const wrangler = realpathSync(
  fileURLToPath(new URL("../../../worker/node_modules/wrangler/package.json", import.meta.url)),
);
const { Miniflare, convertV4MiniflareOptions } = createRequire(wrangler)("miniflare");
const here = (name) => fileURLToPath(new URL(name, import.meta.url));
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const at = (list, share) => [...list].sort((a, b) => a - b)[Math.floor(list.length * share)];
const spread = (list) => `${median(list).toFixed(2)} (${at(list, 0.1).toFixed(2)} to ${at(list, 0.9).toFixed(2)})`;
const RUNS = Number(process.argv[2] ?? 15);

// workerd's clock stands still while it computes, so its CPU time is read from Linux: nanoseconds run, all threads.
const children = (pid) =>
  readdirSync(`/proc/${pid}/task`).flatMap((task) =>
    readFileSync(`/proc/${pid}/task/${task}/children`, "utf8").split(" ").filter(Boolean),
  );
const workerd = () =>
  children(process.pid).find((pid) => readFileSync(`/proc/${pid}/comm`, "utf8").startsWith("workerd"));
const cpu = (pid) =>
  readdirSync(`/proc/${pid}/task`).reduce(
    (sum, task) => sum + Number(readFileSync(`/proc/${pid}/task/${task}/schedstat`, "utf8").split(" ")[0]),
    0,
  ) / 1e6;

const scripts = {};
for (const warm of [0, 1, 20])
  for (const today of [true, false]) {
    const { outputFiles } = await build({
      entryPoints: [here("bench-worker.ts")],
      bundle: true,
      format: "esm",
      keepNames: true,
      conditions: ["workerd"],
      external: ["node:*"],
      define: { WARM: String(warm), TODAY: String(today) },
      write: false,
    });
    scripts[`${today ? "today" : "jsx  "}, ${String(warm).padStart(2)} warm-up renders`] = outputFiles[0].text;
  }
const results = Object.fromEntries(Object.keys(scripts).map((name) => [name, { first: [], second: [], later: [] }]));
// The kinds take turns, so a busy moment on the machine hits each alike.
for (let run = 0; run < RUNS; run++)
  for (const [name, script] of Object.entries(scripts)) {
    const server = new Miniflare(
      convertV4MiniflareOptions({
        modules: true,
        script,
        compatibilityDate: "2026-11-10",
        handleRuntimeStdio: () => {},
      }),
    );
    await server.ready;
    const pid = workerd();
    const ask = async (n) => {
      const from = cpu(pid);
      await (await server.dispatchFetch(`http://localhost/?n=${n}`)).text();
      return cpu(pid) - from;
    };
    const idle = [];
    for (let i = 0; i < 30; i++) idle.push(await ask(0));
    const trip = median(idle.slice(10));
    results[name].first.push((await ask(1)) - trip);
    results[name].second.push((await ask(1)) - trip);
    await ask(2000);
    results[name].later.push(((await ask(2000)) - trip) / 2);
    await server.dispose();
  }
for (const [name, { first, second, later }] of Object.entries(results))
  console.log(
    `${name}: first ${spread(first)} ms, second ${spread(second)} ms, after thousands ${spread(later)} µs a page`,
  );

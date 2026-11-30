// PROTOTYPE for #18: does a paste go on after its app hangs up? node giving-up.mjs <link> <ms>
const [link, ms] = process.argv.slice(2);
const url = "http://127.0.0.1:8799/api/v1/bops";
const post = (signal) => fetch(url, { method: "POST", body: JSON.stringify({ text: link }), signal });
try { await post(AbortSignal.timeout(Number(ms))); console.log("answered in time"); } catch { console.log("hung up"); }
await new Promise((resolve) => setTimeout(resolve, 5000));
const started = Date.now();
const again = await post();
console.log("again:", again.status, Date.now() - started, "ms", (await again.json()).bop?.title);

// PROTOTYPE for #18: puts samples.json into template.html. node docs/prototypes/app-api/build.mjs
import { readFileSync, writeFileSync } from "node:fs";
const here = (name) => new URL(name, import.meta.url);
const samples = JSON.stringify(JSON.parse(readFileSync(here("samples.json"), "utf8"))).replaceAll("<", "\\u003c");
writeFileSync(here("app-api.html"), readFileSync(here("template.html"), "utf8").replace("/*SAMPLES*/", () => samples));

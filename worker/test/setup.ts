import { afterAll } from "vitest";
import { drainAfterFile, ensureMigrated } from "./bops";

await ensureMigrated();
afterAll(drainAfterFile);

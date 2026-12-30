import { afterAll } from "vitest";
import { ensureMigrated, resetAfterFile } from "./bops";

await ensureMigrated();
afterAll(resetAfterFile);

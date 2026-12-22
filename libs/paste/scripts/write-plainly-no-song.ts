import { writeFileSync } from "node:fs";
import { PLAINLY_NO_SONG, plainlyNoSongScript, REPO } from "./plainly-no-song.ts";

writeFileSync(new URL(PLAINLY_NO_SONG, REPO), plainlyNoSongScript());
console.log(`Wrote ${PLAINLY_NO_SONG}`);

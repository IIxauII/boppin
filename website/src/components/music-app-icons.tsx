import { CATALOG, MARKS, type MusicAppId } from "@boppin/catalog";
import { raw } from "hono/html";
import { drawnOnce } from "./markup";

type Icon = ReturnType<typeof drawnOnce>;

function drawn(musicApp: MusicAppId): Icon {
  const { fill, body } = MARKS[musicApp];
  return drawnOnce(
    <svg class="ic" viewBox="0 0 24 24" width="24" height="24" fill={fill} aria-hidden="true" focusable="false">
      {raw(body)}
    </svg>,
  );
}

const ICONS: ReadonlyMap<MusicAppId, Icon> = new Map(CATALOG.map(({ id }) => [id, drawn(id)]));

export function musicAppIcon(musicApp: MusicAppId): Icon {
  return ICONS.get(musicApp) ?? drawn(musicApp);
}

import { describe, expect, it } from "vitest";
import { parseLink } from "../../src";
import { errorOf } from "../pastes.ts";

describe("parseLink: QQ Music", () => {
  const MID = "000th8ka2NdnID";

  it.each([
    `https://y.qq.com/n/ryqq_v2/songDetail/${MID}`,
    `https://y.qq.com/n/ryqq/songDetail/${MID}`,
    `https://y.qq.com/n/ryqq_v2/songDetail/${MID}?songtype=0`,
    `https://i.y.qq.com/v8/playsong.html?songmid=${MID}`,
    `https://i.y.qq.com/v8/playsong.html?ADTAG=ryqq.songDetail&songmid=${MID}&songtype=0`,
    `y.qq.com/n/ryqq_v2/songDetail/${MID}`,
    `Blinding Lights https://y.qq.com/n/ryqq_v2/songDetail/${MID}.`,
  ])("reads the song from %s", (input) => {
    expect(parseLink(input)).toEqual({
      kind: "track",
      musicApp: "qqmusic",
      id: MID,
      storefront: null,
      canonical: `https://y.qq.com/n/ryqq_v2/songDetail/${MID}`,
    });
  });

  it.each([
    "https://y.qq.com/n/ryqq_v2/albumDetail/0036Ue1l4K8s3c",
    "https://y.qq.com/n/ryqq_v2/singer/004YnseG2vQN7h",
    "https://y.qq.com/n/ryqq_v2/playlist/7256912512",
  ])("rejects %s as not a single song", (input) => {
    expect(errorOf(input).code).toBe("notASong");
  });

  it.each([
    "https://y.qq.com/",
    "https://y.qq.com/n/ryqq_v2/songDetail/short",
    `https://y.qq.com/n/ryqq_v2/songDetail/${MID}/extra`,
    "https://i.y.qq.com/v8/playsong.html",
    "https://i.y.qq.com/v8/playsong.html?songmid=not-a-mid",
    "https://i.y.qq.com/n2/m/index.html",
  ])("says %s doesn't point to a song", (input) => {
    expect(errorOf(input)).toMatchObject({ code: "notASongLink", values: { musicApp: "QQ Music" } });
  });
});

/** QQ Music's detail call and its recorded answer, for the tests of how boppin reaches it. */
import blindingLightsDetail from "../fixtures/qqmusic-detail.json";

export const MID = "000th8ka2NdnID";

export const SONG_PAGE = `https://y.qq.com/n/ryqq_v2/songDetail/${MID}`;

export const detailCall = (mid: string): string =>
  `https://u.y.qq.com/cgi-bin/musicu.fcg?data=${encodeURIComponent(`{"songinfo":{"module":"music.pf_song_detail_svr","method":"get_song_detail_yqq","param":{"song_mid":"${mid}"}}}`)}`;

export const DETAIL = "https://u.y.qq.com/cgi-bin/musicu.fcg";

export const withSong = (songinfo: unknown): string => JSON.stringify({ code: 0, songinfo });

const track = blindingLightsDetail.songinfo.data.track_info;

export const withTrack = (changes: Readonly<Record<string, unknown>>): string =>
  withSong({ code: 0, data: { track_info: { ...track, ...changes } } });

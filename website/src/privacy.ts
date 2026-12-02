// Change this page, and its "Last updated" date, whenever boppin starts storing, reading or sending
// something new: a cookie, browser storage, a new field in a bop or a log line, a new service that
// receives data. It covers YouTube's Developer Policies III.A.1 and III.A.2 and the GDPR's
// information duties.

import { html, trusted } from "./html";
import { pageResponse, privacyLink, SITE_NAME, wordmark } from "./layout";
import { docMarkdown } from "./markdown";

const TITLE = "Privacy and terms";
const LAST_UPDATED = "2 December 2026";

const GOOGLE_PRIVACY = trusted('<a href="https://www.google.com/policies/privacy">Google Privacy Policy</a>');
const YOUTUBE_TERMS = trusted('<a href="https://www.youtube.com/t/terms">YouTube Terms of Service</a>');

// The markdown is read from this markup, so the policy is written once.
const BODY = html`<main class="doc-wrap">
  ${wordmark("en")}
  <h1>${TITLE}</h1>
  <p class="updated">Last updated ${LAST_UPDATED}</p>
  <p>boppin turns a song link into one short link that opens in every music app. It has no accounts, no ads, no analytics and no trackers. This page says what boppin keeps and reads, why, for how long, and who else receives it. By using boppin you agree to it.</p>

  <h2 id="what">What boppin keeps and reads</h2>

  <h3 id="saved-music-app">The Saved music app cookie</h3>
  <p>If you choose to open boppin links straight in one music app, boppin sets a cookie named <code>saved-music-app</code>. It holds only that app's name, for example <code>spotify</code>, and keeps your choice for one year. boppin sets it only when you save an app.</p>
  <p>To remove it, choose “Stop auto-opening” at the foot of a share page, or clear your browser's cookies for boppin. boppin sets no other cookie and keeps nothing else on your device: no local storage, no session storage.</p>
  <p>Why: to open links in the app you asked for. The cookie is strictly necessary for that setting, so it needs no consent (Art. 5(3) ePrivacy Directive); the legal basis is boppin's legitimate interest in providing the setting you chose (Art. 6(1)(f) GDPR).</p>

  <h3 id="bops">Bops</h3>
  <p>A bop is one song as boppin knows it: its title, artist, album, length, ISRC (the song's recording code), a link to its cover art, its links in each music app, the song links people pasted for it, and when it was made and last checked. A pasted link is kept without anything after its address, such as a sharing code: a track link as the track's plain address (a YouTube link as its video's address in YouTube Music), an app's own short link (like spotify.link/…) as its address alone.</p>
  <p>A bop is not tied to the person who pasted it: boppin keeps no name, account, cookie or IP address with it. Bops are kept for as long as boppin runs, so a boppin short link keeps working.</p>
  <p>Why: to give every boppin short link the same song and links each time it opens (Art. 6(1)(f) GDPR, legitimate interest).</p>

  <h3 id="song-search">Song search</h3>
  <p>When you type words into the box instead of pasting a link, boppin sends the words so far to Deezer each time you pause, and when you press Enter, and shows up to five songs Deezer finds under the box. boppin neither keeps nor logs the words you type: its log line for a song search holds only how many characters they had and how many songs came back. A song you pick becomes a bop, as a pasted link does.</p>
  <p>Why: to find the song you mean (Art. 6(1)(f) GDPR, legitimate interest).</p>

  <h3 id="country">Your country</h3>
  <p>When you open a share page, boppin reads the country Cloudflare gives for your connection, to put the music apps people use in your country first. boppin does not store it.</p>
  <p>Why: to show you the apps you are most likely to use (Art. 6(1)(f) GDPR, legitimate interest).</p>

  <h3 id="logs">Request logs</h3>
  <p>boppin's host, Cloudflare, logs each request to boppin: the address asked for, the method, the time, the answer, and other details of the request Cloudflare has. Those details can include your IP address, your browser and your approximate location. For one request in ten, Cloudflare also keeps a trace of how long each step took. boppin's own log lines name songs, bops and errors, never visitors; but a line naming the bop a paste made sits beside Cloudflare's log of that request. The logs and traces are deleted after 3 days.</p>
  <p>Why: to find and fix faults and abuse (Art. 6(1)(f) GDPR, legitimate interest).</p>

  <h3 id="cover-art">Cover art</h3>
  <p>A song's cover art is loaded straight from the music app it came from, such as Spotify, Apple Music or Deezer. Your browser asks that app's servers for the image, so they see your IP address and browser. boppin tells your browser not to say which page the image is on.</p>

  <h2 id="youtube">YouTube</h2>
  <p>boppin uses YouTube API Services. To find a song's link in YouTube Music, or to read the song behind a pasted YouTube link, boppin sends YouTube the song's title and artist, or the pasted video's ID, nothing about you, and reads no YouTube account data. Google's handling of data is described in the ${GOOGLE_PRIVACY}.</p>

  <h2 id="recipients">Who else receives data</h2>
  <ul>
    <li>Cloudflare, Inc., which hosts boppin, processes every request on boppin's behalf, including your IP address. Cloudflare is based in the USA; it transfers data there under its certification to the EU-U.S. Data Privacy Framework.</li>
    <li>The music apps boppin asks about songs, and MusicBrainz, receive song details and song links only, never anything about you. Deezer receives the words of a song search as well, with nothing that says who typed them.</li>
    <li>When you open a link to a music app, you leave boppin; that app's own privacy policy applies.</li>
  </ul>

  <h2 id="rights">Your rights</h2>
  <p>You have the right to access the data boppin holds about you, to have it corrected, to its erasure, to restrict its processing, to receive it in a portable form, and to object to processing based on legitimate interest (Art. 15 to 21 GDPR). boppin keeps no names or accounts, so it may not be able to tell which data is about you unless you say what to look for (Art. 11 GDPR).</p>
  <p>You also have the right to complain to a data protection supervisory authority (Art. 77 GDPR).</p>

  <h2 id="terms">Terms</h2>
  <p>boppin is free to use and comes as it is: a link it finds may be wrong or may stop working. By using boppin you agree to these terms, and, because boppin uses YouTube API Services, you agree to be bound by the ${YOUTUBE_TERMS}.</p>

  <h2 id="changes">Changes</h2>
  <p>This page changes when boppin starts keeping or reading something new. The date at the top says when it last changed.</p>
</main>
<footer class="foot">
  ${wordmark("en")}
  <a href="/">Share a bop</a>
  ${privacyLink("en")}
</footer>`;

export function privacyPage(): Response {
  return pageResponse({
    language: "en",
    title: `${TITLE} · ${SITE_NAME}`,
    description: "What boppin keeps, what it reads, who receives it, and the terms of using boppin.",
    bodyClass: "doc",
    body: BODY,
    markdown: () => docMarkdown(BODY.value),
  });
}

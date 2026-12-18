# What boppin.de's pages cost in Worker calls and speed

Research for [What do boppin.de's pages cost today, in Worker calls and in
speed?](https://github.com/IIxauII/boppin/issues/481), a ticket of [Map: one architecture for boppin.de and its
Worker, on Hono 5](https://github.com/IIxauII/boppin/issues/479). Its numbers feed [How do the browser scripts become
modules, and are they sent inside the page or as static files?](https://github.com/IIxauII/boppin/issues/483) (#483)
and [Which pages become static files, and must pages still work without
JavaScript?](https://github.com/IIxauII/boppin/issues/484) (#484).

Measured on 2026-12-18 at commit `3426288`. `main` has since moved to `a07f62a`. The nine commits between change
comments, types, tools and one development dependency, so the calls are the same, but the pages got smaller
([Sizes](#sizes)).

Each fact carries one of four marks:

- **Measured**: a browser or `curl` did it, under the conditions stated.
- **Worked out**: it follows from the code, which was read but not run for this.
- **Documented**: Cloudflare's, a browser maker's or a standard's own page says it, and the page is linked.
- **Inferred**: it follows from the above, but nothing read or run says it.

A **Worker call** is one request that Cloudflare counts against the Free plan's 100,000 a day. **FCP** is when the
first text or picture shows, **LCP** when the largest one does, **TTFB** when the first byte arrives. **Usable** is
when the page's own script has set up the paste box, or the Bop page's share buttons. Times are in milliseconds.

## The answer

1. **Static pages are about Worker calls, hardly about speed.** On a first visit a static landing page shows no sooner
   than the Worker's: LCP 910 against 916 on slow 4G. The Worker's own share of a live answer is about 3 ms.
2. **A static landing page saves one call per landing visit, and one per browser Back to it.** Pasting a new song goes
   from 4 calls to 3. A Receiver's visit, 1 or 2 calls, doesn't change: it never touches the landing page.
3. **Dropping the rule that pages work without JavaScript saves no call at all.** A Bop page's song has to be fetched
   either way. A static shell that fetches it shows the cover about 390 ms later on slow 4G and 290 ms later on fast
   4G, and loses link previews. A static landing page doesn't need the rule dropped.
4. **What makes a second visit faster is not sending the CSS and scripts again.** Hashed files do that for a page the
   Worker still builds: LCP 742 instead of 908 on slow 4G, 3 KB instead of 28 KB. On fast 4G the gain is within the
   noise. The price is a paste box usable about 150 ms later on a first slow 4G visit.
5. **The largest cost on the live site is not boppin's.** Cloudflare adds scripts to every live page: about 38 KB,
   more than the landing page's own 28 KB, and most of the script time. They also set a cookie that the privacy page
   doesn't mention. Both are for the owner to look at in the dashboard.

## What counts as a Worker call

All documented by Cloudflare:

- A request that runs the Worker counts. Requests for static files are free and unlimited
  ([pricing](https://developers.cloudflare.com/workers/platform/pricing/), [static assets
  billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)).
- With `run_worker_first`, a matching path always runs the Worker. Past the daily limit it answers 429 instead of
  falling back to the file (same billing page). boppin doesn't set it.
- A WebSocket is one request, for its opening. Messages through the Worker don't count
  ([pricing](https://developers.cloudflare.com/workers/platform/pricing/)).
- A service binding, which boppin uses to call itself for look steps, adds no request fee, and calls the Worker makes
  to music apps aren't billed as requests (same page). That the daily limit also leaves both out is inferred from its
  words "only requests that hit a Worker".
- **Cloudflare's cache doesn't save calls.** The Worker runs before it, and with [Workers
  Caching](https://developers.cloudflare.com/workers/cache/) on, every hit is billed as a request, **including
  requests for static files**, which are free without it. It would save CPU time only.
- Only the reader's own browser cache, or a static file, avoids a call.
- Durable Objects have their own 100,000 requests a day ([Durable Objects
  pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/)). Every Bop page open reads its bop
  from one, so it costs at least one of those too, and a live socket one more (worked out). No option below changes
  that.
- Past the limit, requests fail with Error 1027 until midnight UTC
  ([limits](https://developers.cloudflare.com/workers/platform/limits/)). Static files keep working.

## Worker calls for each kind of visit

Counted from the code, then confirmed in Chromium against a local copy of the Worker (measured). Two states were
emulated: "coming back" by changing the page's visibility, and "a look running" by seeding a bop whose look is under
way. Every page also asks for static files such as `favicon.svg`, which cost nothing.

| Visit | Calls | Which |
| --- | --- | --- |
| Landing page, first or later visit | 1 | `/` |
| Paste a known song, from the landing page | 2 | `POST /api/v1/paste`, then the Bop page |
| Landing page, then paste a new song | 4 | `/`, the paste, the Bop page, the socket |
| The same paste without JavaScript, from the landing page | 2 | the form, then the Bop page |
| Song search | 1 per typing pause | `POST /api/v1/suggestion-rows` |
| Tap a Suggestion | 2 | the paste, then the Bop page |
| Shared Bop page | 1 | `/s/<id>` |
| Shared Bop page while a look runs | 2 | `/s/<id>`, the socket |
| Bop page back from the background, look still running | 2 | the links, a new socket |
| Bop page back from the background, look over | 0 | |
| Open a music app for the first time | 1 | `/change?asked=1`, once per browser |
| Say yes to saving it | 2 | a redirect, then the page |
| Next shared link with a Saved music app (Auto-open) | 1 | a redirect to the music app |
| Stop auto-opening | 2 | `/change`, then the page |
| Settings | 1 | `/settings` |
| Pick a music app in Settings | 2 | `/change`, then `/settings` |
| Privacy, support | 1 each | |
| Browser Back to the landing page after a paste | 1 | `/` again |
| Browser Back to the landing page from Settings | 0 | restored by the browser |
| `robots.txt`, `sitemap.xml` | 1 each | |
| `/` as Markdown, a link preview of a Bop page, an old `/?r=<id>` link | 1 each | |
| An address that doesn't exist (`/wp-login.php`, `/manifest.json`, `/llms.txt`, `/.well-known/security.txt`) | 1 each | the 404 page |
| `og.png`, `favicon.ico`, `/.well-known/assetlinks.json` | 0 | static files |

In terms of the 100,000 a day, if every visit were of one kind (worked out):

| Visit | Visits a day today | With a static landing page |
| --- | --- | --- |
| Landing page, nothing pasted | 100,000 | no limit |
| Landing page and a new song pasted | 25,000 | 33,333 |
| Shared Bop page, no look / a look running | 100,000 / 50,000 | the same |

## What stops each request from going away

Worked out from the code, unless marked.

| Request | Static? | Browser cache? | Joined or dropped? |
| --- | --- | --- | --- |
| `/` | Yes, one file per language. In the way: the reader's language, Markdown for agents, `/?r=`, the `www.` redirect, the per-request nonce. Not in the way: the Saved music app and the country, which it doesn't read. | Not while it is `no-store`. | Back after a paste could be free: see below. |
| `/privacy`, `/support` | Yes. Only language, Markdown and the nonce are in the way. | As above. | No. |
| `/settings` | No: it shows the saved choice (cookie), orders music apps by country and picks store links by device. | No: it must show a change at once. | No. |
| `/s/<id>` | No: the song. Also language, country, the cookie (Auto-open), and tags for link previews. | No: links change while a look runs. | No. |
| `POST /api/v1/paste` | No. | No. | Could answer with the Bop page's data and save the next call, but then a script has to draw a Bop page as well as the Worker. |
| `POST /api/v1/suggestion-rows` | No. | It is a POST so that the words stay out of logged addresses. | Only by waiting longer between pauses. |
| The socket | No. | No. | Only opened while a look runs, 35 s at most. |
| The links, on coming back | No. | No. | The new socket's first message holds the same links. The extra request is there for a Safari fault, so dropping it needs a test on an iPhone. |
| `/change?asked=1` | No. | No. | A script could set the cookie. It would lose `HttpOnly`, and Safari deletes script-set cookies after 7 days without a visit ([WebKit](https://webkit.org/tracking-prevention/)), so the question would return. |
| `/change` and its redirect | No. | No. | One call instead of two if a script sends the choice and updates the page itself. Rare, so little to gain. |
| `/robots.txt`, `/sitemap.xml` | **Yes, today.** They depend only on the domain. | Already cached for a day. | No. |
| Addresses that don't exist | A static 404 page is risky: see below. | No. | A firewall rule could block scanners' favourites. [Free has custom rules](https://developers.cloudflare.com/waf/custom-rules/). That they run before the Worker is inferred. |

**Back after a paste.** Chromium refused to restore the landing page, naming `Cache-Control: no-store` together with
the page's own request (measured). Chrome [documents that
rule](https://developer.chrome.com/docs/web-platform/bfcache-ccns). The static copy, without `no-store`, was restored
with no call (measured). The landing page reads no cookie, so sending `private, no-cache` from the Worker should save
the same call without any static page (inferred, not tried).

**A static 404 page.** With boppin's compatibility date, setting `not_found_handling` makes page visits that match no
file skip the Worker
([documented](https://developers.cloudflare.com/workers/static-assets/routing/static-site-generation/)). `/s/<id>`
would then show the 404 page unless every Worker path is listed in `run_worker_first`.

## What a static landing page has to solve

| Today | As a static file |
| --- | --- |
| Language from `Accept-Language` | [`_redirects` can't match a language](https://developers.cloudflare.com/workers/static-assets/redirects/). A [URL rewrite rule](https://developers.cloudflare.com/rules/transform/url-rewrite/) can, from the [accepted languages](https://developers.cloudflare.com/ruleset-engine/rules-language/fields/reference/http.request.accepted_languages/), and [Free has 10 rules](https://developers.cloudflare.com/rules/transform/). |
| Markdown for `Accept: text/markdown` | Cloudflare's own version needs a [paid plan](https://developers.cloudflare.com/fundamentals/reference/markdown-for-agents/). A second rewrite rule could send those requests to a Worker path. |
| `/?r=<id>` and `www.` redirects | A static `/` would answer both itself: `www.boppin.de/favicon.svg` already answers 200 (measured). Two [Single Redirects](https://developers.cloudflare.com/rules/url-forwarding/) would replace them. |
| A fresh nonce per request | Hashes of the scripts in `_headers`, with lines of [2,000 characters at most](https://developers.cloudflare.com/workers/static-assets/headers/). The scripts Cloudflare injects reuse the nonce and would be refused ([documented](https://developers.cloudflare.com/cloudflare-challenges/challenge-types/javascript-detections/)). |
| Source music apps named in the description, from the Worker's secrets | Fixed when the site is built. |
| The refused paste without JavaScript | No change: it answers a POST, so the Worker still builds it. The landing page's markup is then needed in both places. |

**The open risk:** no Cloudflare page read says that rewrite rules run before a Worker's static files. It is inferred,
and needs one test rule on the zone before anything is built on it. Without it, the language would come from a script
or from addresses such as `/de/`.

A gain beside calls: Cloudflare's [Speed
Brain](https://developers.cloudflare.com/speed/optimization/content/speed-brain/) may fetch a page as the reader
presses a link, but only one that doesn't run a Worker.

## Speed: the live site

Landing page, 10 first and 10 second visits in Chromium, with a phone's screen (412 x 823), the CPU slowed 4 times and
DevTools' network throttle at Lighthouse's [slow
4G](https://github.com/GoogleChrome/lighthouse/blob/main/core/config/constants.js) (562.5 ms added to each request,
1.47 Mbps down). Median (lowest-highest), all measured. The local column is the same page from the local Worker under
the same throttle, without what Cloudflare adds.

| | Live, first visit | Live, second visit | Local, first visit |
| --- | --- | --- | --- |
| TTFB | 584 (571-765) | 566 (565-571) | 568 (566-572) |
| FCP | 928 (804-1012) | 808 (756-952) | 786 (784-960) |
| LCP | 928 (804-1136) | 926 (756-972) | 906 (868-960) |
| Page loaded | 2663 (2542-2969) | 2685 (2486-2843) | 899 (869-950) |
| Script time | 472 (381-638) | 482 (364-673) | 39 (28-53) |
| The page itself, KB | 28.2 | 28.2 | 27.3 |
| Everything, KB | 68.2 | 57.1 | 27.8 |

Google calls an LCP of [2.5 s or less](https://web.dev/articles/vitals) good, so the live page is well inside it.
Settings showed at 808-820 and privacy at 796-800 (two visits each).

**Worker against static file, live.** Eight requests each with `curl` on open connections: median TTFB 42 ms for `/`
(20-116) and 47 ms for `/favicon.svg` (14-67). No difference. In the browser visits Cloudflare's own `server-timing`
gave the Worker a median of 3 ms (1-9). These ran from a server in a data centre, not from a phone.

**What Cloudflare adds to every live page** (measured on the landing page):

| Script | KB | Second visit |
| --- | --- | --- |
| A script from `/cdn-cgi/challenge-platform/`, plus its report of 1.2 KB | about 27 | sent again |
| The Web Analytics script | 10.5 | from the browser's cache |
| Speculation rules and the analytics report | about 1 | sent again |

- None is a Worker call: Cloudflare answers
  [`/cdn-cgi/`](https://developers.cloudflare.com/fundamentals/reference/cdn-cgi-endpoint/) itself. They run after the
  page shows, so FCP and LCP barely move, but they take most of the script time.
- In one check, the first one's report set a `cf_clearance` cookie for a year. A cookie named `__cf_ob` and one
  `sessionStorage` entry, `_cfPre_tabId`, also appeared. The privacy page says "no trackers", "boppin sets no other
  cookie and keeps nothing else in your browser", and mentions neither script. Whether it has to is the owner's
  question, not answered here.
- Which settings cause them couldn't be read. Web Analytics is [on by default and can be turned
  off](https://developers.cloudflare.com/web-analytics/get-started/) under Web Analytics > Manage site. The other
  looks like JavaScript Detections, which [Bot Fight
  Mode](https://developers.cloudflare.com/bots/get-started/bot-fight-mode/) turns on without a separate switch
  (inferred from its address).

## Speed: the variants side by side

Measured on local copies, so that only the page differs. 14 first and 14 second visits each, the variants taking
turns. Median (middle half of the runs). Slow 4G here is 150 ms round trip, 1.6 Mbps down and 750 kbps up, fast 4G 60
ms, 9 Mbps and 1.5 Mbps, both applied to the packets themselves, with the CPU slowed 4 times.

**Don't compare these with the live table**: the throttle is another one, and nothing Cloudflare adds is in them. The
Bop page's TTFB is not the live one either: its Durable Object is on the same machine.

### Landing page, slow 4G

| Page | First: FCP | First: LCP | First: usable | Second: FCP | Second: LCP | Second: usable | KB first / second |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Today: built by the Worker, CSS and scripts inside | 830 (801-896) | 916 (885-932) | 871 (845-886) | 822 (799-895) | 908 (893-935) | 868 (850-898) | 27.8 / 27.6 |
| Built by the Worker, inside, minified | 816 (748-858) | 856 (844-882) | 812 (803-832) | 766 (757-862) | 860 (856-881) | 816 (805-838) | 18.7 / 18.4 |
| Built by the Worker, CSS and scripts as hashed files | 878 (876-891) | 878 (876-891) | 1019 (1011-1026) | 722 (660-782) | 742 (721-790) | 715 (691-740) | 28.6 / 3.2 |
| Static page, CSS and scripts inside | 854 (801-910) | 910 (895-927) | 871 (852-874) | 722 (698-731) | 734 (725-743) | 680 (670-712) | 27.9 / 0.6 |
| Static page, inside, minified | 830 (774-854) | 852 (837-868) | 803 (795-815) | 728 (708-746) | 728 (711-746) | 684 (670-697) | 18.7 / 0.6 |
| Static page, CSS and scripts as hashed files | 870 (860-891) | 870 (860-891) | 1006 (991-1024) | 726 (649-759) | 726 (654-767) | 689 (672-706) | 28.5 / 0.6 |

### Bop page, slow 4G

| Page | First: FCP | First: LCP | First: usable | Second: FCP | Second: LCP | Second: usable | KB first / second |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Today: built by the Worker, CSS and scripts inside | 874 (841-880) | 1650 (1632-1684) | 839 (831-858) | 898 (880-915) | 898 (880-915) | 843 (824-860) | 67.8 / 22.6 |
| Built by the Worker, inside, minified | 832 (828-846) | 1604 (1588-1637) | 806 (777-831) | 854 (845-871) | 854 (845-871) | 804 (793-823) | 62.9 / 17.1 |
| Built by the Worker, CSS and scripts as hashed files | 926 (903-947) | 1482 (1472-1502) | 924 (916-947) | 742 (701-763) | 742 (728-763) | 694 (682-731) | 68.5 / 6.2 |
| Static shell, the song fetched by script | 846 (836-880) | 2036 (2029-2046) | 1237 (1220-1248) | 644 (621-644) | 932 (909-961) | 885 (874-924) | 68.7 / 5.3 |

### Landing page, fast 4G

| Page | First: FCP | First: LCP | First: usable | Second: FCP | Second: LCP | Second: usable | KB first / second |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Today: built by the Worker, CSS and scripts inside | 454 (377-480) | 486 (460-518) | 439 (413-470) | 446 (363-460) | 466 (457-487) | 417 (410-440) | 27.8 / 27.6 |
| Built by the Worker, inside, minified | 444 (440-447) | 444 (440-451) | 394 (391-400) | 468 (390-496) | 478 (464-496) | 424 (409-435) | 18.6 / 18.4 |
| Built by the Worker, CSS and scripts as hashed files | 474 (452-489) | 474 (452-489) | 535 (500-551) | 434 (377-466) | 442 (377-475) | 408 (390-425) | 28.6 / 3.2 |
| Static page, CSS and scripts inside | 384 (362-459) | 464 (457-475) | 419 (413-432) | 452 (437-463) | 458 (445-473) | 408 (385-420) | 27.9 / 0.6 |
| Static page, inside, minified | 446 (429-491) | 450 (436-491) | 399 (385-429) | 460 (446-482) | 460 (446-482) | 396 (376-428) | 18.7 / 0.6 |
| Static page, CSS and scripts as hashed files | 462 (438-475) | 462 (438-475) | 516 (486-530) | 438 (359-472) | 464 (448-507) | 430 (405-452) | 28.5 / 0.5 |

### Bop page, fast 4G

| Page | First: FCP | First: LCP | First: usable | Second: FCP | Second: LCP | Second: usable | KB first / second |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Today: built by the Worker, CSS and scripts inside | 460 (453-500) | 678 (665-688) | 438 (406-466) | 460 (431-475) | 468 (442-485) | 427 (396-448) | 68.1 / 22.3 |
| Built by the Worker, inside, minified | 466 (441-493) | 674 (661-738) | 422 (390-465) | 466 (444-484) | 466 (444-484) | 428 (409-447) | 62.9 / 17.0 |
| Built by the Worker, CSS and scripts as hashed files | 510 (500-533) | 688 (678-707) | 529 (505-556) | 476 (434-483) | 476 (446-483) | 416 (399-440) | 68.5 / 6.2 |
| Static shell, the song fetched by script | 444 (424-467) | 970 (942-979) | 658 (641-700) | 356 (352-380) | 582 (565-630) | 561 (528-579) | 68.6 / 5.3 |

What they show:

- **Static or Worker makes no difference on a first visit.** TTFB was the same within 16 ms everywhere.
- **On a second visit, static and hashed files gain the same**, about 165 to 180 ms of LCP on slow 4G. A static page
  is revalidated with 0.3 KB. A Worker page with files resends 3 KB.
- **Minifying** gains 45 to 60 ms of LCP on slow 4G and changes no rule. Measured with the comments still in: on
  today's `main` less is left to gain.
- **Hashed files help the Bop page's first visit**: LCP 1482 against 1650 on slow 4G. Its LCP is the cover, and a
  smaller page lets the browser ask for it sooner (inferred). Its buttons are usable 85 ms later.
- **The static shell** shows its empty frame on a second visit sooner than any other, but its song later than any
  other on both visits.
- On fast 4G differences under about 40 ms are noise.

## Sizes

Bytes as sent, compressed with Zstandard at level 3 (measured on rendered pages; live pages are sent with
[Zstandard](https://developers.cloudflare.com/speed/optimization/content/compression/) too).

| | `3426288`, as measured above | `a07f62a`, today's `main` | Minified |
| --- | --- | --- | --- |
| Landing page | 26,984 | 22,977 | 17,796 |
| Bop page | 21,633 | 19,328 | 16,438 |
| Settings | 12,814 | 11,129 | not measured |
| CSS, the same on all pages but one line | 9,375 | 7,700 | 6,703 |

Without its CSS and scripts the landing page is 2,580 bytes. Comments sent to readers were 15% of it until the commits
since removed most of them. The template strings are still sent unminified.

**CPU.** Building a page took 0.24 ms (landing) and 0.40 ms (Bop page) once warm, in Node on the test server. That is
not Cloudflare's CPU time, but it leaves the 10 ms limit far away. A cold start was not measured on Cloudflare.

## What could not be measured

**Real traffic.** It needs the account, so every number here is per visit. What would answer it:

- **How many calls a day, and CPU time**: dashboard, Workers & Pages > boppin >
  [Metrics](https://developers.cloudflare.com/workers/observability/metrics-and-analytics/). By API,
  [`workersInvocationsAdaptive`](https://developers.cloudflare.com/analytics/graphql-api/tutorials/querying-workers-metrics/)
  filtered by `scriptName`: `sum { requests errors subrequests }` and `quantiles { cpuTimeP50 cpuTimeP99 }`.
- **Which pages they go to, which decides what a static landing page is worth**: Observability > [Query
  Builder](https://developers.cloudflare.com/workers/observability/query-builder/), count grouped by
  `$workers.event.request.path`, over the 7 days kept. The share of `/` is what a static landing page saves, the share
  answered 404 is what a firewall rule could.
- **Speed on readers' own phones**: the [Web Analytics](https://developers.cloudflare.com/web-analytics/get-started/)
  page.

Also not measured: the live Bop page, a real phone, Safari, HTTP/3 on the local copies, the first visit's DNS lookup,
and any rewrite or firewall rule.

## The options

| Option | Gains | Loses or risks |
| --- | --- | --- |
| **A. Leave it** | Nothing to build. | 1 call per landing visit, and the landing page goes down with the daily limit. |
| **B. `robots.txt` and `sitemap.xml` as files** | 1 call per fetch. Less code. | The domain is fixed in the files, and `www.` would serve them too. |
| **C. Let the browser keep the landing page for Back** (`no-cache` for `no-store`) | 1 call per Back after a paste. One header. | Needs a try in Chrome and Safari. |
| **D. Minify the CSS and scripts** | About 5 KB of a landing page, 3 KB of a Bop page. No rule changes. | A build step, or the one that #483 brings. |
| **E. CSS and scripts as hashed files** | 170 ms of LCP on a second slow 4G visit, 28 KB down to 3. 170 ms on a first Bop page. Scripts become plain modules. | No call saved. Landing page usable 150 ms later on a first slow 4G visit. A page kept open over a deploy can [ask for a file that is gone](https://developers.cloudflare.com/workers/versions-and-deployments/version-skew/), so older files have to stay. |
| **F. Landing, privacy and support static** | 1 call per visit and per Back. They stay up past the daily limit. With E's files nothing more in speed. | Two rewrite rules and two redirects that live in the dashboard, not in the repository. Two ways to build a page. Rests on the untested rule order. |
| **G. Static Bop page shell, dropping the no-JavaScript rule** | No call. | LCP 390 ms later on slow 4G, no link previews unless bots still get the Worker's page, Auto-open only after a script ran, a second place that draws a Bop page. |
| **H. Turn off what Cloudflare adds** | About 38 KB on a first visit and about nine tenths of the script time. The privacy page should match the pages again. | No real-reader speed numbers, and less protection from bots. |

## Recommendation

The owner decides these. From the numbers alone:

1. **B and C now**: the two calls that cost nearly nothing to avoid.
2. **H: look at it first of all the speed work.** It is the largest saving in bytes and script time, and the privacy
   page needs a decision either way: turn the scripts off or name them.
3. **E with D, if the scripts become modules anyway** (#483). Speed alone doesn't force it: it helps second visits on
   slow networks and delays the first paste box a little.
4. **Read the traffic before deciding F** (#484). If `/` is a small share of the calls, F buys little for the rules it
   adds. If it is a large share, test one rewrite rule on the zone first.
5. **Not G.** Keep the rule that pages work without JavaScript: dropping it gains nothing in calls and makes the Bop
   page slower.

## How to repeat it

The scripts were throwaway and are not in the repository.

**Calls.** Run the Worker with `wrangler dev`, wrapped so that it logs each request it receives and answers calls to
music apps from recorded responses. Walk through each visit with Playwright's Chromium and count the log lines, not
the browser's requests, so static files stay out. Whether Back was restored, and why not, is in the navigation entry's
`notRestoredReasons`.

**Live pages.** Playwright's Chromium (`channel: "chromium"`), 412 x 823 at 1.75, a new context for each first visit,
the second in the same context. Over the DevTools protocol: `Emulation.setCPUThrottlingRate` 4 and
`Network.emulateNetworkConditions` with 562.5 ms, 1,474.56 kbps down and 675 kbps up. 35 page loads in all: the
landing page, Settings and privacy only. Nothing was pasted, searched or opened.

**Variants.** In a network namespace of its own (`unshare -rn`), so that the limits touch nothing else:

```bash
ip link set lo mtu 1500 gso_max_segs 1 gso_max_size 1500 up
tc qdisc add dev lo root handle 1: prio bands 3 priomap 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2
tc qdisc add dev lo parent 1:1 handle 10: netem delay 75ms rate 750kbit limit 10000
tc qdisc add dev lo parent 1:2 handle 20: netem delay 75ms rate 1600kbit limit 10000
tc filter add dev lo parent 1: protocol ip u32 match ip dport 8443 0xffff flowid 1:1
tc filter add dev lo parent 1: protocol ip u32 match ip sport 8443 0xffff flowid 1:2
```

- Fast 4G is 30 ms, 1500kbit and 9000kbit. Port 8443 is a small Node server with TLS 1.3, HTTP/2 and Zstandard in
  front of `wrangler dev`. It has to send small TLS records (`setMaxSendFragment(1300)`): with Node's 16 KB ones,
  large pages' TTFB came out about 170 ms too high.
- The second visit opens a new connection. The cover is a 45 KB picture from the same server under another name.
- The static copies were the Worker's own answer saved to a file, with hashes in place of the nonce. The hashed files
  had `max-age=31536000, immutable`.
- Machine: a virtual server with 4 Intel Haswell cores, shared with other work. A first set of 12 runs per variant was
  thrown away because other jobs loaded the CPU. For the set above each first visit waited until Linux's CPU pressure
  (`/proc/pressure/cpu`, 10 s average) was under 12%. In both sets the order of the main results was the same on slow
  4G.

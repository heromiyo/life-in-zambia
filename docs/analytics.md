# Counting players without tracking them

Life in Zambia promises players that nothing about them leaves the phone. This page explains the two ways the game's owner can still see roughly how many people play, and exactly what each one sends. The public count of players below is on since 2 January 2027; the two ways after it are off today. Turn them on only at launch, and update the game's privacy wording on the same day.

## 0. The public count of players (on)

The bottom of the end page shows how many phones have played, and since which day. Anyone can read it at https://lifeinzambia.com/api/players.

- **When:** once per phone, when somebody starts a life or goes on with one. Opening the page counts nothing.
- **Sent:** one word, `play`, or `friend` when the player came through a shared link (`play/engine/analytics/players.js`).
- **Kept on the server:** two totals and the day the counting began (`worker/index.js`, one Durable Object in this project). No address, no cookie, no device, no times.
- **Kept on the phone:** `liz.counted.v1`, so the phone is not counted twice. A phone that cannot save is not counted.
- **Never counted:** the workers.dev address, previews, crawlers, and browsers that a program drives.
- **Against pushing it up:** at most 12 new players a minute from one place and 600 in all. For that minute the server remembers a scrambled form of the address in working memory, and writes it nowhere.
- **Trouble:** no number shows, and the game goes on. The number is never estimated.
- Cost: inside Cloudflare's free plan. Files never pass through this code.

## 1. The game's own counts (play/engine/analytics/analytics.js)

### What it counts

Three totals, nothing else:

| Event name | When the game should call it |
| --- | --- |
| `start` | A player starts a life (after the character maker) |
| `story-finish` | A player reaches midnight at the end of the story |
| `share` | A player shares the picture or the 2027 wish card |

The game calls `window.LIZ_COUNT('start')` and so on. Any other name is ignored. Each name is counted at most once per page load; the memory of that is a variable that disappears when the page closes.

### Wiring it (for the game's owner)

1. Add `<script src="engine/analytics/analytics.js"></script>` to `play/index.html`, before the game's own scripts.
2. Call `window.LIZ_COUNT && window.LIZ_COUNT('start')` at the three moments above. The `&&` check keeps the game working if the script is removed.

### Switching it on

Counts stay off until `play/settings/game-settings.json` has this key (it does not today, so nothing is sent):

```json
"analytics": {
  "enabled": true,
  "endpoint": "/api/count"
}
```

| Key | Type | Meaning |
| --- | --- | --- |
| `analytics.enabled` | true or false | Must be exactly `true` to send anything. Anything else (missing, `false`, `"true"`, `1`) means off. |
| `analytics.endpoint` | text | Where counts go. Either a path on the game's own site, starting with a single `/` (recommended: `/api/count`), or a plain `https://` address. An address with a query (`?`), fragment (`#`), user name or password, or an `http://` address, is refused and counts stay off. |

If the settings file cannot be read, or the key is wrong, counts stay off.

Use a path on the game's own site. The Worker's Content Security Policy allows `connect-src 'self'` only, so an address on another site would be blocked by the browser anyway, and a second site would be one more company that sees players' IP addresses.

### Exactly what is sent when it is on

One POST request per event, at most three per page load, to the endpoint. The body is the event name and nothing else, for example:

```
start
```

sent with `navigator.sendBeacon(endpoint, "start")`, which the browser marks `Content-Type: text/plain;charset=UTF-8`. If the browser has no `sendBeacon`, the script uses `fetch` with `credentials: 'omit'`, `referrerPolicy: 'no-referrer'` and `keepalive`.

The script adds no id, no time, no screen size, no language, no page address and no device details to the body. It does not read or write cookies, localStorage, sessionStorage or IndexedDB, and it does not look at the clock. `node tools/test-analytics.js` proves each of these by running the real file in a pretend browser that records any attempt.

What the browser adds by itself, which the script cannot remove:

- The phone's IP address, because every request on the internet has one. The server must not store it (section 3).
- Normal request headers such as the browser's User-Agent and, for `sendBeacon`, the page address in the Referer header unless the page sets a referrer policy. Recommendation: have the Worker send `Referrer-Policy: no-referrer` for game pages (it sends `strict-origin-when-cross-origin` today, which still sends the full page address to the same site), and have the count route ignore every header.
- Cookies for the game's site, if any existed. The game sets none, so there are none to send.

## 2. Cloudflare Web Analytics (page counts)

Cloudflare Web Analytics counts page views and page speed. Cloudflare describes it as "privacy-first" and says it "does not collect or use your visitors' personal data" and does not log query strings ([About](https://developers.cloudflare.com/web-analytics/about/), [FAQ](https://developers.cloudflare.com/web-analytics/faq/), read 1 January 2027). The pages read for this document do not mention cookies either way, so confirm with Cloudflare's current privacy statement before the game says "no cookies" while it is on.

### Turning it on at launch

lifeinzambia.com is served through Cloudflare (see `server/wrangler.toml`), so the automatic setup applies ([Get started](https://developers.cloudflare.com/web-analytics/get-started/)):

1. In the Cloudflare dashboard, open **Web Analytics**.
2. Select **Add a site**, pick `lifeinzambia.com` from the list, and select **Done**.
3. Automatic setup is on by default: Cloudflare adds its small script to each page as it is served. Under **Manage Site** you can instead choose **Enable, excluding visitor data in the EU**, **Enable with JS Snippet installation** (add the script yourself) or **Disable**.
4. Update the Content Security Policy in `server/worker.js` (owned by the server maintainer), or Cloudflare's script will be blocked. Per the [FAQ](https://developers.cloudflare.com/web-analytics/faq/): add `https://static.cloudflareinsights.com` to `script-src`; with automatic setup the beacon reports to the site's own `/cdn-cgi/rum`, which `connect-src 'self'` already covers. If the script is added by hand instead, also add `cloudflareinsights.com` to `connect-src`.
5. `play/teachers.html` carries its own stricter policy in a meta tag (`script-src 'self'`). If teachers' page views should be counted too, add the same host there.
6. If the Worker ever sends `Cache-Control: public, no-transform` for pages, automatic setup stops working (Cloudflare's warning); it does not send that today.

### Wording for players

Both the title screen and the teachers' page say nothing is sent. On the day either count is switched on, change that to something true, for example: "No sign-up, no cookies. We count how many games are started and shared, as plain totals, and keep nothing about you."

## 3. Receiving the counts: a Worker route (described, not built)

`server/` belongs to another maintainer. This is the design for them; nothing here has been built.

### Route

`POST /api/count` on the existing Worker in `server/worker.js`.

1. Accept only `POST`. Anything else: `405`.
2. Read the body as text, at most 32 bytes. Trim it. It must be exactly one of `start`, `story-finish`, `share`. Otherwise answer `204` and do nothing (no error detail, so the route teaches nothing to anyone probing it).
3. Work out today's date in UTC as `YYYY-MM-DD` on the server. The phone sends no time.
4. Add one to that day's counter for that event (below).
5. Answer `204 No Content` with `cache-control: no-store` and no body, and set no cookie.
6. Do not log the request. Do not read `CF-Connecting-IP`, `X-Forwarded-For`, `User-Agent`, `Referer`, `cf.country` or any other header or `request.cf` field. Do not pass the request to Workers AI, analytics engines or any other service.

### Storage (D1, the database the Worker already uses)

```sql
CREATE TABLE IF NOT EXISTS counts (
  day TEXT NOT NULL,      -- 'YYYY-MM-DD', UTC, set by the server
  event TEXT NOT NULL,    -- start | story-finish | share
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, event)
);
```

```sql
INSERT INTO counts (day, event, n) VALUES (?1, ?2, 1)
ON CONFLICT (day, event) DO UPDATE SET n = n + 1;
```

The table holds one row per day per event: at most three rows a day. No IP address, no id, no time of day.

### Abuse without tracking people

Someone could send fake counts. Keep the defence as blunt as the data:

- Cap each day's counter (for example, stop adding after a number the admin sets in the portal's settings table, such as `count_daily_cap`), so a flood cannot grow the table or the bill.
- If rate limiting is needed, Cloudflare's rate limiting rules or the Worker's `ratelimits` binding can count per IP in memory at the edge without the Worker storing it. Do not write IPs to D1 or logs to do this.
- Treat the numbers as rough totals, never as exact figures for sponsors or press.

### Reading the counts

Show them in the admin portal behind Cloudflare Access (the Worker already protects `/admin`): a table of days with the three totals, and a weekly sum. No export of anything finer, because there is nothing finer.

## 4. Tests

```
node tools/test-analytics.js
```

It checks that counts are off with the settings file as it ships, off with no file, off for every wrong `enabled` value and every unsafe endpoint; that when on, only the three allowed names are sent, as the whole body, once each, to the exact endpoint; and that the script reads no cookie, no browser storage, no clock and no browser details.

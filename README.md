# Marathon Pace & Ability Lab

Free, browser-only marathon pace and ability calculators: https://come0100-jpg.github.io/marathon-pace-lab/

**What it does**

1. **Distance & Time → Pace & Ability** — distance presets (5K / 10K / Half / Full) plus custom distance in km or miles; enter a finish time and get pace per km, per mile, average speed (km/h & mph), an estimated **VDOT** (Daniels & Gilbert oxygen-cost model) and a runner **ability grade** (Starting out → Beginner → Recreational → Intermediate → Advanced → Sub-3 → Elite) with an approximate percentile.
2. **Race Predictor** — Riegel (exponent 1.06) blended with the VDOT tables to estimate 5K / 10K / Half / Full times and required paces from one known result.
3. **Training Pace Zones** — the five Daniels zones (E, M, T, I, R) with pace ranges in both km and miles, each with its training purpose.
4. **Race Split Calculator** — cumulative time at every 5 km mark, half-way, and the finish for Half / Full / 10K, with even-split or negative-split (−2% second half) strategies and a copy-to-clipboard table.
5. **Target Time → Required Pace** — presets (Sub-3:00 / 3:30 / 4:00 marathon, sub-1:45 / 2:00 half, 50:00 10K, 25:00 5K) or a custom goal, showing required pace, speed, and 400 m lap time.

**Extras**

- English / 한국어 toggle (default English), dark mode toggle. A URL parameter `?lang=ko` or `?lang=en` (e.g. `?lang=ko#pace`) overrides the stored preference on load and jumps straight to that calculator tab, even when the link carries extra query text after the hash (`?lang=ko#pace&utm_source=naver_blog`).
- One-click **Try 7:00/mi example / 1마일 7분 예시** button in the Pace & Ability card: fills in 1 mile and 7:00 and calculates pace per km, VDOT and runner grade immediately.
- Runner resource card under the Race Split table linking to the Gumroad store for the printable race pace band & 4-week training log (`utm_source=marathon_pace_lab&utm_medium=splits_card&utm_campaign=race_pace_log`).
- Runs 100% client-side; nothing is uploaded or stored beyond the theme/language preference in `localStorage`.
- "Recommended Marathon & Running Gear" section with AliExpress affiliate links (`rel="sponsored nofollow"`, disclosed).
- GA4 (`G-DNGVSZ3SN9`) events: `blog_referral_landing` (once per load when `utm_source` is in the URL), `example_pace_click`, `gumroad_click` (`placement`, `utm_source`) and `affiliate_click` (`item_name`, `affiliate_tracking_id: utility-marathon-gear`; the param is not named `tracking_id` because gtag reserves that name for its own measurement ID `tid` and would overwrite `G-DNGVSZ3SN9`).

**Tech**

Static HTML/CSS/JS, no build step, all libraries local (the only external script is the Google Analytics 4 tag, `G-DNGVSZ3SN9`). Deployed with GitHub Pages from `main`.

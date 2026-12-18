# Marathon Pace & Ability Lab

Free, browser-only marathon pace and ability calculators: https://come0100-jpg.github.io/marathon-pace-lab/

**What it does**

1. **Distance & Time → Pace & Ability** — distance presets (5K / 10K / Half / Full) plus custom distance in km or miles; enter a finish time and get pace per km, per mile, average speed (km/h & mph), an estimated **VDOT** (Daniels & Gilbert oxygen-cost model) and a runner **ability grade** (Starting out → Beginner → Recreational → Intermediate → Advanced → Sub-3 → Elite) with an approximate percentile.
2. **Race Predictor** — Riegel (exponent 1.06) blended with the VDOT tables to estimate 5K / 10K / Half / Full times and required paces from one known result.
3. **Training Pace Zones** — the five Daniels zones (E, M, T, I, R) with pace ranges in both km and miles, each with its training purpose.
4. **Race Split Calculator** — cumulative time at every 5 km mark, half-way, and the finish for Half / Full / 10K, with even-split or negative-split (−2% second half) strategies and a copy-to-clipboard table.
5. **Target Time → Required Pace** — presets (Sub-3:00 / 3:30 / 4:00 marathon, sub-1:45 / 2:00 half, 50:00 10K, 25:00 5K) or a custom goal, showing required pace, speed, and 400 m lap time.

**Extras**

- English / 한국어 toggle (default English), dark mode toggle.
- Runs 100% client-side; nothing is uploaded or stored beyond the theme/language preference in `localStorage`.
- "Recommended Marathon & Running Gear" section with AliExpress affiliate links (`rel="sponsored nofollow"`, disclosed).

**Tech**

Static HTML/CSS/JS, no build step, all libraries local (the only external script is the Google Analytics 4 tag, `G-DNGVSZ3SN9`). Deployed with GitHub Pages from `main`.

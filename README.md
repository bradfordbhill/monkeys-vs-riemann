# Monkeys vs. Riemann

A geometry incremental game for UHS Honors Geometry: solve problems, hire typewriter monkeys, get pages peer reviewed, and publish your way to the Riemann Hypothesis.

## What's here

- `public/index.html` is the game. It works on its own as a solo game, saved on each device.
- `public/host.html` is the teacher screen for class games. Open `/host` on the projector.
- Math in problems, choices, answers and explanations is typeset with [KaTeX](https://katex.org) 0.19.1 (MIT). Generators keep writing plain text (`√24`, `x²`, `(3/4) ÷ (5/6)`, `∂f/∂x`); the `TeX` block in both pages finds the math in each sentence and converts it to LaTeX when it is shown, so the answer checker and `npm test` still read plain text. KaTeX and its fonts are inlined in both pages (no CDN), so the claude.ai artifact and offline copies work. The `TeX` block and KaTeX must stay identical in `index.html` and `host.html`; `test/tex.test.js` checks that and typesets every generated problem.
- `server.js` is a small class server with no dependencies. It serves both pages and runs class games: join codes, up to 36 players each, plus pause, units, lock, remove and end controls.

## Class games

- The teacher opens `/host` on the projector and starts a game. The board shows a join link such as `monkeys-vs-riemann.onrender.com/GXNF`.
- Students open that link (any 4-letter path redirects to the game with the code filled in, in any case), type a name and tap Join. They can also open the site, tap **Join class** and type the code.
- Students can't type a name. The join dialog rolls one from `names.js`: a monkey first name and a mathematician's surname (32 × 40 = 1,280 names), with a 🎲 button to roll again. The server accepts only names from those lists and refuses a name already used in the class, suggesting a free one instead.
- When joining, students pick a monkey (7 kinds, 6 colours). It shows on their tile on the teacher board, on the podium and in the report.
- The **Cards / Graphs** switch at the top of the teacher board swaps the student cards for a graph of the whole class over time, one line per student in their monkey's colour, with a small ▲ on a line wherever that student published a lemma, and a legend sorted best first (click a name or a line to pick one student out; hover for values). Views: **log pages** (log₁₀ of the pages each lab has sifted, the default), **log log pages** (log₁₀ log₁₀ of the pages each lab has sifted, so a googol pages is 2), **Right answers**, **Accuracy** (right out of answered, from 3 answers on) and **Lemmas** (published lemmas; 9 per Millennium Problem). The server keeps one sample per student every 5 seconds (`POST /api/host/hist`, host key only), thinning older samples past 720, so the graph survives a teacher-screen reload but not a server restart. The demo board pretends the class started 12 minutes earlier.
- **End session** ends the game for everyone and shows a top-3 podium, class totals and a class report: each student's finishing place, how far they got, problems solved, accuracy, best streak, strongest topic and the topic that needs work (below 70% with at least 3 tries). The report can be downloaded as a CSV or printed. **Reopen the game** undoes it.
- Rooms live in the server's memory, so a restart or redeploy ends every running game. On Render's free plan the service sleeps after 15 minutes without visits and takes up to a minute to wake. Keep the teacher screen open during class (it polls every second, which keeps the server awake), open `/host` a couple of minutes before students join, and don't push to `main` during a class if Render auto-deploys it.
- `npm run test:class` starts the server, starts a game from the teacher screen and joins four students through the short link in separate browsers, each with their own monkey, then ends the session and checks the podium, report and CSV. It needs Playwright (`npm i -D playwright && npx playwright install chromium`). Set `BASE_URL=https://monkeys-vs-riemann.onrender.com` to run it against the live site instead.

## Pausing

In solo play the ⏸ button in the top bar pauses the game: typing, ferrying, sifting, events, golden bananas, buffs, momentum and the distraction and escape clocks all stop, even if the page is closed while paused. Class games have no solo pause; the teacher's Pause button on the host screen pauses everyone.

## Options

The ⚙ button in the top bar opens Options.

- **Sound**: on/off (the 🔊 button does the same), volume, and the monkeys' typing clatter on its own switch.
- **Animations**: Full or Reduced (no confetti, flying bananas, screen shake or zoom swoops). A device set to reduce motion always gets the reduced effects.
- **Timers**: **No time limits** (no distraction, no runaway monkeys, no momentum clock, no interruption events), a **Pace** for every idle clock (Brisk 1×, Normal 2.5×, Relaxed 5× the original: distracted after 1, 2½ or 5 minutes; momentum for answers within 20, 50 or 100 seconds), and separate switches for distraction, runaway monkeys, the momentum clock and events. Changing a timer restarts the idle clock and calls runaways back to their desks.

Sound and animations are saved per device. Timers change how fast you score, so in solo play they are saved with the game, and in a class game the teacher picks them on `/host` before starting (with the course); students see them in Options, locked. The teacher board shows a pill with any non-default timers.

## Courses (topic packs)

The game has five courses. Each is its own set of units, topics and problem generators:

- **Honors Geometry** (the default): units 1–7, below.
- **Pre-Calculus Readiness**: Chapter 0, packet sections 0.1–0.8, one topic per RDY problem type on Tests A/B (evaluating, integer exponents, polynomial operations, special products, factoring completely, rational expressions, complex fractions, radicals, rationalizing, rational exponents, complex numbers). Answers are simplified exact forms: numbers, fractions and square-root radicals are typed; anything with variables, cube roots or i is multiple choice, where each wrong choice is a classic slip (for factoring, a correct but incomplete factorization).
- **Pre-Algebra**: quick on-sight math for high schoolers, no pen, paper or calculator: fraction arithmetic (including (3/4)/(5/6) and reciprocals), zero in fractions (multiple choice with Undefined), fractions and percents of a number, converting fractions, decimals and percents, multiplying and dividing decimals (0.05 × 0.07), square roots of fractions and decimals (√0.25, √(4/9)) and simplifying radicals (√24, 3√2 · 5√6).
- **Vector Calculus**: concepts and vocabulary, no lengthy calculations, all multiple choice: vocabulary, operators and identities (what ∇f, ∇ · F and ∇ × F produce, ∇ × ∇f = 0), divergence and curl signs, derivative signs (partials, directional derivatives, classifying critical points), integral sign gut-checks (double integrals by symmetry, circulation, flux) and the big theorems (Green, Stokes, divergence). Each positive, negative or zero question is re-derived numerically from its own text by `npm test`.
- **Basic Math Facts**: addition, subtraction, multiplication, division, integers and order of operations, all with whole-number answers. Addition and subtraction go from single digits (★) to two-digit numbers with carrying and borrowing (★★★★); multiplication and division go from facts to 5 (★) to the 12s–19s tables (★★★★).

In solo play, the course is picked on the Mastery tab. **Switching course erases all progress** after a warning, so mastery earned in an easy course can't carry over to a hard one. In a class game the teacher picks the course on the host screen before starting the game, and every student plays it.

A course lives in three places that must agree: `PACKS` in `public/index.html` (with the generators), `public/host.html` and `server.js`. `npm test` checks they match, and runs every generator 6,000 times through an independent evaluator to check that typed answers are right and simplified and that each multiple-choice problem has exactly one right choice.

## Your own questions

Teachers can bring their own question sets: one JSON file with units, topics and questions (format and rules in
[docs/question-import-spec.md](docs/question-import-spec.md), a sample in [docs/sample-set.mvr.json](docs/sample-set.mvr.json)).
Solo: Mastery tab → **Import a course…**. Class games: on the teacher screen pick **Import a course…** in the Course list;
students' games download the set when they join. Question types so far: multiple choice, true/false, typed numbers,
select all that apply, typed words, fill in the blanks, put in order, sort into groups, matching, sliders (which can
drive a drawn graph), number lines (points and rays), hot spots (tap the right place on a picture or graph) and graphing (students
draw points, lines, segments, rays, parabolas, absolute value, square root, sine, exponential and log curves, or shade
an inequality) and typed expressions (equal values, optionally expanded, factored or simplified). Any
question can show a picture or a graph the game draws from numbers. Duels use the built-in courses only.

## Problem bank, units 1–3

Each topic in units 1–3 mixes its original problems with new problem types (about half the time), modelled on the Semester 1 practice final and the 1B, 1C–1D, 2A–2B and 2A–2D unit exams. They are spread across the difficulty tiers.

- **Angles and transformations (1B–1D):**
  - Name the angle pair on a numbered transversal figure (corresponding, alternate interior or exterior, same-side interior, vertical, linear pair).
  - Name an angle pair from a description of where the two angles sit.
  - Find an angle from a given one when the lines are parallel.
  - Images of points under translations by a vector, reflections across y = x, y = −x and the axes, and 90° and 180° rotations.
  - Vertical-angle and same-side-interior algebra, and isosceles vertex/base-angle algebra.
  - Two reflections make a translation (2d) or a rotation (2θ); an angle bisector inside an isosceles triangle.
  - Bisectors of a linear pair (90°) and of a split right angle (45°).
  - Which transformation carries corresponding angles (a translation) or alternate interior angles (a half-turn) onto each other.
  - Fixed points of a reflection, rigid motions, the symmetries of a square, 180° rotational symmetry, and converses of theorems.
- **Congruence (2A–2B):**
  - Corresponding parts from a congruence statement, and equivalent congruence statements for quadrilaterals.
  - Isosceles base angles in algebra (find the vertex angle), and perimeter from ∠P ≅ ∠Q.
  - Angles at a perpendicular bisector.
  - How many triangles fit SSA with a 30° angle (0, 1 or 2).
  - HL, the circumcenter, the angle-bisector construction (SSS), why AAA fails.
  - Choosing the reason for a step in a congruence proof (alternate interior angles, reflexive property, vertical angles, CPCTC, converse of alternate interior angles, definitions of bisect, parallelogram and square).
- **Quadrilaterals (2C–2D):**
  - More always/sometimes/never statements.
  - A rhombus's side from its diagonals (whole numbers, or exact radicals).
  - Rhombus angle algebra.
  - A parallelogram whose angles differ by d°.
  - A parallelogram with algebraic sides in x and y: find y, or decide whether it must be a rhombus.
  - Which diagonal facts force a rhombus or a rectangle; what is not enough for a parallelogram; a kite's line of symmetry.
- **Dilations and similarity (3A–3B):**
  - Map scales and photo enlargements.
  - Images of points under dilations about the origin or another center.
  - Scale factor from OA and AA′, a length from the image and k, and k from an area ratio.
  - The point p/q of the way along a segment, SSS similarity checks, and always/sometimes/never similarity statements.
- **Algebra only:**
  - Proportions: x/a = b/c; (x + p)/a = (x + q)/b and a/(x + p) = b/(x + q), solved by cross-multiplying to a linear equation; a/x = x/b and geometric means (x² = ab, so only a square root, never the quadratic formula).
  - Radicals: simplify √n (√54 = 3√6), products √a · √b, and rationalize k/√m and √a/√b. The checker already rejects an unsimplified radical with "simplify" and a decimal with "give the exact answer".
- **Pythagorean Theorem (3C–3D):** the triangle-inequality range, the area of a tilted square from its coordinates, and the altitude to the hypotenuse.

## Ivory tower floors

The tower has one floor per 90 academics. Each kind of academic is spread across the floors in proportion to how many you have, so the floors add up to exactly your faculty. The Room view shows one floor at a time, with a ▼/▲ floor picker bottom-left. Hover it to see who sits on that floor. The Wing view's caption gives the total floor count. On campus the tower's height still grows by one storey per order of magnitude of academics.

## Interruption events

Small nuisances that drain one stage of the pipeline while you ignore them. Click them in the room, or press the yellow alert button under the escape button (it takes you to the room first, then acts). Only one is on screen at a time, at least 90 seconds apart.

| Event | Unlocks | If ignored | Click it | Automation (from the second problem) |
|---|---|---|---|---|
| The janitor | lemma 2 | Hoovers 0.2% of the slush pile a second for up to 150 s (0.08% a second); sifting ×0.8 from the noise | Shoo him: he hands back a usable sentence (1% of the lemma). One visit in eight he writes on the chalkboard instead: click within 50 s for Eureka! | DO NOT CLEAN signs (skips half his visits), then Promote the janitor (never hoovers; sometimes sparks a Eureka on his own) |
| Broken coffee machine | lemma 3 | Breaks after 4–8 min of sifting: sifting ×0.7, ×0.5 after 5 min | Whack it three times: a fresh pot, sifting ×2 for 15 s | Espresso machine (breaks half as often), Capuchin barista (fixes it in 3 s), Coffee subscription (never breaks, takes 10% of citations) |
| Reviewer 2 | lemma 4 | Once per lemma, at 50–90% of the proof bar, sifted pages pile up on his desk instead of the proof. After 225 s he leaves and rejects 10% of them | Click him, then solve the problem on the board: the pile joins the proof with 10% extra. A wrong answer and he asks again | Suggested reviewers (half the lemmas), An editor on the board (never) |
| Golden pages | lemma 3 | | Every 2–3 min of sifting, a usable sentence is traced back to a named monkey: 2% of the lemma, counted in its personnel file | |
| Photo-ops | lemma 5 | The golden page's monkey poses for the press for 20 s, then wanders the room in sunglasses; typing ×0.85 while the room gawks. Left 5 min, it quits for Hollywood | Re-seat the star: reputation +2% | Press officer (back in 5 s), Publicist (no downtime) |

Class games have no events unless the teacher ticks **Interruption events** on the teacher screen before starting the game.

## The carrier ladder

Ferrying works like typing: a ladder of carriers, one unlocked per lemma, each priced on the same steepening curve.

| Carrier | Unlocks | Base | Price | Own upgrade | Animation |
|---|---|---|---|---|---|
| Capuchin intern | start | 25 pages / 8 s | 15 | (Intern union) | walks the cobbles with a bundle on its head |
| Carrier pigeon coop | lemma 1 | 78 pages / 3 s | 220 | Homing instinct | a dovecote on a post; pigeons fly pages into the tower |
| Paper-airplane folder | lemma 2 | 438 pages / 2 s | 3,300 | Origami club, Tailwind | a monkey folding at a table; planes arc into the tower |
| Hot-air balloon | lemma 3 | 23K pages / 20 s | 31K | Bigger basket | the balloon inflates on its tether as the basket fills, then floats the whole load over (one in the air at a time) |
| Catapult crew | lemma 4 | 75K pages / 12 s | 300K | Counterweight, Flaming bales | the arm winches back, a bale loads, it snaps forward, and the bale lands with a burst of paper |
| Cannonball monkey | lemma 5 | 237K pages / 6 s | 3.7M | Safety net | a helmeted monkey clutching a ream, fired spinning from a circus cannon |
| Pneumatic tube | lemma 6 | 250K pages / 1 s | 45M | Express capsules | a glass tube on stilts with capsules whooshing through |
| Wormhole | lemma 7 | 790K pages / 0.5 s | 550M | Stable wormhole | pages spiral into a portal by the outbox and out of its twin by the IN tray |

Each own upgrade is ×3 for that carrier. The base rates step up like the primate ladder's: pigeons and balloons sit halfway, on a log scale, between the tiers around them. Bigger armfuls, Running shoes, Wheelbarrows, Rope bridge and Zip line help every carrier.

**Mail rocket (the ferry sink).** It appears with the other sinks after the first lemma. Each rocket carries like 100 of your best unlocked carrier and costs what the next 100 of that carrier would, walking 100 places further up its price ladder for each rocket of that kind you already own. A rocket keeps the carrier tier it was bought at. Rockets reset with each new problem, like golden monkeys. The rocket lifts off from its pad, leaves the screen, and its payload parachutes into the tower in a crate.

The old flat ferrying ×5, ×10 and ×25 (Pneumatic tubes, Conveyor belt, Quantum courier) and the Paper-airplane express were retired. Saves that owned them are refunded at today's prices.

In the room, the stations sit on a two-row grid below the capuchin lanes, and the scene grows to fit only once you own them. The ferry flow is split between carriers (and rockets) in proportion to what each can carry, all at the same pages per sheet. Planes, pigeons, capsules and wormhole gulps carry several sheets each once there would otherwise be too many. One balloon, catapult, cannon or rocket on screen fires for all of its kind, and each shot holds every sheet since the last.

## Conservation of paper

In the room view, every flying sheet stands for the same number of pages, U, at every stage. Monkeys throw sheets onto the outbox at the real typing rate ÷ U. Capuchins carry the real ferry rate ÷ U, with bundles sized to fit: when there's less than a sheet per trip, some capuchins come back empty-handed. The tower's inbox hands sheets to academics at the real sifting rate ÷ U. Each sheet an academic receives is either crumpled into their bin or sent, glowing gold, to the manuscript. The gold share is exactly the share of pages holding a usable sentence (coherence ÷ 120), counted out with an accumulator rather than a dice roll. So a gold sheet carries U usable sentences, and the DRAFT stand's count grows as gold arrives. Early on that means a gold sheet every few minutes; by the last lemmas, one every few seconds.

So a starved ferry, a growing outbox or idle academics are all visible. When ferrying outpaces sifting, the tower's IN tray keeps about 4 seconds of sifting (at least 20 pages) and the rest of the slush spills onto the tower floor at the same pages per sheet: up to 220 loose sheets, then six heaps that grow with the square root of the overflow, about 1,650 sheets in all. While there's a backlog, academics pick sheets up off the floor first, so the litter clears as they catch up. While the largest flow is small, one sheet is one page. U grows once that flow passes a budget of 4 sheets/s plus 0.6 per monkey on screen (at most 40), or when a capuchin's bundle would pass 36 sheets.

## Pacing

A headless bot plays the first problem: it solves a problem every ~20 s at 85% accuracy and, every 2 s, buys whatever raises throughput most per second of income. Results are means over 6–8 runs.

| | Before | After |
|---|---|---|
| Time to prove Riemann | 25 ± 2 min | 26 ± 2 min |
| Bottleneck (typing / carrying / sifting) | sifting 79% of the time | 42 / 25 / 33 % |
| Outbox topples | ~400 | 0 |
| Typing vs carrying | 800× | 1× |
| Primate and carrier tiers bought | some | all |

Before, the bot bought only monkeys and academics: typing ran far ahead of carrying and sifting, so the carriers did not matter.

Slower players (35 s per problem, 75% right) take 47 min, and fast players (12 s, 95%) take 22 min.

What changed:

- Problems pay for **pipeline** throughput, the slowest of typing, carrying and sifting (`PIPEK`). A pile of monkeys the carriers can't keep up with no longer pays.
- Staff prices never rise when a lemma is published. They grow 15% per hire, then about 20% from the 10th of a kind, 25% from the 25th, and 20% after the 60th (`RMPE`).
- Each published lemma multiplies all output by `STAGEM` (1.6).
- The tenured professor is paid in **bananas**, so late bananas have something to buy that speeds up sifting. Tenured professors cost ×`SINKG` (3) more each time; the tenured professor starts at `TNK` (600) × the best primate's price.
- The longest lemma is L8, at about 7 minutes.

### Sink pass (economy simulation)

A headless port of the economy with a payback-optimising bot (12 runs per player) showed golden monkeys, mail rockets and tenured professors doing almost all the work from lemma 3 on: they were priced off a tier's base price and re-rated to your newest tier each lemma, so hiring primates or carriers past the first few stopped paying. Golden monkeys and rockets now cost what the next 100 hires of that kind would and keep their tier; `TNK` dropped from 3000 to 600.

| Typical player (20 s, 85%) | Before | After |
|---|---|---|
| Time to prove Riemann | 21 ± 1.5 min | 22 ± 1.4 min |
| Typing done by golden monkeys after lemma 5 | 100% | 7% |
| Carrying done by mail rockets after lemma 5 | 100% | 0% |
| Primates owned at Q.E.D. | ~10 | ~350 |
| Carrier tiers bought | pigeons, planes | up to pneumatic tubes |
| Bottleneck (typing / carrying / sifting) | 25 / 4 / 72 % | 50 / 4 / 46 % |
| Outbox topples | ~85 | ~7 |

Fast (12 s, 95%) and slow (35 s, 75%) players finish in about 12 and 40 minutes, unchanged. Finish time is set by mastery: about 55 right answers unlock lemma 8 at every skill level.

## Era II: Hilbert's program

After the seven Millennium Problems come ten of Hilbert's 23 problems (the 1st, 3rd, 7th, 8th, 10th, 12th, 13th, 16th, 18th and 23rd), each a new paper with its own lemmas.

- **The Insight exponent E** (`S.ex`, starting at 1). Everything the lab makes (bananas, pages, prices, goals) is shown raised to the power E, so the numbers on screen grow like 10^(10^x). Under the hood the economy is unchanged and only the display is lifted, so every comparison and price stays as it was.
- **Only right answers raise E:** each one multiplies E by 1 + `EXG` × w, with `EXG` = 0.0175 and w = 1, 1.25, 1.5 or 2 for ★ to ★★★★. Bananas can't buy exponent.
- **Each lemma needs a little more E.** Hilbert problem h needs E = 1.83^h (`EXR`), reached in eight even steps on a log scale, one per lemma. This takes the place of the seminar gate. The Proof tab shows an Insight bar.
- **No banking ahead:** once E passes the current problem's target, further gains count a tenth. About 23 right answers a problem at ★★★, 17 at ★★★★, so Era II takes a typical student about 1½ hours.
- **Review due:** a topic with no right answer for two proved problems shows ⏰ review due in the Mastery tab. Mixed practice serves it first, and a right answer on it counts double toward E. Mastery levels never drop.
- **Mixed practice earns full credit;** a single-topic focus earns half. This rewards spaced, interleaved practice, which beats blocked practice on delayed tests in classroom trials ([Rohrer & Hartwig, 2023](https://www.unh.edu/teaching-learning-resource-hub/sites/default/files/media/2023-06/itow-spaced-and-interleaved-mathematics-practice-rohrer-hartwig.pdf)).

## Era III: large numbers

After the ten Hilbert problems come famous large numbers, then an endless tower.

- **The exponent becomes a tower:** E = 10↑↑H, where H (`S.tH`) is the tower's height. It starts where Era II's E left off (about 1.5, since 10↑↑1.53 ≈ 420), so the numbers on screen carry straight on. They now read as stacked exponents (ee9.18e603) and then as towers (10↑↑5.54).
- **Right answers raise H** by `TWG` × w (0.03 × 1, 1.25, 1.5 or 2 for ★ to ★★★★), with the same review-due doubling, mixed-practice credit and no-banking cut as Era II. Bananas can't buy height.
- **Chapters:** Skewes's number needs H = 3.53, enough for the numbers on screen to pass 10^10^10^34 (about 45 right answers at ★★★). Toward Graham's number and Toward TREE(3) each need one more layer (about 22 answers), and then the tower goes on forever, one layer a problem ("The tower, layer N").
- Skewes's number was the first bound on where the prime-counting function overtakes li(x), and its first proof assumed the Riemann Hypothesis, so the game ends up back where it started.

## Big numbers

The late game will pass 1.8 × 10³⁰⁸, the largest number a JavaScript double can hold. The game inlines [break_eternity.js](https://github.com/Patashu/break_eternity.js) (MIT, 48 KB) as `Decimal` for those values. The economy itself stays in ordinary numbers; only scales, lifetime totals and the display need `Decimal`.

`fmt()` takes a number or a `Decimal` and picks the notation by size:

| Size | Looks like |
|---|---|
| below 10³⁰⁸ | the usual suffixes (12.4Qa), or scientific with the number-format option |
| up to 10^(10⁶) | mantissa and exponent: 3.16e4,521 |
| up to about 10↑↑5 | stacked exponents: e1.20e45 is 10^(1.2 × 10⁴⁵), ee1.00e12 is 10^10^10¹² |
| beyond | a power tower of tens: 10↑↑7.38 |

`saveD()` and `loadD()` store a `Decimal` in a save as a string and read it back, falling back to a default for anything unreadable. `npm run test:fmt` checks every notation without a browser.

## Words typed

The top bar counts the real words your monkeys have typed by accident, across every problem: about 4 per page of gibberish (`WPP`). Next to it, the latest find flashes by. Once in a while it's a rare one in pink, like BANANA! or SONNET!

## Cozy corner

The workshop is a place to hang out, not just a factory. None of this changes the economy.

- **Pet a monkey:** click one at its desk. It hops, hearts float up, and the stats panel counts your pets.
- **The workshop cat:** naps on the rug. Click it for a purr.
- **Furniture:** drag it anywhere. Rugs lie under the desks; everything else is drawn in depth order with them. Click a piece for a little reaction; the radio toggles its music notes.

| Unlocks at | Furniture |
|---|---|
| Start | Rug, workshop cat, potted fern, banana bowl |
| Lemma 2 | Floor lamp (it glows at night) |
| Lemma 3 | Beanbag |
| Lemma 4 | Radio |
| Lemma 5 | Fishbowl |
| Lemma 6 | Welcome mat |
| Lemma 7 | Ball of yarn |

Everything is unlocked from your second problem on. Positions are saved as fractions of the floor, so they stay put as the workshop grows, and they carry over to new problems.

## The decorator

A Fields Medal comes with prize money. The **🎨 Decorate** button on the problem board spends it on looks:

| Category | Choices (cost in medals) |
|---|---|
| Boards | Chalkboard (free), Whiteboard 2, Blueprint 2, Notebook paper 3, Parchment 3, Night sky 4, Retro terminal 4, Cherry blossom 4, Nightwave 5 |
| Ink | Board default (free), Pastel 1, Ocean 1, Sunset 2, Neon 2, Gold leaf 3, Rainbow 4 |
| Fonts | Rubik (free), Typewriter 1, Pixel 1, Handwritten 2 |
| Cheers | Confetti (free), Chalk dust 1, Hearts 2, Banana shower 2, Flying symbols 3, Fireworks 3 |
| Stickers | None (free), Banana, Monkey, Gold star, Wise owl, Pi (1 each), Medal, Workshop cat (2 each) |
| Gorillas | Bare head (free), Cowboy hat 2, Outlaw hat 2, Ten-gallon hat 3: every gorilla bodyguard wears it, in the room and on the campus |

Prize money is one 🏅 per medal earned, plus 6 more for each problem proved after the first (`PRIZE`). Medals alone grow with a cube root: about 10 from the first problem, then only 1–2 a problem, so the full catalogue (71 medals) would have taken some 350 problems. With the bonus it takes about 9.

- **Preview first:** the decorator opens beside the board on wide screens and as a bottom sheet on phones (the room view folds away while it's open), so the board stays in sight. Click anything to try it on the live board. Cheers burst right there. Buy it, or close the decorator to put things back as they were.
- **Spending never lowers the medals' bonus:** that counts every medal you've earned (`S.medals`). Spending only uses up the prize money (`S.mSpent`).
- **Purely cosmetic,** and it carries over to every problem.
- **How it works:** boards, ink and fonts are CSS variables and data attributes on `#p-solve`, and stickers sit in a corner of the figure. Ink has a darker variant for light boards.

## Personnel files

Every monkey and academic has a file: open **📁 Personnel files** at the top of the Monkeys or Academics shop.

- **Names:**
  - Primates draw from about 200 cute names (Mr. Bubbles, Fuzzy, Silly Goober, Bart, Tater Tot, Baron von Bananas…), with numerals when a name comes round again ("Fuzzy II").
  - Academics get whimsical full names with a title by rank: Dr. Lise Quibble, Prof. Bernhard Quillfeather. Formal verifiers get serial numbers (VERI-482).
  - A name comes from the employee number, so it lasts for life.
- **Monkey files:** employee no., hire date, lines and pages typed, real words typed, personal typing speed, escape attempts, times petted, favourite key, best word so far, and a note from HR.
- **Academic files:** hire date, pages sifted and binned, usable sentences found, citations earned, sifting speed, cups of coffee, favourite theorem, and a note.
- **The list:** search, filter by kind, and sort by output, newest, longest serving, escape attempts or most petted. The top earner is employee (or scholar) of the month.
- **Former staff:**
  - A hall of fame of the biggest careers, kept across problems.
  - Exit interviews for monkeys who walked out the door.
- **Petting:** petting a monkey in the workshop shows its name, and its file counts the pet.

How the numbers are kept honest:

- **Fair shares:** two shared counters split the real work. `S.stU` grows by pages typed ÷ Σ(count × speed). A primate with speed `r` hired at `U0` has typed `r·(S.stU − U0)` pages, times a personal speed factor (65–135%). `S.stV` does the same for sifting.
- **Who leaves:**
  - Escape attempts go to the monkey at the desk that made the run, and a monkey who walks out is that one.
  - When head counts drop for any other reason, such as a new problem, the newest hires leave first.
- **Caps:** files are capped at 1,000 per kind. The rest are "in the pool" until there's room.

## The slush pile (flavour)

The academics don't peer-review the monkeys' pages. They sift them. Almost every page is gibberish: it gets crumpled and lobbed into the recycling bin beside each desk. Once in a while a page holds a usable sentence. That page glows gold and flies to the DRAFT manuscript stand, whose stack grows as finds pile up.

How often that happens follows the prose's coherence, which rises with each lemma. The Proof tab counts the usable sentences found so far, and the chalkboard writes the lemma out line by line as the Sifted bar fills.

None of this changes the numbers: pages sifted is exactly what pages reviewed used to be. The research upgrades are renamed: Highlighters, grep, Second readers and Pre-sorted slush.

## The math behind the game

The economy follows the formulas that make idle games like Cookie Clicker work:

| What | Formula |
|---|---|
| Price of the next hire | P(n) = P₀ · K · r · 1.15^min(n,25) · 1.2^max(0,n−25): +15% each for the first 25 of a kind, +20% each after that (primates, academics, capuchins) |
| Hiring prices | the nth of a kind costs P0·K·s(n): ×1.15 each up to the 10th, ×1.204 to the 25th, ×1.257 to the 60th, then ×1.2 (the old ×10 lemma ramp, built into the count so a price only rises when you hire). Later problems: ×10 base, ×1.15 then ×1.2 after the 25th |
| Upgrade ramp | research and other one-off upgrades: r = 10^(lemmas published ÷ 6), capped at 10 (and 10 on every problem after the first) |
| Buying k at once | P₀ · K · 1.15ⁿ · (1.15ᵏ − 1) / 0.15 |
| "Max" button | n_max = ⌊log₁.₁₅(0.15 · C / P₀ + 1)⌋ |
| Production | sum over hires, then multiply: R = M · Σ nᵢ · rᵢ |
| Ferrying | F = capuchins × pages per armful ÷ round-trip time × the same publishing, award, medal, momentum and focus multipliers |
| Momentum (geometric) | output × bᵐ, m = stacks from right answers given within 50 s (b = 1.10, up to 1.15 with Study), capped at 10 and raised by Study |
| Focus | after 150 s with no right answer (300 s with Coffee for the monkeys), output slides to 20% over 2½ minutes and momentum drains 1 stack per 10 s |
| Problem reward | difficulty (1/3/8/20) × (4K + 3 s of output) × streak × Study |
| Auto-buy choice | the affordable hire (above your reserve) with the smallest payback time T = P / ΔR |
| Fields Medals (prestige) | L = ⌊∛(W / 10¹²)⌋, each +25%. Every problem after the first pays at least `MEDF` (5), plus up to 3 for accuracy above 70% and 2 for a best streak of 10 or 25 on that problem |
| Problem scale | K = 10^(15 · problem), capped at 10²⁴⁰ |

- **Solving always wins:** bananas only come from problems, momentum multiplies everything, and idle labs get distracted. The **Study** shop (paid in bananas, never auto-bought) has upgrades that only make solving stronger, plus a repeatable Practice set worth ×1.5 per level. Class pauses, lockstep waiting and open dialogs don't count as idle. After 2 minutes alone (plus 0–15 s, different for each monkey) monkeys run for the exit: click one to send it back (it freezes, flashes white and shakes with a thwack, fighting-game style) (it tries again 30–45 s later), solve a problem to call them all back, and any that get out quit for good. A **gorilla bodyguard** (bought with bananas) smacks runaways back to their desks; it misses 50% × 0.82^feedings of the time, so feeding it helps less each time and never reaches zero.
- **Skip:** the ⏭ Skip button next to Decorate gives up on the current problem. It counts exactly like a wrong answer (streak lost, momentum halved, reputation hit, a correction next, and it counts as wrong in the class report), but the feedback says "Skipped" and the newspaper runs its own headlines (`SKIPH`), like "MONKEYS DECLARE PROBLEM 'LEFT AS AN EXERCISE FOR THE READER'". In a lockstep round it submits a wrong answer.
- **Mailbox:** reviewed pages, stamped with a green tick, fly from the academics' desks into a blue mailbox in the corner of the ivory tower; its red flag goes up while reviewing is happening.
- **Throughput in the HUD:** the ferry and review chips show pages actually carried and reviewed per second. When a stage is starved (empty outbox or inbox), the chip adds its spare capacity, e.g. "review 3.9/s · can do 744". Citations are earned only on pages reviewed out of the inbox (0.1 per page, times reputation and research), plus the publishing bonus and the golden Citation storm, which is now based on the actual review rate.
- **Logistics:** monkeys type into an outbox in their workshop; the academics work in a separate ivory tower. Capuchin interns (you start with one, 25 pages an armful) carry pages along a path to the tower's inbox, and only delivered pages get reviewed. Click the paper stack to pick up an armful yourself (100 pages to start) and move over the purple IN tray to drop it; Enter on the workshop does a whole trip. The Logistics shop sells more capuchins, bigger armfuls, running shoes, a tote bag, paperweights, and one-time upgrades (wheelbarrows, rope bridge, intern union, paper-airplane express, mail sorting, zip line, pneumatic tubes, conveyor belt, quantum courier). Each lemma you publish brings 5 · 1.8^(lemma − 1) free interns. An outbox that reaches 2 × the lemma's page goal (×3 per paperweight) topples and loses a tenth. The administrator can hire capuchins when ferrying falls behind typing; the other logistics upgrades are always bought by hand. A golden banana can start a capuchin stampede (ferrying ×10).
- **Escape timing:** each monkey's run starts at its own time, in seconds without a right answer: 2.5 × (105 + a log-normal delay (mode 15 s, σ = 0.9) truncated at 300). Nobody leaves before 4:22, the bulk go around 5:00 (median ≈ 5:45), and stragglers trickle out to 12:30. The coffee-grace study pushes it all 2½ minutes later. Runaways take 60 s to reach the exit and 75 s more to cross the campus.
- **Time scale:** every idle clock (focus, momentum, escapes, the golden banana's 32 s on screen and the interruption events' time limits) is the original ×2.5 (`TS`).
- **Escape alarms:** on the campus every building with runaways inside gets a pulsing red ring and a bouncing red arrow with its count (arrows on neighbouring buildings are laid out so they never stack or hide under the HUD, with a dashed leader line back to their building), and the view's edges pulse red; from any other view the Campus zoom button flashes red with the number of runaways you can't see from there.
- **Text streams:** the bottom ticker types faster as you hire and with typewriter and break-room upgrades: chars/s = (3 + 2.5·log₁₀(primates) + log₁₀(typing)) × (1 + 0.25·typewriter) × (1 + 0.1·break room), jittering from 40 and frantic past 70. Behind every view, one more line of monkey prose scrolls by for each 100 primates (up to 90), each at its own speed and direction, all faster with typewriter and break-room upgrades; lines are spaced by the golden ratio, so new ones land between the old, and deeper lines are smaller and dimmer.
- **Runaways across campus:** once there's a campus, every building has its own runaways. A monkey that gets out of its building runs across the quad toward the main gate (flailing, with a pulsing red ring and a flashing "!"); click it on the campus to send it back, or it quits at the gate and you lose that seat's crew. Buildings with runaways inside get an alarm light and a red count. The escape button counts them all and takes you to the worst building ("Library: 3 escaping. Go there"), or says how many are heading for the gate.
- **Gorillas, one per building:** a gorilla guards one building (gorilla 1 the main workshop, gorilla 2 the next, and so on). It chases that building's runaways, inside (1.1 s) and across the campus to the gate (2.4 s), the most urgent first; buildings without a gorilla are unguarded. Buy them one at a time (1,500 · K · r × 1.6^owned, up to one per building), or sign up for **Gorilla Bodyguard Services**: a gorilla in every building, including ones you add later, for 20% of every banana you earn (problem rewards and lucky bunches). Cancel any time; your own gorillas wait in the break room while you subscribe. Feeding makes every gorilla miss less.
- **Capuchin armfuls** show what is really being carried: the bundle is as full as actual ferrying ÷ capacity, so idle capuchins with an empty outbox walk with a sheet or two, not a full stack.
- **Sinks:** very expensive hires that appear after the first lemma.
  - *Golden monkey* (bananas, priced like the next 100 hires of your best primate, 100 places further up the ladder for each golden monkey of that kind): types like 100 of your best monkey at the time you buy it, and keeps that rating after you publish. It sits at its own golden desk (no seat needed), and is never distracted and never runs away. Golden monkeys leave with everything else when you start a new problem.
  - *Tenured professor* (bananas, `TNK` (600) × your best primate's base price, ×3 for each one): sifts like 100 of your best academic, is never bored, dozes in a leather armchair, and never leaves: tenure stays through every new problem. It is the banana valve for sifting, so it still re-rates to your newest academic tier.
- **Opening story** on first launch (reopen it from the Proof tab).
- **Millennium Problems:** after the Riemann Hypothesis come P vs NP, Navier–Stokes, Yang–Mills, Hodge, Birch and Swinnerton-Dyer, the Poincaré conjecture (again), then open problems. Starting a new problem resets the lab and pays out Fields Medals.
- **Seminar gate:** after the Riemann Hypothesis, mastery has usually maxed out, so each lemma also needs `SEM` (3) right answers since the last lemma. The Proof tab shows it as a yellow Seminar bar. Each later problem costs at least 24 right answers, about 5 minutes for a fast solver and 10 for a typical one.
- **Department administrator (late game):** a research upgrade that unlocks once the Riemann Hypothesis is proved. Whenever your balance is above the reserve you set (a share of your bananas and citations to keep), it buys the best-value hire it can afford: monkeys, academics, and capuchins while ferrying is behind typing. Per-row toggles; it stays through every new problem. Saves that bought it earlier get the 3,000 citations back.
- **Sparklines:** at the bottom of the side menu, three live pixel sparklines of the last 2 minutes: bananas (yellow, log scale), a tug-of-war between the workshop outbox (parchment, growing up) and the ivory tower inbox (purple, hanging down) with a dotted topple line, so you can see whether the capuchins or the academics are the bottleneck, and reviewed pages toward the next lemma (blue). Publishing a lemma spends its reviewed pages, so the blue line drops back to zero.
- **Workshop seats:** the workshop holds 20 primates. Expanding it (paid in citations, 25 · K · r × 5^level) doubles the seats each time, so hiring stops at 20 · 2^level until you expand. The seated monkeys' colors follow the mix of primates you actually own (largest-remainder split over the visible desks, lightly scattered), so new hires don't repaint the room.
- **Buy all:** every shop tab has a Buy all button that buys each row you can afford, once, from the bottom of the tab up, at the current ×1/×10/×100/Max setting.
- **Reset game…** (in the Proof tab) asks "Reset everything?" first, then erases all progress on that device, including medals and the story, and starts over.
- **Campus:** at 60 hires the view zooms out from the workshop to a campus. Each 25% more hires adds a building. Landmarks come first, then dorms, offices and labs. The next building is a construction site that rises with every hire.
- **Zoom levels:** a button bar (Room, Wing, Campus, World) appears once there is more than one level to see; clicking a room, building or the planet zooms in, and Enter on a zoomed-out view goes back inside.
  - *Seating:* monkeys are spread over the desks in a Poisson-disc order (Mitchell's best candidate, seeded per building and per wing room): the first k desks of the order are always evenly spread, so a few monkeys scatter through the whole room instead of filling it from the back, and nobody moves when you hire more. Golden monkeys take the first desks of the order.
  - *Room:* the floor is sized for every seat you've paid for (up to 320 desks), so each workshop expansion makes the room visibly bigger and the camera pulls back; unfilled seats are empty desks with covered typewriters.
  - *Wing:* past 320 seats, primates are spread evenly over 1 room per 320 seats. The wing shows every room (up to 100) as a little diorama: rows of tiny monkeys at desks in your species mix (empty desks where seats are free), an outbox each, and capuchins running paper along paths to the plus-shaped ivory tower, which gains a floor per order of magnitude of academics (its lit windows are coloured by your academic mix). The room you're inside is labelled "Room k of R".
  - *Campus:* the math building is now that plus-shaped ivory tower, and paper streams to it from every other building.
  - *Buildings are workshops:* click any campus building (hovering names it) to zoom into it. Each kind has its own room: library (bookshelves, green carpet, reading lamps), lecture hall (giant chalkboard, tiered floor, lectern), clock tower (a working clock, turning gears, stone), observatory (starry walls, moon window, telescope), stadium (cheering bleachers, a scoreboard showing pages per second, a pitch), greenhouse (glass walls, plants, potted desks), banana storage (server racks, banana crates), dorm (posters, string lights, pizza), office block (whiteboard, SYNERGY poster, water cooler) and lab (bubbling beakers, hazard sign). The math building opens the original workshop beside the ivory tower. The Room button is named after the building you're in, and the paper still runs to the tower from every room.
  - *World:* at 16 buildings, your monkeys are seen from orbit as lights spreading over a turning planet (denser as you grow), with your campus flagged and paper airplanes in orbit.
  - *Paper weather:* sheets litter the workshop floor and drift through the air in every view, more the faster you type.

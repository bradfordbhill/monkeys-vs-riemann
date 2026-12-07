# Monkeys vs. Riemann

A geometry incremental game for UHS Honors Geometry: solve problems, hire typewriter monkeys, get pages peer reviewed, and publish your way to the Riemann Hypothesis.

## What's here

- `public/index.html` is the game. It works on its own as a solo game, saved on each device.
- `public/host.html` is the teacher screen for class games. Open `/host` on the projector.
- `server.js` is a small class server with no dependencies. It serves both pages and runs class games: join codes, up to 36 players each, plus pause, units, lock, remove and end controls.

## The math behind the game

The economy follows the formulas that make idle games like Cookie Clicker work:

| What | Formula |
|---|---|
| Price of the next hire | P(n) = P₀ · K · r · 1.15^min(n,25) · 1.2^max(0,n−25): +15% each for the first 25 of a kind, +20% each after that (primates, academics, capuchins) |
| Price ramp | r = 10^(lemmas published ÷ 6), capped at 10 (and 10 on every problem after the first); applies to every price in the game, so lemma 1 is unchanged and costs climb as you go |
| Buying k at once | P₀ · K · 1.15ⁿ · (1.15ᵏ − 1) / 0.15 |
| "Max" button | n_max = ⌊log₁.₁₅(0.15 · C / P₀ + 1)⌋ |
| Production | sum over hires, then multiply: R = M · Σ nᵢ · rᵢ |
| Ferrying | F = capuchins × pages per armful ÷ round-trip time × the same publishing, award, medal, momentum and focus multipliers |
| Momentum (geometric) | output × bᵐ, m = stacks from right answers given within 20 s (b = 1.10, up to 1.15 with Study), capped at 10 and raised by Study |
| Focus | after 60 s with no right answer, output slides to 20% over a minute and momentum drains 1 stack per 4 s |
| Problem reward | difficulty (1/3/8/20) × (4K + 3 s of output) × streak × Study |
| Auto-buy choice | the affordable hire (above your reserve) with the smallest payback time T = P / ΔR |
| Fields Medals (prestige) | L = ⌊∛(W / 10¹²)⌋, each +25% |
| Problem scale | K = 10^(15 · problem), capped at 10²⁴⁰ |

- **Solving always wins:** bananas only come from problems, momentum multiplies everything, and idle labs get distracted. The **Study** shop (paid in bananas, never auto-bought) has upgrades that only make solving stronger, plus a repeatable Practice set worth ×1.5 per level. Class pauses, lockstep waiting and open dialogs don't count as idle. After 2 minutes alone (plus 0–15 s, different for each monkey) monkeys run for the exit: click one to send it back (it freezes, flashes white and shakes with a thwack, fighting-game style) (it tries again 30–45 s later), solve a problem to call them all back, and any that get out quit for good. A **gorilla bodyguard** (bought with bananas) smacks runaways back to their desks; it misses 50% × 0.82^feedings of the time, so feeding it helps less each time and never reaches zero.
- **Mailbox:** reviewed pages, stamped with a green tick, fly from the academics' desks into a blue mailbox in the corner of the ivory tower; its red flag goes up while reviewing is happening.
- **Throughput in the HUD:** the ferry and review chips show pages actually carried and reviewed per second. When a stage is starved (empty outbox or inbox), the chip adds its spare capacity, e.g. "review 3.9/s · can do 744". Citations are earned only on pages reviewed out of the inbox (0.1 per page, times reputation and research), plus the publishing bonus and the golden Citation storm, which is now based on the actual review rate.
- **Logistics:** monkeys type into an outbox in their workshop; the academics work in a separate ivory tower. Capuchin interns (you start with one, 25 pages an armful) carry pages along a path to the tower's inbox, and only delivered pages get reviewed. Click the paper stack to pick up an armful yourself (100 pages to start) and move over the purple IN tray to drop it; Enter on the workshop does a whole trip. The Logistics shop sells more capuchins, bigger armfuls, running shoes, a tote bag, paperweights, and one-time upgrades (wheelbarrows, rope bridge, intern union, paper-airplane express, mail sorting, zip line, pneumatic tubes, conveyor belt, quantum courier). Each lemma you publish brings 5 · 1.8^(lemma − 1) free interns. An outbox that reaches 2 × the lemma's page goal (×3 per paperweight) topples and loses a tenth. The administrator can hire capuchins when ferrying falls behind typing; the other logistics upgrades are always bought by hand. A golden banana can start a capuchin stampede (ferrying ×10).
- **Runaways across campus:** once there's a campus, every building has its own runaways. A monkey that gets out of its building runs across the quad toward the main gate (flailing, with a pulsing red ring and a flashing "!"); click it on the campus to send it back, or it quits at the gate and you lose that seat's crew. Buildings with runaways inside get an alarm light and a red count. The escape button counts them all and takes you to the worst building ("Library: 3 escaping. Go there"), or says how many are heading for the gate.
- **Gorilla team:** hire up to 12 gorillas (each 4× the last); each one chases its own runaway, the most urgent first: those nearest the gate, then those nearest a door. A gorilla takes 1.1 s to reach a runaway in its own building, 2.4 s anywhere else. Feeding the team makes them all miss less.
- **Capuchin armfuls** show what is really being carried: the bundle is as full as actual ferrying ÷ capacity, so idle capuchins with an empty outbox walk with a sheet or two, not a full stack.
- **Sinks:** two very expensive hires, each 2× the price of the last, appear after the first lemma.
  - *Golden monkey* (bananas, 150× the price of your best monkey): types like 100 of your best monkey, sits at its own golden desk (no seat needed), and is never distracted and never runs away. Golden monkeys leave with everything else when you start a new problem.
  - *Tenured professor* (citations, 150× the price of your best academic): reviews like 100 of your best academic, is never bored, dozes in a leather armchair, and never leaves: tenure stays through every new problem.
- **Opening story** on first launch (reopen it from the Proof tab).
- **Millennium Problems:** after the Riemann Hypothesis come P vs NP, Navier–Stokes, Yang–Mills, Hodge, Birch and Swinnerton-Dyer, the Poincaré conjecture (again), then open problems. Starting a new problem resets the lab and pays out Fields Medals.
- **Department administrator (late game):** a research upgrade that unlocks once the Riemann Hypothesis is proved. Whenever your balance is above the reserve you set (a share of your bananas and citations to keep), it buys the best-value hire it can afford: monkeys, academics, and capuchins while ferrying is behind typing. Per-row toggles; it stays through every new problem. Saves that bought it earlier get the 3,000 citations back.
- **Sparklines:** at the bottom of the side menu, three live pixel sparklines of the last 2 minutes: bananas (yellow, log scale), a tug-of-war between the workshop outbox (parchment, growing up) and the ivory tower inbox (purple, hanging down) with a dotted topple line, so you can see whether the capuchins or the academics are the bottleneck, and reviewed pages toward the next lemma (blue). Publishing a lemma spends its reviewed pages, so the blue line drops back to zero.
- **Workshop seats:** the workshop holds 20 primates. Expanding it (paid in citations, 25 · K · r × 5^level) doubles the seats each time, so hiring stops at 20 · 2^level until you expand. The seated monkeys' colors follow the mix of primates you actually own (largest-remainder split over the visible desks, lightly scattered), so new hires don't repaint the room.
- **Buy all:** every shop tab has a Buy all button that buys each row you can afford, once, from the bottom of the tab up, at the current ×1/×10/×100/Max setting.
- **Reset game…** (in the Proof tab) asks "Reset everything?" first, then erases all progress on that device, including medals and the story, and starts over.
- **Campus:** at 60 hires the view zooms out from the workshop to a campus. Each 25% more hires adds a building. Landmarks come first, then dorms, offices and labs. The next building is a construction site that rises with every hire.
- **Zoom levels:** a button bar (Room, Wing, Campus, World) appears once there is more than one level to see; clicking a room, building or the planet zooms in, and Enter on a zoomed-out view goes back inside.
  - *Room:* the floor is sized for every seat you've paid for (up to 320 desks), so each workshop expansion makes the room visibly bigger and the camera pulls back; unfilled seats are empty desks with covered typewriters.
  - *Wing:* past 320 seats, primates are spread evenly over 1 room per 320 seats. The wing shows every room (up to 100) as a little diorama: rows of tiny monkeys at desks in your species mix (empty desks where seats are free), an outbox each, and capuchins running paper along paths to the plus-shaped ivory tower, which gains a floor per order of magnitude of academics (its lit windows are coloured by your academic mix). The room you're inside is labelled "Room k of R".
  - *Campus:* the math building is now that plus-shaped ivory tower, and paper streams to it from every other building.
  - *Buildings are workshops:* click any campus building (hovering names it) to zoom into it. Each kind has its own room: library (bookshelves, green carpet, reading lamps), lecture hall (giant chalkboard, tiered floor, lectern), clock tower (a working clock, turning gears, stone), observatory (starry walls, moon window, telescope), stadium (cheering bleachers, a scoreboard showing pages per second, a pitch), greenhouse (glass walls, plants, potted desks), banana storage (server racks, banana crates), dorm (posters, string lights, pizza), office block (whiteboard, SYNERGY poster, water cooler) and lab (bubbling beakers, hazard sign). The math building opens the original workshop beside the ivory tower. The Room button is named after the building you're in, and the paper still runs to the tower from every room.
  - *World:* at 16 buildings, your monkeys are seen from orbit as lights spreading over a turning planet (denser as you grow), with your campus flagged and paper airplanes in orbit.
  - *Paper weather:* sheets litter the workshop floor and drift through the air in every view, more the faster you type.

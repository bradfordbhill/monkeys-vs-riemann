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
| Price of the next hire | P(n) = P₀ · K · 1.15ⁿ |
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

- **Solving always wins:** bananas only come from problems, momentum multiplies everything, and idle labs get distracted. The **Study** shop (paid in bananas, never auto-bought) has upgrades that only make solving stronger, plus a repeatable Practice set worth ×1.5 per level. Class pauses, lockstep waiting and open dialogs don't count as idle. After 2 minutes alone (plus 0–15 s, different for each monkey) monkeys run for the exit: click one to send it back (it tries again 30–45 s later), solve a problem to call them all back, and any that get out quit for good. A **gorilla bodyguard** (bought with bananas) smacks runaways back to their desks; it misses 50% × 0.82^feedings of the time, so feeding it helps less each time and never reaches zero.
- **Logistics:** monkeys type into an outbox in their workshop; the academics work in a separate ivory tower. Capuchin interns (you start with one, 25 pages an armful) carry pages along a path to the tower's inbox, and only delivered pages get reviewed. Click the paper stack to pick up an armful yourself (100 pages to start) and move over the purple IN tray to drop it; Enter on the workshop does a whole trip. The Logistics shop sells more capuchins, bigger armfuls, running shoes, a tote bag, paperweights, and one-time upgrades (wheelbarrows, rope bridge, intern union, paper-airplane express, mail sorting, zip line, pneumatic tubes, conveyor belt, quantum courier). Each lemma you publish brings 5 · 1.8^(lemma − 1) free interns. An outbox that reaches 2 × the lemma's page goal (×3 per paperweight) topples and loses a tenth. The administrator can hire capuchins when ferrying falls behind typing; the other logistics upgrades are always bought by hand. A golden banana can start a capuchin stampede (ferrying ×10).
- **Opening story** on first launch (reopen it from the Proof tab).
- **Millennium Problems:** after the Riemann Hypothesis come P vs NP, Navier–Stokes, Yang–Mills, Hodge, Birch and Swinnerton-Dyer, the Poincaré conjecture (again), then open problems. Starting a new problem resets the lab and pays out Fields Medals.
- **Department administrator (late game):** a research upgrade that unlocks once the Riemann Hypothesis is proved. Whenever your balance is above the reserve you set (a share of your bananas and citations to keep), it buys the best-value hire it can afford: monkeys, academics, and capuchins while ferrying is behind typing. Per-row toggles; it stays through every new problem. Saves that bought it earlier get the 3,000 citations back.
- **Sparklines:** at the bottom of the side menu, three live pixel sparklines of the last 2 minutes: bananas (yellow, log scale), a tug-of-war between the workshop outbox (parchment, growing up) and the ivory tower inbox (purple, hanging down) with a dotted topple line, so you can see whether the capuchins or the academics are the bottleneck, and reviewed pages toward the next lemma (blue). Publishing a lemma spends its reviewed pages, so the blue line drops back to zero.
- **Workshop seats:** the workshop holds 20 primates. Expanding it (paid in citations, 25K × 5^level) doubles the seats each time, so hiring stops at 20 · 2^level until you expand. The seated monkeys' colors follow the mix of primates you actually own (largest-remainder split over the visible desks, lightly scattered), so new hires don't repaint the room.
- **Buy all:** every shop tab has a Buy all button that buys each row you can afford, once, from the bottom of the tab up, at the current ×1/×10/×100/Max setting.
- **Reset game…** (in the Proof tab) asks "Reset everything?" first, then erases all progress on that device, including medals and the story, and starts over.
- **Campus:** at 60 hires the view zooms out from the workshop to a campus. Each 25% more hires adds a building. Landmarks come first, then dorms, offices and labs. The next building is a construction site that rises with every hire.
- **Big numbers:** names run up to 10³⁰³ (Dc, UDc … DTg = 10⁹⁹ …). A sanity pass keeps every value finite.
- **Laptop layout:** a side menu (Monkeys, Academics, Logistics, Research, Study, Mastery, Proof) next to a full-height shop, with the workshop and problem on the right and the keypad beside the question. Phones keep the tab layout.
- **Seamless typing:** clicking buttons hands the keyboard back to the problem, keys typed during the "correct!" pause carry into the next problem, and typing a digit after a wrong answer moves straight on.
- **Things to do:** a white number in a red box on any tab or menu item that has something you can buy or publish right now.
- The **Check** button shows how many bananas a right answer pays.

## How a class game works

1. The teacher opens `https://YOUR-SITE/host` and clicks **Start a class game**. A four-letter code appears.
2. Students open `https://YOUR-SITE` on a phone or Chromebook, tap **Join class**, and type the code and their name. A link like `https://YOUR-SITE/?c=ABCD` skips typing the code.
3. Each student gets a tile on the projector. Their monkeys' text streams faster as they hire more monkeys, and makes more sense as they publish lemmas and master topics: from `qjx;v` to "every nontrivial zero lies in the strip…". Tiles flash green on correct answers, shake on wrong ones and glow gold on publishing.
4. Teacher controls:
   - **Lockstep:** the whole class works the same problem at the same time, Kahoot-style. Check any mix of topics (each problem picks one of them at random), a difficulty and a time limit (or none), then send it.
     - Every device builds the identical problem, and the projector shows it big with a countdown and how many have answered.
     - Answers lock in. Students don't see right or wrong until the reveal.
     - Tiles show ✓ and an answer time, then turn green or red at the reveal.
     - The reveal happens automatically when time runs out or everyone has answered. You can also reveal early.
     - The reveal shows the answer, the explanation, the percent correct, the fastest three, and every answer students gave, with counts. Common wrong answers show up at a glance, or the vote for each choice on multiple choice.
     - Then **Next problem**, **Change settings**, or **Back to free play**.
   - **Pause** blacks out every student screen with "Eyes up front".
   - **Topics** picks exactly which topics are in play, from a checklist grouped by unit. Whole-unit checkboxes and one-click buttons cover All, Semester 1 (Units 1–3) and Semester 2 (Units 4–7). Your pick becomes every student's mixed practice and locks their unit toggles. **Let students choose** hands control back.
   - **Lock** stops new joins.
   - **Accuracy** shows class accuracy by topic, weakest first, and flags anything below 70%.
   - Tap a tile to see one student's topic breakdown or remove them.
   - **End** shows a podium and class totals.
5. Class games start each student fresh. Their solo game stays saved separately on the device.

Try it without students: `/host?demo` fills the board with 36 simulated students.

## Putting it online (about 15 minutes, free)

You need two free accounts: **GitHub** (to hold the files) and **Render** (to run the server).

### 1. Put the files on GitHub
1. Sign up at github.com, then click **+** (top right) and choose **New repository**. Name it `monkeys-vs-riemann` and click **Create repository**.
2. On the new repo page, click **uploading an existing file**. Drag in `server.js`, `package.json`, `README.md` and the whole `public` folder. Click **Commit changes**.

### 2. Run it on Render
1. Sign up at render.com with your GitHub account.
2. Click **New +**, choose **Web Service**, and pick your `monkeys-vs-riemann` repository.
3. Settings:
   - Runtime: **Node**
   - Build command: `npm install` (Render requires one; there is nothing to install, so it finishes instantly)
   - Start command: `node server.js`
   - Instance type: **Free**
4. Click **Create Web Service**. After a minute or two you'll get an address like `https://monkeys-vs-riemann.onrender.com`. That's YOUR-SITE.

### 3. Before class
- Free Render servers go to sleep after 15 minutes without visitors, and the first visit takes about a minute to wake them. Open `/host` five minutes before class.
- Games live only in the server's memory. If the server restarts (redeploy, or sleep after class), the game code stops working. Students keep their progress on their devices, but a new game means a fresh start.
- To update the game later, upload the changed files to GitHub. Render redeploys on its own.

### Other options
- **Your own laptop:** install Node 18+, then run `node server.js` in this folder. Students visit `http://YOUR-LAPTOP-IP:8080`. Many school networks block this, so test it first.
- Railway, Fly.io and Glitch all run `node server.js` the same way.

## Privacy
The server stores only the name each student types, plus game stats (problems solved and missed by topic, progress, streaks). It keeps nothing on disk and forgets everything when it restarts. There are no accounts, cookies or analytics. Ask students to use a first name or nickname.

## Limits
- Up to 36 players per game.
- Student stats come from their own browser, so a determined student could fake their score. It's a classroom game, not a test.

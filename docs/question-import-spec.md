# Importing your own questions: specification

Status: **approved by Bren** (2026-12-09), defaults in section 11 accepted. Steps 2 (solo import), 3 (class games), 4 (`order`, `group`, `match`) 5 (`slider`, `numline`, `hotspot`, drawn graph figures), 6 (`graph`) and 7 (`expr`) of the build order are in: every question type in section 4 can be imported. Drag and drop is not built: the three arranging types work by tapping (and ▲ ▼ for order), which also covers keyboards. Duels stay on the built-in courses for now: the server turns them off in a game that uses an imported set. This document defines a file format that lets a
teacher bring their own question set into Monkeys vs. Riemann, solo or in a class game, and the new question types
that format can carry. It does not include any actual questions: the samples below only show the format.

## 1. Goals and non-goals

Goals

- A teacher can write a question set in one file, load it in the game, and play it like any built-in course:
  units, topics, mastery levels, stars (tiers), corrections, headlines, class games, lockstep problems and reports.
- The format carries new question types besides typed numbers and multiple choice: multi-select, true/false,
  numeric with tolerance, short text, fill-in-the-blank, ordering, sorting into groups, matching, sliders,
  hot spots, number lines, graphing functions and typed expressions.
- Importing is safe. A file can never run code in a student's browser, on the teacher's screen or on the server.
- The built-in courses keep working exactly as they do now.

Non-goals (for now)

- No question content is written as part of this work.
- No online question library, sharing between teachers, or accounts. A set is a file the teacher owns.
- No partial credit. An answer is right or wrong, because the whole economy (bananas, streaks, corrections,
  reputation) is built on that.
- No server-side grading. Like today, the student's game checks the answer and reports right or wrong.

## 2. How it fits the game today

A course (topic pack) is an entry in `PACKS`: a name, units, default units and topics. Each topic is
`{id, u, c, n, f, pk}`, where `f(tier)` builds a problem `{q, f, ch, a, ex, u, round, exact, as}`. Mastery (`S.xp`,
`S.tr`) is keyed by topic id. A course lives in three places (index.html, host.html, server.js) and
`test/packs.test.js` checks they agree. Missed answers fire a headline from `HEAD[topicId]`. Switching course in solo
play erases all progress; in class games the teacher picks the course.

An imported set becomes a course whose topics draw from a question bank instead of a generator. Everything
downstream of `f(tier)` stays the same: mastery, rewards, corrections, headlines and class sync.

What changes:

| Area | Change |
| --- | --- |
| index.html | New `QSET` block: validator, safe text renderer, expression evaluator, a renderer and a checker per question type. Import screen in the course box. Bank-backed topics. Answer UI for each new type. |
| host.html | The same `QSET` block (identical, checked by tests). Set picker on the setup screen, a preview, rendering of lockstep problems and their reveal. |
| server.js | New upload endpoint with its own size limit, the set kept in the room, a student download endpoint, and validation with the same `QSET` code (read from index.html at startup, not a third copy). |
| tests | Validator, checker and evaluator unit tests; malicious-file tests; an e2e class game with an imported set. |

## 3. The file

One JSON file, UTF-8, extension `.json` (suggested name `something.mvr.json`). JSON was chosen because it is the only
format that holds every question type without inventing a new syntax, every editor can check it, and the game can
read it without any parser of our own. A spreadsheet path for simple question types is in section 11.

### 3.1 Top level

```json
{
  "format": "monkeys-qset",
  "version": 1,
  "id": "hill-alg2-unit3",
  "title": "Algebra 2, Unit 3 review",
  "author": "Mr. Hill",
  "math": "dollars",
  "units": [
    { "id": 1, "name": "Linear functions", "label": "3A" }
  ],
  "topics": [
    { "id": "slope", "unit": 1, "name": "Slope", "code": "3.2", "perk": "Lines no longer slope uphill on Mondays." }
  ],
  "defaultUnits": [1],
  "headlines": {
    "*": ["MONKEY LAB FAILS TEACHER'S OWN QUIZ; TEACHER UNSURPRISED"],
    "slope": ["LAB CALLS VERTICAL LINE 'VERY STEEP, BASICALLY ZERO'"]
  },
  "questions": [ ]
}
```

| Field | Required | Rules |
| --- | --- | --- |
| `format` | yes | Exactly `"monkeys-qset"`. |
| `version` | yes | `1`. A newer major version is refused with "This set needs a newer copy of the game". |
| `id` | yes | 3–40 chars, `a-z0-9-`. The author's name for the set. Re-importing a set with the same `id` is an update, not a new course (section 6.2). |
| `title` | yes | 1–60 chars, plain text. Shown as the course name. |
| `author` | no | Up to 60 chars, plain text. Shown in the import preview only. |
| `math` | no | How math is marked in text: `"dollars"` (default) or `"auto"` (section 5.2). |
| `units` | yes | 1–12 units. `id` is an integer 1–99, unique. `name` up to 80 chars, `label` (chip text) up to 12. |
| `topics` | yes | 1–60 topics. `id` is 1–24 chars `a-z0-9-`, unique in the set. `unit` must name a unit. `name` up to 40, `code` up to 12 (like "7A–7E"), `perk` up to 80 (the mastery line; a generic one is used if missing). |
| `defaultUnits` | no | Units switched on for a new game. Default: all. |
| `headlines` | no | Missed-question headlines: `"*"` for the whole set and/or a list per topic id. Each up to 90 chars, plain text, shown in capitals. See 6.4. |
| `questions` | yes | 1–2000 questions. |

Unknown fields are ignored with a warning, so a set written for a later minor version still loads.

### 3.2 Fields every question has

```json
{ "id": "q17", "kind": "mc", "topic": "slope", "tier": 2,
  "prompt": "What is the slope of $y = 3x - 4$?",
  "figure": null, "explain": "The coefficient of $x$ is the slope." }
```

| Field | Required | Rules |
| --- | --- | --- |
| `kind` | yes | One of the types in section 4. |
| `topic` | yes | A topic id from `topics`. This is the mastery tag. |
| `prompt` | yes | 1–600 chars of safe text (section 5). |
| `tier` | no | Difficulty 1–4, the game's stars. Default 2. |
| `id` | no | Up to 24 chars `a-z0-9-_`, unique. Used for spacing repeats and in the teacher's report. Generated from the position if missing. |
| `figure` | no | A picture: an image or a drawn graph (section 5.3). |
| `explain` | no | Up to 600 chars of safe text, shown after a wrong answer (the game's `ex`). |
| `unit` | no | A unit label shown after the answer box, up to 12 chars ("cm", "°"). Numeric, slider and number line only. |

## 4. Question types

Every type lists its fields, what the student does, how it is checked, and what a wrong answer shows. All checks are
all-or-nothing. Where the game already gives a "close, try again" nudge (unsimplified radicals, unreduced
fractions, rounding), that keeps working and does not count as a wrong answer.

Input rule for every type: it must work by tapping on a phone, by mouse on a laptop, and with the keyboard on a
laptop. Drag and drop is offered as a shortcut, never as the only way, because dragging is unreliable on small
phones and impossible for some students.

### 4.1 `mc`: multiple choice (exists today)

```json
{ "kind": "mc", "choices": ["$3$", "$-4$", "$\\frac13$", "$4$"], "answer": 0, "shuffle": true }
```

2–6 choices of safe text, `answer` is the index of the right one. Choices are shuffled unless `"shuffle": false`
(for "All of the above"). Number keys 1–6 pick, as now.

### 4.2 `tf`: true or false

```json
{ "kind": "tf", "answer": false }
```

Shown as two buttons, True and False (keys 1 and 2). Stored internally as `mc`.

### 4.3 `multi`: select all that apply

```json
{ "kind": "multi", "choices": ["...", "...", "...", "..."], "answer": [0, 2] }
```

2–8 choices, `answer` is one or more indexes. Tapping toggles a choice, then Check. Right only if exactly the right
set is picked. The prompt automatically gets "(select all that apply)" unless it already says so. A wrong answer
marks the ones that should have been picked and the ones that should not.

### 4.4 `num`: typed number (exists today, now with options)

```json
{ "kind": "num", "answer": "3√2/2", "tol": 0, "form": "exact" }
```

- `answer`: a number, or a string in the forms the keypad can type: `12`, `-3/4`, `5√2`, `3√2/2`, `0.25`.
- `tol`: absolute tolerance (default 0, exact up to rounding error). Or `tolPct` for a percent.
- `form`: `"any"` (default, any equal value), `"exact"` (a decimal approximation of an irrational answer gets the
  "give the exact answer" nudge; unsimplified radicals and unreduced fractions get the simplify nudge),
  `"tenth"`, `"hundredth"` or `"whole"` (rounding, with the existing rounding nudge).
- `accept`: optional extra right answers (for example both `0.5` and `1/2` when `form` is `"exact"`).

Uses the existing keypad and checker unchanged.

### 4.5 `text`: short answer

```json
{ "kind": "text", "accept": ["hypotenuse"], "case": false, "near": true }
```

A one-line text box with the device's normal keyboard (not the number keypad), up to 40 characters. Right if the
answer matches any entry of `accept` (1–10 entries) after trimming, collapsing spaces and ignoring case (unless
`"case": true`). With `"near": true` (default), one wrong letter in a word of 6 or more letters gets a "check your
spelling" nudge instead of a wrong answer. Regular expressions are deliberately not supported: they are hard to
write correctly and a bad one can freeze the page.

### 4.6 `blanks`: fill in the blanks

```json
{ "kind": "blanks",
  "prompt": "A triangle with sides 3, 4 and 5 is a {{1}} triangle, and its longest side is the {{2}}.",
  "blanks": {
    "1": { "choices": ["right", "acute", "obtuse"], "answer": 0 },
    "2": { "accept": ["hypotenuse"] }
  } }
```

`{{n}}` markers in the prompt (1–6 of them). Each blank is either a drop-down (`choices` + `answer`; the choices
are plain words, since a drop-down can't show typeset math), a typed box (`accept`, same rules as `text`), or a
number (`answer` plus the other fields of 4.4). Right only if every blank is right. A wrong
answer shows each blank green or red with the right answer.

### 4.7 `order`: put in order (sorting)

```json
{ "kind": "order", "items": ["$\\sqrt{2}$", "$1.5$", "$\\frac{\\pi}{2}$", "$\\frac{7}{4}$"],
  "labels": ["smallest", "largest"] }
```

2–8 items, written in the right order; the game shuffles them (never showing them already in order). The student
taps an item, then taps the slot where it goes, or drags it, or uses arrow keys. `labels` names the two ends
(default "first" and "last"). Right only if the whole order is right. A wrong answer shows the right order beside
theirs with each misplaced item marked.

### 4.8 `group`: sort into groups (categorize)

```json
{ "kind": "group",
  "groups": ["Rational", "Irrational"],
  "items": [ { "text": "$\\sqrt{9}$", "group": 0 }, { "text": "$\\pi$", "group": 1 } ] }
```

2–4 groups, 2–12 items. Tap an item, then tap a group (or drag). Right when every item is in its group.

### 4.9 `match`: matching

```json
{ "kind": "match",
  "pairs": [ ["$\\sin 30^\\circ$", "$\\frac12$"], ["$\\cos 0^\\circ$", "$1$"], ["$\\tan 45^\\circ$", "$1$"] ],
  "extra": ["$0$"] }
```

2–8 pairs, plus up to 4 extra right-hand items that match nothing. Both columns are shuffled. The student taps a
left item and then a right item to join them (a line and a matching colour show the pair; tapping again undoes it),
or drags between them. Right-hand items that are identical text are interchangeable, so two pairs may share an
answer. Right only if every left item is joined correctly.

### 4.10 `slider`: pick a value on a slider

```json
{ "kind": "slider", "min": -3, "max": 3, "step": 0.5, "answer": 2, "tol": 0.25,
  "show": true, "bind": "a",
  "figure": { "graph": { "window": { "x": [-3, 3], "y": [-4, 4] }, "fns": ["a*x^2"] }, "alt": "y = a x squared" } }
```

A large slider (44 px tall) with the value shown beside it (or hidden with `"show": false` for estimation
questions). It starts in the middle (snapped to a step) and must be moved before Check, so leaving it alone is never
an answer. Arrow keys move one `step` (it is a native range input). Right if within `tol` of `answer` (default: half
a step). `bind` (one letter, not `x` or `e`) links the slider to a drawn graph figure: the letter can appear in the
graph's `fns`, and the graph redraws as the slider moves. A graph that uses a letter nobody binds is refused. A wrong
answer shows the right value.

### 4.11 `numline`: plot on a number line

```json
{ "kind": "numline", "min": -5, "max": 5, "ticks": 1, "snap": 0.5,
  "answer": [{ "at": -2.5 }], "tol": 0 }
```

Tap the line to drop a mark; tap a mark to remove it. `answer` is 1–4 points (`{"at": -2.5}`, closed unless
`"open": true`) and rays (`{"from": 2, "dir": "right", "open": true}`) for inequalities. Above the line are tool
buttons: closed point and open point always, plus the four rays (closed or open, left or right) when the answer has
a ray. Below it, a number box and Place button put a mark at a typed value, so a keyboard works too. Marks snap to
`snap` (default: the tick spacing). At most 40 ticks and 400 snap steps. Right if the marks match the answer exactly,
in any order, each value within `tol` (default 0). A wrong answer draws the right answer on its own number line.

### 4.12 `hotspot`: tap the right place on a picture

```json
{ "kind": "hotspot",
  "figure": { "image": "data:image/png;base64,...", "w": 800, "h": 500, "alt": "Triangle ABC with altitude" },
  "regions": [
    { "shape": "circle", "x": 410, "y": 120, "r": 30, "right": true },
    { "shape": "poly", "pts": [[100,400],[300,400],[200,250]] },
    { "shape": "rect", "x": 600, "y": 40, "w": 80, "h": 60 }
  ],
  "pick": 1 }
```

The figure can be an image or a drawn graph (5.3), and is required. Regions are in the figure's own coordinates
(pixels of `w` x `h` for an image, x and y for a graph; a graph circle's `r` is in x units), so they stay right at
any screen size. Up to 12 regions; a poly has 3–30 points. `pick` is how many places the student must tap (default 1). The student taps to place
a marker (tap a marker to remove it), then Check. Right if every marker is inside a different region marked
`right: true` and the number of markers equals `pick`. Regions without `right` are allowed so a wrong answer can say
which part they tapped. The regions are never drawn before the answer; after a wrong answer the right regions are
outlined. A keyboard user can Tab through the regions instead of tapping, so the question is still answerable
without a pointer (the order is shuffled so Tab order gives nothing away).

### 4.13 `graph`: graph a function or plot points

```json
{ "kind": "graph",
  "window": { "x": [-10, 10], "y": [-10, 10], "grid": 1 },
  "tool": "line",
  "answer": { "fn": "2x + 1" },
  "show": [ { "fn": "x^2", "dash": true } ] }
```

A coordinate grid the student draws on. They tap the grid to place handles, which snap to `snap` (default: the grid
spacing) and stay inside the window. A placed handle can be dragged, or tapped and then tapped somewhere else. From
the keyboard, the grid takes focus: arrow keys move a cursor one snap step and Enter places (or picks up) a handle.
The student's shape is drawn live as a full line or curve. `tool` decides what they place:

| tool | Student places | Answer given as | Right when |
| --- | --- | --- | --- |
| `point` | 1 point | `{"points": [[1,2]]}` | same point |
| `points` | 1–6 points (tap one to remove it) | `{"points": [[1,2], ...]}` (1–6) | same set of points, any order |
| `line` | 2 points | `{"fn": "2x + 1"}`, `{"points": [[0,1],[1,3]]}`, or `{"x": 3}` for a vertical line | the same line |
| `segment` | 2 endpoints | `{"points": [[a,b],[c,d]]}` | same endpoints, either order |
| `ray` | the endpoint, then a point it passes through | `{"points": [[a,b],[c,d]]}` | same endpoint and direction |
| `parabola` | vertex, then one more point | `{"fn": "(x-1)^2 - 3"}` | same curve |
| `abs` | vertex (corner), then one more point | `{"fn": "-2abs(x+3) + 4"}` | same curve |
| `sqrt` | starting point, then one more point (left of the start flips it) | `{"fn": "sqrt(x-2) + 1"}` | same curve |
| `sin` | a midline crossing, then the next high or low point | `{"fn": "3sin(x)"}` | same curve |
| `exp` | a point on the horizontal asymptote, then 2 points on the curve | `{"fn": "2^x - 3"}` | same curve |
| `log` | a point on the vertical asymptote, then 2 points on the curve | `{"fn": "log(x+1)/log(2)"}` | same curve |
| `region` | 2 points on the boundary, then Shade above/below (left/right for a vertical line) and Solid/Dashed | `{"ineq": "y < 2x + 1"}`, `"y >= -x"`, `"x > 3"` | same line, same side, dashed for `<` `>`, solid for `≤` `≥` |

"Same curve" means the student's curve and the answer agree at 17 points spread across the window (both defined or
both undefined, and within `tol`, default 0, plus rounding). That makes any correct choice of handles count: for a
sine, any midline crossing works. Points in an answer must be inside the window and on the snap grid, or the
question is refused (it could never be answered). A `fn` answer must show somewhere in the window. A region's
boundary must be a straight line. `exp` and `log` take three handles because two points alone don't fix the
asymptote. `show` draws up to 4 given functions for context (dashed unless `"dash": false`). `"deg": true` reads trig
in degrees. A graph question draws its own grid, so it takes no `figure`.

After Check, a wrong answer draws the right graph in green under the student's. On the class board, the empty grid
shows during the question and the right graph at the reveal.

Checking uses the safe expression evaluator (5.4) on the answer `fn`; nothing the student does is evaluated as code.
Each tool's family is fixed, so a student can only draw curves of that shape.

### 4.14 `expr`: type an expression

```json
{ "kind": "expr", "answer": "(x+3)(x-2)", "vars": ["x"], "form": "factored" }
```

The student types an expression in a text box, with a row of keys for the parts phone keyboards make hard: each
variable, `^`, `x²`, parentheses, `√` and `/`, plus delete. A typeset preview under the box shows how the game reads
what they typed. Capitals, spaces, `×`, `·`, `−`, `²` and `³` are all accepted; implicit products (`2x`, `3(x+1)`,
`(x+1)(x-1)`) work.

Right if it equals `answer` at 16 fixed test points (plus the points in `at`, up to 8, like `[{"x": 1.5}]`); points
where either side is undefined are skipped, and at least 3 must be usable. `vars` is 1–3 single letters (not `e`),
default `["x"]`. `"deg": true` reads trig in degrees. `form` adds a shape requirement checked on what the student
typed, and a right value in the wrong form gets a nudge (not a wrong answer), like an unsimplified radical:

| form | Means | Nudge |
| --- | --- | --- |
| `any` (default) | any equal expression | |
| `expanded` | no sum with a variable is multiplied, raised to a power, negated, or added in parentheses | "multiply out the parentheses" |
| `factored` | a product (or a power of a sum) at the top, after any minus sign | "write it factored, as a product" |
| `simplified` | no two terms alike (`3x + 2x`, `1 + 1`), and no variable twice in one term (`x·x²`) | "combine like terms" |

The file's own `answer` must be in its `form`, or the question is refused. On the class board the answer is
typeset at the reveal, and the spread of typed answers shows like typed words.

### 4.15 Types considered and left out

- Free drawing (sketch anything): can't be checked automatically.
- Long written answers: the game needs an instant right or wrong.
- Proof builders (two-column proofs): a good later idea, and mostly expressible now as `order` (put the steps in
  order) plus `blanks` (the reasons) or `match` (statements to reasons).

## 5. Safe content

### 5.1 Text

All text in a set (titles, prompts, choices, items, headlines, explanations) is **plain text**. The renderer
escapes every `< > & " '` before anything else, so HTML tags show as typed characters and never become elements.
After escaping, a small set of marks is allowed:

- `**bold**` and `*italic*`
- a line break: `\n` in the JSON string (prompts and explanations only)
- math, section 5.2

There are no links, no HTML, no styles and no event attributes, so there is nothing to inject into. Control
characters and bidirectional-override characters are removed at import.

Names (the set title, author, unit and topic names, codes, perks, headlines and drop-down choices in blanks) are
plain words with no math: `<` and `>` are removed, `&` becomes "and" and `"` becomes `'`, because the game puts
them in buttons and attributes.

### 5.2 Math (KaTeX)

With `"math": "dollars"` (default), `$...$` is inline math and `$$...$$` is display math, written in LaTeX.
`\$` is a literal dollar sign. With `"math": "auto"`, text is written the way the built-in courses write it
(`√24`, `x²`, `3/4`) and the game's existing `TeX` block converts it at display time; `$...$` still works too.

KaTeX is already inlined in both pages (PR 18). Imported math is rendered with `trust: false` (no `\href`,
`\url`, `\includegraphics`, `\htmlClass` and similar), `strict: "ignore"`, `maxSize: 10`, `maxExpand: 200` and a
length limit of 300 characters per formula, so a formula can't link out, add classes or hang the page. A formula
that fails to parse is shown as plain text and listed as a warning in the import report, so the teacher sees it
before class. The `TeX` block gains a `TeX.rich(text, mode)` entry point for this; the existing `TeX.html` that the
built-in generators use is unchanged.

### 5.3 Figures

A figure is one of:

- **Image**: `{"image": "data:image/png;base64,...", "w": 800, "h": 500, "alt": "..."}`. PNG, JPEG, WebP, GIF or
  SVG, given as a `data:` URL inside the file, at most 300 KB each and 3 MB for the whole set. Shown with an `<img>`
  element, never inserted as markup, so an SVG's scripts and links can't run. Web links (`https://...`) are refused:
  the claude.ai artifact can't load them anyway, and they would let a set track who opens it. `alt` is required.
- **Drawn graph**: `{"graph": {...}, "alt": "..."}`, drawn by the game in its own SVG from numbers and safe text
  only. This covers most coordinate-plane figures without any image. In `graph`:
  - `window` (required): `{"x": [min, max], "y": [min, max], "grid": 1}`; at most 60 grid lines across. Axes are
    drawn where 0 is in view, with numbers on them (about 12 at most per axis).
  - `fns`: up to 6 functions of `x`, each `"x^2-1"` or `{"fn": "x^2-1", "dash": true}`, read by the expression
    evaluator (5.4), never `eval`.
  - `points`: up to 20 `[x, y]` or `[x, y, "label"]` (label up to 12 characters).
  - `segs`: up to 20 segments `[x1, y1, x2, y2]`. `polys`: up to 6 shaded polygons, each 3–20 `[x, y]` points.
  - `labels`: up to 20 `[x, y, "text"]` (up to 30 characters).
  `bind` on a slider question names one numeric parameter (`"a"`) that the slider value feeds into the drawing (for
  example `"fn": "a*x"`). On a hot spot question the figure is drawn in the answer area, big, rather than above it.

Images make a file big. The import report shows each image's size, and the class server keeps the limit (section 7).

### 5.4 The expression evaluator

Graph answers, drawn figures and `expr` answers use a small parser written for this (no `eval`, no `Function`,
no `with`). It accepts numbers, the variables a question declares, `+ - * / ^`, parentheses, implicit
multiplication (`2x`, `3(x+1)`), `pi`, `e`, and the functions `sqrt abs sin cos tan asin acos atan ln log exp
floor`. Anything else is a parse error. Expressions are limited to 200 characters and nesting depth 20, and
evaluation returns `NaN` instead of throwing. Trig is in radians unless the question says `"deg": true`.

## 6. Becoming a course

### 6.1 Ids

An imported set becomes a pack with id `x-<set id>` (built-in ids never start with `x-`). Its topic ids become
`<set id>/<topic id>`, so they can never collide with built-in topics or with another set. Mastery, `S.tr`,
corrections and headlines key on those ids exactly as they do for built-in topics.

### 6.2 Solo play

The course box gets an **Import a course** chip. It opens a dialog with **Choose file** and **Paste** (for phones
and for the artifact, where a file picker may not be available). The game validates the set and shows an import
report: title, author, units, topics, number of questions per topic and tier, and any warnings or skipped questions
(6.5). The player then confirms.

- Importing a **different** set (another `id`) follows the course rule: it is a new game, the existing erase
  dialog appears with the set's title, and all progress is erased.
- Importing a set with the **same** `id` (the teacher fixed a typo) keeps progress. Topics that still exist keep
  their mastery; removed topics drop out; new topics start at zero. The report says so.
- The set is saved in `localStorage` under its own key (not inside the save), so the save stays small. If storage
  is full the import is refused with a clear message (mostly happens with many images).
- Switching back to a built-in course erases progress like any switch. The imported set stays available on the chip
  so it can be picked again without the file.

### 6.3 Picking questions

When the game needs a problem for topic T at tier t, it draws from T's questions at tier t. If there are none, it
uses the nearest tier below, then above. Within a topic and tier, questions come from a shuffled deck: none repeats
until the deck is used up, and the question just answered never comes first in the next deck. A missed question is
put back a few problems later (3 to 6), which matches the correction mechanic and the spaced-practice idea.
Decks are kept in the save as question ids.

The stars (tier) work as now: the player picks a tier, and typing speed unlocks higher ones. A topic whose questions
are all tier 1 just ignores the stars.

### 6.4 Headlines

Every course needs its own missed-question headlines (standing rule). For an imported set:

1. If the topic has a list in `headlines`, use it.
2. Otherwise use the set's `"*"` list.
3. Otherwise use a built-in list written for imported courses, about the lab failing a teacher's own quiz (to be
   written in the build phase, in the same stinging style as the course lists).

The occasional AI jab and the skip headlines work as now.

### 6.5 Validation and the import report

The validator runs in the browser on import, on the teacher screen, and again on the server. It returns errors
and warnings with a path and a plain message, for example
`questions[41] (id "q42"): "answer" is 4, but there are only 4 choices (0 to 3)`.

- **Set errors** (bad `format`, no topics, a topic naming a missing unit, file too big) refuse the import.
- **Question errors** skip that question. The report lists every skipped question. If a topic ends up with no
  questions, the topic is dropped with a warning; if nothing is left, the import is refused.
- **Warnings** (unknown field, a formula KaTeX can't read, a topic with fewer than 5 questions, a tier with none)
  never block.

The report can be copied as text, so a teacher can paste it back to whoever wrote the file.

## 7. Class games

### 7.1 Teacher screen (host.html)

The course list on the setup screen gets **Import a course...** (file or paste), with the same report. The chosen
set is remembered in the teacher's `localStorage`, so **Restart** and "New game, new code" reuse it. Units and the
topic picker show the set's units and topics. The topic picker shows each topic's question count.

### 7.2 Server (server.js)

- `POST /api/host/set` with `{code, key, set}`. Only the host key may call it, only before the game starts or while
  it is paused. This route alone accepts bodies up to 4 MB; every other route keeps the 16 KB limit. The server
  validates the set with the shared `QSET` code, stores it in the room with a SHA-256 hash, and sets
  `r.pack = 'x-<id>'` and the pack's topic ids so `cleanState`, `units`, `topics` and lockstep keep working.
- Room metadata (`roomMeta`) carries `set: {id, title, hash, bytes}` but never the set itself, so the 1-second polls
  stay small.
- `GET /api/set?code=CODE&hash=HASH` returns the set to students of that room. A student's game downloads it once
  when it sees a new hash, validates it again, and caches it by hash.
- Rooms are in memory, so a server restart drops the set along with the room, as today. One room holds at most one
  set; at the 4 MB cap, 40 rooms use about 160 MB, inside the Render plan's memory. If memory gets tight the cap
  can drop.

### 7.3 Students (index.html)

When a class game uses an imported set, the student's game switches to it like it switches built-in courses now
(the teacher picks the course, so the class progress rules apply, not the solo erase dialog). Until the download
finishes the student sees "Loading your teacher's questions...".

### 7.4 Lockstep problems

The server picks `{topic, tier, seed}` as now. The teacher screen builds the problem through its hidden generator
frame, which receives the set by `postMessage` before the first lockstep. The seed picks the question and the
shuffles, so every student sees the same question in the same order. The lockstep answer a student reports stays
short (it is limited to 24 characters): for structured types it is a compact code (for example `order:2031`,
`match:1-3,2-1`), and the board shows a tick or cross and, on reveal, the right answer drawn by the same renderer.

### 7.5 Reports

The end-of-game report and CSV group by the set's topics. A per-question column ("most missed questions") becomes
possible because questions have ids; it is listed as a later addition, not part of the first build.

## 8. Accessibility and projector readability

- Every interactive type works with tap only, mouse only, and keyboard only, with visible focus.
- Tap targets are at least 44 px. Text follows the game's big-problem sizing, so short prompts stay large on a
  projector.
- Colour is never the only sign: right/wrong also use ✓/✗, and matched pairs also show numbers.
- Reduced-motion and the Options animation switch also turn off the drag and pairing animations.

## 9. Testing

- `test/qset.test.js`: validator accepts a sample of every type and rejects a list of broken files with the expected
  messages; each checker's right, wrong and nudge cases; the expression evaluator (including garbage, deep nesting
  and `constructor`/`__proto__` names); seeded picks are deterministic; the `QSET` block is identical in
  index.html and host.html.
- Hostile files: `<script>`, `<img onerror>`, `javascript:` and `https:` image URLs, SVG with scripts, KaTeX
  `\href`/`\htmlClass`, huge numbers, 10 MB strings, prototype-pollution keys. Each must either be refused or show
  as inert text.
- `npm run test:class`: the teacher imports a sample set, four students get it, answer a lockstep `match` and a
  `graph` question, and the board reveals the right answers.
- Existing tests keep passing unchanged, which is the check that built-in courses still work.

## 10. Build order (one PR each, each waits for Bren's Merge)

1. **This spec.**
2. **Core and solo import**: `QSET` block (validator, safe text, KaTeX entry, evaluator), bank-backed topics, deck
   picking, import dialog and report, headline fallback, and the types that reuse today's UI: `mc`, `tf`, `num`,
   plus `multi`, `text` and `blanks`. A downloadable sample file showing every field (format examples only).
3. **Class games**: upload endpoint, room set, student download, teacher picker, lockstep with imported sets, e2e
   test.
4. **Tap-to-arrange types**: `order`, `group`, `match`.
5. **Picture and slider types**: `slider`, `numline`, `hotspot`, drawn graph figures.
6. **Graphing**: `graph` with all its tools.
7. **Expressions**: `expr` and the second keypad layout.
8. **Authoring help** (optional): spreadsheet (CSV) import for `mc`, `tf`, `multi`, `num` and `text`, one row per
   question; a JSON Schema file so editors can check a set while it is written.

## 11. Decisions for Bren

1. **File format.** JSON only for now, with a spreadsheet (CSV) import for the simple types later (step 8)? JSON is
   the only format that carries every type, but it is unfriendly to type by hand.
2. **Editing a set keeps progress** when the set `id` is unchanged (6.2). The alternative is treating every change
   as a new course.
3. **Headlines.** Imported sets fall back to a built-in "teacher's quiz" list when the teacher writes none (6.4),
   rather than requiring headlines in every file.
4. **No partial credit**, including for matching and ordering (section 1).
5. **No web images**, only images inside the file (5.3).

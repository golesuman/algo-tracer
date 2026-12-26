# Algo Tracer

**LeetCode patterns, step by step.** Thirty-two classic interview problems, each traced frame by frame: an animated stage shows the data structure changing, the Python line being executed is highlighted beside it, and every step comes with a plain-language narration of the actual values. Every problem carries one or more **topics** (the technique) and **structures** (what it operates on), and the sidebar can group the list by either axis.

Plain HTML, CSS and vanilla JavaScript ES modules. No build step, no npm dependencies, no network requests at runtime — the whole app is static files.

## Quick start

```bash
python3 -m http.server 8080        # then open http://localhost:8080/
```

or, equivalently:

```bash
./serve.sh                         # http://127.0.0.1:8080/
./serve.sh 9000                    # pick another port
```

Open the URL in a current browser (Chrome, Firefox or Safari). That is all — there is nothing to install or compile.

## What is in the box

| # | Problem | LC | Difficulty | Topics | Structures | Frames | Time · Space |
|---|---------|----|------------|--------|------------|--------|--------------|
| 1 | Two Sum | 1 | Easy | Hash Map | Array, Hash Table | 9 | O(n) · O(n) |
| 2 | Longest Substring Without Repeating Characters | 3 | Medium | Sliding Window | String, Hash Table | 32 | O(n) · O(min(n, Σ)) |
| 3 | Valid Parentheses | 20 | Easy | Stack | String, Stack | 18 | O(n) · O(n) |
| 4 | Maximum Subarray | 53 | Medium | Kadane's | Array | 18 | O(n) · O(1) |
| 5 | Linked List Cycle | 141 | Easy | Two Pointers | Linked List | 14 | O(n) · O(1) |
| 6 | Best Time to Buy and Sell Stock | 121 | Easy | One Pass | Array | 15 | O(n) · O(1) |
| 7 | Search in Rotated Sorted Array | 33 | Medium | Binary Search | Array | 14 | O(log n) · O(1) |
| 8 | House Robber | 198 | Medium | Dynamic Programming | Array | 17 | O(n) · O(1) |
| 9 | Product of Array Except Self | 238 | Medium | Prefix & Suffix | Array | 21 | O(n) · O(1) extra |
| 10 | Merge Intervals | 56 | Medium | Sort & Sweep | Array | 11 | O(n log n) · O(n) |
| 11 | Valid Anagram | 242 | Easy | Hash Map | String, Hash Table | 31 | O(n) · O(1) |
| 12 | Reverse Linked List | 206 | Easy | Two Pointers | Linked List | 24 | O(n) · O(1) |
| 13 | Daily Temperatures | 739 | Medium | Monotonic Stack | Array, Stack | 34 | O(n) · O(n) |
| 14 | Container With Most Water | 11 | Medium | Two Pointers, Greedy | Array | 35 | O(n) · O(1) |
| 15 | 3Sum | 15 | Medium | Two Pointers, Sort & Sweep | Array | 33 | O(n²) · O(n) |
| 16 | Kth Largest Element in an Array | 215 | Medium | Heap | Array, Heap | 25 | O(n log k) · O(k) |
| 17 | Number of Islands | 200 | Medium | Graph Traversal | Matrix | 17 | O(m · n) · O(m · n) |
| 18 | Coin Change | 322 | Medium | Dynamic Programming | Array | 47 | O(amount · coins) · O(amount) |
| 19 | Maximum Depth of Binary Tree | 104 | Easy | Recursion & DFS | Tree | 20 | O(n) · O(h) |
| 20 | Contains Duplicate | 217 | Easy | Hash Map | Array, Hash Table | 9 | O(n) · O(n) |
| 21 | Group Anagrams | 49 | Medium | Hash Map, Sort & Sweep | Array, Hash Table, String | 23 | O(n · k log k) · O(n · k) |
| 22 | Top K Frequent Elements | 347 | Medium | Heap | Array, Hash Table, Heap | 21 | O(n) · O(n) |
| 23 | Valid Sudoku | 36 | Medium | Hash Map | Matrix, Hash Table | 17 | O(1) · O(1) |
| 24 | Encode and Decode Strings | 271 | Medium | Design | Array, String | 36 | O(N) · O(N) |
| 25 | Longest Consecutive Sequence | 128 | Medium | Hash Map | Array, Hash Table | 18 | O(n) · O(n) |
| 26 | Valid Palindrome | 125 | Easy | Two Pointers | String | 33 | O(n) · O(1) |
| 27 | Two Sum II - Input Array Is Sorted | 167 | Medium | Two Pointers, Binary Search | Array | 10 | O(n) · O(1) |
| 28 | Trapping Rain Water | 42 | Hard | Two Pointers | Array | 34 | O(n) · O(1) |
| 29 | Longest Repeating Character Replacement | 424 | Medium | Sliding Window | String, Hash Table | 19 | O(n) · O(1) |
| 30 | Permutation in String | 567 | Medium | Sliding Window | String, Hash Table | 13 | O(n + m) · O(1) |
| 31 | Minimum Window Substring | 76 | Hard | Sliding Window | String, Hash Table | 40 | O(n + m) · O(|t|) |
| 32 | Sliding Window Maximum | 239 | Hard | Monotonic Stack, Sliding Window | Array, Heap, Queue, Stack | 34 | O(n) · O(k) |

A problem may sit in more than one topic and more than one structure (3Sum is Two Pointers + Sort & Sweep; Number of Islands is Matrix): the sidebar shows it under every matching group for the chosen axis. Every problem page has the player (stage + Python walkthrough + narration bar), header chips for its topics and structures, "The key idea", an approach ladder from brute force to the traced solution, three interview follow-ups, and a "Mark solved" toggle with a "Next problem" link.

## Using the player

- **Play / Pause** starts autoplay at 1× (1400 ms per frame). Speeds are 0.5×, 1× and 2×; **Restart** returns to step 1.
- Autoplay starts when a problem is opened *without* an explicit frame; any manual navigation (Prev, Next, scrubber, shortcuts, Restart) pauses it; it stops when the last frame is reached. The **Play** button at the last frame replays from step 1.
- Under `prefers-reduced-motion: reduce` nothing autoplays and transitions are instant; pressing Play still works.
- The scrubbing bar (range input) and Prev / Next step through frames; the code card keeps the active line in view and the State strip mirrors the variables shown on stage.

### Sidebar: grouping, search and progress

- **By topic | By structure** switches the sidebar grouping. The default is *By topic* (16 groups, following the `TOPICS` order); *By structure* shows the same 32 problems under 9 structure groups (`STRUCTURES` order). The choice is saved to `localStorage` (`tracer:grouping`, `"topic"` or `"structure"`) and survives reloads. A problem with several topics or structures appears in each matching group, and every copy carries the same solved check and active highlight.
- The **search box** filters the sidebar case-insensitively over title, short title, LeetCode number, tags, topics and structures. Non-matching rows and empty groups are hidden, and a "No problems match your search." note appears when nothing matches; clearing the box restores the list.
- The progress counter reads `N of 32 solved` and counts each problem once regardless of how many groups it appears in.

### Keyboard shortcuts

| Key | Action |
|-----|--------|
| `←` / `→` | Previous / next frame |
| `Space` | Play / pause |
| `Home` / `End` | First / last frame |
| `Esc` | Close the mobile problem drawer |

Shortcuts are ignored while focus is on an interactive element (a button, link, form control, accordion summary or the focusable code listing), so `Space` and `Enter` keep their normal meaning there. Arrow keys on the focused scrubber move the range input natively (one frame per press), and arrows on the focused code listing scroll the listing.

### Routes and saved state

- `#/problem/<id>/<frame>` — 1-based frame, optional; out-of-range frames clamp to the valid range.
- `#/` — the last problem and frame you viewed, or the first problem on a fresh visit.
- Anything else (unknown problem id or path) shows an in-shell "not found" view with recovery links.
- Frame changes rewrite the URL with `history.replaceState`; changing problem pushes a history entry and scrolls to the top.
- `localStorage` keys: `tracer:progress:v1` (`{ solved: string[], last: { id, frame } | null }`), `tracer:theme` (`"light"` | `"dark"`) and `tracer:grouping` (`"topic"` | `"structure"`). An inline script in `<head>` applies the saved (or system) theme before first paint. **Reset progress** clears the solved set and last position after a confirmation; the theme and grouping are kept.
- Every storage access is wrapped in `try/catch`, so the app still works with storage disabled.

## Project structure

```text
dsa-tracer/
├── index.html          shell: top bar, sidebar skeleton, <main>, live region, theme bootstrap
├── styles.css          tokens (light + dark), layout, stage primitives, responsive rules
├── favicon.svg         original brand mark
├── package.json        {"type":"module"} + convenience scripts; no dependencies
├── serve.sh            ./serve.sh [port] → python3 -m http.server
├── js/
│   ├── problems.js     problem catalogue + pure, node-safe trace builders
│   ├── renderers.js    stage + one renderer per view primitive
│   ├── tracer.js       playback state machine + Python code card
│   └── app.js          shell, router, storage, theme, sidebar/drawer, keyboard, narration
├── tests/
│   ├── validate-data.mjs   data + trace validator, incl. alternate inputs (Node)
│   ├── check-snippets.py   compiles every Python snippet and runs it on its inputs
│   └── smoke.py            CDP-driven headless Chrome smoke test + screenshots
└── .qa/shots/          PNGs written by `python3 tests/smoke.py --shots`
```

## Adding a problem

Everything lives in `js/problems.js`. A problem is one plain object appended to `PROBLEMS`:

```js
{
  id: 'two-sum',                 // unique, url-safe kebab-case → #/problem/two-sum
  lc: 1,                         // LeetCode number
  title: 'Two Sum',              // page heading
  shortTitle: 'Two Sum',         // sidebar label (≤ 20 chars)
  difficulty: 'Easy',            // 'Easy' | 'Medium' | 'Hard'
  topics: ['Hash Map'],          // 1+ entries from TOPICS → technique groups (sidebar "By topic")
  structures: ['Array', 'Hash Table'], // 1+ entries from STRUCTURES → data groups ("By structure")
  tags: ['array', 'hash map'],   // free-form search keywords (lowercase)
  statement: '…',                // your own one-sentence paraphrase
  sample: {
    input: { nums: [2, 7, 11, 15], target: 9 },   // whatever buildTrace needs
    answer: [0, 1],
    inputText: 'nums = [2,7,11,15], target = 9',  // header + trace label
    answerText: '[0, 1]',
  },
  expected: [0, 1],              // the answer the validator insists on
  complexity: { time: 'O(n)', space: 'O(n)' },
  code: ['def two_sum(nums, target):', '    seen = {}', /* … */],   // Python, one entry per line
  buildTrace(sample) { /* pure function → frames[] */ },
  insight: '…',                  // the why (the invariant), 2–4 sentences
  ladder: [{ label: '…', complexity: 'O(n²) time · O(1) space', note: '…' }],  // naive → optimized
  followUps: [{ q: '…?', a: '…' }],   // 2–3 interviewer probes
}
```

### Frames

```js
{
  line: 5,                 // 1-based index into `code`: the line being executed
  note: '…',               // 1–2 concrete sentences naming the actual indices / values
  views: [ /* view objects, same kinds in the same order in every frame */ ],
  final: true,             // last frame only
  answer: [0, 1],          // the value the simulated code returned; last frame only
}
```

### View primitives

Every frame's `views` list is rendered top to bottom by `js/renderers.js`; slots are patched in place so CSS transitions animate state changes.

| kind | shape | notes |
|------|-------|-------|
| `array` | `{ kind:'array', label?, cells:[{v, state}] }` | states: `idle`, `active`, `good`, `bad`, `window`, `dim`, `skip`; cell text ≤ 3 chars |
| `pointers` | `{ kind:'pointers', size, items:[{name, index, tone}] }` | `size` columns; must follow the array/linkedlist it points into; max 3 names on one column |
| `window` | `{ kind:'window', size, l, r, tone }` | highlight from `l` to `r`; `r < l` draws nothing |
| `stack` | `{ kind:'stack', label?, slots, row?, items:[{v, state}] }` | items bottom → top, drawn top-down; `slots` reserves height; `row: true` lays the same cells left → right as a horizontal deque strip (front at the left, back at the right) |
| `hashmap` | `{ kind:'hashmap', label?, entries:[{k, v, state}] }` | states: `idle`, `active`, `good`, `bad`, `window`; keys unique per frame |
| `linkedlist` | `{ kind:'linkedlist', nodes:[{v, state}], cycleTo, next?, pointers:[{name, node, tone}] }` | `cycleTo` is `null` or a node index; optional `next` lists each node's successor index (or `null`) and draws rewired links, with backward links as curved arcs below the nodes (mutually exclusive with `cycleTo`); node states `idle`, `active`, `good`; the same element is patched in place as links change |
| `bars` | `{ kind:'bars', label, min, max, rows:[{start, end, state, label?}], caption, slots }` | interval rows over a number line; states `idle`, `incoming`, `window`, `merged`, `water`; `slots` rows reserved |
| `grid` | `{ kind:'grid', label?, rows, cols, cells:[[{v, state}]], cursorRow? }` | row-major grid (≤ 9×9, cell text ≤ 2 chars); states `idle`, `active`, `good`, `bad`, `visited`, `dim`; `cursorRow` outlines the row currently being scanned |
| `tree` | `{ kind:'tree', nodes:[{v, left, right, state}], pointers:[{name, node, tone}] }` | root is `nodes[0]`; `left`/`right` are node indices or `null`; SVG layout with depth shading (depth 0 darkest → 4+ lightest); states `idle`, `active`, `good`, `bad`, `dim`, `window`; ≤ 31 nodes |
| `heap` | `{ kind:'heap', label?, slots, items:[{v, state}] }` | array-backed complete binary tree (index `i` has children `2i+1`, `2i+2`) with `[index]` labels under every node; `slots` (1–15) reserves dashed placeholder positions; same states as `tree` |
| `vars` | `{ kind:'vars', items:[{name, value}] }` | shows state chips on stage **and** feeds the code card's State strip; values are strings (≤ 48 chars) |
| `annotation` | `{ kind:'annotation', text, index, size, tone }` | short pill pinned above column `index` of `size`; empty `text` hides it |

`tone` is one of `accent`, `teal`, `gold`, `neutral`. The stage is `aria-hidden`; the narration and the State strip carry the same facts for assistive tech, and every step is announced in full through a polite live region ("Step 12 of 32: r = 3 reads 'a', …").

### Rules the validator enforces

- Builders are **pure and node-safe**: `js/problems.js` must not touch the DOM, timers or storage, because `tests/validate-data.mjs` imports it in Node and runs every `buildTrace(sample)`.
- Each trace has **5–60 frames**; every frame `line` is inside `code`; every `note` is a non-empty string (24–260 chars, no `undefined`/`NaN`), and narration lines are unique inside a trace (so each step reads as its own sentence).
- **View kinds and order are identical in every frame**; lane views (`array`, `linkedlist`) keep a constant lane size, and `pointers` / `window` / `annotation` use that same size; every frame has exactly one `vars` view. `grid`, `tree`, `heap` and `bars` are full-stage views (they widen the stage, but a lane view in the same frame keeps its own width).
- **Pointers and variables agree:** when a pointer and a `vars` entry share a name, the pointer sits on the column the variable says (`l`, `r`, `i`, `mid`, …); on a linked list the variable must equal the label of the node the pointer sits on (`slow`, `fast`); on a tree the same rule applies to the node label.
- **Alternate inputs:** the builders are re-run on the branches the shipped samples never take (no pair, no cycle, leftover openers, the right-sorted binary-search branch, touching intervals, all-negative Kadane, zeros in the product, …) with hand-checked answers; every frame must also be free of leaked `undefined` / `NaN` values anywhere in its views or note. See `ALTERNATES` in the validator (85 cases across the 32 problems).
- **Code lines are ≤ 46 characters** and use spaces, not tabs, so they fit the 380 px code card without horizontal scrolling.
- The last frame is marked `final: true` and carries `answer`; it also shows an `answer` chip whose value equals the expected answer. `expected`, `sample.answer` and the builder's computed answer must all agree.
- Metadata: unique ids, known difficulty, 1+ known **topics** and **structures**, tags, insight ≥ 80 chars, ladder rungs with time + space complexity, 2–3 follow-ups ending in `?`. The retired single `pattern` field is rejected.

### Steps

1. Add the object to `PROBLEMS` in `js/problems.js`. `topics` and `structures` must use names already listed in `TOPICS` / `STRUCTURES`; sidebar groups follow those lists' order and the solver order comes from `PROBLEMS`.
2. Write `code`, then `buildTrace` as a small simulation of that code. Compute the numbers in each `note` from the simulation's variables (template strings), never hard-code them, and trace the wrong turns too — a trace that only shows the happy path teaches less.
3. Keep one consistent `views` list per problem. Mark the final frame `final: true`, give it `answer` and an `answer` chip in its `vars` view.
4. Run `node tests/validate-data.mjs` (or `node tests/validate-data.mjs <id>` for a single problem) and fix whatever it flags. If the algorithm has branches the sample never reaches, add an alternate input with its expected answer to `ALTERNATES` in the validator so those branches are held to the same standard.
5. Add the sample call and expected value for the new snippet to `CASES` in `tests/check-snippets.py`, and run `python3 tests/check-snippets.py`.
6. Add a shot for it in `DESKTOP_SHOTS` inside `tests/smoke.py` and run `python3 tests/smoke.py --shots` to confirm it fits at 1440×900 and 390 px wide.

## Tests

```bash
node tests/validate-data.mjs                 # data + trace validator, no browser needed
python3 tests/check-snippets.py              # compiles and runs the Python snippets
python3 tests/smoke.py                       # end-to-end checks in headless Chrome
python3 tests/smoke.py --shots               # the same, plus 22 PNGs in .qa/shots/
```

**Validator** (`tests/validate-data.mjs`, Node 18+): imports `js/problems.js`, runs every `buildTrace(sample)` and checks the rules above, including the `grid` / `tree` / `heap` schemas and the linked-list `next` edges. It keeps its own copy of the thirty-two expected answers and fails if the builder's computed `answer`, the `expected` field or the displayed chip disagree with it. It then re-runs the full structural check on 85 alternate inputs (`ALTERNATES`) whose answers are hand-checked — this is what catches a builder branch the shipped sample never reaches. Exit code is non-zero with a list of failures.

**Snippet check** (`tests/check-snippets.py`, Python 3 + Node): dumps every problem's `code` array, compiles each snippet with `python3 -m py_compile`, and executes the 31 runnable snippets on their sample inputs plus edge cases, asserting the returned value (144 calls in total). Reverse Linked List and Maximum Depth of Binary Tree run against tiny `ListNode` / `TreeNode` preludes in the execution namespace; Linked List Cycle is compiled only, since its signature takes a `ListNode` the snippet does not define.

**Smoke test** (`tests/smoke.py`): Python 3 + the `websockets` package, driving headless Chrome over the DevTools protocol. It serves this folder with `python3 -m http.server`, launches the headless shell at `~/.cache/ms-playwright/chromium_headless_shell-1260/...` (override with `CHROME_BIN`), and checks:

- landing, shell and all-local network; sidebar grouping switcher (By topic: 16 groups / 37 memberships; By structure: 9 groups / 52 memberships; both render all 32 problems, progress reads `N of 32`, and the choice persists across reload); search across title / LC / tags / topics / structures (`heap` and `stack` filter exactly, no-match empty state, clear restores);
- every frame of every one of the 32 problems via Next clicks (counter, narration, unique notes, active code line, scrubber, URL, no overflow at 1440);
- keyboard (`←`/`→`, `Space`, `Home`, `End`, scrubber arrows), speed toggle, stop-at-last-frame, scrubber drag; Next is the visually primary step button;
- autoplay, reduced-motion behaviour, and the manual-step rule: Next, `→`, Prev, the scrubber and Restart each pause a running autoplay and move exactly one frame (Restart returns to frame 1); deep links, frame clamping, `#/` restore, unknown routes;
- Mark solved + reload persistence, Reset progress confirmation, theme toggle + reload;
- mobile 390×844: drawer open/close/Esc/backdrop, no horizontal overflow, legible cells, all 32 problems fitted.

Chrome stops honouring same-document navigations after about 200 per document, and stepping every frame rewrites the URL that many times; the test therefore loads a fresh document every third problem. Chrome, the server and the temporary profile are removed in `finally`.

### `window.__tracer` test hook

`js/app.js` exposes a tiny, documented object used by the smoke test (and handy in the console):

```js
__tracer.ids()          // → ['two-sum', 'longest-substring', …] (all 32, in catalogue order)
__tracer.state()        // → { view, problemId, frame, total, line, note, playing, speed, solved, last, drawerOpen, grouping, search }
__tracer.pause()        // pause autoplay
__tracer.play()         // start autoplay (restarts from step 1 when at the last frame)
__tracer.goTo(n)        // jump to frame n (clamped); manual, so it pauses
__tracer.setSpeed(0.5 | 1 | 2)
```

## Notes and limits

- Progress is stored per browser in `localStorage`; there is no account or sync.
- Chrome throttles same-document navigations (~200 per document). Holding `→` for a very long stretch can therefore leave the URL a step behind the animation for a few seconds; playback state itself stays correct.
- Dimmed and skipped cells are intentionally lower-contrast, and the whole stage is `aria-hidden`; every fact they carry is also in the narration and the State strip. All body-size text pairs were checked for WCAG AA contrast (≥ 4.5:1) in both themes.
- Long code listings (Permutation in String, Minimum Window Substring, 3Sum) scroll inside the code card; the 47-frame Coin Change trace is the longest walkthrough.
- The screenshots in `.qa/shots/` cover the 32 problems' stage primitives: `14-by-structure.png` shows the By structure sidebar, `15-islands.png` the grid, `16-heap.png` the heap, `17-max-depth.png` the tree, `18-coin-change.png` the 1-D DP array, `19-trapping-rain.png` the water bars, `20-min-window.png` the 13-cell sliding window, `21-sudoku.png` the 9×9 grid and `22-sliding-window-max.png` the horizontal deque strip.

## Originality

All content here is original. The problems are classics, and the algorithmic facts — inputs, outputs, complexities — are not copyrightable, but every statement, narration, insight, ladder, follow-up answer and Python solution was written for this app. The diagrams are drawn from scratch with HTML, CSS and SVG, and the brand mark is our own. Nothing is copied from LeetCode or any other site.

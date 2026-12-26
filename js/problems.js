// Algo Tracer — problem catalogue and pure trace builders.
//
// This module is deliberately node-safe: it touches no DOM, no timers and no
// storage, so `tests/validate-data.mjs` can import it and run every builder.
//
// Every builder simulates the algorithm it displays and returns the frames.
// The final frame carries `answer` (the value the simulated code returned) and
// the validator compares it with the problem's `expected` field.

// Techniques and data structures are separate axes: a problem is tagged with
// one or more topics (what the solution does) and one or more structures (what
// it works on). The sidebar groups by whichever axis the reader chooses.
export const TOPICS = [
  'Hash Map',
  'One Pass',
  'Stack',
  'Monotonic Stack',
  'Sliding Window',
  "Kadane's",
  'Prefix & Suffix',
  'Two Pointers',
  'Binary Search',
  'Dynamic Programming',
  'Recursion & DFS',
  'Graph Traversal',
  'Heap',
  'Sort & Sweep',
  'Greedy',
  'Design',
];

export const STRUCTURES = [
  'Array',
  'String',
  'Hash Table',
  'Stack',
  'Linked List',
  'Matrix',
  'Tree',
  'Heap',
  'Queue',
];

export const DIFFICULTIES = ['Easy', 'Medium', 'Hard'];

// Cell states for the `array` view. `bad` marks a conflict, `window` the live
// window, `dim` / `skip` territory that has been ruled out.
export const CELL_STATES = ['idle', 'active', 'good', 'bad', 'window', 'dim', 'skip'];

// Grid cells: `dim` reads as water, `visited` as land already flooded.
export const GRID_STATES = ['idle', 'active', 'good', 'bad', 'visited', 'dim'];

// Tree nodes: `window` marks a call waiting on the stack, `dim` unvisited.
export const TREE_STATES = ['idle', 'active', 'good', 'bad', 'dim', 'window'];

// Heap nodes reuse the same state vocabulary as the tree.
export const HEAP_STATES = ['idle', 'active', 'good', 'bad', 'dim', 'window'];

export const VIEW_KINDS = [
  'array',
  'pointers',
  'window',
  'stack',
  'hashmap',
  'linkedlist',
  'bars',
  'grid',
  'tree',
  'heap',
  'vars',
  'annotation',
];

export const TONES = ['accent', 'teal', 'gold', 'neutral'];

/* ------------------------------------------------------------------ */
/* Small builders for view objects (plain data, no DOM)               */
/* ------------------------------------------------------------------ */

const arr = (label, values, states) => ({
  kind: 'array',
  label,
  cells: values.map((v, i) => ({ v, state: states[i] || 'idle' })),
});

const ptrs = (size, items) => ({
  kind: 'pointers',
  size,
  items: items.map((p) => ({ tone: 'accent', ...p })),
});

// r < l draws an empty window (keeps the lane height stable).
const win = (size, l, r, tone = 'gold') => ({ kind: 'window', size, l, r, tone });

const stackView = (label, items, slots) => ({ kind: 'stack', label, slots, items });

// A stack view laid out left to right as a deque strip: items[0] is the head,
// the last item is the tail (the renderer labels both ends).
const dequeView = (items, slots, label = 'deque') => ({
  kind: 'stack',
  label,
  row: true,
  slots: Math.max(slots ?? items.length, items.length, 1),
  items,
});

const mapView = (label, entries) => ({ kind: 'hashmap', label, entries });

// `next`, when present, lists each node's successor index (or null) so a trace
// can show links being rewired instead of the default 0 → 1 → … chain.
const llView = (nodes, pointers, cycleTo, next) => {
  const v = { kind: 'linkedlist', nodes, pointers, cycleTo };
  if (next !== undefined) v.next = next;
  return v;
};

const barsView = (min, max, rows, caption, slots, label = 'intervals') => ({
  kind: 'bars',
  label,
  min,
  max,
  rows,
  caption,
  slots: Math.max(slots ?? rows.length, rows.length),
});

const annot = (text, index, size, tone = 'accent') => ({ kind: 'annotation', text, index, size, tone });

const gridView = (label, cells, cursorRow = null) => ({
  kind: 'grid',
  label,
  rows: cells.length,
  cols: cells[0].length,
  cells,
  cursorRow,
});

const treeView = (nodes, pointers = []) => ({ kind: 'tree', nodes, pointers });

const heapView = (label, items, slots) => ({
  kind: 'heap',
  label,
  slots: Math.max(slots ?? items.length, items.length, 1),
  items,
});

const vars = (values) =>
  Object.entries(values).map(([name, value]) => ({ name, value: String(value) }));

const varsView = (values) => ({ kind: 'vars', items: vars(values) });

/* ------------------------------------------------------------------ */
/* Tiny helpers used inside builders                                  */
/* ------------------------------------------------------------------ */

// paint(n, base, { 3: 'active' }) -> array of n states with overrides.
function paint(n, base = 'idle', overrides = {}) {
  const out = Array(n).fill(base);
  for (const key of Object.keys(overrides)) out[Number(key)] = overrides[key];
  return out;
}

// fill(states, from, to, state) -> mutates and returns states for indices from..to.
function fill(states, from, to, state) {
  const lo = Math.max(0, from);
  const hi = Math.min(states.length - 1, to);
  for (let i = lo; i <= hi; i++) states[i] = state;
  return states;
}

const iv = (pair) => `[${pair[0]}, ${pair[1]}]`;

// signed(-2) -> "(-2)", signed(1) -> "1": keeps sums like "1 + (-3) = -2" readable.
const signed = (x) => (x < 0 ? `(${x})` : `${x}`);

// spanText(3, 6) -> "indices 3-6", spanText(1, 1) -> "index 1".
const spanText = (a, b) => (a === b ? `index ${a}` : `indices ${a}-${b}`);

/* ================================================================== */
/* 1. Two Sum — LC 1, Easy, Hash Map                                   */
/* ================================================================== */

const twoSum = {
  id: 'two-sum',
  lc: 1,
  title: 'Two Sum',
  shortTitle: 'Two Sum',
  difficulty: 'Easy',
  topics: ['Hash Map'],
  structures: ['Array', 'Hash Table'],
  tags: ['array', 'hash map'],
  statement:
    'You are given a list of integers and a target sum. Return the positions of the two entries that add up to the target; exactly one pair works, and the same entry cannot be used twice.',
  sample: {
    input: { nums: [2, 7, 11, 15], target: 9 },
    answer: [0, 1],
    inputText: 'nums = [2,7,11,15], target = 9',
    answerText: '[0, 1]',
  },
  expected: [0, 1],
  complexity: { time: 'O(n)', space: 'O(n)' },
  code: [
    'def two_sum(nums, target):',
    '    seen = {}',
    '    for i, x in enumerate(nums):',
    '        need = target - x',
    '        if need in seen:',
    '            return [seen[need], i]',
    '        seen[x] = i',
    '    return []',
  ],
  buildTrace(sample) {
    const { nums, target } = sample.input;
    const n = nums.length;
    const frames = [];
    const seen = {};
    const states = Array(n).fill('idle');

    const push = (line, note, { i = null, mapStates = {}, v = {}, finalAnswer } = {}) => {
      const frame = {
        line,
        note,
        views: [
          arr('nums', nums, states),
          ptrs(n, i === null ? [] : [{ name: 'i', index: i, tone: 'accent' }]),
          mapView(
            'seen',
            Object.entries(seen).map(([k, val]) => ({ k, v: val, state: mapStates[k] || 'idle' }))
          ),
          varsView({
            target,
            i: i === null ? '—' : i,
            x: i === null ? '—' : nums[i],
            need: v.need ?? '—',
            answer: v.answer ?? '—',
          }),
        ],
      };
      if (finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = finalAnswer;
      }
      frames.push(frame);
    };

    push(
      2,
      'seen is empty: nothing has been visited yet, and target = ' + target + ' is the sum every pair must reach.'
    );

    for (let i = 0; i < n; i++) {
      const x = nums[i];
      states[i] = 'active';
      push(3, `i = ${i}: read x = nums[${i}] = ${x}.`, { i });

      const need = target - x;
      push(4, `need = target - x = ${target} - ${x} = ${need}. The only value that could complete this pair is ${need}.`, {
        i,
        v: { need },
      });

      const has = Object.prototype.hasOwnProperty.call(seen, need);
      const partner = seen[need];
      push(
        5,
        has
          ? `${need} is in seen at index ${partner} - a partner for nums[${i}] = ${x}.`
          : `${need} is not in seen, so no earlier number can pair with nums[${i}] = ${x}.`,
        { i, v: { need }, mapStates: has ? { [need]: 'good' } : {} }
      );

      if (has) {
        states[partner] = 'good';
        states[i] = 'good';
        const answer = [partner, i];
        push(
          6,
          `Return [seen[${need}], ${i}] = [${partner}, ${i}]: nums[${partner}] = ${nums[partner]} plus nums[${i}] = ${x} makes ${target}.`,
          { i, v: { need, answer: `[${partner}, ${i}]` }, mapStates: { [need]: 'good' }, finalAnswer: answer }
        );
        return frames;
      }

      seen[x] = i;
      states[i] = 'good';
      push(7, `No partner yet, so remember this value: seen[${x}] = ${i}.`, {
        i,
        v: { need },
        mapStates: { [x]: 'active' },
      });
    }

    // Only reached when no pair exists (the brief's sample returns inside the loop).
    push(
      8,
      `The loop is over and every earlier value has been checked: no two entries add up to ${target}. Return [] - no pair exists.`,
      { v: { need: '—', answer: '[]' }, finalAnswer: [] }
    );
    return frames;
  },
  insight:
    'The map stores every value you have already walked past, keyed by itself, so "have I seen this number, and where?" costs O(1) on average. Standing on index i with value x, exactly one partner can finish the pair: target - x. Because you look before you insert, the current element can never be paired with itself, and one left-to-right pass is enough.',
  ladder: [
    {
      label: 'Check every pair',
      complexity: 'O(n²) time · O(1) space',
      note: 'Two nested loops over (i, j); fine for n up to about 10³, and an honest sentence to open with.',
    },
    {
      label: 'Sort, then two pointers',
      complexity: 'O(n log n) time · O(n) space',
      note: 'Sort value-and-index pairs and squeeze from both ends; loses the original order unless you carry indices along.',
    },
    {
      label: 'One pass with a hash map',
      complexity: 'O(n) time · O(n) space',
      note: 'Trade O(n) memory for a single scan; the expected answer, and the one traced above.',
    },
  ],
  followUps: [
    {
      q: 'What if the input is already sorted?',
      a: 'Skip the map and use two pointers at both ends: if the sum is too small move the left pointer inward, if it is too large move the right one. O(n) time and O(1) extra space.',
    },
    {
      q: 'What if the numbers arrive as a stream?',
      a: 'The same map works online: for each new value x, check whether target - x is already stored, then insert x. You answer as soon as a partner appears, at the cost of remembering every value seen so far.',
    },
    {
      q: 'What if the same element could be picked twice?',
      a: 'The order of the two steps matters: testing need in seen before storing x guarantees the current index is not in the map yet, so nums[i] never pairs with itself. With target = 2 * x and only one x in the array, the correct answer is "no pair".',
    },
  ],
};

/* ================================================================== */
/* 2. Longest Substring Without Repeating Characters — LC 3            */
/* ================================================================== */

const longestSubstring = {
  id: 'longest-substring',
  lc: 3,
  title: 'Longest Substring Without Repeating Characters',
  shortTitle: 'Longest Substring',
  difficulty: 'Medium',
  topics: ['Sliding Window'],
  structures: ['String', 'Hash Table'],
  tags: ['string', 'sliding window', 'hash map'],
  statement:
    'Given a string, find how long the longest run of consecutive characters is that contains no character twice.',
  sample: {
    input: { s: 'abcabcbb' },
    answer: 3,
    inputText: 's = "abcabcbb"',
    answerText: '3  ("abc")',
  },
  expected: 3,
  complexity: { time: 'O(n)', space: 'O(min(n, Σ))' },
  code: [
    'def length_of_longest_substring(s):',
    '    last = {}',
    '    l = best = 0',
    '    for r, ch in enumerate(s):',
    '        if ch in last and last[ch] >= l:',
    '            l = last[ch] + 1',
    '        last[ch] = r',
    '        best = max(best, r - l + 1)',
    '    return best',
  ],
  buildTrace(sample) {
    const chars = Array.from(sample.input.s);
    const n = chars.length;
    const frames = [];
    const last = {};
    let l = 0;
    let best = 0;
    let bestStart = 0;
    let bestEnd = 0;

    const windowStates = (endR, overrides = {}) => {
      const st = Array(n).fill('idle');
      fill(st, 0, l - 1, 'skip');
      fill(st, l, endR, 'window');
      for (const key of Object.keys(overrides)) st[Number(key)] = overrides[key];
      return st;
    };

    const push = (line, note, o = {}) => {
      const frame = {
        line,
        note,
        views: [
          arr('s', chars, o.states ?? Array(n).fill('idle')),
          ptrs(n, o.ptrs ?? []),
          win(n, o.winL ?? l, o.winR ?? -1, o.tone ?? 'gold'),
          mapView(
            'last',
            Object.entries(last).map(([k, v]) => ({ k, v, state: (o.mapStates ?? {})[k] ?? 'idle' }))
          ),
          varsView({
            l: o.lShown ?? l,
            r: o.r ?? '—',
            ch: o.ch ?? '—',
            best: o.bestShown ?? best,
            len: o.len ?? '—',
            answer: '—',
            ...(o.v ?? {}),
          }),
        ],
      };
      if (o.finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = o.finalAnswer;
      }
      frames.push(frame);
    };

    push(2, 'last = {}: no character has been seen yet. The window s[l..r] is the stretch we keep repeat-free.', {
      winL: 0,
      winR: -1,
    });
    push(3, 'l = 0 and best = 0: the window starts before index 0 with length 0.', {
      ptrs: [{ name: 'l', index: 0, tone: 'teal' }],
      winL: 0,
      winR: -1,
    });

    for (let r = 0; r < n; r++) {
      const ch = chars[r];
      const seenBefore = Object.prototype.hasOwnProperty.call(last, ch);
      const prev = last[ch];
      const inside = seenBefore && prev >= l;
      const chLabel = `'${ch}'`;
      // Built at push time on purpose: l moves mid-iteration, and every frame must
      // show the pointer on the same column as the window bar and the vars strip.
      const livePtrs = () => [
        { name: 'l', index: l, tone: 'teal' },
        { name: 'r', index: r, tone: 'accent' },
      ];

      if (inside) {
        push(
          5,
          `r = ${r} reads '${ch}', and last['${ch}'] = ${prev} is still inside the window (l = ${l}), so this '${ch}' is a repeat.`,
          {
            ptrs: livePtrs(),
            winL: l,
            winR: r - 1,
            r,
            ch: chLabel,
            states: windowStates(r - 1, { [r]: 'active', [prev]: 'bad' }),
            mapStates: { [ch]: 'bad' },
          }
        );
        l = prev + 1;
        push(6, `last['${ch}'] = ${prev}, so jump l to ${prev} + 1 = ${l}: index ${prev} leaves the window.`, {
          ptrs: livePtrs(),
          winL: l,
          winR: r,
          r,
          ch: chLabel,
          states: windowStates(r),
          mapStates: { [ch]: 'bad' },
        });
      } else {
        push(
          5,
          seenBefore
            ? `r = ${r} reads '${ch}'; last['${ch}'] = ${prev} lies left of l = ${l}, so it is outside the window - the window can grow.`
            : `r = ${r} reads '${ch}'; '${ch}' is not in last, so the window can grow.`,
          {
            ptrs: livePtrs(),
            winL: l,
            winR: r - 1,
            r,
            ch: chLabel,
            states: windowStates(r - 1, { [r]: 'active' }),
          }
        );
      }

      last[ch] = r;
      push(7, `Record the newest position: last['${ch}'] = ${r}.`, {
        ptrs: livePtrs(),
        winL: l,
        winR: r,
        r,
        ch: chLabel,
        states: windowStates(r),
        mapStates: { [ch]: 'active' },
      });

      const prevBest = best;
      const len = r - l + 1;
      if (len > best) {
        best = len;
        bestStart = l;
        bestEnd = r;
      }
      const sub = chars.slice(l, r + 1).join('');
      push(8, `Window [${l}..${r}] is '${sub}', length ${r} - ${l} + 1 = ${len}; best = max(${prevBest}, ${len}) = ${best}.`, {
        ptrs: livePtrs(),
        winL: l,
        winR: r,
        r,
        ch: chLabel,
        len,
        states: windowStates(r),
        mapStates: { [ch]: 'active' },
      });
    }

    const bestStr = chars.slice(bestStart, bestEnd + 1).join('');
    const goodCells = {};
    for (let k = bestStart; k <= bestEnd; k++) goodCells[k] = 'good';
    push(9, `Return best = ${best}: the longest repeat-free window was '${bestStr}' at ${spanText(bestStart, bestEnd)}.`, {
      ptrs: [],
      winL: bestStart,
      winR: bestEnd,
      tone: 'teal',
      len: '—',
      states: paint(n, 'dim', goodCells),
      v: { l: '—', r: '—', ch: '—', answer: String(best) },
      finalAnswer: best,
    });
    return frames;
  },
  insight:
    'The window s[l..r] is always repetition-free. When the new character ch already sits inside it at index k, no substring that starts at or before k can stay unique once ch is appended, so l jumps straight past k and never moves backward. Each index enters and leaves the window once, which is what makes the scan linear.',
  ladder: [
    {
      label: 'Check every substring',
      complexity: 'O(n²) time · O(n) space',
      note: 'For each start, grow a set until a repeat appears; fine for a few hundred characters, too slow beyond.',
    },
    {
      label: 'Window with a set that shrinks one step at a time',
      complexity: 'O(n) time · O(min(n, Σ)) space',
      note: 'While ch is still in the set, move l right and delete its character; same bound, but l walks instead of jumping.',
    },
    {
      label: 'Window with last-seen indices',
      complexity: 'O(n) time · O(min(n, Σ)) space',
      note: 'Jump l directly past the previous ch in one step; the version traced above.',
    },
  ],
  followUps: [
    {
      q: 'How would you also return the substring itself?',
      a: 'Remember the window start whenever best improves, then slice s[best_start : best_start + best] at the end. The scan itself does not change.',
    },
    {
      q: 'What does Σ mean in the space bound?',
      a: 'The alphabet size. The map holds at most one entry per distinct character, so its size is min(n, Σ): bounded by the alphabet on the one hand and by the string length on the other.',
    },
    {
      q: 'What about "longest substring with at most k distinct characters"?',
      a: 'Keep the same window, swap the validity test: grow r freely, and while the map has more than k keys move l right and decrement that character\'s count, deleting it at zero. The widest valid window is the answer.',
    },
  ],
};

/* ================================================================== */
/* 3. Valid Parentheses — LC 20, Easy, Stack                           */
/* ================================================================== */

const validParentheses = {
  id: 'valid-parentheses',
  lc: 20,
  title: 'Valid Parentheses',
  shortTitle: 'Valid Parentheses',
  difficulty: 'Easy',
  topics: ['Stack'],
  structures: ['String', 'Stack'],
  tags: ['string', 'stack'],
  statement:
    'Given a string made only of the characters ( ) [ ] { }, decide whether every opening bracket is closed later by the matching kind, in the right order.',
  sample: {
    input: { s: '([]{})' },
    answer: true,
    inputText: 's = "([]{})"',
    answerText: 'true',
  },
  expected: true,
  complexity: { time: 'O(n)', space: 'O(n)' },
  code: [
    'def is_valid(s):',
    '    pairs = {")": "(", "]": "[", "}": "{"}',
    '    stack = []',
    '    for i, ch in enumerate(s):',
    '        if ch not in pairs:',
    '            stack.append(ch)',
    '            continue',
    '        want = pairs[ch]',
    '        if not stack or stack[-1] != want:',
    '            return False',
    '        stack.pop()',
    '    return len(stack) == 0',
  ],
  buildTrace(sample) {
    const chars = Array.from(sample.input.s);
    const n = chars.length;
    const openers = { '(': ')', '[': ']', '{': '}' };
    const pairs = { ')': '(', ']': '[', '}': '{' };
    const frames = [];
    const stack = []; // indices of openers currently on the stack
    const closed = Array(n).fill(false);

    const stackText = () => stack.map((k) => `'${chars[k]}'`).join(' → ');
    const states = (i, extra = {}) => {
      const st = Array(n).fill('idle');
      for (let k = 0; k < n; k++) if (closed[k]) st[k] = 'good';
      for (const k of stack) st[k] = 'window';
      if (i !== null) st[i] = 'active';
      for (const key of Object.keys(extra)) st[Number(key)] = extra[key];
      return st;
    };

    const push = (line, note, { i = null, ch = '—', check = false, v = {}, finalAnswer } = {}) => {
      const topIdx = stack.length ? stack[stack.length - 1] : null;
      const items = stack.map((k, idx) => ({
        v: chars[k],
        state: check && idx === stack.length - 1 ? 'active' : 'window',
      }));
      const frame = {
        line,
        note,
        views: [
          arr('s', chars, states(i)),
          ptrs(n, i === null ? [] : [{ name: 'i', index: i, tone: 'accent' }]),
          stackView('stack', items, 3),
          varsView({
            i: i === null ? '—' : i,
            ch,
            top: topIdx === null ? '—' : `'${chars[topIdx]}'`,
            size: stack.length,
            ...v,
          }),
        ],
      };
      if (finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = finalAnswer;
      }
      frames.push(frame);
    };

    push(
      2,
      "pairs maps each closing bracket to the opener it needs: ')', ']' and '}' look up '(', '[' and '{'.",
      { ch: '—' }
    );
    push(3, 'stack = []: nothing is waiting to be closed yet, and no character has been read.', { ch: '—' });

    for (let i = 0; i < n; i++) {
      const ch = chars[i];
      const chLabel = `'${ch}'`;
      if (openers[ch]) {
        push(5, `ch = ${chLabel} is not in pairs, so it is an opening bracket and takes the push branch.`, {
          i,
          ch: chLabel,
        });
        stack.push(i);
        push(6, `Push ${chLabel} onto the stack (bottom → top: ${stackText()}). It must be closed later.`, {
          i,
          ch: chLabel,
        });
      } else {
        const want = pairs[ch];
        const topIdx = stack.length ? stack[stack.length - 1] : null;
        const top = topIdx === null ? null : chars[topIdx];
        const ok = top !== null && top === want;
        push(8, `${chLabel} is a closer, so look up the opener it needs: pairs['${ch}'] = '${want}'.`, {
          i,
          ch: chLabel,
        });
        push(
          9,
          ok
            ? `Is the stack empty, or is its top something other than '${want}'? No: stack[-1] is '${top}' - they match, so no early False.`
            : `Is the stack empty, or is its top something other than '${want}'? Yes: ${top === null ? 'the stack is empty' : `stack[-1] is '${top}'`} - return False.`,
          { i, ch: chLabel, check: true }
        );
        if (!ok) {
          push(10, `Return False: ${chLabel} at index ${i} cannot be matched.`, {
            i,
            ch: chLabel,
            v: { answer: 'false' },
            finalAnswer: false,
          });
          return frames;
        }
        const popped = stack.pop();
        closed[popped] = true;
        closed[i] = true;
        push(
          11,
          `Pop '${top}': indices ${popped} and ${i} are a matched pair. ${
            stack.length ? `The stack now holds ${stackText()}.` : 'The stack is empty again.'
          }`,
          { i, ch: chLabel, v: {} }
        );
      }
    }

    const lastIdx = n > 0 ? n - 1 : null;
    const lastCh = n > 0 ? `'${chars[n - 1]}'` : '—';
    if (stack.length === 0) {
      push(12, 'The loop is over and the stack is empty, so len(stack) == 0 is True: every opener was closed in the right order.', {
        i: lastIdx,
        ch: lastCh,
        v: { answer: 'true' },
        finalAnswer: true,
      });
    } else {
      push(
        12,
        `The loop is over, but the stack still holds ${stackText()} (${stack.length} unclosed opener${stack.length === 1 ? '' : 's'}), so len(stack) == 0 is False.`,
        { i: lastIdx, ch: lastCh, v: { answer: 'false' }, finalAnswer: false }
      );
    }
    return frames;
  },
  insight:
    'A closing bracket has to match the most recent opener that is still unclosed, and a stack hands you exactly that element in O(1). If a closer arrives when the stack is empty, or its top is a different kind of bracket, nothing later in the string can repair it - so returning False immediately is safe. At the end, every opener must have been popped.',
  ladder: [
    {
      label: 'Repeatedly delete "()", "[]", "{}"',
      complexity: 'O(n²) time · O(n) space',
      note: 'A stack-free trick: keep removing adjacent pairs until nothing changes; each pass rescans the whole string.',
    },
    {
      label: 'Count openers and closers per type',
      complexity: 'O(n) time · O(1) space',
      note: 'Works for a single bracket type; with three types, "([)]" passes every count and is still invalid. Tempting, but wrong.',
    },
    {
      label: 'Stack of openers',
      complexity: 'O(n) time · O(n) space',
      note: 'Push openers, match and pop on closers; each character is pushed and popped at most once.',
    },
  ],
  followUps: [
    {
      q: 'Why return False immediately on a mismatch instead of finishing the scan?',
      a: 'A closer can only pair with the current top of the stack. Once that top is the wrong kind, no later character can change it, so the input is already invalid.',
    },
    {
      q: 'What if there is only one type of bracket?',
      a: 'The stack collapses to a counter: +1 for an opener, -1 for a closer, never negative and zero at the end. With several types, order matters, so you need the stack.',
    },
    {
      q: 'How would you return the matching pairs, not just yes or no?',
      a: 'Store indices on the stack instead of characters and record (open_index, close_index) each time you pop. Every opener is popped once, so all pairs come out in O(n).',
    },
  ],
};

/* ================================================================== */
/* 4. Maximum Subarray — LC 53, Medium, Kadane's algorithm             */
/* ================================================================== */

const maximumSubarray = {
  id: 'maximum-subarray',
  lc: 53,
  title: 'Maximum Subarray',
  shortTitle: 'Maximum Subarray',
  difficulty: 'Medium',
  topics: ['Kadane\'s'],
  structures: ['Array'],
  tags: ['array', 'dynamic programming', 'kadane'],
  statement:
    'Given an array that mixes positive and negative integers, find the largest sum that any non-empty contiguous block of elements can reach.',
  sample: {
    input: { nums: [-2, 1, -3, 4, -1, 2, 1, -5, 4] },
    answer: 6,
    inputText: 'nums = [-2,1,-3,4,-1,2,1,-5,4]',
    answerText: '6  ([4,-1,2,1])',
  },
  expected: 6,
  complexity: { time: 'O(n)', space: 'O(1)' },
  code: [
    'def max_subarray(nums):',
    '    cur = best = nums[0]',
    '    for i in range(1, len(nums)):',
    '        cur = max(nums[i], cur + nums[i])',
    '        best = max(best, cur)',
    '    return best',
  ],
  buildTrace(sample) {
    const nums = sample.input.nums;
    const n = nums.length;
    const frames = [];
    let cur = nums[0];
    let best = nums[0];
    let start = 0;
    let bestStart = 0;
    let bestEnd = 0;
    let curEnd = 0;
    let i = null;

    const paintFrame = () => {
      const st = Array(n).fill('idle');
      fill(st, start, curEnd, 'window');
      fill(st, bestStart, bestEnd, 'good');
      return st;
    };

    const push = (line, note, o = {}) => {
      const frame = {
        line,
        note,
        views: [
          arr('nums', nums, paintFrame()),
          win(n, start, curEnd, 'gold'),
          annot(o.annotText ?? '', o.ax ?? 0, n, o.tone ?? 'accent'),
          varsView({
            i: i === null ? '—' : i,
            cur,
            best,
            answer: '—',
            ...(o.v ?? {}),
          }),
        ],
      };
      if (o.finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = o.finalAnswer;
      }
      frames.push(frame);
    };

    push(2, `Seed both values with the first element: cur = best = nums[0] = ${nums[0]}. The current window is just index 0.`);

    for (let k = 1; k < n; k++) {
      const x = nums[k];
      i = k;
      const prevCur = cur;
      const extendSum = prevCur + x;
      const restart = extendSum < x; // identical to cur < 0, but shown as the max() comparison
      if (restart) {
        cur = x;
        start = k;
      } else {
        cur = extendSum;
      }
      curEnd = k;

      push(
        4,
        restart
          ? `i = ${k}, nums[${k}] = ${x}. Extending gives ${signed(prevCur)} + ${signed(x)} = ${extendSum}, less than ${x} on its own, so the window restarts at index ${k}: cur = ${x}.`
          : extendSum === x
            ? `i = ${k}, nums[${k}] = ${x}. Extending gives ${signed(prevCur)} + ${signed(x)} = ${extendSum}, exactly as good as starting fresh at ${x}, so the window grows to [${start}..${k}]: cur = ${cur}.`
            : `i = ${k}, nums[${k}] = ${x}. Extending gives ${signed(prevCur)} + ${signed(x)} = ${extendSum}, which beats starting fresh at ${x}, so the window grows to [${start}..${k}]: cur = ${cur}.`,
        {
          annotText: restart
            ? `restart at index ${k}: cur = ${x}`
            : `extend: ${signed(prevCur)} + ${signed(x)} = ${cur}`,
          ax: k,
          tone: restart ? 'accent' : 'gold',
        }
      );

      const prevBest = best;
      const improved = cur > prevBest;
      if (improved) {
        best = cur;
        bestStart = start;
        bestEnd = k;
      }
      push(
        5,
        improved
          ? `cur = ${cur} beats best = ${prevBest}, so best becomes ${best}: the new best subarray is [${nums
              .slice(bestStart, bestEnd + 1)
              .join(', ')}] at ${spanText(bestStart, bestEnd)}.`
          : `cur = ${cur} does not beat best = ${best}, so best stays ${best}.`,
        {
          annotText: improved ? `new best: ${best}` : `best stays ${best}`,
          ax: k,
          tone: improved ? 'teal' : 'neutral',
        }
      );
    }

    push(
      6,
      `Return best = ${best}: the subarray [${nums.slice(bestStart, bestEnd + 1).join(', ')}] at ${spanText(bestStart, bestEnd)}.`,
      {
        annotText: `best = ${best} over ${spanText(bestStart, bestEnd)}`,
        ax: Math.floor((bestStart + bestEnd) / 2),
        tone: 'teal',
        v: { answer: String(best) },
        finalAnswer: best,
      }
    );
    return frames;
  },
  insight:
    'Every subarray that ends at index i is either the best subarray ending at i - 1 with nums[i] appended, or nums[i] alone - there is no third option. So one number (cur) describes the best sum ending here, and a second (best) remembers the largest cur ever seen. A negative cur only drags the next element down, which is why restarting beats extending it.',
  ladder: [
    {
      label: 'Check every subarray',
      complexity: 'O(n²) time · O(1) space',
      note: 'Two nested loops adding up each start; fine for a few thousand elements in a timed test.',
    },
    {
      label: 'Divide and conquer',
      complexity: 'O(n log n) time · O(log n) space',
      note: 'Best of the left half, the right half, or a sum crossing the middle; useful when a merge step is part of the story.',
    },
    {
      label: "Kadane's one pass",
      complexity: 'O(n) time · O(1) space',
      note: 'Carry only the best sum ending here and restart whenever cur turns negative; the version traced above.',
    },
  ],
  followUps: [
    {
      q: 'What if every number is negative?',
      a: 'The traced code still works: cur and best are seeded with nums[0], so it returns the single largest element. Seeding with 0 instead would wrongly return 0 for an all-negative array.',
    },
    {
      q: 'How would you return the subarray itself, not just its sum?',
      a: 'Track a start index: when the window restarts at i set start = i, and whenever best improves store best_start = start and best_end = i. The two pointers then delimit the answer.',
    },
    {
      q: 'What if the array is circular?',
      a: 'Either the best block does not wrap (plain Kadane) or it does, and then it equals the total sum minus the smallest subarray sum. Return the larger of the two, guarding the all-negative case.',
    },
  ],
};

/* ================================================================== */
/* 5. Linked List Cycle — LC 141, Easy, Two Pointers                   */
/* ================================================================== */

const linkedListCycle = {
  id: 'linked-list-cycle',
  lc: 141,
  title: 'Linked List Cycle',
  shortTitle: 'Linked List Cycle',
  difficulty: 'Easy',
  topics: ['Two Pointers'],
  structures: ['Linked List'],
  tags: ['linked list', 'two pointers', 'fast and slow'],
  statement:
    'You are given the head of a singly linked list. Decide whether following next pointers from the head ever brings you back to a node you have already visited.',
  sample: {
    input: { values: [1, 2, 3, 4, 5], cycleTo: 2 },
    answer: true,
    inputText: '1 → 2 → 3 → 4 → 5, and 5 links back to 3',
    answerText: 'true',
  },
  expected: true,
  complexity: { time: 'O(n)', space: 'O(1)' },
  code: [
    'def has_cycle(head):',
    '    slow = fast = head',
    '    while fast and fast.next:',
    '        slow = slow.next',
    '        fast = fast.next.next',
    '        if slow is fast:',
    '            return True',
    '    return False',
  ],
  buildTrace(sample) {
    const values = sample.input.values;
    const cycleTo = sample.input.cycleTo ?? null;
    const n = values.length;
    const frames = [];
    const next = (k) => (k === n - 1 ? cycleTo : k + 1);
    let slow = 0;
    let fast = 0;

    // `fast` becomes null when it steps off the end of an acyclic list; the pointer
    // is then simply not drawn and the vars strip reads "None" (as in Python).
    const push = (line, note, o = {}) => {
      const meetNode = o.meet ? slow : null;
      const pointers = [];
      if (slow !== null) pointers.push({ name: 'slow', node: slow, tone: 'teal' });
      if (fast !== null) pointers.push({ name: 'fast', node: fast, tone: 'accent' });
      const frame = {
        line,
        note,
        views: [
          llView(
            values.map((v, k) => ({ v, state: k === meetNode ? 'good' : 'idle' })),
            pointers,
            cycleTo
          ),
          annot(o.annotText ?? '', o.ax ?? 0, n, o.tone ?? 'accent'),
          varsView({
            slow: slow === null ? 'None' : values[slow],
            fast: fast === null ? 'None' : values[fast],
            answer: '—',
            ...(o.v ?? {}),
          }),
        ],
      };
      if (o.finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = o.finalAnswer;
      }
      frames.push(frame);
    };

    push(
      2,
      `slow and fast both start at the head, node ${values[0]} (index 0). If a cycle exists, the faster pointer will eventually lap the slower one.`,
      {
        ax: cycleTo ?? 0,
        annotText: cycleTo === null ? 'the list ends at the last node' : `${values[n - 1]} links back to ${values[cycleTo]} - the list has a cycle`,
      }
    );

    let guard = 0;
    while (guard++ < 4 * n + 4) {
      // `while fast and fast.next:` — either check can fail on an acyclic list.
      if (fast === null) {
        push(8, 'fast is None, so the while condition fails: return False, the list has no cycle.', {
          v: { answer: 'false' },
          finalAnswer: false,
        });
        return frames;
      }
      const afterFast = next(fast);
      if (afterFast === null) {
        push(
          8,
          `fast is on node ${values[fast]} and fast.next is None, so the while condition fails: return False, the list ends at node ${values[fast]} with no cycle.`,
          { v: { answer: 'false' }, finalAnswer: false }
        );
        return frames;
      }

      push(
        3,
        `fast is on node ${values[fast]} and fast.next is node ${values[afterFast]} - not None, so two steps are available.`,
        { ax: fast }
      );

      const prevSlow = slow;
      slow = next(slow);
      push(4, `slow takes one step: ${values[prevSlow]} → ${values[slow]}.`, { ax: slow });

      const prevFast = fast;
      fast = next(afterFast);
      if (fast === null) {
        // fast.next exists, but fast.next.next is None: the second step steps off the list.
        push(5, `fast takes two steps: ${values[prevFast]} → ${values[afterFast]} → None - the second step steps off the end of the list.`, {
          ax: afterFast,
        });
        push(6, `slow is on node ${values[slow]} and fast is None - not the same node, so keep going; the while check comes next.`, {
          ax: slow,
        });
        continue; // the next pass sees fast === null and pushes the return-False frame
      }
      push(5, `fast takes two steps: ${values[prevFast]} → ${values[afterFast]} → ${values[fast]}.`, { ax: fast });

      if (slow === fast) {
        push(
          6,
          `slow and fast are both on node ${values[slow]} (index ${slow}) - they meet inside the cycle, so return True.`,
          { meet: true, ax: slow, annotText: `slow and fast meet at node ${values[slow]} (index ${slow})`, tone: 'teal' }
        );
        push(
          7,
          `Return True: the fast pointer caught the slow one. On a list without a cycle, fast would have reached the end first.`,
          {
            meet: true,
            ax: slow,
            annotText: `meet at node ${values[slow]} (index ${slow})`,
            tone: 'teal',
            v: { answer: 'true' },
            finalAnswer: true,
          }
        );
        return frames;
      }

      push(6, `slow is on node ${values[slow]}, fast is on node ${values[fast]} - not the same node yet, so keep going.`, {
        ax: fast,
      });
    }
    throw new Error('linked-list-cycle: pointers never met - the builder would loop forever');
  },
  insight:
    'If the list has a cycle, a pointer moving two steps for every one step of the other must eventually land on it: inside the cycle the gap between them shrinks by one node per round, so it reaches zero. If there is no cycle, the fast pointer runs off the end first. The positions of two pointers are the entire state, which is why the test needs no set and no mutation.',
  ladder: [
    {
      label: 'Remember every node in a set',
      complexity: 'O(n) time · O(n) space',
      note: 'Walk once and store nodes you have seen; simplest to write, fine when memory is cheap.',
    },
    {
      label: 'Mark each node as visited',
      complexity: 'O(n) time · O(1) space',
      note: 'Flag nodes in place; no extra memory, but it edits the caller\'s list, which many interviewers forbid.',
    },
    {
      label: "Floyd's slow and fast pointers",
      complexity: 'O(n) time · O(1) space',
      note: 'Two speeds, no extra memory and no mutation; the version traced above.',
    },
  ],
  followUps: [
    {
      q: 'Why does the fast pointer take two steps instead of three?',
      a: 'Three can fail: the gap then changes by two each round, and on a cycle of even length an odd gap never reaches zero - fast keeps hopping over slow. Two steps changes the gap by one, which visits every possible gap modulo the cycle length.',
    },
    {
      q: 'How would you find the node where the cycle begins?',
      a: 'After the meeting, put one pointer back at the head and advance both one step at a time; they meet again at the entry node. The fast pointer travelled twice as far, which makes the head-to-entry distance equal to the meeting-point-to-entry distance.',
    },
    {
      q: 'How would you measure the length of the cycle?',
      a: 'Keep one pointer at the meeting node and walk the other around the cycle until it returns to it, counting steps. That count is the cycle length.',
    },
  ],
};

/* ================================================================== */
/* 6. Best Time to Buy and Sell Stock — LC 121, Easy, One Pass         */
/* ================================================================== */

const bestTime = {
  id: 'best-time-to-buy-sell-stock',
  lc: 121,
  title: 'Best Time to Buy and Sell Stock',
  shortTitle: 'Buy & Sell Stock',
  difficulty: 'Easy',
  topics: ['One Pass'],
  structures: ['Array'],
  tags: ['array', 'one pass', 'greedy'],
  statement:
    'You are given the daily price of one stock. Pick one day to buy and a later day to sell and return the largest profit possible; if no profit can be made, return 0.',
  sample: {
    input: { prices: [7, 1, 5, 3, 6, 4] },
    answer: 5,
    inputText: 'prices = [7,1,5,3,6,4]',
    answerText: '5  (buy at 1, sell at 6)',
  },
  expected: 5,
  complexity: { time: 'O(n)', space: 'O(1)' },
  code: [
    'def max_profit(prices):',
    "    min_price = float('inf')",
    '    best = 0',
    '    for i, p in enumerate(prices):',
    '        min_price = min(min_price, p)',
    '        best = max(best, p - min_price)',
    '    return best',
  ],
  buildTrace(sample) {
    const prices = sample.input.prices;
    const n = prices.length;
    const frames = [];
    let minPrice = Infinity;
    let minIdx = -1;
    let best = 0;
    let bestBuy = -1;
    let bestSell = -1;
    let i = null;
    let profit = '—';
    let bestShown = '—';
    let buy = -1;
    let sell = -1;

    const push = (line, note, o = {}) => {
      const st = Array(n).fill('idle');
      const buyAt = o.buy ?? buy;
      const sellAt = o.sell ?? sell;
      if (buyAt >= 0) st[buyAt] = 'good';
      if (sellAt >= 0) st[sellAt] = 'active';
      for (const k of Object.keys(o.cells ?? {})) st[Number(k)] = o.cells[k];
      const items = [];
      if (buyAt >= 0) items.push({ name: 'buy', index: buyAt, tone: 'teal' });
      if (sellAt >= 0) items.push({ name: 'sell', index: sellAt, tone: 'accent' });
      const frame = {
        line,
        note,
        views: [
          arr('prices', prices, st),
          ptrs(n, items),
          varsView({
            i: i === null ? '—' : i,
            p: i === null ? '—' : prices[i],
            min_price: minPrice === Infinity ? '∞' : minPrice,
            profit,
            best: bestShown,
            answer: '—',
            ...(o.v ?? {}),
          }),
        ],
      };
      if (o.finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = o.finalAnswer;
      }
      frames.push(frame);
    };

    push(2, 'min_price starts at ∞: no price has been seen, so there is no cheapest day yet.');
    bestShown = 0;
    push(3, 'best = 0: choosing not to trade is always allowed, so the answer can never go negative.');

    for (let k = 0; k < n; k++) {
      i = k;
      const p = prices[k];
      profit = '—';
      const prevMin = minPrice;
      const newMin = p < minPrice;
      if (newMin) {
        minPrice = p;
        minIdx = k;
      }
      buy = minIdx;
      sell = k;
      push(
        5,
        newMin
          ? `Day i = ${k}, price ${p}: min_price = min(${prevMin === Infinity ? '∞' : prevMin}, ${p}) = ${minPrice} - a new cheapest day, so the buy pointer moves to index ${k}.`
          : `Day i = ${k}, price ${p}: min_price = min(${minPrice}, ${p}) = ${minPrice} - day ${minIdx} is still the cheapest day so far.`,
        { buy: minIdx, sell: k }
      );

      const prevBest = best;
      const gain = p - minPrice;
      profit = gain;
      if (gain > best) {
        best = gain;
        bestBuy = minIdx;
        bestSell = k;
      }
      bestShown = best;
      push(
        6,
        gain > prevBest
          ? `Selling today at ${p} after buying at ${minPrice} earns ${p} - ${minPrice} = ${gain}; best = max(${prevBest}, ${gain}) = ${best}.`
          : `Selling today at ${p} after buying at ${minPrice} earns ${p} - ${minPrice} = ${gain}; best stays ${best}.`,
        { buy: minIdx, sell: k }
      );
    }

    if (bestBuy < 0) {
      // Price never rose above an earlier day: best stayed 0 and no trade is made.
      push(7, `Return best = ${best}: the price never rose above an earlier day, so the best trade is to not trade at all.`, {
        buy: -1,
        sell: -1,
        v: { i: '—', p: '—', profit: '—', answer: String(best) },
        finalAnswer: best,
      });
    } else {
      push(7, `Return best = ${best}: buy on day ${bestBuy} at price ${prices[bestBuy]} and sell on day ${bestSell} at price ${prices[bestSell]}.`, {
        buy: bestBuy,
        sell: bestSell,
        cells: { [bestBuy]: 'good', [bestSell]: 'good' },
        v: { i: '—', p: '—', profit: '—', answer: String(best) },
        finalAnswer: best,
      });
    }
    return frames;
  },
  insight:
    'Once the selling day is fixed, the best buy is simply the cheapest price before it. Sweeping left to right, min_price only ever looks at days already passed, so the rule "buy before you sell" is enforced by construction. One variable remembers the cheapest day so far, the other remembers the best profit, and every index is visited once.',
  ladder: [
    {
      label: 'Try every buy and sell pair',
      complexity: 'O(n²) time · O(1) space',
      note: 'Two nested loops; fine for a few thousand prices and a clear baseline to state first.',
    },
    {
      label: 'Prefix minimum in one pass',
      complexity: 'O(n) time · O(1) space',
      note: 'Update the cheapest price so far, then the best profit ending today; the version traced above.',
    },
    {
      label: 'Max subarray of daily changes',
      complexity: 'O(n) time · O(1) space',
      note: 'Profit equals the best sum of consecutive day-to-day gains; same bound, and it links this problem to Kadane\'s.',
    },
  ],
  followUps: [
    {
      q: 'What if you may complete at most two trades?',
      a: 'Keep four numbers as you scan - buy1, sell1, buy2, sell2 - and update them in that order for every price. Still O(n) time and O(1) space; the generalisation to k trades is O(nk).',
    },
    {
      q: 'What if each transaction carries a fee?',
      a: 'Subtract the fee when you compute the profit for the selling day: best = max(best, p - min_price - fee). Nothing else in the loop changes.',
    },
    {
      q: 'Is it ever better to buy and sell on the same day?',
      a: 'That trade earns 0, and best already starts at 0, so "do nothing" covers it. On a strictly falling price list the answer is correctly 0.',
    },
  ],
};

/* ================================================================== */
/* 7. Search in Rotated Sorted Array — LC 33, Medium, Binary Search    */
/* ================================================================== */

const searchRotated = {
  id: 'search-in-rotated-array',
  lc: 33,
  title: 'Search in Rotated Sorted Array',
  shortTitle: 'Rotated Array Search',
  difficulty: 'Medium',
  topics: ['Binary Search'],
  structures: ['Array'],
  tags: ['array', 'binary search'],
  statement:
    'A strictly increasing array of distinct numbers was rotated at some unknown position. Given a target, return its index, or -1 when it is absent, in O(log n) time.',
  sample: {
    input: { nums: [4, 5, 6, 7, 0, 1, 2], target: 0 },
    answer: 4,
    inputText: 'nums = [4,5,6,7,0,1,2], target = 0',
    answerText: '4',
  },
  expected: 4,
  complexity: { time: 'O(log n)', space: 'O(1)' },
  code: [
    'def search(nums, target):',
    '    l, r = 0, len(nums) - 1',
    '    while l <= r:',
    '        mid = (l + r) // 2',
    '        if nums[mid] == target:',
    '            return mid',
    '        if nums[l] <= nums[mid]:',
    '            if nums[l] <= target < nums[mid]:',
    '                r = mid - 1',
    '            else:',
    '                l = mid + 1',
    '        else:',
    '            if nums[mid] < target <= nums[r]:',
    '                l = mid + 1',
    '            else:',
    '                r = mid - 1',
    '    return -1',
  ],
  buildTrace(sample) {
    const { nums, target } = sample.input;
    const n = nums.length;
    const frames = [];
    let l = 0;
    let r = n - 1;
    let mid = null;

    const push = (line, note, o = {}) => {
      const st = Array(n).fill('idle');
      for (let k = 0; k < n; k++) if (k < l || k > r) st[k] = 'dim';
      if (o.sorted) fill(st, o.sorted[0], o.sorted[1], 'window');
      if (o.found !== undefined) st[o.found] = 'good';
      else if (mid !== null) st[mid] = 'active';
      const items = [
        { name: 'l', index: l, tone: 'teal' },
        { name: 'r', index: r, tone: 'gold' },
      ];
      if (mid !== null) items.push({ name: 'mid', index: mid, tone: 'accent' });
      const frame = {
        line,
        note,
        views: [
          arr('nums', nums, st),
          ptrs(n, items),
          annot(o.annotText ?? '', o.ax ?? 0, n, o.tone ?? 'accent'),
          varsView({
            l,
            r,
            mid: mid === null ? '—' : mid,
            midVal: mid === null ? '—' : nums[mid],
            target,
            answer: '—',
            ...(o.v ?? {}),
          }),
        ],
      };
      if (o.finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = o.finalAnswer;
      }
      frames.push(frame);
    };

    push(2, `l = 0 and r = ${n - 1}: every index is still a candidate for target = ${target}.`, {
      annotText: `searching for ${target}`,
      ax: 0,
      tone: 'neutral',
    });

    let guard = 0;
    while (l <= r && guard++ < 4 * n + 8) {
      mid = Math.floor((l + r) / 2);
      push(4, `mid = (${l} + ${r}) // 2 = ${mid}, and nums[${mid}] = ${nums[mid]}.`, {
        annotText: `mid = ${mid} → ${nums[mid]}`,
        ax: mid,
        tone: 'accent',
      });

      if (nums[mid] === target) {
        push(5, `nums[${mid}] = ${nums[mid]} equals target ${target} - found it.`, {
          found: mid,
          annotText: `found ${target} at index ${mid}`,
          ax: mid,
          tone: 'teal',
        });
        push(6, `Return mid = ${mid}: nums[${mid}] = ${nums[mid]} is the target, so index ${mid} is the answer.`, {
          found: mid,
          annotText: `found ${target} at index ${mid}`,
          ax: mid,
          tone: 'teal',
          v: { answer: String(mid) },
          finalAnswer: mid,
        });
        return frames;
      }

      push(5, `nums[${mid}] = ${nums[mid]} is not target ${target}, so the answer is not at mid.`, {
        annotText: `nums[${mid}] = ${nums[mid]} ≠ ${target}`,
        ax: mid,
        tone: 'accent',
      });

      if (nums[l] <= nums[mid]) {
        const span = [l, mid];
        const label = l === mid ? `index ${l} alone is sorted` : `indices ${l}-${mid} are sorted`;
        push(
          7,
          `nums[l] = ${nums[l]} <= nums[mid] = ${nums[mid]}, so the left part is sorted: ${label}.`,
          { sorted: span, annotText: `left half ${l}-${mid} sorted`, ax: Math.floor((l + mid) / 2), tone: 'gold' }
        );
        const inLeft = nums[l] <= target && target < nums[mid];
        push(
          8,
          inLeft
            ? `Is target ${target} inside [nums[l], nums[mid]) = [${nums[l]}, ${nums[mid]})? Yes: ${nums[l]} <= ${target} < ${nums[mid]}, so it can only be in ${l}-${mid - 1}.`
            : `Is target ${target} inside [nums[l], nums[mid]) = [${nums[l]}, ${nums[mid]})? No: ${target} is outside that range, so the sorted left half cannot hold it.`,
          {
            sorted: span,
            annotText: inLeft
              ? `${target} ∈ [${nums[l]}, ${nums[mid]}) → go left`
              : `${target} ∉ [${nums[l]}, ${nums[mid]}) → go right`,
            ax: Math.floor((l + mid) / 2),
            tone: inLeft ? 'teal' : 'accent',
          }
        );
        if (inLeft) {
          const oldR = r;
          r = mid - 1;
          push(9, `Set r = mid - 1 = ${r}: keep the sorted left part, and discard index ${mid} and everything above it (l = ${l}, r was ${oldR}).`, {
            annotText: `keep ${l}-${r} · discard ${mid}-${oldR}`,
            ax: Math.floor((l + r) / 2),
            tone: 'teal',
          });
        } else {
          const oldL = l;
          l = mid + 1;
          push(11, `Set l = mid + 1 = ${l}: the sorted left half cannot hold ${target}, so discard ${spanText(oldL, mid)}.`, {
            annotText: `discard ${oldL}-${mid}`,
            ax: Math.floor((oldL + mid) / 2),
            tone: 'accent',
          });
        }
      } else {
        const span = [mid, r];
        push(
          13,
          `nums[l] = ${nums[l]} > nums[mid] = ${nums[mid]}, so the rotation point is in the left part and the right part ${mid}-${r} is sorted.`,
          { sorted: span, annotText: `right half ${mid}-${r} sorted`, ax: Math.floor((mid + r) / 2), tone: 'gold' }
        );
        const inRight = nums[mid] < target && target <= nums[r];
        if (inRight) {
          l = mid + 1;
          push(14, `target ${target} lies in (nums[mid], nums[r]] = (${nums[mid]}, ${nums[r]}], so set l = mid + 1 = ${l} and keep the sorted right part.`, {
            sorted: span,
            annotText: `${nums[mid]} < ${target} <= ${nums[r]} → go right`,
            ax: Math.floor((mid + r) / 2),
            tone: 'teal',
          });
        } else {
          // Capture the old range before r moves: the note and annotation must describe
          // the bounds (mid, oldR] that were tested, not the shrunken range.
          const oldR = r;
          const rightEnd = nums[oldR];
          r = mid - 1;
          push(16, `The sorted right part spans (nums[mid], nums[r]] = (${nums[mid]}, ${rightEnd}], and target ${target} is not inside it, so set r = mid - 1 = ${r} and discard ${spanText(mid, oldR)}.`, {
            annotText: `discard ${mid}-${oldR}`,
            ax: Math.floor((mid + oldR) / 2),
            tone: 'accent',
          });
        }
      }
    }
    push(17, `l = ${l} is now greater than r = ${r}: the range is empty, so ${target} is not in the array. Return -1.`, {
      annotText: 'range is empty → not found',
      ax: 0,
      tone: 'neutral',
      v: { answer: '-1' },
      finalAnswer: -1,
    });
    return frames;
  },
  insight:
    'A rotated sorted array is two sorted runs glued together. Comparing nums[mid] with nums[l] tells you which run mid sits in, and therefore which half - [l..mid] or [mid..r] - is sorted. Inside a sorted half a single comparison decides whether target can be in it, so the other half can be thrown away. The kept range still contains target if it was in the array, and it halves every round.',
  ladder: [
    {
      label: 'Linear scan',
      complexity: 'O(n) time · O(1) space',
      note: 'Check every index; fine for n up to about 10⁴ and a sanity baseline before writing the binary search.',
    },
    {
      label: 'Find the rotation point, then binary search',
      complexity: 'O(log n) time · O(1) space',
      note: 'Locate the pivot first, then search the correct sorted half; two simple searches, fewer tangled branches.',
    },
    {
      label: 'One binary search with a sorted-half test',
      complexity: 'O(log n) time · O(1) space',
      note: 'At every mid decide which half is sorted and whether target is inside it; the version traced above.',
    },
  ],
  followUps: [
    {
      q: 'What if duplicates are allowed?',
      a: 'When nums[l] == nums[mid] == nums[r] the sorted-half test tells you nothing, so shrink both ends by one and continue. Plain binary search is impossible; the worst case degrades to O(n) on inputs like [1,1,1,2,1].',
    },
    {
      q: 'How do you compute mid without overflow?',
      a: 'In Python nothing can overflow, but in Java or C++ write mid = l + (r - l) // 2. It is the same middle index without ever forming l + r, which can exceed a 32-bit int.',
    },
    {
      q: 'Why is target guaranteed to be found if it is present?',
      a: 'The invariant: a half is only discarded when it is sorted and provably cannot contain target. So if target started inside [l, r] it stays inside, the range strictly shrinks, and the loop can only end by landing on target or emptying the range.',
    },
  ],
};

/* ================================================================== */
/* 8. House Robber — LC 198, Medium, Dynamic Programming               */
/* ================================================================== */

const houseRobber = {
  id: 'house-robber',
  lc: 198,
  title: 'House Robber',
  shortTitle: 'House Robber',
  difficulty: 'Medium',
  topics: ['Dynamic Programming'],
  structures: ['Array'],
  tags: ['array', 'dynamic programming'],
  statement:
    'Each house on a street holds some money, and robbing two neighbouring houses sets off the alarm. Return the largest amount you can collect without ever taking two adjacent houses.',
  sample: {
    input: { nums: [2, 7, 9, 3, 1] },
    answer: 12,
    inputText: 'nums = [2,7,9,3,1]',
    answerText: '12  (2 + 9 + 1)',
  },
  expected: 12,
  complexity: { time: 'O(n)', space: 'O(1)' },
  code: [
    'def rob(nums):',
    '    prev2, prev1 = 0, 0',
    '    for i, x in enumerate(nums):',
    '        take = prev2 + x',
    '        skip = prev1',
    '        prev2, prev1 = prev1, max(take, skip)',
    '    return prev1',
  ],
  buildTrace(sample) {
    const nums = sample.input.nums;
    const n = nums.length;
    const frames = [];
    let prev2 = 0;
    let prev1 = 0;
    let set2 = []; // houses contributing to prev2
    let set1 = []; // houses contributing to prev1
    let i = null;
    let dTake = '—';
    let dSkip = '—';

    const push = (line, note, o = {}) => {
      const st = Array(n).fill('idle');
      for (const k of set1) st[k] = 'good';
      if ((line === 4 || line === 5) && i !== null) st[i] = 'active';
      const frame = {
        line,
        note,
        views: [
          arr('nums', nums, st),
          annot(o.annotText ?? '', o.ax ?? 0, n, o.tone ?? 'accent'),
          varsView({
            i: i === null ? '—' : i,
            x: i === null ? '—' : nums[i],
            prev2,
            prev1,
            take: dTake,
            skip: dSkip,
            ...(o.v ?? {}),
          }),
        ],
      };
      if (o.finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = o.finalAnswer;
      }
      frames.push(frame);
    };

    push(2, 'prev2 = 0 and prev1 = 0: with no houses considered yet, the best loot is 0 for both "two back" and "one back".');

    for (let k = 0; k < n; k++) {
      i = k;
      const x = nums[k];
      dTake = '—';
      dSkip = '—';

      const take = prev2 + x;
      dTake = take;
      push(4, `House ${k} holds ${x}. Robbing it adds x to the best loot that stops two houses back: take = prev2 + x = ${prev2} + ${x} = ${take}.`, {
        annotText: `rob: prev2 + x = ${prev2} + ${x} = ${take}`,
        ax: k,
        tone: 'accent',
      });

      const skip = prev1;
      dSkip = skip;
      push(5, `Skipping house ${k} leaves skip = prev1 = ${skip}, the best loot from the first ${k} house${k === 1 ? '' : 's'}.`, {
        annotText: `skip: prev1 = ${skip}`,
        ax: k,
        tone: 'gold',
      });

      const takeWins = take > skip;
      const oldPrev1 = prev1;
      const newPrev1 = takeWins ? take : skip;
      const newSet1 = takeWins ? [...set2, k] : set1;
      prev2 = prev1;
      set2 = set1;
      prev1 = newPrev1;
      set1 = newSet1;

      push(
        6,
        takeWins
          ? `take = ${take} beats skip = ${skip}, so prev1 becomes ${newPrev1} (rob house ${k} on top of the best from two houses back) and prev2 takes the old prev1, ${oldPrev1}.`
          : `skip = ${skip} is at least take = ${take}, so prev1 stays ${newPrev1} (house ${k} is left alone) and prev2 takes the old prev1, ${oldPrev1}.`,
        {
          annotText: takeWins
            ? `rob: ${take} > ${skip} → prev1 = ${take}`
            : `skip: ${skip} ≥ ${take} → prev1 = ${skip}`,
          ax: k,
          tone: takeWins ? 'teal' : 'gold',
        }
      );
    }

    const picked = set1.map((k) => nums[k]);
    if (set1.length === 0) {
      // All houses hold 0 (or less): skipping always tied, so nothing was ever taken.
      push(7, `Return prev1 = ${prev1}: no house adds anything to the loot, so nothing is robbed and the answer is ${prev1}.`, {
        annotText: `answer: rob nothing → ${prev1}`,
        ax: 0,
        tone: 'teal',
        v: { answer: String(prev1) },
        finalAnswer: prev1,
      });
    } else {
      push(7, `Return prev1 = ${prev1}: robbing houses ${set1.join(', ')} collects ${picked.join(' + ')} = ${prev1}.`, {
        annotText: `answer: ${picked.join(' + ')} = ${prev1}`,
        ax: set1[Math.floor((set1.length - 1) / 2)],
        tone: 'teal',
        v: { answer: String(prev1) },
        finalAnswer: prev1,
      });
    }
    return frames;
  },
  insight:
    'Let best(i) be the most money obtainable from houses 0..i. House i has only two endings: skip it, leaving best(i - 1), or rob it, which forbids house i - 1 and leaves best(i - 2) + nums[i]. Since best(i) reads only the two previous values, the whole table collapses into two variables - that collapse is the dynamic-programming insight, not the loop.',
  ladder: [
    {
      label: 'Recursive rob-or-skip',
      complexity: 'O(2ⁿ) time · O(n) stack',
      note: 'Every house branches two ways; fine for n up to about 25 to show the recurrence, hopeless beyond.',
    },
    {
      label: 'Array or memoised DP',
      complexity: 'O(n) time · O(n) space',
      note: 'Cache best(i) for every i; clear to explain and easy to debug, and the version to keep if you must reconstruct the choices.',
    },
    {
      label: 'Two rolling variables',
      complexity: 'O(n) time · O(1) space',
      note: 'Only best(i - 1) and best(i - 2) are ever read, so two variables replace the table; the version traced above.',
    },
  ],
  followUps: [
    {
      q: 'How would you recover which houses were robbed?',
      a: 'Keep the whole DP array and walk back from the last index: if best(i) equals best(i - 1) you skipped house i, otherwise you robbed it and jump to i - 2. Reversing the collected indices gives the answer.',
    },
    {
      q: 'What if the houses are arranged in a circle?',
      a: 'The first and last houses cannot both be robbed, so the answer is max(rob(nums[0..n-2]), rob(nums[1..n-1])). The same linear function solves both halves.',
    },
    {
      q: 'Is the greedy "rob every other house" good enough?',
      a: 'No. On [2,7,9,3,1], robbing the odd positions takes 7 + 3 = 10, while 2 + 9 + 1 = 12 is best. A tempting house can block two better ones, which is exactly why the DP compares take and skip at every index.',
    },
  ],
};

/* ================================================================== */
/* 9. Product of Array Except Self — LC 238, Medium, Prefix & Suffix   */
/* ================================================================== */

const productExceptSelf = {
  id: 'product-except-self',
  lc: 238,
  title: 'Product of Array Except Self',
  shortTitle: 'Product Except Self',
  difficulty: 'Medium',
  topics: ['Prefix & Suffix'],
  structures: ['Array'],
  tags: ['array', 'prefix products'],
  statement:
    'Given an array of integers, build a new array where each position holds the product of every original element except itself. Solve it without division and in O(n) time.',
  sample: {
    input: { nums: [1, 2, 3, 4] },
    answer: [24, 12, 8, 6],
    inputText: 'nums = [1,2,3,4]',
    answerText: '[24, 12, 8, 6]',
  },
  expected: [24, 12, 8, 6],
  complexity: { time: 'O(n)', space: 'O(1) extra' },
  code: [
    'def product_except_self(nums):',
    '    n = len(nums)',
    '    out = [1] * n',
    '    prefix = 1',
    '    for i in range(n):',
    '        out[i] = prefix',
    '        prefix *= nums[i]',
    '    suffix = 1',
    '    for i in range(n - 1, -1, -1):',
    '        out[i] *= suffix',
    '        suffix *= nums[i]',
    '    return out',
  ],
  buildTrace(sample) {
    const nums = sample.input.nums;
    const n = nums.length;
    const frames = [];
    const out = Array(n).fill(1);
    let prefix = 1;
    let suffix = 1;
    let prefixShown = '—';
    let suffixShown = '—';
    let i = null;
    let cellOut = '—';
    let phase = 'init'; // 'init' | 'left' | 'mid' | 'right' | 'done'

    const push = (line, note, o = {}) => {
      const numsSt = Array(n).fill('idle');
      const outSt = Array(n).fill('idle');
      if (phase === 'left' && i !== null) {
        fill(numsSt, 0, i - 1, 'good');
        numsSt[i] = 'active';
        fill(outSt, 0, i - 1, 'window');
        outSt[i] = o.afterStep ? 'window' : 'active';
      } else if (phase === 'mid') {
        fill(numsSt, 0, n - 1, 'good');
        fill(outSt, 0, n - 1, 'window');
      } else if (phase === 'right' && i !== null) {
        if (o.numsActive) {
          fill(numsSt, 0, i - 1, 'good');
          fill(numsSt, i + 1, n - 1, 'good');
          numsSt[i] = 'active';
        } else {
          fill(numsSt, 0, n - 1, 'good');
        }
        fill(outSt, 0, i - 1, 'window');
        fill(outSt, i, n - 1, 'good');
      } else if (phase === 'done') {
        fill(numsSt, 0, n - 1, 'good');
        fill(outSt, 0, n - 1, 'good');
      }
      for (const key of Object.keys(o.nums ?? {})) numsSt[Number(key)] = o.nums[key];
      for (const key of Object.keys(o.out ?? {})) outSt[Number(key)] = o.out[key];

      const frame = {
        line,
        note,
        views: [
          arr('nums', nums, numsSt),
          arr('out', out, outSt),
          ptrs(n, i === null ? [] : [{ name: 'i', index: i, tone: 'accent' }]),
          annot(o.annotText ?? '', o.ax ?? 0, n, o.tone ?? 'accent'),
          varsView({
            i: i === null ? '—' : i,
            prefix: prefixShown,
            suffix: suffixShown,
            'out[i]': cellOut,
            answer: '—',
            ...(o.v ?? {}),
          }),
        ],
      };
      if (o.finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = o.finalAnswer;
      }
      frames.push(frame);
    };

    push(2, `n = len(nums) = ${n}: the left pass and the right pass will each visit all ${n} indices once.`);
    push(3, `out starts as [${out.join(', ')}]: one placeholder slot per index.`);
    prefixShown = 1;
    push(4, 'prefix = 1: the running product of everything to the left of the current index starts as the empty product.');

    // Left pass: out[i] = product of nums[0..i-1]
    phase = 'left';
    for (let k = 0; k < n; k++) {
      i = k;
      const x = nums[k];
      out[k] = prefix;
      cellOut = out[k];
      push(
        6,
        `i = ${k}: write out[${k}] = prefix = ${prefix} - the product of the ${k} element${k === 1 ? '' : 's'} to the left of index ${k}.`,
        { annotText: `out[${k}] = prefix = ${prefix}`, ax: k, tone: 'gold' }
      );
      const prevPrefix = prefix;
      prefix *= x;
      prefixShown = prefix;
      push(7, `prefix = prefix × nums[${k}] = ${prevPrefix} × ${x} = ${prefix}.`, {
        annotText: `prefix = ${prevPrefix} × ${x} = ${prefix}`,
        ax: k,
        tone: 'gold',
        afterStep: true,
      });
      prefixShown = prefix;
    }

    phase = 'mid';
    i = null;
    cellOut = '—';
    suffixShown = 1;
    push(
      8,
      `The left pass is done: out = [${out.join(', ')}] holds prefix products and prefix = ${prefix} is the product of the whole array. Now suffix = 1 starts the right pass.`,
      { ax: 0, tone: 'neutral' }
    );

    // Right pass: out[i] *= product of nums[i+1..n-1]
    phase = 'right';
    for (let k = n - 1; k >= 0; k--) {
      i = k;
      const x = nums[k];
      const prevOut = out[k];
      out[k] = out[k] * suffix;
      cellOut = out[k];
      push(
        10,
        `i = ${k}: out[${k}] = ${prevOut} × suffix ${suffix} = ${out[k]} - the prefix product times everything to the right of index ${k}.`,
        { annotText: `out[${k}] = ${prevOut} × ${suffix} = ${out[k]}`, ax: k, tone: 'teal', numsActive: true }
      );
      const prevSuffix = suffix;
      suffix *= x;
      suffixShown = suffix;
      push(11, `suffix = suffix × nums[${k}] = ${prevSuffix} × ${x} = ${suffix}.`, {
        annotText: `suffix = ${prevSuffix} × ${x} = ${suffix}`,
        ax: k,
        tone: 'gold',
        numsActive: false,
      });
    }

    phase = 'done';
    i = null;
    cellOut = '—';
    push(12, `Return out = [${out.join(', ')}]: each slot is the product of every element other than itself.`, {
      annotText: `out = [${out.join(', ')}]`,
      ax: 1,
      tone: 'teal',
      v: { prefix: '—', suffix: '—', answer: `[${out.join(', ')}]` },
      finalAnswer: out.slice(),
    });
    return frames;
  },
  insight:
    'The answer for index i is (product of everything left of i) × (product of everything right of i). A left-to-right sweep writes the left product straight into out[i]; a right-to-left sweep multiplies in the right product, keeping the running suffix in one variable. No division is ever needed, so zeros need no special case - and reusing out as the prefix table is what keeps the extra space at O(1).',
  ladder: [
    {
      label: 'Multiply everything, then divide by nums[i]',
      complexity: 'O(n) time · O(1) space',
      note: 'Shortest to write, but the problem forbids division and it breaks the moment a zero appears.',
    },
    {
      label: 'Prefix array plus suffix array',
      complexity: 'O(n) time · O(n) space',
      note: 'Build two helper arrays and multiply them per index; easy to follow, costs 2n extra slots.',
    },
    {
      label: 'Two passes into the output array',
      complexity: 'O(n) time · O(1) extra space',
      note: 'Store prefix products in out, then fold the suffix in from the right; only the output array is allocated. Traced above.',
    },
  ],
  followUps: [
    {
      q: 'If division were allowed, how would zeros break it?',
      a: 'Count the zeros. None: divide the total product by nums[i]. One: every answer is 0 except at the zero\'s own index, which gets the product of the rest. Two or more: every answer is 0. The prefix-and-suffix code needs none of these cases.',
    },
    {
      q: 'Why start prefix and suffix at 1 instead of 0?',
      a: '1 is the identity for multiplication: multiplying by it changes nothing. That single choice makes the edge indices come out right - index 0 has an empty left product, and index n - 1 an empty right product - without any extra branches.',
    },
    {
      q: 'Inside the right pass, does it matter whether out[i] *= suffix runs before suffix *= nums[i]?',
      a: 'Yes. suffix must hold the product of elements strictly to the right of i when it multiplies out[i]. Updating suffix afterwards keeps nums[i] out of its own answer; swapping the two lines would include it.',
    },
  ],
};

/* ================================================================== */
/* 10. Merge Intervals — LC 56, Medium, Sort & Sweep                    */
/* ================================================================== */

const mergeIntervals = {
  id: 'merge-intervals',
  lc: 56,
  title: 'Merge Intervals',
  shortTitle: 'Merge Intervals',
  difficulty: 'Medium',
  topics: ['Sort & Sweep'],
  structures: ['Array'],
  tags: ['array', 'sorting', 'intervals'],
  statement:
    'Given a list of [start, end] intervals, combine every pair that overlaps (or touches) and return the disjoint intervals that remain, in sorted order.',
  sample: {
    input: { intervals: [[1, 3], [2, 6], [8, 10], [15, 18]] },
    answer: [[1, 6], [8, 10], [15, 18]],
    inputText: 'intervals = [[1,3],[2,6],[8,10],[15,18]]',
    answerText: '[[1, 6], [8, 10], [15, 18]]',
  },
  expected: [[1, 6], [8, 10], [15, 18]],
  complexity: { time: 'O(n log n)', space: 'O(n)' },
  code: [
    'def merge(intervals):',
    '    intervals.sort(key=lambda x: x[0])',
    '    out = []',
    '    for start, end in intervals:',
    '        if out and start <= out[-1][1]:',
    '            out[-1][1] = max(out[-1][1], end)',
    '        else:',
    '            out.append([start, end])',
    '    return out',
  ],
  buildTrace(sample) {
    const sorted = sample.input.intervals
      .map((pair) => [pair[0], pair[1]])
      .sort((a, b) => a[0] - b[0]);
    const min = Math.min(...sorted.map((p) => p[0]));
    const max = Math.max(...sorted.map((p) => p[1]));
    const frames = [];
    const out = [];
    let startShown = '—';
    let endShown = '—';
    let lastEndShown = '—';

    const fmtOut = (list) => `[${list.map(iv).join(', ')}]`;
    const outRows = (list, stateForLast = 'merged') =>
      list.map((p, idx) => ({
        start: p[0],
        end: p[1],
        state: idx === list.length - 1 ? stateForLast : 'merged',
      }));
    const incomingRow = (s, e) => ({ start: s, end: e, state: 'incoming' });

    const push = (line, note, o = {}) => {
      const frame = {
        line,
        note,
        views: [
          barsView(min, max, o.rows ?? [], o.caption ?? '', sorted.length),
          varsView({
            start: startShown,
            end: endShown,
            last_end: lastEndShown,
            out: fmtOut(out),
            answer: '—',
            ...(o.v ?? {}),
          }),
        ],
      };
      if (o.finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = o.finalAnswer;
      }
      frames.push(frame);
    };

    const alreadySorted = sample.input.intervals.every((pair, idx, all) => idx === 0 || all[idx - 1][0] <= pair[0]);
    push(
      2,
      `Sort the intervals by start: ${sorted.map(iv).join(', ')}. ` +
        (alreadySorted
          ? 'They are already in order here, but the sweep depends on it.'
          : 'The input was not in order, so this sort is what makes the one-pass sweep safe.'),
      {
        rows: sorted.map((p) => ({ start: p[0], end: p[1], state: 'idle' })),
        caption: 'sorted by start',
      }
    );
    push(3, 'out = []: no interval has been merged yet.', { rows: [], caption: 'out is empty' });

    for (const [start, end] of sorted) {
      startShown = start;
      endShown = end;
      const hasLast = out.length > 0;
      const last = hasLast ? out[out.length - 1] : null;
      const lastEnd = hasLast ? last[1] : null;
      lastEndShown = hasLast ? lastEnd : '—';
      const overlaps = hasLast && start <= lastEnd;

      if (!hasLast) {
        push(5, `Next interval ${iv([start, end])}: out is empty, so there is nothing to compare against and the condition is false.`, {
          rows: [incomingRow(start, end)],
          caption: 'out is empty → no overlap check',
        });
      } else {
        push(
          5,
          overlaps
            ? `Next interval ${iv([start, end])}: start = ${start} <= last_end = ${lastEnd}, so it overlaps the last merged interval ${iv(last)}.`
            : `Next interval ${iv([start, end])}: start = ${start} > last_end = ${lastEnd}, so it begins after the last merged interval ends - no overlap.`,
          {
            rows: [...outRows(out, 'window'), incomingRow(start, end)],
            caption: overlaps ? `${start} ≤ ${lastEnd} → overlap` : `${start} > ${lastEnd} → gap`,
          }
        );
      }

      if (overlaps) {
        const oldEnd = last[1];
        last[1] = Math.max(last[1], end);
        lastEndShown = last[1];
        push(
          6,
          `Extend the last merged interval: last_end = max(${oldEnd}, ${end}) = ${last[1]}, so ${iv([last[0], oldEnd])} becomes ${iv(last)}. out = ${fmtOut(out)}.`,
          {
            rows: outRows(out, 'merged'),
            caption: `max(${oldEnd}, ${end}) = ${last[1]} → ${iv(last)}`,
          }
        );
      } else {
        out.push([start, end]);
        lastEndShown = out[out.length - 1][1];
        push(8, `Append ${iv([start, end])} as a new merged interval. out = ${fmtOut(out)}.`, {
          rows: outRows(out, 'merged'),
          caption: `append ${iv([start, end])}`,
        });
      }
    }

    const mergedWord = out.length === 1 ? 'interval' : 'intervals';
    push(9, `Return out = ${fmtOut(out)}: ${out.length} merged ${mergedWord}.`, {
      rows: outRows(out, 'merged'),
      caption: `${out.length} merged ${mergedWord}`,
      v: { start: '—', end: '—', last_end: '—', answer: fmtOut(out) },
      finalAnswer: out.map((p) => [p[0], p[1]]),
    });
    return frames;
  },
  insight:
    'Once the intervals are sorted by start, any interval that overlaps a merged block must overlap its last piece: if its start is at or before that piece\'s end it extends the block, and if not, everything still to come starts even later, so the block can never grow again. That one comparison is why the sweep needs no lookahead.',
  ladder: [
    {
      label: 'Compare every pair and merge repeatedly',
      complexity: 'O(n²) time · O(n) space',
      note: 'Fine for a few dozen intervals, and a reasonable first sentence before you say "sort first".',
    },
    {
      label: 'Sort, then sweep against the last merged interval',
      complexity: 'O(n log n) time · O(n) space',
      note: 'One pass after sorting; only the most recent merged interval is ever compared. Traced above.',
    },
    {
      label: 'Sweep start and end events with a counter',
      complexity: 'O(n log n) time · O(n) space',
      note: 'Same bound, different lens: sort starts and ends and track how many intervals are open - the tool you want for "maximum overlap" too.',
    },
  ],
  followUps: [
    {
      q: 'What if two intervals only touch, like [1,3] and [3,5]?',
      a: 'With start <= last_end they merge into [1,5], which is what the traced code does. Change it to a strict < if touching should stay separate, for example for bookings that must not share an endpoint.',
    },
    {
      q: 'How would you answer "how many rooms do I need" for the same intervals?',
      a: 'Sweep the starts and ends as two sorted lists: each start takes a room, each end frees one, and the largest number held at once is the answer. Same O(n log n) time, no merging needed.',
    },
    {
      q: 'Can you merge intervals as they arrive online?',
      a: 'Keep the merged list sorted by start. For a new interval, binary-search the first merged interval whose end reaches its start, absorb every neighbour it overlaps or touches, and splice the result in - O(log n) to locate, O(n) for the splice.',
    },
  ],
};

/* ================================================================== */
/* 11. Valid Anagram — LC 242, Easy, Hash Map                          */
/* ================================================================== */

const validAnagram = {
  id: 'valid-anagram',
  lc: 242,
  title: 'Valid Anagram',
  shortTitle: 'Valid Anagram',
  difficulty: 'Easy',
  topics: ['Hash Map'],
  structures: ['String', 'Hash Table'],
  tags: ['string', 'hash map', 'counting'],
  statement:
    'Given two strings, decide whether one is an anagram of the other: every character in the first appears in the second exactly as many times, in any order.',
  sample: {
    input: { s: 'anagram', t: 'nagaram' },
    answer: true,
    inputText: 's = "anagram", t = "nagaram"',
    answerText: 'true',
  },
  expected: true,
  complexity: { time: 'O(n)', space: 'O(1)' },
  code: [
    'def is_anagram(s, t):',
    '    if len(s) != len(t):',
    '        return False',
    '    count = {}',
    '    for ch in s:',
    '        count[ch] = count.get(ch, 0) + 1',
    '    for ch in t:',
    '        count[ch] = count.get(ch, 0) - 1',
    '        if count[ch] < 0:',
    '            return False',
    '    return True',
  ],
  buildTrace(sample) {
    const sChars = Array.from(sample.input.s);
    const tChars = Array.from(sample.input.t);
    const n = sChars.length;
    const m = tChars.length;
    const len = Math.max(n, m, 1); // both lanes share one width; shorter strings are padded
    const frames = [];
    const count = {};
    const sStates = Array.from({ length: len }, (_, i) => (i < n ? 'idle' : 'dim'));
    const tStates = Array.from({ length: len }, (_, i) => (i < m ? 'idle' : 'dim'));
    const sCells = Array.from({ length: len }, (_, i) => (i < n ? sChars[i] : '·'));
    const tCells = Array.from({ length: len }, (_, i) => (i < m ? tChars[i] : '·'));
    const fmtS = JSON.stringify(sample.input.s);
    const fmtT = JSON.stringify(sample.input.t);

    const push = (line, note, o = {}) => {
      const frame = {
        line,
        note,
        views: [
          arr('s', sCells, sStates),
          arr('t', tCells, tStates),
          ptrs(len, o.i == null ? [] : [{ name: 'i', index: o.i, tone: 'accent' }]),
          mapView(
            'count',
            Object.entries(count).map(([k, v]) => ({ k, v, state: (o.mapStates ?? {})[k] ?? 'idle' }))
          ),
          varsView({
            pass: o.pass ?? '—',
            i: o.i == null ? '—' : o.i,
            ch: o.ch ?? '—',
            answer: '—',
            ...(o.v ?? {}),
          }),
        ],
      };
      if (o.finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = o.finalAnswer;
      }
      frames.push(frame);
    };

    if (n !== m) {
      push(2, `len(s) = ${n} and len(t) = ${m} differ, so the two strings cannot use the same characters the same number of times.`);
      push(3, `Return False at once: ${fmtS} and ${fmtT} cannot be anagrams because their lengths differ.`, {
        v: { answer: 'false' },
        finalAnswer: false,
      });
      return frames;
    }

    push(2, `len(s) = ${n} equals len(t) = ${m}, so the length check passes and counting can start.`);
    push(4, 'count = {}: no character has been counted yet; the map will hold s minus t for each letter.');

    for (let i = 0; i < n; i++) {
      const ch = sChars[i];
      sStates[i] = 'active';
      push(5, `Read s[${i}] = '${ch}' and add one to its running total.`, { pass: 1, i, ch });
      const before = count[ch] ?? 0;
      count[ch] = before + 1;
      sStates[i] = 'good';
      push(6, `count['${ch}'] = ${before} + 1 = ${count[ch]}: '${ch}' has now appeared ${count[ch]} time${count[ch] === 1 ? '' : 's'} in s.`, {
        pass: 1,
        i,
        ch,
        mapStates: { [ch]: 'active' },
      });
    }

    for (let i = 0; i < m; i++) {
      const ch = tChars[i];
      tStates[i] = 'active';
      push(7, `Read t[${i}] = '${ch}' and spend one from its running total.`, { pass: 2, i, ch });
      const before = count[ch] ?? 0;
      count[ch] = before - 1;
      if (count[ch] < 0) {
        push(8, `count['${ch}'] = ${before} - 1 = ${count[ch]} - t uses '${ch}' more often than s does.`, {
          pass: 2,
          i,
          ch,
          mapStates: { [ch]: 'bad' },
        });
        tStates[i] = 'bad';
        push(9, `count['${ch}'] = ${count[ch]} is below 0, so the balance is broken and no later character can repair it.`, {
          pass: 2,
          i,
          ch,
          mapStates: { [ch]: 'bad' },
        });
        push(10, `Return False: ${fmtT} has an extra '${ch}' that ${fmtS} cannot match.`, {
          pass: 2,
          i,
          ch,
          mapStates: { [ch]: 'bad' },
          v: { answer: 'false' },
          finalAnswer: false,
        });
        return frames;
      }
      tStates[i] = 'good';
      push(8, `count['${ch}'] = ${before} - 1 = ${count[ch]}, which is not negative, so the balance for '${ch}' is ${count[ch]}.`, {
        pass: 2,
        i,
        ch,
        mapStates: { [ch]: count[ch] === 0 ? 'good' : 'active' },
      });
    }

    push(11, `Both passes are done, every count is 0 and none went negative: return True - ${fmtS} and ${fmtT} are anagrams.`, {
      mapStates: Object.fromEntries(Object.keys(count).map((k) => [k, 'good'])),
      v: { answer: 'true' },
      finalAnswer: true,
    });
    return frames;
  },
  insight:
    'Equal length plus a balance map is the whole test. Pass one stores how many times each character occurs in s; pass two subtracts each character of t. A count below zero means t used a character more often than s ever supplied it, which no later character can fix. When the second pass finishes without that happening, equal lengths force every remaining count to be zero, so the two strings are anagrams.',
  ladder: [
    {
      label: 'Sort both strings and compare',
      complexity: 'O(n log n) time · O(n) space',
      note: 'Two sorted copies line up character by character when the strings are anagrams; short and obviously correct, but sorting dominates.',
    },
    {
      label: 'Count both strings in two maps',
      complexity: 'O(n) time · O(1) space',
      note: 'Tally s and t separately, then compare the two maps; linear, but walks the strings twice and keeps two tables.',
    },
    {
      label: 'One balance map, add from s and subtract from t',
      complexity: 'O(n) time · O(1) space',
      note: 'One map, one pass per string; a negative count fails early. With a fixed alphabet the map has at most 26 keys. Traced above.',
    },
  ],
  followUps: [
    {
      q: 'Why compare the lengths before doing any counting?',
      a: 'Anagrams have the same multiset of characters, so they must have the same length. Checking that first rejects impossible pairs in O(1) and guarantees every positive count is cancelled by the end of the second pass.',
    },
    {
      q: 'Could an array of 26 counters replace the map?',
      a: 'Yes for lowercase English letters: index 26 buckets by ord(ch) - ord("a"), increment for s and decrement for t, and check the bucket never goes negative. It is faster in practice but assumes a fixed alphabet; the map works for any characters.',
    },
    {
      q: 'What changes if the strings contain Unicode?',
      a: 'The map still handles arbitrary characters, but its space is O(k) for k distinct characters rather than O(1). The sorting approach also still works because it never assumes an alphabet; only the fixed-size counter array stops being valid.',
    },
  ],
};

/* ================================================================== */
/* 12. Reverse Linked List — LC 206, Easy, Two Pointers                */
/* ================================================================== */

const reverseLinkedList = {
  id: 'reverse-linked-list',
  lc: 206,
  title: 'Reverse Linked List',
  shortTitle: 'Reverse Linked List',
  difficulty: 'Easy',
  topics: ['Two Pointers'],
  structures: ['Linked List'],
  tags: ['linked list', 'two pointers', 'in place'],
  statement:
    'Given the head of a singly linked list, reverse the direction of every next pointer and return the new head, using O(1) extra space.',
  sample: {
    input: { values: [1, 2, 3, 4, 5] },
    answer: [5, 4, 3, 2, 1],
    inputText: 'head = 1 → 2 → 3 → 4 → 5',
    answerText: '[5, 4, 3, 2, 1]',
  },
  expected: [5, 4, 3, 2, 1],
  complexity: { time: 'O(n)', space: 'O(1)' },
  code: [
    'def reverse_list(head):',
    '    prev = None',
    '    curr = head',
    '    while curr:',
    '        nxt = curr.next',
    '        curr.next = prev',
    '        prev = curr',
    '        curr = nxt',
    '    return prev',
  ],
  buildTrace(sample) {
    const values = sample.input.values;
    const n = values.length;
    const frames = [];
    const next = values.map((_, i) => (i < n - 1 ? i + 1 : null));
    let prev = null;
    let curr = 0;
    let nxtVar = null;
    const reversed = new Set(); // nodes already moved into the reversed prefix

    const chainFrom = (start) => {
      if (start === null) return 'None';
      const out = [];
      const seen = new Set();
      let k = start;
      while (k !== null && k !== undefined && !seen.has(k)) {
        seen.add(k);
        out.push(values[k]);
        k = next[k];
      }
      if (k === null || k === undefined) return out.join(' → ') + ' → None';
      return out.join(' → ') + ' → …';
    };

    const push = (line, note, o = {}) => {
      const pointers = [];
      if (o.prev !== undefined && o.prev !== null) pointers.push({ name: 'prev', node: o.prev, tone: 'teal' });
      if (o.curr !== undefined && o.curr !== null) pointers.push({ name: 'curr', node: o.curr, tone: 'accent' });
      if (o.nxt !== undefined && o.nxt !== null) pointers.push({ name: 'nxt', node: o.nxt, tone: 'gold' });
      const frame = {
        line,
        note,
        views: [
          llView(
            values.map((v, k) => ({
              v,
              state: k === o.curr ? 'active' : reversed.has(k) ? 'good' : k === o.nxt ? 'active' : 'idle',
            })),
            pointers,
            null,
            next.slice()
          ),
          varsView({
            prev: o.prev === undefined || o.prev === null ? 'None' : values[o.prev],
            curr: o.curr === undefined || o.curr === null ? 'None' : values[o.curr],
            nxt: o.nxt === undefined || o.nxt === null ? 'None' : values[o.nxt],
            answer: '—',
            ...(o.v ?? {}),
          }),
        ],
      };
      if (o.finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = o.finalAnswer;
      }
      frames.push(frame);
    };

    push(2, 'prev starts as None: the part of the list that has been reversed is empty, and it will grow from the old head.', {
      prev: null,
      curr: null,
      nxt: null,
    });
    push(3, `curr = head, the node holding ${values[0]}. prev is still None, so the first link will be cut to point nowhere.`, {
      prev: null,
      curr,
      nxt: null,
    });

    while (curr !== null) {
      nxtVar = next[curr];
      const currLabel = values[curr];
      const nextLabel = nxtVar === null ? 'None' : `node ${values[nxtVar]}`;
      push(5, `nxt = curr.next: node ${currLabel} points to ${nextLabel}, so remember that node before rewiring.`, {
        prev,
        curr,
        nxt: nxtVar,
      });

      const oldNext = next[curr];
      const oldText = oldNext === null ? 'None' : `node ${values[oldNext]}`;
      const newText = prev === null ? 'None' : `node ${values[prev]}`;
      next[curr] = prev;
      push(
        6,
        oldText === newText
          ? `curr.next = prev leaves node ${currLabel} pointing to ${oldText}; that is already the reversed end of the list.`
          : `curr.next = prev rewires node ${currLabel}: it now points to ${newText} instead of ${oldText}.`,
        { prev, curr, nxt: nxtVar }
      );

      prev = curr;
      reversed.add(prev);
      push(7, `prev = curr moves prev to node ${values[prev]}; the reversed prefix now reads ${chainFrom(prev)}.`, {
        prev,
        curr,
        nxt: nxtVar,
      });

      curr = nxtVar;
      push(
        8,
        curr === null
          ? `curr = nxt = None: the old list had no node after ${values[prev]}, so the walk is finished.`
          : `curr = nxt moves curr to node ${values[curr]}; the next loop pass will rewire its link.`,
        { prev, curr, nxt: nxtVar }
      );
    }

    push(4, `while curr: curr is None now, so the loop stops. prev sits on node ${values[prev]}, the new head of the reversed list.`, {
      prev,
      curr: null,
      nxt: null,
    });

    const answer = [];
    for (let k = prev; k !== null; k = next[k]) answer.push(values[k]);
    push(9, `return prev: following next from node ${values[prev]} reads ${answer.join(' → ')}, and only three pointers were used.`, {
      prev,
      curr: null,
      nxt: null,
      v: { answer: `[${answer.join(', ')}]` },
      finalAnswer: answer,
    });
    return frames;
  },
  insight:
    'Each step only needs to know three nodes: prev (the already-reversed part), curr (the node being flipped) and nxt (saved before curr.next is overwritten). Reversing curr.next cannot lose the rest of the list because nxt already holds the way forward. After the walk, prev is the old tail and therefore the new head; no node is visited twice, so the work is O(n) time and O(1) extra space.',
  ladder: [
    {
      label: 'Copy the values into an array, then rebuild',
      complexity: 'O(n) time · O(n) space',
      note: 'Simple to reason about, but allocates a new structure and fails the spirit of an in-place list question.',
    },
    {
      label: 'Reverse by recursion',
      complexity: 'O(n) time · O(n) stack space',
      note: 'Elegant: recurse to the tail, then point each node back. Each call occupies a stack frame, so n nodes cost O(n) memory.',
    },
    {
      label: 'Iterative prev / curr / nxt rewiring',
      complexity: 'O(n) time · O(1) space',
      note: 'One pass, three pointers, no new nodes; the version traced above.',
    },
  ],
  followUps: [
    {
      q: 'Why save nxt before changing curr.next?',
      a: 'curr.next is the only way to reach the rest of the list. Overwriting it first would strand every later node, so nxt = curr.next must run before curr.next = prev.',
    },
    {
      q: 'How would you reverse only the nodes between positions m and n?',
      a: 'Walk to the node before m and keep a pointer to it, reverse the sublist of length n - m + 1 with the same three-pointer loop, then reconnect the front and back boundaries. One pass, O(1) space.',
    },
    {
      q: 'How do you reverse a list in groups of k?',
      a: 'Reverse each block of up to k nodes with this same loop, count the block length while doing it, then link the previous block\'s tail to the new block head and continue. Every node is touched a constant number of times, so it stays O(n).',
    },
  ],
};

/* ================================================================== */
/* 13. Daily Temperatures — LC 739, Medium, Monotonic Stack            */
/* ================================================================== */

const dailyTemperatures = {
  id: 'daily-temperatures',
  lc: 739,
  title: 'Daily Temperatures',
  shortTitle: 'Daily Temperatures',
  difficulty: 'Medium',
  topics: ['Monotonic Stack'],
  structures: ['Array', 'Stack'],
  tags: ['array', 'stack', 'monotonic stack'],
  statement:
    'For each day in a list of temperatures, count how many days you must wait until a strictly warmer day arrives. If no warmer day comes, the answer for that day is 0.',
  sample: {
    input: { temps: [73, 74, 75, 71, 69, 72, 76, 73] },
    answer: [1, 1, 4, 2, 1, 1, 0, 0],
    inputText: 'temps = [73,74,75,71,69,72,76,73]',
    answerText: '[1, 1, 4, 2, 1, 1, 0, 0]',
  },
  expected: [1, 1, 4, 2, 1, 1, 0, 0],
  complexity: { time: 'O(n)', space: 'O(n)' },
  code: [
    'def daily_temperatures(temps):',
    '    res = [0] * len(temps)',
    '    stack = []',
    '    for i, t in enumerate(temps):',
    '        while stack and temps[stack[-1]] < t:',
    '            j = stack.pop()',
    '            res[j] = i - j',
    '        stack.append(i)',
    '    return res',
  ],
  buildTrace(sample) {
    const temps = sample.input.temps;
    const n = temps.length;
    const frames = [];
    const res = Array(n).fill(0);
    const stack = []; // indices, temperatures strictly decreasing bottom → top
    const resolved = new Set();
    const resStates = Array(n).fill('idle');

    // Reserve just enough stack height for the deepest this input ever gets.
    let maxDepth = 1;
    const probe = [];
    for (let i = 0; i < n; i++) {
      while (probe.length && temps[probe[probe.length - 1]] < temps[i]) probe.pop();
      probe.push(i);
      maxDepth = Math.max(maxDepth, probe.length);
    }

    const push = (line, note, o = {}) => {
      const topIdx = stack.length ? stack[stack.length - 1] : null;
      const shownTop = o.top !== undefined ? o.top : topIdx;
      const ptrItems = [];
      if (o.i !== undefined && o.i !== null) ptrItems.push({ name: 'i', index: o.i, tone: 'accent' });
      if (shownTop !== null) ptrItems.push({ name: 'top', index: shownTop, tone: 'gold' });
      const tempStates = Array.from({ length: n }, (_, k) => {
        if (k === o.i) return 'active';
        if (stack.includes(k)) return 'window';
        if (resolved.has(k)) return 'good';
        return 'idle';
      });
      const items = stack.map((idx) => ({ v: idx, state: idx === shownTop ? 'active' : 'window' }));
      const frame = {
        line,
        note,
        views: [
          arr('temps', temps, tempStates),
          arr('res', res, resStates),
          ptrs(n, ptrItems),
          stackView('stack (indices)', items, maxDepth),
          varsView({
            i: o.i === undefined || o.i === null ? '—' : o.i,
            t: o.i === undefined || o.i === null ? '—' : temps[o.i],
            top: shownTop === null ? '—' : shownTop,
            j: o.j === undefined || o.j === null ? '—' : o.j,
            answer: '—',
            ...(o.v ?? {}),
          }),
        ],
      };
      if (o.finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = o.finalAnswer;
      }
      frames.push(frame);
    };

    push(2, `res starts as ${n} zeros, one per day: each day's wait is unknown until a warmer reading shows up.`);
    push(3, 'stack = []: no day is waiting for a warmer day yet. The stack will hold indices, coldest on top.');

    for (let i = 0; i < n; i++) {
      const t = temps[i];
      const initialTop = stack.length ? stack[stack.length - 1] : null;
      const willPop = initialTop !== null && temps[initialTop] < t;
      push(
        5,
        initialTop === null
          ? `i = ${i}, t = ${t}: stack is empty, so the while condition is false and nothing can be answered yet.`
          : willPop
            ? `i = ${i}, t = ${t}: temps[stack[-1]] = temps[${initialTop}] = ${temps[initialTop]} < ${t}, so index ${initialTop} has found its warmer day.`
            : `i = ${i}, t = ${t}: temps[stack[-1]] = temps[${initialTop}] = ${temps[initialTop]} is not below ${t}, so the stack stays as it is.`,
        { i }
      );

      let j = null;
      while (stack.length && temps[stack[stack.length - 1]] < t) {
        const top = stack[stack.length - 1];
        j = stack.pop();
        resolved.add(j);
        const newTop = stack.length ? stack[stack.length - 1] : null;
        push(
          6,
          `j = stack.pop() removes index ${j} (${temps[j]}°): today at ${t}° is the first warmer day it has seen.`,
          { i, top: newTop, j }
        );
        const wait = i - j;
        res[j] = wait;
        resStates[j] = 'good';
        push(
          7,
          `res[${j}] = i - j = ${i} - ${j} = ${wait}: index ${j} had to wait ${wait} day${wait === 1 ? '' : 's'} for a reading above ${temps[j]}°.`,
          { i, top: newTop, j }
        );
        if (newTop !== null) {
          const continues = temps[newTop] < t;
          push(
            5,
            continues
              ? `Check again: the new top is index ${newTop} with ${temps[newTop]}° < ${t}°, so index ${newTop} is answered by day ${i} too.`
              : `Check again: the new top is index ${newTop} with ${temps[newTop]}° ≥ ${t}°, so no earlier day on the stack is colder than today.`,
            { i, top: newTop, j }
          );
        }
      }

      stack.push(i);
      push(
        8,
        stack.length === 1
          ? `stack is empty now, so the while loop ends; push index ${i} (${t}°) as a new day still waiting for a warmer day.`
          : `temps[${stack[stack.length - 2]}] = ${temps[stack[stack.length - 2]]}° is not below ${t}°, so index ${i} simply joins the stack.`,
        { i, top: i, j }
      );
    }

    res.forEach((v, k) => {
      resStates[k] = v > 0 ? 'good' : 'dim';
    });
    push(9, `Return res = [${res.join(', ')}]: the ${stack.length} indices left on the stack never saw a warmer day, so their waits stay 0.`, {
      top: null,
      v: { answer: `[${res.join(', ')}]` },
      finalAnswer: res.slice(),
    });
    return frames;
  },
  insight:
    'The stack holds days whose warmer day has not arrived yet, and their temperatures are non-increasing from bottom to top. When today is warmer than the top, today is provably the first warmer day for that index: every day between was already pushed and either is still below it or was answered earlier. Each index is pushed once and popped at most once, so the nested while loop still performs only O(n) work in total.',
  ladder: [
    {
      label: 'Scan forward from every day',
      complexity: 'O(n²) time · O(1) space',
      note: 'For each day, look right until a warmer one appears; honest first attempt, but a falling-then-flat input repeats almost the same scan n times.',
    },
    {
      label: 'Min-heap of (temperature, day)',
      complexity: 'O(n log n) time · O(n) space',
      note: 'Push every day, and whenever the heap minimum is colder than today, pop it and record the wait. Correct, but the log factor buys nothing over a stack.',
    },
    {
      label: 'Monotonic stack of indices',
      complexity: 'O(n) time · O(n) space',
      note: 'Pop every colder index as soon as a warmer day arrives; each index is pushed and popped once. Traced above.',
    },
  ],
  followUps: [
    {
      q: 'Why store indices on the stack instead of temperatures?',
      a: 'The answer is measured in days, res[i - j], so the index j is what you need to fill the right slot and to compute the distance. The temperature is still available as temps[j] whenever you need to compare.',
    },
    {
      q: 'What changes if the array is circular?',
      a: 'Walk 2n positions using i % n and stop at the last index before the stack empties; an index that survives the second lap has no warmer day and keeps 0. The stack logic is unchanged, just the loop bound.',
    },
    {
      q: 'How is this the same as "next greater element"?',
      a: 'Both keep a monotonic stack of unresolved indices, but next-greater-element stores the value while this problem stores the distance. Swapping res[j] = i - j for res[j] = t turns this exact code into next greater element.',
    },
  ],
};

/* ================================================================== */
/* 14. Container With Most Water — LC 11, Medium, Two Pointers + Greedy */
/* ================================================================== */

const containerWithMostWater = {
  id: 'container-with-most-water',
  lc: 11,
  title: 'Container With Most Water',
  shortTitle: 'Most Water',
  difficulty: 'Medium',
  topics: ['Two Pointers', 'Greedy'],
  structures: ['Array'],
  tags: ['array', 'two pointers', 'greedy'],
  statement:
    'Each number in the array is the height of a vertical wall at that position. Pick two walls; together with the floor they hold min(height[l], height[r]) × (r - l) water. Return the largest area possible.',
  sample: {
    input: { height: [1, 8, 6, 2, 5, 4, 8, 3, 7] },
    answer: 49,
    inputText: 'height = [1,8,6,2,5,4,8,3,7]',
    answerText: '49',
  },
  expected: 49,
  complexity: { time: 'O(n)', space: 'O(1)' },
  code: [
    'def max_area(height):',
    '    l, r = 0, len(height) - 1',
    '    best = 0',
    '    while l < r:',
    '        h = min(height[l], height[r])',
    '        best = max(best, h * (r - l))',
    '        if height[l] < height[r]:',
    '            l += 1',
    '        else:',
    '            r -= 1',
    '    return best',
  ],
  buildTrace(sample) {
    const height = sample.input.height;
    const n = height.length;
    const maxH = Math.max(...height);
    const frames = [];
    let l = 0;
    let r = n - 1;
    let best = 0;
    let bestL = 0;
    let bestR = n - 1;
    let h = null;
    let area = null;
    let caption = 'the two walls at l and r';

    const push = (line, note, o = {}) => {
      const states = Array.from({ length: n }, (_, k) => {
        if (k < l || k > r) return 'skip';
        if (k === l || k === r) return 'window';
        return 'idle';
      });
      const rows = [
        { start: 0, end: height[l], state: 'window', label: `l=${l}: ${height[l]}` },
        { start: 0, end: height[r], state: 'incoming', label: `r=${r}: ${height[r]}` },
      ];
      const frame = {
        line,
        note,
        views: [
          arr('height', height, states),
          win(n, l, r, 'gold'),
          ptrs(n, [
            { name: 'l', index: l, tone: 'teal' },
            { name: 'r', index: r, tone: 'accent' },
          ]),
          barsView(0, maxH, rows, caption, 2, 'walls'),
          varsView({
            l,
            r,
            h: h === null ? '—' : h,
            area: area === null ? '—' : area,
            best,
            answer: '—',
            ...(o.v ?? {}),
          }),
        ],
      };
      if (o.finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = o.finalAnswer;
      }
      frames.push(frame);
    };

    push(2, `l starts on the first wall (index 0, height ${height[0]}) and r on the last (index ${r}, height ${height[r]}): the widest possible container.`);
    push(3, 'best = 0: no pair of walls has been measured yet.');

    while (l < r) {
      const hl = height[l];
      const hr = height[r];
      const width = r - l;
      h = Math.min(hl, hr);
      caption = `h = min(${hl}, ${hr}) = ${h}`;
      push(
        5,
        `l = ${l} (height ${hl}), r = ${r} (height ${hr}): the water can only rise to the shorter wall, so h = min(${hl}, ${hr}) = ${h}.`
      );
      const prevBest = best;
      area = h * width;
      if (area > best) {
        best = area;
        bestL = l;
        bestR = r;
      }
      caption = `area = ${h} × ${width} = ${area}, best = ${best}`;
      push(
        6,
        `The container is ${width} wide and ${h} high: area = h × (r - l) = ${h} × ${width} = ${area}; best = max(${prevBest}, ${area}) = ${best}.`,
        {}
      );
      push(
        7,
        hl < hr
          ? `height[l] = ${hl} < height[r] = ${hr}, so the left wall is the shorter one: keeping it can never beat moving it.`
          : `height[l] = ${hl} ≥ height[r] = ${hr}, so the right wall is the shorter one (or a tie): it is the one to move inward.`,
        {}
      );
      if (hl < hr) {
        l += 1;
        caption = `move l inward: ${hl} < ${hr}`;
        push(8, `l += 1 moves l from ${l - 1} to ${l}: the old ${hl}-high wall is discarded because any container using it is at most ${hl} tall while already narrower.`, {});
      } else {
        r -= 1;
        caption = `move r inward: ${hr} ≤ ${hl}`;
        push(10, `r -= 1 moves r from ${r + 1} to ${r}: the old ${hr}-high wall is discarded because it cannot be the tall side of any larger container.`, {});
      }
      h = null;
      area = null;
    }

    push(
      11,
      `l = ${l} and r = ${r} meet, so while l < r is false; return best = ${best} from the walls at indices ${bestL} and ${bestR} (heights ${height[bestL]} and ${height[bestR]} over width ${bestR - bestL}).`,
      { v: { answer: String(best) }, finalAnswer: best }
    );
    return frames;
  },
  insight:
    'For fixed walls the area is min(height[l], height[r]) × (r - l). Start with the widest pair: any later container is narrower, so the only way to beat the current area is to find a taller shorter-wall. Moving the taller wall inward can never help, because the width shrinks and the min can only stay the same or drop to the shorter wall you kept; therefore moving the shorter wall is the only move that can possibly improve the answer. Every index is discarded once, so the scan is O(n) time and O(1) space.',
  ladder: [
    {
      label: 'Measure every pair of walls',
      complexity: 'O(n²) time · O(1) space',
      note: 'Two nested loops over l < r compute every area directly; obviously right, and honest for small inputs.',
    },
    {
      label: 'Sort walls by height and track the widest span',
      complexity: 'O(n log n) time · O(n) space',
      note: 'Add positions in decreasing height order and keep the leftmost and rightmost index seen; each wall height times that span is a candidate. Correct, but sorting costs more than the scan needs.',
    },
    {
      label: 'Two pointers, move the shorter wall',
      complexity: 'O(n) time · O(1) space',
      note: 'Narrow from both ends and discard one wall per step; the greedy choice is safe because the taller wall is still available. Traced above.',
    },
  ],
  followUps: [
    {
      q: 'Why not move the taller wall inward when the two walls tie?',
      a: 'Either move is safe when they tie: the current area already uses that exact height and any narrower span with one of them removed has the same min and a smaller width. The code takes the else branch and moves r, discarding one equal-height wall.',
    },
    {
      q: 'How would you also return the pair of indices?',
      a: 'Whenever area beats best, store the current l and r alongside it. The loop and the pointer updates do not change; you simply return those two saved indices with the best value at the end.',
    },
    {
      q: 'What if you could pick any number of walls instead of two?',
      a: 'The water is trapped between walls using the standard trapping-rain-water scan: keep a running left maximum and right maximum in one pass (or two pointers) and add min(leftMax, rightMax) - height[i] at each bar. Same O(n) time.',
    },
  ],
};

/* ================================================================== */
/* 15. 3Sum — LC 15, Medium, Two Pointers + Sort & Sweep               */
/* ================================================================== */

const threeSum = {
  id: '3sum',
  lc: 15,
  title: '3Sum',
  shortTitle: '3Sum',
  difficulty: 'Medium',
  topics: ['Two Pointers', 'Sort & Sweep'],
  structures: ['Array'],
  tags: ['array', 'two pointers', 'sorting'],
  statement:
    'Given an array of integers, return every unique triple of values (at distinct indices) that adds up to zero. The answer must not contain duplicate triples.',
  sample: {
    input: { nums: [-1, 0, 1, 2, -1, -4] },
    answer: [[-1, -1, 2], [-1, 0, 1]],
    inputText: 'nums = [-1,0,1,2,-1,-4]',
    answerText: '[[-1, -1, 2], [-1, 0, 1]]',
  },
  expected: [[-1, -1, 2], [-1, 0, 1]],
  complexity: { time: 'O(n²)', space: 'O(n)' },
  code: [
    'def three_sum(nums):',
    '    nums.sort()',
    '    out = []',
    '    for i, x in enumerate(nums):',
    '        if i and x == nums[i - 1]:',
    '            continue',
    '        l, r = i + 1, len(nums) - 1',
    '        while l < r:',
    '            a, b = nums[l], nums[r]',
    '            s = x + a + b',
    '            if s == 0:',
    '                out.append([x, a, b])',
    '                while l < r and nums[l] == a:',
    '                    l += 1',
    '                while l < r and nums[r] == b:',
    '                    r -= 1',
    '            elif s < 0:',
    '                l += 1',
    '            else:',
    '                r -= 1',
    '    return out',
  ],
  buildTrace(sample) {
    const sorted = sample.input.nums.slice().sort((p, q) => p - q);
    const n = sorted.length;
    const frames = [];
    const out = [];

    const fmtOut = (list) => '[' + list.map((t) => '[' + t.join(',') + ']').join(', ') + ']';
    const signed = (x) => (x < 0 ? `(${x})` : `${x}`);

    const push = (line, note, o = {}) => {
      const i = o.i ?? null;
      const l = o.l ?? null;
      const r = o.r ?? null;
      const states = sorted.map((_, k) => {
        if (o.good && (k === i || k === l || k === r)) return 'good';
        if (k === i) return 'window';
        if (k === l || k === r) return 'active';
        if (i !== null && k < i) return 'dim';
        if (r !== null && k > r) return 'dim';
        return 'idle';
      });
      const pointerItems = [];
      if (i !== null) pointerItems.push({ name: 'i', index: i, tone: 'gold' });
      if (l !== null) pointerItems.push({ name: 'l', index: l, tone: 'teal' });
      if (r !== null) pointerItems.push({ name: 'r', index: r, tone: 'accent' });
      const frame = {
        line,
        note,
        views: [
          arr('nums (sorted)', sorted, states),
          ptrs(n, pointerItems),
          varsView({
            i: i === null ? '—' : i,
            x: o.x === undefined ? '—' : o.x,
            l: l === null ? '—' : l,
            r: r === null ? '—' : r,
            s: o.s === undefined ? '—' : o.s,
            out: fmtOut(out),
            answer: '—',
            ...(o.v ?? {}),
          }),
        ],
      };
      if (o.finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = o.finalAnswer;
      }
      frames.push(frame);
    };

    push(2, `nums.sort() puts the array in order: [${sorted.join(', ')}]. Equal values are now adjacent, which makes skipping duplicates simple.`);
    push(3, 'out = []: no triple summing to zero has been recorded yet.');

    for (let i = 0; i < n - 2; i++) {
      const x = sorted[i];
      if (i > 0 && x === sorted[i - 1]) {
        push(6, `i = ${i}, x = ${x} repeats nums[${i - 1}], so continue skips it: every triple with ${x} as its first value was already found.`, {
          i,
          x,
        });
        continue;
      }
      push(
        5,
        i === 0
          ? `i = 0, x = ${x}: there is no earlier index to repeat, so ${x} is the first value of the triple.`
          : `i = ${i}, x = ${x} differs from nums[${i - 1}] = ${sorted[i - 1]}, so this first value is fresh.`,
        { i, x }
      );

      let l = i + 1;
      let r = n - 1;
      push(
        7,
        `l = i + 1 = ${l} and r = ${n - 1}: the two pointers will hunt for a pair that sums to -x = ${-x}.`,
        { i, x, l, r }
      );

      while (l < r) {
        const a = sorted[l];
        const b = sorted[r];
        push(9, `i = ${i}, x = ${x}: the pair at the ends is a = nums[${l}] = ${a} and b = nums[${r}] = ${b}.`, {
          i,
          x,
          l,
          r,
        });
        const s = x + a + b;
        push(10, `i = ${i}, l = ${l}, r = ${r}: s = x + a + b = ${signed(x)} + ${signed(a)} + ${signed(b)} = ${s}.`, {
          i,
          x,
          l,
          r,
          s,
        });

        if (s === 0) {
          out.push([x, a, b]);
          push(12, `s = 0, so append [${x}, ${a}, ${b}] to out: out = ${fmtOut(out)}.`, {
            i,
            x,
            l,
            r,
            s,
            good: true,
          });
          const lBefore = l;
          const rBefore = r;
          while (l < r && sorted[l] === a) l += 1;
          while (l < r && sorted[r] === b) r -= 1;
          push(
            13,
            `Skip duplicates of a = ${a} and b = ${b}: l moves ${lBefore} → ${l} and r moves ${rBefore} → ${r}${l >= r ? ' (l now meets r, so the pair scan ends)' : ''}.`,
            { i, x, l, r, s }
          );
        } else if (s < 0) {
          const old = l;
          l += 1;
          push(18, `i = ${i}: s = ${s} < 0, so x + a + b is too small; move l right from ${old} to ${l} to raise the sum.`, {
            i,
            x,
            l,
            r,
            s,
          });
        } else {
          const old = r;
          r -= 1;
          push(20, `i = ${i}: s = ${s} > 0, so x + a + b is too large; move r left from ${old} to ${r} to lower the sum.`, {
            i,
            x,
            l,
            r,
            s,
          });
        }
      }
    }

    push(
      21,
      out.length
        ? `The last starting positions have fewer than two elements to their right, so the scan ends: return out = ${fmtOut(out)}, ${out.length} unique triples.`
        : `The last starting positions have fewer than two elements to their right, so the scan ends: no triple sums to 0, return out = [].`,
      { v: { answer: fmtOut(out) }, finalAnswer: out.map((t) => t.slice()) }
    );
    return frames;
  },
  insight:
    'After sorting, fixing the smallest value x at index i turns the problem into a two-pointer two-sum for the target -x: if nums[l] + nums[r] is too small only a larger l can help, and if it is too large only a smaller r can help, so each step discards one index. Skipping equal values at i, then past equal a and equal b after a hit, guarantees every triple is emitted once despite duplicate inputs. The fixed i loop times the linear two-pointer scan gives O(n²) time.',
  ladder: [
    {
      label: 'Triple nested loops over all index triples',
      complexity: 'O(n³) time · O(n) space',
      note: 'Enumerate i < j < k, keep a set of sorted triples to remove duplicates. Honest but cubic; only fine for tiny arrays.',
    },
    {
      label: 'Fix one value, hash the remaining pair',
      complexity: 'O(n²) time · O(n) space',
      note: 'For each i, scan j > i and look up whether -(x + nums[j]) was seen in a map. Same time bound as two pointers, but allocates a map each round.',
    },
    {
      label: 'Sort, fix i, and scan l/r skipping duplicates',
      complexity: 'O(n²) time · O(n) space',
      note: 'Sorting costs O(n log n) and the two-pointer scan O(n²), with no extra map. Traced above.',
    },
  ],
  followUps: [
    {
      q: 'Why is skipping duplicates at i necessary if the two-pointer scan already skips pairs?',
      a: 'Without it, a repeated value in the array would start the same pair search again and emit identical triples. Checking x == nums[i - 1] skips each repeated first value; the inner skips then remove repeated second and third values for the same i.',
    },
    {
      q: 'What changes for 3Sum Closest or 4Sum?',
      a: 'For closest, track the absolute difference between the running sum and the target instead of exact zero, and still move the pointer that improves the sum. For 4Sum, add one outer loop and reduce to 3Sum on the remaining suffix, with the same duplicate skipping at every level.',
    },
    {
      q: 'Can you beat O(n²) in the worst case?',
      a: 'It is conjectured that no truly sub-quadratic algorithm exists for general integer 3SUM; the standard reduction shows many geometric problems inherit the same barrier. So sort + two pointers, or the hash variant, is the expected answer.',
    },
  ],
};

/* ================================================================== */
/* 16. Kth Largest Element in an Array — LC 215, Medium, Heap          */
/* ================================================================== */

const kthLargestElement = {
  id: 'kth-largest-element',
  lc: 215,
  title: 'Kth Largest Element in an Array',
  shortTitle: 'Kth Largest',
  difficulty: 'Medium',
  topics: ['Heap'],
  structures: ['Array', 'Heap'],
  tags: ['array', 'heap', 'selection'],
  statement:
    'Given an integer array and an integer k, return the k-th largest value in the array (counting by value, not by distinct values), without sorting the whole array.',
  sample: {
    input: { nums: [3, 2, 1, 5, 6, 4], k: 2 },
    answer: 5,
    inputText: 'nums = [3,2,1,5,6,4], k = 2',
    answerText: '5',
  },
  expected: 5,
  complexity: { time: 'O(n log k)', space: 'O(k)' },
  code: [
    'def find_kth_largest(nums, k):',
    '    import heapq',
    '    heap = []',
    '    for x in nums:',
    '        heapq.heappush(heap, x)',
    '        if len(heap) > k:',
    '            heapq.heappop(heap)',
    '    return heap[0]',
  ],
  buildTrace(sample) {
    const nums = sample.input.nums;
    const k = sample.input.k;
    const n = nums.length;
    const frames = [];
    const heap = [];

    const heapText = () => '[' + heap.join(', ') + ']';

    // heapq's min-heap: push appends and sifts up; pop moves the last item to
    // the root and sifts it down, exactly like the Python library does.
    const heapPush = (v) => {
      heap.push(v);
      let i = heap.length - 1;
      while (i > 0) {
        const parent = (i - 1) >> 1;
        if (heap[parent] <= heap[i]) break;
        [heap[parent], heap[i]] = [heap[i], heap[parent]];
        i = parent;
      }
    };
    const heapPop = () => {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        let i = 0;
        for (;;) {
          const left = 2 * i + 1;
          const right = left + 1;
          let smallest = i;
          if (left < heap.length && heap[left] < heap[smallest]) smallest = left;
          if (right < heap.length && heap[right] < heap[smallest]) smallest = right;
          if (smallest === i) break;
          [heap[smallest], heap[i]] = [heap[i], heap[smallest]];
          i = smallest;
        }
      }
      return top;
    };

    const slots = Math.max(1, Math.min(k + 1, n, 15));

    const push = (line, note, o = {}) => {
      const i = o.i ?? null;
      const states = nums.map((_, idx) => {
        if (i === null) return o.final ? 'dim' : 'idle';
        if (idx < i) return 'dim';
        if (idx === i) return 'active';
        return 'idle';
      });
      const items = heap.map((v, idx) => {
        let state = o.heapStates?.[idx] ?? 'idle';
        if (o.activeValue !== undefined && v === o.activeValue && state === 'idle') state = 'active';
        return { v, state };
      });
      const frame = {
        line,
        note,
        views: [
          arr('nums', nums, states),
          ptrs(n, i === null ? [] : [{ name: 'i', index: i, tone: 'accent' }]),
          heapView('min-heap (size ≤ k)', items, slots),
          varsView({
            k,
            i: i === null ? '—' : i,
            x: o.x === undefined ? '—' : o.x,
            heap: heapText(),
            size: heap.length,
            answer: '—',
            ...(o.v ?? {}),
          }),
        ],
      };
      if (o.finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = o.finalAnswer;
      }
      frames.push(frame);
    };

    push(2, `import heapq brings in Python's binary min-heap helpers; no data has been read yet.`);
    push(3, `heap = []: keep a min-heap of at most k = ${k} values. Its root is always the smallest of those kept, so it becomes the kth largest.`);

    for (let i = 0; i < n; i++) {
      const x = nums[i];
      push(4, `i = ${i}: read x = nums[${i}] = ${x}.`, { i, x });
      heapPush(x);
      push(5, `i = ${i}: heapq.heappush(heap, ${x}) places ${x} in the heap, which is now ${heapText()} (${heap.length} item${heap.length === 1 ? '' : 's'}).`, {
        i,
        x,
        activeValue: x,
      });
      if (heap.length > k) {
        const root = heap[0];
        push(6, `i = ${i}: len(heap) = ${heap.length} > k = ${k}, so the smallest value at the root, ${root}, is the one to drop.`, {
          i,
          x,
          heapStates: { 0: 'bad' },
        });
        const popped = heapPop();
        push(7, `i = ${i}: heapq.heappop(heap) removes ${popped}; the heap is back to ${heapText()}, holding only the k = ${k} largest values seen so far.`, {
          i,
          x,
          heapStates: { 0: 'good' },
        });
      } else {
        push(6, `i = ${i}: len(heap) = ${heap.length} is not greater than k = ${k}, so nothing is popped.`, { i, x });
      }
    }

    const answer = heap[0];
    push(8, `return heap[0]: the heap kept the k = ${k} largest values ${heapText()}, and its smallest, the root ${answer}, is the kth largest overall.`, {
      heapStates: { 0: 'good' },
      v: { x: '—', answer: String(answer) },
      finalAnswer: answer,
    });
    return frames;
  },
  insight:
    'Keep a min-heap of at most k values. Its root is the smallest value among the k largest seen so far, which is exactly the current kth largest. Every new value is pushed; if the heap exceeds k items, the root (the one value that can no longer be in the final top k) is popped. After every element has been offered, the heap holds the k largest values and its root answers the question. Each element costs O(log k) heap work and the heap holds at most k + 1 items.',
  ladder: [
    {
      label: 'Sort and index from the end',
      complexity: 'O(n log n) time · O(n) space',
      note: 'Sort the whole array and return nums[-k]; shortest code, but it orders elements that never need to be ordered.',
    },
    {
      label: 'Min-heap of size k',
      complexity: 'O(n log k) time · O(k) space',
      note: 'One pass, pushing each value and popping the smallest whenever the heap grows past k. Traced above.',
    },
    {
      label: "Quickselect (Hoare's partition)",
      complexity: 'O(n) average · O(n) worst-case time · O(1) space',
      note: 'Partition around a pivot and recurse into only the side that contains the kth position; linear on average, quadratic on bad pivots (guard with random or median-of-medians).',
    },
  ],
  followUps: [
    {
      q: 'Why a min-heap of size k instead of a max-heap of the whole array?',
      a: 'A size-k min-heap keeps the k best candidates and exposes the weakest of them at the root for eviction in O(log k). A max-heap of all n values would build in O(n) but then need k pops at O(log n) each, and it stores every element.',
    },
    {
      q: 'What if the array is a stream and kth largest is asked repeatedly?',
      a: 'Keep the same size-k min-heap alive across queries. Each new stream value is pushed and the root is popped when the size exceeds k, so every update is O(log k) and the current answer is always heap[0].',
    },
    {
      q: 'How does quickselect achieve O(n) average time?',
      a: 'Partition the array around a pivot like quicksort, but only descend into the one side containing index n - k. Each partition costs linear work on a shrinking range, and the expected sum is geometric, giving O(n) average; random pivots avoid the sorted-input quadratic case.',
    },
  ],
};

/* ================================================================== */
/* 17. Number of Islands — LC 200, Medium, Graph Traversal (DFS)        */
/* ================================================================== */

const numberOfIslands = {
  id: 'number-of-islands',
  lc: 200,
  title: 'Number of Islands',
  shortTitle: 'Number of Islands',
  difficulty: 'Medium',
  topics: ['Graph Traversal'],
  structures: ['Matrix'],
  tags: ['matrix', 'grid', 'dfs', 'flood fill'],
  statement:
    'Given a grid of "1" (land) and "0" (water), count the islands: groups of land cells connected horizontally or vertically. Diagonal neighbours do not connect.',
  sample: {
    input: { grid: ['1100', '1100', '0010', '0001'] },
    answer: 3,
    inputText: 'grid = ["1100","1100","0010","0001"]',
    answerText: '3',
  },
  expected: 3,
  complexity: { time: 'O(m · n)', space: 'O(m · n)' },
  code: [
    'def num_islands(grid):',
    '    m, n = len(grid), len(grid[0])',
    '    count = 0',
    '    def sink(r, c):',
    '        if (r < 0 or r >= m or c < 0 or c >= n',
    '                or grid[r][c] != "1"):',
    '            return',
    '        grid[r][c] = "0"',
    '        sink(r + 1, c)',
    '        sink(r - 1, c)',
    '        sink(r, c + 1)',
    '        sink(r, c - 1)',
    '    for r in range(m):',
    '        for c in range(n):',
    '            if grid[r][c] == "1":',
    '                count += 1',
    '                sink(r, c)',
    '    return count',
  ],
  buildTrace(sample) {
    const raw = sample.input.grid;
    const grid = raw.map((row) => (Array.isArray(row) ? row.map(String) : Array.from(String(row))));
    const m = grid.length;
    const n = grid[0].length;
    const frames = [];
    const land = grid.map((row) => row.map((ch) => ch === '1'));
    const sunk = Array.from({ length: m }, () => Array(n).fill(false));

    // Run the same DFS the Python code runs, recording the cells of each island
    // in the order they are sunk (down, up, right, left).
    const work = grid.map((row) => row.slice());
    const islands = [];
    const sink = (r, c, cells) => {
      if (r < 0 || r >= m || c < 0 || c >= n || work[r][c] !== '1') return;
      work[r][c] = '0';
      cells.push([r, c]);
      sink(r + 1, c, cells);
      sink(r - 1, c, cells);
      sink(r, c + 1, cells);
      sink(r, c - 1, cells);
    };
    for (let r = 0; r < m; r++) {
      for (let c = 0; c < n; c++) {
        if (work[r][c] === '1') {
          const cells = [];
          sink(r, c, cells);
          islands.push({ start: [r, c], cells });
        }
      }
    }

    const push = (line, note, o = {}) => {
      const cells = land.map((row, r) =>
        row.map((isLand, c) => {
          let state = 'dim';
          if (o.active && o.active[0] === r && o.active[1] === c) state = 'active';
          else if (!isLand) state = 'dim';
          else if (sunk[r][c]) state = 'visited';
          else state = 'idle';
          return { v: land[r][c] ? '1' : '0', state };
        })
      );
      const frame = {
        line,
        note,
        views: [
          gridView('grid', cells, o.cursorRow ?? null),
          varsView({
            r: o.r === undefined || o.r === null ? '—' : o.r,
            c: o.c === undefined || o.c === null ? '—' : o.c,
            flood: o.flood ? `(${o.flood[0]}, ${o.flood[1]})` : '—',
            count: o.count === undefined ? '—' : o.count,
            answer: '—',
            ...(o.v ?? {}),
          }),
        ],
      };
      if (o.finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = o.finalAnswer;
      }
      frames.push(frame);
    };

    push(2, `m = ${m} rows and n = ${n} columns. '1' marks land and '0' marks water; the scan will visit every cell once.`, {
      count: '—',
    });
    push(3, 'count = 0: no island has been found yet.', { count: 0 });
    push(13, 'The outer loop starts at r = 0; each time the scan stands on a land cell, it will flood that whole island and count it.', {
      r: 0,
      count: 0,
      cursorRow: 0,
    });

    let count = 0;
    islands.forEach((island, k) => {
      const [sr, sc] = island.start;
      push(15, `The scan reaches (${sr}, ${sc}): grid[${sr}][${sc}] = '1' is land, so this is the start of island number ${k + 1}.`, {
        r: sr,
        c: sc,
        count,
        active: [sr, sc],
        cursorRow: sr,
      });
      count += 1;
      push(16, `count += 1 makes count = ${count}; the new island is rooted at (${sr}, ${sc}), and sink will mark every cell it reaches.`, {
        r: sr,
        c: sc,
        count,
        active: [sr, sc],
        cursorRow: sr,
      });

      if (k === 0) {
        // Show the first island cell by cell so the flood-fill mechanics are visible.
        island.cells.forEach(([r, c], idx) => {
          sunk[r][c] = true;
          if (idx === 0) {
            push(8, `sink(${r}, ${c}): the cell holds '1', so mark grid[${r}][${c}] = '0' (visited) and recurse down, up, right, left.`, {
              r: sr,
              c: sc,
              flood: [r, c],
              count,
              active: [r, c],
              cursorRow: sr,
            });
          } else {
            push(8, `The recursive call on (${r}, ${c}) finds land, marks it '0' (visited) and tries its four neighbours from there.`, {
              r: sr,
              c: sc,
              flood: [r, c],
              count,
              active: [r, c],
              cursorRow: sr,
            });
          }
        });
        const list = island.cells.map(([r, c]) => `(${r}, ${c})`).join(', ');
        push(17, `sink(${sr}, ${sc}) returns after visiting all ${island.cells.length} cells of this island: ${list}.`, {
          r: sr,
          c: sc,
          count,
          cursorRow: sr,
        });
      } else {
        for (const [r, c] of island.cells) sunk[r][c] = true;
        if (island.cells.length === 1) {
          push(17, `sink(${sr}, ${sc}) checks the four neighbours of (${sr}, ${sc}) - all are water or out of bounds - marks it visited and returns.`, {
            r: sr,
            c: sc,
            count,
            cursorRow: sr,
          });
        } else {
          const list = island.cells.map(([r, c]) => `(${r}, ${c})`).join(', ');
          push(17, `sink(${sr}, ${sc}) floods the rest of this ${island.cells.length}-cell island through ${list} and returns.`, {
            r: sr,
            c: sc,
            count,
            cursorRow: sr,
          });
        }
      }
    });

    push(
      18,
      count === 0
        ? 'return count: the scan is finished and no land cell was found, so there are 0 islands.'
        : `return count: the scan is finished and ${count} separate island${count === 1 ? '' : 's'} ${count === 1 ? 'was' : 'were'} found; every land cell was sunk exactly once.`,
      { count, v: { answer: String(count) }, finalAnswer: count }
    );
    return frames;
  },
  insight:
    'Scan every cell once; whenever an unvisited land cell appears it must belong to a new island, so incrementing count before flooding is safe. The flood-fill sinks every land cell reachable in four directions, which is exactly the definition of connected land, so each island is counted once and never again. Because a sunk cell becomes water, no cell is ever entered twice; the total work is O(m · n) and the recursion stack can hold up to m · n cells in the worst case.',
  ladder: [
    {
      label: 'Recursive flood fill from every land cell',
      complexity: 'O(m · n) time · O(m · n) stack space',
      note: 'The shortest correct version and the one traced; very deep islands can overflow Python\'s recursion limit.',
    },
    {
      label: 'Iterative DFS with an explicit stack',
      complexity: 'O(m · n) time · O(m · n) space',
      note: 'Push neighbours instead of recursing, so large grids cannot overflow the call stack; same idea, own memory.',
    },
    {
      label: 'Breadth-first flood fill',
      complexity: 'O(m · n) time · O(m · n) space',
      note: 'A queue visits cells in rings from the starting cell; equivalent result, the queue can hold one whole ring at once.',
    },
  ],
  followUps: [
    {
      q: 'Why does the count not double-count cells inside one island?',
      a: 'sink changes every visited land cell to water ("0"). The outer scan only starts a new flood when it finds a "1", so once an island has been sunk, no later cell in it can trigger a second count.',
    },
    {
      q: 'How would you also return the size of the largest island?',
      a: 'Have sink return the number of cells it marked (1 plus the sums from its four neighbours), and keep a running maximum in the outer loop. The complexity is unchanged; only the return value grows.',
    },
    {
      q: 'What changes if diagonal connections count?',
      a: 'Add the four diagonal offsets (r ± 1, c ± 1) to the neighbour list inside sink. The rest of the code is identical; only the notion of "adjacent" changes.',
    },
  ],
};

/* ================================================================== */
/* 18. Coin Change — LC 322, Medium, Dynamic Programming              */
/* ================================================================== */

const coinChange = {
  id: 'coin-change',
  lc: 322,
  title: 'Coin Change',
  shortTitle: 'Coin Change',
  difficulty: 'Medium',
  topics: ['Dynamic Programming'],
  structures: ['Array'],
  tags: ['array', 'dynamic programming', 'coins'],
  statement:
    'Given coin denominations and a target amount, return the fewest coins that add up to the amount. Every coin may be used any number of times; if the amount cannot be made, return -1.',
  sample: {
    input: { coins: [1, 2, 5], amount: 11 },
    answer: 3,
    inputText: 'coins = [1,2,5], amount = 11',
    answerText: '3  (5 + 5 + 1)',
  },
  expected: 3,
  complexity: { time: 'O(amount · coins)', space: 'O(amount)' },
  code: [
    'def coin_change(coins, amount):',
    '    INF = amount + 1',
    '    dp = [0] + [INF] * amount',
    '    for x in range(1, amount + 1):',
    '        for c in coins:',
    '            if c <= x:',
    '                cand = dp[x - c] + 1',
    '                dp[x] = min(dp[x], cand)',
    '    best = dp[amount]',
    '    return best if best < INF else -1',
  ],
  buildTrace(sample) {
    const coins = sample.input.coins;
    const amount = sample.input.amount;
    const INF = amount + 1;
    const frames = [];
    const dp = [0, ...Array(amount).fill(INF)];
    let bestSeen = null;

    const disp = (v) => (v >= INF ? '∞' : String(v));

    const push = (line, note, o = {}) => {
      const x = o.x ?? null;
      const cells = dp.map((v, k) => {
        let state = 'dim';
        if (k < x) state = 'good';
        else if (k === x) state = o.improved ? 'good' : 'active';
        else if (x === null && o.done) state = k === amount ? (o.unreachable ? 'bad' : 'good') : 'good';
        if (o.prevCell !== undefined && k === o.prevCell) state = 'window';
        return { v: disp(v), state };
      });
      const frame = {
        line,
        note,
        views: [
          arr('dp', cells.map((c) => c.v), cells.map((c) => c.state)),
          ptrs(amount + 1, x === null ? [] : [{ name: 'x', index: x, tone: 'accent' }]),
          annot(o.annot ?? '', x === null ? amount : x, amount + 1, o.annotTone ?? 'teal'),
          varsView({
            x: x === null ? '—' : x,
            c: o.c === undefined ? '—' : o.c,
            prev: o.prev === undefined ? '—' : o.prev,
            cand: o.cand === undefined ? '—' : o.cand,
            answer: '—',
            ...(o.v ?? {}),
          }),
        ],
      };
      if (o.finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = o.finalAnswer;
      }
      frames.push(frame);
    };

    push(2, `INF = amount + 1 = ${INF}: a made-up cost larger than any possible answer (at most ${amount} coins), used for "not reachable yet".`);
    push(3, `dp = [0, ∞, …, ∞] with ${amount + 1} cells: making 0 takes 0 coins, and every larger amount starts at the sentinel ${INF} (drawn ∞).`, {
      done: false,
    });

    for (let x = 1; x <= amount; x++) {
      push(4, `x = ${x}: fill dp[${x}] by trying every coin that fits inside ${x}.`, { x });
      const skipped = coins.filter((c) => c > x);
      if (skipped.length) {
        push(
          6,
          skipped.length === coins.length
            ? `x = ${x}: every coin (${skipped.join(', ')}) is larger than ${x}, so the condition c <= x is false and dp[${x}] stays ∞.`
            : `x = ${x}: coins larger than ${x} are skipped: ${skipped.join(', ')} (the condition c <= x is false for them).`,
          { x }
        );
      }
      for (const c of coins) {
        if (c > x) continue;
        const prevVal = dp[x - c];
        const candRaw = prevVal + 1;
        const before = dp[x];
        const improved = candRaw < before;
        if (improved) dp[x] = candRaw;
        const prevDisp = disp(prevVal);
        const candDisp = disp(candRaw);
        const beforeDisp = disp(before);
        const afterDisp = disp(dp[x]);
        let note;
        if (prevVal >= INF) {
          note = `x = ${x}, coin ${c}: dp[${x - c}] is still ∞ (the sentinel ${INF}), so ${INF} + 1 = ${candRaw} cannot beat dp[${x}] = ${beforeDisp}; dp[${x}] stays ${afterDisp}.`;
        } else if (improved) {
          note = `x = ${x}, coin ${c}: dp[${x - c}] + 1 = ${prevVal} + 1 = ${candRaw} < dp[${x}] = ${beforeDisp}, so dp[${x}] becomes ${afterDisp}.`;
        } else {
          note = `x = ${x}, coin ${c}: dp[${x - c}] + 1 = ${prevVal} + 1 = ${candRaw} is not below dp[${x}] = ${beforeDisp}, so dp[${x}] stays ${afterDisp}.`;
        }
        push(8, note, {
          x,
          c,
          prevCell: x - c,
          prev: prevDisp,
          cand: candDisp,
          improved,
          annot: prevVal >= INF ? `coin ${c}: dp[${x - c}] is ∞, no help` : `coin ${c}: dp[${x - c}] + 1 = ${prevVal} + 1 = ${candRaw}`,
          annotTone: improved ? 'teal' : 'neutral',
        });
      }
    }

    bestSeen = dp[amount];
    const reachable = bestSeen < INF;
    push(9, reachable ? `best = dp[${amount}] = ${bestSeen}: the table is full and the last cell holds ${bestSeen} coins.` : `best = dp[${amount}] = ∞ (the sentinel ${INF}): the table is full and the last cell is still unreachable.`, {
      done: true,
      unreachable: !reachable,
      annot: reachable ? `best = dp[${amount}] = ${bestSeen}` : `dp[${amount}] is still ∞`,
      annotTone: reachable ? 'teal' : 'accent',
    });
    push(
      10,
      reachable
        ? `return best = ${bestSeen} because ${bestSeen} < INF = ${INF}: ${bestSeen} coin${bestSeen === 1 ? '' : 's'} is the fewest that makes ${amount}.`
        : `best = ∞ (${INF}) is not < INF = ${INF}, so no combination of ${coins.join(', ')} makes ${amount}: return -1.`,
      {
        done: true,
        unreachable: !reachable,
        annot: reachable ? `return dp[${amount}] = ${bestSeen}` : 'unreachable → return -1',
        annotTone: reachable ? 'teal' : 'accent',
        v: { answer: String(reachable ? bestSeen : -1), x: '—' },
        finalAnswer: reachable ? bestSeen : -1,
      }
    );
    return frames;
  },
  insight:
    'dp[x] is the fewest coins that make x, with dp[0] = 0 as the empty case. Any optimal way to make x ends with some coin c, and the rest must itself be optimal for x - c, so dp[x] = min(dp[x - c] + 1) over coins c ≤ x. Every right-hand side uses a smaller amount, so filling x from 1 upward sees all the values it needs. The sentinel amount + 1 marks unreachable cells, because no real answer can exceed amount coins; if dp[amount] keeps the sentinel, the amount cannot be made.',
  ladder: [
    {
      label: 'Greedy: always take the largest coin that fits',
      complexity: 'O(amount) time · O(1) space',
      note: 'Fast and tempting, but wrong: coins [1, 3, 4] and amount 6 gives 4 + 1 + 1 (three coins) while 3 + 3 is two. Greedy cannot be trusted.',
    },
    {
      label: 'Breadth-first search over remaining amounts',
      complexity: 'O(amount · coins) time · O(amount) space',
      note: 'Each edge subtracts one coin; BFS finds the first time amount - total hits 0. Same bound as the table, but needs a visited array and a queue.',
    },
    {
      label: 'Bottom-up DP table',
      complexity: 'O(amount · coins) time · O(amount) space',
      note: 'Fill dp[x] for x = 1…amount from smaller cells; one array, no queue. Traced above.',
    },
  ],
  followUps: [
    {
      q: 'Why is INF set to amount + 1 instead of a huge number like 10⁹?',
      a: 'Any real answer uses at most amount coins (every coin is worth at least 1), so amount + 1 is larger than every achievable value and small enough that adding 1 never overflows in normal integer ranges. It also makes the final test simply dp[amount] < INF.',
    },
    {
      q: 'How would you reconstruct which coins were used?',
      a: 'Store a choice array when dp[x] improves: choice[x] = c. Walk back from amount: output c = choice[x], set x = x - c, and repeat until x reaches 0. The walk takes O(answer) steps and shows an optimal multiset of coins.',
    },
    {
      q: 'What if each coin could be used only once?',
      a: 'That is the 0/1 knapsack version: iterate coins on the outside and amounts downward from their target so each coin is counted once, or keep a two-dimensional table indexed by coin and amount. Going upward, as here, is what allows unlimited reuse.',
    },
  ],
};

/* ================================================================== */
/* 19. Maximum Depth of Binary Tree — LC 104, Easy, Recursion & DFS    */
/* ================================================================== */

const maximumDepth = {
  id: 'maximum-depth',
  lc: 104,
  title: 'Maximum Depth of Binary Tree',
  shortTitle: 'Maximum Depth',
  difficulty: 'Easy',
  topics: ['Recursion & DFS'],
  structures: ['Tree'],
  tags: ['tree', 'binary tree', 'recursion', 'dfs'],
  statement:
    'Given the root of a binary tree, return how many nodes lie on the longest path from the root down to a leaf (the tree\'s maximum depth). An empty tree has depth 0.',
  sample: {
    input: {
      nodes: [
        { v: 3, left: 1, right: 2 },
        { v: 9, left: null, right: null },
        { v: 20, left: 3, right: 4 },
        { v: 15, left: null, right: null },
        { v: 7, left: null, right: null },
      ],
    },
    answer: 3,
    inputText: 'root = [3, 9, 20, null, null, 15, 7]',
    answerText: '3',
  },
  expected: 3,
  complexity: { time: 'O(n)', space: 'O(h)' },
  code: [
    'def max_depth(root):',
    '    if root is None:',
    '        return 0',
    '    left = max_depth(root.left)',
    '    right = max_depth(root.right)',
    '    return 1 + max(left, right)',
  ],
  buildTrace(sample) {
    const spec = sample.input.nodes;
    const frames = [];
    const nodes = spec.map((nd) => ({ v: nd.v, left: nd.left ?? null, right: nd.right ?? null }));
    const root = 0;
    const stackFrames = []; // active calls, bottom -> top: { idx, left, right }
    const done = new Set();

    let maxStack = 1;
    const probe = (idx, d) => {
      maxStack = Math.max(maxStack, d);
      if (nodes[idx].left !== null) probe(nodes[idx].left, d + 1);
      if (nodes[idx].right !== null) probe(nodes[idx].right, d + 1);
    };
    probe(root, 1);

    const push = (line, note, o = {}) => {
      const top = stackFrames[stackFrames.length - 1];
      const cur = top ? top.idx : null;
      const states = nodes.map((_, k) => {
        if (done.has(k)) return 'good';
        if (k === cur) return 'active';
        if (stackFrames.some((f) => f.idx === k)) return 'window';
        return 'idle';
      });
      const stackItems = stackFrames.map((f, k) => ({
        v: nodes[f.idx].v,
        state: done.has(f.idx) ? 'good' : k === stackFrames.length - 1 ? 'active' : 'window',
      }));
      const leftTxt = top && top.left !== null ? String(top.left) : '—';
      const rightTxt = top && top.right !== null ? String(top.right) : '—';
      const frame = {
        line,
        note,
        views: [
          treeView(
            nodes.map((nd, k) => ({ v: nd.v, left: nd.left, right: nd.right, state: states[k] })),
            cur === null ? [] : [{ name: 'node', node: cur, tone: 'accent' }]
          ),
          stackView('call stack', stackItems, maxStack),
          varsView({
            node: cur === null ? 'None' : nodes[cur].v,
            left: leftTxt,
            right: rightTxt,
            depth: o.depth === undefined ? '—' : o.depth,
            answer: o.answer === undefined ? '—' : o.answer,
          }),
        ],
      };
      if (o.finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = o.finalAnswer;
      }
      frames.push(frame);
    };

    const enter = (idx) => {
      const node = nodes[idx];
      stackFrames.push({ idx, left: null, right: null });
      push(2, `max_depth(${node.v}) starts: root is node ${node.v}, not None, so the base case does not fire and its children are next.`);

      if (node.left === null) {
        stackFrames[stackFrames.length - 1].left = 0;
        push(4, `At node ${node.v}: root.left is None, so max_depth(None) reaches line 2, returns 0 on line 3, and left = 0.`);
      } else {
        const child = nodes[node.left];
        push(4, `At node ${node.v}: root.left is node ${child.v}, so line 4 calls max_depth(${child.v}) and waits for its answer.`);
        const val = enter(node.left);
        stackFrames[stackFrames.length - 1].left = val;
      }

      if (node.right === null) {
        stackFrames[stackFrames.length - 1].right = 0;
        push(5, `At node ${node.v}: left = ${stackFrames[stackFrames.length - 1].left} is known; root.right is None, so max_depth(None) returns 0 and right = 0.`);
      } else {
        const child = nodes[node.right];
        const leftVal = stackFrames[stackFrames.length - 1].left;
        push(5, `At node ${node.v}: left = ${leftVal} came back from the left subtree; root.right is node ${child.v}, so line 5 calls max_depth(${child.v}).`);
        const val = enter(node.right);
        stackFrames[stackFrames.length - 1].right = val;
      }

      const top = stackFrames[stackFrames.length - 1];
      const depth = 1 + Math.max(top.left, top.right);
      done.add(idx);
      const isRoot = stackFrames.length === 1;
      push(
        6,
        isRoot
          ? `At node ${node.v}: return 1 + max(left, right) = 1 + max(${top.left}, ${top.right}) = ${depth}. max_depth(${node.v}) is the root's answer: the tree has depth ${depth}.`
          : `At node ${node.v}: return 1 + max(left, right) = 1 + max(${top.left}, ${top.right}) = ${depth}; that value is handed back to its caller.`,
        { depth, answer: isRoot ? String(depth) : '—', finalAnswer: isRoot ? depth : undefined }
      );
      stackFrames.pop();
      return depth;
    };

    enter(root);
    return frames;
  },
  insight:
    'The depth of a tree is 1 plus the larger depth of its two subtrees, and an empty subtree has depth 0. That recursive definition is also the algorithm: solve both children first because the parent cannot pick a larger value until both answers are in. Each node is visited once, so time is O(n); the call stack grows to the height h of the tree, which is O(log n) when balanced but O(n) for a chain.',
  ladder: [
    {
      label: 'Walk every root-to-leaf path and take the longest',
      complexity: 'O(n · h) time · O(h) space',
      note: 'Enumerate all paths and measure each; easy to picture but repeats work on skewed trees.',
    },
    {
      label: 'Breadth-first search, count levels',
      complexity: 'O(n) time · O(n) space',
      note: 'Queue the root, process one whole level per round and count rounds. Linear, but the queue can hold half the tree at once.',
    },
    {
      label: 'Recursive post-order DFS: 1 + max(left, right)',
      complexity: 'O(n) time · O(h) space',
      note: 'Each node adds one to the deeper child; the stack is only the current root-to-node path. Traced above.',
    },
  ],
  followUps: [
    {
      q: 'What is the space complexity of the recursive solution?',
      a: 'O(h) for the call stack, where h is the tree height, because only one root-to-leaf path is on the stack at a time. That is O(log n) for a balanced tree but O(n) for a completely skewed one, so a skewed input is the recursion-limit risk.',
    },
    {
      q: 'How would you also compute the diameter of the tree?',
      a: 'In the same post-order pass, at each node compute leftDepth + rightDepth and keep the maximum as a running diameter. Each node still returns its own depth to its parent, so one O(n) traversal answers both.',
    },
    {
      q: 'How would you compute depth iteratively to avoid recursion limits?',
      a: 'Use an explicit stack of (node, depth) pairs and keep the largest depth seen, or use BFS with a queue and count levels. Both simulate the recursion without growing Python\'s call stack.',
    },
  ],
};

/* ================================================================== */
/* 20. Contains Duplicate — LC 217, Easy, Hash Map                     */
/* ================================================================== */

const containsDuplicate = {
  id: 'contains-duplicate',
  lc: 217,
  title: 'Contains Duplicate',
  shortTitle: 'Contains Duplicate',
  difficulty: 'Easy',
  topics: ['Hash Map'],
  structures: ['Array', 'Hash Table'],
  tags: ['array', 'hash map', 'set', 'duplicates'],
  statement:
    'Given a list of numbers, decide whether any value appears at least twice. Return true as soon as one number repeats, and false when every entry is distinct.',
  sample: {
    input: { nums: [1, 2, 3, 1] },
    answer: true,
    inputText: 'nums = [1,2,3,1]',
    answerText: 'true',
  },
  expected: true,
  complexity: { time: 'O(n)', space: 'O(n)' },
  code: [
    'def contains_duplicate(nums):',
    '    seen = set()',
    '    for x in nums:',
    '        if x in seen:',
    '            return True',
    '        seen.add(x)',
    '    return False',
  ],
  buildTrace(sample) {
    const nums = sample.input.nums;
    const n = nums.length;
    const frames = [];
    const seen = [];
    let shownSeen = [];
    const states = Array(n).fill('idle');

    const push = (line, note, o = {}) => {
      const frame = {
        line,
        note,
        views: [
          arr('nums', nums, states),
          ptrs(n, o.i == null ? [] : [{ name: 'i', index: o.i, tone: 'accent' }]),
          mapView(
            'seen',
            shownSeen.map((x) => ({
              k: String(x),
              v: '✓',
              state: (o.mapStates ?? {})[String(x)] ?? 'idle',
            }))
          ),
          varsView({
            i: o.i == null ? '—' : o.i,
            x: o.x == null ? '—' : o.x,
            seen: shownSeen.length ? `{${shownSeen.join(', ')}}` : '{}',
            answer: '—',
            ...(o.v ?? {}),
          }),
        ],
      };
      if (o.finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = o.finalAnswer;
      }
      frames.push(frame);
    };

    push(2, 'seen = set(): nothing has been read yet, so no value has had a chance to repeat.');
    for (let i = 0; i < n; i++) {
      const x = nums[i];
      states[i] = 'active';
      const hit = seen.includes(x);
      push(
        4,
        hit
          ? `i = ${i}: x = nums[${i}] = ${x} is already in seen, so ${x} has appeared earlier in the array.`
          : `i = ${i}: x = nums[${i}] = ${x} is not in seen - this is the first time ${x} shows up.`,
        { i, x, mapStates: hit ? { [String(x)]: 'bad' } : {} }
      );
      if (hit) {
        for (let j = 0; j < i; j++) if (nums[j] === x) states[j] = 'bad';
        states[i] = 'bad';
        push(
          5,
          `Return True: nums[${i}] = ${x} repeats the earlier ${x}, so the array contains a duplicate.`,
          { i, x, mapStates: { [String(x)]: 'bad' }, v: { answer: 'true' }, finalAnswer: true }
        );
        return frames;
      }
      seen.push(x);
      shownSeen = seen.slice();
      states[i] = 'good';
      push(6, `seen.add(${x}) records ${x} as read; seen now holds {${seen.join(', ')}}.`, {
        i,
        x,
        mapStates: { [String(x)]: 'active' },
      });
    }
    push(7, `The loop ends with ${n} distinct values in seen, so no value repeated: return False.`, {
      v: { answer: 'false' },
      finalAnswer: false,
    });
    return frames;
  },
  insight:
    'A set answers "have I seen this exact value before?" in average O(1), so one left-to-right pass is enough: check before inserting, and the first value that is already present is the duplicate. The map only ever holds distinct values, which caps its size at n and is why the extra space is O(n).',
  ladder: [
    {
      label: 'Compare every pair',
      complexity: 'O(n²) time · O(1) space',
      note: 'Two nested loops test every pair; correct, honest for tiny inputs, and too slow for large arrays.',
    },
    {
      label: 'Sort, then compare neighbours',
      complexity: 'O(n log n) time · O(1) space',
      note: 'After sorting, equal values sit next to each other; mutates the input and uses O(1) extra besides the sort.',
    },
    {
      label: 'One pass with a set',
      complexity: 'O(n) time · O(n) space',
      note: 'Trade O(n) memory for a single scan and an early exit at the first repeat; the version traced above.',
    },
  ],
  followUps: [
    {
      q: 'How would you solve it with O(1) extra space if you may not sort?',
      a: 'There is no general O(n) answer for arbitrary integers without extra memory; sorting in place gives O(n log n) time and O(1) extra space. If the values are bounded to 1..n, a cyclic-placement scan can also mark seen values in place.',
    },
    {
      q: 'What changes if the numbers arrive as a stream?',
      a: 'The same set works online: each arriving value is checked and inserted, and you answer true the moment a repeat appears. The price is that the set keeps every distinct value forever unless the stream promises a bounded value range.',
    },
    {
      q: 'How would you check whether any value appears at least k times?',
      a: 'Keep a count per value instead of a set. Increment the count for each incoming value and return true when any count reaches k; the map then stores counts, so it is the same one-pass shape with one extra addition.',
    },
  ],
};

/* ================================================================== */
/* 21. Group Anagrams — LC 49, Medium, Hash Map + Sort & Sweep         */
/* ================================================================== */

const groupAnagrams = {
  id: 'group-anagrams',
  lc: 49,
  title: 'Group Anagrams',
  shortTitle: 'Group Anagrams',
  difficulty: 'Medium',
  topics: ['Hash Map', 'Sort & Sweep'],
  structures: ['Array', 'Hash Table', 'String'],
  tags: ['array', 'string', 'hash map', 'anagram', 'grouping'],
  statement:
    'Given a list of words, bundle together the ones that are anagrams of each other - same letters with the same counts - and return the groups in any order.',
  sample: {
    input: { strs: ['eat', 'tea', 'tan', 'ate', 'nat', 'bat'] },
    answer: [
      ['eat', 'tea', 'ate'],
      ['tan', 'nat'],
      ['bat'],
    ],
    inputText: 'strs = ["eat","tea","tan","ate","nat","bat"]',
    answerText: '[["eat","tea","ate"],["tan","nat"],["bat"]]',
  },
  expected: [
    ['eat', 'tea', 'ate'],
    ['tan', 'nat'],
    ['bat'],
  ],
  complexity: { time: 'O(n · k log k)', space: 'O(n · k)' },
  code: [
    'def group_anagrams(strs):',
    '    groups = {}',
    '    for s in strs:',
    "        key = ''.join(sorted(s))",
    '        if key not in groups:',
    '            groups[key] = []',
    '        groups[key].append(s)',
    '    return list(groups.values())',
  ],
  buildTrace(sample) {
    const strs = sample.input.strs.map((s) => String(s));
    const n = strs.length;
    const frames = [];
    const groups = {};
    const order = [];
    const states = Array(n).fill('idle');

    const entries = (stateFor = {}) =>
      order.map((k) => ({
        k,
        v: groups[k].join(' '),
        state: stateFor[k] || 'idle',
      }));

    const push = (line, note, o = {}) => {
      const frame = {
        line,
        note,
        views: [
          arr('strs', strs, states),
          ptrs(n, o.i == null ? [] : [{ name: 'i', index: o.i, tone: 'accent' }]),
          annot(o.annot ?? '', o.annotAt ?? 0, n, 'gold'),
          mapView('groups', o.entries ?? entries()),
          varsView({
            i: o.i == null ? '—' : o.i,
            s: o.s ?? '—',
            key: o.key ?? '—',
            groups: order.length,
            answer: '—',
            ...(o.v ?? {}),
          }),
        ],
      };
      if (o.finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = o.finalAnswer;
      }
      frames.push(frame);
    };

    push(2, 'groups = {}: no words have been filed yet. Each group is keyed by the letters of its words sorted into alphabetical order.');
    for (let i = 0; i < n; i++) {
      const s = strs[i];
      const key = Array.from(s).sort().join('');
      states[i] = 'active';
      push(4, `i = ${i}: sort the letters of "${s}" to get key = "${key}"; anagrams always produce the same key.`, {
        i,
        s,
        key,
        annot: `key = ${key}`,
        annotAt: i,
        entries: entries(),
      });
      const exists = Object.prototype.hasOwnProperty.call(groups, key);
      push(
        5,
        exists
          ? `key "${key}" is already in groups (it holds ${groups[key].join(', ')}), so reuse that list.`
          : `key "${key}" is not in groups yet, so this word starts a brand-new group.`,
        {
          i,
          s,
          key,
          annot: `key = ${key}`,
          annotAt: i,
          entries: entries(exists ? { [key]: 'active' } : {}),
        }
      );
      if (!exists) {
        groups[key] = [];
        order.push(key);
        push(6, `Create an empty list for this key: groups["${key}"] = [].`, {
          i,
          s,
          key,
          annot: `key = ${key}`,
          annotAt: i,
          entries: entries({ [key]: 'active' }),
        });
      }
      groups[key].push(s);
      states[i] = 'good';
      push(7, `groups["${key}"].append("${s}") files "${s}" with its anagrams; that group now holds ${groups[key].length} word${groups[key].length === 1 ? '' : 's'}.`, {
        i,
        s,
        key,
        annot: `key = ${key}`,
        annotAt: i,
        entries: entries({ [key]: 'good' }),
      });
    }

    const answer = order.map((k) => groups[k].slice());
    for (let i = 0; i < n; i++) states[i] = 'good';
    push(8, `Return list(groups.values()): the ${n} words collapsed into ${order.length} groups, one per distinct sorted-letter key.`, {
      annot: '',
      annotAt: 0,
      entries: entries(order.reduce((m, k) => ((m[k] = 'good'), m), {})),
      v: { i: '—', s: '—', key: '—', answer: JSON.stringify(answer) },
      finalAnswer: answer,
    });
    return frames;
  },
  insight:
    'Two words are anagrams exactly when their letters sorted into alphabetical order are identical, so that sorted string is a canonical key. Hashing each word to its key and appending the word to the matching list groups everything in one pass; the order of groups and the order inside each group follow first appearance and are irrelevant to the answer.',
  ladder: [
    {
      label: 'Compare every pair of words',
      complexity: 'O(n² · k log k) time · O(n · k) space',
      note: 'Sort each word once and compare fingerprints pairwise to build groups; needlessly quadratic when n grows.',
    },
    {
      label: 'Key by a 26-letter count tuple',
      complexity: 'O(n · k) time · O(n · k) space',
      note: 'Build a fixed 26-slot count signature per word instead of sorting it; faster on long words, same hashing idea.',
    },
    {
      label: 'Sort each word into a dictionary key',
      complexity: 'O(n · k log k) time · O(n · k) space',
      note: 'The sorted string is the key and a list of words is the value; short, clear, and the version traced above.',
    },
  ],
  followUps: [
    {
      q: 'Why is the sorted string a safe key for anagrams?',
      a: 'Sorting discards the original order and keeps only the multiset of letters, so two words map to the same sorted string exactly when one is a rearrangement of the other. Equal keys therefore mean equal letter counts, which is the definition of an anagram.',
    },
    {
      q: 'What if the alphabet is huge, or the words are very long?',
      a: 'Use a count signature keyed by the characters that actually occur (a sorted tuple of (character, count) pairs) or a canonical 26-letter counts tuple. That avoids sorting the whole word and still gives equal keys only for anagrams.',
    },
    {
      q: 'How would you keep the output order deterministic?',
      a: 'Python dictionaries preserve insertion order, so groups appear in the order their first word arrived and words appear in input order. If the judge wants groups sorted, sort the final list of lists by their first word; the grouping itself is unchanged.',
    },
  ],
};

/* ================================================================== */
/* 22. Top K Frequent Elements — LC 347, Medium, Heap / Buckets        */
/* ================================================================== */

const topKFrequent = {
  id: 'top-k-frequent-elements',
  lc: 347,
  title: 'Top K Frequent Elements',
  shortTitle: 'Top K Frequent',
  difficulty: 'Medium',
  topics: ['Heap'],
  structures: ['Array', 'Hash Table', 'Heap'],
  tags: ['array', 'hash map', 'heap', 'bucket sort', 'frequency'],
  statement:
    'Given a list of numbers and an integer k, return the k values that occur most often, in any order. The tests guarantee that the answer is unique, though ties may be returned in any order.',
  sample: {
    input: { nums: [1, 1, 1, 2, 2, 3], k: 2 },
    answer: [1, 2],
    inputText: 'nums = [1,1,1,2,2,3], k = 2',
    answerText: '[1, 2]',
  },
  expected: [1, 2],
  complexity: { time: 'O(n)', space: 'O(n)' },
  code: [
    'def top_k_frequent(nums, k):',
    '    count = {}',
    '    for x in nums:',
    '        count[x] = count.get(x, 0) + 1',
    '    n = len(nums)',
    '    buckets = [[] for _ in range(n + 1)]',
    '    for x, c in count.items():',
    '        buckets[c].append(x)',
    '    out = []',
    '    for c in range(n, 0, -1):',
    '        for x in buckets[c]:',
    '            out.append(x)',
    '            if len(out) == k:',
    '                return out',
    '    return out',
  ],
  buildTrace(sample) {
    const nums = sample.input.nums;
    const k = sample.input.k;
    const n = nums.length;
    const frames = [];
    const count = {};
    const countOrder = [];
    const buckets = Array.from({ length: n + 1 }, () => []);
    const out = [];
    const states = Array(n).fill('idle');
    const outCells = (o = {}) =>
      Array.from({ length: n }, (_, idx) => ({
        v: idx < out.length ? out[idx] : '·',
        state: idx < out.length ? (o.outState ?? 'good') : 'dim',
      }));
    const mapEntries = (activeX = null) =>
      countOrder.map((x) => ({
        k: String(x),
        v: count[x],
        state: activeX !== null && String(x) === String(activeX) ? 'active' : 'idle',
      }));

    const push = (line, note, o = {}) => {
      const frame = {
        line,
        note,
        views: [
          arr('nums', nums, states),
          arr(
            'out',
            outCells(o).map((c) => c.v),
            outCells(o).map((c) => c.state)
          ),
          ptrs(n, o.i == null ? [] : [{ name: 'i', index: o.i, tone: 'accent' }]),
          mapView('count', mapEntries(o.activeX ?? null)),
          varsView({
            i: o.i == null ? '—' : o.i,
            x: o.x == null ? '—' : o.x,
            k,
            out: `[${out.join(', ')}]`,
            answer: '—',
            ...(o.v ?? {}),
          }),
        ],
      };
      if (o.finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = o.finalAnswer;
      }
      frames.push(frame);
    };

    push(2, 'count = {}: no value has been tallied yet; the first pass will count how often each number occurs.');
    for (let i = 0; i < n; i++) {
      const x = nums[i];
      states[i] = 'active';
      const before = count[x] ?? 0;
      if (before === 0) countOrder.push(x);
      count[x] = before + 1;
      states[i] = 'good';
      push(4, `i = ${i}: x = nums[${i}] = ${x}; count[${x}] = ${before} + 1 = ${count[x]}.`, {
        i,
        x,
        activeX: x,
      });
    }

    push(5, `n = len(nums) = ${n}: no value can occur more than ${n} times, so ${n + 1} buckets cover every possible frequency.`, {
      x: '—',
    });
    push(6, `Create buckets = [[], ..., []] (${n + 1} lists): buckets[c] will hold the values seen exactly c times.`, {
      x: '—',
    });

    for (const x of countOrder) {
      const c = count[x];
      buckets[c].push(x);
      push(8, `x = ${x} appears c = ${c} time${c === 1 ? '' : 's'}, so buckets[${c}] becomes [${buckets[c].join(', ')}].`, {
        x,
        activeX: x,
      });
    }

    push(9, 'out = []: walking frequencies from high to low will fill the result with the most frequent values first.', {
      x: '—',
    });

    for (let c = n; c >= 1; c--) {
      if (buckets[c].length === 0) {
        push(10, `c = ${c}: buckets[${c}] is empty, so no value occurs exactly ${c} time${c === 1 ? '' : 's'}; move on.`, { x: '—' });
        continue;
      }
      push(11, `c = ${c}: buckets[${c}] = [${buckets[c].join(', ')}] is non-empty, so these values are the next most frequent.`, {
        x: '—',
      });
      for (const x of buckets[c]) {
        out.push(x);
        const done = out.length === k;
        push(
          12,
          done
            ? `out.append(${x}) makes out = [${out.join(', ')}]; its length is now ${out.length} = k.`
            : `out.append(${x}) makes out = [${out.join(', ')}]; length ${out.length} is still below k = ${k}.`,
          { x, activeX: x }
        );
        if (done) {
          push(14, `len(out) = ${k} = k, so return out = [${out.join(', ')}]: the ${k} most frequent values.`, {
            x: '—',
            activeX: x,
            v: { answer: `[${out.join(', ')}]` },
            finalAnswer: out.slice(),
          });
          return frames;
        }
      }
    }
    push(15, `The frequency walk is over and out has ${out.length} value${out.length === 1 ? '' : 's'}: return [${out.join(', ')}].`, {
      x: '—',
      v: { answer: `[${out.join(', ')}]` },
      finalAnswer: out.slice(),
    });
    return frames;
  },
  insight:
    'Counting values in a hash map is the easy half. The trick is that a value seen c times has a small integer label c between 1 and n, so instead of sorting the counts you can place each value into bucket c; walking the buckets from n down to 1 then yields values in decreasing frequency order, and you stop as soon as k values are collected. That is O(n) time and O(n) space with no log factor.',
  ladder: [
    {
      label: 'Sort distinct values by count',
      complexity: 'O(n log n) time · O(n) space',
      note: 'Count first, then sort the (value, count) pairs and take the first k; simple, but the sort dominates.',
    },
    {
      label: 'Min-heap of size k',
      complexity: 'O(n log k) time · O(n) space',
      note: 'Keep the k highest counts in a heap while scanning the map; the classic choice when n is huge or the data streams.',
    },
    {
      label: 'Bucket by frequency',
      complexity: 'O(n) time · O(n) space',
      note: 'Counts are bounded by n, so buckets indexed by count replace the sort entirely; the version traced above.',
    },
  ],
  followUps: [
    {
      q: 'Why is bucket sort valid when the frequencies are unbounded?',
      a: 'They are not unbounded: a value can occur at most len(nums) times, so every count falls in 1..n. Buckets indexed by that count therefore cover all frequencies, and scanning them from n down to 1 needs no comparison sort.',
    },
    {
      q: 'When would you prefer the heap instead of the buckets?',
      a: 'When the data arrives as a stream or n is so large that an array of n + 1 lists is wasteful, or when k is tiny relative to the number of distinct values. A min-heap of size k uses O(k) extra space and O(n log k) time, and works online.',
    },
    {
      q: 'How do you break ties when two values have the same frequency?',
      a: 'The problem usually promises a unique answer. If not, any order among tied values is accepted; if a specific tie-break is required (for example the smaller value first), sort each bucket before collecting or use a heap keyed by (count, -value).',
    },
  ],
};

/* ================================================================== */
/* 23. Valid Sudoku — LC 36, Medium, Hash Map                          */
/* ================================================================== */

const SUDOKU_SAMPLE = [
  '53..7....',
  '6..195...',
  '.98....6.',
  '8...6...3',
  '4..8.3..1',
  '7...2...6',
  '.6....28.',
  '...419..5',
  '....8..79',
];

const validSudoku = {
  id: 'valid-sudoku',
  lc: 36,
  title: 'Valid Sudoku',
  shortTitle: 'Valid Sudoku',
  difficulty: 'Medium',
  topics: ['Hash Map'],
  structures: ['Matrix', 'Hash Table'],
  tags: ['matrix', 'grid', 'hash map', 'sudoku', 'set'],
  statement:
    'A 9x9 Sudoku board is partially filled with digits 1-9 and "." for empty cells. Decide whether the filled cells already break any rule: no digit may repeat in a row, a column, or a 3x3 box.',
  sample: {
    input: { board: SUDOKU_SAMPLE },
    answer: true,
    inputText: 'board = 9x9 grid ("." = empty)',
    answerText: 'true',
  },
  expected: true,
  complexity: { time: 'O(1)', space: 'O(1)' },
  code: [
    'def is_valid_sudoku(board):',
    '    seen = set()',
    '    for r in range(9):',
    '        for c in range(9):',
    '            v = board[r][c]',
    '            if v == ".":',
    '                continue',
    '            b = (r // 3) * 3 + c // 3',
    '            keys = [f"r{r}{v}", f"c{c}{v}",',
    '                    f"b{b}{v}"]',
    '            for k in keys:',
    '                if k in seen:',
    '                    return False',
    '                seen.add(k)',
    '    return True',
  ],
  buildTrace(sample) {
    const board = sample.input.board.map((row) => (Array.isArray(row) ? row.join('') : String(row)));
    const frames = [];
    const seen = new Set();
    let filled = 0;
    let skipped = 0;
    let shownNonEmpty = 0;
    let shownDot = false;

    const inUnit = (unit, r, c) => {
      if (!unit) return false;
      if (unit.type === 'row') return r === unit.index;
      if (unit.type === 'col') return c === unit.index;
      return Math.floor(r / 3) === Math.floor(unit.index / 3) && Math.floor(c / 3) === Math.floor(unit.index % 3);
    };
    const unitWord = (kind) => (kind === 'r' ? 'row' : kind === 'c' ? 'column' : 'box');
    const cells = (o = {}) => {
      const out = [];
      for (let r = 0; r < 9; r++) {
        const row = [];
        for (let c = 0; c < 9; c++) {
          const v = board[r][c];
          let state = v === '.' ? 'dim' : 'idle';
          if (o.conflict && o.conflict.some(([rr, cc]) => rr === r && cc === c)) state = 'bad';
          else if (o.active && o.active[0] === r && o.active[1] === c) state = 'active';
          else if (inUnit(o.unit, r, c) && v !== '.') state = 'visited';
          else if (o.done && v !== '.') state = 'good';
          row.push({ v, state });
        }
        out.push(row);
      }
      return out;
    };
    const unitEntries = (r, c, b, v, st) => [
      { k: `row ${r}`, v, state: st.row || 'idle' },
      { k: `col ${c}`, v, state: st.col || 'idle' },
      { k: `box ${b}`, v, state: st.box || 'idle' },
    ];
    const push = (line, note, o = {}) => {
      const frame = {
        line,
        note,
        views: [
          gridView('board', cells(o), o.cursorRow ?? null),
          mapView('seen keys', o.map ?? []),
          varsView({
            r: o.active ? o.active[0] : '—',
            c: o.active ? o.active[1] : '—',
            v: o.v ?? '—',
            box: o.box ?? '—',
            keys: o.keys ?? '—',
            answer: '—',
            ...(o.vars ?? {}),
          }),
        ],
      };
      if (o.finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = o.finalAnswer;
      }
      frames.push(frame);
    };

    push(2, 'seen = set(): no key is stored yet. Every filled cell will add one key for its row, one for its column and one for its 3x3 box.', {});
    push(3, 'Start the row-major scan at r = 0, c = 0; cells that hold "." are empty and will be skipped.', { cursorRow: 0 });

    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const v = board[r][c];
        if (v === '.') {
          skipped += 1;
          if (!shownDot && shownNonEmpty >= 2 && shownNonEmpty < 4) {
            shownDot = true;
            push(6, `board[${r}][${c}] = "." is empty, so continue skips it: no key is checked and nothing is added to seen.`, {
              active: [r, c],
              cursorRow: r,
            });
          }
          continue;
        }
        filled += 1;
        const b = Math.floor(r / 3) * 3 + Math.floor(c / 3);
        const keys = [`r${r}${v}`, `c${c}${v}`, `b${b}${v}`];
        const badKey = keys.find((k) => seen.has(k));
        if (badKey) {
          const kind = badKey[0];
          const unit = kind === 'r' ? { type: 'row', index: r } : kind === 'c' ? { type: 'col', index: c } : { type: 'box', index: b };
          let prior = null;
          for (let rr = 0; rr < 9 && !prior; rr++) {
            for (let cc = 0; cc < 9; cc++) {
              if (rr > r || (rr === r && cc >= c)) continue;
              if (board[rr][cc] !== v) continue;
              if (kind === 'r' && rr !== r) continue;
              if (kind === 'c' && cc !== c) continue;
              if (kind === 'b' && (Math.floor(rr / 3) !== Math.floor(r / 3) || Math.floor(cc / 3) !== Math.floor(c / 3))) continue;
              prior = [rr, cc];
              break;
            }
          }
          const unitLabel = `${unitWord(kind)} ${kind === 'b' ? b : kind === 'r' ? r : c}`;
          push(
            13,
            `Conflict at board[${r}][${c}] = "${v}": ${v} already appears in ${unitLabel}${prior ? ` at board[${prior[0]}][${prior[1]}]` : ''}, so return False.`,
            {
              active: [r, c],
              conflict: prior ? [[r, c], prior] : [[r, c]],
              unit,
              cursorRow: r,
              v,
              box: b,
              keys: keys.join(' '),
              map: unitEntries(r, c, b, v, {
                row: kind === 'r' ? 'bad' : 'good',
                col: kind === 'c' ? 'bad' : 'good',
                box: kind === 'b' ? 'bad' : 'good',
              }),
              vars: { answer: 'false' },
              finalAnswer: false,
            }
          );
          return frames;
        }

        if (shownNonEmpty === 0) {
          push(5, `board[${r}][${c}] = "${v}": read the cell. It is not ".", so its digit must be validated against three rules.`, {
            active: [r, c],
            cursorRow: r,
            v,
          });
          push(8, `Its 3x3 box is b = (${r} // 3) * 3 + ${c} // 3 = ${b}: this cell sits in row ${r}, column ${c} and box ${b}.`, {
            active: [r, c],
            cursorRow: r,
            v,
            box: b,
          });
          push(9, `Build the three keys for ${v}: r${r}${v} for its row, c${c}${v} for its column and b${b}${v} for its box.`, {
            active: [r, c],
            cursorRow: r,
            v,
            box: b,
            keys: keys.join(' '),
            map: unitEntries(r, c, b, v, {}),
          });
          push(12, `Row rule: row ${r} has no other "${v}", so key r${r}${v} is not in seen and the row check passes.`, {
            active: [r, c],
            cursorRow: r,
            v,
            box: b,
            keys: keys.join(' '),
            unit: { type: 'row', index: r },
            map: unitEntries(r, c, b, v, { row: 'active' }),
          });
          push(12, `Column rule: column ${c} has no other "${v}", so key c${c}${v} is not in seen and the column check passes.`, {
            active: [r, c],
            cursorRow: r,
            v,
            box: b,
            keys: keys.join(' '),
            unit: { type: 'col', index: c },
            map: unitEntries(r, c, b, v, { row: 'good', col: 'active' }),
          });
          push(12, `Box rule: box ${b} has no other "${v}", so key b${b}${v} is not in seen and the box check passes.`, {
            active: [r, c],
            cursorRow: r,
            v,
            box: b,
            keys: keys.join(' '),
            unit: { type: 'box', index: b },
            map: unitEntries(r, c, b, v, { row: 'good', col: 'good', box: 'active' }),
          });
          for (const kk of keys) seen.add(kk);
          push(14, `All three keys were new, so seen.add stores r${r}${v}, c${c}${v} and b${b}${v}: "${v}" now marks row ${r}, column ${c} and box ${b}.`, {
            active: [r, c],
            cursorRow: r,
            v,
            box: b,
            keys: keys.join(' '),
            map: unitEntries(r, c, b, v, { row: 'good', col: 'good', box: 'good' }),
          });
        } else if (shownNonEmpty < 4) {
          push(5, `board[${r}][${c}] = "${v}": none of r${r}${v}, c${c}${v} or b${b}${v} is in seen, so ${v} is new to row ${r}, column ${c} and box ${b}.`, {
            active: [r, c],
            cursorRow: r,
            v,
            box: b,
            keys: keys.join(' '),
          });
          for (const kk of keys) seen.add(kk);
          push(14, `Record value ${v} in row ${r}, column ${c} and box ${b}: add r${r}${v}, c${c}${v} and b${b}${v} to seen.`, {
            active: [r, c],
            cursorRow: r,
            v,
            box: b,
            keys: keys.join(' '),
            map: unitEntries(r, c, b, v, { row: 'good', col: 'good', box: 'good' }),
          });
        } else {
          for (const kk of keys) seen.add(kk);
        }
        shownNonEmpty += 1;
      }
    }

    push(15, `All 81 cells scanned: ${filled} filled cells added ${filled * 3} keys and ${skipped} empty cells were skipped, with no key repeated. Return True.`, {
      done: true,
      map: [],
      vars: { answer: 'true' },
      finalAnswer: true,
    });
    return frames;
  },
  insight:
    'The three Sudoku rules are the same rule applied to three different groups: a digit may appear once per row, once per column, once per 3x3 box. Give every (group, digit) pair a set key - r0 with 5, c0 with 5, b0 with 5 - and a cell is legal exactly when none of its three keys is already stored. One pass over the 81 cells with a growing set enforces all three rules at once; the work is bounded by a constant, so time and space are O(1).',
  ladder: [
    {
      label: 'Validate rows, columns and boxes separately',
      complexity: 'O(1) time · O(1) space',
      note: 'Three nested scans, one per rule, each using a set per group; a clean first version and still constant time.',
    },
    {
      label: 'One pass with a set of (unit, digit) keys',
      complexity: 'O(1) time · O(1) space',
      note: 'Check the row, column and box key for every filled cell as you scan once; returns early on the first clash. Traced above.',
    },
    {
      label: 'Bitmasks per row, column and box',
      complexity: 'O(1) time · O(1) space',
      note: 'The same idea with 9-bit integers: mask |= 1 << digit and test the bit before setting it; less memory, same logic.',
    },
  ],
  followUps: [
    {
      q: 'Why does one key per (group, digit) work for all three rules?',
      a: 'Each rule is a uniqueness test inside a group: row r cannot hold two 5s, column c cannot hold two 5s, box b cannot hold two 5s. Prefixing the group type keeps row 0, column 0 and box 0 as three independent buckets, so a single set of keys records all three facts without collisions between rules.',
    },
    {
      q: 'How would you change the code to validate a full Sudoku solution instead of a partial board?',
      a: 'Keep the same checks and add a count: every cell must be filled, so reject empty cells outright. With 81 digits and no repeats in rows, columns or boxes, every group of nine holds all digits 1-9, which is exactly a solved board.',
    },
    {
      q: 'Can you avoid the set to get a better constant factor?',
      a: 'Use three arrays of nine 9-bit masks, one per row, column and box. For each filled cell compute the bit 1 << (digit - 1), check the three masks for it, then OR it in. The asymptotic work is the same O(1), but the inner loop does only bit operations.',
    },
  ],
};

/* ================================================================== */
/* 24. Encode and Decode Strings — LC 271, Medium, Design              */
/* ================================================================== */

const encodeDecode = {
  id: 'encode-and-decode-strings',
  lc: 271,
  title: 'Encode and Decode Strings',
  shortTitle: 'Encode & Decode',
  difficulty: 'Medium',
  topics: ['Design'],
  structures: ['Array', 'String'],
  tags: ['string', 'design', 'encoding', 'decoding', 'serialization'],
  statement:
    'Design two functions that turn a list of strings into one flat string and back again, so decode(encode(strs)) returns the original list exactly - even when the words contain any characters at all.',
  sample: {
    input: { strs: ['lint', 'code', 'love', 'you'] },
    answer: ['lint', 'code', 'love', 'you'],
    inputText: 'strs = ["lint","code","love","you"]',
    answerText: '["lint","code","love","you"]  via "4#lint4#code4#love3#you"',
  },
  expected: ['lint', 'code', 'love', 'you'],
  complexity: { time: 'O(N)', space: 'O(N)' },
  code: [
    'def encode(strs):',
    '    out = ""',
    '    for s in strs:',
    '        n = len(s)',
    '        out += str(n) + "#" + s',
    '    return out',
    'def decode(s):',
    '    out = []',
    '    i = 0',
    '    while i < len(s):',
    '        j = i',
    '        while s[j] != "#":',
    '            j += 1',
    '        n = int(s[i:j])',
    '        i = j + 1',
    '        out.append(s[i:i + n])',
    '        i += n',
    '    return out',
  ],
  buildTrace(sample) {
    const strs = sample.input.strs.map((w) => String(w));
    const encoded = strs.map((w) => `${w.length}#${w}`).join('');
    const chunks = [];
    for (let k = 0; k < encoded.length; k += 2) chunks.push(encoded.slice(k, k + 2));
    const size = Math.max(chunks.length, 1);
    if (chunks.length === 0) chunks.push('·');
    const frames = [];

    const toCells = (len) =>
      Array.from({ length: size }, (_, idx) => {
        const start = idx * 2;
        if (start < len) return len >= start + 2 ? chunks[idx] : encoded.slice(start, len);
        return '·';
      });

    const push = (line, note, o = {}) => {
      const isEncode = o.phase === 'encode' || o.phase === 'bridge';
      const values = isEncode ? toCells(o.built ?? 0) : chunks.slice();
      let cellStates;
      if (o.cells) cellStates = o.cells;
      else if (isEncode) {
        cellStates = chunks.map((_, idx) => {
          const start = idx * 2;
          const end = start + 2;
          if (o.tokR !== undefined && o.tokR >= (o.tokL ?? 0) && end - 1 >= o.tokL && start <= o.tokR) return o.tokState ?? 'active';
          if (end <= (o.built ?? 0)) return 'good';
          return 'dim';
        });
      } else {
        cellStates = chunks.map((_, idx) => {
          const start = idx * 2;
          const end = start + 2;
          if (o.tokStart === undefined || o.tokEnd === undefined) return 'idle';
          if (end <= o.tokStart) return 'good';
          if (start < o.tokEnd) return o.tokState ?? 'active';
          return 'idle';
        });
      }
      const wl = o.win ? o.win[0] : 0;
      const wr = o.win ? o.win[1] : -1;
      const frame = {
        line,
        note,
        views: [
          arr('encoded', values, cellStates),
          win(size, wl, wr, 'gold'),
          annot(o.annot ?? '', Math.min(size - 1, o.annotAt ?? 0), size, o.annotTone ?? 'accent'),
          mapView(o.mapLabel ?? 'words', o.map ?? []),
          varsView({
            s: o.s ?? '—',
            n: o.n ?? '—',
            i: o.i ?? '—',
            j: o.j ?? '—',
            out: o.out ?? '—',
            answer: '—',
            ...(o.v ?? {}),
          }),
        ],
      };
      if (o.finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = o.finalAnswer;
      }
      frames.push(frame);
    };

    const wordMap = (stateFor = {}, label, list = strs, values = null) =>
      list.map((w, idx) => ({
        k: String(idx),
        v: values ? values[idx] : w,
        state: stateFor[idx] || 'idle',
      }));

    push(2, 'encode starts with out = "": the flat string is empty and the encoded cells on the left show placeholders until each piece is written.', {
      phase: 'encode',
      built: 0,
      mapLabel: 'words',
      map: wordMap(),
      out: '""',
      annot: '',
    });

    let builtLen = 0;
    for (let w = 0; w < strs.length; w++) {
      const word = strs[w];
      const chunk = `${word.length}#${word}`;
      const tokenStart = builtLen;
      const tokenEnd = builtLen + chunk.length;
      const mapState = {};
      for (let k = 0; k < w; k++) mapState[k] = 'good';
      mapState[w] = 'active';
      push(4, `s = "${word}": n = len("${word}") = ${word.length}. The length tells decode how many characters to read after the "#".`, {
        phase: 'encode',
        built: builtLen,
        s: word,
        n: word.length,
        mapLabel: 'words',
        map: wordMap(mapState),
        out: JSON.stringify(encoded.slice(0, builtLen)),
        annot: `n = ${word.length}`,
        annotAt: Math.floor(builtLen / 2),
        win: [0, -1],
      });
      builtLen = tokenEnd;
      mapState[w] = 'good';
      push(
        5,
        `Append str(n) + "#" + s = "${chunk}": out is now ${builtLen} characters long and ends with "${chunk}".`,
        {
          phase: 'encode',
          built: builtLen,
          tokL: Math.floor(tokenStart / 2),
          tokR: Math.floor((tokenEnd - 1) / 2),
          tokState: 'active',
          s: word,
          n: word.length,
          mapLabel: 'words',
          map: wordMap(mapState),
          out: JSON.stringify(encoded.slice(0, builtLen)),
          annot: `"${chunk}"`,
          annotAt: Math.floor(tokenStart / 2),
          win: [Math.floor(tokenStart / 2), Math.floor((tokenEnd - 1) / 2)],
        }
      );
    }

    push(
      6,
      `encode returns "${encoded}" (${encoded.length} characters). Pass that exact string to decode(s) to rebuild the list.`,
      {
        phase: 'bridge',
        built: encoded.length,
        s: encoded,
        mapLabel: 'words',
        map: wordMap(Object.fromEntries(strs.map((_, idx) => [idx, 'good']))),
        out: JSON.stringify(encoded),
        annot: '',
      }
    );

    const decoded = [];
    let i = 0;
    push(9, 'decode starts with out = [] and i = 0: the cursor sits at the first character of the encoded string.', {
      phase: 'decode',
      tokStart: 0,
      tokEnd: 0,
      s: encoded,
      i: 0,
      mapLabel: 'decoded',
      map: [],
      out: '[]',
      annot: 'i = 0',
      annotAt: 0,
    });

    let wordIndex = 0;
    while (i < encoded.length) {
      const tokStart = i;
      let j = i;
      const settled = Object.fromEntries(decoded.map((_, idx) => [idx, 'good']));
      push(11, `j = i = ${i}: scan forward from s[${j}] = "${encoded[j]}" until a "#" is found, so the digits of the length can be read.`, {
        phase: 'decode',
        tokStart,
        tokEnd: tokStart,
        s: encoded,
        i,
        j,
        mapLabel: 'decoded',
        map: wordMap(settled, 'decoded', decoded),
        out: JSON.stringify(decoded),
        annot: `i = ${i}  j = ${j}`,
        annotAt: Math.floor(i / 2),
        win: [Math.floor(tokStart / 2), Math.floor(j / 2)],
      });
      while (encoded[j] !== '#') {
        j += 1;
        push(
          13,
          `s[${j - 1}] = "${encoded[j - 1]}" is not "#", so j += 1 makes j = ${j}${encoded[j] === '#' ? `; s[${j}] = "#" stops the scan` : ''}.`,
          {
            phase: 'decode',
            tokStart,
            tokEnd: tokStart,
            s: encoded,
            i,
            j,
            mapLabel: 'decoded',
            map: wordMap(settled, 'decoded', decoded),
            out: JSON.stringify(decoded),
            annot: `i = ${i}  j = ${j}`,
            annotAt: Math.floor(j / 2),
            win: [Math.floor(tokStart / 2), Math.floor(j / 2)],
          }
        );
      }
      const n = Number(encoded.slice(i, j));
      push(14, `n = int(s[${i}:${j}]) = int("${encoded.slice(i, j)}") = ${n}: the prefix tells decode to read exactly ${n} character${n === 1 ? '' : 's'}.`, {
        phase: 'decode',
        tokStart,
        tokEnd: tokStart,
        s: encoded,
        i,
        j,
        n,
        mapLabel: 'decoded',
        map: wordMap(settled, 'decoded', decoded),
        out: JSON.stringify(decoded),
        annot: `n = ${n}`,
        annotAt: Math.floor(i / 2),
        win: [Math.floor(tokStart / 2), Math.floor(j / 2)],
      });
      i = j + 1;
      const tokEnd = i + n;
      push(15, `i = j + 1 = ${i}: skip past the "#"; the word itself starts at s[${i}] and has ${n} character${n === 1 ? '' : 's'}.`, {
        phase: 'decode',
        tokStart,
        tokEnd,
        s: encoded,
        i,
        j,
        n,
        mapLabel: 'decoded',
        map: wordMap(settled, 'decoded', decoded),
        out: JSON.stringify(decoded),
        annot: `i = ${i}`,
        annotAt: Math.floor(i / 2),
        win: [Math.floor(tokStart / 2), Math.floor(Math.max(tokStart, tokEnd - 1) / 2)],
      });
      const word = encoded.slice(i, i + n);
      decoded.push(word);
      const decState = Object.fromEntries(decoded.map((_, idx) => [idx, idx === wordIndex ? 'active' : 'good']));
      push(
        16,
        `out.append(s[${i}:${i + n}]) takes "${word}" straight from the encoded string, so its length is ${n}: out = ${JSON.stringify(decoded)}.`,
        {
          phase: 'decode',
          tokStart,
          tokEnd,
          tokState: 'active',
          s: encoded,
          i,
          j,
          n,
          mapLabel: 'decoded',
          map: wordMap(decState, 'decoded', decoded),
          out: JSON.stringify(decoded),
          annot: `"${word}"`,
          annotAt: Math.floor(i / 2),
          win: [Math.floor(tokStart / 2), Math.floor(Math.max(tokStart, tokEnd - 1) / 2)],
        }
      );
      const oldI = i;
      i += n;
      const pastEnd = i >= encoded.length;
      const settle = Object.fromEntries(decoded.map((_, idx) => [idx, 'good']));
      push(
        17,
        pastEnd
          ? `i += n moves i from ${oldI} to ${i}, the end of the string; the outer loop stops and decode is done.`
          : `i += n moves i from ${oldI} to ${i}: the cursor now points at the next length prefix in the encoded string.`,
        {
          phase: 'decode',
          tokStart,
          tokEnd,
          tokState: 'good',
          s: encoded,
          i,
          j,
          n,
          mapLabel: 'decoded',
          map: wordMap(settle, 'decoded', decoded),
          out: JSON.stringify(decoded),
          annot: pastEnd ? '' : `i = ${i}`,
          annotAt: pastEnd ? Math.floor((encoded.length - 1) / 2) : Math.floor(i / 2),
          win: [Math.floor(tokStart / 2), Math.floor(Math.max(tokStart, tokEnd - 1) / 2)],
        }
      );
      wordIndex += 1;
    }

    const answer = decoded.slice();
    push(18, `decode returns out = ${JSON.stringify(answer)}: every piece was split at its "#" and read by its length, so the list matches the original.`, {
      phase: 'decode',
      tokStart: encoded.length,
      tokEnd: encoded.length,
      s: encoded,
      i,
      j: Math.max(0, encoded.length - 1),
      mapLabel: 'decoded',
      map: wordMap(Object.fromEntries(answer.map((_, idx) => [idx, 'good'])), 'decoded', answer),
      out: JSON.stringify(answer),
      annot: '',
      cells: chunks.map(() => 'good'),
      v: { answer: JSON.stringify(answer) },
      finalAnswer: answer,
    });
    return frames;
  },
  insight:
    'A separator alone is ambiguous when words may contain that separator; the length prefix removes the ambiguity because decode never has to guess where a word ends. Encode writes len(word), "#", then the word; decode reads digits until "#" to learn the count, skips the "#", copies exactly that many characters, and repeats until the cursor reaches the end. Every character is written once and read once, so both directions are O(N) in the total length.',
  ladder: [
    {
      label: 'Join with a separator character',
      complexity: 'O(N) time · O(N) space',
      note: 'Simple if the words are known to avoid the delimiter, but it fails the moment a word contains it - not a general solution.',
    },
    {
      label: 'Escape the separator inside words',
      complexity: 'O(N) time · O(N) space',
      note: 'Double the delimiter wherever it occurs and split on single ones; workable, but decoding needs careful escape handling.',
    },
    {
      label: 'Length prefix before every word',
      complexity: 'O(N) time · O(N) space',
      note: 'len(word) + "#" + word is self-describing: decode reads the count and copies that many characters blind. Traced above.',
    },
  ],
  followUps: [
    {
      q: 'Why is a length prefix better than an escaping scheme?',
      a: 'With lengths, decode never scans the payload: it reads a few digits, then copies the next n characters verbatim. Escaping has to inspect every payload character for the escape marker and handle doubled markers, which is more code and more edge cases for the same linear time.',
    },
    {
      q: 'What happens to an empty string in the list?',
      a: 'Encode writes "0#": zero is still a valid length, so decode reads 0 and copies zero characters, appending "". The key is that decode loops while the cursor is inside the string and always consumes at least the "#", so an empty word never causes a stall.',
    },
    {
      q: 'How would you decode a stream that arrives in arbitrary chunks?',
      a: 'Keep a buffer and a state machine: read digits until "#", then wait until n payload characters have arrived, emit the word, and continue. Because each piece is self-describing, you never need the whole encoded string in memory at once - only the current partial piece.',
    },
  ],
};

/* ================================================================== */
/* 25. Longest Consecutive Sequence — LC 128, Medium, Hash Map         */
/* ================================================================== */

const longestConsecutive = {
  id: 'longest-consecutive-sequence',
  lc: 128,
  title: 'Longest Consecutive Sequence',
  shortTitle: 'Longest Consecutive',
  difficulty: 'Medium',
  topics: ['Hash Map'],
  structures: ['Array', 'Hash Table'],
  tags: ['array', 'hash map', 'set', 'consecutive'],
  statement:
    'Given an unsorted list of integers, return the length of the longest run of consecutive values (x, x+1, x+2, ...) that can be formed from the numbers present, ignoring duplicates. Aim for linear time.',
  sample: {
    input: { nums: [100, 4, 200, 1, 3, 2] },
    answer: 4,
    inputText: 'nums = [100,4,200,1,3,2]',
    answerText: '4',
  },
  expected: 4,
  complexity: { time: 'O(n)', space: 'O(n)' },
  code: [
    'def longest_consecutive(nums):',
    '    s = set(nums)',
    '    best = 0',
    '    for x in nums:',
    '        if x - 1 in s:',
    '            continue',
    '        y = x',
    '        while y in s:',
    '            y += 1',
    '        best = max(best, y - x)',
    '    return best',
  ],
  buildTrace(sample) {
    const nums = sample.input.nums;
    const n = nums.length;
    const frames = [];
    const setOrder = [];
    const setHas = new Set();
    for (const v of nums) {
      if (!setHas.has(v)) {
        setHas.add(v);
        setOrder.push(v);
      }
    }
    const states = Array(n).fill('idle');
    let best = 0;
    let bestStart = null;

    const resetStates = () => {
      for (let k = 0; k < n; k++) states[k] = 'idle';
    };
    const push = (line, note, o = {}) => {
      const frame = {
        line,
        note,
        views: [
          arr('nums', nums, states),
          ptrs(n, o.i == null ? [] : [{ name: 'i', index: o.i, tone: 'accent' }]),
          mapView(
            'set',
            setOrder.map((v) => ({
              k: String(v),
              v: '✓',
              state: (o.mapStates ?? {})[String(v)] ?? 'idle',
            }))
          ),
          varsView({
            i: o.i == null ? '—' : o.i,
            x: o.x == null ? '—' : o.x,
            y: o.y == null ? '—' : o.y,
            best: o.best ?? best,
            answer: '—',
            ...(o.v ?? {}),
          }),
        ],
      };
      if (o.finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = o.finalAnswer;
      }
      frames.push(frame);
    };

    push(2, `s = set(nums) = {${setOrder.join(', ')}}: ${setOrder.length} distinct values, and membership is O(1).`, {
      best: '—',
    });
    push(3, 'best = 0: no consecutive run has been measured yet.');

    for (let i = 0; i < n; i++) {
      resetStates();
      const x = nums[i];
      states[i] = 'active';
      const pre = x - 1;
      if (setHas.has(pre)) {
        push(6, `${x} - 1 = ${pre} is in s, so ${x} is not the start of a run - continue to the next number.`, {
          i,
          x,
          mapStates: { [String(x)]: 'window', [String(pre)]: 'window' },
        });
        continue;
      }
      let y = x;
      push(7, `x = ${x}: ${pre} is not in s, so ${x} begins a run; set y = ${x} and walk upward while values are present.`, {
        i,
        x,
        y,
        mapStates: { [String(x)]: 'active' },
      });
      const chainStates = () => {
        const m = {};
        for (let v = x; v < y; v++) m[String(v)] = 'good';
        if (setHas.has(y)) m[String(y)] = 'active';
        return m;
      };
      while (setHas.has(y)) {
        y += 1;
        push(9, `${y - 1} is in s, so the run extends by one: y becomes ${y}.`, {
          i,
          x,
          y,
          mapStates: chainStates(),
        });
      }
      const run = y - x;
      const prevBest = best;
      if (run > best) {
        best = run;
        bestStart = x;
      }
      push(10, `y = ${y} is not in s, so the run from ${x} has length ${y} - ${x} = ${run}; best = max(${prevBest}, ${run}) = ${best}.`, {
        i,
        x,
        y,
        mapStates: chainStates(),
      });
    }

    const goodValues = new Set();
    if (bestStart !== null) for (let v = bestStart; v < bestStart + best; v++) goodValues.add(v);
    for (let k = 0; k < n; k++) states[k] = goodValues.has(nums[k]) ? 'good' : 'dim';
    const finalMap = {};
    for (const v of goodValues) finalMap[String(v)] = 'good';
    const runText =
      best === 1 ? `the single value ${bestStart}` : `${bestStart}, ${bestStart + 1}, ..., ${bestStart + best - 1}`;
    push(11, `Return best = ${best}: the longest run is ${runText} (length ${best}).`, {
      mapStates: finalMap,
      v: { i: '—', x: '—', y: '—', best, answer: String(best) },
      finalAnswer: best,
    });
    return frames;
  },
  insight:
    'The set turns "is x + 1 present?" into O(1), but starting a walk from every number would be quadratic. Only a number whose predecessor x - 1 is absent can begin a run, so only those numbers trigger a walk; every other number is rejected in one lookup. Each value is then visited by exactly one walk, and the outer loop touches n numbers, so the total work is O(n).',
  ladder: [
    {
      label: 'Sort, then scan for breaks',
      complexity: 'O(n log n) time · O(n) space',
      note: 'Sort the values, skip duplicates and count runs; simple and correct, but the sort misses the linear-time target.',
    },
    {
      label: 'Sort and walk with a hash set only for starts',
      complexity: 'O(n log n) time · O(1) space',
      note: 'An in-place sort removes the set; same idea, still pays the log factor and mutates the input.',
    },
    {
      label: 'Hash set and start only at run heads',
      complexity: 'O(n) time · O(n) space',
      note: 'Skip any x whose x - 1 exists, then walk upward from the remaining starts; each value walked once. Traced above.',
    },
  ],
  followUps: [
    {
      q: 'Why is the nested while loop still linear?',
      a: 'A number triggers the walk only when x - 1 is not in the set, so it is the first element of its run. Every value belongs to exactly one run, and only that run head walks it; values that are not heads are rejected by the single x - 1 lookup. Each value is therefore counted at most once.',
    },
    {
      q: 'How would you return the actual sequence, not just its length?',
      a: 'Keep the starting value of the best run whenever best improves, then at the end emit best_start, best_start + 1, ..., best_start + best - 1. The scan is unchanged; only two extra variables are needed for the range record.',
    },
    {
      q: 'What if the numbers are huge or arrive one at a time?',
      a: 'Huge values are fine because the set is hashed by value, not indexed by it. For a stream, keep the set plus boundary lengths in a map: when x arrives, join the runs ending at x - 1 and starting at x + 1 and record the new combined length at both ends - O(1) expected per number.',
    },
  ],
};

/* ================================================================== */
/* 26. Valid Palindrome — LC 125, Easy, Two Pointers                   */
/* ================================================================== */

const validPalindrome = {
  id: 'valid-palindrome',
  lc: 125,
  title: 'Valid Palindrome',
  shortTitle: 'Valid Palindrome',
  difficulty: 'Easy',
  topics: ['Two Pointers'],
  structures: ['String'],
  tags: ['string', 'two pointers', 'palindrome'],
  statement:
    'A phrase is a palindrome if it reads the same forwards and backwards once all non-alphanumeric characters are ignored and letters are compared without regard to case. Decide whether the given string is one.',
  sample: {
    input: { s: 'A man, a plan, a canal: Panama' },
    answer: true,
    inputText: 's = "A man, a plan, a canal: Panama"',
    answerText: 'true',
  },
  expected: true,
  complexity: { time: 'O(n)', space: 'O(1)' },
  code: [
    'def is_palindrome(s):',
    '    l, r = 0, len(s) - 1',
    '    while l < r:',
    '        while l < r and not s[l].isalnum():',
    '            l += 1',
    '        while l < r and not s[r].isalnum():',
    '            r -= 1',
    '        if s[l].lower() != s[r].lower():',
    '            return False',
    '        l, r = l + 1, r - 1',
    '    return True',
  ],
  buildTrace(sample) {
    const chars = Array.from(String(sample.input.s));
    const n = chars.length;
    const frames = [];
    let l = 0;
    let r = n - 1;
    const isAlnum = (ch) => /[a-z0-9]/i.test(ch);
    const show = (ch) => (ch === ' ' ? '␣' : ch);
    const at = (idx) => (idx >= 0 && idx < n ? show(chars[idx]) : '—');

    const push = (line, note, o = {}) => {
      const frame = {
        line,
        note,
        views: [
          mapView(
            's',
            chars.map((ch, idx) => {
              let state = 'idle';
              if (o.bad && (idx === o.bad[0] || idx === o.bad[1])) state = 'bad';
              else if (o.allGood) state = 'good';
              else if (idx < l || idx > r) state = 'good';
              else if (idx === l || idx === r) state = 'active';
              return { k: String(idx), v: show(ch), state };
            })
          ),
          varsView({
            l: o.l ?? l,
            r: o.r ?? r,
            lc: o.lc ?? (l <= r ? at(l) : '—'),
            rc: o.rc ?? (l <= r ? at(r) : '—'),
            answer: '—',
            ...(o.v ?? {}),
          }),
        ],
      };
      if (o.finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = o.finalAnswer;
      }
      frames.push(frame);
    };

    push(2, `l = 0 and r = len(s) - 1 = ${n - 1}: the pointers start at the two ends of this ${n}-character string.`);
    while (l < r) {
      while (l < r && !isAlnum(chars[l])) {
        const old = l;
        l += 1;
        push(5, `s[${old}] = '${chars[old]}' is not a letter or digit, so skip it: l += 1 moves l from ${old} to ${l}.`);
      }
      while (l < r && !isAlnum(chars[r])) {
        const old = r;
        r -= 1;
        push(7, `s[${old}] = '${chars[old]}' is not a letter or digit, so skip it: r -= 1 moves r from ${old} to ${r}.`);
      }
      const a = chars[l];
      const b = chars[r];
      if (a.toLowerCase() !== b.toLowerCase()) {
        push(8, `s[${l}] = '${a}' and s[${r}] = '${b}' still differ after lowercasing, so this pair breaks the palindrome.`, {
          bad: [l, r],
        });
        push(9, `Return False: the mismatch between ${l} and ${r} settles it - no inner pair can repair an outer mismatch.`, {
          bad: [l, r],
          lc: show(a),
          rc: show(b),
          v: { answer: 'false' },
          finalAnswer: false,
        });
        return frames;
      }
      push(
        8,
        a !== b
          ? `s[${l}] = '${a}' and s[${r}] = '${b}' match once both are lowercased, so this outer pair is fine.`
          : `s[${l}] = '${a}' and s[${r}] = '${b}' are the same character, so this outer pair is fine.`
      );
      const oldL = l;
      const oldR = r;
      l += 1;
      r -= 1;
      push(10, `Move both pointers inward: l = ${oldL} + 1 = ${l} and r = ${oldR} - 1 = ${r}.`);
    }
    push(11, `l = ${l} and r = ${r} have met or crossed, so every outer pair matched: return True.`, {
      allGood: true,
      v: { answer: 'true', lc: '—', rc: '—' },
      finalAnswer: true,
    });
    return frames;
  },
  insight:
    'Only the outer pair can disagree first: if s[l] and s[r] match (ignoring case and skipping non-alphanumerics), the question reduces to the substring between them. Two pointers walk inward, each skip and each match advances one pointer, and every character is inspected at most once - O(n) time with O(1) extra space.',
  ladder: [
    {
      label: 'Clean the string, then compare with its reverse',
      complexity: 'O(n) time · O(n) space',
      note: 'Lowercase, filter to alphanumerics and check cleaned == cleaned[::-1]; short and readable, but allocates a copy.',
    },
    {
      label: 'Two pointers skipping non-alphanumerics',
      complexity: 'O(n) time · O(1) space',
      note: 'Walk l and r inward, skip junk from both ends, compare lowercased letters; no copy of the string. Traced above.',
    },
    {
      label: 'Recursive two-pointer check',
      complexity: 'O(n) time · O(n) stack space',
      note: 'Same logic written recursively: compare the ends and recurse inward; elegant, but n/2 stack frames are paid for it.',
    },
  ],
  followUps: [
    {
      q: 'Why compare lc and rc with lower() instead of checking one is the other swapped in case?',
      a: 'Lowercasing both sides is symmetric and handles digits too, which have no case. It turns "A" and "a" into the same character while leaving "1" unchanged, so a single != test covers letters and digits without special cases.',
    },
    {
      q: 'What should the answer be for a string with no letters or digits at all?',
      a: 'True. After skipping every character from both ends the pointers meet, the loop ends, and an empty sequence reads the same both ways - the code returns True without ever comparing a pair.',
    },
    {
      q: 'What if you are allowed to delete at most one character?',
      a: 'On the first mismatch at (l, r), try skipping the left side and the right side: check whether s[l+1..r] or s[l..r-1] is a palindrome with the same two-pointer scan. If either is, return true; otherwise false. The first mismatch is the only place a deletion can help.',
    },
  ],
};

/* ================================================================== */
/* 27. Two Sum II - Input Array Is Sorted — LC 167, Medium, Two Pointers */
/* ================================================================== */

const twoSumII = {
  id: 'two-sum-ii',
  lc: 167,
  title: 'Two Sum II - Input Array Is Sorted',
  shortTitle: 'Two Sum II',
  difficulty: 'Medium',
  topics: ['Two Pointers', 'Binary Search'],
  structures: ['Array'],
  tags: ['array', 'two pointers', 'sorted', 'binary search'],
  statement:
    'Given an array of numbers sorted in non-decreasing order and a target, return the 1-indexed positions of the two entries that add up to the target. Exactly one pair works and the same entry may not be used twice.',
  sample: {
    input: { numbers: [2, 7, 11, 15], target: 9 },
    answer: [1, 2],
    inputText: 'numbers = [2,7,11,15], target = 9',
    answerText: '[1, 2]  (1-indexed)',
  },
  expected: [1, 2],
  complexity: { time: 'O(n)', space: 'O(1)' },
  code: [
    'def two_sum(numbers, target):',
    '    l, r = 0, len(numbers) - 1',
    '    while l < r:',
    '        total = numbers[l] + numbers[r]',
    '        if total == target:',
    '            return [l + 1, r + 1]',
    '        if total < target:',
    '            l += 1',
    '        else:',
    '            r -= 1',
    '    return []',
  ],
  buildTrace(sample) {
    const numbers = sample.input.numbers;
    const target = sample.input.target;
    const n = numbers.length;
    const frames = [];
    let l = 0;
    let r = n - 1;
    let total = null;

    const push = (line, note, o = {}) => {
      const states = Array.from({ length: n }, (_, k) => {
        if (o.found && (k === l || k === r)) return 'good';
        if (o.done) return 'dim';
        if (k < l || k > r) return 'skip';
        if (k === l || k === r) return 'window';
        return 'idle';
      });
      const frame = {
        line,
        note,
        views: [
          arr('numbers', numbers, states),
          ptrs(
            n,
            o.noPtrs
              ? []
              : [
                  { name: 'l', index: l, tone: 'teal' },
                  { name: 'r', index: r, tone: 'accent' },
                ]
          ),
          win(n, o.winL ?? l, o.winR ?? r, o.found ? 'teal' : 'gold'),
          varsView({
            l,
            r,
            total: total == null ? '—' : total,
            target,
            answer: '—',
            ...(o.v ?? {}),
          }),
        ],
      };
      if (o.finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = o.finalAnswer;
      }
      frames.push(frame);
    };

    push(
      2,
      `l = 0 (numbers[0] = ${numbers[0]}) and r = ${n - 1} (numbers[${n - 1}] = ${numbers[n - 1]}): the widest pair, and sorting lets us squeeze it inward.`
    );
    while (l < r) {
      total = numbers[l] + numbers[r];
      push(4, `total = numbers[${l}] + numbers[${r}] = ${numbers[l]} + ${numbers[r]} = ${total}; compare it with target = ${target}.`);
      if (total === target) {
        push(5, `total = ${total} equals target = ${target}, so numbers[${l}] and numbers[${r}] are the pair.`);
        push(6, `Return [l + 1, r + 1] = [${l + 1}, ${r + 1}] - 1-indexed positions, not the 0-based indices ${l} and ${r}.`, {
          found: true,
          v: { answer: `[${l + 1}, ${r + 1}]` },
          finalAnswer: [l + 1, r + 1],
        });
        return frames;
      }
      if (total < target) {
        push(7, `total = ${total} < target = ${target}: numbers[${l}] cannot pair with any index at most ${r}, so move l inward.`);
        l += 1;
        push(8, `l += 1 moves l from ${l - 1} to ${l}; now numbers[l] = ${numbers[l]}.`);
      } else {
        push(7, `total = ${total} > target = ${target}: numbers[${r}] cannot pair with any index at least ${l}, so move r inward.`);
        r -= 1;
        push(10, `r -= 1 moves r from ${r + 1} to ${r}; now numbers[r] = ${numbers[r]}.`);
      }
      total = null;
    }
    push(11, `l = ${l} and r = ${r} have met without reaching target = ${target}: no pair exists, so return [].`, {
      done: true,
      noPtrs: true,
      winL: 0,
      winR: -1,
      v: { answer: '[]' },
      finalAnswer: [],
    });
    return frames;
  },
  insight:
    'Because the array is sorted, the pair (l, r) is a two-sided probe. If numbers[l] + numbers[r] is too small, numbers[l] plus any index left of r is even smaller, so l can be discarded; if the sum is too large, numbers[r] plus any index right of l is at least as large, so r can be discarded. Each step removes one candidate, giving O(n) time and O(1) space - and the answer is shifted by one because the problem counts positions from 1.',
  ladder: [
    {
      label: 'Hash map of complements',
      complexity: 'O(n) time · O(n) space',
      note: 'Store each value with its index and look for target - x; ignores the sorted order and costs O(n) memory.',
    },
    {
      label: 'Binary search from every left index',
      complexity: 'O(n log n) time · O(1) space',
      note: 'Fix l and binary-search target - numbers[l] to its right; uses the sorted order but still scans every l.',
    },
    {
      label: 'Two pointers from both ends',
      complexity: 'O(n) time · O(1) space',
      note: 'Squeeze l and r inward, discarding one index per step; the version traced above, then add 1 to both indices.',
    },
  ],
  followUps: [
    {
      q: 'Why does the answer add 1 to both indices?',
      a: 'The problem numbers positions starting at 1, while Python lists are 0-based. The pair at indices l and r is reported as [l + 1, r + 1]; forgetting the shift is the classic wrong answer on this problem.',
    },
    {
      q: 'Why can you discard the smaller pointer when the sum is too small?',
      a: 'If numbers[l] + numbers[r] < target, then for every j with l < j < r, numbers[j] <= numbers[r], so numbers[l] + numbers[j] <= numbers[l] + numbers[r] < target. No future pairing can use numbers[l], so advancing l loses nothing.',
    },
    {
      q: 'What changes if the array is not sorted?',
      a: 'The greedy discard argument fails: a too-small sum tells you nothing about elements in between. Use a hash map of value to index in one pass, or sort value-index pairs first if the original positions must be returned.',
    },
  ],
};

/* ================================================================== */
/* 28. Trapping Rain Water — LC 42, Hard, Two Pointers                 */
/* ================================================================== */

const trappingRainWater = {
  id: 'trapping-rain-water',
  lc: 42,
  title: 'Trapping Rain Water',
  shortTitle: 'Trapping Rain Water',
  difficulty: 'Hard',
  topics: ['Two Pointers'],
  structures: ['Array'],
  tags: ['array', 'two pointers', 'water', 'heights'],
  statement:
    'Given a row of non-negative bar heights, compute how many units of rainwater stay trapped between the bars after it rains. Water above index i sits up to min(tallest bar to its left, tallest bar to its right).',
  sample: {
    input: { height: [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1] },
    answer: 6,
    inputText: 'height = [0,1,0,2,1,0,1,3,2,1,2,1]',
    answerText: '6',
  },
  expected: 6,
  complexity: { time: 'O(n)', space: 'O(1)' },
  code: [
    'def trap(height):',
    '    l, r = 0, len(height) - 1',
    '    lmax = rmax = water = 0',
    '    while l < r:',
    '        if height[l] < height[r]:',
    '            lmax = max(lmax, height[l])',
    '            water += lmax - height[l]',
    '            l += 1',
    '        else:',
    '            rmax = max(rmax, height[r])',
    '            water += rmax - height[r]',
    '            r -= 1',
    '    return water',
  ],
  buildTrace(sample) {
    const height = sample.input.height;
    const n = height.length;
    const frames = [];
    const maxH = Math.max(1, ...height);
    const leftMax = Array(n);
    const rightMax = Array(n);
    for (let k = 0; k < n; k++) leftMax[k] = k === 0 ? height[k] : Math.max(leftMax[k - 1], height[k]);
    for (let k = n - 1; k >= 0; k--) rightMax[k] = k === n - 1 ? height[k] : Math.max(rightMax[k + 1], height[k]);
    let waterSlots = 0;
    for (let k = 0; k < n; k++) if (Math.min(leftMax[k], rightMax[k]) > height[k]) waterSlots += 1;
    waterSlots = Math.max(1, waterSlots);

    let l = 0;
    let r = n - 1;
    let lmax = 0;
    let rmax = 0;
    let water = 0;
    const rows = [];
    const waterAt = Array(n).fill(0);

    const cellStates = (final) =>
      Array.from({ length: n }, (_, k) => {
        if (final) return waterAt[k] > 0 ? 'good' : 'dim';
        if (k < l || k > r) return waterAt[k] > 0 ? 'good' : 'skip';
        if (k === l || k === r) return 'window';
        return 'idle';
      });

    const push = (line, note, o = {}) => {
      const frame = {
        line,
        note,
        views: [
          arr('height', height, cellStates(o.final)),
          win(n, o.winL ?? l, o.winR ?? r, 'gold'),
          ptrs(n, o.noPtrs ? [] : [
            { name: 'l', index: l, tone: 'teal' },
            { name: 'r', index: r, tone: 'accent' },
          ]),
          barsView(0, maxH, rows, o.caption ?? '', waterSlots, 'water'),
          varsView({
            l,
            r,
            lmax: o.lmax ?? lmax,
            rmax: o.rmax ?? rmax,
            water: o.water ?? water,
            answer: '—',
            ...(o.v ?? {}),
          }),
        ],
      };
      if (o.finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = o.finalAnswer;
      }
      frames.push(frame);
    };

    push(
      2,
      `l = 0 and r = len(height) - 1 = ${n - 1}: the pointers start at the two ends, holding heights ${height[0]} and ${height[n - 1]}.`,
      { lmax: '—', rmax: '—', water: '—' }
    );
    push(3, 'lmax = rmax = water = 0: no bar is processed yet, so the tallest walls seen from each side and the trapped total are 0.', {
      caption: 'water = 0',
    });

    while (l < r) {
      const hl = height[l];
      const hr = height[r];
      const leftSmaller = hl < hr;
      push(
        5,
        leftSmaller
          ? `height[l] = ${hl} < height[r] = ${hr}, so the left side is the shallower one: water above index ${l} is capped by lmax.`
          : `height[l] = ${hl} >= height[r] = ${hr}, so the right side is the shallower one (or tied): water above index ${r} is capped by rmax.`,
        { caption: `l = ${l}, r = ${r}, water = ${water}` }
      );

      if (leftSmaller) {
        const before = lmax;
        const newMax = Math.max(lmax, hl);
        const changed = newMax !== lmax;
        lmax = newMax;
        if (changed) {
          push(6, `lmax = max(${before}, height[${l}] = ${hl}) = ${lmax}: the tallest wall seen on the left side is now ${lmax}.`, {
            caption: `lmax = ${lmax}`,
          });
        }
        const add = lmax - hl;
        if (add > 0) {
          water += add;
          waterAt[l] = add;
          rows.push({ start: hl, end: lmax, state: 'water', label: `i=${l} +${add}` });
          push(7, `water += lmax - height[l] = ${lmax} - ${hl} = ${add}: the bar at index ${l} traps ${add} unit${add === 1 ? '' : 's'}, so water = ${water}.`, {
            caption: `+${add} at i = ${l} -> water = ${water}`,
          });
        }
        const old = l;
        l += 1;
        push(
          8,
          changed || add > 0
            ? `l += 1 moves l from ${old} to ${l}; the bar at index ${old} is settled and will not be revisited.`
            : `lmax stays ${lmax} and adding ${lmax} - ${hl} = ${add} keeps water at ${water}; l += 1 moves l from ${old} to ${l}.`,
          { caption: `water = ${water}` }
        );
      } else {
        const before = rmax;
        const newMax = Math.max(rmax, hr);
        const changed = newMax !== rmax;
        rmax = newMax;
        if (changed) {
          push(10, `rmax = max(${before}, height[${r}] = ${hr}) = ${rmax}: the tallest wall seen on the right side is now ${rmax}.`, {
            caption: `rmax = ${rmax}`,
          });
        }
        const add = rmax - hr;
        if (add > 0) {
          water += add;
          waterAt[r] = add;
          rows.push({ start: hr, end: rmax, state: 'water', label: `i=${r} +${add}` });
          push(11, `water += rmax - height[r] = ${rmax} - ${hr} = ${add}: the bar at index ${r} traps ${add} unit${add === 1 ? '' : 's'}, so water = ${water}.`, {
            caption: `+${add} at i = ${r} -> water = ${water}`,
          });
        }
        const old = r;
        r -= 1;
        push(
          12,
          changed || add > 0
            ? `r -= 1 moves r from ${old} to ${r}; the bar at index ${old} is settled and will not be revisited.`
            : `rmax stays ${rmax} and adding ${rmax} - ${hr} = ${add} keeps water at ${water}; r -= 1 moves r from ${old} to ${r}.`,
          { caption: `water = ${water}` }
        );
      }
    }

    push(13, `l = ${l} and r = ${r} meet, so the loop ends; return water = ${water}, the total trapped across all ${n} bars.`, {
      final: true,
      winL: 0,
      winR: -1,
      caption: `total water = ${water}`,
      v: { answer: String(water) },
      finalAnswer: water,
    });
    return frames;
  },
  insight:
    'Water above a bar is min(tallest wall on its left, tallest wall on its right) minus its own height. Two pointers avoid storing either prefix-maximum array: whichever side has the shorter outer wall is the side whose current bar is fully determined, because the other side already has a wall at least as tall. So we update that side\'s running maximum, add the water it holds, and move that pointer inward. Every bar is settled once: O(n) time and O(1) extra space.',
  ladder: [
    {
      label: 'For each bar, scan both directions',
      complexity: 'O(n²) time · O(1) space',
      note: 'Find the tallest wall left and right of every index and add the difference; direct from the definition, too slow for large n.',
    },
    {
      label: 'Prefix and suffix maximum arrays',
      complexity: 'O(n) time · O(n) space',
      note: 'Precompute the running maxima on both sides in two passes, then sum min(left[i], right[i]) - height[i]; linear but O(n) memory.',
    },
    {
      label: 'Two pointers with running maxima',
      complexity: 'O(n) time · O(1) space',
      note: 'Keep only lmax and rmax and settle the shorter side each step; the version traced above, zero extra arrays.',
    },
  ],
  followUps: [
    {
      q: 'Why is it safe to settle the side with the shorter outer wall?',
      a: 'If height[l] < height[r], the right pointer already promises a wall of at least height[r] to the right of l, which is taller than height[l]. The left maximum is therefore the bottleneck for index l; the exact right maximum is irrelevant, so water at l is lmax - height[l] and l can move on.',
    },
    {
      q: 'How would you return where the water sits, not just the total?',
      a: 'Store an array water[i] = min(prefix_left[i], prefix_right[i]) - height[i] during the prefix/suffix pass, or write waterAt[l] = lmax - height[l] on the two-pointer version. The total is just the sum of that array; the visualization rows above are exactly these per-bar amounts.',
    },
    {
      q: 'What is the difference between this and "container with most water"?',
      a: 'Container asks for one pair of walls maximizing height × width, so a greedy two-pointer discards the shorter wall. Here every bar between walls can hold water, so the two pointers maintain running maxima on both sides instead of measuring one container.',
    },
  ],
};

/* ================================================================== */
/* 29. Longest Repeating Character Replacement — LC 424, Medium        */
/* ================================================================== */

const longestRepeatingReplacement = {
  id: 'longest-repeating-character-replacement',
  lc: 424,
  title: 'Longest Repeating Character Replacement',
  shortTitle: 'Char Replacement',
  difficulty: 'Medium',
  topics: ['Sliding Window'],
  structures: ['String', 'Hash Table'],
  tags: ['string', 'sliding window', 'hash map', 'frequency'],
  statement:
    'You may change at most k characters of a string to any other uppercase letter. Return the length of the longest substring that can be made to consist of one repeated letter by at most k such changes.',
  sample: {
    input: { s: 'ABAB', k: 2 },
    answer: 4,
    inputText: 's = "ABAB", k = 2',
    answerText: '4',
  },
  expected: 4,
  complexity: { time: 'O(n)', space: 'O(1)' },
  code: [
    'def character_replacement(s, k):',
    '    count = {}',
    '    best = l = max_count = 0',
    '    for r, ch in enumerate(s):',
    '        count[ch] = count.get(ch, 0) + 1',
    '        max_count = max(max_count, count[ch])',
    '        if r - l + 1 - max_count > k:',
    '            count[s[l]] -= 1',
    '            l += 1',
    '        best = max(best, r - l + 1)',
    '    return best',
  ],
  buildTrace(sample) {
    const chars = Array.from(String(sample.input.s));
    const k = sample.input.k;
    const n = chars.length;
    const frames = [];
    const count = {};
    const countOrder = [];
    let l = 0;
    let maxCount = 0;
    let best = 0;
    let bestStart = 0;
    let bestEnd = -1;
    let rShown = -1;

    const mapEntries = (activeCh = null, badCh = null) =>
      countOrder.map((ch) => ({
        k: ch,
        v: count[ch],
        state: ch === badCh ? 'bad' : ch === activeCh ? 'active' : 'idle',
      }));
    const windowStates = (rv) =>
      Array.from({ length: n }, (_, idx) => {
        if (idx < l) return 'skip';
        if (idx > rv) return 'idle';
        if (idx === rv) return 'active';
        return 'window';
      });

    const push = (line, note, o = {}) => {
      const lv = o.l ?? l;
      const rv = o.r ?? rShown;
      const ptrItems = [];
      if (!o.noPtrs) {
        if (typeof lv === 'number' && lv >= 0 && lv < n) ptrItems.push({ name: 'l', index: lv, tone: 'teal' });
        if (typeof rv === 'number' && rv >= 0 && rv < n) ptrItems.push({ name: 'r', index: rv, tone: 'accent' });
      }
      const frame = {
        line,
        note,
        views: [
          arr('s', chars, o.states ?? windowStates(typeof rv === 'number' ? rv : -1)),
          ptrs(n, ptrItems),
          win(n, o.winL ?? (typeof lv === 'number' ? lv : 0), o.winR ?? (typeof rv === 'number' ? rv : -1), o.winTone ?? 'gold'),
          mapView('count', o.map ?? mapEntries()),
          varsView({
            l: lv,
            r: rv,
            ch: o.ch ?? '—',
            max_count: o.maxCount ?? maxCount,
            best: o.best ?? best,
            answer: '—',
            ...(o.v ?? {}),
          }),
        ],
      };
      if (o.finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = o.finalAnswer;
      }
      frames.push(frame);
    };

    push(2, 'count = {}: no letter has been counted yet; the window will tally the letters currently inside it.');
    push(3, 'best = l = max_count = 0: the window starts empty, and both the best length and the highest letter count are 0.');

    for (let r = 0; r < n; r++) {
      rShown = r;
      const ch = chars[r];
      count[ch] = (count[ch] ?? 0) + 1;
      if (!countOrder.includes(ch)) countOrder.push(ch);
      push(5, `r = ${r}: ch = '${ch}' enters the window, so count['${ch}'] becomes ${count[ch]}; the window covers s[${l}..${r}].`, {
        ch,
        map: mapEntries(ch),
      });
      const prevMax = maxCount;
      maxCount = Math.max(maxCount, count[ch]);
      push(
        6,
        `max_count = max(${prevMax}, count['${ch}'] = ${count[ch]}) = ${maxCount}: the most common letter in the window occurs ${maxCount} time${maxCount === 1 ? '' : 's'}.`,
        { ch, map: mapEntries(ch) }
      );
      const winLen = r - l + 1;
      const over = winLen - maxCount > k;
      push(
        7,
        over
          ? `window length ${winLen} minus max_count ${maxCount} equals ${winLen - maxCount}, which is greater than k = ${k}: some letters must be replaced, so shrink from the left.`
          : `window length ${winLen} minus max_count ${maxCount} equals ${winLen - maxCount}, at most k = ${k}: ${k} change${k === 1 ? '' : 's'} or fewer can make the window one letter, so it stays.`,
        { ch }
      );
      if (over) {
        const leaving = chars[l];
        const before = count[leaving];
        count[leaving] -= 1;
        push(
          8,
          `count[s[l]] = count['${leaving}'] drops from ${before} to ${count[leaving]}; max_count is not recomputed downward and stays ${maxCount} as a high-water mark.`,
          { ch: leaving, map: mapEntries(null, leaving) }
        );
        const oldL = l;
        l += 1;
        push(
          9,
          `l += 1 moves l from ${oldL} to ${l}: the window is now s[${l}..${r}] of length ${r - l + 1}. The stale max_count only makes the bound more permissive, never shorter than best.`,
          { ch: leaving }
        );
      }
      const len = r - l + 1;
      const prevBest = best;
      if (len > best) {
        best = len;
        bestStart = l;
        bestEnd = r;
      }
      push(
        10,
        `best = max(${prevBest}, r - l + 1 = ${len}) = ${best}. max_count stays a high-water mark (${maxCount}) and the left edge moves at most once per r, so the window never shrinks below the best length.`,
        { ch }
      );
    }

    const finalStates = Array.from({ length: n }, (_, idx) => (idx >= bestStart && idx <= bestEnd ? 'good' : 'dim'));
    push(
      11,
      `Return best = ${best}: the longest window needing at most k = ${k} replacements is s[${bestStart}..${bestEnd}] = "${chars.slice(bestStart, bestEnd + 1).join('')}".`,
      {
        l: '—',
        r: '—',
        ch: '—',
        noPtrs: true,
        states: finalStates,
        winL: bestStart,
        winR: bestEnd,
        winTone: 'teal',
        v: { l: '—', r: '—', answer: String(best) },
        finalAnswer: best,
      }
    );
    return frames;
  },
  insight:
    'For a window to become one repeated letter, every character except the most frequent one must change, which costs window length - (count of its most common letter). So the window is valid exactly when that cost is at most k. Grow r, track the highest letter count, and when the cost exceeds k advance l once - the window length then stays put while r moves on, so it never drops below the best length found and max_count can be kept as a high-water mark instead of being recomputed.',
  ladder: [
    {
      label: 'Try every substring and count its letters',
      complexity: 'O(n² · 26) time · O(1) space',
      note: 'For each pair of endpoints count the most common letter and test the cost; obviously correct, quadratic.',
    },
    {
      label: 'Sliding window that shrinks with a while loop',
      complexity: 'O(n) time · O(1) space',
      note: 'Same counts, but recompute max_count honestly and move l while the cost exceeds k; every index enters and leaves once.',
    },
    {
      label: 'Sliding window with a stale high-water max_count',
      complexity: 'O(n) time · O(1) space',
      note: 'Move l at most once per r and never lower max_count; the window stays at the best length seen. Traced above.',
    },
  ],
  followUps: [
    {
      q: 'Is keeping a stale max_count really correct?',
      a: 'Yes for the best-length question. The window length never decreases because each r adds one character and l advances at most once; a stale max_count was actually reached by some earlier window of no greater length, so the length the algorithm reports is always achievable. If you need the exact final window, recompute the maximum or use a while loop while shrinking.',
    },
    {
      q: 'Why is the space complexity O(1) when there is a dictionary?',
      a: 'The alphabet is fixed: uppercase English letters give at most 26 keys, so the map size is bounded by a constant independent of n. With an arbitrary Unicode alphabet the same code would use O(min(n, alphabet)) space.',
    },
    {
      q: 'How would you also return the substring itself?',
      a: 'Record the start index and r whenever best improves, then return s[best_start:best_end + 1]. With the stale max_count the recorded window may not be the true maximal one, so for the actual substring prefer the version that recomputes max_count and shrinks with a while loop.',
    },
  ],
};

/* ================================================================== */
/* 30. Permutation in String — LC 567, Medium, Sliding Window          */
/* ================================================================== */

const permutationInString = {
  id: 'permutation-in-string',
  lc: 567,
  title: 'Permutation in String',
  shortTitle: 'Permutation in S2',
  difficulty: 'Medium',
  topics: ['Sliding Window'],
  structures: ['String', 'Hash Table'],
  tags: ['string', 'sliding window', 'hash map', 'anagram'],
  statement:
    'Given two strings s1 and s2, decide whether s2 contains a contiguous substring that is a permutation of s1 - the same letters with the same counts, in any order.',
  sample: {
    input: { s1: 'ab', s2: 'eidbaooo' },
    answer: true,
    inputText: 's1 = "ab", s2 = "eidbaooo"',
    answerText: 'true',
  },
  expected: true,
  complexity: { time: 'O(n + m)', space: 'O(1)' },
  code: [
    'def check_inclusion(s1, s2):',
    '    n, m = len(s1), len(s2)',
    '    if n > m:',
    '        return False',
    '    need = [0] * 26',
    '    for ch in s1:',
    '        need[ord(ch) - 97] += 1',
    '    win = [0] * 26',
    '    matches = 0',
    '    for i in range(26):',
    '        if need[i] == win[i]:',
    '            matches += 1',
    '    for r in range(m):',
    '        i = ord(s2[r]) - 97',
    '        if win[i] == need[i]:',
    '            matches -= 1',
    '        win[i] += 1',
    '        if win[i] == need[i]:',
    '            matches += 1',
    '        if r >= n:',
    '            j = ord(s2[r - n]) - 97',
    '            if win[j] == need[j]:',
    '                matches -= 1',
    '            win[j] -= 1',
    '            if win[j] == need[j]:',
    '                matches += 1',
    '        if matches == 26:',
    '            return True',
    '    return False',
  ],
  buildTrace(sample) {
    const s1 = Array.from(String(sample.input.s1));
    const s2 = Array.from(String(sample.input.s2));
    const n = s1.length;
    const m = s2.length;
    const frames = [];
    const need = Array(26).fill(0);
    const wcnt = Array(26).fill(0);
    const letters = [];
    for (const ch of s1) {
      const idx = ch.charCodeAt(0) - 97;
      if (need[idx] === 0) letters.push(idx);
      need[idx] += 1;
    }
    let matches = 0;
    let l = 0;

    const mapEntries = (activeIdx = null) => {
      const rows = [];
      for (const idx of letters) {
        const ch = String.fromCharCode(97 + idx);
        rows.push({ k: `need ${ch}`, v: need[idx], state: 'idle' });
        rows.push({
          k: `win ${ch}`,
          v: wcnt[idx],
          state: activeIdx === idx ? 'active' : wcnt[idx] === need[idx] ? 'good' : 'idle',
        });
      }
      return rows;
    };

    const push = (line, note, o = {}) => {
      const rShown = o.r === undefined ? null : o.r;
      const lv = o.l ?? l;
      const states = o.states ?? s2.map((_, idx) => {
        if (rShown == null) return 'idle';
        if (idx === rShown) return 'active';
        if (idx >= lv && idx < rShown) return 'window';
        if (idx < lv) return 'skip';
        return 'idle';
      });
      const ptrItems = [];
      if (rShown != null && lv <= rShown) ptrItems.push({ name: 'l', index: lv, tone: 'teal' });
      if (rShown != null) ptrItems.push({ name: 'r', index: rShown, tone: 'accent' });
      const frame = {
        line,
        note,
        views: [
          arr('s2', s2, states),
          ptrs(m, ptrItems),
          win(m, o.winL ?? (rShown == null ? 0 : lv), o.winR ?? (rShown == null ? -1 : rShown), o.winTone ?? 'gold'),
          mapView('need vs win', o.map ?? mapEntries()),
          varsView({
            r: rShown == null ? '—' : rShown,
            l: lv,
            ch: o.ch ?? '—',
            matches,
            answer: '—',
            ...(o.v ?? {}),
          }),
        ],
      };
      if (o.finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = o.finalAnswer;
      }
      frames.push(frame);
    };

    push(2, `n = len(s1) = ${n} and m = len(s2) = ${m}: a window of length ${n} has to slide across s2 and match s1's letters.`);
    if (n > m) {
      push(3, `n = ${n} > m = ${m}: s2 is shorter than s1, so no window of s2 can even hold all the letters of s1.`, {});
      push(4, `Return False: without room for a length-${n} window there is nothing to check.`, {
        states: s2.map(() => 'dim'),
        winL: 0,
        winR: -1,
        v: { answer: 'false' },
        finalAnswer: false,
      });
      return frames;
    }

    push(7, `need counts the letters of s1 = "${s1.join('')}": ${letters.map((idx) => `need['${String.fromCharCode(97 + idx)}'] = ${need[idx]}`).join(', ')}.`, {
      map: letters.map((idx) => ({ k: `need ${String.fromCharCode(97 + idx)}`, v: need[idx], state: 'idle' })),
    });
    for (let i = 0; i < 26; i++) if (need[i] === wcnt[i]) matches += 1;
    push(12, `win starts at all zeros; counting the 26 letters where need equals win gives matches = ${matches} - the ${matches} letters outside s1 agree at 0 and 0, while its letters still differ.`, {
      map: mapEntries(),
    });

    for (let r = 0; r < m; r++) {
      const ch = s2[r];
      const idx = ch.charCodeAt(0) - 97;
      const inS1 = need[idx] > 0;
      if (wcnt[idx] === need[idx]) matches -= 1;
      wcnt[idx] += 1;
      if (wcnt[idx] === need[idx]) matches += 1;
      push(
        18,
        inS1
          ? `r = ${r}: s2[${r}] = '${ch}' enters; win['${ch}'] becomes ${wcnt[idx]} against need ${need[idx]}, so matches = ${matches}.`
          : `r = ${r}: s2[${r}] = '${ch}' enters; '${ch}' is not in s1 (need 0), so win['${ch}'] = ${wcnt[idx]} breaks its 0 = 0 agreement: matches = ${matches}.`,
        { r, ch, map: mapEntries(inS1 ? idx : null) }
      );

      if (r >= n) {
        const leftCh = s2[r - n];
        const jdx = leftCh.charCodeAt(0) - 97;
        const leftInS1 = need[jdx] > 0;
        if (wcnt[jdx] === need[jdx]) matches -= 1;
        wcnt[jdx] -= 1;
        if (wcnt[jdx] === need[jdx]) matches += 1;
        l = r - n + 1;
        push(
          25,
          leftInS1
            ? `s2[${r - n}] = '${leftCh}' leaves; win['${leftCh}'] becomes ${wcnt[jdx]} against need ${need[jdx]}, so matches = ${matches}; l moves to ${l}.`
            : `s2[${r - n}] = '${leftCh}' leaves; '${leftCh}' is not in s1, so win['${leftCh}'] returns to ${wcnt[jdx]} = need 0: matches = ${matches}; l moves to ${l}.`,
          { r, ch: leftCh, map: mapEntries(leftInS1 ? jdx : null) }
        );
      }

      if (matches === 26) {
        const windowText = s2.slice(l, r + 1).join('');
        push(27, `matches = 26: every one of the 26 letters has equal need and win counts, so s2[${l}..${r}] = "${windowText}" is a permutation of s1.`, {
          r,
          ch,
          map: mapEntries(),
        });
        push(28, `Return True: the window s2[${l}..${r}] holds exactly the letters of s1 = "${s1.join('')}", so a permutation starts at index ${l}.`, {
          r,
          ch,
          states: s2.map((_, idx) => (idx >= l && idx <= r ? 'good' : 'dim')),
          winL: l,
          winR: r,
          winTone: 'teal',
          v: { answer: 'true' },
          finalAnswer: true,
        });
        return frames;
      }
    }

    push(29, `The window has slid past the end of s2 and matches never reached 26, so no substring of s2 is a permutation of s1: return False.`, {
      r: null,
      states: s2.map(() => 'dim'),
      winL: 0,
      winR: -1,
      v: { answer: 'false' },
      finalAnswer: false,
    });
    return frames;
  },
  insight:
    'Any permutation of s1 has the same length n, so only windows of s2 of exactly length n matter. Instead of rebuilding 26 counts per window, keep need for s1, win for the current window, and matches = the number of letters whose two counts agree. Sliding by one position touches only the entering letter and the leaving letter, each changing matches by at most one, so the whole scan costs O(1) work per position; matches == 26 means the window is a permutation.',
  ladder: [
    {
      label: 'Sort every window of length n',
      complexity: 'O(m · n log n) time · O(n) space',
      note: 'For each start, sort the window and compare with sorted s1; simple and obviously correct, cubic-ish on long strings.',
    },
    {
      label: 'Compare a Counter for every window',
      complexity: 'O(m · n) time · O(n) space',
      note: 'Build 26 counts from scratch for each window; correct, but each slide re-reads all n characters.',
    },
    {
      label: 'Sliding window with a matches counter',
      complexity: 'O(n + m) time · O(1) space',
      note: 'Update only the entering and leaving letters and track how many letters agree; O(1) per slide. Traced above.',
    },
  ],
  followUps: [
    {
      q: 'Why does the code compare matches with 26 instead of with the number of letters in s1?',
      a: 'Because matches counts all 26 letters, including the ones with need 0. A letter outside s1 that enters the window gives win > 0 while need = 0, so its agreement is lost and matches drops below 26; that is exactly how the code notices extra letters. Comparing with the number of distinct letters in s1 would miss them.',
    },
    {
      q: 'What if s1 contains repeated letters?',
      a: 'Nothing changes: need holds the multiplicity of each letter, and a window agrees on a letter only when win equals that count. For s1 = "aab" the window must contain exactly two a\'s and one b; the 26-slot comparison enforces that automatically.',
    },
    {
      q: 'How would you return all starting indices of such windows?',
      a: 'Replace the early return with a collection step: whenever matches == 26, append r - n + 1 (the window start) and keep sliding instead of returning. The rest of the loop, including the leaving update, stays the same.',
    },
  ],
};

/* ================================================================== */
/* 31. Minimum Window Substring — LC 76, Hard, Sliding Window          */
/* ================================================================== */

const minimumWindowSubstring = {
  id: 'minimum-window-substring',
  lc: 76,
  title: 'Minimum Window Substring',
  shortTitle: 'Min Window Substring',
  difficulty: 'Hard',
  topics: ['Sliding Window'],
  structures: ['String', 'Hash Table'],
  tags: ['string', 'sliding window', 'hash map', 'substring'],
  statement:
    'Given strings s and t, return the shortest contiguous substring of s that contains every character of t with at least the same multiplicity. If no such substring exists, return the empty string.',
  sample: {
    input: { s: 'ADOBECODEBANC', t: 'ABC' },
    answer: 'BANC',
    inputText: 's = "ADOBECODEBANC", t = "ABC"',
    answerText: '"BANC"',
  },
  expected: 'BANC',
  complexity: { time: 'O(n + m)', space: 'O(|t|)' },
  code: [
    'def min_window(s, t):',
    '    need = {}',
    '    for ch in t:',
    '        need[ch] = need.get(ch, 0) + 1',
    '    win = {}',
    '    got = 0',
    '    req = len(need)',
    '    best = ""',
    '    best_len = len(s) + 1',
    '    l = 0',
    '    for r, ch in enumerate(s):',
    '        win[ch] = win.get(ch, 0) + 1',
    '        if win[ch] == need.get(ch):',
    '            got += 1',
    '        while got == req:',
    '            if r - l + 1 < best_len:',
    '                best = s[l:r + 1]',
    '                best_len = r - l + 1',
    '            x = s[l]',
    '            win[x] -= 1',
    '            if win[x] == need.get(x, 0) - 1:',
    '                got -= 1',
    '            l += 1',
    '    return best',
  ],
  buildTrace(sample) {
    const chars = Array.from(String(sample.input.s));
    const tChars = Array.from(String(sample.input.t));
    const n = chars.length;
    const frames = [];
    const need = {};
    const needOrder = [];
    for (const ch of tChars) {
      if (!Object.prototype.hasOwnProperty.call(need, ch)) {
        need[ch] = 0;
        needOrder.push(ch);
      }
      need[ch] += 1;
    }
    const req = needOrder.length;
    const wcnt = {};
    for (const ch of needOrder) wcnt[ch] = 0;
    let got = 0;
    let best = '';
    let bestLen = n + 1;
    let bestStart = -1;
    let bestEnd = -1;
    let l = 0;

    const mapEntries = (activeCh = null) => {
      const rows = [];
      for (const ch of needOrder) {
        rows.push({ k: `need ${ch}`, v: need[ch], state: 'idle' });
        rows.push({
          k: `win ${ch}`,
          v: wcnt[ch],
          state: ch === activeCh ? 'active' : wcnt[ch] >= need[ch] ? 'good' : 'idle',
        });
      }
      return rows;
    };

    const push = (line, note, o = {}) => {
      const rShown = o.r === undefined ? null : o.r;
      const lv = o.l ?? l;
      const states = o.states ?? chars.map((_, idx) => {
        if (rShown == null) return 'idle';
        if (idx === rShown) return 'active';
        if (idx >= lv && idx < rShown) return 'window';
        if (idx < lv) return 'skip';
        return 'idle';
      });
      const ptrItems = [];
      if (rShown != null) {
        if (lv <= rShown && lv < n) ptrItems.push({ name: 'l', index: lv, tone: 'teal' });
        ptrItems.push({ name: 'r', index: rShown, tone: 'accent' });
      }
      const frame = {
        line,
        note,
        views: [
          arr('s', chars, states),
          ptrs(n, ptrItems),
          win(n, o.winL ?? (rShown == null ? 0 : lv), o.winR ?? (rShown == null ? -1 : rShown), o.winTone ?? 'gold'),
          mapView('need vs win', o.map ?? mapEntries(o.activeCh ?? null)),
          varsView({
            r: rShown == null ? '—' : rShown,
            ch: o.ch ?? '—',
            got: o.got ?? got,
            l: lv,
            best: best === '' ? '""' : JSON.stringify(best),
            answer: '—',
            ...(o.v ?? {}),
          }),
        ],
      };
      if (o.finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = o.finalAnswer;
      }
      frames.push(frame);
    };

    push(2, 'need = {}: start with an empty requirement map that will count how many of each letter t needs.', {});
    push(
      4,
      `Scan t = "${tChars.join('')}": ${needOrder.map((ch) => `need['${ch}'] = ${need[ch]}`).join(', ')}; req = ${req} distinct letter${req === 1 ? '' : 's'} must be covered.`,
      { map: needOrder.map((ch) => ({ k: `need ${ch}`, v: need[ch], state: 'idle' })) }
    );
    push(
      10,
      `win starts empty and got = 0; req = ${req}; best = "" and best_len = len(s) + 1 = ${bestLen}; l = 0, so the window will start at the first character.`,
      { map: mapEntries() }
    );

    for (let r = 0; r < n; r++) {
      const ch = chars[r];
      const inNeed = Object.prototype.hasOwnProperty.call(need, ch);
      wcnt[ch] = (wcnt[ch] ?? 0) + 1;
      if (inNeed) {
        if (wcnt[ch] === need[ch]) got += 1;
        push(
          13,
          wcnt[ch] === need[ch]
            ? `r = ${r}: s[${r}] = '${ch}' enters; win['${ch}'] = ${wcnt[ch]} reaches need['${ch}'] = ${need[ch]}, so got = ${got} of ${req}.`
            : wcnt[ch] > need[ch]
              ? `r = ${r}: s[${r}] = '${ch}' enters; win['${ch}'] = ${wcnt[ch]} is already above need['${ch}'] = ${need[ch]}, so got stays ${got} of ${req}.`
              : `r = ${r}: s[${r}] = '${ch}' enters; win['${ch}'] = ${wcnt[ch]} is below need['${ch}'] = ${need[ch]}, so got stays ${got} of ${req}.`,
          { r, ch, activeCh: ch }
        );
      } else {
        push(13, `r = ${r}: s[${r}] = '${ch}' enters; '${ch}' is not in need, so it is tracked in win but got stays ${got} of ${req}.`, {
          r,
          ch,
        });
      }

      while (got === req) {
        const len = r - l + 1;
        const sub = chars.slice(l, r + 1).join('');
        const shorter = len < bestLen;
        push(
          16,
          shorter
            ? `Window s[${l}..${r}] = "${sub}" has length ${len} < best_len = ${bestLen}: it covers t and is the shortest so far.`
            : `Window s[${l}..${r}] = "${sub}" has length ${len}, not shorter than best_len = ${bestLen}: best stays ${best === '' ? '""' : `"${best}"`}.`,
          { r, ch }
        );
        if (shorter) {
          best = sub;
          bestLen = len;
          bestStart = l;
          bestEnd = r;
          push(17, `best = s[${l}:${r + 1}] = "${sub}" and best_len = ${len}: remember this window before shrinking, since a shorter one may follow.`, {
            r,
            ch,
          });
        }
        const x = chars[l];
        const xInNeed = Object.prototype.hasOwnProperty.call(need, x);
        wcnt[x] -= 1;
        const drops = xInNeed && wcnt[x] < need[x];
        if (drops) got -= 1;
        const oldL = l;
        l += 1;
        push(
          21,
          !xInNeed
            ? `Remove s[${oldL}] = '${x}': '${x}' is not in need, so win['${x}'] drops to ${wcnt[x]} and got stays ${got}; l moves to ${l}.`
            : drops
              ? `Remove s[${oldL}] = '${x}': win['${x}'] drops to ${wcnt[x]}, below need['${x}'] = ${need[x]}, so got = ${got}; l moves to ${l} and the window no longer covers t.`
              : `Remove s[${oldL}] = '${x}': win['${x}'] drops to ${wcnt[x]}, still at least need['${x}'] = ${need[x]}, so got stays ${got}; l moves to ${l} and the window still covers t.`,
          { r, ch: x, activeCh: xInNeed ? x : null }
        );
      }
    }

    const found = best !== '';
    const finalStates = chars.map((_, idx) => (found && idx >= bestStart && idx <= bestEnd ? 'good' : 'dim'));
    if (found) {
      push(24, `The scan is over; return best = "${best}", the shortest window covering t, found at indices ${bestStart}-${bestEnd}.`, {
        l: '—',
        r: null,
        ch: '—',
        states: finalStates,
        winL: bestStart,
        winR: bestEnd,
        winTone: 'teal',
        v: { l: '—', best: JSON.stringify(best), answer: JSON.stringify(best) },
        finalAnswer: best,
      });
    } else {
      push(24, `The scan is over and no window covered every letter of t, so best stays "" - return the empty string.`, {
        l: '—',
        r: null,
        ch: '—',
        states: finalStates,
        winL: 0,
        winR: -1,
        v: { l: '—', best: '""', answer: '""' },
        finalAnswer: '',
      });
    }
    return frames;
  },
  insight:
    'Grow the right edge until the window covers all of t, then shrink the left edge as far as possible while coverage holds - every window passed along the way that still covers t is a candidate, and the last one before coverage breaks is the shortest window ending at that r. Once coverage breaks, only a further r can restore it. Each index is added and removed at most once, so the scan is O(n + m) time with O(|t|) space.',
  ladder: [
    {
      label: 'Check every substring',
      complexity: 'O(n² · (n + m)) time · O(n + m) space',
      note: 'For each pair of endpoints count letters and test coverage; correct by definition and far too slow.',
    },
    {
      label: 'Binary search on the window length',
      complexity: 'O((n + m) log n) time · O(|t|) space',
      note: 'Feasibility is monotone in the length, so binary-search the smallest length that has a covering window; neat, but more moving parts.',
    },
    {
      label: 'Expand right, shrink left while covered',
      complexity: 'O(n + m) time · O(|t|) space',
      note: 'One pass with got/req and a best record; every index enters and leaves at most once. Traced above.',
    },
  ],
  followUps: [
    {
      q: 'Why does the shrink loop test got == req and not compare the whole maps?',
      a: 'got counts the distinct letters of t whose win count has reached need. A window covers t exactly when every required letter is satisfied, which is got == req. Checking two hash maps each step would be O(|t|) per step; the counter makes it O(1).',
    },
    {
      q: 'How does the code handle repeated letters in t?',
      a: 'need stores multiplicities, and got increments only when win[letter] first reaches need[letter]; extra copies leave got unchanged. On removal, got decreases only when win drops from need to need - 1 - the line win[x] == need.get(x, 0) - 1 - so extra copies are consumed silently.',
    },
    {
      q: 'What if s is shorter than t, or no window works?',
      a: 'The scan simply never reaches got == req, best stays "", best_len stays len(s) + 1, and the function returns the empty string. No special case is needed; the empty result is the same signal LeetCode expects for "no such window".',
    },
  ],
};

/* ================================================================== */
/* 32. Sliding Window Maximum — LC 239, Hard, Monotonic deque          */
/* ================================================================== */

const slidingWindowMaximum = {
  id: 'sliding-window-maximum',
  lc: 239,
  title: 'Sliding Window Maximum',
  shortTitle: 'Sliding Window Max',
  difficulty: 'Hard',
  topics: ['Monotonic Stack', 'Sliding Window'],
  structures: ['Array', 'Heap', 'Queue', 'Stack'],
  tags: ['array', 'sliding window', 'deque', 'monotonic queue', 'heap'],
  statement:
    'Given an array and a window size k, return the maximum of every contiguous window of length k, from left to right. The window slides one position at a time.',
  sample: {
    input: { nums: [1, 3, -1, -3, 5, 3, 6, 7], k: 3 },
    answer: [3, 3, 5, 5, 6, 7],
    inputText: 'nums = [1,3,-1,-3,5,3,6,7], k = 3',
    answerText: '[3, 3, 5, 5, 6, 7]',
  },
  expected: [3, 3, 5, 5, 6, 7],
  complexity: { time: 'O(n)', space: 'O(k)' },
  code: [
    'def max_sliding_window(nums, k):',
    '    from collections import deque',
    '    dq = deque()',
    '    out = []',
    '    for i, x in enumerate(nums):',
    '        while dq and nums[dq[-1]] <= x:',
    '            dq.pop()',
    '        dq.append(i)',
    '        if dq[0] <= i - k:',
    '            dq.popleft()',
    '        if i >= k - 1:',
    '            out.append(nums[dq[0]])',
    '    return out',
  ],
  buildTrace(sample) {
    const nums = sample.input.nums;
    const k = sample.input.k;
    const n = nums.length;
    const frames = [];
    const dq = []; // indices, front -> back, values strictly decreasing
    const out = [];

    const push = (line, note, o = {}) => {
      const iShown = o.i ?? null;
      const front = dq.length ? dq[0] : null;
      const states = nums.map((_, idx) => {
        if (o.final) return idx >= n - k && idx <= n - 1 ? 'good' : 'dim';
        if (iShown == null) return 'idle';
        const start = Math.max(0, iShown - k + 1);
        if (idx < start) return 'skip';
        if (idx > iShown) return 'idle';
        if (idx === iShown) return 'active';
        return 'window';
      });
      const ptrItems = [];
      if (iShown != null) ptrItems.push({ name: 'i', index: iShown, tone: 'accent' });
      const items = o.deque ?? dq.map((idx, pos) => ({ v: idx, state: pos === 0 ? 'good' : 'idle' }));
      const frame = {
        line,
        note,
        views: [
          arr('nums', nums, states),
          ptrs(n, ptrItems),
          win(n, o.winL ?? (iShown == null ? 0 : Math.max(0, iShown - k + 1)), o.winR ?? (iShown == null ? -1 : iShown), o.winTone ?? 'gold'),
          dequeView(items, k, 'deque (indices)'),
          varsView({
            i: iShown == null ? '—' : iShown,
            x: o.x == null ? '—' : o.x,
            front: front == null ? '—' : front,
            out: `[${out.join(', ')}]`,
            answer: '—',
            ...(o.v ?? {}),
          }),
        ],
      };
      if (o.finalAnswer !== undefined) {
        frame.final = true;
        frame.answer = o.finalAnswer;
      }
      frames.push(frame);
    };

    push(3, 'dq = deque(): the monotonic deque of indices starts empty. Its front will always hold the index of the current window maximum.');
    push(4, 'out = []: no window is complete yet. Each index is appended once and removed at most once, so the total work stays linear.', {});

    for (let i = 0; i < n; i++) {
      const x = nums[i];
      while (dq.length && nums[dq[dq.length - 1]] <= x) {
        const p = dq.pop();
        push(7, `nums[${p}] = ${nums[p]} <= x = ${x}, so index ${p} can never be a window maximum again: dq.pop() removes it.`, {
          i,
          x,
          deque: dq.map((idx, pos) => ({ v: idx, state: pos === 0 ? 'good' : 'idle' })),
        });
      }
      const before = dq.slice();
      dq.push(i);
      push(
        8,
        before.length === 0
          ? `dq is empty after the pops, so append index ${i} (x = ${x}); dq = [${i}], still decreasing in value from front to back.`
          : `nums[${before[before.length - 1]}] = ${nums[before[before.length - 1]]} > x = ${x}, so the decreasing order holds; append index ${i}, giving dq = [${dq.join(', ')}].`,
        {
          i,
          x,
          deque: dq.map((idx, pos) => ({ v: idx, state: pos === 0 ? 'good' : pos === dq.length - 1 ? 'active' : 'idle' })),
        }
      );
      if (dq[0] <= i - k) {
        const oldFront = dq.shift();
        push(10, `dq[0] = ${oldFront} <= i - k = ${i} - ${k} = ${i - k}, so index ${oldFront} has slid out of the window: popleft leaves dq = [${dq.join(', ')}].`, {
          i,
          x,
          deque: dq.map((idx, pos) => ({ v: idx, state: pos === 0 ? 'good' : 'idle' })),
        });
      } else {
        push(9, `dq[0] = ${dq[0]} > i - k = ${i} - ${k} = ${i - k}, so the front index is still inside the window [${Math.max(0, i - k + 1)}..${i}].`, {
          i,
          x,
          deque: dq.map((idx, pos) => ({ v: idx, state: pos === 0 ? 'good' : 'idle' })),
        });
      }
      if (i >= k - 1) {
        out.push(nums[dq[0]]);
        push(12, `i = ${i} >= k - 1 = ${k - 1}: the window is full, and nums[dq[0]] = nums[${dq[0]}] = ${nums[dq[0]]} is its maximum; out = [${out.join(', ')}].`, {
          i,
          x,
          deque: dq.map((idx, pos) => ({ v: idx, state: pos === 0 ? 'good' : 'idle' })),
        });
      } else {
        push(11, `i = ${i} < k - 1 = ${k - 1}: fewer than k elements have been seen, so no window is complete and out stays [].`, {
          i,
          x,
          deque: dq.map((idx, pos) => ({ v: idx, state: pos === 0 ? 'good' : 'idle' })),
        });
      }
    }

    push(13, `Return out = [${out.join(', ')}]: each of the ${out.length} windows of size k = ${k} contributed its maximum.`, {
      final: true,
      winL: n - k,
      winR: n - 1,
      winTone: 'teal',
      deque: dq.map((idx) => ({ v: idx, state: 'good' })),
      v: { i: '—', x: '—', out: `[${out.join(', ')}]`, answer: `[${out.join(', ')}]`, front: dq.length ? dq[0] : '—' },
      finalAnswer: out.slice(),
    });
    return frames;
  },
  insight:
    'The deque keeps only indices that can still become a maximum: values decrease from front to back, so the front is always the largest value in the window. When a new value arrives, every smaller-or-equal index at the back is dominated - the newcomer is both larger and newer, so it outlives them - and is popped. Indices leave from the front only when they fall out of the window. Each index is pushed once and popped once, so the whole pass is O(n) time and O(k) space.',
  ladder: [
    {
      label: 'Rescan each window',
      complexity: 'O(n · k) time · O(1) space',
      note: 'For every window of length k take max(nums[start:start + k]); correct and simple, and quadratic when k is large.',
    },
    {
      label: 'Max-heap of (value, index)',
      complexity: 'O(n log k) time · O(k) space',
      note: 'Push each element and lazily discard heap tops whose index has left the window; O(log k) per element and easy to reason about.',
    },
    {
      label: 'Monotonic deque of indices',
      complexity: 'O(n) time · O(k) space',
      note: 'Pop dominated values from the back, expire from the front, read the max at dq[0]; the version traced above.',
    },
  ],
  followUps: [
    {
      q: 'Why pop with <= x instead of < x?',
      a: 'With <=, equal values also leave the deque, so the newest copy survives longest and the front can never be an older equal that expires sooner. Strict < also gives correct maxima, but the deque can hold duplicate values and the window-expiry check has to clean up more often.',
    },
    {
      q: 'Why is each index pushed and popped at most once?',
      a: 'An index enters at the back exactly when its position i is processed. It leaves either from the back (popped by a later, at-least-as-large value) or from the front (when it slides out of the window); the two removal paths never touch the same index twice, so amortized work per iteration is O(1).',
    },
    {
      q: 'What changes if the window maximum is needed for an online stream?',
      a: 'Nothing: this deque algorithm is already online. Feed values one at a time, and after each arrival pop the back, append, expire the front, and once k items have arrived read nums[dq[0]] - O(1) amortized per arriving element with O(k) memory.',
    },
  ],
};

/* ------------------------------------------------------------------ */
/* Exports                                                            */
/* ------------------------------------------------------------------ */

export const PROBLEMS = [
  twoSum,
  longestSubstring,
  validParentheses,
  maximumSubarray,
  linkedListCycle,
  bestTime,
  searchRotated,
  houseRobber,
  productExceptSelf,
  mergeIntervals,
  validAnagram,
  reverseLinkedList,
  dailyTemperatures,
  containerWithMostWater,
  threeSum,
  kthLargestElement,
  numberOfIslands,
  coinChange,
  maximumDepth,
  containsDuplicate,
  groupAnagrams,
  topKFrequent,
  validSudoku,
  encodeDecode,
  longestConsecutive,
  validPalindrome,
  twoSumII,
  trappingRainWater,
  longestRepeatingReplacement,
  permutationInString,
  minimumWindowSubstring,
  slidingWindowMaximum,
];

const byId = new Map(PROBLEMS.map((p) => [p.id, p]));

export function getProblem(id) {
  return byId.get(id) || null;
}

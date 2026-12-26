#!/usr/bin/env node
// Algo Tracer — data and trace validator.
//
//   node tests/validate-data.mjs
//
// Imports js/problems.js (which is DOM-free), runs every buildTrace(sample)
// and checks the frames against the view-primitive schema. It also holds its
// own copy of the expected answers from the brief and insists that the
// builder's *computed* final answer, the problem's `expected` field and the
// displayed `answer` chip all agree with it. Exit code is non-zero when any
// check fails.

import {
  PROBLEMS,
  TOPICS,
  STRUCTURES,
  DIFFICULTIES,
  CELL_STATES,
  GRID_STATES,
  TREE_STATES,
  HEAP_STATES,
  VIEW_KINDS,
  TONES,
} from '../js/problems.js';

const EXPECTED = {
  'two-sum': [0, 1],
  'longest-substring': 3,
  'valid-parentheses': true,
  'maximum-subarray': 6,
  'linked-list-cycle': true,
  'best-time-to-buy-sell-stock': 5,
  'search-in-rotated-array': 4,
  'house-robber': 12,
  'product-except-self': [24, 12, 8, 6],
  'merge-intervals': [[1, 6], [8, 10], [15, 18]],
  'valid-anagram': true,
  'reverse-linked-list': [5, 4, 3, 2, 1],
  'daily-temperatures': [1, 1, 4, 2, 1, 1, 0, 0],
  'container-with-most-water': 49,
  '3sum': [[-1, -1, 2], [-1, 0, 1]],
  'kth-largest-element': 5,
  'number-of-islands': 3,
  'coin-change': 3,
  'maximum-depth': 3,
  'contains-duplicate': true,
  'group-anagrams': [
    ['eat', 'tea', 'ate'],
    ['tan', 'nat'],
    ['bat'],
  ],
  'top-k-frequent-elements': [1, 2],
  'valid-sudoku': true,
  'encode-and-decode-strings': ['lint', 'code', 'love', 'you'],
  'longest-consecutive-sequence': 4,
  'valid-palindrome': true,
  'two-sum-ii': [1, 2],
  'trapping-rain-water': 6,
  'longest-repeating-character-replacement': 4,
  'permutation-in-string': true,
  'minimum-window-substring': 'BANC',
  'sliding-window-maximum': [3, 3, 5, 5, 6, 7],
};

const MAP_STATES = ['idle', 'active', 'good', 'bad', 'window'];
const LIST_NODE_STATES = ['idle', 'active', 'good'];
const BAR_STATES = ['idle', 'incoming', 'window', 'merged', 'water'];
const STACK_STATES = ['idle', 'active', 'good', 'window'];
const MIN_FRAMES = 5;
const MAX_FRAMES = 60;

const failures = [];
function fail(where, message) {
  failures.push(`${where}: ${message}`);
}

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const isInt = (x) => Number.isInteger(x);
const isScalar = (x) => typeof x === 'string' || typeof x === 'number';
const nonEmpty = (x) => typeof x === 'string' && x.trim().length > 0;
const norm = (s) => String(s).replace(/\s+/g, '');

function deepEqual(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => deepEqual(v, b[i]));
  }
  if (isObj(a) && isObj(b)) {
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    return ka.length === kb.length && ka.every((k) => deepEqual(a[k], b[k]));
  }
  return false;
}

// group-anagrams is judged as a set of groups: the order of the groups and the
// order of the words inside each group do not matter, only the grouping.
function canonicalGroups(value) {
  if (!Array.isArray(value)) return null;
  const groups = value.map((g) => (Array.isArray(g) ? g.slice().sort() : g));
  groups.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  return groups;
}
function sameAnswer(id, a, b) {
  return id === 'group-anagrams' ? deepEqual(canonicalGroups(a), canonicalGroups(b)) : deepEqual(a, b);
}

/* ------------------------------------------------------------------ */
/* View validators: each returns the lane size it implies (or null)   */
/* ------------------------------------------------------------------ */

function checkView(v, where) {
  if (!isObj(v)) {
    fail(where, 'view is not an object');
    return { lane: null };
  }
  if (!VIEW_KINDS.includes(v.kind)) {
    fail(where, `unknown view kind ${JSON.stringify(v.kind)}`);
    return { lane: null };
  }

  switch (v.kind) {
    case 'array': {
      if (v.label !== undefined && !nonEmpty(v.label)) fail(where, 'array.label must be a non-empty string when present');
      if (!Array.isArray(v.cells) || v.cells.length === 0) {
        fail(where, 'array.cells must be a non-empty array');
        return { lane: null };
      }
      v.cells.forEach((c, i) => {
        if (!isObj(c)) return fail(where, `array.cells[${i}] is not an object`);
        if (!isScalar(c.v) || String(c.v).length === 0) fail(where, `array.cells[${i}].v must be a non-empty string or number`);
        if (typeof c.v === 'string' && c.v.length > 3) fail(where, `array.cells[${i}].v ${JSON.stringify(c.v)} is too long for a cell`);
        if (!CELL_STATES.includes(c.state)) fail(where, `array.cells[${i}].state ${JSON.stringify(c.state)} is not a known state`);
      });
      return { lane: v.cells.length };
    }
    case 'pointers': {
      if (!isInt(v.size) || v.size < 1) {
        fail(where, 'pointers.size must be a positive integer');
        return { lane: null };
      }
      if (!Array.isArray(v.items)) return fail(where, 'pointers.items must be an array'), { lane: v.size };
      const seen = new Set();
      v.items.forEach((p, i) => {
        if (!isObj(p)) return fail(where, `pointers.items[${i}] is not an object`);
        if (!nonEmpty(p.name)) fail(where, `pointers.items[${i}].name must be a non-empty string`);
        if (p.name.length > 6) fail(where, `pointers.items[${i}].name is too long to render (${p.name.length} chars)`);
        if (seen.has(p.name)) fail(where, `pointers.items has duplicate name ${JSON.stringify(p.name)}`);
        seen.add(p.name);
        if (!isInt(p.index) || p.index < 0 || p.index >= v.size) fail(where, `pointers.items[${i}].index out of range (${p.index})`);
        if (!TONES.includes(p.tone)) fail(where, `pointers.items[${i}].tone ${JSON.stringify(p.tone)} is not a known tone`);
      });
      // Two pointers on the same column is fine (slow + fast meeting), more than three gets crowded.
      const perCol = new Map();
      for (const p of v.items) perCol.set(p.index, (perCol.get(p.index) || 0) + 1);
      for (const [col, count] of perCol) if (count > 3) fail(where, `pointers: ${count} pointers stacked on column ${col}`);
      return { lane: v.size };
    }
    case 'window': {
      if (!isInt(v.size) || v.size < 1) return fail(where, 'window.size must be a positive integer'), { lane: null };
      if (!isInt(v.l) || !isInt(v.r)) return fail(where, `window l/r must be integers (got ${v.l}, ${v.r})`), { lane: v.size };
      if (v.l < 0 || v.l > v.size) fail(where, `window.l out of range (${v.l})`);
      if (v.r < -1 || v.r >= v.size) fail(where, `window.r out of range (${v.r})`);
      if (v.r >= v.l && v.r - v.l + 1 > v.size) fail(where, 'window span exceeds size');
      if (!TONES.includes(v.tone)) fail(where, `window.tone ${JSON.stringify(v.tone)} is not a known tone`);
      return { lane: v.size };
    }
    case 'stack': {
      if (v.label !== undefined && !nonEmpty(v.label)) fail(where, 'stack.label must be a non-empty string when present');
      if (v.row !== undefined && typeof v.row !== 'boolean') fail(where, 'stack.row must be a boolean when present');
      if (!isInt(v.slots) || v.slots < 1) fail(where, 'stack.slots must be a positive integer');
      if (!Array.isArray(v.items)) return fail(where, 'stack.items must be an array'), { lane: null };
      if (isInt(v.slots) && v.items.length > v.slots) fail(where, `stack has ${v.items.length} items but only ${v.slots} slots`);
      v.items.forEach((it, i) => {
        if (!isObj(it)) return fail(where, `stack.items[${i}] is not an object`);
        if (!isScalar(it.v)) fail(where, `stack.items[${i}].v must be a string or number`);
        if (!STACK_STATES.includes(it.state)) fail(where, `stack.items[${i}].state ${JSON.stringify(it.state)} is not known`);
      });
      return { lane: null };
    }
    case 'hashmap': {
      if (v.label !== undefined && !nonEmpty(v.label)) fail(where, 'hashmap.label must be a non-empty string when present');
      if (!Array.isArray(v.entries)) return fail(where, 'hashmap.entries must be an array'), { lane: null };
      const keys = new Set();
      v.entries.forEach((e, i) => {
        if (!isObj(e)) return fail(where, `hashmap.entries[${i}] is not an object`);
        if (typeof e.k !== 'string' || e.k.length === 0) fail(where, `hashmap.entries[${i}].k must be a non-empty string`);
        if (keys.has(e.k)) fail(where, `hashmap has duplicate key ${JSON.stringify(e.k)}`);
        keys.add(e.k);
        if (!isScalar(e.v)) fail(where, `hashmap.entries[${i}].v must be a string or number`);
        if (!MAP_STATES.includes(e.state)) fail(where, `hashmap.entries[${i}].state ${JSON.stringify(e.state)} is not known`);
      });
      return { lane: null };
    }
    case 'linkedlist': {
      if (!Array.isArray(v.nodes) || v.nodes.length === 0) return fail(where, 'linkedlist.nodes must be a non-empty array'), { lane: null };
      v.nodes.forEach((n, i) => {
        if (!isObj(n)) return fail(where, `linkedlist.nodes[${i}] is not an object`);
        if (!isScalar(n.v)) fail(where, `linkedlist.nodes[${i}].v must be a string or number`);
        if (!LIST_NODE_STATES.includes(n.state)) fail(where, `linkedlist.nodes[${i}].state ${JSON.stringify(n.state)} is not known`);
      });
      if (!(v.cycleTo === null || (isInt(v.cycleTo) && v.cycleTo >= 0 && v.cycleTo < v.nodes.length))) {
        fail(where, `linkedlist.cycleTo must be null or a node index (got ${JSON.stringify(v.cycleTo)})`);
      }
      if (!Array.isArray(v.pointers)) return fail(where, 'linkedlist.pointers must be an array'), { lane: v.nodes.length };
      const names = new Set();
      v.pointers.forEach((p, i) => {
        if (!isObj(p)) return fail(where, `linkedlist.pointers[${i}] is not an object`);
        if (!nonEmpty(p.name)) fail(where, `linkedlist.pointers[${i}].name must be a non-empty string`);
        if (p.name.length > 5) fail(where, `linkedlist.pointers[${i}].name is too long to render (${p.name.length} chars)`);
        if (names.has(p.name)) fail(where, `linkedlist.pointers has duplicate name ${JSON.stringify(p.name)}`);
        names.add(p.name);
        if (!isInt(p.node) || p.node < 0 || p.node >= v.nodes.length) fail(where, `linkedlist.pointers[${i}].node out of range (${p.node})`);
        if (!TONES.includes(p.tone)) fail(where, `linkedlist.pointers[${i}].tone ${JSON.stringify(p.tone)} is not known`);
      });
      // Optional explicit successor list (used when the links are being rewired).
      if (v.next !== undefined) {
        if (!Array.isArray(v.next) || v.next.length !== v.nodes.length) {
          fail(where, `linkedlist.next must be an array with one entry per node (got ${Array.isArray(v.next) ? v.next.length : typeof v.next})`);
        } else {
          v.next.forEach((to, i) => {
            if (!(to === null || (isInt(to) && to >= 0 && to < v.nodes.length))) {
              fail(where, `linkedlist.next[${i}] must be null or a node index (got ${JSON.stringify(to)})`);
            }
          });
        }
        if (v.cycleTo !== null) fail(where, 'linkedlist.cycleTo must be null when an explicit next list is given');
      }
      return { lane: v.nodes.length };
    }
    case 'grid': {
      if (v.label !== undefined && !nonEmpty(v.label)) fail(where, 'grid.label must be a non-empty string when present');
      if (!isInt(v.rows) || v.rows < 1 || !isInt(v.cols) || v.cols < 1) {
        return fail(where, `grid.rows/cols must be positive integers (got ${v.rows}, ${v.cols})`), { lane: null };
      }
      if (v.rows > 9 || v.cols > 9) fail(where, `grid ${v.rows}x${v.cols} is larger than the stage allows (9x9)`);
      if (!Array.isArray(v.cells) || v.cells.length !== v.rows) {
        return fail(where, `grid.cells must have ${v.rows} rows`), { lane: null };
      }
      v.cells.forEach((row, r) => {
        if (!Array.isArray(row) || row.length !== v.cols) {
          fail(where, `grid.cells[${r}] must have ${v.cols} cells`);
          return;
        }
        row.forEach((c, ci) => {
          if (!isObj(c)) return fail(where, `grid.cells[${r}][${ci}] is not an object`);
          if (!isScalar(c.v) || String(c.v).length === 0) fail(where, `grid.cells[${r}][${ci}].v must be a non-empty string or number`);
          if (typeof c.v === 'string' && c.v.length > 2) fail(where, `grid.cells[${r}][${ci}].v ${JSON.stringify(c.v)} is too long for a cell`);
          if (!GRID_STATES.includes(c.state)) fail(where, `grid.cells[${r}][${ci}].state ${JSON.stringify(c.state)} is not a known state`);
        });
      });
      if (!(v.cursorRow === null || v.cursorRow === undefined || (isInt(v.cursorRow) && v.cursorRow >= 0 && v.cursorRow < v.rows))) {
        fail(where, `grid.cursorRow must be null or a row index (got ${JSON.stringify(v.cursorRow)})`);
      }
      return { lane: null };
    }
    case 'tree': {
      if (!Array.isArray(v.nodes) || v.nodes.length === 0) return fail(where, 'tree.nodes must be a non-empty array'), { lane: null };
      if (v.nodes.length > 31) fail(where, `tree has ${v.nodes.length} nodes; this renderer is meant for small teaching trees`);
      const parentOf = new Array(v.nodes.length).fill(-1);
      v.nodes.forEach((n, i) => {
        if (!isObj(n)) return fail(where, `tree.nodes[${i}] is not an object`);
        if (!isScalar(n.v)) fail(where, `tree.nodes[${i}].v must be a string or number`);
        if (!TREE_STATES.includes(n.state)) fail(where, `tree.nodes[${i}].state ${JSON.stringify(n.state)} is not known`);
        for (const side of ['left', 'right']) {
          const child = n[side];
          if (child === undefined) continue;
          if (!(child === null || (isInt(child) && child >= 0 && child < v.nodes.length))) {
            fail(where, `tree.nodes[${i}].${side} must be null or a node index (got ${JSON.stringify(child)})`);
          } else if (child !== null) {
            if (child === i) fail(where, `tree.nodes[${i}].${side} points at itself`);
            if (child === 0) fail(where, `tree.nodes[${i}].${side} points at the root; the root cannot be a child`);
            if (parentOf[child] !== -1) fail(where, `tree node ${child} is referenced as a child twice`);
            parentOf[child] = i;
          }
        }
      });
      // Root is always nodes[0]; every other node must be reachable from it and
      // have exactly one parent, so the shape is a proper binary tree.
      parentOf[0] = null;
      for (let i = 1; i < v.nodes.length; i++) {
        if (parentOf[i] === -1) fail(where, `tree node ${i} has no parent and is unreachable from the root (nodes[0])`);
      }
      let seen = 0;
      const walk = (i, guard) => {
        if (i === null || i === undefined || guard > v.nodes.length) return;
        seen += 1;
        walk(v.nodes[i].left ?? null, guard + 1);
        walk(v.nodes[i].right ?? null, guard + 1);
      };
      walk(0, 0);
      if (seen !== v.nodes.length) fail(where, `tree root reaches ${seen} of ${v.nodes.length} nodes; the shape has a cycle or a detached part`);
      if (!Array.isArray(v.pointers)) return fail(where, 'tree.pointers must be an array'), { lane: null };
      const names = new Set();
      v.pointers.forEach((p, i) => {
        if (!isObj(p)) return fail(where, `tree.pointers[${i}] is not an object`);
        if (!nonEmpty(p.name)) fail(where, `tree.pointers[${i}].name must be a non-empty string`);
        if (p.name.length > 5) fail(where, `tree.pointers[${i}].name is too long to render (${p.name.length} chars)`);
        if (names.has(p.name)) fail(where, `tree.pointers has duplicate name ${JSON.stringify(p.name)}`);
        names.add(p.name);
        if (!isInt(p.node) || p.node < 0 || p.node >= v.nodes.length) fail(where, `tree.pointers[${i}].node out of range (${p.node})`);
        if (!TONES.includes(p.tone)) fail(where, `tree.pointers[${i}].tone ${JSON.stringify(p.tone)} is not known`);
      });
      return { lane: null };
    }
    case 'heap': {
      if (v.label !== undefined && !nonEmpty(v.label)) fail(where, 'heap.label must be a non-empty string when present');
      if (!isInt(v.slots) || v.slots < 1 || v.slots > 15) {
        return fail(where, `heap.slots must be an integer between 1 and 15 (got ${v.slots})`), { lane: null };
      }
      if (!Array.isArray(v.items)) return fail(where, 'heap.items must be an array'), { lane: null };
      if (v.items.length > v.slots) fail(where, `heap has ${v.items.length} items but only ${v.slots} slots`);
      v.items.forEach((it, i) => {
        if (!isObj(it)) return fail(where, `heap.items[${i}] is not an object`);
        if (!isScalar(it.v)) fail(where, `heap.items[${i}].v must be a string or number`);
        if (!HEAP_STATES.includes(it.state)) fail(where, `heap.items[${i}].state ${JSON.stringify(it.state)} is not known`);
      });
      return { lane: null };
    }
    case 'bars': {
      if (typeof v.min !== 'number' || typeof v.max !== 'number' || !(v.min < v.max)) {
        return fail(where, `bars.min/max must be numbers with min < max (got ${v.min}, ${v.max})`), { lane: null };
      }
      if (typeof v.caption !== 'string') fail(where, 'bars.caption must be a string');
      if (!nonEmpty(v.label)) fail(where, 'bars.label must be a non-empty string');
      if (!isInt(v.slots) || v.slots < 1 || v.slots > 8) fail(where, 'bars.slots must be an integer between 1 and 8');
      if (!Array.isArray(v.rows)) return fail(where, 'bars.rows must be an array'), { lane: null };
      if (v.rows.length > 8) fail(where, `bars has ${v.rows.length} rows; the stage fits about 8`);
      if (isInt(v.slots) && v.rows.length > v.slots) fail(where, `bars has ${v.rows.length} rows but only ${v.slots} slots`);
      v.rows.forEach((row, i) => {
        if (!isObj(row)) return fail(where, `bars.rows[${i}] is not an object`);
        if (typeof row.start !== 'number' || typeof row.end !== 'number') fail(where, `bars.rows[${i}] start/end must be numbers`);
        else {
          if (row.start < v.min || row.end > v.max) fail(where, `bars.rows[${i}] [${row.start}, ${row.end}] sticks out of [${v.min}, ${v.max}]`);
          if (!(row.start < row.end)) fail(where, `bars.rows[${i}] must have start < end`);
        }
        if (!BAR_STATES.includes(row.state)) fail(where, `bars.rows[${i}].state ${JSON.stringify(row.state)} is not known`);
        if (row.label !== undefined && !nonEmpty(row.label)) fail(where, `bars.rows[${i}].label must be a non-empty string when present`);
      });
      return { lane: null };
    }
    case 'vars': {
      if (!Array.isArray(v.items) || v.items.length === 0) return fail(where, 'vars.items must be a non-empty array'), { lane: null };
      const names = new Set();
      v.items.forEach((it, i) => {
        if (!isObj(it)) return fail(where, `vars.items[${i}] is not an object`);
        if (!nonEmpty(it.name)) fail(where, `vars.items[${i}].name must be a non-empty string`);
        if (it.name.length > 10) fail(where, `vars.items[${i}].name is too long (${it.name.length} chars)`);
        if (names.has(it.name)) fail(where, `vars has duplicate name ${JSON.stringify(it.name)}`);
        names.add(it.name);
        if (typeof it.value !== 'string') fail(where, `vars.items[${i}].value must be a string (got ${typeof it.value})`);
        if (it.value.length > 48) fail(where, `vars.items[${i}].value is too long for a chip (${it.value.length} chars)`);
        if (it.state !== undefined && !MAP_STATES.includes(it.state)) fail(where, `vars.items[${i}].state is not known`);
      });
      return { lane: null };
    }
    case 'annotation': {
      if (typeof v.text !== 'string') return fail(where, 'annotation.text must be a string'), { lane: null };
      if (v.text.length > 44) fail(where, `annotation.text is too long for a pinned pill (${v.text.length} chars)`);
      if (v.text !== v.text.trim()) fail(where, 'annotation.text has leading or trailing whitespace');
      if (!isInt(v.size) || v.size < 1) return fail(where, 'annotation.size must be a positive integer'), { lane: null };
      if (!isInt(v.index) || v.index < 0 || v.index >= v.size) fail(where, `annotation.index out of range (${v.index} of ${v.size})`);
      if (!TONES.includes(v.tone)) fail(where, `annotation.tone ${JSON.stringify(v.tone)} is not known`);
      return { lane: v.size };
    }
    default:
      return { lane: null };
  }
}

/* ------------------------------------------------------------------ */
/* Per-problem checks                                                 */
/* ------------------------------------------------------------------ */

function checkGroupField(p, field, known, W) {
  const list = p[field];
  if (!Array.isArray(list) || list.length === 0) {
    fail(W, `${field} must be a non-empty array`);
    return;
  }
  if (!list.every(nonEmpty)) fail(W, `${field} must contain only non-empty strings`);
  const seen = new Set();
  for (const name of list) {
    if (seen.has(name)) fail(W, `${field} repeats group ${JSON.stringify(name)}`);
    seen.add(name);
    if (!known.includes(name)) fail(W, `${field} names unknown group ${JSON.stringify(name)}`);
  }
}

function checkMeta(p, W) {
  const fields = ['id', 'lc', 'title', 'shortTitle', 'difficulty', 'topics', 'structures', 'tags', 'statement', 'sample', 'code', 'insight', 'ladder', 'followUps', 'expected', 'complexity'];
  for (const f of fields) if (p[f] === undefined) fail(W, `missing field "${f}"`);
  if (p.pattern !== undefined) fail(W, 'the retired `pattern` field is still present; use `topics` and `structures`');
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.id || '')) fail(W, `id ${JSON.stringify(p.id)} is not url-safe kebab-case`);
  if (!isInt(p.lc) || p.lc < 1) fail(W, 'lc must be a positive integer');
  if (!nonEmpty(p.title)) fail(W, 'title must be a non-empty string');
  if (!nonEmpty(p.shortTitle)) fail(W, 'shortTitle must be a non-empty string');
  else if (p.shortTitle.length > 20) fail(W, `shortTitle is too long for the sidebar (${p.shortTitle.length} chars)`);
  if (!DIFFICULTIES.includes(p.difficulty)) fail(W, `difficulty ${JSON.stringify(p.difficulty)} is not known`);
  checkGroupField(p, 'topics', TOPICS, W);
  checkGroupField(p, 'structures', STRUCTURES, W);
  if (!Array.isArray(p.tags) || p.tags.length === 0 || !p.tags.every(nonEmpty)) fail(W, 'tags must be a non-empty array of strings');
  if (!nonEmpty(p.statement) || p.statement.length < 40) fail(W, 'statement must be a paraphrased sentence of at least 40 characters');
  if (!nonEmpty(p.insight) || p.insight.length < 80) fail(W, 'insight must explain the why (at least 80 characters)');
  if (!isObj(p.complexity) || !nonEmpty(p.complexity.time) || !nonEmpty(p.complexity.space)) fail(W, 'complexity must have time and space strings');
  if (typeof p.buildTrace !== 'function') fail(W, 'buildTrace must be a function');

  // sample
  const s = p.sample;
  if (!isObj(s) || !isObj(s.input)) fail(W, 'sample.input must be an object');
  else {
    if (s.answer === undefined) fail(W, 'sample.answer is missing');
    if (!nonEmpty(s.inputText)) fail(W, 'sample.inputText must be a non-empty string');
    if (!nonEmpty(s.answerText)) fail(W, 'sample.answerText must be a non-empty string');
  }

  // code
  if (!Array.isArray(p.code) || p.code.length < 4) fail(W, 'code must be an array of at least 4 lines');
  else {
    if (!/^def \w+\(.*\):$/.test(p.code[0])) fail(W, `code[0] should be a "def name(...):" line (got ${JSON.stringify(p.code[0])})`);
    p.code.forEach((line, i) => {
      if (!nonEmpty(line)) fail(W, `code[${i + 1}] is empty`);
      if (line.includes('\t')) fail(W, `code[${i + 1}] contains a tab; use 4 spaces`);
      if (line.length > 46) fail(W, `code[${i + 1}] is ${line.length} chars; the code card fits 46 (${JSON.stringify(line)})`);
      if (line !== line.replace(/\s+$/, '')) fail(W, `code[${i + 1}] has trailing whitespace`);
    });
  }

  // ladder
  if (!Array.isArray(p.ladder) || p.ladder.length < 2) fail(W, 'ladder needs at least 2 rungs');
  else {
    p.ladder.forEach((r, i) => {
      if (!isObj(r) || !nonEmpty(r.label) || !nonEmpty(r.complexity) || !nonEmpty(r.note)) {
        fail(W, `ladder[${i}] needs label, complexity and note`);
      } else {
        if (!/time/i.test(r.complexity) || !/space|stack/i.test(r.complexity)) fail(W, `ladder[${i}].complexity should name both time and space`);
        if (r.note.length < 20) fail(W, `ladder[${i}].note is too thin`);
      }
    });
  }

  // follow-ups
  if (!Array.isArray(p.followUps) || p.followUps.length < 2 || p.followUps.length > 3) fail(W, 'followUps needs 2-3 entries');
  else {
    p.followUps.forEach((f, i) => {
      if (!isObj(f) || !nonEmpty(f.q) || !nonEmpty(f.a)) fail(W, `followUps[${i}] needs q and a`);
      else {
        if (!f.q.trim().endsWith('?')) fail(W, `followUps[${i}].q should be a question`);
        if (f.a.length < 40) fail(W, `followUps[${i}].a is too thin`);
        if (/\b(lorem|todo|tbd)\b/i.test(f.q + ' ' + f.a)) fail(W, `followUps[${i}] looks like a placeholder`);
      }
    });
  }
}

// First string inside `value` that looks like a leaked JS value ("undefined",
// "NaN", "[object Object]"), or null when everything is clean.
function findGarbage(value, path) {
  if (typeof value === 'string') {
    return /\bundefined\b|\bNaN\b|\[object/.test(value) ? `${path} = ${JSON.stringify(value)}` : null;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const hit = findGarbage(value[i], `${path}[${i}]`);
      if (hit) return hit;
    }
    return null;
  }
  if (isObj(value)) {
    for (const key of Object.keys(value)) {
      const hit = findGarbage(value[key], `${path}.${key}`);
      if (hit) return hit;
    }
  }
  return null;
}

// A numeric vars value ("3", "-1") as a number, or null for anything else.
function numericValue(value) {
  return typeof value === 'string' && /^-?\d+$/.test(value.trim()) ? Number(value.trim()) : null;
}

// When a pointer and a variable share a name, they must describe the same thing:
//   pointers view  -> pointer.index === vars[name]
//   linkedlist     -> nodes[pointer.node].v === vars[name]   (vars hold node labels there)
function checkPointerVars(frame, F) {
  const varsItems = [];
  for (const v of frame.views) {
    if (isObj(v) && v.kind === 'vars' && Array.isArray(v.items)) {
      for (const it of v.items) if (isObj(it)) varsItems.push(it);
    }
  }
  const varByName = new Map(varsItems.map((it) => [it.name, it.value]));
  for (const v of frame.views) {
    if (!isObj(v)) continue;
    if (v.kind === 'pointers' && Array.isArray(v.items)) {
      for (const p of v.items) {
        if (!isObj(p) || !varByName.has(p.name)) continue;
        const n = numericValue(varByName.get(p.name));
        if (n === null) continue;
        if (n !== p.index) {
          fail(F, `pointer "${p.name}" sits on column ${p.index} but vars say ${p.name} = ${n}; pointer and variable must agree`);
        }
      }
    }
    if ((v.kind === 'linkedlist' || v.kind === 'tree') && Array.isArray(v.pointers) && Array.isArray(v.nodes)) {
      for (const p of v.pointers) {
        if (!isObj(p) || !varByName.has(p.name)) continue;
        const n = numericValue(varByName.get(p.name));
        if (n === null) continue;
        const node = v.nodes[p.node];
        if (node && Number.isFinite(Number(node.v)) && Number(node.v) !== n) {
          fail(F, `${v.kind} pointer "${p.name}" sits on node ${p.node} (label ${node.v}) but vars say ${p.name} = ${n}`);
        }
      }
    }
  }
}

// Runs the full structural + outcome validation for one sample. Without `opts`
// it checks the shipped catalogue sample against the brief's expected answer;
// with `opts` it can be pointed at any alternate input.
function checkTrace(p, opts = {}) {
  const sample = opts.sample ?? p.sample;
  const truth = opts.expected !== undefined ? opts.expected : EXPECTED[p.id];
  const W = opts.label ?? p.id;
  const minFrames = opts.minFrames ?? MIN_FRAMES;
  const maxFrames = opts.maxFrames ?? MAX_FRAMES;
  const checkCatalogueFields = opts.checkCatalogueFields !== false;

  let frames;
  try {
    frames = p.buildTrace(sample);
  } catch (err) {
    fail(W, `buildTrace threw: ${err && err.stack ? err.stack.split('\n').slice(0, 3).join(' | ') : err}`);
    return 0;
  }
  if (!Array.isArray(frames)) return fail(W, 'buildTrace must return an array of frames'), 0;
  if (frames.length < minFrames || frames.length > maxFrames) {
    fail(W, `trace has ${frames.length} frames; expected ${minFrames}-${maxFrames}`);
  }

  if (checkCatalogueFields) {
    if (p.expected === undefined) fail(W, 'missing `expected`');
    if (!sameAnswer(p.id, p.expected, truth)) fail(W, `expected ${JSON.stringify(p.expected)} does not match the brief's answer ${JSON.stringify(truth)}`);
    if (!sameAnswer(p.id, p.sample.answer, truth)) fail(W, `sample.answer ${JSON.stringify(p.sample.answer)} does not match the brief's answer ${JSON.stringify(truth)}`);
  }

  let kindSeq = null;
  let laneSize = null;
  const laneKinds = new Set(['array', 'linkedlist']);

  frames.forEach((frame, fi) => {
    const F = `${W} frame ${fi + 1}`;
    if (!isObj(frame)) return fail(F, 'frame is not an object');
    if (!isInt(frame.line) || frame.line < 1 || frame.line > p.code.length) {
      fail(F, `line ${JSON.stringify(frame.line)} is outside the code array (1-${p.code.length})`);
    }
    if (!nonEmpty(frame.note)) fail(F, 'note is empty');
    else {
      if (frame.note.length < 24) fail(F, `note is too short to be a narration (${frame.note.length} chars)`);
      if (frame.note.length > 260) fail(F, `note is ${frame.note.length} chars; narration should stay under 260`);
      if (/TODO|TBD|lorem/i.test(frame.note)) fail(F, 'note looks like a placeholder');
      if (frame.note !== frame.note.trim()) fail(F, 'note has leading or trailing whitespace');
    }
    // Nothing anywhere in the frame (note, vars chips, annotations, captions, cell
    // values) may leak a raw JS value such as "undefined" or "NaN".
    const garbage = findGarbage(frame, 'frame');
    if (garbage) fail(F, `leaks a raw JS value: ${garbage}`);
    if (!Array.isArray(frame.views) || frame.views.length === 0) return fail(F, 'views must be a non-empty array');

    const kinds = frame.views.map((v) => (isObj(v) ? v.kind : '?'));
    if (kindSeq === null) kindSeq = kinds.join(',');
    else if (kinds.join(',') !== kindSeq) fail(F, `view kinds changed between frames (${kinds.join(',')} vs ${kindSeq}); keep the same views in the same order`);

    let laneKindsChecked = false;
    let sawVars = false;
    let sawArrayOrList = 0;
    frame.views.forEach((v, vi) => {
      const VW = `${F} view ${vi} (${isObj(v) ? v.kind : '?'})`;
      const { lane } = checkView(v, VW);
      if (!isObj(v)) return;
      if (v.kind === 'vars') sawVars = true;
      if (lane !== null) {
        if (laneKinds.has(v.kind)) {
          sawArrayOrList += 1;
          if (!laneKindsChecked) {
            laneKindsChecked = true;
            if (laneSize === null) laneSize = lane;
            else if (lane !== laneSize) fail(VW, `lane size ${lane} differs from the problem's lane size ${laneSize}`);
          } else if (lane !== laneSize) {
            fail(VW, `lane size ${lane} differs from the problem's lane size ${laneSize}`);
          }
        } else if (lane !== laneSize) {
          fail(VW, `${v.kind} lane has ${lane} columns but the array/linkedlist above has ${laneSize}; they would not line up`);
        }
      }
      // Pointers must follow a lane they can point at.
      if (v.kind === 'pointers') {
        const before = frame.views.slice(0, vi).map((x) => (isObj(x) ? x.kind : ''));
        if (!before.some((k) => k === 'array' || k === 'linkedlist')) fail(VW, 'pointers view must come after the array or linkedlist it points into');
      }
      // at most one of each kind per frame, except array (two arrays) and window
      const same = kinds.filter((k) => k === v.kind).length;
      if (same > 1 && !['array', 'window'].includes(v.kind)) fail(VW, `more than one "${v.kind}" view in a frame`);
    });
    if (!sawVars) fail(F, 'every frame needs a vars view (the code card state strip reads it)');
    if (sawArrayOrList === 0 && frame.views.some((v) => ['pointers', 'window', 'annotation'].includes(v.kind))) {
      fail(F, 'lane-based views need an array or linkedlist to align with');
    }
    // Pointer positions and the variables of the same name must tell the same story.
    checkPointerVars(frame, F);
  });

  // Final frame: outcome checks
  const last = frames[frames.length - 1];
  if (last) {
    if (last.final !== true) fail(W, 'the last frame must be marked final: true');
    if (last.answer === undefined) fail(W, 'the last frame must carry the computed `answer`');
    else if (!sameAnswer(p.id, last.answer, truth)) {
      fail(W, `the trace computed answer ${JSON.stringify(last.answer)} but the expected answer is ${JSON.stringify(truth)}`);
    }
    frames.slice(0, -1).forEach((f, i) => {
      if (isObj(f) && (f.final === true || f.answer !== undefined)) fail(`${W} frame ${i + 1}`, 'only the last frame may carry final/answer');
    });

    // The displayed state (vars -> answer chip) must agree with the computed answer.
    const varsViews = last.views.filter((v) => isObj(v) && v.kind === 'vars');
    const answerItem = varsViews.flatMap((v) => v.items).find((it) => it.name === 'answer');
    if (!answerItem) fail(W, 'the final frame needs an `answer` chip in its vars view');
    else {
      let chipOk;
      if (p.id === 'group-anagrams') {
        try {
          chipOk = sameAnswer(p.id, JSON.parse(answerItem.value), truth);
        } catch {
          chipOk = false;
        }
      } else {
        chipOk = norm(answerItem.value) === norm(JSON.stringify(truth));
      }
      if (!chipOk) {
        fail(W, `the final answer chip reads ${JSON.stringify(answerItem.value)} but the expected answer is ${JSON.stringify(truth)}`);
      }
    }
  }

  return frames.length;
}

/* ------------------------------------------------------------------ */
/* Run                                                                */
/* ------------------------------------------------------------------ */

const ids = PROBLEMS.map((p) => p.id);
const counts = new Map();
for (const id of ids) counts.set(id, (counts.get(id) || 0) + 1);
for (const [id, c] of counts) if (c > 1) fail('catalogue', `duplicate problem id ${JSON.stringify(id)}`);

if (PROBLEMS.length < 8) fail('catalogue', `only ${PROBLEMS.length} problems; at least 8 are required`);
const missing = Object.keys(EXPECTED).filter((id) => !ids.includes(id));
if (missing.length) fail('catalogue', `missing problem(s): ${missing.join(', ')}`);
const extra = ids.filter((id) => !(id in EXPECTED));
if (extra.length) fail('catalogue', `unexpected problem id(s): ${extra.join(', ')}`);

const briefOrder = Object.keys(EXPECTED);
const presentBriefOrder = ids.filter((id) => id in EXPECTED);
if (presentBriefOrder.join(',') !== briefOrder.filter((id) => ids.includes(id)).join(',')) {
  fail('catalogue', `problems are not in the brief's priority order: ${ids.join(', ')}`);
}

/* ------------------------------------------------------------------ */
/* Alternate inputs: the branches the catalogue samples never take     */
/* ------------------------------------------------------------------ */

// Every case re-runs the full structural validation (line bounds, notes free of
// "undefined"/"NaN", pointer/vars agreement, final frame + answer chip) on a
// different input, with a hand-checked expected answer. This is what catches a
// builder branch that only the shipped sample never exercises.
//
// (Empty strings/arrays are not traced here: the stage primitives need at least
// one lane cell. tests/check-snippets.py executes the Python code on those too.)
const ALTERNATES = [
  // search-in-rotated-array: the right-half-sorted branch (nums[l] > nums[mid])
  { id: 'search-in-rotated-array', input: { nums: [6, 7, 8, 1, 2, 3, 4, 5], target: 9 }, expected: -1, why: 'right-sorted branch, target absent' },
  { id: 'search-in-rotated-array', input: { nums: [6, 7, 8, 1, 2, 3, 4, 5], target: 2 }, expected: 4, why: 'right-sorted branch, found after l = mid + 1' },
  { id: 'search-in-rotated-array', input: { nums: [6, 7, 8, 1, 2, 3, 4, 5], target: 5 }, expected: 7, why: 'right-sorted branch, found at the last index' },
  { id: 'search-in-rotated-array', input: { nums: [1, 3], target: 3 }, expected: 1, why: 'two elements' },
  { id: 'search-in-rotated-array', input: { nums: [3, 4, 5, 1, 2], target: 1 }, expected: 3, why: 'left-sorted branch, found after l = mid + 1' },
  // linked-list-cycle: acyclic lists where fast runs off the end
  { id: 'linked-list-cycle', input: { values: [1, 2, 3, 4], cycleTo: null }, expected: false, why: 'no cycle, even length: fast.next.next is None' },
  { id: 'linked-list-cycle', input: { values: [1, 2], cycleTo: null }, expected: false, why: 'no cycle, shortest even list' },
  { id: 'linked-list-cycle', input: { values: [1], cycleTo: null }, expected: false, why: 'single node, fast.next is None at once' },
  { id: 'linked-list-cycle', input: { values: [1, 2, 3], cycleTo: 0 }, expected: true, why: 'odd cycle that closes back to the head' },
  { id: 'linked-list-cycle', input: { values: [1, 2, 3, 4], cycleTo: 1 }, expected: true, why: 'meet lands on the last node' },
  // valid-parentheses: leftover openers, mismatches, early failure
  { id: 'valid-parentheses', input: { s: '([' }, expected: false, why: 'two openers left on the stack' },
  { id: 'valid-parentheses', input: { s: '(]' }, expected: false, why: 'top of stack is the wrong kind' },
  { id: 'valid-parentheses', input: { s: '([)]' }, expected: false, why: 'interleaved brackets' },
  { id: 'valid-parentheses', input: { s: '()[]{}' }, expected: true, why: 'three pairs in sequence' },
  { id: 'valid-parentheses', input: { s: '(((' }, expected: false, why: 'only openers' },
  // two-sum: the loop falling through to return []
  { id: 'two-sum', input: { nums: [2, 7, 11, 15], target: 99 }, expected: [], why: 'no pair exists' },
  { id: 'two-sum', input: { nums: [3, 2, 4], target: 6 }, expected: [1, 2], why: 'pair that skips index 0' },
  { id: 'two-sum', input: { nums: [3, 3], target: 6 }, expected: [0, 1], why: 'equal values, distinct indices' },
  { id: 'two-sum', input: { nums: [-3, 4, 3, 90], target: 0 }, expected: [0, 2], why: 'negative number stored in the map' },
  // merge-intervals: touching intervals, unsorted input, no overlap
  { id: 'merge-intervals', input: { intervals: [[1, 4], [4, 5]] }, expected: [[1, 5]], why: 'touching intervals merge' },
  { id: 'merge-intervals', input: { intervals: [[1, 4], [0, 2], [3, 5]] }, expected: [[0, 5]], why: 'unsorted input, three-way merge' },
  { id: 'merge-intervals', input: { intervals: [[1, 2], [3, 4]] }, expected: [[1, 2], [3, 4]], why: 'no overlap at all' },
  { id: 'merge-intervals', input: { intervals: [[5, 6], [1, 3], [2, 4]] }, expected: [[1, 4], [5, 6]], why: 'unsorted with one merge and one gap' },
  // longest-substring: shrinking the window, jumping past an older duplicate
  { id: 'longest-substring', input: { s: 'bbbb' }, expected: 1, why: 'every character repeats back to back' },
  { id: 'longest-substring', input: { s: 'dvdf' }, expected: 3, why: 'window must jump past an older duplicate' },
  { id: 'longest-substring', input: { s: 'pwwkew' }, expected: 3, why: 'best window is not at the start or the end' },
  // maximum-subarray: all negative, tie wording when cur = 0, single element
  { id: 'maximum-subarray', input: { nums: [-3, -1, -2] }, expected: -1, why: 'all negative' },
  { id: 'maximum-subarray', input: { nums: [0, 5] }, expected: 5, why: 'extending ties restarting when cur = 0' },
  { id: 'maximum-subarray', input: { nums: [5] }, expected: 5, why: 'single element' },
  { id: 'maximum-subarray', input: { nums: [1, 2, 3, 4] }, expected: 10, why: 'whole array is the answer' },
  // best-time-to-buy-sell-stock: never trade, shortest profitable pair
  { id: 'best-time-to-buy-sell-stock', input: { prices: [5, 4, 3, 2] }, expected: 0, why: 'falling prices: return 0 without a trade' },
  { id: 'best-time-to-buy-sell-stock', input: { prices: [1, 2] }, expected: 1, why: 'shortest profitable pair' },
  { id: 'best-time-to-buy-sell-stock', input: { prices: [2, 1, 2, 1, 0, 1, 2] }, expected: 2, why: 'cheapest day is in the middle' },
  // house-robber: skip wins mid-way, ties, single house, zero houses
  { id: 'house-robber', input: { nums: [2, 1, 1, 2] }, expected: 4, why: 'skip wins in the middle' },
  { id: 'house-robber', input: { nums: [5] }, expected: 5, why: 'single house' },
  { id: 'house-robber', input: { nums: [2, 4, 4, 2] }, expected: 6, why: 'final take ties the skip' },
  { id: 'house-robber', input: { nums: [10, 1, 1, 10] }, expected: 20, why: 'both ends are robbed' },
  { id: 'house-robber', input: { nums: [0, 0] }, expected: 0, why: 'nothing worth robbing' },
  // product-except-self: zeros, negatives, two elements
  { id: 'product-except-self', input: { nums: [0, 1, 2] }, expected: [2, 0, 0], why: 'a zero must not be divided out' },
  { id: 'product-except-self', input: { nums: [1, 2] }, expected: [2, 1], why: 'two elements' },
  { id: 'product-except-self', input: { nums: [-1, 1, 0, -3, 3] }, expected: [0, 0, 9, 0, 0], why: 'negatives and one zero' },
  // valid-anagram: negative counts, late duplicates, length mismatch
  { id: 'valid-anagram', input: { s: 'rat', t: 'car' }, expected: false, why: 'a negative count stops the second pass' },
  { id: 'valid-anagram', input: { s: 'aab', t: 'abb' }, expected: false, why: 'duplicate letters go negative late' },
  { id: 'valid-anagram', input: { s: 'ab', t: 'a' }, expected: false, why: 'length check rejects before counting' },
  // reverse-linked-list: single node, two nodes, even length
  { id: 'reverse-linked-list', input: { values: [1, 2, 3, 4] }, expected: [4, 3, 2, 1], why: 'even length' },
  { id: 'reverse-linked-list', input: { values: [1] }, expected: [1], why: 'single node' },
  { id: 'reverse-linked-list', input: { values: [1, 2] }, expected: [2, 1], why: 'two nodes' },
  // daily-temperatures: all rising, all falling, equal readings, single day
  { id: 'daily-temperatures', input: { temps: [30, 40, 50, 60] }, expected: [1, 1, 1, 0], why: 'every day has a warmer tomorrow' },
  { id: 'daily-temperatures', input: { temps: [90, 80, 70] }, expected: [0, 0, 0], why: 'falling readings: stack grows to n' },
  { id: 'daily-temperatures', input: { temps: [73, 73, 74] }, expected: [2, 1, 0], why: 'equal temperature is not warmer' },
  { id: 'daily-temperatures', input: { temps: [30] }, expected: [0], why: 'single day' },
  // container-with-most-water: equal walls, best at the ends, lone tall wall
  { id: 'container-with-most-water', input: { height: [1, 1] }, expected: 1, why: 'two equal walls' },
  { id: 'container-with-most-water', input: { height: [4, 3, 2, 1, 4] }, expected: 16, why: 'best pair at the two ends' },
  { id: 'container-with-most-water', input: { height: [1, 2, 1] }, expected: 2, why: 'middle wall is tallest but alone' },
  // 3sum: duplicate zeros, repeated values, no solution
  { id: '3sum', input: { nums: [0, 0, 0, 0] }, expected: [[0, 0, 0]], why: 'duplicate zeros must yield one triple' },
  { id: '3sum', input: { nums: [-2, 0, 1, 1, 2] }, expected: [[-2, 0, 2], [-2, 1, 1]], why: 'duplicate values in pairs' },
  { id: '3sum', input: { nums: [1, 2, 3] }, expected: [], why: 'no triple sums to zero' },
  // kth-largest-element: duplicates, single element, k = n
  { id: 'kth-largest-element', input: { nums: [3, 2, 3, 1, 2, 4, 5, 5, 6], k: 4 }, expected: 4, why: 'duplicates and k in the middle' },
  { id: 'kth-largest-element', input: { nums: [1], k: 1 }, expected: 1, why: 'single element' },
  { id: 'kth-largest-element', input: { nums: [2, 1], k: 2 }, expected: 1, why: 'k equals the array length' },
  // number-of-islands: winding island, all water, one row, solid block
  { id: 'number-of-islands', input: { grid: ['11110', '11010', '11000', '00000'] }, expected: 1, why: 'one winding island' },
  { id: 'number-of-islands', input: { grid: ['000', '000'] }, expected: 0, why: 'all water: no islands' },
  { id: 'number-of-islands', input: { grid: ['101'] }, expected: 2, why: 'two single-cell islands in one row' },
  { id: 'number-of-islands', input: { grid: ['11', '11'] }, expected: 1, why: 'a solid 2x2 block is one island' },
  // coin-change: unreachable, greedy trap, zero amount
  { id: 'coin-change', input: { coins: [2], amount: 3 }, expected: -1, why: 'unreachable amount returns -1' },
  { id: 'coin-change', input: { coins: [1, 3, 4], amount: 6 }, expected: 2, why: 'greedy trap: 4+1+1 is not optimal' },
  { id: 'coin-change', input: { coins: [1], amount: 0 }, expected: 0, why: 'zero amount needs zero coins' },
  // maximum-depth: single node, skewed chain
  { id: 'maximum-depth', input: { nodes: [{ v: 1, left: null, right: null }] }, expected: 1, why: 'single node' },
  {
    id: 'maximum-depth',
    input: {
      nodes: [
        { v: 1, left: 1, right: null },
        { v: 2, left: 2, right: null },
        { v: 3, left: null, right: null },
      ],
    },
    expected: 3,
    why: 'left-skewed chain',
  },
  // contains-duplicate: the loop falling through to False
  { id: 'contains-duplicate', input: { nums: [1, 2, 3, 4] }, expected: false, why: 'all distinct, no early return' },
  // group-anagrams: a single group, judged as a set of groups
  { id: 'group-anagrams', input: { strs: ['eat', 'tea', 'ate'] }, expected: [['eat', 'tea', 'ate']], why: 'one group only' },
  // top-k-frequent-elements: a single element
  { id: 'top-k-frequent-elements', input: { nums: [1], k: 1 }, expected: [1], why: 'single element, k = 1' },
  // valid-sudoku: the two early-exit paths (row duplicate, box duplicate)
  {
    id: 'valid-sudoku',
    input: {
      board: [
        '535.7....',
        '6..195...',
        '.98....6.',
        '8...6...3',
        '4..8.3..1',
        '7...2...6',
        '.6....28.',
        '...419..5',
        '....8..79',
      ],
    },
    expected: false,
    why: 'duplicate 5 in row 0 returns False',
  },
  {
    id: 'valid-sudoku',
    input: {
      board: [
        '53..7....',
        '68.195...',
        '.98....6.',
        '8...6...3',
        '4..8.3..1',
        '7...2...6',
        '.6....28.',
        '...419..5',
        '....8..79',
      ],
    },
    expected: false,
    why: 'duplicate 8 in the top-left box returns False',
  },
  // encode-and-decode-strings: the empty string round-trips through "0#"
  { id: 'encode-and-decode-strings', input: { strs: [''] }, expected: [''], why: 'empty word encodes as 0#' },
  // longest-consecutive-sequence: duplicate zero, longest run 0..8
  {
    id: 'longest-consecutive-sequence',
    input: { nums: [0, 3, 7, 2, 5, 8, 4, 6, 0, 1] },
    expected: 9,
    why: 'duplicate 0 ignored, run 0..8',
  },
  // valid-palindrome: an inner mismatch stops the scan
  { id: 'valid-palindrome', input: { s: 'race a car' }, expected: false, why: 'e vs a mismatch at the middle' },
  // two-sum-ii: another pair, and a two-element array
  { id: 'two-sum-ii', input: { numbers: [2, 7, 11, 15], target: 18 }, expected: [2, 3], why: 'pair in the middle, 1-indexed' },
  { id: 'two-sum-ii', input: { numbers: [-1, 0], target: -1 }, expected: [1, 2], why: 'two elements, negative value' },
  // trapping-rain-water: water on four bars, total 9
  { id: 'trapping-rain-water', input: { height: [4, 2, 0, 3, 2, 5] }, expected: 9, why: 'four water bars, total 9' },
  // longest-repeating-character-replacement: the shrink branch fires three times
  { id: 'longest-repeating-character-replacement', input: { s: 'AABABBA', k: 1 }, expected: 4, why: 'stale max_count and left shrink' },
  // permutation-in-string: a window that never matches
  { id: 'permutation-in-string', input: { s1: 'ab', s2: 'eidboaoo' }, expected: false, why: 'no window matches s1' },
  // minimum-window-substring: no valid window returns ""
  { id: 'minimum-window-substring', input: { s: 'a', t: 'b' }, expected: '', why: 'no character of t appears in s' },
  // sliding-window-maximum: k = 1 and a shrinking input that evicts the front
  { id: 'sliding-window-maximum', input: { nums: [1, 3, -1], k: 1 }, expected: [1, 3, -1], why: 'k = 1, every element is a maximum' },
  { id: 'sliding-window-maximum', input: { nums: [9, 8, 7, 6], k: 2 }, expected: [9, 8, 7], why: 'front eviction with k = 2' },
];

// Both grouping axes: every known name is used, every problem is covered by
// exactly the groups it is tagged with, and unknown names fail (checked in
// checkMeta). The sidebar builds its sections from TOPICS / STRUCTURES in the
// same order, so these checks mirror what the reader sees.
function checkGroupAxis(axis, known) {
  const tagOf = (p) => (Array.isArray(p[axis]) ? p[axis] : []);
  const grouped = new Map(known.map((name) => [name, PROBLEMS.filter((p) => tagOf(p).includes(name)).map((p) => p.id)]));
  for (const name of known) {
    if (grouped.get(name).length === 0) {
      fail('catalogue', `${axis} group ${JSON.stringify(name)} has no problems; remove it from ${axis.toUpperCase()} or tag a problem with it`);
    }
  }
  // Exactly as tagged: every (group, problem) pair comes from the problem's tag
  // list and every tag of every problem shows up under that group.
  const tagged = [];
  for (const p of PROBLEMS) for (const tag of tagOf(p)) if (known.includes(tag)) tagged.push(`${tag}::${p.id}`);
  const fromGroups = [];
  for (const name of known) for (const id of grouped.get(name)) fromGroups.push(`${name}::${id}`);
  const missing = tagged.filter((x) => !fromGroups.includes(x));
  const extra = fromGroups.filter((x) => !tagged.includes(x));
  if (missing.length) fail('catalogue', `${axis} groupings miss tagged entries: ${missing.join(', ')}`);
  if (extra.length) fail('catalogue', `${axis} groupings contain untagged entries: ${extra.join(', ')}`);
  if (fromGroups.length !== tagged.length) {
    fail('catalogue', `${axis} groups contain ${fromGroups.length} entries but problems carry ${tagged.length} ${axis} tags`);
  }
  const uncovered = PROBLEMS.filter((p) => !fromGroups.some((x) => x.endsWith('::' + p.id))).map((p) => p.id);
  if (uncovered.length) fail('catalogue', `${axis} grouping covers no entry for: ${uncovered.join(', ')}`);
  return known.filter((name) => grouped.get(name).length > 0).length;
}
const topicGroups = checkGroupAxis('topics', TOPICS);
const structureGroups = checkGroupAxis('structures', STRUCTURES);
checkGroupAxis('topics', TOPICS);
checkGroupAxis('structures', STRUCTURES);

const only = process.argv.slice(2);
const lines = [];
const frameCounts = new Map();
for (const p of PROBLEMS) {
  if (only.length && !only.includes(p.id)) continue;
  const before = failures.length;
  checkMeta(p, p.id);
  const n = checkTrace(p);
  frameCounts.set(p.id, n);
  const status = failures.length === before ? 'ok ' : 'FAIL';
  lines.push(`  ${status} ${String(p.id).padEnd(30)} lc ${String(p.lc).padEnd(4)} ${String(p.difficulty).padEnd(7)} ${String(n).padStart(2)} frames`);
}
const totalFrames = [...frameCounts.values()].reduce((a, b) => a + b, 0);

const altLines = [];
for (const alt of ALTERNATES) {
  if (only.length && !only.includes(alt.id)) continue;
  const p = PROBLEMS.find((x) => x.id === alt.id);
  if (!p) {
    fail('alternates', `unknown problem id ${alt.id}`);
    continue;
  }
  const before = failures.length;
  const label = `${alt.id} ${JSON.stringify(alt.input)} → ${JSON.stringify(alt.expected)} (${alt.why})`;
  const n = checkTrace(p, {
    sample: { ...p.sample, input: alt.input, answer: alt.expected },
    expected: alt.expected,
    label,
    minFrames: 2,
    checkCatalogueFields: false,
  });
  altLines.push(`  ${failures.length === before ? 'ok ' : 'FAIL'} ${String(alt.id).padEnd(28)} ${String(n).padStart(2)} frames  ${alt.why}`);
}

console.log('Algo Tracer — validate-data');
console.log(`  catalogue: ${PROBLEMS.length} problems, ${topicGroups} topic groups, ${structureGroups} structure groups` + (only.length ? ` (checking ${frameCounts.size} selected: ${totalFrames} frames)` : `, ${totalFrames} frames`));
console.log(lines.join('\n'));
console.log(`  alternate inputs: ${altLines.length} case(s)`);
console.log(altLines.join('\n'));

if (failures.length) {
  console.error(`\n${failures.length} failure(s):`);
  for (const f of failures) console.error(`  ✗ ${f}`);
  process.exit(1);
}
console.log('\nAll checks passed.');

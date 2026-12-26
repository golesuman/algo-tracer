// Algo Tracer — stage renderers.
//
// One renderer per view primitive (`array`, `pointers`, `window`, `stack`,
// `hashmap`, `linkedlist`, `bars`, `grid`, `tree`, `heap`, `vars`,
// `annotation`). The stage keeps one slot per view position and patches it in
// place, so CSS transitions carry state changes between frames. All text goes
// through textContent.

const SVG_NS = 'http://www.w3.org/2000/svg';
const LANE_GAP = 6; // keep in sync with --lane-gap in styles.css

function h(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function svg(tag, attrs = {}, text) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const key of Object.keys(attrs)) el.setAttribute(key, String(attrs[key]));
  if (text !== undefined) el.textContent = text;
  return el;
}

// Swap an `s-*` state class only when it actually changed.
function setState(el, state) {
  if (el.dataset.state === state) return;
  if (el.dataset.state) el.classList.remove('s-' + el.dataset.state);
  el.classList.add('s-' + state);
  el.dataset.state = state;
}

// Restart a CSS animation class (no-op visually when animations are disabled).
function pulse(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

/* ------------------------------------------------------------------ */
/* array                                                               */
/* ------------------------------------------------------------------ */

function buildArray() {
  const root = h('div', 'view view-array');
  let labelEl = null;
  let lane = null;
  let idxLane = null;
  let cells = [];

  function build(view) {
    root.replaceChildren();
    lane = h('div', 'lane cells-lane');
    idxLane = h('div', 'lane idx-lane');
    cells = [];
    labelEl = view.label ? h('div', 'view-label', view.label) : null;
    if (labelEl) root.appendChild(labelEl);
    lane.style.setProperty('--n', view.cells.length);
    idxLane.style.setProperty('--n', view.cells.length);
    view.cells.forEach((c, i) => {
      const cell = h('div', 'cell', String(c.v));
      lane.appendChild(cell);
      cells.push(cell);
      idxLane.appendChild(h('span', 'idx', String(i)));
    });
    root.append(lane, idxLane);
  }

  return {
    el: root,
    update(view) {
      if (!lane || cells.length !== view.cells.length) build(view);
      view.cells.forEach((c, i) => {
        const cell = cells[i];
        const text = String(c.v);
        if (cell.textContent !== text) cell.textContent = text;
        setState(cell, c.state);
      });
    },
  };
}

/* ------------------------------------------------------------------ */
/* pointers                                                            */
/* ------------------------------------------------------------------ */

function buildPointers() {
  const root = h('div', 'view view-pointers');
  const lane = h('div', 'lane ptr-lane');
  root.appendChild(lane);
  let cols = [];
  const chips = new Map(); // name -> element

  function build(size) {
    lane.replaceChildren();
    cols = [];
    chips.clear();
    lane.style.setProperty('--n', size);
    for (let i = 0; i < size; i++) {
      const col = h('div', 'ptr-col');
      cols.push(col);
      lane.appendChild(col);
    }
  }

  return {
    el: root,
    update(view) {
      if (cols.length !== view.size) build(view.size);
      const alive = new Set();
      for (const p of view.items) {
        let chip = chips.get(p.name);
        if (!chip) {
          chip = h('span', 'ptr');
          chip.append(h('span', 'ptr-label'), h('span', 'ptr-tip'));
          chips.set(p.name, chip);
        }
        alive.add(p.name);
        chip.className = 'ptr tone-' + p.tone;
        chip.firstChild.textContent = p.name;
        const col = cols[p.index];
        if (chip.parentNode !== col) col.appendChild(chip);
      }
      for (const [name, chip] of chips) {
        if (!alive.has(name)) {
          chip.remove();
          chips.delete(name);
        }
      }
    },
  };
}

/* ------------------------------------------------------------------ */
/* window                                                              */
/* ------------------------------------------------------------------ */

function buildWindow() {
  const root = h('div', 'view view-window');
  const lane = h('div', 'lane win-lane');
  const span = h('div', 'win-span');
  lane.appendChild(span);
  root.appendChild(lane);
  let size = 0;

  return {
    el: root,
    update(view) {
      if (size !== view.size) {
        size = view.size;
        lane.style.setProperty('--n', size);
      }
      const empty = view.r < view.l;
      span.className = 'win-span tone-' + view.tone + (empty ? ' is-empty' : '');
      if (!empty) span.style.gridColumn = `${view.l + 1} / span ${view.r - view.l + 1}`;
      span.setAttribute('aria-hidden', 'true');
    },
  };
}

/* ------------------------------------------------------------------ */
/* stack                                                               */
/* ------------------------------------------------------------------ */

function buildStack() {
  const root = h('div', 'view view-stack');
  const labelEl = h('div', 'view-label');
  const zone = h('div', 'stack-zone');
  const body = h('div', 'stack-body');
  const empty = h('div', 'stack-empty', 'empty');
  zone.append(body, empty);
  root.append(labelEl, zone);
  let rows = []; // bottom -> top (DOM order; CSS uses column-reverse), or left -> right in `row` mode
  let slots = 0;
  let rowMode = null;

  return {
    el: root,
    update(view) {
      // `row: true` lays the same stack primitive out left to right: a deque strip
      // whose first item is the front (head) and last item is the back (tail).
      const isRow = view.row === true;
      if (rowMode !== isRow) {
        rowMode = isRow;
        rows = [];
        body.replaceChildren();
        body.classList.toggle('is-row', isRow);
        root.classList.toggle('stack-row-mode', isRow);
      }
      labelEl.textContent = view.label || 'stack';
      if (slots !== view.slots) {
        slots = view.slots;
        zone.style.setProperty('--slots', slots);
      }
      const n = view.items.length;
      while (rows.length < n) {
        const row = h('div', 'stack-row');
        const cell = h('div', 'stack-cell');
        const top = h('span', 'stack-top', isRow ? '' : '← top');
        row.append(cell, top);
        body.appendChild(row);
        rows.push({ row, cell, top });
      }
      while (rows.length > n) rows.pop().row.remove();
      view.items.forEach((it, i) => {
        const { cell, top } = rows[i];
        const text = String(it.v);
        if (cell.textContent !== text) cell.textContent = text;
        setState(cell, it.state);
        top.style.visibility = !isRow && i === n - 1 ? 'visible' : 'hidden';
      });
      empty.hidden = n > 0;
    },
  };
}

/* ------------------------------------------------------------------ */
/* hashmap                                                             */
/* ------------------------------------------------------------------ */

function buildHashmap() {
  const root = h('div', 'view view-hashmap');
  const head = h('div', 'map-head');
  const labelEl = h('span', 'view-label');
  const countEl = h('span', 'map-count');
  head.append(labelEl, countEl);
  const wrap = h('div', 'map-chips');
  const empty = h('span', 'map-empty', 'empty');
  wrap.appendChild(empty);
  root.append(head, wrap);
  const chips = new Map(); // key -> { el, valEl, value }

  return {
    el: root,
    update(view, prev) {
      labelEl.textContent = view.label || 'map';
      countEl.textContent = view.entries.length === 1 ? '1 entry' : `${view.entries.length} entries`;
      const before = new Set((prev?.entries ?? []).map((e) => e.k));
      const alive = new Set();
      empty.hidden = view.entries.length > 0;

      for (const e of view.entries) {
        alive.add(e.k);
        let chip = chips.get(e.k);
        if (!chip) {
          const el = h('span', 'map-chip');
          const keyEl = h('span', 'mk', e.k);
          const sep = h('span', 'msep', ':');
          const valEl = h('span', 'mv', String(e.v));
          el.append(keyEl, sep, valEl);
          chip = { el, valEl, value: String(e.v) };
          chips.set(e.k, chip);
          wrap.appendChild(el);
          if (!before.has(e.k)) el.classList.add('enter');
        }
        const text = String(e.v);
        if (chip.value !== text) {
          chip.value = text;
          chip.valEl.textContent = text;
          pulse(chip.el, 'changed');
        }
        setState(chip.el, e.state);
      }
      for (const [key, chip] of chips) {
        if (!alive.has(key)) {
          chip.el.remove();
          chips.delete(key);
        }
      }
    },
  };
}

/* ------------------------------------------------------------------ */
/* linkedlist (SVG)                                                    */
/* ------------------------------------------------------------------ */

const LL_NODE_Y = 95;
const LL_NODE_R = 28;
const LL_HEIGHT = 186;
const LL_PTR_Y = 12;

function buildLinkedlist() {
  const root = h('div', 'view view-linkedlist');
  let svgEl = null;
  let size = 0;
  let customNext = false;
  let nodeEls = [];
  let edgesG = null;
  let cycleEl = null;
  let ptrG = null;
  const ptrEls = new Map(); // name -> <g>
  const edgeEls = new Map(); // source node index -> <path>

  function forwardEdge(i, to) {
    if (to === i + 1) {
      const x1 = (i + 0.5) * 100 + LL_NODE_R;
      const x2 = (to + 0.5) * 100 - LL_NODE_R - 5;
      return { d: `M ${x1} ${LL_NODE_Y} L ${x2} ${LL_NODE_Y}`, cls: 'll-edge', marker: 'url(#ll-arrow-ink)' };
    }
    // A jump over one or more nodes: curve below so it never crosses a ring.
    return { d: arcPath(i, to), cls: 'll-edge ll-edge-arc', marker: 'url(#ll-arrow-ink)' };
  }

  function arcPath(from, to) {
    const sx = (from + 0.5) * 100;
    const tx = (to + 0.5) * 100;
    const bottom = LL_NODE_Y + LL_NODE_R;
    const lift = 40 + Math.min(16, Math.abs(from - to) * 4);
    return `M ${sx} ${bottom + 2} C ${sx} ${bottom + lift}, ${tx} ${bottom + lift}, ${tx} ${bottom + 3}`;
  }

  function build(view) {
    size = view.nodes.length;
    customNext = Array.isArray(view.next);
    nodeEls = [];
    ptrEls.clear();
    edgeEls.clear();
    svgEl = svg('svg', {
      class: 'll-svg',
      viewBox: `0 0 ${100 * size} ${LL_HEIGHT}`,
      role: 'presentation',
      focusable: 'false',
    });

    const defs = svg('defs');
    for (const tone of ['ink', 'accent']) {
      const marker = svg('marker', {
        id: `ll-arrow-${tone}`,
        viewBox: '0 0 10 10',
        refX: 9,
        refY: 5,
        markerWidth: 6.5,
        markerHeight: 6.5,
        orient: 'auto',
      });
      marker.appendChild(svg('path', { d: 'M0 0 L10 5 L0 10 z', class: `ll-arrow-fill-${tone}` }));
      defs.appendChild(marker);
    }
    svgEl.appendChild(defs);

    // Edges are patched per source node, so a rewired link keeps its element.
    edgesG = svg('g', { class: 'll-edges' });
    svgEl.appendChild(edgesG);

    // Cycle edge: from the last node's underside back to cycleTo.
    cycleEl = svg('path', { class: 'll-cycle', 'marker-end': 'url(#ll-arrow-accent)' });
    svgEl.appendChild(cycleEl);

    // Nodes.
    const nodesG = svg('g');
    view.nodes.forEach((node, i) => {
      const cx = (i + 0.5) * 100;
      const g = svg('g', { class: 'll-node' });
      g.appendChild(svg('circle', { cx, cy: LL_NODE_Y, r: LL_NODE_R }));
      g.appendChild(svg('text', { x: cx, y: LL_NODE_Y + 7, 'text-anchor': 'middle', class: 'll-node-text' }, String(node.v)));
      nodesG.appendChild(g);
      nodeEls.push(g);
    });
    svgEl.appendChild(nodesG);

    // Pointer labels live in their own group so they sit above the nodes.
    ptrG = svg('g');
    svgEl.appendChild(ptrG);
    root.replaceChildren(svgEl);
  }

  function syncEdges(view) {
    const next = view.next;
    const hasNext = Array.isArray(next);
    for (let i = 0; i < size; i++) {
      let to = null;
      let edge = null;
      if (hasNext) {
        to = next[i];
        if (to === null || to === undefined) to = null;
        if (to !== null) {
          edge =
            to < i
              ? { d: arcPath(i, to), cls: 'll-edge ll-edge-rev', marker: 'url(#ll-arrow-accent)' }
              : forwardEdge(i, to);
        }
      } else if (i < size - 1) {
        to = i + 1;
        edge = forwardEdge(i, to);
      }

      let path = edgeEls.get(i);
      if (!edge) {
        if (path) path.style.display = 'none';
        continue;
      }
      if (!path) {
        path = svg('path');
        edgesG.appendChild(path);
        edgeEls.set(i, path);
      }
      path.style.display = '';
      path.setAttribute('class', edge.cls);
      path.setAttribute('d', edge.d);
      path.setAttribute('marker-end', edge.marker);
    }

    // The cycle edge is independent of `next`; show it only in default mode.
    const cyc = view.cycleTo;
    if (!hasNext && cyc !== null && cyc !== undefined) {
      const from = ((size - 1) + 0.5) * 100;
      const to = (cyc + 0.5) * 100;
      const bottom = LL_NODE_Y + LL_NODE_R;
      cycleEl.setAttribute(
        'd',
        `M ${from} ${bottom + 2} C ${from} ${bottom + 62}, ${to} ${bottom + 62}, ${to} ${bottom + 6}`
      );
      cycleEl.style.display = '';
    } else {
      cycleEl.style.display = 'none';
    }
  }

  return {
    el: root,
    update(view) {
      if (!svgEl || size !== view.nodes.length || customNext !== Array.isArray(view.next)) build(view);
      syncEdges(view);

      view.nodes.forEach((node, i) => {
        const text = String(node.v);
        const textEl = nodeEls[i].querySelector('text');
        if (textEl.textContent !== text) textEl.textContent = text;
        setState(nodeEls[i], node.state);
      });

      const byNode = new Map();
      for (const p of view.pointers) {
        if (!byNode.has(p.node)) byNode.set(p.node, []);
        byNode.get(p.node).push(p);
      }
      const alive = new Set();
      for (const [nodeIdx, list] of byNode) {
        list.forEach((p, k) => {
          alive.add(p.name);
          let g = ptrEls.get(p.name);
          if (!g) {
            g = svg('g', { class: 'll-ptr' });
            g.appendChild(svg('text', { x: 0, y: 20, 'text-anchor': 'middle', class: 'll-ptr-text' }, p.name));
            g.appendChild(svg('path', { d: 'M-6.5 28 L6.5 28 L0 40 Z', class: 'll-ptr-tip' }));
            ptrG.appendChild(g);
            ptrEls.set(p.name, g);
          }
          g.setAttribute('class', 'll-ptr tone-' + p.tone);
          g.firstChild.textContent = p.name;
          const dx = list.length === 1 ? 0 : (k - (list.length - 1) / 2) * 50;
          const x = (nodeIdx + 0.5) * 100 + dx;
          g.style.transform = `translate(${x}px, ${LL_PTR_Y}px)`;
        });
      }
      for (const [name, g] of ptrEls) {
        if (!alive.has(name)) {
          g.remove();
          ptrEls.delete(name);
        }
      }
    },
  };
}

/* ------------------------------------------------------------------ */
/* grid                                                                */
/* ------------------------------------------------------------------ */

function buildGrid() {
  const root = h('div', 'view view-grid');
  const labelEl = h('div', 'view-label');
  const board = h('div', 'grid-board');
  root.append(labelEl, board);
  let rows = 0;
  let cols = 0;
  let cells = []; // [row][col]

  function build(view) {
    rows = view.rows;
    cols = view.cols;
    board.replaceChildren();
    board.style.setProperty('--cols', cols);
    board.dataset.cols = String(cols);
    cells = [];
    for (let r = 0; r < rows; r++) {
      const rowCells = [];
      for (let c = 0; c < cols; c++) {
        const cell = h('div', 'gcell');
        board.appendChild(cell);
        rowCells.push(cell);
      }
      cells.push(rowCells);
    }
  }

  return {
    el: root,
    update(view) {
      if (!cells.length || rows !== view.rows || cols !== view.cols) build(view);
      const label = view.label || '';
      labelEl.textContent = label;
      labelEl.hidden = label === '';
      const cursor = view.cursorRow ?? null;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const data = view.cells[r][c];
          const cell = cells[r][c];
          const text = String(data.v);
          if (cell.textContent !== text) cell.textContent = text;
          setState(cell, data.state);
          cell.classList.toggle('cursor-row', cursor === r);
        }
      }
    },
  };
}

/* ------------------------------------------------------------------ */
/* tree (SVG)                                                          */
/* ------------------------------------------------------------------ */

const TREE_R = 23;
const TREE_ROW = 76;
const TREE_COL = 92;
const TREE_PAD_X = 46;
const TREE_PAD_TOP = 64;
const TREE_PAD_BOTTOM = 36;
const TREE_MAX_DEPTH_TINT = 4;

function treeLayout(nodes) {
  const n = nodes.length;
  const x = new Array(n).fill(0);
  const depth = new Array(n).fill(0);
  const leaves = new Array(n).fill(0);
  const child = (i, side) => {
    const c = nodes[i][side];
    return c === undefined || c === null ? null : c;
  };

  function measure(i) {
    if (i === null) return 0;
    const l = child(i, 'left');
    const r = child(i, 'right');
    if (l === null && r === null) {
      leaves[i] = 1;
      return 1;
    }
    leaves[i] = measure(l) + measure(r);
    return leaves[i];
  }
  measure(0);

  function place(i, d, start) {
    if (i === null) return;
    depth[i] = d;
    const l = child(i, 'left');
    const r = child(i, 'right');
    if (l === null && r === null) {
      x[i] = start;
      return;
    }
    if (l !== null && r !== null) {
      place(l, d + 1, start);
      place(r, d + 1, start + leaves[l]);
      x[i] = (x[l] + x[r]) / 2;
    } else if (l !== null) {
      place(l, d + 1, start);
      x[i] = x[l];
    } else {
      place(r, d + 1, start);
      x[i] = x[r];
    }
  }
  place(0, 0, 0);

  const maxDepth = Math.max(...depth);
  const maxX = Math.max(...x);
  const W = TREE_PAD_X * 2 + maxX * TREE_COL;
  const H = TREE_PAD_TOP + maxDepth * TREE_ROW + TREE_PAD_BOTTOM;
  const pos = nodes.map((_, i) => ({
    x: TREE_PAD_X + x[i] * TREE_COL,
    y: TREE_PAD_TOP + depth[i] * TREE_ROW,
    depth: depth[i],
  }));
  return { pos, W, H };
}

const treeShape = (nodes) =>
  nodes.map((nd) => `${nd.left ?? ''},${nd.right ?? ''}`).join('|') + '#' + nodes.length;

function buildTree() {
  const root = h('div', 'view view-tree');
  let shape = '';
  let pos = [];
  let nodeEls = [];
  let ptrG = null;
  const ptrEls = new Map(); // name -> <g>

  function build(view) {
    const lay = treeLayout(view.nodes);
    pos = lay.pos;
    const el = svg('svg', {
      class: 'tree-svg',
      viewBox: `0 0 ${lay.W} ${lay.H}`,
      role: 'presentation',
      focusable: 'false',
    });
    el.style.maxWidth = `${lay.W}px`;

    const edgesG = svg('g', { class: 'tree-edges' });
    view.nodes.forEach((nd, i) => {
      for (const side of ['left', 'right']) {
        const child = nd[side];
        if (child === null || child === undefined) continue;
        const a = pos[i];
        const b = pos[child];
        edgesG.appendChild(svg('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: 'tree-edge' }));
      }
    });

    const nodesG = svg('g', { class: 'tree-nodes' });
    nodeEls = [];
    view.nodes.forEach((nd, i) => {
      const depthClass = Math.min(pos[i].depth, TREE_MAX_DEPTH_TINT);
      const g = svg('g', {
        class: `tree-node depth-${depthClass}`,
        transform: `translate(${pos[i].x}, ${pos[i].y})`,
      });
      g.appendChild(svg('circle', { r: TREE_R, cx: 0, cy: 0 }));
      g.appendChild(
        svg('text', { x: 0, y: 7, 'text-anchor': 'middle', class: 'tree-node-text' }, String(nd.v))
      );
      nodesG.appendChild(g);
      nodeEls.push(g);
    });

    ptrG = svg('g', { class: 'tree-ptrs' });
    el.append(edgesG, nodesG, ptrG);
    root.replaceChildren(el);
    ptrEls.clear();
    shape = treeShape(view.nodes);
  }

  return {
    el: root,
    update(view) {
      if (!ptrG || treeShape(view.nodes) !== shape) build(view);

      view.nodes.forEach((nd, i) => {
        const textEl = nodeEls[i].querySelector('text');
        const text = String(nd.v);
        if (textEl.textContent !== text) textEl.textContent = text;
        setState(nodeEls[i], nd.state);
      });

      const byNode = new Map();
      for (const p of view.pointers || []) {
        if (!byNode.has(p.node)) byNode.set(p.node, []);
        byNode.get(p.node).push(p);
      }
      const alive = new Set();
      for (const [nodeIdx, list] of byNode) {
        list.forEach((p, k) => {
          alive.add(p.name);
          let g = ptrEls.get(p.name);
          if (!g) {
            g = svg('g', { class: 'tree-ptr' });
            g.appendChild(svg('text', { x: 0, y: 0, 'text-anchor': 'middle', class: 'tree-ptr-text' }, p.name));
            g.appendChild(svg('path', { d: 'M-6 4 L6 4 L0 14 Z', class: 'tree-ptr-tip' }));
            ptrG.appendChild(g);
            ptrEls.set(p.name, g);
          }
          g.setAttribute('class', 'tree-ptr tone-' + p.tone);
          g.firstChild.textContent = p.name;
          const dx = list.length === 1 ? 0 : (k - (list.length - 1) / 2) * 46;
          const x = pos[nodeIdx].x + dx;
          const y = pos[nodeIdx].y - TREE_R - 26;
          g.style.transform = `translate(${x}px, ${y}px)`;
        });
      }
      for (const [name, g] of ptrEls) {
        if (!alive.has(name)) {
          g.remove();
          ptrEls.delete(name);
        }
      }
    },
  };
}

/* ------------------------------------------------------------------ */
/* heap (SVG)                                                          */
/* ------------------------------------------------------------------ */

const HEAP_R = 22;
const HEAP_ROW = 74;
const HEAP_COL = 92;
const HEAP_PAD_TOP = 28;
const HEAP_PAD_BOTTOM = 32;

function heapPos(i, maxDepth, W) {
  const depth = Math.floor(Math.log2(i + 1));
  const count = 2 ** depth;
  const slot = i - (count - 1);
  return { x: ((slot + 0.5) * W) / count, y: HEAP_PAD_TOP + depth * HEAP_ROW };
}

function buildHeap() {
  const root = h('div', 'view view-heap');
  const labelEl = h('div', 'view-label');
  root.appendChild(labelEl);
  let svgEl = null;
  let slots = 0;
  let slotEls = []; // { el, valEl }
  let edgeEls = []; // index -> <line> | null

  function build(view) {
    slots = view.slots;
    const maxDepth = Math.floor(Math.log2(Math.max(1, slots)));
    const W = HEAP_COL * 2 ** maxDepth;
    const H = HEAP_PAD_TOP + maxDepth * HEAP_ROW + HEAP_PAD_BOTTOM;
    const el = svg('svg', {
      class: 'heap-svg',
      viewBox: `0 0 ${W} ${H}`,
      role: 'presentation',
      focusable: 'false',
    });
    el.style.maxWidth = `${W}px`;

    const edgesG = svg('g', { class: 'heap-edges' });
    edgeEls = [];
    for (let i = 0; i < slots; i++) {
      if (i === 0) {
        edgeEls.push(null);
        continue;
      }
      const parent = (i - 1) >> 1;
      const a = heapPos(parent, maxDepth, W);
      const b = heapPos(i, maxDepth, W);
      const line = svg('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: 'heap-edge' });
      line.style.display = 'none';
      edgesG.appendChild(line);
      edgeEls.push(line);
    }

    const nodesG = svg('g', { class: 'heap-nodes' });
    slotEls = [];
    for (let i = 0; i < slots; i++) {
      const { x, y } = heapPos(i, maxDepth, W);
      const g = svg('g', { class: 'heap-node is-empty', transform: `translate(${x}, ${y})` });
      g.appendChild(svg('circle', { r: HEAP_R, cx: 0, cy: 0 }));
      const val = svg('text', { x: 0, y: 6, 'text-anchor': 'middle', class: 'heap-val' }, '');
      const idx = svg('text', { x: 0, y: HEAP_R + 15, 'text-anchor': 'middle', class: 'heap-idx' }, `[${i}]`);
      g.append(val, idx);
      nodesG.appendChild(g);
      slotEls.push({ el: g, valEl: val });
    }

    el.append(edgesG, nodesG);
    svgEl = el;
    root.replaceChildren(labelEl, el);
  }

  return {
    el: root,
    update(view, prev) {
      const label = view.label || '';
      labelEl.textContent = label;
      labelEl.hidden = label === '';
      if (!svgEl || slots !== view.slots) build(view);

      const n = view.items.length;
      const prevN =
        prev && prev.kind === 'heap' && prev.slots === view.slots && Array.isArray(prev.items)
          ? prev.items.length
          : null;

      view.items.forEach((it, i) => {
        const slot = slotEls[i];
        if (!slot) return;
        const text = String(it.v);
        if (slot.valEl.textContent !== text) slot.valEl.textContent = text;
        const wasEmpty = slot.el.classList.contains('is-empty');
        slot.el.classList.remove('is-empty');
        setState(slot.el, it.state || 'idle');
        if (wasEmpty && prevN !== null && i >= prevN) pulse(slot.el, 'enter');
      });
      for (let i = n; i < slots; i++) {
        const slot = slotEls[i];
        slot.el.classList.add('is-empty');
        setState(slot.el, 'idle');
        if (slot.valEl.textContent !== '') slot.valEl.textContent = '';
      }
      for (let i = 1; i < slots; i++) {
        if (edgeEls[i]) edgeEls[i].style.display = i < n ? '' : 'none';
      }
    },
  };
}

/* ------------------------------------------------------------------ */
/* bars                                                                */
/* ------------------------------------------------------------------ */

function buildBars() {
  const root = h('div', 'view view-bars');
  const head = h('div', 'bars-head');
  const labelEl = h('span', 'view-label', 'rows');
  const capEl = h('span', 'bars-caption');
  head.append(labelEl, capEl);
  const rowsWrap = h('div', 'bars-rows');
  root.append(head, rowsWrap);

  let min = NaN;
  let max = NaN;
  let slots = 0;
  let axisEl = null;
  const rows = []; // { row, labelEl, bar }

  const pct = (v) => ((v - min) / (max - min)) * 100;

  function buildAxis(axisMin, axisMax) {
    const row = h('div', 'bar-row bar-axis');
    row.appendChild(h('span', 'bar-label'));
    const plot = h('div', 'bar-plot axis-plot');
    const span = axisMax - axisMin;
    const step = span <= 12 ? 1 : 5;
    const marks = new Set([axisMin, axisMax]);
    for (let v = Math.ceil(axisMin / step) * step; v <= axisMax; v += step) marks.add(v);
    for (const v of [...marks].sort((a, b) => a - b)) {
      const mark = h('span', 'tick-mark' + (v === axisMin ? ' tick-first' : ''));
      mark.style.left = pct(v) + '%';
      plot.appendChild(mark);
      // Skip a label that would collide with the final one.
      const tooCloseToEnd = v !== axisMax && axisMax - v < step / 2;
      if (tooCloseToEnd) continue;
      const label = h('span', 'tick-label' + (v === axisMin ? ' tick-first' : v === axisMax ? ' tick-last' : ''), String(v));
      label.style.left = pct(v) + '%';
      plot.appendChild(label);
    }
    row.appendChild(plot);
    return row;
  }

  return {
    el: root,
    update(view) {
      if (view.min !== min || view.max !== max || !axisEl) {
        min = view.min;
        max = view.max;
        rowsWrap.replaceChildren();
        rows.length = 0;
        axisEl = buildAxis(min, max);
        rowsWrap.appendChild(axisEl);
      }
      if (slots !== view.slots) {
        slots = view.slots;
        rowsWrap.style.setProperty('--slots', slots);
      }
      labelEl.textContent = view.label || 'rows';
      capEl.textContent = view.caption || '';

      while (rows.length < view.rows.length) {
        const row = h('div', 'bar-row');
        const label = h('span', 'bar-label');
        const plot = h('div', 'bar-plot');
        const bar = h('div', 'bar');
        plot.appendChild(bar);
        row.append(label, plot);
        rowsWrap.insertBefore(row, axisEl);
        rows.push({ row, label, bar });
      }
      while (rows.length > view.rows.length) rows.pop().row.remove();

      view.rows.forEach((r, i) => {
        const slot = rows[i];
        const text = r.label || `[${r.start}, ${r.end}]`;
        if (slot.label.textContent !== text) slot.label.textContent = text;
        slot.bar.className = 'bar s-' + r.state;
        slot.bar.dataset.state = r.state;
        slot.bar.style.left = pct(r.start) + '%';
        slot.bar.style.width = pct(r.end) - pct(r.start) + '%';
      });
    },
  };
}

/* ------------------------------------------------------------------ */
/* vars                                                                */
/* ------------------------------------------------------------------ */

function buildVars() {
  const root = h('div', 'view view-vars');
  const wrap = h('div', 'var-chips');
  root.appendChild(wrap);
  const chips = new Map(); // name -> { el, valEl, value }

  return {
    el: root,
    update(view) {
      const alive = new Set();
      for (const it of view.items) {
        alive.add(it.name);
        let chip = chips.get(it.name);
        if (!chip) {
          const el = h('span', 'var-chip');
          const valEl = h('span', 'vv', it.value);
          el.append(h('span', 'vk', it.name), h('span', 'veq', '='), valEl);
          chip = { el, valEl, value: it.value };
          chips.set(it.name, chip);
          wrap.appendChild(el);
        } else {
          if (chip.value !== it.value) {
            chip.value = it.value;
            chip.valEl.textContent = it.value;
            pulse(chip.el, 'changed');
          }
          wrap.appendChild(chip.el); // keeps chip order in sync with the frame
        }
      }
      for (const [name, chip] of chips) {
        if (!alive.has(name)) {
          chip.el.remove();
          chips.delete(name);
        }
      }
    },
  };
}

/* ------------------------------------------------------------------ */
/* annotation                                                          */
/* ------------------------------------------------------------------ */

function buildAnnotation() {
  const root = h('div', 'view view-annotation');
  const lane = h('div', 'lane annot-lane');
  const pill = h('div', 'annot-pill');
  pill.appendChild(h('span', 'annot-text'));
  lane.appendChild(pill);
  root.appendChild(lane);
  let size = 0;

  return {
    el: root,
    update(view) {
      if (size !== view.size) {
        size = view.size;
        lane.style.setProperty('--n', size);
      }
      const text = view.text || '';
      pill.hidden = text === '';
      if (!text) return;
      pill.firstChild.textContent = text;
      const frac = (view.index + 0.5) / view.size;
      const align = frac < 0.32 ? 'start' : frac > 0.68 ? 'end' : 'center';
      pill.className = `annot-pill align-${align} tone-${view.tone}`;
      pill.style.gridColumn = `${view.index + 1} / span 1`;
    },
  };
}

/* ------------------------------------------------------------------ */
/* stage                                                               */
/* ------------------------------------------------------------------ */

const BUILDERS = {
  array: buildArray,
  pointers: buildPointers,
  window: buildWindow,
  stack: buildStack,
  hashmap: buildHashmap,
  linkedlist: buildLinkedlist,
  bars: buildBars,
  grid: buildGrid,
  tree: buildTree,
  heap: buildHeap,
  vars: buildVars,
  annotation: buildAnnotation,
};

export function createStage(stageEl) {
  const inner = h('div', 'stage-inner');
  stageEl.replaceChildren(inner);
  let slots = [];
  let prev = null;

  // Lane views share a column grid (array / linkedlist). Full-stage views
  // (bars, grid, tree, heap) use the wide layout; a lane view in the same
  // frame still keeps its own lane width through --lane-max.
  function laneGeometry(views) {
    for (const v of views) {
      if (v.kind === 'array') return { n: v.cells.length, col: 64 };
      if (v.kind === 'linkedlist') return { n: v.nodes.length, col: 112 };
    }
    return null;
  }

  function fullStage(views, lane) {
    if (views.some((v) => v.kind === 'grid' || v.kind === 'tree' || v.kind === 'heap')) return true;
    // Bars only widen the stage when no lane view shares the frame with them.
    return !lane && views.some((v) => v.kind === 'bars');
  }

  function render(frame) {
    const views = frame.views;
    if (!prev) {
      const geo = laneGeometry(views);
      const max = geo ? Math.min(760, geo.n * geo.col + (geo.n - 1) * LANE_GAP) : 0;
      inner.style.setProperty('--lane-max', (max || 760) + 'px');
      inner.dataset.layout = fullStage(views, geo) ? 'full' : 'lanes';
    }

    views.forEach((view, i) => {
      let slot = slots[i];
      if (!slot || slot.kind !== view.kind) {
        const built = BUILDERS[view.kind]();
        if (slot) slot.el.replaceWith(built.el);
        else inner.appendChild(built.el);
        slot = { kind: view.kind, el: built.el, update: built.update };
        slots[i] = slot;
        built.update(view, null);
      } else {
        slot.update(view, prev ? prev.views[i] : null);
      }
    });
    while (slots.length > views.length) slots.pop().el.remove();
    prev = frame;
  }

  return { render };
}

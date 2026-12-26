// Algo Tracer — shell, routing, persistence and the problem page.
//
// Data lives in problems.js, view primitives in renderers.js, playback and the
// code card in tracer.js. This file wires them together.

import { PROBLEMS, TOPICS, STRUCTURES, getProblem } from './problems.js';
import { createStage } from './renderers.js';
import { createCodeCard, createTracePlayer, SPEEDS } from './tracer.js';

const STORAGE_KEY = 'tracer:progress:v1';
const THEME_KEY = 'tracer:theme';
const GROUP_KEY = 'tracer:grouping';
const SVG_NS = 'http://www.w3.org/2000/svg';

const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const desktopQuery = window.matchMedia('(min-width: 1024px)');

const $ = (id) => document.getElementById(id);
const menuBtn = $('menuBtn');
const themeBtn = $('themeBtn');
const sidebar = $('sidebar');
const sideNav = $('sideNav');
const progressText = $('progressText');
const progressBar = $('progressBar');
const progressFill = $('progressFill');
const resetBtn = $('resetBtn');
const searchInput = $('searchInput');
const groupSwitch = $('groupSwitch');
const backdrop = $('backdrop');
const mainEl = $('main');
const viewEl = $('view');
const liveEl = $('live');
const skipLink = $('skipLink');

/* ------------------------------------------------------------------ */
/* Small DOM helpers                                                   */
/* ------------------------------------------------------------------ */

function h(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function icon(paths, { size = 24 } = {}) {
  const s = document.createElementNS(SVG_NS, 'svg');
  s.setAttribute('viewBox', `0 0 ${size} ${size}`);
  s.setAttribute('aria-hidden', 'true');
  s.setAttribute('focusable', 'false');
  s.setAttribute('class', 'ico-svg');
  for (const d of paths) {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d);
    p.setAttribute('fill', 'none');
    p.setAttribute('stroke', 'currentColor');
    p.setAttribute('stroke-width', '2');
    p.setAttribute('stroke-linecap', 'round');
    p.setAttribute('stroke-linejoin', 'round');
    s.appendChild(p);
  }
  return s;
}

const ICONS = {
  menu: ['M4 7h16', 'M4 12h16', 'M4 17h16'],
  sun: ['M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8z', 'M12 2v2', 'M12 20v2', 'M4.9 4.9l1.4 1.4', 'M17.7 17.7l1.4 1.4', 'M2 12h2', 'M20 12h2', 'M4.9 19.1l1.4-1.4', 'M17.7 6.3l1.4-1.4'],
  moon: ['M20.5 13.5A8.5 8.5 0 1 1 10.5 3.5a6.6 6.6 0 0 0 10 10z'],
  prev: ['M19 12H5', 'M12 19l-7-7 7-7'],
  next: ['M5 12h14', 'M12 5l7 7-7 7'],
  restart: ['M20 5v5h-5', 'M19.2 10a7.5 7.5 0 1 0 .6 5.4'],
  check: ['M5 12.5l4.4 4.4L19 7.6'],
};

const pad2 = (n) => String(n).padStart(2, '0');

/* ------------------------------------------------------------------ */
/* State + persistence                                                 */
/* ------------------------------------------------------------------ */

const state = {
  progress: { solved: [], last: null }, // { solved: string[], last: {id, frame} | null }
  grouping: 'topic', // 'topic' | 'structure'
  search: '',
  view: null, // 'problem' | 'notfound'
  problemId: null,
  problem: null,
  frames: null,
  total: 0,
  frame: 0,
  player: null,
  stage: null,
  codeCard: null,
  ui: null,
  drawerOpen: false,
};

function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { solved: [], last: null };
    const data = JSON.parse(raw);
    const list = Array.isArray(data && data.solved) ? data.solved : [];
    const solved = [...new Set(list.filter((id) => typeof id === 'string' && getProblem(id)))];
    let last = null;
    if (data && data.last && typeof data.last.id === 'string' && getProblem(data.last.id)) {
      const f = Number.isInteger(data.last.frame) && data.last.frame > 0 ? data.last.frame : 1;
      last = { id: data.last.id, frame: f };
    }
    return { solved, last };
  } catch {
    return { solved: [], last: null };
  }
}

function saveProgress() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.progress));
  } catch {
    /* storage unavailable (private mode, quota): progress simply is not persisted */
  }
}

function loadGrouping() {
  try {
    return localStorage.getItem(GROUP_KEY) === 'structure' ? 'structure' : 'topic';
  } catch {
    return 'topic';
  }
}

function saveGrouping(grouping) {
  try {
    localStorage.setItem(GROUP_KEY, grouping);
  } catch {
    /* storage unavailable: the switch still works for this session */
  }
}

/* ------------------------------------------------------------------ */
/* Theme                                                               */
/* ------------------------------------------------------------------ */

function applyTheme(theme, persist) {
  const t = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', t);
  const label = t === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
  themeBtn.setAttribute('aria-label', label);
  themeBtn.setAttribute('title', label);
  themeBtn.setAttribute('aria-pressed', t === 'dark' ? 'true' : 'false');
  if (persist) {
    try {
      localStorage.setItem(THEME_KEY, t);
    } catch {
      /* ignore */
    }
  }
}

/* ------------------------------------------------------------------ */
/* Sidebar                                                             */
/* ------------------------------------------------------------------ */

const GROUPINGS = {
  topic: { field: 'topics', order: TOPICS, label: 'topic' },
  structure: { field: 'structures', order: STRUCTURES, label: 'structure' },
};

const searchText = (p) =>
  [p.title, p.shortTitle, String(p.lc), ...p.tags, ...p.topics, ...p.structures].join(' ').toLowerCase();

function buildSidebar() {
  const cfg = GROUPINGS[state.grouping] || GROUPINGS.topic;
  const frag = document.createDocumentFragment();
  let no = 0;
  for (const name of cfg.order) {
    const list = PROBLEMS.filter((p) => p[cfg.field].includes(name));
    if (!list.length) continue;
    no += 1;
    const group = h('section', 'side-group');
    group.dataset.group = name;
    const heading = h('h3', 'group-head');
    heading.append(h('span', 'group-no', pad2(no)), h('span', 'group-name', name));
    const ul = h('ul', 'prob-list');
    for (const p of list) {
      const li = h('li');
      const a = h('a', 'prob');
      a.href = `#/problem/${p.id}`;
      a.dataset.problem = p.id;
      a.dataset.search = searchText(p);

      const top = h('span', 'prob-top');
      top.append(h('span', 'prob-title', p.shortTitle));
      const check = h('span', 'prob-check');
      check.hidden = true;
      const tick = h('span', 'prob-tick', '✓');
      tick.setAttribute('aria-hidden', 'true');
      check.append(tick, h('span', 'sr-only', ' solved'));
      top.append(check);

      const meta = h('span', 'prob-meta');
      meta.append(h('span', 'prob-lc', `LC ${p.lc}`), h('span', `chip diff ${p.difficulty.toLowerCase()}`, p.difficulty));

      a.append(top, meta);
      a.addEventListener('click', () => closeDrawer(false));
      li.appendChild(a);
      ul.appendChild(li);
    }
    group.append(heading, ul);
    frag.appendChild(group);
  }
  const empty = h('p', 'side-empty', 'No problems match your search.');
  empty.hidden = true;
  frag.appendChild(empty);
  sideNav.replaceChildren(frag);
  sideNav.setAttribute('aria-label', state.grouping === 'structure' ? 'Problems grouped by structure' : 'Problems grouped by topic');
  applySidebarSearch();
}

function applySidebarSearch() {
  const q = state.search.trim().toLowerCase();
  let matches = 0;
  sideNav.querySelectorAll('.side-group').forEach((group) => {
    let visible = 0;
    group.querySelectorAll('li').forEach((li) => {
      const a = li.querySelector('a.prob');
      const hit = !q || (a && (a.dataset.search || '').includes(q));
      li.hidden = !hit;
      if (hit) {
        visible += 1;
        matches += 1;
      }
    });
    group.hidden = visible === 0;
  });
  const empty = sideNav.querySelector('.side-empty');
  if (empty) empty.hidden = !(q && matches === 0);
}

function syncGroupSwitch() {
  if (!groupSwitch) return;
  groupSwitch.querySelectorAll('.seg-btn').forEach((b) => {
    b.setAttribute('aria-pressed', b.dataset.grouping === state.grouping ? 'true' : 'false');
  });
}

function setGrouping(grouping) {
  const next = grouping === 'structure' ? 'structure' : 'topic';
  state.grouping = next;
  saveGrouping(next);
  syncGroupSwitch();
  buildSidebar();
  updateSidebar();
  liveEl.textContent =
    next === 'structure' ? 'Problem list grouped by structure.' : 'Problem list grouped by topic.';
}

function updateSidebar() {
  const solved = new Set(state.progress.solved);
  sideNav.querySelectorAll('a.prob').forEach((a) => {
    const id = a.dataset.problem;
    const isSolved = solved.has(id);
    a.classList.toggle('is-solved', isSolved);
    a.querySelector('.prob-check').hidden = !isSolved;
    if (state.view === 'problem' && state.problemId === id) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  const total = PROBLEMS.length;
  const n = solved.size;
  progressText.textContent = `${n} of ${total} solved`;
  progressBar.setAttribute('aria-valuemax', String(total)); // follows the catalogue, never hard-coded
  progressBar.setAttribute('aria-valuenow', String(n));
  progressBar.setAttribute('aria-valuetext', `${n} of ${total} solved`);
  progressFill.style.width = `${total ? (n / total) * 100 : 0}%`;
}

/* ------------------------------------------------------------------ */
/* Drawer (below 1024px)                                               */
/* ------------------------------------------------------------------ */

function syncSidebarInert() {
  const hidden = !desktopQuery.matches && !state.drawerOpen;
  if (hidden) {
    sidebar.setAttribute('inert', '');
    sidebar.setAttribute('aria-hidden', 'true');
  } else {
    sidebar.removeAttribute('inert');
    sidebar.removeAttribute('aria-hidden');
  }
}

function openDrawer() {
  if (desktopQuery.matches || state.drawerOpen) return;
  state.drawerOpen = true;
  document.body.classList.add('drawer-open');
  menuBtn.setAttribute('aria-expanded', 'true');
  menuBtn.setAttribute('aria-label', 'Close problem list');
  syncSidebarInert();
  const target = sideNav.querySelector('a[aria-current="page"]') || sideNav.querySelector('a.prob');
  if (target) target.focus({ preventScroll: true });
}

function closeDrawer(restoreFocus) {
  if (!state.drawerOpen) return;
  state.drawerOpen = false;
  document.body.classList.remove('drawer-open');
  menuBtn.setAttribute('aria-expanded', 'false');
  menuBtn.setAttribute('aria-label', 'Open problem list');
  if (restoreFocus) menuBtn.focus({ preventScroll: true });
  syncSidebarInert();
}

function trapDrawerFocus(e) {
  const focusables = [menuBtn, ...sidebar.querySelectorAll('a[href], button:not([disabled]), input:not([disabled])')].filter(
    (el) => !el.closest('[hidden]')
  );
  if (!focusables.length) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

/* ------------------------------------------------------------------ */
/* Routing                                                             */
/* ------------------------------------------------------------------ */

function parseRoute(hash) {
  const raw = String(hash || '').replace(/^#\/?/, '');
  if (raw === '') return { name: 'home' };
  const parts = raw.split('/').filter((s) => s.length > 0).map(decodeURIComponent);
  if (parts[0] === 'problem' && parts.length >= 2) {
    const id = parts[1];
    if (!getProblem(id)) return { name: 'notfound', id };
    let frame = null;
    if (parts.length >= 3 && /^\d+$/.test(parts[2])) {
      const n = parseInt(parts[2], 10);
      if (n > 0) frame = n;
    }
    return { name: 'problem', id, frame };
  }
  return { name: 'notfound', id: parts.join('/') };
}

function onRouteChange() {
  let route;
  try {
    route = parseRoute(location.hash);
  } catch {
    route = { name: 'notfound', id: '' };
  }

  if (route.name === 'home') {
    const last = state.progress.last;
    if (last && getProblem(last.id)) {
      openProblem(getProblem(last.id), last.frame, { autoplay: false });
    } else {
      openProblem(PROBLEMS[0], 1, { autoplay: !reducedMotionQuery.matches });
    }
    return;
  }

  if (route.name === 'problem') {
    const p = getProblem(route.id);
    if (state.view === 'problem' && state.problemId === p.id && state.player) {
      if (route.frame !== null) {
        if (route.frame !== state.frame) state.player.goTo(route.frame);
      } else {
        history.replaceState(null, '', `#/problem/${p.id}/${state.frame}`);
      }
      return;
    }
    openProblem(p, route.frame ?? 1, { autoplay: route.frame === null && !reducedMotionQuery.matches });
    return;
  }

  showNotFound(route.id);
}

/* ------------------------------------------------------------------ */
/* Problem page                                                        */
/* ------------------------------------------------------------------ */

function makeButton(className, action, label, iconPaths) {
  const b = h('button', className);
  b.type = 'button';
  b.dataset.act = action;
  if (iconPaths) b.appendChild(icon(iconPaths));
  b.appendChild(h('span', 'btn-txt', label));
  return b;
}

function buildPlayerSection(problem, total) {
  const section = h('section', 'player');
  section.setAttribute('aria-label', 'Trace player');

  const grid = h('div', 'player-grid');

  /* --- stage card --- */
  const stageCard = h('section', 'card stage-card');
  const toolbar = h('div', 'stage-toolbar');
  const traceLabel = h('div', 'trace-label');
  traceLabel.append(h('span', 'trace-kicker', 'Trace'), h('span', 'trace-input', problem.sample.inputText));

  const controls = h('div', 'trace-controls');
  const playBtn = h('button', 'btn icon-text play-btn');
  playBtn.type = 'button';
  playBtn.dataset.act = 'play';
  playBtn.setAttribute('aria-label', 'Play trace');
  playBtn.append(h('span', 'ico-playpause', ''), h('span', 'btn-txt', 'Play'));

  const speedGroup = h('div', 'segmented');
  speedGroup.setAttribute('role', 'group');
  speedGroup.setAttribute('aria-label', 'Playback speed');
  const speedBtns = SPEEDS.map((s) => {
    const b = h('button', 'seg-btn', `${s}×`);
    b.type = 'button';
    b.dataset.speed = String(s);
    b.setAttribute('aria-pressed', s === 1 ? 'true' : 'false');
    b.setAttribute('aria-label', `${s} times speed`);
    speedGroup.appendChild(b);
    return b;
  });

  const restartBtn = makeButton('btn icon-text restart-btn', 'restart', 'Restart', ICONS.restart);
  controls.append(playBtn, speedGroup, restartBtn);
  toolbar.append(traceLabel, controls);

  const stageEl = h('div', 'stage');
  stageEl.setAttribute('aria-hidden', 'true'); // the narration and state strip carry the same facts
  stageCard.append(toolbar, stageEl);

  /* --- code card --- */
  const codeCardEl = h('section', 'card code-card');
  codeCardEl.setAttribute('aria-label', 'Python walkthrough');
  const signature = problem.code[0].replace(/^def\s+/, '').replace(/:$/, '');
  const codeCard = createCodeCard(codeCardEl, { code: problem.code, signature });

  grid.append(stageCard, codeCardEl);

  /* --- narration bar --- */
  const narr = h('section', 'narration');
  narr.setAttribute('aria-label', 'Narration and step controls');
  const narrHead = h('div', 'narr-head');
  const stepEl = h('span', 'step-counter', `Step 1 of ${total}`);
  const navBtns = h('div', 'narr-nav');
  const prevBtn = makeButton('btn nav-btn', 'prev', 'Prev', ICONS.prev);
  const nextBtn = makeButton('btn nav-btn primary', 'next', 'Next', ICONS.next);
  navBtns.append(prevBtn, nextBtn);
  narrHead.append(stepEl, navBtns);

  const noteEl = h('p', 'narr-text');
  // The polite live region (#live) announces this same sentence in full on every
  // step, so the visible copy is hidden from assistive tech to avoid reading it twice.
  noteEl.setAttribute('aria-hidden', 'true');

  const scrubber = h('input', 'scrubber');
  scrubber.type = 'range';
  scrubber.min = '1';
  scrubber.max = String(total);
  scrubber.step = '1';
  scrubber.value = '1';
  scrubber.dataset.act = 'scrubber';
  scrubber.setAttribute('aria-label', 'Trace step');
  narr.append(narrHead, noteEl, scrubber);

  section.append(grid, narr);

  return {
    section,
    stageEl,
    codeCardEl,
    codeCard,
    playBtn,
    playTxt: playBtn.querySelector('.btn-txt'),
    speedBtns,
    restartBtn,
    prevBtn,
    nextBtn,
    stepEl,
    noteEl,
    scrubber,
  };
}

function buildProblemView(problem, total) {
  const parts = buildPlayerSection(problem, total);
  const article = h('article', 'problem');
  article.dataset.view = 'problem';

  /* header */
  const head = h('header', 'problem-head');
  const eyebrow = h('p', 'eyebrow', `LC ${problem.lc}`);
  const titleRow = h('div', 'title-row');
  const h1 = h('h1', 'problem-title', problem.title);
  h1.tabIndex = -1;
  titleRow.append(h1, h('span', `chip diff ${problem.difficulty.toLowerCase()}`, problem.difficulty));
  const metaChips = h('ul', 'meta-chips');
  metaChips.setAttribute('aria-label', 'Topics and structures');
  problem.topics.forEach((t) => {
    const li = h('li', 'chip meta-chip topic');
    li.append(h('span', 'meta-k', 'Topic'), ' ', h('span', 'meta-v', t));
    metaChips.appendChild(li);
  });
  problem.structures.forEach((s) => {
    const li = h('li', 'chip meta-chip structure');
    li.append(h('span', 'meta-k', 'Structure'), ' ', h('span', 'meta-v', s));
    metaChips.appendChild(li);
  });
  const chips = h('ul', 'chip-row');
  chips.setAttribute('aria-label', 'Complexity');
  chips.append(h('li', 'chip', `${problem.complexity.time} time`), h('li', 'chip', `${problem.complexity.space} space`));
  const statement = h('p', 'statement', problem.statement);
  const sample = h('div', 'sample');
  sample.append(
    h('span', 'sample-label', 'Sample'),
    h('code', 'sample-in', problem.sample.inputText),
    h('span', 'sample-arrow', '→'),
    h('code', 'sample-out', problem.sample.answerText)
  );
  head.append(eyebrow, titleRow, metaChips, chips, statement, sample);

  /* key idea */
  const idea = h('section', 'section idea');
  const ideaId = 'idea-title';
  const ideaTitle = h('h2', 'section-title', 'The key idea');
  ideaTitle.id = ideaId;
  idea.setAttribute('aria-labelledby', ideaId);
  idea.append(ideaTitle, h('p', 'idea-text', problem.insight));

  /* approach ladder */
  const ladderSec = h('section', 'section ladder-sec');
  const ladderTitle = h('h2', 'section-title', 'Approach ladder');
  ladderTitle.id = 'ladder-title';
  ladderSec.setAttribute('aria-labelledby', 'ladder-title');
  const ladder = h('ol', 'ladder');
  problem.ladder.forEach((rung, i) => {
    const isLast = i === problem.ladder.length - 1;
    const li = h('li', 'rung' + (isLast ? ' rung-final' : ''));
    const rhead = h('div', 'rung-head');
    rhead.append(h('span', 'rung-step', String(i + 1)), h('h3', 'rung-label', rung.label), h('span', 'rung-cx', rung.complexity));
    if (isLast) rhead.append(h('span', 'rung-flag', 'traced above'));
    li.append(rhead, h('p', 'rung-note', rung.note));
    ladder.appendChild(li);
  });
  ladderSec.append(ladderTitle, ladder);

  /* follow-ups */
  const follow = h('section', 'section followups-sec');
  const followTitle = h('h2', 'section-title', 'Follow-ups');
  followTitle.id = 'follow-title';
  follow.setAttribute('aria-labelledby', 'follow-title');
  const qaList = h('div', 'qa-list');
  problem.followUps.forEach((f) => {
    const d = h('details', 'qa');
    d.append(h('summary', 'qa-q', f.q), h('p', 'qa-a', f.a));
    qaList.appendChild(d);
  });
  follow.append(followTitle, qaList);

  /* footer */
  const foot = h('footer', 'problem-foot');
  const tagRow = h('div', 'tag-row');
  tagRow.setAttribute('aria-label', 'Tags');
  problem.tags.forEach((t) => tagRow.append(h('span', 'tag', `#${t}`)));

  const actions = h('div', 'foot-actions');
  const solvedBtn = h('button', 'btn solved-btn');
  solvedBtn.type = 'button';
  solvedBtn.dataset.act = 'solved';
  solvedBtn.setAttribute('aria-pressed', 'false');
  solvedBtn.append(icon(ICONS.check), h('span', 'btn-txt', 'Mark solved'));

  const nextIdx = (PROBLEMS.findIndex((p) => p.id === problem.id) + 1) % PROBLEMS.length;
  const nextP = PROBLEMS[nextIdx];
  const nextLink = h('a', 'btn primary next-link');
  nextLink.href = `#/problem/${nextP.id}`;
  nextLink.dataset.act = 'next-problem';
  nextLink.setAttribute('aria-label', `Next problem: ${nextP.title}`);
  nextLink.append(h('span', 'btn-txt', 'Next problem'), h('span', 'arrow', '→'));
  actions.append(solvedBtn, nextLink);
  foot.append(tagRow, actions);

  article.append(head, parts.section, idea, ladderSec, follow, foot);

  viewEl.replaceChildren(article);
  const stage = createStage(parts.stageEl);
  return { article, h1, parts, stage };
}

function openProblem(problem, frame, { autoplay = false } = {}) {
  if (state.player) state.player.stop();
  const frames = problem.buildTrace(problem.sample);
  const total = frames.length;
  const startFrame = Math.max(1, Math.min(total, Math.round(Number(frame)) || 1));

  state.view = 'problem';
  state.problemId = problem.id;
  state.problem = problem;
  state.frames = frames;
  state.total = total;
  state.frame = 0;

  const { h1, parts, stage } = buildProblemView(problem, total);
  state.stage = stage;
  state.codeCard = parts.codeCard;
  state.ui = {
    step: parts.stepEl,
    note: parts.noteEl,
    scrubber: parts.scrubber,
    prev: parts.prevBtn,
    next: parts.nextBtn,
    playBtn: parts.playBtn,
    playTxt: parts.playTxt,
    speedBtns: parts.speedBtns,
    live: liveEl,
    solvedBtn: viewEl.querySelector('[data-act="solved"]'),
  };

  // button wiring (handlers read state.player lazily: it is created just below)
  parts.playBtn.addEventListener('click', () => state.player && state.player.toggle());
  parts.restartBtn.addEventListener('click', () => state.player && state.player.goTo(1));
  parts.prevBtn.addEventListener('click', () => state.player && state.player.prev());
  parts.nextBtn.addEventListener('click', () => state.player && state.player.next());
  parts.speedBtns.forEach((b) => b.addEventListener('click', () => state.player && state.player.setSpeed(Number(b.dataset.speed))));
  parts.scrubber.addEventListener('input', () => state.player && state.player.goTo(Number(parts.scrubber.value)));
  state.ui.solvedBtn.addEventListener('click', toggleSolved);

  state.player = createTracePlayer({
    total,
    onFrame: (n) => applyFrame(n),
    onChange: syncControls,
  });

  document.title = `${problem.title} — Algo Tracer`;
  updateSidebar();
  syncSolvedButton();
  window.scrollTo(0, 0);
  h1.focus({ preventScroll: true });

  // load() renders the first frame synchronously and then reports playing state
  state.player.load(startFrame, { autoplay });
}

function applyFrame(n) {
  if (!state.frames) return;
  const frame = state.frames[n - 1];
  state.frame = n;

  state.stage.render(frame);
  state.codeCard.update(frame, { animate: !document.hidden });
  state.ui.step.textContent = `Step ${n} of ${state.total}`;
  state.ui.note.textContent = frame.note;
  state.ui.scrubber.value = String(n);
  const fill = state.total > 1 ? ((n - 1) / (state.total - 1)) * 100 : 100;
  state.ui.scrubber.style.setProperty('--fill', fill + '%');
  state.ui.scrubber.setAttribute('aria-valuetext', `Step ${n} of ${state.total}`);
  state.ui.prev.disabled = n <= 1;
  state.ui.next.disabled = n >= state.total;
  // The whole note, never a summary: screen-reader users get the same values and
  // indices as sighted users (e.g. "Step 12 of 32: r = 3 reads 'a', ...").
  state.ui.live.textContent = `Step ${n} of ${state.total}: ${frame.note}`;

  const url = `#/problem/${state.problemId}/${n}`;
  if (location.hash !== url) history.replaceState(null, '', url);

  const last = state.progress.last;
  if (!last || last.id !== state.problemId || last.frame !== n) {
    state.progress.last = { id: state.problemId, frame: n };
    saveProgress();
  }
}

function syncControls({ playing, speed }) {
  const ui = state.ui;
  if (!ui) return;
  ui.playBtn.classList.toggle('is-playing', playing);
  ui.playBtn.setAttribute('aria-label', playing ? 'Pause trace' : 'Play trace');
  ui.playTxt.textContent = playing ? 'Pause' : 'Play';
  ui.speedBtns.forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.speed) === speed ? 'true' : 'false'));
}

function syncSolvedButton() {
  const ui = state.ui;
  if (!ui || !ui.solvedBtn) return;
  const on = state.progress.solved.includes(state.problemId);
  ui.solvedBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
  ui.solvedBtn.classList.toggle('is-solved', on);
}

function toggleSolved() {
  const id = state.problemId;
  if (!id) return;
  const set = new Set(state.progress.solved);
  const now = !set.has(id);
  if (now) set.add(id);
  else set.delete(id);
  state.progress.solved = [...set];
  saveProgress();
  updateSidebar();
  syncSolvedButton();
  liveEl.textContent = now ? `Marked ${state.problem.shortTitle} as solved.` : `Removed ${state.problem.shortTitle} from solved.`;
}

/* ------------------------------------------------------------------ */
/* Not found                                                           */
/* ------------------------------------------------------------------ */

function showNotFound(rawId) {
  if (state.player) state.player.stop();
  const id = typeof rawId === 'string' ? rawId.trim() : '';
  const shown = id.length > 48 ? id.slice(0, 48) + '…' : id;

  state.view = 'notfound';
  state.problemId = null;
  state.problem = null;
  state.frames = null;
  state.total = 0;
  state.frame = 0;
  state.player = null;
  state.stage = null;
  state.codeCard = null;
  state.ui = null;

  const wrap = h('section', 'notfound');
  wrap.dataset.view = 'notfound';
  const h1 = h('h1', 'notfound-title', "That trace isn't on the shelf.");
  h1.tabIndex = -1;
  wrap.append(h('p', 'eyebrow', '404 · Route not found'), h1);
  wrap.append(
    h(
      'p',
      'notfound-text',
      shown
        ? `No problem matches “${shown}”. The link may be mistyped, or the trace was renamed.`
        : 'That address does not match any problem. Pick one from the list to start tracing.'
    )
  );
  const actions = h('div', 'notfound-actions');
  const first = h('a', 'btn primary', 'Open Two Sum');
  first.href = '#/problem/two-sum';
  const home = h('a', 'btn', 'Go to my last problem');
  home.href = '#/';
  actions.append(first, home);
  wrap.appendChild(actions);

  viewEl.replaceChildren(wrap);
  document.title = 'Not found — Algo Tracer';
  updateSidebar();
  window.scrollTo(0, 0);
  h1.focus({ preventScroll: true });
}

/* ------------------------------------------------------------------ */
/* Keyboard shortcuts                                                  */
/* ------------------------------------------------------------------ */

function shortcutBlocked(target) {
  if (!(target instanceof Element)) return false;
  if (target.isContentEditable) return true;
  // `.code-body` is the focusable code listing: arrows there scroll the listing natively.
  return Boolean(target.closest('input, textarea, select, button, a, summary, .code-body, [contenteditable]'));
}

function onKeyDown(e) {
  if (e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;

  if (e.key === 'Escape') {
    if (state.drawerOpen) {
      e.preventDefault();
      closeDrawer(true);
    }
    return;
  }
  if (state.drawerOpen) {
    if (e.key === 'Tab') trapDrawerFocus(e);
    return;
  }
  if (state.view !== 'problem' || !state.player) return;
  if (shortcutBlocked(e.target)) return;

  switch (e.key) {
    case 'ArrowLeft':
      e.preventDefault();
      state.player.prev();
      break;
    case 'ArrowRight':
      e.preventDefault();
      state.player.next();
      break;
    case 'Home':
      e.preventDefault();
      state.player.goTo(1);
      break;
    case 'End':
      e.preventDefault();
      state.player.goTo(state.total);
      break;
    case ' ':
    case 'Spacebar':
      e.preventDefault();
      state.player.toggle();
      break;
    default:
      if (e.code === 'Space') {
        e.preventDefault();
        state.player.toggle();
      }
  }
}

/* ------------------------------------------------------------------ */
/* Shell wiring + init                                                 */
/* ------------------------------------------------------------------ */

function wireShell() {
  menuBtn.addEventListener('click', () => {
    if (state.drawerOpen) closeDrawer(true);
    else openDrawer();
  });
  backdrop.addEventListener('click', () => closeDrawer(true));
  resetBtn.addEventListener('click', () => {
    const ok = window.confirm('Reset your solved problems and last position? This cannot be undone.');
    if (!ok) return;
    state.progress = { solved: [], last: null };
    saveProgress();
    updateSidebar();
    syncSolvedButton();
    liveEl.textContent = `Progress reset. 0 of ${PROBLEMS.length} solved.`;
  });
  themeBtn.addEventListener('click', () => {
    const now = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    applyTheme(now === 'dark' ? 'light' : 'dark', true);
  });
  skipLink.addEventListener('click', (e) => {
    e.preventDefault(); // keep the hash for routing
    mainEl.focus({ preventScroll: false });
  });
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      state.search = searchInput.value;
      applySidebarSearch();
    });
  }
  if (groupSwitch) {
    groupSwitch.querySelectorAll('.seg-btn').forEach((b) => {
      b.addEventListener('click', () => setGrouping(b.dataset.grouping));
    });
  }

  window.addEventListener('hashchange', onRouteChange);
  window.addEventListener('popstate', onRouteChange);
  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.player) state.player.pause();
  });
  const onDesktopChange = () => {
    if (desktopQuery.matches) closeDrawer(false);
    syncSidebarInert();
  };
  if (desktopQuery.addEventListener) desktopQuery.addEventListener('change', onDesktopChange);
  else if (desktopQuery.addListener) desktopQuery.addListener(onDesktopChange);
  const onMotionChange = () => {
    if (reducedMotionQuery.matches && state.player) state.player.pause();
  };
  if (reducedMotionQuery.addEventListener) reducedMotionQuery.addEventListener('change', onMotionChange);
  else if (reducedMotionQuery.addListener) reducedMotionQuery.addListener(onMotionChange);
}

function exposeTestApi() {
  // Small, documented hook used by tests/smoke.py and handy in the console.
  window.__tracer = {
    ids: () => PROBLEMS.map((p) => p.id),
    state: () => ({
      view: state.view,
      problemId: state.problemId,
      frame: state.frame,
      total: state.total,
      line: state.frames ? state.frames[state.frame - 1].line : null,
      note: state.frames ? state.frames[state.frame - 1].note : null,
      playing: state.player ? state.player.playing : false,
      speed: state.player ? state.player.speed : null,
      solved: state.progress.solved.slice(),
      last: state.progress.last ? { ...state.progress.last } : null,
      drawerOpen: state.drawerOpen,
      grouping: state.grouping,
      search: state.search,
    }),
    pause: () => state.player && state.player.pause(),
    play: () => state.player && state.player.play(),
    goTo: (n) => state.player && state.player.goTo(n),
    setSpeed: (s) => state.player && state.player.setSpeed(s),
  };
}

function init() {
  applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light', false);
  state.progress = loadProgress();
  state.grouping = loadGrouping();
  syncGroupSwitch();
  buildSidebar();
  updateSidebar();
  wireShell();
  syncSidebarInert();
  exposeTestApi();
  onRouteChange();
  document.documentElement.dataset.appReady = '1';
}

init();

// Algo Tracer — playback state machine and the Python code card.
//
// createTracePlayer owns frame/playing/speed and the timer; it never touches
// the DOM. createCodeCard owns the code panel and the variables strip.

export const SPEEDS = [0.5, 1, 2];
export const BASE_INTERVAL = 1400; // ms per frame at 1x

/* ------------------------------------------------------------------ */
/* Player                                                              */
/* ------------------------------------------------------------------ */

export function createTracePlayer({ total, onFrame, onChange }) {
  let frame = 1;
  let speed = 1;
  let playing = false;
  let timer = null;

  const clamp = (n) => Math.max(1, Math.min(total, Math.round(Number(n)) || 1));

  function emit() {
    onChange({ frame, total, playing, speed });
  }
  function clearTimer() {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }
  function schedule() {
    clearTimer();
    timer = setTimeout(tick, BASE_INTERVAL / speed);
  }
  function tick() {
    timer = null;
    if (!playing) return;
    if (frame >= total) {
      playing = false;
      emit();
      return;
    }
    frame += 1;
    onFrame(frame, 'timer');
    if (frame >= total) {
      playing = false; // stop on the last frame
      emit();
      return;
    }
    schedule();
  }

  const api = {
    load(n, { autoplay = false } = {}) {
      clearTimer();
      playing = false;
      frame = clamp(n);
      onFrame(frame, 'load');
      if (autoplay && frame < total) {
        playing = true;
        schedule();
      }
      emit();
    },
    // Manual navigation (default) always pauses playback.
    goTo(n, { pause = true } = {}) {
      if (pause) playing = false;
      clearTimer();
      frame = clamp(n);
      onFrame(frame, 'user');
      if (playing) {
        if (frame >= total) playing = false;
        else schedule();
      }
      emit();
    },
    next() {
      api.goTo(frame + 1);
    },
    prev() {
      api.goTo(frame - 1);
    },
    play() {
      if (playing) return;
      if (frame >= total) {
        frame = 1;
        onFrame(1, 'user');
      }
      playing = true;
      schedule();
      emit();
    },
    pause() {
      if (!playing && timer === null) return;
      clearTimer();
      playing = false;
      emit();
    },
    toggle() {
      if (playing) api.pause();
      else api.play();
    },
    setSpeed(s) {
      if (!SPEEDS.includes(s) || s === speed) return;
      speed = s;
      if (playing) schedule();
      emit();
    },
    stop() {
      clearTimer();
      playing = false;
    },
    get frame() {
      return frame;
    },
    get playing() {
      return playing;
    },
    get speed() {
      return speed;
    },
  };
  return api;
}

/* ------------------------------------------------------------------ */
/* Code card                                                           */
/* ------------------------------------------------------------------ */

function h(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function pulse(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

function prefersReducedMotion() {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function createCodeCard(root, { code, signature }) {
  root.replaceChildren();

  const head = h('div', 'code-head');
  const lang = h('span', 'lang-chip', 'Python');
  const sig = h('code', 'code-sig', signature);
  head.append(lang, sig);

  const body = h('div', 'code-body');
  body.tabIndex = 0; // lets keyboard users scroll a long listing
  body.setAttribute('role', 'group');
  body.setAttribute('aria-label', 'Python solution, current line highlighted');
  const list = h('ol', 'code-lines');
  const lineEls = code.map((text, i) => {
    const li = h('li', 'code-line');
    li.dataset.line = String(i + 1);
    li.append(h('span', 'ln', String(i + 1)), h('span', 'src', text));
    list.appendChild(li);
    return li;
  });
  body.appendChild(list);

  const strip = h('div', 'state-strip');
  strip.setAttribute('role', 'group');
  strip.setAttribute('aria-label', 'Current variables');
  const stripLabel = h('span', 'state-label', 'State');
  const stripChips = h('div', 'state-chips');
  strip.append(stripLabel, stripChips);

  root.append(head, body, strip);

  let activeLine = null;
  const chips = new Map(); // name -> { el, valEl, value }

  function highlight(line, animate) {
    const li = lineEls[line - 1];
    if (!li) return;
    if (activeLine !== line) {
      if (activeLine !== null) lineEls[activeLine - 1].classList.remove('active');
      li.classList.add('active');
      activeLine = line;
    }
    // Keep the active line comfortably inside the scroll box.
    const view = body.clientHeight;
    if (view <= 0) return;
    const top = li.offsetTop;
    const bottom = top + li.offsetHeight;
    const viewTop = body.scrollTop;
    const viewBottom = viewTop + view;
    const margin = li.offsetHeight * 1.5;
    if (top < viewTop + margin || bottom > viewBottom - margin) {
      const target = Math.max(0, Math.min(body.scrollHeight - view, top - view / 2 + li.offsetHeight / 2));
      if (animate && !prefersReducedMotion()) body.scrollTo({ top: target, behavior: 'smooth' });
      else body.scrollTop = target;
    }
  }

  function updateVars(items) {
    strip.hidden = !items.length;
    const alive = new Set();
    for (const it of items) {
      alive.add(it.name);
      let chip = chips.get(it.name);
      if (!chip) {
        const el = h('span', 'var-chip');
        const valEl = h('span', 'vv', it.value);
        el.append(h('span', 'vk', it.name), h('span', 'veq', '='), valEl);
        chip = { el, valEl, value: it.value };
        chips.set(it.name, chip);
        stripChips.appendChild(el);
      } else {
        if (chip.value !== it.value) {
          chip.value = it.value;
          chip.valEl.textContent = it.value;
          pulse(chip.el, 'changed');
        }
        stripChips.appendChild(chip.el);
      }
    }
    for (const [name, chip] of chips) {
      if (!alive.has(name)) {
        chip.el.remove();
        chips.delete(name);
      }
    }
  }

  return {
    update(frame, { animate = true } = {}) {
      highlight(frame.line, animate);
      const varsView = frame.views.find((v) => v.kind === 'vars');
      updateVars(varsView ? varsView.items : []);
    },
  };
}

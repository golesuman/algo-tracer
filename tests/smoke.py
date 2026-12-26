#!/usr/bin/env python3
"""Algo Tracer — end-to-end smoke checks.

  python3 tests/smoke.py            # checks only
  python3 tests/smoke.py --shots    # checks + screenshots into .qa/shots/

Serves this folder with python3 -m http.server, launches the headless Chrome
binary (override with CHROME_BIN) and drives it over the DevTools protocol
using the `websockets` package. Every check prints PASS or FAIL; the exit code
is 0 only when everything passed. Chrome, the server and the temporary profile
are always cleaned up.
"""

from __future__ import annotations

import base64
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

try:
    from websockets.sync.client import connect as ws_connect
except Exception as exc:  # pragma: no cover - import guard
    print(f"FATAL: the python `websockets` package is required ({exc})")
    sys.exit(2)

ROOT = Path(__file__).resolve().parent.parent
SHOTS_DIR = ROOT / ".qa" / "shots"
DEFAULT_CHROME = "/home/suman/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell"

PROBLEM_IDS = [
    "two-sum",
    "longest-substring",
    "valid-parentheses",
    "maximum-subarray",
    "linked-list-cycle",
    "best-time-to-buy-sell-stock",
    "search-in-rotated-array",
    "house-robber",
    "product-except-self",
    "merge-intervals",
    "valid-anagram",
    "reverse-linked-list",
    "daily-temperatures",
    "container-with-most-water",
    "3sum",
    "kth-largest-element",
    "number-of-islands",
    "coin-change",
    "maximum-depth",
    "contains-duplicate",
    "group-anagrams",
    "top-k-frequent-elements",
    "valid-sudoku",
    "encode-and-decode-strings",
    "longest-consecutive-sequence",
    "valid-palindrome",
    "two-sum-ii",
    "trapping-rain-water",
    "longest-repeating-character-replacement",
    "permutation-in-string",
    "minimum-window-substring",
    "sliding-window-maximum",
]

# Desktop showcase frames for the screenshots (verified against the builders).
DESKTOP_SHOTS = [
    ("01-desktop-two-sum.png", "two-sum", 8),
    ("02-desktop-sliding-window.png", "longest-substring", 16),
    ("03-desktop-stack.png", "valid-parentheses", 8),
    ("04-desktop-kadane.png", "maximum-subarray", 13),
    ("05-desktop-linkedlist.png", "linked-list-cycle", 14),
    ("problem-best-time-to-buy-sell-stock.png", "best-time-to-buy-sell-stock", 12),
    ("problem-search-in-rotated-array.png", "search-in-rotated-array", 6),
    ("problem-house-robber.png", "house-robber", 16),
    ("problem-product-except-self.png", "product-except-self", 15),
    ("problem-merge-intervals.png", "merge-intervals", 5),
    # the new primitives: grid, heap, tree, and a longer 1-D DP table
    ("15-islands.png", "number-of-islands", 11),
    ("16-heap.png", "kth-largest-element", 11),
    ("17-max-depth.png", "maximum-depth", 10),
    ("18-coin-change.png", "coin-change", 41),
    ("19-trapping-rain.png", "trapping-rain-water", 32),
    ("20-min-window.png", "minimum-window-substring", 38),
    ("21-sudoku.png", "valid-sudoku", 8),
    ("22-sliding-window-max.png", "sliding-window-maximum", 15),
]
BY_STRUCTURE_SHOT = "14-by-structure.png"
DARK_SHOT = ("06-desktop-dark.png", "longest-substring", 12)
MOBILE_SHOT = ("07-mobile.png", "two-sum", 8)
LADDER_SHOT = "08-ladder-followups.png"

KEYMAP = {
    "ArrowLeft": ("ArrowLeft", 37),
    "ArrowRight": ("ArrowRight", 39),
    "Home": ("Home", 36),
    "End": ("End", 35),
    " ": ("Space", 32),
    "Escape": ("Escape", 27),
    "Tab": ("Tab", 9),
}


# --------------------------------------------------------------------------
# Small helpers
# --------------------------------------------------------------------------


def free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def http_ok(url: str, timeout: float = 1.0) -> bool:
    try:
        with urllib.request.urlopen(url, timeout=timeout) as r:
            return 200 <= r.status < 400
    except Exception:
        return False


def http_json(url: str, timeout: float = 2.0):
    with urllib.request.urlopen(url, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


def wait_http(url: str, timeout: float = 15.0) -> None:
    deadline = time.time() + timeout
    while time.time() < deadline:
        if http_ok(url, 0.5):
            return
        time.sleep(0.1)
    raise TimeoutError(f"server did not answer at {url}")


class CDPError(RuntimeError):
    pass


class JSError(RuntimeError):
    pass


class CDP:
    """Tiny synchronous DevTools client: one websocket, id-tagged commands."""

    def __init__(self, ws):
        self.ws = ws
        self._next = 0
        self._pending = {}
        self._events = []
        self.console_errors = []
        self.exceptions = []
        self.log_errors = []
        self.requests = []

    # -- incoming ---------------------------------------------------------
    def _record(self, msg):
        method = msg.get("method")
        if not method:
            return
        params = msg.get("params") or {}
        if method == "Runtime.consoleAPICalled":
            if params.get("type") in ("error", "assert"):
                parts = []
                for a in params.get("args") or []:
                    parts.append(str(a.get("value", a.get("description", a.get("type", "")))))
                self.console_errors.append(" ".join(parts))
        elif method == "Runtime.exceptionThrown":
            det = params.get("exceptionDetails") or {}
            exc = det.get("exception") or {}
            self.exceptions.append(str(exc.get("description") or det.get("text") or "exception"))
        elif method == "Log.entryAdded":
            entry = params.get("entry") or {}
            if entry.get("level") == "error":
                self.log_errors.append((str(entry.get("text")) + " " + str(entry.get("url") or "")).strip())
        elif method == "Network.requestWillBeSent":
            self.requests.append(str((params.get("request") or {}).get("url", "")))
        else:
            self._events.append(msg)

    def _handle(self, raw):
        msg = json.loads(raw)
        if "id" in msg:
            self._pending[msg["id"]] = msg
        else:
            self._record(msg)

    # -- outgoing ---------------------------------------------------------
    def post(self, method, params=None):
        self._next += 1
        mid = self._next
        self.ws.send(json.dumps({"id": mid, "method": method, "params": params or {}}))
        return mid

    def send(self, method, params=None, timeout=30):
        mid = self.post(method, params)
        deadline = time.time() + timeout
        while mid not in self._pending:
            remaining = deadline - time.time()
            if remaining <= 0:
                raise TimeoutError(f"CDP {method} timed out after {timeout}s")
            try:
                raw = self.ws.recv(timeout=remaining)
            except TimeoutError:
                continue
            self._handle(raw)
        msg = self._pending.pop(mid)
        if "error" in msg:
            err = msg["error"]
            raise CDPError(f"{method}: {err.get('message', err)}")
        return msg.get("result") or {}

    def wait_event(self, method, timeout=15.0, predicate=None):
        def find():
            for i, ev in enumerate(self._events):
                if ev.get("method") == method and (predicate is None or predicate(ev.get("params") or {})):
                    return self._events.pop(i)
            return None

        ev = find()
        deadline = time.time() + timeout
        while ev is None:
            remaining = deadline - time.time()
            if remaining <= 0:
                raise TimeoutError(f"timed out waiting for event {method}")
            try:
                raw = self.ws.recv(timeout=remaining)
            except TimeoutError:
                continue
            self._handle(raw)
            ev = find()
        return ev

    def pump(self, seconds=0.1):
        """Read whatever is queued for `seconds` so late events are recorded."""
        end = time.time() + seconds
        while True:
            remaining = end - time.time()
            if remaining <= 0:
                return
            try:
                raw = self.ws.recv(timeout=remaining)
            except TimeoutError:
                return
            self._handle(raw)

    def js(self, expression, timeout=30):
        res = self.send(
            "Runtime.evaluate",
            {"expression": expression, "returnByValue": True, "awaitPromise": True, "userGesture": True},
            timeout=timeout,
        )
        if "exceptionDetails" in res:
            det = res["exceptionDetails"]
            exc = det.get("exception") or {}
            raise JSError(str(exc.get("description") or det.get("text") or "JS exception"))
        return (res.get("result") or {}).get("value")

    def wait_js(self, expression, timeout=10.0, desc=None):
        deadline = time.time() + timeout
        last = None
        while True:
            try:
                last = self.js(expression)
            except JSError:
                last = None
            if last:
                return last
            if time.time() >= deadline:
                raise TimeoutError(f"timed out waiting for {desc or expression} (last={last!r})")
            self.pump(0.04)

    # -- error bookkeeping -----------------------------------------------
    def error_count(self) -> int:
        return len(self.console_errors) + len(self.exceptions) + len(self.log_errors)

    def assert_no_errors(self, where: str) -> None:
        self.pump(0.05)
        if self.error_count():
            bits = []
            if self.console_errors:
                bits.append("console.error: " + " | ".join(self.console_errors[-3:]))
            if self.exceptions:
                bits.append("exception: " + " | ".join(self.exceptions[-3:]))
            if self.log_errors:
                bits.append("log: " + " | ".join(self.log_errors[-3:]))
            raise AssertionError(f"{where}: browser reported errors -> " + "; ".join(bits))


# --------------------------------------------------------------------------
# Navigation helpers
# --------------------------------------------------------------------------


def clear_load_events(cdp: CDP) -> None:
    cdp._events = [e for e in cdp._events if e.get("method") not in ("Page.loadEventFired", "Page.domContentEventFired")]


def page_navigate(cdp: CDP, url: str, timeout=20.0) -> None:
    clear_load_events(cdp)
    cdp.send("Page.navigate", {"url": url})
    cdp.wait_event("Page.loadEventFired", timeout=timeout)


def wait_ready(cdp: CDP, timeout=15.0) -> None:
    cdp.wait_js(
        "document.readyState === 'complete' && document.documentElement.dataset.appReady === '1' "
        "&& !!window.__tracer && !!document.querySelector('#view [data-view]')",
        timeout=timeout,
        desc="app ready",
    )


def navigate_fresh(cdp: CDP, url: str) -> None:
    """Real document load (about:blank first so hash-only URLs still reload)."""
    page_navigate(cdp, "about:blank", timeout=10.0)
    page_navigate(cdp, url)
    wait_ready(cdp)


def reload_page(cdp: CDP) -> None:
    clear_load_events(cdp)
    cdp.send("Page.reload", {"ignoreCache": False})
    cdp.wait_event("Page.loadEventFired", timeout=20.0)
    wait_ready(cdp)


def wait_problem(cdp: CDP, pid: str, frame=None, timeout=10.0) -> None:
    expr = (
        "(function(){ const s = __tracer.state(); return s.view === 'problem' && s.problemId === "
        + json.dumps(pid)
        + (" && s.frame === %d" % frame if frame is not None else "")
        + "; })()"
    )
    cdp.wait_js(expr, timeout=timeout, desc=f"{pid}" + (f" frame {frame}" if frame is not None else ""))


def goto_problem(cdp: CDP, pid: str, frame=None, timeout=10.0) -> None:
    frag = f"#/problem/{pid}" + (f"/{frame}" if frame is not None else "")
    cdp.js(f"location.hash = {json.dumps(frag)}; true")
    wait_problem(cdp, pid, frame, timeout=timeout)


def click(cdp: CDP, selector: str):
    expr = (
        "(function(){ const el = document.querySelector(%s); if (!el) throw new Error('missing ' + %s);"
        " if (el.disabled) throw new Error('disabled: ' + %s); el.click(); return true; })()"
        % (json.dumps(selector), json.dumps(selector), json.dumps(selector))
    )
    return cdp.js(expr)


def press(cdp: CDP, key: str) -> None:
    code, vk = KEYMAP[key]
    base = {"key": key, "code": code, "windowsVirtualKeyCode": vk, "nativeVirtualKeyCode": vk}
    if key == " ":
        cdp.send("Input.dispatchKeyEvent", {**base, "type": "keyDown", "text": " "})
    else:
        cdp.send("Input.dispatchKeyEvent", {**base, "type": "rawKeyDown"})
    cdp.send("Input.dispatchKeyEvent", {**base, "type": "keyUp"})


def blur(cdp: CDP) -> None:
    cdp.js("(function(){ const a = document.activeElement; if (a && a.blur) a.blur(); return true; })()")


def set_viewport(cdp: CDP, width: int, height: int, mobile: bool = False) -> None:
    cdp.send(
        "Emulation.setDeviceMetricsOverride",
        {"width": width, "height": height, "deviceScaleFactor": 1, "mobile": mobile, "screenWidth": width, "screenHeight": height},
    )


def set_motion(cdp: CDP, value: str) -> None:
    """value: 'reduce', 'no-preference' or '' to stop emulating."""
    features = [] if value == "" else [{"name": "prefers-reduced-motion", "value": value}]
    cdp.send("Emulation.setEmulatedMedia", {"features": features})


def state(cdp: CDP):
    return cdp.js("__tracer.state()")


def frame(cdp: CDP) -> int:
    return cdp.js("__tracer.state().frame")


# --------------------------------------------------------------------------
# JS probes
# --------------------------------------------------------------------------

SNAP_JS = r"""
(function () {
  const s = __tracer.state();
  const q = (sel) => document.querySelector(sel);
  const qa = (sel) => Array.from(document.querySelectorAll(sel));
  const actives = qa('.code-body .code-line.active');
  const codeBody = q('.code-body');
  const stage = q('.stage');
  const scrubber = q('.scrubber');
  const prev = q('[data-act="prev"]');
  const next = q('[data-act="next"]');
  return {
    state: s,
    step: q('.step-counter') ? q('.step-counter').textContent : null,
    note: q('.narr-text') ? q('.narr-text').textContent : null,
    activeCount: actives.length,
    activeLine: actives.length ? Number(actives[0].dataset.line) : null,
    views: qa('.stage-inner > .view').length,
    cells: qa('.stage .cell').length,
    codeOverflowX: codeBody ? codeBody.scrollWidth - codeBody.clientWidth : -1,
    stageOverflowX: stage ? stage.scrollWidth - stage.clientWidth : -1,
    stageOverflowY: stage ? stage.scrollHeight - stage.clientHeight : -1,
    scrubberValue: scrubber ? Number(scrubber.value) : null,
    scrubberMax: scrubber ? Number(scrubber.max) : null,
    scrubberLabel: scrubber ? scrubber.getAttribute('aria-label') : null,
    prevDisabled: prev ? prev.disabled : null,
    nextDisabled: next ? next.disabled : null,
    hash: location.hash,
    live: document.getElementById('live').textContent,
    stateChips: qa('.state-chips .var-chip').length,
    sidebarCurrent: q('#sideNav a[aria-current="page"]') ? q('#sideNav a[aria-current="page"]').dataset.problem : null,
    h1: q('h1') ? q('h1').textContent : null,
    eyebrow: q('.eyebrow') ? q('.eyebrow').textContent : null,
    metaChips: qa('.meta-chips .meta-chip').map((c) => c.textContent.replace(/\\s+/g, ' ').trim()),
    searchValue: q('#searchInput') ? q('#searchInput').value : null,
  };
})()
"""

MOBILE_JS = r"""
(function () {
  const de = document.documentElement;
  const menu = document.getElementById('menuBtn');
  const side = document.getElementById('sidebar');
  const stage = document.querySelector('.stage');
  const cell = document.querySelector('.stage .cell');
  const card = document.querySelector('.stage-card');
  const h1 = document.querySelector('h1');
  const rect = side.getBoundingClientRect();
  const cs = getComputedStyle(side);
  const nav = document.querySelector('.narr-nav');
  return {
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    scrollWidth: Math.max(de.scrollWidth, document.body.scrollWidth),
    menuDisplay: getComputedStyle(menu).display,
    menuWidth: menu.getBoundingClientRect().width,
    sidebarVisibility: cs.visibility,
    sidebarInert: side.hasAttribute('inert'),
    sidebarAriaHidden: side.getAttribute('aria-hidden'),
    sidebarLeft: rect.left,
    sidebarRight: rect.right,
    backdropVisibility: getComputedStyle(document.getElementById('backdrop')).visibility,
    stageOverflowX: stage ? stage.scrollWidth - stage.clientWidth : -1,
    stageOverflowY: stage ? stage.scrollHeight - stage.clientHeight : -1,
    cellFont: cell ? parseFloat(getComputedStyle(cell).fontSize) : 0,
    cellWidth: cell ? cell.getBoundingClientRect().width : 0,
    cellHeight: cell ? cell.getBoundingClientRect().height : 0,
    cardRight: card ? card.getBoundingClientRect().right : 0,
    cardLeft: card ? card.getBoundingClientRect().left : 0,
    h1Font: h1 ? parseFloat(getComputedStyle(h1).fontSize) : 0,
    drawerOpen: __tracer.state().drawerOpen,
    menuExpanded: menu.getAttribute('aria-expanded'),
    bodyOverflow: getComputedStyle(document.body).overflow,
    activeTag: document.activeElement
      ? document.activeElement.dataset.problem || document.activeElement.id || document.activeElement.tagName
      : null,
    navRight: nav ? nav.getBoundingClientRect().right : 0,
    step: document.querySelector('.step-counter').textContent,
    h1Text: h1 ? h1.textContent : null,
  };
})()
"""


# --------------------------------------------------------------------------
# Suite
# --------------------------------------------------------------------------


class Suite:
    def __init__(self, cdp: CDP, base: str, shots: bool):
        self.cdp = cdp
        self.base = base
        self.shots = shots
        self.passed = 0
        self.failed = 0
        self.failures = []
        self.shot_notes = []
        self.frame_counts = {}

    # -- reporting ---------------------------------------------------------
    def ok(self, name, detail=""):
        self.passed += 1
        print(f"PASS  {name}" + (f"  ({detail})" if detail else ""))

    def bad(self, name, detail):
        self.failed += 1
        self.failures.append((name, detail))
        print(f"FAIL  {name} -- {detail}")

    def check(self, name, fn):
        try:
            detail = fn()
            self.ok(name, detail if isinstance(detail, str) else "")
        except AssertionError as exc:
            self.bad(name, str(exc) or "assertion failed")
        except Exception as exc:  # noqa: BLE001 - report anything as a failure
            self.bad(name, f"{type(exc).__name__}: {exc}")

    # -- phase 1: boot + shell ---------------------------------------------
    def phase_boot(self):
        cdp, base = self.cdp, self.base

        def boot():
            navigate_fresh(cdp, base)
            st = state(cdp)
            assert st["view"] == "problem", f"expected a problem view, got {st['view']}"
            assert st["problemId"] == "two-sum", f"landing should render the first problem, got {st['problemId']}"
            assert st["frame"] == 1, f"landing frame should be 1, got {st['frame']}"
            assert st["total"] == 9, f"two-sum should have 9 frames, got {st['total']}"
            assert st["playing"] is True, "autoplay should start on a fresh landing (motion allowed)"
            cdp.js("__tracer.pause()")
            cdp.wait_js("!__tracer.state().playing", timeout=3)
            snap = cdp.js(SNAP_JS)
            assert snap["step"] == "Step 1 of 9", f"step counter reads {snap['step']!r}"
            assert snap["h1"] == "Two Sum", f"h1 reads {snap['h1']!r}"
            assert "Algo Tracer" in cdp.js("document.title"), "title should carry the brand"
            assert snap["hash"] == "#/problem/two-sum/1", f"URL normalised to {snap['hash']!r}"
            return f"landed on two-sum frame 1 of 9, autoplay started, URL {snap['hash']}"

        self.check("boot: landing renders the first problem and autoplays", boot)

        def shell():
            info = cdp.js(
                """(function () {
                  const groups = Array.from(document.querySelectorAll('#sideNav .group-head')).map((g) => g.textContent.replace(/\\s+/g, ' ').trim());
                  const links = Array.from(document.querySelectorAll('#sideNav a.prob'));
                  return {
                    brandName: document.querySelector('.brand-name').textContent,
                    brandSub: document.querySelector('.brand-sub').textContent,
                    mark: !!document.querySelector('.brand-mark'),
                    favicon: (document.querySelector('link[rel="icon"]') || {}).getAttribute ? document.querySelector('link[rel="icon"]').getAttribute('href') : null,
                    groups: groups,
                    linkIds: links.map((a) => a.dataset.problem),
                    linkTitles: links.map((a) => a.querySelector('.prob-title').textContent),
                    diffs: links.map((a) => a.querySelector('.chip.diff').textContent),
                    checksHidden: links.every((a) => a.querySelector('.prob-check').hidden),
                    progressText: document.getElementById('progressText').textContent,
                    progressRole: document.getElementById('progressBar').getAttribute('role'),
                    progressMax: document.getElementById('progressBar').getAttribute('aria-valuemax'),
                    progressNow: document.getElementById('progressBar').getAttribute('aria-valuenow'),
                    current: (document.querySelector('#sideNav a[aria-current="page"]') || { dataset: {} }).dataset.problem,
                    skipHref: document.getElementById('skipLink').getAttribute('href'),
                    live: document.getElementById('live').getAttribute('aria-live'),
                    mainTag: document.getElementById('main').tagName,
                    asideTag: document.getElementById('sidebar').tagName,
                    headerTag: document.querySelector('.topbar').tagName,
                    theme: document.documentElement.getAttribute('data-theme'),
                    eyebrow: document.querySelector('.eyebrow').textContent,
                    diffChip: document.querySelector('.title-row .chip.diff').textContent,
                    chips: Array.from(document.querySelectorAll('.chip-row .chip')).map((c) => c.textContent),
                    statement: document.querySelector('.statement').textContent,
                    sample: document.querySelector('.sample').textContent.replace(/\\s+/g, ' ').trim(),
                    sections: Array.from(document.querySelectorAll('.section-title')).map((h) => h.textContent),
                    rungs: document.querySelectorAll('.ladder .rung').length,
                    rungFinal: (document.querySelector('.ladder .rung-final .rung-cx') || {}).textContent || null,
                    detailsCount: document.querySelectorAll('details.qa').length,
                    tagCount: document.querySelectorAll('.problem-foot .tag').length,
                    nextHref: (document.querySelector('[data-act="next-problem"]') || {}).getAttribute ? document.querySelector('[data-act="next-problem"]').getAttribute('href') : null,
                    nextText: document.querySelector('[data-act="next-problem"]').textContent,
                    resetBtn: !!document.getElementById('resetBtn'),
                    metaChips: Array.from(document.querySelectorAll('.meta-chips .meta-chip')).map((c) => c.textContent.replace(/\\s+/g, ' ').trim()),
                    nextPrimary: document.querySelector('[data-act="next"]').classList.contains('primary'),
                    nextBg: getComputedStyle(document.querySelector('[data-act="next"]')).backgroundColor,
                    prevBg: getComputedStyle(document.querySelector('[data-act="prev"]')).backgroundColor,
                  };
                })()"""
            )
            assert info["brandName"] == "Algo Tracer", f"brand name {info['brandName']!r}"
            assert info["brandSub"] == "LeetCode patterns, step by step", f"brand subtitle {info['brandSub']!r}"
            assert info["mark"] and info["favicon"] == "favicon.svg", "brand mark / favicon missing"
            assert sorted(set(info["linkIds"])) == sorted(PROBLEM_IDS), f"sidebar problem ids {sorted(set(info['linkIds']))}"
            assert len(info["linkIds"]) == 37, f"expected 37 topic memberships (some problems sit in two topics), got {len(info['linkIds'])}"
            assert len(info["groups"]) == 16, f"expected 16 topic groups, got {len(info['groups'])}"
            assert info["groups"][0].startswith("01") and "Hash Map" in info["groups"][0], f"first group heading {info['groups'][0]!r}"
            assert info["groups"][14].startswith("15") and "Greedy" in info["groups"][14], f"group 15 heading {info['groups'][14]!r}"
            assert info["groups"][15].startswith("16") and "Design" in info["groups"][15], f"last group heading {info['groups'][15]!r}"
            assert "Two Pointers" in info["groups"][7], f"group names {info['groups']}"
            assert len(info["diffs"]) == len(info["linkIds"]) and set(info["diffs"]) <= {"Easy", "Medium", "Hard"}, f"difficulty chips {info['diffs']}"
            assert info["checksHidden"] is True, "no problem should show a check mark before anything is solved"
            assert info["progressText"] == "0 of 32 solved", f"progress text {info['progressText']!r}"
            assert info["progressRole"] == "progressbar" and info["progressNow"] == "0", "progressbar ARIA missing"
            assert info["progressMax"] == str(len(PROBLEM_IDS)), f"aria-valuemax is {info['progressMax']!r}, expected {len(PROBLEM_IDS)} (set from PROBLEMS.length)"
            assert info["current"] == "two-sum", f"active sidebar item {info['current']!r}"
            assert info["skipHref"] == "#main" and info["live"] == "polite", "skip link / live region missing"
            assert info["mainTag"] == "MAIN" and info["asideTag"] == "ASIDE" and info["headerTag"] == "HEADER", "landmarks missing"
            assert info["eyebrow"] == "LC 1", f"eyebrow {info['eyebrow']!r}"
            assert info["metaChips"] == ["Topic Hash Map", "Structure Array", "Structure Hash Table"], f"meta chips {info['metaChips']}"
            assert info["diffChip"] == "Easy", f"difficulty chip {info['diffChip']!r}"
            assert info["chips"] == ["O(n) time", "O(n) space"], f"complexity chips {info['chips']}"
            assert "target" in info["statement"] and len(info["statement"]) > 60, "statement missing"
            assert "nums = [2,7,11,15], target = 9" in info["sample"] and "[0, 1]" in info["sample"], f"sample {info['sample']!r}"
            assert info["sections"] == ["The key idea", "Approach ladder", "Follow-ups"], f"sections {info['sections']}"
            assert info["rungs"] == 3 and info["rungFinal"] and "O(n)" in info["rungFinal"], f"ladder rungs {info['rungs']}"
            assert info["detailsCount"] == 3, f"follow-up accordions {info['detailsCount']}"
            assert info["tagCount"] >= 2, "tags missing from footer"
            assert info["nextHref"] == "#/problem/longest-substring", f"next link points to {info['nextHref']}"
            assert "Next problem" in info["nextText"], f"next link text {info['nextText']!r}"
            assert info["resetBtn"], "reset progress button missing"
            assert info["theme"] in ("light", "dark"), f"data-theme {info['theme']!r}"
            assert info["nextPrimary"] is True and info["nextBg"] != info["prevBg"], "Next should be the visually primary step control"
            return "brand, 16 numbered topic groups (37 memberships), meta chips, progress, sections, footer, primary Next"

        self.check("shell: brand, numbered sidebar groups, header, sections, footer", shell)

        def network():
            cdp.pump(0.2)
            external = [u for u in cdp.requests if u and not u.startswith(base) and not u.startswith("data:") and not u.startswith("about:")]
            assert not external, f"non-local requests were made: {external[:5]}"
            # headless Chrome does not fetch favicons, so only the code assets are required here
            needed = ["styles.css", "js/app.js", "js/problems.js", "js/renderers.js", "js/tracer.js"]
            missing = [n for n in needed if not any(u.endswith(n) for u in cdp.requests)]
            assert not missing, f"assets never requested: {missing}"
            return f"{len(cdp.requests)} requests, all local, zero external"

        self.check("network: every asset is served locally, nothing external", network)

    # -- phase 1b: sidebar grouping + search ---------------------------------
    def phase_sidebar(self):
        cdp, base = self.cdp, self.base
        topic_groups = [
            "Hash Map",
            "One Pass",
            "Stack",
            "Monotonic Stack",
            "Sliding Window",
            "Kadane's",
            "Prefix & Suffix",
            "Two Pointers",
            "Binary Search",
            "Dynamic Programming",
            "Recursion & DFS",
            "Graph Traversal",
            "Heap",
            "Sort & Sweep",
            "Greedy",
            "Design",
        ]
        structure_groups = ["Array", "String", "Hash Table", "Stack", "Linked List", "Matrix", "Tree", "Heap", "Queue"]

        def snapshot():
            return cdp.js(
                """(function () {
                  const groups = Array.from(document.querySelectorAll('#sideNav .side-group'));
                  const links = Array.from(document.querySelectorAll('#sideNav a.prob'));
                  const visibleLinks = links.filter((a) => !a.closest('[hidden]'));
                  const byProblem = {};
                  for (const g of groups) {
                    const name = g.querySelector('.group-name').textContent;
                    for (const a of g.querySelectorAll('a.prob')) {
                      (byProblem[a.dataset.problem] = byProblem[a.dataset.problem] || []).push(name);
                    }
                  }
                  const empty = document.querySelector('.side-empty');
                  return {
                    grouping: __tracer.state().grouping,
                    groups: groups.map((g) => g.querySelector('.group-name').textContent),
                    visibleGroups: groups.filter((g) => !g.hidden).map((g) => g.querySelector('.group-name').textContent),
                    linkCount: links.length,
                    visibleLinkCount: visibleLinks.length,
                    uniqueIds: Array.from(new Set(links.map((a) => a.dataset.problem))),
                    visibleIds: Array.from(new Set(visibleLinks.map((a) => a.dataset.problem))),
                    byProblem: byProblem,
                    currentLinks: Array.from(document.querySelectorAll('#sideNav a[aria-current="page"]')).map((a) => a.dataset.problem),
                    switchBtns: Array.from(document.querySelectorAll('#groupSwitch .seg-btn')).map((b) => ({
                      grouping: b.dataset.grouping,
                      pressed: b.getAttribute('aria-pressed'),
                    })),
                    progressText: document.getElementById('progressText').textContent,
                    emptyHidden: empty ? empty.hidden : null,
                    emptyText: empty ? empty.textContent : null,
                    stored: localStorage.getItem('tracer:grouping'),
                    searchValue: document.getElementById('searchInput').value,
                    searchLabel: document.getElementById('searchInput').getAttribute('aria-label'),
                  };
                })()"""
            )

        def set_search(text):
            cdp.js(
                "(function () { const i = document.getElementById('searchInput'); i.value = %s;"
                " i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()" % json.dumps(text)
            )
            cdp.wait_js(f"__tracer.state().search === {json.dumps(text)}", timeout=2, desc="search state")

        def setup():
            navigate_fresh(cdp, base + "#/problem/two-sum/1")
            wait_problem(cdp, "two-sum", 1)
            cdp.js("__tracer.pause()")
            cdp.wait_js("!__tracer.state().playing", timeout=2)
            info = snapshot()
            assert info["grouping"] == "topic", f"default grouping is {info['grouping']!r}, expected topic"
            assert info["groups"] == topic_groups, f"topic groups {info['groups']}"
            assert info["linkCount"] == 37, f"topic memberships: {info['linkCount']}, expected 37"
            assert sorted(info["uniqueIds"]) == sorted(PROBLEM_IDS), f"topic view unique ids {info['uniqueIds']}"
            assert info["byProblem"].get("3sum") == ["Two Pointers", "Sort & Sweep"], f"3sum topic groups {info['byProblem'].get('3sum')}"
            assert info["byProblem"].get("container-with-most-water") == ["Two Pointers", "Greedy"], "container should sit in two topic groups"
            assert info["byProblem"].get("two-sum") == ["Hash Map"], f"two-sum topic groups {info['byProblem'].get('two-sum')}"
            assert info["currentLinks"] == ["two-sum"], f"current link(s) {info['currentLinks']}"
            assert info["switchBtns"] == [
                {"grouping": "topic", "pressed": "true"},
                {"grouping": "structure", "pressed": "false"},
            ], f"switch buttons {info['switchBtns']}"
            assert info["progressText"] == "0 of 32 solved", f"progress text {info['progressText']!r}"
            assert info["searchLabel"] == "Search problems" and info["searchValue"] == "", "search input missing or not labelled"
            assert info["stored"] in (None, "topic"), f"stored grouping on first load {info['stored']!r}"
            return "default By topic: 16 numbered groups, 37 memberships, multi-group problems, switch wired, 0 of 32 solved"

        self.check("sidebar: defaults to By topic with multi-group membership", setup)

        def to_structure():
            click(cdp, '#groupSwitch [data-grouping="structure"]')
            cdp.wait_js("__tracer.state().grouping === 'structure'", timeout=2, desc="structure grouping")
            info = snapshot()
            assert info["groups"] == structure_groups, f"structure groups {info['groups']}"
            assert info["linkCount"] == 52, f"structure memberships: {info['linkCount']}, expected 52"
            assert sorted(info["uniqueIds"]) == sorted(PROBLEM_IDS), f"structure view unique ids {info['uniqueIds']}"
            assert info["byProblem"].get("two-sum") == ["Array", "Hash Table"], f"two-sum structures {info['byProblem'].get('two-sum')}"
            assert info["byProblem"].get("valid-anagram") == ["String", "Hash Table"], f"anagram structures {info['byProblem'].get('valid-anagram')}"
            assert info["byProblem"].get("maximum-depth") == ["Tree"], "maximum-depth should only sit under Tree"
            assert info["byProblem"].get("kth-largest-element") == ["Array", "Heap"], "kth-largest should sit under Array and Heap"
            assert info["currentLinks"] == ["two-sum", "two-sum"], f"both two-sum rows should be current, got {info['currentLinks']}"
            assert info["switchBtns"] == [
                {"grouping": "topic", "pressed": "false"},
                {"grouping": "structure", "pressed": "true"},
            ], f"switch buttons {info['switchBtns']}"
            assert info["stored"] == "structure", f"stored grouping {info['stored']!r}"
            assert info["progressText"] == "0 of 32 solved", f"progress text {info['progressText']!r}"
            return "By structure: 9 numbered groups, 52 memberships, multi-membership highlighted, 0 of 32 solved"

        self.check("sidebar: By structure regroups the same 32 problems under 9 structures", to_structure)

        def persists():
            reload_page(cdp)
            wait_problem(cdp, "two-sum", 1)
            info = snapshot()
            assert info["grouping"] == "structure", f"grouping after reload {info['grouping']!r}"
            assert info["groups"] == structure_groups, f"structure groups after reload {info['groups']}"
            assert info["linkCount"] == 52, f"memberships after reload {info['linkCount']}"
            assert info["stored"] == "structure", f"stored grouping after reload {info['stored']!r}"
            assert info["switchBtns"] == [
                {"grouping": "topic", "pressed": "false"},
                {"grouping": "structure", "pressed": "true"},
            ], f"switch buttons after reload {info['switchBtns']}"
            assert info["progressText"] == "0 of 32 solved", f"progress text after reload {info['progressText']!r}"
            return "By structure survives a reload: 9 groups, pressed state and localStorage intact, 0 of 32 solved"

        self.check("sidebar: grouping choice persists across reload", persists)

        def search_structure():
            set_search("heap")
            info = snapshot()
            # kth-largest is Array + Heap; top-k is Array + Hash Table + Heap;
            # sliding-window-maximum is Array + Heap + Queue + Stack.
            assert info["visibleGroups"] == ["Array", "Hash Table", "Stack", "Heap", "Queue"], f"heap search groups {info['visibleGroups']}"
            assert sorted(info["visibleIds"]) == ["kth-largest-element", "sliding-window-maximum", "top-k-frequent-elements"], f"heap search ids {info['visibleIds']}"
            assert info["visibleLinkCount"] == 9 and info["emptyHidden"] is True, f"heap search visible links {info['visibleLinkCount']}"
            set_search("stack")
            info = snapshot()
            # valid-parentheses is String + Stack, daily-temperatures is Array + Stack,
            # sliding-window-maximum is Array + Heap + Queue + Stack.
            assert info["visibleGroups"] == ["Array", "String", "Stack", "Heap", "Queue"], f"stack search groups (structure view) {info['visibleGroups']}"
            assert sorted(info["visibleIds"]) == ["daily-temperatures", "sliding-window-maximum", "valid-parentheses"], f"stack search ids {info['visibleIds']}"
            assert info["visibleLinkCount"] == 8, f"stack search visible links {info['visibleLinkCount']}"
            return "structure view: 'heap' leaves Array/Hash Table/Stack/Heap/Queue (3 problems); 'stack' leaves Array/String/Stack/Heap/Queue (3 problems)"

        self.check("search: 'heap' and 'stack' filter the structure view exactly", search_structure)

        def search_topic():
            click(cdp, '#groupSwitch [data-grouping="topic"]')
            cdp.wait_js("__tracer.state().grouping === 'topic'", timeout=2, desc="back to topic")
            set_search("stack")
            info = snapshot()
            assert info["visibleGroups"] == ["Stack", "Monotonic Stack", "Sliding Window"], f"stack search groups (topic view) {info['visibleGroups']}"
            assert sorted(info["visibleIds"]) == ["daily-temperatures", "sliding-window-maximum", "valid-parentheses"], f"stack search ids (topic view) {info['visibleIds']}"
            assert info["visibleLinkCount"] == 4, f"stack search visible links {info['visibleLinkCount']}"
            set_search("heap")
            info = snapshot()
            # kth-largest + top-k sit under Heap; sliding-window-maximum matches its "heap" tag
            # and is shown under both of its topic groups.
            assert info["visibleGroups"] == ["Monotonic Stack", "Sliding Window", "Heap"], f"heap search groups (topic view) {info['visibleGroups']}"
            assert sorted(info["visibleIds"]) == ["kth-largest-element", "sliding-window-maximum", "top-k-frequent-elements"], f"heap search ids (topic view) {info['visibleIds']}"
            assert info["visibleLinkCount"] == 4, f"heap search links (topic view) {info['visibleLinkCount']}"
            set_search("739")
            info = snapshot()
            assert info["visibleIds"] == ["daily-temperatures"], f"LC search 739 -> {info['visibleIds']}"
            set_search("coin")
            info = snapshot()
            assert info["visibleIds"] == ["coin-change"], f"title search coin -> {info['visibleIds']}"
            set_search("zzzz-no-match")
            info = snapshot()
            assert info["visibleLinkCount"] == 0 and info["visibleGroups"] == [], f"no-match search still shows rows: {info['visibleIds']}"
            assert info["emptyHidden"] is False and "No problems match" in info["emptyText"], f"empty state {info['emptyHidden']} / {info['emptyText']!r}"
            set_search("")
            info = snapshot()
            assert info["visibleLinkCount"] == 37 and len(info["visibleGroups"]) == 16 and info["emptyHidden"] is True, f"clearing search restored {info['visibleLinkCount']} links"
            assert info["stored"] == "topic", f"stored grouping after switching back {info['stored']!r}"
            return "topic view: stack spans Stack + Monotonic Stack + Sliding Window; LC/title searches, empty state and clear all work"

        self.check("search: topic view multi-group hits, LC/title search, empty state, clear", search_topic)

    # -- phase 2: every problem, every frame --------------------------------
    def phase_all_frames(self):
        cdp = self.cdp
        for idx, pid in enumerate(PROBLEM_IDS):
            name = f"trace {pid}: every frame, narration, code line, controls"

            def run(pid=pid, idx=idx):
                before = cdp.error_count()
                # Every step rewrites the URL with history.replaceState, and Chrome stops honouring
                # same-document navigations after ~200 per document. Start a fresh document every
                # third problem so the throttle never kicks in; the other problems use hash routing.
                if idx % 3 == 0:
                    navigate_fresh(cdp, self.base + f"#/problem/{pid}/1")
                    wait_problem(cdp, pid, 1)
                else:
                    goto_problem(cdp, pid, 1)
                total = cdp.js("__tracer.state().total")
                assert 5 <= total <= 60, f"{pid}: {total} frames is outside 5-60"
                self.frame_counts[pid] = total
                notes = []
                for k in range(1, total + 1):
                    snap = cdp.js(SNAP_JS)
                    st = snap["state"]
                    assert st["problemId"] == pid, f"frame {k}: problem is {st['problemId']}"
                    assert st["frame"] == k, f"frame {k}: state says {st['frame']}"
                    assert st["total"] == total, f"frame {k}: total {st['total']} != {total}"
                    assert st["playing"] is False, f"frame {k}: stepped navigation must stay paused"
                    assert snap["step"] == f"Step {k} of {total}", f"frame {k}: counter reads {snap['step']!r}"
                    assert snap["note"] and snap["note"] == st["note"], f"frame {k}: narration out of sync with state"
                    # the live region must carry the step counter plus the FULL narration, never a summary
                    expected_live = f"Step {k} of {total}: {snap['note']}"
                    assert snap["live"] == expected_live, f"frame {k}: live region {snap['live']!r} != {expected_live!r}"
                    assert snap["activeCount"] == 1, f"frame {k}: {snap['activeCount']} code lines highlighted"
                    assert snap["activeLine"] == st["line"], f"frame {k}: highlighted line {snap['activeLine']} != frame line {st['line']}"
                    assert snap["views"] >= 2, f"frame {k}: only {snap['views']} stage views rendered"
                    assert snap["stateChips"] >= 1, f"frame {k}: state strip is empty"
                    assert snap["scrubberValue"] == k and snap["scrubberMax"] == total, f"frame {k}: scrubber at {snap['scrubberValue']}/{snap['scrubberMax']}"
                    assert snap["scrubberLabel"] == "Trace step", f"scrubber label {snap['scrubberLabel']!r}"
                    assert snap["hash"] == f"#/problem/{pid}/{k}", f"frame {k}: URL is {snap['hash']!r}"
                    assert snap["prevDisabled"] == (k == 1), f"frame {k}: Prev disabled={snap['prevDisabled']}"
                    assert snap["nextDisabled"] == (k == total), f"frame {k}: Next disabled={snap['nextDisabled']}"
                    assert snap["sidebarCurrent"] == pid, f"frame {k}: sidebar active item {snap['sidebarCurrent']!r}"
                    assert snap["codeOverflowX"] <= 1, f"frame {k}: code card scrolls sideways by {snap['codeOverflowX']}px"
                    assert snap["stageOverflowX"] <= 1, f"frame {k}: stage scrolls sideways by {snap['stageOverflowX']}px at 1440"
                    assert snap["stageOverflowY"] <= 1, f"frame {k}: stage scrolls vertically by {snap['stageOverflowY']}px at 1440"
                    notes.append(snap["note"])
                    if k < total:
                        click(cdp, '[data-act="next"]')
                        cdp.wait_js(f"__tracer.state().frame === {k + 1}", timeout=3, desc=f"{pid} frame {k + 1}")
                assert len(set(notes)) == total, f"{pid}: {total - len(set(notes))} duplicate narration(s); every frame should narrate its own step"
                assert cdp.error_count() == before, f"{pid}: console/exception errors during stepping"

                # Prev / Next from the last frame
                click(cdp, '[data-act="prev"]')
                cdp.wait_js(f"__tracer.state().frame === {total - 1}", timeout=3)
                assert cdp.js("document.querySelector('.step-counter').textContent") == f"Step {total - 1} of {total}"
                click(cdp, '[data-act="next"]')
                cdp.wait_js(f"__tracer.state().frame === {total}", timeout=3)
                assert cdp.js("document.querySelector('.step-counter').textContent") == f"Step {total} of {total}"
                return f"{total} frames stepped with Next, Prev/Next verified"

            self.check(name, run)

    # -- phase 3: keyboard ---------------------------------------------------
    def phase_keyboard(self):
        cdp = self.cdp

        def setup():
            # fresh document: resets Chrome's same-document navigation budget after the stepping loop
            navigate_fresh(cdp, self.base + "#/problem/two-sum/1")
            wait_problem(cdp, "two-sum", 1)
            blur(cdp)
            return "two-sum frame 1, focus cleared"

        self.check("keyboard: setup", setup)

        def arrows():
            press(cdp, "End")
            cdp.wait_js("__tracer.state().frame === 9", timeout=2, desc="End -> frame 9")
            press(cdp, "Home")
            cdp.wait_js("__tracer.state().frame === 1", timeout=2, desc="Home -> frame 1")
            press(cdp, "ArrowRight")
            cdp.wait_js("__tracer.state().frame === 2", timeout=2, desc="ArrowRight -> 2")
            press(cdp, "ArrowRight")
            cdp.wait_js("__tracer.state().frame === 3", timeout=2, desc="ArrowRight -> 3")
            press(cdp, "ArrowLeft")
            cdp.wait_js("__tracer.state().frame === 2", timeout=2, desc="ArrowLeft -> 2")
            step = cdp.js("document.querySelector('.step-counter').textContent")
            assert step == "Step 2 of 9", f"counter reads {step!r}"
            return "End/Home/ArrowLeft/ArrowRight move the trace and the counter"

        self.check("keyboard: ArrowLeft/ArrowRight/Home/End step the trace", arrows)

        def space_play():
            press(cdp, " ")
            cdp.wait_js("__tracer.state().playing === true", timeout=2, desc="Space starts playback")
            label = cdp.js("document.querySelector('[data-act=\"play\"]').textContent")
            assert "Pause" in label, f"play button should read Pause while playing, got {label!r}"
            cdp.wait_js("__tracer.state().frame >= 3", timeout=3.2, desc="autoplay advances")
            press(cdp, " ")
            cdp.wait_js("__tracer.state().playing === false", timeout=2, desc="Space pauses playback")
            label = cdp.js("document.querySelector('[data-act=\"play\"]').textContent")
            assert "Play" in label, f"play button should read Play while paused, got {label!r}"
            f = frame(cdp)
            cdp.pump(1.55)
            assert frame(cdp) == f, "frame moved after pausing (timer not cleared)"
            return f"Space toggled play -> pause, frame stayed at {f} after pausing"

        self.check("keyboard: Space toggles autoplay and pausing really stops the timer", space_play)

        def speeds():
            click(cdp, '.trace-controls .seg-btn[data-speed="2"]')
            pressed = cdp.js(
                "Array.from(document.querySelectorAll('.trace-controls .seg-btn')).map(b => b.getAttribute('aria-pressed'))"
            )
            assert pressed == ["false", "false", "true"], f"speed buttons aria-pressed = {pressed}"
            assert state(cdp)["speed"] == 2, "player speed did not change to 2x"
            # jump to frame 8 with the keyboard, then play: one 700ms tick reaches frame 9 and stops.
            press(cdp, "End")
            cdp.wait_js("__tracer.state().frame === 9", timeout=2)
            press(cdp, "ArrowLeft")
            cdp.wait_js("__tracer.state().frame === 8", timeout=2)
            press(cdp, " ")
            cdp.wait_js("__tracer.state().frame === 9 && __tracer.state().playing === false", timeout=2.5, desc="2x tick reaches last frame and stops")
            click(cdp, '.trace-controls .seg-btn[data-speed="1"]')
            assert cdp.js("document.querySelector('.trace-controls .seg-btn[data-speed=\"1\"]').getAttribute('aria-pressed')") == "true"
            return "2x reaches the last frame in ~700ms, autoplay stops there, 1x re-selected"

        self.check("playback: speed toggle and stop at the last frame", speeds)

        def scrubber_keys():
            cdp.js("document.querySelector('.scrubber').focus(); true")
            cdp.js("__tracer.goTo(5); true")
            cdp.wait_js("__tracer.state().frame === 5", timeout=2)
            cdp.js("document.querySelector('.scrubber').focus(); true")
            press(cdp, "ArrowRight")
            cdp.wait_js("__tracer.state().frame === 6", timeout=2, desc="scrubber ArrowRight -> frame 6")
            cdp.pump(0.1)
            assert frame(cdp) == 6, f"range input stepped twice (frame {frame(cdp)})"
            press(cdp, "ArrowLeft")
            cdp.wait_js("__tracer.state().frame === 5", timeout=2, desc="scrubber ArrowLeft -> frame 5")
            cdp.pump(0.1)
            assert frame(cdp) == 5, f"range input stepped twice (frame {frame(cdp)})"
            blur(cdp)
            press(cdp, "ArrowRight")
            cdp.wait_js("__tracer.state().frame === 6", timeout=2, desc="ArrowRight after blur -> 6")
            return "arrows on the focused scrubber move exactly one frame; shortcuts resume after blur"

        self.check("keyboard: shortcuts defer to the focused range input", scrubber_keys)

        def scrub_input():
            # What a mouse drag on the scrubber does: change value + input event.
            cdp.js(
                "(function(){ const s = document.querySelector('.scrubber'); s.value = '3'; s.dispatchEvent(new Event('input', {bubbles: true})); return true; })()"
            )
            cdp.wait_js("__tracer.state().frame === 3", timeout=2, desc="scrubber input -> frame 3")
            snap = cdp.js(SNAP_JS)
            assert snap["step"] == "Step 3 of 9", f"counter reads {snap['step']!r}"
            assert snap["note"] == snap["state"]["note"]
            assert abs(float(cdp.js("parseFloat(document.querySelector('.scrubber').style.getPropertyValue('--fill'))")) - (2 / 8) * 100) < 0.01, "scrubber fill not updated"
            return "scrubbing to step 3 updates counter, narration, code line and URL"

        self.check("scrubber: dragging jumps to the chosen step", scrub_input)

        def code_panel_keys():
            # The code listing is focusable (tabindex=0) so keyboard users can scroll it.
            # While it has focus, ArrowLeft/Right/Space must scroll the listing, not step the trace.
            goto_problem(cdp, "search-in-rotated-array", 1)
            cdp.js("__tracer.goTo(4); true")
            cdp.wait_js("__tracer.state().frame === 4", timeout=2)
            cdp.js("document.querySelector('.code-body').focus(); true")
            active = cdp.js("document.activeElement.className")
            assert "code-body" in active, f"code listing did not take focus (active={active!r})"
            press(cdp, "ArrowRight")
            cdp.pump(0.15)
            assert frame(cdp) == 4, f"ArrowRight on the focused code listing stepped the trace to {frame(cdp)}"
            press(cdp, "End")
            cdp.pump(0.15)
            assert frame(cdp) == 4, "End on the focused code listing jumped the trace"
            blur(cdp)
            press(cdp, "ArrowRight")
            cdp.wait_js("__tracer.state().frame === 5", timeout=2, desc="ArrowRight after leaving the code listing -> 5")
            return "shortcuts are ignored while the code listing has focus and resume after blur"

        self.check("keyboard: shortcuts defer to the focusable code listing", code_panel_keys)

    # -- phase 4: autoplay + reduced motion -----------------------------------
    def phase_autoplay(self):
        cdp = self.cdp

        def autoplay():
            set_motion(cdp, "no-preference")
            goto_problem(cdp, "two-sum", 1)
            cdp.js("location.hash = '#/problem/house-robber'; true")
            wait_problem(cdp, "house-robber")
            st = state(cdp)
            assert st["playing"] is True, "opening a problem without an explicit frame should autoplay"
            f0 = st["frame"]
            cdp.wait_js(f"__tracer.state().frame >= {f0 + 1}", timeout=3.2, desc="first autoplay tick")
            click(cdp, '[data-act="play"]')
            cdp.wait_js("__tracer.state().playing === false", timeout=2, desc="Pause click")
            label = cdp.js("document.querySelector('[data-act=\"play\"]').textContent")
            assert "Play" in label, f"button label after pause is {label!r}"
            f = frame(cdp)
            cdp.pump(1.6)
            assert frame(cdp) == f, f"frame advanced from {f} to {frame(cdp)} after Pause"
            # manual navigation pauses a running autoplay and moves exactly one frame
            click(cdp, '[data-act="play"]')
            cdp.wait_js("__tracer.state().playing === true", timeout=2)
            res = cdp.js(
                """(function () {
                  const before = __tracer.state().frame;
                  document.querySelector('[data-act="next"]').click();
                  return { before, after: __tracer.state().frame, playing: __tracer.state().playing };
                })()"""
            )
            assert res["playing"] is False, "Next click should pause autoplay"
            assert res["after"] == res["before"] + 1, f"Next during autoplay moved {res['before']}->{res['after']} (expected exactly one frame)"
            f = res["after"]
            cdp.pump(1.6)
            assert frame(cdp) == f, f"frame moved from {f} to {frame(cdp)} after Next paused autoplay"

            # keyboard ArrowRight during autoplay pauses and moves exactly one frame too
            click(cdp, '[data-act="play"]')
            cdp.wait_js("__tracer.state().playing === true", timeout=2)
            res = cdp.js(
                """(function () {
                  const before = __tracer.state().frame;
                  document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', bubbles: true }));
                  return { before, after: __tracer.state().frame, playing: __tracer.state().playing };
                })()"""
            )
            assert res["playing"] is False, "ArrowRight should pause autoplay"
            assert res["after"] == res["before"] + 1, f"ArrowRight during autoplay moved {res['before']}->{res['after']} (expected exactly one frame)"
            f = res["after"]
            cdp.pump(1.6)
            assert frame(cdp) == f, f"frame moved from {f} to {frame(cdp)} after ArrowRight paused autoplay"

            # Prev during autoplay pauses and steps back exactly one frame
            click(cdp, '[data-act="play"]')
            cdp.wait_js("__tracer.state().playing === true", timeout=2)
            res = cdp.js(
                """(function () {
                  const before = __tracer.state().frame;
                  document.querySelector('[data-act="prev"]').click();
                  return { before, after: __tracer.state().frame, playing: __tracer.state().playing };
                })()"""
            )
            assert res["playing"] is False, "Prev click should pause autoplay"
            assert res["after"] == res["before"] - 1, f"Prev during autoplay moved {res['before']}->{res['after']} (expected exactly one frame back)"

            # Scrubbing during autoplay also pauses it
            click(cdp, '[data-act="play"]')
            cdp.wait_js("__tracer.state().playing === true", timeout=2)
            res = cdp.js(
                """(function () {
                  const s = document.querySelector('.scrubber');
                  const before = __tracer.state().frame;
                  s.value = String(Math.min(Number(s.max), before + 1));
                  s.dispatchEvent(new Event('input', { bubbles: true }));
                  return { before, after: __tracer.state().frame, playing: __tracer.state().playing };
                })()"""
            )
            assert res["playing"] is False, "scrubbing should pause autoplay"
            assert res["after"] == res["before"] + 1, f"scrubber during autoplay moved {res['before']}->{res['after']}"

            # Restart during autoplay returns to frame 1 and pauses
            click(cdp, '[data-act="play"]')
            cdp.wait_js("__tracer.state().playing === true", timeout=2)
            res = cdp.js(
                """(function () {
                  document.querySelector('[data-act="restart"]').click();
                  return { frame: __tracer.state().frame, playing: __tracer.state().playing };
                })()"""
            )
            assert res["frame"] == 1 and res["playing"] is False, f"Restart during autoplay left {res}"
            cdp.pump(1.6)
            assert frame(cdp) == 1, "Restart left the timer running"
            return f"autoplay advanced {f0}->{f0 + 1} at 1x; Next/ArrowRight/Prev/scrubber/Restart each paused and moved exactly one step; Restart returns to frame 1"

        self.check("autoplay: manual steps during autoplay pause it and move exactly one frame", autoplay)

        def reduced():
            set_motion(cdp, "reduce")
            assert cdp.js("matchMedia('(prefers-reduced-motion: reduce)').matches") is True
            goto_problem(cdp, "two-sum", 1)  # land somewhere else first
            cdp.js("location.hash = '#/problem/house-robber'; true")
            wait_problem(cdp, "house-robber")
            st = state(cdp)
            assert st["playing"] is False, "reduced motion: opening a problem must not autoplay"
            assert st["frame"] == 1, f"reduced motion: frame should stay at 1, got {st['frame']}"
            cdp.pump(1.7)
            assert frame(cdp) == 1, "reduced motion: frame moved without pressing Play"
            click(cdp, '[data-act="play"]')
            cdp.wait_js("__tracer.state().playing === true", timeout=2, desc="explicit Play under reduced motion")
            cdp.wait_js("__tracer.state().frame >= 2", timeout=3.2, desc="explicit play advances under reduced motion")
            click(cdp, '[data-act="play"]')
            cdp.wait_js("!__tracer.state().playing", timeout=2)
            set_motion(cdp, "")
            assert cdp.js("matchMedia('(prefers-reduced-motion: reduce)').matches") is False
            return "no autoplay under reduce; Play still works when the user asks for it"

        self.check("reduced motion: no autoplay until the user presses Play", reduced)

    # -- phase 5: deep links, home route, persistence of position ------------
    def phase_routes(self):
        cdp, base = self.cdp, self.base

        def deep():
            navigate_fresh(cdp, base + "#/problem/house-robber/5")
            wait_problem(cdp, "house-robber", 5)
            snap = cdp.js(SNAP_JS)
            assert snap["h1"] == "House Robber", f"h1 {snap['h1']!r}"
            assert snap["step"] == "Step 5 of 17", f"counter {snap['step']!r}"
            assert snap["state"]["playing"] is False, "explicit frame deep links should not autoplay"
            assert snap["activeLine"] == snap["state"]["line"] and snap["activeCount"] == 1
            assert snap["note"] and snap["note"] == snap["state"]["note"]
            assert snap["hash"] == "#/problem/house-robber/5"
            assert snap["sidebarCurrent"] == "house-robber"
            return "house-robber frame 5 rendered from the URL, paused, code line + narration in sync"

        self.check("deep link: #/problem/house-robber/5 opens that exact frame", deep)

        def clamp():
            cdp.js("location.hash = '#/problem/house-robber/999'; true")
            cdp.wait_js("__tracer.state().frame === 17", timeout=3, desc="frame clamps to the last one")
            cdp.wait_js("location.hash === '#/problem/house-robber/17'", timeout=2, desc="URL normalised after clamp")
            cdp.js("location.hash = '#/problem/house-robber/2'; true")
            cdp.wait_js("__tracer.state().frame === 2", timeout=3, desc="hash jump to frame 2")
            assert cdp.js("document.querySelector('.step-counter').textContent") == "Step 2 of 17"
            return "out-of-range frame clamps to 17; a hash edit to /2 jumps to frame 2"

        self.check("deep link: out-of-range frames clamp and in-app hash edits jump", clamp)

        def home():
            navigate_fresh(cdp, base + "#/")
            wait_problem(cdp, "house-robber", 2)
            st = state(cdp)
            assert st["playing"] is False, "restoring the last position should stay paused"
            assert cdp.js("location.hash") == "#/problem/house-robber/2", f"home route resolved URL {cdp.js('location.hash')!r}"
            prog = cdp.js("JSON.parse(localStorage.getItem('tracer:progress:v1'))")
            assert prog["last"] == {"id": "house-robber", "frame": 2}, f"stored last = {prog.get('last')}"
            return "#/ restored the last viewed problem and frame (house-robber 2) from localStorage"

        self.check("route #/ opens the last viewed problem and frame", home)

    # -- phase 6: unknown routes ----------------------------------------------
    def phase_notfound(self):
        cdp = self.cdp

        def unknown():
            cdp.js("location.hash = '#/problem/definitely-not-real'; true")
            cdp.wait_js("__tracer.state().view === 'notfound'", timeout=3, desc="not-found view")
            info = cdp.js(
                """(function () {
                  const v = document.querySelector('#view [data-view="notfound"]');
                  return {
                    exists: !!v,
                    h1: v ? v.querySelector('h1').textContent : null,
                    text: v ? v.textContent.replace(/\\s+/g, ' ').trim() : null,
                    links: v ? Array.from(v.querySelectorAll('a')).map((a) => a.getAttribute('href')) : [],
                    sidebar: new Set(Array.from(document.querySelectorAll('#sideNav a.prob')).map((a) => a.dataset.problem)).size,
                    current: !!document.querySelector('#sideNav a[aria-current]'),
                    title: document.title,
                    stage: !!document.querySelector('.stage'),
                  };
                })()"""
            )
            assert info["exists"], "missing [data-view=notfound]"
            assert info["h1"] and "shelf" in info["h1"], f"friendly heading {info['h1']!r}"
            assert "definitely-not-real" in info["text"], "not-found text should name the unknown id"
            assert info["links"] == ["#/problem/two-sum", "#/"], f"recovery links {info['links']}"
            assert info["sidebar"] == len(PROBLEM_IDS) and info["current"] is False, "sidebar should stay usable with no active item"
            assert info["title"] == "Not found — Algo Tracer", f"title {info['title']!r}"
            assert info["stage"] is False, "old player should be gone from the not-found view"
            # any other unknown path lands on the same friendly view
            cdp.js("location.hash = '#/nowhere/at/all'; true")
            cdp.wait_js("__tracer.state().view === 'notfound' && !document.querySelector('.stage')", timeout=3)
            # recovery: the primary link opens the first problem
            click(cdp, '[data-view="notfound"] a.primary')
            wait_problem(cdp, "two-sum")
            cdp.js("__tracer.pause()")
            cdp.wait_js("!__tracer.state().playing", timeout=2)
            return "unknown ids and paths show the in-shell not-found view; 'Open Two Sum' recovers"

        self.check("not found: unknown problem id and unknown route render in-shell", unknown)

    # -- phase 7: mark solved + reset -----------------------------------------
    def phase_progress(self):
        cdp = self.cdp

        def mark():
            goto_problem(cdp, "two-sum", 1)
            assert cdp.js("document.querySelector('[data-act=\"solved\"]').getAttribute('aria-pressed')") == "false"
            click(cdp, '[data-act="solved"]')
            info = cdp.js(
                """(function () {
                  const a = document.querySelector('#sideNav a[data-problem="two-sum"]');
                  return {
                    pressed: document.querySelector('[data-act="solved"]').getAttribute('aria-pressed'),
                    checkHidden: a.querySelector('.prob-check').hidden,
                    solvedClass: a.classList.contains('is-solved'),
                    solvedCount: Array.from(document.querySelectorAll('#sideNav a.prob')).filter((x) => x.classList.contains('is-solved')).length,
                    progressText: document.getElementById('progressText').textContent,
                    progressNow: document.getElementById('progressBar').getAttribute('aria-valuenow'),
                    stored: JSON.parse(localStorage.getItem('tracer:progress:v1')),
                  };
                })()"""
            )
            assert info["pressed"] == "true", "button aria-pressed should be true"
            assert info["checkHidden"] is False and info["solvedClass"] is True, "sidebar check mark not shown for two-sum"
            assert info["solvedCount"] == 1, f"{info['solvedCount']} items marked solved"
            assert info["progressText"] == "1 of 32 solved" and info["progressNow"] == "1", f"progress {info['progressText']!r} / {info['progressNow']!r}"
            assert info["stored"]["solved"] == ["two-sum"], f"stored solved = {info['stored'].get('solved')}"
            assert info["stored"]["last"] == {"id": "two-sum", "frame": 1}, f"stored last = {info['stored'].get('last')}"
            return "Mark solved flips aria-pressed, shows the sidebar check, bumps 1 of 32 and writes localStorage"

        self.check("progress: Mark solved updates the sidebar and localStorage", mark)

        def persists():
            reload_page(cdp)
            wait_problem(cdp, "two-sum", 1)
            info = cdp.js(
                """(function () {
                  const a = document.querySelector('#sideNav a[data-problem="two-sum"]');
                  return {
                    pressed: document.querySelector('[data-act="solved"]').getAttribute('aria-pressed'),
                    checkHidden: a.querySelector('.prob-check').hidden,
                    progressText: document.getElementById('progressText').textContent,
                    cur: a.getAttribute('aria-current'),
                  };
                })()"""
            )
            assert info["pressed"] == "true", "solved state lost after reload"
            assert info["checkHidden"] is False, "sidebar check lost after reload"
            assert info["progressText"] == "1 of 32 solved", f"progress after reload {info['progressText']!r}"
            assert info["cur"] == "page", "active item lost after reload"
            return "after reload the button, check mark and 1 of 32 counter are still there"

        self.check("progress: solved state survives a reload", persists)

        def toggle():
            click(cdp, '[data-act="solved"]')
            info = cdp.js(
                """({
                  pressed: document.querySelector('[data-act="solved"]').getAttribute('aria-pressed'),
                  checkHidden: document.querySelector('#sideNav a[data-problem="two-sum"] .prob-check').hidden,
                  progressText: document.getElementById('progressText').textContent,
                  stored: JSON.parse(localStorage.getItem('tracer:progress:v1')).solved,
                })"""
            )
            assert info["pressed"] == "false" and info["checkHidden"] is True, "toggle off failed"
            assert info["progressText"] == "0 of 32 solved" and info["stored"] == [], f"after toggle off: {info}"
            click(cdp, '[data-act="solved"]')
            cdp.wait_js("document.querySelector('[data-act=\"solved\"]').getAttribute('aria-pressed') === 'true'", timeout=2)
            return "toggling off clears the check and the count; toggling on restores them"

        self.check("progress: Mark solved is a real toggle", toggle)

        def reset():
            cdp.send("Page.enable")
            mid = cdp.post("Runtime.evaluate", {"expression": "document.getElementById('resetBtn').click()"})
            ev = cdp.wait_event("Page.javascriptDialogOpening", timeout=5.0)
            text = ev["params"].get("message", "")
            assert "reset" in text.lower(), f"confirm text unexpected: {text!r}"
            cdp.send("Page.handleJavaScriptDialog", {"accept": True})
            # collect the evaluate response that was blocked by the dialog
            deadline = time.time() + 5
            while mid not in cdp._pending and time.time() < deadline:
                try:
                    cdp._handle(cdp.ws.recv(timeout=0.2))
                except TimeoutError:
                    pass
            cdp._pending.pop(mid, None)
            cdp.wait_js("__tracer.state().solved.length === 0", timeout=3, desc="progress reset")
            info = cdp.js(
                """({
                  pressed: document.querySelector('[data-act="solved"]').getAttribute('aria-pressed'),
                  checkHidden: document.querySelector('#sideNav a[data-problem="two-sum"] .prob-check').hidden,
                  progressText: document.getElementById('progressText').textContent,
                  stored: JSON.parse(localStorage.getItem('tracer:progress:v1')),
                  theme: document.documentElement.getAttribute('data-theme'),
                })"""
            )
            assert info["pressed"] == "false" and info["checkHidden"] is True, "reset did not clear the button/check"
            assert info["progressText"] == "0 of 32 solved", f"progress after reset {info['progressText']!r}"
            assert info["stored"]["solved"] == [] and info["stored"]["last"] is None, f"stored after reset {info['stored']}"
            assert info["theme"] in ("light", "dark"), "reset should not touch the theme"
            return "Reset progress asks for confirmation, then clears solved + last position"

        self.check("progress: Reset progress confirms first, then clears everything", reset)

    # -- phase 8: theme ---------------------------------------------------------
    def phase_theme(self):
        cdp = self.cdp

        def ensure_light():
            if cdp.js("document.documentElement.getAttribute('data-theme')") != "light":
                click(cdp, "#themeBtn")
                cdp.wait_js("document.documentElement.getAttribute('data-theme') === 'light'", timeout=2)
            return "starting in light"

        self.check("theme: start from light", ensure_light)

        def toggle():
            before = cdp.js("getComputedStyle(document.body).backgroundColor")
            click(cdp, "#themeBtn")
            cdp.wait_js("document.documentElement.getAttribute('data-theme') === 'dark'", timeout=2, desc="dark theme")
            info = cdp.js(
                """({
                  stored: localStorage.getItem('tracer:theme'),
                  bg: getComputedStyle(document.body).backgroundColor,
                  ink: getComputedStyle(document.body).color,
                  label: document.getElementById('themeBtn').getAttribute('aria-label'),
                  pressed: document.getElementById('themeBtn').getAttribute('aria-pressed'),
                  brandBg: getComputedStyle(document.querySelector('.bm-bg')).fill,
                })"""
            )
            assert info["stored"] == "dark", f"stored theme {info['stored']!r}"
            assert info["bg"] == "rgb(21, 18, 14)", f"dark body background is {info['bg']!r}"
            assert info["ink"] == "rgb(242, 234, 219)", f"dark body text is {info['ink']!r}"
            assert info["label"] == "Switch to light theme" and info["pressed"] == "true", f"toggle label {info['label']!r}"
            assert info["brandBg"] != before, "brand mark did not pick up the dark accent"
            return f"light bg {before} -> dark bg {info['bg']}, label '{info['label']}'"

        self.check("theme: toggle switches to the dark palette and saves it", toggle)

        def persists():
            reload_page(cdp)
            wait_problem(cdp, "two-sum", 1)
            info = cdp.js(
                """({
                  theme: document.documentElement.getAttribute('data-theme'),
                  stored: localStorage.getItem('tracer:theme'),
                  bg: getComputedStyle(document.body).backgroundColor,
                  label: document.getElementById('themeBtn').getAttribute('aria-label'),
                })"""
            )
            assert info["theme"] == "dark" and info["stored"] == "dark", f"theme after reload: {info}"
            assert info["bg"] == "rgb(21, 18, 14)", f"dark styles not applied after reload ({info['bg']})"
            assert info["label"] == "Switch to light theme"
            return "dark theme is re-applied before first paint after a reload"

        self.check("theme: dark preference survives a reload", persists)

        def back_to_light():
            click(cdp, "#themeBtn")
            cdp.wait_js("document.documentElement.getAttribute('data-theme') === 'light'", timeout=2)
            assert cdp.js("localStorage.getItem('tracer:theme')") == "light"
            assert cdp.js("getComputedStyle(document.body).backgroundColor") == "rgb(244, 239, 229)", "light background not restored"
            return "toggled back to the light palette"

        self.check("theme: toggling back restores the light palette", back_to_light)

    # -- phase 9: mobile (390x844) ---------------------------------------------
    def phase_mobile(self):
        cdp, base = self.cdp, self.base

        def prepare():
            set_viewport(cdp, 390, 844, mobile=True)
            set_motion(cdp, "no-preference")
            navigate_fresh(cdp, base + "#/problem/two-sum/8")
            wait_problem(cdp, "two-sum", 8)
            cdp.pump(0.3)
            m = cdp.js(MOBILE_JS)
            assert m["innerWidth"] == 390 and m["innerHeight"] == 844, f"viewport {m['innerWidth']}x{m['innerHeight']}"
            assert m["scrollWidth"] <= m["innerWidth"] + 1, f"horizontal overflow: scrollWidth {m['scrollWidth']} > {m['innerWidth']}"
            assert m["menuDisplay"] != "none" and m["menuWidth"] > 0, "menu button hidden on mobile"
            assert m["sidebarVisibility"] == "hidden" and m["sidebarInert"] is True, f"closed drawer should be hidden+inert ({m['sidebarVisibility']}, inert={m['sidebarInert']})"
            assert m["sidebarAriaHidden"] == "true", "closed drawer should be aria-hidden"
            assert m["cardLeft"] >= -0.5 and m["cardRight"] <= m["innerWidth"] + 0.5, f"stage card spans {m['cardLeft']:.1f}..{m['cardRight']:.1f}"
            assert m["stageOverflowX"] <= 1, f"stage scrolls sideways by {m['stageOverflowX']}px on mobile"
            assert m["stageOverflowY"] <= 1, f"stage scrolls vertically by {m['stageOverflowY']}px on mobile"
            assert m["cellFont"] >= 12, f"cell font {m['cellFont']}px too small"
            assert m["cellWidth"] >= 28 and m["cellHeight"] >= 36, f"cell is {m['cellWidth']:.1f}x{m['cellHeight']:.1f}px"
            assert m["h1Font"] >= 24, f"h1 font {m['h1Font']}px"
            assert m["step"] == "Step 8 of 9", f"step counter {m['step']!r}"
            assert m["navRight"] <= m["innerWidth"], "Prev/Next buttons overflow the viewport"
            return f"no overflow (scrollWidth {m['scrollWidth']}), cells {m['cellFont']:.0f}px text in {m['cellWidth']:.0f}x{m['cellHeight']:.0f}px boxes, drawer hidden + inert"

        self.check("mobile 390x844: layout fits, stage legible, drawer closed and inert", prepare)

        def open_drawer():
            click(cdp, "#menuBtn")
            cdp.wait_js("__tracer.state().drawerOpen === true", timeout=2, desc="drawer open")
            cdp.pump(0.3)
            m = cdp.js(MOBILE_JS)
            assert m["drawerOpen"] is True and m["menuExpanded"] == "true", "drawer state / aria-expanded not set"
            assert m["sidebarVisibility"] == "visible", "drawer still hidden after opening"
            assert m["sidebarInert"] is False and m["sidebarAriaHidden"] is None, "drawer still inert after opening"
            assert m["sidebarLeft"] >= -1 and m["sidebarRight"] <= m["innerWidth"] + 1, f"drawer spans {m['sidebarLeft']:.1f}..{m['sidebarRight']:.1f}"
            assert m["backdropVisibility"] == "visible", "backdrop not visible"
            assert m["bodyOverflow"] == "hidden", f"body overflow is {m['bodyOverflow']!r} while the drawer is open"
            assert m["activeTag"] == "two-sum", f"focus should move to the active problem link, got {m['activeTag']!r}"
            assert m["scrollWidth"] <= m["innerWidth"] + 1, f"horizontal overflow with drawer open: {m['scrollWidth']}"
            return f"drawer opens ({m['sidebarLeft']:.0f}..{m['sidebarRight']:.0f}px), backdrop visible, focus on the active link"

        self.check("mobile: menu button opens the off-canvas drawer", open_drawer)

        def navigate_from_drawer():
            cdp.js("document.querySelector('#sideNav a[data-problem=\"house-robber\"]').click(); true")
            wait_problem(cdp, "house-robber")
            cdp.js("__tracer.pause()")
            cdp.wait_js("!__tracer.state().playing", timeout=2)
            cdp.pump(0.4)
            m = cdp.js(MOBILE_JS)
            assert m["drawerOpen"] is False and m["menuExpanded"] == "false", "drawer did not close after choosing a problem"
            assert m["sidebarVisibility"] == "hidden" and m["sidebarInert"] is True, "drawer not hidden/inert after closing"
            assert m["backdropVisibility"] == "hidden", "backdrop still visible after closing"
            assert m["h1Text"] == "House Robber", f"h1 after navigation {m['h1Text']!r}"
            assert cdp.js("window.scrollY") == 0, "problem change should scroll back to the top"
            assert m["scrollWidth"] <= m["innerWidth"] + 1, "horizontal overflow after navigating from the drawer"
            return "picking a problem closes the drawer, loads House Robber and scrolls to top"

        self.check("mobile: choosing a problem closes the drawer and scrolls to top", navigate_from_drawer)

        def escape_drawer():
            click(cdp, "#menuBtn")
            cdp.wait_js("__tracer.state().drawerOpen === true", timeout=2)
            press(cdp, "Escape")
            cdp.wait_js("__tracer.state().drawerOpen === false", timeout=2, desc="Escape closes drawer")
            assert cdp.js("document.activeElement && document.activeElement.id") == "menuBtn", "Esc should return focus to the menu button"
            assert cdp.js("document.getElementById('menuBtn').getAttribute('aria-expanded')") == "false"
            cdp.pump(0.4)
            m = cdp.js(MOBILE_JS)
            assert m["sidebarVisibility"] == "hidden" and m["sidebarInert"] is True, "drawer still visible after Escape"
            return "Esc closes the drawer and hands focus back to the menu button"

        self.check("mobile: Escape closes the drawer and restores focus", escape_drawer)

        def backdrop_close():
            click(cdp, "#menuBtn")
            cdp.wait_js("__tracer.state().drawerOpen === true", timeout=2)
            click(cdp, "#backdrop")
            cdp.wait_js("__tracer.state().drawerOpen === false", timeout=2, desc="backdrop click closes drawer")
            cdp.pump(0.4)
            assert cdp.js(MOBILE_JS)["sidebarVisibility"] == "hidden"
            return "clicking the backdrop closes the drawer"

        self.check("mobile: backdrop click closes the drawer", backdrop_close)

        def fit_all():
            checked = 0
            worst = 0
            for pid in PROBLEM_IDS:
                goto_problem(cdp, pid, 1)
                total = cdp.js("__tracer.state().total")
                for k in (1, max(1, (total + 1) // 2), total):
                    if k != 1:
                        cdp.js(f"__tracer.goTo({k}); true")
                        cdp.wait_js(f"__tracer.state().frame === {k}", timeout=2)
                    snap = cdp.js(SNAP_JS)
                    doc_w = cdp.js("Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)")
                    assert doc_w <= 391, f"{pid} frame {k}: document scrollWidth {doc_w} > 390"
                    assert snap["stageOverflowX"] <= 1, f"{pid} frame {k}: stage scrolls sideways by {snap['stageOverflowX']}px"
                    assert snap["stageOverflowY"] <= 1, f"{pid} frame {k}: stage scrolls vertically by {snap['stageOverflowY']}px"
                    assert snap["codeOverflowX"] <= 1, f"{pid} frame {k}: code card scrolls sideways by {snap['codeOverflowX']}px"
                    assert snap["activeCount"] == 1 and snap["note"] == snap["state"]["note"]
                    worst = max(worst, snap["stageOverflowX"], snap["stageOverflowY"])
                    checked += 1
            return f"{checked} frames across {len(PROBLEM_IDS)} problems fit 390px with zero overflow"

        self.check("mobile: every problem's stage fits 390px (first, middle, last frame)", fit_all)

        def back_desktop():
            set_viewport(cdp, 1440, 900, mobile=False)
            navigate_fresh(cdp, base + "#/problem/two-sum/1")
            wait_problem(cdp, "two-sum", 1)
            m = cdp.js(
                """({
                  w: window.innerWidth,
                  menu: getComputedStyle(document.getElementById('menuBtn')).display,
                  sidebarVis: getComputedStyle(document.getElementById('sidebar')).visibility,
                  sidebarInert: document.getElementById('sidebar').hasAttribute('inert'),
                  gridCols: getComputedStyle(document.querySelector('.player-grid')).gridTemplateColumns.split(' ').length,
                  docW: document.documentElement.scrollWidth,
                  backdrop: getComputedStyle(document.getElementById('backdrop')).display,
                })"""
            )
            assert m["w"] == 1440, f"desktop viewport width {m['w']}"
            assert m["menu"] == "none", "menu button should be hidden on desktop"
            assert m["sidebarVis"] == "visible" and m["sidebarInert"] is False, "sidebar should be visible and interactive on desktop"
            assert m["gridCols"] == 2, f"player grid has {m['gridCols']} columns at 1440 (expected stage + code)"
            assert m["docW"] <= 1441, f"desktop horizontal overflow {m['docW']}"
            assert m["backdrop"] == "none", "backdrop should not render on desktop"
            return "1440px: menu hidden, sidebar docked, player in two columns"

        self.check("desktop 1440x900: docked sidebar and two-column player", back_desktop)

    # -- phase 10: screenshots ---------------------------------------------------
    def phase_shots(self):
        cdp, base = self.cdp, self.base
        set_viewport(cdp, 1440, 900, mobile=False)
        set_motion(cdp, "")
        cdp.send("Emulation.setTouchEmulationEnabled", {"enabled": False})

        def capture(name, expect_w, expect_h):
            res = cdp.send("Page.captureScreenshot", {"format": "png", "fromSurface": True, "captureBeyondViewport": False})
            data = base64.b64decode(res["data"])
            assert data[:8] == b"\x89PNG\r\n\x1a\n", f"{name}: screenshot is not a PNG"
            w = int.from_bytes(data[16:20], "big")
            h = int.from_bytes(data[20:24], "big")
            assert (w, h) == (expect_w, expect_h), f"{name}: got {w}x{h}, expected {expect_w}x{expect_h}"
            assert len(data) > 12000, f"{name}: suspiciously small PNG ({len(data)} bytes)"
            SHOTS_DIR.mkdir(parents=True, exist_ok=True)
            (SHOTS_DIR / name).write_bytes(data)
            self.shot_notes.append(f"{name} ({w}x{h}, {len(data) // 1024} KB)")

        def shot(name, pid, fr, expect_w=1440, expect_h=900):
            navigate_fresh(cdp, base + f"#/problem/{pid}/{fr}")
            wait_problem(cdp, pid, fr)
            cdp.js("window.scrollTo(0, 0); true")
            cdp.pump(0.45)  # let transitions settle
            assert cdp.js("document.querySelector('.step-counter').textContent") == f"Step {fr} of {cdp.js('__tracer.state().total')}"
            capture(name, expect_w, expect_h)

        try:
            assert cdp.js("document.documentElement.getAttribute('data-theme')") == "light", "light theme expected for the default shots"
            for name, pid, fr in DESKTOP_SHOTS:
                shot(name, pid, fr)

            # 14 — sidebar switched to By structure
            click(cdp, '#groupSwitch [data-grouping="structure"]')
            cdp.wait_js("__tracer.state().grouping === 'structure'", timeout=2, desc="structure grouping for shot")
            navigate_fresh(cdp, base + "#/problem/two-sum/8")
            wait_problem(cdp, "two-sum", 8)
            cdp.js("window.scrollTo(0, 0); true")
            cdp.pump(0.45)
            shot_groups = cdp.js(
                "Array.from(document.querySelectorAll('#sideNav .side-group .group-name')).map((g) => g.textContent)"
            )
            assert shot_groups == ["Array", "String", "Hash Table", "Stack", "Linked List", "Matrix", "Tree", "Heap", "Queue"], f"by-structure shot groups {shot_groups}"
            capture(BY_STRUCTURE_SHOT, 1440, 900)
            click(cdp, '#groupSwitch [data-grouping="topic"]')
            cdp.wait_js("__tracer.state().grouping === 'topic'", timeout=2, desc="topic grouping restored")

            # 06 — dark theme
            name, pid, fr = DARK_SHOT
            click(cdp, "#themeBtn")
            cdp.wait_js("document.documentElement.getAttribute('data-theme') === 'dark'", timeout=2)
            shot(name, pid, fr)
            click(cdp, "#themeBtn")
            cdp.wait_js("document.documentElement.getAttribute('data-theme') === 'light'", timeout=2)

            # 07 — mobile
            set_viewport(cdp, 390, 844, mobile=True)
            shot(MOBILE_SHOT[0], MOBILE_SHOT[1], MOBILE_SHOT[2], expect_w=390, expect_h=844)
            set_viewport(cdp, 1440, 900, mobile=False)

            # 08 — scrolled to the key idea + ladder, first follow-up opened
            navigate_fresh(cdp, base + "#/problem/house-robber/9")
            wait_problem(cdp, "house-robber", 9)
            cdp.js(
                """(function () {
                  const first = document.querySelector('details.qa');
                  if (first) first.open = true;
                  const idea = document.querySelector('.idea');
                  window.scrollTo(0, idea.getBoundingClientRect().top + window.scrollY - 76);
                  return true;
                })()"""
            )
            cdp.pump(0.45)
            top = cdp.js("document.querySelector('.idea').getBoundingClientRect().top")
            assert 60 <= top <= 92, f"key idea is not in view after scrolling (top={top:.1f})"
            ladder_visible = cdp.js("document.querySelector('.ladder').getBoundingClientRect().top < window.innerHeight")
            assert ladder_visible, "approach ladder is below the fold in the ladder shot"
            capture(LADDER_SHOT, 1440, 900)

            self.ok(f"screenshots: wrote {len(self.shot_notes)} PNGs to .qa/shots/", ", ".join(self.shot_notes))
        except Exception as exc:  # noqa: BLE001
            self.bad("screenshots", f"{type(exc).__name__}: {exc}")

    # -- final -------------------------------------------------------------------
    def final_errors(self):
        cdp = self.cdp

        def run():
            cdp.pump(0.3)
            cdp.assert_no_errors("whole session")
            return "zero console errors, zero exceptions, zero Log errors across the whole run"

        self.check("console: no errors or exceptions during the entire session", run)

    def run(self):
        print("Algo Tracer — smoke test")
        print(f"  app: {ROOT}")
        self.phase_boot()
        print("-- sidebar grouping + search --")
        self.phase_sidebar()
        print("-- traces --")
        self.phase_all_frames()
        print("-- keyboard + scrubber --")
        self.phase_keyboard()
        print("-- autoplay + reduced motion --")
        self.phase_autoplay()
        print("-- routes --")
        self.phase_routes()
        self.phase_notfound()
        print("-- progress + theme --")
        self.phase_progress()
        self.phase_theme()
        print("-- mobile --")
        self.phase_mobile()
        if self.shots:
            print("-- screenshots --")
            self.phase_shots()
        self.final_errors()


# --------------------------------------------------------------------------
# Bootstrap / teardown
# --------------------------------------------------------------------------


def launch_chrome(chrome: str, debug_port: int, profile: str, width: int, height: int):
    args = [
        chrome,
        "--no-sandbox",
        "--disable-gpu",
        "--hide-scrollbars",
        f"--remote-debugging-port={debug_port}",
        f"--user-data-dir={profile}",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-extensions",
        "--disable-background-networking",
        "--disable-component-update",
        "--disable-sync",
        "--disable-default-apps",
        "--metrics-recording-only",
        "--mute-audio",
        f"--window-size={width},{height}",
        "about:blank",
    ]
    return subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def wait_for_page_target(debug_port: int, timeout: float = 20.0):
    deadline = time.time() + timeout
    last_err = None
    while time.time() < deadline:
        try:
            targets = http_json(f"http://127.0.0.1:{debug_port}/json/list", 1.0)
            pages = [t for t in targets if t.get("type") == "page" and t.get("webSocketDebuggerUrl")]
            if pages:
                return pages[0]["webSocketDebuggerUrl"]
        except Exception as exc:  # noqa: BLE001
            last_err = exc
        time.sleep(0.15)
    raise TimeoutError(f"Chrome did not expose a page target on port {debug_port} ({last_err})")


def stop_process(proc):
    if proc is None:
        return
    try:
        if proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait(timeout=5)
    except Exception:  # noqa: BLE001
        pass


def main() -> int:
    args = sys.argv[1:]
    unknown = [a for a in args if a != "--shots"]
    if unknown:
        print("usage: python3 tests/smoke.py [--shots]")
        return 2
    shots = "--shots" in args

    chrome = os.environ.get("CHROME_BIN") or DEFAULT_CHROME
    if not os.path.exists(chrome):
        print(f"FATAL: Chrome binary not found at {chrome} (set CHROME_BIN)")
        return 2

    server = None
    proc = None
    ws = None
    profile = None
    suite = None
    try:
        # 1. static server
        http_port = free_port()
        server = subprocess.Popen(
            [sys.executable, "-m", "http.server", str(http_port), "--bind", "127.0.0.1", "--directory", str(ROOT)],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        base = f"http://127.0.0.1:{http_port}/"
        wait_http(base + "index.html", timeout=15.0)

        # 2. headless Chrome + CDP
        debug_port = free_port()
        profile = tempfile.mkdtemp(prefix="algo-tracer-chrome-")
        proc = launch_chrome(chrome, debug_port, profile, 1440, 900)
        ws_url = wait_for_page_target(debug_port)
        ws = ws_connect(ws_url, max_size=None, open_timeout=15, proxy=None)
        cdp = CDP(ws)
        cdp.send("Page.enable")
        cdp.send("Runtime.enable")
        cdp.send("Log.enable")
        cdp.send("Network.enable")
        try:
            cdp.send("Page.bringToFront")
        except CDPError:
            pass
        set_viewport(cdp, 1440, 900, mobile=False)

        suite = Suite(cdp, base, shots)
        suite.run()
    except Exception as exc:  # noqa: BLE001
        print(f"FATAL  harness error: {type(exc).__name__}: {exc}")
        if suite is None:
            return 1
        suite.failed += 1
        suite.failures.append(("harness", str(exc)))
    finally:
        try:
            if ws is not None:
                ws.close()
        except Exception:  # noqa: BLE001
            pass
        stop_process(proc)
        stop_process(server)
        if profile:
            shutil.rmtree(profile, ignore_errors=True)

    if suite is None:
        return 1
    total = suite.passed + suite.failed
    print()
    print(f"Summary: {suite.passed}/{total} checks passed, {suite.failed} failed")
    if suite.frame_counts:
        print("Frames per problem: " + ", ".join(f"{k}={v}" for k, v in suite.frame_counts.items()))
    if suite.failed:
        print("Failures:")
        for name, detail in suite.failures:
            print(f"  - {name}: {detail}")
        return 1
    print("All smoke checks passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())

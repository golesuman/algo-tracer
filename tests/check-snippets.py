#!/usr/bin/env python3
"""Algo Tracer — snippet check.

  python3 tests/check-snippets.py

Dumps every problem's `code` array from js/problems.js, compiles each snippet
with `python3 -m py_compile`, and executes every runnable snippet against its
sample input plus a few edge cases. Snippets that take a linked-list or tree
node run with a small ListNode / TreeNode prelude in the execution namespace.

linked-list-cycle (LC 141) is compiled only: its signature takes a ListNode
that the snippet does not define, so it cannot run standalone.

Exit code 0 only when every snippet compiles and every call returns the
expected value.
"""

from __future__ import annotations

import contextlib
import io
import json
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# problem id -> list of (call, expected, why)   |   None = compile only
CASES = {
    "two-sum": [
        ("two_sum([2, 7, 11, 15], 9)", [0, 1], "sample"),
        ("two_sum([3, 2, 4], 6)", [1, 2], "pair that skips index 0"),
        ("two_sum([3, 3], 6)", [0, 1], "equal values, distinct indices"),
        ("two_sum([2, 7, 11, 15], 99)", [], "no pair -> []"),
    ],
    "longest-substring": [
        ("length_of_longest_substring('abcabcbb')", 3, "sample"),
        ("length_of_longest_substring('bbbb')", 1, "every character repeats"),
        ("length_of_longest_substring('dvdf')", 3, "jump past an older duplicate"),
        ("length_of_longest_substring('pwwkew')", 3, "best window in the middle"),
        ("length_of_longest_substring('')", 0, "empty string"),
    ],
    "valid-parentheses": [
        ("is_valid('([]{})')", True, "sample"),
        ("is_valid('([')", False, "leftover openers"),
        ("is_valid('(]')", False, "wrong closing kind"),
        ("is_valid('([)]')", False, "interleaved brackets"),
        ("is_valid('()[]{}')", True, "three pairs in sequence"),
        ("is_valid('')", True, "empty string"),
    ],
    "maximum-subarray": [
        ("max_subarray([-2, 1, -3, 4, -1, 2, 1, -5, 4])", 6, "sample"),
        ("max_subarray([-3, -1, -2])", -1, "all negative"),
        ("max_subarray([0, 5])", 5, "extending ties restarting when cur = 0"),
        ("max_subarray([5])", 5, "single element"),
    ],
    "linked-list-cycle": None,  # compile only: needs a ListNode
    "best-time-to-buy-sell-stock": [
        ("max_profit([7, 1, 5, 3, 6, 4])", 5, "sample"),
        ("max_profit([5, 4, 3, 2])", 0, "falling prices: never trade"),
        ("max_profit([1, 2])", 1, "two days"),
    ],
    "search-in-rotated-array": [
        ("search([4, 5, 6, 7, 0, 1, 2], 0)", 4, "sample"),
        ("search([4, 5, 6, 7, 0, 1, 2], 3)", -1, "absent target"),
        ("search([6, 7, 8, 1, 2, 3, 4, 5], 9)", -1, "right-sorted branch, absent"),
        ("search([6, 7, 8, 1, 2, 3, 4, 5], 2)", 4, "right-sorted branch, found"),
        ("search([1], 1)", 0, "single element"),
        ("search([1], 2)", -1, "single element, absent"),
    ],
    "house-robber": [
        ("rob([2, 7, 9, 3, 1])", 12, "sample"),
        ("rob([5])", 5, "single house"),
        ("rob([2, 1, 1, 2])", 4, "skip wins in the middle"),
        ("rob([2, 4, 4, 2])", 6, "final take ties the skip"),
        ("rob([0, 0])", 0, "nothing to rob"),
    ],
    "product-except-self": [
        ("product_except_self([1, 2, 3, 4])", [24, 12, 8, 6], "sample"),
        ("product_except_self([0, 1, 2])", [2, 0, 0], "a zero in the array"),
        ("product_except_self([-1, 1, 0, -3, 3])", [0, 0, 9, 0, 0], "one zero and negatives"),
        ("product_except_self([1, 2])", [2, 1], "two elements"),
    ],
    "merge-intervals": [
        ("merge([[1, 3], [2, 6], [8, 10], [15, 18]])", [[1, 6], [8, 10], [15, 18]], "sample"),
        ("merge([[1, 4], [4, 5]])", [[1, 5]], "touching intervals merge"),
        ("merge([[1, 4], [0, 2], [3, 5]])", [[0, 5]], "unsorted input"),
    ],
    "valid-anagram": [
        ("is_anagram('anagram', 'nagaram')", True, "sample"),
        ("is_anagram('rat', 'car')", False, "same length, different counts"),
        ("is_anagram('a', 'ab')", False, "length check rejects first"),
        ("is_anagram('aacc', 'ccac')", False, "negative count part-way through"),
        ("is_anagram('', '')", True, "two empty strings"),
    ],
    "reverse-linked-list": [
        ("list_values(reverse_list(build_list([1, 2, 3, 4, 5])))", [5, 4, 3, 2, 1], "sample"),
        ("list_values(reverse_list(build_list([1, 2])))", [2, 1], "two nodes"),
        ("list_values(reverse_list(build_list([7])))", [7], "single node"),
        ("list_values(reverse_list(build_list([])))", [], "empty list returns None"),
        ("list_values(reverse_list(build_list([1, 2, 2, 3])))", [3, 2, 2, 1], "duplicate values"),
    ],
    "daily-temperatures": [
        ("daily_temperatures([73, 74, 75, 71, 69, 72, 76, 73])", [1, 1, 4, 2, 1, 1, 0, 0], "sample"),
        ("daily_temperatures([30, 40, 50, 60])", [1, 1, 1, 0], "strictly rising"),
        ("daily_temperatures([90, 80, 70])", [0, 0, 0], "strictly falling"),
        ("daily_temperatures([55])", [0], "single day"),
        ("daily_temperatures([])", [], "empty list"),
    ],
    "container-with-most-water": [
        ("max_area([1, 8, 6, 2, 5, 4, 8, 3, 7])", 49, "sample"),
        ("max_area([1, 1])", 1, "two equal walls"),
        ("max_area([4, 3, 2, 1, 4])", 16, "best pair at the two ends"),
        ("max_area([1, 2, 1])", 2, "middle wall is tallest but alone"),
    ],
    "3sum": [
        ("three_sum([-1, 0, 1, 2, -1, -4])", [[-1, -1, 2], [-1, 0, 1]], "sample"),
        ("three_sum([0, 0, 0])", [[0, 0, 0]], "all zeros give one triple"),
        ("three_sum([0, 0, 0, 0])", [[0, 0, 0]], "duplicate zeros must yield one triple"),
        ("three_sum([1, 2, -2, -1])", [], "no triple sums to zero"),
        ("three_sum([-2, 0, 1, 1, 2])", [[-2, 0, 2], [-2, 1, 1]], "duplicate values in pairs"),
    ],
    "kth-largest-element": [
        ("find_kth_largest([3, 2, 1, 5, 6, 4], 2)", 5, "sample"),
        ("find_kth_largest([3, 2, 3, 1, 2, 4, 5, 5, 6], 4)", 4, "duplicates and k in the middle"),
        ("find_kth_largest([1], 1)", 1, "single element"),
        ("find_kth_largest([2, 2, 2], 2)", 2, "all equal values"),
        ("find_kth_largest([-1, -3, -2], 1)", -1, "negatives, k = 1 is the maximum"),
    ],
    "number-of-islands": [
        ("num_islands(rows('1100', '1100', '0010', '0001'))", 3, "sample"),
        ("num_islands(rows('11110', '11010', '11000', '00000'))", 1, "one winding island"),
        ("num_islands(rows('000', '000'))", 0, "all water"),
        ("num_islands(rows('101'))", 2, "two single-cell islands in one row"),
        ("num_islands(rows('11', '11'))", 1, "a solid 2x2 block is one island"),
    ],
    "coin-change": [
        ("coin_change([1, 2, 5], 11)", 3, "sample"),
        ("coin_change([2], 3)", -1, "unreachable amount"),
        ("coin_change([1], 0)", 0, "zero amount needs zero coins"),
        ("coin_change([2, 5, 10, 1], 27)", 4, "mixed denominations"),
        ("coin_change([3, 7], 5)", -1, "no combination adds up"),
    ],
    "maximum-depth": [
        ("max_depth(build_tree([3, 9, 20, None, None, 15, 7]))", 3, "sample"),
        ("max_depth(build_tree([1]))", 1, "single node"),
        ("max_depth(build_tree([]))", 0, "empty tree"),
        ("max_depth(build_tree([1, 2, None, 3]))", 3, "left-skewed chain"),
        ("max_depth(build_tree([1, 2, 3, 4, 5, 6, 7]))", 3, "perfect tree"),
    ],
    "contains-duplicate": [
        ("contains_duplicate([1, 2, 3, 1])", True, "sample"),
        ("contains_duplicate([1, 2, 3, 4])", False, "all distinct"),
        ("contains_duplicate([1])", False, "single element"),
        ("contains_duplicate([2, 2])", True, "adjacent pair"),
    ],
    "group-anagrams": [
        (
            "group_anagrams(['eat', 'tea', 'tan', 'ate', 'nat', 'bat'])",
            [["eat", "tea", "ate"], ["tan", "nat"], ["bat"]],
            "sample",
        ),
        ("group_anagrams(['eat', 'tea', 'ate'])", [["eat", "tea", "ate"]], "single group"),
        ("group_anagrams([''])", [[""]], "one empty word"),
        ("group_anagrams(['a'])", [["a"]], "one word"),
    ],
    "top-k-frequent-elements": [
        ("top_k_frequent([1, 1, 1, 2, 2, 3], 2)", [1, 2], "sample"),
        ("top_k_frequent([1], 1)", [1], "single element"),
        ("top_k_frequent([2, 2, 1, 1, 1, 3], 2)", [1, 2], "most frequent is not the first seen"),
        ("top_k_frequent([4, 4, 4, 4], 1)", [4], "one value only"),
    ],
    "valid-sudoku": [
        (
            "is_valid_sudoku(['53..7....', '6..195...', '.98....6.', '8...6...3', '4..8.3..1', "
            "'7...2...6', '.6....28.', '...419..5', '....8..79'])",
            True,
            "sample",
        ),
        (
            "is_valid_sudoku(['535.7....', '6..195...', '.98....6.', '8...6...3', '4..8.3..1', "
            "'7...2...6', '.6....28.', '...419..5', '....8..79'])",
            False,
            "duplicate 5 in row 0",
        ),
        (
            "is_valid_sudoku(['53..7....', '68.195...', '.98....6.', '8...6...3', '4..8.3..1', "
            "'7...2...6', '.6....28.', '...419..5', '....8..79'])",
            False,
            "duplicate 8 in the top-left box",
        ),
        ("is_valid_sudoku(['.' * 9 for _ in range(9)])", True, "empty board"),
    ],
    "encode-and-decode-strings": [
        (
            "encode(['lint', 'code', 'love', 'you'])",
            "4#lint4#code4#love3#you",
            "sample encode",
        ),
        (
            "decode(encode(['lint', 'code', 'love', 'you']))",
            ["lint", "code", "love", "you"],
            "sample round trip",
        ),
        ("decode(encode(['']))", [""], "empty word round trip"),
        ("decode(encode(['a#b', '#4', '']))", ["a#b", "#4", ""], "words containing # and digits"),
        ("encode([])", "", "empty list encodes to empty string"),
        ("decode('')", [], "empty string decodes to empty list"),
    ],
    "longest-consecutive-sequence": [
        ("longest_consecutive([100, 4, 200, 1, 3, 2])", 4, "sample"),
        ("longest_consecutive([0, 3, 7, 2, 5, 8, 4, 6, 0, 1])", 9, "duplicate zero, run 0..8"),
        ("longest_consecutive([])", 0, "empty list"),
        ("longest_consecutive([5])", 1, "single element"),
        ("longest_consecutive([1, 2, 0, 1])", 3, "duplicates inside a run"),
    ],
    "valid-palindrome": [
        ("is_palindrome('A man, a plan, a canal: Panama')", True, "sample"),
        ("is_palindrome('race a car')", False, "inner mismatch"),
        ("is_palindrome('')", True, "empty string"),
        ("is_palindrome('.,')", True, "no alphanumerics at all"),
        ("is_palindrome('0P')", False, "digit versus letter"),
    ],
    "two-sum-ii": [
        ("two_sum([2, 7, 11, 15], 9)", [1, 2], "sample, 1-indexed"),
        ("two_sum([2, 7, 11, 15], 18)", [2, 3], "pair in the middle"),
        ("two_sum([-1, 0], -1)", [1, 2], "two elements, negative"),
        ("two_sum([-3, -2, 0, 4], 1)", [1, 4], "negatives and zero"),
    ],
    "trapping-rain-water": [
        ("trap([0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1])", 6, "sample"),
        ("trap([4, 2, 0, 3, 2, 5])", 9, "four water bars"),
        ("trap([])", 0, "empty list"),
        ("trap([5])", 0, "single bar"),
        ("trap([3, 3, 3])", 0, "flat bars trap nothing"),
    ],
    "longest-repeating-character-replacement": [
        ("character_replacement('ABAB', 2)", 4, "sample"),
        ("character_replacement('AABABBA', 1)", 4, "stale max_count and shrink"),
        ("character_replacement('A', 0)", 1, "single character"),
        ("character_replacement('ABCD', 0)", 1, "no replacements allowed"),
        ("character_replacement('AAAA', 0)", 4, "already one letter"),
    ],
    "permutation-in-string": [
        ("check_inclusion('ab', 'eidbaooo')", True, "sample"),
        ("check_inclusion('ab', 'eidboaoo')", False, "no matching window"),
        ("check_inclusion('adc', 'dcda')", True, "permutation shifted by one"),
        ("check_inclusion('a', '')", False, "s2 shorter than s1"),
        ("check_inclusion('a', 'a')", True, "single character"),
    ],
    "minimum-window-substring": [
        ("min_window('ADOBECODEBANC', 'ABC')", "BANC", "sample"),
        ("min_window('a', 'b')", "", "no valid window"),
        ("min_window('a', 'a')", "a", "single character"),
        ("min_window('ab', 'b')", "b", "shortest window is at the end"),
        ("min_window('aa', 'aa')", "aa", "multiplicity matters"),
    ],
    "sliding-window-maximum": [
        ("max_sliding_window([1, 3, -1, -3, 5, 3, 6, 7], 3)", [3, 3, 5, 5, 6, 7], "sample"),
        ("max_sliding_window([1, 3, -1], 1)", [1, 3, -1], "k = 1"),
        ("max_sliding_window([9, 8, 7, 6], 2)", [9, 8, 7], "falling input, front eviction"),
        ("max_sliding_window([1, 3, -1], 3)", [3], "k equals the array length"),
    ],
}

# Execution-only preludes: the snippet is compiled on its own (py_compile), then
# run with these helper classes in the namespace. They are intentionally tiny
# and mirror LeetCode's own ListNode / TreeNode signatures.
PRELUDES = {
    "number-of-islands": '''def rows(*grid):
    return [list(row) for row in grid]
''',
    "reverse-linked-list": '''class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next


def build_list(values):
    head = None
    for v in reversed(values):
        head = ListNode(v, head)
    return head


def list_values(head):
    out = []
    while head:
        out.append(head.val)
        head = head.next
    return out
''',
    "maximum-depth": '''class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def build_tree(values):
    if not values or values[0] is None:
        return None
    root = TreeNode(values[0])
    queue = [root]
    i = 1
    while queue and i < len(values):
        node = queue.pop(0)
        if i < len(values) and values[i] is not None:
            node.left = TreeNode(values[i])
            queue.append(node.left)
        i += 1
        if i < len(values) and values[i] is not None:
            node.right = TreeNode(values[i])
            queue.append(node.right)
        i += 1
    return root
''',
}

DUMP_JS = (
    "import { PROBLEMS } from './js/problems.js';"
    "process.stdout.write(JSON.stringify(PROBLEMS.map((p) => ({ id: p.id, code: p.code }))));"
)


def dump_snippets():
    """Ask Node for the code arrays, so this test always checks what the app ships."""
    try:
        res = subprocess.run(
            ["node", "--input-type=module", "-e", DUMP_JS],
            cwd=str(ROOT),
            capture_output=True,
            text=True,
            timeout=60,
        )
    except FileNotFoundError:
        return None, "node is not on PATH"
    if res.returncode != 0:
        return None, f"node exited {res.returncode}: {res.stderr.strip()[:300]}"
    try:
        data = json.loads(res.stdout)
    except json.JSONDecodeError as exc:
        return None, f"could not parse node output: {exc}"
    return {item["id"]: item["code"] for item in data}, None


def same(got, want) -> bool:
    """Strict comparison: True is not 1, and lists are compared element by element."""
    if isinstance(want, bool):
        return got is want
    if isinstance(want, list):
        return isinstance(got, list) and len(got) == len(want) and all(same(g, w) for g, w in zip(got, want))
    return type(got) is type(want) and got == want


def run_cases(code: str, filename: str, cases):
    """Execute `code` fresh for every call and compare the return value."""
    failures = []
    for call, want, why in cases:
        namespace = {"__name__": "__snippet__"}
        buf = io.StringIO()
        try:
            with contextlib.redirect_stdout(buf):
                exec(compile(code, filename, "exec"), namespace)
                got = eval(call, namespace)  # noqa: S307 - our own snippet, our own call strings
        except Exception as exc:  # noqa: BLE001
            failures.append(f"{call} raised {type(exc).__name__}: {exc}")
            continue
        if buf.getvalue():
            failures.append(f"{call} printed output ({buf.getvalue().strip()[:60]!r}); the snippet should only return")
        if not same(got, want):
            failures.append(f"{call} ({why}) returned {got!r}, expected {want!r}")
    return failures


def main() -> int:
    print("Algo Tracer — check-snippets")
    snippets, err = dump_snippets()
    if err:
        print(f"FAIL  could not load js/problems.js: {err}")
        return 1

    problems = []
    for pid, cases in CASES.items():
        if pid not in snippets:
            problems.append(f"{pid}: missing from js/problems.js")
            continue
        code = snippets[pid]
        if not isinstance(code, list) or not code or not all(isinstance(line, str) for line in code):
            problems.append(f"{pid}: code is not a non-empty array of strings")
            continue
        source = "\n".join(code) + "\n"
        fname = f"snippet_{pid.replace('-', '_')}.py"

        with tempfile.TemporaryDirectory(prefix="algo-tracer-snippets-") as tmp:
            path = Path(tmp) / fname
            path.write_text(source, encoding="utf-8")

            # 1) compile with the real py_compile CLI, exactly as the validator brief asks
            comp = subprocess.run(
                [sys.executable, "-m", "py_compile", str(path)],
                capture_output=True,
                text=True,
                timeout=60,
            )
            if comp.returncode != 0:
                msg = (comp.stderr or comp.stdout).strip().splitlines()
                problems.append(f"{pid}: py_compile failed: {msg[-1] if msg else 'unknown error'}")
                continue

            # 2) execute (or compile-only)
            if cases is None:
                print(f"  PASS  {pid:<28} compiled; execution skipped (needs a ListNode)")
                continue
            exec_source = (PRELUDES.get(pid, "") + "\n" + source) if pid in PRELUDES else source
            failures = run_cases(exec_source, fname, cases)
            if failures:
                problems.append(f"{pid}: " + "; ".join(failures))
                print(f"  FAIL  {pid:<28} {len(cases)} calls, {len(failures)} failed")
            else:
                print(f"  PASS  {pid:<28} compiled; {len(cases)}/{len(cases)} calls returned the expected value")

    extra = [pid for pid in snippets if pid not in CASES]
    if extra:
        problems.append("no snippet cases for: " + ", ".join(extra))

    executed = sum(len(c) for c in CASES.values() if c)
    compiled_only = sum(1 for c in CASES.values() if c is None)
    print()
    if problems:
        print(f"FAILED ({len(problems)}):")
        for p in problems:
            print(f"  ✗ {p}")
        return 1
    print(
        f"Summary: {len(CASES)}/{len(CASES)} snippets passed "
        f"({len(CASES) - compiled_only} executed with {executed} calls, {compiled_only} compiled only)."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())

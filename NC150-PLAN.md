# NC150 Plan — the roadmap to the full NeetCode 150

This is the canonical manifest for expanding Algo Tracer from its current set of traced problems to the complete **NeetCode 150**. It is the single source of truth for what is built, what is in flight, and what is still to come. Every problem below carries a status mark; every section carries a progress count; the batches define who builds what, and in what order.

- **Source:** the ["NeetCode 150"](https://neetcode.io/practice) list on neetcode.io — the current 18-section list, 150 problems. Section order and problem selection below follow that list exactly: sections are not re-ordered and no variants are swapped in.
- **Current state:** 32 of 150 traced · 118 planned across 11 remaining build batches (B–L).

**Legend**

- `✅ traced` — the problem has a player page in the app (animated stage, Python walkthrough, narration) and has passed verification.
- `🚧 in current round` — being worked on right now in the build round that is in flight.
- `⬜ planned (batch letter)` — not started yet; the letter names the build batch (A–L) that will pick it up.

## Build batches

The 118 untraced problems are split into 11 remaining batches (B–L), sequenced along the NeetCode section order. Each batch owns every problem line marked with its letter in the checklist below — the letter on the ⬜ is the contract.

| Batch | NC sections covered | New problems | Status |
|:-----:|---------------------|-------------:|--------|
| A | 1–3 · Arrays & Hashing, Two Pointers, Sliding Window | 13 | ✅ done — all 13 traced |
| B | 4–5 · Stack, Binary Search | 11 | planned |
| C | 6 · Linked List | 9 | planned |
| D | 7 · Trees | 14 | planned |
| E | 8–9 · Tries, Heap / Priority Queue | 9 | planned |
| F | 10 · Backtracking | 9 | planned |
| G | 11 · Graphs | 12 | planned |
| H | 12 · Advanced Graphs | 6 | planned |
| I | 13 · 1-D DP | 10 | planned |
| J | 14 · 2-D DP | 11 | planned |
| K | 15–16 · Greedy, Intervals | 12 | planned |
| L | 17–18 · Math & Geometry, Bit Manipulation | 15 | planned |

**Totals:** 118 new problems across the 11 remaining batches, on top of the 32 already traced = **150**.

## The 150-problem checklist

One line per problem, in the format: status · LC number · slug · Title · difficulty (· `premium` where the LeetCode problem is paywalled). Planned lines carry their batch letter on the ⬜.

### 1. Arrays & Hashing

**9/9 traced**

- ✅ 217 · contains-duplicate · Contains Duplicate · Easy
- ✅ 242 · valid-anagram · Valid Anagram · Easy
- ✅ 1 · two-sum · Two Sum · Easy
- ✅ 49 · group-anagrams · Group Anagrams · Medium
- ✅ 347 · top-k-frequent-elements · Top K Frequent Elements · Medium
- ✅ 238 · product-of-array-except-self · Product of Array Except Self · Medium
- ✅ 36 · valid-sudoku · Valid Sudoku · Medium
- ✅ 271 · encode-and-decode-strings · Encode and Decode Strings · Medium · premium
- ✅ 128 · longest-consecutive-sequence · Longest Consecutive Sequence · Medium

### 2. Two Pointers

**5/5 traced**

- ✅ 125 · valid-palindrome · Valid Palindrome · Easy
- ✅ 167 · two-sum-ii-input-array-is-sorted · Two Sum II Input Array Is Sorted · Medium
- ✅ 15 · 3sum · 3Sum · Medium
- ✅ 11 · container-with-most-water · Container With Most Water · Medium
- ✅ 42 · trapping-rain-water · Trapping Rain Water · Hard

### 3. Sliding Window

**6/6 traced**

- ✅ 121 · best-time-to-buy-and-sell-stock · Best Time to Buy and Sell Stock · Easy
- ✅ 3 · longest-substring-without-repeating-characters · Longest Substring Without Repeating Characters · Medium
- ✅ 424 · longest-repeating-character-replacement · Longest Repeating Character Replacement · Medium
- ✅ 567 · permutation-in-string · Permutation in String · Medium
- ✅ 76 · minimum-window-substring · Minimum Window Substring · Hard
- ✅ 239 · sliding-window-maximum · Sliding Window Maximum · Hard

### 4. Stack

**2/7 traced**

- ✅ 20 · valid-parentheses · Valid Parentheses · Easy
- ⬜B 155 · min-stack · Min Stack · Medium
- ⬜B 150 · evaluate-reverse-polish-notation · Evaluate Reverse Polish Notation · Medium
- ⬜B 22 · generate-parentheses · Generate Parentheses · Medium
- ✅ 739 · daily-temperatures · Daily Temperatures · Medium
- ⬜B 853 · car-fleet · Car Fleet · Medium
- ⬜B 84 · largest-rectangle-in-histogram · Largest Rectangle in Histogram · Hard

### 5. Binary Search

**1/7 traced**

- ⬜B 704 · binary-search · Binary Search · Easy
- ⬜B 74 · search-a-2d-matrix · Search a 2D Matrix · Medium
- ⬜B 875 · koko-eating-bananas · Koko Eating Bananas · Medium
- ✅ 33 · search-in-rotated-sorted-array · Search in Rotated Sorted Array · Medium
- ⬜B 153 · find-minimum-in-rotated-sorted-array · Find Minimum in Rotated Sorted Array · Medium
- ⬜B 981 · time-based-key-value-store · Time Based Key-Value Store · Medium
- ⬜B 4 · median-of-two-sorted-arrays · Median of Two Sorted Arrays · Hard

### 6. Linked List

**2/11 traced**

- ✅ 206 · reverse-linked-list · Reverse Linked List · Easy
- ⬜C 21 · merge-two-sorted-lists · Merge Two Sorted Lists · Easy
- ⬜C 143 · reorder-list · Reorder List · Medium
- ⬜C 19 · remove-nth-node-from-end-of-list · Remove Nth Node From End of List · Medium
- ⬜C 138 · copy-list-with-random-pointer · Copy List With Random Pointer · Medium
- ⬜C 2 · add-two-numbers · Add Two Numbers · Medium
- ✅ 141 · linked-list-cycle · Linked List Cycle · Easy
- ⬜C 287 · find-the-duplicate-number · Find the Duplicate Number · Medium
- ⬜C 146 · lru-cache · LRU Cache · Medium
- ⬜C 23 · merge-k-sorted-lists · Merge K Sorted Lists · Hard
- ⬜C 25 · reverse-nodes-in-k-group · Reverse Nodes in K-Group · Hard

### 7. Trees

**1/15 traced**

- ⬜D 226 · invert-binary-tree · Invert Binary Tree · Easy
- ✅ 104 · maximum-depth-of-binary-tree · Maximum Depth of Binary Tree · Easy
- ⬜D 543 · diameter-of-binary-tree · Diameter of Binary Tree · Easy
- ⬜D 110 · balanced-binary-tree · Balanced Binary Tree · Easy
- ⬜D 100 · same-tree · Same Tree · Easy
- ⬜D 572 · subtree-of-another-tree · Subtree of Another Tree · Easy
- ⬜D 235 · lowest-common-ancestor-of-a-bst · Lowest Common Ancestor of a BST · Medium
- ⬜D 102 · binary-tree-level-order-traversal · Binary Tree Level Order Traversal · Medium
- ⬜D 199 · binary-tree-right-side-view · Binary Tree Right Side View · Medium
- ⬜D 1448 · count-good-nodes-in-binary-tree · Count Good Nodes in Binary Tree · Medium
- ⬜D 98 · validate-binary-search-tree · Validate Binary Search Tree · Medium
- ⬜D 230 · kth-smallest-element-in-a-bst · Kth Smallest Element in a BST · Medium
- ⬜D 105 · construct-binary-tree-from-preorder-and-inorder · Construct Binary Tree from Preorder and Inorder Traversal · Medium
- ⬜D 124 · binary-tree-maximum-path-sum · Binary Tree Maximum Path Sum · Hard
- ⬜D 297 · serialize-and-deserialize-binary-tree · Serialize and Deserialize Binary Tree · Hard

### 8. Tries

**0/3 traced**

- ⬜E 208 · implement-trie-prefix-tree · Implement Trie (Prefix Tree) · Medium
- ⬜E 211 · design-add-and-search-words-data-structure · Design Add and Search Words Data Structure · Medium
- ⬜E 212 · word-search-ii · Word Search II · Hard

### 9. Heap / Priority Queue

**1/7 traced**

- ⬜E 703 · kth-largest-element-in-a-stream · Kth Largest Element in a Stream · Easy
- ⬜E 1046 · last-stone-weight · Last Stone Weight · Easy
- ⬜E 973 · k-closest-points-to-origin · K Closest Points to Origin · Medium
- ✅ 215 · kth-largest-element-in-an-array · Kth Largest Element in an Array · Medium
- ⬜E 621 · task-scheduler · Task Scheduler · Medium
- ⬜E 355 · design-twitter · Design Twitter · Medium
- ⬜E 295 · find-median-from-data-stream · Find Median from Data Stream · Hard

### 10. Backtracking

**0/9 traced**

- ⬜F 78 · subsets · Subsets · Medium
- ⬜F 39 · combination-sum · Combination Sum · Medium
- ⬜F 46 · permutations · Permutations · Medium
- ⬜F 90 · subsets-ii · Subsets II · Medium
- ⬜F 40 · combination-sum-ii · Combination Sum II · Medium
- ⬜F 79 · word-search · Word Search · Medium
- ⬜F 131 · palindrome-partitioning · Palindrome Partitioning · Medium
- ⬜F 17 · letter-combinations-of-a-phone-number · Letter Combinations of a Phone Number · Medium
- ⬜F 51 · n-queens · N-Queens · Hard

### 11. Graphs

**1/13 traced**

- ✅ 200 · number-of-islands · Number of Islands · Medium
- ⬜G 133 · clone-graph · Clone Graph · Medium
- ⬜G 695 · max-area-of-island · Max Area of Island · Medium
- ⬜G 417 · pacific-atlantic-water-flow · Pacific Atlantic Water Flow · Medium
- ⬜G 130 · surrounded-regions · Surrounded Regions · Medium
- ⬜G 994 · rotting-oranges · Rotting Oranges · Medium
- ⬜G 286 · walls-and-gates · Walls and Gates · Medium · premium
- ⬜G 207 · course-schedule · Course Schedule · Medium
- ⬜G 210 · course-schedule-ii · Course Schedule II · Medium
- ⬜G 684 · redundant-connection · Redundant Connection · Medium
- ⬜G 323 · number-of-connected-components · Number of Connected Components · Medium · premium
- ⬜G 261 · graph-valid-tree · Graph Valid Tree · Medium · premium
- ⬜G 127 · word-ladder · Word Ladder · Hard

### 12. Advanced Graphs

**0/6 traced**

- ⬜H 332 · reconstruct-itinerary · Reconstruct Itinerary · Medium
- ⬜H 1584 · min-cost-to-connect-all-points · Min Cost to Connect All Points · Medium
- ⬜H 743 · network-delay-time · Network Delay Time · Medium
- ⬜H 778 · swim-in-rising-water · Swim in Rising Water · Hard
- ⬜H 269 · alien-dictionary · Alien Dictionary · Hard · premium
- ⬜H 787 · cheapest-flights-within-k-stops · Cheapest Flights Within K Stops · Medium

### 13. 1-D DP

**2/12 traced**

- ⬜I 70 · climbing-stairs · Climbing Stairs · Easy
- ⬜I 746 · min-cost-climbing-stairs · Min Cost Climbing Stairs · Easy
- ✅ 198 · house-robber · House Robber · Medium
- ⬜I 213 · house-robber-ii · House Robber II · Medium
- ⬜I 5 · longest-palindromic-substring · Longest Palindromic Substring · Medium
- ⬜I 647 · palindromic-substrings · Palindromic Substrings · Medium
- ⬜I 91 · decode-ways · Decode Ways · Medium
- ✅ 322 · coin-change · Coin Change · Medium
- ⬜I 152 · maximum-product-subarray · Maximum Product Subarray · Medium
- ⬜I 139 · word-break · Word Break · Medium
- ⬜I 300 · longest-increasing-subsequence · Longest Increasing Subsequence · Medium
- ⬜I 416 · partition-equal-subset-sum · Partition Equal Subset Sum · Medium

### 14. 2-D DP

**0/11 traced**

- ⬜J 62 · unique-paths · Unique Paths · Medium
- ⬜J 1143 · longest-common-subsequence · Longest Common Subsequence · Medium
- ⬜J 309 · best-time-to-buy-and-sell-stock-with-cooldown · Best Time to Buy and Sell Stock with Cooldown · Medium
- ⬜J 518 · coin-change-ii · Coin Change II · Medium
- ⬜J 494 · target-sum · Target Sum · Medium
- ⬜J 97 · interleaving-string · Interleaving String · Medium
- ⬜J 329 · longest-increasing-path-in-a-matrix · Longest Increasing Path in a Matrix · Hard
- ⬜J 115 · distinct-subsequences · Distinct Subsequences · Hard
- ⬜J 72 · edit-distance · Edit Distance · Medium
- ⬜J 312 · burst-balloons · Burst Balloons · Hard
- ⬜J 10 · regular-expression-matching · Regular Expression Matching · Hard

### 15. Greedy

**1/8 traced**

- ✅ 53 · maximum-subarray · Maximum Subarray · Medium
- ⬜K 55 · jump-game · Jump Game · Medium
- ⬜K 45 · jump-game-ii · Jump Game II · Medium
- ⬜K 134 · gas-station · Gas Station · Medium
- ⬜K 846 · hand-of-straights · Hand of Straights · Medium
- ⬜K 1899 · merge-triplets-to-form-target-triplet · Merge Triplets to Form Target Triplet · Medium
- ⬜K 763 · partition-labels · Partition Labels · Medium
- ⬜K 678 · valid-parenthesis-string · Valid Parenthesis String · Medium

### 16. Intervals

**1/6 traced**

- ⬜K 57 · insert-interval · Insert Interval · Medium
- ✅ 56 · merge-intervals · Merge Intervals · Medium
- ⬜K 435 · non-overlapping-intervals · Non-overlapping Intervals · Medium
- ⬜K 252 · meeting-rooms · Meeting Rooms · Easy · premium
- ⬜K 253 · meeting-rooms-ii · Meeting Rooms II · Medium · premium
- ⬜K 1851 · minimum-interval-to-include-each-query · Minimum Interval to Include Each Query · Hard

### 17. Math & Geometry

**0/8 traced**

- ⬜L 48 · rotate-image · Rotate Image · Medium
- ⬜L 54 · spiral-matrix · Spiral Matrix · Medium
- ⬜L 73 · set-matrix-zeroes · Set Matrix Zeroes · Medium
- ⬜L 202 · happy-number · Happy Number · Easy
- ⬜L 66 · plus-one · Plus One · Easy
- ⬜L 50 · pow-x-n · Pow(x, n) · Medium
- ⬜L 43 · multiply-strings · Multiply Strings · Medium
- ⬜L 2013 · detect-squares · Detect Squares · Medium

### 18. Bit Manipulation

**0/7 traced**

- ⬜L 136 · single-number · Single Number · Easy
- ⬜L 191 · number-of-1-bits · Number of 1 Bits · Easy
- ⬜L 338 · counting-bits · Counting Bits · Easy
- ⬜L 190 · reverse-bits · Reverse Bits · Easy
- ⬜L 268 · missing-number · Missing Number · Easy
- ⬜L 371 · sum-of-two-integers · Sum of Two Integers · Medium
- ⬜L 7 · reverse-integer · Reverse Integer · Medium

## Keeping this manifest current

Coverage status moves in one direction only, and only on verification. As each batch's developer finishes a problem — the player page renders, every frame steps correctly, and the problem's tests pass — they flip that problem's line in this file from ⬜ to ✅ (a problem actively being built in the current round may briefly show 🚧). A batch is done when every one of its lines is ✅, and the next batch starts only then. The section progress lines (`**n/m traced**`) and the totals in the batch table are updated in the same edit.

The app is its own progress report: the sidebar shows per-section progress counts — traced / total for each of the 18 sections — so the running UI doubles as a live check against this manifest. The two should always agree; if they drift, reconcile them in the same change that caused the drift.

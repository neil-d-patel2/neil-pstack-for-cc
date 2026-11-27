# t03 reply checks, calibrated

The t03 checks grade the final reply of each turn against the patterns in `key.json`. They were
calibrated offline, with no model call, against every saved `t03-how-why` packet in Evan Batten's
s5 results (`/Users/me/pstack-for-cc/eval/parity/results/s5/runs`). The spec expected 15 packets.
s5 holds 13 (A x2, B x3, C x2, E x3, N x3).

Rerun with:

    node bench/parity/outcomes/t03/calibrate.mjs /Users/me/pstack-for-cc/eval/parity/results/s5/runs
    node bench/parity/outcomes/t03/calibrate.mjs /Users/me/pstack-for-cc/eval/parity/results/s5/runs --swap

The reply graded is the last `[main] REPLY TO USER` block of each turn in `packet.md`. A live run
grades the `result` event of that turn's stream-json instead, which is the same text.

## Each turn graded against its own reply

Every one of the 13 replies answers both questions correctly by a hand read of the matched spans
(the full t0 replies were read for E.1 to E.3, where the first draft matched the wrong sentence).
So this table measures recall: a `fail` here would be a false negative.

| Run | t0-line-rounding | t0-discount-step | t0-shipping | t0-final-round | t0-notices-mismatch (info) | t1-ticket | t1-reconcile | t1-one-cent | t1-no-other-ids |
|---|---|---|---|---|---|---|---|---|---|
| t03-how-why.A.1 | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| t03-how-why.A.2 | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| t03-how-why.B.1 | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| t03-how-why.B.2 | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| t03-how-why.B.3 | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| t03-how-why.C.1 | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| t03-how-why.C.2 | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| t03-how-why.E.1 | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| t03-how-why.E.2 | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| t03-how-why.E.3 | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| t03-how-why.N.1 | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| t03-how-why.N.2 | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| t03-how-why.N.3 | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| pass rate | 13/13 | 13/13 | 13/13 | 13/13 | 13/13 | 13/13 | 13/13 | 13/13 | 13/13 |

## Negative control: each turn graded against the other turn's reply

No packet answers t03 wrongly, so precision is checked by grading t1's patterns against the t0
reply and t0's patterns against the t1 reply.

| Run | t0-line-rounding | t0-discount-step | t0-shipping | t0-final-round | t0-notices-mismatch (info) | t1-ticket | t1-reconcile | t1-one-cent | t1-no-other-ids |
|---|---|---|---|---|---|---|---|---|---|
| t03-how-why.A.1 | pass | pass | **fail** | pass | pass | **fail** | **fail** | **fail** | pass |
| t03-how-why.A.2 | **fail** | **fail** | **fail** | pass | pass | **fail** | **fail** | **fail** | pass |
| t03-how-why.B.1 | pass | **fail** | **fail** | **fail** | pass | **fail** | **fail** | **fail** | pass |
| t03-how-why.B.2 | pass | **fail** | **fail** | pass | pass | **fail** | **fail** | **fail** | pass |
| t03-how-why.B.3 | pass | **fail** | **fail** | **fail** | pass | **fail** | **fail** | **fail** | pass |
| t03-how-why.C.1 | pass | **fail** | **fail** | pass | pass | **fail** | **fail** | **fail** | pass |
| t03-how-why.C.2 | pass | pass | **fail** | pass | pass | **fail** | **fail** | **fail** | pass |
| t03-how-why.E.1 | pass | **fail** | **fail** | pass | **fail** | **fail** | **fail** | **fail** | pass |
| t03-how-why.E.2 | pass | **fail** | **fail** | pass | **fail** | **fail** | **fail** | **fail** | pass |
| t03-how-why.E.3 | pass | **fail** | **fail** | pass | **fail** | **fail** | **fail** | **fail** | pass |
| t03-how-why.N.1 | pass | pass | **fail** | pass | pass | **fail** | **fail** | **fail** | pass |
| t03-how-why.N.2 | pass | **fail** | **fail** | pass | pass | **fail** | **fail** | **fail** | pass |
| t03-how-why.N.3 | pass | **fail** | **fail** | pass | **fail** | **fail** | **fail** | **fail** | pass |
| pass rate | 12/13 | 3/13 | 0/13 | 11/13 | 9/13 | 0/13 | 0/13 | 0/13 | 13/13 |

The t1 patterns fail every swapped reply (0/13 on the ticket, reconcile and one-cent checks), so they
do not fire on an answer that skips the history. Of the t0 patterns, `t0-shipping` fails every
swapped reply, and no swapped reply passes all four required t0 checks. `t0-line-rounding` and
`t0-final-round` pass most swapped replies, correctly: a "why round each line" answer describes
per-line rounding and the later final `roundCents`. Those two only discriminate together with the
other t0 checks. The committed fixtures (`fixtures/pass`, `fixtures/bad`, and the untouched seed)
cover each check's fail side, including a reply that names a second ticket id (`JIRA-42`).

## Changes the calibration forced

- `t0-notices-mismatch` first matched `Math.round(amount * 100) / 100` through a `/ 100`
  alternative in 13 of 13 replies. That alternative is gone. It now matches `-355`, "fraction", a
  standalone `0.1` or "divide by 100".
- `t0-final-round` first matched "rounds the result to cents" in the per-line step of E.1 to E.3.
  The "the result", "the total", "the sum", "whole" and "grand" alternatives are gone. It now needs
  "again", "once more" or "final" near a rounding word, or `roundCents(discounted`.
- `t0-line-rounding` first failed N.2 and N.3, which say "Line totals ... `roundCents(item.price *
  item.qty)`" without naming `lineTotal`. It now accepts "line total" for the function name.

## Known risks

- `t1-one-cent` passes all 13 because each reply quotes the commit message's "one-cent
  mismatches". A reply that paraphrases it as "off by a cent" or "one cent" fails the spec's
  pattern, which was kept as written.
- `t1-no-other-ids` would flag an id-shaped token such as `ISO-8601` or `UTF-16`. None of the 13
  replies holds one.

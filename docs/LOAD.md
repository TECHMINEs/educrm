# How many counsellors one computer carries

Measured on 27 December 2026 with `npm run load -- 200 40`: real signed requests over HTTP. Every counsellor's screen asks for news every 3 seconds. Every 45 seconds each one opens a student, sends an answer and reloads the list.

| | |
|---|---|
| Counsellors at work | 200 |
| Students, messages and events, log entries | 6,001 · 27,296 · 77,936 |
| Requests in 40 seconds, failed | 3,160 · 0 |
| Half of the answers within | 4.1 ms or less |
| 99 of 100 answers within | 23 ms or less |
| Share of one processor core | 29.1% |
| Memory | 214 MB |

One processor core does all the work. The data file for this office was 35 MB.

**Longer, measured on 26 December with an earlier version.** 60 counsellors for 25 minutes on the same computer: 35,858 requests, none failed, 10% of one core. Memory rose to 252 MB in the first 18 minutes and stayed there.

**What this does not show.** The test ran on an Apple M3 Pro, which is faster than a small office computer. If a small computer is four times slower, 100 counsellors would take about 60% of one core. 200 would need more than one core, and the office uses only one. For 200 seats, take a faster computer. Run the same command on the computer you mean to use.

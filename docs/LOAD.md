# How many counsellors one computer carries

Measured on 26 December 2026 with `npm run load -- 200 40`: real signed requests over HTTP. Every counsellor's screen asks for news every 3 seconds. Every 45 seconds each one opens a student, sends an answer and reloads the list.

| | |
|---|---|
| Counsellors at work | 200 |
| Students, messages and events, log entries | 6,001 · 25,277 · 81,379 |
| Requests in 40 seconds, failed | 3,147 · 0 |
| Half of the answers within | 4.2 ms or less |
| 99 of 100 answers within | 14.4 ms or less |
| Share of one processor core | 25% |
| Memory | 163 MB |

One processor core does all the work. The data file for this office was 31 MB.

**What this does not show.** The test ran on an Apple M3 Pro, which is faster than a small office computer. If a small computer is four times slower, 200 counsellors would still fit on one core, just. For 100 seats there is room to spare. Run the same command on the computer you mean to use.

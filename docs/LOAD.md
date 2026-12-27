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

**Longer, measured on 27 December.** 60 counsellors for 25 minutes on the same computer: 35,840 requests, 9.9% of one core, 271 MB of memory at the end. 51 messages were refused for want of consent. 251 more were refused because the file was closed; the tool still counted them as failed then. A shorter run after that, with these counted apart, had no failure.

**What this does not show.** The test ran on an Apple M3 Pro, which is faster than a small office computer. If a small computer is four times slower, 100 counsellors would take about 60% of one core. 200 would need more than one core, and the office uses only one. For 200 seats, take a faster computer. Run the same command on the computer you mean to use.

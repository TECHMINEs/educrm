# Cost of one counsellor seat a month

**What it takes to run EduCRM, 100 seats**

| | A computer the office already has | A new small computer |
|---|---|---|
| Computer, over 3 years | ₹0 | ₹952.75 |
| Backup drive, over 3 years | ₹111.11 | ₹111.11 |
| Electricity, day and night | ₹204.40 | ₹87.60 |
| Letterbox on the free plan, licences | ₹0 | ₹0 |
| **One seat a month** | **₹3.16** | **₹11.51** |

The figure for the contest is **₹3.16**: 100 seats, a computer that is there already, the free plan. The [Excel sheet](EduCRM-cost-per-seat.xlsx) has every price, source and formula. In the demo, as manager on the page *Channels*, every assumption can be changed. The prices of hardware and power are assumptions, not offers.

| Seats | Computer already there | New computer |
|---|---|---|
| 10 | ₹31.55 | ₹115.15 |
| 25 | ₹12.62 | ₹46.06 |
| 50 | ₹6.31 | ₹23.03 |
| 100 | ₹3.16 | ₹11.51 |
| 200 | ₹1.58 | ₹5.76 |

200 seats on one computer were [measured](LOAD.md), on a fast one.

**Messages and calls come on top**, for one busy counsellor, before GST:

| | With calls, SMS and marketing messages | Together with the ₹3.16 |
|---|---|---|
| Every WhatsApp answer is charged at ₹0.115 | ₹923.83 | ₹926.99 |
| WhatsApp answers within a day are free | ₹835.28 | ₹838.44 |

Sources disagree on whether answers within a day of the student's message still are free since October 2026, so both are here. The number of messages and the price of a call minute are assumptions.

**The free plan has a limit.** Cloudflare allows 100,000 requests a day. The office asks for letters every 2 seconds while something is going on, every 5 when it is quiet and every 30 while it is closed. An office with quiet nights comes to about 18,000 a day; news arriving around the clock would make it 43,200. Thirty students with an open, quiet chat for eight hours add about 58,000, so a very busy day can go over the limit. A page in the background doesn't ask. This is worked out, not measured. Above the limit, new letters are refused until the next day. The paid plan is $5 a month, about ₹5 more for each of 100 seats. It has to be chosen; it doesn't start by itself.

**Not included:** staff time, setup, training and support, the internet line, the rent of the phone number, registering SMS texts (DLT), and GST.

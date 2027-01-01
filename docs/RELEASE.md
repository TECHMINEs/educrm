# Evidence for this version

**Which one:** the office edition, published on 1 January 2027. The one before it is `d217797` of 28 December 2026. Results below are from 30 December 2026 on one Mac (Apple M3 Pro, Node 24.24, Chrome). They hold for that computer and that day; run the commands again on yours.

**Decision about using it with real students:** open. It belongs to whoever is responsible for the office, and to whoever holds the rights to the code.

## Shown to work, with made-up data

| What | How to see it again | Result |
|---|---|---|
| Every rule of the office | `npm test` | 347 passed, none skipped |
| Types, the three builds, these documents | `npm run check`, `npm run build`, `npm run build:training`, `npm run build:demo`, `npm run docs` | passed |
| **A first day in the real office**, from an empty folder over its own https | `npm run first-day` | 14 checks passed: set up, a team, a course, a counsellor, a wrong password, a visitor, a note, a document, a stage, a new password; covered while the server was gone, everything there after its restart; no name readable in the files on the disk; no word of training anywhere |
| **The packed programs** | `npm run app-check -- <folder>` | 24 checks passed: the office starts without a browser warning, a desk shows the same security code, another certificate at the same address doesn't open, the page can't reach the program's own functions, a killed office opens again by itself and the page keeps what was being written, the guides and the letterbox's keys are in it, and on a second folder the office comes back from its backup: a wrong key is refused in a sentence, the manager signs in as before, nothing is sent yet |
| **Office computer and desk**, two running programs | by a script, once | the manager makes a code, the desk registers with it, a counsellor signs in there and enters a visitor, the manager sees the visitor at once; after *Block* the desk shows nothing. The camera opens only for the office's own page, tried with a made-up picture |
| What a person sees at the desk | `npm run desk` | 54 checks passed: lists and Back, replies, imports, days off, passing on, applications, both apps, a shared phone |
| A student's form to the counsellor's answer, a photo, a video call | `npm run whole-way` | 11 passed, two real browsers, made-up camera |
| Every button on every page, three roles, three window sizes | by a script, twice: 260 presses, and 247 after the corrections | the first time one fault, corrected: *In short* could not be closed while *Details* stood beside it |
| A lost disk | `npm run drill` | 12 passed; a STOP, a deletion and a blocked computer from after the copy still held; nothing went out before a manager agreed |
| 100 counsellors at the same time, 3,003 students | `npm run load -- 100 25` | no failures. Half of the answers within 7 ms, 99 of 100 within 29 ms, while other checks ran on the same computer |
| 27 screens, light, dark and on a phone | axe-core, rules of WCAG 2.2 A and AA that a program can check | no fault found |

## Corrected in this version

| Fault | Seen again in |
|---|---|
| The student's form opened, and could be sent, without the college's name or key | `tests/enquiry.test.ts`, and in a browser |
| A half-typed number for a way that nobody ticked any more blocked the form; it would also have left the page | `tests/enquiry.test.ts`, `npm run whole-way` |
| Words typed while the form was on its way disappeared | in a browser: nothing can be edited meanwhile |
| Whoever chose email only read "Not yet" for ever | in a browser |
| The time of the first question moved after 60 messages | in a browser |
| A message that had not left was gone after a reload, without a word | in a browser: the page asks first |
| A note lost what was typed while it was being saved | `tests/enquiry.test.ts`, and in a browser with a slow server |
| A line that hung looked fresh | in a browser: old after ten seconds, and *Look now* |
| "Too many" looked like "nobody knows" and invited to try at once | `tests/enquiry.test.ts`, and in a browser |
| Full storage after a successful sending looked like a failure | in a browser |
| A second request for the same paper stayed hidden; another paper opened the button again | `tests/enquiry.test.ts`, `tests/upgrade.test.ts`, and in a browser, also while a photo was still on its way |
| After a restore on another computer nobody could get in; a wrong key answered with a fault of the program | `tests/since.test.ts`, `npm run app-check` |
| Managers of a real office could start simulated attacks, which wrote into the real log | `tests/gates.test.ts` |

## Corrected in the version before, each with a test that failed first

| Fault | Test |
|---|---|
| A list kept the filter before while the address said another | `tools/desk.ts`, *lists* |
| *In short* did nothing for a short case; *Check the answer* led to the general settings | `tools/desk.ts`, *reply* and *lists* |
| Two questions under one name counted as one; an answer on its way counted as open | `tests/desk.test.ts` |
| Handovers by a person counted as done by the office | `tests/desk.test.ts` |
| The only student with an offer was missing among 301 quiet ones; 8 of 11 late students without saying so | `tests/desk.test.ts` |
| An old fee went out after the approved one had changed | `tests/desk.test.ts`, `tools/desk.ts` |
| Another file for a list left the first one ready to be brought in; whole addresses in the preview; people without a usable contact were taken in | `tests/list.test.ts`, `tools/desk.ts` |
| A STOP was forgotten when a copy was brought back | `tests/since.test.ts`, `npm run drill` |
| Ending a chat was hidden, and a copied tab stayed open | `tools/desk.ts`, *student* |
| Names stood on the screen for a moment when a window came back | `tools/desk.ts`, *apps* |
| Nonsense to two open addresses gave a fault | `tests/desk.test.ts` |

## Only simulated

WhatsApp, calls, SMS, email and their receipts; the camera in the video call; every university and its figures; every student.

## Not shown

- A real provider, a real phone, Windows, Android, a slow office computer, a strict network.
- The program on a second computer: the desk that joined the office ran on the same Mac. The recipe for Windows has never been run.
- That the window stays black on screenshots. The system is asked for it; it was not tried with every tool.
- Screen readers, tried by somebody who uses one. A program finds only part of what is wrong.
- The Hindi of the new screens, read by somebody other than its author.
- Somebody new doing the work. Five tasks are ready: answer only the hostel question and say what is still owed; cover for a colleague who is ill; find why many students get no fee; decide what to do when a message may or may not have arrived; leave a shared phone ready for the next person. Count mistakes before seconds.
- Whether any of this leads to more students. Nothing here says so.

## What stops a pilot

A wrong person sees a file. A STOP is ignored. A message goes out twice. A copy can't be brought back. The rights to the code are not settled. One of these is enough.

## Going back

`git switch --detach d217797` brings the version before, and it can read the data. What it doesn't show is still there. If Settings were saved with it in between, switch on *Universities* and passing on again. After real work with this version, repair forwards.

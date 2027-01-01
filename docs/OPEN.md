# What was found, and what is still open

A second code review of an earlier revision, not a professional audit, reported faults in how drafts, ages, consent, closed files and joined files were handled. Each one was reproduced, corrected and got a test in [tests/audit.test.ts](../tests/audit.test.ts).

## Corrected

| Fault | Now |
|---|---|
| A note for the office could come back as a message to the student; "tomorrow" could become "now" | Notes and messages are kept apart. A message keeps its receiver, way, file and hour. If that way has closed, it says "Draft paused. Confirm who should receive it." Everything goes when somebody locks or is signed out |
| "I am 18. STOP ALL" noted the age and missed the STOP | Only a message that is nothing but the answer counts as an age. Every STOP and every wish about data counts. An older START never undoes a newer STOP. Each decision is kept |
| "I turn 18 next month" made an adult | Unclear words leave the age unknown. An answer counts only on the channel where the question went out |
| Unknown age was treated as adult | The form asks for the age, the desk can leave it open. Messages to many and studies of what works take only those known to be 18 or older |
| A closed file could still send | Checked again before every attempt. Closing stops what waits. Only a copy of the data or a notice of a breach still goes out |
| Joining two files could send a message to another number and lose a plan | What waits stops. Stage, plan and documents are kept, a no stays a no, two different ages need a team lead |
| "Answered", "done" and the 72 hours could be wrong | An answer counts when a provider has taken it, a copy is done when it has left, the 72 hours never move |
| A message that the office failed to save was thrown away | It stays in the letterbox and is tried again. After five times it is kept in the office, locked |

## Corrected on 27 December 2026

The last review named fourteen points. Each one was reproduced first. Then it was corrected and got a test in [tests/final.test.ts](../tests/final.test.ts).

| Fault | Now |
|---|---|
| Two screens could get the same six-character code, and then one couldn't sign in | Seven characters, given out once, with a new try if one is taken |
| Lists and hints showed students without a note of who was in them | Every list, every hint at a second file and every comparison of two files is written down with the students in it. A report says so if such a note is damaged |
| "Remind me in 15 minutes" moved the appointment itself | Only the reminder moves |
| An appointment could be planned from a question that was never sent, or without a yes | An offer has a state: written, on its way, offered, agreed, declined, unclear. Planning needs a yes in the conversation or somebody who heard it on the phone, with their name |
| "Yes, 11 is fine" and half sentences closed questions that nobody had answered | A question closes when the reply holds the answer and a provider has taken it. Until then it says "on its way". The counsellor can overrule it, question by question |
| Fees of a past year were still offered. A cost that somebody had rewritten still counted as approved | Fees have a year and a last day. After that EduCRM offers to ask, and names no figure. A changed cost is marked before it goes out |
| Sent, arrived and waiting were one figure | Three figures. A message that a provider refused costs nothing |
| A message could go out twice when the server stopped at the wrong moment | It is never repeated by itself. It says that nobody knows whether it arrived |
| A form could ask for an answer by email without an address | Refused in the page and in the office |
| A timeline ended at 200 entries | "Earlier messages" goes back to the first |
| A copy that was put back sent its old messages at once | Nothing goes out until a manager has compared the copy with the providers and says so |
| The price of a seat differed from the sheet for other sizes than 100 | The same formula, to the paisa, at 10, 25, 50, 100 and 200 seats |
| A computer that lost the office showed the last file for half a minute | Covered after about three seconds, and after twelve when the server hangs. What was being written is still there afterwards |

A second look at these corrections found fourteen more faults, for example a yes to 4:30 that counted for the offered 11:15, or a draft that stayed in the box when the next student was opened. They are corrected as well. Those in the rules of the office have tests in the same file; those in the screens were tried in a browser.

## Corrected on the evening of 27 December 2026

One more review looked at what the office still owes a student after a reply. Its points were reproduced first. Those in the rules have tests in [tests/owed.test.ts](../tests/owed.test.ts); those in the screens were tried in a browser.

| Fault | Now |
|---|---|
| Two questions in one sentence, "Fees kitni hai aur hostel hai kya?", were kept as one | Each is followed by itself. The words that ask are marked in the conversation. "The hostel fee" stays one question, and "no hostel, only the fees" asks for the fees |
| A question that nobody could sort closed together with the one beside it | It stays open as "Another question" |
| The fee of the MBA also closed the question about the BCA, by hand and in the reply by night | A question about fees or about who may apply carries its course. One answer can name several. The application stays what it was, and the screen says so |
| "Yes" and then "please postpone" still counted as a yes. So did a yes to 11:15 at night, or on another day | Only a yes to the very time that was sent, with nothing after it that takes it back |
| When somebody changed the time in the offered words by hand, the one that was kept free was planned | Such words offer nothing. The kept time is free again, and whoever sent them is told |
| A comparison of two courses could go out the wrong way round, "₹25,000 more" for less | It is refused. If the direction isn't clear, it counts as the counsellor's own words |
| "बीसीए की फीस" was answered with the fee of the course in the application, because a course was known only in Latin letters | बीसीए, एमबीए, बी.कॉम and बी टेक are known as well |
| A suggested or chosen text could take the place of what somebody had begun to write | EduCRM asks first. What is written while a message is still leaving stays as well |
| On a phone, *In short* opened above the visible part, as if nothing had happened | It comes into view, and on low screens the suggested answer takes one line meanwhile |
| In a quick search, Enter could open the student of the search before | It waits for the list that belongs to the words, and every line shows the student's number |
| On a slow line, the chat could send twice or lose the next message | One number for each message, sent in order. If nobody knows whether it arrived, it says so, and the office takes it only once |
| "Usual wait" didn't say that nights and Sundays are in it | It says how it is counted, and how much of it fell into office hours |

## Found by our own tests after that, and corrected

Written as a counsellor who wants to cheat, as families who write the way they speak, and as a school list that nobody has tidied. Tests: [tests/stray.test.ts](../tests/stray.test.ts), [tests/heard.test.ts](../tests/heard.test.ts), [tests/week.test.ts](../tests/week.test.ts), [tests/thread.test.ts](../tests/thread.test.ts).

| Fault | Now |
|---|---|
| A counsellor could send a student a bank account of their own, or a link to any page | Stopped before it goes out, and the manager sees it. The college's own website and account are entered in Settings |
| A link written into a student's name would have gone out with an automatic greeting | Refused, and the manager sees it |
| "My gmail is asha.v22", "98100 and ends with 12345" went out | Stopped as well |
| "2 January at 3:30" was offered as today, "on the 31st" as tomorrow, "साढ़े चार बजे" as nothing | Dates, also over New Year, hours in words, "in 15 minutes" and "between 4 and 5" are read as they are meant |
| "STOPP" and "leave me alone" ended nothing | The first is a STOP, the second ends every way |
| "mba" or "Bachelor of Computer Applications" in a list was no course of the college, so there was no fee and no fitting counsellor. "hindi" gave English answers | One form for courses, cities, languages and names, on every channel |
| An email in the form of Gmail in Hindi or of Outlook brought our own questions back as the student's, and an answer below the quote was lost | Only what they wrote is read, above, below or between the quotes. When nothing is left, everything stays |
| "I want to apply" was no topic at all, and "interested in taking admission" was read as "not interested" | *How to apply* has its own approved answer in two languages, found by a rule |
| Every "thank you" after an answer put the student back into the waiting list | Thanks close a talk when nothing is open. After a question of ours, "ok" is a yes and keeps waiting |
| A portal that writes "Mobile" or "Phone Number" instead of "mobile" lost the whole lead | Capitals, spaces and the usual other names are understood |
| A contact card on WhatsApp was lost, and a 👍 came as "Sent a reaction" | The card is there with its number hidden, to be saved as the parent's. Files, places and signs say what they are |
| In a list, the parent's number could be taken for the student's when its column came first | Columns about the family are left out. The first lines are shown before anything is brought in |
| "sharma riya", "btech gurgaon" and "1024" found nobody | Words in any order, courses, old and new names of cities, and the number of the file. A phone number still finds nobody, on purpose |

## The last review before the release

Ten points, reproduced first. Tests: [tests/release.test.ts](../tests/release.test.ts).

| Fault | Now |
|---|---|
| While the office was on hold after a backup, a student's own page could still change | Nothing changes there. Afterwards only the newest state goes, and only to those who still agree |
| An offered time that was taken back could be confirmed by a yes to the next message | An offer belongs to one message. It goes out only while the time is free, the office is open then, and nobody has changed it |
| A line that broke after sending could lead to a second message. An unreadable receipt counted as sent | Only what certainly never left is tried again. Otherwise it says that nobody knows |
| A delivery that was reported after a failure left the question open | It closes what it answered, and nothing newer |
| In a cost of a year, two amounts could be swapped or the year changed, and it still counted as approved | Each amount has to stand beside its own name, with the right year |
| Whoever came back after their counsellor had left had nobody, and no place in the queue | They get somebody who works here, and what was open waits again. A counsellor who becomes a lead hands on their students |
| Sharing out could give two families the same hour | A colleague who is free then comes first. Where nobody is, the reason says so |
| When a file was given to a colleague, the old desk still showed the name and the unsent words | Everything of it goes from that desk |
| "Yes" closed a question about a sum or a day | A sum needs a sum, a day needs a day, and each course its own figure |
| An old window could undo a newer decision about a document. A receipt could count as the marksheet that was asked for | A decision belongs to the photo that was seen. A newer photo asks to be looked at |

New with it: **Deadline rescue** shows which families still wait for something before a deadline that a manager has set. It sends nothing, closes nothing and guesses no deadline ([tests/rescue.test.ts](../tests/rescue.test.ts)). In the practice office the deadline is made up, and it says so.

## Channels: what was really tried

| Channel | Tried | Not tried |
|---|---|---|
| Web form and chat | Whole way, in two real browsers | On Cloudflare with real visitors |
| Video | Two browsers on one computer, made-up camera | Strict networks. No relay (TURN) is included |
| Walk-in | Whole way | |
| WhatsApp | Made-up messages with a right and a wrong signature | A paid account, approved templates |
| Calls | Made-up news in the three shapes that Exotel documents | A real call, its length and price |
| SMS | Registered texts, made-up messages | A paid account. No delivery reports are read |
| Email | Made-up messages | A real mailbox, returned mail |

In the public demo, everything except the rules and screens is simulated.

## Open

**Security and law**
- Nobody outside has tested the security of the running system, and no lawyer has read the consent texts.
- What leads a student away is found by rules. "Add me on Facebook", a hint in a photo or a word on the phone is not. A link that is really the college's has to be entered in Settings first.
- A registered computer is a browser with its own key. The key doesn't prove that nobody has tampered with the computer.
- If a computer loses the office while somebody looks at it, its screen is covered after about three seconds, not at once.
- Photos and voice messages can't be masked. Opening one is logged. Call recordings behave the same way: spoken details cannot be auto-masked, the browser plays a spoken notice and allows opt-out, known minors without parental consent are refused, and live transcript depends on browser speech support and permissions, and in Chrome it sends the sound to Google.
- An age is what somebody said. It isn't proven.
- After a backup is restored, refusals and deletions of the last 15 days are entered again by themselves, from a small locked file beside the copies. What came in or went out after the copy is lost, and only its number is known: it has to be compared with the providers. If somebody came after the copy and then refused, the office is told how many there are, not who. Tested with made-up data on one computer, not after a real broken disk.
- Counts of "listed" students in a breach report begin with this version. Older entries say only that a list was seen.

- A list of leads is covered in the preview. The file itself stays on the computer until somebody deletes it.
- A yes for a university is what a counsellor writes down. EduCRM doesn't prove it, and hands nothing over itself.

**Applying at several universities** (new, off by default)
- Only made-up universities were tried. Whether an office may advise for a real one, and what its rules say, has to be settled with that university.
- There are no seats, no payments and no commissions in it, on purpose.
- The steps for online and distance courses name the ABC ID and the DEB ID. Whether a course needs them is for the office to check with the UGC for each intake.
- An application has one next step at a time. Documents belong to the student and not to one application; which ones were there on the day of handing in is kept with the permission.
- If nobody has filled in a room or other charges, the comparison says so. It can't know what else a university asks for.

**Passing on and days off** (new)
- The timer looks only at students who never had an answer. Whether 15 minutes is right was not measured in an office.
- Days off are planned by a team lead or a manager. Nobody can ask for them in EduCRM.

**The program** (new)
- The recipe for Windows has never been run. On the Mac it ran with a packer that was already there; a fresh `npm install --prefix app` downloads it and was not tried. The program for Mac was tried on one Mac, for chips from Apple only.
- It is signed for the computer that packed it. Another Mac refuses the first start until somebody allows it in the system settings, or until a developer's certificate from Apple stands in the recipe.
- It doesn't update itself. The new one is put in the place of the old one; the records and the key stay where they are.
- The window asks the system to stay black on screenshots. Some tools ignore that, and nothing stops a camera. The code on the edge of the screen is still the answer to a photo.
- A desk trusts one certificate. If the office computer makes a new one, two weeks before two years are over, each desk asks to compare the code again.

**The student's page** (new)
- Words that could not be sent are not stored anywhere, because the phone may be shared. The page asks before it is closed, and not every phone shows that question.

**Sending**
- If the server stops between handing over a message and noting it, nobody knows whether it arrived. EduCRM says so and doesn't send it again.
- The letterbox on Cloudflare's free plan takes 100,000 requests a day. By calculation, not measured: an office with nine open hours and quiet nights asks about 18,000 times a day, and with news around the clock 43,200 times. An open, quiet chat asks about 240 times an hour. Thirty chats open for eight hours are about 58,000, so a very busy day can go over the limit. Then messages wait until the next day, or the college takes the paid plan.
- When a provider doesn't answer in time, EduCRM doesn't try again by itself. A person has to look whether it arrived.
- Messages to many leave in groups of at most 60 every ten seconds, not evenly spread.
- Late WhatsApp messages use one template in one language.

**Work and figures**
- A student can be enrolled with documents missing. EduCRM says how many, and leaves the decision to the college.
- On Reports, the first answer of a file is counted for whoever has the file now. The page says so.
- Whether *Deadline rescue* leads to more applications was not measured.
- Which questions a message asks and which of them a reply answers is a proposal of the reader. It can be wrong, above all in long or unusual sentences; the counsellor sees it above the box and changes it with a click.
- A course is known by its name in the price list and its usual spellings. "The computer one" is not recognised.
- Questions are followed from this version on. In an older office only what is unanswered at the update is taken over.
- Every call and visit is taken to last equally long, 15 minutes unless the manager changes it. Holidays are known as soon as the manager enters them. Lunch breaks are not known.
- The cost of a year has tuition and one kind of room, for one year of study. Other charges and scholarships are not in it.
- A document is asked for again for one of five fixed reasons. The first photo stays in the timeline.
- Possible double files are searched among 50 with the same course and city.
- "Patterns in applications" shows what goes together, not what causes what.
- In an office that used an earlier version, how far a student got is read from the timeline once.
- Costs on the page Channels are estimates from the price list, not from the provider's bill.

**Found on phones, and corrected on 27 December**
- The guided story stopped at its fifth of eight steps, because the small desk in it hid the button that the story presses.
- *Be the student* opened the student's phone far below the list. Now the phone and the CRM take turns.
- With the keyboard open, the first press on *Send* was lost on an iPhone. The page moved before the press arrived.

**Not tried**
- Both apps on a real phone, an installed window on Windows, and what the overview of windows shows there.
- Somebody new at the work. The tasks are written down, and nobody has been watched yet.
- Windows, Android, real phones, and a small office computer. The load was measured on an Apple M3 Pro.
- A phone's own keyboard was tried on a simulated iPhone only.

**The two remaining lines of the review's own checks.** They hand the office a form that allows only email but holds no address, and one that allows only video. The office rightly finds no way to answer. The form no longer lets a student send either; it asks for the address, or for a way to receive the link.

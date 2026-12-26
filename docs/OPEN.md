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
- A registered computer is a browser with its own key. The key doesn't prove that nobody has tampered with the computer.
- If a computer loses the office, its screen is covered after half a minute, not at once.
- Photos and voice messages can't be masked. Opening one is logged.
- An age is what somebody said. It isn't proven.
- After a backup is restored, a STOP or a deletion that came later has to be entered again by hand.
- Counts of "listed" students in a breach report begin with this version. Older entries say only that a list was seen.

**Sending**
- If the server stops between handing over a message and noting it, that message can go out twice.
- When a provider doesn't answer in time, EduCRM doesn't try again by itself. A person has to look whether it arrived.
- Messages to many leave in groups of at most 60 every ten seconds, not evenly spread.
- Late WhatsApp messages use one template in one language.

**Work and figures**
- Which questions a reply answers is a proposal of the reader. It can be wrong; the counsellor sees it above the box and changes it with a click.
- Questions are followed from this version on. In an older office only what is unanswered at the update is taken over.
- Every call and visit is taken to last equally long, 15 minutes unless the manager changes it. Breaks and holidays are not known.
- The cost of a year has tuition and one kind of room. Other charges, scholarships and other years are not in it.
- A document is asked for again for one of five fixed reasons. The first photo stays in the timeline.
- A timeline shows the last 200 entries. There is no button for older ones.
- Possible double files are searched among 50 with the same course and city.
- "Patterns in applications" shows what goes together, not what causes what.
- In an office that used an earlier version, how far a student got is read from the timeline once.
- Costs on the page Channels are estimates from the price list, not from the provider's bill.

**Not tried**
- Windows, real phones, and a small office computer. The load was measured on an Apple M3 Pro.
- The last changes were tried in Chrome only.

**The two remaining lines of the review's own checks.** They hand the office a form that allows only email but holds no address, and one that allows only video. The office rightly finds no way to answer. The form no longer lets a student send either; it asks for the address, or for a way to receive the link.

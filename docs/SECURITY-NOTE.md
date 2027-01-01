# EduCRM security note

**The idea.** Student records are stored on one computer in the office and opened only on registered computers there. That computer accepts nothing from the internet. It calls out to collect messages from a letterbox that holds only locked copies. A message to a student leaves through the provider that carries it.

**Who gets in.** Every request passes five gates, in this order. Refusals are logged, and a flood of them is summed up.

| Gate | How | Stops |
|---|---|---|
| Office network | Address of the connection itself. Forwarded addresses are never read | Home, cafés, mobile data |
| Registered computer | Each browser makes its own key, marked non-exportable, and signs every request: method, address, time, one-time number and content | Personal phones, stolen passwords and cookies, copied or changed requests |
| Person | Password (scrypt), five tries at each computer, lock after a 10-minute pause (a call keeps it open, 40 minutes at most), sign-in tied to one computer | Guessing, borrowed sign-ins |
| Role | Counsellor, team lead, manager | Reaching another role's tools |
| Own students | Checked for every student, with the same answer for "not yours" and "doesn't exist". Ten refusals in ten minutes sign the person out | Trying numbers one by one |

**What people see.** Contacts are masked on the server, so the full number never reaches the screen. Numbers and emails are also hidden inside messages: digits, words, emoji, Hindi, Hinglish, or split over several messages. The same check stops a counsellor from sending a private number or account to a student, a link that isn't the college's, or another bank account for the fee. Nobody can uncover a number, not even a manager: a counsellor who hears a new one types it in, and EduCRM says whether it fits.

**What can't be done.** No export exists for anyone. Lists show 25 names without contacts. In an hour, a counsellor can open 60 files and see 150 names; a lead or manager 120 files and 200 or 250 names. More raises an alarm.

**What is kept.** Names, contacts, messages, photos and plans are encrypted with AES-256-GCM, each tied to its record. Numbers are matched by a keyed fingerprint. The key is kept apart from the data. A locked backup is made every day and fourteen are kept; a second drive has to be set up for a copy that survives a broken disk. Course, city and stage stay readable in the file.

**The log.** Every opened student, every list with who stood in it, and every refusal, at the office's own time. Each entry is sealed with the one before it, so a change shows, and where. Cutting off the end shows too. Write the day's seal down elsewhere to protect it from someone who holds server and key.

**The law (DPDP Rules 2025).** The rules on notice, security and breaches apply from 13 May 2027. EduCRM is built towards them; whether a college keeps them is more than software. Rule 6's points on encryption and masking, access control, logs, backups and one-year logs are built in. Contracts with providers are for the college to sign. Consent is kept for each channel with every change, and STOP ends it, also for a message that is already waiting. Once a student is known to be under 18, nothing goes to them until a parent agrees, except one fixed question for a parent's number. An unknown age is never taken for an adult: such students get answers, but no message to many.

**Who is who.** Anyone can type a phone number into a form. A typed number that belongs to a known student joins the timeline and changes nothing else. A new chat or email gets no answers until a counsellor has checked it. After a breach, those affected and the Board have to be told without delay, and the Board gets the details within 72 hours. The privacy desk prepares the facts; the time runs from when the office learned of it and doesn't move.

**When somebody loses a file.** Once it is given to a colleague, its name, messages and unsent words disappear from the old desk within seconds. After a backup is brought back, later refusals and deletions are entered again from a locked file beside it, and nothing goes out until a manager has looked at what is still missing.

**Tested.** Automatic tests for every rule, among them tests for the faults that several code reviews found (none was a professional audit), twelve simulated break-ins in the break-in room, and a run with two real browsers from the student's form to the counsellor's answer.

**Limits, plainly.**
- A phone camera can photograph a screen. The photo shows masked contacts and a code that leads to the person, computer and time.
- Whoever holds both the server and the office key can read everything. An administrator with malware on a registered computer can act as that computer. Use disk encryption and separate the key.
- WhatsApp and phone companies see their own traffic. The letterbox sees a provider's message for the moment it takes to lock it.
- Number hiding works by rules, so a new trick can get through, and it can't read photos, voice messages or call recordings. Every look at a photo and every playback is logged. Recordings are kept encrypted in the office. The optional live transcript of a call uses the browser's own speech service, which in Chrome sends the sound to Google, so leave it off for real students.
- The WhatsApp, Exotel, MSG91 and email connections follow the providers' documents. They have not been used with paid accounts.
- If a computer loses the office, its screen is covered after about three seconds, or twelve if the server hangs. A window that nobody looks at is covered at once. What is still open: `docs/OPEN.md`.
- This note is not legal advice, and nobody outside has tested the running system.

The [PDF](EduCRM-security-note.pdf) is this note as it was handed in on 27 December 2026.

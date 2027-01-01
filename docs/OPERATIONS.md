# Running the office

For whoever looks after the computer that EduCRM runs on. Settings and providers are in [SETTINGS.md](SETTINGS.md). Practise all of this with made-up data first; nothing here needs a real student.

## Put it up

1. One computer that stays on, in the office network, with a locked disk, its own account and a room that can be closed. A second drive for the copies.
2. The easy way is the program *EduCRM Office*: [LAUNCH.md](LAUNCH.md), part 2. Then go on with 3. Without it: `npm ci`, `npm run build`, then `npm start`. Open the address that it shows on that computer, and enter the code from its window. The code works once and for ten minutes.
3. **The key.** The window names where the office key lies. Copy it to a third place, and write down who keeps it. Without it no copy can be opened, by nobody.
4. **The certificate.** EduCRM makes one for itself. Have it trusted on each office computer, or use one of your own. Never teach people to click a warning away. The program needs none of this: each desk compares the security code once and then opens only this office. If the certificate is ever made anew, the desks ask to compare again.
5. Set `secondBackup`, restart, and look at the page *Security* after a minute: it says when the last copy was made.
6. Register one computer, let one person work with made-up students for a day, and do the drill below. Only then bring in real ones.

`npm start` runs in a window. To start it with the computer, use the system's own way (launchd, systemd, Task Scheduler) with the same account and the same folder.

## Each morning, two minutes

| Look at | Good | Otherwise |
|---|---|---|
| *Security*: last backup | today or yesterday | the second drive is not plugged in, or the disk is full |
| *Security*: the log | check passed | don't repair anything. Keep the data folder as it is, and ask for help |
| *Channels*: when letters were last collected | a few seconds ago | the letterbox or the internet |
| *Overview*: answers that did not arrive | none | a provider refuses. The page *Channels* says what it said |

## When it breaks

| What | Do |
|---|---|
| Nobody can open EduCRM | Is the computer on, and in the network? Start it again. Nothing is lost: every step is written at once |
| It stopped in the middle of sending | After the restart, such a message reads *Nobody knows whether this arrived*. It is never sent again by itself. A person finds out and says so |
| The disk is full | EduCRM says that nothing was changed. Make room, then try again |
| A provider is down | It tries again after 1, 5, 15, 60 and 240 minutes, and then the student waits again, visibly |
| A computer or a phone is stolen | Block it under *Security*, *Computers*. Its session ends with the next request |
| The computer with the data is broken | The next part |

## Bring back a copy

Rehearse it: `npm run drill` does the whole thing with made-up students in a minute, and says at the end what it doesn't prove.

1. Take the broken computer off the network. Keep its disk.
2. On another computer: the same version of EduCRM, the office key at its place, and an empty data folder.
3. In the program: on the first page choose **Bring an office back from its backup**, then the newest copy and the key. Without the program: `npm start -- --restore <the newest educrm-….locked>`. The newest `educrm-since.locked` belongs beside the copy; if it is on another drive, put it there first, or add `--since <that folder>`. It prints what it entered again, and ends. Into a folder with data it restores nothing, and a wrong key changes nothing.
4. Put `settings.json` back. It is not in the copy, because it can hold passwords of providers.
5. **Open the office**, or `npm start`. Until messages are let go, each start gives a code for this new computer, because the old ones may not reach it. A manager registers it and signs in with the password from before. People can work, and **nothing is sent**. If the new computer has another address, each desk connects again, compares the security code and gets a new code from the manager.
6. On the page *Security*, read what was entered again, how many entries are missing, and how many decisions are about somebody who isn't in the copy. Compare with the providers: what came in since, what went out. Enter it.
7. Only then does a manager let messages go. Whatever was written before the copy comes back to its counsellor and is not sent by itself.
8. Write down when it broke, until when the copy knew, how long it took, and what had to be done by hand.

How much can be lost: messages and work since the last copy, at most six hours if the copies run. Refusals, deletions, wrong numbers, blocked computers and people who left: about ten seconds. These are the program's own intervals, not a promise; measure yours.

## A new version

1. Make a copy: restart EduCRM and wait until *Security* shows a new one.
2. Try the new version with that copy in another folder and on another port, with sending paused.
3. Put it up, open one file, send one message to yourself.
4. **Going back:** an older version ignores tables that it doesn't know, so it starts. Applications at universities and days off would then be invisible, not gone. After real work with the new version, repair forwards instead of going back.

## Who helps

Fill this in, and keep it beside the computer, not in this repository.

| | Name | How |
|---|---|---|
| Looks after the server | | |
| Keeps the key | | |
| Decides about privacy, also at night | | |
| Lets messages go after a restore | | |

| How bad | Example | How fast |
|---|---|---|
| Stop everything | somebody saw a stranger's file; a STOP was ignored; the log is broken | at once, any hour |
| Today | nobody can open EduCRM; a channel is down | within the shift |
| This week | a wrong word, a picture that doesn't fit | with the next version |

When you report something: the time, the page, the file number (S-…) and the code on the edge of the screen. Never a name, a number, a photo of a file, or a key.

## The end of it

Stop new entries on a day that was told before. Finish or hand over what is open, answer every request about personal data, end the providers' accounts, and take the letterbox off the internet. Agree in writing what the college keeps and for how long; EduCRM has no export on purpose, so plan that part with whoever is responsible for privacy. Then destroy the key: every copy becomes unreadable.

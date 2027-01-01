# EduCRM

An admissions CRM that lives inside the office. Calls, WhatsApp, SMS, email, web chat, video and walk-ins reach one timeline for each student. The records are stored and opened only in the office; a message to a student still travels through the provider that carries it.

There are two editions, built apart. The **office** starts empty and belongs to one college: `npm start`, or the program *EduCRM Office*. The **training office** is full of made-up students, with a tour and simulated attacks: `npm run practice`, or the program *EduCRM Training*.

![A counsellor's day: one order, and one reason for each student](docs/pictures/questions.png)

Ira asked three things on three channels. This reply answers one of them, and beside *Send* stands what stays open and what it costs. More pictures: [docs/PICTURES.md](docs/PICTURES.md).

**Status:** complete as a program, and not yet used by a real college. It began as an entry for TAWG Creatology's case in the NOVA '26 AI Hackathon, IIM Bangalore; the [version that was handed in](https://github.com/TECHMINEs/educrm/tree/d217797a3c18eb5a4394e987216ae63ebdce9c30) stays in the history. The [training office](https://techmines.github.io/educrm/) is online, with made-up students. Every provider connection is written from its documents and tested with made-up messages; none has carried a real one. Read [the way to the first real student](docs/LAUNCH.md) and [what is open](docs/OPEN.md) before you plan a pilot.

| You are | Read |
|---|---|
| a counsellor, team lead or manager | [The first shift](docs/STAFF.md) |
| a student or a parent | [Help, in English and Hindi](docs/STUDENT-HELP.md) |
| about to use it for real | [From here to the first real student](docs/LAUNCH.md) |
| looking after the server | [Running the office](docs/OPERATIONS.md), [settings](docs/SETTINGS.md) |
| responsible for privacy | [What goes where](docs/DATA-FLOW.md), [security note](docs/SECURITY-NOTE.md) |
| deciding about it | [Cost per seat](docs/COST.md), [what is open](docs/OPEN.md), [evidence for this version](docs/RELEASE.md), [the apps and why not more](docs/APPS.md) |
| building on it | [For developers](docs/DEVELOP.md), [what changed](CHANGELOG.md) |

| More | |
|---|---|
| Security note, one page | [docs/SECURITY-NOTE.md](docs/SECURITY-NOTE.md) · [PDF](docs/EduCRM-security-note.pdf) |
| Cost per seat | [docs/COST.md](docs/COST.md) · [Excel](docs/EduCRM-cost-per-seat.xlsx) |
| Load test | [docs/LOAD.md](docs/LOAD.md) |
| What was found and what is open | [docs/OPEN.md](docs/OPEN.md) |

**Which version is this?** The page carries the revision that it was built from in `data-revision` on its first element, for whoever looks after the server. Reloading the page starts the practice office afresh.

## Run it

You need [Node.js](https://nodejs.org) 20 or later. The version that the server runs on, Node 24, comes with `npm ci`, so the first install needs the internet.

```bash
git clone --depth 1 https://github.com/TECHMINEs/educrm.git
cd educrm
npm ci
npm run practice
```

Open http://localhost:4600 and type the code from the terminal to register your browser. Then pick a role. `npm run practice` fills the office with about 420 made-up students at the first start. That is the synthetic-data seed: [core/seed.ts](core/seed.ts), also on its own as `npm run seed`.

The practice office keeps what you do between two starts, and answers only on this computer. The public demo begins afresh with each reload. Neither is the real thing: `npm start` is.

| Command | What it does |
|---|---|
| `npm run check` and `npm test` | types, and every rule of the office |
| `npm run desk` | what a person sees, in a real browser: lists, replies, imports, handovers, applications, both apps, a shared phone (needs Chrome, and both builds) |
| `npm run first-day` | a first day in the real office, from an empty folder: set up, staff, a visitor, the server gone and back |
| `npm run whole-way` | a student's form, the letterbox, the office, the answer and a video call, in two real browsers |
| `npm run app` | packs the office as a program for this computer: [docs/LAUNCH.md](docs/LAUNCH.md) |
| `npm run drill` | a lost disk, and the office brought back from its copy |
| `npm run load -- 100 45` | 100 counsellors at work for 45 seconds |
| `npm run docs` | links, commands and button names in these documents |

## Use it in a real office

1. On the computer that stays on: `npm start`. Open the address it shows, https://localhost:4443, and fill in the page. It asks for your college, your name, a password and the office network.
2. Copy the office key that the window names to a safe place. Without it, no backup can be opened. EduCRM never starts on existing data without it, and says what is missing.
3. Follow *First steps* on the first page: staff, courses and answers, the computers at the counters.
4. Put up the letterbox on Cloudflare's free plan and connect your providers: [docs/SETTINGS.md](docs/SETTINGS.md).

## What it does

| For | |
|---|---|
| Counsellors | One list in the order in which to help: who stands at the desk, a missed appointment, an answer that never arrived, then the longest wait. One line in each file says what it needs now. Several questions of one student are followed one by one, also when they stand in one sentence or are about two courses: beside *Send* stands which of them this reply answers, and what stays open. *In short* shows the student’s way through the channels, a mark for every message and call that opens it. Two families can’t both be promised eleven o’clock, and only a yes to the time that was sent becomes an appointment. The cost of a year from approved fees, in English or Hindi, compared with another course. Suggested answers, documents with photos of marksheets, and one of them asked for again with the reason, calls and video through the office number, the caller’s file while the phone rings, the office’s own files, seven seconds to take a message back or a send time tomorrow, plans that come up at their time, the week with every call and visit, English or Hindi, `/` finds anything, and Ctrl with Enter alone works through the whole queue: take the answer, send, next |
| Team leads | New students who had no answer for some office minutes, and to whom they would go; days off, with what was agreed on them; which families still wait for something before a deadline that is close, with one thing to do for each, who is overloaded or away, a plan that shows who would get which student and why before one click shares them out, results of the team, one message to many students with the price and everyone who is left out |
| Managers | What needs a decision, then the office as a live picture, results for any time and course compared with the time before, office hours, registered SMS texts (DLT), staff, settings, lists of leads that say what would happen before anything is written, registered computers, what a seat costs under other assumptions, the log, the break-in room, the privacy desk |
| Students | A form and chat that lock every message in their own browser, STOP at any time, a parent's yes for those under 18. While the office is closed, one reply by itself that says when somebody will answer |

**One college, or many universities.** A switch in Settings turns EduCRM into the desk of an office that advises for several universities: offers with a source and a last day, up to three side by side in English or Hindi, several applications for one student that go on and end apart, and a yes of the family for each university before anything counts as handed over. It holds no seats and takes no money.

## How it is built

![Architecture](docs/architecture.svg)

| Folder | What is in it |
|---|---|
| `core/` | The office itself, without any web server: gates, gateway, hiding, log, allocation, roles. The same code runs on the office computer and in the browser demo |
| `core/channels/` | One reader and one writer for each provider. To change a provider, change its entry |
| `server/` | The program for the office computer: https, SQLite, keys, backup, collecting and sending |
| `letterbox/` | The relay on the internet and the student's page with form, chat and video |
| `web/` | The screens |
| `demo/` | Runs the office inside a browser tab, for the public demo |

**To build on it:** [docs/DEVELOP.md](docs/DEVELOP.md). **Where to start reading:** `enter()` in [core/office.ts](core/office.ts) is the gates, `receive()` is the gateway, and [core/words.ts](core/words.ts) holds the examples that the language reader learns from. On messages it had never seen, it names the topic of 51 out of 53 questions and stays silent on 32 of 36 pieces of small talk. All of them were written for this test. On another set of 400 messages, written separately and not part of this repository, it was right on 248 of 316 (78%) and on 68 of the 84 that were kept aside (81%). Expect that rather than the first figure. To translate a screen, add to [web/src/lang/hindi.ts](web/src/lang/hindi.ts).

## What is not done

The whole list is in [docs/OPEN.md](docs/OPEN.md). The main points:

- The reply by itself is off until a manager switches it on. It uses only approved answers, but nobody reads it before it goes out.
- The demo was tried in Chrome, Firefox and Safari's engine on a Mac, in twelve sizes from a small phone to a very wide screen, and in Safari on a simulated iPhone and iPad. Windows, Android and real phones were not tried.
- The WhatsApp, Exotel, MSG91 and email connections are written from the providers' documents and tested with made-up messages. No paid account has been connected.
- Photos are shown and voice messages played. PDFs are only noted in the timeline.
- What is said in a voice message or seen in a photo can't be hidden. Opening either is logged.
- Video needs a relay (TURN) when both sides are behind strict networks. None is included.
- Counsellors and team leads work in English or Hindi. The manager's pages are in English.
- Nobody outside has audited the security.

**Side note:** AI tools helped while this was made: Claude Code with building, Grok and DeepSeek with planning, ChatGPT (OpenAI Codex) with testing.

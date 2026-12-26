# EduCRM

An admissions CRM that lives inside the office. Calls, WhatsApp, SMS, email, web chat, video and walk-ins reach one timeline for each student. Student data never leaves the building.

Built for TAWG Creatology's case in the NOVA '26 AI Hackathon, IIM Bangalore. All students in it are made up.

**[Try it in your browser](https://techmines.github.io/educrm/)**: nothing to install, no login. Choose a role, then press *Be the student*, or open the *Break-in room* as manager.

![One student, one timeline](docs/pictures/counsellor.png)

| For the judges | |
|---|---|
| Security note, one page | [docs/SECURITY-NOTE.md](docs/SECURITY-NOTE.md) · [PDF](docs/EduCRM-security-note.pdf) |
| Cost per seat | [docs/COST.md](docs/COST.md) · [Excel](docs/EduCRM-cost-per-seat.xlsx) |
| Architecture | [below](#how-it-is-built) |
| Video, 2:20, with captions | [docs/EduCRM-video.mp4](docs/EduCRM-video.mp4) |
| Slides | [docs/EduCRM-slides.pptx](docs/EduCRM-slides.pptx) |
| Load test | [docs/LOAD.md](docs/LOAD.md) |

## Run it

You need [Node.js](https://nodejs.org) 20 or later. The right version for the server comes with `npm install`.

```bash
npm install
npm run build
npm run practice
```

Open http://localhost:4600 and type the code from the terminal to register your browser. Then pick a role. `npm run practice` fills the office with about 420 made-up students at the first start. That is the synthetic-data seed: [core/seed.ts](core/seed.ts), also on its own as `npm run seed`.

| Command | What it does |
|---|---|
| `npm test` | 53 tests: the gates, the gateway, hiding, the letterbox, the reader |
| `npm run load -- 200 40` | 200 counsellors at work for 40 seconds |
| `npm run whole-way` | Student's form, letterbox, office, answer and video, in two real browsers (needs Chrome) |

## Use it in a real office

1. On the computer that stays on: `EDUCRM_PASSWORD="ten characters or more" npm start -- --manager "Your name"`. Stop it once it runs.
2. Under *Staff*, make the teams and add people. Under *Security*, make a code for each computer.
3. Copy the office key it names to a safe place. Without it, no backup can be opened.
4. Write `data/office/settings.json`. Every setting is in [docs/SETTINGS.md](docs/SETTINGS.md).
5. Start again with `npm start`, open the address it shows, and register the first computer with the code from the terminal.
6. Put the letterbox on Cloudflare's free plan: [docs/SETTINGS.md](docs/SETTINGS.md#the-letterbox).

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

**Where to start reading:** `enter()` in [core/office.ts](core/office.ts) is the gates, `receive()` is the gateway, and [core/words.ts](core/words.ts) holds the approved answers.

## What is not done

- The WhatsApp, Exotel, MSG91 and email connections are written from the providers' documents and tested with made-up messages. No paid account has been connected.
- Photos are shown, watermarked. Voice messages and PDFs are only noted in the timeline.
- Video needs a relay (TURN) when both sides are behind strict networks. None is included.
- The screens are in English. Suggested answers are in English and Hindi.
- Nobody outside has audited the security.

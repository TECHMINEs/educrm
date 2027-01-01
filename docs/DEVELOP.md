# For whoever builds on this

```bash
npm ci
npm run build        # the office and the student's page
npm run practice     # builds the training office and starts it with made-up students, on http://localhost:4600
npm run app          # packs the office as a program, see docs/LAUNCH.md
npm run dev          # in a second window: the screens with instant reload, on http://localhost:4610
npm run check        # types
npm test             # every rule
npm run desk         # the screens, in Chrome. One part alone: npm run desk -- shots lists
npm run format       # before you commit
```

## The shape

`core/` doesn't know about HTTP, files or browsers. It gets a small database interface (`core/db.ts`), a key and a clock, and hands every outgoing message to one function, `office.deliver`. That is why the same code runs on the office computer, in the tests and inside the browser demo.

| You want to | Go to |
|---|---|
| change who gets in | `enter()`, `needs()` and `student()` in `core/office.ts` |
| change what happens to a message | `receive()` in `core/office.ts` |
| add or change a provider | `core/channels/index.ts`: one reader, one writer. Then allow its name in `letterbox/app.ts` |
| add a request | `core/app.ts`. Everything below `app.use('/api/*', gate(true))` has passed the first three gates. Call `o.student(v, id)` before you touch a student |
| change who gets a new student | `choose()` in `core/allocate.ts` |
| change who comes next, and why | `whyNow()` in `core/desk.ts`. The list, the next student, Find and the file all ask there; the words are in `web/src/why.tsx` |
| change when a new student goes to a colleague | `core/passon.ts`, and first a line in `tests/team.test.ts` |
| change what applications may do | `from` and `stepsOf` in `core/offers.ts`; sums and words in `core/university.ts`, which the screens use too |
| add a decision that a backup must not forget | `core/since.ts` |
| use a unit of time in a new file of `core/` | import it from `core/time.ts`. The files of `core/` know each other, and only this one is ready before all others |
| change what a student gets while the office is closed | `whileClosed()` in `core/office.ts`, the hours in `core/hours.ts` |
| hide something new inside messages | `core/hide.ts`, and first a line in `tests/hide.test.ts` |
| change which questions a message asks | `asks()` in `core/reader.ts`, and first a line in `tests/owed.test.ts` |
| change which questions a reply answers | `covers()` in `core/office.ts`, the questions in `core/questions.ts` |
| change how long a call takes a counsellor, or which times are offered | `core/slots.ts` |
| add a line to the cost of a year | `core/estimate.ts` |
| add a reason why a photo can't be used | `core/again.ts` |
| teach the reader a topic | `core/words.ts` |
| add a page | a file in `web/src/`, then a line in `pages` in `web/src/app.tsx` |
| change the look | `web/src/css/theme.css`: every colour, light and dark, the type and the measures. `frame.css`: the rail, the line on top, the entrance. `office.css`: the pages. `training.css`: the strip and the story. The other files are older parts in a layer below, so these four always have the last word |
| change what only training has | `web/src/training.tsx`. The office is built with `training-off.tsx` in its place, and the program with `core/training-off.ts`. A new name has to stand in both |
| change the program | `app/main.mjs`, its first pages in `app/start.js` |
| add Hindi words | `web/src/lang/hindi.ts`. In Hindi, type `untranslated` in the browser console to see what is missing |

## Rules that keep it safe

1. No request gives out a full contact. Send `mask()` instead.
2. Whatever shows or changes a student calls `student()` first and writes to the log.
3. A contact is *proven* when a message really came from it, and *checked* when a person confirmed it. Only checked contacts get answers.
4. New columns with names, contacts or free text end in `_enc` and go through `keys.lock()`, with the record's own place as second argument.
5. Text from people is shown inside an element with `translate="no"`.
6. The page may load nothing from outside. The security header in `server/main.ts` would stop it anyway.
7. A message can wait for days. `mayGo()` asks again, at the moment it goes, whether it still may.
9. A yes or no to a channel goes through `setConsent()` only. It knows which one is older.
10. Whatever isn't an answer to a question of theirs is for those known to be 18 or older: `adult` and `isAdult()`.
8. For every hole you close, leave a test in `tests/audit.test.ts`.

## Good next steps

- Connect real WhatsApp, Exotel and MSG91 accounts and compare what they send with the readers.
- PDFs: fetch them like photos, and draw them with the code of the screen.
- One view over several branches, each with its own server.
- A relay (TURN) for video through strict networks.
- `core/office.ts` is one large class. When it grows further, contacts and consent would be the first part to take out.

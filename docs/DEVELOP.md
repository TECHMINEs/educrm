# For whoever builds on this

```bash
npm install
npm run practice     # the server with made-up students, on http://localhost:4600
npm run dev          # in a second window: the screens with instant reload, on http://localhost:4610
npm run check        # types
npm test             # about five seconds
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
| change what a student gets while the office is closed | `whileClosed()` in `core/office.ts`, the hours in `core/hours.ts` |
| hide something new inside messages | `core/hide.ts`, and first a line in `tests/hide.test.ts` |
| change which questions a message asks | `asks()` in `core/reader.ts`, and first a line in `tests/owed.test.ts` |
| change which questions a reply answers | `covers()` in `core/office.ts`, the questions in `core/questions.ts` |
| change how long a call takes a counsellor, or which times are offered | `core/slots.ts` |
| add a line to the cost of a year | `core/estimate.ts` |
| add a reason why a photo can't be used | `core/again.ts` |
| teach the reader a topic | `core/words.ts` |
| add a page | a file in `web/src/`, then a line in `pages` in `web/src/app.tsx` |
| change the look | `web/src/css/`: colours and plain parts in `base.css`, the frame in `shell.css`, the counsellor's desk in `desk.css`, all other pages in `pages.css`, the drawn parts in `scenes.css`, and what changes on a phone, a tablet or a very wide screen in `devices.css` |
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

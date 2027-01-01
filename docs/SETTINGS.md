# Settings

The manager sets the college, courses, answers, office hours, files for students, network and the office's own numbers on the page *Settings*. Only what connects the office with the outside stands in a file, because it holds secrets: `data/office/settings.json`. It stays on the office computer and is not in Git. Leave out what you don't use, and start the server again after a change.

In the program this file lies in the folder that *This office computer* opens. Make it if it isn't there, and start EduCRM again after each change. Take only the parts that you need:

```json
{
  "port": 4443,
  "secondBackup": "/Volumes/Backup/educrm",
  "letterbox": "https://educrm-letterbox.example.workers.dev",
  "settings": {
    "opensPerHour": { "counsellor": 60, "lead": 120, "manager": 120 },
    "namesPerHour": { "counsellor": 150, "lead": 200, "manager": 250 }
  },
  "channels": {
    "whatsapp": { "token": "", "phoneId": "", "appSecret": "", "template": "follow_up", "language": "en" },
    "exotel": { "sid": "", "key": "", "token": "", "host": "api.in.exotel.com", "callerId": "", "secret": "", "callback": "", "desks": { "desk-1": "+91…" } },
    "sms": { "authKey": "", "template": "", "secret": "" },
    "leads": { "secret": "" },
    "email": { "host": "", "port": 465, "user": "", "password": "", "from": "", "secret": "" }
  }
}
```

- `desks`: which phone rings for which registered computer. The number after `desk-` is the computer's number under Security.
- `EDUCRM_KEY`: where the office key lies. Put it on another drive than the data. If the drive isn't there, EduCRM doesn't start and says so. It never makes a second key for data that has one.

## The letterbox

This part needs somebody who can use a terminal, and the source of EduCRM.

1. In the program: menu *Office*, *This office computer*, at the bottom. It shows two public keys. Without the program: `npm run build`, then `npm start -- --letterbox-keys`.
2. Put them into `letterbox/wrangler.jsonc`, with a word of your own for `WHATSAPP_VERIFY`, your college's name and its courses.
3. `cd letterbox && npx wrangler deploy` with a free Cloudflare account.
4. Give the providers these addresses, with your own secrets from the settings:

| Provider | Address |
|---|---|
| WhatsApp | `/in/whatsapp` |
| Exotel | `/in/exotel/<secret>` |
| MSG91 | `/in/sms/<secret>` |
| Email forwarder | `/in/email/<secret>`, as JSON with `from`, `subject`, `text`, `id`, and `verified`: true only if SPF or DKIM fits |
| Portals, Google and Meta lead forms | `/in/leads/<secret>`, as JSON or form with `name`, `phone`, `email`, `course`, `city`, `source`, `consent` |

**WhatsApp after a day.** WhatsApp takes free words only within 24 hours of the student's last message. Later, EduCRM puts the counsellor's words into a template. Create it in Meta's WhatsApp Manager under the name in `template`, with one gap and words around it, for example: `Hello from Aravalli Institute. {{1}} Reply here any time.` It has to be approved by Meta first.

**SMS in India.** Phone companies deliver only texts that are registered with them (DLT). Register your texts with your provider, then enter each one with its number on the page *Settings*. In MSG91, name the gaps `var1`, `var2` in their order. Counsellors choose a text and EduCRM fills it in; the server refuses any other SMS. `sms.template` in the file is used only if this rule is switched off.

The start page of the letterbox is the student's form and chat. Link it from the college's website.

## Backups

One locked copy a day in `data/office/backups`, on the same disk as the data. **Set `secondBackup` to a folder on another drive**, such as an external one: without it, one broken disk takes the data and the backups together. If that drive isn't plugged in, the manager is told on the page *Security*. Keep a copy of the office key in a third place. The office tries every six hours and keeps one file per day (in UTC), so a copy can be up to six hours old, and 14 days are kept.

Beside the copies lies `educrm-since.locked`. Within about ten seconds, every refusal, deletion, wrong number, blocked computer and person who left is written there, on both drives. It names nobody: it holds fingerprints and file numbers, locked with the office key.

To open a copy: `npm start -- --restore <file>` into an empty data folder, with the same office key. The command puts the copy back, enters the later decisions again, says how many there were, and ends. If the newest `educrm-since.locked` lies elsewhere, add `--since <folder>`. Then start the office with `npm start`, as always. **It opens, and nothing goes out.** The page *Security* says what was entered again, how many entries are missing, and what nobody can know. Compare with your providers, enter what is missing, then a manager confirms it there, and messages go out again. The file `settings.json`, the providers and the office key are not in a copy: keep them apart.

## Fees

The page *Settings* asks for which year the fees are and until when they are valid. After that day EduCRM offers no figure any more, also not in an answer by itself. It offers to ask instead.

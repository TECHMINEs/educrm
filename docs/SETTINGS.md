# Settings

`data/office/settings.json`. Leave out what you don't use. The file holds secrets, so it stays on the office computer and is not in Git.

```json
{
  "port": 4443,
  "letterbox": "https://educrm-letterbox.example.workers.dev",
  "settings": {
    "college": "Your college",
    "network": ["192.168.1.0/24"],
    "ownNumbers": ["+918047100100", "admissions@yourcollege.example"],
    "opensPerHour": { "counsellor": 60, "lead": 120, "manager": 120 },
    "namesPerHour": { "counsellor": 150, "lead": 200, "manager": 250 },
    "lastDate": "31 January",
    "courses": [{ "name": "BBA", "fee": "₹1,85,000" }]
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

- `network`: the addresses of your office. Nothing else gets in, not even to the sign-in page.
- `ownNumbers`: the only numbers and addresses that counsellors may write to students.
- `desks`: which phone rings for which registered computer. The number after `desk-` is the computer's number under Security.
- `EDUCRM_KEY`: where the office key lies. Put it on another drive than the data.

## The letterbox

1. `npm run build`, then `npm start -- --letterbox-keys` shows two public keys.
2. Put them into `letterbox/wrangler.jsonc`, with a word of your own for `WHATSAPP_VERIFY`.
3. `cd letterbox && npx wrangler deploy` with a free Cloudflare account.
4. Give the providers these addresses, with your own secrets from the settings:

| Provider | Address |
|---|---|
| WhatsApp | `/in/whatsapp` |
| Exotel | `/in/exotel/<secret>` |
| MSG91 | `/in/sms/<secret>` |
| Email forwarder | `/in/email/<secret>`, as JSON with `from`, `subject`, `text`, `id`, and `verified`: true only if SPF or DKIM fits |
| Portals, Google and Meta lead forms | `/in/leads/<secret>`, as JSON or form with `name`, `phone`, `email`, `course`, `city`, `source`, `consent` |

The start page of the letterbox is the student's form and chat. Link it from the college's website.

## Backups

One locked copy a day in `data/office/backups`. To open one: `npm start -- --restore <file>` into an empty data folder, with the same office key.

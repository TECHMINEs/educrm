# From here to the first real student

EduCRM Office is complete as a program. What a program can't bring along is listed here: accounts, contracts, decisions and tests on your own computers. Work through it from the top. Nobody should bring in a real student before the last line of part 3 is signed.

## 1. What only you can do

| | Who | Without it |
|---|---|---|
| **The rights to the code.** It began as a hackathon entry, and the terms said that submitted code goes to the organiser. Get in writing who may sell it and run it for others | whoever signs | don't launch |
| **Somebody responsible for personal data**, named under *Settings*, *Privacy*, and a lawyer's look at the notice, the time that data is kept, and the rules for people under 18 | the college | don't launch |
| **WhatsApp**: a Meta business account, a checked business name, a number, approved message texts, a permanent token | the college | WhatsApp stays *Not connected* |
| **SMS**: registration with the phone companies (DLT), the sender's name and each text, an account at MSG91 | the college | SMS stays *Not connected* |
| **Calls**: an account and an office number at Exotel | the college | calls stay *Not connected* |
| **Email**: a mailbox for admissions, and SPF, DKIM and DMARC for its domain | whoever runs the domain | replies land in spam |
| **The letterbox**: a Cloudflare account and an address of the college | whoever runs the website | nothing arrives from outside |
| **A certificate for the program** from Apple (Developer ID) and one for Windows | whoever hands the program out | the computer warns before the first start |
| **An independent security test** of the office computer, the network and the letterbox | somebody who didn't build it | unknown faults stay unknown |

Without any provider the office already works for walk-ins, notes, planning, documents, applications and reports.

## 2. Put it up

**As a program (recommended).** Install *EduCRM Office* on one computer that stays on. At the first start choose **The office computer**. It asks for your college, the first manager, a password and the office network, and fills in the setup code by itself. On every other computer install the same program, choose **A desk**, type the address from the menu *Office*, *This office computer*, and compare the security code. Then a manager registers that computer under *Security*, *Computers*.

The first time, the system may ask two things. On the office computer: whether EduCRM may accept incoming connections. On a desk: whether it may find devices in the local network. **Allow both.** Otherwise the desk says that no office answers. On a Mac both can be changed later in *System Settings*: *Network*, *Firewall*, and *Privacy & Security*, *Local Network*.

The records lie in the program's own folder: on a Mac in `Library/Application Support/EduCRM Office/office`, on Windows in `%APPDATA%\EduCRM Office\office`. The office key lies beside them. **Copy the key to a place outside this computer on the first day.**

These guides are in the program too: menu *Help*, *Guides*. The two public keys that the letterbox needs stand at the bottom of *This office computer*.

**Without the program.** `npm ci`, `npm run build`, `npm start`: [OPERATIONS.md](OPERATIONS.md). Both are the same office, and the same data folder works with both (`EDUCRM_DATA`, `EDUCRM_KEY`).

**Pack the program yourself.** Once `npm install --prefix app`, then `npm run app` on a Mac, or `npm run app -- --win` for Windows. It downloads Electron and the packer. The training office is a program of its own: `npm run app -- --training`.

**Then, in this order:**

1. *Settings*: courses, fees with their last day, opening hours, holidays, approved answers. Let a second person read the fees.
2. *Staff*: teams, people, languages, courses. Everybody changes their first password.
3. The letterbox: [SETTINGS.md](SETTINGS.md), four steps. Send yourself a question from the student's page.
4. One provider at a time. Send to your own phone, answer from it, write STOP, and look at *Channels*.
5. A second place for the copies (`secondBackup`), and one real try at bringing a copy back on another computer: the first page of the program does it, [OPERATIONS.md](OPERATIONS.md).

## 3. Before the first real student

Do these on your own computers and in your own network, and write name and date beside each.

| Try | It has to |
|---|---|
| Open the address from a phone on mobile data, and from a computer that isn't registered | show no name and no number |
| Sit down as a counsellor and look for a colleague's student | find nothing, and stand in the log |
| Write STOP from a student's phone, then try to reply | be refused at once |
| Switch the office computer off during a reply, and on again | lose nothing, and send nothing twice |
| Bring a copy back on another computer | hold every STOP and every deletion |
| Let three people who have never seen it answer *only the hostel question* and say what is still owed | work without help |
| Let somebody read the Hindi pages | read naturally |
| Use it with a screen reader, by somebody who needs one | be possible |
| Two weeks with one team and few students | bring no wrong recipient and no missed STOP |

One wrong recipient, one ignored STOP, one message sent twice, or a copy that doesn't come back: stop, and don't go on before it is understood.

## 4. Office and training

They are two programs now. The office has no made-up students, no simulated answers, no tour and no break-in room: those parts are left out when it is packed. The training office has all of them, a dark strip on top, its own name, icon and folder, and it answers only on its own computer.

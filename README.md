# Deskfolk 4.0.0

**Give Mara a project. She’ll put a team on it.** Run a little pixel office on your PC where AI employees plan, build, review and remember their work. The cat has no deadlines.

[Get started](#start-on-windows) · [The simulation](#what-happens-when-you-give-mara-a-task) · [Learning](#how-the-team-learns) · [Git](#where-did-the-commits-go) · [Field guide](docs/guide.md)

![Six sample employees at desks in a sunny garden office, with Miso asleep below the desks](docs/images/office.png)

*Sample floor rendered with Deskfolk’s own sprites. Your first two hires are Mara Reyes, VP, and Theo Park, Business Systems Analyst. You decide who gets the other desks.*

## Start on Windows

Clone or download and extract the [source](https://github.com/hacksider/Deskfolk). Pick one double-click option.

| I want to… | Open | What happens |
| --- | --- | --- |
| Run this copy | **Start Deskfolk.bat** | Opens [your office](http://127.0.0.1:4376) from this folder. Needs Node.js 22.13+ with npm and downloads missing web assets on first use. |
| Install for my Windows account | **Install Deskfolk.bat** | Installs into `%LOCALAPPDATA%\Programs\Deskfolk` and adds desktop and Start menu shortcuts. |
| Make an installer for another PC | **Build Installer.bat** | Creates `dist\Deskfolk-Setup-4.0.0.exe`. Copy just the EXE to the other PC and run it. |

**Already have an office?** Use the launcher in its original folder. A separate installation starts with a fresh office because records are keyed to the app location. Keep the console open while people work. Run one copy at a time. Close it after the team finishes before updating.

Both installers check for Node.js, Git and Codex. They use WinGet to fetch missing tools, which can require internet access, license acceptance or administrator permission. If WinGet is unavailable, install the missing tools manually and retry. The source installer and builder use npm to download the locked dependencies.

Sign in to Codex with ChatGPT for AI work. Deskfolk requests **GPT-6.3 Astra** with **high** reasoning. Your account needs access to that model. Git is needed for connected repositories.

**Building and updating.** The builder uses Windows PowerShell 5.1 and the .NET Framework compiler included with Windows. You can also run `npm run build:windows`. The unsigned EXE bundles only selected app files, web assets and their licenses. Git history, credentials, office records and local settings stay out. To update, run the newer installer. To uninstall, close the server and remove the installed Deskfolk folder and both shortcuts. Your office records remain separate.

## What happens when you give Mara a task?

Click Mara’s desk and type, or use the microphone. Try this first assignment.

> We’re opening a bike rental shop. Ask Theo to define the booking rules. Have a designer sketch the checkout flow and a tester look for double bookings. Send me one summary when the team is done.

1. **Mara staffs the project.** She can hire to fill gaps and split the work into assignments. Each employee has a role, personality, work style and conversation history.
2. **Theo sets the rules.** A designer and tester can work in parallel once the requirements pass review. An employee can ask a colleague for evidence or request a contribution from another team.
3. **Management checks the work.** Managers can sign off on risks, request changes or put unsafe work on hold. If a fact only you know is missing, it appears in **Questions for you**.
4. **You get the result.** Once all steps pass, the AVP or VP sends a completion report with outcomes, review notes and next steps. Reopen it under **Reports → Completion reports**. Check **Productivity** to see job titles and who has the most open work.

| ☕ A tip by the water cooler | 🌙 The lab after sunset |
| --- | --- |
| ![Mara and Theo chatting in the library while a cat naps on the sofa](docs/images/coffee-break.png) | ![Five sample employees, a sleeping dog and a moonlit skyline on the lab floor](docs/images/night-shift.png) |
| Idle coworkers visit, trade jokes and debate hobbies. A new assignment takes priority. | Each team gets its own space. Use **Change layout → Shuffle look** to redecorate without evicting the pet. |

**What uses your subscription?** Each work turn starts a Codex process with the employee’s relevant context. Chats, planning, task work, consultations, revisions and reviews can use tokens. Staff share your account and its limits. You can close the tab while work continues if the local server stays running.

**What’s simulated?** Walking, pets, coffee breaks, hobbies and gossip run locally with zero model calls. Trend conversations can use public RSS headlines fetched without office data. Disable **Automatic office banter** in Settings for quiet time. The dashboard and saved reports also open without a model call.

## How the team learns

Suppose the tester finds that two customers can book the last bike. What changes the next time you build a reservation feature?

| Memory | What comes back later | Where to look |
| --- | --- | --- |
| **Project history** | The booking rules, decisions and excerpts from up to four recent accepted reports can accompany the next assignment on that project. | Projects → Memory & history |
| **Personal experience** | The tester can remember to submit two bookings at once. Private reflections stay with their author. Earlier revision feedback can also help them avoid repeating a mistake. | Employee profile → Experience |
| **Team lessons** | A reviewer can approve a general tip such as “Test the last available item with two simultaneous requests.” A teammate hearing it on a walk can recall it sooner on a related task. | Team → Team lessons |
| **Collaboration** | The team remembers who helped with similar assignments. Mara can weigh prior successes when she delegates. | Employee → Interactions → Work |

Deskfolk matches relevant words in saved records. It respects project access and keeps independent work personal. You can pause personal experience or turn off lesson sharing on the source task. Saving and matching records happens locally. Including them in a future work request can use tokens. The underlying model weights stay unchanged.

## Where did the commits go?

Connect a trusted local repository under **Projects**. Deskfolk automatically grants access for assigned work within your exceptions. Reading code, writing requirements or reviewing a task may produce a report without a commit.

Code changes start on **local `deskfolk/*` branches**. To publish automatically, choose **Projects → Access → Publish to main and sync folder**. After management approval, Deskfolk pushes a task branch and fast-forwards GitHub and your clean local `main` when both match the reviewed starting point. Use **Push new task branches to origin** to leave `main` alone.

In the linked repository, try these commands.

```powershell
git branch --list "deskfolk/*"
git log --all --oneline --decorate --graph -15
```

Open **Tasks → Review diff** to inspect a change. Include “local only” in the original request to skip automatic publishing. See the [Git guide](docs/guide.md#git-projects) for retries, branch checks and reversals.

## Your office stays on your machine

Deskfolk stores office history outside the repository, under `%LOCALAPPDATA%\Deskfolk\Offices` on Windows. The folder depends on the installation path. Your records are unencrypted. Only connect projects you are allowed to share with OpenAI. AI work can send relevant prompts, code and history to OpenAI and use enabled services. Browser speech recognition may also process audio online.

**Keep exploring** · [Floors and pets](docs/guide.md#team-floors) · [Voice and hiring](docs/guide.md#your-first-day) · [Plugins and skills](docs/guide.md#plugins-and-skills) · [Working across projects](docs/guide.md#assigning-multiple-projects) · [Storage and Git privacy](docs/guide.md#access-and-storage)

For local development, run `npm ci`, then `npm start`. Run `npm test` for isolated tests that make no model requests.

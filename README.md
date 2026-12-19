# Deskfolk 5.2.1

**You’re the CEO. Your first customer is at the door.** There’s one bike left in the shop and two people just booked it. Click Mara’s desk, grab the mic, and give your VP her first assignment.

[Start on Windows](#start-on-windows) · [Meet your team](#your-first-day-as-ceo) · [See the Board](#the-project-board) · [See the numbers](#your-friday-briefing) · [How learning works](#how-the-team-learns) · [Find commits](#where-did-the-commits-go) · [Field guide](docs/guide.md)

![Deskfolk’s CEO view with a six-person pixel office, team cards, and Mara reporting a double-booking fix in chat](docs/images/ceo-desk.png)

*The Bike Club is a fictional company. These screenshots use sample conversations and activity in the real Deskfolk interface. Your office starts with Mara Reyes, VP, and Theo Park, Business Systems Analyst.*

## Your first day as CEO

**9:15 AM · Give Mara the problem**

> Mara, two people booked the last bike. Have Theo define who gets it, bring in the right people to fix checkout, and tell me how they tested it. Give me one report when you’re done.

**10:30 AM · Meet the people she hired**

| At the bike shop | What you can ask |
| --- | --- |
| Theo sets the booking rule. | “What happens if the first rider cancels?” |
| Ava designs the waitlist and Sam changes checkout. | “Show me what the second rider sees.” |
| Iris tries to book the same bike twice. | “Which test would have caught this yesterday?” |
| Jules checks the email before opening day. | “Does the message promise a bike we can’t deliver?” |

Click anyone’s desk to chat or open **Interactions** to follow the handoffs. Managers can ask for a revision, sign off on risks, or stop unsafe work. When the team needs information only you have, look under **Questions for you**.

**3:55 PM · Read the handoff**

> **Mara’s sample update** 🚲
>
> One rider gets the bike. The second gets a waitlist spot. Iris repeated the booking race in two browsers and saw one confirmed rental. Jules is checking the email before we open.

Open a blocked task in **Reports** and choose **Resolve & decide** to give direction yourself. Answer any review question first. For a Git implementation task, select **Keep this task’s commits local** to resume with automatic publishing disabled for that task. Closed holds stay in the discussion for context and drop out of open counts. Work resumes after the last hold clears and its inputs pass review.

## The project Board

**One bike. Seven tickets. One question for the CEO.** 🚲

![The Bike Club Board shows Sam and Ava working at the same time, Iris waiting for Sam’s change, Mara reviewing Theo’s work, and a question assigned to you](docs/images/board.png)

| At a glance | What’s happening at Bike Club |
| --- | --- |
| 🔵 In progress | Sam is fixing checkout while Ava designs the waitlist. Mara is reviewing the refund rules. That’s three people active and two tickets in progress. |
| ⏳ To do | Iris needs Sam’s change to test the fix in two browsers. Her card shows the exact ticket and who has it. |
| 🟣 Assigned to you | Jules needs a hold time. Choose **Answer & resume** and reply “Give the next rider 15 minutes.” The rest of the team keeps working. |
| 🟢 Done | Open Iris’s original bug report to see how she reproduced the double booking. The fix has its own ticket. |

Click the status bar above the office floor or open **Projects → Project status**. The **Board** follows each ticket from **To do** through **In progress**, **Needs help**, **In review** and **Done**. The assignment moves automatically. Select an employee to see their tickets or open a card to see its evidence, handoffs and dependencies. Ticket IDs follow the original assignment through revisions.

**Assigned to you** shows questions only you can answer. Select **Answer & resume** to return a ticket to the employee or reviewer. Managers decide ordinary issues. If the first decision leaves a project on hold, the VP gets a recovery review with access to eligible colleagues. When automatic hiring is enabled, the VP can recruit one missing specialist for that review. Independent work and access exceptions are respected.

**A second look at code.** After the first recovery, the VP can revisit a quality hold when the team submits a changed patch or adds new test evidence to project notes. Put the full Git commit hash and the result on the same line. Deskfolk checks for new information before scheduling another review and allows up to three follow-ups per ticket. These follow-ups keep corrections local. Resuming work still requires a VP decision, and the delivery goes through review again.

**When evidence turns up.** Deskfolk looks for the requested specifications by title and section heading in accepted project deliveries. If an earlier search missed a named document, the VP can review the new match. The next employee who depends on the accepted retrieval receives the source text within the same access and size limits.

**Checking a correction.** Deskfolk compares a consolidated revision with the previous distinct revision and checks both local branches. A missing comparison can prompt one additional VP review, including after the retry limit. A newer accepted report naming the full retained commit can also prompt a quality check. The VP decides whether local work can resume. Runtime checks and delivery approval remain separate.

Switch between one project and **All projects**. **Work stopped** means there are blockers or failures and nobody is executing or reviewing a project assignment. Waiting tasks show their prerequisites. A disconnected server shows the last known state.

### Follow the work

* **Your requests** groups work under the original instruction. Open a request to see each current step and its completion report when available.
* **People** shows current assignments, roles and accepted work by employee. Active work includes consultations and manager reviews. The counts can overlap during review.
* **Commits** shows the branch, author, review status and where each change landed. Read-only reports don’t create empty commits.
* **Accepted** lists reviewed outcomes with dates and Git publication details when available. **History** keeps earlier revisions and cancellations separate. Acceptance alone does not confirm a deployment.

### Take the finished app for a spin

When all steps pass review, your AVP or VP sends a completion report. Find it under **Reports → Completion reports**. For connected Git projects, check the task for the commit and whether it reached the remote and your local folder.

**Try the demo from your AVP’s message.** Under **Projects → Access**, enter the trusted app’s local test URL once, for example `http://localhost:5180/`, and describe what’s running. Use fictional data. Deskfolk opens the page in a fresh signed-out Edge or Chrome session after acceptance, then attaches desktop and phone-width screenshots and a test link. Select a thumbnail for the full image. Only local HTTP addresses on ports 1024 and above are supported. Redirects, cross-origin resources, WebSockets and non-GET requests are blocked during capture, so some apps may look different.

The preview shows the running app at the displayed time. It does not start or deploy code, confirm a commit is running, or certify functionality. If the demo is offline, start it and choose **Check & refresh screenshots**. A failed check keeps the last images labelled as previous captures. Images are saved next to the local office file outside Git and are excluded from reports exported as text.

## Your Friday briefing

<table>
<tr>
<td width="49%" valign="top">

<a href="docs/images/week.png"><img src="docs/images/week.png" alt="Example weekly productivity chart with 34 deliveries, 30 acceptances, four revisions and open work by person"></a>

</td>
<td valign="top">

### Who needs a hand?

Open **Productivity** or ask Mara to show you the week. In this sample office, the team delivered **34 versions**. Management accepted **30** and requested **4 revisions**.

Three assignments are still open. The table shows exactly who owns them and what each person does.

**Try asking Mara**

> Who’s waiting on someone else? Can we move a task before hiring another person?

Each revision counts as a delivery. Ask what changed before treating a high count as a win.

*Click the chart to see it full size.*

</td>
</tr>
</table>

### What happens at 21 tickets?

When an employee has **more than 20 open tickets**, Deskfolk alerts the VP and shares unstarted work with available teammates in the same role. If another assignment puts the employee over 20 again and the team lacks capacity, they can hire one AI specialist through the VP with **VP can hire** enabled.

Refreshes, retries and restarts don’t count as new assignments. Tasks keep their ticket IDs, approvals, prerequisites and project restrictions. The original lead stays accountable. Solo assignments stay with their original employee.

## Take the elevator

![Garden floor with six sample employees, hot-air balloon artwork and Miso the office cat](docs/images/office.png)

*The Garden floor. Miso runs the afternoon nap program.*

| ☕ A break in the library | 🌙 The lab after sunset |
| --- | --- |
| ![Mara and Theo chatting by the bookshelves while a cat naps on the sofa](docs/images/coffee-break.png) | ![Five sample employees, a sleeping dog and a moonlit skyline on the lab floor](docs/images/night-shift.png) |
| Idle coworkers walk over, trade jokes and debate hobbies. A new assignment takes priority. | Each team gets its own space. Try **Change layout → Shuffle look** to redecorate without evicting the pet. |

**What uses your subscription?** Each work turn starts a Codex process with the employee’s relevant context. Chats, planning, task work, consultations, revisions and reviews can use tokens. Staff share your account and its limits. You can close the tab while work continues if the local server stays running.

**What’s simulated?** Walking, pets, coffee breaks, hobbies and gossip run locally with zero model calls. Trend conversations can use public RSS headlines fetched without office data. Disable **Automatic office banter** in Settings for quiet time. The dashboard and saved reports also open without a model call.

## How the team learns

Suppose the tester finds that two customers can book the last bike. What changes the next time you build a reservation feature?

| Memory | What comes back later | Where to look |
| --- | --- | --- |
| **Project history** | The booking rules, decisions and excerpts from up to four recent accepted reports can accompany the next assignment. A recovery review can also use up to five matching shared deliveries from that project. | Projects → Memory & history |
| **Personal experience** | The tester can remember to submit two bookings at once. Private reflections stay with their author. Earlier revision feedback can also help them avoid repeating a mistake. | Employee profile → Experience |
| **Team lessons** | A reviewer can approve a general tip such as “Test the last available item with two simultaneous requests.” A teammate hearing it on a walk can recall it sooner on a related task. | Team → Team lessons |
| **Collaboration** | The team remembers who helped with similar assignments. Mara can weigh prior successes when she delegates. | Employee → Interactions → Work |

Deskfolk matches relevant words in saved records. It respects project access and keeps independent work personal. You can pause personal experience or turn off lesson sharing on the source task. Saving and matching records happens locally. Including them in a future work request can use tokens. The underlying model weights stay unchanged.

## Where did the commits go?

Open **Projects → Project status → Commits**. In this example, Iris’s regression test is on local `main`. Theo’s draft is still on its own branch awaiting review. Select either row to open the ticket and inspect the change.

New Git messages use a short title and explain why the change matters. Deskfolk lists the changed files and checks it performed. The local Board shows who made the change. Older Git commits keep their original messages and IDs.

<a href="docs/images/commits.png"><img src="docs/images/commits.png" width="600" alt="Two sample Bike Club commits, one on a local branch awaiting acceptance and the other synced to local main without a push"></a>

Connect a trusted local repository under **Projects**. Choose **Make active for VP chat** so Mara can answer “What’s still blocked?” from the right checkout and task list, even after a restart. Name another project or choose **Chat · No project** for a one-off message. Deskfolk automatically grants access for assigned work within your exceptions. Reading code, writing requirements or reviewing a task may produce a report without a commit.

Choose **Run project** and describe the outcome you want. The VP assigns work and Deskfolk adds a final check against your description. Accepted prerequisites release the next tasks automatically. The Projects list shows active work, review queues, blockers, and whether the latest recorded commit is local or on GitHub. Keep Deskfolk running while the team works.

Different employees can work simultaneously, including on independent code changes in the same VP plan. Each person handles one live assignment or review at a time. **Awaiting integration** means an editor has finished a pass and is free for other work. Deskfolk applies independent edits in plan order after the preceding review. If a file the editor read or changed has moved on, the editor checks the new snapshot again. Drafts stay in memory and are regenerated after a restart. Required inputs and final checks still wait for approval.

Code changes start on **local `deskfolk/*` branches**. To publish automatically, choose **Projects → Access → Publish to main and sync folder**. After management approval, Deskfolk pushes a task branch and fast-forwards GitHub and your clean local `main` when both match the reviewed starting point. Use **Push new task branches to origin** to leave `main` alone.

Want approved changes in your working folder while keeping them off GitHub? Enable **Projects → Access → Sync approved local-only commits to local main**. Deskfolk only advances a clean `main` at the expected starting commit. If you have local edits or the branch has moved, the task commit stays on its own branch. Check **Project status → Commits** for its location and the reason sync stopped.

In the linked repository, try these commands.

```powershell
git branch --list "deskfolk/*"
git log --all --oneline --decorate --graph -15
```

Open **Tasks → Review diff** to inspect a change. Include “local only” in the original request to skip automatic publishing. See the [Git guide](docs/guide.md#git-projects) for retries, branch checks and reversals.

## Start on Windows

Clone or download and extract the [source](https://github.com/hacksider/Deskfolk). Pick one double-click option.

| I want to… | Open | What happens |
| --- | --- | --- |
| Run this copy | **Start Deskfolk.bat** | Opens [your office](http://127.0.0.1:4376) from this folder. Needs Node.js 22.13+ with npm and downloads missing web assets on first use. |
| Install for my Windows account | **Install Deskfolk.bat** | Installs into `%LOCALAPPDATA%\Programs\Deskfolk` and adds desktop and Start menu shortcuts. |
| Make an installer for another PC | **Build Installer.bat** | Creates `dist\Deskfolk-Setup-5.2.1.exe`. Copy just the EXE to the other PC and run it. |

**Already have an office?** Use the launcher in its original folder. A separate installation starts with a fresh office because records are keyed to the app location. Keep the console open while people work. Run one copy at a time. Close it after the team finishes before updating.

Both installers check for Node.js, Git and Codex. They use WinGet to fetch missing tools, which can require internet access, license acceptance or administrator permission. If WinGet is unavailable, install the missing tools manually and retry. The source installer and builder use npm to download the locked dependencies.

Sign in to Codex with ChatGPT for AI work. Deskfolk requests **GPT-6.3 Astra** with **high** reasoning. Your account needs access to that model. Git is needed for connected repositories.

**Building and updating.** The builder uses Windows PowerShell 5.1 and the .NET Framework compiler included with Windows. You can also run `npm run build:windows`. The unsigned EXE bundles only selected app files, web assets and their licenses. Git history, credentials, office records and local settings stay out. To update, run the newer installer. To uninstall, close the server and remove the installed Deskfolk folder and both shortcuts. Your office records remain separate.

## Your office stays on your machine

Deskfolk stores office history outside the repository, under `%LOCALAPPDATA%\Deskfolk\Offices` on Windows. The folder depends on the installation path. Your records are unencrypted. Only connect projects you are allowed to share with OpenAI. AI work can send relevant prompts, code and history to OpenAI and use enabled services. Browser speech recognition may also process audio online.

**Keep exploring** · [Floors and pets](docs/guide.md#team-floors) · [Voice and hiring](docs/guide.md#your-first-day) · [Plugins and skills](docs/guide.md#plugins-and-skills) · [Working across projects](docs/guide.md#assigning-multiple-projects) · [Storage and Git privacy](docs/guide.md#access-and-storage)

For local development, run `npm ci`, then `npm start`. Run `npm test` for isolated tests that make no model requests.

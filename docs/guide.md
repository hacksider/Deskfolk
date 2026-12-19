# Deskfolk field guide

[Back to the office tour and Windows setup](../README.md)

## Your first day

- Select **Mara Reyes**, your VP, and try “Create a launch plan for a booking tool. Hire a designer if needed and have them sketch the booking flow.” In chat, Mara can hire up to three AI employees per request for missing skills or capacity and delegate immediately. She records each hire and reason in chat. New hires can join a connected project immediately when assigned.
- **Who should I hire?** requests advice only. Turn off **VP can hire** in Settings to require approval of future hires. Task workers, reviews and social conversations cannot hire anyone.
- **Theo Park** is the Business Systems Analyst Mara hired when the office opened. He works through requirements, edge cases, and acceptance criteria.
- Click a desk to chat. The microphone puts a transcript in the message box. Edit and send it. Browser dictation needs microphone permission and a supported speech service, which may process audio online. On Windows, focus the message box and use **Win + H** as a fallback. Settings includes language and spoken replies.
- Use **Assign task** for tracked work. Management reviews each delivery automatically. The team manager or VP accepts it or requests specific changes. For the VP’s own work or in the absence of management, an eligible colleague acts as lead. A sole eligible employee performs a self-check. Open **Tasks** for the rationale and delivery. After two automatic revisions, continued failure stops the task and appears in Reports. Interrupted reviews offer a retry. Each check uses an office request, including a bounded work sample and Git diff when available. Direct implementation requests naming a single linked automatic Git project also create tasks.
- **Reviews** lets the VP evaluate another employee using up to five deliveries and your feedback. The VP initiates a review after a revision request or three accepted tasks since the last review. Reviews provide advice. Only you can fire an agent.
- Use **Team** to open a profile, evaluate or fire an agent. A replacement VP or analyst becomes available under **Hire agent** if the role is vacant.

## Team floors

Each floor has a resident cat or dog. Look for them on the sofa or a cushion. **Change layout** also shows their name. Shuffling the decor keeps the same pet.

Idle employees take short walks and visit colleagues, including on other floors. They can share a reviewed team lesson with someone in the same authorized scope. That lesson gets priority on related assignments. Turning off lesson sharing or revoking access stops its display during walks. Walks use no model requests and pause when automatic banter is off. Reduced motion keeps sprites seated.

Every team gets a locally saved combination of wall colors, flooring, window views, artwork and lounge furniture. The painting and water station change places between floors. Use **Change layout → Shuffle look** to redecorate the current team without moving its desks. Extra rooms get their own variations.

Each team has a floor and gets an extra room for every six desks it fills. Choose **Change layout** next to the floor arrows to switch between Library, Garden, Studio and Lab, or delegate the arrangement to someone on that team or the VP. The local simulation uses their personality and work style. Click the floor label or **Team** to browse the directory. The arrows switch rooms. Existing employees and manual hires start grouped by role. Team names and placements are saved locally. Floor numbers and desk order follow the active roster.

Use **Team → Organize floors** or ask Mara in chat to move people or create new teams. For example, “Move Theo to Business Analysis and put the new designer in Product.” Mara can also hire an office coordinator or give a colleague a one-time seating assignment. The organizer gets a roster and seating brief. Moves apply on delivery and appear in the task report. Request a revision for changes. If the roster changes mid-plan, retry with the current team. Floor assignments never change Git permissions.

## Productivity

**Team** cards show each employee’s job title and open task count. **Productivity** lists the busiest people first in the selected project or office. Open work includes queued, active, waiting, blocked and failed assignments. During a consultation or review, the task counts once for the person handling it. Delivery credit stays with the author. Open counts reflect the current workload regardless of the date filter.

Click **Productivity** next to **Hire agent** for the entire office, even when Mara is busy or ChatGPT is offline. The button uses local records and consumes no model requests. Switch between today, the last 7 or 30 calendar days and all time. The chart groups longer periods into date ranges and the table shows each employee’s contributions.

Ask Mara in chat or by dictation, “How productive were we this week? Show me our stats.” Her answer includes a link to the live chart. It opens automatically when her chat is still in view. Mara sees general tasks and the Git projects she can access. Select a project in her chat to narrow the report. The owner’s button can show any project.

Each delivered version counts once. Acceptances and revision requests count on the decision date. Approval rate divides acceptances by all decisions, with a dash until the first decision. Current workload includes older tasks still open. Chats, reviews and coffee breaks do not count as deliveries. Counts measure output volume, without weighting task size or difficulty.

## Interaction history

Employee profiles show **My perspective**. In conversations, employees can give a reasoned opinion, question a proposal and change their minds. **Coffee break → Friendly debate** uses local scripted exchanges based on their perspectives.

Click an employee at their desk or on their team card to open **Interactions**. Conversations appear newest first, with each exchange in speaking order. Use **Work** for assignments, questions, replies, reports, issues and feedback. Select a task heading to see the original work. **Chat** opens your direct conversation with that employee.

Use the three dots next to an employee’s name and choose **Rename** to change anyone’s display name, including the VP. History, experience, assignments and access stay with the same person. Existing messages retain their original wording.

**Fun** is simulated locally. **Office banter** randomly picks a short scene for available teammates at startup, when someone joins, and occasionally while the office tab is visible. Regular scenes are spaced at least 30 minutes apart. Disable them in Settings.

Choose **Coffee break**, a teammate and a topic for a random local exchange. Both participants keep the conversation in their history. Banter and breaks use zero model tokens, work offline and stay out of work prompts, performance statistics and reviews. Older AI breaks remain in history. Switch to **Chat** to message an employee using your subscription.

## Plugins and skills

All employees can use enabled [Codex plugins](https://developers.openai.com/codex/plugins/), connected ChatGPT apps and [installed skills](https://developers.openai.com/codex/skills/) on office requests. Ask for a specific tool or let the employee choose. For example, “Use the GitHub plugin to summarize the public Deskfolk repository.” Expand **Tools used** on the reply or assignment to see completed tool names reported by Codex. Deskfolk discards raw tool events. The employee’s reply can include retrieved information.

Employees share your local Codex account, its enabled plugins, permissions and service limits. Only connect services you trust. Relevant queries can go to those services. Deskfolk asks employees to keep office records private and use the project interface for repository work. Git grants apply to Deskfolk’s local Git interface. They do not configure access on third-party services.

Each run uses an ephemeral working directory, read-only sandbox and disabled shell. A local read-only tool provides installed skill guides and their Markdown or text references. Skills requiring scripts, interactive approvals, file writes or unavailable services may be limited. The CLI runs non-interactively. App writes default to requiring approval, tools marked destructive default to disabled, and existing per-app and managed policies apply. No plugins or skills are called by the local social simulator.

## Learning from employees

On accepted work, employees remember who answered their questions, assigned them work or used their handoffs. The author and each consultant can record a private reflection about what they learned from each other or from solving a problem. **Profile → Experience** shows the employee’s reflections. Future related assignments can include two of their own reflections and up to three past collaboration patterns. **Pause experience** on a task disables its reflections and collaboration patterns while retaining the record.

Authors and consultants can also suggest reusable techniques. The reviewer can enable suitable suggestions on acceptance. Personal experience is enabled automatically. **Team → Team lessons** credits individual contributors. Open the source task to stop or resume sharing separately from personal experience.

Deskfolk matches words in related assignments locally. Mara considers how many similar tasks each employee has completed successfully. A related work request can include up to three enabled lessons and up to two earlier revision notes for that same employee. General office lessons stay separate from Git projects. Project lessons stay within the matching project and require current access. Lessons from independent work are personal. Review suggestions before sharing and keep private details out of them.

Learning uses saved work records without retraining the model. Suggesting or reusing a lesson can add tokens to an existing work request. There is no separate model call to learn, save, view or disable a lesson. Jokes and gossip never become work context. A walk can give an existing, approved lesson priority without creating new advice.

## Working together

**Completion reports** appear above the office floor and in the reporting employee’s chat after management accepts a task. An eligible AVP (Assistant or Associate Vice President) reports first, with the VP, reviewer or assignee as fallback. The summary uses existing delivery and review notes, with no extra model call. A new VP plan produces one report after all its steps pass. Internal contributions and rejected revisions do not trigger separate alerts. Open **Reports → Completion reports** to revisit results, including older accepted tasks archived without new alerts. Reports and read status stay in your local office.

**Accountability** stays with the assigned manager or lead when they delegate execution. The person doing the work is listed separately. Open an employee profile to see their outstanding responsibilities, or look for **Accountable** in Tasks and Reports. The delegating manager gets reports and blockers and reviews the work through revisions. Reviews wait for that person to be free while other work continues. If they lose access or leave, an eligible reviewer can take over. Managers and leads who produce the delivery themselves need a separate reviewer.

Reviewers can ask the author, another eligible specialist or the VP for missing evidence. If only you can provide a fact, the question appears in **Questions for you**. Answering resumes the review of the same delivery or blocker. It does not approve work or repeat implementation. Each version allows two review questions. A teammate's reply and the follow-up review use your subscription. Independent work excludes peer questions. Open the task discussion for the exchange.

**Assign task** enables collaboration by default. The VP can hand off an entire assignment across teams. Managers, directors, department heads and supervisors can delegate to leads and specialists on their own team. Leads can delegate to specialists on that team. Deskfolk uses the employee’s role title and current team, and shows their authority under **Employee profile → Delegation**. A whole assignment can transfer once before work starts. Its ID, approved inputs, project restrictions and history stay intact. Revisions stay with the person who delivered.

**Team contributions** let any employee request a specific deliverable while retaining responsibility for the final result. For example, assign Theo “Prepare a checkout plan. Ask Design for a flow and Engineering for an API estimate, then combine them.” With the relevant staff in place, Theo can name contributors or ask for a team and specialty. Deskfolk matches role and working method, related accepted work, availability and workload. Open the task to see the linked contributions and their reviews. Each contribution uses normal office requests, including management review. The original employee resumes after all contributions are accepted.

Each assignment allows one batch of up to three contributors within the ten-prerequisite limit. Supporting tasks can consult others but cannot create another batch. Choose **Independent work only** to disable transfers, team requests and consultations. For Git assignments, read-only restrictions and exclusions apply to all handoffs. An edit assignment can request one implementation alongside read-only contributions. The coordinator continues from the reviewed implementation snapshot.

Everyone, including the VP, takes simulated breaks only while idle. A new task, consultation or manager review starts as soon as the employee is free. Reviews run automatically. Tasks shows who is reviewing each delivery or whose queue it is in.

Give Mara a project in chat. Try “Ask Theo to define a pickup time rule. Draft an announcement once the rule is approved. In parallel, write a list of launch risks.” Mara can assign up to five tasks per plan. A task runs when its employee is available and management has accepted each prerequisite. Independent work runs in parallel across employees. Revisions update waiting tasks to use the revised delivery.

For direct assignments, choose **Assign task** and optionally select up to ten **Prerequisites**. The default lets an employee ask teammates for help. A colleague gets the brief, task discussion and approved inputs, then answers in their own role. The original employee resumes with that reply. Each task allows up to two questions, each adding a colleague response and a follow-up model call. **Independent work only** disables these questions. Include needed context in the brief.

Open **Reports** for team progress, discussions, open issues, next steps and a downloadable Markdown report. Reports are generated as assignments progress. There are no background conversations or scheduled model calls. The VP receives task updates and can summarize recent work when asked.

- A separate manager, team lead or VP signs off on reported risks automatically. Open **Tasks** or **Reports** for the decision, signer, role, time and rationale. Managers can accept scoped risk, require changes, resume a blocker with safeguards up to twice or leave unsafe work on hold. On startup, managers assess outstanding risks from accepted tasks without rerunning the task or changing its acceptance. Sign-off records an internal decision and grants no extra permissions.
- A question for you pauses only that assignment. Open the banner above the floor or **Answer question** in the employee's chat. Type or dictate your answer, then select **Send and resume**. Your answer becomes part of the task discussion. If the VP asks during a consultation, the VP resumes first and advises the original employee. Independent workers can still ask you directly. No background model calls are made to generate questions.
- **Provide new information** lets you supply additional information if needed. Failed requests offer **Retry**.
- You can cancel waiting, queued, blocked or failed tasks. Cancelling a prerequisite pauses its dependents until you supply guidance. Complete or cancel pending assignments before removing a participant.

## Free time

Employees have individual hobbies and can talk about headlines during simulated breaks. On walks they swap jokes and discuss fresh technology, culture and business stories. Choose **Tell me a joke** anytime, or pick the trends topic when fresh stories are available. Select **Interactions → Coffee break** to pick a topic. Every 30 minutes the server requests the public BBC World, Technology, Culture, Business and NASA RSS feeds without including office data. A news scene links to its source and date. Stories older than 72 hours drop out of rotation. Offline, hobbies and other local scenes still work. Social conversations use no model tokens and stay out of work prompts.

## Assigning multiple projects

Open **Projects → Assign projects**. Choose a connected Git repository, an existing office project or **New office project** for work without a repository. Give each one a brief and choose an employee or **Plan & delegate** for the VP. Use **Add another project** for up to 12 distinct projects, then **Start assignments**. Deskfolk checks the entire batch before starting work.

Available employees can work in parallel. Each employee takes one assignment at a time, including VP planning requests. Queued assignments survive restarts. If active work is interrupted, check its status before retrying.

Open **Memory & history** on a project to see its assignments and reports, save standing notes or **Assign more work**. Project records stay in your local office. On a new assignment, the model can receive that project's notes and excerpts from up to four recent accepted reports, including decisions and next steps. This recall skips reversed work and tasks excluded from learning. Solo reports stay with their authors. Recall uses no separate model call. Keep secrets out of notes.

For a technical hold, the VP can ask a relevant colleague for an independent check. To recover missing requirements or check a newer report naming a retained revision, the reviewer, adviser and returning employee can receive up to five matching shared deliveries from the same project, up to 80,000 characters total. The discussion records the sources and reply. Solo, reversed and recall-paused deliveries are excluded. This can trigger one additional review per revision chain. The VP can resume work with safeguards or keep a hold with a specific reason. Delivery still requires a separate review.

Deskfolk gives priority to matching document titles and section headings. A saved search that missed a named document can receive one fresh review. Tasks directly depending on an accepted retrieval also get the matching records while access is available. The limit is 40,000 characters per specification within the shared 80,000-character budget.

For consolidated revisions, Deskfolk compares the latest correction with the preceding distinct revision. It checks both branch tips and parents and identifies the current tree. A previously missing comparison can prompt one further VP decision on a technical hold. Resumed corrections stay local and require review. If verification is still blocked after that comparison, adding new test results alongside the full candidate commit hash in project notes triggers one follow-up review.

Remembering a Git report does not switch branches or merge code. Use a prerequisite to continue from a specific accepted change.

## Git projects

Choose **Projects → Make active for VP chat** to keep a Git repository selected across messages and restarts. Deskfolk verifies the checkout on selection. The VP receives its current branch, commit, working-tree counts and scoped task status on each project conversation. GitHub app visibility is independent of local Git access. **Clear** removes the default. An explicit project or **Chat · No project** overrides it for one message. Disconnecting the project also clears the default.

Direct employee chats also recognize clear commands such as “Please fix the checkout in Sample App” or “Review Sample App”. They become tracked project tasks. Casual questions and requests for opinions stay in chat. You can always select a project explicitly.

When you name one connected repository in a task or a message to your VP, Deskfolk matches its name automatically. Spaces, hyphens, and case can vary. A Git or project cue also lets you use a unique acronym such as “ERP” in “Example-ERP”. A coding follow-up like “also add a batch file to run it” can use the preceding project chat with that VP for 30 minutes. Choose **No project** to opt out. If several names match, select the intended project. A VP plan inherits the selected repository, including work for new hires. Your explicit read-only and exclusion settings still apply.

Automatic access includes editing on implementation assignments. Deskfolk restores active Git grants when the office reopens and when you save access settings. A review or consultation stays read-only. Employees submit file edits through Deskfolk's Git interface even though the model's own shell is read-only.

1. Install Git and open **Projects → Connect Git**. Enter the absolute path to a trusted local repository root with at least one commit. Connect a local clone for a hosted repository.
2. Access is automatic on connected projects, including existing projects after upgrade. Existing Read and Edit settings remain in force. Employees join when assigned or consulted. Under **Access → Access exceptions**, select **No access** to exclude someone or **Read only** to prevent edits. Only connect code you may share with OpenAI. Filenames and requested content are sent to the model. Deskfolk excludes common credential paths, symlinks, submodules, binary data and files larger than 512 KiB. This filtering cannot identify every secret.
3. Choose **New task** to assign a specific employee. Use **Plan with VP** to let the VP choose assignees and specify read or edit work for each step. Direct assignments can create local branches by default. Use “read only” in a task brief for inspection. A consultant can inspect code but cannot commit on another employee’s task. Choose the project above the chat box to dictate or type one assignment. The VP plans and delegates. Other employees take a direct task. The selector resets after sending.
4. Open **Tasks** to see the base commit, inspected files, publishing status and **Review diff**. Deskfolk uses a temporary index to create a local `deskfolk/<random-id>` branch. Commit messages omit the task brief. A revision includes the full corrected change, even if the final step only supplied verification. Rejected intermediate commits stay local.

Assignments start from the local HEAD when work begins. Revisions start from the preceding delivery. Dependent work uses the newest compatible approved snapshot from the same project. If branch histories diverge, integrate them yourself before assigning combined work. No remote fetch, package installation, project scripts or arbitrary shell commands run on behalf of employees.

Choose a publishing policy in **Projects → Access** for each trusted Git repository.

- **Keep local** is the default. Prefix a task or VP plan with **/push** to publish accepted task branches.
- **Push new task branches to origin** automatically publishes approved commits and leaves the checkout alone.
- **Publish to main and sync folder** also fast-forwards `origin/main` and the local checkout when both start from the reviewed base. Keep `main` checked out and clean. Deskfolk never force-pushes, stashes changes, switches branches or resolves conflicts. A protected or moved main, an in-progress Git operation or local changes can leave a published task branch awaiting integration.

Include “local only” in your request to opt out, including delegated work and revisions. Changing a project setting does not publish historical assignments. For an approved local-only revision, **Publish approved snapshot to main** releases just that task in main mode. Use **Tasks** to inspect errors or retry. Deskfolk retries failed automatic publication after about one, two and four minutes while running. It rechecks the origin, edit access, branch and commit ancestry. Unrelated unpublished history stays local. Review the task branch if main has diverged.

For unsafe work, management can reverse an isolated task commit before rework. **Reverse on new local branch** also creates a verified local commit whose parent is the task commit and whose tree matches its original base exactly. It never rewrites an existing branch or a remote. Future work using this input starts from the restored base. Previously merged work and existing downstream branches are unaffected.

Employees inspect UTF-8 text, make exact replacements and add text files in up to eight model rounds per turn. Git whitespace checks, Node syntax checks for JS/CJS/MJS and JSON parsing run before committing. These checks do not exercise the project test suite. Verify behavior before merging. Change grants under **Projects → Access**. Revoking or disconnecting stops further access checks from succeeding. It cannot recall already submitted data, previous commits or saved reports.

## Access and storage

Direct chats and office work use local Codex with **GPT-6.3 Astra** and **high** reasoning. The app checks ChatGPT login and does not require a separate API key. Usage counts toward your plan, including project tasks, handoffs, consultations, revisions, and automatic reviews. There is no fallback model. Internet access and model entitlement are required for AI requests. Browsing the office, opening the dashboard, and simulated social scenes use no model tokens.

Deskfolk handles plans, analysis, drafts and local Git changes. Each office request starts a fresh Codex process with the employee’s profile. Deskfolk handles authorized Git operations. Chat includes up to 16 recent messages in scope. Tracked tasks use their own discussion and approved inputs (up to 12,000 characters per delivery). The VP sees project reports and work samples only for authorized projects.

The server listens on loopback only. On Windows the default office lives in `%LOCALAPPDATA%\Deskfolk\Offices\<installation-id>\office.json`. Other systems use the local data directory. The ID derives from the installation path. Moving or renaming the installation changes the ID. The server prints the exact location at startup. To choose another directory, set `DESKFOLK_DATA` to a path outside any Git repository. Stop the server before copying or restoring the file.

Upgrades import the previous `.deskfolk/office.json` once when the default location is empty. The old copy stays ignored. Keep backups and downloaded reports outside repositories. Records are unencrypted and accessible to processes with access to your files. Firing retires an agent and retains past records. Interrupted requests can be retried from chat or the relevant work list.

### Git privacy checks

Run `node protect-git.mjs audit` to check reachable commits for private file paths, recognizable Deskfolk databases and report exports. Run `node protect-git.mjs install` from the repository root to install local pre-commit and pre-push checks. They refuse to overwrite existing hooks. Each clone needs its own installation. The checks examine staged files and outgoing commits, including earlier commits containing files removed later. They stop if the content being checked exceeds the 64 MiB buffer.

Git ignores common local files and exports. The checks cannot recognize every secret, pasted conversation, renamed older task export or archive. Review diffs and Git author information before sharing. Local hooks can be bypassed. Deskfolk applies its own file safeguards when creating isolated project branches and when publishing accepted commits.

# Deskfolk 1.1.0

A local pixel office for a team of AI employees. Each has a persistent identity, its own conversation, and a working method that shapes its deliverables.

## Start on Windows

Double-click **Start Deskfolk.bat**. Keep the server window open. The office runs at [127.0.0.1:4376](http://127.0.0.1:4376).

Use Node.js 22.13 or later and sign in to Codex with ChatGPT. The launcher installs JavaScript dependencies on first use. It looks for the Windows Codex desktop package and falls back to a Codex executable on PATH. If the desktop app updates while the office is running, restart the server.

From a terminal, run `npm ci` and `npm start`. Run `npm test` to exercise the workflows and local HTTP server with isolated records. Tests do not submit model requests.

## Your first day

- Select **Mara Reyes**, your VP, and try “We’re building a booking tool for a small clinic. Ask Theo to define the first release, then tell me who to hire next.” Mara recommends a candidate when she sees a staffing gap. You can edit or approve the hire.
- **Theo Park** is the Business Systems Analyst Mara hired when the office opened. He works through requirements, edge cases, and acceptance criteria.
- Click a desk to chat. The microphone puts a transcript in the message box. Edit and send it. Browser dictation needs microphone permission and a supported speech service, which may process audio online. On Windows, focus the message box and use **Win + H** as a fallback. Settings includes language and spoken replies.
- Use **Assign task** for tracked work. Open **Tasks** to download the delivered Markdown, accept it, or request a revision. A revision creates a follow-up assignment. Chat alone creates a task only when the VP delegates.
- **Reviews** lets the VP evaluate another employee using up to five deliveries and your feedback. The VP initiates a review after a revision request or three accepted tasks since the last review. Reviews provide advice. Only you can fire an agent.
- Use **Team** to open a profile, evaluate or fire an agent. A replacement VP or analyst becomes available under **Hire agent** if the role is vacant. More than four agents occupy additional floors.

## Working together

Give Mara a project in chat. Try “Ask Theo to define a pickup time rule. Draft an announcement once I approve the rule. In parallel, write a list of launch risks.” Mara can assign up to five tasks per plan. A task runs when its employee is available and you have accepted each prerequisite. Independent work runs in parallel across employees. Revisions update waiting tasks to use the revised delivery.

For direct assignments, choose **Assign task** and optionally select up to ten **Prerequisites**. The default lets an employee ask teammates for help. A colleague gets the brief, task discussion and approved inputs, then answers in their own role. The original employee resumes with that reply. Each task allows up to two questions, each adding a colleague response and a follow-up model call. **Independent work only** disables these questions. Include needed context in the brief.

Open **Reports** for team progress, discussions, open issues, next steps and a downloadable Markdown report. Reports are generated as assignments progress. There are no background conversations or scheduled model calls. The VP receives task updates and can summarize recent work when asked.

- A risk lets work continue. **Address risk** records your decision.
- A blocker pauses the affected task. **Respond and resume** passes your decision back to the employee. Failed requests offer **Retry**.
- You can cancel waiting, queued, blocked or failed tasks. Cancelling a prerequisite pauses its dependents until you supply guidance. Complete or cancel pending assignments before removing a participant.

## Access and storage

Every request runs through local Codex with **GPT-6.3 Astra** and **high** reasoning. The app checks ChatGPT login and does not require a separate API key. Usage counts toward your plan, including handoffs, revisions, and automatic reviews. There is no fallback model. Internet access and model entitlement are required.

Deskfolk handles text deliverables such as plans, analysis, drafts and code snippets. Agents have no app controls for external actions, editing your projects, or sending messages outside Deskfolk. Each request starts a fresh read-only Codex process with the employee’s profile. Chat includes up to 16 recent messages. Tracked tasks use their own discussion and approved inputs (up to 12,000 characters per delivery). The team directory is shared. The VP sees reports, delegated work and task samples used in reviews.

The server listens on loopback only. The single-user office is stored unencrypted in `.deskfolk/office.json`, excluded from Git. Other local processes with access to the computer may be able to read it. Firing retires an agent and retains past records. Stop the server before copying or restoring the office file. Interrupted requests can be retried from chat or the relevant work list.

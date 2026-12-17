# Approval Studio: instruction manual

This manual is for Antigravity, the AI coding agent building this feature. Read all of it before changing any code.

The product owner is available while you work. **If anything here is unclear, conflicts with the code, or forces a guess, stop and ask before building.** Section 13 lists questions you should confirm first.

---

## 0. Contents

1. Goal
2. Ground rules (read first)
3. The project in brief
4. How approvals work today
5. Concepts and vocabulary
6. Behaviour rules (the spec)
7. Data model
8. Building blocks to create
9. Screens and UI
10. Changes to existing code
11. Build phases and checkpoints
12. Tests and acceptance checks
13. Questions to confirm with the product owner before you start
14. Final report format

---

## 1. Goal

Today the prototype's approval rules come from a spreadsheet (the "DUTRO Mechanism Sheet"). A Python script turns it into a code file. That is hard to keep up to date, so **the spreadsheet is being retired.** The approval rules will be created, seen and changed **inside the prototype**, and the prototype becomes the single source of truth.

You are building three linked pieces that all read and write **one shared set of saved rules**:

1. **Editing view with an Approval Inspector.**
   - A right-side pane.
   - In Editing view, clicking any action button opens the pane instead of running the action.
   - The pane tells you whether the button has an approval chain, explains how it works, and lets you turn an approval on or off or change it.
2. **End-user view.**
   - The normal product, exactly as a real user (for example a DPO) sees it, with no pane.
   - Buttons behave according to the current rules.
   - A single switch in the header moves between Editing and End-user view.
3. **Admin › Approval Mechanisms.**
   - A dashboard listing every action button with its approval rule, grouped by landscape and screen.
   - You can see and edit every rule from there, and view a change log.

A change made in any of the three must show in the other two straight away, without a reload.

---

## 2. Ground rules (read first)

These rules are **non-negotiable**.

1. **Make no unnecessary changes.**
   - Don't refactor, rename, reformat, restyle or "clean up" code this feature doesn't need.
   - Don't change any screen's layout, copy or behaviour beyond what this manual asks.
   - If you think something else should change, **ask first**.
2. **Don't bump the main store's version.** `useApp` in `src/store/app.ts` is persisted as `dutro-prototype` with `version: 4`. Bumping it wipes the user's saved data. Put all new state in **new** persisted stores.
3. **Everything persists.** Every rule change, request and view setting must survive a page reload, and a sign-out followed by a sign-in.
4. **Nothing changes by default.** Until someone edits a rule, every button must behave exactly as it does today. The existing tests (`src/approvals/company.test.ts`, `src/approvals/store.test.ts` and the rest) must pass **unchanged**.
5. **Don't commit or push** with git, unless the product owner asks.
6. **Don't touch** `docs/crawl/`, `scripts/` (apart from the one deprecation comment in section 10), `vercel.json` or the build configuration.
7. **Use only generic demo names.** No real company or client names anywhere.
8. **Use the existing UI kit** in `src/components/ui.tsx`: Button, IconButton, Drawer, Modal, FormModal, FormField, Table, Pill, Segmented, MultiPick, FilterSelect, Card, SectionLabel, Avatar and KpiStrip. Use toasts from `src/toast/toast.ts` and icons from `lucide-react`. **Don't add npm packages.**
9. **Keep TypeScript strict and clean:** no `any`, no `@ts-ignore`.
10. **Every checkpoint must pass all three checks:** `npx tsc -b`, `npx vitest run` and `npm run build`.

---

## 3. The project in brief

- **What it is:** a frontend-only prototype of a privacy-compliance (DPO) product. There is no backend; all data is mock data kept in `localStorage`.
- **Stack:** React 18, Vite, TypeScript, Zustand 5 with `persist`, Tailwind 4, vitest, @xyflow/react and react-router-dom.
- **Run:** `npm run dev`, then open http://localhost:5173. On the login page you can sign in with the demo-account buttons.
- **Landscapes** (sidebar groups):
  - **Company Landscape:** Company Profile, Global Framework, Dashboard, Data Lineage, Workspace.
  - **Department Landscape:**
    - Discovery, per department, with tabs: Overview/questionnaire, Business Process, Control Framework, Data Lineage, Data Flow Diagrams;
    - Business Process records (`src/pages/company/process/`): RecordPage, PiaPage, GapAnalysisPage, ControlMappingPage, DeptLineage;
    - Vendors;
    - Evidence Bank.
  - **Risk Landscape:** Org-Wide Gap Assessment, Gap Analysis, Risk Register.
  - **Cookie Consent** and **Universal Consent** (`src/pages/cookie/`, `src/pages/company/UniversalConsent.tsx`).
  - **Admin:** `src/pages/admin/`, with Users, Projects, Prompts, Case Laws, User Access, and routes in `src/App.tsx` guarded by `AdminOnly`.
  - **Approvals** page: the review queue, My submissions, and the Approval rules tab.
- **Roles** (`src/auth/permissions.ts`):

  | Role id | Label | Rank | Demo user |
  |---|---|---|---|
  | `dept_poc` | Dept POC | 2 | – |
  | `dept_owner` | Dept Owner | 3 | – |
  | `consultant` | Consultant | 4.5 | – |
  | `program_owner` | Program Owner | 5 | – |
  | `dpo` | DPO | 6 | Dana Okafor |
  | `enterprise_admin` | Enterprise Admin | 7 | Alex Morgan |

  All demo people are in `src/mock/users.ts` (`DEMO_USERS`, `roleForUser`).
- **Signed-in user:** `useAuth` (`src/auth/useAuth.ts`, persisted as `dutro-auth`) holds `role`, `userId` and `setRole(role)`.

---

## 4. How approvals work today

Read these files fully before designing anything:

| File | What it does |
|---|---|
| `src/approvals/types.ts` | `ApprovalRule { id, task, landscape, screen, submittedBy: Role[], l1: Role, l2: Role \| null, uiGuideRows }` |
| `src/approvals/rules.generated.ts` | 37 rules generated from the spreadsheet by `scripts/import-approval-rules.py` |
| `src/auth/permissions.ts` | `approvalMode(role, taskId)` returns `'submit' \| 'direct' \| 'denied'`: roles in `submittedBy` submit; `l1`, `l2` and any role ranked at or above `l1` act directly; everyone else is denied. It also has `CAPABILITIES`, `MATRIX`, `CAPABILITY_APPROVAL` (capability → task), `can()` and `guard(cap, label, fn)` (shows the Forbidden toast). |
| `src/approvals/run.ts` | `withApproval(input, run, deniedLabel, onSubmitted?)` is the single entry point a button uses: it runs now, submits a request, or shows Forbidden. Also `submitLabel` / `useSubmitLabel` ("Save" → "Submit for review") and `approverName(role)`. |
| `src/approvals/store.ts` | The request queue, persisted as `dutro-approvals`: `submit`, `approve`, `reject`, `escalate`, comments and history. `ApplyAction` is a serialisable change applied on approval (`company.edit`, `list.add`, `list.addMany`, `list.update`, `list.remove`, `list.set`, `process.update`, `process.delete`, `batch`). `revert` undoes a temporary status on reject or withdraw. |
| `src/approvals/scope.ts` | `scopeOf(request, records, processes)` works out a request's department and process. |
| `src/approvals/wired.ts` | `WIRED_TASKS`: where each task's button lives, shown in Approvals › Approval rules. |
| `src/approvals/activity.ts` | `logActivity(...)`: writes to the Dashboard's Compliance Feed. |
| `src/approvals/ReviewQueue.tsx`, `ReviewDrawer.tsx`, `SubmissionDetails.tsx`, `PendingBadge.tsx`, `hooks.ts` | The review UI: the queue, the request drawer (approve, reject, escalate, comment), and the "Pending" badge on records. |

**Today's chain** is at most two levels: L1 reviews and can approve or escalate to L2, and L2 approves or rejects. Rejection ends the request.

---

## 5. Concepts and vocabulary

| Term | Meaning |
|---|---|
| **Action** | One button, or one clickable control, that does something: e.g. "Accept control" in the Control Mapping Agent. Each action has a stable id. |
| **Action registry** | The code list of all actions, with their landscape, screen and where to find them. |
| **Rule** (policy) | The saved approval settings for one action. |
| **Who can use it** | Roles allowed to click the action at all. Anyone else gets Forbidden. |
| **Submitters** | Roles whose click becomes a request instead of running straight away. |
| **Chain** | The ordered list of reviewers (levels). It can have any length, 1 or more, and differs from action to action. |
| **Approval style** | Per action, how the chain is walked (see 6.3). |
| **Request** | A submitted click waiting in the queue, with the chain it was submitted under. |
| **Editing view / End-user view** | The two modes of the prototype, switched in the header. |

---

## 6. Behaviour rules (the spec)

### 6.1 Rules are per button

- Every action has **one rule** for the whole company.
- **No per-department or per-process overrides.** The product owner chose "per button only".
- Two buttons can share the same rule only if they are the same action. Otherwise each button has its own.

### 6.2 What a rule contains

- **Approval:** on or off.
  - **Off:** the action runs straight away for every role in *Who can use it*.
  - **On:** roles in *Submitters* create a request. The other allowed roles run it straight away.
- **Who can use it:** a set of roles.
- **Submitters:** a subset of *Who can use it*.
- **Chain:** an ordered list of 1–N roles, e.g. `[dept_owner, dpo, enterprise_admin]`.
  - Fully customisable per action: 1 level, 2, 3 or more.
  - A role may appear only once in the chain.
  - A submitter can't also be in the chain.
- **Approval style** (see 6.3).
- **Note:** optional free text explaining the rule.

### 6.3 How a request moves through the chain

The product owner's instruction is: **"If levels are defined, the first level can either escalate it, or finish it themselves if they are sure."** The current reviewer always has three choices:

- **Approve and finish:** the change applies now, and the request is complete.
- **Escalate:** the request moves to the next level in the chain, with an optional comment. The next level gets the same three choices. The last level can't escalate.
- **Reject:** see 6.4.

This is the default **Approval style**, called "Any level can finish". Because the owner said this "depends on the button", each rule also has a second style:

- **"Every level must approve":** approving at a level moves the request to the next level automatically. The change applies only when the **last** level approves.

> Confirm with the product owner (section 13, Q1) that a per-button choice between these two styles is wanted. If they say only "Any level can finish", build just that and leave out the setting.

### 6.4 Rejection

- A rejection at **any** level **ends** the request.
- A comment is required.
- Nothing changes in the data, and any temporary state (e.g. "Under Review") is reverted through the existing `revert` mechanism.
- The submitter sees "Rejected" with the comment and can edit and resubmit.

### 6.5 Who acts directly when approval is on

- If you're in *Who can use it*, **not** a submitter, and **not** in the chain, you act directly.
- Chain members also act directly when **they** click the button themselves. Their own click doesn't need approval.
- Everyone outside *Who can use it* gets the Forbidden toast. Use the existing `showForbidden`.

### 6.6 Changing a rule while requests are pending

- A request keeps the **chain and style it was submitted under**: store a snapshot on the request.
- Rule changes apply only to **new** clicks.
- The Inspector and the Admin page show a note: "N requests still follow the previous rule."

### 6.7 Which buttons can carry a rule

The product owner wants to decide this button by button from the pane. So the registry must cover **every clickable action** in the product, of four kinds:

| Kind | Examples | What "approved" means |
|---|---|---|
| `data` | Add, edit, delete, accept, reject, upload, link, unlink | The stored change (`ApplyAction`) is applied on final approval. |
| `agent` | Run gap analysis, run control mapping, generate PIA, any AI agent button | On final approval the agent run is carried out. If the run can't be stored as an `ApplyAction`, use a **one-time pass** (below). |
| `export` | Export PDF, CSV or XLSX; download a file | One-time pass. |
| `send` | Send a message, invite a user, share | Stored action if possible; otherwise a one-time pass. |

**One-time pass:**
- When the request is approved, the submitter can perform that action once.
- In *My submissions*, show a **"Run now"** button for the approved request. The action's button also shows a small "Approved: run once" badge.
- Using the pass consumes it.
- Store passes in the new policy store (section 7), keyed by action id, user id and target.

**Not actions:** navigation, opening a drawer or tab, filters, search and sorting are never registered.

### 6.8 Defaults (seed)

When there's no saved rule for an action:

1. **Linked to one of the 37 old rules** (`seedTask`):
   - `approval: on`;
   - `submitters = rule.submittedBy`;
   - `chain = [rule.l1, rule.l2]` without the null;
   - style "Any level can finish";
   - `whoCanUse` = submitters plus every role today's `approvalMode` treats as `'direct'`.
2. **Otherwise:**
   - `approval: off`;
   - `whoCanUse` = the roles allowed today. If the button is wrapped in `guard(cap, …)` or checked with `can(…)`, use the roles `MATRIX` allows for that capability; otherwise all roles;
   - suggested chain `[dpo]` for when someone turns approval on.

With these defaults, every button must behave exactly as today (ground rule 4).

### 6.9 Who can edit rules

**Everyone (demo mode).** Any signed-in role can open the Editing view, the Inspector and Admin › Approval Mechanisms. Every edit is logged with the person and the time.

**Rules are global, not per login.** The purpose of this feature is to *design* the approval mechanism, not to model who may edit it.

- There is exactly **one** set of rules for the whole prototype. It does not depend on which role is signed in.
- A rule saved while signed in as the DPO is the same rule that a Consultant, Dept Owner or anyone else sees in the pane afterwards. Any of them can change it again, and every role then sees the latest version.
- Logging in as different roles (or using **View as**) exists only to see the **End-user view**: how the rule behaves for that role (acts directly, submits for review, reviews, or is blocked).
- Example:
  1. Signed in as DPO, open Accept control in Editing view and set it to "Consultant submits → DPO approves, or escalates to Enterprise Admin, who approves or rejects". Save.
  2. Sign out, then sign in as Consultant. Accept control in Editing view shows that same rule, already set, and it can be edited further.
  3. In End-user view, the Consultant's click goes to the DPO for review.

### 6.10 Editing view: clicks

In the Editing view, clicking a registered action **opens the pane only**. The action doesn't run. The pane has a **"Test the button"** button that performs the click as the current role, following the current rule.

---

## 7. Data model

Create these in a new file, `src/approvals/policy.ts`, as a new Zustand store persisted as **`dutro-approval-policy`**, starting at version 1.

```ts
import type { Role } from '../auth/permissions';

export type ApprovalStyle = 'any-level-can-finish' | 'every-level-must-approve';
export type ActionKind = 'data' | 'agent' | 'export' | 'send';

export interface Rule {
  approval: boolean;
  whoCanUse: Role[];
  submitters: Role[];
  chain: Role[];            // ordered, length >= 1 when approval is on, no duplicates
  style: ApprovalStyle;
  note?: string;
}

export interface SavedRule extends Rule {
  actionId: string;
  updatedAt: string;
  updatedBy: string;        // person name
}

export interface RuleChange {
  id: string;
  actionId: string;
  at: string;
  by: string;               // person name
  byRole: Role;
  before: Rule | null;      // null = was the default
  after: Rule | null;       // null = reset to default
}

export interface OneTimePass {
  id: string;
  actionId: string;
  userId: string;
  target?: string;
  requestId: string;
  grantedAt: string;
  usedAt?: string;
}

interface PolicyState {
  saved: Record<string, SavedRule>;   // only actions someone changed
  log: RuleChange[];                  // newest first, cap 500
  passes: OneTimePass[];
  setRule(actionId: string, rule: Rule): void;
  resetRule(actionId: string): void;
  resetAll(): void;
  grantPass(p: Omit<OneTimePass, 'id' | 'grantedAt'>): void;
  usePass(actionId: string, userId: string, target?: string): boolean;
}
```

**Required functions:**

- `defaultRule(actionId): Rule`: section 6.8.
- `ruleFor(actionId): Rule`: the saved rule if there is one, otherwise the default.
- `modeFor(role, actionId): 'direct' | 'submit' | 'denied'`: section 6.5.
- `describeRule(rule): string`: one plain-language paragraph for the pane, e.g. *"A Consultant's click is sent to Dept Owner (…) for review. Dept Owner can approve it or escalate to DPO (Dana Okafor); DPO can approve it or escalate to Enterprise Admin (Alex Morgan). Program Owner, DPO and Enterprise Admin act directly. Dept POC is blocked."* Use `approverName()` from `run.ts`.
- `validateRule(rule): string[]`: the error messages for the editor (section 9.3).

**Request changes** in `src/approvals/store.ts`:

- Add `actionId?: string`, `chain?: Role[]`, `style?: ApprovalStyle` and `level?: number` (current index in the chain) to `ApprovalRequest`.
- These must be optional, so requests already saved in `dutro-approvals` still load. When a request has no `chain`, fall back to its existing `l1`/`l2` behaviour.
- Keep `l1` and `l2` filled (`chain[0]` and `chain[1] ?? null`), so the existing UI keeps working while you extend it.

---

## 8. Building blocks to create

### 8.1 Action registry: `src/approvals/actions.ts`

```ts
export interface ActionDef {
  id: string;             // stable dotted id, e.g. 'dept.bp.controlMapping.acceptControl'
  label: string;          // 'Accept control'
  kind: ActionKind;
  landscape: 'Company Landscape' | 'Department Landscape' | 'Risk Landscape'
           | 'Cookie Consent' | 'Universal Consent' | 'Admin' | 'Approvals';
  screen: string;         // 'Discovery › Business Process › Control Mapping Agent'
  where: string;          // how to find it: 'Open a record › Control Mapping › Accept on a suggested control'
  seedTask?: string;      // id of the old APPROVAL_RULES entry, if any
  capability?: string;    // existing guard/can capability, if any
}
export const ACTIONS: ActionDef[];
export const actionById: (id: string) => ActionDef | undefined;
```

**Id convention:** `<landscape>.<screen>.<area>.<verb>`, in camelCase, e.g.:
- `company.profile.details.edit`;
- `company.framework.control.add`;
- `dept.bp.controlMapping.acceptControl`;
- `dept.bp.controlMapping.removeControl`;
- `risk.gaps.gap.delete`;
- `company.workspace.message.attachEvidence`.

`WIRED_TASKS` in `wired.ts` must become **derived from** `ACTIONS`. Don't keep two lists.

### 8.2 One entry point for every action: extend `withApproval`

**Add to `SubmitInput`:** `actionId: string` (required for new code), plus optional `kind`.

**`withApproval(...)` must:**
1. Find the role, then `modeFor(role, actionId)`.
2. Handle each result:
   - **`'direct'`:** run, then log activity as today.
   - **`'denied'`:** Forbidden, as today.
   - **`'submit'`:**
     - First check for an unused one-time pass for this user, action and target. If there is one, consume it and run.
     - Otherwise create a request that carries a snapshot of `chain` and `style`, starting at `level: 0`. The first reviewer is `chain[0]`. Toast as today, naming the first reviewer and that it can be escalated.
3. Keep the old `taskId` path working: if only `taskId` is given, look up the action whose `seedTask` equals it.

**Buttons with no data change** (`agent`, `export`, `send` that can't be stored) also go through `withApproval`. On final approval, grant a one-time pass instead of applying an `ApplyAction`.

**Add helpers:**
- `useActionLabel(actionId, label)`: like `useSubmitLabel`, it shows "Submit for review" when the current role would submit.
- `useActionMode(actionId)`: so buttons can hide or disable themselves exactly as today.

### 8.3 Marking buttons

- Every registered button gets the attribute **`data-action="<action id>"`**.
- That's all the Editing view needs. Don't write per-button Inspector code.

### 8.4 Studio store: `src/approvals/studio.ts`

- Persisted as **`dutro-studio`**: `{ view: 'edit' | 'live', inspecting: string | null }`.
- Default view: `'live'`.

### 8.5 The click interceptor: `src/approvals/StudioInterceptor.tsx`

- Mount it **once** in `src/layouts/AppShell.tsx`.
- When `view === 'edit'`, add a **capture-phase** `click` listener on `document`. If the click lands on or inside a `[data-action]` element:
  - call `preventDefault()` and `stopPropagation()`;
  - set `inspecting` to that action id;
  - remember the clicked element, for "Test the button".
- **"Test the button":** set a one-shot bypass flag, call `element.click()`, then clear the flag.
- When `view === 'live'`, there is no listener and no effect at all.

---

## 9. Screens and UI

### 9.1 Header switch (AppShell)

- Add a `Segmented` control to the right side of the header: **Editing view | End-user view**.
- Next to it, add a **"View as"** select with the six roles. It calls `useAuth.getState().setRole(role)`, so the product owner can check what each role sees without signing out.
- In **Editing view only**, show a thin amber bar under the header: "Editing view: clicking a button shows its approval rule instead of running it."

### 9.2 Button markers (Editing view only)

Registered buttons get:

- a 1px dashed outline;
- a small dot in the top-right corner:

  | Dot | Meaning |
  |---|---|
  | Green | No approval |
  | Amber | Approval on, and the current role would submit |
  | Blue | Approval on, and the current role acts directly |
  | Grey | The current role is blocked |

Do this with **one global CSS rule** keyed on `[data-action]` and a `data-studio="edit"` attribute on `<body>`. The dot colour comes from a `data-action-state` attribute that the interceptor sets on each `[data-action]` element; refresh it when the rules or the role change. **Don't edit each button's styles.**

### 9.3 Approval Inspector: `src/approvals/Inspector.tsx`

A right-side **Drawer**, about 480px wide.

**Header:**
- the action label;
- breadcrumb: Landscape › Screen;
- the `where` text in muted type;
- a Pill for the kind (`data`, `agent`, `export` or `send`).

**Section "Current rule":**
- **Approval off:** the text "No approval on this action. It runs straight away for: <roles>. Blocked for: <roles>." and a primary button, **Add an approval**.
- **Approval on:**
  - the `describeRule()` paragraph;
  - a **chain diagram**: a horizontal row of steps, Submitters → Level 1 → Level 2 → … → Applied. Under each level, show the person who holds that role. With "Any level can finish", draw a small "can approve here" tick under every level. Below the row, a grey "Blocked" lane lists the blocked roles;
  - the style, shown as a Pill.

**Section "Edit":**
- **Approval:** a switch.
- **Who can use it:** role chips, as a multi-select.
- **Submit for review:** role chips, offering only roles in *Who can use it*.
- **Approval chain:** an ordered list with "Add level" (pick a role), drag or up/down to reorder, and a remove (×) on each level. Any length is allowed.
- **Approval style:** a Segmented control, "Any level can finish" | "Every level must approve" (unless Q1 in section 13 removes it).
- **Note:** a text area.

**Validation**, shown inline; Save is disabled while there are errors:
- With approval on, the chain has at least 1 level.
- There are no duplicate roles in the chain.
- No submitter is in the chain.
- With approval on, there is at least one submitter.
- Every chain role is in *Who can use it*. Add it automatically, with a hint.

**Footer:**
- **Save:** writes the rule, adds a log entry, and toasts "Approval rule updated".
- **Reset to default:** asks for confirmation first.
- **Test the button**.
- **Open in Admin:** goes to `/admin/approvals?action=<id>`.

**Below the editor:**
- "N requests pending under this action", with N > 0 noting they follow their original rule;
- the last 5 log entries for this action.

**The same editor appears in the Admin page.** Build it as a shared `RuleEditor` component.

### 9.4 Admin › Approval Mechanisms: `src/pages/admin/ApprovalMechanisms.tsx`

- **Route:** `/admin/approvals`, using the `AdminOnly` pattern in `App.tsx`, but allowed for every role (demo mode; see 6.9). Add an "Approval Mechanisms" link in the Admin navigation, next to the existing admin links.
- **KPI strip:**
  - actions registered;
  - with approval;
  - without approval;
  - pending requests;
  - rules changed (the count of saved rules).

**Tab "All actions":**
- A table grouped by Landscape, then Screen, with collapsible group headers.
- Columns:
  - Button, with its label and `where` in muted text;
  - Kind;
  - Approval: an inline switch that opens the RuleEditor when switched on for the first time;
  - Who can use;
  - Submit for review;
  - Chain, shown as `Dept Owner → DPO → Enterprise Admin`;
  - Style;
  - Last changed, by whom.
- Filters: landscape, screen, kind, approval on/off, a role (actions where it submits, reviews or is blocked), and a text search.
- Clicking a row opens the **RuleEditor** in a Drawer.
- `?action=<id>` in the URL opens that row directly.

**Tab "By role":**
- Pick a role. The table shows, per action, what that role experiences: *Acts directly*, *Submits to <first level>*, *Reviews at level N*, or *Blocked*.
- This is the "what will a DPO see" view.

**Tab "Change log":**
- Every `RuleChange`, newest first, showing the action, who, when, and a readable before → after diff.
- Filters: action, person, date.

**Toolbar:**
- **Export:** CSV and XLSX. Columns: Landscape, Screen, Button, Where, Kind, Approval, Who can use, Submit for review, Chain, Style, Note, Last changed, Changed by. Use `src/lib/exports.ts`. **Export only; no import**, because the spreadsheet is retired.
- **Reset all to defaults:** a confirm Modal saying it can't be undone.

### 9.5 Approvals page

The existing **Approval rules** tab must read from the new registry and rules. It becomes a read-only list with an "Edit in Admin" link. Change nothing else on that page.

### 9.6 Review drawer (multi-level)

Update `ReviewDrawer.tsx` and `ReviewQueue.tsx` so that:

- a request is waiting for `chain[level]`;
- the reviewer sees **Approve** (meaning "approve and finish" with "Any level can finish", or "approve and pass on" with "Every level must approve"), **Escalate to <next role>** (hidden at the last level and with "Every level must approve"), and **Reject** (comment required);
- the history shows every level's decision;
- the "Waiting for your review" list includes a request when `chain[level]` is the viewer's role, and keeps today's behaviour for requests with no chain.

---

## 10. Changes to existing code (the only ones allowed)

1. `src/auth/permissions.ts`: `approvalMode(role, taskId)` reads from the new rules (through the action whose `seedTask` is `taskId`). Nothing else in this file changes.
2. `src/approvals/run.ts`: extend `withApproval` as in 8.2, and add `useActionLabel` and `useActionMode`.
3. `src/approvals/store.ts`: the optional request fields from section 7, multi-level `approve` and `escalate`, one-time passes on approval, and multi-level rejection. Keep every existing export working.
4. `src/approvals/wired.ts`: derive from `ACTIONS`.
5. `src/approvals/rules.generated.ts`: add only a header comment: "Seed only. The spreadsheet is retired; rules are edited in Admin › Approval Mechanisms."
6. `scripts/import-approval-rules.py`: add only a deprecation comment at the top.
7. `src/layouts/AppShell.tsx`: the header switch, the View-as select, the Editing bar, `<StudioInterceptor/>` and `<Inspector/>`.
8. `src/App.tsx`: one route. The admin navigation: one link.
9. **Each page with action buttons:**
   - add `data-action="…"`;
   - route the click through `withApproval` with its `actionId`;
   - for buttons that change data directly today, express the change as an `ApplyAction`. If none of the existing kinds fit, add a **new** kind in `store.ts` and handle it in `approve` and in `scope.ts` `touched()`.
   - **Don't change anything else on those pages.**

---

## 11. Build phases and checkpoints

Stop at the end of each phase and report to the product owner (section 14) before continuing.

### Phase A: foundation and Company Landscape

- Sections 7, 8 and 9 in full: policy store, registry, interceptor, Inspector, header switch, Admin page, multi-level review.
- Register **every** action in the Company Landscape:
  - Company Profile (all three tabs, including legal entity and department add, edit, delete and view-only exclusions);
  - Global Framework;
  - Dashboard;
  - Data Lineage (Rebuild lineage, Save my view, Run impact, Export);
  - Workspace (send, attach, create channel, delete evidence).
- Move all 37 old rules onto actions, even if those actions' pages are registered in later phases. Their `seedTask` must exist so `approvalMode` keeps working.
- **Checkpoint:** all checks green, plus screenshots of:
  - the Inspector on "Edit company details";
  - the Admin page;
  - Editing view vs End-user view.

### Phase B: Department Landscape

- Discovery: questionnaire, Business Process list and record, PIA, Gap Analysis, **Control Mapping Agent**, Control Framework, Data Lineage and Data Flow Diagrams.
- Vendors and Evidence Bank.
- `ControlMappingPage.tsx`: **Accept control** and **Remove control** are separate actions. Also register the "run agent" buttons as `agent` actions.
- **Checkpoint:** all checks green, plus the manual test in 12.2.

### Phase C: everything else

- Risk Landscape, Cookie Consent, Universal Consent, Admin pages and the Approvals page's own buttons.
- **Checkpoint:** all checks green. Keep `src/approvals/coverage.md` as a checklist of every action per landscape and screen, all ticked, or listing anything left with the reason.

---

## 12. Tests and acceptance checks

### 12.1 Automated: `src/approvals/policy.test.ts` (vitest)

1. **Same as today:** with defaults, `modeFor(role, action)` equals the old `approvalMode(role, seedTask)` for all 37 seeded actions and all six roles.
2. **Turn on approval:** for `dept.bp.controlMapping.acceptControl`, set submitters `[consultant]`, chain `[dpo]`. Then:
   - a Consultant's Accept creates a Pending request and the control is not accepted yet;
   - the DPO approves and the control is accepted;
   - a DPO's own click is direct.
3. **Three-level chain, any level can finish:** chain `[dept_owner, dpo, enterprise_admin]`.
   - Dept Owner escalates, DPO approves, and the change applies; Enterprise Admin is never asked.
   - In a separate run, Dept Owner approves straight away and the change applies.
4. **Every level must approve:** the same chain. The change applies only after Enterprise Admin approves; Dept Owner's and DPO's approvals pass it on.
5. **Rejection:** DPO rejects at level 2. The request ends, nothing changes, and the temporary state is reverted.
6. **Rule change while pending:** submit under chain `[dpo]`, then change the rule to `[program_owner]`. The pending request is still DPO's, and a new click goes to Program Owner.
7. **Approval off:** the Consultant's click is direct.
8. **Blocked:** a role removed from *Who can use it* gets `'denied'`.
9. **One-time pass:** an `export` action with approval on; the request is approved; the pass is used once; a second click needs a new request.
10. **Persistence:** saved rules, log and passes survive a store rehydrate from the persisted JSON.

**All existing tests must pass unchanged.**

### 12.2 Manual, in the browser

1. In End-user view, as Consultant, Accept control runs straight away (the default: no approval).
2. Switch to Editing view and click Accept control. The pane says "No approval".
3. Click Add an approval and set: submit for review Consultant; chain Dept Owner → DPO; style "Any level can finish". Save.
4. Back in End-user view as Consultant, click Accept control. You get "Submitted for review", and the control is not accepted yet.
5. View as Dept Owner: the request is in their queue. Escalate it.
6. View as DPO: the request is in their queue. Approve it, and the control is accepted.
7. Admin › Approval Mechanisms shows the rule and the change log entry. The By role tab for Consultant shows "Submits to Dept Owner".
8. Reload, then sign out and sign in again: everything is still there.
9. Spot-check five unrelated buttons in End-user view. They behave exactly as before.

---

## 13. Questions to confirm with the product owner before you start

Ask these first, then build:

1. **Approval style per button.** Should each button offer both "Any level can finish" (any level can approve and finish, or escalate) and "Every level must approve"? Or only the first?
2. **Chain members clicking the button themselves.** Section 6.5 says they act directly. Confirm.
3. **One-time passes** for exports, agent runs and sends: is "Run now in My submissions, once" the behaviour they want?
4. **The "View as" switch:** should it stay in End-user view too, or only appear in Editing view?
5. **Admin navigation placement:** where exactly should "Approval Mechanisms" sit in the admin menu?
6. **Anything you find in the code that contradicts this manual.** Ask; don't decide alone.

---

## 14. Final report format (at every checkpoint)

1. **Summary:** what was built in this phase, in three to six lines.
2. **Files changed:** each path with one line on why. Flag anything changed outside the list in section 10, with the reason.
3. **Actions registered:** a count per landscape and screen, and anything left unregistered with the reason.
4. **Checks:** the output tails of `npx tsc -b`, `npx vitest run` and `npm run build`.
5. **Screenshots** listed for the phase.
6. **Open questions** for the product owner.

---

## 15. Addendum 1: review corrections, every button in the pane, and "What users see"

This section comes after the first build (Phases A–C). Where it differs from earlier sections, **it wins.** All the ground rules in section 2 still apply. In particular, **don't change anything this section doesn't ask for.**

### 15.1 Corrections from the review

1. **Eleven actions are registered but not wired.** These are in `actions.ts` and ticked in `coverage.md`, but no button carries their `data-action` or routes its click through `withApproval` with their `actionId`:
   - `admin.caseLaws.review`
   - `admin.panel.access.decide`
   - `admin.panel.law.decide`
   - `admin.panel.signup.approve`
   - `admin.projects.company.add`
   - `cookie.banner.save`
   - `cookie.domains.domain.verify`
   - `cookie.policy.save`
   - `risk.orgAssessment.answers.reset`
   - `risk.register.action.add`
   - `trust.policies.policy.editContent`

   Wire each one like the others. In `coverage.md`, tick an item only when its button is actually wired.
2. **"View as" must switch the person, not only the role.** Today it calls `useAuth.setRole`, so requests show e.g. "Submitted by Dana Okafor (Consultant)". Call `useApp.getState().switchToRole(role)` instead: it signs in as the demo person who holds that role. Keep the same select and placement.
3. **The page title must stay visible.** The header `h1` gets squeezed to zero width on 1024–1280px screens. Fix it like this, and change nothing else in the header:
   - give the title block a minimum width;
   - shorten the switch labels to "Editing" and "End-user";
   - hide the "View as" text label below 1280px, keeping the select.

### 15.2 Every button opens the pane in Editing view

**Goal:** in Editing view, clicking **any** button in the product opens the Approval Inspector, not only registered ones. That covers view, open, edit, save, submit, delete, accept, export, agent runs and everything else. The product owner decides button by button whether it gets an approval.

**What gets intercepted** in Editing view:
- every `button`;
- every `[role="button"]`, `[role="menuitem"]` and `[role="tab"]`;
- every `a` inside `<main>`;
- every element inside an open Drawer or Modal **except** the Inspector itself.

**What always works normally**, so you can still move around:
- the sidebar;
- the app header (including the Editing/End-user switch and View as);
- breadcrumbs;
- the Inspector pane;
- the toast close buttons.

**Alt-click** on any intercepted element performs the click without opening the pane. Mention this in the amber Editing bar: "Alt-click to use a button normally."

**Automatic action ids** for buttons without `data-action`:
- **Format:** `auto:<route pattern>:<section>:<label>`.
- **Route pattern:** the current path with record ids replaced by placeholders, e.g. `/c/:companyId/discovery/:deptId/process/:processId/control-mapping`. Use the matched react-router route pattern; don't use regex guessing if the router can give it.
- **Section:** the nearest heading (`h1`–`h3`, or the Drawer or Modal title) above the button.
- **Label:** the button's visible text, or its `aria-label` or `title` when it has no text.
- Repeated buttons with the same label in the same section (e.g. 61 "Accept Control" buttons in a list) get the **same** id. So one rule covers all of them.

**Recording discovered buttons:**
- The first time one of these buttons is inspected, record an `ActionDef` for it in the policy store, under a new persisted list `discovered: ActionDef[]` in `dutro-approval-policy`.
- Fill in `kind` (best guess; editable in the pane), `landscape`, `screen` (the readable page name from `usePage`), `where` and `label`.
- `actionById` must look in `ACTIONS` first, then in `discovered`.
- Admin › Approval Mechanisms lists discovered actions alongside registered ones, with a small "Discovered" pill.

**Pane for a button with no rule:**
- Show: "No approval: this runs straight away for everyone allowed to use it."
- Offer two paths:
  - limit **Who can use it** (all roles by default);
  - **Add an approval**, with the same chain editor as today.
- Defaults for discovered actions: `approval: off`, `whoCanUse: all roles`.

**Highlighting in Editing view.** This replaces the current markers for everything:
- **Approval on:** solid 2px amber outline and an amber dot.
- **Blocked for the current View-as role:** grey dot.
- **No rule:** no outline. On hover, a light dashed outline shows the button is inspectable.

### 15.3 End-user view enforces rules on any button

The same capture-phase interceptor also runs in **End-user view**, but **only** for buttons that are discovered **and** have a saved rule.

**Registered buttons** (with a real `data-action` wired through `withApproval`) are left alone. They already enforce their own rule and keep doing so.

**For discovered buttons with a rule:**

| Result of `modeFor` | What happens |
|---|---|
| `'direct'` | Let the click through untouched. |
| `'denied'` | Block the click and show `showForbidden(<label>)`. |
| `'submit'` | Block the click and create a request whose action is `{ kind: 'pass.grant' }` (see below). |

**Submitting a discovered button:**
- The request gets a `target` built from the route path and the button's id.
- On final approval, the submitter receives a **one-time pass** (the existing `OneTimePass` mechanism).
- In *My submissions*, the approved request shows **"Run now"**. It navigates to the stored route and highlights the button with a pulse. The next click on that button uses the pass and goes through.

Note in the pane, for discovered actions: "For buttons not wired to apply changes automatically, approval lets the requester run it once."

### 15.4 "What users see": texts per action

Add a second section to the Inspector, **"What users see"**, below the chain editor. It's the same `RuleEditor` component, so it also appears in Admin.

**Store the texts on the rule.** Extend `Rule` with an optional `texts` object. Keep everything optional, so existing saved rules still load.

```ts
interface RuleTexts {
  directLabel?: string;        // button label for roles that act directly (default: the button's own label)
  submitLabel?: string;        // button label for submitters (default: "Submit for review")
  submittedMessage?: string;   // toast after submitting (default: the current "Sent to … for approval …" text)
  pendingBadge?: string;       // badge on the record while it waits (default: "Pending approval · {approver}")
  approveLabel?: string;       // reviewer's approve button (default: "Approve this")
  escalateLabel?: string;      // reviewer's escalate button (default: "Escalate to {next}")
  rejectLabel?: string;        // reviewer's reject button (default: "Reject")
  confirm?: { enabled: boolean; title?: string; body?: string; confirmLabel?: string };
}
```

**Placeholders** that every text supports, replaced at display time:

| Placeholder | Becomes |
|---|---|
| `{approver}` | Current approver, as role and person, e.g. "DPO (Dana Okafor)" |
| `{approverRole}` | Current approver's role only |
| `{next}` | Next level, as role and person |
| `{submitter}` | Submitter's name |
| `{action}` | The action label |

**In the editor:**
- One text field per item, with the default shown as the placeholder text. Clearing a field returns to the default.
- A placeholder cheat-sheet.
- A **live preview** that renders, with current values:
  - the button as a submitter sees it;
  - the same button as a direct user sees it;
  - the toast;
  - the pending badge;
  - the reviewer's three buttons.
- Show the confirmation fields only when "Ask for confirmation before submitting" is on.

**Where each text appears in End-user view:**
- **`submitLabel` / `directLabel`:**
  - **Registered buttons:** `useActionButtonLabel(actionId, label)` must return `submitLabel` for submitters and `directLabel` for direct users, falling back to the defaults.
  - **Discovered buttons:** the interceptor swaps the button's visible text while the rule applies. Do it in a way React won't fight: a `data-studio-label` attribute plus CSS, or an overlay; don't mutate React-owned text nodes.
- **`submittedMessage`:** the toast in `withApproval`, and in the discovered-button submit path.
- **`pendingBadge`:** `PendingBadge.tsx`, and the "Pending approval" chip on Control Mapping and similar.
- **`approveLabel` / `escalateLabel` / `rejectLabel`:** `ReviewDrawer.tsx` buttons for requests under that action.
- **`confirm`:** when enabled, a submitter's click first shows a `Modal` with title, body, Cancel and `confirmLabel`. Only on confirm is the request created.

**Submission note: always optional, for every action.**
- Every submission (registered and discovered) shows a small optional "Note to reviewer" box. Put it in the confirmation Modal when that is enabled; otherwise use a compact Modal with only the note and a Submit button.
- Store the note on the request.
- Show it at the top of `SubmissionDetails` / `ReviewDrawer` as "Note from {submitter}".

### 15.5 Tests for this addendum

Add to `src/approvals/policy.test.ts`:

1. A discovered action with approval on: as a submitter, a request is created and the click is blocked; after approval, a pass is granted; after the pass is used, a second click needs a new request.
2. `useActionButtonLabel` returns `submitLabel` for a submitter and `directLabel` for a direct user, with the defaults when they are unset.
3. Placeholders are filled: `{approver}`, `{next}`, `{submitter}`, `{action}`.
4. Rules saved before this addendum (with no `texts` and no `discovered`) still load and behave the same.

All existing tests must pass unchanged.

### 15.6 Manual check

1. Editing view:
   1. Click **Edit** on Company Profile › Company Details. The pane opens.
   2. Set: Consultant submits → DPO (L1) → Enterprise Admin (L2).
   3. Set submitLabel to "Submit to {approverRole}", submittedMessage to "Sent to {approver}. Nothing changes until approved.", and pendingBadge to "Awaiting {approverRole}".
   4. Turn on confirmation. Save.
2. End-user view, View as Consultant:
   1. The Edit form's save button reads "Submit to DPO".
   2. Submitting asks for confirmation and shows the optional note.
   3. The toast and the badge use the custom texts.
3. View as DPO: the request shows the note and the custom reviewer labels. Escalate it.
4. View as Enterprise Admin: approve it. The change applies.
5. Editing view:
   1. Click a button that has no `data-action`, e.g. a tab or a filter-free in-page button. The pane opens with "No approval".
   2. Add an approval and save. The button now has the amber outline.
6. End-user view, View as a submitter: clicking that button creates a request.
7. After approval, "Run now" from My submissions takes you to the button, and the click goes through once.
8. The sidebar and header work normally in Editing view, and Alt-click goes straight through.
9. Reload, then sign out and sign in: everything is still there.

Report in the section 14 format.

---

## 16. Addendum 2: docked pane, live clicks in Editing view

Where this differs from earlier sections, **it wins.**

1. **Docked Inspector pane (no overlay):**
   - In Editing view, the Approval Inspector is always docked as a `380px` right column below the header (not an overlay Drawer), narrowing the main content area so nothing is hidden behind it.
   - Empty state: *"Click any button to see its approval rule."* with a link to `Admin › Approval Mechanisms`.
   - Collapsible to a `40px` vertical strip (`"Approval rule"`) via its header toggle; `paneCollapsed` is persisted in `dutro-studio` (`partialize: { view, paneCollapsed }`), defaulting to collapsed below `1280px` width unless expanded. `inspecting` is not persisted.
   - No close (`×`) button and no Escape-to-close on the pane; Escape still closes page modals and drawers.
   - The docked pane sits above modal/drawer backdrops (`z-50` vs `z-40`), and page modals/drawers open within the remaining content area (`right: var(--studio-pane-w)`).
   - Route changes keep showing the last clicked button's rule.
2. **Clicks run normally in Editing view:**
   - The capture listener does not call `preventDefault()` or `stopPropagation()` for Editing view. Clicking any button records its action id in the pane and lets the click run normally for the current **View as** role (so `withApproval`, one-time passes, and discovered-button rules behave identically to End-user view).
   - Alt-click bypass and `"Test the button"` are removed.
   - Clicks inside the pane itself never change what it shows.
   - If the pane has unsaved edits and another button is clicked, the click still runs, while the pane keeps the unsaved rule and shows *"Unsaved changes to \<old button\>. Save · Discard"*, switching only after Save or Discard.
   - Buttons with approval keep the 2px amber outline; the button currently shown in the pane gets a 2px blue outline (`data-studio-inspecting="true"`).
3. **Editing-view bar:**
   - *"Editing view: buttons work as they would for \<View-as role\>. The right pane shows each button's approval rule."*

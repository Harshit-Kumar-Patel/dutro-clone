# Universal Consent module: build spec for the prototype

This spec rebuilds Universal Consent in the prototype so it matches the live product. It comes from a read-only walkthrough of the live module (10 screens, about 240 controls). Build it the same way the Cookie Consent module is built: its own sidebar, its own routes, its own data.

Read sections 0 to 3 before you write any code.

**Match the live product exactly.** Build only what the walkthrough saw: no extra buttons, tabs, drawers or features. Where the spec says something was not visible on live, keep to the minimum stated here.

---

## 0. Ground rules

1. **Protected code.** Do not rewrite `normalise`, `elementLabel`, `sectionText`, `nearestSection` or `isExcluded` in `src/approvals/StudioInterceptor.tsx`. Do not rewrite the auto-fold logic in `src/layouts/Sidebar.tsx`. Do not rewrite the row and group layout in `src/pages/admin/ApprovalMechanisms.tsx`. Keep `useApp` store version 4.
2. **Data lives in its own store.** Do not add fields to `useApp().records`. A persisted store that already exists drops new keys under `records`. Create `src/store/consent.ts`: a Zustand `persist` store named `dutro-universal-consent`, version 1, holding everything in section 2. Every change must survive a reload, sign out and sign in.
3. **No real client data.** Use only the seed in section 3. Do not use the live product's journey names, IDs, hashes or keys.
4. **Follow the existing patterns.** Reuse the components in `src/components/ui.tsx`: `PageBody`, `Button`, `Tabs`, `Drawer`, `Modal`, `FormModal`, `Select`, `Pill`, `Switch`, the stat tiles. Use `usePage(title, subtitle)` for the header. Copy how `CookieSidebar` and the `cookie/*` routes work in `src/layouts/Sidebar.tsx`, `src/layouts/AppShell.tsx` and `src/App.tsx`. Use the module's existing accent colour if one exists; otherwise use primary.
5. **Every control is registered.** Each interactive control gets an `ACTIONS` entry in `src/approvals/actions.ts` and a `data-action` (or `actionId`) on the element, the same way as the rest of the app. Landscape is `'Universal Consent'`; screen is the module sidebar name (e.g. `'Purpose Library'`). Give view-only controls kind `'view'`. New actions start with no approval. The existing coverage test (every button has a data-action) must keep passing.
6. **Replace the old page.** Remove the old single-page `src/pages/company/UniversalConsent.tsx` (programmes, purposes tabs) and its `consent.universal.*` actions. `mock/consent.ts` and `records.purposes` may only be removed if nothing else uses them; check with grep first.

---

## 1. Routes, sidebar, header

- **Routes** under `/c/:companyId/consent`: `dashboard` (index redirects here), `purposes`, `collection-points`, `journeys`, `journeys/:journeyId`, `journeys/:journeyId/setup`, `journeys/new`, `legacy`, `ledger`, `portal`, `integrations`, `releases`, `activity`.
- **Main sidebar.** Keep the existing "Universal Consent" item. It goes to `/c/:companyId/consent`.
- **Module sidebar** (`ConsentSidebar`, shown when the path is under `/consent`, like `CookieSidebar`):
  - At the top, a back arrow to the company profile. Next to it, "Universal Consent" with the subtitle "Identity-linked consent workspace".
  - A Company box showing the active company.
  - The groups below. Use the collapse button at the bottom as in CookieSidebar.

| Group | Items |
|---|---|
| Overview | Dashboard, Purpose Library, Collection Point Library |
| Define | Consent Journeys, Legacy Consent |
| Evidence | Consent Ledger, Consent Portal |
| Delivery | Integrations, Releases |
| Administration | Activity Log |

- **Header.** Use the prototype's existing header (theme, Appearance, Ask Dutro, notifications, user menu). Do not rebuild it.
- **Journey picker.** A "Journey" picker and a Refresh icon button sit at the top right of every screen except Activity Log. The selected journey is shared across screens (store it as `selectedJourneyId` in the consent store). Refresh shows a toast "Refreshed".

---

## 2. Data model (consent store)

All IDs come from `crypto.randomUUID()` or a short random string. Dates are ISO strings.

| Object | Fields |
|---|---|
| `Journey` | id, name, key, audience (`Customers`, `Employees`, `Applicants`, `Prospects`, `Members`), defaultLanguage, publicKey, privacyPolicyUrl, status (`Draft`, `Active`, `Paused`), collectionPointIds[], setupStep (1–8), reviewDone (bool), createdAt |
| `Platform` | id, name, type (`Website`, `Mobile app`, `Email sender`, `SMS sender`), url |
| `CollectionPoint` | id, journeyId, platformId, name, key, publicKey, channel (`WEB`, `MOBILE`, `API`, `IFRAME`, `EMAIL`, `SMS`), method (`Inline or modal SDK`, `Customer-owned iframe`, `Headless REST API`), noticeId, validityDays, allowedOrigins, purposeIds[], versions[] |
| `Notice` | id, internalName, key, title, shortNotice, layeredDetails, policySource (`Policy Centre`, `External URL`), policyUrl, labels {accept, reject, save}, layout (`Modal`, `Banner`, `Inline`, `Full page`), appearance {accent, surface, text, radius, spacing, buttons, typeface, logoUrl}, purposeIds[], versions[] |
| `Purpose` | id, label, key, description, legalBasis, consentType (`Standard consent`, `Explicit consent`, `Parental consent`), processingRetentionDays, evidenceRetentionDays (default 2555), sensitive, dataElementIds[], recipientIds[], whatPersonReceives, afterWithdrawal, source (`Manual`, `ROPA`), ropaActivity?, versions[] |
| `DataElement` | id, name, category (`Identification`, `Contact`, `Financial`, `Health (Sensitive Personal Data)`, `Employment`, `Behavioural`, `Technical Data`), description, sensitive, source (`Global`, `Company`) |
| `Recipient` | id, name, country, privacyUrl, description |
| `Version` (on purpose, notice and collection point) | number, status (`Draft`, `In review`, `Approved`, `Published`, `Retired`), changeNote, by, at, hash (fake 64-character hex), snapshot of the fields |
| `ConsentEvent` | id, journeyId, userId, userRef (hash), sequence, event (`PENDING`, `CONFIRMED`, `REJECTED`, `CHANGED`, `WITHDRAWN`, `EXPIRED`, `RENEWED`, `SUPERSEDED`), collectionPointId + version, noticeId + version, channel (also `CALL CENTRE`, `PAPER`, `IMPORT`), interactionAt, recordedAt, purposeStates [{purposeId, state: on/off}], proofHash |
| `LegacyImport` | id, journeyId, fileName, importedAt, rows, issues; plus `LegacyRecord` rows {identifier, email, phone, purposeKey, consentDate, source, validation} |
| `LegacyNotice` | id, journeyId, channels, sentThrough, recipients, sendDate, status |
| `ActivityEntry` | id, at, user, action (`Created`, `Amended`, `Submitted for review`, `Approved`, `Rejected`, `Published`, `Activated`, `Paused`, `Imported`, `Retired`), type (`Consent journey`, `Purpose`, `Notice`, `Collection point`, `Legacy import`), itemName |

**Rules**
- Each version has a status. The item's live version is its latest `Published` one.
- Amending creates a new `Draft` version. The live version stays live until the new one is published.
- **Releases** shows every `Draft`, `In review` or `Approved` version for the selected journey. Its actions are: Submit (Draft → In review), Approve or Reject (In review → Approved or back to Draft, with a required reason when rejecting), and Publish (Approved → Published). Publish order is enforced: purposes first, then the notice that lists them, then the collection points that show it. If a dependency isn't published yet, Publish is disabled with a tooltip naming it.
- **Every change writes an ActivityEntry.** As on live, the Item column shows the name for journeys and purposes, and the stable key for notices and collection points.
- **Setup progress** is counted three ways, as on live: the Dashboard counts 4 steps (collection points, purposes, banners, notice), the journey detail's Setup progress card lists 6 rows (Collection points selected, Purposes assigned, Banners designed, Notice selected, Legal review and publish, Journey activated), and the wizard has 8 steps.
- **Data elements:** as on live, every Global catalogue entry shows Sensitive "No", including Health items. Only a company element can be marked sensitive (via the checkbox in its form).

---

## 3. Seed data (generic)

- **Platforms:** "Test Corp website" (Website, `https://www.testcorp.example`) and "Test Corp mobile app" (Mobile app).
- **Journeys:**
  1. "Customer preferences": Customers, Active, all 8 steps done.
  2. "Employee communications": Employees, Draft, at step 3.
- **Purposes:**
  - "Marketing emails" (`marketing-emails`, Published v1)
  - "Product analytics" (`product-analytics`, Published v1)
  - "Partner offers" (`partner-offers`, v1 Published plus v2 Draft, to show an amendment in Releases)
- **Data elements:** a global catalogue of about 40 items across all 7 categories (e.g. Full name, Email address, Phone number, Date of birth, Postal address, Bank account number, Card last 4 digits, Medical condition, Employee ID, Purchase history, Browsing behaviour, IP address, Device ID, Cookie ID …). All Global items have sensitive = No. Add 2 company elements ("Loyalty membership number", "Store preference").
- **Recipients:** "Email delivery provider" (Ireland), "Analytics vendor" (United States).
- **Notices:** "Customer privacy notice", published, listing all three purposes.
- **Collection points** (journey 1, on the website):
  - "Account sign-up form" (`account-signup`, WEB, SDK, Published v1)
  - "Preference centre" (`preference-centre`, IFRAME, Published v1)
- **Consent events:** 12 events for journey 1 across user-001 to user-006, spread over the last 30 days, a mix of CONFIRMED, REJECTED, CHANGED and WITHDRAWN. user-001 has a CONFIRMED and then a WITHDRAWN event.
- **Activity log:** about 15 entries that match the seed (Created, Submitted for review, Approved, Published) by "Alex Morgan" and "Priya Nair".
- **Legacy:** empty, so the empty states show.

---

## 4. Screens

Each screen lists what to show and every control. Exact live wording is in quotes; keep it.

### 4.1 Dashboard (`dashboard`)
- **Header:** "Dashboard" / "Consent overview across journeys". The card title is "Dashboard", with the subtitle "<journey> · consent overview for the selected journey".
- **Five stat tiles, each clickable:**
  - Journeys: count, "<n> active". Opens Consent Journeys.
  - Purposes: "<n> published". Opens Purpose Library.
  - Collection points: "<n> published". Opens Collection Point Library.
  - Evidence events: "This journey". Opens Consent Ledger.
  - Awaiting review: "<n> drafts". Opens Releases.
- **Journeys card** with an "All journeys" link. Rows show name and status badge. The selected journey shows a progress bar and "<x> of 4 setup steps · <n> collection points · <n> events"; the others show "<audience> · select to see setup progress". Clicking a row selects that journey and opens its detail page.
- **Drafts and reviews** card with an "Open releases" link. It lists pending versions (item, type, status). Empty: "Nothing waiting. Every item in this journey is published."
- **Recent ledger activity** card with a "View ledger" link. Columns: Event (badge), User ID, Collection point, Interaction time. Show the last 5.
- **Events by type:** horizontal bars per event type with counts, and the subtitle "Last <n> events".

### 4.2 Purpose Library (`purposes`)
- **Header:** "Purpose Library" / "Purposes, data elements and recipients". The intro reads "Every purpose the company asks consent for. Journeys pick from this library." The primary button changes with the tab: "New purpose", "New data element" or "New recipient".
- **Tabs:** "Purposes (n)", "Data elements (n)", "Recipients (n)".
- **Purposes tab.**
  - Tiles: Purposes "In the library", Published "Live versions", In review "Awaiting approval", Drafts "Including amendments", From ROPA "Linked to an activity".
  - Search "Search purpose or key". Filters: "All sources" (ROPA, Manual) and "All statuses" (Published, Draft, In review, Approved).
  - Table: Purpose (label and key), Source, Type, Used in (collection point count), Status ("Published v1" with a green dot, or the draft status).
  - Row actions: a version history icon, which opens the history drawer, and "Amend".
- **Data elements tab.**
  - Search "Search data element or category".
  - Table: Name, Category, Source (Global or Company), Sensitive (Yes or No), Used by (purpose count).
  - Every row shows an eye icon (not a button) with the tooltip "Global catalogue entries can't be changed". No row actions.
- **Recipients tab.**
  - Search "Search recipient or country".
  - Table: Name, Country, Description, Used by. No row actions.
  - Empty: "No recipients yet. Add one only when personal data is disclosed to another organisation."
- **Create purpose drawer** ("Create consent purpose"). At the top, a "Use ROPA" / "Enter manually" toggle.
  - **Manual:**
    1. Public label (required); Purpose key (required, auto-slug from label, help "Stable API identifier used by evaluate."); Plain-language purpose (textarea); Legal basis (default "Consent"); Consent type (select); Processing retention, days (optional); Evidence retention, days (default 2555); Sensitive personal data (checkbox).
    2. Select personal data: a searchable checkbox list, plus "New data element" (an inline sub-form: Name, Category, Description, Sensitive; "Cancel" and "Add and select").
    3. Select recipients: a checkbox list, plus "New recipient" (inline sub-form: Name, Country, Privacy notice URL, Description; "Add and select"). Help: "No recipients are required by default."
    4. What the person receives, and What happens after withdrawal (both optional textareas).
  - **Use ROPA:**
    1. "Select a processing activity": cards from the prototype's ROPA records (`src/mock/ropa.ts` / `ropaSeed.ts`) showing name, department, owner and data item count, with a search box.
    2. "Select the personal data covered": checkbox list with "Select visible" and "Clear".
    3. "Add only consent-specific wording": label and key pre-filled, Consent type, the two optional textareas.
  - Footer: "Cancel" and "Create purpose" (disabled until label and key are filled and at least one data element is selected). Creating saves v1 as Draft.
- **Amend drawer** ("Amend <purpose>"): the line "Create version <n+1>. Version <n> remains live until this amendment is approved and published.", the manual fields pre-filled, and a required "What changed" note. Buttons "Cancel" and "Create amendment" (disabled until something changes).
- **History drawer** ("<purpose> history"): "Every published version remains immutable and can still be matched to historical consent evidence." Lists each version with number, status, change note, by, date and short hash. Button "Done".

### 4.3 Collection Point Library (`collection-points`)
- **Header:** "Collection Point Library". Intro: "Each platform holds the collection points on it. Consent journeys pick collection points from here." Button "New collection point".
- **Tiles:** Collection points "In the library", Platforms "Websites, apps and senders", Published "Live versions", Drafts "Not yet submitted", In review "Awaiting approval".
- **Filters:** "By platform" / "All collection points" view toggle; search "Search name, key or platform"; "All channels"; "All statuses".
- **By platform view:** one card per platform showing name, "<type> · <url>", point count, and "Add collection point" (opens the create drawer with that platform preset), followed by its table.
- **Table:** Collection point (name and key), Where (platform), Method, Notice (styled as a link but does nothing when clicked, as on live), Status. Row actions: version history and "Amend".
- **Create drawer** ("New collection point"). Intro: "A collection point is the exact channel where the notice is shown and a decision is captured."
  - Name (required), Stable key (required, auto-slug, help "Internal identifier. The public integration key also stays unchanged."), Platform (select), Journey (select), Notice (select; help "Notice and purposes must be published before go-live").
  - Channel (select), Integration (select), Consent validity, days (default 365; help "After this period, the choice must be renewed."), Allowed origins (textarea; help "One HTTPS origin per line. Others are rejected.").
  - Purposes collected here: checkboxes, published purposes only, with a "PUBLISHED" chip and a selected count.
  - Buttons "Cancel" and "Create collection point". The public key is generated on create (show as `pk_live_` plus 24 random characters).
- **Amend drawer:** same fields pre-filled (key is read-only), plus a required "What changed" and the note "A material change makes affected integrations request consent again after the new version is published." Button "Create amendment".
- **History drawer:** as for purposes.

### 4.4 Consent Journeys (`journeys`, `journeys/:id`, `journeys/new`, `journeys/:id/setup`)
- **List.**
  - Header "Consent Journeys" / "Collection points and purposes combined for one audience". Intro: "A journey selects collection points and purposes for one audience. Each journey has its own ledger." Button "New consent journey".
  - Tiles: Journeys "In this company", Active "Serving decisions", Draft or paused "Not serving decisions", Evidence events (for the selected journey; clicking opens the Ledger).
  - Search "Search consent journeys".
  - Table: Name (name and key), People, Status, Language, Public key (masked, e.g. `pk_live_••••3f9a`, with a copy icon), and "Edit setup" (opens the wizard). Clicking a row opens the detail page.
- **Detail.**
  - Breadcrumb "Consent Journeys / <name>", title, "<audience> · <status>".
  - Button: "Amend setup" (opens the wizard).
  - Tabs: "Overview", "Ledger (n)", "Versions".
  - **Overview:**
    - Tiles: Collection points "<n> published", Purposes "Across collection points", Evidence events "In this journey", Withdrawals.
    - "Collection points and purposes" card with "Edit" (opens wizard step 2); table Collection point (name and purpose names), Channel, Purposes, Events.
    - "Setup progress" card: "<x> of 6 complete", the 6 rows listed in section 2, each with a tick and a "View" button that opens the matching wizard step.
    - "Journey details": People covered, Identity namespace (= audience), Journey key (masked, with copy), Default language, Privacy policy link, and Withdraw link → "Consent Portal".
  - **Ledger tab:** the Consent Ledger component, filtered to this journey.
  - **Versions tab:** cards "<item> · v<n>" with a type chip (Collection point, Notice, Purpose), status chip, date and time, change note and short hash.
- **New consent journey** (wizard step 1 only). Journey name (required; help "Use a name that consent owners and auditors will recognise."; the name can't be changed later) and People covered (select, default Customers). "Previous" is disabled; "Next" creates the journey as Draft and moves to step 2. "Cancel" returns to the list.
- **Setup wizard.**
  - Title "Set up <journey>". Note: "Changes are saved as drafts. Nothing goes live until it is approved and published in Releases."
  - Top: "Close" and "Save and exit". The eight step tabs are clickable, with ticks. Footer: "Previous", "Next" and "Saved as you go".
  - Steps:
    1. **Name.** "Journey name and who it covers". Name read-only, People covered, Journey key (masked, with copy).
    2. **Collection points.** "Choose a platform, then its collection points". Platform cards; a dashed "New collection point" card (opens the create drawer with this journey and platform preset); a "Selected (n)" list with an edit pencil that opens the Amend drawer. Note: "A collection point belongs to this journey only. Retire one from its history to remove it."
    3. **Purposes.** "Group purposes for each collection point". Per point: a type chip, selected count, and "Edit purposes" (a checkbox list of published purposes). Also a "New purpose" button (opens the create purpose drawer).
    4. **Banners.** "Design what each collection point shows or sends". One card per point with a thumbnail, a "Designed" chip and "Design banner", which opens the banner designer below.
    5. **Notice.** "Select or write the notice every banner links to". Source: "Select a notice" (select) or "Write a notice here". Policy URL. A "Notice preview". Buttons "Edit notice", "Preview" (opens a preview modal) and "Amend".
    6. **Integration.** "How each collection point connects". Table: Collection point, Channel, Method, Key (masked) with "Copy". Link "Integrations".
    7. **Review.** "Check, legal review and submit". A checklist with ticks or crosses: Collection points, Purposes per collection point, Banners, Notice, Privacy policy link, Published dependencies. Then a "Copy and legal review completed" checkbox and "Submit drafts for review" (disabled with the tooltip "Tick “Copy and legal review completed” first"). Submitting moves this journey's drafts to In review.
    8. **Finalise.** "Publish and activate". Rows: Submitted for review, Approved and published, Journey activated, each with a tick. Buttons "Previous", "Open releases" and "Done". There is no activate button: a journey becomes Active automatically when its last dependency is published in Releases (write an "Activated" ActivityEntry).
- **Banner designer drawer** ("Amend <notice>"). Line: "Create version <n+1>. Live version <n> stays unchanged until publication."
  - Left side, sections:
    - Content: Internal name, Stable key (disabled), Title, Short notice, Layered details.
    - Privacy policy: Link source, Public policy URL.
    - Actions: three button labels.
    - Layout: Modal, Banner, Inline, Full page.
    - Appearance: Accent, Surface and Text colours (colour picker plus hex); Corner radius (Square, Subtle, Soft); Spacing (Comfortable, Compact); Button treatment (Solid primary, Outline); Typeface (System sans, Serif, Monospace); Logo URL.
    - Purposes shown: published purposes only.
    - Review: "Copy and legal review completed" and "What changed" (required).
  - Right side: a "Live preview" with a "Desktop" / "Mobile" toggle, which updates as you type. It renders the title, short notice, each purpose with retention, the three buttons and "Read the privacy policy".
  - Footer: "Cancel" and "Create amendment" (disabled until something changes).

### 4.5 Legacy Consent (`legacy`)
- **Header:** "Legacy Consent" / "Consent given before Dutro". Intro: "Bring in consent given before Dutro from the client's CRM, then send a one-time notice linking to the Consent Portal."
- **Amber note "Proposed, not final":** earlier purposes stay on, new ones stay off until the person agrees, and none is turned on without a record.
- **Tiles:** Rows in file ("no file uploaded" or the file name), Can be imported "purpose-level evidence", Rows needing attention "not imported", Legacy notices ("none scheduled" or a count).
- **Tabs:** Import, Records, Legacy notice, Recipients.
  - **Import.**
    - "Download template" downloads a real CSV with the headers `identifier,email,phone,purpose_key,date_of_consent,source`.
    - A read-only "Consent journey" field.
    - A file drop "Choose the CRM export (CSV)". It parses the CSV in the browser and validates each row: identifier present, email or phone present, purpose key exists in this journey, date in DD-MM-YYYY format. It then shows a summary and an "Import <n> valid rows" button.
    - "Coverage from last import".
    - "Import history" table: File, Journey, Imported, Issues, Date. Empty: "No legacy consent has been imported into this journey."
    - Importing adds a ConsentEvent per valid row with channel IMPORT, tagged Legacy, to the journey ledger.
  - **Records.** Table: Identifier, Email, Phone, Purpose key, Consent date, Source, Validation (Valid, or the reason). Amber "To be decided" note: separate ledger or journey ledger (currently journey ledger, tagged Legacy).
  - **Legacy notice.** "New legacy notice" is disabled until records exist. Its form was not visible on live, so keep it minimal: Channels (Email, SMS where there is no email), Send date, then "Schedule notice". Table: Journey, Channels, Sent through, Recipients, Send date, Status.
  - **Recipients.** Tiles: Can be sent, By email, By SMS "phone number only", Not reachable "no email or phone". Table: Identifier, Contact, Channel, Notice status, Response.

### 4.6 Consent Ledger (`ledger`)
- **Header:** "Consent Ledger" / "Append-only consent evidence by journey and collection point". Intro: "One ledger per journey. Every decision is a new record; earlier records stay as history."
- **Green note:** user references are pseudonymous with chained proof hashes, so search needs the exact user ID.
- **Filters:**
  - "Enter the exact client user ID" with "Search" and "Clear".
  - Chips: All events, Confirmed, Rejected, Withdrawn, Expired.
  - Selects: Event (all 8 types), Channel (all 9), Collection point.
  - From and To dates, plus a Date range select (Today, Last 7 days, Last 30 days, Last 90 days).
  - An "<n> active filters" count.
- **Table:** User ID, Event (badge), Collection point, Channel, Notice, Interaction, Recorded, Proof (truncated hash). Pages of 10 with "Showing x–y of n events" and Previous / Next.
- **Row click** opens an evidence side drawer titled with the event, "User <id>". It shows: User reference, Record ID, Event ID, Sequence, Collection point (with version), Notice (with version), Interaction time, Purpose states (label, key, state), Proof hash.

### 4.7 Consent Portal (`portal`)
- **Header:** "Consent Portal" / "The page people use to see and withdraw consent". Intro: "The central page every notice and message links to. People see the consents they gave over time and withdraw them here."
- **Amber note:** "First version. This page will be developed further."
- **Page settings:**
  - Page address: disabled, "Assigned when the portal is released".
  - "Preview as": a user ID input with "Show", which loads that person's latest purpose states from the ledger.
  - The locked note "Powered by Dutro is fixed on this page."
- **Preview** with a "Desktop" / "Mobile" toggle:
  - "Your privacy choices", "<company> · consents linked to your account".
  - Each purpose the person has a record for, with its current state and the date given (read-only; no withdraw button, as on live).
  - "Read the privacy policy" and "Powered by Dutro".
  - Empty: "No consents recorded for this person."

### 4.8 Integrations (`integrations`)
- **Header:** "Integrations" / "Keys, guides, test evaluation and consent check". Intro as in the live product. Button "Integration guide".
- **"Integration keys" card:** "SDK path /api/public/privacy-consent/v1/sdk.js". Table: Collection point, Channel, Notice, Public key (masked, with copy), Status. Amber note: "The public key may be shipped to a browser or app. The server secret must stay in a secret manager."
- **Integration guide drawer:**
  - A Collection point select at the top.
  - Tabs: Start here, Keys & purpose routing, Web SDK, Iframe, Headless API, Test evaluation, Mobile, Security & test.
  - Code samples have variant toggles: Web SDK (Mount, Modal, Read config) and Headless API (Subject token, Evaluate, Record / change). Each code block has "Copy code". Fill the samples with the selected point's masked key.
  - **Test evaluation:** "External subject ID", a checkbox per purpose, and "Run evaluation" (disabled until an ID and a purpose are given). It shows, for each purpose, allowed or not allowed based on that subject's latest ledger state.
  - Footer: "Cancel", "Done" and the X.

### 4.9 Releases (`releases`)
- **Header:** "Releases" / "Review, approve and publish versions". Intro: "One queue for every draft and review. Publish purposes first, then the notice that lists them, then the collection points that show it."
- **Tiles:** Drafts "Not yet submitted", In review "Awaiting approval", Approved "Ready to publish", Published versions "All items".
- **Tab:** "Review queue (n)" only. Chips: All, Drafts, In review, Approved.
- **Queue rows:** Item, Type, Version, Status, Changed by, Change note. The live queue was empty, so its row buttons weren't seen. Keep only the minimum needed for the flow: "Submit" on Drafts, "Approve" and "Reject" on In review (reject needs a reason, in a modal), "Publish" on Approved (respecting the dependency order). No row click and no other drawers.
- **Empty:** "Nothing waiting. Every purpose, notice and collection point in this journey is published."

### 4.10 Activity Log (`activity`)
- **Header:** "Activity Log" / "Who changed what and when". Intro: "Every change to journeys, purposes, notices and collection points, recorded automatically."
- **Filters:** search "Search item or action", "All types", "All users".
- **Table:** Time, User, Action (coloured badge), Type, Item (name or key, see section 2). Pages of 20.

---

## 5. Approval studio integration

- **Register everything.** Every control above gets an `ACTIONS` entry: landscape `'Universal Consent'`, screen = the module sidebar name, and a sensible kind (`data`, `export`, `send`, `view`). Repeated row buttons are registered once.
- **Wire the actions that change data through `withApproval`**, using a new `ApplyAction` kind `consent.apply` that carries a function name and its arguments, which the consent store executes when the request is approved. This covers:
  - create and amend purpose, data element, recipient, platform and collection point;
  - create journey, Save and exit, Submit drafts for review;
  - Submit, Approve, Reject and Publish in Releases;
  - legacy import and Schedule notice.

  Releases' own Approve/Reject is the module's built-in review and stays separate from the studio's approval rules. Both can apply: if the studio puts an approval on "Publish", the publish waits for that approval.
- **"Run evaluation"** is kind `view` and is not wired.
- **Update `src/approvals/coverage.md`.** Bump the `dutro-approval-policy` migration only if action IDs that already had saved rules are renamed; drop the old `consent.universal.*` rules.

---

## 6. Tests (vitest)

1. Consent store: the seed loads; a reload keeps changes (persist).
2. Amending a purpose creates a Draft v2 while v1 stays live.
3. Releases flow: Draft → In review → Approved → Published. Rejecting needs a reason and returns the item to Draft.
4. Publish order: a notice can't be published while one of its purposes is unpublished; a collection point can't while its notice is unpublished.
5. A journey becomes Active only when all 8 steps are done and its last dependency is published.
6. The Portal preview shows a person's latest purpose states from the ledger (user-001: withdrawn).
7. Legacy CSV validation: a bad date, an unknown purpose key, or a row with no contact is rejected with a reason.
8. Every action writes an ActivityEntry.
9. The existing coverage tests still pass: every button has a data-action, and every data-action is in ACTIONS.

---

## 7. Manual check (report each step, at 1440 and 1024 widths)

1. The Universal Consent sidebar item opens the module with its own sidebar. The back arrow returns to the company.
2. Dashboard tiles and links open the right screens. Changing the Journey picker updates every screen.
3. Create a purpose manually with one new data element and one new recipient. It appears as a Draft and is listed in Releases.
4. Amend "Partner offers" and check History shows v1 Published and v2 Draft.
5. Run the "Employee communications" journey through the wizard: add a collection point, assign purposes, design the banner (the preview updates live), choose a notice, tick review, and submit.
6. In Releases, approve and publish in the right order. Publishing a notice before its purpose is blocked.
7. The journey becomes Active once everything is published. The Dashboard shows 4 of 4 and the detail page 6 of 6.
8. In the Ledger, filter by user-001 and open the evidence drawer.
9. In the Portal, preview user-001 and check the withdrawn purpose shows as withdrawn.
10. In Integrations, run a test evaluation for user-001; the withdrawn purpose shows as not allowed.
11. In Legacy, download the template, upload a CSV with 3 good rows and 1 bad row, and import. Records show the bad row's reason, and the ledger gets 3 IMPORT events.
12. Activity Log shows every step above.
13. In Editing view, every Universal Consent button opens the pane with "Registered action". Admin › Approval Mechanisms lists a Universal Consent landscape with all its screens.
14. Reload, sign out and sign back in: everything above is still there.

When done, run `tsc -b`, `vitest` and `build`. Report the files changed, the action totals per screen, and the manual check results.

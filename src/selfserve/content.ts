import { DEPT_BANKS } from '../mock/questionBank';

export type StepId =
  | 'details'
  | 'entities'
  | 'departments'
  | 'framework'
  | 'dashboard'
  | 'lineage'
  | 'workspace';

export interface WhatToDoItem {
  text: string;
  showMe?: string;
}

export interface WordDef {
  label: string;
  meaning: string;
}

export interface StepDef {
  id: StepId;
  num: number;
  name: string;
  route: (companyId: string) => string;
  doThis: string;
  doThisEmpty?: string;
  whatThisIs: string;
  whyItMatters: string;
  whatToDo: WhatToDoItem[];
  whatHappensNext: string;
  words: WordDef[];
}

export const CONTROL_STATUS_NOTES: Record<string, string> = {
  Compliant: 'You fully do this today, and could prove it if asked.',
  'Partially Compliant': 'You do some of this, or you do it but have no proof.',
  'Non-Compliant': "You checked, and you don't do this yet.",
  'Not Started': 'Nobody has checked this yet.',
};

export const STEPS: StepDef[] = [
  {
    id: 'details',
    num: 1,
    name: 'Company details',
    route: (c) => `/c/${c}/profile?tab=overview`,
    doThis: 'Check the seven lines under Company Details. Select Edit if anything is wrong.',
    whatThisIs: "Your company's record in Dutro. It says who owns the company, how many people work there, who its customers are, what sensitive data it handles, and where it operates.",
    whyItMatters: 'Privacy law depends on these facts. Operating Jurisdiction tells you which law to follow: in India, that is the Digital Personal Data Protection Act (DPDPA). Industry can add more rules, for example for banks and insurers. Special Category Data shows where you need extra care. You use all three in the next step, when you check the laws for each company in your group.',
    whatToDo: [
      { text: 'Read each line under Company Details and check that it is still true.' },
      { text: 'Look twice at Special Category Data. Employee records are easy to miss, and they come under Employment & HR Data.' },
      { text: 'If something is wrong, select Edit, correct it, then select Save Changes.', showMe: 'company.profile.details.edit' },
      { text: 'Select Scan Website to look for cookies, forms and trackers on your site. When it finishes, select View Website Report.', showMe: 'company.profile.website.scan' },
    ],
    whatHappensNext: 'Next, in Legal Entities, you check each registered company in your group and the laws it must follow.',
    words: [
      { label: 'Parent Entity', meaning: 'The company at the top of your group. It owns the other companies.' },
      { label: 'Business Model', meaning: 'Who you sell to: the public (B2C), other companies (B2B) or government (B2G).' },
      { label: 'Special Category Data', meaning: "Data that needs extra care, such as health, biometric, children's or employee data." },
      { label: 'Operating Jurisdiction', meaning: 'The countries or states where your company operates. You must follow the privacy laws of each one.' },
      { label: 'DPOs', meaning: 'Data Protection Officers: the people who oversee privacy in your company. In Dutro, they review work and approve data flow diagrams.' },
      { label: 'Program Owner', meaning: "The person who runs your privacy programme in Dutro. They look for gaps and check how your work affects people's privacy." },
    ],
  },
  {
    id: 'entities',
    num: 2,
    name: 'Legal entities',
    route: (c) => `/c/${c}/profile?tab=legal-entities`,
    doThis: 'Check that every registered company in your group is listed, with the laws it must follow.',
    whatThisIs: 'Every company in your group that is registered in its own name. For each one, Dutro records where it operates, which laws and standards it follows, and who is responsible for it.',
    whyItMatters: 'Each company must follow the laws of the places it operates in. A company in India follows the DPDPA. A company in California follows the California Consumer Privacy Act (CCPA). When laws are recorded company by company, you can see who must follow what.',
    whatToDo: [
      { text: "Compare this list with your group's registered companies. If one is missing, select Add Entity.", showMe: 'company.profile.legalEntity.add' },
      { text: 'Select the eye icon on a company to see its laws by name. They are listed under Data Protection Regulations, Sectoral Data Protection Regulations and Applicable Standards.', showMe: 'company.profile.legalEntity.view' },
      { text: 'If a law or the Entity Owner Name is missing, add it with the pencil icon.', showMe: 'company.profile.legalEntity.edit' },
    ],
    whatHappensNext: 'Next, in Departments, you check the teams that handle personal data.',
    words: [
      { label: 'Legal Entities', meaning: 'Companies registered in their own name. A Parent Entity owns other companies. A Subsidiary is owned by another company.' },
      { label: 'Applicable jurisdictions', meaning: 'The countries and US states whose laws this company must follow.' },
      { label: 'Total regulations & standards', meaning: 'The number of laws, industry rules and standards recorded for this company. Select the eye icon to see their names.' },
    ],
  },
  {
    id: 'departments',
    num: 3,
    name: 'Departments',
    route: (c) => `/c/${c}/profile?tab=departments`,
    doThis: 'Check that every team handling personal data is listed, with an owner and the right Department Type.',
    whatThisIs: 'The teams that collect, use or store personal data. Personal data is any information about a person, such as a name, a phone number or a salary.',
    whyItMatters: 'From here on, privacy work happens team by team. Each department on this list gets its own page under Discovery, a questionnaire and a Workspace channel. If a team is missing, nobody will be asked about the data it holds.',
    whatToDo: [
      { text: 'If a team is missing, select Add Department.', showMe: 'company.profile.department.add' },
      { text: 'Select the pencil icon on a department and check its Department Type. The type decides which examples and extra questions Dutro offers for its questionnaire.', showMe: 'company.profile.department.edit' },
      { text: 'In the same form, add a Department Owner if the Owner column shows a dash.' },
      { text: 'Select the eye icon to see how many business processes, vendors and controls a department has.', showMe: 'company.profile.department.view' },
    ],
    whatHappensNext: 'Next, in Global Framework, you see what privacy laws ask for and choose which departments do the work.',
    words: [
      { label: 'Department structure', meaning: 'Centralised means one team works for your whole group. Decentralised means the team works only for the companies in the next column.' },
      { label: 'Legal entities', meaning: 'The companies this department works for. All Legal Entities means your whole group.' },
      { label: 'Owner', meaning: "The person who answers for this department's privacy work. Adding a name here doesn't give them access to Dutro." },
      { label: 'Priority', meaning: 'How urgent this department is: High, Medium or Low. You decide. Work on the High ones first.' },
    ],
  },
  {
    id: 'framework',
    num: 4,
    name: 'Global Framework',
    route: (c) => `/c/${c}/framework`,
    doThis: 'Open a category, then a sub-category, and set the status of your first control with the pencil icon.',
    whatThisIs: 'What privacy laws ask of your company, in one list. Each requirement is called a control. Controls are grouped into categories, such as Consent Management or Breach Management.',
    whyItMatters: 'Different laws often ask for the same thing. Dutro lists it once and shows which laws it covers, so you do the work once. The statuses you set here also feed the PCF Compliant figure on the Dashboard.',
    whatToDo: [
      { text: "Select a category, then a sub-category, to see its controls. If you're not sure where to begin, open the first category.", showMe: 'company.framework.category.toggle' },
      { text: 'Read the coloured bar beside each category to see its progress. C means Compliant, PC means Partially Compliant, NC means Non-Compliant and NS means Not Started.' },
      { text: "Select a control's text to read the full requirement and the laws it comes from." },
      { text: 'Select the pencil icon on the control. Choose the status that is true today and the departments that must do the work, then select Save Changes.' },
      { text: "If a control can't apply to your company, select Actions, then Toggle Controls, and untick it.", showMe: 'company.framework.controls.actionsMenu' },
    ],
    whatHappensNext: 'Next, the Dashboard adds up the statuses you set here.',
    words: [
      { label: 'Total controls', meaning: 'Every control in the list, including any you marked out of scope.' },
      { label: 'Compliant', meaning: CONTROL_STATUS_NOTES.Compliant! },
      { label: 'Partially Compliant', meaning: CONTROL_STATUS_NOTES['Partially Compliant']! },
      { label: 'Non-Compliant', meaning: CONTROL_STATUS_NOTES['Non-Compliant']! },
      { label: 'Not Started', meaning: CONTROL_STATUS_NOTES['Not Started']! },
      { label: 'Category', meaning: 'A privacy topic that groups related controls, such as Breach Management.' },
    ],
  },
  {
    id: 'dashboard',
    num: 5,
    name: 'Dashboard',
    route: (c) => `/c/${c}/dashboard`,
    doThis: 'Start with the four figures at the top. They show where your company stands today.',
    whatThisIs: "A summary of your company's privacy work. Dutro works out the figures from your controls, gaps, risks, vendors and evidence, so there is nothing to fill in here.",
    whyItMatters: 'It answers two questions your management will ask: how far along are we, and which department needs help first?',
    whatToDo: [
      { text: 'Start with PCF Compliant, the share of controls marked Compliant. A low figure is normal at the beginning.' },
      { text: "Under Module completion, Company shows how much of your company setup is filled in. Department shows how much of the departments' questionnaires is answered." },
      { text: "In the Department landscape table, look for numbers above 0 in the Gaps column. Select a department's name to open it.", showMe: 'company.dashboard.discovery.open' },
      { text: "Skip the figures under Coming soon. They are samples, not your company's data." },
    ],
    whatHappensNext: 'Next, in Data Lineage, you see how personal data moves through your company.',
    words: [
      { label: 'PCF Compliant', meaning: 'The share of controls in your Global Framework marked Compliant. PCF stands for Personalised Control Framework.' },
      { label: 'Open Gaps', meaning: "Requirements your company doesn't meet yet. The Gap analysis table further down shows where they were found and how serious they are." },
      { label: 'Open Risks', meaning: 'Things that could harm people or your company. This counts every risk in the Risk Register that is not Closed yet.' },
      { label: 'Pending Approvals', meaning: 'Changes waiting for you to review.' },
      { label: 'Processing activities', meaning: 'Regular work that uses personal data, such as hiring or payroll. Other screens call these business processes.' },
      { label: 'PIA/DPIA', meaning: 'Privacy Impact Assessment, also called Data Protection Impact Assessment. It checks how a business process could harm the people whose data it uses.' },
      { label: 'VPA', meaning: 'Vendor Privacy Assessment. It checks how an outside company protects the personal data you share with it. This row counts the gaps found that way.' },
      { label: 'Evidence bank', meaning: 'Files that prove you do what a control asks, such as a signed policy.' },
      { label: 'Vendor risk', meaning: 'How risky your vendors are, from Low to High. A vendor is an outside company that handles your data, such as a payroll provider.' },
    ],
  },
  {
    id: 'lineage',
    num: 6,
    name: 'Data Lineage',
    route: (c) => `/c/${c}/lineage`,
    doThis: 'See where personal data is collected, where it is stored and who receives it.',
    doThisEmpty: 'The map is empty because no data flow diagram is approved yet. Open one and approve it to see it here.',
    whatThisIs: "A map of how personal data moves through your company. Dutro builds it from each department's data flow diagram, once that diagram is approved.",
    whyItMatters: 'If a former employee asks you to delete their data, you need to know which systems, departments and vendors hold it. This map shows you, so nothing is missed because someone forgot about it.',
    whatToDo: [
      { text: "The map is empty for now. Select Open {department}'s diagram, check it, then select Approve diagram." },
      { text: "Select Back to Data Lineage. That department's data is now on the map." },
      { text: 'Switch between views. Vendor map shows which outside companies receive data. Cross-border shows data sent to other countries.', showMe: 'company.lineage.view.select' },
      { text: 'Test a request. Under Request impact, choose DELETION and select Run impact. Dutro tells you how many processes, stores and recipients must act.', showMe: 'company.lineage.impact.run' },
    ],
    whatHappensNext: 'Next, in Workspace, you ask your teammates for anything that is still missing.',
    words: [
      { label: 'Flows', meaning: 'Single movements of personal data, such as from a business process to a storage system.' },
      { label: 'Processes', meaning: 'Business processes on the map. A business process is regular work that uses personal data, such as hiring or payroll.' },
      { label: 'Vendors', meaning: 'Outside companies that receive personal data, such as a payroll provider.' },
      { label: 'Review/Risk', meaning: 'Flows that need a closer look, because they carry sensitive data, use AI or send data to another country.' },
      { label: 'Approved coverage', meaning: 'How many business processes are on the map. The others are in review (someone is checking the diagram), draft (not approved yet), stale (changed since approval) or missing (no data flows recorded).' },
      { label: 'Request impact', meaning: 'Shows who must act when a person makes a request about their data, such as asking you to delete it.' },
    ],
  },
  {
    id: 'workspace',
    num: 7,
    name: 'Workspace',
    route: (c) => `/c/${c}/workspace`,
    doThis: "Open a department's channel and ask for what you need. To try it out, post in General.",
    whatThisIs: "Dutro's team chat. General is for everyone, and each department has its own channel.",
    whyItMatters: 'You need answers from other teams to set controls, close gaps and complete questionnaires. Asking here keeps each question, reply and file in one place.',
    whatToDo: [
      { text: 'Select a department under Departments to open its channel.', showMe: 'company.workspace.channel.open' },
      { text: 'To keep a discussion on one subject, select the arrow beside a channel and pick a topic, such as Questionnaire, Vendors or Controls.', showMe: 'company.workspace.channel.toggle' },
      { text: 'Type your message, with @ to mention a teammate, then select Send.' },
      { text: 'Select the paperclip to attach a file. If the file proves that you meet a control, upload it to the Evidence Bank as well.', showMe: 'company.workspace.attachment.pick' },
    ],
    whatHappensNext: "That's the end of the Company Landscape. Next is the Department Landscape, where each department answers its questionnaire and records its business processes.",
    words: [
      { label: 'General', meaning: 'The channel for everyone.' },
      { label: 'Departments', meaning: 'One channel for each department in your Company Profile. A number beside a channel shows its unread messages.' },
      { label: 'Channels you created', meaning: 'Extra channels your team added with the + button.' },
    ],
  },
];

export const LINEAGE_MORE_TEXT =
  "To add more to the map, select Open {department}'s diagram, check it, then select Approve diagram.";

export const STEP_BY_ID: Record<StepId, StepDef> = Object.fromEntries(
  STEPS.map((s) => [s.id, s]),
) as Record<StepId, StepDef>;

export function stepWordMeaning(stepId: StepId, label: string): string | null {
  const step = STEP_BY_ID[stepId];
  if (!step) return null;
  const target = label.trim().toLowerCase();
  return step.words.find((w) => w.label.trim().toLowerCase() === target)?.meaning ?? null;
}

export const OUTSIDE_COPY = {
  message: 'The Guide covers the Company Landscape for now.',
  sideStepMessage:
    'Side step for Data Lineage: check that the sources, storage and recipients below are right, then select Approve diagram.',
  sideStepApproved: 'Approved. This diagram is now on the company map. Go back to see it.',
  sideStepButton: 'Back to Data Lineage',
};

export const FRAMEWORK_LIST_NOTE = "You don't need to finish every control now. Set a few, then move on.";

export function decisionNoteFor(id: string, value?: string): string | null {
  switch (id) {
    case 'company.special':
      return 'Choose every kind your company handles, even in small amounts. If you have employees, include Employment & HR Data.';
    case 'company.jurisdiction':
      return 'Include every country where you have customers or staff, not only where the company is registered.';
    case 'entity.type':
      return 'A Parent Entity owns other companies in the group. A Subsidiary is owned by another company.';
    case 'entity.regulations':
      return 'Choose the privacy laws of the Applicable Jurisdictions above. For India, choose both the DPDPA 2023 and the DPDP Rules 2025. If you are not sure about a law, ask your legal adviser.';
    case 'department.type': {
      const v = (value ?? '').trim();
      if (!v) return 'Pick the closest match. It decides which examples and extra questions Dutro offers this department. If you leave this empty, Dutro saves it as Other.';
      if (v === 'Other') {
        return 'Other starts with an empty questionnaire, so you write every question yourself. Pick a closer match if there is one.';
      }
      if (Object.prototype.hasOwnProperty.call(DEPT_BANKS, v)) {
        return `This department gets the standard questionnaire, with examples and extra questions written for ${v}.`;
      }
      return `This department gets the standard questionnaire. Dutro has no examples or extra questions for ${v} yet, so it offers the HR ones.`;
    }
    case 'department.structure': {
      const v = (value ?? '').trim();
      if (v === 'Centralised') return 'One team works for all your legal entities.';
      if (v === 'Decentralised') return 'This team works only for certain legal entities. Choose them in Entity Mapping below.';
      return null;
    }
    case 'department.priority':
      return 'Choose High for teams that hold a lot of personal data or sensitive data, such as HR. Work on those teams first.';
    case 'control.departments':
      return 'Choose the departments that must do this work. The control then appears on their Control Framework tab under Discovery.';
    case 'control.scope':
      return "Untick a control only if it can't apply to you, such as a control about children's data when you hold none. Being busy or not ready is not a reason. An out-of-scope control stays in this list, but Dutro stops suggesting it for business processes.";
    case 'lineage.request': {
      const map: Record<string, string> = {
        ACCESS: 'A person asks for a copy of the data you hold about them.',
        CORRECTION: 'A person asks you to fix data that is wrong.',
        DELETION: 'A person asks you to erase their data.',
        RESTRICTION: 'A person asks you to stop using their data for now, but keep it.',
        PORTABILITY: 'A person asks for their data in a form they can take to another company.',
        OBJECTION: 'A person asks you to stop using their data for a certain purpose.',
        'CONSENT WITHDRAWAL': 'A person takes back a permission they gave you earlier.',
      };
      return map[value ?? ''] ?? null;
    }
    case 'workspace.attachment':
      return 'This file stays in the chat. To use it as proof of compliance, also upload it to the Evidence Bank.';
    default:
      return null;
  }
}

export const HOVER_TIPS: Record<string, string> = {
  'company.profile.details.edit': 'Change any of the seven company details.',
  'company.profile.website.scan': 'Look for cookies, forms and trackers on your website that collect personal data.',
  'company.profile.website.viewReport': 'See the cookies, forms and trackers the scan found.',
  'company.profile.legalEntity.add': 'Add another registered company in your group.',
  'company.profile.legalEntity.view': "See this entity's jurisdictions, laws, standards and owner.",
  'company.profile.legalEntity.edit': "Change this entity's jurisdictions, laws, standards or owner.",
  'company.profile.legalEntity.delete': 'Remove this entity from the list. Dutro asks you to confirm first.',
  'company.profile.department.add':
    'Add a team that handles personal data. It also gets a page under Discovery and a Workspace channel.',
  'company.profile.department.view':
    "See this department's owner, business processes, vendors and tagged controls.",
  'company.profile.department.edit': "Change this department's type, structure, priority or owner.",
  'company.profile.department.delete':
    "Remove this department. You can't remove it while it still has business processes.",
  'company.framework.controls.actionsMenu': 'Export, import or add controls, or mark controls out of scope.',
  'company.framework.controls.exportCsv': 'Download the controls shown below as a spreadsheet file.',
  'company.framework.controls.importSpreadsheet': 'Add or update many controls at once from a spreadsheet.',
  'company.framework.controls.importMaster': "Pick ready-made controls from Dutro's Master DB.",
  'company.framework.controls.toggle': 'Show tick boxes to mark each control in or out of scope.',
  'company.framework.controls.wipe': "Delete every control and its status. You can't undo this.",
  'company.framework.control.add': "Write a requirement of your own, such as a client's demand.",
  'company.framework.control.edit': "Set this control's status, departments and regulations.",
  'company.framework.control.delete':
    "Delete this control straight away, without a warning. If it doesn't apply to your company, mark it out of scope instead.",
  'company.dashboard.discovery.open': "Open this department's page under Discovery.",
  'company.dashboard.evidence.open': 'Open the Evidence Bank, where your proof files are kept.',
  'company.dashboard.vendors.open': 'Open Vendors, the list of outside companies that handle your data.',
  'company.dashboard.complianceLog.open': 'Open the Compliance Log, the record of who changed what.',
  'company.lineage.graph.rebuild': 'Refresh the map after a department changes its diagram.',
  'company.lineage.view.save': 'Open Data Lineage with this view and these filters next time.',
  'company.lineage.impact.run': 'Count the processes, stores and recipients that must act on this request.',
  'company.lineage.canvas.autoLayout': 'Tidy the boxes on the map.',
  'company.lineage.canvas.mode':
    'Flow follows the path of the data. Baskets groups the boxes into Collection, Processing, Storage, Internal and External.',
  'company.workspace.message.send': 'Post this note to everyone in the channel.',
  'company.workspace.evidence.delete': 'Delete this file and its message from the channel.',
  'dept.discovery.dfd.submit': 'Approve this diagram and add its business processes to Data Lineage.',
};

export const WELCOME_COPY = {
  title: 'Welcome to Dutro',
  body: "Dutro helps your company follow privacy laws such as India's DPDPA. The Guide takes you through the seven Company Landscape screens. On each one, it explains what you see, what to check and what comes next.",
  small: 'You can turn the Guide on or off at the top of any screen.',
  primary: 'Show me around',
  secondary: 'I know my way around',
};

export const FINISH_COPY = {
  title: "You've been through the Company Landscape",
  body: 'You now know what each Company Landscape screen is for. Steps marked To do or In progress still need work, and you can come back to them at any time.',
  next: 'Next is the Department Landscape. Under Discovery, each department answers its questionnaire and records its business processes.',
  openDiscovery: 'Open Discovery',
  close: 'Close',
};

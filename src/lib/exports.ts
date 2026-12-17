/** Exports built from live store data. Every function downloads a real file. */
import { deptById } from '../mock/companies';
import type { BusinessProcess } from '../mock/records';
import type { Control } from '../mock/controls';
import { exportCsv, exportXlsx } from './files';
import { toast } from '../toast/toast';

const stamp = () => new Date().toISOString().slice(0, 10);

export function ropaRows(processes: BusinessProcess[]) {
  return [
    ['Business process', 'Department', 'Owner', 'Status', 'Risk', 'Purpose of processing', 'Legal basis', 'Data subjects', 'Personal data categories', 'Retention period', 'Revalidation date'],
    ...processes.map((p) => [p.name, deptById(p.department)?.name ?? p.department, p.owner, p.status, p.risk, p.purpose ?? '', p.legalBasis ?? '', p.dataSubjects ?? '', p.dataCategories ?? '', p.retention ?? '', p.revalidation]),
  ];
}

/** ROPA (Records of Processing Activities) as Excel or CSV. */
export function exportRopa(processes: BusinessProcess[], format: 'xlsx' | 'csv', scope = 'All departments') {
  if (!processes.length) return toast.info('Nothing to export', 'There are no business processes in this scope.');
  const name = `ROPA - ${scope} - ${stamp()}.${format}`;
  if (format === 'xlsx') exportXlsx(name, ropaRows(processes), 'ROPA');
  else exportCsv(name, ropaRows(processes));
  toast.success('Export ready', name);
}

export function exportControls(controls: Control[], name = `Control framework - ${stamp()}.csv`) {
  exportCsv(name, [['Control', 'Business requirement', 'Category', 'Sub-category', 'Mapped regulations', 'Status', 'Owner departments', 'In scope', 'Last updated'], ...controls.map((c) => [c.id, c.title, c.category, c.subCategory, c.laws.join('; '), c.status, c.departments.map((d) => deptById(d)?.name ?? d).join('; '), c.inScope === false ? 'No' : 'Yes', c.updatedAt.slice(0, 10)])]);
  toast.success('Export ready', name);
}

/** Read a CSV text into rows (handles quotes). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (q) {
      if (ch === '"' && text[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') {
      row.push(cur);
      cur = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cur);
      rows.push(row);
      row = [];
      cur = '';
    } else cur += ch;
  }
  if (cur || row.length) {
    row.push(cur);
    rows.push(row);
  }
  return rows.map((r) => r.map((c) => c.replace(/^﻿/, '').trim())).filter((r) => r.some(Boolean));
}

/* ---------------- ROPA gap analysis (rule-based) ---------------- */
import type { Gap } from '../mock/records';

const ROPA_CHECKS: { field: keyof BusinessProcess; title: string; type: string; law: string; sev: Gap['severity'] }[] = [
  { field: 'purpose', title: 'Purpose of processing not documented', type: 'Documentation', law: 'EU GDPR', sev: 'High' },
  { field: 'legalBasis', title: 'Lawful basis not recorded', type: 'Compliance', law: 'Indian DPDPA 2023', sev: 'High' },
  { field: 'dataSubjects', title: 'Data subjects not identified', type: 'Documentation', law: 'EU GDPR', sev: 'Medium' },
  { field: 'dataCategories', title: 'Personal data categories not listed', type: 'Documentation', law: 'EU GDPR', sev: 'Medium' },
  { field: 'retention', title: 'Retention period not defined', type: 'Missing', law: 'Indian DPDP Rules 2025', sev: 'High' },
];

/** Check each process's ROPA record and return new gaps (skips gaps already in the register). */
export function ropaGapAnalysis(processes: BusinessProcess[], existing: Gap[], owner: string): Gap[] {
  const now = new Date();
  const due = new Date(now.getTime() + 30 * 86400000).toISOString().slice(0, 10);
  const out: Gap[] = [];
  for (const p of processes) {
    const dept = deptById(p.department)?.name ?? p.department;
    for (const c of ROPA_CHECKS) {
      if (String(p[c.field] ?? '').trim()) continue;
      const title = `${c.title} — ${p.name}`;
      if (existing.some((g) => g.title === title) || out.some((g) => g.title === title)) continue;
      out.push({
        id: `gap-${Date.now().toString(36)}-${out.length}`,
        title,
        source: 'Business Process',
        sourceDetail: p.name,
        department: dept,
        severity: p.risk === 'High' && c.sev === 'Medium' ? 'High' : c.sev,
        status: 'Open',
        owner: p.owner || owner,
        gapType: c.type,
        law: c.law,
        description: `The ROPA record for "${p.name}" has no ${c.title.split(' not ')[0]!.toLowerCase()}. Complete the business process record to close this gap.`,
        dueDate: due,
        actions: [],
        createdAt: now.toISOString(),
      });
    }
  }
  return out;
}

import { useEffect, useState } from 'react';
import { Download, Eye, FileText, Link2 } from 'lucide-react';
import { Button, Modal } from '../components/ui';
import { useApp } from '../store/app';
import { COMPANIES } from '../mock/companies';
import { downloadStored, fmtSize, loadFile, parseFileValue, readSpreadsheet, type StoredFile } from '../lib/files';
import type { ApplyAction, ApprovalRequest } from './store';
import { userById } from '../mock/users';

type Obj = Record<string, unknown>;
interface FileRef { id?: string; name: string; size?: number | string; type?: string; note?: string }

/** Fields that are bookkeeping, not something a reviewer checks. */
const HIDDEN = new Set(['id', 'review', 'verifiedBy', 'versions', 'file', 'unread', 'history', 'ref']);
const label = (k: string) => k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]/g, ' ').replace(/^./, (c) => c.toUpperCase());

function isFile(v: unknown): v is FileRef {
  return !!v && typeof v === 'object' && typeof (v as Obj).name === 'string' && /\.[a-z0-9]{2,5}$/i.test((v as Obj).name as string) && ('id' in (v as Obj) || 'size' in (v as Obj));
}

/** Every file or link anywhere in the submitted data. */
function collect(v: unknown, files: FileRef[], links: string[], note?: string) {
  if (typeof v === 'string') {
    const f = parseFileValue(v);
    if (f) files.push({ ...f, note });
    else if (/^https?:\/\/\S+$/.test(v.trim())) links.push(v.trim());
    return;
  }
  if (Array.isArray(v)) return v.forEach((x) => collect(x, files, links, note));
  if (!v || typeof v !== 'object') return;
  if (isFile(v)) return void files.push({ ...(v as FileRef), note });
  const o = v as Obj;
  for (const [k, x] of Object.entries(o)) {
    if (k === 'versions' && Array.isArray(x)) {
      // Only the newest version is what is being submitted.
      const last = x[x.length - 1] as { file: string; ref?: StoredFile } | undefined;
      if (last) files.push(last.ref ? { ...last.ref, note: 'New version' } : { name: last.file, note: 'New version' });
      continue;
    }
    collect(x, files, links, note);
  }
}

/** Turns an id field (folderId, deptId…) into the thing's name; hides it when it can't be resolved. */
function resolveId(k: string, v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const recs = useApp.getState().records as unknown as Record<string, Obj[] | undefined>;
  for (const list of Object.values(recs)) {
    const hit = Array.isArray(list) ? list.find((x) => x && x.id === v) : undefined;
    if (hit && (hit.name || hit.title)) return String(hit.name ?? hit.title);
  }
  const proc = useApp.getState().processes.find((p) => p.id === v);
  return proc ? proc.name : k === 'companyId' ? (COMPANIES.find((c) => c.id === v)?.name ?? null) : null;
}

function show(v: unknown): string {
  if (v === undefined || v === null || v === '') return '—';
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) return new Date(v).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'string') return parseFileValue(v)?.name ?? v;
  if (typeof v === 'number') return String(v);
  if (Array.isArray(v)) return v.length ? v.map(show).join(', ') : '—';
  if (isFile(v)) return v.name;
  if (typeof v === 'object') {
    const o = v as Obj;
    if (typeof o.name === 'string') return o.name;
    if (typeof o.title === 'string') return o.title;
    if (typeof o.text === 'string') return o.text;
    return Object.entries(o).filter(([k]) => !HIDDEN.has(k)).map(([k, x]) => `${label(k)}: ${show(x)}`).join(' · ');
  }
  return String(v);
}

interface Section { title: string; kind: 'new' | 'edit' | 'remove'; rows: { k: string; from?: string; to: string }[] }

function sections(a: ApplyAction): Section[] {
  const app = useApp.getState();
  const recs = app.records as unknown as Record<string, Obj[]>;
  const current = (list: string, id: string) => recs[list]?.find((x) => x.id === id);
  const value = (k: string, v: unknown) => (/Id$/.test(k) ? resolveId(k, v) : show(v));
  const key = (k: string) => label(k.replace(/Id$/, ''));
  const fields = (o: Obj) =>
    Object.entries(o)
      .filter(([k, v]) => !HIDDEN.has(k) && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length) && value(k, v) !== null)
      .map(([k, v]) => ({ k: key(k), to: value(k, v)! }));
  const diff = (patch: Obj, cur?: Obj) =>
    Object.entries(patch)
      .filter(([k, v]) => (!HIDDEN.has(k) || k === 'file') && value(k, v) !== null)
      .map(([k, v]) => ({ k: key(k), from: cur && value(k, cur[k]) !== value(k, v) ? (value(k, cur[k]) ?? '—') : undefined, to: value(k, v)! }));
  const name = (o?: Obj) => (o ? String(o.name ?? o.title ?? o.text ?? o.id ?? '') : '');
  switch (a.kind) {
    case 'list.add':
      return [{ title: `New: ${name(a.item)}`, kind: 'new', rows: fields(a.item) }];
    case 'list.addMany':
    case 'list.set':
      return a.items.map((i) => ({ title: `${a.kind === 'list.set' ? 'Item' : 'New'}: ${name(i)}`, kind: 'new' as const, rows: fields(i) }));
    case 'list.update': {
      const cur = current(a.list, a.id);
      return [{ title: `Changes to ${name(cur) || a.id}`, kind: 'edit', rows: diff(a.patch, cur) }];
    }
    case 'list.remove': {
      const cur = current(a.list, a.id);
      return [{ title: `Will be removed: ${name(cur) || a.id}`, kind: 'remove', rows: cur ? fields(cur) : [] }];
    }
    case 'process.update': {
      const cur = app.processes.find((p) => p.id === a.id) as unknown as Obj | undefined;
      return [{ title: `Changes to ${name(cur) || a.id}`, kind: 'edit', rows: diff(a.patch as Obj, cur) }];
    }
    case 'process.delete': {
      const cur = app.processes.find((p) => p.id === a.id) as unknown as Obj | undefined;
      return [{ title: `Will be removed: ${name(cur) || a.id}`, kind: 'remove', rows: cur ? fields(cur) : [] }];
    }
    case 'company.edit': {
      const base = COMPANIES.find((c) => c.id === a.companyId)?.details as unknown as Obj | undefined;
      const cur = { ...base, ...(app.companyEdits[a.companyId] as Obj | undefined) };
      return [{ title: 'Company details', kind: 'edit', rows: diff(a.patch as Obj, cur) }];
    }
    case 'batch':
      return a.actions.flatMap(sections);
    case 'consent.apply':
    case 'pass.grant':
      return [];
  }
}

/** Opens a file inside the app: images, PDFs and text inline, spreadsheets as a table. */
function FileViewer({ file, onClose }: { file: FileRef | null; onClose: () => void }) {
  const [state, setState] = useState<{ url?: string; text?: string; rows?: string[][]; missing?: boolean }>({});
  useEffect(() => {
    if (!file) return;
    let url: string | undefined;
    setState({});
    void (async () => {
      const blob = file.id ? await loadFile(file.id).catch(() => undefined) : undefined;
      if (!blob) return setState({ missing: true });
      const n = file.name.toLowerCase();
      if (/\.(xlsx|csv)$/.test(n)) return setState({ rows: (await readSpreadsheet(blob, file.name)).slice(0, 200) });
      if (/\.(txt|md|json|log|xml|html?)$/.test(n) || blob.type.startsWith('text/')) return setState({ text: (await blob.text()).slice(0, 200_000) });
      url = URL.createObjectURL(blob);
      setState({ url });
    })();
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [file]);
  if (!file) return null;
  const n = file.name.toLowerCase();
  const isImg = /\.(png|jpe?g|gif|webp|svg)$/.test(n);
  const isPdf = n.endsWith('.pdf');
  return (
    <Modal
      open
      title={file.name}
      onClose={onClose}
      width={880}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button onClick={() => void downloadStored(file)}>
            <Download size={13} /> Download
          </Button>
        </>
      }
    >
      <div className="max-h-[70vh] overflow-auto rounded-md border border-hair bg-soft/40">
        {state.missing && (
          <p className="p-6 text-center text-xs text-muted">
            The file's contents are stored in the browser it was uploaded from, so they can't be shown here. Download gives a placeholder with the file's details.
          </p>
        )}
        {state.rows && (
          <table className="w-full text-[11px]">
            <tbody>
              {state.rows.map((r, i) => (
                <tr key={i} className={i === 0 ? 'bg-soft font-semibold text-head' : 'border-t border-hair'}>
                  {r.map((c, j) => (
                    <td key={j} className="px-2 py-1 whitespace-nowrap">
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {state.text !== undefined && <pre className="p-3 text-[11px] whitespace-pre-wrap text-head">{state.text}</pre>}
        {state.url && isImg && <img src={state.url} alt={file.name} className="mx-auto max-h-[68vh]" />}
        {state.url && isPdf && <iframe src={state.url} title={file.name} className="h-[68vh] w-full bg-white" />}
        {state.url && !isImg && !isPdf && (
          <div className="p-6 text-center text-xs text-muted">
            This file type can't be previewed in the browser.{' '}
            <a href={state.url} target="_blank" rel="noreferrer" className="text-primary hover:underline">
              Open in a new tab
            </a>{' '}
            or download it.
          </div>
        )}
        {!state.url && !state.rows && state.text === undefined && !state.missing && <p className="p-6 text-center text-xs text-muted">Loading…</p>}
      </div>
    </Modal>
  );
}

export function FileRow({ f, onView }: { f: FileRef; onView: (f: FileRef) => void }) {
  return (
    <div className="flex items-center gap-2 rounded-md border border-hair bg-card px-3 py-2 text-xs">
      <FileText size={15} className="shrink-0 text-primary" />
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium text-head">{f.name}</div>
        <div className="text-[11px] text-muted">{[f.note, typeof f.size === 'number' ? fmtSize(f.size) : f.size || null].filter(Boolean).join(' · ') || 'Attached file'}</div>
      </div>
      <Button size="sm" variant="outline" onClick={() => onView(f)}>
        <Eye size={13} /> View
      </Button>
      <Button size="sm" variant="outline" onClick={() => void downloadStored(f)}>
        <Download size={13} /> Download
      </Button>
    </div>
  );
}

/** Everything the submitter sent, so the approver can check it before deciding. */
export function SubmissionDetails({ r }: { r: ApprovalRequest }) {
  const [viewing, setViewing] = useState<FileRef | null>(null);
  useApp((s) => s.records); // re-render when the record changes
  const files: FileRef[] = [];
  const links: string[] = [];
  collect(r.action, files, links);
  const uniqFiles = files.filter((f, i) => files.findIndex((x) => (x.id ?? x.name) === (f.id ?? f.name)) === i);
  const secs = sections(r.action).filter((s) => s.rows.length);
  const tone = { new: 'text-ok', edit: 'text-primary', remove: 'text-danger' } as const;
  const subName = r.submitterName ?? userById(r.submittedBy)?.name ?? 'Submitter';
  return (
    <>
      {r.submitterNote && (
        <div className="mt-4 rounded-md border border-primary/25 bg-primary-soft/50 px-3 py-2 text-xs">
          <div className="text-[10.5px] font-semibold text-primary uppercase">Note from {subName}</div>
          <p className="mt-0.5 whitespace-pre-wrap text-head">{r.submitterNote}</p>
        </div>
      )}
      {(uniqFiles.length > 0 || links.length > 0) && (
        <>
          <div className="mt-5 mb-2 text-[11px] font-semibold tracking-wider text-muted uppercase">Files and links ({uniqFiles.length + links.length})</div>
          <div className="space-y-1.5">
            {uniqFiles.map((f) => (
              <FileRow key={f.id ?? f.name} f={f} onView={setViewing} />
            ))}
            {Array.from(new Set(links)).map((l) => (
              <a key={l} href={l} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-md border border-hair bg-card px-3 py-2 text-xs text-primary hover:underline">
                <Link2 size={14} className="shrink-0" /> <span className="truncate">{l}</span>
              </a>
            ))}
          </div>
        </>
      )}
      {secs.length > 0 && (
        <>
          <div className="mt-5 mb-2 text-[11px] font-semibold tracking-wider text-muted uppercase">Full details</div>
          <div className="space-y-3">
            {secs.map((s, i) => (
              <div key={i} className="rounded-md border border-hair">
                <div className={`border-b border-hair bg-soft/50 px-3 py-1.5 text-[11px] font-semibold ${tone[s.kind]}`}>{s.title}</div>
                <table className="w-full text-xs">
                  <tbody>
                    {s.rows.map((row, j) => (
                      <tr key={j} className="border-b border-hair last:border-0">
                        <td className="w-32 px-3 py-1.5 align-top text-muted">{row.k}</td>
                        <td className="px-3 py-1.5 break-words whitespace-pre-wrap">
                          {row.from !== undefined && <span className="mr-1 text-muted line-through">{row.from}</span>}
                          <span className={s.kind === 'remove' ? 'text-muted' : 'font-medium text-head'}>{row.to}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        </>
      )}
      <FileViewer file={viewing} onClose={() => setViewing(null)} />
    </>
  );
}

/** View and Download buttons for a file that is still awaiting approval (it is not in the records yet). */
export function FileActions({ file, compact }: { file?: FileRef | null; compact?: boolean }) {
  const [viewing, setViewing] = useState<FileRef | null>(null);
  if (!file) return null;
  const cls = compact ? 'rounded-sm p-0.5 text-muted hover:bg-soft hover:text-head' : '';
  return (
    <>
      {compact ? (
        <>
          <button type="button" title={`View ${file.name}`} aria-label={`View ${file.name}`} onClick={() => setViewing(file)} className={cls}>
            <Eye size={12} />
          </button>
          <button type="button" title={`Download ${file.name}`} aria-label={`Download ${file.name}`} onClick={() => void downloadStored(file)} className={cls}>
            <Download size={12} />
          </button>
        </>
      ) : (
        <span className="inline-flex gap-1">
          <Button size="sm" variant="outline" onClick={() => setViewing(file)}>
            <Eye size={13} /> View
          </Button>
          <Button size="sm" variant="outline" onClick={() => void downloadStored(file)}>
            <Download size={13} /> Download
          </Button>
        </span>
      )}
      <FileViewer file={viewing} onClose={() => setViewing(null)} />
    </>
  );
}

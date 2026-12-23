import { useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import clsx from 'clsx';
import { ChevronDown, Lock, Paperclip, Search, X } from 'lucide-react';
import { initials } from '../lib/util';
import { GuideNote } from '../selfserve/GuideNote';
import { fileValue, fmtSize, loadFile, parseFileValue, pickFile, saveFile, type StoredFile } from '../lib/files';

/* ---------- Buttons ---------- */
type BtnVariant = 'primary' | 'outline' | 'ghost' | 'danger' | 'indigo' | 'cookie';
export function Button({ variant = 'primary', size = 'md', className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'sm' | 'md' }) {
  return (
    <button
      {...rest}
      className={clsx(
        'inline-flex items-center justify-center gap-1.5 rounded-sm font-semibold whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        size === 'md' ? 'h-8 px-3 text-xs' : 'h-7 px-2.5 text-[11px]',
        {
          primary: 'bg-primary text-white hover:bg-[#2563eb]',
          outline: 'border-[1.5px] border-line bg-card text-head hover:bg-soft',
          ghost: 'text-muted hover:bg-soft hover:text-head',
          danger: 'bg-danger text-white hover:bg-red-700',
          indigo: 'bg-indigo-500 text-white hover:bg-indigo-600',
          cookie: 'bg-cookie text-white hover:brightness-95',
        }[variant],
        className,
      )}
    >
      {children}
    </button>
  );
}

export function IconButton({ className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...rest} className={clsx('inline-grid h-7 w-7 place-items-center rounded-sm text-muted hover:bg-soft hover:text-head disabled:opacity-40', className)}>
      {children}
    </button>
  );
}

/* ---------- Form controls ---------- */
const field = 'h-9 w-full rounded-sm border-[1.5px] border-line bg-card px-3 text-xs text-head outline-none placeholder:text-muted/70 focus:border-primary';

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...rest} className={clsx(field, className)} />;
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...rest} className={clsx(field, 'h-auto min-h-[72px] py-2', className)} />;
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className={clsx('relative', className)}>
      <select {...rest} className={clsx(field, 'appearance-none pr-7 font-medium')}>
        {children}
      </select>
      <ChevronDown size={13} className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-muted" />
    </div>
  );
}

/** Filter select with a label as the "all" option. */
export function FilterSelect({ label, options, value, onChange, className }: { label: string; options: readonly string[]; value: string; onChange: (v: string) => void; className?: string }) {
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)} className={clsx('w-auto min-w-[120px]', className)}>
      <option value="">{label}</option>
      {options.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </Select>
  );
}

export function SearchInput({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className={clsx('relative', className)}>
      <Search size={14} className="absolute top-1/2 left-2.5 -translate-y-1/2 text-muted" />
      <input {...rest} className={clsx(field, 'pl-8')} />
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block space-y-1">
      <span className="text-[11px] font-semibold text-head">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-muted">{hint}</span>}
    </label>
  );
}

/* ---------- Layout bits ---------- */
export function PageBody({ children, className, wide }: { children: ReactNode; className?: string; wide?: boolean }) {
  return <div className={clsx('mx-auto w-full px-8 py-8', wide ? 'max-w-[1400px]' : 'max-w-[1120px]', className)}>{children}</div>;
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={clsx('rounded-sm border border-hair bg-card', className)}>{children}</div>;
}

export function SectionLabel({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="my-6 flex items-center gap-4">
      <span className="text-[11px] font-semibold tracking-[0.08em] text-muted uppercase">{children}</span>
      <span className="h-px flex-1 bg-hair" />
      {right}
    </div>
  );
}

export function Heading({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-lg font-bold text-head">{title}</h2>
        {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/* ---------- KPI ---------- */
export interface Kpi {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: 'ok' | 'warn' | 'danger' | 'primary' | 'muted';
}
const toneText = { ok: 'text-ok', warn: 'text-warn', danger: 'text-danger', primary: 'text-primary', muted: 'text-muted' };

/** Borderless strip with vertical dividers (Company Profile, Framework, Gap Analysis...). */
export function KpiStrip({ items, className }: { items: Kpi[]; className?: string }) {
  return (
    <div className={clsx('grid border-y border-hair', className)} style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((k, i) => (
        <div key={k.label} className={clsx('px-4 py-4', i > 0 && 'border-l border-hair')}>
          <div className="text-[10px] font-semibold tracking-[0.06em] text-muted uppercase">{k.label}</div>
          <div className={clsx('mt-1 text-xl font-semibold', k.tone ? toneText[k.tone] : 'text-head')}>{k.value}</div>
          {k.sub && <div className="mt-0.5 text-[11px] text-muted">{k.sub}</div>}
        </div>
      ))}
    </div>
  );
}

/** Boxed KPI cards (Policy Centre, Evidence Bank). */
export function KpiCards({ items }: { items: Kpi[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
      {items.map((k) => (
        <Card key={k.label} className="px-4 py-3">
          <div className={clsx('text-xl font-semibold', k.tone ? toneText[k.tone] : 'text-head')}>{k.value}</div>
          <div className="mt-1 text-[10px] font-semibold tracking-[0.06em] text-head uppercase">{k.label}</div>
          {k.sub && <div className="mt-0.5 text-[11px] text-muted">{k.sub}</div>}
        </Card>
      ))}
    </div>
  );
}

/* ---------- Tabs ---------- */
export interface TabDef<K extends string> {
  key: K;
  label: string;
  icon?: ReactNode;
  count?: number;
  actionId?: string;
}
export function Tabs<K extends string>({ tabs, value, onChange, className, actionId }: { tabs: TabDef<K>[]; value: K; onChange: (k: K) => void; className?: string; actionId?: string }) {
  return (
    <div className={clsx('flex gap-5 overflow-x-auto border-b border-hair', className)}>
      {tabs.map((t) => (
        <button
          key={t.key}
          data-action={t.actionId ?? actionId}
          onClick={() => onChange(t.key)}
          className={clsx(
            '-mb-px flex items-center gap-1.5 border-b-2 py-2.5 text-xs font-medium whitespace-nowrap',
            value === t.key ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-head',
          )}
        >
          {t.icon}
          {t.label}
          {t.count !== undefined && <span className="rounded-sm bg-soft px-1.5 py-px text-[10px] text-muted">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Segmented<K extends string>({ options, value, onChange, accent = 'primary', actionId }: { options: { key: K; label: string; actionId?: string }[]; value: K; onChange: (k: K) => void; accent?: 'primary' | 'cookie'; actionId?: string }) {
  return (
    <div className="inline-flex rounded-sm border border-hair bg-card p-0.5">
      {options.map((o) => (
        <button
          key={o.key}
          data-action={o.actionId ?? actionId}
          onClick={() => onChange(o.key)}
          className={clsx(
            'rounded-[3px] px-4 py-1.5 text-xs font-medium',
            value === o.key ? (accent === 'cookie' ? 'bg-cookie text-white' : 'bg-primary text-white') : 'text-muted hover:text-head',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ---------- Table ---------- */
export function Table({ head, children, className }: { head: ReactNode[]; children: ReactNode; className?: string }) {
  return (
    <div className={clsx('overflow-x-auto rounded-sm border border-hair bg-card', className)}>
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr className="border-b border-hair bg-soft/60">
            {head.map((h, i) => (
              <th key={i} className="px-4 py-2.5 text-left text-[10px] font-semibold tracking-[0.06em] whitespace-nowrap text-muted uppercase">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&>tr]:border-b [&>tr]:border-hair [&>tr:last-child]:border-0 [&_td]:px-4 [&_td]:py-3">{children}</tbody>
      </table>
    </div>
  );
}

export function EmptyRow({ cols, children }: { cols: number; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={cols} className="py-10! text-center text-muted">
        {children}
      </td>
    </tr>
  );
}

/* ---------- Pills, avatars, bars ---------- */
type Tone = 'green' | 'amber' | 'red' | 'blue' | 'grey' | 'orange' | 'indigo';
const pillTone: Record<Tone, string> = {
  green: 'bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-400',
  amber: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-400',
  red: 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-400',
  blue: 'bg-primary-soft text-primary',
  grey: 'bg-soft text-muted',
  orange: 'bg-cookie-soft text-cookie',
  indigo: 'bg-indigo-50 text-indigo-600',
};
export function Pill({ tone = 'grey', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={clsx('inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap', pillTone[tone], className)}>{children}</span>;
}

export function SoonPill() {
  return <span className="rounded-sm bg-soft px-1.5 py-px text-[9px] font-bold tracking-wider text-muted">SOON</span>;
}

export function Avatar({ name, size = 28, square, className }: { name: string; size?: number; square?: boolean; className?: string }) {
  return (
    <span
      className={clsx('inline-grid shrink-0 place-items-center bg-primary-soft font-semibold text-primary', square ? 'rounded-sm' : 'rounded-full', className)}
      style={{ width: size, height: size, fontSize: Math.max(9, size * 0.36) }}
    >
      {initials(name)}
    </span>
  );
}

export function NameCell({ name, sub, square }: { name: string; sub?: string; square?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <Avatar name={name} square={square} />
      <div className="min-w-0">
        <div className="truncate font-medium text-head">{name}</div>
        {sub && <div className="truncate text-[11px] text-muted">{sub}</div>}
      </div>
    </div>
  );
}

export function Bar({ value, className, color = 'bg-primary' }: { value: number; className?: string; color?: string }) {
  return (
    <div className={clsx('h-1.5 w-full overflow-hidden rounded-full bg-soft', className)}>
      <div className={clsx('h-full rounded-full', color)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

/* ---------- Empty states & banners ---------- */
export function EmptyState({ icon, title, body, action, className }: { icon?: ReactNode; title: string; body?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={clsx('flex flex-col items-center justify-center rounded-sm border border-dashed border-line bg-card px-6 py-12 text-center', className)}>
      {icon && <div className="mb-3 text-muted">{icon}</div>}
      <div className="text-sm font-semibold text-head">{title}</div>
      {body && <div className="mt-1 max-w-md text-xs text-muted">{body}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Banner({ tone = 'blue', icon, children, className }: { tone?: 'blue' | 'amber' | 'grey'; icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div
      className={clsx(
        'flex items-start gap-2 rounded-sm border px-3 py-2.5 text-xs',
        {
          blue: 'border-blue-200 bg-primary-soft text-blue-800 dark:border-blue-900 dark:text-blue-300',
          amber: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300',
          grey: 'border-hair bg-soft text-muted',
        }[tone],
        className,
      )}
    >
      {icon && <span className="mt-px shrink-0">{icon}</span>}
      <div>{children}</div>
    </div>
  );
}

/** Mock figures dimmed behind a "Coming soon" badge. */
export function ComingSoon({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="relative overflow-hidden p-4">
      <div className="mb-3 text-[10px] font-semibold tracking-[0.06em] text-muted uppercase">{title}</div>
      <div className="pointer-events-none opacity-35 blur-[1px] select-none">{children}</div>
      <div className="absolute inset-0 grid place-items-center">
        <span className="inline-flex items-center gap-1 rounded-sm border border-hair bg-card px-2.5 py-1 text-[11px] font-semibold text-head shadow-sm">
          <Lock size={11} /> Coming soon
        </span>
      </div>
    </Card>
  );
}

/* ---------- Modal ---------- */
export function Modal({ open, title, onClose, children, footer, width = 480 }: { open: boolean; title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; width?: number }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/30 p-4" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className="max-h-[90vh] w-full overflow-auto rounded-sm border border-hair bg-card shadow-xl" style={{ maxWidth: width }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-hair px-5 py-3">
          <h3 className="text-sm font-semibold text-head">{title}</h3>
          <IconButton onClick={onClose} aria-label="Close">
            <X size={15} />
          </IconButton>
        </div>
        <div className="space-y-3 px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-hair px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export interface FormField {
  key: string;
  label: string;
  options?: readonly string[];
  textarea?: boolean;
  required?: boolean;
  placeholder?: string;
  type?: string;
  /** Pick several options; stored comma-separated. The picker reads "Add another…". */
  multi?: boolean;
  /** Help text under the field. */
  hint?: string;
  /** Decision note id shown under the field when Guide is on. */
  guideId?: string;
  /** Uppercase heading shown above this field. */
  section?: string;
  /** Show this field only when the condition holds. */
  showIf?: (values: Record<string, string>) => boolean;
  /** For type 'file': accepted extensions, e.g. ".pdf,.docx". */
  accept?: string;
  /** Show the options as side-by-side buttons instead of a dropdown. */
  segmented?: boolean;
  /** For multi: typed values that aren't in the list can be added with Enter. */
  creatable?: boolean;
  /** For multi: placeholder once at least one value is picked. */
  morePlaceholder?: string;
}

/**
 * A real file picker. The chosen file is stored in the browser (IndexedDB) and the value holds
 * its reference (see parseFileValue in lib/files).
 */
export function FilePick({ value, accept, placeholder = 'Choose file', onChange }: { value: string; accept?: string; placeholder?: string; onChange: (v: string) => void }) {
  const f = parseFileValue(value);
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex items-center gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={busy}
        onClick={async () => {
          const file = await pickFile(accept);
          if (!file) return;
          setBusy(true);
          try {
            onChange(fileValue(await saveFile(file)));
          } finally {
            setBusy(false);
          }
        }}
      >
        <Paperclip size={12} /> {busy ? 'Uploading…' : f ? 'Replace file' : placeholder}
      </Button>
      {f ? (
        <span className="min-w-0 truncate text-xs text-head">
          {f.name} <span className="text-muted">({fmtSize(f.size)})</span>
        </span>
      ) : (
        <span className="text-xs text-muted">No file chosen</span>
      )}
      {f && (
        <button type="button" aria-label="Remove file" className="text-muted hover:text-danger" onClick={() => onChange('')}>
          <X size={13} />
        </button>
      )}
    </div>
  );
}

/** A select that collects several values as removable chips. Values are comma-separated. */
export function MultiPick({ value, options, placeholder = 'Add another…', morePlaceholder, creatable, onChange }: { value: string; options: readonly string[]; placeholder?: string; morePlaceholder?: string; creatable?: boolean; onChange: (v: string) => void }) {
  const picked = value ? value.split(',').map((x) => x.trim()).filter(Boolean) : [];
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const rest = options.filter((o) => !picked.includes(o) && o.toLowerCase().includes(q.trim().toLowerCase()));
  const add = (v: string) => {
    const t = v.trim().replace(/,/g, ' ');
    if (!t || picked.includes(t)) return;
    onChange([...picked, t].join(', '));
    setQ('');
  };
  return (
    <div className="space-y-1.5">
      {picked.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {picked.map((p) => (
            <span key={p} className="inline-flex items-center gap-1 rounded-sm bg-primary/10 px-1.5 py-0.5 text-[11px] text-primary">
              {p}
              <button type="button" aria-label={`Remove ${p}`} onClick={() => onChange(picked.filter((x) => x !== p).join(', '))}>
                <X size={11} />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="relative">
        <Input
          value={q}
          placeholder={picked.length && morePlaceholder ? morePlaceholder : placeholder}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (rest[0] && (!creatable || rest[0].toLowerCase() === q.trim().toLowerCase() || !q.trim())) add(rest[0]);
              else if (creatable) add(q);
              else if (rest[0]) add(rest[0]);
            }
            if (e.key === 'Backspace' && !q && picked.length) onChange(picked.slice(0, -1).join(', '));
          }}
        />
        {open && (rest.length > 0 || (creatable && q.trim())) && (
          <div role="listbox" className="absolute z-30 mt-1 max-h-52 w-full overflow-auto rounded-sm border border-line bg-card py-1 shadow-lg">
            {rest.map((o) => (
              <button type="button" role="option" key={o} onMouseDown={(e) => { e.preventDefault(); add(o); }} className="block w-full px-2.5 py-1.5 text-left text-xs text-head hover:bg-soft">
                {o}
              </button>
            ))}
            {creatable && q.trim() && !options.some((o) => o.toLowerCase() === q.trim().toLowerCase()) && (
              <button type="button" role="option" onMouseDown={(e) => { e.preventDefault(); add(q); }} className="block w-full px-2.5 py-1.5 text-left text-xs text-primary hover:bg-soft">
                Add “{q.trim()}”
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** A form row: a <label> for single inputs, a plain block for groups of buttons (so clicking the label text picks nothing). */
function FieldWrap({ plain, children }: { plain: boolean; children: ReactNode }) {
  return plain ? <div className="block space-y-1">{children}</div> : <label className="block space-y-1">{children}</label>;
}

/**
 * Simple form modal: one input per field, values keyed by field name.
 * Required fields get an asterisk; a required select starts empty with its placeholder.
 */
export function FormModal({ open, title, description, fields, initial, submitLabel = 'Save', actionId, onClose, onSubmit, validate }: {
  open: boolean;
  title: string;
  /** Grey line under the title. */
  description?: string;
  fields: FormField[];
  initial?: Record<string, string>;
  submitLabel?: string;
  actionId?: string;
  onClose: () => void;
  onSubmit: (values: Record<string, string>) => void;
  /** Extra checks; return an error message per field key. */
  validate?: (values: Record<string, string>) => Record<string, string>;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => {
    if (open) {
      setValues(initial ?? Object.fromEntries(fields.map((f) => [f.key, f.options && !f.required && !f.multi ? (f.options[0] ?? '') : ''])));
      setErrors({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const set = (k: string, v: string) => {
    setValues((s) => ({ ...s, [k]: v }));
    setErrors((e) => ({ ...e, [k]: '' }));
  };
  const submit = () => {
    const errs: Record<string, string> = {};
    fields.forEach((f) => {
      if (f.showIf && !f.showIf(values)) return;
      if (f.required && !(values[f.key] ?? '').trim()) errs[f.key] = `${f.label} is required.`;
    });
    Object.assign(errs, Object.fromEntries(Object.entries(validate?.(values) ?? {}).filter(([k]) => !errs[k])));
    if (Object.values(errs).some(Boolean)) return setErrors(errs);
    onSubmit(values);
  };
  return (
    <Modal
      open={open}
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button data-action={actionId} onClick={submit}>{submitLabel}</Button>
        </>
      }
    >
      {description && <p className="-mt-2 text-xs text-muted">{description}</p>}
      {fields.filter((f) => !f.showIf || f.showIf(values)).map((f) => (
        <FieldWrap key={f.key} plain={!!(f.segmented || f.multi)}>
          {f.section && <span className="block pt-1 text-[10px] font-semibold tracking-wider text-muted uppercase">{f.section}</span>}
          <span className="text-[11px] font-semibold text-head">
            {f.label}
            {f.required && <span className="text-danger">*</span>}
          </span>
          {f.type === 'file' ? (
            <FilePick value={values[f.key] ?? ''} accept={f.accept} placeholder={f.placeholder} onChange={(v) => set(f.key, v)} />
          ) : f.multi && f.options ? (
            <MultiPick value={values[f.key] ?? ''} options={f.options} placeholder={f.placeholder} morePlaceholder={f.morePlaceholder} creatable={f.creatable} onChange={(v) => set(f.key, v)} />
          ) : f.segmented && f.options ? (
            <div role="radiogroup" aria-label={f.label} className="flex overflow-hidden rounded-sm border border-line">
              {f.options.map((o) => (
                <button type="button" role="radio" aria-checked={values[f.key] === o} key={o} onClick={() => set(f.key, o)} className={clsx('flex-1 px-3 py-1.5 text-xs', values[f.key] === o ? 'bg-primary text-white' : 'text-head hover:bg-soft')}>
                  {o}
                </button>
              ))}
            </div>
          ) : f.options ? (
            <Select value={values[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)}>
              {(f.required || (f.placeholder && !values[f.key])) && <option value="">{f.placeholder ?? `Select ${f.label.toLowerCase()}`}</option>}
              {f.options.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </Select>
          ) : f.textarea ? (
            <Textarea value={values[f.key] ?? ''} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} />
          ) : (
            <Input type={f.type} value={values[f.key] ?? ''} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} />
          )}
          {f.hint && <span className="block text-[11px] text-muted">{f.hint}</span>}
          {f.guideId && <GuideNote id={f.guideId} value={values[f.key]} />}
          {errors[f.key] && <span className="block text-[11px] text-danger">{errors[f.key]}</span>}
        </FieldWrap>
      ))}
    </Modal>
  );
}

/* ---------- Drawer (right side) ---------- */
export function Drawer({ open, title, onClose, children, footer, width = 420, subtitle }: { open: boolean; title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; width?: number; subtitle?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 bg-black/20" onMouseDown={onClose}>
      <aside role="dialog" aria-label={title} className="absolute top-0 right-0 flex h-full max-w-full flex-col border-l border-hair bg-card shadow-xl" style={{ width }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-hair px-5 py-3.5">
          <div>
            <h3 className="text-sm font-semibold text-head">{title}</h3>
            {subtitle && <p className="mt-0.5 text-[11px] text-muted">{subtitle}</p>}
          </div>
          <IconButton onClick={onClose} aria-label="Close">
            <X size={15} />
          </IconButton>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-hair px-5 py-3">{footer}</div>}
      </aside>
    </div>
  );
}

/* ---------- Dropdown menu ---------- */
export function Menu({ label, items, align = 'left', trigger, actionId }: { label?: string; trigger?: ReactNode; items: { label: string; onClick: () => void; disabled?: boolean; danger?: boolean; icon?: ReactNode; actionId?: string }[]; align?: 'left' | 'right'; actionId?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);
  return (
    <div ref={ref} className="relative">
      {trigger ? (
        <div onClick={() => setOpen(!open)}>{trigger}</div>
      ) : (
        <Button variant="outline" data-action={actionId} onClick={() => setOpen(!open)}>
          {label} <ChevronDown size={13} />
        </Button>
      )}
      {open && (
        <div className={clsx('absolute z-30 mt-1 min-w-[180px] rounded-sm border border-hair bg-card py-1 shadow-lg', align === 'right' ? 'right-0' : 'left-0')}>
          {items.map((it) => (
            <button
              key={it.label}
              disabled={it.disabled}
              data-action={it.actionId}
              onClick={() => {
                setOpen(false);
                it.onClick();
              }}
              className={clsx('flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs hover:bg-soft disabled:opacity-40', it.danger ? 'text-danger' : 'text-head')}
            >
              {it.icon}
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Count({ shown, total, noun }: { shown: number; total: number; noun?: string }) {
  return (
    <span className="self-center text-xs whitespace-nowrap text-muted">
      {shown} of {total}
      {noun ? ` ${noun}` : ''}
    </span>
  );
}

/** Shows an image saved with saveFile (e.g. a logo). */
export function StoredImage({ file, className }: { file: StoredFile; className?: string }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let u: string | undefined;
    void loadFile(file.id).then((b) => {
      if (b) setUrl((u = URL.createObjectURL(b)));
    });
    return () => {
      if (u) URL.revokeObjectURL(u);
    };
  }, [file.id]);
  return url ? <img src={url} alt={file.name} className={className} /> : null;
}

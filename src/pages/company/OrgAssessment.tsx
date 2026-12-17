import { useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import clsx from 'clsx';
import { Download, FileText, Paperclip, Sparkles, Trash2 } from 'lucide-react';
import { Bar, Button, FilterSelect, IconButton, Menu, PageBody, Pill, Textarea } from '../../components/ui';
import { usePage } from '../../store/ui';
import { useCompany } from '../../store/app';
import { toast } from '../../toast/toast';
import { downloadStored, exportPdf, fmtSize, saveFile } from '../../lib/files';
import { withApproval } from '../../approvals/run';
import { ORG_FINDINGS, ORG_PHASES, SECTOR_TRACK, SECTOR_TRACKS, type OrgFile, type OrgQuestion } from '../../mock/orgAssessment';

interface Answer {
  text: string;
  picked: string[];
  extra: string;
  files: OrgFile[];
}

const key = (phase: number, i: number) => `${phase}.${i}`;
const GENERIC_GUIDANCE = 'Describe the current practice in your own words and attach any policy, register or screenshot that supports it.';

/** Seed answers: phases 1–3 are answered (two Phase 3 items pending), Phase 4 is not started, as on the live demo tenant. */
function seed(): Record<string, Answer> {
  const out: Record<string, Answer> = {};
  ORG_PHASES.forEach((p) =>
    p.questions.forEach((q, i) => {
      const answered = p.id < 4 && !(p.id === 3 && (i === 12 || i === 15));
      out[key(p.id, i)] = {
        text: answered && !q.options ? 'Partially. A documented practice exists for the main entity; the supporting document is attached where available.' : '',
        picked: answered && q.options ? [q.options[0]!] : [],
        extra: '',
        files: q.files ?? [],
      };
    }),
  );
  return out;
}

// Kept for the browser session, so answers survive moving between pages (the live page autosaves).
let saved: Record<string, Answer> | null = null;

const isAnswered = (a: Answer | undefined) => !!a && (a.text.trim() !== '' || a.picked.length > 0);

function QuestionCard({ n, q, a, onChange }: { n: number; q: OrgQuestion; a: Answer; onChange: (a: Answer) => void }) {
  const [guide, setGuide] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const done = isAnswered(a);
  const togglePick = (o: string) => {
    const none = /^(None of the above|No marketing communications sent)$/.test(o);
    const picked = a.picked.includes(o) ? a.picked.filter((x) => x !== o) : none ? [o] : [...a.picked.filter((x) => !/^(None of the above|No marketing communications sent)$/.test(x)), o];
    onChange({ ...a, picked });
  };
  return (
    <div className="rounded-sm border border-hair bg-card p-4">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-sm bg-soft px-1.5 py-0.5 font-mono text-[11px] font-semibold text-head">Q{n}</span>
        <span className="text-muted">{q.category}</span>
        <Pill tone={done ? 'green' : 'amber'}>{done ? 'Answered' : 'Pending'}</Pill>
        <button data-action="risk.orgAssessment.toggleGuidance" className="ml-auto text-[11px] font-medium text-primary hover:underline" onClick={() => setGuide(!guide)}>
          {guide ? 'Hide Guidance' : 'View Guidance'}
        </button>
      </div>
      <p className="mt-2 text-[13px] text-head">{q.q}</p>
      {guide && (
        <div className="mt-2 rounded-sm bg-primary-soft/50 px-3 py-2 text-[11.5px] text-head">
          <span className="font-semibold">Consultant Guidance:</span> {q.guidance ?? GENERIC_GUIDANCE}
        </div>
      )}
      {q.options ? (
        <div className="mt-3">
          <div className="mb-1.5 text-[10px] font-semibold tracking-wider text-muted uppercase">Select all that apply</div>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {q.options.map((o) => (
              <label key={o} className="flex cursor-pointer items-start gap-2 text-xs text-head">
                <input type="checkbox" className="mt-0.5 accent-primary" checked={a.picked.includes(o)} onChange={() => togglePick(o)} />
                {o}
              </label>
            ))}
          </div>
          {q.extra && (
            <>
              <div className="mt-3 mb-1 text-[11px] font-medium text-head">{q.extra}</div>
              <Textarea value={a.extra} onChange={(e) => onChange({ ...a, extra: e.target.value })} className="min-h-[56px]" />
            </>
          )}
        </div>
      ) : (
        <Textarea placeholder="Enter your answer..." value={a.text} onChange={(e) => onChange({ ...a, text: e.target.value })} className="mt-3 min-h-[72px]" />
      )}
      {q.hint && <p className="mt-2 text-[11px] text-muted">{q.hint}</p>}
      <div className="mt-3 border-t border-hair pt-3">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold tracking-wider text-muted uppercase">Attached Evidence ({a.files.length})</span>
          <Button size="sm" variant="outline" data-action="risk.orgAssessment.attachEvidence" onClick={() => file.current?.click()}>
            <Paperclip size={12} /> Upload File
          </Button>
          <input
            ref={file}
            type="file"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              const stored = await saveFile(f);
              onChange({ ...a, files: [...a.files, { name: f.name, size: fmtSize(f.size), id: stored.id }] });
              toast.success('Evidence attached', f.name);
            }}
          />
        </div>
        {a.files.map((f) => (
          <div key={f.name} className="mt-2 flex items-center gap-2 text-xs">
            <FileText size={13} className="text-muted" />
            <span className="text-head">{f.name}</span>
            <span className="text-muted">({f.size})</span>
            <span className="ml-auto flex gap-0.5">
              <IconButton aria-label={`Download ${f.name}`} data-action="risk.orgAssessment.downloadEvidence" onClick={() => void downloadStored(f, [`Question: ${q.q}`, `Category: ${q.category}`])}>
                <Download size={13} />
              </IconButton>
              <IconButton aria-label={`Delete ${f.name}`} data-action="risk.orgAssessment.deleteEvidence" className="hover:text-danger" onClick={() => onChange({ ...a, files: a.files.filter((x) => x.name !== f.name) })}>
                <Trash2 size={13} />
              </IconButton>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function AiResults({ company, track, ranAt, onReview }: { company: string; track: string; ranAt: Date; onReview: () => void }) {
  const [status, setStatus] = useState('');
  const shown = ORG_FINDINGS.filter((f) => !status || f.status === status);
  return (
    <div className="space-y-4">
      <div className="rounded-sm border border-hair bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[10px] font-semibold tracking-wider text-muted uppercase">
              Executive Readout · Sector: {track}
            </div>
            <h3 className="mt-1 text-[15px] font-semibold text-head">Organizational Readiness Assessment</h3>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" data-action="risk.orgAssessment.reviewAnswers" onClick={onReview}>
              Review Answers
            </Button>
            <Button
              variant="outline"
              data-action="risk.orgAssessment.exportPdf"
              onClick={() =>
                withApproval(
                  { actionId: 'risk.orgAssessment.exportPdf', kind: 'export', target: 'org-assessment:pdf', title: 'Export Org-Wide Gap Assessment PDF', changes: [], action: { kind: 'pass.grant' } },
                  () =>
                    exportPdf(`${company} - Org-Wide Gap Assessment.pdf`, `${company} — Organizational Readiness Assessment`, [
                      `Sector: ${track} · Last run ${ranAt.toLocaleString()}`,
                      '',
                      'This is a top down, surface level read based on the discussions and documents provided. It is not an in depth assessment, which needs the process wise approach.',
                      '',
                      `GAPS IDENTIFIED: ${ORG_FINDINGS.length}`,
                      ...ORG_FINDINGS.flatMap((f) => ['', `[${f.status.toUpperCase()}] ${f.title}`, `Controls ${f.controls.join(', ')} · ${f.category}`, `What inputs show: ${f.inputs}`, ...f.sources.map((x) => `Source: ${x}`)]),
                    ]),
                  'export org-wide assessment PDF',
                )
              }
            >
              <Download size={13} /> Export Report
            </Button>
          </div>
        </div>
        <div className="mt-3 space-y-2 text-[13px] leading-relaxed text-head">
          <p>
            {company} demonstrates established operational security controls, including a cyber security policy, business continuity planning and technical controls such as encryption, role-based access control and access logging. Its overall privacy compliance framework, however, shows systemic gaps in governance, data lifecycle management and accountability.
          </p>
          <p>
            The largest exposures are the absence of an operational privacy governance structure, no organisation-wide privacy training, an incomplete Records of Processing, and no formal mechanism to carry out data subject rights such as erasure. Consent relies largely on unrecorded or blanket consents, and notices are fragmented across collection points.
          </p>
        </div>
        <p className="mt-3 text-[11px] text-muted">
          This is a top down, surface level read based on the discussions and documents provided. It is not an in depth assessment, which needs the process wise approach. Last run {ranAt.toLocaleString()}.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="rounded-sm border border-hair bg-card px-4 py-2">
          <div className="text-[10px] font-semibold tracking-wider text-muted uppercase">Gaps Identified</div>
          <div className="text-xl font-semibold text-head">{ORG_FINDINGS.length}</div>
        </div>
        <FilterSelect data-action="risk.orgAssessment.filterStatus" label="Status" options={['Partially Compliant', 'Non-Compliant']} value={status} onChange={setStatus} />
      </div>
      {shown.map((f) => (
        <div key={f.title} className="rounded-sm border border-hair bg-card p-4">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {f.controls.map((c) => (
              <span key={c} className="rounded-sm bg-soft px-1.5 py-0.5 font-mono text-head">
                Control {c}
              </span>
            ))}
            <span className="text-muted">{f.category}</span>
            <Pill tone={f.status === 'Non-Compliant' ? 'red' : 'amber'} className="ml-auto">
              {f.status.toUpperCase()}
            </Pill>
          </div>
          <h4 className="mt-2 text-[13px] font-semibold text-head">{f.title}</h4>
          <p className="mt-1 text-xs text-head">
            <span className="font-medium">What inputs show:</span> {f.inputs}
          </p>
          <div className="mt-2 text-[10px] font-semibold tracking-wider text-muted uppercase">Source evidence</div>
          {f.sources.map((s) => (
            <p key={s} className="mt-1 text-[11.5px] text-muted">
              [questionnaire] {s}
            </p>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Risk Landscape › Org-Wide Gap Assessment: the phased organisation questionnaire and its AI gap readout. */
export function OrgAssessmentPage() {
  usePage('Org-Wide Gap Assessment', 'Organization-wide privacy readiness');
  const { companyId } = useParams();
  const company = useCompany(companyId)?.name ?? 'The company';
  const [answers, setAnswersState] = useState<Record<string, Answer>>(() => (saved ??= seed()));
  const [view, setView] = useState<number | 'ai'>(1);
  const [track, setTrack] = useState(SECTOR_TRACK.name);
  const [ranAt, setRanAt] = useState(() => new Date());
  const setAnswer = (k: string, a: Answer) => {
    const next = { ...answers, [k]: a };
    saved = next;
    setAnswersState(next);
  };
  const count = (p: (typeof ORG_PHASES)[number]) => p.questions.filter((_, i) => isAnswered(answers[key(p.id, i)])).length;
  const total = ORG_PHASES.reduce((n, p) => n + p.questions.length, 0);
  const done = ORG_PHASES.reduce((n, p) => n + count(p), 0);
  const phase = ORG_PHASES.find((p) => p.id === view);

  return (
    <PageBody>
      <h2 className="text-lg font-semibold text-head">Organization-Wide Gap Assessment</h2>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {ORG_PHASES.map((p) => (
          <button
            key={p.id}
            data-action="risk.orgAssessment.selectPhase"
            onClick={() => setView(p.id)}
            className={clsx('rounded-sm border px-3 py-1.5 text-xs', view === p.id ? 'border-primary bg-primary-soft font-medium text-primary' : 'border-hair bg-card text-head hover:bg-soft')}
          >
            {p.label} ({p.id === 4 ? `${SECTOR_TRACK.short}: ` : ''}
            {count(p)}/{p.questions.length})
          </button>
        ))}
        <button
          data-action="risk.orgAssessment.viewAiResults"
          onClick={() => setView('ai')}
          className={clsx('inline-flex items-center gap-1 rounded-sm border px-3 py-1.5 text-xs', view === 'ai' ? 'border-primary bg-primary-soft font-medium text-primary' : 'border-hair bg-card text-head hover:bg-soft')}
        >
          <Sparkles size={12} /> AI Results
        </button>
        <Button
          variant="indigo"
          data-action="risk.orgAssessment.rerunAnalysis"
          className="ml-auto"
          onClick={() => {
            setRanAt(new Date());
            setView('ai');
            toast.success('Gap analysis re-run', `${done} of ${total} answers analysed.`);
          }}
        >
          Re-Run Gap Analysis
        </Button>
      </div>

      <div className="mt-4 rounded-sm border border-hair bg-card p-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-head">Overall Assessment Completion Progress</span>
          <span className="text-muted">
            {done} of {total} Answered ({Math.round((done / total) * 100)}%)
          </span>
        </div>
        <Bar value={(done / total) * 100} className="mt-2" />
        <p className="mt-2 text-[11px] text-muted">Answers are automatically saved as you type</p>
      </div>

      {view === 'ai' ? (
        <div className="mt-4">
          <AiResults company={company} track={track} ranAt={ranAt} onReview={() => setView(1)} />
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {view === 4 && (
            <div className="flex flex-wrap items-center gap-3 rounded-sm border border-hair bg-soft/50 p-4">
              <div>
                <div className="text-[11px] text-muted">Active Sector Track:</div>
                <div className="text-[13px] font-semibold text-head">{track}</div>
                <div className="text-xs text-muted">{SECTOR_TRACK.summary}</div>
              </div>
              <span className="ml-auto" />
              <Menu
                label="Switch Industry Track"
                align="right"
                actionId="risk.orgAssessment.switchTrack"
                items={SECTOR_TRACKS.map((t) => ({
                  label: t,
                  actionId: 'risk.orgAssessment.switchTrack',
                  onClick: () => {
                    setTrack(t);
                    toast.success('Industry track switched', t === SECTOR_TRACK.name ? t : `${t} (prototype: shows the E-Commerce questions)`);
                  },
                }))}
              />
            </div>
          )}
          {phase!.questions.map((q, i) => (
            <QuestionCard key={key(phase!.id, i)} n={i + 1} q={q} a={answers[key(phase!.id, i)]!} onChange={(a) => setAnswer(key(phase!.id, i), a)} />
          ))}
        </div>
      )}
    </PageBody>
  );
}

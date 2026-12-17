import { useState } from 'react';
import { Copy, History, Pencil } from 'lucide-react';
import { Button, Card, Drawer, FormModal, Modal, PageBody, Pill, Tabs, Textarea } from '../../components/ui';
import { usePage } from '../../store/ui';
import { useCurrentUser } from '../../store/app';
import { usePersisted } from '../../lib/persisted';
import { toast } from '../../toast/toast';
import { DEFAULT_WORDING, PROMPT_FLOWS, type PromptDef } from '../../mock/prompts';

interface PromptVersion { id: string; label: string; at: string; by: string; values: Record<string, string> }
interface PromptState { versions: PromptVersion[]; live: string }

const seed = (): Record<string, PromptState> =>
  Object.fromEntries(
    Object.entries(DEFAULT_WORDING).map(([id, values]) => [id, { live: `${id}-0`, versions: [{ id: `${id}-0`, label: 'Shipped default', at: '2026-10-06T21:33:17Z', by: 'Shipped default', values }] }]),
  );

const stamp = (iso: string) => new Date(iso).toLocaleString('en-GB');
const copy = (text: string) => void navigator.clipboard.writeText(text).then(() => toast.success('Copied'));

function PromptCard({ flow, def, state, onChange }: { flow: string; def: PromptDef; state: PromptState; onChange: (s: PromptState) => void }) {
  const user = useCurrentUser();
  const live = state.versions.find((v) => v.id === state.live)!;
  const [draft, setDraft] = useState(live.values);
  const [saving, setSaving] = useState(false);
  const [history, setHistory] = useState(false);
  const [confirm, setConfirm] = useState<PromptVersion | null>(null);
  const [renaming, setRenaming] = useState<PromptVersion | null>(null);
  const dirty = def.fields.some((f) => draft[f.key] !== live.values[f.key]);
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[15px] font-semibold text-head">{def.title}</div>
          <div className="text-xs text-muted">{def.sub}</div>
          <div className="mt-1 text-[11px] text-muted">
            Saved · {live.by} · {stamp(live.at)}
          </div>
        </div>
      </div>
      {def.fields.map((f) => (
        <div key={f.key} className="mt-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13px] font-semibold text-head">{f.label}</div>
              <div className="text-[11px] text-muted">{f.note}</div>
            </div>
            <Button size="sm" variant="ghost" data-action="admin.prompts.copy" onClick={() => copy(draft[f.key] ?? '')}>
              <Copy size={12} /> Copy
            </Button>
          </div>
          <Textarea value={draft[f.key] ?? ''} onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })} className="mt-2 min-h-[140px] font-mono text-[11.5px]" />
          <div className="mt-2 rounded-sm border border-hair bg-soft p-3">
            <div className="mb-1 text-[10px] font-semibold tracking-wider text-muted uppercase">Fields used</div>
            <dl className="grid gap-x-4 gap-y-1 text-[11px] sm:grid-cols-[auto_1fr]">
              {f.uses.map(([k, d]) => (
                <div key={k} className="contents">
                  <dt className={(draft[f.key] ?? '').includes(k) ? 'font-mono text-primary' : 'font-mono text-danger'} title={(draft[f.key] ?? '').includes(k) ? undefined : 'Not in the wording: this value will not be sent'}>
                    {k}
                  </dt>
                  <dd className="text-muted">{d}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      ))}
      <div className="mt-4 flex gap-2">
        <Button data-action="admin.prompts.prompt.save" disabled={!dirty} onClick={() => setSaving(true)}>
          Save
        </Button>
        <Button variant="outline" data-action="admin.prompts.history" onClick={() => setHistory(true)}>
          <History size={13} /> History
        </Button>
        {dirty && (
          <Button variant="ghost" data-action="admin.prompts.discard" onClick={() => setDraft(live.values)}>
            Discard changes
          </Button>
        )}
      </div>

      <FormModal
        open={saving}
        title={`Save ${def.title} wording`}
        description="Saved wording goes live: the next queued job uses it. Earlier wording stays in History."
        submitLabel="Save and make live"
        actionId="admin.prompts.prompt.save"
        fields={[{ key: 'label', label: 'What changed', required: true, placeholder: 'e.g. Added Graph field to the context' }]}
        onClose={() => setSaving(false)}
        onSubmit={(v) => {
          const ver: PromptVersion = { id: `${def.id}-${Date.now()}`, label: v.label!.trim(), at: new Date().toISOString(), by: user?.email ?? 'you', values: draft };
          onChange({ versions: [...state.versions, ver], live: ver.id });
          setSaving(false);
          toast.success('Wording saved', `${def.title} — live for the next ${flow} run.`);
        }}
      />
      <Drawer open={history} title={`${PROMPT_FLOWS.find((x) => x.id === flow)!.label} — ${def.title} history`} onClose={() => setHistory(false)}>
        <p className="mb-3 text-xs text-muted">Previous wording for this prompt only. Use a version to make it live. The next run of this flow uses that wording.</p>
        <div className="space-y-3">
          {[...state.versions].reverse().map((v) => (
            <Card key={v.id} className="p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 font-semibold text-head">
                    {v.id === state.live && <Pill tone="green">Live</Pill>} <span className="truncate">{v.label}</span>
                    <button aria-label="Rename" data-action="admin.prompts.version.rename" className="text-muted hover:text-head" onClick={() => setRenaming(v)}>
                      <Pencil size={11} />
                    </button>
                  </div>
                  <div className="text-[11px] text-muted">
                    {v.id === state.live ? 'Currently active' : 'Saved'} {stamp(v.at)} by {v.by}
                  </div>
                </div>
                {v.id !== state.live && (
                  <Button size="sm" variant="outline" data-action="admin.prompts.version.makeLive" onClick={() => setConfirm(v)}>
                    Use this version
                  </Button>
                )}
              </div>
              {def.fields.map((f) => (
                <details key={f.key} className="mt-2">
                  <summary className="cursor-pointer text-[11px] font-medium text-head">{f.label}</summary>
                  <pre className="mt-1 max-h-48 overflow-auto rounded-sm bg-soft p-2 font-mono text-[10.5px] whitespace-pre-wrap text-head">{v.values[f.key]}</pre>
                  <Button size="sm" variant="ghost" data-action="admin.prompts.copy" onClick={() => copy(v.values[f.key] ?? '')}>
                    <Copy size={11} /> Copy
                  </Button>
                </details>
              ))}
            </Card>
          ))}
        </div>
      </Drawer>
      <Modal
        open={!!confirm}
        title="Make this version live?"
        onClose={() => setConfirm(null)}
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button
              data-action="admin.prompts.version.makeLive"
              onClick={() => {
                onChange({ ...state, live: confirm!.id });
                setDraft(confirm!.values);
                toast.success('Version is live', confirm!.label);
                setConfirm(null);
              }}
            >
              Make live
            </Button>
          </>
        }
      >
        <p className="text-xs text-head">“{confirm?.label}” replaces the current wording. Jobs queued from now on use it; jobs already queued keep their wording.</p>
      </Modal>
      <FormModal
        open={!!renaming}
        title="Rename version"
        actionId="admin.prompts.version.rename"
        initial={{ label: renaming?.label ?? '' }}
        fields={[{ key: 'label', label: 'Name', required: true }]}
        onClose={() => setRenaming(null)}
        onSubmit={(v) => {
          onChange({ ...state, versions: state.versions.map((x) => (x.id === renaming!.id ? { ...x, label: v.label!.trim() } : x)) });
          setRenaming(null);
        }}
      />
    </Card>
  );
}

export function PromptsPage() {
  usePage('Prompts', 'Wording for control mapping, gap analysis, and minutes of meeting');
  const [flow, setFlow] = useState(PROMPT_FLOWS[0]!.id);
  const [store, setStore] = usePersisted<Record<string, PromptState>>('prompts', seed());
  const f = PROMPT_FLOWS.find((x) => x.id === flow)!;
  return (
    <PageBody>
      <p className="mb-3 text-xs text-muted">Saved wording is used the next time a job is queued. Placeholders are filled for that run.</p>
      <Tabs actionId="admin.prompts.tab" value={flow} onChange={setFlow} tabs={PROMPT_FLOWS.map((x) => ({ key: x.id, label: x.label }))} />
      <Card className="mt-4 p-5 text-xs">
        <div className="text-[13px] font-semibold text-head">Call structure</div>
        <p className="mt-1 text-muted">These are the instructions and business information sent to the AI. The linked fields below are editable.</p>
        {f.intro.map((t) => (
          <p key={t} className="mt-2 text-head">
            {t}
          </p>
        ))}
        <div className="mt-4 text-[13px] font-semibold text-head">{f.requests.length > 1 ? 'Requests sent to the models' : 'Example request'}</div>
        {f.requests.map((r) => (
          <div key={r.title} className="mt-2">
            <div className="text-[11px] font-semibold text-muted">{r.title}</div>
            <pre className="mt-1 overflow-x-auto rounded-sm bg-soft p-3 font-mono text-[10.5px] text-head">{r.body}</pre>
          </div>
        ))}
        <p className="mt-2 text-muted">{f.outro}</p>
      </Card>
      <div className="mt-4 space-y-4">
        {f.prompts.map((p) => (
          <PromptCard key={p.id} flow={f.id} def={p} state={store[p.id] ?? seed()[p.id]!} onChange={(s) => setStore((cur) => ({ ...cur, [p.id]: s }))} />
        ))}
      </div>
    </PageBody>
  );
}

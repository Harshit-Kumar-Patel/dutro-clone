import { useEffect, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Plus, X } from 'lucide-react';
import { Button, Input, Segmented, Select, Textarea } from '../components/ui';
import { ROLES, ROLE_LABELS, type Role } from '../auth/permissions';
import { toast } from '../toast/toast';
import { formatRuleText, ruleFor, usePolicy, validateRule, type Rule, type RuleTexts } from './policy';

interface RuleEditorProps {
  actionId: string;
  /** External signal (e.g. "Add an approval" button) to flip approval on in the draft. */
  turnOnSignal?: number;
  saveSignal?: number;
  discardSignal?: number;
  onDirtyChange?: (dirty: boolean) => void;
  onSaved?: () => void;
  extraFooter?: ReactNode;
}

export function RuleEditor({
  actionId,
  turnOnSignal = 0,
  saveSignal = 0,
  discardSignal = 0,
  onDirtyChange,
  onSaved,
  extraFooter,
}: RuleEditorProps) {
  const saved = usePolicy((s) => s.saved[actionId]);
  const setRule = usePolicy((s) => s.setRule);

  const [draft, setDraft] = useState<Rule>(() => ruleFor(actionId));
  const [addRole, setAddRole] = useState<string>('');
  const [autoAddedHint, setAutoAddedHint] = useState<string>('');
  const [textsOpen, setTextsOpen] = useState(false);

  useEffect(() => {
    setDraft(ruleFor(actionId));
    setAddRole('');
    setAutoAddedHint('');
  }, [actionId, saved]);

  useEffect(() => {
    if (turnOnSignal > 0) {
      setDraft((d) => ({
        ...d,
        approval: true,
        chain: d.chain.length ? d.chain : ['dpo'],
      }));
    }
  }, [turnOnSignal]);

  const errors = validateRule(draft);
  const isDirty = JSON.stringify(draft) !== JSON.stringify(ruleFor(actionId));

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    if (saveSignal > 0 && errors.length === 0 && isDirty) {
      setRule(actionId, draft);
      toast.success('Approval rule updated');
      onSaved?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saveSignal]);

  useEffect(() => {
    if (discardSignal > 0) {
      setDraft(ruleFor(actionId));
      setAddRole('');
      setAutoAddedHint('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [discardSignal]);

  const toggleWhoCanUse = (r: Role) => {
    const has = draft.whoCanUse.includes(r);
    const nextWho = has ? draft.whoCanUse.filter((x) => x !== r) : ROLES.filter((x) => x === r || draft.whoCanUse.includes(x));
    const nextSub = draft.submitters.filter((x) => nextWho.includes(x));
    setDraft({ ...draft, whoCanUse: nextWho, submitters: nextSub });
    setAutoAddedHint('');
  };

  const toggleSubmitter = (r: Role) => {
    const has = draft.submitters.includes(r);
    const nextSub = has ? draft.submitters.filter((x) => x !== r) : [...draft.submitters, r];
    setDraft({ ...draft, submitters: nextSub });
  };

  const availableForChain = ROLES.filter((r) => !draft.chain.includes(r));

  const addChainLevel = (r: Role) => {
    if (!r || draft.chain.includes(r)) return;
    const nextChain = [...draft.chain, r];
    let nextWho = draft.whoCanUse;
    if (!nextWho.includes(r)) {
      nextWho = ROLES.filter((x) => x === r || nextWho.includes(x));
      setAutoAddedHint(`${ROLE_LABELS[r]} was added to "Who can use it" automatically.`);
    } else {
      setAutoAddedHint('');
    }
    setDraft({
      ...draft,
      chain: nextChain,
      whoCanUse: nextWho,
      submitters: draft.submitters.filter((x) => x !== r),
    });
    setAddRole('');
  };

  const moveLevel = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= draft.chain.length) return;
    const next = [...draft.chain];
    [next[idx], next[target]] = [next[target]!, next[idx]!];
    setDraft({ ...draft, chain: next });
  };

  const removeLevel = (idx: number) => {
    setDraft({ ...draft, chain: draft.chain.filter((_, i) => i !== idx) });
  };

  const setText = <K extends keyof RuleTexts>(key: K, val: RuleTexts[K]) => {
    setDraft({ ...draft, texts: { ...draft.texts, [key]: val } });
  };

  const previewCtx = {
    actionId,
    chain: draft.chain.length ? draft.chain : (['dpo'] as Role[]),
    level: 1,
    submitterName: 'Chris Bauer',
  };
  const texts = draft.texts ?? {};
  const confirmOn = !!texts.confirm?.enabled;

  return (
    <div className="space-y-4 text-xs">
      <label className="flex cursor-pointer items-center justify-between rounded-sm border border-hair bg-soft/40 px-3 py-2.5">
        <div>
          <div className="font-semibold text-head">Approval required</div>
          <div className="text-[11px] text-muted">
            {draft.approval ? 'Selected roles submit requests for review.' : 'Runs straight away for everyone allowed.'}
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={draft.approval}
          onClick={() => setDraft({ ...draft, approval: !draft.approval })}
          className={clsx(
            'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors',
            draft.approval ? 'bg-primary' : 'bg-line',
          )}
        >
          <span
            className={clsx(
              'inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform',
              draft.approval ? 'translate-x-4.5' : 'translate-x-1',
            )}
          />
        </button>
      </label>

      <div>
        <div className="mb-1.5 text-[11px] font-semibold text-head">Who can use it</div>
        <div className="flex flex-wrap gap-1.5">
          {ROLES.map((r) => {
            const on = draft.whoCanUse.includes(r);
            return (
              <button
                key={r}
                type="button"
                onClick={() => toggleWhoCanUse(r)}
                className={clsx(
                  'rounded-sm border px-2 py-1 text-[11px] font-medium transition-colors',
                  on ? 'border-primary bg-primary-soft text-primary' : 'border-line text-muted hover:bg-soft hover:text-head',
                )}
              >
                {ROLE_LABELS[r]}
              </button>
            );
          })}
        </div>
      </div>

      {draft.approval && (
        <>
          <div>
            <div className="mb-1.5 text-[11px] font-semibold text-head">Submit for review</div>
            {draft.whoCanUse.length ? (
              <div className="flex flex-wrap gap-1.5">
                {draft.whoCanUse.map((r) => {
                  const on = draft.submitters.includes(r);
                  const inChain = draft.chain.includes(r);
                  return (
                    <button
                      key={r}
                      type="button"
                      disabled={inChain && !on}
                      title={inChain ? 'In the approval chain' : undefined}
                      onClick={() => toggleSubmitter(r)}
                      className={clsx(
                        'rounded-sm border px-2 py-1 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45',
                        on ? 'border-warn bg-amber-50 text-warn dark:bg-amber-950/60' : 'border-line text-muted hover:bg-soft hover:text-head',
                      )}
                    >
                      {ROLE_LABELS[r]}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-[11px] text-muted">Select at least one role in "Who can use it" first.</p>
            )}
          </div>

          <div>
            <div className="mb-1.5 text-[11px] font-semibold text-head">Approval chain</div>
            <div className="space-y-1.5">
              {draft.chain.map((r, i) => (
                <div key={`${r}-${i}`} className="flex items-center gap-2 rounded-sm border border-hair bg-card px-2.5 py-1.5">
                  <span className="w-14 shrink-0 text-[10.5px] font-semibold text-muted uppercase">Level {i + 1}</span>
                  <span className="flex-1 font-medium text-head">{ROLE_LABELS[r]}</span>
                  <button
                    type="button"
                    aria-label={`Move ${ROLE_LABELS[r]} up`}
                    disabled={i === 0}
                    onClick={() => moveLevel(i, -1)}
                    className="rounded-sm p-1 text-muted hover:bg-soft hover:text-head disabled:opacity-30"
                  >
                    <ArrowUp size={12} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${ROLE_LABELS[r]} down`}
                    disabled={i === draft.chain.length - 1}
                    onClick={() => moveLevel(i, 1)}
                    className="rounded-sm p-1 text-muted hover:bg-soft hover:text-head disabled:opacity-30"
                  >
                    <ArrowDown size={12} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${ROLE_LABELS[r]}`}
                    onClick={() => removeLevel(i)}
                    className="rounded-sm p-1 text-muted hover:bg-soft hover:text-danger"
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
              {availableForChain.length > 0 && (
                <div className="flex items-center gap-2 pt-1">
                  <Select value={addRole} onChange={(e) => setAddRole(e.target.value)} className="flex-1">
                    <option value="">Add level…</option>
                    {availableForChain.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </option>
                    ))}
                  </Select>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!addRole}
                    onClick={() => addRole && addChainLevel(addRole as Role)}
                  >
                    <Plus size={12} /> Add level
                  </Button>
                </div>
              )}
              {autoAddedHint && <p className="text-[11px] text-primary">{autoAddedHint}</p>}
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-[11px] font-semibold text-head">Approval style</div>
            <Segmented
              value={draft.style}
              onChange={(v) => setDraft({ ...draft, style: v })}
              options={[
                { key: 'any-level-can-finish', label: 'Any level can finish' },
                { key: 'every-level-must-approve', label: 'Every level must approve' },
              ]}
            />
          </div>
        </>
      )}

      <div>
        <div className="mb-1.5 text-[11px] font-semibold text-head">Note</div>
        <Textarea
          rows={2}
          value={draft.note ?? ''}
          onChange={(e) => setDraft({ ...draft, note: e.target.value })}
          placeholder="Optional note explaining this rule…"
        />
      </div>

      {/* What users see */}
      <div className="rounded-sm border border-hair bg-soft/30">
        <button
          type="button"
          onClick={() => setTextsOpen(!textsOpen)}
          className="flex w-full items-center justify-between px-3 py-2 text-left text-[11px] font-semibold text-head"
        >
          <span>What users see</span>
          {textsOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        </button>
        {textsOpen && (
          <div className="space-y-3 border-t border-hair p-3">
            <div className="rounded-sm bg-card px-2.5 py-2 text-[10.5px] text-muted">
              Placeholders: <code className="text-head">{'{approver}'}</code>, <code className="text-head">{'{approverRole}'}</code>,{' '}
              <code className="text-head">{'{next}'}</code>, <code className="text-head">{'{submitter}'}</code>, <code className="text-head">{'{action}'}</code>
            </div>

            <div className="grid gap-2">
              <label className="block">
                <span className="text-[11px] text-muted">Button label for submitters</span>
                <Input value={texts.submitLabel ?? ''} onChange={(e) => setText('submitLabel', e.target.value)} placeholder="Submit for review" className="mt-1" />
              </label>
              <label className="block">
                <span className="text-[11px] text-muted">Button label for direct users</span>
                <Input value={texts.directLabel ?? ''} onChange={(e) => setText('directLabel', e.target.value)} placeholder="(button's own label)" className="mt-1" />
              </label>
              <label className="block">
                <span className="text-[11px] text-muted">Toast after submitting</span>
                <Input value={texts.submittedMessage ?? ''} onChange={(e) => setText('submittedMessage', e.target.value)} placeholder="Sent to {approver} for approval. Nothing changes until it is approved." className="mt-1" />
              </label>
              <label className="block">
                <span className="text-[11px] text-muted">Pending badge on record</span>
                <Input value={texts.pendingBadge ?? ''} onChange={(e) => setText('pendingBadge', e.target.value)} placeholder="Pending approval · {approverRole}" className="mt-1" />
              </label>
              <div className="grid grid-cols-3 gap-2">
                <label className="block">
                  <span className="text-[11px] text-muted">Approve button</span>
                  <Input value={texts.approveLabel ?? ''} onChange={(e) => setText('approveLabel', e.target.value)} placeholder="Approve this" className="mt-1" />
                </label>
                <label className="block">
                  <span className="text-[11px] text-muted">Escalate button</span>
                  <Input value={texts.escalateLabel ?? ''} onChange={(e) => setText('escalateLabel', e.target.value)} placeholder="Escalate to {next}" className="mt-1" />
                </label>
                <label className="block">
                  <span className="text-[11px] text-muted">Reject button</span>
                  <Input value={texts.rejectLabel ?? ''} onChange={(e) => setText('rejectLabel', e.target.value)} placeholder="Reject" className="mt-1" />
                </label>
              </div>
            </div>

            <label className="flex items-center justify-between border-t border-hair pt-2.5 text-[11px] font-medium text-head">
              Ask for confirmation before submitting
              <input
                type="checkbox"
                checked={confirmOn}
                onChange={(e) => setText('confirm', { ...texts.confirm, enabled: e.target.checked })}
              />
            </label>
            {confirmOn && (
              <div className="space-y-2 rounded-sm border border-hair bg-card p-2.5">
                <label className="block">
                  <span className="text-[11px] text-muted">Confirmation title</span>
                  <Input
                    value={texts.confirm?.title ?? ''}
                    onChange={(e) => setText('confirm', { ...texts.confirm, enabled: true, title: e.target.value })}
                    placeholder="Confirm submission"
                    className="mt-1"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-muted">Confirmation message</span>
                  <Textarea
                    rows={2}
                    value={texts.confirm?.body ?? ''}
                    onChange={(e) => setText('confirm', { ...texts.confirm, enabled: true, body: e.target.value })}
                    placeholder="This will be sent for review before taking effect."
                    className="mt-1"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-muted">Confirm button label</span>
                  <Input
                    value={texts.confirm?.confirmLabel ?? ''}
                    onChange={(e) => setText('confirm', { ...texts.confirm, enabled: true, confirmLabel: e.target.value })}
                    placeholder="Submit"
                    className="mt-1"
                  />
                </label>
              </div>
            )}

            <div className="space-y-1.5 rounded-sm border border-hair bg-card p-2.5 text-[11px]">
              <div className="text-[10px] font-semibold tracking-wider text-muted uppercase">Live preview</div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-muted">Submitter:</span>
                <span className="rounded-sm bg-primary px-2 py-0.5 text-white">{formatRuleText(texts.submitLabel, '{action} (review)', previewCtx)}</span>
                <span className="text-muted">Direct:</span>
                <span className="rounded-sm border border-line px-2 py-0.5 text-head">{formatRuleText(texts.directLabel, '{action}', previewCtx)}</span>
              </div>
              <div>
                <span className="text-muted">Toast:</span> {formatRuleText(texts.submittedMessage, 'Sent to {approver} for approval. Nothing changes until it is approved.', previewCtx)}
              </div>
              <div>
                <span className="text-muted">Badge:</span>{' '}
                <span className="rounded-sm bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-950 dark:text-amber-400">
                  {formatRuleText(texts.pendingBadge, 'Pending approval · {approverRole}', previewCtx)}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-muted">Reviewer:</span>
                <span className="rounded-sm bg-primary px-1.5 py-0.5 text-[10px] text-white">{formatRuleText(texts.approveLabel, 'Approve this', previewCtx)}</span>
                {previewCtx.chain.length > 1 && (
                  <span className="rounded-sm border border-line px-1.5 py-0.5 text-[10px] text-head">{formatRuleText(texts.escalateLabel, 'Escalate to {next}', previewCtx)}</span>
                )}
                <span className="rounded-sm border border-line px-1.5 py-0.5 text-[10px] text-danger">{formatRuleText(texts.rejectLabel, 'Reject', previewCtx)}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {errors.length > 0 && (
        <div className="space-y-1 rounded-sm border border-danger/40 bg-red-50 px-3 py-2 text-[11px] text-danger dark:bg-red-950/30">
          {errors.map((err) => (
            <div key={err}>• {err}</div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-hair pt-3">
        <Button
          disabled={errors.length > 0 || !isDirty}
          onClick={() => {
            setRule(actionId, draft);
            toast.success('Approval rule updated');
            onSaved?.();
          }}
        >
          Save
        </Button>
        {extraFooter}
      </div>
    </div>
  );
}

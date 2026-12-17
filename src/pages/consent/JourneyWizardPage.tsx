import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Check, Monitor, Pencil, Plus, Smartphone, X } from 'lucide-react';
import {
  Button,
  Card,
  Drawer,
  Field,
  Input,
  Modal,
  PageBody,
  Pill,
  Segmented,
  Select,
  Table,
  Textarea,
} from '../../components/ui';
import { usePage } from '../../store/ui';
import {
  latestVersion,
  liveVersion,
  maskKey,
  useConsent,
  type Notice,
  type NoticeSnapshot,
} from '../../store/consent';
import { toast } from '../../toast/toast';
import { CopyButton, runConsentMutation } from './shared';
import { CreatePurposeDrawer } from './PurposeLibraryPage';
import { AmendCollectionPointDrawer, CreateCollectionPointDrawer } from './CollectionPointsPage';

const STEPS = [
  'Name',
  'Collection points',
  'Purposes',
  'Banners',
  'Notice',
  'Integration',
  'Review',
  'Finalise',
];

export function JourneyWizardPage() {
  const { companyId = '', journeyId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const base = `/c/${companyId}/consent`;

  const journeys = useConsent((s) => s.journeys);
  const platforms = useConsent((s) => s.platforms);
  const collectionPoints = useConsent((s) => s.collectionPoints);
  const purposes = useConsent((s) => s.purposes);
  const notices = useConsent((s) => s.notices);
  const updateJourney = useConsent((s) => s.updateJourney);
  const setCollectionPointPurposes = useConsent((s) => s.setCollectionPointPurposes);

  const journey = journeys.find((j) => j.id === journeyId);
  usePage(journey ? `Set up ${journey.name}` : 'Journey Setup', 'Consent journey wizard');

  const initialStep = Math.min(8, Math.max(1, Number(params.get('step')) || journey?.setupStep || 1));
  const [step, setStep] = useState(initialStep);
  const [selectedPlatformId, setSelectedPlatformId] = useState(platforms[0]?.id ?? '');
  const [createCpOpen, setCreateCpOpen] = useState(false);
  const [amendingCpId, setAmendingCpId] = useState<string | null>(null);
  const [editingPurposesCpId, setEditingPurposesCpId] = useState<string | null>(null);
  const [createPurposeOpen, setCreatePurposeOpen] = useState(false);
  const [bannerNoticeId, setBannerNoticeId] = useState<string | null>(null);
  const [noticeSource, setNoticeSource] = useState<'select' | 'write'>('select');
  const [previewNoticeOpen, setPreviewNoticeOpen] = useState(false);
  const [reviewChecked, setReviewChecked] = useState(journey?.reviewDone ?? false);

  if (!journey) return <PageBody>Journey not found.</PageBody>;

  const jCps = collectionPoints.filter((c) => c.journeyId === journey.id);
  const publishedPurposes = purposes.filter((p) => Boolean(liveVersion(p.versions)));
  const activeNoticeId = jCps[0]?.noticeId ?? notices[0]?.id ?? '';
  const activeNotice = notices.find((n) => n.id === activeNoticeId) ?? notices[0];
  const amendingCp = amendingCpId ? collectionPoints.find((c) => c.id === amendingCpId) ?? null : null;

  const goStep = (n: number) => {
    const clamped = Math.min(8, Math.max(1, n));
    setStep(clamped);
    setParams({ step: String(clamped) }, { replace: true });
    updateJourney(journey.id, { setupStep: Math.max(journey.setupStep, clamped) });
  };

  const stepDone = (n: number): boolean => {
    if (n === 1) return true;
    if (n === 2) return jCps.length > 0;
    if (n === 3) return jCps.some((c) => c.purposeIds.length > 0);
    if (n === 4) return jCps.some((c) => Boolean(c.noticeId));
    if (n === 5) return Boolean(activeNotice && journey.privacyPolicyUrl.trim());
    if (n === 6) return jCps.length > 0;
    if (n === 7) return journey.reviewDone;
    if (n === 8) return journey.status === 'Active';
    return false;
  };

  const allDepsPublished =
    jCps.length > 0 &&
    jCps.every((c) => Boolean(liveVersion(c.versions))) &&
    jCps.every((c) => {
      const n = notices.find((x) => x.id === c.noticeId);
      return n ? Boolean(liveVersion(n.versions)) : false;
    });

  return (
    <PageBody wide>
      {/* Top bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-head">Set up {journey.name}</h2>
          <p className="text-xs text-muted">
            Changes are saved as drafts. Nothing goes live until it is approved and published in Releases.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => nav(`${base}/journeys/${journey.id}`)}
          >
            Close
          </Button>
          <Button
            data-action="consent.journeys.wizard.saveExit"
            onClick={() =>
              runConsentMutation(
                {
                  actionId: 'consent.journeys.wizard.saveExit',
                  target: `consent-journey:${journey.id}`,
                  title: `Save setup for "${journey.name}"`,
                  fn: 'updateJourney',
                  args: [journey.id, { setupStep: Math.max(journey.setupStep, step) }],
                  verb: 'save journey setup',
                },
                () => {
                  toast.success('Setup saved', journey.name);
                  nav(`${base}/journeys/${journey.id}`);
                },
              )
            }
          >
            Save and exit
          </Button>
        </div>
      </div>

      {/* 8 clickable step tabs */}
      <div className="mb-5 flex gap-1 overflow-x-auto border-b border-hair pb-2">
        {STEPS.map((lbl, idx) => {
          const num = idx + 1;
          const active = step === num;
          const done = stepDone(num);
          return (
            <button
              key={lbl}
              type="button"
              data-action="consent.journeys.wizard.step"
              onClick={() => goStep(num)}
              className={`flex shrink-0 items-center gap-1.5 rounded-sm px-2.5 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? 'bg-primary text-white'
                  : done
                    ? 'bg-primary-soft text-primary'
                    : 'text-muted hover:bg-soft hover:text-head'
              }`}
            >
              <span className="grid h-4 w-4 place-items-center rounded-full border border-current text-[10px]">
                {done ? <Check size={10} /> : num}
              </span>
              {lbl}
            </button>
          );
        })}
      </div>

      {/* Step 1: Name */}
      {step === 1 && (
        <Card className="max-w-xl space-y-4 p-5 text-xs">
          <h3 className="text-[13px] font-semibold text-head">Journey name and who it covers</h3>
          <Field label="Name">
            <Input value={journey.name} readOnly className="bg-soft text-muted" />
          </Field>
          <Field label="People covered">
            <Input value={journey.audience} readOnly className="bg-soft text-muted" />
          </Field>
          <Field label="Journey key">
            <div className="flex items-center gap-2 rounded-sm border border-hair bg-soft px-3 py-2 font-mono text-head">
              <span>{maskKey(journey.publicKey)}</span>
              <CopyButton text={journey.publicKey} actionId="consent.journeys.copyKey" label="Copy journey key" />
            </div>
          </Field>
        </Card>
      )}

      {/* Step 2: Collection points */}
      {step === 2 && (
        <div className="space-y-4 text-xs">
          <div>
            <h3 className="text-[13px] font-semibold text-head">Choose a platform, then its collection points</h3>
            <p className="text-muted">
              A collection point belongs to this journey only. Retire one from its history to remove it.
            </p>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {platforms.map((p) => (
              <button
                key={p.id}
                type="button"
                data-action="consent.journeys.wizard.selectPlatform"
                onClick={() => setSelectedPlatformId(p.id)}
                className={`rounded-sm border p-3.5 text-left transition-colors ${
                  selectedPlatformId === p.id ? 'border-primary bg-primary-soft/40' : 'border-hair bg-card hover:bg-soft'
                }`}
              >
                <div className="font-semibold text-head">{p.name}</div>
                <div className="mt-0.5 text-[11px] text-muted">
                  {p.type} · {p.url}
                </div>
              </button>
            ))}
            <button
              type="button"
              data-action="consent.collectionPoints.item.create"
              onClick={() => setCreateCpOpen(true)}
              className="flex flex-col items-center justify-center gap-1 rounded-sm border border-dashed border-line bg-card p-3.5 text-primary hover:bg-soft"
            >
              <Plus size={16} />
              <span className="font-medium">New collection point</span>
            </button>
          </div>

          <Card className="p-4">
            <div className="mb-2 font-semibold text-head">Selected ({jCps.length})</div>
            {jCps.length === 0 ? (
              <p className="text-muted">No collection points in this journey yet.</p>
            ) : (
              <div className="divide-y divide-hair">
                {jCps.map((cp) => (
                  <div key={cp.id} className="flex items-center justify-between py-2">
                    <div>
                      <div className="font-medium text-head">{cp.name}</div>
                      <div className="font-mono text-[11px] text-muted">
                        {cp.key} · {cp.channel}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      data-action="consent.collectionPoints.item.amend"
                      onClick={() => setAmendingCpId(cp.id)}
                    >
                      <Pencil size={12} />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Step 3: Purposes */}
      {step === 3 && (
        <div className="space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-[13px] font-semibold text-head">Group purposes for each collection point</h3>
              <p className="text-muted">Assign published purposes to each collection point in this journey.</p>
            </div>
            <Button
              size="sm"
              variant="outline"
              data-action="consent.purposes.purpose.create"
              onClick={() => setCreatePurposeOpen(true)}
            >
              <Plus size={12} /> New purpose
            </Button>
          </div>
          {jCps.map((cp) => {
            const editing = editingPurposesCpId === cp.id;
            return (
              <Card key={cp.id} className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-head">{cp.name}</span>
                    <Pill tone="blue">{cp.channel}</Pill>
                    <span className="text-muted">{cp.purposeIds.length} selected</span>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    data-action="consent.journeys.wizard.editPurposes"
                    onClick={() => setEditingPurposesCpId(editing ? null : cp.id)}
                  >
                    {editing ? 'Done' : 'Edit purposes'}
                  </Button>
                </div>
                {editing && (
                  <div className="mt-3 space-y-1.5 border-t border-hair pt-3">
                    {publishedPurposes.map((p) => {
                      const checked = cp.purposeIds.includes(p.id);
                      return (
                        <label key={p.id} className="flex cursor-pointer items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setCollectionPointPurposes(
                                cp.id,
                                checked ? cp.purposeIds.filter((x) => x !== p.id) : [...cp.purposeIds, p.id],
                              )
                            }
                            className="accent-primary"
                          />
                          <span className="text-head">{p.label}</span>
                          <span className="font-mono text-[11px] text-muted">{p.key}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </Card>
            );
          })}
          {jCps.length === 0 && <p className="text-muted">Add a collection point in step 2 first.</p>}
        </div>
      )}

      {/* Step 4: Banners */}
      {step === 4 && (
        <div className="space-y-4 text-xs">
          <div>
            <h3 className="text-[13px] font-semibold text-head">Design what each collection point shows or sends</h3>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {jCps.map((cp) => {
              const notice = notices.find((n) => n.id === cp.noticeId) ?? activeNotice;
              const snap = notice ? latestVersion(notice.versions).snapshot : null;
              return (
                <Card key={cp.id} className="space-y-3 p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-head">{cp.name}</span>
                    <Pill tone="green">Designed</Pill>
                  </div>
                  {snap && (
                    <div className="rounded-sm border border-hair bg-soft p-3">
                      <div className="text-[11px] font-semibold text-head">{snap.title}</div>
                      <div className="mt-1 line-clamp-2 text-[10.5px] text-muted">{snap.shortNotice}</div>
                    </div>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    data-action="consent.journeys.wizard.designBanner"
                    onClick={() => notice && setBannerNoticeId(notice.id)}
                  >
                    Design banner
                  </Button>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* Step 5: Notice */}
      {step === 5 && (
        <div className="space-y-4 text-xs">
          <h3 className="text-[13px] font-semibold text-head">Select or write the notice every banner links to</h3>
          <Card className="space-y-4 p-4">
            <Segmented
              actionId="consent.journeys.wizard.noticeSource"
              value={noticeSource}
              onChange={setNoticeSource}
              options={[
                { key: 'select', label: 'Select a notice' },
                { key: 'write', label: 'Write a notice here' },
              ]}
            />
            {noticeSource === 'select' && activeNotice && (
              <Field label="Notice">
                <Select
                  value={activeNotice.id}
                  onChange={() => {}}
                >
                  {notices.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.internalName}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <Field label="Policy URL">
              <Input
                value={journey.privacyPolicyUrl}
                onChange={(e) => updateJourney(journey.id, { privacyPolicyUrl: e.target.value })}
              />
            </Field>
            {activeNotice && (
              <div className="rounded-sm border border-hair bg-soft/50 p-3">
                <div className="mb-1 text-[11px] font-semibold text-head">Notice preview</div>
                <div className="font-medium text-head">{latestVersion(activeNotice.versions).snapshot.title}</div>
                <p className="mt-1 text-muted">{latestVersion(activeNotice.versions).snapshot.shortNotice}</p>
              </div>
            )}
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                data-action="consent.journeys.wizard.designBanner"
                onClick={() => activeNotice && setBannerNoticeId(activeNotice.id)}
              >
                Edit notice
              </Button>
              <Button
                size="sm"
                variant="outline"
                data-action="consent.journeys.wizard.previewNotice"
                onClick={() => setPreviewNoticeOpen(true)}
              >
                Preview
              </Button>
              <Button
                size="sm"
                data-action="consent.journeys.wizard.designBanner"
                onClick={() => activeNotice && setBannerNoticeId(activeNotice.id)}
              >
                Amend
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Step 6: Integration */}
      {step === 6 && (
        <div className="space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-[13px] font-semibold text-head">How each collection point connects</h3>
            <Link
              data-action="consent.journeys.wizard.openIntegrations"
              to={`${base}/integrations`}
              className="font-medium text-primary hover:underline"
            >
              Integrations
            </Link>
          </div>
          <Table head={['Collection point', 'Channel', 'Method', 'Key', '']}>
            {jCps.map((cp) => (
              <tr key={cp.id}>
                <td className="font-medium text-head">{cp.name}</td>
                <td>{cp.channel}</td>
                <td>{cp.method}</td>
                <td className="font-mono text-[11px] text-muted">{maskKey(cp.publicKey)}</td>
                <td className="text-right">
                  <CopyButton text={cp.publicKey} actionId="consent.journeys.copyKey" label="Copy" />
                </td>
              </tr>
            ))}
          </Table>
        </div>
      )}

      {/* Step 7: Review */}
      {step === 7 && (
        <Card className="max-w-2xl space-y-4 p-5 text-xs">
          <h3 className="text-[13px] font-semibold text-head">Check, legal review and submit</h3>
          <div className="divide-y divide-hair">
            {(
              [
                ['Collection points', jCps.length > 0],
                ['Purposes per collection point', jCps.every((c) => c.purposeIds.length > 0) && jCps.length > 0],
                ['Banners', jCps.every((c) => Boolean(c.noticeId)) && jCps.length > 0],
                ['Notice', Boolean(activeNotice)],
                ['Privacy policy link', Boolean(journey.privacyPolicyUrl.trim())],
                ['Published dependencies', allDepsPublished],
              ] as const
            ).map(([label, ok]) => (
              <div key={label} className="flex items-center justify-between py-2">
                <span className="text-head">{label}</span>
                {ok ? (
                  <span className="inline-flex items-center gap-1 font-medium text-ok">
                    <Check size={13} /> Ready
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-medium text-warn">
                    <X size={13} /> Pending
                  </span>
                )}
              </div>
            ))}
          </div>

          <label className="flex cursor-pointer items-center gap-2 pt-2 font-medium text-head">
            <input
              type="checkbox"
              checked={reviewChecked}
              onChange={(e) => {
                setReviewChecked(e.target.checked);
                updateJourney(journey.id, { reviewDone: e.target.checked });
              }}
              className="accent-primary"
            />
            Copy and legal review completed
          </label>

          <div>
            <Button
              data-action="consent.journeys.wizard.submitReview"
              disabled={!reviewChecked}
              title={!reviewChecked ? 'Tick “Copy and legal review completed” first' : undefined}
              onClick={() => {
                runConsentMutation(
                  {
                    actionId: 'consent.journeys.wizard.submitReview',
                    target: `consent-journey-submit:${journey.id}`,
                    title: `Submit drafts for review ("${journey.name}")`,
                    fn: 'submitJourneyForReview',
                    args: [journey.id],
                    verb: 'submit drafts for review',
                  },
                  () => {
                    toast.success('Submitted for review', 'Drafts moved to Releases.');
                    goStep(8);
                  },
                );
              }}
            >
              Submit drafts for review
            </Button>
          </div>
        </Card>
      )}

      {/* Step 8: Finalise */}
      {step === 8 && (
        <Card className="max-w-2xl space-y-4 p-5 text-xs">
          <h3 className="text-[13px] font-semibold text-head">Publish and activate</h3>
          <div className="divide-y divide-hair">
            {(
              [
                ['Submitted for review', journey.reviewDone],
                ['Approved and published', allDepsPublished],
                ['Journey activated', journey.status === 'Active'],
              ] as const
            ).map(([label, ok]) => (
              <div key={label} className="flex items-center justify-between py-2.5">
                <span className="text-head">{label}</span>
                {ok ? (
                  <span className="inline-flex items-center gap-1 font-medium text-ok">
                    <Check size={13} /> Complete
                  </span>
                ) : (
                  <span className="text-muted">Waiting in Releases</span>
                )}
              </div>
            ))}
          </div>
          <div className="flex items-center gap-2 pt-2">
            <Button
              variant="outline"
              data-action="consent.journeys.wizard.openReleases"
              onClick={() => nav(`${base}/releases`)}
            >
              Open releases
            </Button>
            <Button onClick={() => nav(`${base}/journeys/${journey.id}`)}>Done</Button>
          </div>
        </Card>
      )}

      {/* Wizard footer */}
      <div className="mt-6 flex items-center justify-between border-t border-hair pt-4 text-xs">
        <span className="text-muted">Saved as you go</span>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            data-action="consent.journeys.wizard.prev"
            disabled={step <= 1}
            onClick={() => goStep(step - 1)}
          >
            Previous
          </Button>
          <Button
            data-action="consent.journeys.wizard.next"
            disabled={step >= 8}
            onClick={() => goStep(step + 1)}
          >
            Next
          </Button>
        </div>
      </div>

      <CreateCollectionPointDrawer
        open={createCpOpen}
        presetPlatformId={selectedPlatformId}
        presetJourneyId={journey.id}
        onClose={() => setCreateCpOpen(false)}
      />
      {amendingCp && (
        <AmendCollectionPointDrawer cp={amendingCp} onClose={() => setAmendingCpId(null)} />
      )}
      <CreatePurposeDrawer open={createPurposeOpen} onClose={() => setCreatePurposeOpen(false)} />
      {bannerNoticeId && (
        <BannerDesignerDrawer
          notice={notices.find((n) => n.id === bannerNoticeId)!}
          onClose={() => setBannerNoticeId(null)}
        />
      )}
      <Modal
        open={previewNoticeOpen}
        title={activeNotice ? activeNotice.internalName : 'Notice preview'}
        onClose={() => setPreviewNoticeOpen(false)}
        footer={<Button onClick={() => setPreviewNoticeOpen(false)}>Close</Button>}
      >
        {activeNotice && (
          <div className="space-y-2 text-xs">
            <div className="font-semibold text-head">{latestVersion(activeNotice.versions).snapshot.title}</div>
            <p className="text-head">{latestVersion(activeNotice.versions).snapshot.shortNotice}</p>
            <p className="text-muted">{latestVersion(activeNotice.versions).snapshot.layeredDetails}</p>
          </div>
        )}
      </Modal>
    </PageBody>
  );
}

/* ---------------- Banner Designer Drawer ---------------- */

function BannerDesignerDrawer({ notice, onClose }: { notice: Notice; onClose: () => void }) {
  const purposes = useConsent((s) => s.purposes);
  const publishedPurposes = purposes.filter((p) => Boolean(liveVersion(p.versions)));
  const latest = latestVersion(notice.versions);
  const live = liveVersion(notice.versions) ?? latest;

  const [draft, setDraft] = useState<NoticeSnapshot>(() => JSON.parse(JSON.stringify(latest.snapshot)));
  const [legalChecked, setLegalChecked] = useState(false);
  const [changeNote, setChangeNote] = useState('');
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');

  const isDirty = JSON.stringify(draft) !== JSON.stringify(latest.snapshot);
  const canCreate = isDirty && changeNote.trim().length > 0;

  return (
    <Drawer
      open
      onClose={onClose}
      title={`Amend ${notice.internalName}`}
      width={920}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            data-action="consent.journeys.banner.amend"
            disabled={!canCreate}
            onClick={() => {
              onClose();
              runConsentMutation(
                {
                  actionId: 'consent.journeys.banner.amend',
                  target: `consent-notice-amend:${notice.id}`,
                  title: `Amend notice "${notice.key}" (v${latest.number + 1})`,
                  fn: 'amendNotice',
                  args: [notice.id, draft, changeNote.trim()],
                  changes: [{ label: 'What changed', to: changeNote.trim() }],
                  verb: 'amend banner notice',
                },
                () => toast.success('Notice amendment created', `${notice.key} v${latest.number + 1}`),
              );
            }}
          >
            Create amendment
          </Button>
        </>
      }
    >
      <p className="mb-4 rounded-sm border border-hair bg-soft/60 px-3 py-2 text-[11px] text-head">
        Create version {latest.number + 1}. Live version {live.number} stays unchanged until publication.
      </p>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Left side: editor */}
        <div className="space-y-4 text-xs">
          <div className="space-y-2.5">
            <div className="font-semibold text-head uppercase text-[10.5px]">Content</div>
            <Field label="Internal name">
              <Input value={draft.internalName} onChange={(e) => setDraft({ ...draft, internalName: e.target.value })} />
            </Field>
            <Field label="Stable key">
              <Input value={notice.key} disabled className="bg-soft text-muted" />
            </Field>
            <Field label="Title">
              <Input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </Field>
            <Field label="Short notice">
              <Textarea value={draft.shortNotice} onChange={(e) => setDraft({ ...draft, shortNotice: e.target.value })} />
            </Field>
            <Field label="Layered details">
              <Textarea value={draft.layeredDetails} onChange={(e) => setDraft({ ...draft, layeredDetails: e.target.value })} />
            </Field>
          </div>

          <div className="space-y-2.5">
            <div className="font-semibold text-head uppercase text-[10.5px]">Privacy policy</div>
            <Field label="Link source">
              <Select
                value={draft.policySource}
                onChange={(e) => setDraft({ ...draft, policySource: e.target.value as 'Policy Centre' | 'External URL' })}
              >
                <option>Policy Centre</option>
                <option>External URL</option>
              </Select>
            </Field>
            <Field label="Public policy URL">
              <Input value={draft.policyUrl} onChange={(e) => setDraft({ ...draft, policyUrl: e.target.value })} />
            </Field>
          </div>

          <div className="space-y-2.5">
            <div className="font-semibold text-head uppercase text-[10.5px]">Actions</div>
            <div className="grid grid-cols-3 gap-2">
              <Field label="Accept">
                <Input
                  value={draft.labels.accept}
                  onChange={(e) => setDraft({ ...draft, labels: { ...draft.labels, accept: e.target.value } })}
                />
              </Field>
              <Field label="Reject">
                <Input
                  value={draft.labels.reject}
                  onChange={(e) => setDraft({ ...draft, labels: { ...draft.labels, reject: e.target.value } })}
                />
              </Field>
              <Field label="Save">
                <Input
                  value={draft.labels.save}
                  onChange={(e) => setDraft({ ...draft, labels: { ...draft.labels, save: e.target.value } })}
                />
              </Field>
            </div>
          </div>

          <Field label="Layout">
            <Select
              value={draft.layout}
              onChange={(e) => setDraft({ ...draft, layout: e.target.value as NoticeSnapshot['layout'] })}
            >
              <option>Modal</option>
              <option>Banner</option>
              <option>Inline</option>
              <option>Full page</option>
            </Select>
          </Field>

          <div className="space-y-2.5">
            <div className="font-semibold text-head uppercase text-[10.5px]">Appearance</div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['accent', 'Accent'],
                  ['surface', 'Surface'],
                  ['text', 'Text'],
                ] as const
              ).map(([k, lbl]) => (
                <Field key={k} label={lbl}>
                  <div className="flex items-center gap-1">
                    <input
                      type="color"
                      value={draft.appearance[k]}
                      onChange={(e) =>
                        setDraft({ ...draft, appearance: { ...draft.appearance, [k]: e.target.value } })
                      }
                      className="h-8 w-8 shrink-0 rounded-sm border border-hair"
                    />
                    <Input
                      value={draft.appearance[k]}
                      onChange={(e) =>
                        setDraft({ ...draft, appearance: { ...draft.appearance, [k]: e.target.value } })
                      }
                    />
                  </div>
                </Field>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Corner radius">
                <Select
                  value={draft.appearance.radius}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      appearance: { ...draft.appearance, radius: e.target.value as 'Square' | 'Subtle' | 'Soft' },
                    })
                  }
                >
                  <option>Square</option>
                  <option>Subtle</option>
                  <option>Soft</option>
                </Select>
              </Field>
              <Field label="Spacing">
                <Select
                  value={draft.appearance.spacing}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      appearance: { ...draft.appearance, spacing: e.target.value as 'Comfortable' | 'Compact' },
                    })
                  }
                >
                  <option>Comfortable</option>
                  <option>Compact</option>
                </Select>
              </Field>
              <Field label="Button treatment">
                <Select
                  value={draft.appearance.buttons}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      appearance: { ...draft.appearance, buttons: e.target.value as 'Solid primary' | 'Outline' },
                    })
                  }
                >
                  <option>Solid primary</option>
                  <option>Outline</option>
                </Select>
              </Field>
              <Field label="Typeface">
                <Select
                  value={draft.appearance.typeface}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      appearance: {
                        ...draft.appearance,
                        typeface: e.target.value as 'System sans' | 'Serif' | 'Monospace',
                      },
                    })
                  }
                >
                  <option>System sans</option>
                  <option>Serif</option>
                  <option>Monospace</option>
                </Select>
              </Field>
            </div>
            <Field label="Logo URL">
              <Input
                value={draft.appearance.logoUrl}
                onChange={(e) =>
                  setDraft({ ...draft, appearance: { ...draft.appearance, logoUrl: e.target.value } })
                }
              />
            </Field>
          </div>

          <div className="space-y-1.5">
            <div className="font-semibold text-head uppercase text-[10.5px]">Purposes shown</div>
            {publishedPurposes.map((p) => {
              const checked = draft.purposeIds.includes(p.id);
              return (
                <label key={p.id} className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setDraft({
                        ...draft,
                        purposeIds: checked
                          ? draft.purposeIds.filter((x) => x !== p.id)
                          : [...draft.purposeIds, p.id],
                      })
                    }
                    className="accent-primary"
                  />
                  <span>{p.label}</span>
                </label>
              );
            })}
          </div>

          <div className="space-y-2 border-t border-hair pt-3">
            <label className="flex cursor-pointer items-center gap-2 font-medium text-head">
              <input
                type="checkbox"
                checked={legalChecked}
                onChange={(e) => setLegalChecked(e.target.checked)}
                className="accent-primary"
              />
              Copy and legal review completed
            </label>
            <Field label="What changed *">
              <Textarea
                value={changeNote}
                onChange={(e) => setChangeNote(e.target.value)}
                placeholder="Describe what changed in this notice version"
              />
            </Field>
          </div>
        </div>

        {/* Right side: Live preview */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-head">Live preview</span>
            <div className="flex gap-1">
              <Button
                size="sm"
                variant={previewDevice === 'desktop' ? 'primary' : 'outline'}
                data-action="consent.journeys.banner.previewDevice"
                onClick={() => setPreviewDevice('desktop')}
              >
                <Monitor size={12} /> Desktop
              </Button>
              <Button
                size="sm"
                variant={previewDevice === 'mobile' ? 'primary' : 'outline'}
                data-action="consent.journeys.banner.previewDevice"
                onClick={() => setPreviewDevice('mobile')}
              >
                <Smartphone size={12} /> Mobile
              </Button>
            </div>
          </div>

          <div className="flex justify-center rounded-md border border-hair bg-soft p-4">
            <div
              className={`w-full border border-hair p-5 shadow-md transition-all ${
                previewDevice === 'mobile' ? 'max-w-[320px]' : 'max-w-full'
              }`}
              style={{
                backgroundColor: draft.appearance.surface,
                color: draft.appearance.text,
                borderRadius:
                  draft.appearance.radius === 'Square' ? '0px' : draft.appearance.radius === 'Subtle' ? '6px' : '12px',
                fontFamily:
                  draft.appearance.typeface === 'Serif'
                    ? 'Georgia, serif'
                    : draft.appearance.typeface === 'Monospace'
                      ? 'monospace'
                      : 'inherit',
              }}
            >
              <div className="text-sm font-bold">{draft.title}</div>
              <p className="mt-1.5 text-xs opacity-85">{draft.shortNotice}</p>
              <div className="mt-3 space-y-2 border-t border-black/10 pt-3">
                {publishedPurposes
                  .filter((p) => draft.purposeIds.includes(p.id))
                  .map((p) => (
                    <div key={p.id} className="flex items-start justify-between gap-2 text-xs">
                      <div>
                        <div className="font-semibold">{p.label}</div>
                        <div className="text-[11px] opacity-75">
                          Retention: {p.processingRetentionDays ?? 365} days
                        </div>
                      </div>
                      <input type="checkbox" defaultChecked readOnly />
                    </div>
                  ))}
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <span
                  className="rounded-sm px-3 py-1.5 text-[11px] font-semibold text-white"
                  style={{ backgroundColor: draft.appearance.accent }}
                >
                  {draft.labels.accept}
                </span>
                <span className="rounded-sm border border-current/25 px-3 py-1.5 text-[11px] font-semibold">
                  {draft.labels.reject}
                </span>
                <span className="rounded-sm border border-current/25 px-3 py-1.5 text-[11px]">
                  {draft.labels.save}
                </span>
              </div>
              <div className="mt-3 text-[11px] underline opacity-80">Read the privacy policy</div>
            </div>
          </div>
        </div>
      </div>
    </Drawer>
  );
}

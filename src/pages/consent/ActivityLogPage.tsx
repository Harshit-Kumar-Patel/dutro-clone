import { useState } from 'react';
import {
  Button,
  EmptyRow,
  FilterSelect,
  PageBody,
  Pill,
  SearchInput,
  Table,
} from '../../components/ui';
import { usePage } from '../../store/ui';
import { useConsent, type ActivityAction, type ActivityItemType } from '../../store/consent';
import { fmtDate } from '../../lib/util';

const TYPES: ActivityItemType[] = [
  'Consent journey',
  'Purpose',
  'Notice',
  'Collection point',
  'Legacy import',
];

function actionTone(a: ActivityAction): 'green' | 'blue' | 'amber' | 'red' | 'grey' {
  if (a === 'Published' || a === 'Activated' || a === 'Approved') return 'green';
  if (a === 'Submitted for review') return 'amber';
  if (a === 'Rejected' || a === 'Retired') return 'red';
  if (a === 'Created' || a === 'Amended' || a === 'Imported') return 'blue';
  return 'grey';
}

export function ConsentActivityLogPage() {
  usePage('Activity Log', 'Who changed what and when');
  const activity = useConsent((s) => s.activity);

  const [q, setQ] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [userFilter, setUserFilter] = useState('');
  const [page, setPage] = useState(1);

  const users = Array.from(new Set(activity.map((a) => a.user))).sort();

  const filtered = activity.filter((a) => {
    const needle = q.trim().toLowerCase();
    if (needle && !`${a.itemName} ${a.action} ${a.type}`.toLowerCase().includes(needle)) return false;
    if (typeFilter && a.type !== typeFilter) return false;
    if (userFilter && a.user !== userFilter) return false;
    return true;
  });

  const pageSize = 20;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const slice = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <PageBody wide>
      <div className="mb-4">
        <h2 className="text-base font-semibold text-head">Activity Log</h2>
        <p className="text-xs text-muted">
          Every change to journeys, purposes, notices and collection points, recorded automatically.
        </p>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SearchInput
          data-action="consent.activity.search"
          placeholder="Search item or action"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          className="w-64"
        />
        <FilterSelect
          data-action="consent.activity.filterType"
          label="All types"
          options={TYPES}
          value={typeFilter}
          onChange={(v) => {
            setTypeFilter(v);
            setPage(1);
          }}
        />
        <FilterSelect
          data-action="consent.activity.filterUser"
          label="All users"
          options={users}
          value={userFilter}
          onChange={(v) => {
            setUserFilter(v);
            setPage(1);
          }}
        />
      </div>

      <Table head={['Time', 'User', 'Action', 'Type', 'Item']}>
        {slice.map((a) => (
          <tr key={a.id}>
            <td className="text-muted">{fmtDate(a.at)}</td>
            <td className="font-medium text-head">{a.user}</td>
            <td>
              <Pill tone={actionTone(a.action)}>{a.action}</Pill>
            </td>
            <td>{a.type}</td>
            <td className="font-medium text-head">{a.itemName}</td>
          </tr>
        ))}
        {slice.length === 0 && <EmptyRow cols={5}>No activity entries match.</EmptyRow>}
      </Table>

      {filtered.length > pageSize && (
        <div className="mt-3 flex items-center justify-between text-xs text-muted">
          <span>
            Page {safePage} of {totalPages}
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              data-action="consent.activity.paginate"
              disabled={safePage <= 1}
              onClick={() => setPage(safePage - 1)}
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="outline"
              data-action="consent.activity.paginate"
              disabled={safePage >= totalPages}
              onClick={() => setPage(safePage + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </PageBody>
  );
}

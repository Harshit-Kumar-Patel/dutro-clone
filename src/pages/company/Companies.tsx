import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Button, Count, EmptyRow, NameCell, PageBody, Pill, SearchInput, Table } from '../../components/ui';
import { usePage } from '../../store/ui';
import { useApp, useCurrentUser } from '../../store/app';
import { useAuth } from '../../auth/useAuth';
import { ROLE_LABELS } from '../../auth/permissions';
import { COMPANIES } from '../../mock/companies';

export function CompaniesPage() {
  usePage('Assigned Companies', 'Select a workspace context');
  const user = useCurrentUser()!;
  const role = useAuth((s) => s.role)!;
  const setCompany = useApp((s) => s.setCompany);
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const mine = role === 'enterprise_admin' ? COMPANIES : COMPANIES.filter((c) => user.companyIds.includes(c.id));
  const rows = mine.filter((c) => c.name.toLowerCase().includes(q.toLowerCase()));

  return (
    <PageBody>
      <h2 className="text-lg font-bold text-head">Welcome back, {role === 'dpo' ? 'DPO' : user.name.split(' ')[0]}</h2>
      <p className="mt-1 mb-5 text-xs text-muted">Choose a company to open its workspace.</p>
      <div className="mb-3 flex items-center justify-between gap-3">
        <SearchInput data-action="company.companies.search" placeholder="Search companies..." value={q} onChange={(e) => setQ(e.target.value)} className="w-72" />
        <Count shown={rows.length} total={mine.length} noun={mine.length === 1 ? 'company' : 'companies'} />
      </div>
      <Table head={['Company', 'Your role', 'Actions']}>
        {rows.map((c) => (
          <tr key={c.id}>
            <td>
              <NameCell name={c.name} square />
            </td>
            <td>
              <Pill tone="blue">{ROLE_LABELS[role]}</Pill>
            </td>
            <td className="w-40">
              <Button
                size="sm"
                variant="outline"
                data-action="company.companies.open"
                onClick={() => {
                  setCompany(c.id);
                  nav(`/c/${c.id}/profile`);
                }}
              >
                Open company <ArrowRight size={13} />
              </Button>
            </td>
          </tr>
        ))}
        {!rows.length && <EmptyRow cols={3}>No companies match your search.</EmptyRow>}
      </Table>
    </PageBody>
  );
}

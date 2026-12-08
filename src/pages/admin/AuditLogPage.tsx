import { useEffect, useState } from 'react';
import { EmptyRow, FilterBar } from '../../components/admin/AdminUI';
import { Pagination } from '../../components/Pagination';
import { ApiError, api, type AuditEntry } from '../../lib/api';

const PAGE_SIZE = 25;

/** `auth.login.success` reads better as `Auth · login · success`. */
function labelAction(action: string): string {
  return action
    .split('.')
    .map((part) => part.replace(/_/g, ' '))
    .join(' · ')
    .replace(/^./, (c) => c.toUpperCase());
}

function formatWhen(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.valueOf()) ? iso : date.toLocaleString();
}

export function AuditLogPage() {
  const [q, setQ] = useState('');
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);

  const [rows, setRows] = useState<AuditEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [actions, setActions] = useState<string[]>([]);
  const [error, setError] = useState('');

  // The list is loading until a response for exactly the current filters and
  // page has arrived; the previous figures stay on screen meanwhile.
  const requestKey = JSON.stringify([q, action, page]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    // Responses for filters or a page that are no longer current are ignored,
    // so an older request that answers late cannot replace newer results.
    let ignore = false;
    api.audit
      .list({
        search: q || undefined,
        action: action || undefined,
        page,
        page_size: PAGE_SIZE,
      })
      .then(
        (result) => {
          if (ignore) return;
          setRows(result.items);
          setTotal(result.total);
          setTotalPages(result.total_pages);
          setLoadedKey(requestKey);
        },
        (err: unknown) => {
          if (ignore) return;
          setError(
            err instanceof ApiError ? err.message : 'Could not load the audit log.'
          );
          setRows([]);
          setTotal(0);
          setTotalPages(0);
          setLoadedKey(requestKey);
        }
      );
    return () => {
      ignore = true;
    };
  }, [requestKey, q, action, page]);

  // Every change that loads a new list clears the previous error, and filter
  // changes always return to the first page of results.
  const changePage = (next: number) => {
    setError('');
    setPage(next);
  };

  const changeFilters = (next: { q?: string; action?: string }) => {
    setError('');
    if (next.q !== undefined) setQ(next.q);
    if (next.action !== undefined) setAction(next.action);
    setPage(1);
  };

  useEffect(() => {
    api.audit
      .actions()
      .then(setActions)
      .catch(() => setActions([]));
  }, []);

  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);

  return (
    <div className="admin-page">
      <h1>Audit log</h1>
      <p className="admin-banner">
        Every sign-in, permission change and content action is recorded here.
        Entries are append-only — the CMS never edits or deletes them.
      </p>

      {error && (
        <p className="admin-login__error" role="alert">
          {error}
        </p>
      )}

      <FilterBar
        search={{
          id: 'audit-q',
          label: 'Search audit log',
          value: q,
          placeholder: 'User, action or description…',
          onChange: (value) => changeFilters({ q: value }),
        }}
        selects={[
          {
            id: 'audit-action',
            label: 'Action',
            value: action,
            onChange: (value) => changeFilters({ action: value }),
            allLabel: 'All actions',
            options: actions.map((a) => ({ value: a, label: labelAction(a) })),
          },
        ]}
        resultCount={rows.length}
        totalCount={total}
        onReset={() => changeFilters({ q: '', action: '' })}
      />

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col">Time</th>
              <th scope="col">User</th>
              <th scope="col">Action</th>
              <th scope="col">Detail</th>
              <th scope="col">Address</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <EmptyRow colSpan={5}>Loading audit entries…</EmptyRow>
            ) : rows.length === 0 ? (
              <EmptyRow colSpan={5}>No log entries match the current filters.</EmptyRow>
            ) : (
              rows.map((row) => (
                <tr key={row.id}>
                  <td className="admin-table__num">{formatWhen(row.created_at)}</td>
                  <td>{row.actor_email ?? '—'}</td>
                  <td>
                    <code>{row.action}</code>
                  </td>
                  <td>{row.description}</td>
                  <td className="admin-table__num">{row.ip ?? '—'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Pagination
        page={page}
        totalPages={totalPages}
        onChange={changePage}
        from={from}
        to={to}
        total={total}
        label="entries"
        variant="admin"
      />
    </div>
  );
}

/**
 * Workflow & system screens, all backed by the live API:
 * Draft & Preview · Approval Workflow · Version History · Scheduled
 * Publishing · Publish & Rollback · Backups.
 */

import {
  Component,
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { EmptyRow, FilterBar, PanelCard, StatusPill } from '../../components/admin/AdminUI';
import {
  CmsStatusPill,
  PendingChangesPill,
  STATUS_LABEL,
  errorText,
  formatWhen,
} from '../../components/admin/cms';
import { confirmToast, showToast } from '../../components/admin/Toast';
import { useAuth } from '../../hooks/useAuth';
import { formatEuropeanDate } from '../../lib/dates';
import { jobSectionsFor } from '../../data/jobSections';
import { draftPreviewItems } from '../../lib/draftPreview.mjs';
import {
  canPublishPendingChanges,
  canReviewPendingChanges,
  pendingRevisionOf,
  workflowStage,
  workingCopy,
} from '../../lib/pendingRevision.mjs';
import {
  draftPreviewHref,
  fetchWorkflowItems,
} from '../../lib/workflowQueue.mjs';
import {
  api,
  assetUrl,
  authorizedDownload,
  type BackupRecord,
  type CmsEnvelope,
  type JobItem,
  type NewsItem,
  type ProjectItem,
  type ScheduledRow,
  type SiteBuild,
  type SiteVersionRow,
} from '../../lib/api';

type EntityType = 'news' | 'jobs' | 'projects';

const TYPE_LABEL: Record<string, string> = {
  news: 'News',
  jobs: 'Job',
  projects: 'Project',
  page: 'Page',
  seo: 'SEO',
};

const modules = {
  news: api.news,
  jobs: api.jobs,
  projects: api.projects,
} as const;

/* ------------------------------------------------------- Draft & preview */

export function DraftPreviewPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedType = searchParams.get('type');
  const requestedId = searchParams.get('id');
  const type: EntityType =
    requestedType === 'news' || requestedType === 'jobs' || requestedType === 'projects'
      ? requestedType
      : 'news';
  const previewId = requestedType === type ? requestedId || null : null;
  const [retryCount, setRetryCount] = useState(0);
  const [items, setItems] = useState<CmsEnvelope[]>([]);
  const [selectedId, setSelectedId] = useState('');
  // Id of the item whose published version is shown instead of its pending changes.
  const [liveViewId, setLiveViewId] = useState('');
  const [error, setError] = useState('');
  const requestKey = JSON.stringify([type, previewId, retryCount]);
  const [loadedKey, setLoadedKey] = useState('');

  useEffect(() => {
    let cancelled = false;
    void Promise.allSettled([
      modules[type].list({ page_size: 100 }),
      previewId ? modules[type].get(previewId) : Promise.resolve(null),
      // Published items with pending changes may sit beyond the first page.
      modules[type].list({ pending_status: 'any', page_size: 100 }),
    ])
      .then(([listResult, requestedResult, pendingResult]) => {
        if (cancelled) return;
        const firstPage: CmsEnvelope[] =
          listResult.status === 'fulfilled' ? listResult.value.items : [];
        const withPendingChanges: CmsEnvelope[] =
          pendingResult.status === 'fulfilled'
            ? pendingResult.value.items.filter((item) => pendingRevisionOf(item))
            : [];
        const listedIds = new Set(firstPage.map((item) => item.id));
        const listedItems: CmsEnvelope[] = [
          ...firstPage,
          ...withPendingChanges.filter((item) => !listedIds.has(item.id)),
        ];
        const requestedItem: CmsEnvelope | null =
          requestedResult.status === 'fulfilled' ? requestedResult.value : null;
        const visibleItems = draftPreviewItems(listedItems, requestedItem);
        const failures = [];

        if (listResult.status === 'rejected') {
          failures.push(`Could not load the item list. ${errorText(listResult.reason)}`);
        }
        if (previewId && requestedResult.status === 'rejected') {
          failures.push(`Could not load the requested preview. ${errorText(requestedResult.reason)}`);
        }

        setItems(visibleItems);
        setSelectedId(previewId ? requestedItem?.id ?? '' : visibleItems[0]?.id ?? '');
        setError(failures.join(' '));
        setLoadedKey(requestKey);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setItems([]);
          setSelectedId('');
          setError(errorText(err));
          setLoadedKey(requestKey);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [type, previewId, requestKey]);

  const isCurrentRequest = loadedKey === requestKey;
  const currentItems = isCurrentRequest ? items : [];
  const currentError = isCurrentRequest ? error : '';
  const isLoading = !isCurrentRequest;
  const selected = currentItems.find((i) => i.id === selectedId);
  // Pending changes are previewed by default; the published version on request.
  const selectedPending = selected ? pendingRevisionOf(selected) : null;
  const showingPending = Boolean(selected && selectedPending && liveViewId !== selected.id);
  const shown = selected && showingPending ? workingCopy(selected) : selected;

  const changeType = (nextType: string) => {
    if (nextType !== 'news' && nextType !== 'jobs' && nextType !== 'projects') return;
    setItems([]);
    setSelectedId('');
    setLoadedKey('');
    setError('');
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.set('type', nextType);
      next.delete('id');
      return next;
    }, { replace: true });
  };

  return (
    <div className="admin-page" aria-busy={isLoading}>
      <h1>Draft mode &amp; preview</h1>
      <p className="admin-banner">
        See how an unpublished item will look before it goes live. Only
        published content ever reaches the public website. Changes to an
        item that is already published are listed here as pending changes
        until they are approved and published.
      </p>

      {currentError && (
        <p className="admin-login__error" role="alert">
          {currentError}
        </p>
      )}
      {currentError && (
        <button
          type="button"
          className="row-action"
          onClick={() => setRetryCount((count) => count + 1)}
        >
          Try again
        </button>
      )}

      <div className="admin-form admin-draft-preview__form" style={{ maxWidth: '48rem' }}>
        <label>
          Content type
          <select value={type} onChange={(e) => changeType(e.target.value)}>
            <option value="news">News articles</option>
            <option value="jobs">Job ads</option>
            <option value="projects">Projects</option>
          </select>
        </label>
        <label>
          Item {isLoading && '(loading…)'}
          <select
            value={currentItems.some((item) => item.id === selectedId) ? selectedId : ''}
            disabled={isLoading || currentItems.length === 0}
            onChange={(e) => setSelectedId(e.target.value)}
          >
            {currentItems.map((i) => {
              const title = (i as { title?: unknown }).title;
              return (
                <option key={i.id} value={i.id}>
                  {typeof title === 'string' && title.trim() ? title : i.slug} — {i.cms_status}
                  {pendingRevisionOf(i)
                    ? ` (pending changes: ${STATUS_LABEL[pendingRevisionOf(i)!.status]})`
                    : ''}
                </option>
              );
            })}
          </select>
        </label>
      </div>

      {isLoading && <p role="status">Loading preview…</p>}
      {!isLoading && !currentError && currentItems.length === 0 && (
        <p className="admin-banner" role="status">
          No items are available to preview for this content type.
        </p>
      )}

      {selected && shown && (
        <div className="admin-preview-frame">
          {selectedPending && (
            <p className="admin-banner admin-banner--warning" role="status">
              {showingPending
                ? `You are looking at pending changes (${STATUS_LABEL[selectedPending.status]}). They are not public: the website still shows the published version.`
                : 'You are looking at the published version — this is what the website shows now. This item also has pending changes.'}{' '}
              <button
                type="button"
                className="row-action"
                onClick={() => setLiveViewId(showingPending ? selected.id : '')}
              >
                {showingPending ? 'Show published version' : 'Show pending changes'}
              </button>
            </p>
          )}
          <p className="admin-badge">
            Preview · <CmsStatusPill status={selected.cms_status} />
            {showingPending && <PendingChangesPill item={selected} />} · v{shown.version}
            {shown.updated_by ? ` · last edited by ${shown.updated_by}` : ''}
          </p>
          <PreviewErrorBoundary
            key={`${type}:${selected.id}:${showingPending ? 'pending' : 'live'}:${retryCount}`}
            onRetry={() => setRetryCount((count) => count + 1)}
          >
            {type === 'news' && <NewsPreview item={shown as NewsItem} />}
            {type === 'jobs' && <JobPreview item={shown as JobItem} />}
            {type === 'projects' && <ProjectPreview item={shown as ProjectItem} />}
          </PreviewErrorBoundary>
        </div>
      )}
    </div>
  );
}

class PreviewErrorBoundary extends Component<
  { children: ReactNode; onRetry: () => void },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error('Draft preview failed to render.', error);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="admin-login__error" role="alert">
        <p>This item could not be rendered. Try again or choose a different item.</p>
        <button type="button" className="row-action" onClick={this.props.onRetry}>
          Retry preview
        </button>
      </div>
    );
  }
}

function NewsPreview({ item }: { item: NewsItem }) {
  const imagePath = typeof item.image === 'string' ? item.image : '';
  const image = imagePath
    ? assetUrl(imagePath.startsWith('/') || imagePath.startsWith('http') ? imagePath : `/images/${imagePath}`)
    : '';
  const bodyHtml = typeof item.body_html === 'string' ? item.body_html.trim() : '';
  const body = Array.isArray(item.body)
    ? item.body.filter((paragraph): paragraph is string => typeof paragraph === 'string')
    : [];
  return (
    <article className="admin-news-preview">
      <h3>{item.title}</h3>
      <time dateTime={item.date}>{item.dateLabel || item.date}</time>
      {image && (
        <img
          className="admin-news-preview__image"
          src={image}
          alt=""
          style={{ maxWidth: '20rem', display: 'block', margin: '0.75rem 0' }}
          onError={(e) => {
            (e.target as HTMLImageElement).style.display = 'none';
          }}
        />
      )}
      {item.excerpt && (
        <p>
          <em>{item.excerpt}</em>
        </p>
      )}
      {bodyHtml ? (
        <div
          className="admin-news-preview__body"
          dangerouslySetInnerHTML={{ __html: bodyHtml }}
        />
      ) : (
        <div className="admin-news-preview__body">
          {body.map((p, i) => <p key={i}>{p}</p>)}
        </div>
      )}
    </article>
  );
}

function JobPreview({ item }: { item: JobItem }) {
  return (
    <article>
      <h3>{item.title}</h3>
      <p>
        {item.type} · {item.location}
      </p>
      <p>
        Expertise: {item.expertise} · Apply by {formatEuropeanDate(item.deadline)}
      </p>
      <p>
        <em>{item.summary}</em>
      </p>
      {/* Same sections as the public job page: the ad's own sections in their
          order, or the classic layout for older ads; only parts with text. */}
      {jobSectionsFor(item).map((section, s) => (
        <section className="job-section" key={`${s}-${section.title}`}>
          <h3>{section.title}</h3>
          {section.subtitle && <p className="job-section__subtitle">{section.subtitle}</p>}
          {section.paragraphs.map((p, i) => (
            <p key={`${i}-${p.slice(0, 48)}`}>{p}</p>
          ))}
          {section.boxes.map((box, b) => (
            <Fragment key={`${b}-${box.title}`}>
              <h4>{box.title}</h4>
              <ul>
                {box.items.map((bullet, i) => (
                  <li key={`${i}-${bullet.slice(0, 32)}`}>{bullet}</li>
                ))}
              </ul>
            </Fragment>
          ))}
        </section>
      ))}
    </article>
  );
}

function ProjectPreview({ item }: { item: ProjectItem }) {
  return (
    <article>
      <h3>{item.title}</h3>
      <p>
        {item.country ? `${item.country} · ` : ''}
        {[item.yearStart, item.yearEnd].filter((y) => y != null).join('–')}
      </p>
      {item.description && <p>{item.description}</p>}
    </article>
  );
}

/* ----------------------------------------------------- Approval workflow */

type QueueItem = CmsEnvelope & { title?: string; entity_type: EntityType };
type WorkflowItem = CmsEnvelope & { title?: string };

function listWorkflowItems(
  type: EntityType,
  params: Record<string, unknown>
): Promise<{ items: WorkflowItem[]; total_pages: number }> {
  switch (type) {
    case 'news':
      return api.news.list(params);
    case 'jobs':
      return api.jobs.list(params);
    case 'projects':
      return api.projects.list(params);
  }
}

export function WorkflowPage() {
  const { can } = useAuth();
  const [stage, setStage] = useState('active');
  const [rows, setRows] = useState<QueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    Promise.all(
      (Object.keys(modules) as EntityType[]).map((t) =>
        fetchWorkflowItems((params) => listWorkflowItems(t, params), stage).then((items) =>
          items.map((i) => ({ ...i, entity_type: t }) as QueueItem)
        )
      )
    )
      .then((lists) => {
        if (cancelled) return;
        setRows(
          lists
            .flat()
            .sort(
              (a, b) =>
                new Date(workingCopy(b).updated_at ?? 0).valueOf() -
                new Date(workingCopy(a).updated_at ?? 0).valueOf()
            )
        );
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(errorText(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [stage, tick]);

  const act = async (row: QueueItem, action: 'approve' | 'publish' | 'changes') => {
    const module = modules[row.entity_type];
    try {
      if (canReviewPendingChanges(row)) {
        // Changes to a live item: only "publish" alters the website.
        const title = workingCopy(row).title ?? row.slug;
        if (action === 'approve') {
          await module.approvePending(row.id);
          setNotice(`Approved the changes to “${title}”. They go live when published.`);
        } else if (action === 'publish') {
          await module.publishPending(row.id);
          setNotice(`Published the changes to “${title}” — the new version is live.`);
        } else {
          const note = window.prompt('What should the editor change?');
          if (!note) return;
          await module.requestPendingChanges(row.id, note);
          setNotice(`Sent the changes to “${title}” back to draft. The published version stays live.`);
        }
      } else if (action === 'approve') {
        await module.approve(row.id);
        setNotice(`Approved “${row.title ?? row.slug}”.`);
      } else if (action === 'publish') {
        await module.publishItem(row.id);
        setNotice(`Published “${row.title ?? row.slug}”.`);
      } else {
        const note = window.prompt('What should the editor change?');
        if (!note) return;
        await module.requestChanges(row.id, note);
        setNotice(`Sent “${row.title ?? row.slug}” back to draft.`);
      }
      setTick((t) => t + 1);
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <div className="admin-page">
      <h1>Approval workflow</h1>
      <p className="admin-banner">
        Editors submit drafts; Publishers and Administrators approve and
        publish. Every decision lands in the audit log. Changes to an item
        that is already published appear here as “Changes” — the published
        version stays live until those changes are approved and then
        published. Changes cannot be published before they are approved.
      </p>

      {notice && (
        <p className="status-box" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="admin-login__error" role="alert">
          {error}
        </p>
      )}

      <FilterBar
        selects={[
          {
            id: 'wf-stage',
            label: 'Stage',
            value: stage,
            onChange: setStage,
            allLabel: 'All stages',
            options: [
              { value: 'active', label: 'Active Workflow' },
              { value: 'draft', label: 'Draft' },
              { value: 'in_review', label: 'In review' },
              { value: 'approved', label: 'Approved' },
            ],
          },
        ]}
        resultCount={rows.length}
        totalCount={rows.length}
        onReset={() => setStage('active')}
      />

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col">Type</th>
              <th scope="col">Stage</th>
              <th scope="col">Last edited</th>
              <th scope="col">By</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <EmptyRow colSpan={6}>Loading workflow queue…</EmptyRow>
            ) : rows.length === 0 ? (
              <EmptyRow colSpan={6}>
                Nothing waiting in this stage — all clear.
              </EmptyRow>
            ) : (
              rows.map((row) => {
                // For a live item with pending changes, the row describes the changes.
                const changes = canReviewPendingChanges(row);
                const view = workingCopy(row);
                const stage = workflowStage(row);
                return (
                <tr key={`${row.entity_type}-${row.id}`}>
                  <td>
                    {view.title ?? row.slug}
                    {changes && view.title !== row.title && (
                      <span className="field-hint"> · published as “{row.title ?? row.slug}”</span>
                    )}
                    {view.review_note && (
                      <span className="field-hint"> · note: {view.review_note}</span>
                    )}
                  </td>
                  <td>{TYPE_LABEL[row.entity_type]}</td>
                  <td>
                    <CmsStatusPill status={row.cms_status} />
                    <PendingChangesPill item={row} />
                  </td>
                  <td className="admin-table__num">{formatWhen(view.updated_at)}</td>
                  <td>{view.updated_by ?? '—'}</td>
                  <td>
                    <div className="row-actions">
                      <Link
                        className="row-action"
                        to={draftPreviewHref(row.entity_type, row.id)}
                      >
                        Preview
                      </Link>
                      {stage === 'in_review' && can('workflow:approve') && (
                        <>
                          <button type="button" className="row-action" onClick={() => void act(row, 'approve')}>
                            {changes ? 'Approve changes' : 'Approve'}
                          </button>
                          <button type="button" className="row-action" onClick={() => void act(row, 'changes')}>
                            Request changes
                          </button>
                        </>
                      )}
                      {/* New items keep their rule (publish from In review or Approved);
                          changes to a live item can be published only once Approved. */}
                      {(changes
                        ? canPublishPendingChanges(row)
                        : stage === 'approved' || stage === 'in_review') &&
                        can('publish:run') && (
                          <button type="button" className="row-action" onClick={() => void act(row, 'publish')}>
                            {changes ? 'Publish changes' : 'Publish'}
                          </button>
                        )}
                    </div>
                  </td>
                </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ------------------------------------------------------- Version history */

export function VersionHistoryPage() {
  const [entityType, setEntityType] = useState('');
  const [rows, setRows] = useState<SiteVersionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api.versions
      .recent(entityType || undefined)
      .then((r) => {
        if (!cancelled) setRows(r);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(errorText(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [entityType]);

  return (
    <div className="admin-page">
      <h1>Version history</h1>
      <p className="admin-banner">
        Every save of every item is kept as a numbered version. Restore any
        version from the item's “Versions” button in its manager — restoring
        never changes what is live: for a published item the restored content
        becomes pending changes that must be approved and published.
      </p>

      {error && (
        <p className="admin-login__error" role="alert">
          {error}
        </p>
      )}

      <FilterBar
        selects={[
          {
            id: 'ver-type',
            label: 'Content type',
            value: entityType,
            onChange: setEntityType,
            allLabel: 'All content',
            options: [
              { value: 'news', label: 'News' },
              { value: 'jobs', label: 'Jobs' },
              { value: 'projects', label: 'Projects' },
              { value: 'page', label: 'Pages' },
              { value: 'seo', label: 'SEO' },
            ],
          },
        ]}
        resultCount={rows.length}
        totalCount={rows.length}
        onReset={() => setEntityType('')}
      />

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col">Saved</th>
              <th scope="col">Item</th>
              <th scope="col">Type</th>
              <th scope="col">Version</th>
              <th scope="col">Author</th>
              <th scope="col">Note</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <EmptyRow colSpan={6}>Loading version history…</EmptyRow>
            ) : rows.length === 0 ? (
              <EmptyRow colSpan={6}>No versions recorded yet.</EmptyRow>
            ) : (
              rows.map((row) => (
                <tr key={row.id}>
                  <td className="admin-table__num">{formatWhen(row.created_at)}</td>
                  <td>{row.title || row.entity_id}</td>
                  <td>{TYPE_LABEL[row.entity_type] ?? row.entity_type}</td>
                  <td className="admin-table__num">v{row.version}</td>
                  <td>{row.author ?? '—'}</td>
                  <td>{row.note ?? '—'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* --------------------------------------------------- Scheduled publishing */

export function ScheduledPage() {
  const { can } = useAuth();
  const [rows, setRows] = useState<ScheduledRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api.schedule
      .list()
      .then((r) => {
        if (!cancelled) setRows(r);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(errorText(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tick]);

  const cancelSchedule = async (row: ScheduledRow) => {
    try {
      await modules[row.entity_type as EntityType].schedule(row.id, null, null);
      setNotice(`Schedule cleared for “${row.title}”.`);
      setTick((t) => t + 1);
    } catch (err) {
      setError(errorText(err));
    }
  };

  const runNow = async () => {
    try {
      const result = await api.schedule.runNow();
      setNotice(result.message);
      setTick((t) => t + 1);
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <div className="admin-page">
      <h1>Scheduled publishing &amp; archive</h1>
      <p className="admin-banner">
        Items go live or move to the archive automatically at the times set on
        them. The scheduler runs once a minute on this server — no external
        service involved.
      </p>

      {notice && (
        <p className="status-box" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="admin-login__error" role="alert">
          {error}
        </p>
      )}

      {can('publish:run') && (
        <div className="admin-savebar">
          <button type="button" className="btn btn--light" onClick={() => void runNow()}>
            Run scheduler now
          </button>
        </div>
      )}

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col">Type</th>
              <th scope="col">Status</th>
              <th scope="col">Publishes</th>
              <th scope="col">Archives</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <EmptyRow colSpan={6}>Loading schedule…</EmptyRow>
            ) : rows.length === 0 ? (
              <EmptyRow colSpan={6}>
                Nothing is scheduled. Use the “Schedule” action on any news
                article, job ad or project.
              </EmptyRow>
            ) : (
              rows.map((row) => (
                <tr key={`${row.entity_type}-${row.id}`}>
                  <td>{row.title}</td>
                  <td>{TYPE_LABEL[row.entity_type]}</td>
                  <td>
                    <CmsStatusPill status={row.cms_status} />
                    {row.pending_status && (
                      <span
                        className="status-pill status-pill--pending-changes"
                        title="The publish time applies to the pending changes. They go live then only if they have been approved."
                      >
                        Changes: {STATUS_LABEL[row.pending_status]}
                      </span>
                    )}
                  </td>
                  <td className="admin-table__num">{formatWhen(row.schedule_publish_at)}</td>
                  <td className="admin-table__num">{formatWhen(row.schedule_archive_at)}</td>
                  <td>
                    <div className="row-actions">
                      {can('schedule:manage') && (
                        <button
                          type="button"
                          className="row-action row-action--danger"
                          onClick={() => void cancelSchedule(row)}
                        >
                          Cancel schedule
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* --------------------------------------------------- Publish & rollback */

export function PublishPage() {
  const { can } = useAuth();
  const [builds, setBuilds] = useState<SiteBuild[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api.publish
      .builds()
      .then((r) => {
        if (!cancelled) setBuilds(r);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(errorText(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tick]);

  const run = async (label: string, action: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await action();
      setNotice(label);
      setTick((t) => t + 1);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const live = builds.find((b) => b.status === 'published');

  return (
    <div className="admin-page">
      <h1>Publish &amp; rollback</h1>
      <p className="admin-banner">
        CMS → Generate Static Website → Preview → Publish → Rollback. Every
        step runs locally on ICON-INSTITUTE's server — no external transfer.
      </p>

      {notice && (
        <p className="status-box" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="admin-login__error" role="alert">
          {error}
        </p>
      )}

      <PanelCard
        title="Pipeline"
        subtitle={
          live
            ? `Live build: #${live.number} (${formatWhen(live.published_at)})`
            : 'No build has been published yet.'
        }
      >
        <ol className="admin-pipeline">
          <li className="is-done">CMS content ready</li>
          <li className={builds.length > 0 ? 'is-done' : ''}>Generate static website</li>
          <li className={builds.length > 0 ? 'is-done' : ''}>Preview</li>
          <li className={live ? 'is-done' : ''}>Publish</li>
          <li className={builds.length > 1 ? 'is-done' : ''}>Rollback available</li>
        </ol>
        {can('publish:run') && (
          <div className="admin-savebar">
            <button
              type="button"
              className="btn btn--primary"
              disabled={busy}
              onClick={() =>
                void run('Static site build generated — review it, then publish.', () =>
                  api.publish.generate()
                )
              }
            >
              {busy ? 'Working…' : 'Generate static website'}
            </button>
            <a
              className="btn btn--light"
              href="/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Preview the website
            </a>
          </div>
        )}
      </PanelCard>

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col">Build</th>
              <th scope="col">Created</th>
              <th scope="col">Author</th>
              <th scope="col">Content</th>
              <th scope="col">Status</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <EmptyRow colSpan={6}>Loading builds…</EmptyRow>
            ) : builds.length === 0 ? (
              <EmptyRow colSpan={6}>
                No builds yet — generate the first one above.
              </EmptyRow>
            ) : (
              builds.map((build) => (
                <tr key={build.id}>
                  <td>
                    #{build.number} — {build.label}
                  </td>
                  <td className="admin-table__num">{formatWhen(build.created_at)}</td>
                  <td>{build.author}</td>
                  <td className="admin-table__num">
                    {build.counts.news ?? 0} news · {build.counts.jobs ?? 0} jobs ·{' '}
                    {build.counts.projects ?? 0} projects
                  </td>
                  <td>
                    <StatusPill value={build.status} />
                  </td>
                  <td>
                    <div className="row-actions">
                      {build.status === 'preview' && can('publish:run') && (
                        <button
                          type="button"
                          className="row-action"
                          disabled={busy}
                          onClick={() =>
                            void run(`Build #${build.number} is now live.`, () =>
                              api.publish.publishBuild(build.id)
                            )
                          }
                        >
                          Publish
                        </button>
                      )}
                      {build.status !== 'published' && can('publish:rollback') && (
                        <button
                          type="button"
                          className="row-action"
                          disabled={busy}
                          onClick={() => {
                            if (
                              window.confirm(
                                `Roll the whole site back to build #${build.number}? ` +
                                  'All content changes made since then are replaced by the snapshot.'
                              )
                            ) {
                              void run(`Rolled back to build #${build.number}.`, () =>
                                api.publish.rollback(build.id)
                              );
                            }
                          }}
                        >
                          Restore
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- Backups */

export function BackupsPage() {
  const { can } = useAuth();
  const [rows, setRows] = useState<BackupRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tick, setTick] = useState(0);

  const reload = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api.backups
      .list()
      .then((r) => {
        if (!cancelled) setRows(r);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(errorText(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tick]);

  const runBackup = async () => {
    setBusy(true);
    setError('');
    try {
      const record = await api.backups.run();
      setNotice(`Backup ${record.filename} created (${Math.round(record.size / 1024)} KB).`);
      reload();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const restore = async (record: BackupRecord) => {
    if (
      !window.confirm(
        `Restore ${record.filename}? All CMS content is replaced by the backup. ` +
          'User accounts and job applications (including CVs) are NOT touched.'
      )
    ) {
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api.backups.restore(record.id, false);
      setNotice(`Restored ${record.filename}.`);
      reload();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (record: BackupRecord) => {
    if (!(await confirmToast(`Delete backup ${record.filename}?`))) return;
    try {
      await api.backups.remove(record.id);
      setNotice(`Deleted ${record.filename}.`);
      showToast(`Deleted ${record.filename}.`);
      reload();
    } catch (err) {
      setError(errorText(err));
    }
  };

  const totalCount = useMemo(() => rows.length, [rows]);

  return (
    <div className="admin-page">
      <h1>Backup &amp; recovery</h1>
      <p className="admin-banner">
        Full dumps of CMS content, user accounts, configuration and the media
        index, stored on this server. A daily backup runs automatically; you
        can also run one before any risky change.
      </p>

      {notice && (
        <p className="status-box" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="admin-login__error" role="alert">
          {error}
        </p>
      )}

      <PanelCard title="Policy">
        <ul className="admin-checklist">
          <li>Automatic backup: daily, from the CMS's own scheduler</li>
          <li>Scope: content, media index, versions, builds, users, sessions</li>
          <li>Restore: content only by default — accounts are opt-in via the API</li>
          <li>Restoration testing: use “Restore” on a fresh manual backup</li>
        </ul>
        {can('backup:manage') && (
          <div className="admin-savebar">
            <button
              type="button"
              className="btn btn--primary"
              disabled={busy}
              onClick={() => void runBackup()}
            >
              {busy ? 'Working…' : 'Run backup now'}
            </button>
          </div>
        )}
      </PanelCard>

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col">Backup</th>
              <th scope="col">Created</th>
              <th scope="col">Size</th>
              <th scope="col">Contents</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <EmptyRow colSpan={5}>Loading backups…</EmptyRow>
            ) : totalCount === 0 ? (
              <EmptyRow colSpan={5}>
                No backups yet — run the first one above.
              </EmptyRow>
            ) : (
              rows.map((record) => (
                <tr key={record.id}>
                  <td>
                    {record.label}
                    <br />
                    <code className="field-hint">{record.filename}</code>
                  </td>
                  <td className="admin-table__num">{formatWhen(record.created_at)}</td>
                  <td className="admin-table__num">{Math.round(record.size / 1024)} KB</td>
                  <td className="admin-table__num">
                    {record.counts.news ?? 0} news · {record.counts.jobs ?? 0} jobs ·{' '}
                    {record.counts.projects ?? 0} projects · {record.media_count} media
                  </td>
                  <td>
                    <div className="row-actions">
                      {/* Backup files contain job applications and user accounts:
                          the server allows the download to Administrators only. */}
                      {can('applications:read') && (
                        <button
                          type="button"
                          className="row-action"
                          onClick={() =>
                            void authorizedDownload(
                              api.backups.downloadUrl(record.id),
                              record.filename
                            ).catch((err: unknown) => setError(errorText(err)))
                          }
                        >
                          Download
                        </button>
                      )}
                      {can('backup:manage') && (
                        <>
                          <button
                            type="button"
                            className="row-action"
                            disabled={busy}
                            onClick={() => void restore(record)}
                          >
                            Restore
                          </button>
                          <button
                            type="button"
                            className="row-action row-action--danger"
                            onClick={() => void remove(record)}
                          >
                            Delete
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

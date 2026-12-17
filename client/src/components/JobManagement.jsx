import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { JOB_STATUSES } from '../services/validation.js';
import { formatCurrency, formatDate } from '../utils/format.js';

function JobStatusBadge({ status }) {
  const safe = status || 'Open';
  return <span className={`stage-badge job-status-${safe}`}>{safe}</span>;
}

export function JobManagement({
  jobs = [],
  loading = false,
  deletingId = '',
  errorBanner = '',
  onClearError,
  onReload,
  onCreateJob,
  onEditJob,
  onDeleteJob,
  onQuickStatusChange,
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [deptFilter, setDeptFilter] = useState('All');
  const [confirmDeleteJob, setConfirmDeleteJob] = useState(null);

  const departments = useMemo(() => {
    const set = new Set(jobs.map((j) => j.department).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [jobs]);

  const metrics = useMemo(() => {
    return {
      total: jobs.length,
      open: jobs.filter((j) => (j.status || 'Open') === 'Open').length,
      paused: jobs.filter((j) => j.status === 'Paused').length,
      closed: jobs.filter((j) => j.status === 'Closed').length,
      totalOpenings: jobs.reduce(
        (sum, j) => sum + ((j.status || 'Open') === 'Open' ? Number(j.openings || 0) : 0),
        0
      ),
    };
  }, [jobs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jobs.filter((job) => {
      const status = job.status || 'Open';
      if (statusFilter !== 'All' && status !== statusFilter) return false;
      if (deptFilter !== 'All' && job.department !== deptFilter) return false;
      if (!q) return true;
      return (
        job.id.toLowerCase().includes(q) ||
        job.title.toLowerCase().includes(q) ||
        job.department.toLowerCase().includes(q) ||
        job.location.toLowerCase().includes(q) ||
        (job.requiredSkills || []).some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [jobs, search, statusFilter, deptFilter]);

  async function handleConfirmDelete() {
    if (!confirmDeleteJob) return;
    const ok = await onDeleteJob?.(confirmDeleteJob.id);
    if (ok !== false) {
      setConfirmDeleteJob(null);
    }
  }

  function clearFilters() {
    setSearch('');
    setStatusFilter('All');
    setDeptFilter('All');
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Job Management</h1>
          <p className="page-subtitle">
            Create, edit, pause, or remove job postings across departments and track applicant volume.
          </p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="btn"
            disabled={loading}
            onClick={() => onReload?.()}
          >
            <RefreshCw size={15} className={loading ? 'spin' : ''} />
            Refresh
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onCreateJob?.()}
          >
            <Plus size={16} />
            Create Job
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Total Job Postings</div>
          <div className="kpi-value">{metrics.total}</div>
          <div className="kpi-sub">Across {departments.length} departments</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Open Roles</div>
          <div className="kpi-value">{metrics.open}</div>
          <div className="kpi-sub">{metrics.totalOpenings} active openings</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Paused</div>
          <div className="kpi-value">{metrics.paused}</div>
          <div className="kpi-sub">Temporarily on hold</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Closed</div>
          <div className="kpi-value">{metrics.closed}</div>
          <div className="kpi-sub">No longer accepting applicants</div>
        </div>
      </div>

      {errorBanner && (
        <div className="alert alert-error" style={{ marginBottom: '1rem' }}>
          <AlertCircle size={18} />
          <span style={{ flex: 1 }}>{errorBanner}</span>
          {onClearError && (
            <button type="button" className="btn btn-sm" onClick={onClearError}>
              Dismiss
            </button>
          )}
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="card card-pad" style={{ marginBottom: '1rem' }}>
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <div className="toolbar-filters">
            <div className="search-box">
              <Search size={16} />
              <input
                type="search"
                className="input"
                aria-label="Search job postings"
                placeholder="Search title, department, location, skill..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              aria-label="Filter by job status"
              className="select"
              style={{ width: 'auto', minWidth: 150 }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="All">All Statuses</option>
              {JOB_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by department"
              className="select"
              style={{ width: 'auto', minWidth: 170 }}
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
            >
              <option value="All">All Departments</option>
              {departments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            {(search || statusFilter !== 'All' || deptFilter !== 'All') && (
              <button type="button" className="btn btn-sm" onClick={clearFilters}>
                Clear Filters
              </button>
            )}
            <span className="field-hint">
              Showing {filtered.length} of {jobs.length}
            </span>
          </div>
        </div>
      </div>

      {/* Jobs Table */}
      {loading && jobs.length === 0 ? (
        <div className="card card-pad empty-state">
          Loading job postings...
        </div>
      ) : filtered.length === 0 ? (
        <div className="card card-pad empty-state">
          <strong>No matching job postings found.</strong>
          <p className="field-hint" style={{ margin: '0.35rem 0 0.85rem' }}>
            {jobs.length === 0
              ? 'Create your first job posting to start hiring.'
              : 'Adjust your search or status filter, or create a new job posting.'}
          </p>
          <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            {jobs.length > 0 && (
              <button type="button" className="btn btn-sm" onClick={clearFilters}>
                Reset Filters
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => onCreateJob?.()}
            >
              <Plus size={14} />
              Create Job
            </button>
          </div>
        </div>
      ) : (
        <div className="card">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Job Title</th>
                  <th>Department</th>
                  <th>Location</th>
                  <th>Compensation &amp; Type</th>
                  <th>Applicants</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((job) => {
                  const status = job.status || 'Open';
                  const isDeleting = deletingId === job.id;
                  return (
                    <tr key={job.id}>
                      <td>
                        <div className="table-candidate-cell">
                          <span className="job-icon-badge" aria-hidden="true">
                            <Briefcase size={15} />
                          </span>
                          <div>
                            <div style={{ fontWeight: 700 }}>{job.title}</div>
                            <div className="field-hint">
                              {job.id} · {job.openings} opening{job.openings === 1 ? '' : 's'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{job.department}</div>
                        <div className="field-hint">{job.experienceRange || '2–5 years'}</div>
                      </td>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <MapPin size={13} />
                          {job.location}
                        </span>
                      </td>
                      <td>
                        <div>
                          {job.salaryRange
                            ? `${formatCurrency(job.salaryRange.min, job.salaryRange.currency)} – ${formatCurrency(job.salaryRange.max, job.salaryRange.currency)}`
                            : 'Competitive'}
                        </div>
                        <div className="field-hint">{job.employmentType || 'Full-time'}</div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>
                          {job.applicationCount ?? 0} total
                        </div>
                        <div className="field-hint">
                          {job.shortlistedCount ?? 0} shortlisted · Updated {formatDate(job.updatedAt)}
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', alignItems: 'flex-start' }}>
                          <JobStatusBadge status={status} />
                          {onQuickStatusChange && (
                            <select
                              aria-label={`Status for ${job.title}`}
                              className="select select-compact"
                              value={status}
                              disabled={isDeleting}
                              onChange={(e) =>
                                onQuickStatusChange(job.id, e.target.value)
                              }
                            >
                              {JOB_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn btn-sm"
                            disabled={isDeleting}
                            onClick={() => onEditJob?.(job)}
                          >
                            <Pencil size={13} />
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-soft-danger"
                            disabled={isDeleting}
                            onClick={() => setConfirmDeleteJob(job)}
                          >
                            <Trash2 size={13} />
                            {isDeleting ? 'Deleting...' : 'Delete'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Delete Job Confirmation Modal */}
      {confirmDeleteJob && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Confirm delete ${confirmDeleteJob.title}`}
          onClick={(e) => {
            if (e.target === e.currentTarget && !deletingId) {
              setConfirmDeleteJob(null);
            }
          }}
        >
          <div className="modal-panel modal-panel-sm">
            <div className="drawer-header">
              <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Delete Job Posting</h2>
              <button
                type="button"
                className="btn btn-sm"
                aria-label="Close confirmation"
                disabled={Boolean(deletingId)}
                onClick={() => setConfirmDeleteJob(null)}
              >
                <X size={16} />
              </button>
            </div>
            <div className="drawer-body">
              <p style={{ margin: 0 }}>
                Are you sure you want to delete{' '}
                <strong>{confirmDeleteJob.title}</strong> ({confirmDeleteJob.id})?
              </p>
              {(confirmDeleteJob.applicationCount ?? 0) > 0 && (
                <div className="alert alert-warning">
                  <AlertCircle size={16} />
                  <span>
                    This role currently has{' '}
                    <strong>{confirmDeleteJob.applicationCount}</strong> linked
                    application(s). Existing candidate records will be preserved, but
                    new applicants will no longer see this job.
                  </span>
                </div>
              )}
              <div className="modal-footer" style={{ paddingTop: '0.5rem' }}>
                <button
                  type="button"
                  className="btn"
                  disabled={Boolean(deletingId)}
                  onClick={() => setConfirmDeleteJob(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={Boolean(deletingId)}
                  onClick={handleConfirmDelete}
                >
                  <Trash2 size={14} />
                  {deletingId === confirmDeleteJob.id ? 'Deleting...' : 'Delete Job'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

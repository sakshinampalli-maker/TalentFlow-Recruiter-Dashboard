import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Eye,
  FilePlus2,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { api } from '../api.js';
import { APPLICATION_STATUSES } from '../services/validation.js';
import { formatDate, formatDateTime } from '../utils/format.js';

function StatusBadge({ status }) {
  return (
    <span className={`stage-badge status-${status || 'Pending'}`}>
      {status || 'Pending'}
    </span>
  );
}

export function ApplicationsDashboard({
  applications = [],
  jobs = [],
  onApplicationUpdated,
  onReload,
  onNavigateToApply,
  notify,
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [jobFilter, setJobFilter] = useState('All');
  const [draftStatuses, setDraftStatuses] = useState({});
  const [busyId, setBusyId] = useState('');
  const [errorBanner, setErrorBanner] = useState('');
  const [selectedApp, setSelectedApp] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailActor, setDetailActor] = useState('Priya Menon (Recruiter)');
  const [detailNote, setDetailNote] = useState('');
  const [detailStatus, setDetailStatus] = useState('Pending');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return applications.filter((app) => {
      if (statusFilter !== 'All' && app.status !== statusFilter) return false;
      if (jobFilter !== 'All' && app.jobId !== jobFilter) return false;
      if (!q) return true;
      return (
        app.id.toLowerCase().includes(q) ||
        (app.candidateId && app.candidateId.toLowerCase().includes(q)) ||
        app.fullName.toLowerCase().includes(q) ||
        app.email.toLowerCase().includes(q) ||
        (app.jobTitle && app.jobTitle.toLowerCase().includes(q))
      );
    });
  }, [applications, search, statusFilter, jobFilter]);

  const metrics = useMemo(() => {
    const total = applications.length;
    const pending = applications.filter((a) => a.status === 'Pending').length;
    const shortlisted = applications.filter((a) => a.status === 'Shortlisted').length;
    const selected = applications.filter((a) => a.status === 'Selected').length;
    const rejected = applications.filter((a) => a.status === 'Rejected').length;
    return { total, pending, shortlisted, selected, rejected };
  }, [applications]);

  async function handleStatusUpdate(appId, nextStatus, actor = 'Recruiter', note = '') {
    setBusyId(appId);
    setErrorBanner('');
    try {
      const updated = await api.updateApplicationStatus(appId, {
        status: nextStatus,
        actor,
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      onApplicationUpdated?.(updated);
      if (selectedApp?.id === appId) {
        setSelectedApp(updated);
        setDetailStatus(updated.status);
        setDetailNote('');
      }
      notify?.(`Application ${appId} status updated to ${updated.status}.`);
    } catch (err) {
      setErrorBanner(err.message || 'Failed to update application status.');
    } finally {
      setBusyId('');
    }
  }

  async function handleInspect(appId) {
    setDetailLoading(true);
    setErrorBanner('');
    try {
      const fresh = await api.getApplication(appId);
      setSelectedApp(fresh);
      setDetailStatus(fresh.status);
      setDetailNote('');
    } catch (err) {
      setErrorBanner(err.message || 'Unable to fetch application details.');
    } finally {
      setDetailLoading(false);
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Submitted Applications</h1>
          <p className="page-subtitle">
            Review job applications submitted via the Application API, inspect cover letters & resumes, and manage hiring status.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn" onClick={() => onReload?.()}>
            <RefreshCw size={16} />
            Refresh
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onNavigateToApply?.()}
          >
            <FilePlus2 size={16} />
            Submit Application
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Total Applications</div>
          <div className="kpi-value">{metrics.total}</div>
          <div className="kpi-sub">Across {jobs.length} open jobs</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Pending Review</div>
          <div className="kpi-value">{metrics.pending}</div>
          <div className="kpi-sub">Awaiting initial screening</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Shortlisted</div>
          <div className="kpi-value">{metrics.shortlisted}</div>
          <div className="kpi-sub">Moved to interview / evaluation</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Selected / Rejected</div>
          <div className="kpi-value">
            {metrics.selected} / {metrics.rejected}
          </div>
          <div className="kpi-sub">Finalized outcomes</div>
        </div>
      </div>

      {errorBanner && (
        <div className="alert alert-error" style={{ marginBottom: '1rem' }}>
          <AlertCircle size={18} />
          <span>{errorBanner}</span>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="card card-pad" style={{ marginBottom: '1rem' }}>
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <div className="toolbar-filters">
            <div className="search-box">
              <Search size={16} />
              <input
                type="search"
                className="input"
                placeholder="Search APP ID, candidate, email, job..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              aria-label="Filter by application status"
              className="select"
              style={{ width: 'auto', minWidth: 160 }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="All">All Statuses</option>
              {APPLICATION_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by job"
              className="select"
              style={{ width: 'auto', minWidth: 190 }}
              value={jobFilter}
              onChange={(e) => setJobFilter(e.target.value)}
            >
              <option value="All">All Roles</option>
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title}
                </option>
              ))}
            </select>
          </div>
          <span className="field-hint">
            Showing {filtered.length} of {applications.length}
          </span>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="card card-pad" style={{ textAlign: 'center', padding: '2.5rem' }}>
          <strong>No matching applications found.</strong>
          <p className="field-hint">
            Adjust your filters or submit a new candidate application.
          </p>
        </div>
      ) : (
        <div className="card">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Application ID</th>
                  <th>Candidate</th>
                  <th>Role Applied</th>
                  <th>Resume</th>
                  <th>Status</th>
                  <th>Update Status</th>
                  <th>Submitted</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((app) => {
                  const selectedValue = draftStatuses[app.id] ?? app.status;
                  const isBusy = busyId === app.id;
                  return (
                    <tr key={app.id}>
                      <td>
                        <div style={{ fontWeight: 700 }}>{app.id}</div>
                        <div className="field-hint">{app.candidateId}</div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{app.fullName}</div>
                        <div className="field-hint">{app.email}</div>
                        <div className="field-hint">{app.phone}</div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{app.jobTitle}</div>
                        <div className="field-hint">
                          {app.jobId} · {app.jobDepartment}
                        </div>
                      </td>
                      <td>
                        <a
                          href={app.resumeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-sm"
                        >
                          <ExternalLink size={13} />
                          Resume
                        </a>
                      </td>
                      <td>
                        <StatusBadge status={app.status} />
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                          <select
                            aria-label={`Status for ${app.id}`}
                            className="select"
                            style={{ width: 'auto', minWidth: 125, padding: '0.35rem 0.55rem' }}
                            value={selectedValue}
                            disabled={isBusy}
                            onChange={(e) =>
                              setDraftStatuses((prev) => ({
                                ...prev,
                                [app.id]: e.target.value,
                              }))
                            }
                          >
                            {APPLICATION_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            className="btn btn-sm btn-soft-primary"
                            disabled={isBusy || selectedValue === app.status}
                            onClick={() => handleStatusUpdate(app.id, selectedValue)}
                          >
                            {isBusy ? 'Saving...' : 'Save'}
                          </button>
                        </div>
                      </td>
                      <td>{formatDate(app.createdAt)}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={detailLoading}
                          onClick={() => handleInspect(app.id)}
                        >
                          <Eye size={14} />
                          View
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Application Detail Drawer */}
      {selectedApp && (
        <div
          className="drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Application details for ${selectedApp.id}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedApp(null);
          }}
        >
          <div className="drawer-panel">
            <div className="drawer-header">
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <h2 style={{ margin: 0, fontSize: '1.15rem' }}>
                    {selectedApp.fullName}
                  </h2>
                  <StatusBadge status={selectedApp.status} />
                </div>
                <div className="field-hint" style={{ marginTop: 4 }}>
                  {selectedApp.id} · {selectedApp.candidateId} · {selectedApp.jobTitle} ({selectedApp.jobId})
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                aria-label="Close details"
                onClick={() => setSelectedApp(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="drawer-body">
              <div className="card card-pad" style={{ background: 'var(--surface-subtle)' }}>
                <div className="form-grid" style={{ gap: '0.55rem' }}>
                  <div>
                    <div className="field-hint">Email</div>
                    <strong>{selectedApp.email}</strong>
                  </div>
                  <div>
                    <div className="field-hint">Masked Phone</div>
                    <strong>{selectedApp.phone}</strong>
                  </div>
                  <div>
                    <div className="field-hint">Job Location</div>
                    <strong>{selectedApp.jobLocation || 'Remote'}</strong>
                  </div>
                  <div>
                    <div className="field-hint">Submitted</div>
                    <strong>{formatDateTime(selectedApp.createdAt)}</strong>
                  </div>
                </div>
                <div style={{ marginTop: '0.75rem' }}>
                  <a
                    href={selectedApp.resumeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-sm btn-soft-primary"
                  >
                    <ExternalLink size={14} />
                    Open Resume URL ({selectedApp.resumeUrl})
                  </a>
                </div>
              </div>

              <div className="card card-pad">
                <h3 style={{ margin: '0 0 0.5rem', fontSize: '1rem' }}>Cover Letter</h3>
                <p style={{ margin: 0, whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>
                  {selectedApp.coverLetter}
                </p>
              </div>

              <div className="card card-pad">
                <h3 style={{ margin: '0 0 0.75rem', fontSize: '1rem' }}>
                  Update Application Status
                </h3>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleStatusUpdate(
                      selectedApp.id,
                      detailStatus,
                      detailActor,
                      detailNote
                    );
                  }}
                >
                  <div className="form-grid">
                    <div className="form-field">
                      <label className="form-label" htmlFor="detailStatusSelect">
                        Status
                      </label>
                      <select
                        id="detailStatusSelect"
                        className="select"
                        value={detailStatus}
                        onChange={(e) => setDetailStatus(e.target.value)}
                      >
                        {APPLICATION_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="form-field">
                      <label className="form-label" htmlFor="detailActorInput">
                        Reviewer
                      </label>
                      <input
                        id="detailActorInput"
                        className="input"
                        value={detailActor}
                        onChange={(e) => setDetailActor(e.target.value)}
                      />
                    </div>
                    <div className="form-field full">
                      <label className="form-label" htmlFor="detailNoteInput">
                        Review Note (optional)
                      </label>
                      <input
                        id="detailNoteInput"
                        className="input"
                        value={detailNote}
                        onChange={(e) => setDetailNote(e.target.value)}
                        placeholder="Reason for shortlisting, selection, or rejection..."
                      />
                    </div>
                  </div>
                  <div style={{ marginTop: '0.75rem', display: 'flex', justifyContent: 'flex-end' }}>
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={busyId === selectedApp.id}
                    >
                      <CheckCircle2 size={15} />
                      {busyId === selectedApp.id ? 'Updating...' : 'Update Status'}
                    </button>
                  </div>
                </form>
              </div>

              <div className="card card-pad">
                <h3 style={{ margin: '0 0 0.75rem', fontSize: '1rem' }}>
                  Status Audit History
                </h3>
                <div className="timeline">
                  {(selectedApp.statusHistory || []).map((evt, idx) => (
                    <div key={`${evt.changedAt}-${idx}`} className="timeline-item">
                      <div className="timeline-dot" />
                      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                        <StatusBadge status={evt.status} />
                        <span className="field-hint">
                          by {evt.actor} · {formatDateTime(evt.changedAt)}
                        </span>
                      </div>
                      {evt.note && (
                        <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>
                          {evt.note}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

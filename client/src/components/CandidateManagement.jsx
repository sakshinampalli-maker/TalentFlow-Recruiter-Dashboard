import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Eye,
  FilePlus2,
  Kanban,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { api } from '../api.js';
import { APPLICATION_STATUSES } from '../services/validation.js';
import { formatDate, formatDateTime, getInitials } from '../utils/format.js';

function StatusBadge({ status }) {
  return (
    <span className={`stage-badge status-${status || 'Pending'}`}>
      {status || 'Pending'}
    </span>
  );
}

export function CandidateManagement({
  applications = [],
  candidates = [],
  jobs = [],
  loading = false,
  initialStatusFilter = 'All',
  initialInspectAppId = null,
  onClearInitialInspect,
  onApplicationUpdated,
  onReload,
  onNavigateToApply,
  onOpenPipelineCandidate,
  notify,
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(initialStatusFilter || 'All');
  const [jobFilter, setJobFilter] = useState('All');
  const [sortBy, setSortBy] = useState('newest');
  const [busyId, setBusyId] = useState('');
  const [errorBanner, setErrorBanner] = useState('');

  const [selectedApp, setSelectedApp] = useState(null);
  const [linkedCandidate, setLinkedCandidate] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [detailActor, setDetailActor] = useState('Priya Menon (Recruiter)');
  const [detailNote, setDetailNote] = useState('');
  const [detailStatus, setDetailStatus] = useState('Pending');

  useEffect(() => {
    if (initialStatusFilter) {
      setStatusFilter(initialStatusFilter);
    }
  }, [initialStatusFilter]);

  useEffect(() => {
    if (initialInspectAppId) {
      handleInspect(initialInspectAppId);
      onClearInitialInspect?.();
    }
  }, [initialInspectAppId]);

  const metrics = useMemo(() => {
    return {
      All: applications.length,
      Pending: applications.filter((a) => a.status === 'Pending').length,
      Shortlisted: applications.filter((a) => a.status === 'Shortlisted').length,
      Rejected: applications.filter((a) => a.status === 'Rejected').length,
      Selected: applications.filter((a) => a.status === 'Selected').length,
    };
  }, [applications]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = applications.filter((app) => {
      if (statusFilter !== 'All' && app.status !== statusFilter) return false;
      if (jobFilter !== 'All' && app.jobId !== jobFilter) return false;
      if (!q) return true;
      return (
        app.id.toLowerCase().includes(q) ||
        (app.candidateId && app.candidateId.toLowerCase().includes(q)) ||
        app.fullName.toLowerCase().includes(q) ||
        app.email.toLowerCase().includes(q) ||
        (app.jobTitle && app.jobTitle.toLowerCase().includes(q)) ||
        (app.jobDepartment && app.jobDepartment.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'oldest') {
        return new Date(a.createdAt) - new Date(b.createdAt);
      }
      if (sortBy === 'name') {
        return a.fullName.localeCompare(b.fullName);
      }
      return new Date(b.createdAt) - new Date(a.createdAt);
    });
  }, [applications, search, statusFilter, jobFilter, sortBy]);

  async function handleStatusUpdate(appId, nextStatus, actor = 'Priya Menon (Recruiter)', note = '') {
    setBusyId(appId);
    setErrorBanner('');
    setDetailError('');
    try {
      const updated = await api.updateApplicationStatus(appId, {
        status: nextStatus,
        actor,
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      await onApplicationUpdated?.(updated);
      if (selectedApp?.id === appId) {
        setSelectedApp(updated);
        setDetailStatus(updated.status);
        setDetailNote('');
        if (updated.candidateId) {
          try {
            const cand = await api.getCandidate(updated.candidateId);
            setLinkedCandidate(cand);
          } catch {
            // Keep existing linkedCandidate
          }
        }
      }
      notify?.(`${updated.fullName} marked as ${updated.status}.`);
    } catch (err) {
      const msg = err.message || 'Failed to update application status.';
      setErrorBanner(msg);
      if (selectedApp?.id === appId) {
        setDetailError(msg);
      }
    } finally {
      setBusyId('');
    }
  }

  async function handleInspect(appId) {
    setDetailLoading(true);
    setDetailError('');
    setErrorBanner('');
    try {
      const freshApp = await api.getApplication(appId);
      setSelectedApp(freshApp);
      setDetailStatus(freshApp.status);
      setDetailNote('');

      if (freshApp.candidateId) {
        try {
          const cand = await api.getCandidate(freshApp.candidateId);
          setLinkedCandidate(cand);
        } catch {
          const fallbackCand =
            candidates.find((c) => c.id === freshApp.candidateId) || null;
          setLinkedCandidate(fallbackCand);
        }
      } else {
        setLinkedCandidate(null);
      }
    } catch (err) {
      setErrorBanner(err.message || 'Unable to load candidate application details.');
    } finally {
      setDetailLoading(false);
    }
  }

  function clearFilters() {
    setSearch('');
    setStatusFilter('All');
    setJobFilter('All');
    setSortBy('newest');
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Candidate Management</h1>
          <p className="page-subtitle">
            View all candidate applications, inspect profiles &amp; resumes, filter applicants, and manage hiring status.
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
            onClick={() => onNavigateToApply?.()}
          >
            <FilePlus2 size={15} />
            New Application
          </button>
        </div>
      </div>

      {/* Status Filter Pills */}
      <div className="filter-pills-row" role="tablist" aria-label="Filter by application status">
        {['All', 'Pending', 'Shortlisted', 'Rejected', 'Selected'].map((st) => (
          <button
            key={st}
            type="button"
            role="tab"
            aria-selected={statusFilter === st}
            className={`filter-pill ${statusFilter === st ? 'active' : ''}`}
            onClick={() => setStatusFilter(st)}
          >
            <span>{st}</span>
            <span className="pill-count">{metrics[st] ?? 0}</span>
          </button>
        ))}
      </div>

      {errorBanner && (
        <div className="alert alert-error" style={{ marginBottom: '1rem' }}>
          <AlertCircle size={18} />
          <span style={{ flex: 1 }}>{errorBanner}</span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setErrorBanner('')}
          >
            Dismiss
          </button>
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
                aria-label="Search candidates"
                placeholder="Search candidate name, email, job, or ID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              aria-label="Filter by job posting"
              className="select"
              style={{ width: 'auto', minWidth: 190 }}
              value={jobFilter}
              onChange={(e) => setJobFilter(e.target.value)}
            >
              <option value="All">All Job Postings</option>
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort candidates"
              className="select"
              style={{ width: 'auto', minWidth: 150 }}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="name">Name (A–Z)</option>
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            {(search || statusFilter !== 'All' || jobFilter !== 'All') && (
              <button type="button" className="btn btn-sm" onClick={clearFilters}>
                Clear Filters
              </button>
            )}
            <span className="field-hint">
              Showing {filtered.length} of {applications.length}
            </span>
          </div>
        </div>
      </div>

      {/* Candidate Applications Table */}
      {loading && applications.length === 0 ? (
        <div className="card card-pad empty-state">
          Loading candidate applications...
        </div>
      ) : filtered.length === 0 ? (
        <div className="card card-pad empty-state">
          <strong>No matching candidate applications found.</strong>
          <p className="field-hint" style={{ margin: '0.35rem 0 0.85rem' }}>
            {applications.length === 0
              ? 'No applications have been submitted yet.'
              : 'Try clearing your search or status filters.'}
          </p>
          {applications.length > 0 ? (
            <button type="button" className="btn btn-sm" onClick={clearFilters}>
              Reset Filters
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => onNavigateToApply?.()}
            >
              Submit First Application
            </button>
          )}
        </div>
      ) : (
        <div className="card">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Candidate</th>
                  <th>Email &amp; Contact</th>
                  <th>Applied Job</th>
                  <th>Application Date</th>
                  <th>Status</th>
                  <th>Manage Status</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((app) => {
                  const isBusy = busyId === app.id;
                  return (
                    <tr key={app.id}>
                      <td>
                        <div className="table-candidate-cell">
                          <span className="avatar-badge" aria-hidden="true">
                            {getInitials(app.fullName)}
                          </span>
                          <div>
                            <div style={{ fontWeight: 600 }}>{app.fullName}</div>
                            <div className="field-hint">{app.id}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 500 }}>{app.email}</div>
                        <div className="field-hint">{app.phone}</div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{app.jobTitle}</div>
                        <div className="field-hint">
                          {app.jobDepartment}
                          {app.jobLocation ? ` · ${app.jobLocation}` : ''}
                        </div>
                      </td>
                      <td>
                        <div>{formatDate(app.createdAt)}</div>
                        <div className="field-hint">
                          Updated {formatDate(app.updatedAt)}
                        </div>
                      </td>
                      <td>
                        <StatusBadge status={app.status} />
                      </td>
                      <td>
                        <div className="status-action-group">
                          <select
                            aria-label={`Change status for ${app.fullName}`}
                            className="select select-compact"
                            value={app.status}
                            disabled={isBusy}
                            onChange={(e) =>
                              handleStatusUpdate(app.id, e.target.value)
                            }
                          >
                            {APPLICATION_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                          {app.status !== 'Shortlisted' && (
                            <button
                              type="button"
                              className="btn btn-sm btn-soft-primary"
                              disabled={isBusy}
                              onClick={() =>
                                handleStatusUpdate(app.id, 'Shortlisted')
                              }
                            >
                              Shortlist
                            </button>
                          )}
                          {app.status !== 'Rejected' && (
                            <button
                              type="button"
                              className="btn btn-sm btn-soft-danger"
                              disabled={isBusy}
                              onClick={() =>
                                handleStatusUpdate(app.id, 'Rejected')
                              }
                            >
                              Reject
                            </button>
                          )}
                        </div>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={detailLoading}
                          onClick={() => handleInspect(app.id)}
                        >
                          <Eye size={14} />
                          View Details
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

      {/* Candidate Details Drawer */}
      {selectedApp && (
        <div
          className="drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Candidate details for ${selectedApp.fullName}`}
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
                  {selectedApp.id}
                  {selectedApp.candidateId ? ` · ${selectedApp.candidateId}` : ''} ·{' '}
                  {selectedApp.jobTitle} ({selectedApp.jobId})
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                aria-label="Close candidate details"
                onClick={() => setSelectedApp(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="drawer-body">
              {detailError && (
                <div className="alert alert-error">
                  <AlertCircle size={16} />
                  <span>{detailError}</span>
                </div>
              )}

              {/* Candidate Contact & Applied Role */}
              <div className="card card-pad" style={{ background: 'var(--surface-subtle)' }}>
                <div className="form-grid" style={{ gap: '0.65rem' }}>
                  <div>
                    <div className="field-hint">Email Address</div>
                    <strong>{selectedApp.email}</strong>
                  </div>
                  <div>
                    <div className="field-hint">Contact Phone</div>
                    <strong>{selectedApp.phone}</strong>
                  </div>
                  <div>
                    <div className="field-hint">Applied Role</div>
                    <strong>{selectedApp.jobTitle}</strong>
                    <div className="field-hint">
                      {selectedApp.jobDepartment} · {selectedApp.jobLocation || 'Remote'}
                    </div>
                  </div>
                  <div>
                    <div className="field-hint">Application Date</div>
                    <strong>{formatDateTime(selectedApp.createdAt)}</strong>
                  </div>
                </div>

                <div style={{ marginTop: '0.85rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <a
                    href={selectedApp.resumeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-sm btn-soft-primary"
                  >
                    <ExternalLink size={14} />
                    View Resume
                  </a>
                  {linkedCandidate && onOpenPipelineCandidate && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        const target = linkedCandidate;
                        setSelectedApp(null);
                        onOpenPipelineCandidate(target);
                      }}
                    >
                      <Kanban size={14} />
                      Open Full Pipeline Workflow
                    </button>
                  )}
                </div>
              </div>

              {/* Linked Candidate Qualifications (if present) */}
              {linkedCandidate && (
                <div className="card card-pad">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
                    <h3 style={{ margin: 0, fontSize: '0.98rem' }}>Candidate Profile</h3>
                    <span className="stage-badge stage-Screening">
                      Skill Match: {linkedCandidate.skillMatch?.scorePercent ?? 0}%
                    </span>
                  </div>
                  <div className="form-grid" style={{ gap: '0.6rem', marginBottom: '0.75rem' }}>
                    <div>
                      <div className="field-hint">Current Role</div>
                      <strong>{linkedCandidate.currentRole}</strong>
                    </div>
                    <div>
                      <div className="field-hint">Experience</div>
                      <strong>{linkedCandidate.yearsExperience} years</strong>
                    </div>
                    <div>
                      <div className="field-hint">Education</div>
                      <strong>{linkedCandidate.education}</strong>
                    </div>
                    <div>
                      <div className="field-hint">Pipeline Stage</div>
                      <strong>{linkedCandidate.stage}</strong>
                    </div>
                  </div>
                  {Array.isArray(linkedCandidate.skills) && linkedCandidate.skills.length > 0 && (
                    <div>
                      <div className="field-hint" style={{ marginBottom: '0.35rem' }}>
                        Skills
                      </div>
                      <div className="tags-wrap">
                        {linkedCandidate.skills.map((skill) => {
                          const matched = linkedCandidate.skillMatch?.matchedSkills?.includes(skill);
                          return (
                            <span
                              key={skill}
                              className={`skill-chip ${matched ? 'matched' : ''}`}
                            >
                              {skill}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Cover Letter */}
              <div className="card card-pad">
                <h3 style={{ margin: '0 0 0.5rem', fontSize: '0.98rem' }}>
                  Cover Letter / Screening Note
                </h3>
                <p style={{ margin: 0, whiteSpace: 'pre-wrap', lineHeight: 1.55, fontSize: '0.9rem' }}>
                  {selectedApp.coverLetter}
                </p>
              </div>

              {/* Status Management Form */}
              <div className="card card-pad">
                <h3 style={{ margin: '0 0 0.75rem', fontSize: '0.98rem' }}>
                  Application Status Management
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
                      <label className="form-label" htmlFor="candMgmtStatus">
                        Status
                      </label>
                      <select
                        id="candMgmtStatus"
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
                      <label className="form-label" htmlFor="candMgmtActor">
                        Reviewer
                      </label>
                      <input
                        id="candMgmtActor"
                        className="input"
                        value={detailActor}
                        onChange={(e) => setDetailActor(e.target.value)}
                      />
                    </div>
                    <div className="form-field full">
                      <label className="form-label" htmlFor="candMgmtNote">
                        Review Note (optional)
                      </label>
                      <input
                        id="candMgmtNote"
                        className="input"
                        value={detailNote}
                        onChange={(e) => setDetailNote(e.target.value)}
                        placeholder="Add shortlisting or rejection feedback..."
                      />
                    </div>
                  </div>
                  <div style={{ marginTop: '0.75rem', display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={busyId === selectedApp.id}
                    >
                      <CheckCircle2 size={15} />
                      {busyId === selectedApp.id ? 'Saving...' : 'Update Status'}
                    </button>
                  </div>
                </form>
              </div>

              {/* Status Audit History */}
              <div className="card card-pad">
                <h3 style={{ margin: '0 0 0.75rem', fontSize: '0.98rem' }}>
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

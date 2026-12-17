import React, { useMemo } from 'react';
import {
  ArrowRight,
  Briefcase,
  Eye,
  FilePlus2,
  FileText,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { formatDate, getInitials } from '../utils/format.js';

function AppStatusBadge({ status }) {
  return (
    <span className={`stage-badge status-${status || 'Pending'}`}>
      {status || 'Pending'}
    </span>
  );
}

function JobStatusBadge({ status }) {
  const safe = status || 'Open';
  return <span className={`stage-badge job-status-${safe}`}>{safe}</span>;
}

export function DashboardOverview({
  summary,
  candidates = [],
  jobs = [],
  applications = [],
  loading = false,
  onReload,
  onNavigate,
  onInspectApplication,
  onCreateJob,
  onEditJob,
}) {
  const metrics = useMemo(() => {
    if (summary?.metrics) return summary.metrics;
    return {
      totalCandidates: candidates.length,
      totalJobs: jobs.length,
      openJobs: jobs.filter((j) => (j.status || 'Open') === 'Open').length,
      pausedJobs: jobs.filter((j) => j.status === 'Paused').length,
      closedJobs: jobs.filter((j) => j.status === 'Closed').length,
      totalApplications: applications.length,
      pendingApplications: applications.filter((a) => a.status === 'Pending').length,
      shortlistedCandidates: applications.filter((a) => a.status === 'Shortlisted').length,
      selectedApplications: applications.filter((a) => a.status === 'Selected').length,
      rejectedApplications: applications.filter((a) => a.status === 'Rejected').length,
    };
  }, [summary, candidates, jobs, applications]);

  const recentApplications = useMemo(() => {
    if (Array.isArray(summary?.recentApplications) && summary.recentApplications.length > 0) {
      return summary.recentApplications.slice(0, 5);
    }
    return [...applications]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 5);
  }, [summary, applications]);

  const recentJobs = useMemo(() => {
    if (Array.isArray(summary?.recentJobs) && summary.recentJobs.length > 0) {
      return summary.recentJobs.slice(0, 5);
    }
    return [...jobs]
      .sort((a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0))
      .slice(0, 5);
  }, [summary, jobs]);

  const statusBreakdown = useMemo(() => {
    const total = Math.max(metrics.totalApplications, 1);
    return [
      {
        label: 'Pending',
        count: metrics.pendingApplications,
        pct: Math.round((metrics.pendingApplications / total) * 100),
        color: '#d97706',
      },
      {
        label: 'Shortlisted',
        count: metrics.shortlistedCandidates,
        pct: Math.round((metrics.shortlistedCandidates / total) * 100),
        color: '#0284c7',
      },
      {
        label: 'Selected',
        count: metrics.selectedApplications,
        pct: Math.round((metrics.selectedApplications / total) * 100),
        color: '#059669',
      },
      {
        label: 'Rejected',
        count: metrics.rejectedApplications,
        pct: Math.round((metrics.rejectedApplications / total) * 100),
        color: '#dc2626',
      },
    ];
  }, [metrics]);

  return (
    <div className="dashboard-overview">
      <div className="page-header">
        <div>
          <h1 className="page-title">Recruiter Dashboard Overview</h1>
          <p className="page-subtitle">
            Live snapshot of candidates, job requisitions, applications, and hiring pipeline velocity.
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
            className="btn"
            onClick={() => onNavigate?.('apply')}
          >
            <FilePlus2 size={15} />
            Submit Application
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onCreateJob?.()}
          >
            <Plus size={15} />
            Create Job
          </button>
        </div>
      </div>

      {/* 5 Summary Cards */}
      <section aria-label="Dashboard Summary Metrics" className="summary-grid-5">
        <button
          type="button"
          className="summary-card"
          onClick={() => onNavigate?.('pipeline')}
        >
          <div className="summary-card-top">
            <span className="summary-label">Total Candidates</span>
            <span className="summary-icon icon-blue" aria-hidden="true">
              <Users size={18} />
            </span>
          </div>
          <div className="summary-value">{metrics.totalCandidates}</div>
          <div className="summary-sub">Active in candidate workflow</div>
        </button>

        <button
          type="button"
          className="summary-card"
          onClick={() => onNavigate?.('jobs')}
        >
          <div className="summary-card-top">
            <span className="summary-label">Total Job Postings</span>
            <span className="summary-icon icon-indigo" aria-hidden="true">
              <Briefcase size={18} />
            </span>
          </div>
          <div className="summary-value">{metrics.totalJobs}</div>
          <div className="summary-sub">
            {metrics.openJobs} Open · {metrics.pausedJobs} Paused · {metrics.closedJobs} Closed
          </div>
        </button>

        <button
          type="button"
          className="summary-card"
          onClick={() => onNavigate?.('candidates')}
        >
          <div className="summary-card-top">
            <span className="summary-label">Total Applications</span>
            <span className="summary-icon icon-amber" aria-hidden="true">
              <FileText size={18} />
            </span>
          </div>
          <div className="summary-value">{metrics.totalApplications}</div>
          <div className="summary-sub">
            {metrics.pendingApplications} awaiting review
          </div>
        </button>

        <button
          type="button"
          className="summary-card"
          onClick={() => onNavigate?.('candidates', { status: 'Shortlisted' })}
        >
          <div className="summary-card-top">
            <span className="summary-label">Shortlisted Candidates</span>
            <span className="summary-icon icon-emerald" aria-hidden="true">
              <UserCheck size={18} />
            </span>
          </div>
          <div className="summary-value">{metrics.shortlistedCandidates}</div>
          <div className="summary-sub">
            {metrics.selectedApplications} selected for offer
          </div>
        </button>

        <button
          type="button"
          className="summary-card"
          onClick={() => onNavigate?.('candidates', { status: 'Rejected' })}
        >
          <div className="summary-card-top">
            <span className="summary-label">Rejected Applications</span>
            <span className="summary-icon icon-rose" aria-hidden="true">
              <UserX size={18} />
            </span>
          </div>
          <div className="summary-value">{metrics.rejectedApplications}</div>
          <div className="summary-sub">Closed with documented status</div>
        </button>
      </section>

      {/* Application Funnel Distribution */}
      <section className="card card-pad" style={{ marginBottom: '1.25rem' }}>
        <div className="section-card-header" style={{ marginBottom: '0.85rem' }}>
          <div>
            <h2 className="section-title">Application Status Breakdown</h2>
            <p className="field-hint" style={{ margin: 0 }}>
              Real-time conversion across {metrics.totalApplications} submitted applications
            </p>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onNavigate?.('candidates')}
          >
            Manage Applications <ArrowRight size={14} />
          </button>
        </div>

        <div className="breakdown-grid">
          {statusBreakdown.map((item) => (
            <div key={item.label} className="breakdown-item">
              <div className="breakdown-row">
                <span className="breakdown-label">{item.label}</span>
                <span className="breakdown-count">
                  {item.count} <span className="field-hint">({item.pct}%)</span>
                </span>
              </div>
              <div className="progress-track" aria-hidden="true">
                <div
                  className="progress-fill"
                  style={{ width: `${item.pct}%`, backgroundColor: item.color }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Two-Column Recent Sections */}
      <div className="overview-columns">
        {/* Recent Applications Section */}
        <section className="card" aria-label="Recent Applications">
          <div className="section-card-header card-pad-header">
            <div>
              <h2 className="section-title">Recent Applications</h2>
              <p className="field-hint" style={{ margin: 0 }}>
                Latest candidate submissions &amp; status updates
              </p>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-soft-primary"
              onClick={() => onNavigate?.('candidates')}
            >
              View All <ArrowRight size={14} />
            </button>
          </div>

          {recentApplications.length === 0 ? (
            <div className="empty-state">
              <p style={{ margin: 0, fontWeight: 600 }}>No applications yet</p>
              <p className="field-hint" style={{ margin: '0.25rem 0 0.75rem' }}>
                Submit an application via the 5-Step Wizard or load sample data.
              </p>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => onNavigate?.('apply')}
              >
                Open Apply Wizard
              </button>
            </div>
          ) : (
            <div className="recent-list">
              {recentApplications.map((app) => (
                <div key={app.id} className="recent-row">
                  <div className="recent-row-main">
                    <div className="avatar-badge" aria-hidden="true">
                      {getInitials(app.fullName)}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div className="recent-title">{app.fullName}</div>
                      <div className="recent-meta">
                        {app.jobTitle} · {app.email}
                      </div>
                      <div className="recent-date">
                        Applied {formatDate(app.createdAt)} · {app.id}
                      </div>
                    </div>
                  </div>
                  <div className="recent-row-actions">
                    <AppStatusBadge status={app.status} />
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => onInspectApplication?.(app)}
                    >
                      <Eye size={14} />
                      Inspect
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Job Postings Section */}
        <section className="card" aria-label="Recent Job Postings">
          <div className="section-card-header card-pad-header">
            <div>
              <h2 className="section-title">Recent Job Postings</h2>
              <p className="field-hint" style={{ margin: 0 }}>
                Active and recently updated requisitions
              </p>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-soft-primary"
              onClick={() => onNavigate?.('jobs')}
            >
              Manage Jobs <ArrowRight size={14} />
            </button>
          </div>

          {recentJobs.length === 0 ? (
            <div className="empty-state">
              <p style={{ margin: 0, fontWeight: 600 }}>No job postings found</p>
              <p className="field-hint" style={{ margin: '0.25rem 0 0.75rem' }}>
                Create your first job posting to start receiving applications.
              </p>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => onCreateJob?.()}
              >
                <Plus size={14} />
                Create Job
              </button>
            </div>
          ) : (
            <div className="recent-list">
              {recentJobs.map((job) => (
                <div key={job.id} className="recent-row">
                  <div className="recent-row-main">
                    <div className="job-icon-badge" aria-hidden="true">
                      <Briefcase size={16} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div className="recent-title">{job.title}</div>
                      <div className="recent-meta">
                        {job.department} ·{' '}
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                          <MapPin size={12} /> {job.location}
                        </span>
                      </div>
                      <div className="recent-date">
                        {job.openings} opening{job.openings === 1 ? '' : 's'} ·{' '}
                        {job.applicationCount ?? 0} applicant
                        {(job.applicationCount ?? 0) === 1 ? '' : 's'}
                      </div>
                    </div>
                  </div>
                  <div className="recent-row-actions">
                    <JobStatusBadge status={job.status} />
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => onEditJob?.(job)}
                    >
                      <Pencil size={13} />
                      Edit
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

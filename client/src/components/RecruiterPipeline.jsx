import React, { useMemo, useState } from 'react';
import {
  Download,
  Kanban,
  Search,
  Table2,
  UserPlus,
} from 'lucide-react';
import { StageBadge } from './StageBadge.jsx';
import { formatDate, getInitials } from '../utils/format.js';

const ALL_STAGES = [
  'Applied',
  'Screening',
  'Interview',
  'Assessment',
  'Offer',
  'Hired',
  'Rejected',
  'Withdrawn',
];

export function RecruiterPipeline({
  candidates,
  jobs,
  onSelectCandidate,
  onNavigateToApply,
}) {
  const [viewMode, setViewMode] = useState('board');
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('All');
  const [jobFilter, setJobFilter] = useState('All');
  const [sourceFilter, setSourceFilter] = useState('All');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return candidates.filter((c) => {
      if (stageFilter !== 'All' && c.stage !== stageFilter) return false;
      if (jobFilter !== 'All' && c.jobId !== jobFilter) return false;
      if (sourceFilter !== 'All' && c.sourceDataset !== sourceFilter) return false;
      if (!q) return true;
      return (
        c.id.toLowerCase().includes(q) ||
        c.fullName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.jobTitle.toLowerCase().includes(q) ||
        c.skills.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [candidates, search, stageFilter, jobFilter, sourceFilter]);

  const metrics = useMemo(() => {
    const total = candidates.length;
    const active = candidates.filter((c) => !c.isTerminal).length;
    const interviewing = candidates.filter((c) =>
      ['Interview', 'Assessment'].includes(c.stage)
    ).length;
    const offersOrHired = candidates.filter((c) =>
      ['Offer', 'Hired'].includes(c.stage)
    ).length;
    return { total, active, interviewing, offersOrHired };
  }, [candidates]);

  const visibleStages = useMemo(() => {
    if (stageFilter === 'All') return ALL_STAGES;
    return [stageFilter];
  }, [stageFilter]);

  function exportJson() {
    const blob = new Blob([JSON.stringify(filtered, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `recruitment-pipeline-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Recruiter Hiring Pipeline</h1>
          <p className="page-subtitle">
            Review applications, enforce stage transitions, schedule interviews, and manage offers.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn" onClick={exportJson}>
            <Download size={16} />
            Export JSON
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={onNavigateToApply}
          >
            <UserPlus size={16} />
            New Application
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Total Candidates</div>
          <div className="kpi-value">{metrics.total}</div>
          <div className="kpi-sub">Across {jobs.length} open requisitions</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Active in Pipeline</div>
          <div className="kpi-value">{metrics.active}</div>
          <div className="kpi-sub">Applied through Offer stages</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Interview / Assessment</div>
          <div className="kpi-value">{metrics.interviewing}</div>
          <div className="kpi-sub">In active technical evaluation</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Offers & Hires</div>
          <div className="kpi-value">{metrics.offersOrHired}</div>
          <div className="kpi-sub">Extended or accepted offers</div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="card card-pad" style={{ marginBottom: '1rem' }}>
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <div className="toolbar-filters">
            <div className="search-box">
              <Search size={16} />
              <input
                type="search"
                className="input"
                placeholder="Search ID, name, skill, role..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              aria-label="Filter by stage"
              className="select"
              style={{ width: 'auto', minWidth: 150 }}
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
            >
              <option value="All">All Stages</option>
              {ALL_STAGES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by job"
              className="select"
              style={{ width: 'auto', minWidth: 185 }}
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

            <select
              aria-label="Filter by source dataset"
              className="select"
              style={{ width: 'auto', minWidth: 155 }}
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
            >
              <option value="All">All Sources</option>
              <option value="practice-data">Practice Data</option>
              <option value="mock-input">Mock Input</option>
              <option value="user-submitted">User Submitted</option>
            </select>
          </div>

          <div style={{ display: 'flex', gap: '0.35rem' }}>
            <button
              type="button"
              className={`btn btn-sm ${viewMode === 'board' ? 'btn-primary' : ''}`}
              onClick={() => setViewMode('board')}
            >
              <Kanban size={15} />
              Board
            </button>
            <button
              type="button"
              className={`btn btn-sm ${viewMode === 'table' ? 'btn-primary' : ''}`}
              onClick={() => setViewMode('table')}
            >
              <Table2 size={15} />
              Table
            </button>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="card card-pad" style={{ textAlign: 'center', padding: '2.5rem' }}>
          <strong>No matching candidates found.</strong>
          <p className="field-hint">
            Try clearing your filters or submit a new application.
          </p>
        </div>
      ) : viewMode === 'board' ? (
        <div className="kanban-board">
          {visibleStages.map((stage) => {
            const colItems = filtered.filter((c) => c.stage === stage);
            return (
              <div key={stage} className="kanban-col">
                <div className="kanban-col-header">
                  <StageBadge stage={stage} />
                  <span className="nav-count">{colItems.length}</span>
                </div>
                {colItems.length === 0 ? (
                  <div
                    className="field-hint"
                    style={{ textAlign: 'center', padding: '1rem 0' }}
                  >
                    No candidates
                  </div>
                ) : (
                  colItems.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className="candidate-card"
                      onClick={() => onSelectCandidate(c)}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          width: '100%',
                          gap: '0.4rem',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.5rem',
                          }}
                        >
                          <span
                            style={{
                              width: 28,
                              height: 28,
                              borderRadius: 8,
                              background: 'var(--primary-soft)',
                              color: 'var(--primary)',
                              display: 'grid',
                              placeItems: 'center',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                            }}
                          >
                            {getInitials(c.fullName)}
                          </span>
                          <strong style={{ fontSize: '0.9rem' }}>
                            {c.fullName}
                          </strong>
                        </div>
                        <span className="field-hint">
                          {c.skillMatch?.scorePercent ?? 0}%
                        </span>
                      </div>

                      <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                        {c.jobTitle}
                      </div>

                      <div className="tags-wrap">
                        {c.skills.slice(0, 3).map((s) => (
                          <span key={s} className="skill-chip">
                            {s}
                          </span>
                        ))}
                      </div>

                      <div
                        className="field-hint"
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          width: '100%',
                        }}
                      >
                        <span>{c.id}</span>
                        <span>{c.yearsExperience} yrs</span>
                      </div>
                    </button>
                  ))
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Candidate</th>
                <th>Role</th>
                <th>Stage</th>
                <th>Skill Match</th>
                <th>Experience</th>
                <th>Updated</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr key={c.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{c.fullName}</div>
                    <div className="field-hint">
                      {c.id} · {c.email}
                    </div>
                  </td>
                  <td>
                    <div>{c.jobTitle}</div>
                    <div className="field-hint">{c.location}</div>
                  </td>
                  <td>
                    <StageBadge stage={c.stage} />
                  </td>
                  <td>
                    <strong>{c.skillMatch?.scorePercent ?? 0}%</strong>
                  </td>
                  <td>{c.yearsExperience} yrs</td>
                  <td>{formatDate(c.updatedAt)}</td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-sm btn-soft-primary"
                      onClick={() => onSelectCandidate(c)}
                    >
                      Open Workflow
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

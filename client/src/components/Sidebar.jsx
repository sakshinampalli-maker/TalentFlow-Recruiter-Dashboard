import React from 'react';
import {
  Briefcase,
  Compass,
  Database,
  FilePlus2,
  Kanban,
  LayoutDashboard,
  Plus,
  Users,
  X,
} from 'lucide-react';

const RECRUITER_ITEMS = [
  { id: 'overview', label: 'Dashboard', icon: LayoutDashboard, path: '/dashboard' },
  { id: 'candidates', label: 'Candidates', icon: Users, path: '/candidates', badgeKey: 'applications' },
  { id: 'jobs', label: 'Job Postings', icon: Briefcase, path: '/jobs', badgeKey: 'jobs' },
  { id: 'pipeline', label: 'Hiring Pipeline', icon: Kanban, path: '/pipeline', badgeKey: 'candidates' },
];

const PORTAL_ITEMS = [
  { id: 'apply', label: 'Apply Wizard', icon: FilePlus2, path: '/apply' },
  { id: 'tracker', label: 'Track Application', icon: Compass, path: '/tracker' },
  { id: 'datasets', label: 'Datasets & Lab', icon: Database, path: '/datasets' },
];

export function Sidebar({
  activeTab,
  onNavigate,
  counts = {},
  transportMode = 'http',
  mobileOpen = false,
  onCloseMobile,
  onQuickCreateJob,
}) {
  function handleNavClick(id) {
    onNavigate(id);
    onCloseMobile?.();
  }

  return (
    <>
      {mobileOpen && (
        <div
          className="sidebar-backdrop"
          aria-hidden="true"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`saas-sidebar ${mobileOpen ? 'open' : ''}`}
        aria-label="Primary Sidebar Navigation"
      >
        <div className="sidebar-brand">
          <div className="brand-lockup">
            <div className="brand-mark" aria-hidden="true">
              TF
            </div>
            <div>
              <div className="sidebar-brand-title">TalentFlow</div>
              <div className="sidebar-brand-sub">Recruiter Portal</div>
            </div>
          </div>
          <button
            type="button"
            className="sidebar-close-btn"
            aria-label="Close navigation menu"
            onClick={onCloseMobile}
          >
            <X size={18} />
          </button>
        </div>

        <div className="sidebar-cta-wrap">
          <button
            type="button"
            className="btn btn-primary sidebar-cta"
            onClick={() => {
              onQuickCreateJob?.();
              onCloseMobile?.();
            }}
          >
            <Plus size={16} />
            Create Job Posting
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Recruiter Sections">
          <div className="sidebar-section-label">Recruiter Workspace</div>
          {RECRUITER_ITEMS.map((item) => {
            const Icon = item.icon;
            const badge = item.badgeKey ? counts[item.badgeKey] : null;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`sidebar-link ${isActive ? 'active' : ''}`}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => handleNavClick(item.id)}
              >
                <span className="sidebar-link-main">
                  <Icon size={17} />
                  <span>{item.label}</span>
                </span>
                {typeof badge === 'number' && (
                  <span className="sidebar-badge">{badge}</span>
                )}
              </button>
            );
          })}

          <div className="sidebar-section-label" style={{ marginTop: '1.15rem' }}>
            Candidate Portal &amp; Lab
          </div>
          {PORTAL_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`sidebar-link ${isActive ? 'active' : ''}`}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => handleNavClick(item.id)}
              >
                <span className="sidebar-link-main">
                  <Icon size={17} />
                  <span>{item.label}</span>
                </span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-status-pill">
            <span
              className={`status-dot ${transportMode === 'http' ? 'online' : 'local'}`}
              aria-hidden="true"
            />
            <div>
              <div className="sidebar-status-title">
                {transportMode === 'http' ? 'Express API Connected' : 'Local Demo Storage'}
              </div>
              <div className="sidebar-status-sub">
                {transportMode === 'http' ? 'Live JSON Persistence' : 'Browser Fallback Mode'}
              </div>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}

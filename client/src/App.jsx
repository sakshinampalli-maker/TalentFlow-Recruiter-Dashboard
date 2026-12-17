import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Menu,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { api } from './api.js';
import { ApplicationWizard } from './components/ApplicationWizard.jsx';
import { CandidateDrawer } from './components/CandidateDrawer.jsx';
import { CandidateManagement } from './components/CandidateManagement.jsx';
import { CandidateTracker } from './components/CandidateTracker.jsx';
import { DashboardOverview } from './components/DashboardOverview.jsx';
import { DatasetLab } from './components/DatasetLab.jsx';
import { JobFormModal } from './components/JobFormModal.jsx';
import { JobManagement } from './components/JobManagement.jsx';
import { RecruiterPipeline } from './components/RecruiterPipeline.jsx';
import { Sidebar } from './components/Sidebar.jsx';

const TAB_ROUTES = {
  overview: '/dashboard',
  candidates: '/candidates',
  jobs: '/jobs',
  pipeline: '/pipeline',
  apply: '/apply',
  tracker: '/tracker',
  datasets: '/datasets',
};

const TAB_TITLES = {
  overview: 'Dashboard Overview',
  candidates: 'Candidate Management',
  jobs: 'Job Management',
  pipeline: 'Hiring Pipeline',
  apply: 'Candidate Application Wizard',
  tracker: 'Track Application',
  datasets: 'Datasets & Lab',
};

function resolveTabFromPathname(pathname = '/') {
  const clean = pathname
    .replace(/^\/TalentFlow-Portal/i, '')
    .replace(/\/+$/, '')
    .toLowerCase();

  if (!clean || clean === '/' || clean === '/dashboard' || clean === '/overview') {
    return 'overview';
  }
  if (clean === '/candidates' || clean === '/applications') {
    return 'candidates';
  }
  if (clean === '/jobs') return 'jobs';
  if (clean === '/pipeline') return 'pipeline';
  if (clean === '/apply') return 'apply';
  if (clean === '/tracker') return 'tracker';
  if (clean === '/datasets') return 'datasets';
  return 'overview';
}

export function App() {
  const [activeTab, setActiveTab] = useState(() =>
    typeof window !== 'undefined'
      ? resolveTabFromPathname(window.location.pathname)
      : 'overview'
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [jobs, setJobs] = useState([]);
  const [candidates, setCandidates] = useState([]);
  const [applications, setApplications] = useState([]);
  const [summary, setSummary] = useState(null);
  const [datasets, setDatasets] = useState(null);
  const [transportMode, setTransportMode] = useState('http');

  const [selectedCandidateId, setSelectedCandidateId] = useState(null);
  const [candidateStatusFilter, setCandidateStatusFilter] = useState('All');
  const [inspectAppId, setInspectAppId] = useState(null);
  const [trackerQuery, setTrackerQuery] = useState('');

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [toast, setToast] = useState('');

  // Job CRUD Modal state
  const [jobModalOpen, setJobModalOpen] = useState(false);
  const [editingJob, setEditingJob] = useState(null);
  const [jobSaving, setJobSaving] = useState(false);
  const [jobServerError, setJobServerError] = useState('');
  const [jobFieldErrors, setJobFieldErrors] = useState({});
  const [jobActionError, setJobActionError] = useState('');
  const [deletingJobId, setDeletingJobId] = useState('');

  const notify = useCallback((msg) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(''), 3800);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    function onPopState() {
      setActiveTab(resolveTabFromPathname(window.location.pathname));
    }
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateTo = useCallback((tabId, options = {}) => {
    const validTab = TAB_ROUTES[tabId] ? tabId : 'overview';
    if (options.status) {
      setCandidateStatusFilter(options.status);
    } else if (validTab === 'candidates' && options.resetStatus) {
      setCandidateStatusFilter('All');
    }
    if (options.inspectAppId) {
      setInspectAppId(options.inspectAppId);
    }
    setActiveTab(validTab);
    if (typeof window !== 'undefined') {
      const basePrefix = window.location.pathname.startsWith('/TalentFlow-Portal')
        ? '/TalentFlow-Portal'
        : '';
      const nextUrl = `${basePrefix}${TAB_ROUTES[validTab]}`;
      if (window.location.pathname !== nextUrl) {
        window.history.pushState({ tab: validTab }, '', nextUrl);
      }
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [mode, jobsRes, candRes, appsRes, dsRes, summaryRes] = await Promise.all([
        api.getTransportMode(),
        api.getJobs(),
        api.getCandidates(),
        api.getApplications(),
        api.getDatasets(),
        api.getDashboardSummary(),
      ]);
      setTransportMode(mode);
      setJobs(jobsRes);
      setCandidates(candRes);
      setApplications(appsRes);
      setDatasets(dsRes);
      setSummary(summaryRes);
    } catch (err) {
      setLoadError(
        err.message || 'Unable to load TalentFlow Recruitment Portal data.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const refreshSummaryAndJobs = useCallback(async () => {
    try {
      const [jobsRes, summaryRes] = await Promise.all([
        api.getJobs(),
        api.getDashboardSummary(),
      ]);
      setJobs(jobsRes);
      setSummary(summaryRes);
    } catch {
      // Fallback silently; loadAll handles critical errors
    }
  }, []);

  const selectedCandidate =
    candidates.find((c) => c.id === selectedCandidateId) || null;

  const openJobsForApply = useMemo(
    () =>
      jobs.filter(
        (j) => (j.status || 'Open') === 'Open' && Number(j.openings ?? 1) > 0
      ),
    [jobs]
  );

  async function handleCandidateCreated(created) {
    await loadAll();
    notify(`Application ${created.id} submitted for ${created.jobTitle}.`);
  }

  async function handleApplicationUpdated(updatedApp) {
    setApplications((prev) =>
      prev.map((a) => (a.id === updatedApp.id ? updatedApp : a))
    );
    const [refreshedCands, summaryRes, jobsRes] = await Promise.all([
      api.getCandidates(),
      api.getDashboardSummary(),
      api.getJobs(),
    ]);
    setCandidates(refreshedCands);
    setSummary(summaryRes);
    setJobs(jobsRes);
  }

  async function handleCandidateUpdated(updated) {
    setCandidates((prev) =>
      prev.map((c) => (c.id === updated.id ? updated : c))
    );
    const [refreshedApps, summaryRes, jobsRes] = await Promise.all([
      api.getApplications(),
      api.getDashboardSummary(),
      api.getJobs(),
    ]);
    setApplications(refreshedApps);
    setSummary(summaryRes);
    setJobs(jobsRes);
  }

  async function handleCandidateDeleted(deletedId) {
    setCandidates((prev) => prev.filter((c) => c.id !== deletedId));
    setApplications((prev) => prev.filter((a) => a.candidateId !== deletedId));
    setSelectedCandidateId(null);
    await refreshSummaryAndJobs();
  }

  function openCreateJobModal() {
    setEditingJob(null);
    setJobServerError('');
    setJobFieldErrors({});
    setJobModalOpen(true);
  }

  function openEditJobModal(job) {
    setEditingJob(job);
    setJobServerError('');
    setJobFieldErrors({});
    setJobModalOpen(true);
  }

  async function handleSaveJob(payload, existingId = null) {
    setJobSaving(true);
    setJobServerError('');
    setJobFieldErrors({});
    try {
      if (existingId) {
        const updated = await api.updateJob(existingId, payload);
        notify(`Updated job posting "${updated.title}".`);
      } else {
        const created = await api.createJob(payload);
        notify(`Created job posting "${created.title}" (${created.id}).`);
      }
      setJobModalOpen(false);
      setEditingJob(null);
      await loadAll();
    } catch (err) {
      setJobServerError(err.message || 'Failed to save job posting.');
      setJobFieldErrors(err.errors || {});
    } finally {
      setJobSaving(false);
    }
  }

  async function handleQuickJobStatusChange(jobId, nextStatus) {
    setJobActionError('');
    try {
      const updated = await api.updateJob(jobId, { status: nextStatus });
      setJobs((prev) => prev.map((j) => (j.id === jobId ? updated : j)));
      const summaryRes = await api.getDashboardSummary();
      setSummary(summaryRes);
      notify(`Job "${updated.title}" status updated to ${updated.status}.`);
    } catch (err) {
      setJobActionError(err.message || 'Unable to update job status.');
    }
  }

  async function handleDeleteJob(jobId) {
    setDeletingJobId(jobId);
    setJobActionError('');
    try {
      await api.deleteJob(jobId);
      setJobs((prev) => prev.filter((j) => j.id !== jobId));
      const summaryRes = await api.getDashboardSummary();
      setSummary(summaryRes);
      notify(`Deleted job posting ${jobId}.`);
      return true;
    } catch (err) {
      setJobActionError(err.message || 'Failed to delete job posting.');
      return false;
    } finally {
      setDeletingJobId('');
    }
  }

  return (
    <div className="saas-shell">
      <Sidebar
        activeTab={activeTab}
        onNavigate={(tab) => navigateTo(tab, { resetStatus: true })}
        counts={{
          candidates: candidates.length,
          jobs: jobs.length,
          applications: applications.length,
        }}
        transportMode={transportMode}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onQuickCreateJob={openCreateJobModal}
      />

      <div className="saas-workspace">
        <header className="workspace-topbar">
          <div className="workspace-topbar-left">
            <button
              type="button"
              className="btn btn-sm mobile-menu-btn"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu size={18} />
            </button>
            <div>
              <div className="workspace-crumb">
                TalentFlow Portal · {TAB_TITLES[activeTab] || 'Dashboard'}
              </div>
            </div>
          </div>

          <div className="workspace-topbar-right">
            <span className={`transport-pill ${transportMode === 'http' ? 'online' : 'local'}`}>
              <span className="status-dot" aria-hidden="true" />
              {transportMode === 'http' ? 'Live API' : 'Local Demo'}
            </span>
            <button
              type="button"
              className="btn btn-sm"
              disabled={loading}
              onClick={loadAll}
            >
              <RefreshCw size={14} className={loading ? 'spin' : ''} />
              Sync
            </button>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={openCreateJobModal}
            >
              <Plus size={14} />
              Post Job
            </button>
          </div>
        </header>

        <main className="main-content">
          {loadError && (
            <div className="alert alert-error" style={{ marginBottom: '1rem' }}>
              <AlertCircle size={18} />
              <div style={{ flex: 1 }}>{loadError}</div>
              <button type="button" className="btn btn-sm" onClick={loadAll}>
                <RefreshCw size={14} /> Retry
              </button>
            </div>
          )}

          {loading && candidates.length === 0 && applications.length === 0 && jobs.length === 0 ? (
            <div className="card card-pad" style={{ textAlign: 'center', padding: '3rem' }}>
              Loading TalentFlow Recruiter Dashboard...
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <DashboardOverview
                  summary={summary}
                  candidates={candidates}
                  jobs={jobs}
                  applications={applications}
                  loading={loading}
                  onReload={loadAll}
                  onNavigate={(tab, opts) => navigateTo(tab, opts)}
                  onInspectApplication={(app) =>
                    navigateTo('candidates', { inspectAppId: app.id })
                  }
                  onCreateJob={openCreateJobModal}
                  onEditJob={openEditJobModal}
                />
              )}

              {activeTab === 'candidates' && (
                <CandidateManagement
                  applications={applications}
                  candidates={candidates}
                  jobs={jobs}
                  loading={loading}
                  initialStatusFilter={candidateStatusFilter}
                  initialInspectAppId={inspectAppId}
                  onClearInitialInspect={() => setInspectAppId(null)}
                  onApplicationUpdated={handleApplicationUpdated}
                  onReload={loadAll}
                  onNavigateToApply={() => navigateTo('apply')}
                  onOpenPipelineCandidate={(c) => setSelectedCandidateId(c.id)}
                  notify={notify}
                />
              )}

              {activeTab === 'jobs' && (
                <JobManagement
                  jobs={jobs}
                  loading={loading}
                  deletingId={deletingJobId}
                  errorBanner={jobActionError}
                  onClearError={() => setJobActionError('')}
                  onReload={loadAll}
                  onCreateJob={openCreateJobModal}
                  onEditJob={openEditJobModal}
                  onDeleteJob={handleDeleteJob}
                  onQuickStatusChange={handleQuickJobStatusChange}
                />
              )}

              {activeTab === 'pipeline' && (
                <RecruiterPipeline
                  candidates={candidates}
                  jobs={jobs}
                  onSelectCandidate={(c) => setSelectedCandidateId(c.id)}
                  onNavigateToApply={() => navigateTo('apply')}
                />
              )}

              {activeTab === 'apply' && (
                <ApplicationWizard
                  jobs={openJobsForApply}
                  mockInputs={datasets?.mockInput?.validInputs || []}
                  onSubmitted={handleCandidateCreated}
                  onNavigateToApplications={() => navigateTo('candidates')}
                  onNavigateToTracker={(id) => {
                    setTrackerQuery(id);
                    navigateTo('tracker');
                  }}
                  onNavigateToPipeline={() => navigateTo('pipeline')}
                />
              )}

              {activeTab === 'tracker' && (
                <CandidateTracker
                  candidates={candidates}
                  initialQuery={trackerQuery}
                  onUpdated={handleCandidateUpdated}
                  notify={notify}
                />
              )}

              {activeTab === 'datasets' && (
                <DatasetLab
                  datasets={datasets}
                  candidates={candidates}
                  onReload={loadAll}
                  notify={notify}
                />
              )}
            </>
          )}
        </main>
      </div>

      <JobFormModal
        open={jobModalOpen}
        job={editingJob}
        saving={jobSaving}
        serverError={jobServerError}
        serverFieldErrors={jobFieldErrors}
        onClose={() => {
          if (!jobSaving) {
            setJobModalOpen(false);
            setEditingJob(null);
          }
        }}
        onSubmit={handleSaveJob}
      />

      <CandidateDrawer
        candidate={selectedCandidate}
        onClose={() => setSelectedCandidateId(null)}
        onUpdated={handleCandidateUpdated}
        onDeleted={handleCandidateDeleted}
        notify={notify}
      />

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

export default App;

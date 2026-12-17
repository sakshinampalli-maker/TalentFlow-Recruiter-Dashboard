import jobsData from './data/jobs.js';
import mockInputData from './data/mockInput.js';
import practiceData from './data/practiceData.js';
import {
  APPLICATION_STATUSES,
  EMPLOYMENT_TYPES,
  JOB_STATUSES,
  validateApplicationPayload,
  validateApplicationStatusPayload,
  validateCandidatePayload,
  validateEvaluationPayload,
  validateInterviewPayload,
  validateJobPayload,
  validateOfferPayload,
  validateStageTransition,
} from './services/validation.js';
import {
  ALLOWED_TRANSITIONS,
  STAGE_METADATA,
  TERMINAL_STAGES,
  WORKFLOW_STAGES,
  calculateSkillMatch,
  getAllowedTransitions,
} from './services/workflow.js';

const STORAGE_KEY = 'talentflow_candidates_v1';
const STORAGE_APPS_KEY = 'talentflow_applications_v1';
const STORAGE_JOBS_KEY = 'talentflow_jobs_v1';
let memoryFallback = null;
let memoryAppsFallback = null;
let memoryJobsFallback = null;

const API_BASE =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) ||
  '/api';
const FORCED_LOCAL_MODE =
  typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_MODE === 'local';

let resolvedTransportPromise = null;

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function makeError(message, status = 400, errors = {}) {
  const err = new Error(message);
  err.status = status;
  err.errors = errors;
  err.data = { error: message, errors };
  return err;
}

function maskPhone(phone = '') {
  const str = String(phone || '').trim();
  if (!str) return '';
  const digits = str.replace(/\D/g, '');
  if (digits.length <= 4) return '****';
  const last4 = digits.slice(-4);
  const prefixMatch = /^\+(\d{1,3})\s*/.exec(str);
  return prefixMatch ? `+${prefixMatch[1]} ******${last4}` : `******${last4}`;
}

function stageToApplicationStatus(stage) {
  if (stage === 'Offer' || stage === 'Hired') return 'Selected';
  if (stage === 'Interview' || stage === 'Assessment') return 'Shortlisted';
  if (stage === 'Rejected' || stage === 'Withdrawn') return 'Rejected';
  return 'Pending';
}

async function resolveTransport() {
  if (
    FORCED_LOCAL_MODE ||
    typeof window === 'undefined' ||
    typeof fetch !== 'function'
  ) {
    return 'local';
  }
  if (!resolvedTransportPromise) {
    resolvedTransportPromise = (async () => {
      try {
        const res = await fetch(`${API_BASE}/health`, {
          headers: { Accept: 'application/json' },
        });
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          const data = await res.json();
          if (data && data.status === 'ok') {
            return 'http';
          }
        }
      } catch {
        // Backend offline -> fallback to localStorage demo mode
      }
      return 'local';
    })();
  }
  return resolvedTransportPromise;
}

async function httpRequest(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  let data = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }

  if (!res.ok) {
    throw makeError(
      data?.error || `Request failed (${res.status})`,
      res.status,
      data?.errors || {}
    );
  }

  return data;
}

function getStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access restrictions
  }
  return null;
}

function generateSequentialId(existing, prefix) {
  let maxSeq = 1000;
  const regex = new RegExp(`^${prefix}-\\d{4}-(\\d+)$`);
  for (const item of existing) {
    const match = regex.exec(item.id || '');
    if (match) {
      const num = Number(match[1]);
      if (num > maxSeq) maxSeq = num;
    }
  }
  const year = new Date().getFullYear();
  return `${prefix}-${year}-${maxSeq + 1}`;
}

function buildSeedApplicationFromCandidate(candidate, id) {
  const createdAt = candidate.createdAt || new Date().toISOString();
  const updatedAt = candidate.updatedAt || createdAt;
  const status = stageToApplicationStatus(candidate.stage);
  const safeFileName = (candidate.resumeFileName || 'resume.pdf').replace(/\s+/g, '_');

  return {
    id,
    candidateId: candidate.id,
    jobId: candidate.jobId,
    fullName: candidate.fullName,
    email: String(candidate.email || '').trim().toLowerCase(),
    phone: candidate.phone,
    resumeUrl:
      candidate.resumeUrl ||
      `https://talentflow.local/resumes/${encodeURIComponent(safeFileName)}`,
    coverLetter:
      candidate.coverLetter ||
      candidate.screeningAnswer ||
      candidate.resumeSummary ||
      'Application submitted via TalentFlow Recruitment Portal.',
    status,
    sourceDataset: candidate.sourceDataset || 'practice-data',
    createdAt,
    updatedAt,
    statusHistory: [
      {
        status: 'Pending',
        changedAt: createdAt,
        actor: `${candidate.fullName} (Candidate)`,
        note: `Application submitted for ${candidate.jobId}.`,
      },
      ...(status !== 'Pending'
        ? [
            {
              status,
              changedAt: updatedAt,
              actor: 'Priya Menon (Recruiter)',
              note: `Synchronized initial status from pipeline stage "${candidate.stage}".`,
            },
          ]
        : []),
    ],
  };
}

function seedApplicationsFromCandidates(candidatesList) {
  const seeded = [];
  for (const c of candidatesList) {
    const appId = c.applicationId || generateSequentialId(seeded, 'APP');
    seeded.push(buildSeedApplicationFromCandidate(c, appId));
  }
  return seeded;
}

function readCandidates() {
  const storage = getStorage();
  if (storage) {
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Corrupted storage falls back to practice seed
    }
    const seed = clone(practiceData);
    storage.setItem(STORAGE_KEY, JSON.stringify(seed));
    return seed;
  }

  if (!memoryFallback) {
    memoryFallback = clone(practiceData);
  }
  return clone(memoryFallback);
}

function writeCandidates(candidates) {
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(candidates));
    } catch {
      memoryFallback = clone(candidates);
    }
  } else {
    memoryFallback = clone(candidates);
  }
  return candidates;
}

function readApplications() {
  const storage = getStorage();
  if (storage) {
    try {
      const raw = storage.getItem(STORAGE_APPS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Fallback to seeding from candidates
    }
    const seeded = seedApplicationsFromCandidates(readCandidates());
    storage.setItem(STORAGE_APPS_KEY, JSON.stringify(seeded));
    return seeded;
  }

  if (!memoryAppsFallback) {
    memoryAppsFallback = seedApplicationsFromCandidates(readCandidates());
  }
  return clone(memoryAppsFallback);
}

function writeApplications(applications) {
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(STORAGE_APPS_KEY, JSON.stringify(applications));
    } catch {
      memoryAppsFallback = clone(applications);
    }
  } else {
    memoryAppsFallback = clone(applications);
  }
  return applications;
}

function normalizeJobRecord(job, index = 0) {
  const openings =
    typeof job.openings === 'number' && !Number.isNaN(job.openings)
      ? job.openings
      : 1;
  const fallbackDate = new Date(
    Date.UTC(2026, 11, Math.max(1, 10 - index), 9, 0, 0)
  ).toISOString();
  const status = job.status || (openings > 0 ? 'Open' : 'Closed');

  return {
    ...job,
    employmentType: job.employmentType || 'Full-time',
    experienceRange: job.experienceRange || '2–5 years',
    salaryRange: job.salaryRange || { min: 1000000, max: 1800000, currency: 'INR' },
    openings,
    status,
    requiredSkills: Array.isArray(job.requiredSkills) ? job.requiredSkills : [],
    screeningQuestion:
      job.screeningQuestion ||
      'Tell us about a relevant project or problem you solved.',
    summary: job.summary || '',
    createdAt: job.createdAt || fallbackDate,
    updatedAt: job.updatedAt || job.createdAt || fallbackDate,
  };
}

function readJobs() {
  const storage = getStorage();
  if (storage) {
    try {
      const raw = storage.getItem(STORAGE_JOBS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.map((j, idx) => normalizeJobRecord(j, idx));
        }
      }
    } catch {
      // Fallback to seed jobsData
    }
    const seed = clone(jobsData).map((j, idx) => normalizeJobRecord(j, idx));
    storage.setItem(STORAGE_JOBS_KEY, JSON.stringify(seed));
    return seed;
  }

  if (!memoryJobsFallback) {
    memoryJobsFallback = clone(jobsData).map((j, idx) => normalizeJobRecord(j, idx));
  }
  return clone(memoryJobsFallback);
}

function writeJobs(jobs) {
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(STORAGE_JOBS_KEY, JSON.stringify(jobs));
    } catch {
      memoryJobsFallback = clone(jobs);
    }
  } else {
    memoryJobsFallback = clone(jobs);
  }
  return jobs;
}

function generateJobId(existing = [], department = '') {
  let maxNum = 100;
  for (const job of existing) {
    const match = /-(\d+)$/.exec(job.id || '');
    if (match) {
      const num = Number(match[1]);
      if (num > maxNum) maxNum = num;
    }
  }
  const code =
    String(department || 'GEN')
      .replace(/[^a-zA-Z]/g, '')
      .slice(0, 3)
      .toUpperCase() || 'GEN';
  return `JOB-${code}-${maxNum + 1}`;
}

function enrichJob(job, applications = []) {
  const jobApps = applications.filter((a) => a.jobId === job.id);
  return {
    ...clone(job),
    applicationCount: jobApps.length,
    pendingCount: jobApps.filter((a) => a.status === 'Pending').length,
    shortlistedCount: jobApps.filter((a) => a.status === 'Shortlisted').length,
  };
}

function normalizeSkillsList(rawSkills) {
  if (Array.isArray(rawSkills)) {
    return rawSkills.map((s) => String(s).trim()).filter(Boolean);
  }
  if (typeof rawSkills === 'string') {
    return rawSkills
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function buildJobRecord(payload, id, existing = null) {
  const now = new Date().toISOString();
  const statusInput =
    payload.status !== undefined && String(payload.status).trim() !== ''
      ? JOB_STATUSES.find(
          (s) => s.toLowerCase() === String(payload.status).trim().toLowerCase()
        ) || 'Open'
      : existing?.status || 'Open';

  const empInput =
    payload.employmentType !== undefined &&
    String(payload.employmentType).trim() !== ''
      ? EMPLOYMENT_TYPES.find(
          (t) =>
            t.toLowerCase() === String(payload.employmentType).trim().toLowerCase()
        ) || String(payload.employmentType).trim()
      : existing?.employmentType || 'Full-time';

  const rawSalary = payload.salaryRange || existing?.salaryRange || {};
  const minSal =
    rawSalary.min !== undefined && rawSalary.min !== '' && rawSalary.min !== null
      ? Number(rawSalary.min)
      : existing?.salaryRange?.min ?? 1000000;
  const maxSal =
    rawSalary.max !== undefined && rawSalary.max !== '' && rawSalary.max !== null
      ? Number(rawSalary.max)
      : existing?.salaryRange?.max ?? Math.max(minSal, 1600000);

  const openings =
    payload.openings !== undefined && payload.openings !== '' && payload.openings !== null
      ? Number(payload.openings)
      : existing?.openings ?? 1;

  return normalizeJobRecord({
    id,
    title: payload.title !== undefined ? String(payload.title).trim() : existing.title,
    department:
      payload.department !== undefined
        ? String(payload.department).trim()
        : existing.department,
    location:
      payload.location !== undefined
        ? String(payload.location).trim()
        : existing.location,
    employmentType: empInput,
    experienceRange:
      payload.experienceRange !== undefined
        ? String(payload.experienceRange).trim() || '2–5 years'
        : existing?.experienceRange || '2–5 years',
    salaryRange: {
      min: minSal,
      max: maxSal,
      currency:
        rawSalary.currency && String(rawSalary.currency).trim()
          ? String(rawSalary.currency).trim().toUpperCase()
          : 'INR',
    },
    openings,
    status: statusInput,
    requiredSkills:
      payload.requiredSkills !== undefined
        ? normalizeSkillsList(payload.requiredSkills)
        : existing?.requiredSkills || [],
    screeningQuestion:
      payload.screeningQuestion !== undefined
        ? String(payload.screeningQuestion).trim()
        : existing?.screeningQuestion ||
          'Tell us about a relevant project or problem you solved.',
    summary:
      payload.summary !== undefined
        ? String(payload.summary).trim()
        : existing?.summary || '',
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  });
}

function generateCandidateId(existing) {
  return generateSequentialId(existing, 'CAND');
}

function generateApplicationId(existing) {
  return generateSequentialId(existing, 'APP');
}

function enrichApplication(application, jobsList = readJobs()) {
  const job = jobsList.find((j) => j.id === application.jobId) || null;
  return {
    id: application.id,
    candidateId: application.candidateId,
    jobId: application.jobId,
    jobTitle: job ? job.title : application.jobTitleSnapshot || application.jobId,
    jobDepartment: job ? job.department : application.jobDepartmentSnapshot || 'General',
    jobLocation: job ? job.location : application.jobLocationSnapshot || '',
    employmentType: job ? job.employmentType : 'Full-time',
    fullName: application.fullName,
    email: application.email,
    phone: maskPhone(application.phone),
    resumeUrl: application.resumeUrl,
    coverLetter: application.coverLetter,
    status: application.status,
    statusHistory: clone(application.statusHistory || []),
    sourceDataset: application.sourceDataset || 'user-submitted',
    createdAt: application.createdAt,
    updatedAt: application.updatedAt,
  };
}

function enrichCandidate(candidate, jobsList = readJobs()) {
  const job = jobsList.find((j) => j.id === candidate.jobId) || null;
  const skillMatch = calculateSkillMatch(
    candidate.skills,
    job ? job.requiredSkills : []
  );

  return {
    ...clone(candidate),
    jobTitle: job ? job.title : candidate.jobId,
    jobDepartment: job ? job.department : 'General',
    jobLocation: job ? job.location : '',
    jobSalaryRange: job ? clone(job.salaryRange) : null,
    skillMatch,
    allowedTransitions: getAllowedTransitions(candidate.stage),
    isTerminal: TERMINAL_STAGES.has(candidate.stage),
  };
}

function buildCandidateRecord(payload, id, applicationId = null) {
  const now = new Date().toISOString();
  const safeFileName = payload.resumeFileName.trim().replace(/\s+/g, '_');
  return {
    id,
    ...(applicationId ? { applicationId } : {}),
    jobId: payload.jobId,
    fullName: payload.fullName.trim(),
    email: payload.email.trim().toLowerCase(),
    phone: payload.phone.trim(),
    location: payload.location.trim(),
    portfolioUrl: payload.portfolioUrl ? payload.portfolioUrl.trim() : '',
    linkedinUrl: payload.linkedinUrl ? payload.linkedinUrl.trim() : '',
    workAuthorization: payload.workAuthorization.trim(),
    noticePeriodDays: Number(payload.noticePeriodDays),
    yearsExperience: Number(payload.yearsExperience),
    currentRole: payload.currentRole.trim(),
    education: payload.education.trim(),
    skills: payload.skills.map((s) => String(s).trim()).filter(Boolean),
    resumeFileName: payload.resumeFileName.trim(),
    resumeUrl:
      payload.resumeUrl && String(payload.resumeUrl).trim()
        ? String(payload.resumeUrl).trim()
        : `https://talentflow.local/resumes/${encodeURIComponent(safeFileName)}`,
    resumeSummary: payload.resumeSummary.trim(),
    coverLetter:
      payload.coverLetter && String(payload.coverLetter).trim()
        ? String(payload.coverLetter).trim()
        : payload.screeningAnswer.trim(),
    screeningAnswer: payload.screeningAnswer.trim(),
    expectedSalaryMin: Number(payload.expectedSalaryMin),
    expectedSalaryMax: Number(payload.expectedSalaryMax),
    preferredInterviewSlot: payload.preferredInterviewSlot.trim(),
    declarationAccepted: true,
    stage: 'Applied',
    applicationStatus: 'Pending',
    sourceDataset: payload.sourceDataset || 'user-submitted',
    createdAt: now,
    updatedAt: now,
    interviews: [],
    evaluation: null,
    offer: null,
    timeline: [
      {
        id: `EVT-${Date.now()}`,
        stage: 'Applied',
        action: 'Application Submitted',
        actor: `${payload.fullName.trim()} (Candidate)`,
        note: `Submitted application for ${payload.jobId}.`,
        timestamp: now,
      },
    ],
  };
}

function buildApplicationRecord(payload, id, candidateId) {
  const now = new Date().toISOString();
  const fullName = payload.fullName.trim();
  const jobId = payload.jobId.trim();
  return {
    id,
    candidateId,
    jobId,
    fullName,
    email: payload.email.trim().toLowerCase(),
    phone: payload.phone.trim(),
    resumeUrl: payload.resumeUrl.trim(),
    coverLetter: payload.coverLetter.trim(),
    status: 'Pending',
    sourceDataset: payload.sourceDataset || 'user-submitted',
    createdAt: now,
    updatedAt: now,
    statusHistory: [
      {
        status: 'Pending',
        changedAt: now,
        actor: `${fullName} (Candidate)`,
        note: `Application submitted for ${jobId}.`,
      },
    ],
  };
}

function buildLinkedCandidateFromApplication(payload, candidateId, applicationId, job) {
  const now = new Date().toISOString();
  const fullName = payload.fullName.trim();
  const skills =
    Array.isArray(payload.skills) && payload.skills.length > 0
      ? payload.skills.map((s) => String(s).trim()).filter(Boolean)
      : job && Array.isArray(job.requiredSkills) && job.requiredSkills.length > 0
        ? [job.requiredSkills[0]]
        : ['Communication'];

  return {
    id: candidateId,
    applicationId,
    jobId: payload.jobId.trim(),
    fullName,
    email: payload.email.trim().toLowerCase(),
    phone: payload.phone.trim(),
    location: payload.location ? String(payload.location).trim() : 'Remote',
    portfolioUrl: payload.portfolioUrl ? String(payload.portfolioUrl).trim() : '',
    linkedinUrl: payload.linkedinUrl ? String(payload.linkedinUrl).trim() : '',
    workAuthorization: payload.workAuthorization
      ? String(payload.workAuthorization).trim()
      : 'Authorized to work without sponsorship',
    noticePeriodDays:
      payload.noticePeriodDays !== undefined && payload.noticePeriodDays !== ''
        ? Number(payload.noticePeriodDays)
        : 30,
    yearsExperience:
      payload.yearsExperience !== undefined && payload.yearsExperience !== ''
        ? Number(payload.yearsExperience)
        : 2,
    currentRole: payload.currentRole
      ? String(payload.currentRole).trim()
      : 'Applicant via Application API',
    education: payload.education ? String(payload.education).trim() : 'Not specified',
    skills,
    resumeFileName: payload.resumeFileName
      ? String(payload.resumeFileName).trim()
      : `${fullName.replace(/[^a-z0-9]+/gi, '_')}_Resume.pdf`,
    resumeUrl: payload.resumeUrl.trim(),
    resumeSummary: payload.resumeSummary
      ? String(payload.resumeSummary).trim()
      : payload.coverLetter.trim().slice(0, 300),
    coverLetter: payload.coverLetter.trim(),
    screeningAnswer: payload.screeningAnswer
      ? String(payload.screeningAnswer).trim()
      : payload.coverLetter.trim(),
    expectedSalaryMin:
      payload.expectedSalaryMin !== undefined && Number(payload.expectedSalaryMin) > 0
        ? Number(payload.expectedSalaryMin)
        : job?.salaryRange?.min || 1000000,
    expectedSalaryMax:
      payload.expectedSalaryMax !== undefined && Number(payload.expectedSalaryMax) > 0
        ? Number(payload.expectedSalaryMax)
        : job?.salaryRange?.max || 1500000,
    preferredInterviewSlot: payload.preferredInterviewSlot
      ? String(payload.preferredInterviewSlot).trim()
      : 'Flexible weekdays',
    declarationAccepted: true,
    stage: 'Applied',
    applicationStatus: 'Pending',
    sourceDataset: payload.sourceDataset || 'user-submitted',
    createdAt: now,
    updatedAt: now,
    interviews: [],
    evaluation: null,
    offer: null,
    timeline: [
      {
        id: `EVT-${Date.now()}`,
        stage: 'Applied',
        action: 'Application Submitted',
        actor: `${fullName} (Candidate)`,
        note: `Submitted application ${applicationId} for ${payload.jobId.trim()}.`,
        timestamp: now,
      },
    ],
  };
}

export const api = {
  async getTransportMode() {
    return resolveTransport();
  },

  async getHealth() {
    if ((await resolveTransport()) === 'http') {
      return httpRequest('/health');
    }
    const candidates = readCandidates();
    const applications = readApplications();
    const jobs = readJobs();
    return {
      status: 'ok',
      mode: 'frontend-local-demo',
      candidateCount: candidates.length,
      applicationCount: applications.length,
      jobCount: jobs.length,
      timestamp: new Date().toISOString(),
    };
  },

  async getDashboardSummary() {
    if ((await resolveTransport()) === 'http') {
      return httpRequest('/dashboard/summary');
    }
    const jobs = readJobs();
    const candidates = readCandidates();
    const applications = readApplications();

    const stageBreakdown = {};
    for (const stage of WORKFLOW_STAGES) {
      stageBreakdown[stage] = candidates.filter((c) => c.stage === stage).length;
    }

    const recentApplications = applications
      .map((a) => enrichApplication(a, jobs))
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 6);

    const recentJobs = jobs
      .map((j) => enrichJob(j, applications))
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
      .slice(0, 6);

    return {
      metrics: {
        totalCandidates: candidates.length,
        totalJobs: jobs.length,
        openJobs: jobs.filter((j) => j.status === 'Open').length,
        pausedJobs: jobs.filter((j) => j.status === 'Paused').length,
        closedJobs: jobs.filter((j) => j.status === 'Closed').length,
        totalApplications: applications.length,
        pendingApplications: applications.filter((a) => a.status === 'Pending').length,
        shortlistedCandidates: applications.filter((a) => a.status === 'Shortlisted').length,
        selectedApplications: applications.filter((a) => a.status === 'Selected').length,
        rejectedApplications: applications.filter((a) => a.status === 'Rejected').length,
      },
      stageBreakdown,
      recentApplications,
      recentJobs,
      timestamp: new Date().toISOString(),
    };
  },

  async getWorkflow() {
    if ((await resolveTransport()) === 'http') {
      return httpRequest('/workflow');
    }
    return {
      stages: WORKFLOW_STAGES,
      metadata: STAGE_METADATA,
      transitions: ALLOWED_TRANSITIONS,
    };
  },

  async getJobs(params = {}) {
    if ((await resolveTransport()) === 'http') {
      const qs = new URLSearchParams();
      if (params.status && params.status !== 'All') qs.set('status', params.status);
      if (params.department && params.department !== 'All') qs.set('department', params.department);
      if (params.search) qs.set('search', params.search);
      const query = qs.toString();
      return httpRequest(`/jobs${query ? `?${query}` : ''}`);
    }
    const applications = readApplications();
    let jobs = readJobs();
    const { status, department, search } = params;
    if (status && status !== 'All') {
      const normalized = JOB_STATUSES.find(
        (s) => s.toLowerCase() === String(status).trim().toLowerCase()
      );
      if (!normalized) {
        throw makeError(`Invalid job status filter "${status}".`, 400, {
          status: 'Invalid job status filter.',
        });
      }
      jobs = jobs.filter((j) => j.status === normalized);
    }
    if (department && department !== 'All') {
      const dept = String(department).trim().toLowerCase();
      jobs = jobs.filter((j) => j.department.toLowerCase() === dept);
    }
    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      jobs = jobs.filter(
        (j) =>
          j.id.toLowerCase().includes(q) ||
          j.title.toLowerCase().includes(q) ||
          j.department.toLowerCase().includes(q) ||
          j.location.toLowerCase().includes(q) ||
          (j.requiredSkills || []).some((s) => s.toLowerCase().includes(q))
      );
    }
    return jobs
      .map((j) => enrichJob(j, applications))
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  },

  async getJob(id) {
    if ((await resolveTransport()) === 'http') {
      return httpRequest(`/jobs/${encodeURIComponent(id)}`);
    }
    const jobs = readJobs();
    const targetId = String(id || '').trim().toLowerCase();
    const job = jobs.find((j) => j.id.toLowerCase() === targetId);
    if (!job) throw makeError('Job requisition not found.', 404);
    return enrichJob(job, readApplications());
  },

  async createJob(payload) {
    if ((await resolveTransport()) === 'http') {
      return httpRequest('/jobs', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }
    const validation = validateJobPayload(payload, { isUpdate: false });
    if (!validation.valid) {
      throw makeError(
        Object.values(validation.errors)[0] || 'Job validation failed.',
        400,
        validation.errors
      );
    }
    const jobs = readJobs();
    const newId = generateJobId(jobs, payload.department);
    const created = buildJobRecord(payload, newId);
    writeJobs([created, ...jobs]);
    return enrichJob(created, readApplications());
  },

  async updateJob(id, payload) {
    if ((await resolveTransport()) === 'http') {
      return httpRequest(`/jobs/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    }
    const jobs = readJobs();
    const targetId = String(id || '').trim().toLowerCase();
    const index = jobs.findIndex((j) => j.id.toLowerCase() === targetId);
    if (index === -1) throw makeError('Job requisition not found.', 404);

    const existing = jobs[index];
    const merged = {
      ...existing,
      ...payload,
      salaryRange: payload?.salaryRange
        ? { ...(existing.salaryRange || {}), ...payload.salaryRange }
        : existing.salaryRange,
    };
    const validation = validateJobPayload(merged, { isUpdate: true });
    if (!validation.valid) {
      throw makeError(
        Object.values(validation.errors)[0] || 'Job validation failed.',
        400,
        validation.errors
      );
    }
    const updated = buildJobRecord(merged, existing.id, existing);
    jobs[index] = updated;
    writeJobs(jobs);
    return enrichJob(updated, readApplications());
  },

  async deleteJob(id) {
    if ((await resolveTransport()) === 'http') {
      return httpRequest(`/jobs/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    }
    const jobs = readJobs();
    const targetId = String(id || '').trim().toLowerCase();
    const existing = jobs.find((j) => j.id.toLowerCase() === targetId);
    if (!existing) throw makeError('Job requisition not found.', 404);
    writeJobs(jobs.filter((j) => j.id.toLowerCase() !== targetId));
    return { deleted: true, id: existing.id };
  },

  // --- Application API ---

  async getApplications(params = {}) {
    if ((await resolveTransport()) === 'http') {
      const qs = new URLSearchParams();
      if (params.status && params.status !== 'All') qs.set('status', params.status);
      if (params.jobId && params.jobId !== 'All') qs.set('jobId', params.jobId);
      if (params.candidateId) qs.set('candidateId', params.candidateId);
      if (params.search) qs.set('search', params.search);
      const query = qs.toString();
      return httpRequest(`/applications${query ? `?${query}` : ''}`);
    }

    let applications = readApplications();
    const jobs = readJobs();
    const { status, jobId, candidateId, search } = params;

    if (status && status !== 'All') {
      const normalized = APPLICATION_STATUSES.find(
        (s) => s.toLowerCase() === String(status).trim().toLowerCase()
      );
      if (!normalized) {
        throw makeError(`Invalid status filter "${status}".`, 400, {
          status: 'Invalid status filter.',
        });
      }
      applications = applications.filter((a) => a.status === normalized);
    }
    if (jobId && jobId !== 'All') {
      applications = applications.filter((a) => a.jobId === jobId);
    }
    if (candidateId) {
      applications = applications.filter((a) => a.candidateId === candidateId);
    }
    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      applications = applications.filter((a) => {
        const job = jobs.find((j) => j.id === a.jobId);
        return (
          a.id.toLowerCase().includes(q) ||
          (a.candidateId && a.candidateId.toLowerCase().includes(q)) ||
          a.fullName.toLowerCase().includes(q) ||
          a.email.toLowerCase().includes(q) ||
          (job && job.title.toLowerCase().includes(q))
        );
      });
    }

    return applications
      .map((a) => enrichApplication(a))
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  },

  async getApplication(id) {
    if ((await resolveTransport()) === 'http') {
      return httpRequest(`/applications/${encodeURIComponent(id)}`);
    }
    const applications = readApplications();
    const targetId = String(id || '').trim().toLowerCase();
    const application = applications.find((a) => a.id.toLowerCase() === targetId);
    if (!application) {
      throw makeError('Application not found.', 404);
    }
    return enrichApplication(application);
  },

  async createApplication(payload) {
    if ((await resolveTransport()) === 'http') {
      return httpRequest('/applications', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }

    const applications = readApplications();
    const candidates = readCandidates();
    const jobs = readJobs();
    const validation = validateApplicationPayload(payload, jobs, {
      existingApplications: applications,
    });

    if (!validation.valid) {
      throw makeError(
        Object.values(validation.errors)[0] ||
          'Validation failed. Please review highlighted fields.',
        validation.statusCode || 400,
        validation.errors
      );
    }

    const job = jobs.find((j) => j.id === payload.jobId.trim());
    const appId = generateApplicationId(applications);
    const candidateId = generateCandidateId(candidates);

    const createdApp = buildApplicationRecord(payload, appId, candidateId);
    const createdCandidate = buildLinkedCandidateFromApplication(
      payload,
      candidateId,
      appId,
      job
    );

    writeApplications([createdApp, ...applications]);
    writeCandidates([createdCandidate, ...candidates]);
    return enrichApplication(createdApp);
  },

  async updateApplicationStatus(id, body) {
    if ((await resolveTransport()) === 'http') {
      return httpRequest(`/applications/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
    }

    const applications = readApplications();
    const targetId = String(id || '').trim().toLowerCase();
    const appIndex = applications.findIndex((a) => a.id.toLowerCase() === targetId);
    if (appIndex === -1) {
      throw makeError('Application not found.', 404);
    }

    const validation = validateApplicationStatusPayload(body);
    if (!validation.valid) {
      throw makeError(
        Object.values(validation.errors)[0] || 'Invalid application status.',
        400,
        validation.errors
      );
    }

    const existingApp = applications[appIndex];
    const nextStatus = validation.normalizedStatus;
    const actor =
      body.actor && String(body.actor).trim()
        ? String(body.actor).trim()
        : 'Recruiter';
    const note =
      body.note && String(body.note).trim()
        ? String(body.note).trim()
        : `Status updated from ${existingApp.status} to ${nextStatus}.`;
    const now = new Date().toISOString();

    const updatedApp = {
      ...existingApp,
      status: nextStatus,
      updatedAt: now,
      statusHistory: [
        ...(existingApp.statusHistory || []),
        {
          status: nextStatus,
          fromStatus: existingApp.status,
          changedAt: now,
          actor,
          note,
        },
      ],
    };

    applications[appIndex] = updatedApp;
    writeApplications(applications);

    const candidates = readCandidates();
    const candIndex = candidates.findIndex(
      (c) => c.id === existingApp.candidateId || c.applicationId === existingApp.id
    );
    if (candIndex !== -1) {
      const cand = candidates[candIndex];
      let nextStage = cand.stage;
      if (nextStatus === 'Rejected' && !TERMINAL_STAGES.has(cand.stage)) {
        nextStage = 'Rejected';
      } else if (nextStatus === 'Shortlisted' && cand.stage === 'Applied') {
        nextStage = 'Screening';
      }
      candidates[candIndex] = {
        ...cand,
        stage: nextStage,
        applicationStatus: nextStatus,
        updatedAt: now,
        timeline: [
          ...(cand.timeline || []),
          {
            id: `EVT-${Date.now()}`,
            stage: nextStage,
            action: `Application ${nextStatus}`,
            actor,
            note,
            timestamp: now,
          },
        ],
      };
      writeCandidates(candidates);
    }

    return enrichApplication(updatedApp);
  },

  // --- Candidates / Pipeline API ---

  async getCandidates(params = {}) {
    if ((await resolveTransport()) === 'http') {
      const qs = new URLSearchParams();
      if (params.stage && params.stage !== 'All') qs.set('stage', params.stage);
      if (params.jobId && params.jobId !== 'All') qs.set('jobId', params.jobId);
      if (params.source && params.source !== 'All') qs.set('source', params.source);
      if (params.search) qs.set('search', params.search);
      const query = qs.toString();
      return httpRequest(`/candidates${query ? `?${query}` : ''}`);
    }

    let candidates = readCandidates();
    const jobs = readJobs();
    const { stage, jobId, search, source } = params;

    if (stage && stage !== 'All') {
      candidates = candidates.filter((c) => c.stage === stage);
    }
    if (jobId && jobId !== 'All') {
      candidates = candidates.filter((c) => c.jobId === jobId);
    }
    if (source && source !== 'All') {
      candidates = candidates.filter((c) => c.sourceDataset === source);
    }
    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      candidates = candidates.filter((c) => {
        const job = jobs.find((j) => j.id === c.jobId);
        return (
          c.id.toLowerCase().includes(q) ||
          c.fullName.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          c.location.toLowerCase().includes(q) ||
          (job && job.title.toLowerCase().includes(q)) ||
          c.skills.some((s) => s.toLowerCase().includes(q))
        );
      });
    }

    return candidates
      .map((c) => enrichCandidate(c))
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  },

  async trackCandidate(query) {
    if ((await resolveTransport()) === 'http') {
      return httpRequest(`/candidates/track?query=${encodeURIComponent(query || '')}`);
    }

    const clean = String(query || '').trim().toLowerCase();
    if (!clean) {
      throw makeError('Provide an Application ID or Email address to track.', 400, {
        query: 'Enter an Application ID (e.g., CAND-2026-1001) or Email.',
      });
    }

    const candidates = readCandidates();
    const matches = candidates.filter(
      (c) =>
        c.id.toLowerCase() === clean ||
        c.email.toLowerCase() === clean ||
        (c.applicationId && c.applicationId.toLowerCase() === clean)
    );

    if (matches.length === 0) {
      throw makeError('No matching application found.', 404);
    }

    return matches.map((c) => enrichCandidate(c));
  },

  async getCandidate(id) {
    if ((await resolveTransport()) === 'http') {
      return httpRequest(`/candidates/${encodeURIComponent(id)}`);
    }
    const candidates = readCandidates();
    const candidate = candidates.find((c) => c.id === id);
    if (!candidate) {
      throw makeError('Candidate application not found.', 404);
    }
    return enrichCandidate(candidate);
  },

  async createCandidate(payload) {
    if ((await resolveTransport()) === 'http') {
      return httpRequest('/candidates', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }

    const candidates = readCandidates();
    const jobs = readJobs();
    const validation = validateCandidatePayload(payload, jobs, {
      existingCandidates: candidates,
      isUpdate: false,
    });

    if (!validation.valid) {
      throw makeError(
        'Validation failed. Please review highlighted fields.',
        400,
        validation.errors
      );
    }

    const newId = generateCandidateId(candidates);
    const applications = readApplications();
    const appId = generateApplicationId(applications);
    const created = buildCandidateRecord(payload, newId, appId);
    writeCandidates([created, ...candidates]);

    const hasDupApp = applications.some(
      (a) =>
        a.email.toLowerCase() === created.email.toLowerCase() &&
        a.jobId === created.jobId
    );
    if (!hasDupApp) {
      const linkedApp = buildApplicationRecord(
        {
          fullName: created.fullName,
          email: created.email,
          phone: created.phone,
          jobId: created.jobId,
          resumeUrl: created.resumeUrl,
          coverLetter: created.coverLetter,
          sourceDataset: created.sourceDataset,
        },
        appId,
        created.id
      );
      writeApplications([linkedApp, ...applications]);
    }

    return enrichCandidate(created);
  },

  async updateCandidate(id, payload) {
    if ((await resolveTransport()) === 'http') {
      return httpRequest(`/candidates/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    }

    const candidates = readCandidates();
    const index = candidates.findIndex((c) => c.id === id);
    if (index === -1) {
      throw makeError('Candidate application not found.', 404);
    }

    const existing = candidates[index];
    const jobs = readJobs();
    const merged = { ...existing, ...payload, id: existing.id };
    const validation = validateCandidatePayload(merged, jobs, {
      existingCandidates: candidates,
      isUpdate: true,
      currentCandidateId: existing.id,
    });

    if (!validation.valid) {
      throw makeError(
        'Validation failed while updating candidate details.',
        400,
        validation.errors
      );
    }

    const now = new Date().toISOString();
    const updated = {
      ...existing,
      jobId: merged.jobId,
      fullName: merged.fullName.trim(),
      email: merged.email.trim().toLowerCase(),
      phone: merged.phone.trim(),
      location: merged.location.trim(),
      portfolioUrl: merged.portfolioUrl ? merged.portfolioUrl.trim() : '',
      linkedinUrl: merged.linkedinUrl ? merged.linkedinUrl.trim() : '',
      workAuthorization: merged.workAuthorization.trim(),
      noticePeriodDays: Number(merged.noticePeriodDays),
      yearsExperience: Number(merged.yearsExperience),
      currentRole: merged.currentRole.trim(),
      education: merged.education.trim(),
      skills: merged.skills.map((s) => String(s).trim()).filter(Boolean),
      resumeFileName: merged.resumeFileName.trim(),
      resumeSummary: merged.resumeSummary.trim(),
      screeningAnswer: merged.screeningAnswer.trim(),
      expectedSalaryMin: Number(merged.expectedSalaryMin),
      expectedSalaryMax: Number(merged.expectedSalaryMax),
      preferredInterviewSlot: merged.preferredInterviewSlot.trim(),
      updatedAt: now,
      timeline: [
        ...existing.timeline,
        {
          id: `EVT-${Date.now()}`,
          stage: existing.stage,
          action: 'Profile Updated',
          actor: payload.actor ? String(payload.actor).trim() : 'Recruiter',
          note: 'Candidate profile details updated.',
          timestamp: now,
        },
      ],
    };

    candidates[index] = updated;
    writeCandidates(candidates);
    return enrichCandidate(updated);
  },

  async transitionCandidate(id, body) {
    if ((await resolveTransport()) === 'http') {
      return httpRequest(`/candidates/${encodeURIComponent(id)}/transition`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
    }

    const candidates = readCandidates();
    const index = candidates.findIndex((c) => c.id === id);
    if (index === -1) {
      throw makeError('Candidate application not found.', 404);
    }

    const candidate = candidates[index];
    const validation = validateStageTransition(candidate, body);
    if (!validation.valid) {
      const isConflict =
        validation.errors.targetStage &&
        validation.errors.targetStage.includes('not permitted');
      throw makeError(
        Object.values(validation.errors)[0] || 'Stage transition rejected.',
        isConflict ? 409 : 400,
        validation.errors
      );
    }

    const now = new Date().toISOString();
    const targetStage = body.targetStage.trim();
    const actor = body.actor.trim();
    const note = body.note.trim();

    let nextOffer = candidate.offer;
    if (targetStage === 'Offer' && body.offer) {
      nextOffer = {
        offeredSalary: Number(body.offer.offeredSalary),
        currency: body.offer.currency || 'INR',
        joiningDate: body.offer.joiningDate,
        expiresOn: body.offer.expiresOn,
        notes: body.offer.notes ? String(body.offer.notes).trim() : '',
        extendedAt: now,
      };
    }

    const actionLabel =
      targetStage === 'Withdrawn'
        ? 'Candidate Withdrew'
        : targetStage === 'Rejected'
          ? 'Application Rejected'
          : targetStage === 'Hired'
            ? 'Offer Accepted — Hired'
            : `Moved to ${targetStage}`;

    const updated = {
      ...candidate,
      stage: targetStage,
      offer: nextOffer,
      updatedAt: now,
      timeline: [
        ...candidate.timeline,
        {
          id: `EVT-${Date.now()}`,
          stage: targetStage,
          action: actionLabel,
          actor,
          note,
          timestamp: now,
        },
      ],
    };

    candidates[index] = updated;
    writeCandidates(candidates);

    const applications = readApplications();
    const appIdx = applications.findIndex(
      (a) => a.candidateId === updated.id || a.id === updated.applicationId
    );
    if (appIdx !== -1) {
      const mappedStatus = stageToApplicationStatus(updated.stage);
      if (applications[appIdx].status !== mappedStatus) {
        applications[appIdx] = {
          ...applications[appIdx],
          status: mappedStatus,
          updatedAt: now,
          statusHistory: [
            ...(applications[appIdx].statusHistory || []),
            {
              status: mappedStatus,
              fromStatus: applications[appIdx].status,
              changedAt: now,
              actor,
              note: `Synced from pipeline stage "${updated.stage}": ${note}`,
            },
          ],
        };
        writeApplications(applications);
      }
    }

    return enrichCandidate(updated);
  },

  async scheduleInterview(id, body) {
    if ((await resolveTransport()) === 'http') {
      return httpRequest(`/candidates/${encodeURIComponent(id)}/interviews`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
    }

    const candidates = readCandidates();
    const index = candidates.findIndex((c) => c.id === id);
    if (index === -1) {
      throw makeError('Candidate application not found.', 404);
    }

    const candidate = candidates[index];
    if (TERMINAL_STAGES.has(candidate.stage)) {
      throw makeError(
        `Cannot schedule an interview for a candidate in terminal stage "${candidate.stage}".`,
        409
      );
    }

    const validation = validateInterviewPayload(body);
    if (!validation.valid) {
      throw makeError(
        'Interview scheduling validation failed.',
        400,
        validation.errors
      );
    }

    const now = new Date().toISOString();
    const interview = {
      id: `INT-${Date.now()}`,
      round: body.round.trim(),
      scheduledAt: body.scheduledAt.trim(),
      mode: body.mode.trim(),
      interviewer: body.interviewer.trim(),
      meetingLink: body.meetingLink ? body.meetingLink.trim() : '',
      notes: body.notes ? String(body.notes).trim() : '',
    };

    const updated = {
      ...candidate,
      interviews: [...(candidate.interviews || []), interview],
      updatedAt: now,
      timeline: [
        ...candidate.timeline,
        {
          id: `EVT-${Date.now()}`,
          stage: candidate.stage,
          action: 'Interview Scheduled',
          actor: body.actor ? String(body.actor).trim() : 'Recruiter',
          note: `${interview.round} (${interview.mode}) with ${interview.interviewer} on ${interview.scheduledAt}.`,
          timestamp: now,
        },
      ],
    };

    candidates[index] = updated;
    writeCandidates(candidates);
    return enrichCandidate(updated);
  },

  async saveEvaluation(id, body) {
    if ((await resolveTransport()) === 'http') {
      return httpRequest(`/candidates/${encodeURIComponent(id)}/evaluation`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
    }

    const candidates = readCandidates();
    const index = candidates.findIndex((c) => c.id === id);
    if (index === -1) {
      throw makeError('Candidate application not found.', 404);
    }

    const candidate = candidates[index];
    const validation = validateEvaluationPayload(body);
    if (!validation.valid) {
      throw makeError(
        'Evaluation scorecard validation failed.',
        400,
        validation.errors
      );
    }

    const now = new Date().toISOString();
    const evaluation = {
      technical: Number(body.technical),
      communication: Number(body.communication),
      problemSolving: Number(body.problemSolving),
      overallRecommendation: body.overallRecommendation,
      evaluator: body.evaluator.trim(),
      comments: body.comments.trim(),
      updatedAt: now,
    };

    const updated = {
      ...candidate,
      evaluation,
      updatedAt: now,
      timeline: [
        ...candidate.timeline,
        {
          id: `EVT-${Date.now()}`,
          stage: candidate.stage,
          action: 'Evaluation Recorded',
          actor: evaluation.evaluator,
          note: `Recommendation: ${evaluation.overallRecommendation} (Tech ${evaluation.technical}/5, Comm ${evaluation.communication}/5, Problem Solving ${evaluation.problemSolving}/5).`,
          timestamp: now,
        },
      ],
    };

    candidates[index] = updated;
    writeCandidates(candidates);
    return enrichCandidate(updated);
  },

  async saveOffer(id, body) {
    if ((await resolveTransport()) === 'http') {
      return httpRequest(`/candidates/${encodeURIComponent(id)}/offer`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
    }

    const candidates = readCandidates();
    const index = candidates.findIndex((c) => c.id === id);
    if (index === -1) {
      throw makeError('Candidate application not found.', 404);
    }

    const candidate = candidates[index];
    if (TERMINAL_STAGES.has(candidate.stage)) {
      throw makeError(
        `Cannot modify offer details for candidate in terminal stage "${candidate.stage}".`,
        409
      );
    }

    const validation = validateOfferPayload(body);
    if (!validation.valid) {
      throw makeError('Offer details validation failed.', 400, validation.errors);
    }

    const now = new Date().toISOString();
    const offer = {
      offeredSalary: Number(body.offeredSalary),
      currency: body.currency ? String(body.currency).trim() : 'INR',
      joiningDate: body.joiningDate,
      expiresOn: body.expiresOn,
      notes: body.notes ? String(body.notes).trim() : '',
      extendedAt: now,
    };

    const updated = {
      ...candidate,
      offer,
      updatedAt: now,
      timeline: [
        ...candidate.timeline,
        {
          id: `EVT-${Date.now()}`,
          stage: candidate.stage,
          action: 'Offer Details Saved',
          actor: body.actor ? String(body.actor).trim() : 'Recruiter',
          note: `Offer configured at ${offer.currency} ${offer.offeredSalary.toLocaleString()} (Joining: ${offer.joiningDate}).`,
          timestamp: now,
        },
      ],
    };

    candidates[index] = updated;
    writeCandidates(candidates);
    return enrichCandidate(updated);
  },

  async deleteCandidate(id) {
    if ((await resolveTransport()) === 'http') {
      return httpRequest(`/candidates/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    }

    const candidates = readCandidates();
    const exists = candidates.some((c) => c.id === id);
    if (!exists) {
      throw makeError('Candidate application not found.', 404);
    }
    const remaining = candidates.filter((c) => c.id !== id);
    writeCandidates(remaining);

    const applications = readApplications();
    const remainingApps = applications.filter((a) => a.candidateId !== id);
    if (remainingApps.length !== applications.length) {
      writeApplications(remainingApps);
    }

    return { deleted: true, id };
  },

  async getDatasets() {
    if ((await resolveTransport()) === 'http') {
      return httpRequest('/datasets');
    }
    return {
      mockInput: clone(mockInputData),
      practiceDataCount: practiceData.length,
      practiceDataPreview: practiceData.map((c) => ({
        id: c.id,
        fullName: c.fullName,
        jobId: c.jobId,
        stage: c.stage,
      })),
    };
  },

  async loadMockInput(index) {
    if ((await resolveTransport()) === 'http') {
      return httpRequest('/datasets/load-mock', {
        method: 'POST',
        body: JSON.stringify(typeof index === 'number' ? { index } : {}),
      });
    }

    const candidates = readCandidates();
    const applications = readApplications();
    const jobs = readJobs();
    const itemsToLoad =
      typeof index === 'number'
        ? [mockInputData.validInputs[index]].filter(Boolean)
        : mockInputData.validInputs;

    if (itemsToLoad.length === 0) {
      throw makeError('Requested mock input item was not found.', 400);
    }

    const added = [];
    const skipped = [];
    let currentList = [...candidates];
    let currentApps = [...applications];

    for (const item of itemsToLoad) {
      const check = validateCandidatePayload(item.payload, jobs, {
        existingCandidates: currentList,
        isUpdate: false,
      });
      if (!check.valid) {
        skipped.push({ label: item.label, errors: check.errors });
        continue;
      }
      const newId = generateCandidateId(currentList);
      const appId = generateApplicationId(currentApps);
      const record = buildCandidateRecord(item.payload, newId, appId);
      currentList = [record, ...currentList];
      currentApps = [
        buildApplicationRecord(
          {
            fullName: record.fullName,
            email: record.email,
            phone: record.phone,
            jobId: record.jobId,
            resumeUrl: record.resumeUrl,
            coverLetter: record.coverLetter,
            sourceDataset: record.sourceDataset,
          },
          appId,
          record.id
        ),
        ...currentApps,
      ];
      added.push(enrichCandidate(record));
    }

    writeCandidates(currentList);
    writeApplications(currentApps);
    return {
      addedCount: added.length,
      skippedCount: skipped.length,
      added,
      skipped,
    };
  },

  async resetPracticeData() {
    if ((await resolveTransport()) === 'http') {
      return httpRequest('/datasets/reset-practice', {
        method: 'POST',
      });
    }
    const seed = clone(practiceData);
    writeCandidates(seed);
    writeApplications(seedApplicationsFromCandidates(seed));
    return {
      reset: true,
      count: seed.length,
      candidates: seed.map((c) => enrichCandidate(c)),
    };
  },
};

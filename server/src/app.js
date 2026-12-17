import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { createStore, normalizeJobRecord, stageToApplicationStatus } from './store.js';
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
} from './validation.js';
import {
  ALLOWED_TRANSITIONS,
  STAGE_METADATA,
  TERMINAL_STAGES,
  WORKFLOW_STAGES,
  calculateSkillMatch,
  getAllowedTransitions,
} from './workflow.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_CLIENT_DIST = path.resolve(__dirname, '../../client/dist');

function sanitizeInputObject(value) {
  if (!value || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(sanitizeInputObject);
  const clean = {};
  for (const [key, val] of Object.entries(value)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      continue;
    }
    clean[key] = sanitizeInputObject(val);
  }
  return clean;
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

function enrichApplication(application, jobs) {
  const job = jobs.find((j) => j.id === application.jobId) || null;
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
    statusHistory: Array.isArray(application.statusHistory)
      ? application.statusHistory
      : [],
    sourceDataset: application.sourceDataset || 'user-submitted',
    createdAt: application.createdAt,
    updatedAt: application.updatedAt,
  };
}

function enrichJob(job, applications = []) {
  const jobApps = applications.filter((a) => a.jobId === job.id);
  return {
    ...job,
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

  const resumeFileFromUrl = (() => {
    try {
      const urlObj = new URL(payload.resumeUrl.trim());
      const base = path.basename(urlObj.pathname);
      if (/\.(pdf|doc|docx)$/i.test(base)) return base;
    } catch {
      // Fallback below
    }
    return `${fullName.replace(/[^a-z0-9]+/gi, '_')}_Resume.pdf`;
  })();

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
      : resumeFileFromUrl,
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

function enrichCandidate(candidate, jobs) {
  const job = jobs.find((j) => j.id === candidate.jobId) || null;
  const skillMatch = calculateSkillMatch(
    candidate.skills,
    job ? job.requiredSkills : []
  );

  return {
    ...candidate,
    jobTitle: job ? job.title : candidate.jobId,
    jobDepartment: job ? job.department : 'General',
    jobLocation: job ? job.location : '',
    jobSalaryRange: job ? job.salaryRange : null,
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

export function createApp({
  store = createStore(),
  clientDistDir = DEFAULT_CLIENT_DIST,
} = {}) {
  const app = express();

  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  app.use((req, _res, next) => {
    if (req.body && typeof req.body === 'object') {
      req.body = sanitizeInputObject(req.body);
    }
    next();
  });

  // Catch malformed JSON body errors cleanly
  app.use((err, _req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      return res.status(400).json({
        error: 'Invalid JSON payload.',
        errors: { _form: 'Malformed JSON in request body.' },
      });
    }
    return next(err);
  });

  app.get('/api/health', (_req, res) => {
    const candidates = store.getCandidates();
    const applications = store.getApplications();
    const jobs = store.loadJobs();
    res.json({
      status: 'ok',
      service: 'recruitment-portal-api',
      candidateCount: candidates.length,
      applicationCount: applications.length,
      jobCount: jobs.length,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/workflow', (_req, res) => {
    res.json({
      stages: WORKFLOW_STAGES,
      metadata: STAGE_METADATA,
      transitions: ALLOWED_TRANSITIONS,
    });
  });

  app.get('/api/dashboard/summary', (_req, res) => {
    const jobs = store.loadJobs();
    const candidates = store.getCandidates();
    const applications = store.getApplications();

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

    res.json({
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
    });
  });

  app.get('/api/jobs', (req, res) => {
    const applications = store.getApplications();
    let jobs = store.loadJobs();
    const { status, department, search } = req.query;

    if (status && status !== 'All') {
      const normalized = JOB_STATUSES.find(
        (s) => s.toLowerCase() === String(status).trim().toLowerCase()
      );
      if (!normalized) {
        return res.status(400).json({
          error: `Invalid job status filter "${status}". Allowed values: ${JOB_STATUSES.join(', ')}.`,
          errors: { status: 'Invalid job status filter.' },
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

    return res.json(
      jobs
        .map((j) => enrichJob(j, applications))
        .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
    );
  });

  app.get('/api/jobs/:id', (req, res) => {
    const targetId = String(req.params.id || '').trim().toLowerCase();
    const job = store.loadJobs().find((j) => j.id.toLowerCase() === targetId);
    if (!job) {
      return res.status(404).json({ error: 'Job requisition not found.' });
    }
    const applications = store.getApplications();
    return res.json(enrichJob(job, applications));
  });

  app.post('/api/jobs', (req, res) => {
    const validation = validateJobPayload(req.body, { isUpdate: false });
    if (!validation.valid) {
      return res.status(400).json({
        error: Object.values(validation.errors)[0] || 'Job validation failed.',
        errors: validation.errors,
      });
    }

    const jobs = store.loadJobs();
    const newId = store.generateJobId(jobs, req.body.department);
    const created = buildJobRecord(req.body, newId);
    store.saveJobs([created, ...jobs]);

    return res.status(201).json(enrichJob(created, store.getApplications()));
  });

  const handleUpdateJob = (req, res) => {
    const jobs = store.loadJobs();
    const targetId = String(req.params.id || '').trim().toLowerCase();
    const index = jobs.findIndex((j) => j.id.toLowerCase() === targetId);
    if (index === -1) {
      return res.status(404).json({ error: 'Job requisition not found.' });
    }

    const existing = jobs[index];
    const merged = {
      ...existing,
      ...req.body,
      salaryRange: req.body?.salaryRange
        ? { ...(existing.salaryRange || {}), ...req.body.salaryRange }
        : existing.salaryRange,
    };

    const validation = validateJobPayload(merged, { isUpdate: true });
    if (!validation.valid) {
      return res.status(400).json({
        error: Object.values(validation.errors)[0] || 'Job validation failed.',
        errors: validation.errors,
      });
    }

    const updated = buildJobRecord(merged, existing.id, existing);
    jobs[index] = updated;
    store.saveJobs(jobs);

    return res.json(enrichJob(updated, store.getApplications()));
  };

  app.put('/api/jobs/:id', handleUpdateJob);
  app.patch('/api/jobs/:id', handleUpdateJob);

  app.delete('/api/jobs/:id', (req, res) => {
    const jobs = store.loadJobs();
    const targetId = String(req.params.id || '').trim().toLowerCase();
    const existing = jobs.find((j) => j.id.toLowerCase() === targetId);
    if (!existing) {
      return res.status(404).json({ error: 'Job requisition not found.' });
    }

    const remaining = jobs.filter((j) => j.id.toLowerCase() !== targetId);
    store.saveJobs(remaining);
    return res.json({ deleted: true, id: existing.id });
  });

  // --- Application API ---

  app.get('/api/applications', (req, res) => {
    const jobs = store.loadJobs();
    let applications = store.getApplications();
    const { status, jobId, candidateId, search } = req.query;

    if (status && status !== 'All') {
      const normalized = APPLICATION_STATUSES.find(
        (s) => s.toLowerCase() === String(status).trim().toLowerCase()
      );
      if (!normalized) {
        return res.status(400).json({
          error: `Invalid status filter "${status}". Allowed values: ${APPLICATION_STATUSES.join(', ')}.`,
          errors: { status: 'Invalid status filter.' },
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

    const enriched = applications
      .map((a) => enrichApplication(a, jobs))
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));

    return res.json(enriched);
  });

  app.get('/api/applications/:id', (req, res) => {
    const jobs = store.loadJobs();
    const applications = store.getApplications();
    const targetId = String(req.params.id || '').trim().toLowerCase();
    const application = applications.find((a) => a.id.toLowerCase() === targetId);

    if (!application) {
      return res.status(404).json({ error: 'Application not found.' });
    }

    return res.json(enrichApplication(application, jobs));
  });

  app.post('/api/applications', (req, res) => {
    const jobs = store.loadJobs();
    const applications = store.getApplications();
    const candidates = store.getCandidates();

    const validation = validateApplicationPayload(req.body, jobs, {
      existingApplications: applications,
    });

    if (!validation.valid) {
      const firstMsg =
        Object.values(validation.errors)[0] ||
        'Validation failed. Please review highlighted fields.';
      return res.status(validation.statusCode || 400).json({
        error: firstMsg,
        errors: validation.errors,
        ...(validation.duplicateApplicationId
          ? { existingApplicationId: validation.duplicateApplicationId }
          : {}),
      });
    }

    const job = jobs.find((j) => j.id === req.body.jobId.trim());
    const appId = store.generateApplicationId(applications);
    const candidateId = store.generateCandidateId(candidates);

    const createdApp = buildApplicationRecord(req.body, appId, candidateId);
    const createdCandidate = buildLinkedCandidateFromApplication(
      req.body,
      candidateId,
      appId,
      job
    );

    store.saveApplications([createdApp, ...applications]);
    store.saveCandidates([createdCandidate, ...candidates]);

    return res.status(201).json(enrichApplication(createdApp, jobs));
  });

  const handleUpdateApplicationStatus = (req, res) => {
    const jobs = store.loadJobs();
    const applications = store.getApplications();
    const targetId = String(req.params.id || '').trim().toLowerCase();
    const appIndex = applications.findIndex((a) => a.id.toLowerCase() === targetId);

    if (appIndex === -1) {
      return res.status(404).json({ error: 'Application not found.' });
    }

    const validation = validateApplicationStatusPayload(req.body);
    if (!validation.valid) {
      return res.status(400).json({
        error: Object.values(validation.errors)[0] || 'Invalid application status.',
        errors: validation.errors,
      });
    }

    const existingApp = applications[appIndex];
    const nextStatus = validation.normalizedStatus;
    const actor =
      req.body.actor && String(req.body.actor).trim()
        ? String(req.body.actor).trim()
        : 'Recruiter';
    const note =
      req.body.note && String(req.body.note).trim()
        ? String(req.body.note).trim()
        : `Status updated from ${existingApp.status} to ${nextStatus}.`;
    const now = new Date().toISOString();

    const updatedApp = {
      ...existingApp,
      status: nextStatus,
      updatedAt: now,
      statusHistory: [
        ...(Array.isArray(existingApp.statusHistory) ? existingApp.statusHistory : []),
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
    store.saveApplications(applications);

    // Synchronize linked candidate record
    const candidates = store.getCandidates();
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
          ...(Array.isArray(cand.timeline) ? cand.timeline : []),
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
      store.saveCandidates(candidates);
    }

    return res.json(enrichApplication(updatedApp, jobs));
  };

  app.patch('/api/applications/:id/status', handleUpdateApplicationStatus);
  app.put('/api/applications/:id/status', handleUpdateApplicationStatus);

  app.get('/api/candidates', (req, res) => {
    const jobs = store.loadJobs();
    let candidates = store.getCandidates();

    const { stage, jobId, search, source } = req.query;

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

    const enriched = candidates
      .map((c) => enrichCandidate(c, jobs))
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));

    res.json(enriched);
  });

  app.get('/api/candidates/track', (req, res) => {
    const query = String(req.query.query || '').trim().toLowerCase();
    if (!query) {
      return res.status(400).json({
        error: 'Provide an Application ID or Email address to track.',
        errors: { query: 'Enter an Application ID (e.g., CAND-2026-1001) or Email.' },
      });
    }

    const jobs = store.loadJobs();
    const candidates = store.getCandidates();
    const matches = candidates.filter(
      (c) =>
        c.id.toLowerCase() === query ||
        c.email.toLowerCase() === query ||
        (c.applicationId && c.applicationId.toLowerCase() === query)
    );

    if (matches.length === 0) {
      return res.status(404).json({
        error: 'No matching application found.',
      });
    }

    return res.json(matches.map((c) => enrichCandidate(c, jobs)));
  });

  app.get('/api/candidates/:id', (req, res) => {
    const jobs = store.loadJobs();
    const candidates = store.getCandidates();
    const candidate = candidates.find((c) => c.id === req.params.id);

    if (!candidate) {
      return res.status(404).json({ error: 'Candidate application not found.' });
    }

    return res.json(enrichCandidate(candidate, jobs));
  });

  app.post('/api/candidates', (req, res) => {
    const jobs = store.loadJobs();
    const candidates = store.getCandidates();
    const validation = validateCandidatePayload(req.body, jobs, {
      existingCandidates: candidates,
      isUpdate: false,
    });

    if (!validation.valid) {
      return res.status(400).json({
        error: 'Validation failed. Please review highlighted fields.',
        errors: validation.errors,
      });
    }

    const newId = store.generateCandidateId(candidates);
    const applications = store.getApplications();
    const appId = store.generateApplicationId(applications);
    const created = buildCandidateRecord(req.body, newId, appId);
    const updatedList = [created, ...candidates];
    store.saveCandidates(updatedList);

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
      store.saveApplications([linkedApp, ...applications]);
    }

    return res.status(201).json(enrichCandidate(created, jobs));
  });

  app.put('/api/candidates/:id', (req, res) => {
    const jobs = store.loadJobs();
    const candidates = store.getCandidates();
    const index = candidates.findIndex((c) => c.id === req.params.id);

    if (index === -1) {
      return res.status(404).json({ error: 'Candidate application not found.' });
    }

    const existing = candidates[index];
    const merged = { ...existing, ...req.body, id: existing.id };
    const validation = validateCandidatePayload(merged, jobs, {
      existingCandidates: candidates,
      isUpdate: true,
      currentCandidateId: existing.id,
    });

    if (!validation.valid) {
      return res.status(400).json({
        error: 'Validation failed while updating candidate details.',
        errors: validation.errors,
      });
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
          actor: req.body.actor ? String(req.body.actor).trim() : 'Recruiter',
          note: 'Candidate profile details updated.',
          timestamp: now,
        },
      ],
    };

    candidates[index] = updated;
    store.saveCandidates(candidates);
    return res.json(enrichCandidate(updated, jobs));
  });

  app.post('/api/candidates/:id/transition', (req, res) => {
    const jobs = store.loadJobs();
    const candidates = store.getCandidates();
    const index = candidates.findIndex((c) => c.id === req.params.id);

    if (index === -1) {
      return res.status(404).json({ error: 'Candidate application not found.' });
    }

    const candidate = candidates[index];
    const validation = validateStageTransition(candidate, req.body);
    if (!validation.valid) {
      const isConflict =
        validation.errors.targetStage &&
        validation.errors.targetStage.includes('not permitted');
      return res.status(isConflict ? 409 : 400).json({
        error: Object.values(validation.errors)[0] || 'Stage transition rejected.',
        errors: validation.errors,
      });
    }

    const now = new Date().toISOString();
    const targetStage = req.body.targetStage.trim();
    const actor = req.body.actor.trim();
    const note = req.body.note.trim();

    let nextOffer = candidate.offer;
    if (targetStage === 'Offer' && req.body.offer) {
      nextOffer = {
        offeredSalary: Number(req.body.offer.offeredSalary),
        currency: req.body.offer.currency || 'INR',
        joiningDate: req.body.offer.joiningDate,
        expiresOn: req.body.offer.expiresOn,
        notes: req.body.offer.notes ? String(req.body.offer.notes).trim() : '',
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
    store.saveCandidates(candidates);

    // Sync linked application status
    const applications = store.getApplications();
    const appIdx = applications.findIndex(
      (a) => a.candidateId === updated.id || a.id === updated.applicationId
    );
    if (appIdx !== -1) {
      const mappedStatus = stageToApplicationStatus(updated.stage);
      const existingApp = applications[appIdx];
      if (existingApp.status !== mappedStatus) {
        applications[appIdx] = {
          ...existingApp,
          status: mappedStatus,
          updatedAt: now,
          statusHistory: [
            ...(Array.isArray(existingApp.statusHistory) ? existingApp.statusHistory : []),
            {
              status: mappedStatus,
              fromStatus: existingApp.status,
              changedAt: now,
              actor,
              note: `Synced from pipeline stage "${updated.stage}": ${note}`,
            },
          ],
        };
        store.saveApplications(applications);
      }
    }

    return res.json(enrichCandidate(updated, jobs));
  });

  app.post('/api/candidates/:id/interviews', (req, res) => {
    const jobs = store.loadJobs();
    const candidates = store.getCandidates();
    const index = candidates.findIndex((c) => c.id === req.params.id);

    if (index === -1) {
      return res.status(404).json({ error: 'Candidate application not found.' });
    }

    const candidate = candidates[index];
    if (TERMINAL_STAGES.has(candidate.stage)) {
      return res.status(409).json({
        error: `Cannot schedule an interview for a candidate in terminal stage "${candidate.stage}".`,
      });
    }

    const validation = validateInterviewPayload(req.body);
    if (!validation.valid) {
      return res.status(400).json({
        error: 'Interview scheduling validation failed.',
        errors: validation.errors,
      });
    }

    const now = new Date().toISOString();
    const interview = {
      id: `INT-${Date.now()}`,
      round: req.body.round.trim(),
      scheduledAt: req.body.scheduledAt.trim(),
      mode: req.body.mode.trim(),
      interviewer: req.body.interviewer.trim(),
      meetingLink: req.body.meetingLink ? req.body.meetingLink.trim() : '',
      notes: req.body.notes ? String(req.body.notes).trim() : '',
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
          actor: req.body.actor ? String(req.body.actor).trim() : 'Recruiter',
          note: `${interview.round} (${interview.mode}) with ${interview.interviewer} on ${interview.scheduledAt}.`,
          timestamp: now,
        },
      ],
    };

    candidates[index] = updated;
    store.saveCandidates(candidates);
    return res.status(201).json(enrichCandidate(updated, jobs));
  });

  app.post('/api/candidates/:id/evaluation', (req, res) => {
    const jobs = store.loadJobs();
    const candidates = store.getCandidates();
    const index = candidates.findIndex((c) => c.id === req.params.id);

    if (index === -1) {
      return res.status(404).json({ error: 'Candidate application not found.' });
    }

    const candidate = candidates[index];
    const validation = validateEvaluationPayload(req.body);
    if (!validation.valid) {
      return res.status(400).json({
        error: 'Evaluation scorecard validation failed.',
        errors: validation.errors,
      });
    }

    const now = new Date().toISOString();
    const evaluation = {
      technical: Number(req.body.technical),
      communication: Number(req.body.communication),
      problemSolving: Number(req.body.problemSolving),
      overallRecommendation: req.body.overallRecommendation,
      evaluator: req.body.evaluator.trim(),
      comments: req.body.comments.trim(),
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
    store.saveCandidates(candidates);
    return res.json(enrichCandidate(updated, jobs));
  });

  app.post('/api/candidates/:id/offer', (req, res) => {
    const jobs = store.loadJobs();
    const candidates = store.getCandidates();
    const index = candidates.findIndex((c) => c.id === req.params.id);

    if (index === -1) {
      return res.status(404).json({ error: 'Candidate application not found.' });
    }

    const candidate = candidates[index];
    if (TERMINAL_STAGES.has(candidate.stage)) {
      return res.status(409).json({
        error: `Cannot modify offer details for candidate in terminal stage "${candidate.stage}".`,
      });
    }

    const validation = validateOfferPayload(req.body);
    if (!validation.valid) {
      return res.status(400).json({
        error: 'Offer details validation failed.',
        errors: validation.errors,
      });
    }

    const now = new Date().toISOString();
    const offer = {
      offeredSalary: Number(req.body.offeredSalary),
      currency: req.body.currency ? String(req.body.currency).trim() : 'INR',
      joiningDate: req.body.joiningDate,
      expiresOn: req.body.expiresOn,
      notes: req.body.notes ? String(req.body.notes).trim() : '',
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
          actor: req.body.actor ? String(req.body.actor).trim() : 'Recruiter',
          note: `Offer configured at ${offer.currency} ${offer.offeredSalary.toLocaleString()} (Joining: ${offer.joiningDate}).`,
          timestamp: now,
        },
      ],
    };

    candidates[index] = updated;
    store.saveCandidates(candidates);
    return res.json(enrichCandidate(updated, jobs));
  });

  app.delete('/api/candidates/:id', (req, res) => {
    const candidates = store.getCandidates();
    const exists = candidates.some((c) => c.id === req.params.id);
    if (!exists) {
      return res.status(404).json({ error: 'Candidate application not found.' });
    }

    const remaining = candidates.filter((c) => c.id !== req.params.id);
    store.saveCandidates(remaining);

    const applications = store.getApplications();
    const remainingApps = applications.filter(
      (a) => a.candidateId !== req.params.id
    );
    if (remainingApps.length !== applications.length) {
      store.saveApplications(remainingApps);
    }

    return res.json({ deleted: true, id: req.params.id });
  });

  app.get('/api/datasets', (_req, res) => {
    res.json({
      mockInput: store.loadMockInput(),
      practiceDataCount: store.loadPracticeData().length,
      practiceDataPreview: store.loadPracticeData().map((c) => ({
        id: c.id,
        fullName: c.fullName,
        jobId: c.jobId,
        stage: c.stage,
      })),
    });
  });

  app.post('/api/datasets/load-mock', (req, res) => {
    const jobs = store.loadJobs();
    const mock = store.loadMockInput();
    const candidates = store.getCandidates();

    const indexParam = req.body?.index;
    const itemsToLoad =
      typeof indexParam === 'number'
        ? [mock.validInputs[indexParam]].filter(Boolean)
        : mock.validInputs;

    if (itemsToLoad.length === 0) {
      return res.status(400).json({ error: 'Requested mock input item was not found.' });
    }

    const added = [];
    const skipped = [];
    let currentList = [...candidates];
    let currentApps = [...store.getApplications()];

    for (const item of itemsToLoad) {
      const check = validateCandidatePayload(item.payload, jobs, {
        existingCandidates: currentList,
        isUpdate: false,
      });
      if (!check.valid) {
        skipped.push({ label: item.label, errors: check.errors });
        continue;
      }
      const newId = store.generateCandidateId(currentList);
      const appId = store.generateApplicationId(currentApps);
      const record = buildCandidateRecord(item.payload, newId, appId);
      currentList = [record, ...currentList];
      const linkedApp = buildApplicationRecord(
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
      );
      currentApps = [linkedApp, ...currentApps];
      added.push(enrichCandidate(record, jobs));
    }

    store.saveCandidates(currentList);
    store.saveApplications(currentApps);
    return res.status(added.length > 0 ? 201 : 200).json({
      addedCount: added.length,
      skippedCount: skipped.length,
      added,
      skipped,
    });
  });

  app.post('/api/datasets/reset-practice', (_req, res) => {
    const jobs = store.loadJobs();
    const resetList = store.resetToPracticeData();
    return res.json({
      reset: true,
      count: resetList.length,
      candidates: resetList.map((c) => enrichCandidate(c, jobs)),
    });
  });

  // API 404 fallback
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Serve built frontend when present (non-API routes)
  if (clientDistDir && fs.existsSync(path.join(clientDistDir, 'index.html'))) {
    app.use(express.static(clientDistDir));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.sendFile(path.join(clientDistDir, 'index.html'));
    });
  }

  // Global error handler — never leak internal stack traces
  app.use((_err, _req, res, _next) => {
    res.status(500).json({ error: 'Internal server error.' });
  });

  return app;
}

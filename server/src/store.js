import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_DATA_DIR = path.resolve(__dirname, '../../data');

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
}

function writeJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

export function stageToApplicationStatus(stage) {
  if (stage === 'Offer' || stage === 'Hired') return 'Selected';
  if (stage === 'Interview' || stage === 'Assessment') return 'Shortlisted';
  if (stage === 'Rejected' || stage === 'Withdrawn') return 'Rejected';
  return 'Pending';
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

export function normalizeJobRecord(job, index = 0) {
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

export function createStore({
  dataDir = DEFAULT_DATA_DIR,
  runtimeFile = null,
  applicationsFile = null,
  jobsFile = null,
} = {}) {
  const seedJobsPath = path.join(dataDir, 'jobs.json');
  const mockInputPath = path.join(dataDir, 'mock-input.json');
  const practiceDataPath = path.join(dataDir, 'practice-data.json');
  const runtimePath = runtimeFile || path.join(dataDir, 'runtime-candidates.json');
  const applicationsPath =
    applicationsFile ||
    (runtimeFile
      ? path.join(path.dirname(runtimeFile), 'runtime-applications.json')
      : path.join(dataDir, 'runtime-applications.json'));
  const jobsRuntimePath =
    jobsFile ||
    (runtimeFile
      ? path.join(path.dirname(runtimeFile), 'runtime-jobs.json')
      : path.join(dataDir, 'runtime-jobs.json'));

  function ensureJobsInitialized() {
    if (!fs.existsSync(jobsRuntimePath)) {
      const seedJobs = readJson(seedJobsPath).map((job, idx) =>
        normalizeJobRecord(job, idx)
      );
      writeJson(jobsRuntimePath, seedJobs);
    }
  }

  function loadJobs() {
    ensureJobsInitialized();
    const raw = readJson(jobsRuntimePath);
    return Array.isArray(raw)
      ? raw.map((job, idx) => normalizeJobRecord(job, idx))
      : [];
  }

  function saveJobs(jobs) {
    writeJson(jobsRuntimePath, jobs);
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

  function loadMockInput() {
    return readJson(mockInputPath);
  }

  function loadPracticeData() {
    return readJson(practiceDataPath);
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

  function seedApplicationsFromCandidates(candidatesList) {
    const seeded = [];
    for (const candidate of candidatesList) {
      const appId = candidate.applicationId || generateSequentialId(seeded, 'APP');
      seeded.push(buildSeedApplicationFromCandidate(candidate, appId));
    }
    return seeded;
  }

  function ensureRuntimeInitialized() {
    if (!fs.existsSync(runtimePath)) {
      const seed = loadPracticeData();
      writeJson(runtimePath, seed);
    }
  }

  function ensureApplicationsInitialized() {
    if (!fs.existsSync(applicationsPath)) {
      const candidatesList = getCandidates();
      const seededApps = seedApplicationsFromCandidates(candidatesList);
      writeJson(applicationsPath, seededApps);
    }
  }

  function getCandidates() {
    ensureRuntimeInitialized();
    return readJson(runtimePath);
  }

  function saveCandidates(candidates) {
    writeJson(runtimePath, candidates);
    return candidates;
  }

  function getApplications() {
    ensureApplicationsInitialized();
    return readJson(applicationsPath);
  }

  function saveApplications(applications) {
    writeJson(applicationsPath, applications);
    return applications;
  }

  function resetToPracticeData() {
    const seed = loadPracticeData();
    writeJson(runtimePath, seed);
    const seededApps = seedApplicationsFromCandidates(seed);
    writeJson(applicationsPath, seededApps);
    return seed;
  }

  function clearCandidates() {
    writeJson(runtimePath, []);
    writeJson(applicationsPath, []);
    return [];
  }

  function generateCandidateId(existing) {
    return generateSequentialId(existing, 'CAND');
  }

  function generateApplicationId(existing) {
    return generateSequentialId(existing, 'APP');
  }

  return {
    dataDir,
    runtimePath,
    applicationsPath,
    jobsRuntimePath,
    loadJobs,
    saveJobs,
    generateJobId,
    loadMockInput,
    loadPracticeData,
    getCandidates,
    saveCandidates,
    getApplications,
    saveApplications,
    resetToPracticeData,
    clearCandidates,
    generateCandidateId,
    generateApplicationId,
  };
}

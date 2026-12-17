import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { api } from '../src/api.js';

describe('Frontend-only Local Demo API (client/src/api.js)', () => {
  it('loads bundled jobs, practice candidates, and datasets without network calls', async () => {
    const [jobs, candidates, datasets] = await Promise.all([
      api.getJobs(),
      api.getCandidates(),
      api.getDatasets(),
    ]);

    assert.equal(jobs.length, 5);
    assert.equal(candidates.length, 8);
    assert.equal(datasets.practiceDataCount, 8);
    assert.equal(datasets.mockInput.validInputs.length, 2);
    assert.equal(datasets.mockInput.invalidInputs.length, 2);
  });

  it('supports 5-step application creation, tracking, stage transitions, interviews, evaluation, offer, and reset', async () => {
    await api.resetPracticeData();
    const datasets = await api.getDatasets();

    // Reject invalid mock input with 400 + field errors
    await assert.rejects(
      () => api.createCandidate(datasets.mockInput.invalidInputs[0].payload),
      (err) => err.status === 400 && Boolean(err.errors?.email)
    );

    // Accept valid mock input
    const created = await api.createCandidate(
      datasets.mockInput.validInputs[0].payload
    );
    assert.equal(created.stage, 'Applied');
    assert.match(created.id, /^CAND-\d{4}-\d+$/);

    // Track by ID and by email
    const byId = await api.trackCandidate(created.id);
    assert.equal(byId[0].fullName, created.fullName);
    const byEmail = await api.trackCandidate(created.email);
    assert.equal(byEmail[0].id, created.id);

    // Illegal jump Applied -> Hired throws 409
    await assert.rejects(
      () =>
        api.transitionCandidate(created.id, {
          targetStage: 'Hired',
          actor: 'Recruiter',
          note: 'Invalid jump test.',
        }),
      (err) => err.status === 409
    );

    // Valid transition Applied -> Screening -> Interview
    const s1 = await api.transitionCandidate(created.id, {
      targetStage: 'Screening',
      actor: 'Priya Menon',
      note: 'Strong match for frontend role.',
    });
    assert.equal(s1.stage, 'Screening');

    const s2 = await api.scheduleInterview(created.id, {
      round: 'UI Architecture',
      scheduledAt: '2026-12-20T11:00',
      mode: 'Video',
      interviewer: 'Vikram Kulkarni',
      meetingLink: 'https://meet.example.com/ui-round',
    });
    assert.equal(s2.interviews.length, 1);

    const s3 = await api.saveEvaluation(created.id, {
      technical: 5,
      communication: 5,
      problemSolving: 4,
      overallRecommendation: 'Strong Hire',
      evaluator: 'Vikram Kulkarni',
      comments: 'Clean React component architecture.',
    });
    assert.equal(s3.evaluation.overallRecommendation, 'Strong Hire');

    // Reset restores 8 baseline candidates
    const resetRes = await api.resetPracticeData();
    assert.equal(resetRes.count, 8);
  });

  it('supports Application API creation, duplicate prevention, retrieval, and status updates', async () => {
    await api.resetPracticeData();
    const initialApps = await api.getApplications();
    assert.equal(initialApps.length, 8);

    const createdApp = await api.createApplication({
      fullName: 'Vikram Sethi',
      email: 'vikram.sethi@example.com',
      phone: '+91 98123 45678',
      jobId: 'JOB-PM-105',
      resumeUrl: 'https://example.com/resumes/vikram.pdf',
      coverLetter:
        'Product analyst with 3 years of SQL funnel diagnostics and A/B testing experience.',
    });
    assert.match(createdApp.id, /^APP-\d{4}-\d+$/);
    assert.equal(createdApp.status, 'Pending');

    await assert.rejects(
      () =>
        api.createApplication({
          fullName: 'Vikram Sethi',
          email: 'vikram.sethi@example.com',
          phone: '+91 98123 45678',
          jobId: 'JOB-PM-105',
          resumeUrl: 'https://example.com/resumes/vikram.pdf',
          coverLetter:
            'Duplicate submission attempt for the same candidate email and job role.',
        }),
      (err) => err.status === 409
    );

    const fetched = await api.getApplication(createdApp.id);
    assert.equal(fetched.id, createdApp.id);

    const updated = await api.updateApplicationStatus(createdApp.id, {
      status: 'Shortlisted',
      actor: 'Priya Menon',
      note: 'Strong SQL analytics profile.',
    });
    assert.equal(updated.status, 'Shortlisted');

    await api.resetPracticeData();
  });

  it('supports Job Management CRUD and Dashboard Summary metrics in local mode', async () => {
    await api.resetPracticeData();
    const summaryBefore = await api.getDashboardSummary();
    assert.equal(summaryBefore.metrics.totalJobs, 5);
    assert.equal(summaryBefore.metrics.totalApplications, 8);

    const createdJob = await api.createJob({
      title: 'DevOps Reliability Engineer',
      department: 'Infrastructure',
      location: 'Remote (India)',
      status: 'Open',
      openings: 2,
      requiredSkills: ['Docker', 'Kubernetes'],
    });
    assert.match(createdJob.id, /^JOB-INF-\d+$/);
    assert.equal(createdJob.status, 'Open');

    const editedJob = await api.updateJob(createdJob.id, {
      status: 'Paused',
      openings: 1,
    });
    assert.equal(editedJob.status, 'Paused');

    const summaryAfterCreate = await api.getDashboardSummary();
    assert.equal(summaryAfterCreate.metrics.totalJobs, 6);
    assert.equal(summaryAfterCreate.metrics.pausedJobs, 1);

    const delRes = await api.deleteJob(createdJob.id);
    assert.equal(delRes.deleted, true);

    await assert.rejects(() => api.getJob(createdJob.id), (err) => err.status === 404);
  });
});

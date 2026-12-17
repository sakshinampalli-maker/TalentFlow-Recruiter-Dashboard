import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/app.js';
import { createStore } from '../src/store.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../../data');

function startTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'recruit-dash-test-'));
  const runtimeFile = path.join(tmpDir, 'runtime-candidates.json');
  const applicationsFile = path.join(tmpDir, 'runtime-applications.json');
  const jobsFile = path.join(tmpDir, 'runtime-jobs.json');
  const store = createStore({
    dataDir: DATA_DIR,
    runtimeFile,
    applicationsFile,
    jobsFile,
  });
  const app = createApp({ store, clientDistDir: null });

  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        store,
        close: () =>
          new Promise((res) => {
            server.close(() => {
              fs.rmSync(tmpDir, { recursive: true, force: true });
              res();
            });
          }),
      });
    });
  });
}

describe('Recruiter Dashboard API (/api/jobs CRUD & /api/dashboard/summary)', () => {
  let ctx = null;

  afterEach(async () => {
    if (ctx) {
      await ctx.close();
      ctx = null;
    }
  });

  it('serves live dashboard summary metrics, recent applications, and recent jobs', async () => {
    ctx = await startTestServer();

    const res = await fetch(`${ctx.baseUrl}/api/dashboard/summary`);
    assert.equal(res.status, 200);
    const summary = await res.json();

    assert.equal(summary.metrics.totalCandidates, 8);
    assert.equal(summary.metrics.totalJobs, 5);
    assert.equal(summary.metrics.openJobs, 5);
    assert.equal(summary.metrics.totalApplications, 8);
    assert.ok(typeof summary.metrics.shortlistedCandidates === 'number');
    assert.ok(typeof summary.metrics.rejectedApplications === 'number');
    assert.ok(Array.isArray(summary.recentApplications));
    assert.ok(summary.recentApplications.length <= 6);
    assert.ok(Array.isArray(summary.recentJobs));
    assert.ok(summary.recentJobs.length <= 6);
  });

  it('supports full Job CRUD (create, filter, update, status enforcement, delete) and reflects in dashboard summary', async () => {
    ctx = await startTestServer();

    // 1. Validation error on invalid job create
    const badRes = await fetch(`${ctx.baseUrl}/api/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'A', department: '', location: '' }),
    });
    assert.equal(badRes.status, 400);
    const badBody = await badRes.json();
    assert.ok(badBody.errors.title);
    assert.ok(badBody.errors.department);
    assert.ok(badBody.errors.location);

    // 2. Create valid job posting
    const createRes = await fetch(`${ctx.baseUrl}/api/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Staff Platform Engineer',
        department: 'Platform',
        location: 'Remote (India)',
        employmentType: 'Full-time',
        openings: 2,
        status: 'Open',
        salaryRange: { min: 2500000, max: 3500000, currency: 'INR' },
        requiredSkills: ['Kubernetes', 'Node.js', 'Terraform'],
        summary: 'Lead core platform reliability and developer tooling.',
      }),
    });
    assert.equal(createRes.status, 201);
    const createdJob = await createRes.json();
    assert.match(createdJob.id, /^JOB-PLA-\d+$/);
    assert.equal(createdJob.status, 'Open');
    assert.equal(createdJob.applicationCount, 0);

    // 3. Submit an application to the newly created job
    const appRes = await fetch(`${ctx.baseUrl}/api/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Rohan Sharma',
        email: 'rohan.sharma@example.com',
        phone: '+91 98100 11223',
        jobId: createdJob.id,
        resumeUrl: 'https://example.com/rohan-sharma.pdf',
        coverLetter:
          'Platform engineer with 6 years of Kubernetes, Node.js, and Terraform experience.',
      }),
    });
    assert.equal(appRes.status, 201);

    // 4. Filter jobs by department and search
    const deptRes = await fetch(`${ctx.baseUrl}/api/jobs?department=Platform&search=Staff`);
    assert.equal(deptRes.status, 200);
    const filteredJobs = await deptRes.json();
    assert.equal(filteredJobs.length, 1);
    assert.equal(filteredJobs[0].id, createdJob.id);
    assert.equal(filteredJobs[0].applicationCount, 1);

    // 5. Update job to Closed via PUT
    const updateRes = await fetch(`${ctx.baseUrl}/api/jobs/${createdJob.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Staff Platform Engineer (Lead)',
        status: 'Closed',
        openings: 0,
      }),
    });
    assert.equal(updateRes.status, 200);
    const updatedJob = await updateRes.json();
    assert.equal(updatedJob.title, 'Staff Platform Engineer (Lead)');
    assert.equal(updatedJob.status, 'Closed');

    // 6. Submitting application to a Closed job is rejected with 409 Conflict
    const closedAppRes = await fetch(`${ctx.baseUrl}/api/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Meera Nair',
        email: 'meera.nair@example.com',
        phone: '+91 98100 44556',
        jobId: createdJob.id,
        resumeUrl: 'https://example.com/meera.pdf',
        coverLetter:
          'Experienced cloud engineer applying to check closed job enforcement.',
      }),
    });
    assert.equal(closedAppRes.status, 409);

    // 7. Summary reflects updated counts
    const summaryRes = await fetch(`${ctx.baseUrl}/api/dashboard/summary`);
    const summary = await summaryRes.json();
    assert.equal(summary.metrics.totalJobs, 6);
    assert.equal(summary.metrics.closedJobs, 1);
    assert.equal(summary.metrics.totalApplications, 9);

    // 8. Delete the job and confirm 404 thereafter, while applications still list cleanly
    const delRes = await fetch(`${ctx.baseUrl}/api/jobs/${createdJob.id}`, {
      method: 'DELETE',
    });
    assert.equal(delRes.status, 200);

    const missingRes = await fetch(`${ctx.baseUrl}/api/jobs/${createdJob.id}`);
    assert.equal(missingRes.status, 404);

    const appsAfterDel = await fetch(`${ctx.baseUrl}/api/applications`);
    assert.equal(appsAfterDel.status, 200);
  });
});

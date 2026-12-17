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
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'recruit-app-api-test-'));
  const runtimeFile = path.join(tmpDir, 'runtime-candidates.json');
  const applicationsFile = path.join(tmpDir, 'runtime-applications.json');
  const store = createStore({ dataDir: DATA_DIR, runtimeFile, applicationsFile });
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

describe('Application API (/api/applications) End-to-End Suite', () => {
  let ctx = null;

  afterEach(async () => {
    if (ctx) {
      await ctx.close();
      ctx = null;
    }
  });

  it('submits a valid application, generates unique ID, persists to JSON store, and links candidate & job', async () => {
    ctx = await startTestServer();

    const payload = {
      fullName: 'Kiran Rao',
      email: 'kiran.rao@example.com',
      phone: '+91 98450 12345',
      jobId: 'JOB-BE-102',
      resumeUrl: 'https://example.com/resumes/kiran-rao.pdf',
      coverLetter:
        'I have 4 years of Node.js and Express API experience building resilient backend services and automated test suites.',
    };

    const res = await fetch(`${ctx.baseUrl}/api/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    assert.equal(res.status, 201);

    const created = await res.json();
    assert.match(created.id, /^APP-\d{4}-\d+$/);
    assert.match(created.candidateId, /^CAND-\d{4}-\d+$/);
    assert.equal(created.jobId, 'JOB-BE-102');
    assert.equal(created.jobTitle, 'Backend Node.js Developer');
    assert.equal(created.status, 'Pending');
    assert.equal(created.email, 'kiran.rao@example.com');
    // Phone should be masked in API responses to avoid exposing raw PII unnecessarily
    assert.equal(created.phone, '+91 ******2345');
    assert.equal(created.expectedSalaryMin, undefined);
    assert.equal(created.workAuthorization, undefined);

    // Verify persisted in both applications and candidates stores
    const storedApps = ctx.store.getApplications();
    const storedCands = ctx.store.getCandidates();
    assert.ok(storedApps.some((a) => a.id === created.id));
    assert.ok(storedCands.some((c) => c.id === created.candidateId && c.applicationId === created.id));
  });

  it('rejects missing required fields with 400 and field-level errors', async () => {
    ctx = await startTestServer();

    const res = await fetch(`${ctx.baseUrl}/api/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.ok(body.errors.jobId);
    assert.ok(body.errors.fullName);
    assert.ok(body.errors.email);
    assert.ok(body.errors.phone);
    assert.ok(body.errors.resumeUrl);
    assert.ok(body.errors.coverLetter);
  });

  it('rejects invalid email, non-http resumeUrl, short cover letter, and nonexistent jobId', async () => {
    ctx = await startTestServer();

    const invalidRes = await fetch(`${ctx.baseUrl}/api/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Test Candidate',
        email: 'not-a-valid-email',
        phone: '123',
        jobId: 'JOB-FE-101',
        resumeUrl: 'javascript:alert(1)',
        coverLetter: 'Too short',
      }),
    });
    assert.equal(invalidRes.status, 400);
    const invalidBody = await invalidRes.json();
    assert.ok(invalidBody.errors.email);
    assert.ok(invalidBody.errors.phone);
    assert.ok(invalidBody.errors.resumeUrl);
    assert.ok(invalidBody.errors.coverLetter);

    const missingJobRes = await fetch(`${ctx.baseUrl}/api/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Valid Candidate',
        email: 'valid.candidate@example.com',
        phone: '+91 98111 22334',
        jobId: 'JOB-NONEXISTENT-999',
        resumeUrl: 'https://example.com/resume.pdf',
        coverLetter: 'Valid cover letter explaining my relevant engineering background.',
      }),
    });
    assert.equal(missingJobRes.status, 404);
  });

  it('prevents duplicate applications for the same candidate and job (409 Conflict) while allowing a different job', async () => {
    ctx = await startTestServer();

    const basePayload = {
      fullName: 'Nandini Kulkarni',
      email: 'Nandini.Kulkarni@Example.com',
      phone: '+91 98220 55443',
      jobId: 'JOB-FE-101',
      resumeUrl: 'https://example.com/resumes/nandini.pdf',
      coverLetter:
        'Frontend engineer with 4 years of React, TypeScript, and accessibility expertise.',
    };

    const firstRes = await fetch(`${ctx.baseUrl}/api/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(basePayload),
    });
    assert.equal(firstRes.status, 201);
    const firstApp = await firstRes.json();

    // Duplicate same email (case-insensitive) + same jobId -> 409 Conflict
    const dupRes = await fetch(`${ctx.baseUrl}/api/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...basePayload,
        email: 'nandini.kulkarni@example.com',
      }),
    });
    assert.equal(dupRes.status, 409);
    const dupBody = await dupRes.json();
    assert.equal(dupBody.existingApplicationId, firstApp.id);
    assert.ok(dupBody.errors.email);

    // Same email applying to a DIFFERENT job -> 201 Created
    const secondJobRes = await fetch(`${ctx.baseUrl}/api/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...basePayload,
        jobId: 'JOB-UX-103',
      }),
    });
    assert.equal(secondJobRes.status, 201);
  });

  it('retrieves all applications with filters and retrieves individual applications by ID', async () => {
    ctx = await startTestServer();

    const listRes = await fetch(`${ctx.baseUrl}/api/applications`);
    assert.equal(listRes.status, 200);
    const allApps = await listRes.json();
    assert.equal(allApps.length, 8);

    const pendingRes = await fetch(`${ctx.baseUrl}/api/applications?status=Pending`);
    assert.equal(pendingRes.status, 200);
    const pendingApps = await pendingRes.json();
    assert.ok(pendingApps.length >= 2);
    assert.ok(pendingApps.every((a) => a.status === 'Pending'));

    const singleRes = await fetch(`${ctx.baseUrl}/api/applications/${allApps[0].id}`);
    assert.equal(singleRes.status, 200);
    const singleApp = await singleRes.json();
    assert.equal(singleApp.id, allApps[0].id);

    const missingRes = await fetch(`${ctx.baseUrl}/api/applications/APP-9999-9999`);
    assert.equal(missingRes.status, 404);
  });

  it('updates application status across Pending, Shortlisted, Rejected, Selected and rejects invalid statuses', async () => {
    ctx = await startTestServer();

    const createRes = await fetch(`${ctx.baseUrl}/api/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Arjun Mehta',
        email: 'arjun.mehta@example.com',
        phone: '+91 98765 43210',
        jobId: 'JOB-QA-104',
        resumeUrl: 'https://example.com/resumes/arjun.pdf',
        coverLetter:
          'QA automation engineer experienced in Playwright, API testing, and CI/CD pipelines.',
      }),
    });
    assert.equal(createRes.status, 201);
    const appRecord = await createRes.json();

    // Invalid status -> 400
    const badStatusRes = await fetch(
      `${ctx.baseUrl}/api/applications/${appRecord.id}/status`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'UnknownStage' }),
      }
    );
    assert.equal(badStatusRes.status, 400);

    // Valid status transitions: Pending -> Shortlisted -> Selected -> Rejected
    for (const nextStatus of ['Shortlisted', 'Selected', 'Rejected']) {
      const updateRes = await fetch(
        `${ctx.baseUrl}/api/applications/${appRecord.id}/status`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            status: nextStatus,
            actor: 'Priya Menon',
            note: `Updated status to ${nextStatus} during verification.`,
          }),
        }
      );
      assert.equal(updateRes.status, 200);
      const updated = await updateRes.json();
      assert.equal(updated.status, nextStatus);
      assert.equal(updated.statusHistory.at(-1).status, nextStatus);
    }

    // Verify linked candidate was synchronized to Rejected
    const candRes = await fetch(
      `${ctx.baseUrl}/api/candidates/${appRecord.candidateId}`
    );
    assert.equal(candRes.status, 200);
    const linkedCand = await candRes.json();
    assert.equal(linkedCand.stage, 'Rejected');
    assert.equal(linkedCand.applicationStatus, 'Rejected');
  });
});

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/app.js';
import { createStore } from '../src/store.js';
import {
  validateCandidatePayload,
  validateEvaluationPayload,
  validateInterviewPayload,
  validateOfferPayload,
} from '../src/validation.js';
import {
  WORKFLOW_STAGES,
  calculateSkillMatch,
  canTransition,
} from '../src/workflow.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../../data');

function startTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'recruit-test-'));
  const runtimeFile = path.join(tmpDir, 'runtime-candidates.json');
  const store = createStore({ dataDir: DATA_DIR, runtimeFile });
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

describe('Workflow State Machine & Skill Matching', () => {
  it('enforces allowed forward and terminal transitions', () => {
    assert.equal(canTransition('Applied', 'Screening'), true);
    assert.equal(canTransition('Applied', 'Rejected'), true);
    assert.equal(canTransition('Applied', 'Withdrawn'), true);

    // Illegal jumps
    assert.equal(canTransition('Applied', 'Offer'), false);
    assert.equal(canTransition('Applied', 'Hired'), false);
    assert.equal(canTransition('Screening', 'Hired'), false);

    // Terminal states allow zero outgoing transitions
    for (const terminal of ['Hired', 'Rejected', 'Withdrawn']) {
      for (const target of WORKFLOW_STAGES) {
        assert.equal(canTransition(terminal, target), false);
      }
    }
  });

  it('computes case-insensitive skill match percentages accurately', () => {
    const res = calculateSkillMatch(
      ['react', 'TypeScript', 'GraphQL'],
      ['React', 'TypeScript', 'CSS', 'Accessibility']
    );
    assert.equal(res.scorePercent, 50);
    assert.deepEqual(res.matchedSkills, ['React', 'TypeScript']);
    assert.deepEqual(res.missingSkills, ['CSS', 'Accessibility']);
  });
});

describe('Supplied Mock Input & Practice Data Validation', () => {
  const store = createStore({ dataDir: DATA_DIR });
  const jobs = store.loadJobs();
  const mockInput = store.loadMockInput();
  const practiceData = store.loadPracticeData();

  it('validates all valid mock inputs without errors', () => {
    for (const entry of mockInput.validInputs) {
      const result = validateCandidatePayload(entry.payload, jobs);
      assert.equal(
        result.valid,
        true,
        `Expected valid mock input "${entry.label}" to pass, got: ${JSON.stringify(result.errors)}`
      );
    }
  });

  it('rejects all invalid mock inputs with expected field-level errors', () => {
    for (const entry of mockInput.invalidInputs) {
      const result = validateCandidatePayload(entry.payload, jobs);
      assert.equal(result.valid, false);
      for (const expectedField of entry.expectedErrors) {
        assert.ok(
          result.errors[expectedField],
          `Expected error on "${expectedField}" for "${entry.label}", got: ${JSON.stringify(result.errors)}`
        );
      }
    }
  });

  it('verifies all practice cohort records conform to candidate schema', () => {
    assert.equal(practiceData.length, 8);
    const stagesPresent = new Set(practiceData.map((c) => c.stage));
    for (const stage of WORKFLOW_STAGES) {
      assert.ok(stagesPresent.has(stage), `Missing stage ${stage} in practice data`);
    }

    for (const candidate of practiceData) {
      const check = validateCandidatePayload(candidate, jobs, {
        isUpdate: true,
        currentCandidateId: candidate.id,
      });
      assert.equal(
        check.valid,
        true,
        `Practice record ${candidate.id} failed validation: ${JSON.stringify(check.errors)}`
      );
    }
  });

  it('validates interview, evaluation, and offer sub-forms', () => {
    const badVideo = validateInterviewPayload({
      round: 'Tech',
      scheduledAt: '2026-12-20T10:00',
      mode: 'Video',
      interviewer: 'Alex',
      meetingLink: '',
    });
    assert.equal(badVideo.valid, false);
    assert.ok(badVideo.errors.meetingLink);

    const badEval = validateEvaluationPayload({
      technical: 6,
      communication: 4,
      problemSolving: 0,
      overallRecommendation: 'Maybe',
      evaluator: 'A',
      comments: 'ok',
    });
    assert.equal(badEval.valid, false);
    assert.ok(badEval.errors.technical);
    assert.ok(badEval.errors.problemSolving);
    assert.ok(badEval.errors.overallRecommendation);

    const badOffer = validateOfferPayload({
      offeredSalary: -100,
      expiresOn: '2027-01-20',
      joiningDate: '2027-01-10',
    });
    assert.equal(badOffer.valid, false);
    assert.ok(badOffer.errors.offeredSalary);
    assert.ok(badOffer.errors.joiningDate);
  });
});

describe('Recruitment Portal REST API End-to-End Integration', () => {
  let ctx = null;

  afterEach(async () => {
    if (ctx) {
      await ctx.close();
      ctx = null;
    }
  });

  it('serves health, jobs, workflow metadata, and practice cohort', async () => {
    ctx = await startTestServer();
    const [health, jobs, wf, cands] = await Promise.all([
      fetch(`${ctx.baseUrl}/api/health`).then((r) => r.json()),
      fetch(`${ctx.baseUrl}/api/jobs`).then((r) => r.json()),
      fetch(`${ctx.baseUrl}/api/workflow`).then((r) => r.json()),
      fetch(`${ctx.baseUrl}/api/candidates`).then((r) => r.json()),
    ]);

    assert.equal(health.status, 'ok');
    assert.equal(jobs.length, 5);
    assert.deepEqual(wf.stages, WORKFLOW_STAGES);
    assert.equal(cands.length, 8);
  });

  it('handles full candidate workflow lifecycle from Applied to Hired with validation guardrails', async () => {
    ctx = await startTestServer();
    const mock = ctx.store.loadMockInput();
    const validPayload = mock.validInputs[0].payload;

    // 1. Submit invalid mock input -> 400
    const badRes = await fetch(`${ctx.baseUrl}/api/candidates`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(mock.invalidInputs[0].payload),
    });
    assert.equal(badRes.status, 400);
    const badJson = await badRes.json();
    assert.ok(badJson.errors.email);

    // 2. Submit valid mock input -> 201
    const createRes = await fetch(`${ctx.baseUrl}/api/candidates`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validPayload),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.stage, 'Applied');
    assert.match(created.id, /^CAND-\d{4}-\d+$/);

    // 3. Duplicate active email + role -> 400
    const dupRes = await fetch(`${ctx.baseUrl}/api/candidates`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validPayload),
    });
    assert.equal(dupRes.status, 400);

    // 4. Illegal direct jump Applied -> Hired -> 409
    const illegalJump = await fetch(
      `${ctx.baseUrl}/api/candidates/${created.id}/transition`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetStage: 'Hired',
          actor: 'QA Tester',
          note: 'Attempting illegal skip',
        }),
      }
    );
    assert.equal(illegalJump.status, 409);

    // 5. Valid progression Applied -> Screening -> Interview -> Assessment -> Offer -> Hired
    const steps = [
      { targetStage: 'Screening', actor: 'Priya Menon', note: 'Skill match verified.' },
      { targetStage: 'Interview', actor: 'Priya Menon', note: 'Advancing to tech interview.' },
      { targetStage: 'Assessment', actor: 'Vikram Kulkarni', note: 'Strong pairing session.' },
      {
        targetStage: 'Offer',
        actor: 'Priya Menon',
        note: 'Extending formal offer.',
        offer: {
          offeredSalary: 2300000,
          currency: 'INR',
          expiresOn: '2026-12-28',
          joiningDate: '2027-01-20',
          notes: 'Standard offer terms',
        },
      },
      { targetStage: 'Hired', actor: 'Priya Menon', note: 'Offer accepted by candidate.' },
    ];

    for (const step of steps) {
      const trRes = await fetch(
        `${ctx.baseUrl}/api/candidates/${created.id}/transition`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(step),
        }
      );
      assert.equal(trRes.status, 200);
      const updated = await trRes.json();
      assert.equal(updated.stage, step.targetStage);
    }

    // 6. Verify terminal lock after Hired -> 409
    const postHired = await fetch(
      `${ctx.baseUrl}/api/candidates/${created.id}/transition`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetStage: 'Rejected',
          actor: 'QA Tester',
          note: 'Cannot reject hired candidate.',
        }),
      }
    );
    assert.equal(postHired.status, 409);

    // 7. Track application by ID
    const trackRes = await fetch(
      `${ctx.baseUrl}/api/candidates/track?query=${encodeURIComponent(created.id)}`
    );
    assert.equal(trackRes.status, 200);
    const tracked = await trackRes.json();
    assert.equal(tracked[0].stage, 'Hired');
    assert.equal(tracked[0].timeline.length, 6);
  });

  it('supports interview scheduling, evaluation scorecards, dataset loading, reset, and deletion', async () => {
    ctx = await startTestServer();

    // Load mock input batch
    const loadRes = await fetch(`${ctx.baseUrl}/api/datasets/load-mock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ index: 1 }),
    });
    assert.equal(loadRes.status, 201);
    const loadJson = await loadRes.json();
    assert.equal(loadJson.addedCount, 1);
    const candId = loadJson.added[0].id;

    // Schedule interview
    const ivRes = await fetch(
      `${ctx.baseUrl}/api/candidates/${candId}/interviews`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          round: 'Backend Pairing',
          scheduledAt: '2026-12-21T11:00',
          mode: 'Video',
          interviewer: 'Siddharth Rao',
          meetingLink: 'https://meet.example.com/backend-pairing',
        }),
      }
    );
    assert.equal(ivRes.status, 201);

    // Save evaluation scorecard
    const evalRes = await fetch(
      `${ctx.baseUrl}/api/candidates/${candId}/evaluation`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          technical: 5,
          communication: 4,
          problemSolving: 5,
          overallRecommendation: 'Strong Hire',
          evaluator: 'Siddharth Rao',
          comments: 'Clean API validation design.',
        }),
      }
    );
    assert.equal(evalRes.status, 200);
    const evalData = await evalRes.json();
    assert.equal(evalData.evaluation.overallRecommendation, 'Strong Hire');

    // Reset back to practice cohort
    const resetRes = await fetch(`${ctx.baseUrl}/api/datasets/reset-practice`, {
      method: 'POST',
    });
    assert.equal(resetRes.status, 200);
    const resetData = await resetRes.json();
    assert.equal(resetData.count, 8);

    // Delete a record and verify 404 thereafter
    const delRes = await fetch(`${ctx.baseUrl}/api/candidates/CAND-2026-1008`, {
      method: 'DELETE',
    });
    assert.equal(delRes.status, 200);
    const missingRes = await fetch(
      `${ctx.baseUrl}/api/candidates/CAND-2026-1008`
    );
    assert.equal(missingRes.status, 404);
  });
});

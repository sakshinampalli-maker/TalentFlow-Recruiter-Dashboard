import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Play,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import { api } from '../api.js';

export function DatasetLab({
  datasets,
  candidates,
  onReload,
  notify,
}) {
  const [validationResults, setValidationResults] = useState([]);
  const [guardrailResult, setGuardrailResult] = useState(null);
  const [busy, setBusy] = useState(false);

  const mockValid = datasets?.mockInput?.validInputs || [];
  const mockInvalid = datasets?.mockInput?.invalidInputs || [];

  async function handleImportMock(index) {
    setBusy(true);
    try {
      const res = await api.loadMockInput(index);
      await onReload();
      if (res.addedCount > 0) {
        notify?.(`Imported ${res.addedCount} valid mock candidate(s).`);
      } else {
        notify?.(
          `Skipped duplicate mock candidate (${res.skipped[0]?.errors?.email || 'already active'}).`
        );
      }
    } catch (err) {
      notify?.(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRunInvalidMocks() {
    setBusy(true);
    const logs = [];
    for (const item of mockInvalid) {
      try {
        await api.createCandidate(item.payload);
        logs.push({
          label: item.label,
          passedGuardrail: false,
          status: 201,
          errors: { _form: 'Unexpectedly accepted invalid payload!' },
        });
      } catch (err) {
        logs.push({
          label: item.label,
          passedGuardrail: err.status === 400,
          status: err.status,
          message: err.message,
          errors: err.errors || {},
        });
      }
    }
    setValidationResults(logs);
    setBusy(false);
  }

  async function handleTestTransitionGuardrail() {
    const applied = candidates.find((c) => c.stage === 'Applied') || candidates[0];
    if (!applied) return;
    setBusy(true);
    try {
      const illegalTarget = applied.stage === 'Hired' ? 'Applied' : 'Hired';
      await api.transitionCandidate(applied.id, {
        targetStage: illegalTarget,
        actor: 'Guardrail Verifier',
        note: 'Testing invalid transition jump.',
      });
      setGuardrailResult({
        blocked: false,
        message: 'Unexpectedly allowed illegal transition.',
      });
    } catch (err) {
      setGuardrailResult({
        blocked: true,
        status: err.status,
        candidateId: applied.id,
        fromStage: applied.stage,
        attemptedStage: applied.stage === 'Hired' ? 'Applied' : 'Hired',
        message: err.message,
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleResetPractice() {
    setBusy(true);
    try {
      const res = await api.resetPracticeData();
      await onReload();
      setValidationResults([]);
      setGuardrailResult(null);
      notify?.(`Reset pipeline to ${res.count} Practice Cohort candidates.`);
    } catch (err) {
      notify?.(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Datasets & Validation Lab</h1>
          <p className="page-subtitle">
            Inspect simulated Mock Input and Practice Data cohorts, and interactively verify validation & workflow guardrails.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy}
          onClick={handleResetPractice}
        >
          <RotateCcw size={16} />
          Reset to Practice Cohort ({datasets?.practiceDataCount || 8})
        </button>
      </div>

      <div className="form-grid" style={{ alignItems: 'start' }}>
        {/* Valid Mock Inputs */}
        <div className="card card-pad">
          <h2
            style={{
              margin: '0 0 0.5rem',
              fontSize: '1.05rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
            }}
          >
            <Database size={17} />
            Valid Mock Inputs (`data/mock-input.json`)
          </h2>
          <p className="field-hint" style={{ marginTop: 0 }}>
            Import simulated candidate records through the full intake validation pipeline.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            {mockValid.map((item, idx) => (
              <div
                key={item.label}
                style={{
                  padding: '0.75rem',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--surface-subtle)',
                  border: '1px solid var(--border)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '0.6rem',
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <div style={{ fontWeight: 600 }}>{item.label}</div>
                  <div className="field-hint">
                    {item.payload.fullName} · {item.payload.email} · {item.payload.jobId}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-soft-primary"
                  disabled={busy}
                  onClick={() => handleImportMock(idx)}
                >
                  <Play size={14} />
                  Import
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Validation & Guardrail Tests */}
        <div className="card card-pad">
          <h2
            style={{
              margin: '0 0 0.5rem',
              fontSize: '1.05rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
            }}
          >
            <ShieldAlert size={17} />
            Live Validation & Guardrail Checks
          </h2>
          <p className="field-hint" style={{ marginTop: 0 }}>
            Submit intentionally invalid mock payloads and illegal stage jumps against the client-side validation & workflow engine.
          </p>

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm"
              disabled={busy}
              onClick={handleRunInvalidMocks}
            >
              <AlertTriangle size={14} />
              Test Invalid Mock Inputs ({mockInvalid.length})
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={busy}
              onClick={handleTestTransitionGuardrail}
            >
              <ShieldAlert size={14} />
              Test Illegal Stage Jump
            </button>
          </div>

          {validationResults.length > 0 && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.6rem',
                marginTop: '0.9rem',
              }}
            >
              {validationResults.map((res) => (
                <div key={res.label} className="alert alert-success">
                  <CheckCircle2 size={17} style={{ flexShrink: 0, marginTop: 2 }} />
                  <div style={{ width: '100%' }}>
                    <strong>
                      {res.label} — HTTP {res.status} Rejected Safely
                    </strong>
                    <ul style={{ margin: '0.35rem 0 0', paddingLeft: '1.15rem' }}>
                      {Object.entries(res.errors).map(([field, msg]) => (
                        <li key={field}>
                          <code>{field}</code>: {msg}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ))}
            </div>
          )}

          {guardrailResult && (
            <div
              className={`alert ${
                guardrailResult.blocked ? 'alert-success' : 'alert-error'
              }`}
              style={{ marginTop: '0.9rem' }}
            >
              <CheckCircle2 size={17} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>
                  Workflow Guardrail Verified (HTTP {guardrailResult.status})
                </strong>
                <div>
                  Candidate <code>{guardrailResult.candidateId}</code> cannot jump from{' '}
                  <strong>{guardrailResult.fromStage}</strong> directly to{' '}
                  <strong>{guardrailResult.attemptedStage}</strong>: {guardrailResult.message}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

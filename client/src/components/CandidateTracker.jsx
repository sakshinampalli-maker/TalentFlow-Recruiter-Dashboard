import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Search,
  UserX,
} from 'lucide-react';
import { api } from '../api.js';
import { formatCurrency, formatDate, formatDateTime } from '../utils/format.js';
import { StageBadge } from './StageBadge.jsx';

const HAPPY_PATH = [
  'Applied',
  'Screening',
  'Interview',
  'Assessment',
  'Offer',
  'Hired',
];

export function CandidateTracker({
  candidates,
  initialQuery = '',
  onUpdated,
  notify,
}) {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState([]);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [withdrawTarget, setWithdrawTarget] = useState(null);
  const [withdrawReason, setWithdrawReason] = useState('');
  const [withdrawErr, setWithdrawErr] = useState('');

  async function runLookup(targetQuery) {
    const clean = (targetQuery ?? query).trim();
    if (!clean) {
      setError('Enter an Application ID (e.g., CAND-2026-1001) or Email address.');
      setResults([]);
      setSearched(false);
      return;
    }
    setLoading(true);
    setError('');
    setSearched(true);
    try {
      const list = await api.trackCandidate(clean);
      setResults(list);
    } catch (err) {
      setResults([]);
      setError(err.message || 'No matching application found.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (initialQuery) {
      setQuery(initialQuery);
      runLookup(initialQuery);
    }
  }, [initialQuery]);

  async function handleWithdraw(e) {
    e.preventDefault();
    if (!withdrawTarget) return;
    if (withdrawReason.trim().length < 5) {
      setWithdrawErr('Please provide a reason (at least 5 characters).');
      return;
    }
    setWithdrawErr('');
    try {
      const updated = await api.transitionCandidate(withdrawTarget.id, {
        targetStage: 'Withdrawn',
        actor: `${withdrawTarget.fullName} (Candidate)`,
        note: withdrawReason.trim(),
      });
      setResults((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      onUpdated?.(updated);
      notify?.(`Application ${updated.id} has been withdrawn.`);
      setWithdrawTarget(null);
      setWithdrawReason('');
    } catch (err) {
      setWithdrawErr(err.message);
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Candidate Status Tracker</h1>
          <p className="page-subtitle">
            Look up any application by Application ID or Email to view real-time workflow progress, interviews, and offers.
          </p>
        </div>
      </div>

      <div className="card card-pad" style={{ marginBottom: '1rem' }}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runLookup();
          }}
          style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}
        >
          <div className="search-box" style={{ maxWidth: 460 }}>
            <Search size={16} />
            <input
              className="input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Enter Application ID (APP-2026-1001 or CAND-2026-1001) or Email..."
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Searching...' : 'Track Status'}
          </button>
        </form>

        {candidates.length > 0 && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
              flexWrap: 'wrap',
              marginTop: '0.85rem',
            }}
          >
            <span className="field-hint">Quick sample lookup:</span>
            {candidates.slice(0, 5).map((c) => (
              <button
                key={c.id}
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setQuery(c.id);
                  runLookup(c.id);
                }}
              >
                {c.id} ({c.stage})
              </button>
            ))}
          </div>
        )}
      </div>

      {error && (
        <div className="alert alert-error" style={{ marginBottom: '1rem' }}>
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {searched && results.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {results.map((cand) => {
            const currentIndex = HAPPY_PATH.indexOf(cand.stage);
            const isClosedNegative =
              cand.stage === 'Rejected' || cand.stage === 'Withdrawn';

            return (
              <div key={cand.id} className="card card-pad">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '0.75rem',
                    alignItems: 'center',
                  }}
                >
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        flexWrap: 'wrap',
                      }}
                    >
                      <h2 style={{ margin: 0, fontSize: '1.2rem' }}>
                        {cand.fullName}
                      </h2>
                      <StageBadge stage={cand.stage} />
                    </div>
                    <div className="field-hint">
                      {cand.id} · {cand.jobTitle} ({cand.jobLocation})
                    </div>
                  </div>

                  {!cand.isTerminal && (
                    <button
                      type="button"
                      className="btn btn-soft-danger btn-sm"
                      onClick={() => {
                        setWithdrawTarget(cand);
                        setWithdrawReason('');
                        setWithdrawErr('');
                      }}
                    >
                      <UserX size={15} />
                      Withdraw Application
                    </button>
                  )}
                </div>

                {/* Progress Stepper */}
                <div className="tracker-steps">
                  {HAPPY_PATH.map((st, idx) => {
                    let cls = 'tracker-node';
                    if (!isClosedNegative && currentIndex !== -1) {
                      if (idx < currentIndex) cls += ' done';
                      else if (idx === currentIndex) cls += ' active';
                    }
                    return (
                      <div key={st} className={cls}>
                        {idx + 1}. {st}
                      </div>
                    );
                  })}
                </div>

                {isClosedNegative && (
                  <div className="alert alert-warning" style={{ marginBottom: '0.9rem' }}>
                    <span>
                      Application closed with status <strong>{cand.stage}</strong>. See timeline notes below for details.
                    </span>
                  </div>
                )}

                {withdrawTarget?.id === cand.id && (
                  <form
                    onSubmit={handleWithdraw}
                    className="card card-pad"
                    style={{
                      marginBottom: '1rem',
                      background: 'var(--danger-soft)',
                      borderColor: '#fecaca',
                    }}
                  >
                    <strong>Withdraw Application {cand.id}</strong>
                    <div className="form-field" style={{ marginTop: '0.5rem' }}>
                      <label className="form-label">
                        Reason for withdrawing (min 5 characters)
                      </label>
                      <input
                        className="input"
                        value={withdrawReason}
                        onChange={(e) => setWithdrawReason(e.target.value)}
                        placeholder="e.g., Accepted another offer"
                      />
                      {withdrawErr && (
                        <span className="field-error">{withdrawErr}</span>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.6rem' }}>
                      <button type="submit" className="btn btn-danger btn-sm">
                        Confirm Withdrawal
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setWithdrawTarget(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}

                {cand.interviews?.length > 0 && (
                  <div style={{ marginBottom: '1rem' }}>
                    <strong
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        marginBottom: '0.4rem',
                      }}
                    >
                      <Calendar size={16} /> Scheduled Interviews
                    </strong>
                    {cand.interviews.map((iv) => (
                      <div
                        key={iv.id}
                        className="card"
                        style={{
                          padding: '0.65rem 0.85rem',
                          background: 'var(--surface-subtle)',
                          marginTop: '0.4rem',
                        }}
                      >
                        <strong>{iv.round}</strong> ({iv.mode}) —{' '}
                        {formatDateTime(iv.scheduledAt)} with {iv.interviewer}
                      </div>
                    ))}
                  </div>
                )}

                {cand.offer && (
                  <div className="alert alert-success" style={{ marginBottom: '1rem' }}>
                    <div>
                      <strong>Offer Extended:</strong>{' '}
                      {formatCurrency(cand.offer.offeredSalary, cand.offer.currency)}{' '}
                      · Joining Date: {formatDate(cand.offer.joiningDate)} · Valid until{' '}
                      {formatDate(cand.offer.expiresOn)}
                    </div>
                  </div>
                )}

                <div>
                  <strong style={{ display: 'block', marginBottom: '0.5rem' }}>
                    Status History
                  </strong>
                  <div className="timeline">
                    {[...(cand.timeline || [])].reverse().map((evt) => (
                      <div key={evt.id} className="timeline-item">
                        <span className="timeline-dot" />
                        <div style={{ fontWeight: 600 }}>
                          {evt.action} ({evt.stage})
                        </div>
                        <div className="field-hint">
                          {formatDateTime(evt.timestamp)} · {evt.actor}
                        </div>
                        <div style={{ fontSize: '0.88rem' }}>{evt.note}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

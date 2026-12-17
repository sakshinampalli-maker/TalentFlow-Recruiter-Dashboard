import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  FileText,
  Mail,
  MapPin,
  Phone,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api.js';
import { formatCurrency, formatDate, formatDateTime, getInitials } from '../utils/format.js';
import { StageBadge } from './StageBadge.jsx';

export function CandidateDrawer({
  candidate,
  onClose,
  onUpdated,
  onDeleted,
  notify,
}) {
  const [tab, setTab] = useState('workflow');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Transition state
  const [targetStage, setTargetStage] = useState('');
  const [actor, setActor] = useState('Priya Menon (Recruiter)');
  const [note, setNote] = useState('');

  // Offer state (also used inline when transitioning to Offer)
  const [offerForm, setOfferForm] = useState({
    offeredSalary: '',
    currency: 'INR',
    expiresOn: '',
    joiningDate: '',
    notes: '',
  });

  // Interview state
  const [interviewForm, setInterviewForm] = useState({
    round: '',
    scheduledAt: '',
    mode: 'Video',
    interviewer: '',
    meetingLink: '',
    notes: '',
  });

  // Evaluation state
  const [evalForm, setEvalForm] = useState({
    technical: 4,
    communication: 4,
    problemSolving: 4,
    overallRecommendation: 'Hire',
    evaluator: 'Vikram Kulkarni',
    comments: '',
  });

  useEffect(() => {
    if (!candidate) return;
    setFormError('');
    setFieldErrors({});
    setConfirmDelete(false);
    setTargetStage(candidate.allowedTransitions?.[0] || '');
    setNote('');
    setOfferForm({
      offeredSalary: candidate.offer?.offeredSalary || candidate.expectedSalaryMax || '',
      currency: candidate.offer?.currency || 'INR',
      expiresOn: candidate.offer?.expiresOn || '2026-12-28',
      joiningDate: candidate.offer?.joiningDate || '2027-01-18',
      notes: candidate.offer?.notes || '',
    });
    if (candidate.evaluation) {
      setEvalForm({
        technical: candidate.evaluation.technical,
        communication: candidate.evaluation.communication,
        problemSolving: candidate.evaluation.problemSolving,
        overallRecommendation: candidate.evaluation.overallRecommendation,
        evaluator: candidate.evaluation.evaluator,
        comments: candidate.evaluation.comments,
      });
    } else {
      setEvalForm({
        technical: 4,
        communication: 4,
        problemSolving: 4,
        overallRecommendation: 'Hire',
        evaluator: 'Vikram Kulkarni',
        comments: '',
      });
    }
  }, [candidate]);

  if (!candidate) return null;

  async function handleTransition(e) {
    e.preventDefault();
    setFormError('');
    setFieldErrors({});
    setBusy(true);
    try {
      const payload = {
        targetStage,
        actor,
        note,
      };
      if (targetStage === 'Offer') {
        payload.offer = {
          offeredSalary: Number(offerForm.offeredSalary),
          currency: offerForm.currency,
          expiresOn: offerForm.expiresOn,
          joiningDate: offerForm.joiningDate,
          notes: offerForm.notes,
        };
      }
      const updated = await api.transitionCandidate(candidate.id, payload);
      onUpdated?.(updated);
      notify?.(`Moved ${candidate.fullName} to ${updated.stage}.`);
      setNote('');
    } catch (err) {
      setFormError(err.message);
      setFieldErrors(err.errors || {});
    } finally {
      setBusy(false);
    }
  }

  async function handleScheduleInterview(e) {
    e.preventDefault();
    setFormError('');
    setFieldErrors({});
    setBusy(true);
    try {
      const updated = await api.scheduleInterview(candidate.id, {
        ...interviewForm,
        actor,
      });
      onUpdated?.(updated);
      notify?.(`Scheduled "${interviewForm.round}" for ${candidate.fullName}.`);
      setInterviewForm({
        round: '',
        scheduledAt: '',
        mode: 'Video',
        interviewer: '',
        meetingLink: '',
        notes: '',
      });
    } catch (err) {
      setFormError(err.message);
      setFieldErrors(err.errors || {});
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveEvaluation(e) {
    e.preventDefault();
    setFormError('');
    setFieldErrors({});
    setBusy(true);
    try {
      const updated = await api.saveEvaluation(candidate.id, evalForm);
      onUpdated?.(updated);
      notify?.(`Saved evaluation scorecard for ${candidate.fullName}.`);
    } catch (err) {
      setFormError(err.message);
      setFieldErrors(err.errors || {});
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveOffer(e) {
    e.preventDefault();
    setFormError('');
    setFieldErrors({});
    setBusy(true);
    try {
      const updated = await api.saveOffer(candidate.id, {
        ...offerForm,
        offeredSalary: Number(offerForm.offeredSalary),
        actor,
      });
      onUpdated?.(updated);
      notify?.(`Saved offer details for ${candidate.fullName}.`);
    } catch (err) {
      setFormError(err.message);
      setFieldErrors(err.errors || {});
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    setBusy(true);
    try {
      await api.deleteCandidate(candidate.id);
      notify?.(`Removed ${candidate.fullName} (${candidate.id}).`);
      onDeleted?.(candidate.id);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Candidate details for ${candidate.fullName}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="drawer-panel">
        <div className="drawer-header">
          <div style={{ display: 'flex', gap: '0.85rem', alignItems: 'center' }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                background: 'var(--primary-soft)',
                color: 'var(--primary)',
                fontWeight: 700,
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
              }}
            >
              {getInitials(candidate.fullName)}
            </div>
            <div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  flexWrap: 'wrap',
                }}
              >
                <h2 style={{ margin: 0, fontSize: '1.15rem' }}>
                  {candidate.fullName}
                </h2>
                <StageBadge stage={candidate.stage} />
              </div>
              <div className="field-hint" style={{ marginTop: 2 }}>
                {candidate.id} · {candidate.jobTitle} ·{' '}
                <strong>{candidate.skillMatch?.scorePercent ?? 0}%</strong> skill match
              </div>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-sm"
            aria-label="Close drawer"
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>

        {/* Sub-navigation */}
        <div
          style={{
            padding: '0.6rem 1.25rem',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            gap: '0.4rem',
            flexWrap: 'wrap',
            background: 'var(--surface-subtle)',
          }}
        >
          <button
            type="button"
            className={`nav-tab ${tab === 'workflow' ? 'active' : ''}`}
            onClick={() => setTab('workflow')}
          >
            Workflow & Actions
          </button>
          <button
            type="button"
            className={`nav-tab ${tab === 'profile' ? 'active' : ''}`}
            onClick={() => setTab('profile')}
          >
            Profile & Screening
          </button>
          <button
            type="button"
            className={`nav-tab ${tab === 'timeline' ? 'active' : ''}`}
            onClick={() => setTab('timeline')}
          >
            Audit Timeline ({candidate.timeline?.length || 0})
          </button>
        </div>

        <div className="drawer-body">
          {formError && (
            <div className="alert alert-error">
              <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>{formError}</div>
            </div>
          )}

          {tab === 'workflow' && (
            <>
              {/* Stage Transition Card */}
              <div className="card card-pad">
                <h3 style={{ margin: '0 0 0.75rem', fontSize: '1rem' }}>
                  Stage Transition Control
                </h3>

                {candidate.isTerminal ? (
                  <div className="alert alert-info">
                    <span>
                      This application is in terminal stage{' '}
                      <strong>{candidate.stage}</strong>. Further stage transitions are locked by workflow policy.
                    </span>
                  </div>
                ) : (
                  <form onSubmit={handleTransition} noValidate>
                    <div className="form-grid">
                      <div className="form-field">
                        <label className="form-label" htmlFor="targetStage">
                          Next Allowed Stage
                        </label>
                        <select
                          id="targetStage"
                          className={`select ${fieldErrors.targetStage ? 'has-error' : ''}`}
                          value={targetStage}
                          onChange={(e) => setTargetStage(e.target.value)}
                        >
                          {candidate.allowedTransitions.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                        {fieldErrors.targetStage && (
                          <span className="field-error">
                            {fieldErrors.targetStage}
                          </span>
                        )}
                      </div>

                      <div className="form-field">
                        <label className="form-label" htmlFor="transitionActor">
                          Reviewer / Actor
                        </label>
                        <input
                          id="transitionActor"
                          className={`input ${fieldErrors.actor ? 'has-error' : ''}`}
                          value={actor}
                          onChange={(e) => setActor(e.target.value)}
                        />
                        {fieldErrors.actor && (
                          <span className="field-error">{fieldErrors.actor}</span>
                        )}
                      </div>

                      {targetStage === 'Offer' && (
                        <>
                          <div className="form-field">
                            <label className="form-label">Offered Salary (INR)</label>
                            <input
                              type="number"
                              className={`input ${
                                fieldErrors.offeredSalary ? 'has-error' : ''
                              }`}
                              value={offerForm.offeredSalary}
                              onChange={(e) =>
                                setOfferForm((p) => ({
                                  ...p,
                                  offeredSalary: e.target.value,
                                }))
                              }
                            />
                            {fieldErrors.offeredSalary && (
                              <span className="field-error">
                                {fieldErrors.offeredSalary}
                              </span>
                            )}
                          </div>
                          <div className="form-field">
                            <label className="form-label">Offer Expires On</label>
                            <input
                              type="date"
                              className={`input ${
                                fieldErrors.expiresOn ? 'has-error' : ''
                              }`}
                              value={offerForm.expiresOn}
                              onChange={(e) =>
                                setOfferForm((p) => ({
                                  ...p,
                                  expiresOn: e.target.value,
                                }))
                              }
                            />
                            {fieldErrors.expiresOn && (
                              <span className="field-error">
                                {fieldErrors.expiresOn}
                              </span>
                            )}
                          </div>
                          <div className="form-field">
                            <label className="form-label">Expected Joining Date</label>
                            <input
                              type="date"
                              className={`input ${
                                fieldErrors.joiningDate ? 'has-error' : ''
                              }`}
                              value={offerForm.joiningDate}
                              onChange={(e) =>
                                setOfferForm((p) => ({
                                  ...p,
                                  joiningDate: e.target.value,
                                }))
                              }
                            />
                            {fieldErrors.joiningDate && (
                              <span className="field-error">
                                {fieldErrors.joiningDate}
                              </span>
                            )}
                          </div>
                          <div className="form-field">
                            <label className="form-label">Offer Terms Note</label>
                            <input
                              className="input"
                              value={offerForm.notes}
                              onChange={(e) =>
                                setOfferForm((p) => ({ ...p, notes: e.target.value }))
                              }
                              placeholder="Relocation, bonus, etc."
                            />
                          </div>
                        </>
                      )}

                      <div className="form-field full">
                        <label className="form-label" htmlFor="transitionNote">
                          Decision Note{' '}
                          <span className="field-hint">
                            ({targetStage === 'Rejected' ? 'min 10 chars' : 'min 5 chars'})
                          </span>
                        </label>
                        <textarea
                          id="transitionNote"
                          rows={2}
                          className={`textarea ${fieldErrors.note ? 'has-error' : ''}`}
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          placeholder="Document rationale for this workflow decision..."
                        />
                        {fieldErrors.note && (
                          <span className="field-error">{fieldErrors.note}</span>
                        )}
                      </div>
                    </div>

                    <div style={{ marginTop: '0.85rem' }}>
                      <button
                        type="submit"
                        className={`btn ${
                          targetStage === 'Rejected' ? 'btn-danger' : 'btn-primary'
                        }`}
                        disabled={busy || !targetStage}
                      >
                        <CheckCircle2 size={16} />
                        Confirm Move to {targetStage}
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Interview Scheduler */}
              <div className="card card-pad">
                <h3
                  style={{
                    margin: '0 0 0.75rem',
                    fontSize: '1rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                  }}
                >
                  <Calendar size={17} />
                  Interviews ({candidate.interviews?.length || 0})
                </h3>

                {candidate.interviews?.length > 0 && (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.5rem',
                      marginBottom: '0.9rem',
                    }}
                  >
                    {candidate.interviews.map((iv) => (
                      <div
                        key={iv.id}
                        style={{
                          padding: '0.65rem 0.8rem',
                          borderRadius: 'var(--radius-sm)',
                          background: 'var(--surface-subtle)',
                          border: '1px solid var(--border)',
                        }}
                      >
                        <div style={{ fontWeight: 600 }}>
                          {iv.round} · <span className="field-hint">{iv.mode}</span>
                        </div>
                        <div className="field-hint">
                          {formatDateTime(iv.scheduledAt)} with {iv.interviewer}
                        </div>
                        {iv.meetingLink && (
                          <a
                            href={iv.meetingLink}
                            target="_blank"
                            rel="noreferrer"
                            style={{
                              fontSize: '0.8rem',
                              color: 'var(--primary)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              marginTop: 2,
                            }}
                          >
                            Meeting Link <ExternalLink size={12} />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {!candidate.isTerminal && (
                  <form onSubmit={handleScheduleInterview} noValidate>
                    <div className="form-grid">
                      <div className="form-field">
                        <label className="form-label">Interview Round</label>
                        <input
                          className={`input ${fieldErrors.round ? 'has-error' : ''}`}
                          value={interviewForm.round}
                          onChange={(e) =>
                            setInterviewForm((p) => ({ ...p, round: e.target.value }))
                          }
                          placeholder="e.g., Technical Pairing"
                        />
                        {fieldErrors.round && (
                          <span className="field-error">{fieldErrors.round}</span>
                        )}
                      </div>

                      <div className="form-field">
                        <label className="form-label">Date & Time</label>
                        <input
                          type="datetime-local"
                          className={`input ${
                            fieldErrors.scheduledAt ? 'has-error' : ''
                          }`}
                          value={interviewForm.scheduledAt}
                          onChange={(e) =>
                            setInterviewForm((p) => ({
                              ...p,
                              scheduledAt: e.target.value,
                            }))
                          }
                        />
                        {fieldErrors.scheduledAt && (
                          <span className="field-error">
                            {fieldErrors.scheduledAt}
                          </span>
                        )}
                      </div>

                      <div className="form-field">
                        <label className="form-label">Mode</label>
                        <select
                          className="select"
                          value={interviewForm.mode}
                          onChange={(e) =>
                            setInterviewForm((p) => ({ ...p, mode: e.target.value }))
                          }
                        >
                          <option value="Video">Video</option>
                          <option value="Onsite">Onsite</option>
                          <option value="Phone">Phone</option>
                        </select>
                      </div>

                      <div className="form-field">
                        <label className="form-label">Interviewer</label>
                        <input
                          className={`input ${
                            fieldErrors.interviewer ? 'has-error' : ''
                          }`}
                          value={interviewForm.interviewer}
                          onChange={(e) =>
                            setInterviewForm((p) => ({
                              ...p,
                              interviewer: e.target.value,
                            }))
                          }
                          placeholder="Interviewer full name"
                        />
                        {fieldErrors.interviewer && (
                          <span className="field-error">
                            {fieldErrors.interviewer}
                          </span>
                        )}
                      </div>

                      {interviewForm.mode === 'Video' && (
                        <div className="form-field full">
                          <label className="form-label">Video Meeting URL</label>
                          <input
                            className={`input ${
                              fieldErrors.meetingLink ? 'has-error' : ''
                            }`}
                            value={interviewForm.meetingLink}
                            onChange={(e) =>
                              setInterviewForm((p) => ({
                                ...p,
                                meetingLink: e.target.value,
                              }))
                            }
                            placeholder="https://meet.example.com/..."
                          />
                          {fieldErrors.meetingLink && (
                            <span className="field-error">
                              {fieldErrors.meetingLink}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div style={{ marginTop: '0.85rem' }}>
                      <button type="submit" className="btn" disabled={busy}>
                        Schedule Interview
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Evaluation Scorecard */}
              <div className="card card-pad">
                <h3
                  style={{
                    margin: '0 0 0.75rem',
                    fontSize: '1rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                  }}
                >
                  <ClipboardCheck size={17} />
                  Evaluation Scorecard
                </h3>

                <form onSubmit={handleSaveEvaluation} noValidate>
                  <div className="form-grid">
                    {[
                      ['technical', 'Technical'],
                      ['communication', 'Communication'],
                      ['problemSolving', 'Problem Solving'],
                    ].map(([key, label]) => (
                      <div className="form-field" key={key}>
                        <span className="form-label">{label} (1–5)</span>
                        <div className="score-row">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <button
                              key={n}
                              type="button"
                              className={`score-pill ${
                                Number(evalForm[key]) === n ? 'active' : ''
                              }`}
                              onClick={() =>
                                setEvalForm((p) => ({ ...p, [key]: n }))
                              }
                            >
                              {n}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}

                    <div className="form-field">
                      <label className="form-label">Recommendation</label>
                      <select
                        className="select"
                        value={evalForm.overallRecommendation}
                        onChange={(e) =>
                          setEvalForm((p) => ({
                            ...p,
                            overallRecommendation: e.target.value,
                          }))
                        }
                      >
                        <option value="Strong Hire">Strong Hire</option>
                        <option value="Hire">Hire</option>
                        <option value="Hold">Hold</option>
                        <option value="No Hire">No Hire</option>
                      </select>
                    </div>

                    <div className="form-field full">
                      <label className="form-label">Evaluator Name</label>
                      <input
                        className={`input ${
                          fieldErrors.evaluator ? 'has-error' : ''
                        }`}
                        value={evalForm.evaluator}
                        onChange={(e) =>
                          setEvalForm((p) => ({ ...p, evaluator: e.target.value }))
                        }
                      />
                      {fieldErrors.evaluator && (
                        <span className="field-error">{fieldErrors.evaluator}</span>
                      )}
                    </div>

                    <div className="form-field full">
                      <label className="form-label">Feedback Comments</label>
                      <textarea
                        rows={2}
                        className={`textarea ${
                          fieldErrors.comments ? 'has-error' : ''
                        }`}
                        value={evalForm.comments}
                        onChange={(e) =>
                          setEvalForm((p) => ({ ...p, comments: e.target.value }))
                        }
                        placeholder="Summarize strengths, risks, and hire decision..."
                      />
                      {fieldErrors.comments && (
                        <span className="field-error">{fieldErrors.comments}</span>
                      )}
                    </div>
                  </div>
                  <div style={{ marginTop: '0.85rem' }}>
                    <button type="submit" className="btn" disabled={busy}>
                      Save Evaluation Scorecard
                    </button>
                  </div>
                </form>
              </div>

              {/* Offer Management (visible if offer exists or active candidate) */}
              {!candidate.isTerminal && (
                <div className="card card-pad">
                  <h3 style={{ margin: '0 0 0.75rem', fontSize: '1rem' }}>
                    Offer Configuration
                  </h3>
                  <form onSubmit={handleSaveOffer} noValidate>
                    <div className="form-grid">
                      <div className="form-field">
                        <label className="form-label">Offered Salary (INR)</label>
                        <input
                          type="number"
                          className="input"
                          value={offerForm.offeredSalary}
                          onChange={(e) =>
                            setOfferForm((p) => ({
                              ...p,
                              offeredSalary: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div className="form-field">
                        <label className="form-label">Expires On</label>
                        <input
                          type="date"
                          className="input"
                          value={offerForm.expiresOn}
                          onChange={(e) =>
                            setOfferForm((p) => ({
                              ...p,
                              expiresOn: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div className="form-field">
                        <label className="form-label">Joining Date</label>
                        <input
                          type="date"
                          className="input"
                          value={offerForm.joiningDate}
                          onChange={(e) =>
                            setOfferForm((p) => ({
                              ...p,
                              joiningDate: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div className="form-field">
                        <label className="form-label">Offer Notes</label>
                        <input
                          className="input"
                          value={offerForm.notes}
                          onChange={(e) =>
                            setOfferForm((p) => ({ ...p, notes: e.target.value }))
                          }
                        />
                      </div>
                    </div>
                    <div style={{ marginTop: '0.85rem' }}>
                      <button type="submit" className="btn" disabled={busy}>
                        Save Offer Terms
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* Danger Zone */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  paddingTop: '0.5rem',
                }}
              >
                {!confirmDelete ? (
                  <button
                    type="button"
                    className="btn btn-soft-danger btn-sm"
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Trash2 size={14} />
                    Delete Record
                  </button>
                ) : (
                  <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                    <span className="field-error">Confirm permanent delete?</span>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={busy}
                      onClick={handleDelete}
                    >
                      Yes, Delete
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setConfirmDelete(false)}
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'profile' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="card card-pad">
                <h3 style={{ margin: '0 0 0.75rem', fontSize: '1rem' }}>
                  Contact & Background
                </h3>
                <div className="form-grid" style={{ gap: '0.65rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Mail size={15} /> {candidate.email}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Phone size={15} /> {candidate.phone}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <MapPin size={15} /> {candidate.location}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <FileText size={15} /> {candidate.resumeFileName}
                  </div>
                  <div>
                    <span className="field-hint">Current Role: </span>
                    <strong>{candidate.currentRole}</strong>
                  </div>
                  <div>
                    <span className="field-hint">Experience: </span>
                    <strong>{candidate.yearsExperience} years</strong>
                  </div>
                  <div>
                    <span className="field-hint">Education: </span>
                    {candidate.education}
                  </div>
                  <div>
                    <span className="field-hint">Notice Period: </span>
                    {candidate.noticePeriodDays} days
                  </div>
                  <div>
                    <span className="field-hint">Expected CTC: </span>
                    <strong>
                      {formatCurrency(candidate.expectedSalaryMin)} –{' '}
                      {formatCurrency(candidate.expectedSalaryMax)}
                    </strong>
                  </div>
                  <div>
                    <span className="field-hint">Interview Slot: </span>
                    {candidate.preferredInterviewSlot}
                  </div>
                </div>
              </div>

              <div className="card card-pad">
                <h3 style={{ margin: '0 0 0.65rem', fontSize: '1rem' }}>
                  Skills Alignment ({candidate.skillMatch?.scorePercent ?? 0}%)
                </h3>
                <div className="tags-wrap">
                  {candidate.skills.map((s) => {
                    const matched = candidate.skillMatch?.matchedSkills?.some(
                      (m) => m.toLowerCase() === s.toLowerCase()
                    );
                    return (
                      <span
                        key={s}
                        className={`skill-chip ${matched ? 'matched' : ''}`}
                      >
                        {s}
                      </span>
                    );
                  })}
                </div>
                {candidate.skillMatch?.missingSkills?.length > 0 && (
                  <p className="field-hint" style={{ marginTop: '0.6rem' }}>
                    Missing role skills:{' '}
                    {candidate.skillMatch.missingSkills.join(', ')}
                  </p>
                )}
              </div>

              <div className="card card-pad">
                <h3 style={{ margin: '0 0 0.5rem', fontSize: '1rem' }}>
                  Professional Summary & Screening Answer
                </h3>
                <p style={{ margin: '0 0 0.75rem', fontSize: '0.9rem' }}>
                  {candidate.resumeSummary}
                </p>
                <div
                  style={{
                    padding: '0.75rem',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--surface-subtle)',
                    fontSize: '0.88rem',
                  }}
                >
                  <strong>Screening Response:</strong>
                  <p style={{ margin: '0.25rem 0 0' }}>
                    {candidate.screeningAnswer}
                  </p>
                </div>
              </div>

              {candidate.offer && (
                <div className="card card-pad">
                  <h3 style={{ margin: '0 0 0.5rem', fontSize: '1rem' }}>
                    Offer Summary
                  </h3>
                  <div>
                    Salary:{' '}
                    <strong>
                      {formatCurrency(
                        candidate.offer.offeredSalary,
                        candidate.offer.currency
                      )}
                    </strong>
                  </div>
                  <div>Joining Date: {formatDate(candidate.offer.joiningDate)}</div>
                  <div>Expires On: {formatDate(candidate.offer.expiresOn)}</div>
                  {candidate.offer.notes && (
                    <div className="field-hint">{candidate.offer.notes}</div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'timeline' && (
            <div className="card card-pad">
              <h3 style={{ margin: '0 0 1rem', fontSize: '1rem' }}>
                Workflow Audit Log
              </h3>
              <div className="timeline">
                {[...(candidate.timeline || [])].reverse().map((evt) => (
                  <div className="timeline-item" key={evt.id}>
                    <span className="timeline-dot" />
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: '0.5rem',
                        flexWrap: 'wrap',
                      }}
                    >
                      <strong>{evt.action}</strong>
                      <StageBadge stage={evt.stage} />
                    </div>
                    <div className="field-hint">
                      {evt.actor} · {formatDateTime(evt.timestamp)}
                    </div>
                    <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>
                      {evt.note}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

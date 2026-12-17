import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Check,
  CheckCircle2,
  FileText,
  MapPin,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import { api } from '../api.js';
import { formatCurrency } from '../utils/format.js';

const STEPS = [
  { id: 1, title: 'Select Role' },
  { id: 2, title: 'Profile & Contact' },
  { id: 3, title: 'Experience & Skills' },
  { id: 4, title: 'Screening & Comp' },
  { id: 5, title: 'Review & Submit' },
];

const INITIAL_FORM = {
  jobId: '',
  fullName: '',
  email: '',
  phone: '',
  location: '',
  portfolioUrl: '',
  linkedinUrl: '',
  workAuthorization: 'Authorized to work without sponsorship',
  noticePeriodDays: 30,
  yearsExperience: '',
  currentRole: '',
  education: '',
  skills: [],
  resumeFileName: '',
  resumeUrl: '',
  resumeSummary: '',
  coverLetter: '',
  screeningAnswer: '',
  expectedSalaryMin: '',
  expectedSalaryMax: '',
  preferredInterviewSlot: '',
  declarationAccepted: false,
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const RESUME_RE = /\.(pdf|doc|docx)$/i;

function isHttpUrl(val) {
  if (!val || !val.trim()) return true;
  try {
    const u = new URL(val.trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function ApplicationWizard({
  jobs,
  mockInputs = [],
  onSubmitted,
  onNavigateToApplications,
  onNavigateToTracker,
  onNavigateToPipeline,
}) {
  const [formMode, setFormMode] = useState('wizard');
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(INITIAL_FORM);
  const [skillInput, setSkillInput] = useState('');
  const [errors, setErrors] = useState({});
  const [serverBanner, setServerBanner] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedRecord, setSubmittedRecord] = useState(null);
  const [jobSearch, setJobSearch] = useState('');

  const selectedJob = useMemo(
    () => jobs.find((j) => j.id === form.jobId) || null,
    [jobs, form.jobId]
  );

  const filteredJobs = useMemo(() => {
    const q = jobSearch.trim().toLowerCase();
    if (!q) return jobs;
    return jobs.filter(
      (j) =>
        j.title.toLowerCase().includes(q) ||
        j.department.toLowerCase().includes(q) ||
        j.location.toLowerCase().includes(q) ||
        j.requiredSkills.some((s) => s.toLowerCase().includes(q))
    );
  }, [jobs, jobSearch]);

  const skillMatch = useMemo(() => {
    if (!selectedJob) return { matched: [], percent: 0 };
    const set = new Set(form.skills.map((s) => s.toLowerCase()));
    const matched = selectedJob.requiredSkills.filter((r) =>
      set.has(r.toLowerCase())
    );
    const percent = Math.round(
      (matched.length / selectedJob.requiredSkills.length) * 100
    );
    return { matched, percent };
  }, [selectedJob, form.skills]);

  function updateField(name, value) {
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
    setServerBanner('');
  }

  function addSkill(raw) {
    const clean = raw.trim();
    if (!clean) return;
    const exists = form.skills.some(
      (s) => s.toLowerCase() === clean.toLowerCase()
    );
    if (!exists && form.skills.length < 20) {
      updateField('skills', [...form.skills, clean]);
    }
    setSkillInput('');
  }

  function removeSkill(skill) {
    updateField(
      'skills',
      form.skills.filter((s) => s !== skill)
    );
  }

  function handleResumeFileSelect(e) {
    const file = e.target.files?.[0];
    if (file) {
      updateField('resumeFileName', file.name);
    }
  }

  function validateStep(targetStep) {
    const stepErrors = {};

    if (targetStep === 1) {
      if (!form.jobId) {
        stepErrors.jobId = 'Please select an open role to continue.';
      }
    }

    if (targetStep === 2) {
      if (form.fullName.trim().length < 2) {
        stepErrors.fullName = 'Full name must be at least 2 characters.';
      }
      if (!EMAIL_RE.test(form.email.trim())) {
        stepErrors.email = 'Enter a valid email address.';
      }
      const digits = form.phone.replace(/\D/g, '').length;
      if (digits < 8 || digits > 15 || !/^[+\d\s()-]+$/.test(form.phone.trim())) {
        stepErrors.phone = 'Enter a valid phone number (8–15 digits).';
      }
      if (form.location.trim().length < 2) {
        stepErrors.location = 'Location is required.';
      }
      if (!isHttpUrl(form.portfolioUrl)) {
        stepErrors.portfolioUrl = 'Portfolio URL must start with http:// or https://.';
      }
      if (!isHttpUrl(form.linkedinUrl)) {
        stepErrors.linkedinUrl = 'LinkedIn URL must start with http:// or https://.';
      }
      const notice = Number(form.noticePeriodDays);
      if (
        form.noticePeriodDays === '' ||
        Number.isNaN(notice) ||
        notice < 0 ||
        notice > 180
      ) {
        stepErrors.noticePeriodDays = 'Notice period must be 0–180 days.';
      }
    }

    if (targetStep === 3) {
      const exp = Number(form.yearsExperience);
      if (
        form.yearsExperience === '' ||
        Number.isNaN(exp) ||
        exp < 0 ||
        exp > 50
      ) {
        stepErrors.yearsExperience = 'Years of experience must be between 0 and 50.';
      }
      if (form.currentRole.trim().length < 2) {
        stepErrors.currentRole = 'Current or most recent role is required.';
      }
      if (form.education.trim().length < 2) {
        stepErrors.education = 'Highest qualification is required.';
      }
      if (form.skills.length < 1) {
        stepErrors.skills = 'Add at least 1 relevant skill.';
      }
      if (!RESUME_RE.test(form.resumeFileName.trim())) {
        stepErrors.resumeFileName =
          'Provide a valid resume filename ending in .pdf, .doc, or .docx.';
      }
      if (!form.resumeUrl.trim() || !isHttpUrl(form.resumeUrl)) {
        stepErrors.resumeUrl =
          'Provide a valid Resume URL starting with http:// or https://.';
      }
      if (form.resumeSummary.trim().length < 20) {
        stepErrors.resumeSummary =
          'Professional summary must be at least 20 characters.';
      }
    }

    if (targetStep === 4) {
      if (form.coverLetter.trim().length < 20) {
        stepErrors.coverLetter =
          'Cover letter must be at least 20 characters.';
      }
      if (form.screeningAnswer.trim().length < 15) {
        stepErrors.screeningAnswer =
          'Please provide at least 15 characters for the screening response.';
      }
      const minS = Number(form.expectedSalaryMin);
      const maxS = Number(form.expectedSalaryMax);
      if (Number.isNaN(minS) || minS <= 0) {
        stepErrors.expectedSalaryMin = 'Minimum salary must be greater than 0.';
      }
      if (Number.isNaN(maxS) || maxS <= 0) {
        stepErrors.expectedSalaryMax = 'Maximum salary must be greater than 0.';
      } else if (!Number.isNaN(minS) && maxS < minS) {
        stepErrors.expectedSalaryMax =
          'Maximum salary cannot be lower than minimum salary.';
      }
      if (form.preferredInterviewSlot.trim().length < 3) {
        stepErrors.preferredInterviewSlot =
          'Enter your preferred interview availability.';
      }
      if (!form.declarationAccepted) {
        stepErrors.declarationAccepted =
          'Confirm the candidate declaration to proceed.';
      }
    }

    setErrors(stepErrors);
    return Object.keys(stepErrors).length === 0;
  }

  function handleNext() {
    if (validateStep(step)) {
      setStep((s) => Math.min(5, s + 1));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function handleJumpToStep(target) {
    if (target <= step) {
      setStep(target);
      return;
    }
    // Validate sequentially up to target
    for (let s = step; s < target; s += 1) {
      if (!validateStep(s)) {
        setStep(s);
        return;
      }
    }
    setStep(target);
  }

  function handleQuickFillMock() {
    const sample = mockInputs[0]?.payload;
    if (!sample) return;
    setForm({
      ...INITIAL_FORM,
      ...sample,
      resumeUrl:
        sample.resumeUrl ||
        `https://talentflow.local/resumes/${encodeURIComponent(sample.resumeFileName || 'Resume.pdf')}`,
      coverLetter:
        sample.coverLetter ||
        `${sample.resumeSummary || ''} ${sample.screeningAnswer || ''}`.trim(),
      skills: [...sample.skills],
      declarationAccepted: true,
    });
    setErrors({});
    setServerBanner('');
    if (formMode === 'wizard') {
      setStep(5);
    }
  }

  function validateQuickApply() {
    const quickErrors = {};
    if (!form.jobId) {
      quickErrors.jobId = 'Please select an available job.';
    }
    if (form.fullName.trim().length < 2 || form.fullName.trim().length > 100) {
      quickErrors.fullName = 'Full name must be between 2 and 100 characters.';
    }
    if (!EMAIL_RE.test(form.email.trim())) {
      quickErrors.email = 'Enter a valid email address.';
    }
    const digits = form.phone.replace(/\D/g, '').length;
    if (digits < 8 || digits > 15 || !/^[+\d\s()-]+$/.test(form.phone.trim())) {
      quickErrors.phone = 'Enter a valid phone number (8–15 digits).';
    }
    if (!form.resumeUrl.trim() || !isHttpUrl(form.resumeUrl)) {
      quickErrors.resumeUrl =
        'Resume URL is required and must start with http:// or https://.';
    }
    if (form.coverLetter.trim().length < 20) {
      quickErrors.coverLetter =
        'Cover letter must be at least 20 characters.';
    }
    setErrors(quickErrors);
    return Object.keys(quickErrors).length === 0;
  }

  async function handleQuickSubmit(e) {
    e.preventDefault();
    if (!validateQuickApply()) return;

    setSubmitting(true);
    setServerBanner('');
    try {
      const payload = {
        jobId: form.jobId,
        fullName: form.fullName,
        email: form.email,
        phone: form.phone,
        resumeUrl: form.resumeUrl,
        coverLetter: form.coverLetter,
        sourceDataset: 'user-submitted',
      };
      const created = await api.createApplication(payload);
      setSubmittedRecord(created);
      onSubmitted?.(created);
    } catch (err) {
      setServerBanner(err.message || 'Application submission failed.');
      if (err.errors && Object.keys(err.errors).length > 0) {
        setErrors(err.errors);
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    for (let s = 1; s <= 4; s += 1) {
      if (!validateStep(s)) {
        setStep(s);
        return;
      }
    }

    setSubmitting(true);
    setServerBanner('');
    try {
      const payload = {
        ...form,
        noticePeriodDays: Number(form.noticePeriodDays),
        yearsExperience: Number(form.yearsExperience),
        expectedSalaryMin: Number(form.expectedSalaryMin),
        expectedSalaryMax: Number(form.expectedSalaryMax),
        sourceDataset: 'user-submitted',
      };
      const created = await api.createApplication(payload);
      setSubmittedRecord(created);
      onSubmitted?.(created);
    } catch (err) {
      setServerBanner(err.message || 'Submission failed.');
      if (err.errors && Object.keys(err.errors).length > 0) {
        setErrors(err.errors);
      }
    } finally {
      setSubmitting(false);
    }
  }

  function resetWizard() {
    setForm(INITIAL_FORM);
    setErrors({});
    setServerBanner('');
    setSubmittedRecord(null);
    setStep(1);
  }

  if (submittedRecord) {
    return (
      <div className="card card-pad" style={{ maxWidth: 760, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              background: 'var(--success-soft)',
              color: 'var(--success)',
              display: 'grid',
              placeItems: 'center',
            }}
          >
            <CheckCircle2 size={24} />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.25rem' }}>
              Application Submitted Successfully
            </h2>
            <p style={{ margin: '0.2rem 0 0', color: 'var(--text-muted)' }}>
              Your application has entered the live recruitment workflow.
            </p>
          </div>
        </div>

        <div
          className="card"
          style={{
            marginTop: '1.25rem',
            padding: '1rem',
            background: 'var(--surface-subtle)',
          }}
        >
          <div className="form-grid">
            <div>
              <div className="field-hint">Application ID</div>
              <strong style={{ fontSize: '1.1rem' }}>{submittedRecord.id}</strong>
            </div>
            <div>
              <div className="field-hint">Application Status</div>
              <strong>{submittedRecord.status || submittedRecord.stage || 'Pending'}</strong>
            </div>
            <div>
              <div className="field-hint">Role Applied</div>
              <strong>{submittedRecord.jobTitle}</strong>
            </div>
            <div>
              <div className="field-hint">Linked Candidate ID</div>
              <strong>{submittedRecord.candidateId || submittedRecord.id}</strong>
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '0.65rem',
            marginTop: '1.25rem',
          }}
        >
          {onNavigateToApplications && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onNavigateToApplications()}
            >
              View Applications Dashboard
            </button>
          )}
          <button
            type="button"
            className="btn"
            onClick={() => onNavigateToTracker?.(submittedRecord.id)}
          >
            Track Application Status
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => onNavigateToPipeline?.()}
          >
            Open Recruiter Pipeline
          </button>
          <button type="button" className="btn" onClick={resetWizard}>
            Submit Another Application
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Candidate Application Portal</h1>
          <p className="page-subtitle">
            Apply for open roles using the 5-step guided wizard or the quick Application API form. Duplicate applications per candidate and role are automatically prevented.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn ${formMode === 'wizard' ? 'btn-primary' : ''}`}
            onClick={() => {
              setFormMode('wizard');
              setErrors({});
              setServerBanner('');
            }}
          >
            5-Step Wizard
          </button>
          <button
            type="button"
            className={`btn ${formMode === 'quick' ? 'btn-primary' : ''}`}
            onClick={() => {
              setFormMode('quick');
              setErrors({});
              setServerBanner('');
            }}
          >
            Quick Application Form
          </button>
          {mockInputs.length > 0 && (
            <button
              type="button"
              className="btn btn-soft-primary"
              onClick={handleQuickFillMock}
            >
              <Sparkles size={16} />
              Quick-Fill Mock Sample
            </button>
          )}
        </div>
      </div>

      {formMode === 'quick' ? (
        <>
          {serverBanner && (
            <div className="alert alert-error" style={{ marginBottom: '1rem' }}>
              <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Submission Error:</strong> {serverBanner}
              </div>
            </div>
          )}

          <form className="card card-pad" onSubmit={handleQuickSubmit} noValidate>
            <h2 style={{ margin: '0 0 1rem', fontSize: '1.15rem' }}>
              Direct Job Application (POST /api/applications)
            </h2>
            <div className="form-grid">
              <div className="form-field full">
                <label className="form-label" htmlFor="quickJobId">
                  Select Available Job <span className="req-star">*</span>
                </label>
                <select
                  id="quickJobId"
                  className={`select ${errors.jobId ? 'has-error' : ''}`}
                  value={form.jobId}
                  onChange={(e) => updateField('jobId', e.target.value)}
                >
                  <option value="">-- Choose an open position --</option>
                  {jobs.map((job) => (
                    <option key={job.id} value={job.id}>
                      {job.title} ({job.id} · {job.location} · {job.openings} opening(s))
                    </option>
                  ))}
                </select>
                {errors.jobId && <span className="field-error">{errors.jobId}</span>}
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="quickFullName">
                  Full Name <span className="req-star">*</span>
                </label>
                <input
                  id="quickFullName"
                  className={`input ${errors.fullName ? 'has-error' : ''}`}
                  value={form.fullName}
                  onChange={(e) => updateField('fullName', e.target.value)}
                  placeholder="e.g., Aarav Deshmukh"
                />
                {errors.fullName && (
                  <span className="field-error">{errors.fullName}</span>
                )}
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="quickEmail">
                  Email Address <span className="req-star">*</span>
                </label>
                <input
                  id="quickEmail"
                  type="email"
                  className={`input ${errors.email ? 'has-error' : ''}`}
                  value={form.email}
                  onChange={(e) => updateField('email', e.target.value)}
                  placeholder="name@example.com"
                />
                {errors.email && <span className="field-error">{errors.email}</span>}
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="quickPhone">
                  Phone Number <span className="req-star">*</span>
                </label>
                <input
                  id="quickPhone"
                  className={`input ${errors.phone ? 'has-error' : ''}`}
                  value={form.phone}
                  onChange={(e) => updateField('phone', e.target.value)}
                  placeholder="+91 98201 44510"
                />
                {errors.phone && <span className="field-error">{errors.phone}</span>}
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="quickResumeUrl">
                  Resume URL (http:// or https://) <span className="req-star">*</span>
                </label>
                <input
                  id="quickResumeUrl"
                  type="url"
                  className={`input ${errors.resumeUrl ? 'has-error' : ''}`}
                  value={form.resumeUrl}
                  onChange={(e) => updateField('resumeUrl', e.target.value)}
                  placeholder="https://example.com/resumes/candidate.pdf"
                />
                {errors.resumeUrl && (
                  <span className="field-error">{errors.resumeUrl}</span>
                )}
              </div>

              <div className="form-field full">
                <label className="form-label" htmlFor="quickCoverLetter">
                  Cover Letter (min 20 characters) <span className="req-star">*</span>
                </label>
                <textarea
                  id="quickCoverLetter"
                  rows={5}
                  className={`textarea ${errors.coverLetter ? 'has-error' : ''}`}
                  value={form.coverLetter}
                  onChange={(e) => updateField('coverLetter', e.target.value)}
                  placeholder="Introduce yourself and explain why you are a strong fit for this role..."
                />
                {errors.coverLetter && (
                  <span className="field-error">{errors.coverLetter}</span>
                )}
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                marginTop: '1.25rem',
                paddingTop: '1rem',
                borderTop: '1px solid var(--border)',
              }}
            >
              <button
                type="submit"
                className="btn btn-primary"
                disabled={submitting}
              >
                {submitting ? 'Submitting...' : 'Submit Application'}
                <CheckCircle2 size={16} />
              </button>
            </div>
          </form>
        </>
      ) : (
        <>

      {/* Stepper */}
      <div className="wizard-stepper" role="tablist" aria-label="Application Steps">
        {STEPS.map((s) => {
          const isCurrent = s.id === step;
          const isDone = s.id < step;
          return (
            <button
              key={s.id}
              type="button"
              className={`wizard-step ${isCurrent ? 'current' : ''} ${
                isDone ? 'completed' : ''
              }`}
              onClick={() => handleJumpToStep(s.id)}
            >
              <span className="step-circle">
                {isDone ? <Check size={14} /> : s.id}
              </span>
              <div>
                <div className="step-meta-label">Step {s.id}</div>
                <div className="step-meta-title">{s.title}</div>
              </div>
            </button>
          );
        })}
      </div>

      {serverBanner && (
        <div className="alert alert-error" style={{ marginBottom: '1rem' }}>
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Submission Error:</strong> {serverBanner}
          </div>
        </div>
      )}

      <form className="card card-pad" onSubmit={handleSubmit} noValidate>
        {/* STEP 1 */}
        {step === 1 && (
          <div>
            <div className="toolbar" style={{ marginBottom: '1rem' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.15rem' }}>
                  1. Choose an Open Role
                </h2>
                <p className="field-hint" style={{ margin: '0.2rem 0 0' }}>
                  Selecting a role tailors the required skill match and screening question.
                </p>
              </div>
              <input
                type="search"
                className="input"
                style={{ maxWidth: 280 }}
                placeholder="Filter roles by title, skill, city..."
                value={jobSearch}
                onChange={(e) => setJobSearch(e.target.value)}
              />
            </div>

            {errors.jobId && (
              <div className="alert alert-error" style={{ marginBottom: '1rem' }}>
                <AlertCircle size={17} />
                <span>{errors.jobId}</span>
              </div>
            )}

            <div className="jobs-grid">
              {filteredJobs.map((job) => {
                const selected = form.jobId === job.id;
                return (
                  <button
                    key={job.id}
                    type="button"
                    className={`job-card ${selected ? 'selected' : ''}`}
                    onClick={() => updateField('jobId', job.id)}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: '0.5rem',
                        alignItems: 'center',
                      }}
                    >
                      <span className="stage-badge stage-Screening">
                        {job.department}
                      </span>
                      <span className="field-hint">{job.openings} opening(s)</span>
                    </div>
                    <div style={{ fontWeight: 700, fontSize: '1rem' }}>
                      {job.title}
                    </div>
                    <div
                      className="field-hint"
                      style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <MapPin size={13} /> {job.location}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Briefcase size={13} /> {job.experienceRange}
                      </span>
                    </div>
                    <p
                      style={{
                        margin: 0,
                        fontSize: '0.83rem',
                        color: 'var(--text-muted)',
                      }}
                    >
                      {job.summary}
                    </p>
                    <div style={{ fontSize: '0.82rem', fontWeight: 600 }}>
                      {formatCurrency(job.salaryRange.min, job.salaryRange.currency)} –{' '}
                      {formatCurrency(job.salaryRange.max, job.salaryRange.currency)}
                    </div>
                    <div className="tags-wrap">
                      {job.requiredSkills.map((sk) => (
                        <span key={sk} className="skill-chip">
                          {sk}
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 2 */}
        {step === 2 && (
          <div>
            <h2 style={{ margin: '0 0 1rem', fontSize: '1.15rem' }}>
              2. Candidate Profile & Contact Information
            </h2>
            <div className="form-grid">
              <div className="form-field">
                <label className="form-label" htmlFor="fullName">
                  Full Name <span className="req-star">*</span>
                </label>
                <input
                  id="fullName"
                  className={`input ${errors.fullName ? 'has-error' : ''}`}
                  value={form.fullName}
                  onChange={(e) => updateField('fullName', e.target.value)}
                  placeholder="e.g., Aarav Deshmukh"
                />
                {errors.fullName && (
                  <span className="field-error">{errors.fullName}</span>
                )}
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="email">
                  Email Address <span className="req-star">*</span>
                </label>
                <input
                  id="email"
                  type="email"
                  className={`input ${errors.email ? 'has-error' : ''}`}
                  value={form.email}
                  onChange={(e) => updateField('email', e.target.value)}
                  placeholder="name@example.com"
                />
                {errors.email && <span className="field-error">{errors.email}</span>}
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="phone">
                  Phone Number <span className="req-star">*</span>
                </label>
                <input
                  id="phone"
                  className={`input ${errors.phone ? 'has-error' : ''}`}
                  value={form.phone}
                  onChange={(e) => updateField('phone', e.target.value)}
                  placeholder="+91 98201 44510"
                />
                {errors.phone && <span className="field-error">{errors.phone}</span>}
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="location">
                  Current City & Country <span className="req-star">*</span>
                </label>
                <input
                  id="location"
                  className={`input ${errors.location ? 'has-error' : ''}`}
                  value={form.location}
                  onChange={(e) => updateField('location', e.target.value)}
                  placeholder="Bengaluru, India"
                />
                {errors.location && (
                  <span className="field-error">{errors.location}</span>
                )}
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="portfolioUrl">
                  Portfolio / GitHub URL
                </label>
                <input
                  id="portfolioUrl"
                  className={`input ${errors.portfolioUrl ? 'has-error' : ''}`}
                  value={form.portfolioUrl}
                  onChange={(e) => updateField('portfolioUrl', e.target.value)}
                  placeholder="https://github.com/username"
                />
                {errors.portfolioUrl && (
                  <span className="field-error">{errors.portfolioUrl}</span>
                )}
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="linkedinUrl">
                  LinkedIn Profile URL
                </label>
                <input
                  id="linkedinUrl"
                  className={`input ${errors.linkedinUrl ? 'has-error' : ''}`}
                  value={form.linkedinUrl}
                  onChange={(e) => updateField('linkedinUrl', e.target.value)}
                  placeholder="https://linkedin.com/in/username"
                />
                {errors.linkedinUrl && (
                  <span className="field-error">{errors.linkedinUrl}</span>
                )}
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="workAuthorization">
                  Work Authorization <span className="req-star">*</span>
                </label>
                <select
                  id="workAuthorization"
                  className="select"
                  value={form.workAuthorization}
                  onChange={(e) => updateField('workAuthorization', e.target.value)}
                >
                  <option value="Authorized to work without sponsorship">
                    Authorized to work without sponsorship
                  </option>
                  <option value="Require work permit / sponsorship">
                    Require work permit / sponsorship
                  </option>
                  <option value="Student / Internship work authorization">
                    Student / Internship work authorization
                  </option>
                </select>
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="noticePeriodDays">
                  Notice Period (Days) <span className="req-star">*</span>
                </label>
                <input
                  id="noticePeriodDays"
                  type="number"
                  min={0}
                  max={180}
                  className={`input ${errors.noticePeriodDays ? 'has-error' : ''}`}
                  value={form.noticePeriodDays}
                  onChange={(e) => updateField('noticePeriodDays', e.target.value)}
                />
                {errors.noticePeriodDays && (
                  <span className="field-error">{errors.noticePeriodDays}</span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* STEP 3 */}
        {step === 3 && (
          <div>
            <h2 style={{ margin: '0 0 1rem', fontSize: '1.15rem' }}>
              3. Experience, Skills & Resume
            </h2>

            {selectedJob && (
              <div className="alert alert-info" style={{ marginBottom: '1rem' }}>
                <div style={{ width: '100%' }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                      flexWrap: 'wrap',
                    }}
                  >
                    <strong>
                      Role Match for {selectedJob.title}: {skillMatch.percent}%
                    </strong>
                    <span>
                      {skillMatch.matched.length} / {selectedJob.requiredSkills.length}{' '}
                      required skills added
                    </span>
                  </div>
                  <div className="tags-wrap" style={{ marginTop: '0.5rem' }}>
                    {selectedJob.requiredSkills.map((reqSkill) => {
                      const hasIt = form.skills.some(
                        (s) => s.toLowerCase() === reqSkill.toLowerCase()
                      );
                      return (
                        <button
                          key={reqSkill}
                          type="button"
                          className={`skill-chip ${hasIt ? 'matched' : ''}`}
                          onClick={() => !hasIt && addSkill(reqSkill)}
                          title={hasIt ? 'Added' : 'Click to add skill'}
                        >
                          {hasIt ? <Check size={12} /> : <Plus size={12} />}
                          {reqSkill}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            <div className="form-grid">
              <div className="form-field">
                <label className="form-label" htmlFor="yearsExperience">
                  Total Years of Experience <span className="req-star">*</span>
                </label>
                <input
                  id="yearsExperience"
                  type="number"
                  step="0.5"
                  min={0}
                  max={50}
                  className={`input ${errors.yearsExperience ? 'has-error' : ''}`}
                  value={form.yearsExperience}
                  onChange={(e) => updateField('yearsExperience', e.target.value)}
                  placeholder="e.g., 3.5"
                />
                {errors.yearsExperience && (
                  <span className="field-error">{errors.yearsExperience}</span>
                )}
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="currentRole">
                  Current / Most Recent Role <span className="req-star">*</span>
                </label>
                <input
                  id="currentRole"
                  className={`input ${errors.currentRole ? 'has-error' : ''}`}
                  value={form.currentRole}
                  onChange={(e) => updateField('currentRole', e.target.value)}
                  placeholder="e.g., Software Engineer at Acme"
                />
                {errors.currentRole && (
                  <span className="field-error">{errors.currentRole}</span>
                )}
              </div>

              <div className="form-field full">
                <label className="form-label" htmlFor="education">
                  Highest Qualification / Education <span className="req-star">*</span>
                </label>
                <input
                  id="education"
                  className={`input ${errors.education ? 'has-error' : ''}`}
                  value={form.education}
                  onChange={(e) => updateField('education', e.target.value)}
                  placeholder="e.g., B.Tech in Computer Science"
                />
                {errors.education && (
                  <span className="field-error">{errors.education}</span>
                )}
              </div>

              <div className="form-field full">
                <label className="form-label" htmlFor="skillInput">
                  Skills <span className="req-star">*</span>
                </label>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <input
                    id="skillInput"
                    className={`input ${errors.skills ? 'has-error' : ''}`}
                    value={skillInput}
                    onChange={(e) => setSkillInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addSkill(skillInput);
                      }
                    }}
                    placeholder="Type a skill and press Enter or click Add"
                  />
                  <button
                    type="button"
                    className="btn"
                    onClick={() => addSkill(skillInput)}
                  >
                    Add Skill
                  </button>
                </div>
                {errors.skills && (
                  <span className="field-error">{errors.skills}</span>
                )}
                {form.skills.length > 0 && (
                  <div className="tags-wrap" style={{ marginTop: '0.45rem' }}>
                    {form.skills.map((sk) => (
                      <span key={sk} className="skill-chip">
                        {sk}
                        <button
                          type="button"
                          aria-label={`Remove ${sk}`}
                          onClick={() => removeSkill(sk)}
                        >
                          <X size={13} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="form-field full">
                <label className="form-label" htmlFor="resumeFileName">
                  Resume Filename (.pdf, .doc, .docx){' '}
                  <span className="req-star">*</span>
                </label>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <input
                    id="resumeFileName"
                    className={`input ${errors.resumeFileName ? 'has-error' : ''}`}
                    style={{ flex: 1, minWidth: 220 }}
                    value={form.resumeFileName}
                    onChange={(e) => updateField('resumeFileName', e.target.value)}
                    placeholder="Candidate_Resume.pdf"
                  />
                  <label className="btn" style={{ margin: 0 }}>
                    <FileText size={16} />
                    Choose Local File
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx"
                      onChange={handleResumeFileSelect}
                      style={{ display: 'none' }}
                    />
                  </label>
                </div>
                <span className="field-hint">
                  Simulated portal: stores validated filename metadata without uploading binary files.
                </span>
                {errors.resumeFileName && (
                  <span className="field-error">{errors.resumeFileName}</span>
                )}
              </div>

              <div className="form-field full">
                <label className="form-label" htmlFor="resumeUrl">
                  Resume URL (http:// or https://){' '}
                  <span className="req-star">*</span>
                </label>
                <input
                  id="resumeUrl"
                  type="url"
                  className={`input ${errors.resumeUrl ? 'has-error' : ''}`}
                  value={form.resumeUrl}
                  onChange={(e) => updateField('resumeUrl', e.target.value)}
                  placeholder="https://example.com/resumes/candidate_resume.pdf"
                />
                {errors.resumeUrl && (
                  <span className="field-error">{errors.resumeUrl}</span>
                )}
              </div>

              <div className="form-field full">
                <label className="form-label" htmlFor="resumeSummary">
                  Professional Summary <span className="req-star">*</span>
                </label>
                <textarea
                  id="resumeSummary"
                  rows={3}
                  className={`textarea ${errors.resumeSummary ? 'has-error' : ''}`}
                  value={form.resumeSummary}
                  onChange={(e) => updateField('resumeSummary', e.target.value)}
                  placeholder="Summarize your core experience, key projects, and measurable outcomes (min 20 chars)..."
                />
                {errors.resumeSummary && (
                  <span className="field-error">{errors.resumeSummary}</span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* STEP 4 */}
        {step === 4 && (
          <div>
            <h2 style={{ margin: '0 0 1rem', fontSize: '1.15rem' }}>
              4. Role Screening & Availability
            </h2>

            <div className="form-grid">
              <div className="form-field full">
                <label className="form-label" htmlFor="coverLetter">
                  Cover Letter (min 20 characters){' '}
                  <span className="req-star">*</span>
                </label>
                <textarea
                  id="coverLetter"
                  rows={4}
                  className={`textarea ${errors.coverLetter ? 'has-error' : ''}`}
                  value={form.coverLetter}
                  onChange={(e) => updateField('coverLetter', e.target.value)}
                  placeholder="Explain why you are interested in this role and highlight relevant experience..."
                />
                {errors.coverLetter && (
                  <span className="field-error">{errors.coverLetter}</span>
                )}
              </div>

              <div className="form-field full">
                <label className="form-label" htmlFor="screeningAnswer">
                  {selectedJob
                    ? selectedJob.screeningQuestion
                    : 'Role Screening Question'}{' '}
                  <span className="req-star">*</span>
                </label>
                <textarea
                  id="screeningAnswer"
                  rows={4}
                  className={`textarea ${errors.screeningAnswer ? 'has-error' : ''}`}
                  value={form.screeningAnswer}
                  onChange={(e) => updateField('screeningAnswer', e.target.value)}
                  placeholder="Provide a concise, specific response (min 15 characters)..."
                />
                {errors.screeningAnswer && (
                  <span className="field-error">{errors.screeningAnswer}</span>
                )}
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="expectedSalaryMin">
                  Expected Annual Compensation — Min (INR){' '}
                  <span className="req-star">*</span>
                </label>
                <input
                  id="expectedSalaryMin"
                  type="number"
                  className={`input ${errors.expectedSalaryMin ? 'has-error' : ''}`}
                  value={form.expectedSalaryMin}
                  onChange={(e) => updateField('expectedSalaryMin', e.target.value)}
                  placeholder="1500000"
                />
                {errors.expectedSalaryMin && (
                  <span className="field-error">{errors.expectedSalaryMin}</span>
                )}
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="expectedSalaryMax">
                  Expected Annual Compensation — Max (INR){' '}
                  <span className="req-star">*</span>
                </label>
                <input
                  id="expectedSalaryMax"
                  type="number"
                  className={`input ${errors.expectedSalaryMax ? 'has-error' : ''}`}
                  value={form.expectedSalaryMax}
                  onChange={(e) => updateField('expectedSalaryMax', e.target.value)}
                  placeholder="1900000"
                />
                {errors.expectedSalaryMax && (
                  <span className="field-error">{errors.expectedSalaryMax}</span>
                )}
              </div>

              <div className="form-field full">
                <label className="form-label" htmlFor="preferredInterviewSlot">
                  Preferred Interview Availability{' '}
                  <span className="req-star">*</span>
                </label>
                <input
                  id="preferredInterviewSlot"
                  className={`input ${
                    errors.preferredInterviewSlot ? 'has-error' : ''
                  }`}
                  value={form.preferredInterviewSlot}
                  onChange={(e) =>
                    updateField('preferredInterviewSlot', e.target.value)
                  }
                  placeholder="e.g., Weekdays 2:00 PM – 5:00 PM IST"
                />
                {errors.preferredInterviewSlot && (
                  <span className="field-error">
                    {errors.preferredInterviewSlot}
                  </span>
                )}
              </div>

              <div className="form-field full">
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '0.55rem',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={form.declarationAccepted}
                    onChange={(e) =>
                      updateField('declarationAccepted', e.target.checked)
                    }
                    style={{ marginTop: 3 }}
                  />
                  <span style={{ fontSize: '0.88rem' }}>
                    I confirm that the details entered in this application are accurate and consent to simulated recruitment pipeline processing.
                  </span>
                </label>
                {errors.declarationAccepted && (
                  <span className="field-error">{errors.declarationAccepted}</span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* STEP 5 */}
        {step === 5 && (
          <div>
            <h2 style={{ margin: '0 0 1rem', fontSize: '1.15rem' }}>
              5. Review & Submit Application
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div
                className="card card-pad"
                style={{ background: 'var(--surface-subtle)' }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '0.5rem',
                  }}
                >
                  <strong>Target Role</strong>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setStep(1)}
                  >
                    Edit
                  </button>
                </div>
                <div>
                  {selectedJob
                    ? `${selectedJob.title} (${selectedJob.department} · ${selectedJob.location})`
                    : form.jobId}
                </div>
              </div>

              <div
                className="card card-pad"
                style={{ background: 'var(--surface-subtle)' }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '0.5rem',
                  }}
                >
                  <strong>Profile & Contact</strong>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setStep(2)}
                  >
                    Edit
                  </button>
                </div>
                <div className="form-grid" style={{ gap: '0.45rem' }}>
                  <div>Name: {form.fullName}</div>
                  <div>Email: {form.email}</div>
                  <div>Phone: {form.phone}</div>
                  <div>Location: {form.location}</div>
                  <div>Work Auth: {form.workAuthorization}</div>
                  <div>Notice Period: {form.noticePeriodDays} days</div>
                </div>
              </div>

              <div
                className="card card-pad"
                style={{ background: 'var(--surface-subtle)' }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '0.5rem',
                  }}
                >
                  <strong>Experience & Skills ({skillMatch.percent}% Role Match)</strong>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setStep(3)}
                  >
                    Edit
                  </button>
                </div>
                <div>
                  {form.yearsExperience} yrs · {form.currentRole} · {form.education}
                </div>
                <div style={{ marginTop: '0.35rem' }}>
                  Resume: <strong>{form.resumeFileName}</strong> ({form.resumeUrl})
                </div>
                <div className="tags-wrap" style={{ marginTop: '0.45rem' }}>
                  {form.skills.map((s) => (
                    <span key={s} className="skill-chip">
                      {s}
                    </span>
                  ))}
                </div>
              </div>

              <div
                className="card card-pad"
                style={{ background: 'var(--surface-subtle)' }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '0.5rem',
                  }}
                >
                  <strong>Screening & Compensation</strong>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setStep(4)}
                  >
                    Edit
                  </button>
                </div>
                <div>
                  Expected CTC:{' '}
                  <strong>
                    {formatCurrency(form.expectedSalaryMin)} –{' '}
                    {formatCurrency(form.expectedSalaryMax)}
                  </strong>
                </div>
                <div>Preferred Slot: {form.preferredInterviewSlot}</div>
                <p
                  style={{
                    margin: '0.4rem 0 0',
                    fontSize: '0.88rem',
                    color: 'var(--text-muted)',
                  }}
                >
                  Screening Answer: {form.screeningAnswer}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Footer Controls */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.75rem',
            marginTop: '1.5rem',
            paddingTop: '1rem',
            borderTop: '1px solid var(--border)',
          }}
        >
          <button
            type="button"
            className="btn"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
          >
            <ArrowLeft size={16} />
            Back
          </button>

          {step < 5 ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleNext}
            >
              Continue
              <ArrowRight size={16} />
            </button>
          ) : (
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
            >
              {submitting ? 'Submitting...' : 'Submit Application'}
              <CheckCircle2 size={16} />
            </button>
          )}
        </div>
      </form>
        </>
      )}
    </div>
  );
}

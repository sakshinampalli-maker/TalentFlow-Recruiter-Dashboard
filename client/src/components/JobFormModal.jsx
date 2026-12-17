import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { EMPLOYMENT_TYPES, JOB_STATUSES, validateJobPayload } from '../services/validation.js';

const EMPTY_JOB_FORM = {
  title: '',
  department: 'Engineering',
  location: '',
  employmentType: 'Full-time',
  experienceRange: '2–5 years',
  openings: 1,
  status: 'Open',
  salaryMin: 1200000,
  salaryMax: 2000000,
  currency: 'INR',
  requiredSkillsText: '',
  screeningQuestion:
    'Describe a recent project or technical problem you solved and your direct impact.',
  summary: '',
};

export function JobFormModal({
  open,
  job = null,
  saving = false,
  serverError = '',
  serverFieldErrors = {},
  onClose,
  onSubmit,
}) {
  const [form, setForm] = useState(EMPTY_JOB_FORM);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (job) {
      setForm({
        title: job.title || '',
        department: job.department || '',
        location: job.location || '',
        employmentType: job.employmentType || 'Full-time',
        experienceRange: job.experienceRange || '2–5 years',
        openings: job.openings ?? 1,
        status: job.status || 'Open',
        salaryMin: job.salaryRange?.min ?? 1200000,
        salaryMax: job.salaryRange?.max ?? 2000000,
        currency: job.salaryRange?.currency || 'INR',
        requiredSkillsText: Array.isArray(job.requiredSkills)
          ? job.requiredSkills.join(', ')
          : '',
        screeningQuestion: job.screeningQuestion || '',
        summary: job.summary || '',
      });
    } else {
      setForm(EMPTY_JOB_FORM);
    }
  }, [open, job]);

  useEffect(() => {
    if (!open) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape' && !saving) {
        onClose?.();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, onClose]);

  if (!open) return null;

  const mergedErrors = { ...errors, ...(serverFieldErrors || {}) };

  function updateField(name, value) {
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  }

  function handleSubmit(e) {
    e.preventDefault();
    const payload = {
      title: form.title.trim(),
      department: form.department.trim(),
      location: form.location.trim(),
      employmentType: form.employmentType,
      experienceRange: form.experienceRange.trim() || '2–5 years',
      openings: form.openings === '' ? 0 : Number(form.openings),
      status: form.status,
      salaryRange: {
        min: Number(form.salaryMin) || 0,
        max: Number(form.salaryMax) || 0,
        currency: form.currency || 'INR',
      },
      requiredSkills: form.requiredSkillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      screeningQuestion: form.screeningQuestion.trim(),
      summary: form.summary.trim(),
    };

    const validation = validateJobPayload(payload, { isUpdate: Boolean(job) });
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    onSubmit?.(payload, job?.id || null);
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={job ? `Edit job ${job.title}` : 'Create new job posting'}
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose?.();
      }}
    >
      <div className="modal-panel">
        <div className="drawer-header">
          <div>
            <h2 style={{ margin: 0, fontSize: '1.15rem' }}>
              {job ? `Edit Job Posting (${job.id})` : 'Create New Job Posting'}
            </h2>
            <p className="field-hint" style={{ margin: '0.2rem 0 0' }}>
              {job
                ? 'Update job requisition details, openings, or publishing status.'
                : 'Publish a new role requisition to the TalentFlow portal.'}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            aria-label="Close job modal"
            disabled={saving}
            onClick={() => onClose?.()}
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="drawer-body">
          {serverError && (
            <div className="alert alert-error">
              <AlertCircle size={16} />
              <span>{serverError}</span>
            </div>
          )}

          <div className="form-grid">
            <div className="form-field full">
              <label className="form-label" htmlFor="jobTitleInput">
                Job Title <span className="req-star">*</span>
              </label>
              <input
                id="jobTitleInput"
                className={`input ${mergedErrors.title ? 'has-error' : ''}`}
                value={form.title}
                onChange={(e) => updateField('title', e.target.value)}
                placeholder="e.g., Senior Full-Stack Engineer"
                required
              />
              {mergedErrors.title && (
                <span className="field-error">{mergedErrors.title}</span>
              )}
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="jobDeptInput">
                Department <span className="req-star">*</span>
              </label>
              <input
                id="jobDeptInput"
                className={`input ${mergedErrors.department ? 'has-error' : ''}`}
                value={form.department}
                onChange={(e) => updateField('department', e.target.value)}
                placeholder="e.g., Engineering, Product, Design"
                required
              />
              {mergedErrors.department && (
                <span className="field-error">{mergedErrors.department}</span>
              )}
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="jobLocationInput">
                Location <span className="req-star">*</span>
              </label>
              <input
                id="jobLocationInput"
                className={`input ${mergedErrors.location ? 'has-error' : ''}`}
                value={form.location}
                onChange={(e) => updateField('location', e.target.value)}
                placeholder="e.g., Remote (India) or Hybrid — Bengaluru"
                required
              />
              {mergedErrors.location && (
                <span className="field-error">{mergedErrors.location}</span>
              )}
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="jobStatusSelect">
                Posting Status
              </label>
              <select
                id="jobStatusSelect"
                className={`select ${mergedErrors.status ? 'has-error' : ''}`}
                value={form.status}
                onChange={(e) => updateField('status', e.target.value)}
              >
                {JOB_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
              {mergedErrors.status && (
                <span className="field-error">{mergedErrors.status}</span>
              )}
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="jobEmpTypeSelect">
                Employment Type
              </label>
              <select
                id="jobEmpTypeSelect"
                className="select"
                value={form.employmentType}
                onChange={(e) => updateField('employmentType', e.target.value)}
              >
                {EMPLOYMENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="jobOpeningsInput">
                Openings
              </label>
              <input
                id="jobOpeningsInput"
                type="number"
                min={0}
                max={500}
                className={`input ${mergedErrors.openings ? 'has-error' : ''}`}
                value={form.openings}
                onChange={(e) => updateField('openings', e.target.value)}
              />
              {mergedErrors.openings && (
                <span className="field-error">{mergedErrors.openings}</span>
              )}
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="jobExpInput">
                Experience Range
              </label>
              <input
                id="jobExpInput"
                className="input"
                value={form.experienceRange}
                onChange={(e) => updateField('experienceRange', e.target.value)}
                placeholder="e.g., 3–6 years"
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="jobSalMinInput">
                Salary Min ({form.currency})
              </label>
              <input
                id="jobSalMinInput"
                type="number"
                min={0}
                className={`input ${mergedErrors.salaryMin ? 'has-error' : ''}`}
                value={form.salaryMin}
                onChange={(e) => updateField('salaryMin', e.target.value)}
              />
              {mergedErrors.salaryMin && (
                <span className="field-error">{mergedErrors.salaryMin}</span>
              )}
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="jobSalMaxInput">
                Salary Max ({form.currency})
              </label>
              <input
                id="jobSalMaxInput"
                type="number"
                min={0}
                className={`input ${mergedErrors.salaryMax ? 'has-error' : ''}`}
                value={form.salaryMax}
                onChange={(e) => updateField('salaryMax', e.target.value)}
              />
              {mergedErrors.salaryMax && (
                <span className="field-error">{mergedErrors.salaryMax}</span>
              )}
            </div>

            <div className="form-field full">
              <label className="form-label" htmlFor="jobSkillsInput">
                Required Skills (comma-separated)
              </label>
              <input
                id="jobSkillsInput"
                className={`input ${mergedErrors.requiredSkills ? 'has-error' : ''}`}
                value={form.requiredSkillsText}
                onChange={(e) => updateField('requiredSkillsText', e.target.value)}
                placeholder="React, Node.js, PostgreSQL, REST APIs"
              />
              {mergedErrors.requiredSkills && (
                <span className="field-error">{mergedErrors.requiredSkills}</span>
              )}
            </div>

            <div className="form-field full">
              <label className="form-label" htmlFor="jobSummaryInput">
                Role Summary
              </label>
              <textarea
                id="jobSummaryInput"
                rows={3}
                className="textarea"
                value={form.summary}
                onChange={(e) => updateField('summary', e.target.value)}
                placeholder="Key responsibilities, team scope, and impact..."
              />
            </div>

            <div className="form-field full">
              <label className="form-label" htmlFor="jobScreeningInput">
                Candidate Screening Question
              </label>
              <input
                id="jobScreeningInput"
                className="input"
                value={form.screeningQuestion}
                onChange={(e) => updateField('screeningQuestion', e.target.value)}
              />
            </div>
          </div>

          <div className="modal-footer">
            <button
              type="button"
              className="btn"
              disabled={saving}
              onClick={() => onClose?.()}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <CheckCircle2 size={15} />
              {saving
                ? 'Saving...'
                : job
                  ? 'Save Changes'
                  : 'Publish Job Posting'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

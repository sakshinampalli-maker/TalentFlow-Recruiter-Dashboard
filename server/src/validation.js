import { WORKFLOW_STAGES, canTransition } from './workflow.js';

export const APPLICATION_STATUSES = [
  'Pending',
  'Shortlisted',
  'Rejected',
  'Selected',
];

export const JOB_STATUSES = ['Open', 'Paused', 'Closed'];

export const EMPLOYMENT_TYPES = ['Full-time', 'Part-time', 'Contract', 'Internship'];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const RESUME_EXT_REGEX = /\.(pdf|doc|docx)$/i;
const PHONE_ALLOWED_REGEX = /^[+\d\s()-]+$/;

function validatePhoneFormat(phoneValue) {
  const phone = typeof phoneValue === 'string' ? phoneValue.trim() : '';
  const digitCount = phone.replace(/\D/g, '').length;
  if (!phone || digitCount < 8 || digitCount > 15 || !PHONE_ALLOWED_REGEX.test(phone)) {
    return 'Enter a valid phone number containing 8 to 15 digits.';
  }
  return null;
}

export function isValidHttpUrl(value) {
  if (!value || typeof value !== 'string') return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isValidDateString(value) {
  if (!value || typeof value !== 'string') return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime());
}

export function validateCandidatePayload(
  payload = {},
  jobs = [],
  { existingCandidates = [], isUpdate = false, currentCandidateId = null } = {}
) {
  const errors = {};

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return {
      valid: false,
      errors: { _form: 'Request body must be a valid JSON object.' },
    };
  }

  // Step 1: Role selection
  const job = jobs.find((j) => j.id === payload.jobId);
  if (!payload.jobId || !job) {
    errors.jobId = 'Please select a valid open job requisition.';
  }

  // Step 2: Candidate Profile & Contact
  const fullName = typeof payload.fullName === 'string' ? payload.fullName.trim() : '';
  if (fullName.length < 2 || fullName.length > 100) {
    errors.fullName = 'Full name must be between 2 and 100 characters.';
  }

  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  if (!EMAIL_REGEX.test(email)) {
    errors.email = 'Please enter a valid email address (e.g., name@domain.com).';
  } else if (job) {
    const duplicate = existingCandidates.find(
      (c) =>
        c.id !== currentCandidateId &&
        c.email.toLowerCase() === email &&
        c.jobId === job.id &&
        !['Withdrawn', 'Rejected'].includes(c.stage)
    );
    if (duplicate && !isUpdate) {
      errors.email = `An active application (${duplicate.id}) already exists for this email and role.`;
    }
  }

  const phoneError = validatePhoneFormat(payload.phone);
  if (phoneError) {
    errors.phone = phoneError;
  }

  const location = typeof payload.location === 'string' ? payload.location.trim() : '';
  if (location.length < 2 || location.length > 100) {
    errors.location = 'Location must be between 2 and 100 characters.';
  }

  if (payload.portfolioUrl && String(payload.portfolioUrl).trim() !== '') {
    if (!isValidHttpUrl(payload.portfolioUrl)) {
      errors.portfolioUrl = 'Portfolio URL must start with http:// or https://.';
    }
  }

  if (payload.linkedinUrl && String(payload.linkedinUrl).trim() !== '') {
    if (!isValidHttpUrl(payload.linkedinUrl)) {
      errors.linkedinUrl = 'LinkedIn URL must start with http:// or https://.';
    }
  }

  const workAuthorization =
    typeof payload.workAuthorization === 'string' ? payload.workAuthorization.trim() : '';
  if (!workAuthorization) {
    errors.workAuthorization = 'Work authorization status is required.';
  }

  const noticePeriodDays = Number(payload.noticePeriodDays);
  if (
    payload.noticePeriodDays === '' ||
    payload.noticePeriodDays === null ||
    payload.noticePeriodDays === undefined ||
    Number.isNaN(noticePeriodDays) ||
    noticePeriodDays < 0 ||
    noticePeriodDays > 180
  ) {
    errors.noticePeriodDays = 'Notice period must be a number between 0 and 180 days.';
  }

  // Step 3: Experience, Education & Skills
  const yearsExperience = Number(payload.yearsExperience);
  if (
    payload.yearsExperience === '' ||
    payload.yearsExperience === null ||
    payload.yearsExperience === undefined ||
    Number.isNaN(yearsExperience) ||
    yearsExperience < 0 ||
    yearsExperience > 50
  ) {
    errors.yearsExperience = 'Years of experience must be between 0 and 50.';
  }

  const currentRole = typeof payload.currentRole === 'string' ? payload.currentRole.trim() : '';
  if (currentRole.length < 2) {
    errors.currentRole = 'Current or most recent role is required (min 2 characters).';
  }

  const education = typeof payload.education === 'string' ? payload.education.trim() : '';
  if (education.length < 2) {
    errors.education = 'Highest qualification / education is required.';
  }

  const skills = Array.isArray(payload.skills)
    ? payload.skills.map((s) => String(s).trim()).filter(Boolean)
    : [];
  if (skills.length < 1 || skills.length > 20) {
    errors.skills = 'Add between 1 and 20 relevant skills.';
  }

  const resumeFileName =
    typeof payload.resumeFileName === 'string' ? payload.resumeFileName.trim() : '';
  if (!resumeFileName || !RESUME_EXT_REGEX.test(resumeFileName)) {
    errors.resumeFileName = 'Resume filename is required and must end with .pdf, .doc, or .docx.';
  }

  if (payload.resumeUrl && String(payload.resumeUrl).trim() !== '') {
    if (!isValidHttpUrl(payload.resumeUrl)) {
      errors.resumeUrl = 'Resume URL must start with http:// or https://.';
    }
  }

  const resumeSummary =
    typeof payload.resumeSummary === 'string' ? payload.resumeSummary.trim() : '';
  if (resumeSummary.length < 20) {
    errors.resumeSummary = 'Professional summary must be at least 20 characters.';
  }

  // Step 4: Screening & Compensation
  const screeningAnswer =
    typeof payload.screeningAnswer === 'string' ? payload.screeningAnswer.trim() : '';
  if (screeningAnswer.length < 15) {
    errors.screeningAnswer = 'Please provide a response of at least 15 characters.';
  }

  const minSal = Number(payload.expectedSalaryMin);
  const maxSal = Number(payload.expectedSalaryMax);
  if (Number.isNaN(minSal) || minSal <= 0) {
    errors.expectedSalaryMin = 'Minimum expected salary must be greater than 0.';
  }
  if (Number.isNaN(maxSal) || maxSal <= 0) {
    errors.expectedSalaryMax = 'Maximum expected salary must be greater than 0.';
  } else if (!Number.isNaN(minSal) && maxSal < minSal) {
    errors.expectedSalaryMax = 'Maximum expected salary cannot be lower than minimum salary.';
  }

  const preferredInterviewSlot =
    typeof payload.preferredInterviewSlot === 'string'
      ? payload.preferredInterviewSlot.trim()
      : '';
  if (preferredInterviewSlot.length < 3) {
    errors.preferredInterviewSlot = 'Preferred interview availability is required.';
  }

  if (!isUpdate && payload.declarationAccepted !== true) {
    errors.declarationAccepted = 'You must confirm the candidate declaration before submitting.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateStageTransition(candidate, body = {}) {
  const errors = {};
  const targetStage = typeof body.targetStage === 'string' ? body.targetStage.trim() : '';
  const actor = typeof body.actor === 'string' ? body.actor.trim() : '';
  const note = typeof body.note === 'string' ? body.note.trim() : '';

  if (!WORKFLOW_STAGES.includes(targetStage)) {
    errors.targetStage = `Invalid target stage "${targetStage}".`;
  } else if (!canTransition(candidate.stage, targetStage)) {
    errors.targetStage = `Transition from "${candidate.stage}" to "${targetStage}" is not permitted by the recruitment workflow.`;
  }

  if (actor.length < 2) {
    errors.actor = 'Reviewer / actor name is required (min 2 characters).';
  }

  const minNoteLength = targetStage === 'Rejected' ? 10 : 5;
  if (note.length < minNoteLength) {
    errors.note =
      targetStage === 'Rejected'
        ? 'A clear rejection reason of at least 10 characters is required.'
        : 'Decision note must be at least 5 characters.';
  }

  if (targetStage === 'Offer' && body.offer) {
    const offerCheck = validateOfferPayload(body.offer);
    if (!offerCheck.valid) {
      Object.assign(errors, offerCheck.errors);
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateInterviewPayload(body = {}) {
  const errors = {};
  const round = typeof body.round === 'string' ? body.round.trim() : '';
  const scheduledAt = typeof body.scheduledAt === 'string' ? body.scheduledAt.trim() : '';
  const mode = typeof body.mode === 'string' ? body.mode.trim() : '';
  const interviewer = typeof body.interviewer === 'string' ? body.interviewer.trim() : '';
  const meetingLink = typeof body.meetingLink === 'string' ? body.meetingLink.trim() : '';

  if (round.length < 2) {
    errors.round = 'Interview round title is required.';
  }
  if (!isValidDateString(scheduledAt)) {
    errors.scheduledAt = 'Valid interview date and time is required.';
  }
  if (!['Video', 'Onsite', 'Phone'].includes(mode)) {
    errors.mode = 'Interview mode must be Video, Onsite, or Phone.';
  }
  if (interviewer.length < 2) {
    errors.interviewer = 'Interviewer name is required.';
  }
  if (mode === 'Video' && !isValidHttpUrl(meetingLink)) {
    errors.meetingLink = 'A valid http:// or https:// meeting link is required for Video interviews.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateEvaluationPayload(body = {}) {
  const errors = {};
  for (const field of ['technical', 'communication', 'problemSolving']) {
    const val = Number(body[field]);
    if (!Number.isInteger(val) || val < 1 || val > 5) {
      errors[field] = `${field} rating must be an integer from 1 to 5.`;
    }
  }

  if (!['Strong Hire', 'Hire', 'Hold', 'No Hire'].includes(body.overallRecommendation)) {
    errors.overallRecommendation = 'Select a valid recommendation (Strong Hire, Hire, Hold, or No Hire).';
  }

  if (!body.evaluator || String(body.evaluator).trim().length < 2) {
    errors.evaluator = 'Evaluator name is required.';
  }

  if (!body.comments || String(body.comments).trim().length < 5) {
    errors.comments = 'Evaluation comments must be at least 5 characters.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateOfferPayload(body = {}) {
  const errors = {};
  const offeredSalary = Number(body.offeredSalary);
  if (Number.isNaN(offeredSalary) || offeredSalary <= 0) {
    errors.offeredSalary = 'Offered salary must be a positive number.';
  }

  if (!isValidDateString(body.joiningDate)) {
    errors.joiningDate = 'Valid joining date is required.';
  }

  if (!isValidDateString(body.expiresOn)) {
    errors.expiresOn = 'Valid offer expiry date is required.';
  }

  if (
    isValidDateString(body.joiningDate) &&
    isValidDateString(body.expiresOn) &&
    new Date(body.joiningDate) < new Date(body.expiresOn)
  ) {
    errors.joiningDate = 'Joining date must be on or after the offer expiry date.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateApplicationPayload(
  payload = {},
  jobs = [],
  { existingApplications = [] } = {}
) {
  const errors = {};

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return {
      valid: false,
      statusCode: 400,
      errors: { _form: 'Request body must be a valid JSON object.' },
    };
  }

  const rawJobId = typeof payload.jobId === 'string' ? payload.jobId.trim() : '';
  const job = jobs.find((j) => j.id === rawJobId) || null;
  let jobNotFound = false;
  let jobClosed = false;

  if (!rawJobId) {
    errors.jobId = 'Job ID is required.';
  } else if (!job) {
    errors.jobId = `Job "${rawJobId}" does not exist.`;
    jobNotFound = true;
  } else if (
    (job.status && job.status !== 'Open') ||
    (typeof job.openings === 'number' && job.openings <= 0)
  ) {
    errors.jobId = `Job "${job.title}" is currently ${job.status && job.status !== 'Open' ? job.status.toLowerCase() : 'closed'} and not accepting applications.`;
    jobClosed = true;
  }

  const fullName = typeof payload.fullName === 'string' ? payload.fullName.trim() : '';
  if (!fullName) {
    errors.fullName = 'Full name is required.';
  } else if (fullName.length < 2 || fullName.length > 100) {
    errors.fullName = 'Full name must be between 2 and 100 characters.';
  }

  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  let duplicateApplication = null;
  if (!email) {
    errors.email = 'Email address is required.';
  } else if (!EMAIL_REGEX.test(email)) {
    errors.email = 'Please enter a valid email address (e.g., name@domain.com).';
  } else if (job) {
    duplicateApplication = existingApplications.find(
      (app) => app.email.toLowerCase() === email && app.jobId === job.id
    );
    if (duplicateApplication) {
      errors.email = `Duplicate application: an application (${duplicateApplication.id}) already exists for ${email} and job ${job.id}.`;
    }
  }

  const phoneError = validatePhoneFormat(payload.phone);
  if (phoneError) {
    errors.phone = phoneError;
  }

  const resumeUrl = typeof payload.resumeUrl === 'string' ? payload.resumeUrl.trim() : '';
  if (!resumeUrl) {
    errors.resumeUrl = 'Resume URL is required.';
  } else if (!isValidHttpUrl(resumeUrl)) {
    errors.resumeUrl = 'Resume URL must be a valid http:// or https:// URL.';
  }

  const coverLetter = typeof payload.coverLetter === 'string' ? payload.coverLetter.trim() : '';
  if (!coverLetter) {
    errors.coverLetter = 'Cover letter is required.';
  } else if (coverLetter.length < 20 || coverLetter.length > 5000) {
    errors.coverLetter = 'Cover letter must be between 20 and 5000 characters.';
  }

  let statusCode = 400;
  if (Object.keys(errors).length > 0) {
    if (duplicateApplication) {
      statusCode = 409;
    } else if (jobNotFound && Object.keys(errors).length === 1) {
      statusCode = 404;
    } else if (jobClosed && Object.keys(errors).length === 1) {
      statusCode = 409;
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    statusCode,
    duplicateApplicationId: duplicateApplication ? duplicateApplication.id : null,
    errors,
  };
}

export function validateApplicationStatusPayload(body = {}) {
  const errors = {};

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {
      valid: false,
      errors: { _form: 'Request body must be a valid JSON object.' },
    };
  }

  const rawStatus = typeof body.status === 'string' ? body.status.trim() : '';
  const matchedStatus = APPLICATION_STATUSES.find(
    (s) => s.toLowerCase() === rawStatus.toLowerCase()
  );

  if (!rawStatus) {
    errors.status = 'Status is required.';
  } else if (!matchedStatus) {
    errors.status = `Invalid status "${rawStatus}". Allowed values: ${APPLICATION_STATUSES.join(', ')}.`;
  }

  if (body.actor !== undefined && body.actor !== null && String(body.actor).trim() !== '') {
    if (String(body.actor).trim().length < 2) {
      errors.actor = 'Reviewer / actor name must be at least 2 characters.';
    }
  }

  if (body.note !== undefined && body.note !== null && String(body.note).length > 500) {
    errors.note = 'Status note must be 500 characters or fewer.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    normalizedStatus: matchedStatus || null,
    errors,
  };
}

export function validateJobPayload(payload = {}, { isUpdate = false } = {}) {
  const errors = {};

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return {
      valid: false,
      errors: { _form: 'Request body must be a valid JSON object.' },
    };
  }

  const title = typeof payload.title === 'string' ? payload.title.trim() : '';
  if (!isUpdate || payload.title !== undefined) {
    if (title.length < 3 || title.length > 120) {
      errors.title = 'Job title must be between 3 and 120 characters.';
    }
  }

  const department =
    typeof payload.department === 'string' ? payload.department.trim() : '';
  if (!isUpdate || payload.department !== undefined) {
    if (department.length < 2 || department.length > 80) {
      errors.department = 'Department must be between 2 and 80 characters.';
    }
  }

  const location =
    typeof payload.location === 'string' ? payload.location.trim() : '';
  if (!isUpdate || payload.location !== undefined) {
    if (location.length < 2 || location.length > 100) {
      errors.location = 'Location must be between 2 and 100 characters.';
    }
  }

  let normalizedStatus = 'Open';
  if (payload.status !== undefined && payload.status !== null && String(payload.status).trim() !== '') {
    const rawStatus = String(payload.status).trim();
    const matched = JOB_STATUSES.find(
      (s) => s.toLowerCase() === rawStatus.toLowerCase()
    );
    if (!matched) {
      errors.status = `Invalid job status "${rawStatus}". Allowed values: ${JOB_STATUSES.join(', ')}.`;
    } else {
      normalizedStatus = matched;
    }
  }

  if (
    payload.employmentType !== undefined &&
    payload.employmentType !== null &&
    String(payload.employmentType).trim() !== ''
  ) {
    const empType = String(payload.employmentType).trim();
    const matchedType = EMPLOYMENT_TYPES.find(
      (t) => t.toLowerCase() === empType.toLowerCase()
    );
    if (!matchedType) {
      errors.employmentType = `Employment type must be one of: ${EMPLOYMENT_TYPES.join(', ')}.`;
    }
  }

  if (payload.openings !== undefined && payload.openings !== '' && payload.openings !== null) {
    const openings = Number(payload.openings);
    if (!Number.isInteger(openings) || openings < 0 || openings > 500) {
      errors.openings = 'Openings must be a whole number between 0 and 500.';
    }
  }

  if (payload.salaryRange && typeof payload.salaryRange === 'object') {
    const { min, max } = payload.salaryRange;
    const minVal = min !== undefined && min !== '' && min !== null ? Number(min) : null;
    const maxVal = max !== undefined && max !== '' && max !== null ? Number(max) : null;
    if (minVal !== null && (Number.isNaN(minVal) || minVal < 0)) {
      errors.salaryMin = 'Minimum salary must be a non-negative number.';
    }
    if (maxVal !== null && (Number.isNaN(maxVal) || maxVal < 0)) {
      errors.salaryMax = 'Maximum salary must be a non-negative number.';
    }
    if (minVal !== null && maxVal !== null && !Number.isNaN(minVal) && !Number.isNaN(maxVal) && maxVal < minVal) {
      errors.salaryMax = 'Maximum salary cannot be lower than minimum salary.';
    }
  }

  if (payload.requiredSkills !== undefined) {
    const list = Array.isArray(payload.requiredSkills)
      ? payload.requiredSkills.map((s) => String(s).trim()).filter(Boolean)
      : typeof payload.requiredSkills === 'string'
        ? payload.requiredSkills.split(',').map((s) => s.trim()).filter(Boolean)
        : null;
    if (list === null || list.length > 25) {
      errors.requiredSkills = 'Required skills must be a list of up to 25 skills.';
    }
  }

  if (payload.summary !== undefined && String(payload.summary).length > 2000) {
    errors.summary = 'Job summary must be 2000 characters or fewer.';
  }

  if (
    payload.screeningQuestion !== undefined &&
    String(payload.screeningQuestion).length > 500
  ) {
    errors.screeningQuestion = 'Screening question must be 500 characters or fewer.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    normalizedStatus,
    errors,
  };
}

export const WORKFLOW_STAGES = [
  'Applied',
  'Screening',
  'Interview',
  'Assessment',
  'Offer',
  'Hired',
  'Rejected',
  'Withdrawn',
];

export const ACTIVE_PIPELINE_STAGES = [
  'Applied',
  'Screening',
  'Interview',
  'Assessment',
  'Offer',
];

export const TERMINAL_STAGES = new Set(['Hired', 'Rejected', 'Withdrawn']);

export const ALLOWED_TRANSITIONS = {
  Applied: ['Screening', 'Rejected', 'Withdrawn'],
  Screening: ['Interview', 'Assessment', 'Rejected', 'Withdrawn'],
  Interview: ['Assessment', 'Offer', 'Rejected', 'Withdrawn'],
  Assessment: ['Offer', 'Rejected', 'Withdrawn'],
  Offer: ['Hired', 'Rejected', 'Withdrawn'],
  Hired: [],
  Rejected: [],
  Withdrawn: [],
};

export const STAGE_METADATA = {
  Applied: {
    order: 1,
    description: 'Application submitted and awaiting initial recruiter review.',
    tone: 'neutral',
  },
  Screening: {
    order: 2,
    description: 'Recruiter reviewing qualifications, skill match, and availability.',
    tone: 'info',
  },
  Interview: {
    order: 3,
    description: 'Structured technical or portfolio interviews in progress.',
    tone: 'indigo',
  },
  Assessment: {
    order: 4,
    description: 'Practical role assessment or final evaluation scorecard review.',
    tone: 'amber',
  },
  Offer: {
    order: 5,
    description: 'Formal employment offer extended; awaiting candidate acceptance.',
    tone: 'teal',
  },
  Hired: {
    order: 6,
    description: 'Offer accepted and candidate marked as hired.',
    tone: 'success',
  },
  Rejected: {
    order: 7,
    description: 'Application closed by hiring team with documented feedback.',
    tone: 'danger',
  },
  Withdrawn: {
    order: 8,
    description: 'Candidate withdrew their application from the process.',
    tone: 'muted',
  },
};

export function getAllowedTransitions(stage) {
  return ALLOWED_TRANSITIONS[stage] ? [...ALLOWED_TRANSITIONS[stage]] : [];
}

export function canTransition(fromStage, toStage) {
  if (!WORKFLOW_STAGES.includes(fromStage) || !WORKFLOW_STAGES.includes(toStage)) {
    return false;
  }
  return ALLOWED_TRANSITIONS[fromStage].includes(toStage);
}

export function calculateSkillMatch(candidateSkills = [], requiredSkills = []) {
  const normalizedCandidate = new Set(
    (Array.isArray(candidateSkills) ? candidateSkills : [])
      .map((s) => String(s).trim().toLowerCase())
      .filter(Boolean)
  );
  const reqList = Array.isArray(requiredSkills) ? requiredSkills : [];

  if (reqList.length === 0) {
    return { scorePercent: 100, matchedSkills: [], missingSkills: [] };
  }

  const matchedSkills = [];
  const missingSkills = [];

  for (const skill of reqList) {
    if (normalizedCandidate.has(String(skill).trim().toLowerCase())) {
      matchedSkills.push(skill);
    } else {
      missingSkills.push(skill);
    }
  }

  const scorePercent = Math.round((matchedSkills.length / reqList.length) * 100);
  return { scorePercent, matchedSkills, missingSkills };
}

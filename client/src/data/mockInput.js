export default {
  "description": "Simulated Mock Input dataset for testing candidate application intake and validation error handling.",
  "validInputs": [
    {
      "label": "Valid Mock Candidate â€” Frontend Engineer",
      "payload": {
        "jobId": "JOB-FE-101",
        "fullName": "Aarav Deshmukh",
        "email": "aarav.deshmukh@example.com",
        "phone": "+91 98201 44510",
        "location": "Bengaluru, India",
        "portfolioUrl": "https://aarav.dev",
        "linkedinUrl": "https://linkedin.com/in/aarav-deshmukh",
        "workAuthorization": "Authorized to work without sponsorship",
        "noticePeriodDays": 30,
        "yearsExperience": 4.5,
        "currentRole": "Frontend Engineer at PixelCraft",
        "education": "B.Tech in Computer Science",
        "skills": ["React", "TypeScript", "CSS", "Accessibility", "GraphQL"],
        "resumeFileName": "Aarav_Deshmukh_Resume.pdf",
        "resumeSummary": "4.5 years building accessible React and TypeScript design systems and multi-step SaaS onboarding workflows.",
        "screeningAnswer": "Built a 5-step KYC workflow with Zod validation, keyboard navigation, and live step error summaries.",
        "expectedSalaryMin": 2000000,
        "expectedSalaryMax": 2400000,
        "preferredInterviewSlot": "Weekdays 2:00 PM â€“ 5:00 PM IST",
        "declarationAccepted": true,
        "sourceDataset": "mock-input"
      }
    },
    {
      "label": "Valid Mock Candidate â€” Backend Developer",
      "payload": {
        "jobId": "JOB-BE-102",
        "fullName": "Meera Nair",
        "email": "meera.nair@example.com",
        "phone": "+91 97412 88321",
        "location": "Pune, India",
        "portfolioUrl": "https://github.com/meeranair",
        "linkedinUrl": "https://linkedin.com/in/meera-nair",
        "workAuthorization": "Authorized to work without sponsorship",
        "noticePeriodDays": 15,
        "yearsExperience": 3,
        "currentRole": "Software Engineer at CloudGrid",
        "education": "B.E. in Information Technology",
        "skills": ["Node.js", "Express", "PostgreSQL", "REST APIs", "Testing"],
        "resumeFileName": "Meera_Nair_CV.pdf",
        "resumeSummary": "Node.js engineer focused on API state machines, automated test suites, and transactional reliability.",
        "screeningAnswer": "Used explicit transition adjacency maps in middleware coupled with database optimistic locking.",
        "expectedSalaryMin": 1600000,
        "expectedSalaryMax": 1950000,
        "preferredInterviewSlot": "Morning 10:30 AM â€“ 1:00 PM IST",
        "declarationAccepted": true,
        "sourceDataset": "mock-input"
      }
    }
  ],
  "invalidInputs": [
    {
      "label": "Invalid Email, Phone & Negative Experience",
      "expectedErrors": ["email", "phone", "yearsExperience", "resumeFileName"],
      "payload": {
        "jobId": "JOB-FE-101",
        "fullName": "Test Invalid User",
        "email": "not-an-email",
        "phone": "123",
        "location": "Delhi",
        "portfolioUrl": "ftp://invalid-scheme.local",
        "workAuthorization": "Authorized to work without sponsorship",
        "noticePeriodDays": 30,
        "yearsExperience": -2,
        "currentRole": "Developer",
        "education": "B.Sc",
        "skills": ["React"],
        "resumeFileName": "malware.exe",
        "resumeSummary": "Short",
        "screeningAnswer": "Too brief",
        "expectedSalaryMin": 1500000,
        "expectedSalaryMax": 1800000,
        "preferredInterviewSlot": "Anytime",
        "declarationAccepted": true
      }
    },
    {
      "label": "Salary Inversion & Unchecked Declaration",
      "expectedErrors": ["expectedSalaryMax", "declarationAccepted", "skills"],
      "payload": {
        "jobId": "JOB-UX-103",
        "fullName": "Rohan Kapoor",
        "email": "rohan.kapoor@example.com",
        "phone": "+91 98111 22334",
        "location": "Mumbai",
        "workAuthorization": "Authorized to work without sponsorship",
        "noticePeriodDays": 30,
        "yearsExperience": 2,
        "currentRole": "Designer",
        "education": "B.Des",
        "skills": [],
        "resumeFileName": "rohan_portfolio.pdf",
        "resumeSummary": "Product designer specializing in mobile consumer apps and rapid prototyping.",
        "screeningAnswer": "Redesigned checkout flow into 3 clear stages and reduced drop-off by 22%.",
        "expectedSalaryMin": 2200000,
        "expectedSalaryMax": 1500000,
        "preferredInterviewSlot": "Afternoons",
        "declarationAccepted": false
      }
    }
  ]
}
;

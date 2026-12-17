# TalentFlow Recruitment Portal — Application API Documentation

## 1. Project Overview

**TalentFlow Recruitment Portal** (`c:\sakshi\Recruitment-portal`) is a simulated full-stack recruitment management system built with **Node.js**, **Express.js**, **React 19**, **Vite 6**, and **JSON file persistence**.

This update adds a complete **Application API** (`/api/applications`) alongside the existing Candidate Pipeline (`/api/candidates`), Job Requisitions (`/api/jobs`), Workflow State Machine (`/api/workflow`), and Dataset Lab (`/api/datasets`) features, without removing or breaking any existing functionality.

### Key Capabilities
- **Application Submission (`POST /api/applications`)**: Allows candidates to apply for available jobs with `fullName`, `email`, `phone`, `jobId`, `resumeUrl`, and `coverLetter`.
- **Unique ID Generation**: Automatically assigns sequential Application IDs (`APP-YYYY-NNNN`, e.g. `APP-2026-1009`) linked to Candidate records (`CAND-YYYY-NNNN`) and Job records (`JOB-*`).
- **Duplicate Prevention**: Blocks duplicate applications for the same normalized candidate `email` and `jobId` with HTTP `409 Conflict`, while permitting the same candidate to apply to different jobs.
- **Retrieval & Filtering (`GET /api/applications`, `GET /api/applications/:id`)**: Supports querying all applications with optional `status`, `jobId`, `candidateId`, and `search` filters, as well as single-record retrieval by Application ID.
- **Status Management (`PATCH /api/applications/:id/status`)**: Supports updating application status across `Pending`, `Shortlisted`, `Rejected`, and `Selected`, recording an immutable `statusHistory` audit log and synchronizing linked candidate records.
- **Frontend Integration**: Connects both a new **Quick Application Form** and the existing **5-Step Guided Wizard** (`client/src/components/ApplicationWizard.jsx`) to `POST /api/applications`, and introduces the **Submitted Applications Dashboard** (`client/src/components/ApplicationsDashboard.jsx`) for viewing applications, inspecting cover letters/resumes, and updating statuses.

---

## 2. Assumptions & Technical Decisions

1. **In-Place Enhancement of Existing Repository**:
   - The existing TalentFlow repository at `c:\sakshi\Recruitment-portal` was extended directly rather than creating a separate project.
2. **Existing Persistence Stack Preserved**:
   - The backend reuses the file-based JSON store (`server/src/store.js` reading/writing `data/*.json`). Adding `data/runtime-applications.json` preserves zero-dependency local execution (`npm start`, `npm test`) while modeling explicit foreign-key relationships (`candidateId`, `jobId`, `applicationId`).
3. **Dual-Mode Frontend Transport (`client/src/api.js`)**:
   - Commit `35eb53f` previously converted `client/src/api.js` into a standalone `localStorage` demo for GitHub Pages.
   - `client/src/api.js` now automatically detects the live Express backend via `/api/health` (using Vite's `/api` proxy in dev or same-origin Express in production) so all form submissions and status updates hit the real REST API. When hosted statically without a backend (e.g., GitHub Pages with `VITE_API_MODE=local`), it falls back to `localStorage` with identical validation rules.
4. **Backward Compatibility with Existing `/api/candidates` Workflow**:
   - Existing endpoints (`/api/candidates`, `/api/candidates/:id/transition`, `/api/candidates/:id/interviews`, `/api/candidates/:id/evaluation`, `/api/candidates/:id/offer`, `/api/datasets/*`) remain intact and pass all original tests.
   - Submissions via `POST /api/applications` automatically create a linked candidate pipeline record (`CAND-YYYY-NNNN`), and submissions via `POST /api/candidates` automatically create a linked application record (`APP-YYYY-NNNN`), keeping both dashboards synchronized.
5. **Sensitive Data Protection**:
   - Application API responses mask phone numbers (`+91 ******4510`) and omit compensation expectations (`expectedSalaryMin`, `expectedSalaryMax`), `workAuthorization`, internal `evaluation` scorecards, and `offer` terms.
   - Request bodies are sanitized against prototype-pollution keys (`__proto__`, `constructor`, `prototype`), `X-Powered-By` is disabled, security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`) are attached, and stack traces are never returned in error responses.

---

## 3. Database Structure & Relationships

The persistence layer (`server/src/store.js`) maintains three related JSON collections in `data/`:

```
+----------------------+       1 : N       +-----------------------------+       N : 1       +---------------------------+
|      jobs.json       |<------------------|  runtime-applications.json  |------------------>|  runtime-candidates.json  |
+----------------------+   jobId (FK)      +-----------------------------+  candidateId (FK) +---------------------------+
| id (PK, JOB-XX-NNN)  |                   | id (PK, APP-YYYY-NNNN)      |                   | id (PK, CAND-YYYY-NNNN)   |
| title                |                   | candidateId (FK)            |                   | applicationId (FK)        |
| department           |                   | jobId (FK)                  |                   | jobId (FK)                |
| location             |                   | fullName                    |                   | fullName, email, phone    |
| employmentType       |                   | email (unique w/ jobId)     |                   | stage (8-stage workflow)  |
| openings             |                   | phone                       |                   | applicationStatus         |
| requiredSkills[]     |                   | resumeUrl                   |                   | skills[], resumeUrl       |
| salaryRange          |                   | coverLetter                 |                   | interviews[], evaluation  |
+----------------------+                   | status (Pending|Shortlisted |                   | offer, timeline[]         |
                                           |         Rejected|Selected)  |                   +---------------------------+
                                           | statusHistory[]             |
                                           | createdAt, updatedAt        |
                                           +-----------------------------+
```

### Seeding & Reset Behavior
- On startup, if `data/runtime-applications.json` does not exist, `store.js` initializes it from `data/runtime-candidates.json` (which seeds from the 8 cohort records in `data/practice-data.json`), assigning `APP-2026-1001` through `APP-2026-1008` and mapping each candidate's pipeline stage to an application status:
  - `Applied`, `Screening` → `Pending`
  - `Interview`, `Assessment` → `Shortlisted`
  - `Offer`, `Hired` → `Selected`
  - `Rejected`, `Withdrawn` → `Rejected`
- Calling `POST /api/datasets/reset-practice` resets both `runtime-candidates.json` and `runtime-applications.json` back to the 8 baseline practice records.

---

## 4. API Endpoints & HTTP Methods

Base URL (local Express server): `http://localhost:4000/api`

| Method | Endpoint | Description | Success Status | Error Statuses |
|---|---|---|---|---|
| `GET` | `/api/health` | Health check with candidate, application, and job counts | `200 OK` | — |
| `GET` | `/api/jobs` | List all available job requisitions | `200 OK` | — |
| `GET` | `/api/jobs/:id` | Retrieve a single job requisition by ID | `200 OK` | `404` |
| `POST` | `/api/applications` | Submit a new job application | `201 Created` | `400`, `404`, `409` |
| `GET` | `/api/applications` | Retrieve all applications (supports `status`, `jobId`, `candidateId`, `search`) | `200 OK` | `400` |
| `GET` | `/api/applications/:id` | Retrieve a single application by ID (`APP-YYYY-NNNN`) | `200 OK` | `404` |
| `PATCH` | `/api/applications/:id/status` | Update status (`Pending`, `Shortlisted`, `Rejected`, `Selected`) | `200 OK` | `400`, `404` |
| `PUT` | `/api/applications/:id/status` | Alias for updating application status | `200 OK` | `400`, `404` |

*(Existing candidate, workflow, interview, evaluation, offer, and dataset endpoints under `/api/candidates/*`, `/api/workflow`, and `/api/datasets/*` remain active and unchanged.)*

---

## 5. Request & Response Examples

### 5.1 Submit Application — `POST /api/applications`

**Request:**
```json
{
  "fullName": "Aarav Demo",
  "email": "aarav.demo@example.com",
  "phone": "+91 98201 44510",
  "jobId": "JOB-FE-101",
  "resumeUrl": "https://example.com/aarav.pdf",
  "coverLetter": "Valid cover letter describing React and frontend architecture experience."
}
```

**Response (`201 Created`):**
```json
{
  "id": "APP-2026-1009",
  "candidateId": "CAND-2026-1009",
  "jobId": "JOB-FE-101",
  "jobTitle": "Senior Frontend Engineer",
  "jobDepartment": "Engineering",
  "jobLocation": "Remote (India)",
  "employmentType": "Full-time",
  "fullName": "Aarav Demo",
  "email": "aarav.demo@example.com",
  "phone": "+91 ******4510",
  "resumeUrl": "https://example.com/aarav.pdf",
  "coverLetter": "Valid cover letter describing React and frontend architecture experience.",
  "status": "Pending",
  "statusHistory": [
    {
      "status": "Pending",
      "changedAt": "2026-12-15T10:12:58.182Z",
      "actor": "Aarav Demo (Candidate)",
      "note": "Application submitted for JOB-FE-101."
    }
  ],
  "sourceDataset": "user-submitted",
  "createdAt": "2026-12-15T10:12:58.182Z",
  "updatedAt": "2026-12-15T10:12:58.182Z"
}
```

### 5.2 Validation Error — `POST /api/applications` (Missing Fields)

**Response (`400 Bad Request`):**
```json
{
  "error": "Job ID is required.",
  "errors": {
    "jobId": "Job ID is required.",
    "fullName": "Full name is required.",
    "email": "Email address is required.",
    "phone": "Enter a valid phone number containing 8 to 15 digits.",
    "resumeUrl": "Resume URL is required.",
    "coverLetter": "Cover letter is required."
  }
}
```

### 5.3 Duplicate Application — `POST /api/applications`

**Response (`409 Conflict`):**
```json
{
  "error": "Duplicate application: an application (APP-2026-1009) already exists for aarav.demo@example.com and job JOB-FE-101.",
  "errors": {
    "email": "Duplicate application: an application (APP-2026-1009) already exists for aarav.demo@example.com and job JOB-FE-101."
  },
  "existingApplicationId": "APP-2026-1009"
}
```

### 5.4 Retrieve All Applications — `GET /api/applications?status=Shortlisted`

**Response (`200 OK`):**
```json
[
  {
    "id": "APP-2026-1009",
    "candidateId": "CAND-2026-1009",
    "jobId": "JOB-FE-101",
    "jobTitle": "Senior Frontend Engineer",
    "jobDepartment": "Engineering",
    "jobLocation": "Remote (India)",
    "employmentType": "Full-time",
    "fullName": "Aarav Demo",
    "email": "aarav.demo@example.com",
    "phone": "+91 ******4510",
    "resumeUrl": "https://example.com/aarav.pdf",
    "coverLetter": "Valid cover letter describing React and frontend architecture experience.",
    "status": "Shortlisted",
    "statusHistory": [
      {
        "status": "Pending",
        "changedAt": "2026-12-15T10:12:58.182Z",
        "actor": "Aarav Demo (Candidate)",
        "note": "Application submitted for JOB-FE-101."
      },
      {
        "status": "Shortlisted",
        "fromStatus": "Pending",
        "changedAt": "2026-12-15T10:12:58.245Z",
        "actor": "Priya Menon",
        "note": "Strong frontend match."
      }
    ],
    "sourceDataset": "user-submitted",
    "createdAt": "2026-12-15T10:12:58.182Z",
    "updatedAt": "2026-12-15T10:12:58.245Z"
  }
]
```

### 5.5 Retrieve Application by ID — `GET /api/applications/:id`

- Returns `200 OK` with the enriched application object above, or `404 Not Found` (`{"error": "Application not found."}`).

### 5.6 Update Application Status — `PATCH /api/applications/:id/status`

**Request:**
```json
{
  "status": "Shortlisted",
  "actor": "Priya Menon",
  "note": "Strong frontend match."
}
```

**Response (`200 OK`):**
- Returns the updated application object with `status: "Shortlisted"` and the appended `statusHistory` audit entry.
- Invalid status values return `400 Bad Request`:
```json
{
  "error": "Invalid status \"InvalidStatus\". Allowed values: Pending, Shortlisted, Rejected, Selected.",
  "errors": {
    "status": "Invalid status \"InvalidStatus\". Allowed values: Pending, Shortlisted, Rejected, Selected."
  }
}
```

---

## 6. Validation Rules

Implemented in `server/src/validation.js` (and mirrored in `client/src/services/validation.js`):

| Field | Rule | Failure Status |
|---|---|---|
| `fullName` | Required string, trimmed length 2–100 characters | `400` |
| `email` | Required, normalized lowercase, must match `^[^\s@]+@[^\s@]+\.[^\s@]{2,}$` | `400` |
| `email` + `jobId` | Unique pair across stored applications (case-insensitive email) | `409` |
| `phone` | Required, 8–15 digits, allowed characters `[+\d\s()-]+` | `400` |
| `jobId` | Required non-empty string; must exist in `data/jobs.json` (`openings > 0`) | `400` (missing), `404` (unknown job), `409` (closed job) |
| `resumeUrl` | Required, must parse as `http://` or `https://` URL (rejects `javascript:`, `ftp:`, `file:`) | `400` |
| `coverLetter` | Required string, trimmed length 20–5000 characters | `400` |
| `status` | Required string, one of `Pending`, `Shortlisted`, `Rejected`, `Selected` (case-insensitive match normalized) | `400` |
| `actor` (optional) | If provided and non-empty, trimmed length >= 2 characters | `400` |
| `note` (optional) | Max 500 characters | `400` |

---

## 7. Testing Results & Evidence

### 7.1 Automated Backend Test Suite (`npm test`)
Command: `npm --prefix c:\sakshi\Recruitment-portal test` (`node --test server/tests/*.test.js`)

- **Total Tests**: 15 across 4 suites (`server/tests/applications.test.js` and `server/tests/workflow.test.js`)
- **Result**: **15 passed, 0 failed, 0 skipped**
  - `Application API (/api/applications) End-to-End Suite` (6/6 passed):
    1. Submits a valid application, generates `APP-YYYY-NNNN`, masks phone (`+91 ******2345`), omits salary/work-auth fields, and persists linked application & candidate records.
    2. Rejects missing required fields with `400` and per-field errors.
    3. Rejects invalid email, `javascript:` resumeUrl, short cover letter (`400`), and nonexistent `jobId` (`404`).
    4. Prevents duplicate `(email, jobId)` submission with `409 Conflict` while allowing the same email to apply to a different job (`201 Created`).
    5. Retrieves all applications with `?status=Pending` filter, retrieves single application by ID (`200`), and returns `404` for unknown ID.
    6. Updates status through `Shortlisted`, `Selected`, `Rejected` (`200`), rejects invalid status (`400`), and syncs linked candidate stage/status.
  - `Workflow State Machine & Skill Matching` (2/2 passed)
  - `Supplied Mock Input & Practice Data Validation` (4/4 passed)
  - `Recruitment Portal REST API End-to-End Integration` (3/3 passed)

### 7.2 Client API Test Suite
Command: `node --test c:\sakshi\Recruitment-portal\client\tests\local-api.test.js`

- **Result**: **3 passed, 0 failed, 0 skipped**
  - Verifies bundled jobs/practice/mock datasets, full candidate lifecycle, and Application API submission, `409` duplicate rejection, retrieval, and status update.

### 7.3 Production Build
Command: `npm --prefix c:\sakshi\Recruitment-portal run build` (`vite build`)

- **Result**: Built cleanly (`dist/index.html`, `dist/assets/index-2VD04Tda.css`, `dist/assets/index-DVSKOHsd.js` in 5.67s).

### 7.4 Live HTTP API Demonstration (`http://localhost:4000`)
Executed live HTTP requests against the running Express server (`node server/src/index.js`):
1. `GET /api/health` → `200` (`candidateCount: 8, applicationCount: 8, jobCount: 5`)
2. `POST /api/applications` (`{}`) → `400` (all 6 required field errors returned)
3. `POST /api/applications` (invalid email `bad-email`) → `400` (`errors.email`)
4. `POST /api/applications` (valid payload) → `201` (`APP-2026-1009`, `CAND-2026-1009`, `status: "Pending"`, `phone: "+91 ******4510"`)
5. `POST /api/applications` (duplicate email + `JOB-FE-101`) → `409` (`existingApplicationId: "APP-2026-1009"`)
6. `GET /api/applications/APP-2026-1009` → `200`
7. `PATCH /api/applications/APP-2026-1009/status` (`{"status":"Shortlisted"}`) → `200` (`status: "Shortlisted"`)
8. `PATCH /api/applications/APP-2026-1009/status` (`{"status":"InvalidStatus"}`) → `400`
9. `GET /api/applications?status=Shortlisted` → `200`
10. `POST /api/datasets/reset-practice` → `200` (restored baseline 8 records)

---

## 8. Limitations & Future Improvements

1. **JSON File Persistence**:
   - The current JSON store (`data/runtime-applications.json`, `data/runtime-candidates.json`) uses synchronous file reads/writes, which is ideal for a single-instance simulated portal but is not safe for high-concurrency multi-worker writes. Migrating `store.js` to **PostgreSQL** or **SQLite** with unique composite index `(LOWER(email), job_id)` is the natural production upgrade.
2. **Authentication & Role-Based Access Control (RBAC)**:
   - Recruiter status-update endpoints (`PATCH /api/applications/:id/status`) and candidate listing endpoints do not currently require JWT/session authentication. Adding recruiter auth middleware would further protect applicant PII.
3. **Resume Binary Storage**:
   - In keeping with the simulated portal design, applications accept a validated `resumeUrl` (`http://` or `https://`) rather than uploading binary files. Production deployment can integrate S3/GCS pre-signed upload URLs with MIME-type and antivirus scanning.
4. **Live Browser Verification Note**:
   - Automated headless Chrome DevTools verification could not attach during this session because Chrome remote debugging (`DevToolsActivePort`) was not enabled on the host machine. End-to-end UI rendering should be confirmed manually by opening `http://localhost:4000` in any browser.

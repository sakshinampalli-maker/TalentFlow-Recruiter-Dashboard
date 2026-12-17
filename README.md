# TalentFlow – Recruitment Portal & Recruiter Dashboard

An integrated full-stack Recruitment Portal featuring a modern SaaS **Recruiter Dashboard**, **Candidate Management**, **Job Management (CRUD)**, an **8-stage Hiring Pipeline**, a **5-Step Candidate Application Wizard**, and a **REST Application API** built with **Node.js**, **Express.js**, **React 19**, **Vite 6**, and **JSON file persistence**.

---

## 1. Quick Start

```bash
# Install server and client dependencies (if not already installed)
npm run install:all

# Build the React frontend into client/dist
npm run build

# Start the Express server (serves both /api/* and the built frontend on http://localhost:4000)
npm start
```

For local development with hot reload:

```bash
# Terminal 1: Backend API server (http://localhost:4000)
npm run dev:server

# Terminal 2: Vite dev server (http://localhost:5173 with /api proxy)
npm run dev:client
```

---

## 2. Assumptions & Technical Decisions

1. **Workspace & Codebase Continuity**:
   - The existing TalentFlow portal codebase (`server/src/*`, `client/src/*`, `data/*`) was copied into `c:\sakshi\TalentFlow-Recruiter-Dashboard` and enhanced in place without overwriting or removing existing Candidate Workflow (`/api/candidates`) or Application API (`/api/applications`) functionality.
2. **File-Based JSON Persistence Extended for Jobs**:
   - `server/src/store.js` previously loaded jobs read-only from `data/jobs.json`. To support full Job CRUD (`Create`, `Edit`, `Delete`) while preserving `data/jobs.json` as the clean baseline seed, `store.js` now manages `data/runtime-jobs.json` (auto-initialized from `data/jobs.json`), alongside `data/runtime-candidates.json` and `data/runtime-applications.json`.
   - Each job record is normalized with `status` (`Open`, `Paused`, `Closed`), `createdAt`, `updatedAt`, `employmentType`, `experienceRange`, `salaryRange`, and `openings`.
3. **Status Enforcement & Data Integrity**:
   - Marking a job posting as `Paused` or `Closed` (or setting `openings: 0`) prevents new candidate applications to that job via `POST /api/applications` (`409 Conflict`) and excludes it from the Apply Wizard's selectable open roles.
   - Deleting a job preserves existing candidate and application records safely by falling back to stored job snapshots/IDs rather than breaking existing views.
4. **Dual-Mode Frontend Transport (`client/src/api.js`)**:
   - On startup, `client/src/api.js` probes `/api/health`. When the Express server is running, all dashboard metrics, job CRUD operations, candidate management, and application updates execute against the live REST API (`Live API` indicator). If hosted statically without a backend (`VITE_API_MODE=local`), it falls back to `localStorage` with mirrored validation rules.
5. **Client-Side Routing & Base Path Fix**:
   - `client/vite.config.js` was updated from a hardcoded `/TalentFlow-Portal/` base path to `process.env.VITE_BASE_PATH || '/'` so local production builds served by Express at `http://localhost:4000` resolve `/assets/*` without 404 errors, while GitHub Pages deployments can still inject `VITE_BASE_PATH=/TalentFlow-Portal/`.
   - `client/src/App.jsx` synchronizes sidebar navigation with browser paths (`/dashboard`, `/candidates`, `/jobs`, `/pipeline`, `/apply`, `/tracker`, `/datasets`) and falls back gracefully to the Dashboard Overview on unrecognized paths.

---

## 3. Features Implemented

### Recruiter Dashboard UI (`client/src/components/Sidebar.jsx`, `DashboardOverview.jsx`)
- **Responsive SaaS Sidebar Navigation**: Fixed dark sidebar on desktop (`>= 960px`) and slide-over drawer menu on tablet/mobile (`< 960px`), with live record count badges, a quick `+ Create Job Posting` button, and a live API/Local transport indicator.
- **Summary KPI Cards**:
  - **Total Candidates**
  - **Total Job Postings** (with Open / Paused / Closed breakdown)
  - **Total Applications** (with Pending review count)
  - **Shortlisted Candidates** (with Selected count)
  - **Rejected Applications**
- **Application Status Breakdown**: Visual percentage progress bars across `Pending`, `Shortlisted`, `Selected`, and `Rejected`.
- **Recent Applications**: Displays the latest candidate applications with name, email, applied role, application date, status badge, and `Inspect` action.
- **Recent Job Postings**: Displays recently updated requisitions with department, location, openings, applicant count, status badge, and quick `Edit` action.

### Candidate Management (`client/src/components/CandidateManagement.jsx`)
- Displays all candidate applications with candidate name, email, masked contact phone, applied job, department, location, application date, and status badge.
- **Search & Filtering**: Search by candidate name, email, job title, or ID; filter by status pills (`All`, `Pending`, `Shortlisted`, `Rejected`, `Selected`) and job posting; sort by newest, oldest, or name.
- **Candidate Details Drawer**: Fetches fresh application and linked candidate profile data (`GET /api/applications/:id` and `GET /api/candidates/:candidateId`) to display contact details, resume link, cover letter, matched skills, pipeline stage, and immutable status audit history.
- **Application Status Management**: Inline status selector and one-click `Shortlist` / `Reject` actions in the table plus a detailed status update form with reviewer attribution and review notes (`PATCH /api/applications/:id/status`), automatically syncing linked candidate pipeline records.

### Job Management (`client/src/components/JobManagement.jsx`, `JobFormModal.jsx`)
- Displays all posted jobs with title, ID, department, location, compensation range, employment type, openings, applicant counts, and status (`Open`, `Paused`, `Closed`).
- **Search & Filtering**: Search by title, department, location, or skills; filter by status (`Open`, `Paused`, `Closed`) and department.
- **Create, Edit & Delete**:
  - `+ Create Job` modal with client + server validation (`title`, `department`, `location`, `status`, `employmentType`, `openings`, `experienceRange`, `salaryRange`, `requiredSkills`, `summary`, `screeningQuestion`).
  - `Edit` modal and inline status selector (`PUT /api/jobs/:id`).
  - `Delete` confirmation modal warning when linked applications exist (`DELETE /api/jobs/:id`).

### Preserved Candidate Workflow & Portal Views
- **Hiring Pipeline (`RecruiterPipeline.jsx` & `CandidateDrawer.jsx`)**: 8-stage Kanban & Table view with enforced state transitions, interview scheduling, evaluation scorecards, offer management, and JSON export.
- **Apply (`ApplicationWizard.jsx`)**: 5-Step Guided Application Wizard and Quick Application Form.
- **Track Application (`CandidateTracker.jsx`)**: Candidate self-service lookup by ID or email.
- **Datasets & Lab (`DatasetLab.jsx`)**: Practice cohort reset and mock input loading.

---

## 4. APIs Integrated & Extended

Base URL: `http://localhost:4000/api`

| Method | Endpoint | Purpose | Status Codes |
|---|---|---|---|
| `GET` | `/api/health` | Health check with candidate, application, and job counts | `200` |
| `GET` | `/api/dashboard/summary` | Live summary counts, stage breakdown, recent applications & jobs | `200` |
| `GET` | `/api/jobs` | List jobs with optional `status`, `department`, `search` filters and applicant counts | `200`, `400` |
| `GET` | `/api/jobs/:id` | Retrieve single job requisition with applicant metrics | `200`, `404` |
| `POST` | `/api/jobs` | Create a new job posting with schema validation | `201`, `400` |
| `PUT` / `PATCH` | `/api/jobs/:id` | Update job details, openings, or status (`Open`, `Paused`, `Closed`) | `200`, `400`, `404` |
| `DELETE` | `/api/jobs/:id` | Delete a job posting | `200`, `404` |
| `GET` | `/api/applications` | List candidate applications with `status`, `jobId`, `candidateId`, `search` filters | `200`, `400` |
| `GET` | `/api/applications/:id` | Retrieve application details and status audit history | `200`, `404` |
| `POST` | `/api/applications` | Submit application (validates open job status & blocks duplicate email+job) | `201`, `400`, `404`, `409` |
| `PATCH` / `PUT` | `/api/applications/:id/status` | Update status (`Pending`, `Shortlisted`, `Rejected`, `Selected`) & sync candidate | `200`, `400`, `404` |
| `GET` / `POST` / `PUT` / `DELETE` | `/api/candidates*`, `/api/workflow`, `/api/datasets*` | Existing candidate workflow, transitions, interviews, evaluations, offers, and dataset controls | `200`, `201`, `400`, `404`, `409` |

---

## 5. Validation & Testing Evidence

### 5.1 Automated Backend Test Suite (`npm test`)
Executed `node --test server/tests/*.test.js`:
- **Result**: **17 passed, 0 failed, 0 skipped** across 5 suites:
  - `Application API (/api/applications) End-to-End Suite` (6/6 passed)
  - `Recruiter Dashboard API (/api/jobs CRUD & /api/dashboard/summary)` (2/2 passed) — verifies live dashboard metrics, job validation (`400`), job create (`201`), filtering, edit (`200`), closed-job application blocking (`409`), delete (`200`), and post-delete `404`.
  - `Workflow State Machine & Skill Matching` (2/2 passed)
  - `Supplied Mock Input & Practice Data Validation` (4/4 passed)
  - `Recruitment Portal REST API End-to-End Integration` (3/3 passed)

### 5.2 Automated Client API Test Suite
Executed `node --test client/tests/local-api.test.js`:
- **Result**: **4 passed, 0 failed, 0 skipped** — verifies bundled datasets, candidate lifecycle, Application API, and `getDashboardSummary`, `createJob`, `updateJob`, `deleteJob` in `client/src/api.js`.

### 5.3 Frontend Production Build
Executed `npm run build` (`vite build`):
- **Result**: Built cleanly (`dist/index.html`, `dist/assets/index-D1VGPGvw.css`, `dist/assets/index-Duu9cPuZ.js`, 1,608 modules transformed).

### 5.4 Live Express Server Verification (`http://127.0.0.1:4000`)
Started `node server/src/index.js` and verified live HTTP responses:
- All 8 SPA routes (`/`, `/dashboard`, `/candidates`, `/jobs`, `/pipeline`, `/apply`, `/tracker`, `/datasets`) returned `200 OK`.
- Built JS (`/assets/index-Duu9cPuZ.js`) and CSS (`/assets/index-D1VGPGvw.css`) bundles returned `200 OK` (no 404 errors).
- `GET /api/health` → `200 OK` (`candidateCount: 8, applicationCount: 8, jobCount: 5`).
- `GET /api/dashboard/summary` → `200 OK` (`totalCandidates: 8, totalJobs: 5, openJobs: 5, totalApplications: 8, pendingApplications: 2, shortlistedCandidates: 2, selectedApplications: 2, rejectedApplications: 2`).
- `POST /api/jobs` → `201 Created` (`JOB-QUA-106`), `PUT /api/jobs/JOB-QUA-106` → `200 OK` (`Lead QA Automation Engineer`, `Paused`), `PATCH /api/applications/APP-2026-1005/status` → `200 OK` (`Shortlisted`), `DELETE /api/jobs/JOB-QUA-106` → `200 OK`, and `POST /api/datasets/reset-practice` → `200 OK`.

---

## 6. Limitations

1. **Automated Browser DevTools Check**: Headless Chrome DevTools (`chrome_devtools` subagent) could not attach during verification because Google Chrome remote debugging (`DevToolsActivePort`) was not enabled on the host machine. End-to-end HTTP routes, static bundle serving, and API CRUD operations were verified against the live Express server; interactive visual rendering in Chrome can be confirmed directly at `http://localhost:4000`.
2. **JSON File Persistence**: Data is persisted synchronously to local JSON files (`data/runtime-jobs.json`, `data/runtime-applications.json`, `data/runtime-candidates.json`), suitable for single-instance local execution rather than concurrent multi-worker database deployments.
3. **Authentication**: Recruiter and candidate routes do not enforce user login/RBAC tokens in this simulated portal.

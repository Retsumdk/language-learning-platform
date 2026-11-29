# SaySo — language learning platform

A language learning platform: pick a language, work through structured lessons (vocabulary, grammar, reading, listening practice), take quizzes scored on the server, and track progress towards your goal.

## Quick start

```bash
npm install
npm run build
npm start
```

- App: `http://localhost:4000` (the API serves the built interface). Health: `/api/health`. For hot reload while developing, `npm run dev` (Vite on `:5173`, proxying `/api` to `:4000`).
- No configuration is needed to run it: with no `.env`, storage is an in-memory repository seeded with the launch curriculum (Spanish A1, plus starter courses for French, English and German) and two demo accounts.

## What works today (milestone M1 — foundation)

- Express app factory with security headers, JSON body limit, documented error envelope (`{ error: { code, message } }`), 404 handler, request validation helper, fixed-window rate limiter.
- A `Repository` interface with one in-memory implementation; the Prisma/PostgreSQL schema mirrors it table for table in `prisma/schema.prisma`.
- Server-side scoring (`gradeQuiz`) and progress maths (`completionPercent`) as pure functions, both covered by tests.
- Seed curriculum and demo accounts; `/api/health` reports storage kind and row counts.
- Vite + React + Tailwind shell that reads `/api/health` and has real loading, error and ready states.

## What works today (milestone M2 — accounts)

- `POST /api/auth/register` (201, signs the learner in, always role `student`), `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`.
- `GET|PUT /api/users/profile`, `PUT /api/users/password` (the current session survives; other devices are signed out).
- Server-side sessions with an opaque `httpOnly` cookie; `requireAuth` and `requireRole` middleware; every `/api/admin/*` route behind the admin role — a student gets `403`, a visitor `401`, and a test walks all 23 of them.
- Login is rate-limited to 10 attempts per 15 minutes per client, registration to 5 per hour.
- Wrong password, unknown email and a disabled account all answer the same `401` message, so the API cannot be used to discover accounts.
- Demo accounts after seeding: `student@example.com` and `admin@example.com`, both `Password123!`.

## What works today (milestone M3a — catalogue API)

- `GET /api/languages` — the four launch languages, active ones only.
- `GET|POST /api/users/languages` — the learner's language preferences and the onboarding step (`languageId`, `proficiencyLevel` A1–B2, `learningGoal`). The language may be given as a code (`es`) or an id (`lang_es`). Sending the same language again updates it: `201` the first time, `200` after that. Requires a session.
- `GET /api/courses?language=&level=` — published courses with language, level and lesson counts; filters accept a language id or code. Students only ever see published courses: an unpublished course is `404` for them and `200` for an admin.
- `GET /api/courses/:id` — one course with its modules and their lessons in order.

## What works today (milestone M3b — onboarding and course screens)

- The React app is now a real router: `/` landing, `/courses`, `/courses/:id`, `/onboarding`, `/login`, `/register`, `/status` and a not-found page. Every URL works cold — the API serves the built app, so one process answers the interface and the API on `npm start`.
- A three-step onboarding wizard posts the learner's language, level and goal, then lands on the courses that match. The choice is stored on the server and becomes the learner's primary language: opening `/courses` with no filters shows their own language and level, and `/onboarding` reopens on their saved answer.
- The course list filters by language and level, keeps both in the URL (`/courses?language=es&level=A1`), survives a reload, and has hand-written empty states for "nothing matches" and "nothing published".
- Course detail groups lessons under their modules in order and explains a course whose lessons are not published yet instead of showing an empty panel. A mistyped course or URL offers a way back.
- Loading and failure feedback on every request; a wrong password shows the server's own sentence beside the form; a rejected registration names the field that failed.
- End-to-end tests (Playwright, `npm run e2e`) drive the flows in a real browser from cold URLs.

## What works today (milestone M4 — lesson pages)

- `GET /api/lessons/:id` — everything a lesson screen needs: the lesson's objectives, reading text and completion criteria, its vocabulary (word, translation, definition, example, pronunciation link when one exists) and its grammar notes (title, explanation, rules, examples), plus its course and module. A student gets a `404` for an unpublished lesson, or for a lesson whose course is unpublished; an admin sees drafts.
- Lesson pages at `/lessons/:id`, reached by clicking a lesson on the course page and working cold as well: the reading, then the vocabulary list and the grammar notes, each with a hand-written empty state for a lesson that has no words or no grammar.
- Previous/next navigation derived from the course itself — modules in their own order, lessons within each module — so the chain matches the order the course page prints and crosses module boundaries correctly. The first and last lesson say so instead of offering a dead link.
- The quiz block states how many questions the lesson's quiz carries and the pass mark and links to it; a lesson with no quiz says so instead.
- The quiz answer key is never part of the lesson payload; the API test asserts it.

## What works today (milestone M5 — quizzes)

- `GET /api/quizzes/:id` — the quiz with its lesson and course, the pass mark, the point total and each question with its options. Options carry an id and their text only: `isCorrect`, `matchKey` and the expected answers never leave the server, and the API test scans the whole payload for them.
- `POST /api/quizzes/:id/submit` — marked on the server from the stored answer key. The client sends question ids plus the picked option or typed text; a `score`, `passed` or `points` field in the body is stripped before grading, so a forged one is ignored. Answers the quiz records with a `201`, the score, correct count, per-question feedback and the attempt number.
- `GET /api/quizzes/:id/results` — this learner's attempts for that quiz, newest first, with the best score; one account never sees another's history.
- All four question types work on the quiz screen at `/quizzes/:id`: choose one, true/false, fill in the blank (matched case-insensitively, ignoring extra spaces) and matching (picked from options or typed as the match key). Marking needs an account, so an anonymous learner is offered sign-in with their answers still on the page.
- Results show the score against the pass mark, which questions were right, the right answer for each miss, and the attempt history. "Try the quiz again" clears the form without losing the history.
- A quiz whose lesson or course is unpublished is a `404` for a student and readable by an admin, so the dashboard can preview a draft. A mistyped quiz URL explains itself and offers the course list.

## What works today (milestone M6 — progress, the dashboard and review)

- `POST /api/progress/complete` — marks one published lesson complete for the signed-in learner and answers `201` with the record and the course's new percentage. Sending it again answers `200` and changes nothing: the first completion time is kept, so a double click cannot count twice. An unpublished lesson, a lesson in an unpublished course or an unknown id is a `404`; no session is a `401`. A body can name a lesson, never a user.
- `POST /api/progress/start` — records "in progress" when a lesson page opens, which is what the dashboard's "pick up where you left off" reads. It never walks a finished lesson backwards.
- `GET /api/progress` — the dashboard in one call: this learner's status for every published lesson, each course's completed and total published lessons with its percentage, the same totals for the language they chose, the catalogue-wide totals, and the ten most recent quiz attempts (quiz, lesson, score, correct count, pass/fail, date). The denominator is always *published* lessons, so withdrawing a lesson moves every percentage.
- `/dashboard` — the overall percentage for the learner's language, a bar per course with "3 of 6 lessons completed", "pick up where you left off", the last attempts, and hand-written empty states for a learner with no courses, no lessons or no attempts.
- `GET /api/progress/review` and `/review` — a review deck of the vocabulary from the lessons the learner has finished, falling back to the lessons they have started. The card shows the word first, then the meaning, definition and example on request; `Next word` and `Skip this word` walk the deck, and a lesson withdrawn from the catalogue drops out of it.
- The lesson page gains "Mark lesson complete" (with its saving state, the server's sentence if it fails, and the date it was recorded), and the course page marks each lesson Completed or In progress and prints the course percentage in its header.
- Progress belongs to the account, not the browser: signing out and back in, or on a second device, shows the same numbers, and one learner never sees another's progress.

## Content tools for administrators

An admin account gets `/admin`, `/admin/courses/:id` and `/admin/lessons/:id`; the guard there only stops a
learner from filling in a form that could never save, because the server refuses every admin call from a
student (`403`) and from a visitor (`401`) before a handler runs.

- `/admin` — the counts that matter (published courses, lessons, questions, learners, admins), every course
  with its module and lesson totals and a Publish/Unpublish button, a form to create a course, and the
  people table: role (student/admin) and access (enable/disable), each saving on its own with the server's
  sentence beside the control if it refuses. An admin cannot demote or disable the last active admin,
  including themselves.
- `/admin/courses/:id` — publish the course, rename modules, add a module, add a lesson to a module, and
  publish or unpublish any lesson. A new lesson takes its course from the module it is filed under, never
  from the browser's claim.
- `/admin/lessons/:id` — the reading text and completion criteria, the vocabulary rows (add, remove), the
  grammar topic (add, remove), the quiz and its pass mark, and the questions: each question is written with
  its answer key, and the key is readable only here — `GET /api/quizzes/:id` still strips it.
- Every screen has a written empty state (a course with no modules, a lesson with no words, a quiz with no
  questions), a saving state on every button, and the API's field-level message under the input it belongs to.

The responsive and accessibility pass follows in M8 (see `DESIGN.md`).

## Layout

```
backend/src
  app.ts            Express factory (mounts routes, error handling)
  config.ts         environment-only configuration with runnable defaults
  middleware/       errors, validation, rate limiting
  repo/             Repository contract, memory adapter, adapter errors
  modules/          auth, users, catalog (languages, courses), lessons, quizzes, progress, admin
  seed/             launch curriculum + demo accounts
  utils/            scoring, progress, password hashing, display text
frontend/src        pages/, components/, lib/ — Vite + React + Tailwind app
prisma/schema.prisma  production data contract
backend/tests       unit + API tests (Vitest)
```

## Commands

| Command | What it does |
|---|---|
| `npm run typecheck` | TypeScript check, both workspaces |
| `npm run build` | Typecheck + build API bundle and frontend |
| `npm test` | Vitest suite (159 tests) |
| `npm run coverage` | Coverage report (95.3% statements) |
| `npm run e2e` | Browser tests (Playwright, 36 scenarios); `npm run e2e:install` fetches Chromium once |
| `npm run verify` | typecheck + tests + build + browser tests, in order |

## Environment

Copy `.env.example` to `.env` when you need to override a default. Nothing is required for local use.

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `4000` | API port |
| `STORAGE` | `memory` | `memory` or `postgres` |
| `DATABASE_URL` | — | required when `STORAGE=postgres` |
| `SESSION_SECRET` | development placeholder | must be set in production |
| `BODY_LIMIT` | `1mb` | JSON body limit |
| `DEMO_MODE` | `false` | enables demo affordances |

## Reporting a bug

Email the team with the job reference `JOB-MWUWR68J-9SKMB` and the page you were on. Nothing here is production data.

## License

[MIT](LICENSE) © Retsumdk

# Run the app

Three commands from a fresh clone:

```bash
npm install
npm run build
npm start          # app + API on http://localhost:4000
```

- Open `http://localhost:4000` and choose a language, or go straight to `http://localhost:4000/courses?language=es&level=A1`.
- Demo accounts: `student@example.com` (learner) and `admin@example.com` (admin), password `Password123!` for both.
- A lesson, with its reading, vocabulary and grammar: `http://localhost:4000/lessons/lesson_es_a1_01`, then "Next" walks the course in order.
- That lesson's quiz, marked on the server: `http://localhost:4000/quizzes/lesson_es_a1_01_quiz`. Sign in as `student@example.com` when you submit — the attempt is saved and appears in your history. "Start the quiz" on the lesson page goes to the same screen.
- Your dashboard, with the percentage for your language, every course and your quiz history: `http://localhost:4000/dashboard` (sign in first).
- Mark any lesson complete from its "Your progress" box, then watch that course's percentage change on the dashboard and the course page.
- A review deck of the words from the lessons you have finished: `http://localhost:4000/review`.
- `GET http://localhost:4000/api/health` answers `200` with the seeded counts (4 languages, 4 courses, 9 lessons, 30 words, 6 quizzes).
- For hot reload while developing, `npm run dev` (Vite on `:5173`, proxying `/api` to `:4000`). The browser tests are `npm run e2e`; the first run needs `npm run e2e:install`.
- Storage defaults to memory with seed data, so no database is needed to look at it. `STORAGE=postgres` plus `DATABASE_URL` (see `prisma/schema.prisma`) switches to PostgreSQL once the adapter lands.

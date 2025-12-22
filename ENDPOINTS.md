# API Endpoints (Dummy JSON Server) ✅

Base URL: http://localhost:3000

---

## Auth

- **POST /auth/login** 🔐
  - Body: { "email": "user@corp", "password": "optional" }
  - Success: 200 { "token": "fake-jwt-token-<id>", "user": { id, name, email, role } }
  - Failure: 401 { "error": "invalid credentials" }

  Example (curl):

  curl -X POST http://localhost:3000/auth/login -H "Content-Type: application/json" -d '{"email":"alice@corp","password":"password123"}'

- **POST /auth/signup** ✍️
  - Body: { "name": "Name", "email": "user@corp", "password": "pwd", "role": "Employee", "department": "HR|IT|Sales" }
  - Success: 201 { "token": "fake-jwt-token-<id>", "user": { id, name, email, role } }
  - Failure: 409 { "error": "email already in use" }

  Example (curl):

  curl -X POST http://localhost:3000/auth/signup -H "Content-Type: application/json" -d '{"name":"New User","email":"new@corp","password":"pwd123"}'

- **GET /auth/me** 🔒
  - Header: Authorization: Bearer <token>
  - Success: 200 { user }
  - Failure: 401 { error: 'not authenticated' }
  Example (curl):
  curl -H "Authorization: Bearer fake-jwt-token-1" http://localhost:3000/auth/me

---

## Users

- **GET /users** → list users
- **GET /users/:id** → single user
- **GET /users/:id/notifications** → list notifications for user (rewritten route)

---

## Ideas

- **GET /ideas** (supports pagination, sorting)
- **GET /ideas/:id**
- **POST /ideas** → create idea (no auth enforcement in dummy)

Protected write actions:
- `POST /ideas`, `POST /comments`, `POST /votes`, `POST /reviews` require an Authorization header in the form `Bearer fake-jwt-token-<userId>` and will set the user fields automatically from the token. Example header: `Authorization: Bearer fake-jwt-token-1`.
- **POST /ideas/:id/approve** → set status to Approved
- **POST /ideas/:id/reject** → set status to Rejected
- **GET /ideas/:id/voteSummary** → { ideaId, upvotes, downvotes }
- **GET /ideas/:id/comments** → list comments for idea

### Idea Entity (schema) 💡

Fields:
- `id` (string) — idea id
- `title` (string) — required
- `description` (string) — required
- `categoryId` (string) — required, must reference an existing category id
- `submittedByUserId` (string) — required, must reference an existing user id
- `submittedDate` (ISO string) — optional; server sets if omitted
- `status` (string) — one of `Draft`, `UnderReview`, `Approved` (defaults to `Draft`)
Example (create idea):

curl -X POST http://localhost:3000/ideas -H "Content-Type: application/json" -H "Authorization: Bearer fake-jwt-token-1" -d '{"title":"New Idea","description":"Short desc","categoryId":"1"}'

---

## Comments, Votes, Reviews, Categories, Reports

- **GET/POST /comments**
- **GET/POST /votes**
- **GET/POST /reviews**
- **GET /categories**
- **GET /categories/:id/ideas** → list ideas for category
- **POST /reports/generate** → generates a mock report and stores it

---

Notes:
- This is a dummy server for local testing. The `token` is a fake token for demo only.
- `password` fields are stored in plain text in `db.json` intentionally for the demo; do NOT use this in production.

***

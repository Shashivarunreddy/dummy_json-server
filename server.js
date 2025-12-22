
const jsonServer = require('json-server');
const server = jsonServer.create();
const router = jsonServer.router('db.json');
const middlewares = jsonServer.defaults();


server.use(middlewares);
server.use(jsonServer.bodyParser);

// --- Simple auth middleware: parse fake token `Bearer fake-jwt-token-<id>`
server.use((req, res, next) => {
  const auth = req.headers['authorization'] || req.headers['Authorization'];
  if (!auth) return next();
  const parts = String(auth).split(' ');
  if (parts.length !== 2) return next();
  const [scheme, token] = parts;
  if (!/^Bearer$/i.test(scheme)) return next();
  const m = token && token.match(/^fake-jwt-token-(\d+)$/);
  if (!m) return next();
  const userId = m[1];
  const db = router.db;
  const user = db.get('users').find({ id: String(userId) }).value();
  if (user) {
    // attach a safe user object to request
    req.user = { id: user.id, name: user.name, email: user.email, role: user.role, department: user.department };
  }
  return next();
});



// --- Idea Status Actions: POST /ideas/:id/approve or /reject
server.post('/ideas/:id/approve', (req, res) => {
  const id = String(req.params.id);
  const db = router.db;
  const idea = db.get('ideas').find({ id }).value();
  if (!idea) return res.status(404).json({ error: 'idea not found' });

  db.get('ideas').find({ id }).assign({ status: 'Approved' }).write();
  return res.json({ id, status: 'Approved' });
});

server.post('/ideas/:id/reject', (req, res) => {
  const id = String(req.params.id);
  const db = router.db;
  const idea = db.get('ideas').find({ id }).value();
  if (!idea) return res.status(404).json({ error: 'idea not found' });

  db.get('ideas').find({ id }).assign({ status: 'Rejected' }).write();
  return res.json({ id, status: 'Rejected' });
});

// --- Vote Summary: GET /ideas/:id/voteSummary -> { upvotes, downvotes }
server.get('/ideas/:id/voteSummary', (req, res) => {
  const id = String(req.params.id);
  const db = router.db;
  const votes = db.get('votes').filter({ ideaId: id }).value();
  const upvotes = votes.filter(v => v.voteType === 'Upvote').length;
  const downvotes = votes.filter(v => v.voteType === 'Downvote').length;
  return res.json({ ideaId: id, upvotes, downvotes });
});

// --- Ideas: validate POST/PUT
const VALID_IDEAL_STATUSES = ['Draft', 'UnderReview', 'Approved'];

server.post('/ideas', (req, res) => {
  const db = router.db;
  const body = req.body || {};
  const { title, description, categoryId, status } = body;

  // require authenticated user
  if (!req.user) return res.status(401).json({ error: 'authentication required' });

  if (!title || !description) return res.status(400).json({ error: 'title and description are required' });
  if (!categoryId) return res.status(400).json({ error: 'categoryId is required' });

  const category = db.get('categories').find({ id: String(categoryId) }).value();
  if (!category) return res.status(400).json({ error: 'invalid categoryId' });

  // use authenticated user as submitter
  const user = db.get('users').find({ id: String(req.user.id) }).value();
  if (!user) return res.status(400).json({ error: 'invalid submittedByUserId' });

  const finalStatus = status && VALID_IDEAL_STATUSES.includes(status) ? status : 'Draft';
  if (status && !VALID_IDEAL_STATUSES.includes(status)) return res.status(400).json({ error: `status must be one of ${VALID_IDEAL_STATUSES.join(', ')}` });

  const newIdea = {
    id: String(Date.now()),
    title,
    description,
    categoryId: String(categoryId),
    submittedByUserId: String(req.user.id),
    submittedDate: body.submittedDate || new Date().toISOString(),
    status: finalStatus
  };

  db.get('ideas').push(newIdea).write();
  return res.status(201).json(newIdea);
});

server.put('/ideas/:id', (req, res, next) => {
  const id = String(req.params.id);
  const db = router.db;
  const idea = db.get('ideas').find({ id }).value();
  if (!idea) return res.status(404).json({ error: 'idea not found' });

  if (req.body.status && !VALID_IDEAL_STATUSES.includes(req.body.status)) {
    return res.status(400).json({ error: `status must be one of ${VALID_IDEAL_STATUSES.join(', ')}` });
  }

  // let json-server handle the write after validation
  next();
});

// --- Auth: current user
server.get('/auth/me', (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'not authenticated' });
  return res.json({ user: req.user });
});

// --- Comments: require auth, set userId
server.post('/comments', (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'authentication required' });
  const db = router.db;
  const body = req.body || {};
  const { ideaId, text } = body;
  if (!ideaId || !text) return res.status(400).json({ error: 'ideaId and text are required' });
  const idea = db.get('ideas').find({ id: String(ideaId) }).value();
  if (!idea) return res.status(400).json({ error: 'invalid ideaId' });

  const newComment = { id: String(Date.now()), ideaId: String(ideaId), userId: req.user.id, text, createdDate: new Date().toISOString() };
  db.get('comments').push(newComment).write();
  return res.status(201).json(newComment);
});

// --- Votes: require auth, set userId
server.post('/votes', (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'authentication required' });
  const db = router.db;
  const body = req.body || {};
  const { ideaId, voteType } = body;
  if (!ideaId || !voteType) return res.status(400).json({ error: 'ideaId and voteType are required' });
  if (!['Upvote', 'Downvote'].includes(voteType)) return res.status(400).json({ error: 'voteType must be Upvote or Downvote' });
  const idea = db.get('ideas').find({ id: String(ideaId) }).value();
  if (!idea) return res.status(400).json({ error: 'invalid ideaId' });

  const newVote = { id: String(Date.now()), ideaId: String(ideaId), userId: req.user.id, voteType };
  db.get('votes').push(newVote).write();
  return res.status(201).json(newVote);
});

// --- Reviews: require auth and Manager/Admin role
server.post('/reviews', (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'authentication required' });
  if (!['Manager', 'Admin'].includes(req.user.role)) return res.status(403).json({ error: 'insufficient permissions' });
  const db = router.db;
  const body = req.body || {};
  const { ideaId, feedback, decision } = body;
  if (!ideaId || !decision) return res.status(400).json({ error: 'ideaId and decision are required' });
  const idea = db.get('ideas').find({ id: String(ideaId) }).value();
  if (!idea) return res.status(400).json({ error: 'invalid ideaId' });

  const newReview = { id: String(Date.now()), ideaId: String(ideaId), reviewerId: req.user.id, feedback: feedback || '', decision, reviewDate: new Date().toISOString() };
  db.get('reviews').push(newReview).write();
  return res.status(201).json(newReview);
});

// --- Reports generation (mock): POST /reports/generate
server.post('/reports/generate', (req, res) => {
  const { scope = 'Department' } = req.body || {};
  const db = router.db;
  const ideasCount = db.get('ideas').size().value();
  const approvals = db.get('ideas').filter({ status: 'Approved' }).size().value();
  const usersCount = db.get('users').size().value();

  const newReport = {
    id: Date.now(),
    scope,
    metrics: {
      ideasSubmitted: ideasCount,
      approvalRate: ideasCount ? approvals / ideasCount : 0,
      participationCount: usersCount
    },
    generatedDate: new Date().toISOString()
  };

  db.get('reports').push(newReport).write();
  res.status(201).json(newReport);
});

// --- Auth: login and signup (dummy)
// POST /auth/login  { email, password? } -> { token, user }
server.post('/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email) return res.status(400).json({ error: 'email is required' });

  const db = router.db;
  const user = db.get('users').find({ email }).value();
  if (!user) return res.status(401).json({ error: 'invalid credentials' });

  // If a password is provided, validate it; otherwise allow login by email for demo
  if (password && user.password !== password) {
    return res.status(401).json({ error: 'invalid credentials' });
  }

  const token = `fake-jwt-token-${user.id}`;
  const safeUser = (({ id, name, email, role, department }) => ({ id, name, email, role, department }))(user);
  return res.json({ token, user: safeUser });
});

// POST /auth/signup { name, email, password, role?, department? } -> 201 { token, user }
server.post('/auth/signup', (req, res) => {
  const { name, email, password = 'password123', role = 'Employee', department = 'IT' } = req.body || {};
  if (!email || !name) return res.status(400).json({ error: 'name and email are required' });

  const db = router.db;
  const exists = db.get('users').find({ email }).value();
  if (exists) return res.status(409).json({ error: 'email already in use' });

  // Create user id as next integer string
  const users = db.get('users').value();
  const nextId = users.reduce((max, u) => Math.max(max, Number(u.id)), 0) + 1;
  const newUser = { id: String(nextId), name, email, role, password, department };

  db.get('users').push(newUser).write();

  const token = `fake-jwt-token-${newUser.id}`;
  const safeUser = (({ id, name, email, role, department }) => ({ id, name, email, role, department }))(newUser);
  return res.status(201).json({ token, user: safeUser });
});

// Use custom routes.json for aliasing
const rewriter = jsonServer.rewriter(require('./routes.json'));
server.use(rewriter);

// Mount router
server.use(router);

server.listen(3000, () => console.log("Mock backend running on port 3000"));

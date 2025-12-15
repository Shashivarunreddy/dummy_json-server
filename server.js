
const jsonServer = require('json-server');
const server = jsonServer.create();
const router = jsonServer.router('db.json');
const middlewares = jsonServer.defaults();
const port = process.env.PORT || 4000;

server.use(middlewares);
server.use(jsonServer.bodyParser);

// --- Mock Auth: POST /auth/login { email } -> user or 401
server.post('/auth/login', (req, res) => {
  const { email } = req.body || {};
  if (!email) return res.status(400).json({ error: 'email required' });

  const db = router.db;
  const user = db.get('users').find({ email }).value();
  if (!user) return res.status(401).json({ error: 'invalid credentials' });

  // Return a pseudo token and role for RBAC on frontend
  return res.json({
    token: `fake-token-${user.id}`,
    user
  });
});

// --- Idea Status Actions: POST /ideas/:id/approve or /reject
server.post('/ideas/:id/approve', (req, res) => {
  const id = Number(req.params.id);
  const db = router.db;
  const idea = db.get('ideas').find({ id }).value();
  if (!idea) return res.status(404).json({ error: 'idea not found' });

  db.get('ideas').find({ id }).assign({ status: 'Approved' }).write();
  return res.json({ id, status: 'Approved' });
});

server.post('/ideas/:id/reject', (req, res) => {
  const id = Number(req.params.id);
  const db = router.db;
  const idea = db.get('ideas').find({ id }).value();
  if (!idea) return res.status(404).json({ error: 'idea not found' });

  db.get('ideas').find({ id }).assign({ status: 'Rejected' }).write();
  return res.json({ id, status: 'Rejected' });
});

// --- Vote Summary: GET /ideas/:id/voteSummary -> { upvotes, downvotes }
server.get('/ideas/:id/voteSummary', (req, res) => {
  const id = Number(req.params.id);
  const db = router.db;
  const votes = db.get('votes').filter({ ideaId: id }).value();
  const upvotes = votes.filter(v => v.voteType === 'Upvote').length;
  const downvotes = votes.filter(v => v.voteType === 'Downvote').length;
  return res.json({ ideaId: id, upvotes, downvotes });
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

// Use custom routes.json for aliasing
const rewriter = jsonServer.rewriter(require('./routes.json'));
server.use(rewriter);

// Mount router
server.use(router);

server.listen(port, () => {
  console.log(`IdeaBoard JSON API running at http://localhost:${port}`);
});

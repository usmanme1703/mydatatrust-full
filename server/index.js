require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const jwt = require('jsonwebtoken');
const path = require('path');
const fs = require('fs');

// Use better-sqlite3 for simplicity
const Database = require('better-sqlite3');
const DB_PATH = path.join(__dirname, 'data.db');

const app = express();
app.use(cors());
app.use(bodyParser.json());

const PORT = process.env.PORT || 4000;
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret';

// Initialize DB
const db = new Database(DB_PATH);
function initDb() {
  db.prepare(`CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY, name TEXT, email TEXT
  )`).run();
  db.prepare(`CREATE TABLE IF NOT EXISTS orgs (
    id TEXT PRIMARY KEY, name TEXT
  )`).run();
  db.prepare(`CREATE TABLE IF NOT EXISTS consents (
    id TEXT PRIMARY KEY, userId TEXT, org TEXT, purpose TEXT, fields TEXT, token TEXT, expires TEXT, revoked INTEGER DEFAULT 0, issuedAt TEXT, revokedAt TEXT
  )`).run();
  db.prepare(`CREATE TABLE IF NOT EXISTS audits (
    id TEXT PRIMARY KEY, ts TEXT, actor TEXT, action TEXT, org TEXT, details TEXT
  )`).run();

  // seed demo user + org if not exists
  const u = db.prepare('SELECT * FROM users WHERE id=?').get('user-1');
  if (!u) {
    db.prepare('INSERT INTO users (id,name,email) VALUES (?,?,?)').run('user-1','Amina','amina@example.com');
  }
  const o = db.prepare('SELECT * FROM orgs WHERE id=?').get('org-loanco');
  if (!o) {
    db.prepare('INSERT INTO orgs (id,name) VALUES (?,?)').run('org-loanco','LoanCo');
  }
}
initDb();

function logAudit(actor, action, org, details) {
  const id = 'a-' + Date.now() + '-' + Math.floor(Math.random()*1000);
  const ts = new Date().toISOString();
  db.prepare('INSERT INTO audits (id,ts,actor,action,org,details) VALUES (?,?,?,?,?,?)').run(id,ts,actor,action,org,JSON.stringify(details||{}));
}

// Issue consent
app.post('/api/consent', (req, res) => {
  const { userId, org, purpose, fields, expiresDays } = req.body;
  if (!userId || !org || !purpose || !fields) return res.status(400).json({ error: 'missing fields' });
  const issuedAt = new Date().toISOString();
  const expires = new Date(Date.now() + (Number(expiresDays||90))*24*60*60*1000).toISOString();
  const payload = { userId, org, purpose, fields, issuedAt, expires };
  const token = jwt.sign(payload, JWT_SECRET);
  const id = 'c-' + Date.now() + '-' + Math.floor(Math.random()*1000);
  db.prepare('INSERT INTO consents (id,userId,org,purpose,fields,token,expires,issuedAt) VALUES (?,?,?,?,?,?,?,?)')
    .run(id,userId,org,purpose,JSON.stringify(fields),token,expires,issuedAt);
  logAudit(userId,'grant_consent',org,{purpose,fields});
  res.json({ id, token, expires });
});

// Revoke consent
app.post('/api/revoke', (req, res) => {
  const { consentId, actor } = req.body;
  if (!consentId) return res.status(400).json({ error: 'missing consentId' });
  const now = new Date().toISOString();
  const c = db.prepare('SELECT * FROM consents WHERE id=?').get(consentId);
  if (!c) return res.status(404).json({ error: 'consent not found' });
  db.prepare('UPDATE consents SET revoked=1, revokedAt=? WHERE id=?').run(now,consentId);
  logAudit(actor||c.userId,'revoke_consent',c.org,{consentId});
  res.json({ success: true });
});

// Verify token (used by orgs)
app.get('/api/verify', (req, res) => {
  const token = req.query.token;
  if (!token) return res.status(400).json({ error: 'missing token' });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    // check DB for revocation/expiry
    const c = db.prepare('SELECT * FROM consents WHERE token=?').get(token);
    if (!c) {
      logAudit('system','verify_failed',payload.org,{reason:'no_record'});
      return res.json({ valid:false, reason:'no_record' });
    }
    if (c.revoked) { logAudit('system','verify_failed',c.org,{reason:'revoked'}); return res.json({ valid:false, reason:'revoked' }); }
    if (new Date(c.expires) < new Date()) { logAudit('system','verify_failed',c.org,{reason:'expired'}); return res.json({ valid:false, reason:'expired' }); }
    logAudit('system','verify_success',c.org,{consentId:c.id});
    res.json({ valid:true, payload });
  } catch (e) {
    return res.json({ valid:false, reason:'invalid_token' });
  }
});

// Org attempts access (simulate)
app.post('/api/access', (req, res) => {
  const { token } = req.body;
  if (!token) return res.status(400).json({ error: 'missing token' });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const c = db.prepare('SELECT * FROM consents WHERE token=?').get(token);
    const valid = c && !c.revoked && new Date(c.expires) > new Date();
    logAudit(payload.org || 'org', 'access_attempt', payload.org, { valid });
    // Simple compliance rule: flag if access after revocation or access without consent
    const alerts = [];
    if (!c) alerts.push('no_record_for_token');
    if (c && c.revoked) alerts.push('access_after_revocation');
    res.json({ allowed: valid, alerts });
  } catch (e) {
    res.json({ allowed: false, alerts: ['invalid_token'] });
  }
});

// List consents for a user
app.get('/api/consents/:userId', (req, res) => {
  const userId = req.params.userId;
  const rows = db.prepare('SELECT * FROM consents WHERE userId=?').all(userId);
  const parsed = rows.map(r => ({ ...r, fields: JSON.parse(r.fields) }));
  res.json(parsed);
});

// List audit logs
app.get('/api/audit', (req, res) => {
  const rows = db.prepare('SELECT * FROM audits ORDER BY ts DESC LIMIT 200').all();
  const parsed = rows.map(r => ({ ...r, details: JSON.parse(r.details) }));
  res.json(parsed);
});

// Serve client static if built
const clientBuild = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(clientBuild)) {
  app.use(express.static(clientBuild));
  app.get('*', (req, res) => res.sendFile(path.join(clientBuild, 'index.html')));
}

app.listen(PORT, () => console.log('Server listening on', PORT));

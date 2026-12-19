require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { errorHandler } = require('./utils/http');

const app = express();
app.use(cors({ origin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '1mb' }));

// Health check (also verifies DB connectivity)
const { query } = require('./db');
app.get('/api/health', async (_req, res) => {
  const [{ ok }] = await query('SELECT 1 AS ok');
  res.json({ status: 'up', database: ok === 1 ? 'connected' : 'error' });
});

app.use('/api/auth', require('./routes/auth'));
app.use('/api/lookups', require('./routes/lookups'));
app.use('/api/jobs', require('./routes/jobs'));
app.use('/api/applications', require('./routes/applications'));
app.use('/api/employer', require('./routes/employer'));
app.use('/api/profile', require('./routes/profile'));
app.use('/api/saved', require('./routes/saved'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/analytics', require('./routes/analytics'));
app.use('/api/ai', require('./routes/ai'));
app.use('/api/support', require('./routes/support'));
app.use('/api/billing', require('./routes/billing'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/company', require('./routes/company'));
app.use('/api/recruiter', require('./routes/recruiter'));
app.use('/api/matching', require('./routes/matching'));
app.use('/api', require('./routes/hiring'));

app.use((_req, res) => res.status(404).json({ error: 'Route not found' }));
app.use(errorHandler);

module.exports = app;

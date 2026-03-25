/**
 * BuildMyStore Cost Tracker — Backend Server
 * Node.js + Express + MongoDB (Mongoose)
 *
 * Endpoints:
 *   Projects  → GET/POST /api/projects
 *              PUT/DELETE /api/projects/:id
 *   Purchases → GET/POST /api/purchases
 *              PUT/DELETE /api/purchases/:id
 *   Seed data → POST /api/sample-data
 *
 * Also serves the static frontend from the parent directory.
 */

'use strict';

require('dotenv').config();
const express  = require('express');
const cors     = require('cors');
const mongoose = require('mongoose');
const path     = require('path');

const Project  = require('./models/Project');
const Purchase = require('./models/Purchase');

/* ── App Setup ── */
const app  = express();
const PORT = process.env.PORT || 3001;

/* ── Middleware ── */
// Enable CORS and allow access from frontend domain
const corsOptions = {
  origin: process.env.FRONTEND_URL || '*', // Set this in Render's Environment Variables (e.g. https://my-frontend.onrender.com)
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
};
app.use(cors(corsOptions));
app.use(express.json());                 // parse JSON request bodies

/* ── Serve static frontend files from parent directory ── */
const FRONTEND_DIR = path.join(__dirname, '..');
app.use(express.static(FRONTEND_DIR));

/* ══════════════════════════════════════════════════════════
   PROJECTS API
══════════════════════════════════════════════════════════ */

/* GET /api/projects — return all projects, newest first */
app.get('/api/projects', async (req, res) => {
  try {
    const projects = await Project.find().sort({ createdAt: -1 });
    res.json(projects);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* POST /api/projects — create a new project */
app.post('/api/projects', async (req, res) => {
  try {
    const { name, location, budget, startDate, endDate, status } = req.body;

    if (!name || !location || budget === undefined) {
      return res.status(400).json({ error: 'name, location and budget are required.' });
    }

    const project = await Project.create({ name, location, budget, startDate, endDate, status });
    res.status(201).json(project);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* PUT /api/projects/:id — update an existing project */
app.put('/api/projects/:id', async (req, res) => {
  try {
    const { name, location, budget, startDate, endDate, status } = req.body;
    const project = await Project.findByIdAndUpdate(
      req.params.id,
      { name, location, budget, startDate, endDate, status },
      { new: true, runValidators: true }
    );
    if (!project) return res.status(404).json({ error: 'Project not found.' });
    res.json(project);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* DELETE /api/projects/:id — delete the project AND all its purchases */
app.delete('/api/projects/:id', async (req, res) => {
  try {
    const project = await Project.findByIdAndDelete(req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found.' });

    /* Cascade-delete all linked purchases */
    const { deletedCount } = await Purchase.deleteMany({ projectId: req.params.id });

    res.json({ success: true, purchasesDeleted: deletedCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   PURCHASES / ENTRIES API
══════════════════════════════════════════════════════════ */

/* GET /api/purchases?projectId=xxx — all purchases (optionally filtered) */
app.get('/api/purchases', async (req, res) => {
  try {
    const filter = {};
    if (req.query.projectId) filter.projectId = req.query.projectId;

    const purchases = await Purchase.find(filter).sort({ date: -1, createdAt: -1 });
    res.json(purchases);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* POST /api/purchases — add a new purchase entry */
app.post('/api/purchases', async (req, res) => {
  try {
    const { projectId, section, category, item, amount, date, notes } = req.body;

    if (!projectId || !section || !category || !item || amount === undefined || !date) {
      return res.status(400).json({ error: 'projectId, section, category, item, amount and date are required.' });
    }

    /* Verify the referenced project exists */
    const projectExists = await Project.exists({ _id: projectId });
    if (!projectExists) return res.status(404).json({ error: 'Referenced project not found.' });

    const purchase = await Purchase.create({ projectId, section, category, item, amount, date, notes });
    res.status(201).json(purchase);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* PUT /api/purchases/:id — update a purchase */
app.put('/api/purchases/:id', async (req, res) => {
  try {
    const { section, category, item, amount, date, notes } = req.body;
    const purchase = await Purchase.findByIdAndUpdate(
      req.params.id,
      { section, category, item, amount, date, notes },
      { new: true, runValidators: true }
    );
    if (!purchase) return res.status(404).json({ error: 'Purchase not found.' });
    res.json(purchase);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* DELETE /api/purchases/:id — remove a single purchase */
app.delete('/api/purchases/:id', async (req, res) => {
  try {
    const purchase = await Purchase.findByIdAndDelete(req.params.id);
    if (!purchase) return res.status(404).json({ error: 'Purchase not found.' });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   SAMPLE DATA SEED
══════════════════════════════════════════════════════════ */

/* POST /api/sample-data — wipe then seed demo data */
app.post('/api/sample-data', async (req, res) => {
  try {
    /* Clear existing data */
    await Project.deleteMany({});
    await Purchase.deleteMany({});

    /* Create projects */
    const [p1, p2] = await Project.insertMany([
      { name: 'Main Street Store',   location: 'Chennai, Tamil Nadu',   budget: 3500000, startDate: '2025-01-10', endDate: '2025-06-30', status: 'In Progress' },
      { name: 'Koramangala Outlet',  location: 'Bangalore, Karnataka',  budget: 1800000, startDate: '2025-03-01', endDate: '2025-08-31', status: 'Planning' },
    ]);

    /* Helper to compress purchase creation */
    const mk = (projectId, section, category, item, amount, date, notes = '') =>
      ({ projectId, section, category, item, amount, date, notes });

    await Purchase.insertMany([
      mk(p1._id, 'Materials',     'Carpentry',          'Plywood 19mm',              85000, '2025-01-15', 'Main flooring'),
      mk(p1._id, 'Materials',     'Electrical',         'Wiring (Cable Roll)',        65000, '2025-01-20'),
      mk(p1._id, 'Labour',        'Mason',              'RCC Casting Labour',        125000, '2025-02-05'),
      mk(p1._id, 'Materials',     'Flooring',           'Vitrified Tiles',            95000, '2025-02-12', 'Italian tiles'),
      mk(p1._id, 'Labour',        'Painter',            'Painter (lump sum)',          45000, '2025-03-01'),
      mk(p1._id, 'One-time Cost', 'Permits',            'Trade License Fee',           18000, '2025-03-10'),
      mk(p1._id, 'Materials',     'HVAC',               'Split AC (2 Ton)',           210000, '2025-04-01', '3 units'),
      mk(p1._id, 'Materials',     'Security',           'CCTV Cameras',               55000, '2025-04-10', '8 cameras'),
      mk(p1._id, 'Materials',     'IT Infra',           'POS Terminal',               75000, '2025-03-15'),
      mk(p1._id, 'Materials',     'Signage',            'LED Signboard',              72000, '2025-05-01', 'Shop front'),
      mk(p2._id, 'Materials',     'Civil Work',         'Cement Bags',                42000, '2025-03-05'),
      mk(p2._id, 'Labour',        'Mason',              'Mason (lump sum)',            80000, '2025-03-10'),
      mk(p2._id, 'Materials',     'Electrical',         'LED Fixtures',               38000, '2025-03-20'),
      mk(p2._id, 'One-time Cost', 'Miscellaneous',      'Architect / Design Fee',     65000, '2025-04-05'),
    ]);

    res.json({ success: true, message: '2 projects + 14 purchases seeded.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* ── Catch-all: serve index.html for any non-API route (SPA) ── */
app.get('*', (req, res) => {
  res.sendFile(path.join(FRONTEND_DIR, 'index.html'));
});

/* ══════════════════════════════════════════════════════════
   MONGODB CONNECTION + SERVER START
══════════════════════════════════════════════════════════ */
async function startServer() {
  try {
    const uri = process.env.MONGODB_URI || "mongodb+srv://pandiyanpmc001_db_user:4cNea4k8LLVOmfDX@cluster0.a15dqyn.mongodb.net/BuildMyStore?retryWrites=true&w=majority&appName=Cluster0";

    console.log('⏳  Connecting to MongoDB Atlas…');
    await mongoose.connect(uri);
    console.log('✅  MongoDB connected successfully');

    app.listen(PORT, () => {
      console.log(`\n🚀  BuildMyStore backend running at http://localhost:${PORT}`);
      console.log(`    Frontend: http://localhost:${PORT}`);
      console.log(`    API:      http://localhost:${PORT}/api\n`);
    });
  } catch (err) {
    console.error('❌  Failed to start server:', err.message);
    process.exit(1);
  }
}

startServer();

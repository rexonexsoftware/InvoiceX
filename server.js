import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import { initDB, getPool } from './db.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'invoicex_jwt_secret_key_123!';

app.use(cors());
app.use(express.json());

// Request logging middleware
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// Middleware to authenticate JWT tokens
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'No authorization token provided' });
  }

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(403).json({ error: 'Session expired or invalid token' });
    }
    req.user = decoded; // { id, name, email }
    next();
  });
}

// Health Check API
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'InvoiceX backend is running and healthy.' });
});

// User Registration API
app.post('/api/register', async (req, res) => {
  const { name, email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const pool = getPool();

  try {
    // Check if user already exists
    const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
    if (existing.length > 0) {
      return res.status(400).json({ error: 'User with this email already exists.' });
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Insert user
    const [result] = await pool.query(
      'INSERT INTO users (name, email, password) VALUES (?, ?, ?)',
      [name || email.split('@')[0], email, hashedPassword]
    );

    const userId = result.insertId;

    // Create a default company profile slot
    await pool.query(
      'INSERT INTO company_profiles (user_id, name, email) VALUES (?, ?, ?)',
      [userId, name || email.split('@')[0], email]
    );

    // Sign token
    const token = jwt.sign({ id: userId, name: name || email.split('@')[0], email }, JWT_SECRET, { expiresIn: '7d' });

    res.status(201).json({
      token,
      user: { id: userId, name: name || email.split('@')[0], email }
    });
  } catch (err) {
    console.error('Error during registration:', err);
    res.status(500).json({ error: 'Internal server error during registration.' });
  }
});

// User Login API
app.post('/api/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const pool = getPool();

  try {
    // Find user
    const [users] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
    if (users.length === 0) {
      return res.status(400).json({ error: 'Invalid email or password.' });
    }

    const user = users[0];

    // Check password
    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(400).json({ error: 'Invalid email or password.' });
    }

    // Sign token
    const token = jwt.sign({ id: user.id, name: user.name, email: user.email }, JWT_SECRET, { expiresIn: '7d' });

    res.json({
      token,
      user: { id: user.id, name: user.name, email: user.email }
    });
  } catch (err) {
    console.error('Error during login:', err);
    res.status(500).json({ error: 'Internal server error during login.' });
  }
});

// Google Login/Signup Unified API
app.post('/api/login-google', async (req, res) => {
  const { credential } = req.body;
  
  if (!credential) {
    return res.status(400).json({ error: 'Google credential token is required.' });
  }

  const pool = getPool();

  try {
    // Decode the Google ID Token (JWT) to extract email and name
    const decoded = jwt.decode(credential);
    if (!decoded || !decoded.email) {
      return res.status(400).json({ error: 'Invalid Google credential token.' });
    }

    const email = decoded.email;
    const name = decoded.name || email.split('@')[0];

    // Check if user already exists
    let [users] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
    let user;

    if (users.length === 0) {
      // Auto-register google user
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash('googlepassword', salt);

      const [result] = await pool.query(
        'INSERT INTO users (name, email, password) VALUES (?, ?, ?)',
        [name, email, hashedPassword]
      );

      const userId = result.insertId;

      // Auto-create company profile
      await pool.query(
        'INSERT INTO company_profiles (user_id, name, email) VALUES (?, ?, ?)',
        [userId, name, email]
      );

      user = { id: userId, name, email };
      console.log(`Google user "${email}" auto-registered successfully.`);
    } else {
      user = { id: users[0].id, name: users[0].name, email: users[0].email };
    }

    // Sign local JWT token
    const token = jwt.sign({ id: user.id, name: user.name, email: user.email }, JWT_SECRET, { expiresIn: '7d' });

    res.json({ token, user });
  } catch (err) {
    console.error('Google login error:', err);
    res.status(500).json({ error: 'Internal server error during Google Sign In.' });
  }
});

// Dummy logout endpoint
app.post('/api/logout', (req, res) => {
  res.json({ success: true, message: 'Logged out successfully' });
});

// Get Company Profile
app.get('/api/profile', authenticateToken, async (req, res) => {
  const pool = getPool();
  try {
    const [profiles] = await pool.query('SELECT * FROM company_profiles WHERE user_id = ?', [req.user.id]);
    if (profiles.length === 0) {
      return res.json({
        name: '', gstNumber: '', state: '', address: '', phone: '', email: req.user.email, website: '', bankDetails: ''
      });
    }
    res.json(profiles[0]);
  } catch (err) {
    console.error('Error fetching profile:', err);
    res.status(500).json({ error: 'Internal server error fetching company profile.' });
  }
});

// Update/Save Company Profile
app.post('/api/profile', authenticateToken, async (req, res) => {
  const { name, gstNumber, state, address, phone, email, website, bankDetails } = req.body;
  const pool = getPool();

  try {
    await pool.query(`
      INSERT INTO company_profiles (user_id, name, gstNumber, state, address, phone, email, website, bankDetails)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        name = VALUES(name),
        gstNumber = VALUES(gstNumber),
        state = VALUES(state),
        address = VALUES(address),
        phone = VALUES(phone),
        email = VALUES(email),
        website = VALUES(website),
        bankDetails = VALUES(bankDetails)
    `, [req.user.id, name, gstNumber, state, address, phone, email, website, bankDetails]);

    res.json({ success: true, message: 'Company profile saved successfully.' });
  } catch (err) {
    console.error('Error saving profile:', err);
    res.status(500).json({ error: 'Internal server error saving company profile.' });
  }
});

// Fetch all Documents History
app.get('/api/documents', authenticateToken, async (req, res) => {
  const pool = getPool();
  try {
    const [docs] = await pool.query(
      'SELECT id, title, type, number, clientName, amount, DATE_FORMAT(date, "%Y-%m-%d") as date, templateId, created_at FROM documents WHERE user_id = ? ORDER BY created_at DESC',
      [req.user.id]
    );
    res.json(docs);
  } catch (err) {
    console.error('Error fetching documents:', err);
    res.status(500).json({ error: 'Internal server error fetching documents.' });
  }
});

// Save or Update a Document History item
app.post('/api/documents', authenticateToken, async (req, res) => {
  const { id, title, type, number, clientName, amount, date, templateId } = req.body;

  if (!id || !number || !clientName) {
    return res.status(400).json({ error: 'Missing required document fields.' });
  }

  const pool = getPool();

  try {
    await pool.query(`
      INSERT INTO documents (id, user_id, title, type, number, clientName, amount, date, templateId)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        title = VALUES(title),
        type = VALUES(type),
        number = VALUES(number),
        clientName = VALUES(clientName),
        amount = VALUES(amount),
        date = VALUES(date),
        templateId = VALUES(templateId)
    `, [id, req.user.id, title, type, number, clientName, amount, date, templateId]);

    res.json({ success: true, message: 'Document history logged successfully.' });
  } catch (err) {
    console.error('Error logging document:', err);
    res.status(500).json({ error: 'Internal server error logging document.' });
  }
});

// Fetch all Drafts
app.get('/api/drafts', authenticateToken, async (req, res) => {
  const pool = getPool();
  try {
    const [drafts] = await pool.query(
      'SELECT id, title, type, DATE_FORMAT(date, "%Y-%m-%d") as date, templateId, data, created_at, updated_at FROM drafts WHERE user_id = ? ORDER BY updated_at DESC',
      [req.user.id]
    );

    const formattedDrafts = drafts.map(d => ({
      ...d,
      data: JSON.parse(d.data)
    }));

    res.json(formattedDrafts);
  } catch (err) {
    console.error('Error fetching drafts:', err);
    res.status(500).json({ error: 'Internal server error fetching drafts.' });
  }
});

// Save or Update a Draft
app.post('/api/drafts', authenticateToken, async (req, res) => {
  const { id, title, type, date, templateId, data } = req.body;

  if (!id || !title || !type) {
    return res.status(400).json({ error: 'Missing required draft fields.' });
  }

  const pool = getPool();
  const serializedData = typeof data === 'string' ? data : JSON.stringify(data);

  try {
    await pool.query(`
      INSERT INTO drafts (id, user_id, title, type, date, templateId, data)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        title = VALUES(title),
        type = VALUES(type),
        date = VALUES(date),
        templateId = VALUES(templateId),
        data = VALUES(data)
    `, [id, req.user.id, title, type, date, templateId, serializedData]);

    res.json({ success: true, message: 'Draft saved successfully.' });
  } catch (err) {
    console.error('Error saving draft:', err);
    res.status(500).json({ error: 'Internal server error saving draft.' });
  }
});

// Delete a Draft
app.delete('/api/drafts/:id', authenticateToken, async (req, res) => {
  const { id } = req.params;
  const pool = getPool();

  try {
    const [result] = await pool.query('DELETE FROM drafts WHERE id = ? AND user_id = ?', [id, req.user.id]);
    
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Draft not found or unauthorized' });
    }

    res.json({ success: true, message: 'Draft deleted successfully.' });
  } catch (err) {
    console.error('Error deleting draft:', err);
    res.status(500).json({ error: 'Internal server error deleting draft.' });
  }
});

// Start Express Server & DB connection
async function startServer() {
  try {
    await initDB();
    app.listen(PORT, () => {
      console.log(`===================================================`);
      console.log(`  InvoiceX Backend Server running on port ${PORT}`);
      console.log(`  Health Check: http://localhost:${PORT}/api/health`);
      console.log(`===================================================`);
    });
  } catch (err) {
    console.error('Failed to initialize database or start server:', err);
    process.exit(1);
  }
}

startServer();

import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { initDB, getPool } from './db.js';
import Razorpay from 'razorpay';

dotenv.config();

const razorpayInstance = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID || 'rzp_test_eL1x1a9XmN3o0S',
  key_secret: process.env.RAZORPAY_KEY_SECRET || 'dummy_secret',
});

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'invoicex_jwt_secret_key_123!';

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));
app.use('/public', express.static('public'));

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

// Indian GST and Document calculations engine
export function calculateDocument(doc) {
  const { company, client, details, items } = doc;
  const gstEnabled = !!details.gstEnabled;
  const docType = details.docType || 'invoice';
  
  const shippingCharge = Number(details.shippingCharge) || 0;
  const otherCharge = Number(details.otherCharge) || 0;
  const cessRate = Number(details.cessRate) || 0;
  const paidAmount = Number(details.paidAmount) || 0;

  let subtotal = 0;
  let totalDiscount = 0;
  let totalTax = 0;
  let cgstAmount = 0;
  let sgstAmount = 0;
  let igstAmount = 0;

  // Process items
  const processedItems = (items || []).map((item) => {
    const qty = Number(item.quantity) || 0;
    const rate = Number(item.price) || 0;
    const itemDiscount = Number(item.discount) || 0;
    const itemSubtotal = qty * rate;
    const taxableAmount = Math.max(0, itemSubtotal - itemDiscount);
    
    let taxRate = 0;
    let taxAmount = 0;
    let cgst = 0;
    let sgst = 0;
    let igst = 0;

    if (gstEnabled) {
      taxRate = Number(item.tax) || Number(details.taxPercentage) || 0;
      taxAmount = taxableAmount * (taxRate / 100);

      const sellerState = (company.state || '').trim().toLowerCase();
      const placeOfSupply = (details.placeOfSupply || client.state || '').trim().toLowerCase();

      const getCode = (stateStr) => {
        const match = stateStr.match(/^(\d+)/);
        return match ? match[1] : stateStr;
      };

      const sellerCode = getCode(sellerState);
      const supplyCode = getCode(placeOfSupply);

      if (sellerCode && supplyCode && sellerCode === supplyCode) {
        cgst = taxAmount / 2;
        sgst = taxAmount / 2;
      } else {
        igst = taxAmount;
      }
    }

    const totalAmount = taxableAmount + taxAmount;

    subtotal += itemSubtotal;
    totalDiscount += itemDiscount;
    totalTax += taxAmount;
    cgstAmount += cgst;
    sgstAmount += sgst;
    igstAmount += igst;

    return {
      ...item,
      quantity: qty,
      price: rate,
      discount: itemDiscount,
      taxableAmount: Math.round(taxableAmount * 100) / 100,
      tax: taxRate,
      taxAmount: Math.round(taxAmount * 100) / 100,
      cgst: Math.round(cgst * 100) / 100,
      sgst: Math.round(sgst * 100) / 100,
      igst: Math.round(igst * 100) / 100,
      amount: Math.round(totalAmount * 100) / 100
    };
  });

  const docDiscountRate = Number(details.discount) || 0;
  const docDiscountAmount = subtotal * (docDiscountRate / 100);
  const finalDiscount = totalDiscount + docDiscountAmount;

  const totalTaxable = Math.max(0, subtotal - finalDiscount);
  
  let finalCgst = cgstAmount;
  let finalSgst = sgstAmount;
  let finalIgst = igstAmount;
  
  if (docDiscountAmount > 0 && subtotal > 0) {
    const ratio = totalTaxable / (subtotal - totalDiscount);
    finalCgst *= ratio;
    finalSgst *= ratio;
    finalIgst *= ratio;
  }
  
  const finalTax = finalCgst + finalSgst + finalIgst;
  const cessAmount = totalTaxable * (cessRate / 100);

  const rawGrandTotal = totalTaxable + finalTax + cessAmount + shippingCharge + otherCharge;
  const grandTotal = Math.round(rawGrandTotal);
  const roundingAdjustment = Math.round((grandTotal - rawGrandTotal) * 100) / 100;
  const balanceDue = grandTotal - paidAmount;

  return {
    items: processedItems,
    totals: {
      subtotal: Math.round(subtotal * 100) / 100,
      discountAmount: Math.round(finalDiscount * 100) / 100,
      taxableAmount: Math.round(totalTaxable * 100) / 100,
      cgstAmount: Math.round(finalCgst * 100) / 100,
      sgstAmount: Math.round(finalSgst * 100) / 100,
      igstAmount: Math.round(finalIgst * 100) / 100,
      taxAmount: Math.round(finalTax * 100) / 100,
      cessAmount: Math.round(cessAmount * 100) / 100,
      shippingCharge,
      otherCharge,
      cessRate,
      grandTotal,
      roundingAdjustment,
      paidAmount,
      balanceDue
    }
  };
}

// Calculations API Route
app.post('/api/calculate', (req, res) => {
  try {
    const doc = req.body;
    if (!doc || !doc.company || !doc.client || !doc.details) {
      return res.status(400).json({ error: 'Invalid calculation payload.' });
    }
    const result = calculateDocument(doc);
    res.json(result);
  } catch (err) {
    console.error('Calculation API error:', err);
    res.status(500).json({ error: 'Failed to calculate document totals.' });
  }
});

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

    // Link user to Free Plan subscription
    const [freePlans] = await pool.query('SELECT id FROM subscription_plans WHERE key_name = "free"');
    if (freePlans.length > 0) {
      await pool.query(
        'INSERT INTO user_subscriptions (user_id, plan_id, status) VALUES (?, ?, ?)',
        [userId, freePlans[0].id, 'active']
      );
    }

    // Log registration login history
    const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown';
    const ua = req.headers['user-agent'] || 'unknown';
    await pool.query(
      'INSERT INTO login_history (user_id, ip_address, user_agent) VALUES (?, ?, ?)',
      [userId, ip, ua]
    );

    // Sign token
    const token = jwt.sign({ id: userId, name: name || email.split('@')[0], email, role: 'user', status: 'active' }, JWT_SECRET, { expiresIn: '7d' });

    res.status(201).json({
      token,
      user: { id: userId, name: name || email.split('@')[0], email, role: 'user', status: 'active' }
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

    // Verify account status
    if (user.status !== 'active') {
      return res.status(403).json({ error: 'Your account has been deactivated. Please contact support.' });
    }

    // Log login history
    const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown';
    const ua = req.headers['user-agent'] || 'unknown';
    await pool.query(
      'INSERT INTO login_history (user_id, ip_address, user_agent) VALUES (?, ?, ?)',
      [user.id, ip, ua]
    );

    // Sign token
    const token = jwt.sign({ id: user.id, name: user.name, email: user.email, role: user.role, status: user.status }, JWT_SECRET, { expiresIn: '7d' });

    res.json({
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role, status: user.status }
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

      // Link user to Free Plan subscription
      const [freePlans] = await pool.query('SELECT id FROM subscription_plans WHERE key_name = "free"');
      if (freePlans.length > 0) {
        await pool.query(
          'INSERT INTO user_subscriptions (user_id, plan_id, status) VALUES (?, ?, ?)',
          [userId, freePlans[0].id, 'active']
        );
      }

      user = { id: userId, name, email, role: 'user', status: 'active' };
      console.log(`Google user "${email}" auto-registered successfully.`);
    } else {
      const dbUser = users[0];
      if (dbUser.status !== 'active') {
        return res.status(403).json({ error: 'Your account has been deactivated. Please contact support.' });
      }
      user = { id: dbUser.id, name: dbUser.name, email: dbUser.email, role: dbUser.role, status: dbUser.status };
    }

    // Log login history
    const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown';
    const ua = req.headers['user-agent'] || 'unknown';
    await pool.query(
      'INSERT INTO login_history (user_id, ip_address, user_agent) VALUES (?, ?, ?)',
      [user.id, ip, ua]
    );

    // Sign local JWT token
    const token = jwt.sign({ id: user.id, name: user.name, email: user.email, role: user.role, status: user.status }, JWT_SECRET, { expiresIn: '7d' });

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
      `SELECT id, title, type, number, clientName, amount, 
              DATE_FORMAT(date, "%Y-%m-%d") as date, 
              DATE_FORMAT(due_date, "%Y-%m-%d") as due_date,
              DATE_FORMAT(validity_date, "%Y-%m-%d") as validity_date,
              status, payment_terms, converted_from, gst_enabled, place_of_supply,
              cgst_amount, sgst_amount, igst_amount, data, templateId, created_at 
       FROM documents WHERE user_id = ? ORDER BY created_at DESC`,
      [req.user.id]
    );
    
    const parsedDocs = docs.map(d => ({
      ...d,
      data: d.data ? JSON.parse(d.data) : null
    }));
    
    res.json(parsedDocs);
  } catch (err) {
    console.error('Error fetching documents:', err);
    res.status(500).json({ error: 'Internal server error fetching documents.' });
  }
});

// Save or Update a finalized Document
app.post('/api/documents', authenticateToken, async (req, res) => {
  const fullDoc = req.body;
  const { id, templateId, company, client, details, items } = fullDoc;

  if (!id || !details || !details.number || !client || !client.name) {
    return res.status(400).json({ error: 'Missing required document fields.' });
  }

  // Authoritative Backend Calculation
  let calculated;
  try {
    calculated = calculateDocument(fullDoc);
  } catch (err) {
    return res.status(400).json({ error: 'Document financial calculation failed.' });
  }

  const { totals: officialTotals, items: officialItems } = calculated;
  const docAmount = officialTotals.grandTotal;
  const docType = details.docType || 'invoice';
  
  const status = details.status || (docType === 'invoice' ? 'Issued' : 'Sent');
  const paymentTerms = details.paymentTerms || null;
  const convertedFrom = details.convertedFrom || null;
  const gstEnabled = details.gstEnabled ? 1 : 0;
  const placeOfSupply = details.placeOfSupply || null;
  const validityDate = details.validityDate || null;
  const dueDate = details.dueDate || null;

  const finalDocData = {
    ...fullDoc,
    items: officialItems,
    totals: officialTotals
  };

  const pool = getPool();

  try {
    await pool.query(`
      INSERT INTO documents (
        id, user_id, title, type, number, clientName, amount, date,
        due_date, validity_date, status, payment_terms, converted_from,
        gst_enabled, place_of_supply, cgst_amount, sgst_amount, igst_amount, data, templateId
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        title = VALUES(title),
        type = VALUES(type),
        number = VALUES(number),
        clientName = VALUES(clientName),
        amount = VALUES(amount),
        date = VALUES(date),
        due_date = VALUES(due_date),
        validity_date = VALUES(validity_date),
        status = VALUES(status),
        payment_terms = VALUES(payment_terms),
        converted_from = VALUES(converted_from),
        gst_enabled = VALUES(gst_enabled),
        place_of_supply = VALUES(place_of_supply),
        cgst_amount = VALUES(cgst_amount),
        sgst_amount = VALUES(sgst_amount),
        igst_amount = VALUES(igst_amount),
        data = VALUES(data),
        templateId = VALUES(templateId)
    `, [
      id,
      req.user.id,
      `${docType.charAt(0).toUpperCase() + docType.slice(1)} ${details.number} (${client.name})`,
      docType,
      details.number,
      client.name,
      docAmount,
      details.date || new Date().toISOString().split('T')[0],
      dueDate,
      validityDate,
      status,
      paymentTerms,
      convertedFrom,
      gstEnabled,
      placeOfSupply,
      officialTotals.cgstAmount,
      officialTotals.sgstAmount,
      officialTotals.igstAmount,
      JSON.stringify(finalDocData),
      templateId
    ]);

    res.json({ 
      success: true, 
      message: 'Document saved successfully.',
      amount: docAmount,
      totals: officialTotals
    });
  } catch (err) {
    console.error('Error saving document:', err);
    res.status(500).json({ error: 'Internal server error saving document.' });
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

// Convert accepted quotation to invoice
app.post('/api/documents/convert/:quotationId', authenticateToken, async (req, res) => {
  const { quotationId } = req.params;
  const pool = getPool();

  try {
    const [docs] = await pool.query('SELECT * FROM documents WHERE id = ? AND user_id = ?', [quotationId, req.user.id]);
    if (docs.length === 0) {
      return res.status(404).json({ error: 'Quotation not found.' });
    }

    const quotation = docs[0];
    if (quotation.type !== 'quotation') {
      return res.status(400).json({ error: 'Selected document is not a quotation.' });
    }

    const quotationData = JSON.parse(quotation.data);
    const invoiceNumber = `INV-${Date.now().toString().slice(-6)}`;
    const today = new Date().toISOString().split('T')[0];
    
    const dueDateObj = new Date();
    dueDateObj.setDate(dueDateObj.getDate() + 30);
    const defaultDueDate = dueDateObj.toISOString().split('T')[0];

    const invoiceData = {
      ...quotationData,
      details: {
        ...quotationData.details,
        docType: 'invoice',
        number: invoiceNumber,
        date: today,
        dueDate: defaultDueDate,
        paymentTerms: 'net-30',
        convertedFrom: quotationId,
        status: 'Draft'
      }
    };

    const calculated = calculateDocument(invoiceData);
    invoiceData.totals = calculated.totals;
    invoiceData.items = calculated.items;

    await pool.query('UPDATE documents SET status = "Converted" WHERE id = ?', [quotationId]);

    const draftId = `draft-${invoiceNumber}`;
    const serializedData = JSON.stringify(invoiceData);

    await pool.query(`
      INSERT INTO drafts (id, user_id, title, type, date, templateId, data)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        title = VALUES(title),
        type = VALUES(type),
        date = VALUES(date),
        templateId = VALUES(templateId),
        data = VALUES(data)
    `, [
      draftId,
      req.user.id,
      `Invoice ${invoiceNumber} (Draft)`,
      'invoice',
      today,
      quotation.templateId,
      serializedData
    ]);

    res.json({
      success: true,
      message: 'Quotation successfully converted to Invoice draft.',
      invoiceId: draftId,
      invoiceData
    });
  } catch (err) {
    console.error('Error converting quotation:', err);
    res.status(500).json({ error: 'Internal server error during conversion.' });
  }
});

// Client-side browser logs receiver
app.post('/api/log', express.json(), (req, res) => {
  const { type, message, stack, url } = req.body;
  console.log(`\n--- [CLIENT LOG] ${type || 'ERROR'} ---\nMessage: ${message}\nURL: ${url}\nStack: ${stack}\n-----------------------\n`);
  res.sendStatus(204);
});

// Update document status
app.patch('/api/documents/:id/status', authenticateToken, async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  const pool = getPool();
  try {
    const [docs] = await pool.query('SELECT data FROM documents WHERE id = ? AND user_id = ?', [id, req.user.id]);
    if (docs.length > 0 && docs[0].data) {
      const docData = JSON.parse(docs[0].data);
      if (docData.details) {
        docData.details.status = status;
      }
      
      await pool.query(
        'UPDATE documents SET status = ?, data = ? WHERE id = ? AND user_id = ?',
        [status, JSON.stringify(docData), id, req.user.id]
      );
    } else {
      await pool.query(
        'UPDATE documents SET status = ? WHERE id = ? AND user_id = ?',
        [status, id, req.user.id]
      );
    }
    res.json({ success: true, message: 'Status updated successfully.' });
  } catch (err) {
    console.error('Error updating status:', err);
    res.status(500).json({ error: 'Internal server error updating status.' });
  }
});

// Admin Authentication Middleware
function authenticateAdmin(req, res, next) {
  authenticateToken(req, res, () => {
    if (req.user && req.user.role === 'superadmin') {
      next();
    } else {
      res.status(403).json({ error: 'Access denied: Super Admin role required.' });
    }
  });
}

// Audit logging helper
async function logAudit(userId, action, details) {
  const pool = getPool();
  try {
    await pool.query(
      'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
      [userId, action, typeof details === 'string' ? details : JSON.stringify(details)]
    );
  } catch (err) {
    console.error('Audit log failure:', err);
  }
}

// ==========================================
// CLIENT-FACING / STANDARD USER APIS
// ==========================================

// Get dynamic templates catalog
app.get('/api/templates', async (req, res) => {
  const pool = getPool();
  try {
    const [rows] = await pool.query('SELECT * FROM templates ORDER BY is_premium ASC, created_at DESC');
    
    // For each template, try to read the latest version files if available
    const baseDir = path.resolve();
    const templatesWithFiles = await Promise.all(rows.map(async (temp) => {
      try {
        const [versions] = await pool.query(
          'SELECT html_path, css_path, version FROM template_versions WHERE template_id = ? ORDER BY id DESC LIMIT 1',
          [temp.id]
        );
        if (versions.length > 0) {
          const htmlFile = await fs.promises.readFile(path.join(baseDir, versions[0].html_path), 'utf8');
          const cssFile = await fs.promises.readFile(path.join(baseDir, versions[0].css_path), 'utf8');
          return {
            ...temp,
            html: htmlFile,
            css: cssFile,
            version: versions[0].version
          };
        }
      } catch (err) {
        // Safe fallback for built-in or partial templates
      }
      return temp;
    }));
    
    res.json(templatesWithFiles);
  } catch (err) {
    console.error('Error fetching templates catalog:', err);
    res.status(500).json({ error: 'Internal server error fetching templates.' });
  }
});

// Get all subscription plans
app.get('/api/plans', async (req, res) => {
  const pool = getPool();
  try {
    const [rows] = await pool.query('SELECT * FROM subscription_plans ORDER BY price ASC');
    res.json(rows);
  } catch (err) {
    console.error('Error fetching subscription plans:', err);
    res.status(500).json({ error: 'Internal server error fetching plans.' });
  }
});

// Fetch user subscription details & limits
app.get('/api/subscriptions/active', authenticateToken, async (req, res) => {
  const pool = getPool();
  try {
    const [sub] = await pool.query(
      `SELECT sp.*, us.status as subscription_status, us.starts_at, us.ends_at
       FROM user_subscriptions us
       JOIN subscription_plans sp ON us.plan_id = sp.id
       WHERE us.user_id = ?`,
      [req.user.id]
    );

    if (sub.length === 0) {
      return res.status(404).json({ error: 'No active subscription found.' });
    }

    // Calculate downloads count in current billing cycle (last 30 days)
    const [downloads] = await pool.query(
      `SELECT COUNT(*) as count FROM download_logs 
       WHERE user_id = ? AND downloaded_at > DATE_SUB(NOW(), INTERVAL 30 DAY)`,
      [req.user.id]
    );

    res.json({
      plan: sub[0],
      usage: {
        downloads: downloads[0].count
      }
    });
  } catch (err) {
    console.error('Error retrieving active subscription:', err);
    res.status(500).json({ error: 'Internal server error fetching subscription.' });
  }
});

// Check download quota and log download
app.post('/api/downloads/check-and-log', authenticateToken, async (req, res) => {
  const { documentId, format } = req.body;
  if (!documentId || !format) {
    return res.status(400).json({ error: 'documentId and format are required.' });
  }

  const pool = getPool();
  try {
    const [sub] = await pool.query(
      `SELECT sp.download_limit, sp.key_name
       FROM user_subscriptions us
       JOIN subscription_plans sp ON us.plan_id = sp.id
       WHERE us.user_id = ? AND us.status = 'active'`,
      [req.user.id]
    );

    if (sub.length === 0) {
      return res.status(403).json({ error: 'Access denied: No active subscription plan.' });
    }

    const plan = sub[0];

    // Enterprise plan has unlimited downloads (-1)
    if (plan.download_limit === -1 || plan.key_name === 'enterprise') {
      await pool.query(
        'INSERT INTO download_logs (user_id, document_id, format) VALUES (?, ?, ?)',
        [req.user.id, documentId, format]
      );
      return res.json({ success: true, count: 0, limit: -1 });
    }

    // Verify current downloads logged in last 30 days
    const [downloads] = await pool.query(
      `SELECT COUNT(*) as count FROM download_logs 
       WHERE user_id = ? AND downloaded_at > DATE_SUB(NOW(), INTERVAL 30 DAY)`,
      [req.user.id]
    );

    const currentCount = downloads[0].count;

    if (currentCount >= plan.download_limit) {
      return res.status(403).json({ 
        success: false, 
        error: 'Monthly download limit exceeded.', 
        limit: plan.download_limit,
        count: currentCount
      });
    }

    // Insert log record
    await pool.query(
      'INSERT INTO download_logs (user_id, document_id, format) VALUES (?, ?, ?)',
      [req.user.id, documentId, format]
    );

    res.json({ success: true, count: currentCount + 1, limit: plan.download_limit });
  } catch (err) {
    console.error('Error logging download:', err);
    res.status(500).json({ error: 'Internal server error checking limits.' });
  }
});

// Validate upgrade coupons
app.post('/api/subscriptions/validate-coupon', authenticateToken, async (req, res) => {
  const { code } = req.body;
  if (!code) {
    return res.status(400).json({ error: 'Coupon code is required.' });
  }

  const pool = getPool();
  try {
    const [coupons] = await pool.query(
      'SELECT * FROM coupons WHERE code = ? AND is_active = 1 AND (expiry_date IS NULL OR expiry_date >= CURDATE())',
      [code]
    );

    if (coupons.length === 0) {
      return res.status(400).json({ error: 'Invalid or expired coupon code.' });
    }

    res.json({ success: true, coupon: coupons[0] });
  } catch (err) {
    console.error('Error validating coupon:', err);
    res.status(500).json({ error: 'Internal server error validating coupon.' });
  }
});

// Create Razorpay order for subscription payments
app.post('/api/subscriptions/razorpay-order', authenticateToken, async (req, res) => {
  const { planId, couponCode } = req.body;
  if (!planId) {
    return res.status(400).json({ error: 'planId is required.' });
  }

  const pool = getPool();
  try {
    const [plans] = await pool.query('SELECT * FROM subscription_plans WHERE id = ?', [planId]);
    if (plans.length === 0) {
      return res.status(400).json({ error: 'Target plan does not exist.' });
    }

    const plan = plans[0];
    let finalAmount = Number(plan.price);

    // Apply Coupon discount
    if (couponCode) {
      const [coupons] = await pool.query(
        'SELECT * FROM coupons WHERE code = ? AND is_active = 1 AND (expiry_date IS NULL OR expiry_date >= CURDATE())',
        [couponCode]
      );
      if (coupons.length > 0) {
        const coupon = coupons[0];
        if (coupon.discount_type === 'percent') {
          finalAmount = finalAmount * (1 - Number(coupon.discount_value) / 100);
        } else if (coupon.discount_type === 'flat') {
          finalAmount = Math.max(0, finalAmount - Number(coupon.discount_value));
        }
      }
    }

    // Razorpay accepts amount in paise (multiply by 100)
    const options = {
      amount: Math.round(finalAmount * 100),
      currency: 'INR',
      receipt: `receipt_plan_${planId}_user_${req.user.id}_${Date.now()}`
    };

    let order;
    let isMock = false;
    try {
      order = await razorpayInstance.orders.create(options);
    } catch (sdkError) {
      console.warn('Razorpay API error, using mock order fallback:', sdkError.message);
      isMock = true;
      order = {
        id: `order_mock_${Date.now()}`,
        amount: options.amount,
        currency: options.currency
      };
    }

    res.json({
      success: true,
      key_id: process.env.RAZORPAY_KEY_ID || 'rzp_test_eL1x1a9XmN3o0S',
      order_id: order.id,
      amount: order.amount,
      currency: order.currency,
      is_mock: isMock
    });
  } catch (err) {
    console.error('Error creating Razorpay order:', err);
    res.status(500).json({ error: 'Internal server error creating Razorpay order.' });
  }
});

// Mock or verify Razorpay Upgrade subscription and process transaction
app.post('/api/subscriptions/upgrade', authenticateToken, async (req, res) => {
  const { planId, couponCode, razorpay_payment_id, razorpay_order_id, razorpay_signature } = req.body;
  if (!planId) {
    return res.status(400).json({ error: 'planId is required.' });
  }

  const pool = getPool();
  try {
    // Retrieve target plan details
    const [plans] = await pool.query('SELECT * FROM subscription_plans WHERE id = ?', [planId]);
    if (plans.length === 0) {
      return res.status(400).json({ error: 'Target plan does not exist.' });
    }

    const plan = plans[0];
    let finalAmount = Number(plan.price);

    // Apply Coupon discount
    if (couponCode) {
      const [coupons] = await pool.query(
        'SELECT * FROM coupons WHERE code = ? AND is_active = 1 AND (expiry_date IS NULL OR expiry_date >= CURDATE())',
        [couponCode]
      );
      if (coupons.length > 0) {
        const coupon = coupons[0];
        if (coupon.discount_type === 'percent') {
          finalAmount = finalAmount * (1 - Number(coupon.discount_value) / 100);
        } else if (coupon.discount_type === 'flat') {
          finalAmount = Math.max(0, finalAmount - Number(coupon.discount_value));
        }
      }
    }

    let gateway = 'Mock Payment';
    let txnId = `MOCK-TXN-${Date.now().toString().slice(-8)}`;

    if (razorpay_payment_id && razorpay_order_id && razorpay_signature) {
      // Real Razorpay signature verification
      const crypto = await import('crypto');
      const keySecret = process.env.RAZORPAY_KEY_SECRET || 'dummy_secret';
      const hmac = crypto.createHmac('sha256', keySecret);
      hmac.update(razorpay_order_id + '|' + razorpay_payment_id);
      const generated_signature = hmac.digest('hex');

      if (generated_signature !== razorpay_signature && keySecret !== 'dummy_secret') {
        return res.status(400).json({ error: 'Payment signature verification failed.' });
      }
      gateway = 'Razorpay';
      txnId = razorpay_payment_id;
    }

    // Create payment entry
    await pool.query(
      `INSERT INTO payments (user_id, plan_id, amount, gateway, transaction_id, status)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [req.user.id, plan.id, finalAmount, gateway, txnId, 'successful']
    );

    // Update user subscription mapping
    await pool.query(
      `INSERT INTO user_subscriptions (user_id, plan_id, status, starts_at, ends_at)
       VALUES (?, ?, 'active', CURRENT_TIMESTAMP, DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 1 MONTH))
       ON DUPLICATE KEY UPDATE plan_id = VALUES(plan_id), status = 'active', starts_at = CURRENT_TIMESTAMP, ends_at = DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 1 MONTH)`,
      [req.user.id, plan.id]
    );

    res.json({ success: true, message: 'Plan upgraded successfully.', transactionId: txnId });
  } catch (err) {
    console.error('Subscription upgrade error:', err);
    res.status(500).json({ error: 'Internal server error upgrading plan.' });
  }
});

// Support Tickets client routes
app.get('/api/support-tickets', authenticateToken, async (req, res) => {
  const pool = getPool();
  try {
    const [rows] = await pool.query('SELECT * FROM support_tickets WHERE user_id = ? ORDER BY created_at DESC', [req.user.id]);
    res.json(rows);
  } catch (err) {
    console.error('Error fetching support tickets:', err);
    res.status(500).json({ error: 'Internal server error fetching tickets.' });
  }
});

app.post('/api/support-tickets', authenticateToken, async (req, res) => {
  const { subject, message } = req.body;
  if (!subject || !message) {
    return res.status(400).json({ error: 'Subject and message are required.' });
  }

  const pool = getPool();
  try {
    await pool.query('INSERT INTO support_tickets (user_id, subject, message) VALUES (?, ?, ?)', [req.user.id, subject, message]);
    res.json({ success: true, message: 'Support ticket submitted successfully.' });
  } catch (err) {
    console.error('Error creating support ticket:', err);
    res.status(500).json({ error: 'Internal server error creating ticket.' });
  }
});

// Newsletter subscribers signup endpoint
app.post('/api/newsletter/subscribe', async (req, res) => {
  const { email } = req.body;
  if (!email) {
    return res.status(400).json({ error: 'Email address is required.' });
  }

  // Basic email validation regex
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return res.status(400).json({ error: 'Please provide a valid email address.' });
  }

  const pool = getPool();
  try {
    // Check if subscriber exists already
    const [existing] = await pool.query('SELECT id FROM newsletter_subscribers WHERE email = ?', [email]);
    if (existing.length > 0) {
      return res.status(409).json({ error: 'You are already subscribed to our newsletter!' });
    }

    await pool.query('INSERT INTO newsletter_subscribers (email) VALUES (?)', [email]);
    res.json({ success: true, message: 'Successfully subscribed! Thank you for staying connected.' });
  } catch (err) {
    console.error('Newsletter subscription error:', err);
    res.status(500).json({ error: 'Internal server error processing subscription.' });
  }
});

// Notifications/Announcements active view
app.get('/api/notifications/active', authenticateToken, async (req, res) => {
  const pool = getPool();
  try {
    // Fetch active notifications
    const [rows] = await pool.query('SELECT * FROM notifications WHERE is_active = 1 ORDER BY created_at DESC');
    res.json(rows);
  } catch (err) {
    console.error('Error fetching active notifications:', err);
    res.status(500).json({ error: 'Internal server error fetching announcements.' });
  }
});

// Fetch active feature flags for authenticated users
app.get('/api/feature-flags', authenticateToken, async (req, res) => {
  const pool = getPool();
  try {
    const [rows] = await pool.query('SELECT flag_key, is_enabled FROM feature_flags');
    res.json(rows);
  } catch (err) {
    console.error('Error fetching feature flags:', err);
    res.status(500).json({ error: 'Internal server error fetching feature flags.' });
  }
});

// ==========================================
// SUPER ADMIN ROUTING / ADMINISTRATIVE ENDPOINTS
// ==========================================

// User list & plan summary
app.get('/api/admin/users', authenticateAdmin, async (req, res) => {
  const pool = getPool();
  try {
    const [users] = await pool.query(
      `SELECT u.id, u.name, u.email, u.role, u.status, u.created_at, 
              sp.name as plan_name, sp.key_name as plan_key
       FROM users u
       LEFT JOIN user_subscriptions us ON u.id = us.user_id
       LEFT JOIN subscription_plans sp ON us.plan_id = sp.id
       ORDER BY u.created_at DESC`
    );
    res.json(users);
  } catch (err) {
    console.error('Admin fetch users error:', err);
    res.status(500).json({ error: 'Internal server error fetching users.' });
  }
});

// Add user admin control
app.post('/api/admin/users', authenticateAdmin, async (req, res) => {
  const { name, email, password, role, status } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const pool = getPool();
  try {
    // Check if email exists
    const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
    if (existing.length > 0) {
      return res.status(400).json({ error: 'Email is already in use.' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const [result] = await pool.query(
      'INSERT INTO users (name, email, password, role, status) VALUES (?, ?, ?, ?, ?)',
      [name || email.split('@')[0], email, hashedPassword, role || 'user', status || 'active']
    );

    const userId = result.insertId;

    // Default company profile
    await pool.query(
      'INSERT INTO company_profiles (user_id, name, email) VALUES (?, ?, ?)',
      [userId, name || email.split('@')[0], email]
    );

    // Link user to Free Plan
    const [freePlans] = await pool.query('SELECT id FROM subscription_plans WHERE key_name = "free"');
    if (freePlans.length > 0) {
      await pool.query(
        'INSERT INTO user_subscriptions (user_id, plan_id, status) VALUES (?, ?, ?)',
        [userId, freePlans[0].id, 'active']
      );
    }

    await logAudit(req.user.id, 'ADD_USER', `Added user ${email} (ID: ${userId})`);

    res.json({ success: true, message: 'User created successfully.', userId });
  } catch (err) {
    console.error('Admin create user error:', err);
    res.status(500).json({ error: 'Internal server error creating user.' });
  }
});

// Edit user admin details
app.put('/api/admin/users/:id', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  const { name, email, role, status, planKey } = req.body;

  const pool = getPool();
  try {
    // Update core details
    await pool.query(
      'UPDATE users SET name = ?, email = ?, role = ?, status = ? WHERE id = ?',
      [name, email, role, status, id]
    );

    // Manual plan assignment if requested
    if (planKey) {
      const [plans] = await pool.query('SELECT id FROM subscription_plans WHERE key_name = ?', [planKey]);
      if (plans.length > 0) {
        await pool.query(
          `INSERT INTO user_subscriptions (user_id, plan_id, status)
           VALUES (?, ?, 'active')
           ON DUPLICATE KEY UPDATE plan_id = VALUES(plan_id), status = 'active'`,
          [id, plans[0].id]
        );
      }
    }

    await logAudit(req.user.id, 'EDIT_USER', `Edited user ID: ${id}. Status: ${status}, Role: ${role}, Plan: ${planKey || 'No change'}`);

    res.json({ success: true, message: 'User updated successfully.' });
  } catch (err) {
    console.error('Admin edit user error:', err);
    res.status(500).json({ error: 'Internal server error updating user.' });
  }
});

// Delete user admin control
app.delete('/api/admin/users/:id', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  if (Number(id) === req.user.id) {
    return res.status(400).json({ error: 'You cannot delete your own administrative account.' });
  }

  const pool = getPool();
  try {
    await pool.query('DELETE FROM users WHERE id = ?', [id]);
    await logAudit(req.user.id, 'DELETE_USER', `Deleted user ID: ${id}`);
    res.json({ success: true, message: 'User deleted successfully.' });
  } catch (err) {
    console.error('Admin delete user error:', err);
    res.status(500).json({ error: 'Internal server error deleting user.' });
  }
});

// Fetch detailed login activities and downloads of a user
app.get('/api/admin/users/:id/activity', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  const pool = getPool();
  try {
    const [logins] = await pool.query('SELECT * FROM login_history WHERE user_id = ? ORDER BY logged_in_at DESC LIMIT 50', [id]);
    const [downloads] = await pool.query('SELECT * FROM download_logs WHERE user_id = ? ORDER BY downloaded_at DESC LIMIT 50', [id]);
    const [docs] = await pool.query('SELECT id, title, type, amount, date FROM documents WHERE user_id = ? ORDER BY created_at DESC', [id]);
    res.json({ logins, downloads, docs });
  } catch (err) {
    console.error('Admin activity fetch error:', err);
    res.status(500).json({ error: 'Internal server error fetching activities.' });
  }
});

// Fetch metrics for a specific Company (Business Report)
app.get('/api/admin/users/:id/business-report', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  const pool = getPool();
  try {
    // Total invoice/quotation count and total valuations
    const [totals] = await pool.query(
      `SELECT 
         SUM(CASE WHEN type = 'invoice' THEN 1 ELSE 0 END) as invoice_count,
         SUM(CASE WHEN type = 'quotation' THEN 1 ELSE 0 END) as quotation_count,
         SUM(CASE WHEN type = 'invoice' THEN amount ELSE 0.00 END) as total_invoice_value,
         SUM(CASE WHEN type = 'invoice' AND status = 'Paid' THEN amount ELSE 0.00 END) as paid_invoice_value,
         SUM(CASE WHEN type = 'invoice' AND status != 'Paid' AND status != 'Cancelled' THEN amount ELSE 0.00 END) as outstanding_invoice_value
       FROM documents 
       WHERE user_id = ?`,
      [id]
    );

    // Paid vs Unpaid status breakdown
    const [statusStats] = await pool.query(
      `SELECT status, COUNT(*) as count, SUM(amount) as value 
       FROM documents 
       WHERE user_id = ? AND type = 'invoice'
       GROUP BY status`,
      [id]
    );

    // Monthly invoicing metrics
    const [monthlyRevenue] = await pool.query(
      `SELECT DATE_FORMAT(date, "%Y-%m") as month, SUM(amount) as revenue, COUNT(*) as count
       FROM documents
       WHERE user_id = ? AND type = 'invoice'
       GROUP BY month
       ORDER BY month DESC
       LIMIT 12`,
      [id]
    );

    // Customer summary
    const [customers] = await pool.query(
      `SELECT clientName, COUNT(*) as docs_count, SUM(amount) as total_amount
       FROM documents
       WHERE user_id = ?
       GROUP BY clientName
       ORDER BY total_amount DESC
       LIMIT 10`,
      [id]
    );

    res.json({
      metrics: totals[0] || { invoice_count: 0, quotation_count: 0, total_invoice_value: 0, paid_invoice_value: 0, outstanding_invoice_value: 0 },
      statuses: statusStats,
      monthly: monthlyRevenue,
      customers
    });
  } catch (err) {
    console.error('Error compiling company report:', err);
    res.status(500).json({ error: 'Internal server error generating business report.' });
  }
});

// Plans Admin Operations
app.get('/api/admin/plans', authenticateAdmin, async (req, res) => {
  const pool = getPool();
  try {
    const [plans] = await pool.query('SELECT * FROM subscription_plans ORDER BY price ASC');
    res.json(plans);
  } catch (err) {
    console.error('Admin plans fetch error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

app.put('/api/admin/plans/:id', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  const { name, price, storage_limit_mb, download_limit, premium_templates } = req.body;
  const pool = getPool();
  try {
    await pool.query(
      `UPDATE subscription_plans 
       SET name = ?, price = ?, storage_limit_mb = ?, download_limit = ?, premium_templates = ?
       WHERE id = ?`,
      [name, price, storage_limit_mb, download_limit, premium_templates ? 1 : 0, id]
    );
    await logAudit(req.user.id, 'EDIT_PLAN', `Modified plan details of Plan ID: ${id}`);
    res.json({ success: true, message: 'Subscription plan updated successfully.' });
  } catch (err) {
    console.error('Admin update plans error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// Payments Transaction History list & refund admin controllers
app.get('/api/admin/payments', authenticateAdmin, async (req, res) => {
  const pool = getPool();
  try {
    const [rows] = await pool.query(
      `SELECT p.*, u.name as user_name, u.email as user_email, sp.name as plan_name
       FROM payments p
       JOIN users u ON p.user_id = u.id
       JOIN subscription_plans sp ON p.plan_id = sp.id
       ORDER BY p.created_at DESC`
    );
    res.json(rows);
  } catch (err) {
    console.error('Admin fetch payments error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

app.post('/api/admin/payments/:id/refund', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  const pool = getPool();
  try {
    await pool.query('UPDATE payments SET status = "refunded" WHERE id = ?', [id]);
    await logAudit(req.user.id, 'REFUND_PAYMENT', `Refunded transaction payment record ID: ${id}`);
    res.json({ success: true, message: 'Transaction refunded successfully.' });
  } catch (err) {
    console.error('Admin refund transaction error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// Templates admin operations
app.post('/api/admin/templates', authenticateAdmin, async (req, res) => {
  const { id, name, type, tag, description, is_premium, bg_gradient, border_color, layout_type, bg_image, header_banner, footer_banner } = req.body;
  if (!id || !name || !type) {
    return res.status(400).json({ error: 'Template id, name, and type are required.' });
  }

  const pool = getPool();
  try {
    await pool.query(
      `INSERT INTO templates (id, name, type, tag, description, is_premium, bg_gradient, border_color, layout_type, bg_image, header_banner, footer_banner)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, name, type, tag || '', description || '', is_premium ? 1 : 0, bg_gradient || '', border_color || '', layout_type || 'gst-invoice', bg_image || null, header_banner || null, footer_banner || null]
    );
    await logAudit(req.user.id, 'ADD_TEMPLATE', `Added template ${name} (ID: ${id})`);
    res.json({ success: true, message: 'Template registered successfully.' });
  } catch (err) {
    console.error('Admin template registry error:', err);
    res.status(500).json({ error: 'Internal server error registering template.' });
  }
});

app.put('/api/admin/templates/:id', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  const { name, type, tag, description, is_premium, bg_gradient, border_color, layout_type, bg_image, header_banner, footer_banner } = req.body;

  const pool = getPool();
  try {
    await pool.query(
      `UPDATE templates 
       SET name = ?, type = ?, tag = ?, description = ?, is_premium = ?, bg_gradient = ?, border_color = ?, layout_type = ?, bg_image = ?, header_banner = ?, footer_banner = ?
       WHERE id = ?`,
      [name, type, tag, description, is_premium ? 1 : 0, bg_gradient, border_color, layout_type, bg_image || null, header_banner || null, footer_banner || null, id]
    );
    await logAudit(req.user.id, 'EDIT_TEMPLATE', `Edited template ID: ${id}`);
    res.json({ success: true, message: 'Template updated successfully.' });
  } catch (err) {
    console.error('Admin edit template error:', err);
    res.status(500).json({ error: 'Internal server error editing template.' });
  }
});

app.delete('/api/admin/templates/:id', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  const pool = getPool();
  try {
    await pool.query('DELETE FROM templates WHERE id = ?', [id]);
    await logAudit(req.user.id, 'DELETE_TEMPLATE', `Deleted template ID: ${id}`);
    res.json({ success: true, message: 'Template deleted successfully.' });
  } catch (err) {
    console.error('Admin delete template error:', err);
    res.status(500).json({ error: 'Internal server error deleting template.' });
  }
});

// Coupons admin operations
app.get('/api/admin/coupons', authenticateAdmin, async (req, res) => {
  const pool = getPool();
  try {
    const [rows] = await pool.query('SELECT * FROM coupons ORDER BY created_at DESC');
    res.json(rows);
  } catch (err) {
    console.error('Admin fetch coupons error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

app.post('/api/admin/coupons', authenticateAdmin, async (req, res) => {
  const { code, discount_type, discount_value, expiry_date, is_active } = req.body;
  if (!code || !discount_type || !discount_value) {
    return res.status(400).json({ error: 'code, discount_type, and discount_value are required.' });
  }

  const pool = getPool();
  try {
    await pool.query(
      `INSERT INTO coupons (code, discount_type, discount_value, expiry_date, is_active)
       VALUES (?, ?, ?, ?, ?)`,
      [code, discount_type, discount_value, expiry_date || null, is_active ? 1 : 0]
    );
    await logAudit(req.user.id, 'CREATE_COUPON', `Created coupon ${code}`);
    res.json({ success: true, message: 'Coupon created successfully.' });
  } catch (err) {
    console.error('Admin create coupon error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

app.put('/api/admin/coupons/:id', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  const { code, discount_type, discount_value, expiry_date, is_active } = req.body;

  const pool = getPool();
  try {
    await pool.query(
      `UPDATE coupons 
       SET code = ?, discount_type = ?, discount_value = ?, expiry_date = ?, is_active = ?
       WHERE id = ?`,
      [code, discount_type, discount_value, expiry_date || null, is_active ? 1 : 0, id]
    );
    await logAudit(req.user.id, 'EDIT_COUPON', `Edited coupon record ID: ${id}`);
    res.json({ success: true, message: 'Coupon updated successfully.' });
  } catch (err) {
    console.error('Admin edit coupon error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

app.delete('/api/admin/coupons/:id', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  const pool = getPool();
  try {
    await pool.query('DELETE FROM coupons WHERE id = ?', [id]);
    await logAudit(req.user.id, 'DELETE_COUPON', `Deleted coupon ID: ${id}`);
    res.json({ success: true, message: 'Coupon deleted successfully.' });
  } catch (err) {
    console.error('Admin delete coupon error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// Notifications / Announcements administrative routes
app.get('/api/admin/notifications', authenticateAdmin, async (req, res) => {
  const pool = getPool();
  try {
    const [rows] = await pool.query('SELECT * FROM notifications ORDER BY created_at DESC');
    res.json(rows);
  } catch (err) {
    console.error('Admin notifications fetch error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

app.post('/api/admin/notifications', authenticateAdmin, async (req, res) => {
  const { title, message, type, is_active, target_plan } = req.body;
  if (!title || !message) {
    return res.status(400).json({ error: 'title and message are required.' });
  }

  const pool = getPool();
  try {
    await pool.query(
      `INSERT INTO notifications (title, message, type, is_active, target_plan)
       VALUES (?, ?, ?, ?, ?)`,
      [title, message, type || 'info', is_active ? 1 : 0, target_plan || 'all']
    );
    await logAudit(req.user.id, 'CREATE_NOTIFICATION', `Created notification: ${title}`);
    res.json({ success: true, message: 'Notification created successfully.' });
  } catch (err) {
    console.error('Admin create notification error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

app.put('/api/admin/notifications/:id', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  const { title, message, type, is_active, target_plan } = req.body;

  const pool = getPool();
  try {
    await pool.query(
      `UPDATE notifications 
       SET title = ?, message = ?, type = ?, is_active = ?, target_plan = ?
       WHERE id = ?`,
      [title, message, type, is_active ? 1 : 0, target_plan, id]
    );
    await logAudit(req.user.id, 'EDIT_NOTIFICATION', `Edited notification record ID: ${id}`);
    res.json({ success: true, message: 'Notification updated successfully.' });
  } catch (err) {
    console.error('Admin edit notification error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

app.delete('/api/admin/notifications/:id', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  const pool = getPool();
  try {
    await pool.query('DELETE FROM notifications WHERE id = ?', [id]);
    await logAudit(req.user.id, 'DELETE_NOTIFICATION', `Deleted notification ID: ${id}`);
    res.json({ success: true, message: 'Notification deleted successfully.' });
  } catch (err) {
    console.error('Admin delete notification error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// Support ticket administrative replies and management
app.get('/api/admin/support-tickets', authenticateAdmin, async (req, res) => {
  const pool = getPool();
  try {
    const [rows] = await pool.query(
      `SELECT st.*, u.name as user_name, u.email as user_email
       FROM support_tickets st
       JOIN users u ON st.user_id = u.id
       ORDER BY st.created_at DESC`
    );
    res.json(rows);
  } catch (err) {
    console.error('Admin support tickets fetch error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

app.put('/api/admin/support-tickets/:id', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  const { reply, status } = req.body;

  const pool = getPool();
  try {
    await pool.query(
      'UPDATE support_tickets SET reply = ?, status = ? WHERE id = ?',
      [reply, status, id]
    );
    await logAudit(req.user.id, 'REPLY_TICKET', `Replied to support ticket ID: ${id}. Status set to: ${status}`);
    res.json({ success: true, message: 'Support ticket updated successfully.' });
  } catch (err) {
    console.error('Admin ticket response error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// Feature flags administrative routes
app.get('/api/admin/feature-flags', authenticateAdmin, async (req, res) => {
  const pool = getPool();
  try {
    const [rows] = await pool.query('SELECT * FROM feature_flags');
    res.json(rows);
  } catch (err) {
    console.error('Admin feature flags fetch error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

app.put('/api/admin/feature-flags/:key', authenticateAdmin, async (req, res) => {
  const { key } = req.params;
  const { is_enabled } = req.body;

  const pool = getPool();
  try {
    await pool.query('UPDATE feature_flags SET is_enabled = ? WHERE flag_key = ?', [is_enabled ? 1 : 0, key]);
    await logAudit(req.user.id, 'TOGGLE_FLAG', `Toggled feature flag: ${key} to ${is_enabled ? 'ENABLED' : 'DISABLED'}`);
    res.json({ success: true, message: 'Feature flag updated successfully.' });
  } catch (err) {
    console.error('Admin update feature flag error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// System Settings admin operations
app.get('/api/admin/settings', authenticateAdmin, async (req, res) => {
  const pool = getPool();
  try {
    const [rows] = await pool.query('SELECT * FROM system_settings');
    const settingsObj = {};
    rows.forEach(r => {
      settingsObj[r.settings_key] = r.settings_value;
    });
    res.json(settingsObj);
  } catch (err) {
    console.error('Admin fetch settings error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

app.put('/api/admin/settings', authenticateAdmin, async (req, res) => {
  const settings = req.body; // Key-Value pair payload
  const pool = getPool();
  try {
    for (const key of Object.keys(settings)) {
      await pool.query(
        `INSERT INTO system_settings (settings_key, settings_value)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE settings_value = VALUES(settings_value)`,
        [key, String(settings[key])]
      );
    }
    await logAudit(req.user.id, 'EDIT_SETTINGS', `Updated system configuration settings.`);
    res.json({ success: true, message: 'Settings saved successfully.' });
  } catch (err) {
    console.error('Admin update settings error:', err);
    res.status(500).json({ error: 'Internal server error saving settings.' });
  }
});

// Audit Logs retrieval admin operations
app.get('/api/admin/audit-logs', authenticateAdmin, async (req, res) => {
  const pool = getPool();
  try {
    const [rows] = await pool.query(
      `SELECT al.*, u.name as user_name, u.email as user_email
       FROM audit_logs al
       JOIN users u ON al.user_id = u.id
       ORDER BY al.created_at DESC
       LIMIT 100`
    );
    res.json(rows);
  } catch (err) {
    console.error('Admin fetch audit logs error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// Admin GET all newsletter subscribers
app.get('/api/admin/newsletter-subscribers', authenticateAdmin, async (req, res) => {
  const pool = getPool();
  try {
    const [rows] = await pool.query('SELECT * FROM newsletter_subscribers ORDER BY subscribed_at DESC');
    res.json(rows);
  } catch (err) {
    console.error('Error fetching newsletter subscribers:', err);
    res.status(500).json({ error: 'Internal server error fetching newsletter subscribers.' });
  }
});

// Admin DELETE newsletter subscriber
app.delete('/api/admin/newsletter-subscribers/:id', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  const pool = getPool();
  try {
    await pool.query('DELETE FROM newsletter_subscribers WHERE id = ?', [id]);
    res.json({ success: true, message: 'Subscriber deleted successfully.' });
  } catch (err) {
    console.error('Error deleting newsletter subscriber:', err);
    res.status(505).json({ error: 'Internal server error deleting subscriber.' });
  }
});

// Super Admin analytics reports & KPI Dashboard metrics
app.get('/api/admin/analytics', authenticateAdmin, async (req, res) => {
  const pool = getPool();
  try {
    // 1. Core KPIs
    const [usersCount] = await pool.query('SELECT COUNT(*) as count FROM users');
    const [activeUsers] = await pool.query('SELECT COUNT(DISTINCT user_id) as count FROM login_history WHERE logged_in_at > DATE_SUB(NOW(), INTERVAL 30 DAY)');
    const [activeSubCount] = await pool.query('SELECT COUNT(*) as count FROM user_subscriptions us JOIN subscription_plans sp ON us.plan_id = sp.id WHERE us.status = "active" AND sp.key_name != "free"');
    const [totalRevenue] = await pool.query('SELECT SUM(amount) as total FROM payments WHERE status = "successful"');
    const [totalDocs] = await pool.query('SELECT COUNT(*) as count FROM documents');
    const [totalDownloads] = await pool.query('SELECT COUNT(*) as count FROM download_logs');

    // 2. Revenue grouped by plan
    const [revByPlan] = await pool.query(
      `SELECT sp.name as plan_name, SUM(p.amount) as total
       FROM payments p
       JOIN subscription_plans sp ON p.plan_id = sp.id
       WHERE p.status = 'successful'
       GROUP BY sp.id`
    );

    // 3. User growth metrics by day (last 30 days)
    const [growth] = await pool.query(
      `SELECT DATE(created_at) as date, COUNT(*) as count 
       FROM users 
       GROUP BY date 
       ORDER BY date ASC 
       LIMIT 30`
    );

    // 4. Monthly/Daily revenue metrics (last 12 months)
    const [revTrend] = await pool.query(
      `SELECT DATE_FORMAT(created_at, "%Y-%m") as period, SUM(amount) as revenue
       FROM payments
       WHERE status = 'successful'
       GROUP BY period
       ORDER BY period ASC
       LIMIT 12`
    );

    // 5. Template usage metrics
    const [templateUsage] = await pool.query(
      `SELECT templateId, COUNT(*) as count 
       FROM documents 
       GROUP BY templateId 
       ORDER BY count DESC`
    );

    // 6. Subscription Conversion: plans counts distribution
    const [subConversion] = await pool.query(
      `SELECT sp.name as plan_name, COUNT(*) as count
       FROM user_subscriptions us
       JOIN subscription_plans sp ON us.plan_id = sp.id
       GROUP BY sp.id`
    );

    res.json({
      kpis: {
        totalUsers: usersCount[0].count,
        activeUsers30d: activeUsers[0].count,
        subscriptionsCount: activeSubCount[0].count,
        revenue: totalRevenue[0].total || 0,
        documents: totalDocs[0].count,
        downloads: totalDownloads[0].count
      },
      revenueByPlan: revByPlan,
      userGrowth: growth,
      revenueTrend: revTrend,
      templateUsage: templateUsage,
      subscriptionConversion: subConversion
    });
  } catch (err) {
    console.error('Admin metrics analytic compiler error:', err);
    res.status(500).json({ error: 'Internal server error compiling analytics.' });
  }
});

// Get template version details
app.get('/api/templates/:id/version/:version', async (req, res) => {
  const { id, version } = req.params;
  const pool = getPool();
  try {
    const [versions] = await pool.query(
      'SELECT * FROM template_versions WHERE template_id = ? AND version = ?',
      [id, version]
    );
    if (versions.length === 0) {
      return res.status(404).json({ error: 'Template version not found' });
    }
    const versionData = versions[0];
    
    // Read files
    const htmlFilePath = path.join(process.cwd(), versionData.html_path);
    const cssFilePath = path.join(process.cwd(), versionData.css_path);
    
    const htmlContent = await fs.promises.readFile(htmlFilePath, 'utf8');
    const cssContent = await fs.promises.readFile(cssFilePath, 'utf8');
    
    res.json({
      template_id: id,
      version: version,
      html: htmlContent,
      css: cssContent,
      manifest: typeof versionData.manifest_json === 'string' ? JSON.parse(versionData.manifest_json) : versionData.manifest_json
    });
  } catch (err) {
    console.error('Error fetching template version content:', err);
    res.status(500).json({ error: 'Internal server error fetching template files.' });
  }
});

// Admin template upload payload (combines metadata + files)
app.post('/api/admin/templates/upload', authenticateAdmin, async (req, res) => {
  const { id, name, type, tag, description, is_premium, version, html, css, metadata } = req.body;
  
  if (!id || !name || !type || !version || !html || !css) {
    return res.status(400).json({ error: 'id, name, type, version, html, and css are required.' });
  }

  const pool = getPool();
  try {
    // 1. Create directory structure in public folder
    const targetDir = path.join('public', 'templates', id, version);
    await fs.promises.mkdir(targetDir, { recursive: true });
    
    const htmlPath = path.join(targetDir, 'template.html');
    const cssPath = path.join(targetDir, 'styles.css');
    
    await fs.promises.writeFile(htmlPath, html, 'utf8');
    await fs.promises.writeFile(cssPath, css, 'utf8');
    
    // 2. Insert or update the main template record
    await pool.query(`
      INSERT INTO templates (id, name, type, tag, description, is_premium, layout_type, preview_image)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        name = VALUES(name),
        type = VALUES(type),
        tag = VALUES(tag),
        description = VALUES(description),
        is_premium = VALUES(is_premium),
        layout_type = VALUES(layout_type),
        preview_image = VALUES(preview_image)
    `, [id, name, type, tag || null, description || null, is_premium ? 1 : 0, id, req.body.preview_image || null]);
    
    // 3. Save template version record
    const manifestJson = JSON.stringify(metadata || {});
    const [versionResult] = await pool.query(`
      INSERT INTO template_versions (template_id, version, html_path, css_path, manifest_json, changelog)
      VALUES (?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        html_path = VALUES(html_path),
        css_path = VALUES(css_path),
        manifest_json = VALUES(manifest_json),
        changelog = VALUES(changelog)
    `, [id, version, `public/templates/${id}/${version}/template.html`, `public/templates/${id}/${version}/styles.css`, manifestJson, 'Initial Release']);
    
    const versionId = versionResult.insertId;
    if (versionId) {
      // Set as current version
      await pool.query('UPDATE templates SET current_version_id = ? WHERE id = ?', [versionId, id]);
      
      // Save placeholders if present in metadata
      if (metadata && Array.isArray(metadata.placeholders)) {
        // Clear old ones first
        await pool.query('DELETE FROM template_placeholders WHERE version_id = ?', [versionId]);
        for (const placeholder of metadata.placeholders) {
          await pool.query(
            'INSERT INTO template_placeholders (version_id, placeholder_key, data_type) VALUES (?, ?, ?)',
            [versionId, placeholder, 'string']
          );
        }
      }
    }
    
    await logAudit(req.user.id, 'UPLOAD_TEMPLATE', `Uploaded template ${name} (v${version})`);
    
    res.json({ success: true, message: `Template ${name} (v${version}) uploaded successfully.` });
  } catch (err) {
    console.error('Error uploading template:', err);
    res.status(500).json({ error: 'Internal server error saving template.' });
  }
});

// Log template usage stats
app.post('/api/templates/:id/log-usage', async (req, res) => {
  const { id } = req.params;
  const { action, userId } = req.body;
  const pool = getPool();
  try {
    await pool.query(
      'INSERT INTO template_usage (template_id, user_id, action) VALUES (?, ?, ?)',
      [id, userId || null, action || 'preview']
    );
    res.json({ success: true });
  } catch (err) {
    console.error('Error logging template usage:', err);
    res.status(500).json({ error: 'Internal server error.' });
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

const express = require('express');
const cors = require('cors');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('@prisma/client');
require('dotenv').config();

const prisma = new PrismaClient();
const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: '50mb' })); // Allow large b64 or JSON payloads if needed
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Multer storage setup for hierarchical folders
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    // Expected to pass folder path in req.body.folderPath (e.g. 'Araclar/34ABC123/Evraklar')
    const folderPath = req.body.folderPath || 'Genel';
    const uploadPath = path.join(__dirname, 'uploads', folderPath);
    
    // Create folder if it doesn't exist
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }
    
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    // Keep original name but prepend timestamp for uniqueness
    cb(null, Date.now() + '-' + file.originalname);
  }
});

const upload = multer({ storage: storage });

// Basic test route
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Backend is running' });
});

// File upload route
app.post('/api/upload', upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded' });
  }
  
  const fileUrl = `/uploads/${req.body.folderPath || 'Genel'}/${req.file.filename}`;
  res.json({ message: 'File uploaded successfully', url: fileUrl, path: req.file.path });
});

// --- VEHICLES API ---
app.get('/api/vehicles', async (req, res) => {
  try {
    const vehicles = await prisma.vehicle.findMany({
      orderBy: { createdAt: 'desc' }
    });
    res.json(vehicles);
  } catch (error) {
    res.status(500).json({ error: 'Veriler alınamadı' });
  }
});

app.post('/api/vehicles', async (req, res) => {
  try {
    const newVehicle = await prisma.vehicle.create({
      data: req.body
    });
    res.json(newVehicle);
  } catch (error) {
    res.status(500).json({ error: 'Araç eklenemedi', details: error.message });
  }
});

app.patch('/api/vehicles/:id', async (req, res) => {
  try {
    const updated = await prisma.vehicle.update({
      where: { id: req.params.id },
      data: req.body
    });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Araç güncellenemedi', details: error.message });
  }
});

app.delete('/api/vehicles/:id', async (req, res) => {
  try {
    await prisma.assignment.deleteMany({ where: { vehicleId: req.params.id } });
    await prisma.vehicle.delete({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Araç silinemedi', details: error.message });
  }
});

// --- ASSIGNMENTS API ---
app.get('/api/assignments', async (req, res) => {
  try {
    const assignments = await prisma.assignment.findMany({
      include: { vehicle: true },
      orderBy: { createdAt: 'desc' }
    });
    res.json(assignments);
  } catch (error) {
    res.status(500).json({ error: 'Zimmetler alınamadı' });
  }
});

app.post('/api/assignments', async (req, res) => {
  try {
    const newAssignment = await prisma.assignment.create({
      data: req.body,
      include: { vehicle: true }
    });
    if (req.body.vehicleId) {
      await prisma.vehicle.update({
        where: { id: req.body.vehicleId },
        data: { status: 'Zimmetli', assignedPersonnel: req.body.personnel || null }
      });
    }
    res.json(newAssignment);
  } catch (error) {
    res.status(500).json({ error: 'Zimmet eklenemedi', details: error.message });
  }
});

app.patch('/api/assignments/:id', async (req, res) => {
  try {
    const updated = await prisma.assignment.update({
      where: { id: req.params.id },
      data: req.body,
      include: { vehicle: true }
    });
    if (req.body.status === 'İade Edildi' && updated.vehicleId) {
      await prisma.vehicle.update({
        where: { id: updated.vehicleId },
        data: {
          status: 'Boşta',
          assignedPersonnel: null,
          ...(req.body.endKm ? { currentKm: Number(req.body.endKm) } : {})
        }
      });
    }
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Zimmet güncellenemedi', details: error.message });
  }
});

// --- EXPENSES API ---
app.get('/api/expenses', async (req, res) => {
  try {
    const expenses = await prisma.expense.findMany({
      orderBy: { date: 'desc' }
    });
    res.json(expenses);
  } catch (error) {
    res.status(500).json({ error: 'Masraflar alınamadı' });
  }
});

app.post('/api/expenses', async (req, res) => {
  try {
    const newExpense = await prisma.expense.create({
      data: req.body
    });
    res.json(newExpense);
  } catch (error) {
    res.status(500).json({ error: 'Masraf eklenemedi', details: error.message });
  }
});

app.patch('/api/expenses/:id', async (req, res) => {
  try {
    const updated = await prisma.expense.update({
      where: { id: req.params.id },
      data: req.body
    });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Masraf güncellenemedi', details: error.message });
  }
});

app.delete('/api/expenses/:id', async (req, res) => {
  try {
    await prisma.expense.delete({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Masraf silinemedi', details: error.message });
  }
});

// --- APPROVALS API ---
app.get('/api/approvals', async (req, res) => {
  try {
    const approvals = await prisma.approval.findMany({
      orderBy: { createdAt: 'desc' }
    });
    res.json(approvals);
  } catch (error) {
    res.status(500).json({ error: 'Onay talepleri alınamadı' });
  }
});

app.post('/api/approvals', async (req, res) => {
  try {
    const created = await prisma.approval.create({ data: req.body });
    res.json(created);
  } catch (error) {
    res.status(500).json({ error: 'Onay talebi eklenemedi', details: error.message });
  }
});

app.patch('/api/approvals/:id', async (req, res) => {
  try {
    const updated = await prisma.approval.update({
      where: { id: req.params.id },
      data: req.body
    });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Onay talebi güncellenemedi', details: error.message });
  }
});

// --- ACCIDENTS API ---
app.get('/api/accidents', async (req, res) => {
  try {
    const accidents = await prisma.accident.findMany({
      orderBy: { createdAt: 'desc' }
    });
    res.json(accidents);
  } catch (error) {
    res.status(500).json({ error: 'Kaza kayıtları alınamadı' });
  }
});

app.post('/api/accidents', async (req, res) => {
  try {
    const created = await prisma.accident.create({ data: req.body });
    res.json(created);
  } catch (error) {
    res.status(500).json({ error: 'Kaza kaydı eklenemedi', details: error.message });
  }
});

app.patch('/api/accidents/:id', async (req, res) => {
  try {
    const updated = await prisma.accident.update({
      where: { id: req.params.id },
      data: req.body
    });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Kaza kaydı güncellenemedi', details: error.message });
  }
});

// --- MONTHLY KM API ---
app.get('/api/monthly-km', async (req, res) => {
  try {
    const rows = await prisma.monthlyKm.findMany({
      orderBy: { createdAt: 'desc' }
    });
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: 'KM kayıtları alınamadı' });
  }
});

app.post('/api/monthly-km', async (req, res) => {
  try {
    const created = await prisma.monthlyKm.create({ data: req.body });
    res.json(created);
  } catch (error) {
    res.status(500).json({ error: 'KM kaydı eklenemedi', details: error.message });
  }
});

// Serve built React frontend for single-origin live trial
const distPath = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api') && !req.path.startsWith('/uploads')) {
      return res.sendFile(path.join(distPath, 'index.html'));
    }
    next();
  });
}

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});

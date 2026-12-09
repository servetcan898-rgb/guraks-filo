const express = require('express');
const cors = require('cors');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('@prisma/client');
const {
  DEFAULT_TRIO_URL,
  getTrioConfig,
  getGroupConfig,
  saveGroupConfig,
  fetchVehicleDaySummary,
  trioFetch,
  trioFetchAllPages,
  fetchLiveFromTrio,
  fetchLiveEventsFromTrio,
  extractLocationItem,
  buildSimulatedRoute,
  summarizeRoute,
  normalizePlate,
} = require('./services/trioMobil');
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

// --- TRIO MOBIL GPS & KM TRACKING API ---
app.get('/api/tracking/config', async (req, res) => {
  try {
    const cfg = await getTrioConfig(prisma);
    res.json({
      configured: cfg.configured,
      apiUrl: cfg.apiUrl,
      keyPrefix: cfg.keyPrefix,
      mode: cfg.configured ? 'live' : 'simulation',
    });
  } catch (error) {
    res.status(500).json({ error: 'Trio yapılandırması okunamadı' });
  }
});

app.post('/api/tracking/config', async (req, res) => {
  try {
    const apiKey = String(req.body.apiKey || '').trim();
    const apiUrl = String(req.body.apiUrl || DEFAULT_TRIO_URL).trim().replace(/\/+$/, '');
    if (!apiKey) {
      return res.status(400).json({ error: 'Lütfen geçerli bir Trio Mobil API anahtarı girin.' });
    }

    // Test connection with Trio API before saving
    const testConfig = { apiKey, apiUrl, configured: true };
    const vehiclesResp = await trioFetch(testConfig, '/vehicles', { _page: 1, _perPage: 10 });
    const trioVehicles = Array.isArray(vehiclesResp) ? vehiclesResp : vehiclesResp?.data || [];

    await prisma.integrationSetting.upsert({
      where: { key: 'TRIO_API_KEY' },
      update: { value: apiKey },
      create: { key: 'TRIO_API_KEY', value: apiKey },
    });
    await prisma.integrationSetting.upsert({
      where: { key: 'TRIO_API_URL' },
      update: { value: apiUrl },
      create: { key: 'TRIO_API_URL', value: apiUrl },
    });

    res.json({
      connected: true,
      keyPrefix: `${apiKey.slice(0, 6)}***`,
      trioVehicleCount: trioVehicles.length,
      message: `Trio Mobil bağlantısı doğrulandı (${trioVehicles.length}+ araç algılandı).`,
    });
  } catch (error) {
    res.status(error.status === 401 || error.status === 403 ? 401 : 502).json({
      error: 'Trio Mobil API bağlantısı doğrulanamadı. API anahtarınızı kontrol edin.',
      details: error.message,
    });
  }
});

app.delete('/api/tracking/config', async (req, res) => {
  try {
    await prisma.integrationSetting.deleteMany({
      where: { key: { in: ['TRIO_API_KEY', 'TRIO_API_URL'] } },
    });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Yapılandırma temizlenemedi' });
  }
});

app.get('/api/tracking/live', async (req, res) => {
  try {
    const result = await fetchLiveFromTrio(prisma, req.query.refresh === '1');
    res.json(result);
  } catch (error) {
    res.status(502).json({ error: 'Canlı konum verisi alınamadı', details: error.message });
  }
});

app.get('/api/tracking/events', async (req, res) => {
  try {
    const events = await fetchLiveEventsFromTrio(prisma, req.query.refresh === '1');
    res.json({ events });
  } catch (error) {
    res.status(502).json({ error: 'Canlı hareket akışı alınamadı', details: error.message });
  }
});

// Vehicle info card: local vehicle record + Trio daily summary
app.get('/api/tracking/vehicle/:id/summary', async (req, res) => {
  try {
    const data = await fetchVehicleDaySummary(prisma, req.params.id, req.query.date ? String(req.query.date) : '');
    res.json(data);
  } catch (error) {
    res.status(error.status || 502).json({ error: 'Araç özeti alınamadı', details: error.message });
  }
});

// Custom vehicle groups
app.get('/api/tracking/groups', async (req, res) => {
  try {
    res.json(await getGroupConfig(prisma));
  } catch (error) {
    res.status(500).json({ error: 'Gruplar alınamadı' });
  }
});

app.put('/api/tracking/groups/vehicle/:id', async (req, res) => {
  try {
    const group = String(req.body?.group || '').trim();
    const cfg = await getGroupConfig(prisma);
    if (group) cfg.overrides[req.params.id] = group;
    else delete cfg.overrides[req.params.id];
    await saveGroupConfig(prisma, cfg);
    res.json(cfg);
  } catch (error) {
    res.status(500).json({ error: 'Araç grubu güncellenemedi', details: error.message });
  }
});

app.put('/api/tracking/groups/rename', async (req, res) => {
  try {
    const from = String(req.body?.from || '').trim();
    const to = String(req.body?.to || '').trim();
    if (!from || !to) return res.status(400).json({ error: 'Eski ve yeni grup adı gerekli' });
    const cfg = await getGroupConfig(prisma);
    // Rename Trio-origin groups (including already-renamed ones)
    let matchedTrio = false;
    for (const [orig, renamed] of Object.entries(cfg.renames)) {
      if (renamed === from) {
        cfg.renames[orig] = to;
        matchedTrio = true;
      }
    }
    if (!matchedTrio) cfg.renames[from] = to;
    // Rename manual overrides
    for (const [vid, g] of Object.entries(cfg.overrides)) {
      if (g === from) cfg.overrides[vid] = to;
    }
    await saveGroupConfig(prisma, cfg);
    res.json(cfg);
  } catch (error) {
    res.status(500).json({ error: 'Grup adı değiştirilemedi', details: error.message });
  }
});

app.post('/api/tracking/sync', async (req, res) => {
  try {
    const config = await getTrioConfig(prisma);
    if (!config.configured) {
      const sim = await fetchLiveFromTrio(prisma, true);
      return res.json({
        mode: 'unconfigured',
        syncedCount: sim.vehicles.length,
        message: 'Trio Mobil API anahtarı henüz tanımlı değil.',
      });
    }

    const trioVehicles = await trioFetchAllPages(config, '/vehicles');
    const localVehicles = await prisma.vehicle.findMany();
    const localByPlate = new Map(localVehicles.map((v) => [normalizePlate(v.plate), v]));

    let matchedCount = 0;
    let importedCount = 0;
    const importMissing = req.body?.importMissing !== false;

    for (const tv of trioVehicles) {
      const plate = tv.licensePlate || tv.plate;
      if (!plate) continue;
      const existing = localByPlate.get(normalizePlate(plate));
      if (existing) {
        await prisma.vehicle.update({
          where: { id: existing.id },
          data: {
            trioVehicleId: String(tv._id || tv.id),
            imei: tv.imei || existing.imei,
          },
        });
        matchedCount++;
      } else if (importMissing) {
        const spec = tv.spec || {};
        await prisma.vehicle.create({
          data: {
            plate,
            brand: [spec.make, spec.model].filter(Boolean).join(' ') || 'Trio Araç',
            model: spec.model || '-',
            year: Number(spec.year) || new Date().getFullYear(),
            color: spec.color || null,
            fuelType: spec.fuelType || 'Dizel',
            trioVehicleId: String(tv._id || tv.id),
            imei: tv.imei || null,
            status: 'Boşta',
            isDemo: false,
          },
        });
        importedCount++;
      }
    }

    const liveResult = await fetchLiveFromTrio(prisma, true);
    res.json({
      mode: 'live',
      matchedCount,
      importedCount,
      syncedCount: liveResult.vehicles.length,
      message: `Trio Mobil senkronizasyonu tamamlandı (${matchedCount} eşleşti, ${importedCount} yeni araç eklendi).`,
    });
  } catch (error) {
    res.status(502).json({ error: 'Trio Mobil senkronizasyonu başarısız', details: error.message });
  }
});

app.get('/api/tracking/history', async (req, res) => {
  try {
    const { vehicleId, since, until } = req.query;
    if (!vehicleId) {
      return res.status(400).json({ error: 'vehicleId gerekli' });
    }
    const vehicle = await prisma.vehicle.findUnique({ where: { id: String(vehicleId) } });
    if (!vehicle) {
      return res.status(404).json({ error: 'Araç bulunamadı' });
    }

    const config = await getTrioConfig(prisma);
    if (!config.configured || !vehicle.trioVehicleId) {
      const points = buildSimulatedRoute(vehicle, since, until);
      return res.json({
        mode: 'simulation',
        vehicle: { id: vehicle.id, plate: vehicle.plate, brand: vehicle.brand },
        points,
        summary: summarizeRoute(points),
      });
    }

    const sinceIso = since ? new Date(String(since)).toISOString() : new Date(Date.now() - 4 * 3600 * 1000).toISOString();
    const untilIso = until ? new Date(String(until)).toISOString() : new Date().toISOString();

    const rawHistory = await trioFetch(
      config,
      '/reports/vehicle/locations/history',
      {
        vehicleId: vehicle.trioVehicleId,
        'ts.since': sinceIso,
        'ts.until': untilIso,
        _pull: ['location.address', 'canbus'],
        _sortBy: 'ts',
        _sortOrder: 'ASC',
        _limit: 500,
      },
      { 'X-TRIO-MIN-TS-DIFF': '15' }
    );

    const list = Array.isArray(rawHistory) ? rawHistory : rawHistory?.data || [];
    const points = list
      .map(extractLocationItem)
      .filter((p) => p.lat !== null && p.lon !== null)
      .map((p) => ({
        lat: p.lat,
        lon: p.lon,
        speed: p.speed,
        ignitionOn: p.ignitionOn,
        ts: p.signalAt,
        address: p.address || '',
      }));

    res.json({
      mode: 'live',
      vehicle: { id: vehicle.id, plate: vehicle.plate, brand: vehicle.brand },
      points,
      summary: summarizeRoute(points),
    });
  } catch (error) {
    res.status(502).json({ error: 'Geçmiş rota alınamadı', details: error.message });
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

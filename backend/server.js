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
const {
  DEFAULT_OPET_URL,
  SETTING_KEYS: OPET_SETTING_KEYS,
  saveSettings: saveOpetSettings,
  getOpetConfig,
  checkOpetCredentials,
  getValidToken: getValidOpetToken,
  discoverFleetsAndGroups,
  syncOpetVehicles,
  syncOpetSales,
  updateVehicleRefuelStatus,
  syncOpetInvoices,
  applyContractDiscountToOpetExpenses,
  getInvoiceReconciliation,
} = require('./services/opetOtobil');
const {
  getAuthSecret,
  hashPassword,
  verifyPassword,
  signToken,
  parseAssignedIds,
  sanitizeUser,
  createAuthMiddleware,
  requireAdmin,
  getAllowedScope,
} = require('./services/auth');
const { buildZipBuffer } = require('./utils/zipBuilder');
const {
  getMailReportConfig,
  saveMailReportConfig,
  runDailyFuelReportJob,
  getIgnitionReportConfig,
  saveIgnitionReportConfig,
  runDailyIgnitionReportJob,
  startMailScheduler,
} = require('./services/mailScheduler');
const { extractDriverLicenseInfo } = require('./services/licenseOcr');
const { getSmtpConfig, sendZimmetNotificationEmail } = require('./services/mailer');
const { buildZimmetEmailHtml } = require('./services/zimmetEmail');
require('dotenv').config();

const prisma = new PrismaClient();
const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: '50mb' })); // Allow large b64 or JSON payloads if needed
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

const TR_CHAR_MAP = {
  ğ: 'g', Ğ: 'G', ü: 'u', Ü: 'U', ş: 's', Ş: 'S',
  ı: 'i', İ: 'I', ö: 'o', Ö: 'O', ç: 'c', Ç: 'C',
};

const sanitizeNameToken = (raw) =>
  String(raw || '')
    .replace(/[ğĞüÜşŞıİöÖçÇ]/g, (ch) => TR_CHAR_MAP[ch] || ch)
    .replace(/[^a-zA-Z0-9-]+/g, '_')
    .replace(/^_+|_+$/g, '');

const getTurkeyDateStamp = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());

const sanitizeUploadFolder = (raw) =>
  String(raw || 'Genel')
    .replace(/\\/g, '/')
    .split('/')
    .filter((seg) => seg && seg !== '.' && seg !== '..')
    .join('/') || 'Genel';

// Multer storage setup for hierarchical folders
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const folderPath = sanitizeUploadFolder(req.query.folderPath || req.body.folderPath);
    const uploadPath = path.join(__dirname, 'uploads', folderPath);

    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }

    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    const folderPath = sanitizeUploadFolder(req.query.folderPath || req.body.folderPath);
    const uploadPath = path.join(__dirname, 'uploads', folderPath);
    const ext = (path.extname(file.originalname || '') || '').toLowerCase() || '.bin';
    const dateStamp = getTurkeyDateStamp();
    const plateToken = sanitizeNameToken(req.query.plate || req.body.plate);
    const docToken = sanitizeNameToken(req.query.docName || req.body.docName);

    let stem;
    if (plateToken || docToken) {
      stem = [plateToken, docToken, dateStamp].filter(Boolean).join('_');
    } else {
      const origBase = sanitizeNameToken(path.basename(file.originalname || 'dosya', ext)) || 'dosya';
      stem = `${origBase}_${dateStamp}`;
    }

    let candidate = `${stem}${ext}`;
    let counter = 2;
    while (fs.existsSync(path.join(uploadPath, candidate))) {
      candidate = `${stem}_${counter}${ext}`;
      counter += 1;
    }
    cb(null, candidate);
  }
});

const upload = multer({ storage: storage });
const replaceUpload = multer({ storage: multer.memoryStorage() });

// Basic test route
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Backend is running' });
});

// --- AUTHENTICATION API ---
async function ensureEnvAdmin() {
  const envUser = String(process.env.ADMIN_USERNAME || '').trim().toLowerCase();
  const envPass = String(process.env.ADMIN_PASSWORD || '');
  const envName = String(process.env.ADMIN_NAME || '').trim() || envUser;
  if (envUser.length < 3 || envPass.length < 4) return;
  try {
    const existing = await prisma.user.findUnique({ where: { username: envUser } });
    if (!existing) {
      await prisma.user.create({
        data: {
          username: envUser,
          passwordHash: hashPassword(envPass),
          name: envName,
          role: 'admin',
          assignedVehicleIds: '[]',
          isActive: true,
        },
      });
      console.log(`Env ADMIN_USERNAME ile Tam Yetkili oluşturuldu: @${envUser}`);
    }
  } catch (err) {
    console.error('Env admin oluşturma hatası:', err.message);
  }
}

app.post('/api/auth/login', async (req, res) => {
  try {
    const username = String(req.body?.username || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!username || !password) {
      return res.status(400).json({ error: 'Kullanıcı adı ve şifre zorunludur.' });
    }
    const user = await prisma.user.findUnique({ where: { username } });
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ error: 'Kullanıcı adı veya şifre hatalı.' });
    }
    if (!user.isActive) {
      return res.status(403).json({ error: 'Bu kullanıcı hesabı devre dışı bırakılmış.' });
    }
    const secret = await getAuthSecret(prisma);
    const token = signToken({ uid: user.id, username: user.username, role: user.role }, secret);
    res.json({ token, user: sanitizeUser(user) });
  } catch (error) {
    res.status(500).json({ error: 'Giriş yapılamadı', details: error.message });
  }
});

const requireAuth = createAuthMiddleware(prisma);
app.use('/api', (req, res, next) => {
  if (req.path === '/health' || req.path === '/auth/login') {
    return next();
  }
  return requireAuth(req, res, next);
});

app.get('/api/auth/me', (req, res) => {
  res.json({ user: req.user });
});

const ZIMMET_DEFAULT_CC = 'aracbakim@guraks.com.tr';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Accessible list of registered users/managers for Vehicle Sorumlu selector dropdown
app.get('/api/users/managers', async (req, res) => {
  try {
    const users = await prisma.user.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, username: true, email: true, role: true },
    });
    res.json(users);
  } catch (error) {
    res.status(500).json({ error: 'Sorumlu listesi alınamadı' });
  }
});

// --- USER MANAGEMENT API (Tam Yetkili Only) ---
app.get('/api/users', requireAdmin, async (req, res) => {
  try {
    const users = await prisma.user.findMany({ orderBy: { createdAt: 'desc' } });
    res.json(users.map(sanitizeUser));
  } catch (error) {
    res.status(500).json({ error: 'Kullanıcılar alınamadı' });
  }
});

app.post('/api/users', requireAdmin, async (req, res) => {
  try {
    const username = String(req.body?.username || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const role = req.body?.role === 'admin' ? 'admin' : 'manager';
    const assignedIds = role === 'admin' ? [] : parseAssignedIds(req.body?.assignedVehicleIds);

    if (username.length < 3) {
      return res.status(400).json({ error: 'Kullanıcı adı en az 3 karakter olmalıdır.' });
    }
    if (password.length < 4) {
      return res.status(400).json({ error: 'Şifre en az 4 karakter olmalıdır.' });
    }
    if (!name) {
      return res.status(400).json({ error: 'Ad Soyad zorunludur.' });
    }
    if (!EMAIL_RE.test(email)) {
      return res.status(400).json({ error: 'Geçerli bir e-posta adresi girilmesi zorunludur.' });
    }
    const exists = await prisma.user.findUnique({ where: { username } });
    if (exists) {
      return res.status(409).json({ error: 'Bu kullanıcı adı zaten kullanılıyor.' });
    }

    const created = await prisma.user.create({
      data: {
        username,
        email,
        passwordHash: hashPassword(password),
        name,
        role,
        assignedVehicleIds: JSON.stringify(assignedIds),
        isActive: true,
      },
    });
    res.json(sanitizeUser(created));
  } catch (error) {
    res.status(500).json({ error: 'Kullanıcı oluşturulamadı', details: error.message });
  }
});

app.put('/api/users/:id', requireAdmin, async (req, res) => {
  try {
    const existing = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ error: 'Kullanıcı bulunamadı.' });

    const role = req.body?.role === 'admin' ? 'admin' : req.body?.role === 'manager' ? 'manager' : existing.role;
    const assignedIds = role === 'admin' ? [] : parseAssignedIds(req.body?.assignedVehicleIds ?? existing.assignedVehicleIds);
    const data = {
      name: req.body?.name ? String(req.body.name).trim() : existing.name,
      role,
      assignedVehicleIds: JSON.stringify(assignedIds),
      isActive: typeof req.body?.isActive === 'boolean' ? req.body.isActive : existing.isActive,
    };
    if (req.body?.email !== undefined) {
      const nextEmail = String(req.body.email || '').trim().toLowerCase();
      if (!EMAIL_RE.test(nextEmail)) {
        return res.status(400).json({ error: 'Geçerli bir e-posta adresi giriniz.' });
      }
      data.email = nextEmail;
    }
    if (req.body?.username) {
      const nextUsername = String(req.body.username).trim().toLowerCase();
      if (nextUsername.length < 3) return res.status(400).json({ error: 'Kullanıcı adı en az 3 karakter olmalıdır.' });
      if (nextUsername !== existing.username) {
        const dup = await prisma.user.findUnique({ where: { username: nextUsername } });
        if (dup) return res.status(409).json({ error: 'Bu kullanıcı adı zaten kullanılıyor.' });
      }
      data.username = nextUsername;
    }
    if (req.body?.password && String(req.body.password).length > 0) {
      if (String(req.body.password).length < 4) return res.status(400).json({ error: 'Şifre en az 4 karakter olmalıdır.' });
      data.passwordHash = hashPassword(String(req.body.password));
    }

    const updated = await prisma.user.update({ where: { id: req.params.id }, data });
    res.json(sanitizeUser(updated));
  } catch (error) {
    res.status(500).json({ error: 'Kullanıcı güncellenemedi', details: error.message });
  }
});

app.delete('/api/users/:id', requireAdmin, async (req, res) => {
  try {
    if (req.params.id === req.user.id) {
      return res.status(400).json({ error: 'Kendi aktif yönetici hesabınızı silemezsiniz.' });
    }
    await prisma.user.delete({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Kullanıcı silinemedi', details: error.message });
  }
});

// File upload route
app.post('/api/upload', upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded' });
  }
  const folderPath = sanitizeUploadFolder(req.query.folderPath || req.body.folderPath);
  const fileUrl = `/uploads/${folderPath}/${req.file.filename}`;
  res.json({ message: 'File uploaded successfully', url: fileUrl, path: req.file.path });
});

// Overwrite an existing uploaded image/file in place (used after rotating images)
app.post('/api/upload/replace', requireAdmin, replaceUpload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Dosya yüklenmedi.' });
  }
  const rawTarget = String(req.query.targetUrl || req.body.targetUrl || '').split('?')[0].trim();
  if (!rawTarget.startsWith('/uploads/')) {
    return res.status(400).json({ error: 'Geçersiz dosya yolu.' });
  }
  const uploadsRoot = path.resolve(__dirname, 'uploads');
  const relPath = decodeURIComponent(rawTarget.slice('/uploads/'.length)).replace(/\\/g, '/');
  const resolvedTarget = path.resolve(uploadsRoot, relPath);
  if (!resolvedTarget.startsWith(uploadsRoot + path.sep) || !fs.existsSync(resolvedTarget)) {
    return res.status(404).json({ error: 'Güncellenecek dosya bulunamadı.' });
  }
  fs.writeFileSync(resolvedTarget, req.file.buffer);
  res.json({ success: true, url: rawTarget });
});

const PASSIVE_VEHICLE_STATUSES = new Set(['Satıldı', 'İade Edildi', 'Pert']);
const comparePlates = (a, b) =>
  String(a || '').localeCompare(String(b || ''), 'tr-TR', { sensitivity: 'base' });

// --- VEHICLES API ---
app.get('/api/vehicles', async (req, res) => {
  try {
    const scope = await getAllowedScope(prisma, req.user);
    const vehicles = await prisma.vehicle.findMany({
      where: scope ? { id: { in: Array.from(scope.idSet) } } : undefined,
      orderBy: { plate: 'asc' }
    });
    vehicles.sort((a, b) => comparePlates(a.plate, b.plate));
    res.json(vehicles);
  } catch (error) {
    res.status(500).json({ error: 'Veriler alınamadı' });
  }
});

app.post('/api/vehicles', requireAdmin, async (req, res) => {
  try {
    const newVehicle = await prisma.vehicle.create({
      data: req.body
    });
    res.json(newVehicle);
  } catch (error) {
    res.status(500).json({ error: 'Araç eklenemedi', details: error.message });
  }
});

app.patch('/api/vehicles/:id', requireAdmin, async (req, res) => {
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

app.delete('/api/vehicles/:id', requireAdmin, async (req, res) => {
  try {
    await prisma.assignment.deleteMany({ where: { vehicleId: req.params.id } });
    await prisma.vehicle.delete({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Araç silinemedi', details: error.message });
  }
});

// --- ASSIGNMENTS API ---
async function generateNextFormNo() {
  const year = new Date().getFullYear();
  const prefix = `ZMT-${year}-`;
  const existing = await prisma.assignment.findMany({
    where: { formNo: { startsWith: prefix } },
    select: { formNo: true }
  });
  let maxSeq = existing.length;
  for (const row of existing) {
    const tail = Number(String(row.formNo || '').replace(prefix, ''));
    if (Number.isFinite(tail) && tail > maxSeq) maxSeq = tail;
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

function mapSeasonToVehicleTireType(season) {
  if (season === 'Yaz') return 'Yaz Lastiği';
  if (season === 'Kış') return 'Kış Lastiği';
  if (season === '4M') return '4 Mevsim';
  return undefined;
}

app.get('/api/assignments/next-form-no', async (req, res) => {
  try {
    const formNo = await generateNextFormNo();
    res.json({ formNo });
  } catch (error) {
    res.status(500).json({ error: 'Form numarası üretilemedi', details: error.message });
  }
});

app.post('/api/assignments/parse-license', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Ehliyet fotoğrafı yüklenmedi.' });
    }
    const folderPath = sanitizeUploadFolder(req.query.folderPath || req.body.folderPath);
    const urlPath = folderPath ? `/uploads/${folderPath}/${req.file.filename}` : `/uploads/${req.file.filename}`;
    const ocr = await extractDriverLicenseInfo(req.file.path);
    res.json({
      success: true,
      url: urlPath,
      filename: req.file.filename,
      ocr
    });
  } catch (error) {
    res.status(500).json({ error: 'Ehliyet okuma sırasında hata oluştu.', details: error.message });
  }
});

app.get('/api/assignments', async (req, res) => {
  try {
    const scope = await getAllowedScope(prisma, req.user);
    const requestedVehicleId = req.query.vehicleId ? String(req.query.vehicleId) : null;
    if (requestedVehicleId && scope && !scope.idSet.has(requestedVehicleId)) {
      return res.json([]);
    }
    const whereClause = requestedVehicleId
      ? { vehicleId: requestedVehicleId }
      : scope
        ? { vehicleId: { in: Array.from(scope.idSet) } }
        : undefined;
    const assignments = await prisma.assignment.findMany({
      where: whereClause,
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
    const { vehiclePhotoUrls, formNo: _ignoredClientFormNo, ...rawData } = req.body;
    const assignmentData = {
      ...rawData,
      createdByUserId: req.user?.id || null,
      receiverEmail: rawData.receiverEmail ? String(rawData.receiverEmail).trim().toLowerCase() : null,
      // Always generate Form No server-side; client tampering is ignored
      formNo: await generateNextFormNo(),
    };
    const scope = await getAllowedScope(prisma, req.user);
    if (scope && (!assignmentData.vehicleId || !scope.idSet.has(String(assignmentData.vehicleId)))) {
      return res.status(403).json({
        error: 'Yalnızca sorumlusu olduğunuz araçlara zimmet işlemi yapabilirsiniz.',
      });
    }
    if (assignmentData.delivererSignature && !assignmentData.delivererSignedAt) {
      assignmentData.delivererSignedAt = new Date();
    }
    if (assignmentData.receiverSignature && !assignmentData.receiverSignedAt) {
      assignmentData.receiverSignedAt = new Date();
    }
    if (assignmentData.vehicleId) {
      const targetVehicle = await prisma.vehicle.findUnique({ where: { id: assignmentData.vehicleId } });
      if (targetVehicle && PASSIVE_VEHICLE_STATUSES.has(targetVehicle.status)) {
        return res.status(400).json({
          error: `${targetVehicle.status} durumundaki araç için zimmet kaydı oluşturulamaz.`,
        });
      }
    }
    const newAssignment = await prisma.assignment.create({
      data: assignmentData,
      include: { vehicle: true }
    });
    if (assignmentData.vehicleId) {
      const normalizedPhotoUrls = Array.isArray(vehiclePhotoUrls)
        ? vehiclePhotoUrls.filter((u) => typeof u === 'string' && u.length > 0)
        : [];
      const mappedTire = mapSeasonToVehicleTireType(assignmentData.tireSeason);
      const isReturnOp = assignmentData.operationType === 'İade' || assignmentData.status === 'İade Edildi';
      await prisma.vehicle.update({
        where: { id: assignmentData.vehicleId },
        data: {
          status: isReturnOp ? 'Boşta' : 'Zimmetli',
          assignedPersonnel: isReturnOp ? null : (assignmentData.personnel || null),
          ...(assignmentData.startKm ? { currentKm: Number(assignmentData.startKm) } : {}),
          ...(mappedTire ? { tireType: mappedTire } : {}),
          ...(normalizedPhotoUrls.length > 0 ? { photoUrls: JSON.stringify(normalizedPhotoUrls) } : {})
        }
      });
    }

    // Automatic Zimmet Notification Email (To: Creator/Sorumlu + Optional Receiver Email, CC: aracbakim@guraks.com.tr)
    let mailStatus = { sent: false, to: '', cc: ZIMMET_DEFAULT_CC, error: null };
    try {
      const creatorRecord = req.user?.id
        ? await prisma.user.findUnique({ where: { id: req.user.id }, select: { email: true, name: true } })
        : null;
      let creatorEmail = creatorRecord?.email && EMAIL_RE.test(creatorRecord.email) ? creatorRecord.email.trim().toLowerCase() : '';
      if (!creatorEmail && newAssignment.vehicle?.manager) {
        const allUsers = await prisma.user.findMany({ where: { isActive: true }, select: { name: true, email: true } });
        const mgrMatch = allUsers.find(
          (u) => u.email && EMAIL_RE.test(u.email) && u.name.trim().toLocaleLowerCase('tr-TR') === String(newAssignment.vehicle.manager).trim().toLocaleLowerCase('tr-TR')
        );
        if (mgrMatch) creatorEmail = mgrMatch.email.trim().toLowerCase();
      }
      const receiverEmail =
        newAssignment.receiverEmail && EMAIL_RE.test(newAssignment.receiverEmail)
          ? newAssignment.receiverEmail.trim().toLowerCase()
          : '';
      const toList = Array.from(new Set([creatorEmail, receiverEmail].filter(Boolean)));
      const effectiveTo = toList.length > 0 ? toList.join(', ') : ZIMMET_DEFAULT_CC;
      const effectiveCc = toList.length > 0 ? ZIMMET_DEFAULT_CC : '';

      const mailRes = await sendZimmetNotificationEmail({
        prisma,
        to: effectiveTo,
        cc: effectiveCc,
        assignment: newAssignment,
      });
      mailStatus = { sent: true, to: mailRes.to, cc: mailRes.cc, filename: mailRes.filename, error: null };
    } catch (mailErr) {
      console.error('[ZimmetMail] Otomatik zimmet maili gönderilemedi:', mailErr.message);
      mailStatus = { sent: false, to: '', cc: ZIMMET_DEFAULT_CC, error: mailErr.message };
    }

    res.json({ ...newAssignment, mailStatus });
  } catch (error) {
    res.status(500).json({ error: 'Zimmet eklenemedi', details: error.message });
  }
});

app.patch('/api/assignments/:id', async (req, res) => {
  try {
    const existing = await prisma.assignment.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      return res.status(404).json({ error: 'Zimmet kaydı bulunamadı.' });
    }
    const scope = await getAllowedScope(prisma, req.user);
    if (scope && !scope.idSet.has(String(existing.vehicleId))) {
      return res.status(403).json({
        error: 'Yalnızca sorumlusu olduğunuz araçların zimmet kaydını güncelleyebilirsiniz.',
      });
    }
    const { vehiclePhotoUrls, formNo: _ignoredFormNo, ...rawUpdate } = req.body;
    const assignmentUpdateData = { ...rawUpdate };
    if (assignmentUpdateData.delivererSignature && !assignmentUpdateData.delivererSignedAt) {
      assignmentUpdateData.delivererSignedAt = new Date();
    }
    if (assignmentUpdateData.receiverSignature && !assignmentUpdateData.receiverSignedAt) {
      assignmentUpdateData.receiverSignedAt = new Date();
    }
    const updated = await prisma.assignment.update({
      where: { id: req.params.id },
      data: assignmentUpdateData,
      include: { vehicle: true }
    });
    if (updated.vehicleId) {
      const normalizedPhotoUrls = Array.isArray(vehiclePhotoUrls)
        ? vehiclePhotoUrls.filter((u) => typeof u === 'string' && u.length > 0)
        : [];
      const vehiclePatch = {};
      if (assignmentUpdateData.status === 'İade Edildi') {
        vehiclePatch.status = 'Boşta';
        vehiclePatch.assignedPersonnel = null;
        if (assignmentUpdateData.endKm) {
          vehiclePatch.currentKm = Number(assignmentUpdateData.endKm);
        }
      }
      const mappedTire = mapSeasonToVehicleTireType(assignmentUpdateData.tireSeason);
      if (mappedTire) vehiclePatch.tireType = mappedTire;
      if (normalizedPhotoUrls.length > 0) {
        vehiclePatch.photoUrls = JSON.stringify(normalizedPhotoUrls);
      }
      if (Object.keys(vehiclePatch).length > 0) {
        await prisma.vehicle.update({
          where: { id: updated.vehicleId },
          data: vehiclePatch
        });
      }
    }
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Zimmet güncellenemedi', details: error.message });
  }
});

app.delete('/api/assignments/:id', requireAdmin, async (req, res) => {
  try {
    const existing = await prisma.assignment.findUnique({
      where: { id: req.params.id },
      include: { vehicle: true },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Zimmet kaydı bulunamadı.' });
    }

    const removedUrls = new Set();
    [existing.damageImage, existing.interiorDamageImage, existing.driverLicenseUrl, existing.delivererSignature, existing.receiverSignature].forEach((u) => {
      if (u) removedUrls.add(String(u));
    });
    try {
      const pMap = JSON.parse(existing.photoChecklistData || '{}');
      Object.values(pMap).forEach((arr) => {
        if (Array.isArray(arr)) arr.forEach((p) => p?.url && removedUrls.add(String(p.url)));
      });
    } catch {
      // ignore
    }
    try {
      const exList = JSON.parse(existing.extraPhotosData || '[]');
      if (Array.isArray(exList)) exList.forEach((p) => p?.url && removedUrls.add(String(p.url)));
    } catch {
      // ignore
    }

    await prisma.assignment.delete({ where: { id: existing.id } });

    if (existing.vehicleId && existing.vehicle) {
      const vehiclePatch = {};
      if (!PASSIVE_VEHICLE_STATUSES.has(existing.vehicle.status)) {
        const remainingActive = await prisma.assignment.findFirst({
          where: { vehicleId: existing.vehicleId, status: 'Aktif' },
          orderBy: { createdAt: 'desc' },
        });
        if (remainingActive) {
          vehiclePatch.status = 'Zimmetli';
          vehiclePatch.assignedPersonnel = remainingActive.personnel || null;
        } else if (existing.status === 'Aktif' || existing.vehicle.status === 'Zimmetli') {
          vehiclePatch.status = 'Boşta';
          vehiclePatch.assignedPersonnel = null;
        }
      }
      try {
        const currentPhotos = JSON.parse(existing.vehicle.photoUrls || '[]');
        if (Array.isArray(currentPhotos) && removedUrls.size > 0) {
          const filtered = currentPhotos.filter((u) => !removedUrls.has(String(u)));
          if (filtered.length !== currentPhotos.length) {
            vehiclePatch.photoUrls = JSON.stringify(filtered);
          }
        }
      } catch {
        // ignore
      }
      if (Object.keys(vehiclePatch).length > 0) {
        await prisma.vehicle.update({ where: { id: existing.vehicleId }, data: vehiclePatch });
      }
    }

    // Safely clean archive folder for this deleted Zimmet if it lives inside uploads/**/Zimmetler/*
    if (existing.photoArchiveFolder && String(existing.photoArchiveFolder).includes('/Zimmetler/')) {
      const rel = String(existing.photoArchiveFolder).replace(/^\/+/, '');
      const uploadsRoot = path.resolve(__dirname, 'uploads');
      const targetDir = path.resolve(uploadsRoot, rel);
      if (targetDir.startsWith(uploadsRoot + path.sep) && fs.existsSync(targetDir)) {
        fs.rmSync(targetDir, { recursive: true, force: true });
      }
    }

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Zimmet silinemedi', details: error.message });
  }
});

// --- EXPENSES API ---
app.get('/api/expenses', async (req, res) => {
  try {
    const scope = await getAllowedScope(prisma, req.user);
    const expenses = await prisma.expense.findMany({
      where: scope
        ? { OR: [{ vehicleId: { in: Array.from(scope.idSet) } }, { plate: { in: Array.from(scope.plateSet) } }] }
        : undefined,
      orderBy: { date: 'desc' }
    });
    res.json(expenses);
  } catch (error) {
    res.status(500).json({ error: 'Masraflar alınamadı' });
  }
});

app.post('/api/expenses', async (req, res) => {
  try {
    const scope = await getAllowedScope(prisma, req.user);
    const payload = { ...req.body };
    if (scope) {
      const ok = (payload.vehicleId && scope.idSet.has(payload.vehicleId)) || (payload.plate && scope.plateSet.has(payload.plate));
      if (!ok) {
        return res.status(403).json({ error: 'Sadece yetkili olduğunuz araçlar için talep girebilirsiniz.' });
      }
      // Managers cannot self-approve or mark paid; requests always start pending approval
      payload.status = 'Onay Bekliyor';
    }
    const newExpense = await prisma.expense.create({
      data: payload
    });
    res.json(newExpense);
  } catch (error) {
    res.status(500).json({ error: 'Masraf eklenemedi', details: error.message });
  }
});

app.patch('/api/expenses/:id', requireAdmin, async (req, res) => {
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

app.delete('/api/expenses/:id', requireAdmin, async (req, res) => {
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
    const scope = await getAllowedScope(prisma, req.user);
    const approvals = await prisma.approval.findMany({
      where: scope ? { plate: { in: Array.from(scope.plateSet) } } : undefined,
      orderBy: { createdAt: 'desc' }
    });
    res.json(approvals);
  } catch (error) {
    res.status(500).json({ error: 'Onay talepleri alınamadı' });
  }
});

app.post('/api/approvals', async (req, res) => {
  try {
    const scope = await getAllowedScope(prisma, req.user);
    const payload = { ...req.body };
    if (scope) {
      if (!payload.plate || !scope.plateSet.has(payload.plate)) {
        return res.status(403).json({ error: 'Sadece yetkili olduğunuz araçlar için talep oluşturabilirsiniz.' });
      }
      payload.status = 'Onay Bekliyor';
    }
    if (payload.plate) {
      const targetVehicle = await prisma.vehicle.findUnique({ where: { plate: payload.plate } });
      if (targetVehicle && PASSIVE_VEHICLE_STATUSES.has(targetVehicle.status)) {
        return res.status(400).json({
          error: `${targetVehicle.status} durumundaki araç için belge veya proforma talebi oluşturulamaz.`,
        });
      }
    }
    const created = await prisma.approval.create({ data: payload });
    res.json(created);
  } catch (error) {
    res.status(500).json({ error: 'Onay talebi eklenemedi', details: error.message });
  }
});

app.patch('/api/approvals/:id', requireAdmin, async (req, res) => {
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
    const scope = await getAllowedScope(prisma, req.user);
    const accidents = await prisma.accident.findMany({
      where: scope ? { plate: { in: Array.from(scope.plateSet) } } : undefined,
      orderBy: { createdAt: 'desc' }
    });
    res.json(accidents);
  } catch (error) {
    res.status(500).json({ error: 'Kaza kayıtları alınamadı' });
  }
});

app.post('/api/accidents', async (req, res) => {
  try {
    const scope = await getAllowedScope(prisma, req.user);
    const payload = { ...req.body };
    if (scope) {
      if (!payload.plate || !scope.plateSet.has(payload.plate)) {
        return res.status(403).json({ error: 'Sadece yetkili olduğunuz araçlar için hasar kaydı açabilirsiniz.' });
      }
      payload.status = 'Tutanak Bekleniyor';
    }
    const created = await prisma.accident.create({ data: payload });
    res.json(created);
  } catch (error) {
    res.status(500).json({ error: 'Kaza kaydı eklenemedi', details: error.message });
  }
});

app.patch('/api/accidents/:id', requireAdmin, async (req, res) => {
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
    const scope = await getAllowedScope(prisma, req.user);
    const rows = await prisma.monthlyKm.findMany({
      where: scope ? { plate: { in: Array.from(scope.plateSet) } } : undefined,
      orderBy: { createdAt: 'desc' }
    });
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: 'KM kayıtları alınamadı' });
  }
});

app.post('/api/monthly-km', requireAdmin, async (req, res) => {
  try {
    const created = await prisma.monthlyKm.create({ data: req.body });
    res.json(created);
  } catch (error) {
    res.status(500).json({ error: 'KM kaydı eklenemedi', details: error.message });
  }
});

// --- TRIO MOBIL GPS & KM TRACKING API ---
app.get('/api/tracking/config', requireAdmin, async (req, res) => {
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

app.post('/api/tracking/config', requireAdmin, async (req, res) => {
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

app.delete('/api/tracking/config', requireAdmin, async (req, res) => {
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
    const scope = await getAllowedScope(prisma, req.user);
    const result = await fetchLiveFromTrio(prisma, req.query.refresh === '1');
    if (scope) {
      return res.json({
        ...result,
        vehicles: (result.vehicles || []).filter((v) => scope.idSet.has(v.vehicleId)),
        unmatchedTrioCount: 0,
      });
    }
    res.json(result);
  } catch (error) {
    res.status(502).json({ error: 'Canlı konum verisi alınamadı', details: error.message });
  }
});

app.get('/api/tracking/events', async (req, res) => {
  try {
    const scope = await getAllowedScope(prisma, req.user);
    const events = await fetchLiveEventsFromTrio(prisma, req.query.refresh === '1');
    if (scope) {
      return res.json({
        events: events.filter((ev) => (ev.vehicleId && scope.idSet.has(ev.vehicleId)) || (ev.plate && scope.plateSet.has(ev.plate))),
      });
    }
    res.json({ events });
  } catch (error) {
    res.status(502).json({ error: 'Canlı hareket akışı alınamadı', details: error.message });
  }
});

// Vehicle info card: local vehicle record + Trio daily summary
app.get('/api/tracking/vehicle/:id/summary', async (req, res) => {
  try {
    const scope = await getAllowedScope(prisma, req.user);
    if (scope && !scope.idSet.has(req.params.id)) {
      return res.status(403).json({ error: 'Bu araca erişim yetkiniz yok.' });
    }
    const data = await fetchVehicleDaySummary(prisma, req.params.id, req.query.date ? String(req.query.date) : '');
    res.json(data);
  } catch (error) {
    res.status(error.status || 502).json({ error: 'Araç özeti alınamadı', details: error.message });
  }
});

// Custom vehicle groups
app.get('/api/tracking/groups', requireAdmin, async (req, res) => {
  try {
    res.json(await getGroupConfig(prisma));
  } catch (error) {
    res.status(500).json({ error: 'Gruplar alınamadı' });
  }
});

app.put('/api/tracking/groups/vehicle/:id', requireAdmin, async (req, res) => {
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

app.put('/api/tracking/groups/rename', requireAdmin, async (req, res) => {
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

app.post('/api/tracking/sync', requireAdmin, async (req, res) => {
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
    const scope = await getAllowedScope(prisma, req.user);
    if (scope && !scope.idSet.has(String(vehicleId))) {
      return res.status(403).json({ error: 'Bu aracın rotasına erişim yetkiniz yok.' });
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

// --- OPET OTOBIL WEB SERVICE API ---
app.get('/api/opet/config', async (req, res) => {
  try {
    const cfg = await getOpetConfig(prisma);
    if (req.user?.role !== 'admin') {
      return res.json({
        configured: cfg.configured,
        lastSyncAt: cfg.lastSyncAt,
      });
    }
    const tokenActive = Boolean(cfg.tokenKey && Date.now() < cfg.tokenExpiresAt);
    res.json({
      configured: cfg.configured,
      apiUrl: cfg.apiUrl,
      username: cfg.username,
      hasPassword: Boolean(cfg.password),
      roleType: cfg.roleType,
      customerCode: cfg.customerCode,
      fleetCode: cfg.fleetCode,
      groupId: cfg.groupId,
      discountRate: cfg.discountRate,
      discoveredFleets: cfg.discoveredFleets,
      discoveredGroups: cfg.discoveredGroups,
      tokenActive,
      tokenExpiresAt: cfg.tokenExpiresAt || null,
      lastLoginAt: cfg.lastLoginAt || null,
      lastSyncAt: cfg.lastSyncAt,
    });
  } catch (error) {
    res.status(500).json({ error: 'Opet yapılandırması okunamadı', details: error.message });
  }
});

app.post('/api/opet/config', requireAdmin, async (req, res) => {
  try {
    const existing = await getOpetConfig(prisma);
    const apiUrl = String(req.body?.apiUrl || existing.apiUrl || DEFAULT_OPET_URL).trim();
    const username = String(req.body?.username || existing.username || '').trim();
    const rawPass = String(req.body?.password || '');
    const password = rawPass && rawPass !== '********' ? rawPass : existing.password;
    const roleType = ['fleet', 'customer', 'group'].includes(req.body?.roleType)
      ? req.body.roleType
      : existing.roleType || 'fleet';
    const customerCode = String(req.body?.customerCode ?? existing.customerCode ?? '').trim();
    const fleetCode = String(req.body?.fleetCode ?? existing.fleetCode ?? '').trim();
    const groupId = String(req.body?.groupId ?? existing.groupId ?? '0').trim() || '0';
    const discountRate = req.body?.discountRate !== undefined
      ? Math.max(0, Math.min(100, Number(String(req.body.discountRate).replace(',', '.')) || 0))
      : existing.discountRate;

    if (!username || !password) {
      return res.status(400).json({ error: 'Opet kullanıcı adı ve şifre zorunludur.' });
    }

    // Try CheckState first (avoids consuming Login 30-min cooldown if creds are clearly invalid),
    // but fall back to Login if CheckState rejects (some portal accounts only authenticate via Login).
    let checkStateErr = null;
    try {
      await checkOpetCredentials(apiUrl, username, password);
    } catch (e) {
      checkStateErr = e;
    }

    const credentialsChanged = username !== existing.username || password !== existing.password;
    await saveOpetSettings(prisma, {
      OPET_API_URL: apiUrl,
      OPET_USERNAME: username,
      OPET_PASSWORD: password,
      OPET_ROLE_TYPE: roleType,
      OPET_CUSTOMER_CODE: customerCode,
      OPET_FLEET_CODE: fleetCode,
      OPET_GROUP_ID: groupId,
      OPET_DISCOUNT_RATE: discountRate,
      ...(credentialsChanged ? { OPET_TOKEN_KEY: null, OPET_TOKEN_EXPIRES_AT: null } : {}),
    });

    const updatedCfg = await getOpetConfig(prisma);
    let tokenKey;
    try {
      tokenKey = await getValidOpetToken(prisma, updatedCfg, credentialsChanged);
    } catch (loginErr) {
      if (credentialsChanged) {
        await saveOpetSettings(prisma, {
          OPET_USERNAME: existing.username || null,
          OPET_PASSWORD: existing.password || null,
          OPET_TOKEN_KEY: existing.tokenKey || null,
          OPET_TOKEN_EXPIRES_AT: existing.tokenExpiresAt || null,
        });
      }
      const errMsg = loginErr?.message || checkStateErr?.message || 'Opet Otobil girişi başarısız.';
      const err = new Error(errMsg);
      err.status = loginErr?.status || 400;
      throw err;
    }
    const discovered = await discoverFleetsAndGroups(prisma, tokenKey, updatedCfg);
    if (discountRate !== existing.discountRate) {
      await applyContractDiscountToOpetExpenses(prisma, discountRate);
    }

    res.json({
      connected: true,
      fleets: discovered.fleets,
      groups: discovered.groups,
      activeFleetCode: discovered.activeFleetCode,
      message: `Opet Otobil bağlantısı doğrulandı${discovered.fleets.length ? ` (${discovered.fleets.length} filo bulundu)` : ''}.`,
    });
  } catch (error) {
    const status = error.status === 401 ? 400 : (error.status || 502);
    res.status(status).json({
      error: error.message || 'Opet Otobil bağlantısı doğrulanamadı.',
    });
  }
});

app.delete('/api/opet/config', requireAdmin, async (req, res) => {
  try {
    await prisma.integrationSetting.deleteMany({
      where: { key: { in: OPET_SETTING_KEYS } },
    });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Opet yapılandırması temizlenemedi' });
  }
});

app.post('/api/opet/vehicles/sync', requireAdmin, async (req, res) => {
  try {
    const result = await syncOpetVehicles(prisma, {
      importMissing: Boolean(req.body?.importMissing),
    });
    res.json({
      ...result,
      message: `Opet araç eşitleme tamamlandı (${result.matchedCount} eşleşti, ${result.importedCount} yeni eklendi).`,
    });
  } catch (error) {
    res.status(error.status || 502).json({ error: error.message || 'Opet araç eşitlemesi başarısız.' });
  }
});

app.post('/api/opet/sync', requireAdmin, async (req, res) => {
  try {
    const { fromDate, toDate, importMissingVehicles } = req.body || {};
    const result = await syncOpetSales(prisma, {
      fromDate,
      toDate,
      syncVehiclesFirst: true,
      importMissingVehicles: Boolean(importMissingVehicles),
    });
    res.json({
      ...result,
      message: `Opet eşitleme tamamlandı: ${result.importedCount} yeni yakıt fişi eklendi, ${result.updatedCount} fiş güncellendi.`,
    });
  } catch (error) {
    res.status(error.status || 502).json({ error: error.message || 'Opet yakıt fişi senkronizasyonu başarısız.' });
  }
});

app.post('/api/opet/vehicles/:id/refuel', requireAdmin, async (req, res) => {
  try {
    const canRefuel = Boolean(req.body?.canRefuel);
    const description = String(req.body?.description || '').trim();
    const result = await updateVehicleRefuelStatus(prisma, req.params.id, canRefuel, description);
    res.json(result);
  } catch (error) {
    const status = error.status === 401 ? 400 : (error.status || 502);
    res.status(status).json({ error: error.message || 'Opet yakıt durumu güncellenemedi.' });
  }
});

app.get('/api/opet/invoices', requireAdmin, async (req, res) => {
  try {
    const invoices = await getInvoiceReconciliation(prisma);
    res.json(invoices);
  } catch (error) {
    res.status(500).json({ error: 'Opet faturaları yüklenemedi', details: error.message });
  }
});

app.put('/api/opet/discount-rate', requireAdmin, async (req, res) => {
  try {
    const raw = String(req.body?.discountRate ?? '0').replace(',', '.');
    const rate = Math.max(0, Math.min(100, Number(raw) || 0));
    await saveOpetSettings(prisma, { OPET_DISCOUNT_RATE: rate });
    const applyRes = await applyContractDiscountToOpetExpenses(prisma, rate);
    const invoices = await getInvoiceReconciliation(prisma);
    res.json({
      discountRate: rate,
      updatedExpenses: applyRes.updatedCount,
      invoices,
      message: rate > 0
        ? `Anlaşmalı iskonto oranı %${rate} olarak uygulandı (${applyRes.updatedCount} fiş güncellendi).`
        : 'Anlaşmalı iskonto oranı sıfırlandı.',
    });
  } catch (error) {
    res.status(500).json({ error: 'İskonto oranı güncellenemedi', details: error.message });
  }
});

app.post('/api/opet/invoices/sync', requireAdmin, async (req, res) => {
  try {
    const year = Number(req.body?.year) || new Date().getFullYear();
    const syncRes = await syncOpetInvoices(prisma, { year });
    const invoices = await getInvoiceReconciliation(prisma);
    res.json({
      ...syncRes,
      invoices,
      message:
        syncRes.importedCount === 0 && syncRes.updatedCount === 0 && syncRes.minDate
          ? `${syncRes.minDate} ve sonrası için henüz kesilmiş yeni Opet faturası bulunamadı (${syncRes.skippedBeforeMinDate || 0} önceki dönem faturası arşiv kuralı gereği hariç tutuldu).`
          : `${year} yılı Opet faturaları güncellendi (${syncRes.importedCount} yeni, ${syncRes.updatedCount} güncel).`,
    });
  } catch (error) {
    res.status(error.status || 502).json({ error: error.message || 'Opet faturaları çekilemedi.' });
  }
});

app.patch('/api/opet/invoices/:id', requireAdmin, async (req, res) => {
  try {
    const data = {};
    if (req.body?.reconciledStatus !== undefined) data.reconciledStatus = String(req.body.reconciledStatus);
    if (req.body?.reconciledNote !== undefined) data.reconciledNote = String(req.body.reconciledNote);
    if (req.body?.invoicePeriodNr !== undefined) data.invoicePeriodNr = String(req.body.invoicePeriodNr);
    await prisma.opetInvoice.update({ where: { id: req.params.id }, data });
    const invoices = await getInvoiceReconciliation(prisma);
    res.json(invoices);
  } catch (error) {
    res.status(500).json({ error: 'Fatura mutabakatı güncellenemedi', details: error.message });
  }
});

// Archive export (ZIP containing uploaded folders/images + summary CSV reports)
app.get('/api/export/archive', async (req, res) => {
  try {
    const scope = await getAllowedScope(prisma, req.user);
    const vehicleWhere = scope ? { id: { in: Array.from(scope.idSet) } } : undefined;
    const plateOrVehicleWhere = scope
      ? { OR: [{ vehicleId: { in: Array.from(scope.idSet) } }, { plate: { in: Array.from(scope.plateSet) } }] }
      : undefined;
    const plateWhere = scope ? { plate: { in: Array.from(scope.plateSet) } } : undefined;

    const [vehicles, expenses, assignments, approvals, accidents, monthlyKMs, invoices] = await Promise.all([
      prisma.vehicle.findMany({ where: vehicleWhere, orderBy: { plate: 'asc' } }),
      prisma.expense.findMany({ where: plateOrVehicleWhere, orderBy: { date: 'desc' } }),
      prisma.assignment.findMany({ where: vehicleWhere, include: { vehicle: true }, orderBy: { startDate: 'desc' } }),
      prisma.approvalRequest.findMany({ where: plateWhere, orderBy: { date: 'desc' } }),
      prisma.accident.findMany({ where: plateWhere, orderBy: { date: 'desc' } }),
      prisma.monthlyKM.findMany({ where: plateOrVehicleWhere, orderBy: [{ year: 'desc' }, { month: 'desc' }] }),
      req.user.role === 'admin' ? prisma.opetInvoice.findMany({ orderBy: { faturaTarihi: 'desc' } }) : Promise.resolve([]),
    ]);

    const fmtCell = (val) => {
      if (val === null || val === undefined) return '';
      let raw;
      if (typeof val === 'number') {
        if (!Number.isFinite(val)) return '';
        raw = Number.isInteger(val) ? String(val) : String(Number(val.toFixed(4))).replace('.', ',');
      } else if (val instanceof Date) {
        raw = Number.isNaN(val.getTime()) ? '' : val.toLocaleString('tr-TR');
      } else {
        raw = String(val).replace(/\r\n|\r|\n/g, ' ').trim();
      }
      const escaped = raw.replace(/"/g, '""');
      return escaped.includes(';') || escaped.includes('"') ? `"${escaped}"` : escaped;
    };

    const makeCsv = (headers, rows) => {
      const lines = [
        headers.map(fmtCell).join(';'),
        ...rows.map((r) => r.map(fmtCell).join(';')),
      ];
      return '\uFEFF' + lines.join('\r\n');
    };

    const CITY_NAMES = { '34': 'İstanbul', '61': 'Trabzon', '52': 'Ordu', '08': 'Artvin', '53': 'Rize', '28': 'Giresun' };
    const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('tr-TR') : '-');
    const fmtDateTime = (d) => (d ? new Date(d).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' }) : '-');

    const entries = [
      {
        name: 'Raporlar/01_Araclar.csv',
        data: makeCsv(
          ['Plaka', 'Marka / Model', 'Yıl', 'Güncel KM', 'Durum', 'Mülkiyet', 'Yakıt', 'Şube / İl', 'Sorumlu Yönetici', 'Zimmetli Personel', 'Sigorta Bitiş', 'Muayene Bitiş', 'Opet Yakıt'],
          vehicles.map((v) => [
            v.plate,
            v.brand,
            v.year,
            v.currentKm,
            v.status,
            v.ownership || 'Özmal (Güraks)',
            v.fuelType || '-',
            CITY_NAMES[v.city] || v.city || 'Diğer',
            v.manager || '-',
            v.assignedPersonnel || '-',
            fmtDate(v.insuranceDate),
            fmtDate(v.inspectionDate),
            v.opetCanRefuel === true ? 'Açık' : v.opetCanRefuel === false ? 'Kapalı' : '-',
          ])
        ),
      },
      {
        name: 'Raporlar/02_Masraflar_ve_Yakit.csv',
        data: makeCsv(
          ['Tarih / Saat', 'Plaka', 'Tip', 'Kaynak', 'İstasyon', 'Litre', 'Brüt Tutar (TL)', 'İskonto (TL)', 'Net Tutar (TL)', 'Durum', 'Açıklama'],
          expenses.map((e) => [
            fmtDateTime(e.date),
            e.plate || '-',
            e.type,
            e.source === 'opet' ? 'Opet Otobil' : 'Manuel',
            e.station || '-',
            e.liters ?? '-',
            e.amount,
            e.discountTl ?? 0,
            e.netAmount ?? Math.max(0, Number(e.amount || 0) - Number(e.discountTl || 0)),
            e.status,
            e.description || '-',
          ])
        ),
      },
      {
        name: 'Raporlar/03_Zimmetler.csv',
        data: makeCsv(
          ['Form No', 'İşlem', 'Plaka', 'Teslim Alan', 'Teslim Eden', 'Ehliyet Sınıfı', 'Ehliyet Geçerlilik', 'Veriliş Tarihi', 'Veriliş KM', 'İade Tarihi', 'İade KM', 'Yakıt Seviyesi', 'Çekilen Fotoğraf', 'Durum'],
          assignments.map((a) => [
            a.formNo || '-',
            a.operationType || 'Teslim',
            a.vehicle?.plate || '-',
            a.personnel,
            a.deliverer,
            a.driverLicenseClass || '-',
            a.driverLicenseExpiry || '-',
            fmtDate(a.startDate),
            a.startKm,
            fmtDate(a.endDate),
            a.endKm ?? '-',
            a.fuelLevel,
            a.totalPhotoCount || 0,
            a.status,
          ])
        ),
      },
      {
        name: 'Raporlar/04_Proforma_Onaylar.csv',
        data: makeCsv(
          ['Tarih', 'Plaka', 'İşlem Tipi', 'Tutar (TL)', 'Proforma', 'Durum', 'Açıklama'],
          approvals.map((a) => [fmtDate(a.date), a.plate, a.type, a.amount, a.proformaName, a.status, a.description || '-'])
        ),
      },
      {
        name: 'Raporlar/05_Hasar_Dosyalari.csv',
        data: makeCsv(
          ['Tarih', 'Plaka', 'Sürücü', 'Kusur Oranı', 'Durum', 'Tahmini Hasar (TL)', 'Açıklama'],
          accidents.map((a) => [fmtDate(a.date), a.plate, a.driver, a.faultRate, a.status, a.amount, a.description || '-'])
        ),
      },
      {
        name: 'Raporlar/06_Aylik_KM.csv',
        data: makeCsv(
          ['Yıl', 'Ay', 'Plaka', 'Mesafe (KM)'],
          monthlyKMs.map((k) => [k.year, k.month, k.plate, k.distance])
        ),
      },
    ];

    if (req.user.role === 'admin') {
      entries.push({
        name: 'Raporlar/07_Opet_Faturalar.csv',
        data: makeCsv(
          ['Fatura No', 'Referans No', 'Dönem', 'Fatura Tarihi', 'Vade Tarihi', 'Tutar (TL)', 'Durum', 'Not'],
          invoices.map((i) => [
            i.faturaNo || i.referansNo,
            i.referansNo,
            i.invoicePeriodNr || '-',
            i.faturaTarihi || '-',
            i.vadeTarihi || '-',
            i.tutar,
            i.reconciledStatus,
            i.reconciledNote || '',
          ])
        ),
      });
    }

    // Include stored uploads/ folders and images
    const uploadsRoot = path.join(__dirname, 'uploads');
    const allowedUrls = new Set();
    if (scope) {
      vehicles.forEach((v) => {
        [v.registrationDocUrl, v.insuranceDocUrl, v.kaskoDocUrl, v.inspectionDocUrl].forEach((u) => {
          if (u) allowedUrls.add(String(u));
        });
        try {
          const arr = JSON.parse(v.photoUrls || '[]');
          if (Array.isArray(arr)) arr.forEach((u) => u && allowedUrls.add(String(u)));
        } catch {
          // ignore
        }
      });
      assignments.forEach((a) => {
        [a.damageImage, a.interiorDamageImage, a.driverLicenseUrl, a.delivererSignature, a.receiverSignature].forEach((u) => {
          if (u) allowedUrls.add(String(u));
        });
        try {
          const pMap = JSON.parse(a.photoChecklistData || '{}');
          Object.values(pMap).forEach((items) => {
            if (Array.isArray(items)) {
              items.forEach((item) => item?.url && allowedUrls.add(String(item.url)));
            }
          });
          const extraList = JSON.parse(a.extraPhotosData || '[]');
          if (Array.isArray(extraList)) {
            extraList.forEach((item) => item?.url && allowedUrls.add(String(item.url)));
          }
        } catch {
          // ignore
        }
      });
      expenses.forEach((e) => {
        if (e.invoiceUrl) allowedUrls.add(String(e.invoiceUrl));
      });
    }

    const walkUploads = (dir) => {
      if (!fs.existsSync(dir)) return;
      for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, item.name);
        if (item.isDirectory()) {
          walkUploads(full);
        } else if (item.isFile()) {
          const rel = path.relative(uploadsRoot, full).replace(/\\/g, '/');
          const urlForm = `/uploads/${rel}`;
          if (!scope || allowedUrls.has(urlForm)) {
            const stat = fs.statSync(full);
            entries.push({
              name: `Yuklenen_Dosyalar/${rel}`,
              data: fs.readFileSync(full),
              mtime: stat.mtime,
            });
          }
        }
      }
    };
    walkUploads(uploadsRoot);

    const zipBuf = buildZipBuffer(entries);
    const today = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="Guraks_Filo_Arsiv_${today}.zip"`);
    res.setHeader('Content-Length', String(zipBuf.length));
    res.send(zipBuf);
  } catch (error) {
    res.status(500).json({ error: 'Arşiv oluşturulamadı', details: error.message });
  }
});

// --- DAILY FUEL REPORT EMAIL API ---
app.get('/api/mail-report/config', requireAdmin, async (req, res) => {
  try {
    const cfg = await getMailReportConfig(prisma);
    res.json(cfg);
  } catch (error) {
    res.status(500).json({ error: 'E-posta rapor ayarları okunamadı', details: error.message });
  }
});

app.post('/api/mail-report/config', requireAdmin, async (req, res) => {
  try {
    const cfg = await saveMailReportConfig(prisma, req.body || {});
    res.json(cfg);
  } catch (error) {
    res.status(400).json({ error: error.message || 'E-posta ayarları kaydedilemedi' });
  }
});

app.post('/api/mail-report/send-now', requireAdmin, async (req, res) => {
  try {
    const to = req.body?.to ? String(req.body.to).trim() : '';
    const cc = req.body?.cc ? String(req.body.cc).trim() : '';
    const date = req.body?.date ? String(req.body.date).trim() : '';
    const syncOpet = req.body?.syncOpet !== false;
    const result = await runDailyFuelReportJob(prisma, {
      to,
      cc,
      date,
      syncOpet,
      scheduled: false,
    });
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: 'Rapor e-postası gönderilemedi', details: error.message });
  }
});

app.get('/api/mail-zimmet/preview', async (req, res) => {
  try {
    const cfg = await getSmtpConfig(prisma);
    const id = req.query.assignmentId ? String(req.query.assignmentId) : null;
    let asg = id
      ? await prisma.assignment.findUnique({ where: { id }, include: { vehicle: true } })
      : await prisma.assignment.findFirst({ orderBy: { createdAt: 'desc' }, include: { vehicle: true } });

    if (!asg) {
      asg = {
        formNo: 'ZMT-2026-0001',
        operationType: 'Teslim',
        plate: '52 ADF 687',
        vehicle: { plate: '52 ADF 687', brand: 'Fiat Fiorino', model: 'Fiorino', year: 2022 },
        personnel: 'İsmail Erol',
        deliverer: req.user?.name || 'Servetcan Küçüksolak',
        startDate: new Date().toISOString(),
        startKm: 48250,
        fuelLevel: 'Full',
        totalPhotoCount: 28,
        checklistNotes: JSON.stringify({ d2_farlar: 'Sol ön sinyal lambası zayıf' }),
        damageDetails: JSON.stringify(['Sağ ön kapıda yüzeysel çizik (Ç)']),
        generalNotes: 'Araç temiz ve eksiksiz teslim edildi.',
      };
    }
    const html = buildZimmetEmailHtml(asg, { logoUrl: cfg.logoUrl });
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  } catch (error) {
    res.status(500).json({ error: 'Zimmet mail önizlemesi hazırlanamadı', details: error.message });
  }
});

// --- MORNING IGNITION REPORT EMAIL API ---
app.get('/api/mail-ignition/config', requireAdmin, async (req, res) => {
  try {
    const cfg = await getIgnitionReportConfig(prisma);
    res.json(cfg);
  } catch (error) {
    res.status(500).json({ error: 'Kontak rapor ayarları okunamadı', details: error.message });
  }
});

app.post('/api/mail-ignition/config', requireAdmin, async (req, res) => {
  try {
    const cfg = await saveIgnitionReportConfig(prisma, req.body || {});
    res.json(cfg);
  } catch (error) {
    res.status(400).json({ error: error.message || 'Kontak ayarları kaydedilemedi' });
  }
});

app.post('/api/mail-ignition/send-now', requireAdmin, async (req, res) => {
  try {
    const to = req.body?.to ? String(req.body.to).trim() : '';
    const cc = req.body?.cc ? String(req.body.cc).trim() : '';
    const date = req.body?.date ? String(req.body.date).trim() : '';
    const syncFromTrio = req.body?.syncFromTrio !== false;
    const result = await runDailyIgnitionReportJob(prisma, {
      to,
      cc,
      date,
      syncFromTrio,
      scheduled: false,
    });
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: 'Kontak raporu gönderilemedi', details: error.message });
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

ensureEnvAdmin().finally(() => {
  app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
    startMailScheduler(prisma);
  });
});

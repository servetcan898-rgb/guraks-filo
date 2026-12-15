const crypto = require('crypto');

let cachedSecret = null;

async function getAuthSecret(prisma) {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  if (cachedSecret) return cachedSecret;
  try {
    const existing = await prisma.integrationSetting.findUnique({ where: { key: 'AUTH_SECRET' } });
    if (existing?.value) {
      cachedSecret = existing.value;
      return cachedSecret;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    await prisma.integrationSetting.create({
      data: { key: 'AUTH_SECRET', value: generated },
    });
    cachedSecret = generated;
    return cachedSecret;
  } catch {
    cachedSecret = crypto.randomBytes(32).toString('hex');
    return cachedSecret;
  }
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(String(password), salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

function base64UrlEncode(str) {
  return Buffer.from(str, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(str) {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  return Buffer.from(str.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64').toString('utf8');
}

function signToken(payload, secret, ttlSeconds = 60 * 60 * 24 * 7) {
  const body = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = base64UrlEncode(JSON.stringify(body));
  const sig = crypto
    .createHmac('sha256', secret)
    .update(encoded)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
  return `${encoded}.${sig}`;
}

function verifyToken(token, secret) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(encoded)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(base64UrlDecode(encoded));
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function normalizeManagerName(str) {
  return String(str || '').trim().toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ');
}

function parseAssignedIds(raw) {
  if (Array.isArray(raw)) return raw.map(String).filter(Boolean);
  try {
    const arr = JSON.parse(raw || '[]');
    return Array.isArray(arr) ? arr.map(String).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function sanitizeUser(u) {
  const nameParts = String(u.name || u.username || 'U').trim().split(/\s+/);
  const initials =
    nameParts.length >= 2
      ? (nameParts[0][0] + nameParts[nameParts.length - 1][0]).toUpperCase()
      : String(u.username || u.name || 'US').slice(0, 2).toUpperCase();
  return {
    id: u.id,
    username: u.username,
    email: u.email || '',
    name: u.name,
    role: u.role,
    roleLabel: u.role === 'admin' ? 'Tam Yetkili' : 'Araç Sorumlusu',
    initials,
    assignedVehicleIds: parseAssignedIds(u.assignedVehicleIds),
    isActive: u.isActive,
    createdAt: u.createdAt,
  };
}

function createAuthMiddleware(prisma) {
  return async (req, res, next) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!token) {
        return res.status(401).json({ error: 'Oturum açmanız gerekiyor.' });
      }
      const secret = await getAuthSecret(prisma);
      const decoded = verifyToken(token, secret);
      if (!decoded?.uid) {
        return res.status(401).json({ error: 'Oturum süresi doldu, lütfen yeniden giriş yapın.' });
      }
      const user = await prisma.user.findUnique({ where: { id: decoded.uid } });
      if (!user || !user.isActive) {
        return res.status(401).json({ error: 'Kullanıcı hesabı aktif değil.' });
      }
      req.user = sanitizeUser(user);
      next();
    } catch (err) {
      res.status(401).json({ error: 'Kimlik doğrulama hatası' });
    }
  };
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Bu işlem için Tam Yetki gereklidir.' });
  }
  next();
}

async function getAllowedScope(prisma, reqUser) {
  if (!reqUser || reqUser.role === 'admin') return null;
  const targetManager = normalizeManagerName(reqUser.name);
  const assignedIdSet = new Set(parseAssignedIds(reqUser.assignedVehicleIds));
  if (!targetManager && assignedIdSet.size === 0) {
    return { idSet: new Set(), plateSet: new Set() };
  }
  const vehicles = await prisma.vehicle.findMany({
    select: { id: true, plate: true, manager: true },
  });
  const matched = vehicles.filter(
    (v) => assignedIdSet.has(String(v.id)) || (targetManager && normalizeManagerName(v.manager) === targetManager)
  );
  return {
    idSet: new Set(matched.map((v) => v.id)),
    plateSet: new Set(matched.map((v) => v.plate)),
  };
}

module.exports = {
  getAuthSecret,
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
  normalizeManagerName,
  parseAssignedIds,
  sanitizeUser,
  createAuthMiddleware,
  requireAdmin,
  getAllowedScope,
};

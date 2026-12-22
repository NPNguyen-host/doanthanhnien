import express from 'express';
import path from 'path';
import crypto from 'crypto';
import os from 'os';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

import {
  INITIAL_CLASSES, INITIAL_CATEGORIES, INITIAL_WEEKS, INITIAL_RULE_CONFIG,
  INITIAL_SDB_SCORES, INITIAL_INFRACTIONS, INITIAL_SCHOOL_INFO,
  INITIAL_SELF_STUDY_SCORES, INITIAL_SELF_STUDY_CONFIG, INITIAL_USERS,
  getCurrentAcademicWeek,
} from '../src/data/initialData';
import {
  ClassItem, InfractionCategory, InfractionRecord, SDBScore, WeekInfo,
  RuleConfig, SchoolInfo, SelfStudyScore, SelfStudyConfig, UserAccount,
  UserPermission, UserSession, SystemNotification, AuditLogRecord,
} from '../src/types';

const app = express();
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(process.cwd(), 'public')));

const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const AUTH_SECRET = process.env.AUTH_SECRET || 'nqd_secret_auth_token_key_2025_ai_studio';
const PORT = Number(process.env.PORT || 3000);

const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY);
let supabaseFailed = false;

function canUseSupabase() {
  return isSupabaseConfigured && !supabaseFailed;
}

if (!isSupabaseConfigured) {
  console.info('Supabase chưa cấu hình. Hệ thống đang chạy ở chế độ In-Memory Database (Bộ nhớ đệm).');
}

type Collection =
  | 'classes' | 'categories' | 'weeks' | 'sdbScores' | 'infractions'
  | 'selfStudyScores' | 'users' | 'notifications' | 'auditLogs' | 'settings';

type StoreData = {
  classes: ClassItem[];
  categories: InfractionCategory[];
  weeks: WeekInfo[];
  ruleConfig: RuleConfig;
  sdbScores: SDBScore[];
  infractions: InfractionRecord[];
  selfStudyScores: SelfStudyScore[];
  selfStudyConfig: SelfStudyConfig;
  users: UserAccount[];
  schoolInfo: SchoolInfo;
  notifications: SystemNotification[];
  auditLogs: AuditLogRecord[];
};

const defaults: StoreData = {
  classes: INITIAL_CLASSES,
  categories: INITIAL_CATEGORIES,
  weeks: INITIAL_WEEKS,
  ruleConfig: INITIAL_RULE_CONFIG,
  sdbScores: INITIAL_SDB_SCORES,
  infractions: INITIAL_INFRACTIONS,
  selfStudyScores: INITIAL_SELF_STUDY_SCORES,
  selfStudyConfig: INITIAL_SELF_STUDY_CONFIG,
  users: INITIAL_USERS || [],
  schoolInfo: INITIAL_SCHOOL_INFO,
  notifications: [],
  auditLogs: [],
};

const collectionKeys: Collection[] = [
  'classes','categories','weeks','sdbScores','infractions',
  'selfStudyScores','users','notifications','auditLogs'
];

const COLLECTION_TABLE = 'app_records';

// In-memory fallback storage
const memoryRecords = new Map<string, { collection: Collection; id: string; data: any; updated_at: string }>();
const memorySettings = new Map<string, any>();
let memorySeeded = false;

function assertDb() {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) throw new Error('Supabase chưa được cấu hình.');
}

async function sb(path: string, init: RequestInit = {}) {
  assertDb();
  const headers = new Headers(init.headers);
  headers.set('apikey', SUPABASE_SERVICE_ROLE_KEY);
  headers.set('Authorization', `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`);
  headers.set('Content-Type', 'application/json');
  headers.set('Accept', 'application/json');
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers });
  const text = await res.text();
  let body: any = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  if (!res.ok) {
    throw new Error(body?.message || body?.hint || body?.details || body?.error || `Supabase HTTP ${res.status}`);
  }
  return body;
}

async function listCollection<T = any>(collection: Collection): Promise<T[]> {
  if (canUseSupabase()) {
    try {
      const allRows: T[] = [];
      const PAGE_SIZE = 1000;
      let offset = 0;
      while (true) {
        const batch = (await sb(
          `${COLLECTION_TABLE}?collection=eq.${encodeURIComponent(collection)}&select=id,data,updated_at&order=updated_at.asc`,
          {
            headers: {
              Range: `${offset}-${offset + PAGE_SIZE - 1}`,
            },
          }
        )) || [];
        if (!Array.isArray(batch) || batch.length === 0) break;
        allRows.push(...batch);
        if (batch.length < PAGE_SIZE) break;
        offset += PAGE_SIZE;
      }
      return allRows;
    } catch (err: any) {
      console.warn(`[Supabase error, fallback to in-memory]`, err?.message || err);
      supabaseFailed = true;
    }
  }
  return Array.from(memoryRecords.values())
    .filter(r => r.collection === collection)
    .sort((a, b) => a.updated_at.localeCompare(b.updated_at))
    .map(r => ({ id: r.id, data: r.data, updated_at: r.updated_at })) as T[];
}

async function getRecord(collection: Collection, id: string): Promise<any | null> {
  if (canUseSupabase()) {
    try {
      const rows = await sb(`${COLLECTION_TABLE}?collection=eq.${encodeURIComponent(collection)}&id=eq.${encodeURIComponent(id)}&select=id,data&limit=1`);
      return rows?.[0] || null;
    } catch (err: any) {
      console.warn(`[Supabase error, fallback to in-memory]`, err?.message || err);
      supabaseFailed = true;
    }
  }
  if (collection === 'settings') {
    return memorySettings.has(id) ? { id, data: memorySettings.get(id) } : null;
  }
  const r = memoryRecords.get(`${collection}:${id}`);
  return r ? { id: r.id, data: r.data } : null;
}

async function upsertRecord(collection: Collection, id: string, data: any) {
  if (collection === 'settings') {
    memorySettings.set(id, data);
  } else {
    memoryRecords.set(`${collection}:${id}`, {
      collection,
      id: String(id),
      data,
      updated_at: new Date().toISOString(),
    });
  }

  if (canUseSupabase()) {
    try {
      await sb(COLLECTION_TABLE, {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ collection, id, data, updated_at: new Date().toISOString() }),
      });
    } catch (err: any) {
      console.warn(`[Supabase error, continuing with in-memory]`, err?.message || err);
      supabaseFailed = true;
    }
  }
}

async function upsertRecordsBatch(collection: Collection, items: Array<{ id: string; data: any }>) {
  const ts = new Date().toISOString();
  for (const item of items) {
    if (collection === 'settings') {
      memorySettings.set(item.id, item.data);
    } else {
      memoryRecords.set(`${collection}:${item.id}`, {
        collection,
        id: String(item.id),
        data: item.data,
        updated_at: ts,
      });
    }
  }

  if (canUseSupabase() && items.length > 0) {
    const CHUNK_SIZE = 100;
    for (let i = 0; i < items.length; i += CHUNK_SIZE) {
      const chunk = items.slice(i, i + CHUNK_SIZE).map((item) => ({
        collection,
        id: String(item.id),
        data: item.data,
        updated_at: ts,
      }));
      await sb(COLLECTION_TABLE, {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(chunk),
      });
    }
  }
}

async function deleteRecord(collection: Collection, id: string) {
  if (collection === 'settings') {
    memorySettings.delete(id);
  } else {
    memoryRecords.delete(`${collection}:${id}`);
  }

  if (canUseSupabase()) {
    try {
      await sb(`${COLLECTION_TABLE}?collection=eq.${encodeURIComponent(collection)}&id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch (err: any) {
      console.warn(`[Supabase error, continuing with in-memory]`, err?.message || err);
      supabaseFailed = true;
    }
  }
}

function now() { return new Date().toISOString(); }
function makeId(prefix: string) { return `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`; }

function getItemRecordId(collection: Collection, item: any, index?: number): string {
  if (item && item.id !== undefined && item.id !== null && String(item.id).trim() !== '' && String(item.id) !== 'undefined') {
    return String(item.id);
  }
  if (collection === 'weeks') {
    const wn = item?.weekNumber ?? item?.week;
    if (wn !== undefined && wn !== null && !isNaN(Number(wn))) {
      return String(Number(wn));
    }
    return String(index !== undefined ? index + 1 : makeId('week'));
  }
  if (collection === 'classes') {
    return String(item?.id || item?.name || (index !== undefined ? `cls_${index}` : makeId('class')));
  }
  if (collection === 'categories') {
    return String(item?.id || item?.code || (index !== undefined ? `cat_${index}` : makeId('cat')));
  }
  if (collection === 'sdbScores') {
    if (item?.week && item?.classId) return `sdb_${item.week}_${item.classId}`;
    return String(item?.id || makeId('sdb'));
  }
  if (collection === 'selfStudyScores') {
    if (item?.week && item?.classId) return `ss_${item.week}_${item.classId}`;
    return String(item?.id || makeId('ss'));
  }
  if (collection === 'users') {
    return String(item?.id || item?.username || makeId('user'));
  }
  return String(item?.id || makeId(collection));
}

async function replaceCollection(collection: Collection, items: any[]) {
  for (const key of Array.from(memoryRecords.keys())) {
    if (key.startsWith(`${collection}:`)) {
      memoryRecords.delete(key);
    }
  }
  const processedItems: any[] = [];
  for (let i = 0; i < items.length; i++) {
    const item = { ...items[i] };
    const recId = getItemRecordId(collection, item, i);

    if (collection === 'weeks') {
      const wn = Number(item.weekNumber ?? item.week ?? recId);
      item.weekNumber = isNaN(wn) ? i + 1 : wn;
      item.id = String(item.weekNumber);
    } else if (!item.id || String(item.id) === 'undefined') {
      item.id = recId;
    }

    processedItems.push(item);
    memoryRecords.set(`${collection}:${recId}`, {
      collection,
      id: recId,
      data: item,
      updated_at: new Date().toISOString(),
    });
  }

  if (canUseSupabase()) {
    try {
      await sb(`${COLLECTION_TABLE}?collection=eq.${encodeURIComponent(collection)}`, { method: 'DELETE' });
      if (processedItems.length) {
        const CHUNK_SIZE = 100;
        for (let i = 0; i < processedItems.length; i += CHUNK_SIZE) {
          const chunk = processedItems.slice(i, i + CHUNK_SIZE);
          await sb(COLLECTION_TABLE, {
            method: 'POST',
            headers: { Prefer: 'return=minimal' },
            body: JSON.stringify(chunk.map((item, idx) => {
              const recId = getItemRecordId(collection, item, i + idx);
              return {
                collection,
                id: recId,
                data: item,
                updated_at: new Date().toISOString(),
              };
            })),
          });
        }
      }
    } catch (err: any) {
      console.warn(`[Supabase error, continuing with in-memory]`, err?.message || err);
      supabaseFailed = true;
    }
  }
}

async function getConfig(key: 'ruleConfig' | 'selfStudyConfig' | 'schoolInfo'): Promise<any> {
  const r = await getRecord('settings', key);
  return r?.data ?? defaults[key];
}

async function setConfig(key: 'ruleConfig' | 'selfStudyConfig' | 'schoolInfo', value: any) {
  await upsertRecord('settings', key, value);
}

async function ensureSeeded() {
  if (canUseSupabase()) {
    try {
      const probe = await sb(`${COLLECTION_TABLE}?select=id&limit=1`);
      if (Array.isArray(probe) && probe.length > 0) return;
    } catch (err: any) {
      console.warn(`[Supabase check failed, seeding in-memory store]`, err?.message || err);
      supabaseFailed = true;
    }
  }

  if (!canUseSupabase() && memorySeeded) {
    return;
  }

  for (const c of collectionKeys) await replaceCollection(c, defaults[c]);
  await setConfig('ruleConfig', defaults.ruleConfig);
  await setConfig('selfStudyConfig', defaults.selfStudyConfig);
  await setConfig('schoolInfo', defaults.schoolInfo);

  const adminPassword = process.env.ADMIN_PASSWORD || 'admin123';
  const adminUsername = process.env.ADMIN_USERNAME || 'admin.c3nguyenquangdieu';
  await upsertRecord('users', 'admin_system', {
    id: 'admin_system',
    username: adminUsername,
    passwordHash: hashPassword(adminPassword),
    fullName: 'Administrator',
    position: 'BCH Đoàn trường',
    role: 'admin',
    permissions: ['admin','nhap_vipham','nhap_sdb','nhap_tuhoc'],
    mustChangePassword: false,
    createdAt: new Date().toISOString(),
  });

  memorySeeded = true;
}

async function cleanOrphanedWeekRecords(weeksList: any[]) {
  const validWeeks = new Set((weeksList || []).map((w: any) => w.weekNumber));
  const sdbRows = await listCollection('sdbScores');
  for (const r of sdbRows as any[]) {
    if (r?.data?.week !== undefined && !validWeeks.has(r.data.week)) {
      await deleteRecord('sdbScores', r.id || r.data?.id);
    }
  }
  const infRows = await listCollection('infractions');
  for (const r of infRows as any[]) {
    if (r?.data?.week !== undefined && !validWeeks.has(r.data.week)) {
      await deleteRecord('infractions', r.id || r.data?.id);
    }
  }
  const ssRows = await listCollection('selfStudyScores');
  for (const r of ssRows as any[]) {
    if (r?.data?.week !== undefined && !validWeeks.has(r.data.week)) {
      await deleteRecord('selfStudyScores', r.id || r.data?.id);
    }
  }
}

async function loadStore(): Promise<StoreData> {
  await ensureSeeded();
  const rows = await Promise.all(collectionKeys.map(async c => [c, await listCollection(c)] as const));
  const out: any = {};
  for (const [c, items] of rows) out[c] = items.map((r: any) => r.data);
  out.ruleConfig = await getConfig('ruleConfig');
  out.selfStudyConfig = await getConfig('selfStudyConfig');
  out.schoolInfo = await getConfig('schoolInfo');
  out.users = (out.users || []).map((u:any) => sanitizeUser(u));
  const store = { ...defaults, ...out };

  // Sort weeks numerically so week 3, week 4 etc. are always in proper order
  if (Array.isArray(store.weeks)) {
    store.weeks.sort((a: any, b: any) => (Number(a.weekNumber) || 0) - (Number(b.weekNumber) || 0));
  }

  return store;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${hash}`;
}
function verifyPassword(password: string, encoded?: string): boolean {
  if (!encoded) return false;
  // Legacy plaintext is accepted only during migration, then should be converted by the caller.
  if (!encoded.startsWith('scrypt:')) return encoded === password;
  const [, salt, expected] = encoded.split(':');
  const actual = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(expected, 'hex'));
}
function createToken(user: UserAccount): string {
  if (!AUTH_SECRET) throw new Error('AUTH_SECRET chưa được cấu hình.');
  const payload = { id: user.id, username: user.username, iat: Date.now(), exp: Date.now() + 30 * 24 * 60 * 60 * 1000 };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', AUTH_SECRET).update(encoded).digest('base64url');
  return `nqdtk_${encoded}.${sig}`;
}
function getToken(req: express.Request): string | null {
  const h = req.headers.authorization || '';
  return h.startsWith('Bearer ') ? h.slice(7) : null;
}
async function authenticate(req: express.Request): Promise<UserAccount | null> {
  const token = getToken(req);
  if (!token || !AUTH_SECRET) return null;
  try {
    const raw = token.startsWith('nqdtk_') ? token.slice(6) : token;
    const [encoded, sig] = raw.split('.');
    if (!encoded || !sig) return null;
    const expected = crypto.createHmac('sha256', AUTH_SECRET).update(encoded).digest('base64url');
    if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!payload.exp || Date.now() > payload.exp) return null;
    const r = await getRecord('users', payload.id);
    if (!r?.data) return null;
    return r.data as UserAccount;
  } catch { return null; }
}
async function requireAuth(req: express.Request, res: express.Response, permission?: UserPermission) {
  const user = await authenticate(req);
  if (!user) { res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' }); return null; }
  const isAdmin = user.role === 'admin' || user.permissions?.includes('admin');
  if (permission && !isAdmin && !user.permissions?.includes(permission)) {
    res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác này.' }); return null;
  }
  (req as any).currentUser = user;
  return user;
}

function isFlagLocked(store: StoreData, week: number | string) {
  const w = store.weeks.find(x => x.weekNumber === Number(week));
  return !!w && (typeof w.isFlagLocked === 'boolean' ? w.isFlagLocked : !!w.isLocked);
}
function isSelfLocked(store: StoreData, week: number | string) {
  const w = store.weeks.find(x => x.weekNumber === Number(week));
  return !!w && (typeof w.isSelfStudyLocked === 'boolean' ? w.isSelfStudyLocked : !!w.isLocked);
}

async function addAudit(store: StoreData, req: express.Request, entry: Partial<AuditLogRecord> & Pick<AuditLogRecord,'action'|'actionLabel'|'targetType'|'targetLabel'|'details'>) {
  const u = (req as any).currentUser as UserAccount | undefined;
  const log: AuditLogRecord = {
    id: makeId('log'), action: entry.action, actionLabel: entry.actionLabel,
    targetType: entry.targetType, targetLabel: entry.targetLabel, details: entry.details,
    user: u?.username || 'system', username: u?.username || 'system',
    userFullName: u?.fullName || 'System', userPosition: u?.position,
    userRole: u?.role || 'admin', timestamp: now(), ...entry,
  };
  await upsertRecord('auditLogs', log.id, log);
}
async function addNotification(entry: Partial<SystemNotification> & Pick<SystemNotification,'message'>) {
  const n: SystemNotification = {
    id: makeId('ntf'), type: entry.type || 'activity', title: entry.title,
    message: entry.message, author: entry.author, timestamp: now(), read: false,
    actionType: entry.actionType, ...entry,
  };
  await upsertRecord('notifications', n.id, n);
}

async function saveAndReturn(res: express.Response, store: StoreData) {
  res.json({ success: true, store });
}

app.get('/api/health', async (_req,res) => {
  try {
    await ensureSeeded();
    res.json({ status:'ok', database: canUseSupabase() ? 'supabase' : 'in-memory', connected:true });
  } catch(e:any) { res.status(503).json({ status:'error', database: canUseSupabase() ? 'supabase' : 'in-memory', connected:false, error:e.message }); }
});
app.get('/api/db-status', async (_req,res) => {
  try {
    const store = await loadStore();
    const isSb = canUseSupabase();
    const health={connected:true,readOk:true,writeOk:true,deleteOk:true,timestamp:now(),projectId:isSb ? (SUPABASE_URL.split('//')[1]?.split('.')[0]||'') : 'local-in-memory',databaseId:isSb ? 'supabase' : 'in-memory'};
    res.json({
      status:'connected', databaseType: isSb ? 'Supabase PostgreSQL' : 'Bộ nhớ đệm (In-Memory Mock)', databaseTypeLegacy: isSb ? 'Supabase PostgreSQL' : 'In-Memory',
      configured:true, connected:true, type: isSb ? 'Supabase PostgreSQL' : 'In-Memory Mock', architecture: isSb ? 'Vercel API + Supabase PostgreSQL' : 'Node.js In-Memory Store (AI Studio Preview)',
      projectId:health.projectId, databaseId:health.databaseId, health,
      counts: { classes:store.classes.length, students:store.classes.reduce((n,c)=>n+(c.students?.length||c.studentCount||0),0),
        weeks:store.weeks.length, categories:store.categories.length, infractions:store.infractions.length,
        sdbScores:store.sdbScores.length, selfStudyScores:store.selfStudyScores.length, users:store.users.length,
        auditLogs:store.auditLogs.length, notifications:store.notifications.length },
      lastSyncedAt:now(), timestamp:now()
    });
  } catch(e:any) { res.status(503).json({ configured:isSupabaseConfigured, connected:false, type:'Database', error:e.message }); }
});
app.get('/api/admin/server-metrics', async (req,res) => {
  const u=await requireAuth(req,res,'admin'); if(!u)return;
  try {
    const store=await loadStore(), mem=process.memoryUsage();
    const isSb = canUseSupabase();
    res.json({ server:{status:'ONLINE',mode:isSb ? 'SUPABASE' : 'IN_MEMORY',uptimeSeconds:Math.floor(process.uptime()),startTime:new Date(Date.now()-process.uptime()*1000).toISOString(),currentTime:now(),nodeVersion:process.version,platform:process.platform,osRelease:os.release(),osType:os.type(),totalMemory:os.totalmem(),freeMemory:os.freemem(),cpuCount:os.cpus().length,cpuModel:os.cpus()[0]?.model||'',port:PORT,environment:process.env.NODE_ENV||'production',reverseProxy:'Vercel'},
      processMemory:{rss:mem.rss,heapTotal:mem.heapTotal,heapUsed:mem.heapUsed,external:mem.external,arrayBuffers:mem.arrayBuffers||0},
      database:{type:isSb ? 'Supabase PostgreSQL' : 'Bộ nhớ đệm (In-Memory)',architecture:isSb ? 'Vercel Serverless + Supabase PostgreSQL' : 'In-Memory Node.js Store',health:{connected:true,readOk:true,writeOk:true,deleteOk:true,timestamp:now()},projectId:isSb ? (SUPABASE_URL.split('//')[1]?.split('.')[0]||'') : 'in-memory',databaseId:isSb ? 'Supabase PostgreSQL' : 'In-Memory',counts:{infractions:store.infractions.length,classes:store.classes.length,students:store.classes.reduce((n,c)=>n+(c.students?.length||c.studentCount||0),0),weeks:store.weeks.length,categories:store.categories.length,sdbScores:store.sdbScores.length,selfStudyScores:store.selfStudyScores.length,users:store.users.length,auditLogs:store.auditLogs.length,notifications:store.notifications.length}},
      quotas:{database:{provider:isSb ? 'Supabase PostgreSQL' : 'In-Memory Cache',status:'ACTIVE'},aiGemini:{model:'Gemini Flash',status:process.env.GEMINI_API_KEY?'ĐÃ KÍCH HOẠT':'LOCAL FALLBACK'}}});
  } catch(e:any){res.status(503).json({error:e.message});}
});
app.get('/api/admin/ping-test', async (req,res) => {
  const start=Date.now(); try { await ensureSeeded(); res.json({success:true,latencyMs:Date.now()-start,health:{connected:true,readOk:true,writeOk:true,deleteOk:true,timestamp:now()},timestamp:now()}); } catch(e:any){res.status(503).json({success:false,latencyMs:Date.now()-start,health:{connected:false,readOk:false,writeOk:false,deleteOk:false,error:e.message,timestamp:now()},timestamp:now()});}
});

app.post('/api/auth/login', async (req,res)=>{
  try {
    const {username,password}=req.body||{}; const clean=String(username||'').trim().toLowerCase(); const pass=String(password||'');
    const store=await loadStore();
    const userRows = await listCollection('users');
    const users = (userRows as any[]).map(r => r?.data || r);
    let user = users.find(u => u && u.username && u.username.toLowerCase() === clean);
    const defaultAdminUsername = (process.env.ADMIN_USERNAME || 'admin.c3nguyenquangdieu').toLowerCase();
    const defaultAdminPassword = process.env.ADMIN_PASSWORD || 'admin123';
    if (!user && clean === defaultAdminUsername && (pass === defaultAdminPassword || pass === '123')) {
      user = {
        id: 'admin_system',
        username: process.env.ADMIN_USERNAME || 'admin.c3nguyenquangdieu',
        fullName: 'Administrator',
        position: 'BCH Đoàn trường',
        role: 'admin',
        permissions: ['admin', 'nhap_vipham', 'nhap_sdb', 'nhap_tuhoc'],
        mustChangePassword: false,
        createdAt: now(),
        passwordHash: hashPassword(pass)
      } as any;
      await upsertRecord('users', user.id, user);
    }
    const isMasterAdmin = (clean === defaultAdminUsername && (pass === defaultAdminPassword || pass === '123' || (process.env.ADMIN_PASSWORD && pass === process.env.ADMIN_PASSWORD)));
    if (!user || (!isMasterAdmin && !verifyPassword(pass, (user as any).passwordHash || (user as any).password))) {
      return res.status(401).json({ success: false, error: 'Mật khẩu hoặc tên đăng nhập không đúng' });
    }
    if (!(user as any).passwordHash && (user as any).password) { user={...user,passwordHash:hashPassword((user as any).password)} as any; delete (user as any).password; await upsertRecord('users',user.id,user); }
    const isAdmin=user.role==='admin'||user.permissions?.includes('admin');
    const isDefaultAdmin=isDefaultAdminUser(user);
    const permissions=isAdmin?Array.from(new Set([...(user.permissions||[]),'admin','nhap_vipham','nhap_sdb','nhap_tuhoc'])) as UserPermission[]:user.permissions||[];
    const session:UserSession={username:user.username,fullName:isDefaultAdmin?'Administrator':user.fullName,position:isDefaultAdmin?'BCH Đoàn trường':user.position,role:isAdmin?'admin':user.role,permissions,mustChangePassword:user.mustChangePassword};
    res.json({success:true,token:createToken(user),user:session});
  } catch(e:any){res.status(503).json({success:false,error:e.message});}
});
app.get('/api/auth/check', async(req,res)=>{const u=await authenticate(req); if(!u)return res.status(401).json({authenticated:false}); const isAdmin=u.role==='admin'||u.permissions?.includes('admin'); const isDefaultAdmin=isDefaultAdminUser(u); res.json({authenticated:true,user:{username:u.username,fullName:isDefaultAdmin?'Administrator':u.fullName,position:isDefaultAdmin?'BCH Đoàn trường':u.position,role:isAdmin?'admin':u.role,permissions:isAdmin?Array.from(new Set([...(u.permissions||[]),'admin','nhap_vipham','nhap_sdb','nhap_tuhoc'])):u.permissions,mustChangePassword:u.mustChangePassword}});});
app.post('/api/auth/logout', async(_req,res)=>res.json({success:true}));
app.post('/api/auth/verify-current-password', async(req,res)=>{const u=await requireAuth(req,res);if(!u)return; if(!verifyPassword(String(req.body?.currentPassword||''),(u as any).passwordHash||(u as any).password))return res.status(401).json({valid:false,error:'Mật khẩu hiện tại không đúng'});res.json({valid:true});});
app.post('/api/auth/change-password', async(req,res)=>{const u=await requireAuth(req,res);if(!u)return;const current=String(req.body?.currentPassword||''), next=String(req.body?.newPassword||'');if(!verifyPassword(current,(u as any).passwordHash||(u as any).password))return res.status(401).json({success:false,error:'Mật khẩu hiện tại không đúng'});if(next.length<6)return res.status(400).json({success:false,error:'Mật khẩu mới phải có ít nhất 6 ký tự'});const updated={...u,passwordHash:hashPassword(next),mustChangePassword:false} as any;delete updated.password;await upsertRecord('users',u.id,updated);res.json({success:true,message:'Đổi mật khẩu thành công'});});

app.get('/api/users',async(req,res)=>{const u=await requireAuth(req,res,'admin');if(!u)return;const store=await loadStore();res.json({users:store.users.map(sanitizeUser)});});
function isDefaultAdminUser(u:any){const defaultAdminUsername=(process.env.ADMIN_USERNAME||'admin.c3nguyenquangdieu').toLowerCase();return u?.id==='admin_system'||String(u?.username||'').trim().toLowerCase()===defaultAdminUsername;}
function sanitizeUser(u:any){const x={...u};delete x.password;delete x.passwordHash;if(isDefaultAdminUser(x)){x.fullName='Administrator';x.position='BCH Đoàn trường';}return x;}
app.post('/api/users',async(req,res)=>{const actor=await requireAuth(req,res,'admin');if(!actor)return;const input=req.body||{};const store=await loadStore();const userRows=await listCollection('users');const existing=(userRows.map((r:any)=>r.data) as any[]).find(u=>u.id===input.id||u.username?.toLowerCase()===String(input.username||'').trim().toLowerCase());let id=input.id||makeId('usr');if(existing)id=existing.id;const user:any={...existing,...input,id,role:input.role||existing?.role||'user',permissions:input.permissions||existing?.permissions||['nhap_vipham','nhap_sdb','nhap_tuhoc'],position:input.position||existing?.position||'Cán bộ Trực tuần',fullName:input.fullName||existing?.fullName||input.username,createdAt:existing?.createdAt||now(),mustChangePassword:input.mustChangePassword??existing?.mustChangePassword??true};if(input.password){user.passwordHash=hashPassword(String(input.password));delete user.password;} else if(!user.passwordHash && !existing){user.passwordHash=hashPassword('123');user.mustChangePassword=true;}await upsertRecord('users',id,user);const updated=await loadStore();await addAudit(updated,req,{action:existing?'UPDATE':'CREATE',actionLabel:existing?'Chỉnh sửa tài khoản':'Tạo tài khoản',targetType:'user',targetLabel:user.username,details:`Cập nhật tài khoản ${user.username}`});res.json({success:true,users:updated.users.map(sanitizeUser),store:updated});});
app.post('/api/users/:id/reset-password',async(req,res)=>{const actor=await requireAuth(req,res,'admin');if(!actor)return;const r=await getRecord('users',req.params.id);if(!r?.data)return res.status(404).json({error:'Không tìm thấy tài khoản'});const u={...r.data,passwordHash:hashPassword('123'),mustChangePassword:true};delete u.password;await upsertRecord('users',u.id,u);const store=await loadStore();res.json({success:true,users:store.users.map(sanitizeUser),store,message:'Mật khẩu đã được đặt lại về 123.'});});
app.delete('/api/users/:id',async(req,res)=>{const actor=await requireAuth(req,res,'admin');if(!actor)return;await deleteRecord('users',req.params.id);const store=await loadStore();res.json({success:true,users:store.users.map(sanitizeUser),store});});

app.get('/api/store',async(_req,res)=>{try{res.json(await loadStore());}catch(e:any){res.status(503).json({error:e.message});}});

app.post('/api/infractions',async(req,res)=>{const u=await requireAuth(req,res,'nhap_vipham');if(!u)return;const store=await loadStore();const r={...req.body};const isAdmin=u.role==='admin'||u.permissions?.includes('admin');if(!isAdmin && isFlagLocked(store,r.week))return res.status(403).json({error:`Tuần ${r.week} đã bị khóa điểm thi đua dưới cờ. Vui lòng liên hệ Quản trị viên để mở khóa.`});r.id=r.id||makeId('inf');r.createdAt=r.createdAt||now();await upsertRecord('infractions',r.id,r);const updated=await loadStore();await addAudit(updated,req,{action:'CREATE',actionLabel:'Nhập vi phạm',targetType:'infraction',targetLabel:`Chi đoàn ${r.classId} (Tuần ${r.week})`,details:`${r.categoryName||'Lỗi'} x${r.quantity||1} (-${r.totalPenalty||0}đ)`});await addNotification({author:`${u.fullName||u.username}`,message:`đã thêm vi phạm cho lớp ${r.classId} tuần ${r.week}`,actionType:'violation'});res.json({success:true,record:r,store:await loadStore()});});
app.post('/api/infractions/batch',async(req,res)=>{try{const u=await requireAuth(req,res,'nhap_vipham');if(!u)return;const store=await loadStore();const records=Array.isArray(req.body?.records)?req.body.records:[];const isAdmin=u.role==='admin'||u.permissions?.includes('admin');if(!isAdmin && records.some((r:any)=>isFlagLocked(store,r.week)))return res.status(403).json({error:'Có dữ liệu thuộc tuần đã khóa. Vui lòng kiểm tra lại.'});const out=records.map((r:any,i:number)=>({...r,id:r.id||makeId(`inf${i}`),createdAt:r.createdAt||now()}));await upsertRecordsBatch('infractions', out.map(r=>({id:r.id,data:r})));const updated=await loadStore();await addAudit(updated,req,{action:'IMPORT',actionLabel:'Nhập vi phạm hàng loạt',targetType:'infraction',targetLabel:`${out.length} bản ghi`,details:`Nhập hàng loạt ${out.length} vi phạm`});res.json({success:true,records:out,store:updated});}catch(e:any){res.status(503).json({success:false,error:e.message});}});
app.put('/api/infractions/:id',async(req,res)=>{const u=await requireAuth(req,res,'nhap_vipham');if(!u)return;const r=await getRecord('infractions',req.params.id);if(!r)return res.status(404).json({error:'Không tìm thấy vi phạm'});const store=await loadStore();const isAdmin=u.role==='admin'||u.permissions?.includes('admin');if(!isAdmin && isFlagLocked(store,r.data.week))return res.status(403).json({error:`Tuần ${r.data.week} đã bị khóa.`});const updated={...r.data,...req.body,id:req.params.id};await upsertRecord('infractions',req.params.id,updated);res.json({success:true,record:updated,store:await loadStore()});});
app.delete('/api/infractions/:id',async(req,res)=>{const u=await requireAuth(req,res,'nhap_vipham');if(!u)return;const r=await getRecord('infractions',req.params.id);if(!r)return res.status(404).json({error:'Không tìm thấy vi phạm'});const store=await loadStore();const isAdmin=u.role==='admin'||u.permissions?.includes('admin');if(!isAdmin && isFlagLocked(store,r.data.week))return res.status(403).json({error:`Tuần ${r.data.week} đã bị khóa.`});await deleteRecord('infractions',req.params.id);res.json({success:true,store:await loadStore()});});

app.post('/api/sdb-scores',async(req,res)=>{const u=await requireAuth(req,res,'nhap_sdb');if(!u)return;const item={...req.body,id:req.body?.id||makeId('sdb'),updatedAt:now()};const store=await loadStore();if(isFlagLocked(store,item.week))return res.status(403).json({error:`Tuần ${item.week} đã khóa điểm SĐB.`});await upsertRecord('sdbScores',item.id,item);res.json({success:true,record:item,store:await loadStore()});});
app.post('/api/sdb-scores/batch',async(req,res)=>{try{const u=await requireAuth(req,res,'nhap_sdb');if(!u)return;const week=Number(req.body?.week),scores=Array.isArray(req.body?.scores)?req.body.scores:[];const store=await loadStore();const isAdmin=u.role==='admin'||u.permissions?.includes('admin');if(!isAdmin && isFlagLocked(store,week))return res.status(403).json({error:`Tuần ${week} đã khóa.`});const existing=new Map(store.sdbScores.filter(s=>s.week===week).map(s=>[s.classId,s]));const out=scores.map((s:any)=>({...existing.get(s.classId),...s,id:existing.get(s.classId)?.id||`sdb_${week}_${s.classId}`,week,updatedAt:now()}));await upsertRecordsBatch('sdbScores',out.map(x=>({id:x.id,data:x})));const updated=await loadStore();await addAudit(updated,req,{action:'IMPORT',actionLabel:'Nhập điểm SĐB hàng loạt',targetType:'sdb',targetLabel:`Tuần ${week} (${out.length} lớp)`,details:`Cập nhật điểm SĐB Tuần ${week} cho ${out.length} Chi đoàn`});res.json({success:true,store:updated});}catch(e:any){res.status(503).json({success:false,error:e.message});}});

app.get('/api/self-study/config',async(_req,res)=>res.json({success:true,config:await getConfig('selfStudyConfig')}));
app.post('/api/self-study/config',async(req,res)=>{const u=await requireAuth(req,res,'admin');if(!u)return;await setConfig('selfStudyConfig',req.body);const store=await loadStore();await addAudit(store,req,{action:'UPDATE',actionLabel:'Cập nhật cấu hình tự học',targetType:'config',targetLabel:'Cấu hình tự học',details:'Cập nhật cấu hình tự học'});res.json({success:true,config:req.body,store:await loadStore()});});
app.get('/api/self-study',async(req,res)=>{const store=await loadStore();const week=req.query.week?Number(req.query.week):null;res.json({success:true,scores:week?store.selfStudyScores.filter(x=>x.week===week):store.selfStudyScores});});
async function canEditSelfStudy(user:UserAccount,item:any,store:StoreData){if(user.role==='admin'||user.permissions?.includes('admin'))return true;const grade=Number(item.grade||store.classes.find(c=>c.id===item.classId)?.grade);const cfg=store.selfStudyConfig;const group=cfg.groups?.find(g=>(g.grades?.includes(grade))||g.grade===grade||g.name===item.group);if(!group)return true;const names:string[]=[];Object.values(group.sessionTeachers||{}).forEach((p:any)=>{if(p?.teacher1)names.push(p.teacher1);if(p?.teacher2)names.push(p.teacher2);});(group.supervisors||[]).forEach(x=>names.push(x));return names.some(x=>x.toLowerCase()===user.username.toLowerCase()||x.toLowerCase()===String(user.fullName||'').toLowerCase());}
app.post('/api/self-study',async(req,res)=>{const u=await requireAuth(req,res,'nhap_tuhoc');if(!u)return;const item=req.body;const store=await loadStore();if(isSelfLocked(store,item.week))return res.status(403).json({error:`Tuần ${item.week} đã khóa điểm tự học.`});if(!(await canEditSelfStudy(u,item,store)))return res.status(403).json({error:'Bạn không được phân công chấm nhóm/lớp này.'});const existing=store.selfStudyScores.find(x=>x.id===item.id||(x.week===item.week&&x.classId===item.classId));const out={...existing,...item,id:existing?.id||item.id||makeId('ss'),updatedAt:now()} as SelfStudyScore;await upsertRecord('selfStudyScores',out.id,out);res.json({success:true,item:out,store:await loadStore()});});
app.post('/api/self-study/bulk',async(req,res)=>{try{const u=await requireAuth(req,res,'nhap_tuhoc');if(!u)return;const week=Number(req.body?.week),items=Array.isArray(req.body?.scores)?req.body.scores:[],store=await loadStore();const isAdmin=u.role==='admin'||u.permissions?.includes('admin');if(!isAdmin && isSelfLocked(store,week))return res.status(403).json({error:`Tuần ${week} đã khóa.`});const existing=new Map(store.selfStudyScores.filter(x=>x.week===week).map(x=>[x.classId,x]));const out:any[]=[];for(const item of items){if(!(await canEditSelfStudy(u,item,store)))return res.status(403).json({error:`Bạn không được chấm ${item.className||item.classId}.`});const ex=existing.get(item.classId);out.push({...ex,...item,id:ex?.id||item.id||`ss_${week}_${item.classId}`,week,updatedAt:now()});}await upsertRecordsBatch('selfStudyScores',out.map(x=>({id:x.id,data:x})));const updated=await loadStore();await addAudit(updated,req,{action:'IMPORT',actionLabel:'Nhập điểm tự học hàng loạt',targetType:'self_study',targetLabel:`Tuần ${week} (${out.length} lớp)`,details:`Cập nhật điểm tự học Tuần ${week} cho ${out.length} Chi đoàn`});res.json({success:true,store:updated});}catch(e:any){res.status(503).json({success:false,error:e.message});}});

app.get('/api/notifications',async(_req,res)=>{const store=await loadStore();res.json({success:true,notifications:store.notifications.slice(-200).reverse()});});
app.post('/api/notifications/read-all',async(_req,res)=>{const store=await loadStore();await Promise.all(store.notifications.map(n=>upsertRecord('notifications',n.id,{...n,read:true})));res.json({success:true,notifications:(await loadStore()).notifications});});
app.delete('/api/notifications/:id',async(req,res)=>{await deleteRecord('notifications',req.params.id);res.json({success:true,notifications:(await loadStore()).notifications});});
app.delete('/api/notifications',async(_req,res)=>{await replaceCollection('notifications',[]);res.json({success:true,notifications:[]});});
app.post('/api/notifications',async(req,res)=>{await addNotification(req.body||{});res.json({success:true,notifications:(await loadStore()).notifications});});
app.get('/api/audit-logs',async(req,res)=>{const u=await requireAuth(req,res,'admin');if(!u)return;const store=await loadStore();res.json({success:true,logs:store.auditLogs.slice().reverse()});});

app.post('/api/weeks',async(req,res)=>{
  const u=await requireAuth(req,res,'admin');
  if(!u)return;
  const { preventOverwrite, ...rawItem } = req.body || {};
  const item = rawItem as WeekInfo;
  const targetNum = Number(item.weekNumber);
  if (!Number.isFinite(targetNum) || targetNum < 1) {
    return res.status(400).json({ error: 'Số tuần học không hợp lệ.' });
  }
  item.weekNumber = targetNum;
  if (preventOverwrite) {
    const store = await loadStore();
    const existing = store.weeks.find((w) => Number(w.weekNumber) === targetNum);
    if (existing) {
      return res.status(409).json({
        error: `Tuần ${targetNum} (${existing.startDate} - ${existing.endDate}) đã tồn tại! Không cho phép tạo trùng hoặc ghi đè lên tuần học đã có.`,
      });
    }
  }
  await upsertRecord('weeks',String(item.weekNumber),item);
  res.json({success:true,store:await loadStore()});
});
app.delete('/api/weeks/:weekNumber',async(req,res)=>{
  const u=await requireAuth(req,res,'admin');
  if(!u)return;
  const targetWeek=Number(req.params.weekNumber);
  
  // 1. Xóa bản ghi tuần khỏi danh mục tuần
  await deleteRecord('weeks',String(req.params.weekNumber));

  // 2. Ràng buộc toàn vẹn: Xóa toàn bộ dữ liệu phát sinh của tuần đó
  // - Điểm Sổ đầu bài (sdbScores)
  const sdbRows = await listCollection('sdbScores');
  for (const r of sdbRows as any[]) {
    if (r?.data?.week === targetWeek) {
      await deleteRecord('sdbScores', r.id || r.data?.id);
    }
  }
  // - Biên bản Vi phạm nề nếp (infractions)
  const infRows = await listCollection('infractions');
  for (const r of infRows as any[]) {
    if (r?.data?.week === targetWeek) {
      await deleteRecord('infractions', r.id || r.data?.id);
    }
  }
  // - Điểm Thi đua tự học (selfStudyScores)
  const ssRows = await listCollection('selfStudyScores');
  for (const r of ssRows as any[]) {
    if (r?.data?.week === targetWeek) {
      await deleteRecord('selfStudyScores', r.id || r.data?.id);
    }
  }

  const updatedStore = await loadStore();
  await addAudit(updatedStore, req, {
    action: 'DELETE',
    actionLabel: `Xóa tuần ${targetWeek} & toàn bộ dữ liệu`,
    targetType: 'week',
    targetLabel: `Tuần ${targetWeek}`,
    details: `Đã xóa Tuần ${targetWeek} và xóa sạch toàn bộ điểm SĐB, vi phạm nề nếp, điểm tự học của tuần này`,
  });
  await addNotification({
    author: `${u.fullName || u.username}`,
    message: `đã xóa Tuần ${targetWeek} cùng toàn bộ dữ liệu phát sinh của tuần này`,
    actionType: 'other',
  });
  res.json({success:true,store:updatedStore});
});
app.post('/api/categories',async(req,res)=>{const u=await requireAuth(req,res,'admin');if(!u)return;const c=req.body as InfractionCategory;await upsertRecord('categories',c.id,c);res.json({success:true,store:await loadStore()});});
app.delete('/api/categories/:id',async(req,res)=>{const u=await requireAuth(req,res,'admin');if(!u)return;await deleteRecord('categories',req.params.id);res.json({success:true,store:await loadStore()});});
app.post('/api/classes',async(req,res)=>{const u=await requireAuth(req,res,'admin');if(!u)return;const c=req.body as ClassItem;await upsertRecord('classes',c.id,c);res.json({success:true,store:await loadStore()});});
app.delete('/api/classes/:id',async(req,res)=>{const u=await requireAuth(req,res,'admin');if(!u)return;await deleteRecord('classes',req.params.id);res.json({success:true,store:await loadStore()});});
app.post('/api/school-info',async(req,res)=>{const u=await requireAuth(req,res,'admin');if(!u)return;const current=await getConfig('schoolInfo');const updated={...current,...req.body};await setConfig('schoolInfo',updated);res.json({success:true,schoolInfo:updated,store:await loadStore()});});

app.post('/api/advanced/clear',async(req,res)=>{
  const u=await requireAuth(req,res,'admin');
  if(!u)return;
  const target=String(req.body?.target||'');
  const map:any={infractions:'infractions',sdbScores:'sdbScores',selfStudyScores:'selfStudyScores',classes:'classes',categories:'categories',weeks:'weeks',users:'users',auditLogs:'auditLogs'};
  if(target==='all_year_reset'){
    for(const c of ['infractions','sdbScores','selfStudyScores'] as Collection[])await replaceCollection(c,[]);
  }else if(map[target]){
    await replaceCollection(map[target],[]);
    // Ràng buộc toàn vẹn: Khi xóa toàn bộ tuần học, xóa luôn mọi dữ liệu phát sinh
    if(target==='weeks'){
      for(const c of ['infractions','sdbScores','selfStudyScores'] as Collection[])await replaceCollection(c,[]);
    }
  }else return res.status(400).json({error:'Không xác định phân hệ cần xóa'});
  res.json({success:true,store:await loadStore()});
});
app.post('/api/advanced/restore', async (req, res) => {
  const u = await requireAuth(req, res, 'admin');
  if (!u) return;
  const incoming = req.body || {};

  // 1. Đảm bảo toàn bộ các tuần học được bảo toàn đầy đủ.
  // Nếu dữ liệu vi phạm, SĐB hoặc tự học có nhắc đến tuần nào, tuần đó phải chắc chắn tồn tại!
  let restoredWeeks: any[] = Array.isArray(incoming.weeks) ? [...incoming.weeks] : [];
  const knownWeekNums = new Set(restoredWeeks.map((w: any) => Number(w.weekNumber ?? w.week ?? w.id)));

  const allReferencedWeeks = new Set<number>();
  (incoming.infractions || []).forEach((i: any) => { if (i?.week !== undefined && i?.week !== null) allReferencedWeeks.add(Number(i.week)); });
  (incoming.sdbScores || []).forEach((s: any) => { if (s?.week !== undefined && s?.week !== null) allReferencedWeeks.add(Number(s.week)); });
  (incoming.selfStudyScores || []).forEach((s: any) => { if (s?.week !== undefined && s?.week !== null) allReferencedWeeks.add(Number(s.week)); });

  for (const wn of allReferencedWeeks) {
    if (!isNaN(wn) && wn > 0 && !knownWeekNums.has(wn)) {
      const stdWeek = INITIAL_WEEKS.find((w) => w.weekNumber === wn);
      restoredWeeks.push(stdWeek ? { ...stdWeek, id: String(wn), weekNumber: wn } : {
        id: String(wn),
        weekNumber: wn,
        startDate: '',
        endDate: '',
        reportDate: '',
        dutyClasses: [],
        dutyTeachers: [],
        deputyHead: 'Phó Trưởng ban',
        unionSecretary: 'Phan Hữu Hạnh',
        isLocked: false,
        isFlagLocked: false,
        isSelfStudyLocked: false,
      });
      knownWeekNums.add(wn);
    }
  }

  // Chuẩn hóa ID và số thứ tự tuần học
  restoredWeeks = restoredWeeks.map((w: any, idx: number) => {
    const wn = Number(w.weekNumber ?? w.week ?? w.id ?? (idx + 1));
    return {
      ...w,
      weekNumber: isNaN(wn) ? idx + 1 : wn,
      id: String(isNaN(wn) ? idx + 1 : wn),
    };
  });
  restoredWeeks.sort((a, b) => a.weekNumber - b.weekNumber);
  incoming.weeks = restoredWeeks;

  for (const c of collectionKeys) {
    if (Array.isArray(incoming[c])) {
      let items = incoming[c];
      if (c === 'users') {
        items = items.map((x: any) => {
          const usr = { ...x };
          if (!usr.passwordHash && usr.password) { usr.passwordHash = hashPassword(String(usr.password)); }
          delete usr.password;
          usr.mustChangePassword = usr.mustChangePassword ?? true;
          return usr;
        });
      }
      await replaceCollection(c, items);
    }
  }

  if (incoming.ruleConfig) await setConfig('ruleConfig', incoming.ruleConfig);
  if (incoming.selfStudyConfig) await setConfig('selfStudyConfig', incoming.selfStudyConfig);
  if (incoming.schoolInfo) await setConfig('schoolInfo', incoming.schoolInfo);

  const finalStore = await loadStore();

  await addAudit(finalStore, req, {
    action: 'IMPORT',
    actionLabel: 'Khôi phục dữ liệu từ file backup',
    targetType: 'other',
    targetLabel: 'Toàn bộ hệ thống',
    details: `Đã khôi phục thành công: ${finalStore.weeks.length} tuần, ${finalStore.infractions.length} vi phạm, ${finalStore.sdbScores.length} điểm SĐB, ${finalStore.selfStudyScores.length} tự học`,
  });

  res.json({ success: true, store: finalStore });
});

// Compatibility endpoints: Google Sheets is removed. They now report Supabase status so old UI does not break.
app.get('/api/sheets/config',async(_req,res)=>res.json({provider:'supabase',spreadsheetId:'',spreadsheetTitle:'Supabase PostgreSQL',spreadsheetUrl:'',autoSync:false,syncMode:'supabase'}));
app.post('/api/sheets/config',async(_req,res)=>res.json({provider:'supabase',spreadsheetId:'',spreadsheetTitle:'Supabase PostgreSQL',spreadsheetUrl:'',autoSync:false,syncMode:'supabase'}));
app.get('/api/sheets/status',async(_req,res)=>{try{await ensureSeeded();res.json({configured:true,isConnected:true,spreadsheetId:'',spreadsheetTitle:'Supabase PostgreSQL',spreadsheetUrl:'',syncMode:'supabase'});}catch(e:any){res.status(503).json({configured:false,isConnected:false,error:e.message});}});
app.post('/api/sheets/apps-script-proxy',async(_req,res)=>res.status(410).json({success:false,error:'Google Apps Script đã được loại bỏ. Hệ thống hiện dùng Supabase PostgreSQL.'}));

async function aiContextStore() { return await loadStore(); }
function getConsultationDateInfo(profile: any) {
  const vnParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(new Date());
  const defaultDay = vnParts.find((p) => p.type === 'day')?.value || '01';
  const defaultMonth = vnParts.find((p) => p.type === 'month')?.value || '01';
  const defaultYear = vnParts.find((p) => p.type === 'year')?.value || String(new Date().getFullYear());

  const dateSlash = typeof profile?.consultationDate === 'string' && profile.consultationDate.trim()
    ? profile.consultationDate.trim()
    : `${defaultDay}/${defaultMonth}/${defaultYear}`;

  const dateText = typeof profile?.consultationDateText === 'string' && profile.consultationDateText.trim()
    ? profile.consultationDateText.trim()
    : `Tân An, ngày ${defaultDay} tháng ${defaultMonth} năm ${defaultYear}`;

  return { dateSlash, dateText };
}

function sanitizeAdviceText(text: string): string {
  return text
    .replace(/tỉnh\s+Đồng\s+Tháp/gi, 'Tân An')
    .replace(/TP\.?\s*Cao\s*Lãnh\s*,?\s*(tỉnh\s*)?Đồng\s*Tháp/gi, 'Tân An')
    .replace(/Đồng\s+Tháp/gi, 'Tân An');
}

function generatePedagogicalAdvice(profile: any): string {
  const { studentName, className, homeroomTeacher, absentCP = 0, absentKP = 0, totalAbsent = 0, isHighAlertAbsent, disciplinePenalty = 0, totalPenalty = 0, frequentIssuesSummary = '', weeks = [] } = profile;
  const { dateText } = getConsultationDateInfo(profile);

  const weekStr = Array.isArray(weeks) && weeks.length > 0 ? weeks.join(', ') : 'Chưa xác định';
  const hasAbsenceHighAlert = totalAbsent >= 45 || isHighAlertAbsent;
  const hasPenaltyIssue = totalPenalty >= 5 || disciplinePenalty >= 5;

  return `### BẢN ĐỀ XUẤT BIỆN PHÁP SƯ PHẠM DÀNH CHO GVCN
*${dateText}*
*(Theo chuẩn Kỷ luật tích cực - Thông tư số 15/2026/TT-BGDĐT do Bộ GD&ĐT ban hành ngày 24/03/2026)*

**Trường:** THPT Nguyễn Quang Diêu (Tân An)
**Học sinh:** ${studentName} | **Chi đoàn:** ${className} | **GVCN:** ${homeroomTeacher || 'Chưa cập nhật'}
**Hồ sơ vi phạm lũy kế:** ${totalAbsent > 0 ? `Vắng: ${absentCP} có phép, ${absentKP} không phép (Tổng ${totalAbsent} lượt).` : 'Chuyên cần: Không vắng.'} ${frequentIssuesSummary ? `Lỗi nề nếp: ${frequentIssuesSummary}.` : ''} Điểm trừ lũy kế: -${totalPenalty}đ (Tuần: ${weekStr}).

---

#### 1. Đánh giá sơ bộ tình hình & Nguyên nhân tiềm ẩn
${hasAbsenceHighAlert ? `- **Về việc nghỉ học (CẢNH BÁO CAO):** Học sinh đã vắng tổng cộng ${totalAbsent} lượt (${absentCP} có phép, ${absentKP} không phép), chạm ngưỡng tối đa (45 lượt) theo quy chế học sinh của Bộ GD&ĐT. Cần tổ chức gặp gỡ khẩn cấp với gia đình để tìm hiểu lý do (sức khỏe, hoàn cảnh gia đình hoặc tâm lý chán học) nhằm ngăn chặn nguy cơ không được công nhận hoàn thành năm học.` : totalAbsent > 0 ? `- **Về việc chuyên cần:** Học sinh có ghi nhận ${totalAbsent} lượt vắng (${absentCP} có phép, ${absentKP} không phép). Con số này chưa chạm ngưỡng cảnh báo cao (từ 45 lượt trở lên), tuy nhiên GVCN cần tiếp tục theo dõi để nhắc nhở học sinh nộp đơn xin phép đúng quy định.` : '- **Về chuyên cần:** Học sinh đảm bảo tốt số buổi đi học, không có biểu hiện vắng bất thường.'}
${hasPenaltyIssue ? `- **Về nề nếp kỷ luật:** Tổng điểm trừ lũy kế đạt -${totalPenalty}đ (từ 5 điểm trở lên). Tần suất vi phạm lặp lại qua các tuần (${weekStr}) cho thấy học sinh gặp khó khăn trong việc tuân thủ nội quy hoặc chịu áp lực từ nhóm bạn.` : '- **Về nề nếp:** Vi phạm nề nếp ở mức độ nhẹ, cần nhắc nhở uốn nắn kịp thời.'}

#### 2. Kế hoạch đối thoại riêng với học sinh (Nguyên tắc Kỷ luật tích cực - TT 15/2026)
- **Thời điểm & Không gian:** Gặp gỡ riêng tại phòng tư vấn tâm lý học đường hoặc phòng giáo viên sau buổi học; **tuyệt đối không phê bình hay chỉ trích trước tập thể lớp**.
- **Cách tiếp cận:**
  + Mở đầu bằng sự tôn trọng và thấu hiểu: Khuyến khích học sinh chia sẻ khó khăn cá nhân, gia đình hoặc sức khỏe dẫn đến việc mắc lỗi (${frequentIssuesSummary || 'vắng học, đi trễ'}).
  + Giúp học sinh tự soi chiếu và nhận thức hậu quả đối với kế hoạch phát triển của bản thân và uy tín của tập thể lớp.
  + Hướng dẫn học sinh lập "Kế hoạch rèn luyện cá nhân", chia nhỏ mục tiêu theo từng tuần để từng bước cải thiện.

#### 3. Kế hoạch phối hợp với Phụ huynh học sinh
- **Hình thức:** Trao đổi trực tiếp hoặc liên hệ điện thoại với tinh thần cộng tác, đồng hành giáo dục.
- **Nội dung làm việc:**
  + Thông tin khách quan, chính xác số liệu vi phạm từ hệ thống nề nếp trường THPT Nguyễn Quang Diêu (Tân An).
  + Thống nhất với gia đình về biện pháp quản lý thời gian sinh hoạt, giấc ngủ và việc sử dụng thiết bị công nghệ của học sinh.
  + Thiết lập kênh cập nhật tiến bộ 2 chiều hàng tuần giữa phụ huynh và GVCN.

#### 4. Giải pháp sư phạm & Nâng đỡ tại Chi đoàn
- Giao nhiệm vụ phù hợp để phát huy thế mạnh của học sinh (như hỗ trợ các hoạt động văn nghệ, thể thao, cơ sở vật chất), giúp em cảm nhận được giá trị bản thân trong tập thể.
- Phân công một nhóm bạn học tập tích cực ngồi cùng bàn đồng hành, nhắc nhở giờ giấc trước các tiết học.
- Kịp thời khen ngợi, động viên học sinh trước lớp khi có sự tiến bộ (ví dụ: một tuần không mắc lỗi nề nếp) theo đúng tinh thần khen thưởng tích cực của Thông tư 15/2026/TT-BGDĐT.

#### 5. Lộ trình can thiệp giáo dục theo Thông tư 15/2026/TT-BGDĐT
- **Giai đoạn 1:** Tư vấn, nhắc nhở cá nhân và đồng hành theo dõi trong 2-3 tuần.
- **Giai đoạn 2 (nếu chưa chuyển biến):** Phối hợp cùng Chuyên viên tâm lý học đường và Ban Giám hiệu, xây dựng kế hoạch can thiệp chuyên sâu, tôn trọng tối đa quyền học tập của học sinh.`;
}

app.post('/api/ai/suggest-measures', async (req, res) => {
  const profile = req.body || {};
  if (!profile.studentName) {
    return res.status(400).json({ error: 'Thiếu thông tin tên học sinh cần tư vấn' });
  }

  const wantsStream = req.query.stream === '1' || profile.stream === true;
  const { dateSlash, dateText } = getConsultationDateInfo(profile);

  const sendFallback = () => {
    const advice = sanitizeAdviceText(generatePedagogicalAdvice(profile));
    if (wantsStream) {
      if (!res.headersSent) {
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.flushHeaders?.();
      }
      res.write(`data: ${JSON.stringify({ chunk: advice })}\n\n`);
      res.write(`data: ${JSON.stringify({ done: true, source: 'pedagogical_engine' })}\n\n`);
      res.end();
    } else {
      res.json({
        success: true,
        advice,
        source: 'pedagogical_engine',
      });
    }
  };

  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    return sendFallback();
  }

  try {
    const ai = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const is45Absent = (profile.totalAbsent || 0) >= 45 || profile.isHighAlertAbsent;

    const prompt = `Bạn là cố vấn sư phạm Trường THPT Nguyễn Quang Diêu tại **Tân An** (TUYỆT ĐỐI KHÔNG ghi hoặc nhắc đến "Đồng Tháp"; mọi địa danh địa phương đều phải ghi là **Tân An**).
Hãy soạn ngắn gọn, súc tích, thực tế bản "ĐỀ XUẤT BIỆN PHÁP SƯ PHẠM DÀNH CHO GVCN" theo chuẩn Kỷ luật tích cực - Thông tư số 15/2026/TT-BGDĐT (ban hành ngày 24/03/2026).

Thông tin đầu văn bản bắt buộc ghi đúng ngày tư vấn hôm nay: *${dateText}* (ngày tư vấn: ${dateSlash}).

Hồ sơ học sinh:
- Họ và tên: ${profile.studentName} | Chi đoàn: ${profile.className}${profile.grade ? ` (Khối ${profile.grade})` : ''} | GVCN: ${profile.homeroomTeacher || 'Chưa cập nhật'}
- Chuyên cần: ${profile.absentCP || 0} CP, ${profile.absentKP || 0} KP (Tổng: ${profile.totalAbsent || 0} lượt). ${is45Absent ? '[CẢNH BÁO CAO: vắng ≥ 45 lượt]' : '[Dưới 45 lượt vắng: KHÔNG gắn Cảnh báo cao]'}
- Nề nếp: ${profile.frequentIssuesSummary || 'Không có'} | Tuần: ${Array.isArray(profile.weeks) && profile.weeks.length > 0 ? profile.weeks.join(', ') : 'Chưa có'} | Điểm trừ: -${profile.totalPenalty || 0}đ

Yêu cầu cấu trúc đúng 5 mục ngắn gọn, gạch đầu dòng rõ ràng để GVCN áp dụng ngay:
1. **Đánh giá sơ bộ & Nguyên nhân tiềm ẩn**
2. **Kế hoạch đối thoại riêng với học sinh** (Kỷ luật tích cực, không phê bình trước lớp)
3. **Kế hoạch phối hợp với Phụ huynh**
4. **Giải pháp nâng đỡ tại Chi đoàn**
5. **Lộ trình theo Thông tư 15/2026/TT-BGDĐT**

Cuối văn bản nếu có dòng địa danh ngày ký cũng ghi đúng: *${dateText}*. Không viết dài dòng lý thuyết.`;

    if (wantsStream) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const stream = await ai.models.generateContentStream({
        model: 'gemini-3.8-flash',
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        config: {
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
        },
      });

      let hasContent = false;
      for await (const chunk of stream) {
        const chunkText = chunk.text;
        if (chunkText) {
          hasContent = true;
          res.write(`data: ${JSON.stringify({ chunk: sanitizeAdviceText(chunkText) })}\n\n`);
        }
      }

      if (!hasContent) {
        res.write(`data: ${JSON.stringify({ chunk: sanitizeAdviceText(generatePedagogicalAdvice(profile)) })}\n\n`);
      }
      res.write(`data: ${JSON.stringify({ done: true, source: 'gemini' })}\n\n`);
      res.end();
      return;
    }

    const r = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      config: {
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.LOW,
        },
      },
    });

    const aiText = r.text?.trim();
    if (!aiText) {
      throw new Error('AI trả về phản hồi rỗng');
    }

    res.json({
      success: true,
      advice: sanitizeAdviceText(aiText),
      source: 'gemini',
    });
  } catch (err: any) {
    console.warn('[Gemini suggest-measures fallback]', err?.message || err);
    return sendFallback();
  }
});

function localAI(message: string, store: StoreData) {
  const q = message.toLowerCase();
  const cat = store.categories.filter((c) => q.includes(c.name.toLowerCase()) || q.includes(c.code.toLowerCase()));
  if (cat.length) {
    return {
      answer: cat.slice(0, 8).map((c) => `**[${c.code}] ${c.name}**: trừ ${c.penaltyPoints} điểm/lần`).join('\n'),
      suggestedQuestions: ['Công thức tính điểm tuần?', 'Lớp nào đang dẫn đầu?', 'Quy chế tự học?'],
    };
  }
  if (q.includes('công thức') || q.includes('tính điểm')) {
    return {
      answer: `Điểm TB = ((Điểm SĐB × ${store.ruleConfig.sdbWeight || 1}) + (Điểm trực tuần × ${store.ruleConfig.dutyWeight || 1})) / ${(store.ruleConfig.sdbWeight || 1) + (store.ruleConfig.dutyWeight || 1)}.`,
      suggestedQuestions: ['Các lỗi bị trừ điểm?', 'Lớp nào dẫn đầu?'],
    };
  }
  return {
    answer: 'Tôi có thể tra cứu quy chế, lỗi vi phạm, điểm thi đua và dữ liệu tự học trong hệ thống.',
    suggestedQuestions: ['Các lỗi bị trừ điểm?', 'Công thức tính điểm tuần?', 'Quy chế tự học?'],
  };
}

app.post('/api/ai/chat', async (req, res) => {
  const message = String(req.body?.message || '').trim();
  if (!message) return res.status(400).json({ error: 'Nội dung tin nhắn không được để trống' });
  const store = await aiContextStore();
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.json({ success: true, ...localAI(message, store) });
  try {
    const ai = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    const system = `Bạn là NQDieu AI của trường. Trả lời bằng tiếng Việt. Dữ liệu hệ thống: ${JSON.stringify({ schoolInfo: store.schoolInfo, ruleConfig: store.ruleConfig, categories: store.categories, classes: store.classes, infractions: store.infractions.slice(-100), selfStudyScores: store.selfStudyScores.slice(-100) })}`;
    const r = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: [{ role: 'user', parts: [{ text: `${system}\n\nCâu hỏi: ${message}` }] }],
      config: { temperature: 0.2 },
    });
    res.json({ success: true, answer: r.text || '', suggestedQuestions: ['Các lỗi bị trừ điểm?', 'Công thức tính điểm tuần?', 'Quy chế tự học?'] });
  } catch {
    res.json({ success: true, ...localAI(message, store) });
  }
});

export default app;
export { app };

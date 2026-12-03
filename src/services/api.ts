import { ClassItem, InfractionCategory, InfractionRecord, SDBScore, WeekInfo, RuleConfig, UserAccount, UserSession, SchoolInfo, SelfStudyScore, SelfStudyConfig, SystemNotification, AuditLogRecord, ServerMetricsData, LivePingResult } from '../types';

export interface StoreData {
  classes: ClassItem[];
  categories: InfractionCategory[];
  weeks: WeekInfo[];
  ruleConfig: RuleConfig;
  sdbScores: SDBScore[];
  infractions: InfractionRecord[];
  selfStudyScores?: SelfStudyScore[];
  selfStudyConfig?: SelfStudyConfig;
  users?: UserAccount[];
  schoolInfo?: SchoolInfo;
  notifications?: SystemNotification[];
  auditLogs?: AuditLogRecord[];
}

export async function checkServerHealth(): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);
    const res = await fetch('/api/health', { signal: controller.signal });
    clearTimeout(timeoutId);
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Safely parse JSON responses from backend.
 * If server returns a 500 error / plain text / HTML (e.g. from serverless hosting),
 * this extracts the error message cleanly instead of throwing "Unexpected token 'A'".
 */
async function parseJsonResponse<T = any>(res: Response, defaultErrorMessage = 'Lỗi máy chủ'): Promise<T> {
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    if (!res.ok) {
      const cleanSnippet = text.slice(0, 160).replace(/<[^>]*>/g, '').trim();
      throw new Error(cleanSnippet || `${defaultErrorMessage} (Mã lỗi ${res.status})`);
    }
  }

  if (!res.ok) {
    throw new Error(json?.error || json?.message || `${defaultErrorMessage} (Mã lỗi ${res.status})`);
  }

  return json;
}

// Quản lý lưu trữ: Toàn bộ cơ chế localStorage đã được loại bỏ theo yêu cầu.
// Dữ liệu được lưu trữ và truy xuất trực tiếp từ Supabase qua Supabase API Web App.
export function getLocalCachedStore(): StoreData | null {
  return null;
}

export function saveLocalCachedStore(_data: StoreData): void {
  // No-op: Không lưu trữ dữ liệu thi đua vào localStorage
}

export async function fetchStoreData(): Promise<StoreData> {
  // 1. Thử tải dữ liệu từ Express Backend (/api/store)
  let serverData: StoreData | null = null;
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);
    const res = await fetch('/api/store', { signal: controller.signal });
    clearTimeout(timeoutId);
    if (res.ok) {
      serverData = await res.json();
      if (serverData && Array.isArray(serverData.classes) && serverData.classes.length > 0) {
        return serverData;
      }
    }
  } catch (_) {
    // Máy chủ có thể đang khởi động hoặc ứng dụng đang chạy ở chế độ static (Vercel)
  }

  // 2. Tự động kết nối trực tiếp với Supabase API Web App
  try {
    const sheetsModule = await import('./googleSheetsService');
    const cfg = sheetsModule.getStoredSheetsConfig();
    const targetUrl = cfg.appsScriptUrl || sheetsModule.DEFAULT_APPS_SCRIPT_URL;
    if (targetUrl && targetUrl.startsWith('http')) {
      const imported = await sheetsModule.importStoreViaAppsScript(targetUrl);
      if (imported && Object.keys(imported).length > 0) {
        const merged: StoreData = {
          classes: imported.classes || [],
          categories: imported.categories || [],
          weeks: imported.weeks || [],
          ruleConfig: imported.ruleConfig || { baseScore: 100, sdbWeight: 1, dutyWeight: 1, tieBreakerText: '' },
          sdbScores: imported.sdbScores || [],
          infractions: imported.infractions || [],
          selfStudyScores: imported.selfStudyScores || [],
          selfStudyConfig: imported.selfStudyConfig || {
            enabled: true,
            groupMode: 'by_grade',
            groups: [],
            maxCriteriaScore: 20,
            totalMaxScore: 100,
          },
          schoolInfo: imported.schoolInfo || {
            unitName: 'TRƯỜNG THPT NGUYỄN QUANG DIÊU',
            subUnitName: 'BAN QUẢN LÝ NỀ NẾP HỌC SINH',
            adminPosition: 'BCH Đoàn trường',
            adminFullName: 'Nguyễn Phúc Nguyên',
            academicYear: '2025 - 2026',
            startDateYear: '05/09/2025',
            endDateHK1: '17/01/2026',
            endDateHK2: '23/05/2026',
            summaryDate: '30/05/2026',
          },
          users: imported.users || [],
          auditLogs: imported.auditLogs || [],
        };
        sheetsModule.clearPendingLocalChanges();
        return merged;
      }
    }
  } catch (sheetsErr) {
    console.warn('Lỗi nạp dữ liệu từ Supabase Web App:', sheetsErr);
  }

  if (serverData) {
    return serverData;
  }

  throw new Error('Không thể tải dữ liệu thi đua từ Supabase');
}

export async function loginUser(username: string, password: string): Promise<{ token: string; user: UserSession }> {
  const cleanU = (username || '').trim();
  const cleanP = (password || '').trim();

  const attemptLogin = async () => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: cleanU, password: cleanP }),
    });
    const data = await parseJsonResponse(res, 'Đăng nhập không thành công');
    if (!data.success) {
      throw new Error(data.error || 'Mật khẩu hoặc tên đăng nhập không đúng');
    }
    return { token: data.token, user: data.user };
  };

  try {
    return await attemptLogin();
  } catch (err: any) {
    // If it's a network glitch / transient server response, retry once
    if (err?.message && (err.message.includes('Failed to fetch') || err.message.includes('NetworkError') || err.message.includes('502') || err.message.includes('503'))) {
      try {
        await new Promise((resolve) => setTimeout(resolve, 500));
        return await attemptLogin();
      } catch (retryErr: any) {
        throw new Error('Không thể kết nối với máy chủ. Vui lòng thử lại sau giây lát.');
      }
    }
    throw err;
  }
}

export async function loginAdmin(username: string, password: string): Promise<{ token: string; user: UserSession }> {
  return loginUser(username, password);
}

export async function checkUserAuth(token: string): Promise<{ authenticated: boolean; user?: UserSession; isNetworkError?: boolean }> {
  try {
    const res = await fetch('/api/auth/check', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401 || res.status === 403) {
      return { authenticated: false, isNetworkError: false };
    }
    if (!res.ok) {
      return { authenticated: false, isNetworkError: true };
    }
    const data = await res.json();
    return { authenticated: !!data.authenticated, user: data.user, isNetworkError: false };
  } catch {
    return { authenticated: false, isNetworkError: true };
  }
}

export async function checkAdminAuth(token: string): Promise<boolean> {
  const res = await checkUserAuth(token);
  return res.authenticated && (res.user?.role === 'admin' || res.user?.permissions?.includes('admin') || false);
}

export async function logoutAdmin(token: string): Promise<void> {
  await fetch('/api/auth/logout', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function apiVerifyCurrentPassword(token: string, currentPassword: string): Promise<{ valid: boolean; message?: string }> {
  const res = await fetch('/api/auth/verify-current-password', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ currentPassword }),
  });
  const data = await res.json();
  if (!res.ok || !data.valid) {
    throw new Error(data.error || 'Mật khẩu hiện tại không đúng');
  }
  return data;
}

export async function apiChangePassword(token: string, currentPassword: string, newPassword: string): Promise<{ success: boolean; message: string }> {
  const res = await fetch('/api/auth/change-password', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error || 'Không thể đổi mật khẩu');
  }
  return data;
}

export async function apiGetUsers(token: string): Promise<UserAccount[]> {
  const res = await fetch('/api/users', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Không thể lấy danh sách tài khoản');
  return data.users;
}

export async function apiSaveUser(userAccount: Partial<UserAccount>, token: string): Promise<{ users: UserAccount[]; store: StoreData }> {
  const res = await fetch('/api/users', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(userAccount),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Không thể lưu tài khoản');
  return { users: data.users, store: data.store };
}

export async function apiResetUserPassword(id: string, token: string): Promise<{ users: UserAccount[]; store: StoreData; message?: string }> {
  const res = await fetch(`/api/users/${id}/reset-password`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Không thể đặt lại mật khẩu');
  return { users: data.users, store: data.store, message: data.message };
}

export async function apiDeleteUser(id: string, token: string): Promise<{ users: UserAccount[]; store: StoreData }> {
  const res = await fetch(`/api/users/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Không thể xóa tài khoản');
  return { users: data.users, store: data.store };
}

export async function apiAddInfraction(record: Omit<InfractionRecord, 'id' | 'createdAt'>, token: string): Promise<StoreData> {
  const res = await fetch('/api/infractions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(record),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Không thể thêm vi phạm');
  return data.store;
}

export async function apiAddBulkInfractions(records: Omit<InfractionRecord, 'id' | 'createdAt'>[], token: string): Promise<StoreData> {
  const res = await fetch('/api/infractions/batch', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ records }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Không thể nhập hàng loạt vi phạm');
  return data.store;
}

export async function apiUpdateInfraction(id: string, record: Partial<InfractionRecord>, token: string): Promise<StoreData> {
  const res = await fetch(`/api/infractions/${id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(record),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Không thể cập nhật vi phạm');
  return data.store;
}

export async function apiDeleteInfraction(id: string, token: string): Promise<StoreData> {
  const res = await fetch(`/api/infractions/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Không thể xóa vi phạm');
  return data.store;
}

export async function apiSaveSDBScoresBatch(week: number, scores: { classId: string; score: number }[], token: string): Promise<StoreData> {
  const res = await fetch('/api/sdb-scores/batch', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ week, scores }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Không thể lưu điểm SĐB');
  return data.store;
}

export async function apiSaveWeek(weekInfo: WeekInfo, token: string): Promise<StoreData> {
  const res = await fetch('/api/weeks', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(weekInfo),
  });
  const data = await parseJsonResponse(res, 'Không thể lưu tuần học');
  return data.store;
}

export async function apiCreateWeek(weekInfo: WeekInfo, token: string): Promise<StoreData> {
  const res = await fetch('/api/weeks', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ ...weekInfo, preventOverwrite: true }),
  });
  const data = await parseJsonResponse(res, 'Không thể tạo tuần học mới');
  return data.store;
}

export async function apiSaveCategory(cat: InfractionCategory, token: string): Promise<StoreData> {
  const res = await fetch('/api/categories', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(cat),
  });
  const data = await parseJsonResponse(res, 'Không thể lưu danh mục');
  return data.store;
}

export async function apiDeleteCategory(id: string, token: string): Promise<StoreData> {
  const res = await fetch(`/api/categories/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await parseJsonResponse(res, 'Không thể xóa danh mục');
  return data.store;
}

export async function apiSaveClass(cls: ClassItem, token: string): Promise<StoreData> {
  const res = await fetch('/api/classes', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(cls),
  });
  const data = await parseJsonResponse(res, 'Không thể lưu lớp');
  return data.store;
}

export async function apiDeleteClass(id: string, token: string): Promise<StoreData> {
  const res = await fetch(`/api/classes/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await parseJsonResponse(res, 'Không thể xóa lớp');
  return data.store;
}

export async function apiDeleteWeek(weekNumber: number, token: string): Promise<StoreData> {
  const res = await fetch(`/api/weeks/${weekNumber}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await parseJsonResponse(res, 'Không thể xóa tuần học');
  return data.store;
}

export async function apiClearData(target: string, token: string): Promise<StoreData> {
  const res = await fetch('/api/advanced/clear', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ target }),
  });
  const data = await parseJsonResponse(res, 'Không thể xóa dữ liệu');
  return data.store;
}

export async function apiRestoreData(fullStore: StoreData, token: string): Promise<StoreData> {
  const res = await fetch('/api/advanced/restore', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(fullStore),
  });
  const data = await parseJsonResponse(res, 'Không thể khôi phục dữ liệu từ file');
  return data.store;
}

export async function apiUpdateSchoolInfo(schoolInfo: Partial<SchoolInfo>, token: string): Promise<{ success: boolean; schoolInfo: SchoolInfo; store: StoreData }> {
  const res = await fetch('/api/school-info', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(schoolInfo),
  });
  const data = await parseJsonResponse(res, 'Không thể cập nhật thông tin đơn vị');
  return data;
}

export async function apiGetSelfStudyConfig(): Promise<SelfStudyConfig> {
  const res = await fetch('/api/self-study/config');
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Không thể tải cấu hình tự học');
  return data.config;
}

export async function apiSaveSelfStudyConfig(config: SelfStudyConfig, token: string): Promise<{ config: SelfStudyConfig; store: StoreData }> {
  const res = await fetch('/api/self-study/config', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(config),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error || 'Không thể lưu cấu hình tự học');
  }
  return data;
}

export async function apiGetSelfStudyScores(week?: number): Promise<SelfStudyScore[]> {
  const url = week ? `/api/self-study?week=${week}` : '/api/self-study';
  const res = await fetch(url);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Không thể tải dữ liệu tự học');
  return data.scores || [];
}

export async function apiSaveSelfStudyScore(scoreItem: Partial<SelfStudyScore>, token: string): Promise<{ item: SelfStudyScore; store: StoreData }> {
  const res = await fetch('/api/self-study', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(scoreItem),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error || 'Không thể lưu điểm tự học');
  }
  return data;
}

export async function apiSaveBulkSelfStudyScores(week: number, scores: Partial<SelfStudyScore>[], token: string): Promise<{ store: StoreData }> {
  const res = await fetch('/api/self-study/bulk', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ week, scores }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error || 'Không thể lưu danh sách điểm tự học');
  }
  return data;
}

export async function apiFetchNotifications(): Promise<SystemNotification[]> {
  try {
    const res = await fetch('/api/notifications');
    const data = await res.json();
    return data.notifications || [];
  } catch {
    return [];
  }
}

export async function apiMarkAllNotificationsAsRead(): Promise<SystemNotification[]> {
  try {
    const res = await fetch('/api/notifications/read-all', { method: 'POST' });
    const data = await res.json();
    return data.notifications || [];
  } catch {
    return [];
  }
}

export async function apiDeleteNotification(id: string): Promise<SystemNotification[]> {
  try {
    const res = await fetch(`/api/notifications/${id}`, { method: 'DELETE' });
    const data = await res.json();
    return data.notifications || [];
  } catch {
    return [];
  }
}

export async function apiClearAllNotifications(): Promise<SystemNotification[]> {
  try {
    const res = await fetch('/api/notifications', { method: 'DELETE' });
    const data = await res.json();
    return data.notifications || [];
  } catch {
    return [];
  }
}

export async function apiAddNotification(entry: {
  author?: string;
  message: string;
  actionType?: 'violation' | 'selfstudy' | 'sdb' | 'login' | 'sync' | 'other';
  title?: string;
  type?: 'sync' | 'activity' | 'system';
}): Promise<SystemNotification[]> {
  try {
    const res = await fetch('/api/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entry),
    });
    const data = await res.json();
    return data.notifications || [];
  } catch {
    return [];
  }
}

export async function apiAskNQDieuAI(
  message: string,
  history?: { role: 'user' | 'assistant'; content: string }[],
  contextData?: { selectedWeek?: number; selectedClassId?: string }
): Promise<{ answer: string; suggestedQuestions?: string[] }> {
  const res = await fetch('/api/ai/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message,
      history: history || [],
      context: contextData || {},
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Trợ lý NQDieu AI không thể xử lý câu hỏi lúc này');
  }
  return {
    answer: data.answer || 'Xin lỗi, tôi chưa thể trả lời câu hỏi này.',
    suggestedQuestions: data.suggestedQuestions || [],
  };
}

export async function apiFetchAuditLogs(token?: string): Promise<AuditLogRecord[]> {
  try {
    const headers: Record<string, string> = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    const res = await fetch('/api/audit-logs', { headers });
    const data = await res.json();
    return data.auditLogs || [];
  } catch {
    return [];
  }
}

export interface CloudDatabaseStatus {
  status: 'connected' | 'error';
  databaseType: string;
  connected?: boolean;
  error?: string;
  health: {
    connected: boolean;
    writeOk: boolean;
    readOk: boolean;
    deleteOk: boolean;
    error?: string;
    projectId?: string;
    databaseId?: string;
    timestamp: string;
  };
  counts: {
    infractions: number;
    classes: number;
    weeks: number;
    sdbScores: number;
    selfStudyScores: number;
    users: number;
    auditLogs: number;
    notifications: number;
  };
  lastSyncedAt: string;
}

export async function apiFetchDatabaseStatus(): Promise<CloudDatabaseStatus | null> {
  try {
    const res = await fetch('/api/db-status');
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function apiFetchServerMetrics(token?: string): Promise<ServerMetricsData | null> {
  try {
    const headers: Record<string, string> = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    const res = await fetch('/api/admin/server-metrics', { headers });
    if (!res.ok) return null;
    return await res.json();
  } catch (err) {
    console.error('Error fetching server metrics:', err);
    return null;
  }
}

export async function apiPingTest(): Promise<LivePingResult | null> {
  try {
    const res = await fetch('/api/admin/ping-test');
    if (!res.ok) return null;
    return await res.json();
  } catch (err) {
    console.error('Error executing live ping test:', err);
    return null;
  }
}

export interface GoogleSheetsServerConfig {
  spreadsheetId: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string;
  appsScriptUrl?: string;
  syncMode?: 'appsscript' | 'oauth';
  autoSync: boolean;
  lastSyncedAt?: string;
  provider: 'googlesheets';
}

export async function apiGetGoogleSheetsConfig(token?: string): Promise<GoogleSheetsServerConfig | null> {
  try {
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const res = await fetch('/api/sheets/config', { headers });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function apiSaveGoogleSheetsConfig(
  config: Partial<GoogleSheetsServerConfig>,
  token: string
): Promise<GoogleSheetsServerConfig> {
  const res = await fetch('/api/sheets/config', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(config),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Không thể lưu cấu hình Supabase trên máy chủ');
  }
  return await res.json();
}

export async function apiGetGoogleSheetsStatus(): Promise<{
  configured: boolean;
  isConnected: boolean;
  spreadsheetId: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string;
  appsScriptUrl?: string;
  syncMode?: string;
  lastSyncedAt?: string;
} | null> {
  try {
    const res = await fetch('/api/sheets/status');
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function apiAppsScriptProxy(payload: {
  url?: string;
  action: 'ping' | 'fetch' | 'sync' | 'test';
  sheetsData?: Record<string, any[][]>;
}): Promise<any> {
  const res = await fetch('/api/sheets/apps-script-proxy', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error || 'Thao tác Supabase API không thành công');
  }
  return data;
}

export interface StudentAttentionProfile {
  studentName: string;
  className: string;
  grade?: number;
  homeroomTeacher?: string;
  absentCP: number;
  absentKP: number;
  totalAbsent: number;
  isHighAlertAbsent: boolean;
  disciplineInfractions?: Array<{
    categoryName: string;
    count: number;
  }>;
  disciplinePenalty?: number;
  totalPenalty: number;
  weeks: number[];
  frequentIssuesSummary: string;
  consultationDate?: string;
  consultationDateText?: string;
}

function sanitizeAdviceLocation(text: string): string {
  return text
    .replace(/tỉnh\s+Đồng\s+Tháp/gi, 'Tân An')
    .replace(/TP\.?\s*Cao\s*Lãnh\s*,?\s*(tỉnh\s*)?Đồng\s*Tháp/gi, 'Tân An')
    .replace(/Đồng\s+Tháp/gi, 'Tân An');
}

export async function apiSuggestMeasures(profile: StudentAttentionProfile): Promise<{
  success: boolean;
  advice: string;
  source?: 'gemini' | 'pedagogical_engine';
}> {
  const res = await fetch('/api/ai/suggest-measures', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(profile),
  });
  const data = await parseJsonResponse(res, 'Không thể tạo đề xuất biện pháp xử lý từ AI');
  return {
    ...data,
    advice: sanitizeAdviceLocation(data?.advice || ''),
  };
}

export async function apiSuggestMeasuresStream(
  profile: StudentAttentionProfile,
  onProgress: (accumulatedAdvice: string) => void
): Promise<{
  advice: string;
  source?: 'gemini' | 'pedagogical_engine';
}> {
  const res = await fetch('/api/ai/suggest-measures?stream=1', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ...profile, stream: true }),
  });

  if (!res.ok) {
    throw new Error(`Không thể tạo đề xuất biện pháp xử lý từ AI (Mã lỗi ${res.status})`);
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('text/event-stream') || !res.body) {
    const json = await parseJsonResponse(res, 'Không thể tạo đề xuất biện pháp xử lý từ AI');
    const clean = sanitizeAdviceLocation(json?.advice || '');
    onProgress(clean);
    return { advice: clean, source: json?.source };
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let accumulated = '';
  let source: 'gemini' | 'pedagogical_engine' | undefined;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const jsonStr = trimmed.slice(5).trim();
      if (!jsonStr) continue;
      try {
        const evt = JSON.parse(jsonStr);
        if (evt.chunk) {
          accumulated = sanitizeAdviceLocation(accumulated + evt.chunk);
          onProgress(accumulated);
        }
        if (evt.source) {
          source = evt.source;
        }
      } catch {
        // Ignore partial line parse errors
      }
    }
  }

  if (buffer.trim().startsWith('data:')) {
    try {
      const evt = JSON.parse(buffer.trim().slice(5).trim());
      if (evt.chunk) {
        accumulated = sanitizeAdviceLocation(accumulated + evt.chunk);
        onProgress(accumulated);
      }
      if (evt.source) source = evt.source;
    } catch {
      // Ignore
    }
  }

  return { advice: accumulated, source };
}


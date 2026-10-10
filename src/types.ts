export type GroupType = 'Nhóm I' | 'Nhóm II';

export interface StudentItem {
  id: string;
  name: string;
  gender?: 'Nam' | 'Nữ';
  role?: string; // e.g. Lớp trưởng, Bí thư, Lớp phó, Cờ đỏ...
  notes?: string;
}

export interface ClassItem {
  id: string;
  name: string;
  grade: number;
  group: GroupType;
  homeroomTeacher?: string;
  studentCount?: number;
  students?: StudentItem[];
}

export type InfractionType = 'absent_p' | 'absent_k' | 'late' | 'rule_violation' | 'other';

export interface InfractionCategory {
  id: string;
  code: string;
  name: string;
  penaltyPoints: number; // e.g. 0.25, 0.1, 0.5
  type: InfractionType;
}

export interface InfractionRecord {
  id: string;
  week: number;
  date: string; // YYYY-MM-DD
  classId: string;
  studentName?: string; // Tên học sinh vi phạm (nếu có)
  isCollective?: boolean; // Tích chọn vi phạm tập thể chi đoàn
  categoryId: string;
  categoryName: string;
  quantity: number;
  penaltyPerItem: number;
  totalPenalty: number;
  note?: string;
  createdAt: string;
}

export interface SDBScore {
  id: string;
  week: number;
  classId: string;
  score: number; // e.g. 20.000, 19.879
  lessons?: Record<string, number | null>; // Map e.g. "morning_thu2_1": 20
  totalPeriods?: number; // Số tiết đã học
  totalDeduction?: number; // Tổng điểm trừ
  note?: string;
  updatedAt: string;
}

export interface WeekInfo {
  id?: string;
  weekNumber: number;
  startDate: string; // e.g. "17/04/2026"
  endDate: string; // e.g. "23/04/2026"
  reportDate: string; // e.g. "25/04/2026"
  dutyClasses: string[]; // e.g. ["10A6", "11A3"]
  dutyTeachers: string[]; // e.g. ["Trần Thị Bé", "Nguyễn Thị Mỹ Linh"]
  deputyHead: string; // e.g. "Phó Trưởng ban BQL Nề Nếp"
  unionSecretary: string; // e.g. "Phan Hữu Hạnh"
  isLocked?: boolean; // Khóa toàn bộ (cả thi đua dưới cờ và tự học)
  isFlagLocked?: boolean; // Khóa điểm thi đua dưới cờ
  isSelfStudyLocked?: boolean; // Khóa điểm thi đua tự học
  isSelfStudyDisabled?: boolean; // Tắt chấm điểm thi đua tự học của tuần (không tính thi đua và không hiện trong thống kê)
}

export function isWeekFlagLocked(week?: WeekInfo | null): boolean {
  if (!week) return false;
  if (typeof week.isFlagLocked === 'boolean') return week.isFlagLocked;
  return week.isLocked === true;
}

export function isWeekSelfStudyLocked(week?: WeekInfo | null): boolean {
  if (!week) return false;
  if (typeof week.isSelfStudyLocked === 'boolean') return week.isSelfStudyLocked;
  return week.isLocked === true;
}

export function isWeekBothLocked(week?: WeekInfo | null): boolean {
  if (!week) return false;
  return isWeekFlagLocked(week) && isWeekSelfStudyLocked(week);
}

export function isWeekSelfStudyDisabled(week?: WeekInfo | null): boolean {
  if (!week) return false;
  return week.isSelfStudyDisabled === true;
}

export interface ClassWeeklySummary {
  classId: string;
  className: string;
  group: GroupType;
  grade: number;
  sdbScore: number;
  dutyScore: number;
  avgScore: number;
  rank: number;
  awardCode: 'T1' | 'T2' | 'F1' | 'F2';
  hasFlag: boolean;
  absentPCount: number;
  absentKCount: number;
  lateCount: number;
  totalInfractionCount: number;
  infractionSummaryText: string;
}

export interface RuleConfig {
  baseScore: number;
  sdbWeight: number;
  dutyWeight: number;
  tieBreakerText: string;
}

export type UserPermission = 'nhap_vipham' | 'nhap_sdb' | 'nhap_tuhoc' | 'admin';

export interface SessionTeachersPair {
  teacher1: string; // username hoặc họ tên GV 1
  teacher2: string; // username hoặc họ tên GV 2
}

export interface TeacherGradingEvaluation {
  teacherUsername?: string;
  teacherName?: string;
  criteriaChuyenCan: number; // Tiêu chí 1: CHUYÊN CẦN (Tối đa 20đ)
  criteriaHinhThuc: number; // Tiêu chí 2: HÌNH THỨC (Tối đa 20đ)
  criteriaNoiDung: number; // Tiêu chí 3: NỘI DUNG (Tối đa 20đ)
  criteriaNeNep: number; // Tiêu chí 4: NỀ NẾP (Tối đa 20đ)
  criteriaKetQua: number; // Tiêu chí 5: KẾT QUẢ TỰ HỌC (Tối đa 20đ)
  teacherComment?: string; // Tiêu chí 6: NHẬN XÉT CỦA GIÁO VIÊN (Không tính điểm)
  totalScore: number; // Tổng điểm do giáo viên này chấm (0 - 100đ)
  gradedAt?: string;
  isGraded?: boolean;
}

export interface SelfStudySessionScore {
  sessionNumber: number; // 1, 2, 3...
  sessionName?: string;
  dayOfWeek?: string; // e.g. "Thứ 3", "Thứ 5", "Thứ 7"
  date?: string; // YYYY-MM-DD
  supervisor?: string;
  teacher1?: string; // Tên đăng nhập GV 1
  teacher2?: string; // Tên đăng nhập GV 2
  teacher1Name?: string; // Họ và tên GV 1
  teacher2Name?: string; // Họ và tên GV 2
  teacherInCharge?: string; // Giáo viên / cán bộ phụ trách chấm

  // Phiếu chấm điểm riêng của từng Giáo viên
  teacher1Score?: TeacherGradingEvaluation;
  teacher2Score?: TeacherGradingEvaluation;

  // Điểm của từng Giáo viên chấm (0 - 100đ)
  scoreTeacher1?: number;
  scoreTeacher2?: number;

  // Điểm trung bình của buổi học = (Điểm GV1 + Điểm GV2) / 2
  totalScore: number; // Tổng điểm trung bình buổi (0 - 100)

  // 6 tiêu chí trung bình tổng hợp
  chuyenCan?: number; // Tiêu chí 1: CHUYÊN CẦN (Tối đa 20đ)
  hinhThuc?: number; // Tiêu chí 2: HÌNH THỨC (Tối đa 20đ)
  noiDung?: number; // Tiêu chí 3: NỘI DUNG (Tối đa 20đ)
  neNep?: number; // Tiêu chí 4: NỀ NẾP (Tối đa 20đ)
  ketQuaTuHoc?: number; // Tiêu chí 5: KẾT QUẢ TỰ HỌC (Tối đa 20đ)
  criteriaChuyenCan?: number;
  criteriaHinhThuc?: number;
  criteriaNoiDung?: number;
  criteriaNeNep?: number;
  criteriaKetQua?: number;
  // Tiêu chí 6: NHẬN XÉT CỦA GIÁO VIÊN (Không tính điểm)
  teacherComment?: string;
  isExempt?: boolean; // Tiết không tổ chức / Không chấm điểm
  exemptBy?: 'admin' | 'gv1' | 'gv2'; // Người thực hiện tích không chấm điểm
  exemptAuthor?: string; // Tên tài khoản thực hiện
  exemptReason?: string; // Lý do không chấm điểm (lấy từ Nhận xét GV 2)
  attendanceRate?: number;
  absentCount?: number;
  lateCount?: number;
  note?: string;
}

export interface SelfStudyGroupSetting {
  id: string;
  name: string; // e.g. "Nhóm Khối 10", "Nhóm Khối 11", "Nhóm Khối 12" hoặc "Nhóm I", "Nhóm II"
  grade?: number; // Khối 10, 11, 12 hoặc tất cả
  grades?: number[];
  sessionsPerWeek: number; // Số buổi tự học / tuần (mặc định: 3 buổi)
  daysOfWeek: string[]; // Các thứ tự học hàng tuần (vd: ["Thứ 3", "Thứ 5", "Thứ 7"])
  sessionTeachers?: Record<number, SessionTeachersPair>; // Phân công 2 GV phụ trách mỗi buổi (Buổi 1, Buổi 2, Buổi 3...)
  teachersPerSession?: Record<number, string>; // Fallback tương thích
  supervisors?: string[];
}

export interface CriteriaMaxScores {
  criteriaChuyenCan: number; // 1. Chuyên cần (mặc định 20)
  criteriaHinhThuc: number;  // 2. Hình thức (mặc định 20)
  criteriaNoiDung: number;   // 3. Nội dung (mặc định 20)
  criteriaNeNep: number;     // 4. Nề nếp (mặc định 20)
  criteriaKetQua: number;    // 5. Kết quả tự học (mặc định 20)
}

export interface SelfStudyConfig {
  enabled?: boolean; // Bật / Tắt tính năng Quản lý tự học & Tính điểm thi đua tự học
  groupMode: 'by_grade' | 'by_group' | 'custom'; // Chia theo khối (3 nhóm) hay Nhóm thi đua (2 nhóm)
  groups: SelfStudyGroupSetting[];
  maxCriteriaScore: number; // 20
  criteriaMaxScores?: CriteriaMaxScores; // Điểm tối đa theo 5 tiêu chí chấm điểm
  totalMaxScore: number; // 100
  updatedAt?: string;
}

export interface SelfStudyScore {
  id: string;
  week: number;
  classId: string;
  className?: string;
  grade?: number;
  group?: string; // Tên nhóm thi đua tự học
  sessions: SelfStudySessionScore[]; // Chi tiết từng buổi tự học trong tuần (Buổi 1, Buổi 2, Buổi 3...)
  score: number; // Điểm trung bình tự học trong tuần (thang 100)
  sessionsCount?: number; // Số buổi tự học trong tuần
  attendanceRate?: number; // Tỷ lệ chuyên cần tự học (%)
  presentCount?: number;
  totalStudents?: number;
  absentPCount?: number;
  absentKCount?: number;
  lateCount?: number;
  violationCount?: number;
  disciplineRating?: 'Xuất sắc' | 'Tốt' | 'Khá' | 'Trung bình' | 'Yếu';
  rank?: number; // Hạng trong toàn trường
  groupRank?: number; // Hạng trong nhóm
  note?: string;
  supervisor?: string; // GV phụ trách
  hasFlag?: boolean; // Tích chọn nhận cờ thi đua tuần (admin chọn)
  isExempt?: boolean; // Miễn thi đua tự học trong tuần
  updatedAt?: string;
}

export interface UserAccount {
  id: string;
  username: string;
  password?: string;
  fullName: string;
  position?: string; // Chức vụ: ví dụ "Phó Bí thư Đoàn trường", "Cán bộ Trực tuần"...
  role: 'admin' | 'user';
  permissions: UserPermission[];
  mustChangePassword?: boolean;
  createdAt?: string;
}

export interface SchoolInfo {
  unitName: string; // 1. Tên đơn vị (e.g. TRƯỜNG THPT NGUYỄN QUANG DIÊU)
  subUnitName?: string; // e.g. BAN QUẢN LÝ NỀ NẾP HỌC SINH
  adminPosition: string; // 2. Chức vụ của tài khoản admin (e.g. Phó Bí thư Đoàn trường)
  adminFullName?: string; // Tên admin (e.g. Nguyễn Phúc Nguyên)
  academicYear: string; // 3. Năm học (e.g. 2025 - 2026)
  startDateYear: string; // 4. Ngày bắt đầu năm học (e.g. 05/09/2025)
  endDateHK1: string; // 5. Ngày kết thúc HKI (e.g. 17/01/2026)
  endDateHK2: string; // 6. Ngày kết thúc HKII (e.g. 23/05/2026)
  summaryDate: string; // 7. Ngày tổng kết (e.g. 30/05/2026)
}

export interface UserSession {
  username: string;
  fullName?: string;
  position?: string; // Chức vụ
  role: 'admin' | 'user';
  permissions: UserPermission[];
  mustChangePassword?: boolean;
  token?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  suggestedQuestions?: string[];
}

export interface SystemNotification {
  id: string;
  type: 'sync' | 'activity' | 'system';
  title?: string;
  message: string;
  author?: string; // e.g. "GV: Nguyễn Văn A", "Admin: Nguyễn Phúc Nguyên"
  timestamp: string;
  read: boolean;
  actionType?: 'violation' | 'selfstudy' | 'sdb' | 'login' | 'sync' | 'other';
}

export type AuditLogActionType = 'CREATE' | 'UPDATE' | 'DELETE' | 'RESET' | 'IMPORT';

export type AuditLogTargetModule =
  | 'infraction'
  | 'sdb'
  | 'self_study'
  | 'user'
  | 'class'
  | 'category'
  | 'week'
  | 'school_info'
  | 'config'
  | 'other';

export interface AuditLogRecord {
  id: string;
  action: AuditLogActionType; // 'CREATE' (Nhập mới), 'UPDATE' (Chỉnh sửa), 'DELETE' (Xóa), 'RESET' (Reset), 'IMPORT' (Nạp dữ liệu)
  actionLabel: string; // Tên ngắn gọn: e.g. "Nhập vi phạm", "Chỉnh sửa vi phạm", "Nhập điểm SĐB", "Chấm điểm tự học", "Đổi mật khẩu"...
  targetType: AuditLogTargetModule; // Phân hệ: 'infraction', 'sdb', 'self_study', 'user', 'class', 'category', 'week', 'school_info', 'config', 'other'
  targetLabel: string; // Đối tượng tác động: e.g. "Chi đoàn 10A1 (Tuần 22)", "Tài khoản @gv_10a1", "Tuần 31", "Cấu hình tự học"...
  details: string; // Chi tiết cụ thể nội dung được thêm/sửa
  user: string; // Username của người thực hiện
  username?: string; // Tên tài khoản
  userFullName: string; // Họ tên đầy đủ người thực hiện
  userPosition?: string; // Chức vụ người thực hiện
  userRole: 'admin' | 'user'; // Vai trò
  timestamp: string; // Thời gian ISO
  ip?: string;
}

export interface LivePingResult {
  success: boolean;
  latencyMs: number;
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
  timestamp: string;
}

export interface ServerMetricsData {
  server: {
    status: string;
    mode: string;
    uptimeSeconds: number;
    startTime: string;
    currentTime: string;
    nodeVersion: string;
    platform: string;
    osRelease: string;
    osType: string;
    totalMemory: number;
    freeMemory: number;
    cpuCount: number;
    cpuModel: string;
    port: number;
    environment: string;
    reverseProxy: string;
  };
  processMemory: {
    rss: number;
    heapTotal: number;
    heapUsed: number;
    external: number;
    arrayBuffers: number;
  };
  database: {
    type: string;
    architecture: string;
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
    projectId: string;
    databaseId: string;
    localDbFileSize: number;
    localDbLastModified: string | null;
    counts: {
      infractions: number;
      classes: number;
      students: number;
      weeks: number;
      categories: number;
      sdbScores: number;
      selfStudyScores: number;
      users: number;
      auditLogs: number;
      notifications: number;
    };
    partitions: {
      classesPartitions: number;
      infractionsPartitions: number;
      sdbPartitions: number;
      selfStudyPartitions: number;
      maxDocSizeLimit: string;
      chunkSafetyLimit: string;
    };
  };
  sessions: {
    activeTokensCount: number;
    sessionTtl: string;
  };
  aiServices: {
    provider: string;
    status: string;
    chatAssistant: string;
  };
  traffic: {
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    lastRequestTime: string;
    successRate: string;
  };
  quotas?: {
    aiGemini: {
      model: string;
      requestsToday: number;
      dailyLimit: number;
      remainingToday: number;
      requestsThisMinute: number;
      minuteLimit: number;
      remainingThisMinute: number;
      tokensPerMinuteLimit: number;
      resetSchedule: string;
      tier: string;
      status: string;
      fallbackStrategy: string;
    };
    firestore: {
      readsToday: number;
      dailyReadLimit: number;
      remainingReadsToday: number;
      writesToday: number;
      dailyWriteLimit: number;
      remainingWritesToday: number;
      deletesToday: number;
      dailyDeleteLimit: number;
      remainingDeletesToday: number;
      storageUsedBytes: number;
      storageLimitBytes: number;
      remainingStorageBytes: number;
      maxDocumentSizeBytes: number;
      largestCurrentChunkBytes: number;
      tier: string;
      resetSchedule: string;
    };
    serverAndNetwork: {
      apiRequestsToday: number;
      dailyRecommendedCapacity: number;
      remainingApiCapacity: number;
      networkEgressTodayBytes: number;
      dailyEgressLimitBytes: number;
      remainingEgressBytes: number;
      maxPayloadUploadBytes: number;
      activeSessions: number;
      maxConcurrentSessionsLimit: number;
      remainingSessionsCapacity: number;
      rateLimitPerMinute: number;
      proxyPort: number;
    };
    compute: {
      totalRamBytes: number;
      freeRamBytes: number;
      processHeapUsedBytes: number;
      processHeapTotalBytes: number;
      processRssBytes: number;
      cpuCount: number;
      containerRamLimit: string;
    };
  };
}

export interface StoreData {
  schoolInfo: SchoolInfo;
  classes: ClassItem[];
  categories: InfractionCategory[];
  weeks: WeekInfo[];
  ruleConfig: RuleConfig;
  sdbScores: SDBScore[];
  infractions: InfractionRecord[];
  selfStudyScores: SelfStudyScore[];
  selfStudyConfig: SelfStudyConfig;
  users?: UserAccount[];
  auditLogs?: AuditLogRecord[];
}




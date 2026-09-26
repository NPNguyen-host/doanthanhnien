import { ClassItem, InfractionCategory, InfractionRecord, SDBScore, WeekInfo, RuleConfig, SchoolInfo, SelfStudyScore, SelfStudyConfig, UserAccount } from '../types';

export interface MasterRule {
  tt: number;
  code: string;
  detail: string;
}

export const MASTER_RULES: MasterRule[] = [
  { tt: 1, code: 'VP 1.1', detail: 'Không siêng năng trong học tập (không thuộc/chuẩn bị/làm/ghi/vượt bài, thiếu dụng cụ/tài liệu học)' },
  { tt: 2, code: 'VP 1.2', detail: 'Học/thi online chưa nghiêm túc (không ghi bài, đăng nhập trễ không lý do)' },
  { tt: 3, code: 'VP 2.1', detail: 'Đi học trễ giờ / Đăng nhập trễ giờ học online' },
  { tt: 4, code: 'VP 2.2', detail: 'Không chấp hành phân công của tổ, lớp, GVCN, GVBM' },
  { tt: 5, code: 'VP 2.3', detail: 'Chạy xe trong sân trường; đỗ xe không đúng chỗ quy định' },
  { tt: 6, code: 'VP 2.4', detail: 'Trang phục/đồng phục không đúng, thiếu logo/phù hiệu/huy hiệu Đoàn, sơn/móng tay loè loẹt' },
  { tt: 7, code: 'VP 2.5', detail: 'Thái độ học tập không nghiêm túc (nói chuyện, làm việc riêng, ngủ gật trong giờ)' },
  { tt: 8, code: 'VP 3.1', detail: 'Vắng không tham gia hoạt động trường/lớp (sinh hoạt tập thể, thể dục, HĐTN, HN, ĐT)' },
  { tt: 9, code: 'VP 3.2', detail: 'Nghỉ học không có phụ huynh xin phép (không phép)' },
  { tt: 10, code: 'VP 3.3', detail: 'Nói chuyện riêng trong giờ sinh hoạt tập thể bị Cờ đỏ/Thầy cô ghi nhận' },
  { tt: 11, code: 'VP 4.1', detail: 'Nghỉ không đúng vị trí quy định, không xếp hàng đúng vị trí lớp' },
  { tt: 12, code: 'VP 4.2', detail: 'Ăn kẹo cao su trong khuôn viên trường' },
  { tt: 13, code: 'VP 4.3', detail: 'Ăn quà bánh trong lớp; xả rác, vứt vỏ bánh; không tiết kiệm điện/nước/tài sản chung' },
  { tt: 14, code: 'VP 4.4', detail: 'Đầu tóc sai quy định; xỏ khuyên tai sai quy định' },
  { tt: 15, code: 'VP 4.5', detail: 'Mang tài sản giá trị cao (vàng, kim cương) hoặc mang quá nhiều tiền đến trường' },
  { tt: 16, code: 'VP 5.1', detail: 'Sử dụng điện thoại di động khi chưa được giáo viên cho phép' },
  { tt: 17, code: 'VP 5.2', detail: 'Tự ý bỏ giờ học, bỏ giờ sinh hoạt tập thể' },
  { tt: 18, code: 'VP 5.3', detail: 'Nói tục, chửi thề, khiêu khích, thô bạo (kể cả trên MXH); tập trung xem đánh nhau' },
  { tt: 19, code: 'VP 5.4', detail: 'Tự ý ra khỏi trường trong buổi học/giờ ra chơi; leo/chui rào' },
  { tt: 20, code: 'VP 5.5', detail: 'Vi phạm ATGT: Lái xe trên 50cc khi chưa có GPLX' },
  { tt: 21, code: 'VP 5.6', detail: 'Hút thuốc / thuốc lá điện tử trong trường' },
  { tt: 22, code: 'VP 5.7', detail: 'Đưa thông tin/hình ảnh/video trường lớp/cá nhân lên MXH chưa xin phép' },
  { tt: 23, code: 'VP 5.8', detail: 'Chạy xe quá tốc độ' },
  { tt: 24, code: 'VP 20.1', detail: 'ĐẶC BIỆT NGHIÊM TRỌNG: Vi phạm ATGT bị Công an gửi biên bản về trường' },
  { tt: 25, code: 'VP 20.2', detail: 'ĐẶC BIỆT NGHIÊM TRỌNG: Đánh nhau, vỗ hùa, mua bán, vi phạm pháp luật/tệ nạn' },
  { tt: 26, code: 'VP 20.3', detail: 'ĐẶC BIỆT NGHIÊM TRỌNG: Vô lễ, xúc phạm uy tín danh dự thầy cô/nhân viên' },
  { tt: 27, code: 'VP 20.4', detail: 'ĐẶC BIỆT NGHIÊM TRỌNG: Gian lận trong thi cử, kiểm tra' },
];

export const RULE_DETAILS_MAP: Record<string, string> = {
  'VP1.1': 'Không siêng năng trong học tập (không thuộc/chuẩn bị/làm/ghi/vượt bài, thiếu dụng cụ/tài liệu học)',
  'VP1.2': 'Học/thi online chưa nghiêm túc (không ghi bài, đăng nhập trễ không lý do)',
  'VP2.1': 'Đi học trễ giờ / Đăng nhập trễ giờ học online',
  'VP2.2': 'Không chấp hành phân công của tổ, lớp, GVCN, GVBM',
  'VP2.3': 'Chạy xe trong sân trường; đỗ xe không đúng chỗ quy định',
  'VP2.4': 'Trang phục/đồng phục không đúng, thiếu logo/phù hiệu/huy hiệu Đoàn, sơn/móng tay loè loẹt',
  'VP2.5': 'Thái độ học tập không nghiêm túc (nói chuyện, làm việc riêng, ngủ gật trong giờ)',
  'VP3.1': 'Vắng không tham gia hoạt động trường/lớp (sinh hoạt tập thể, thể dục, HĐTN, HN, ĐT)',
  'VP3.2': 'Nghỉ học không có phụ huynh xin phép (không phép)',
  'VP3.3': 'Nói chuyện riêng trong giờ sinh hoạt tập thể bị Cờ đỏ/Thầy cô ghi nhận',
  'VP4.1': 'Nghỉ không đúng vị trí quy định, không xếp hàng đúng vị trí lớp',
  'VP4.2': 'Ăn kẹo cao su trong khuôn viên trường',
  'VP4.3': 'Ăn quà bánh trong lớp; xả rác, vứt vỏ bánh; không tiết kiệm điện/nước/tài sản chung',
  'VP4.4': 'Đầu tóc sai quy định; xỏ khuyên tai sai quy định',
  'VP4.5': 'Mang tài sản giá trị cao (vàng, kim cương) hoặc mang quá nhiều tiền đến trường',
  'VP5.1': 'Sử dụng điện thoại di động khi chưa được giáo viên cho phép',
  'VP5.2': 'Tự ý bỏ giờ học, bỏ giờ sinh hoạt tập thể',
  'VP5.3': 'Nói tục, chửi thề, khiêu khích, thô bạo (kể cả trên MXH); tập trung xem đánh nhau',
  'VP5.4': 'Tự ý ra khỏi trường trong buổi học/giờ ra chơi; leo/chui rào',
  'VP5.5': 'Vi phạm ATGT: Lái xe trên 50cc khi chưa có GPLX',
  'VP5.6': 'Hút thuốc / thuốc lá điện tử trong trường',
  'VP5.7': 'Đưa thông tin/hình ảnh/video trường lớp/cá nhân lên MXH chưa xin phép',
  'VP5.8': 'Chạy xe quá tốc độ',
  'VP20.1': 'ĐẶC BIỆT NGHIÊM TRỌNG: Vi phạm ATGT bị Công an gửi biên bản về trường',
  'VP20.2': 'ĐẶC BIỆT NGHIÊM TRỌNG: Đánh nhau, vỗ hùa, mua bán, vi phạm pháp luật/tệ nạn',
  'VP20.3': 'ĐẶC BIỆT NGHIÊM TRỌNG: Vô lễ, xúc phạm uy tín danh dự thầy cô/nhân viên',
  'VP20.4': 'ĐẶC BIỆT NGHIÊM TRỌNG: Gian lận trong thi cử, kiểm tra',
};

export const getRuleDetail = (code?: string): string => {
  if (!code || !code.trim()) return 'Thông tin / Điểm danh / Nhắc nhở';
  const cleanCode = code.replace(/\s+/g, '').toUpperCase();
  return RULE_DETAILS_MAP[cleanCode] || 'Nội quy học sinh';
};

export const INITIAL_CLASSES: ClassItem[] = [
  // Khối 10
  { id: '10A1', name: '10A1', grade: 10, group: 'Nhóm I', homeroomTeacher: 'Nguyễn Văn A', studentCount: 42 },
  { id: '10A2', name: '10A2', grade: 10, group: 'Nhóm I', homeroomTeacher: 'Lê Thị B', studentCount: 40 },
  { id: '10A3', name: '10A3', grade: 10, group: 'Nhóm II', homeroomTeacher: 'Hoàng Văn E', studentCount: 40 },
  { id: '10A4', name: '10A4', grade: 10, group: 'Nhóm I', homeroomTeacher: 'Trần Văn C', studentCount: 41 },
  { id: '10A5', name: '10A5', grade: 10, group: 'Nhóm II', homeroomTeacher: 'Đặng Thị F', studentCount: 42 },
  { id: '10A6', name: '10A6', grade: 10, group: 'Nhóm II', homeroomTeacher: 'Trần Thị Bé', studentCount: 41 },
  { id: '10A7', name: '10A7', grade: 10, group: 'Nhóm I', homeroomTeacher: 'Phạm Thị D', studentCount: 39 },

  // Khối 11
  { id: '11A1', name: '11A1', grade: 11, group: 'Nhóm I', homeroomTeacher: 'Vũ Văn G', studentCount: 43 },
  { id: '11A2', name: '11A2', grade: 11, group: 'Nhóm I', homeroomTeacher: 'Nông Thị H', studentCount: 40 },
  { id: '11A3', name: '11A3', grade: 11, group: 'Nhóm II', homeroomTeacher: 'Nguyễn Thị Mỹ Linh', studentCount: 44 },
  { id: '11A4', name: '11A4', grade: 11, group: 'Nhóm I', homeroomTeacher: 'Bùi Văn I', studentCount: 42 },
  { id: '11A5', name: '11A5', grade: 11, group: 'Nhóm II', homeroomTeacher: 'Ngô Văn L', studentCount: 40 },
  { id: '11A6', name: '11A6', grade: 11, group: 'Nhóm II', homeroomTeacher: 'Dương Thị M', studentCount: 42 },
  { id: '11A7', name: '11A7', grade: 11, group: 'Nhóm II', homeroomTeacher: 'Lý Văn N', studentCount: 41 },
  { id: '11A8', name: '11A8', grade: 11, group: 'Nhóm I', homeroomTeacher: 'Đỗ Thị K', studentCount: 41 },

  // Khối 12
  { id: '12A1', name: '12A1', grade: 12, group: 'Nhóm I', homeroomTeacher: 'Mai Văn O', studentCount: 45 },
  { id: '12A2', name: '12A2', grade: 12, group: 'Nhóm I', homeroomTeacher: 'Nguyễn Thị P', studentCount: 43 },
  { id: '12A3', name: '12A3', grade: 12, group: 'Nhóm I', homeroomTeacher: 'Trần Văn Q', studentCount: 42 },
  { id: '12A4', name: '12A4', grade: 12, group: 'Nhóm II', homeroomTeacher: 'Phan Văn S', studentCount: 43 },
  { id: '12A5', name: '12A5', grade: 12, group: 'Nhóm I', homeroomTeacher: 'Trịnh Thị R', studentCount: 44 },
  { id: '12A6', name: '12A6', grade: 12, group: 'Nhóm II', homeroomTeacher: 'Lương Thị T', studentCount: 41 },
  { id: '12A7', name: '12A7', grade: 12, group: 'Nhóm II', homeroomTeacher: 'Đinh Văn U', studentCount: 40 },
  { id: '12A8', name: '12A8', grade: 12, group: 'Nhóm II', homeroomTeacher: 'Võ Thị V', studentCount: 42 },
];

export const INITIAL_CATEGORIES: InfractionCategory[] = [
  { id: 'CAT_01', code: 'VP2.1', name: 'MTT 10 phút đầu giờ', penaltyPoints: 2, type: 'rule_violation' },
  { id: 'CAT_02', code: 'VP2.1', name: 'Tập trung trễ TD, SHDC', penaltyPoints: 2, type: 'late' },
  { id: 'CAT_03', code: 'VP4.3', name: 'Vệ sinh lớp chưa tốt', penaltyPoints: 2, type: 'rule_violation' },
  { id: 'CAT_04', code: 'VP3.1', name: 'MTT tiết chào cờ', penaltyPoints: 2, type: 'rule_violation' },
  { id: 'CAT_05', code: 'VP4.3', name: 'Không đèn, quạt điện khi ra khỏi phòng', penaltyPoints: 2, type: 'rule_violation' },
  { id: 'CAT_06', code: 'VP2.1', name: '10p đầu giờ chưa vào lớp', penaltyPoints: 1, type: 'late' },
  { id: 'CAT_07', code: 'VP4.3', name: 'VS học bàn không tốt', penaltyPoints: 1, type: 'rule_violation' },
  { id: 'CAT_08', code: 'VP1.1', name: 'Vi phạm khác ở mức độ nhẹ', penaltyPoints: 1, type: 'other' },
  { id: 'CAT_09', code: 'VP5.7', name: 'Vi phạm khác ở mức độ nặng', penaltyPoints: 1, type: 'other' },
  { id: 'CAT_10', code: 'VP3.1', name: 'Tập TD giữa giờ chưa tốt', penaltyPoints: 2, type: 'rule_violation' },
  { id: 'CAT_11', code: 'VP2.1', name: 'Đi trễ', penaltyPoints: 1, type: 'late' },
  { id: 'CAT_12', code: 'VP2.4', name: 'Không huy hiệu Đoàn', penaltyPoints: 1, type: 'rule_violation' },
  { id: 'CAT_13', code: 'VP3.1', name: 'Không tham gia hoạt động', penaltyPoints: 1, type: 'rule_violation' },
  { id: 'CAT_14', code: 'VP2.4', name: 'Mang dép', penaltyPoints: 1, type: 'rule_violation' },
  { id: 'CAT_15', code: 'VP2.2', name: 'BCS vắng họp KP', penaltyPoints: 1, type: 'rule_violation' },
  { id: 'CAT_16', code: 'VP2.4', name: 'Không thắt lưng (nam)', penaltyPoints: 1, type: 'rule_violation' },
  { id: 'CAT_17', code: 'VP4.4', name: 'Nhuộm tóc', penaltyPoints: 1, type: 'rule_violation' },
  { id: 'CAT_18', code: 'VP2.3', name: 'Chạy hoặc ngồi trên xe đẩy vào trường', penaltyPoints: 1, type: 'rule_violation' },
  { id: 'CAT_19', code: '', name: 'Vắng CP', penaltyPoints: 0, type: 'absent_p' },
  { id: 'CAT_20', code: 'VP3.2', name: 'Vắng KP', penaltyPoints: 0, type: 'absent_k' },
  { id: 'CAT_21', code: 'VP5.1', name: 'Sử dụng điện thoại khi GV chưa cho phép', penaltyPoints: 1, type: 'rule_violation' },
  { id: 'CAT_22', code: 'VP2.4', name: 'Không đồng phục', penaltyPoints: 1, type: 'rule_violation' },
  { id: 'CAT_23', code: 'VP5.2', name: 'Cúp tiết', penaltyPoints: 2, type: 'absent_k' },
  { id: 'CAT_24', code: 'VP3.2', name: 'Vắng tự học', penaltyPoints: 1, type: 'absent_k' },
  { id: 'CAT_25', code: 'VP5.8', name: 'Chạy xe quá tốc độ', penaltyPoints: 1, type: 'rule_violation' },
  { id: 'CAT_26', code: 'VP5.5', name: 'Nói tục', penaltyPoints: 1, type: 'rule_violation' },
  { id: 'CAT_27', code: 'VP3.1', name: 'Không tham gia TD giữa giờ', penaltyPoints: 1, type: 'rule_violation' },
  { id: 'CAT_28', code: 'VP2.4', name: 'Không phù hiệu', penaltyPoints: 1, type: 'rule_violation' },
  { id: 'CAT_29', code: 'VP2.4', name: 'Không logo', penaltyPoints: 1, type: 'rule_violation' },
  { id: 'CAT_30', code: '', name: 'Nhắc nhở', penaltyPoints: 0, type: 'other' },
  { id: 'CAT_31', code: 'VP4.3', name: 'Mua thức ăn ngoài cổng trường trong giờ học', penaltyPoints: 1, type: 'rule_violation' },
];

// Function to generate standard 35 academic weeks for the school year
export function generateStandardSchoolWeeks(classes: ClassItem[] = INITIAL_CLASSES): WeekInfo[] {
  const weeks: WeekInfo[] = [];
  const classIds = classes.map((c) => c.id);
  const teacherMap: Record<string, string> = {};
  classes.forEach((c) => {
    if (c.homeroomTeacher) teacherMap[c.id] = c.homeroomTeacher;
  });

  // Start Date: 05/09/2025 (Friday - Opening Ceremony) -> Week 1 to 13/09/2025
  // Regular Monday-to-Saturday schedule starts Monday 15/09/2025
  let curMonday = new Date(2025, 8, 8); // 08/09/2025

  const formatDate = (d: Date) => {
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  };

  for (let w = 1; w <= 35; w++) {
    let startDateStr = '';
    let endDateStr = '';
    let reportDateStr = '';

    if (w === 1) {
      startDateStr = '05/09/2025';
      const sat = new Date(curMonday.getTime() + 5 * 24 * 60 * 60 * 1000);
      endDateStr = formatDate(sat); // 13/09/2025
      const rep = new Date(curMonday.getTime() + 7 * 24 * 60 * 60 * 1000);
      reportDateStr = formatDate(rep); // 15/09/2025
    } else {
      const mon = new Date(curMonday.getTime() + (w - 1) * 7 * 24 * 60 * 60 * 1000);
      const sat = new Date(mon.getTime() + 5 * 24 * 60 * 60 * 1000);
      const rep = new Date(mon.getTime() + 7 * 24 * 60 * 60 * 1000);
      startDateStr = formatDate(mon);
      endDateStr = formatDate(sat);
      reportDateStr = formatDate(rep);
    }

    // Rotate duty classes across 23 classes
    const idx1 = ((w - 1) * 2) % classIds.length;
    const idx2 = ((w - 1) * 2 + 1) % classIds.length;
    const cls1 = classIds[idx1] || '10A1';
    const cls2 = classIds[idx2] || '11A1';
    const t1 = teacherMap[cls1] || '';
    const t2 = teacherMap[cls2] || '';

    weeks.push({
      weekNumber: w,
      startDate: startDateStr,
      endDate: endDateStr,
      reportDate: reportDateStr,
      dutyClasses: [cls1, cls2],
      dutyTeachers: [t1, t2].filter(Boolean),
      deputyHead: 'Phó Trưởng ban',
      unionSecretary: 'Phan Hữu Hạnh',
      isFlagLocked: false,
      isSelfStudyLocked: false,
      isLocked: false,
    });
  }

  return weeks;
}

export const INITIAL_WEEKS: WeekInfo[] = generateStandardSchoolWeeks();

export function getCurrentAcademicWeek(weeks: WeekInfo[], schoolInfo?: SchoolInfo): number {
  if (!weeks || weeks.length === 0) return 1;
  const now = new Date();

  const parseDate = (dStr: string) => {
    if (!dStr) return null;
    const clean = dStr.trim();
    if (clean.includes('/')) {
      const parts = clean.split('/').map(Number);
      if (parts.length === 3) {
        return new Date(parts[2], parts[1] - 1, parts[0], 0, 0, 0);
      }
    }
    const d = new Date(clean);
    return isNaN(d.getTime()) ? null : d;
  };

  // 1. Check exact match
  for (const w of weeks) {
    const start = parseDate(w.startDate);
    const end = parseDate(w.endDate);
    if (start && end) {
      // include through Sunday (end + 2 days)
      const endSunday = new Date(end.getTime() + 2 * 24 * 60 * 60 * 1000 - 1);
      if (now >= start && now <= endSunday) {
        return w.weekNumber;
      }
    }
  }

  // 2. If before school year, return first week
  const firstWeek = weeks[0];
  const firstStart = parseDate(firstWeek?.startDate);
  if (firstStart && now < firstStart) {
    return firstWeek.weekNumber;
  }

  // 3. Otherwise find closest passed week
  let latestPassed = weeks[0]?.weekNumber || 1;
  for (const w of weeks) {
    const start = parseDate(w.startDate);
    if (start && now >= start) {
      latestPassed = w.weekNumber;
    }
  }

  return latestPassed;
}

export const INITIAL_RULE_CONFIG: RuleConfig = {
  baseScore: 20,
  sdbWeight: 0.5,
  dutyWeight: 0.5,
  tieBreakerText:
    '1. Nếu có nhiều lớp đồng hạng nhất thì xét trao cờ cho lớp có số lượt vắng ít nhất (tính tổng Vắng CP và Vắng KP để so sánh).\n2. Nếu có đồng hạng và đồng số lượt vắng ở mỗi nhóm thì trao tối đa 2 cờ luân lưu ở mỗi nhóm. Có từ 3 lớp trở lên đồng hạng đồng lượt vắng ở mỗi nhóm thì không trao cờ luân lưu tuần đó.',
};

export const INITIAL_SDB_SCORES: SDBScore[] = [];

export const INITIAL_INFRACTIONS: InfractionRecord[] = [];

export const INITIAL_SCHOOL_INFO: SchoolInfo = {
  unitName: 'TRƯỜNG THPT NGUYỄN QUANG DIÊU',
  subUnitName: 'BAN QUẢN LÝ NỀ NẾP HỌC SINH',
  adminPosition: 'BCH Đoàn trường',
  adminFullName: 'Nguyễn Phúc Nguyên',
  academicYear: '2025 - 2026',
  startDateYear: '05/09/2025',
  endDateHK1: '17/01/2026',
  endDateHK2: '23/05/2026',
  summaryDate: '30/05/2026',
};

// Initial User Accounts with permissions (rỗng ban đầu)
export const INITIAL_USERS: UserAccount[] = [];

// Default Self-Study Configuration: 2 GV phụ trách chấm điểm / buổi
export const INITIAL_SELF_STUDY_CONFIG: SelfStudyConfig = {
  enabled: true, // Mặc định bật
  groupMode: 'by_grade', // 3 nhóm: mỗi khối 1 nhóm (Khối 10, Khối 11, Khối 12)
  maxCriteriaScore: 20,
  totalMaxScore: 100,
  groups: [
    {
      id: 'group_grade_10',
      name: 'Nhóm Khối 10',
      grade: 10,
      grades: [10],
      sessionsPerWeek: 3,
      daysOfWeek: ['Thứ 3', 'Thứ 5', 'Thứ 7'],
      sessionTeachers: {
        1: { teacher1: '', teacher2: '' },
        2: { teacher1: '', teacher2: '' },
        3: { teacher1: '', teacher2: '' },
      },
      supervisors: [],
    },
    {
      id: 'group_grade_11',
      name: 'Nhóm Khối 11',
      grade: 11,
      grades: [11],
      sessionsPerWeek: 3,
      daysOfWeek: ['Thứ 3', 'Thứ 5', 'Thứ 7'],
      sessionTeachers: {
        1: { teacher1: '', teacher2: '' },
        2: { teacher1: '', teacher2: '' },
        3: { teacher1: '', teacher2: '' },
      },
      supervisors: [],
    },
    {
      id: 'group_grade_12',
      name: 'Nhóm Khối 12',
      grade: 12,
      grades: [12],
      sessionsPerWeek: 3,
      daysOfWeek: ['Thứ 3', 'Thứ 5', 'Thứ 7'],
      sessionTeachers: {
        1: { teacher1: '', teacher2: '' },
        2: { teacher1: '', teacher2: '' },
        3: { teacher1: '', teacher2: '' },
      },
      supervisors: [],
    },
  ],
};

export const INITIAL_SELF_STUDY_SCORES: SelfStudyScore[] = [];



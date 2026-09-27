import React, { useState, useMemo, useRef } from 'react';
import {
  X,
  Upload,
  Download,
  FileSpreadsheet,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Loader2,
  Calendar,
  Lock,
  ArrowRight,
  Filter,
  Search,
  Check,
  RefreshCw,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  ClassItem,
  SelfStudyScore,
  SelfStudyConfig,
  SelfStudySessionScore,
  TeacherGradingEvaluation,
  UserSession,
  WeekInfo,
} from '../types';
import { apiSaveBulkSelfStudyScores } from '../services/api';

interface SelfStudyExcelImporterModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedWeek: number;
  weeks: WeekInfo[];
  classes: ClassItem[];
  selfStudyScores: SelfStudyScore[];
  selfStudyConfig?: SelfStudyConfig;
  token?: string | null;
  user: UserSession | null;
  isAdmin: boolean;
  onRefreshData?: (updatedStore?: any) => void;
  onOpenLoginModal: () => void;
}

export interface ParsedSelfStudyRow {
  rowIdx: number;
  rawClass: string;
  rawGrade: string;
  rawSession1: string | number;
  rawSession2: string | number;
  rawSession3: string | number;
  rawAvg: string | number;
  rawNote: string;

  // Matched entities
  classItem?: ClassItem;
  className: string;
  classId: string;
  grade?: number;

  // Parsed sessions
  session1Score: number | null;
  session1Exempt: boolean;
  session2Score: number | null;
  session2Exempt: boolean;
  session3Score: number | null;
  session3Exempt: boolean;

  calculatedAvg: number;
  providedAvg?: number;
  finalAvg: number;
  note: string;

  status: 'valid' | 'warning' | 'error';
  messages: string[];
}

// Normalize Vietnamese string for robust column & class matching
const normalizeStr = (val: any): string => {
  if (val === null || val === undefined) return '';
  return String(val)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
};

const cleanClassCode = (val: any): string => {
  if (!val) return '';
  return String(val)
    .toUpperCase()
    .replace(/^(LỚP|LOP|CHI ĐOÀN|CHI DOAN)\s*/i, '')
    .replace(/\s+/g, '')
    .trim();
};

export const SelfStudyExcelImporterModal: React.FC<SelfStudyExcelImporterModalProps> = ({
  isOpen,
  onClose,
  selectedWeek,
  weeks,
  classes,
  selfStudyScores,
  selfStudyConfig,
  token,
  user,
  isAdmin,
  onRefreshData,
  onOpenLoginModal,
}) => {
  const [targetWeek, setTargetWeek] = useState<number>(selectedWeek);
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [parsedRows, setParsedRows] = useState<ParsedSelfStudyRow[]>([]);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'valid' | 'error'>('all');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sync targetWeek with selectedWeek on open
  React.useEffect(() => {
    if (isOpen) {
      setTargetWeek(selectedWeek);
      setStatusMessage(null);
    }
  }, [isOpen, selectedWeek]);

  if (!isOpen) return null;

  const currentWeekInfo = weeks.find((w) => w.weekNumber === targetWeek);
  const isWeekLocked = Boolean(currentWeekInfo?.isSelfStudyLocked);
  const hasSelfStudyPermission = isAdmin || user?.role === 'admin' || user?.permissions?.includes('admin') || user?.permissions?.includes('nhap_tuhoc');

  // Check if current user is allowed to edit a specific class
  const canUserEditClass = (classItem?: ClassItem): boolean => {
    if (isAdmin || user?.role === 'admin' || user?.permissions?.includes('admin')) return true;
    if (!classItem) return false;
    const grade = classItem.grade;
    const group = selfStudyConfig?.groups?.find(
      (g) => (g.grades && g.grades.includes(grade)) || g.grade === grade || g.name === classItem.group
    );
    if (!group) return true;
    const allowedNames: string[] = [];
    Object.values(group.sessionTeachers || {}).forEach((p: any) => {
      if (p?.teacher1) allowedNames.push(p.teacher1.toLowerCase());
      if (p?.teacher2) allowedNames.push(p.teacher2.toLowerCase());
    });
    (group.supervisors || []).forEach((x) => allowedNames.push(x.toLowerCase()));
    const username = (user?.username || '').toLowerCase();
    const fullName = (user?.fullName || '').toLowerCase();
    return allowedNames.some((x) => x === username || x === fullName);
  };

  // Helper to parse cell score: returns number, exempt flag, or null
  const parseCellScore = (val: any): { score: number | null; isExempt: boolean; isInvalid: boolean } => {
    if (val === null || val === undefined || String(val).trim() === '') {
      return { score: null, isExempt: false, isInvalid: false };
    }

    const str = String(val).trim().toUpperCase();
    const exemptKeywords = ['K', 'P', 'MIỄN', 'MIEN', 'M', 'EXEMPT', 'X', '-', 'KHÔNG CHẤM', 'KHONG CHAM'];
    if (exemptKeywords.includes(str)) {
      return { score: null, isExempt: true, isInvalid: false };
    }

    // Try number parsing (handles comma like 95,5 or 95.5)
    const normalizedNumStr = str.replace(',', '.');
    const num = parseFloat(normalizedNumStr);
    if (isNaN(num)) {
      return { score: null, isExempt: false, isInvalid: true };
    }

    if (num < 0 || num > 100) {
      return { score: num, isExempt: false, isInvalid: true };
    }

    return { score: Math.round(num * 100) / 100, isExempt: false, isInvalid: false };
  };

  // Process File
  const handleProcessFile = (uploadedFile: File) => {
    setFile(uploadedFile);
    setStatusMessage(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = new Uint8Array(event.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array', codepage: 65001 });

        if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
          setStatusMessage({ type: 'error', text: 'File Excel không có trang tính nào.' });
          setParsedRows([]);
          return;
        }

        // Auto select best sheet
        let sheetName = workbook.SheetNames[0];
        for (const name of workbook.SheetNames) {
          const norm = normalizeStr(name);
          if (norm.includes('tu hoc') || norm.includes('tự học') || norm.includes('ket qua') || norm.includes('diem')) {
            sheetName = name;
            break;
          }
        }

        const worksheet = workbook.Sheets[sheetName];
        const rawRows: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });

        if (rawRows.length === 0) {
          setStatusMessage({ type: 'error', text: 'File Excel không có dữ liệu để xử lý.' });
          setParsedRows([]);
          return;
        }

        // Find header row (check first 10 rows)
        let headerRowIdx = -1;
        let colClass = -1;
        let colGrade = -1;
        let colS1 = -1;
        let colS2 = -1;
        let colS3 = -1;
        let colAvg = -1;
        let colNote = -1;

        for (let r = 0; r < Math.min(12, rawRows.length); r++) {
          const row = rawRows[r];
          if (!row || !Array.isArray(row)) continue;

          for (let c = 0; c < row.length; c++) {
            const cellText = normalizeStr(row[c]);
            if (!cellText) continue;

            if (colClass === -1 && (
              cellText === 'chi doan' ||
              cellText === 'chi đoàn' ||
              cellText === 'lop' ||
              cellText === 'lớp' ||
              cellText === 'ten lop' ||
              cellText === 'tên lớp' ||
              cellText.includes('chi doan') ||
              cellText.includes('ten lop')
            )) {
              colClass = c;
            } else if (colGrade === -1 && (cellText === 'khoi' || cellText === 'khối' || cellText === 'grade')) {
              colGrade = c;
            } else if (colS1 === -1 && (
              cellText.includes('buoi 1') ||
              cellText.includes('buổi 1') ||
              cellText === 'b1' ||
              cellText.includes('tiet 1')
            )) {
              colS1 = c;
            } else if (colS2 === -1 && (
              cellText.includes('buoi 2') ||
              cellText.includes('buổi 2') ||
              cellText === 'b2' ||
              cellText.includes('tiet 2')
            )) {
              colS2 = c;
            } else if (colS3 === -1 && (
              cellText.includes('buoi 3') ||
              cellText.includes('buổi 3') ||
              cellText === 'b3' ||
              cellText.includes('tiet 3')
            )) {
              colS3 = c;
            } else if (colAvg === -1 && (
              cellText.includes('trung binh') ||
              cellText.includes('trung bình') ||
              cellText.includes('diem tb') ||
              cellText.includes('điểm tb') ||
              cellText.includes('tb tuan') ||
              cellText.includes('tb tuần')
            )) {
              colAvg = c;
            } else if (colNote === -1 && (
              cellText.includes('ghi chu') ||
              cellText.includes('ghi chú') ||
              cellText.includes('nhan xet') ||
              cellText.includes('nhận xét')
            )) {
              colNote = c;
            }
          }

          if (colClass !== -1) {
            headerRowIdx = r;
            break;
          }
        }

        // Fallback default column indexes if header not strictly detected by name
        // (matches standard exported layout: Col 0: STT/Khối, Col 1: Chi đoàn, Col 2: Buổi 1, Col 3: Buổi 2, Col 4: Buổi 3, Col 5: TB Tuần, Col 7: Ghi chú)
        if (headerRowIdx === -1) {
          headerRowIdx = 0;
          colGrade = 0;
          colClass = 1;
          colS1 = 2;
          colS2 = 3;
          colS3 = 4;
          colAvg = 5;
          colNote = 7;
        }

        const parsed: ParsedSelfStudyRow[] = [];

        for (let r = headerRowIdx + 1; r < rawRows.length; r++) {
          const row = rawRows[r];
          if (!row || row.length === 0) continue;

          const rawClass = String(row[colClass] ?? '').trim();
          if (!rawClass) continue; // Skip completely empty rows

          const rawGrade = colGrade !== -1 ? String(row[colGrade] ?? '').trim() : '';
          const rawS1 = colS1 !== -1 ? row[colS1] : '';
          const rawS2 = colS2 !== -1 ? row[colS2] : '';
          const rawS3 = colS3 !== -1 ? row[colS3] : '';
          const rawAvgVal = colAvg !== -1 ? row[colAvg] : '';
          const rawNote = colNote !== -1 ? String(row[colNote] ?? '').trim() : '';

          // Match class
          const cleaned = cleanClassCode(rawClass);
          const matchedClass = classes.find((c) => {
            if (cleanClassCode(c.name) === cleaned) return true;
            if (c.id.toUpperCase() === cleaned) return true;
            if (normalizeStr(c.name) === normalizeStr(rawClass)) return true;
            return false;
          });

          const messages: string[] = [];
          let status: 'valid' | 'warning' | 'error' = 'valid';

          if (!matchedClass) {
            status = 'error';
            messages.push(`Không tìm thấy chi đoàn "${rawClass}" trong danh sách lớp của nhà trường.`);
          } else if (!canUserEditClass(matchedClass)) {
            status = 'error';
            messages.push(`Tài khoản của bạn không được phân công chấm điểm cho Khối ${matchedClass.grade}.`);
          }

          // Parse Session 1
          const s1Parsed = parseCellScore(rawS1);
          if (s1Parsed.isInvalid) {
            status = 'error';
            messages.push(`Điểm Buổi 1 không hợp lệ: "${rawS1}" (chỉ chấp nhận từ 0 đến 100 hoặc K/P/Miễn).`);
          }

          // Parse Session 2
          const s2Parsed = parseCellScore(rawS2);
          if (s2Parsed.isInvalid) {
            status = 'error';
            messages.push(`Điểm Buổi 2 không hợp lệ: "${rawS2}" (chỉ chấp nhận từ 0 đến 100 hoặc K/P/Miễn).`);
          }

          // Parse Session 3
          const s3Parsed = parseCellScore(rawS3);
          if (s3Parsed.isInvalid) {
            status = 'error';
            messages.push(`Điểm Buổi 3 không hợp lệ: "${rawS3}" (chỉ chấp nhận từ 0 đến 100 hoặc K/P/Miễn).`);
          }

          // Parse provided average if any
          const avgParsed = parseCellScore(rawAvgVal);
          if (avgParsed.isInvalid && rawAvgVal !== '' && rawAvgVal !== undefined) {
            messages.push(`Điểm TB trong file không hợp lệ: "${rawAvgVal}".`);
          }

          // Compute average
          const validScores: number[] = [];
          if (s1Parsed.score !== null) validScores.push(s1Parsed.score);
          if (s2Parsed.score !== null) validScores.push(s2Parsed.score);
          if (s3Parsed.score !== null) validScores.push(s3Parsed.score);

          let calculatedAvg = 100;
          if (validScores.length > 0) {
            const sum = validScores.reduce((a, b) => a + b, 0);
            calculatedAvg = Math.round((sum / validScores.length) * 100) / 100;
          } else if (avgParsed.score !== null) {
            calculatedAvg = avgParsed.score;
          }

          const finalAvg = avgParsed.score !== null && validScores.length === 0 ? avgParsed.score : calculatedAvg;

          if (validScores.length === 0 && !s1Parsed.isExempt && !s2Parsed.isExempt && !s3Parsed.isExempt && avgParsed.score === null) {
            if (status !== 'error') {
              status = 'warning';
              messages.push('Chưa nhập điểm buổi nào (sẽ áp dụng điểm mặc định hoặc giữ nguyên điểm cũ).');
            }
          }

          parsed.push({
            rowIdx: r + 1,
            rawClass,
            rawGrade,
            rawSession1: rawS1,
            rawSession2: rawS2,
            rawSession3: rawS3,
            rawAvg: rawAvgVal,
            rawNote,
            classItem: matchedClass,
            className: matchedClass ? matchedClass.name : rawClass,
            classId: matchedClass ? matchedClass.id : cleaned,
            grade: matchedClass?.grade,
            session1Score: s1Parsed.score,
            session1Exempt: s1Parsed.isExempt,
            session2Score: s2Parsed.score,
            session2Exempt: s2Parsed.isExempt,
            session3Score: s3Parsed.score,
            session3Exempt: s3Parsed.isExempt,
            calculatedAvg,
            providedAvg: avgParsed.score !== null ? avgParsed.score : undefined,
            finalAvg,
            note: rawNote,
            status,
            messages,
          });
        }

        setParsedRows(parsed);
      } catch (err: any) {
        setStatusMessage({ type: 'error', text: `Lỗi đọc file: ${err.message || 'Không thể đọc dữ liệu'}` });
        setParsedRows([]);
      }
    };

    reader.readAsArrayBuffer(uploadedFile);
  };

  // Download Excel Template
  const handleDownloadTemplate = () => {
    const wb = XLSX.utils.book_new();

    // Sort classes: 10, 11, 12 then alphabet
    const sortedClasses = [...classes].sort((a, b) => a.grade - b.grade || a.name.localeCompare(b.name));

    const templateRows = sortedClasses.map((cls, idx) => ({
      'STT': idx + 1,
      'KHỐI': `Khối ${cls.grade}`,
      'CHI ĐOÀN': cls.name,
      'BUỔI 1 (TB)': 100,
      'BUỔI 2 (TB)': 100,
      'BUỔI 3 (TB)': 100,
      'TRUNG BÌNH TUẦN': 100,
      'GHI CHÚ': '',
    }));

    const ws = XLSX.utils.json_to_sheet(templateRows);

    // Auto set column widths
    ws['!cols'] = [
      { wch: 6 },
      { wch: 12 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 16 },
      { wch: 25 },
    ];

    XLSX.utils.book_append_sheet(wb, ws, `Mau_Nhap_Diem_Tuan_${targetWeek}`);

    // Add Instructions sheet
    const guideRows = [
      { 'QUY ĐỊNH NHẬP ĐIỂM THI ĐUA TỰ HỌC': 'HƯỚNG DẪN CHI TIẾT' },
      { 'QUY ĐỊNH NHẬP ĐIỂM THI ĐUA TỰ HỌC': '1. Thang điểm: Từ 0 đến 100 điểm cho mỗi buổi học.' },
      { 'QUY ĐỊNH NHẬP ĐIỂM THI ĐUA TỰ HỌC': '2. Điểm Buổi 1, Buổi 2, Buổi 3: Điền điểm trung bình buổi do giáo viên trực chấm.' },
      { 'QUY ĐỊNH NHẬP ĐIỂM THI ĐUA TỰ HỌC': '3. Buổi không tổ chức hoặc được miễn chấm: Điền ký tự "K", "P", "Miễn" hoặc để trống.' },
      { 'QUY ĐỊNH NHẬP ĐIỂM THI ĐUA TỰ HỌC': '4. Cột TRUNG BÌNH TUẦN: Có thể để trống, hệ thống sẽ tự động tính trung bình các buổi có điểm.' },
      { 'QUY ĐỊNH NHẬP ĐIỂM THI ĐUA TỰ HỌC': '5. Cột CHI ĐOÀN: Phải ghi đúng tên lớp theo danh mục (vd: 10A1, 11B2, 12C3...).' },
    ];
    const wsGuide = XLSX.utils.json_to_sheet(guideRows);
    wsGuide['!cols'] = [{ wch: 65 }];
    XLSX.utils.book_append_sheet(wb, wsGuide, 'Huong_Dan_Su_Dung');

    XLSX.writeFile(wb, `Mau_Nhap_Diem_Thi_Dua_Tu_Hoc_Tuan_${targetWeek}.xlsx`);
  };

  // Helper to construct session scores
  const buildSessionsForClass = (
    row: ParsedSelfStudyRow,
    existing?: SelfStudyScore
  ): { sessions: SelfStudySessionScore[]; avgScore: number; activeSessionsCount: number } => {
    const grade = row.grade || 10;
    const group = selfStudyConfig?.groups?.find(
      (g) => (g.grades && g.grades.includes(grade)) || g.grade === grade
    );
    const sessionsCount = group?.sessionsPerWeek || 3;
    const days = group?.daysOfWeek || ['Thứ 3', 'Thứ 5', 'Thứ 7'];

    const existingSessions = existing?.sessions || [];

    const updatedSessions: SelfStudySessionScore[] = Array.from({ length: sessionsCount }).map((_, idx) => {
      const sessionNum = idx + 1;
      const day = days[idx] || `Buổi ${sessionNum}`;
      const pair = group?.sessionTeachers?.[sessionNum] || { teacher1: '', teacher2: '' };
      const sup =
        group?.supervisors?.[idx] ||
        (pair.teacher1 && pair.teacher2
          ? `${pair.teacher1} & ${pair.teacher2}`
          : `GV phụ trách Khối ${grade} (Buổi ${sessionNum})`);

      const exSession = existingSessions[idx];

      let scoreVal: number | null = null;
      let isExempt = false;

      if (idx === 0) {
        scoreVal = row.session1Score;
        isExempt = row.session1Exempt;
      } else if (idx === 1) {
        scoreVal = row.session2Score;
        isExempt = row.session2Exempt;
      } else if (idx === 2) {
        scoreVal = row.session3Score;
        isExempt = row.session3Exempt;
      }

      // If no score in excel row for this session, fallback to existing or providedAvg or 100
      let finalSessionScore = 100;
      if (scoreVal !== null) {
        finalSessionScore = scoreVal;
      } else if (row.providedAvg !== undefined) {
        finalSessionScore = row.providedAvg;
      } else if (exSession && exSession.totalScore !== undefined) {
        finalSessionScore = exSession.totalScore;
        isExempt = Boolean(exSession.isExempt);
      }

      const critScore = Math.round((finalSessionScore / 5) * 100) / 100;

      const t1Eval: TeacherGradingEvaluation = {
        teacherUsername: pair.teacher1 || exSession?.teacher1Score?.teacherUsername,
        teacherName: pair.teacher1 || exSession?.teacher1Score?.teacherName,
        criteriaChuyenCan: critScore,
        criteriaHinhThuc: critScore,
        criteriaNoiDung: critScore,
        criteriaNeNep: critScore,
        criteriaKetQua: critScore,
        teacherComment: exSession?.teacher1Score?.teacherComment || '',
        totalScore: finalSessionScore,
        isGraded: !isExempt,
      };

      const t2Eval: TeacherGradingEvaluation = {
        teacherUsername: pair.teacher2 || exSession?.teacher2Score?.teacherUsername,
        teacherName: pair.teacher2 || exSession?.teacher2Score?.teacherName,
        criteriaChuyenCan: critScore,
        criteriaHinhThuc: critScore,
        criteriaNoiDung: critScore,
        criteriaNeNep: critScore,
        criteriaKetQua: critScore,
        teacherComment: exSession?.teacher2Score?.teacherComment || '',
        totalScore: finalSessionScore,
        isGraded: !isExempt,
      };

      return {
        sessionNumber: sessionNum,
        sessionName: `Buổi ${sessionNum} (${day})`,
        dayOfWeek: day,
        teacher1: pair.teacher1 || exSession?.teacher1,
        teacher2: pair.teacher2 || exSession?.teacher2,
        teacher1Name: pair.teacher1 || exSession?.teacher1Name,
        teacher2Name: pair.teacher2 || exSession?.teacher2Name,
        teacherInCharge: sup,
        supervisor: sup,
        isExempt,
        exemptReason: isExempt ? 'Không tổ chức / Miễn chấm theo file Excel' : undefined,
        exemptAuthor: isExempt ? user?.username || 'Excel Import' : undefined,
        teacher1Score: t1Eval,
        teacher2Score: t2Eval,
        scoreTeacher1: finalSessionScore,
        scoreTeacher2: finalSessionScore,
        criteriaChuyenCan: critScore,
        criteriaHinhThuc: critScore,
        criteriaNoiDung: critScore,
        criteriaNeNep: critScore,
        criteriaKetQua: critScore,
        teacherComment: exSession?.teacherComment || '',
        totalScore: finalSessionScore,
        attendanceRate: 100,
        note: exSession?.note || '',
      };
    });

    const activeSessions = updatedSessions.filter((s) => !s.isExempt);
    const sum = activeSessions.reduce((acc, curr) => acc + curr.totalScore, 0);
    const avgScore = activeSessions.length > 0 ? Math.round((sum / activeSessions.length) * 100) / 100 : 100;

    return { sessions: updatedSessions, avgScore, activeSessionsCount: activeSessions.length };
  };

  // Submit Bulk Import
  const handleConfirmImport = async () => {
    if (!token) {
      onOpenLoginModal();
      return;
    }

    if (!hasSelfStudyPermission) {
      setStatusMessage({
        type: 'error',
        text: 'Chỉ tài khoản Quản trị viên hoặc cán bộ có quyền Chấm điểm tự học mới có thể nhập điểm.',
      });
      return;
    }

    if (isWeekLocked) {
      setStatusMessage({
        type: 'error',
        text: `Tuần ${targetWeek} đã bị khóa điểm tự học trong Quản lý tuần học. Vui lòng mở khóa trước khi nhập điểm.`,
      });
      return;
    }

    const validRowsToImport = parsedRows.filter((r) => r.status !== 'error' && r.classItem);
    if (validRowsToImport.length === 0) {
      setStatusMessage({ type: 'error', text: 'Không có dòng dữ liệu hợp lệ nào để nhập.' });
      return;
    }

    setIsSubmitting(true);
    setStatusMessage(null);

    try {
      const scoresPayload: Partial<SelfStudyScore>[] = validRowsToImport.map((row) => {
        const cls = row.classItem!;
        const existing = selfStudyScores.find((s) => s.week === targetWeek && s.classId === cls.id);
        const { sessions, avgScore, activeSessionsCount } = buildSessionsForClass(row, existing);

        return {
          id: existing?.id || `selfstudy-${targetWeek}-${cls.id}`,
          week: targetWeek,
          classId: cls.id,
          className: cls.name,
          grade: cls.grade,
          group: cls.group,
          sessions,
          score: avgScore,
          sessionsCount: activeSessionsCount,
          attendanceRate: existing?.attendanceRate ?? 100,
          hasFlag: Boolean(existing?.hasFlag),
          note: row.note || existing?.note || '',
          supervisor: existing?.supervisor || user?.fullName || user?.username || 'GV chấm điểm tự học',
        };
      });

      const res = await apiSaveBulkSelfStudyScores(targetWeek, scoresPayload, token);

      if (onRefreshData) {
        onRefreshData(res.store);
      }

      setStatusMessage({
        type: 'success',
        text: `Đã nhập và cập nhật thành công điểm thi đua tự học Tuần ${targetWeek} cho ${scoresPayload.length} chi đoàn! Dữ liệu đã được lưu an toàn lên hệ thống.`,
      });

      setTimeout(() => {
        onClose();
      }, 1500);
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err.message || 'Không thể lưu danh sách điểm tự học. Vui lòng kiểm tra lại quyền hoặc kết nối.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filtered rows for preview table
  const filteredRows = useMemo(() => {
    return parsedRows.filter((row) => {
      if (filterStatus === 'valid' && row.status === 'error') return false;
      if (filterStatus === 'error' && row.status !== 'error') return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase().trim();
        return (
          row.className.toLowerCase().includes(q) ||
          row.rawClass.toLowerCase().includes(q) ||
          (row.grade && String(row.grade).includes(q))
        );
      }
      return true;
    });
  }, [parsedRows, filterStatus, searchTerm]);

  const stats = useMemo(() => {
    const total = parsedRows.length;
    const valid = parsedRows.filter((r) => r.status === 'valid').length;
    const warning = parsedRows.filter((r) => r.status === 'warning').length;
    const error = parsedRows.filter((r) => r.status === 'error').length;
    return { total, valid, warning, error };
  }, [parsedRows]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-[#00529C] to-[#003d75] text-white flex items-center justify-between shrink-0 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/20 shrink-0">
              <FileSpreadsheet className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <div className="text-[11px] font-bold text-blue-200 uppercase tracking-wider flex items-center gap-1.5">
                <span>Thi đua tự học</span>
                <span>•</span>
                <span>Nhập dữ liệu hàng loạt</span>
              </div>
              <h2 className="text-base sm:text-lg font-black tracking-tight flex items-center gap-2">
                <span>NHẬP ĐIỂM THI ĐUA TỰ HỌC TỪ FILE EXCEL</span>
              </h2>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-all cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Week Selector Bar & Download Template */}
        <div className="px-5 sm:px-6 py-3 bg-slate-50 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <label className="text-xs font-black text-slate-700 uppercase flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#00529C]" />
              <span>Tuần học áp dụng:</span>
            </label>
            <select
              value={targetWeek}
              onChange={(e) => {
                setTargetWeek(Number(e.target.value));
                setStatusMessage(null);
              }}
              className="bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-black text-[#00529C] outline-none focus:ring-2 focus:ring-[#00529C] shadow-2xs cursor-pointer"
            >
              {weeks.map((w) => (
                <option key={w.weekNumber} value={w.weekNumber}>
                  Tuần {w.weekNumber} {w.isSelfStudyLocked ? '(Đã khóa điểm)' : ''}
                </option>
              ))}
            </select>

            {isWeekLocked ? (
              <span className="text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                <Lock className="w-3 h-3 text-amber-700" />
                <span>Tuần {targetWeek} đã khóa</span>
              </span>
            ) : (
              <span className="text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                <Check className="w-3 h-3 text-emerald-600" />
                <span>Tuần {targetWeek} đang mở</span>
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-emerald-50 border border-emerald-300 hover:border-emerald-500 text-emerald-700 text-xs font-black shadow-2xs flex items-center gap-1.5 transition-all cursor-pointer active:scale-95"
            title="Tải về file Excel mẫu đã điền sẵn danh sách các lớp trong trường"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>Tải file mẫu Excel</span>
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="p-5 sm:p-6 space-y-4 overflow-y-auto flex-1">
          {/* Status Message / Notification */}
          {statusMessage && (
            <div
              className={`p-3.5 rounded-2xl border text-xs sm:text-sm font-semibold flex items-center gap-2.5 animate-in fade-in duration-150 ${
                statusMessage.type === 'success'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : 'bg-rose-50 border-rose-300 text-rose-900'
              }`}
            >
              {statusMessage.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
              )}
              <span className="flex-1">{statusMessage.text}</span>
            </div>
          )}

          {/* Locked Week Warning Banner */}
          {isWeekLocked && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 text-xs flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <strong className="font-bold">Cảnh báo: Tuần {targetWeek} đã bị khóa điểm tự học!</strong>
                <p className="mt-0.5 text-amber-800">
                  Bạn có thể xem trước nội dung file Excel, tuy nhiên không thể lưu điểm vào hệ thống cho đến khi Quản trị viên mở khóa tuần trong mục <strong>Quản trị &gt; Quản trị tuần học</strong>.
                </p>
              </div>
            </div>
          )}

          {/* Dropzone Upload */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const droppedFile = e.dataTransfer.files?.[0];
              if (droppedFile) handleProcessFile(droppedFile);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-3xl p-6 sm:p-8 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-3 ${
              isDragging
                ? 'border-[#00529C] bg-blue-50/70 scale-[0.99]'
                : file
                ? 'border-emerald-300 bg-emerald-50/30 hover:border-emerald-500'
                : 'border-slate-300 bg-slate-50/60 hover:border-[#00529C] hover:bg-slate-100/80'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx, .xls, .csv"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                if (picked) handleProcessFile(picked);
              }}
              className="hidden"
            />

            <div
              className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-all ${
                file
                  ? 'bg-emerald-600 text-white shadow-md'
                  : 'bg-[#00529C]/10 text-[#00529C]'
              }`}
            >
              {file ? <FileSpreadsheet className="w-7 h-7" /> : <Upload className="w-7 h-7" />}
            </div>

            <div className="space-y-1 max-w-md">
              <div className="text-sm font-black text-slate-800">
                {file ? (
                  <span className="text-emerald-700 flex items-center justify-center gap-1.5">
                    <span>Đã chọn:</span>
                    <strong className="underline">{file.name}</strong>
                  </span>
                ) : (
                  <span>Kéo thả file Excel vào đây hoặc bấm để chọn file</span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Hỗ trợ định dạng <strong>.xlsx, .xls, .csv</strong>. Tự động nhận diện cột: <em>Chi đoàn/Lớp, Buổi 1, Buổi 2, Buổi 3, Điểm TB, Ghi chú</em>.
              </p>
            </div>

            {file && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setFile(null);
                  setParsedRows([]);
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                className="mt-1 px-3 py-1 rounded-xl bg-slate-200 hover:bg-rose-100 hover:text-rose-700 text-slate-700 text-xs font-bold transition-all cursor-pointer flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                <span>Chọn file khác</span>
              </button>
            )}
          </div>

          {/* Quick Instructions & Format Rules */}
          <div className="bg-slate-50 rounded-2xl p-3 sm:p-4 border border-slate-200/90 space-y-2">
            <div className="text-xs font-black text-slate-800 uppercase flex items-center gap-1.5">
              <HelpCircle className="w-3.5 h-3.5 text-[#00529C]" />
              <span>Quy tắc nhập file Excel chuẩn xác:</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-slate-600">
              <div className="bg-white p-2.5 rounded-xl border border-slate-200/80">
                <span className="font-bold text-slate-800 block text-xs mb-0.5">1. Điểm số thang 100</span>
                Điểm từng buổi nhập từ 0 đến 100 (cho phép số thập phân như 98.5 hoặc 95,5).
              </div>
              <div className="bg-white p-2.5 rounded-xl border border-slate-200/80">
                <span className="font-bold text-slate-800 block text-xs mb-0.5">2. Tiết miễn / Không chấm</span>
                Điền ký tự <strong>K</strong>, <strong>P</strong>, <strong>Miễn</strong> hoặc để trống nếu buổi đó không chấm.
              </div>
              <div className="bg-white p-2.5 rounded-xl border border-slate-200/80">
                <span className="font-bold text-slate-800 block text-xs mb-0.5">3. Tên Chi đoàn / Lớp</span>
                Khớp với danh sách của trường (vd: <em>10A1, 11B2...</em>). Tự động bỏ qua chữ "Lớp" hoặc khoảng trắng.
              </div>
            </div>
          </div>

          {/* Parsed Preview Section */}
          {parsedRows.length > 0 && (
            <div className="space-y-3 pt-2">
              {/* Summary Stats Badges & Filters */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200/90 shadow-2xs">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-slate-700">Tổng cộng:</span>
                  <span className="text-xs font-black bg-slate-100 text-slate-800 px-2 py-0.5 rounded-lg border border-slate-200">
                    {stats.total} dòng
                  </span>
                  <span className="text-xs font-black bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-lg border border-emerald-200 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    <span>{stats.valid + stats.warning} hợp lệ</span>
                  </span>
                  {stats.error > 0 && (
                    <span className="text-xs font-black bg-rose-100 text-rose-800 px-2 py-0.5 rounded-lg border border-rose-200 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 text-rose-600" />
                      <span>{stats.error} lỗi</span>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {/* Status Filter */}
                  <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setFilterStatus('all')}
                      className={`px-2 py-1 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${
                        filterStatus === 'all'
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Tất cả ({parsedRows.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setFilterStatus('valid')}
                      className={`px-2 py-1 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${
                        filterStatus === 'valid'
                          ? 'bg-emerald-600 text-white shadow-2xs'
                          : 'text-emerald-700 hover:text-emerald-900'
                      }`}
                    >
                      Hợp lệ ({stats.valid + stats.warning})
                    </button>
                    {stats.error > 0 && (
                      <button
                        type="button"
                        onClick={() => setFilterStatus('error')}
                        className={`px-2 py-1 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${
                          filterStatus === 'error'
                            ? 'bg-rose-600 text-white shadow-2xs'
                            : 'text-rose-700 hover:text-rose-900'
                        }`}
                      >
                        Lỗi ({stats.error})
                      </button>
                    )}
                  </div>

                  {/* Search Input */}
                  <div className="relative">
                    <Search className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Tìm lớp..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-7 pr-2.5 py-1 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none focus:ring-1 focus:ring-[#00529C] w-28 sm:w-36"
                    />
                  </div>
                </div>
              </div>

              {/* Table Preview */}
              <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-2xs max-h-72 overflow-y-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-100 text-slate-700 font-black uppercase text-[10px] tracking-wider sticky top-0 z-10 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3 text-center w-12">Trạng thái</th>
                      <th className="py-2.5 px-3">Chi đoàn</th>
                      <th className="py-2.5 px-3 text-center">Buổi 1</th>
                      <th className="py-2.5 px-3 text-center">Buổi 2</th>
                      <th className="py-2.5 px-3 text-center">Buổi 3</th>
                      <th className="py-2.5 px-3 text-center">Điểm TB Tuần</th>
                      <th className="py-2.5 px-3">Ghi chú</th>
                      <th className="py-2.5 px-3">Thông báo / Ghi nhận</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {filteredRows.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-slate-400 italic">
                          Không tìm thấy dòng dữ liệu nào phù hợp với bộ lọc.
                        </td>
                      </tr>
                    ) : (
                      filteredRows.map((row, idx) => (
                        <tr
                          key={`${row.classId}-${idx}`}
                          className={`hover:bg-slate-50 transition-colors ${
                            row.status === 'error'
                              ? 'bg-rose-50/40 text-rose-900'
                              : row.status === 'warning'
                              ? 'bg-amber-50/30'
                              : ''
                          }`}
                        >
                          <td className="py-2 px-3 text-center">
                            {row.status === 'valid' ? (
                              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-100 text-emerald-700">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              </span>
                            ) : row.status === 'warning' ? (
                              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-amber-100 text-amber-700">
                                <AlertTriangle className="w-3.5 h-3.5" />
                              </span>
                            ) : (
                              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-rose-100 text-rose-700">
                                <AlertCircle className="w-3.5 h-3.5" />
                              </span>
                            )}
                          </td>

                          <td className="py-2 px-3 font-bold text-slate-900">
                            <div className="flex items-center gap-1.5">
                              <span>{row.className}</span>
                              {row.grade && (
                                <span className="text-[10px] px-1 py-0.2 rounded bg-slate-100 text-slate-600 font-normal">
                                  K{row.grade}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-2 px-3 text-center font-mono">
                            {row.session1Exempt ? (
                              <span className="text-[11px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">
                                Miễn
                              </span>
                            ) : row.session1Score !== null ? (
                              <span className="font-bold text-slate-800">{row.session1Score}</span>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>

                          <td className="py-2 px-3 text-center font-mono">
                            {row.session2Exempt ? (
                              <span className="text-[11px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">
                                Miễn
                              </span>
                            ) : row.session2Score !== null ? (
                              <span className="font-bold text-slate-800">{row.session2Score}</span>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>

                          <td className="py-2 px-3 text-center font-mono">
                            {row.session3Exempt ? (
                              <span className="text-[11px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">
                                Miễn
                              </span>
                            ) : row.session3Score !== null ? (
                              <span className="font-bold text-slate-800">{row.session3Score}</span>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>

                          <td className="py-2 px-3 text-center font-mono font-bold text-[#00529C]">
                            {row.finalAvg.toFixed(2)}đ
                          </td>

                          <td className="py-2 px-3 text-slate-600 truncate max-w-[120px]" title={row.note}>
                            {row.note || '-'}
                          </td>

                          <td className="py-2 px-3 text-[11px]">
                            {row.messages.length > 0 ? (
                              <div
                                className={`truncate max-w-[200px] ${
                                  row.status === 'error'
                                    ? 'text-rose-700 font-semibold'
                                    : 'text-amber-700'
                                }`}
                                title={row.messages.join(' • ')}
                              >
                                {row.messages.join(' • ')}
                              </div>
                            ) : (
                              <span className="text-emerald-700 font-medium">Sẵn sàng nhập điểm</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 sm:px-6 py-4 bg-slate-50 border-t border-slate-200/90 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold transition-all cursor-pointer"
          >
            Hủy bỏ
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleConfirmImport}
              disabled={isSubmitting || parsedRows.length === 0 || stats.valid + stats.warning === 0 || isWeekLocked}
              className={`px-5 py-2.5 rounded-xl text-white text-xs font-black shadow-md flex items-center gap-2 transition-all cursor-pointer ${
                isSubmitting || parsedRows.length === 0 || stats.valid + stats.warning === 0 || isWeekLocked
                  ? 'bg-slate-300 text-slate-500 cursor-not-allowed shadow-none'
                  : 'bg-[#00529C] hover:bg-[#003d75] active:scale-95'
              }`}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                  <span>Đang lưu và đồng bộ dữ liệu...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4 text-emerald-300" />
                  <span>
                    Xác nhận nhập điểm ({stats.valid + stats.warning} lớp) vào Tuần {targetWeek}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

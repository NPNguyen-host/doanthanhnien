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
  Search,
  Check,
  MessageSquare,
  Users,
  Layers,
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

export interface ParsedSessionDetail {
  chuyenCan: number | null;
  hinhThuc: number | null;
  noiDung: number | null;
  neNep: number | null;
  ketQua: number | null;
  teacherComment: string;
  totalScore: number | null;
  isExempt: boolean;
  hasInput: boolean;
  hasCriteria: boolean;
}

export interface ParsedSelfStudySession {
  gv1: ParsedSessionDetail;
  gv2: ParsedSessionDetail;
  finalScore: number | null;
  isExempt: boolean;
}

export interface ParsedSelfStudyRow {
  rowIdx: number;
  rawClass: string;
  rawGrade: string;

  // Matched entities
  classItem?: ClassItem;
  className: string;
  classId: string;
  grade?: number;

  // Parsed sessions
  session1: ParsedSelfStudySession;
  session2: ParsedSelfStudySession;
  session3: ParsedSelfStudySession;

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

const createEmptySessionDetail = (): ParsedSessionDetail => ({
  chuyenCan: null,
  hinhThuc: null,
  noiDung: null,
  neNep: null,
  ketQua: null,
  teacherComment: '',
  totalScore: null,
  isExempt: false,
  hasInput: false,
  hasCriteria: false,
});

const createEmptySession = (): ParsedSelfStudySession => ({
  gv1: createEmptySessionDetail(),
  gv2: createEmptySessionDetail(),
  finalScore: null,
  isExempt: false,
});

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
  const [detectedSheetsInfo, setDetectedSheetsInfo] = useState<{ gv1Found: boolean; gv2Found: boolean; sheetNames: string[] }>({
    gv1Found: false,
    gv2Found: false,
    sheetNames: [],
  });
  const [viewTeacherMode, setViewTeacherMode] = useState<'combined' | 'gv1' | 'gv2'>('combined');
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

  const currentWeekInfo = weeks.find((w) => w.weekNumber === targetWeek);
  const isWeekLocked = Boolean(currentWeekInfo?.isSelfStudyLocked);
  const isUserAdmin = Boolean(
    isAdmin ||
    user?.role === 'admin' ||
    user?.permissions?.includes('admin')
  );

  // Check if current user is allowed to edit a specific class
  const canUserEditClass = (classItem?: ClassItem): boolean => {
    if (isUserAdmin) return true;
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

    // Try number parsing (handles comma like 19,5 or 19.5 or 95,5)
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

  // Helper to parse a single worksheet (for GV1 or GV2)
  const parseWorksheetData = (
    worksheet: XLSX.WorkSheet
  ): Map<string, {
    rowIdx: number;
    rawClass: string;
    rawGrade: string;
    s1: ParsedSessionDetail;
    s2: ParsedSessionDetail;
    s3: ParsedSessionDetail;
    note: string;
    errors: string[];
  }> => {
    const classMap = new Map<string, {
      rowIdx: number;
      rawClass: string;
      rawGrade: string;
      s1: ParsedSessionDetail;
      s2: ParsedSessionDetail;
      s3: ParsedSessionDetail;
      note: string;
      errors: string[];
    }>();

    const rawRows: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });
    if (!rawRows || rawRows.length === 0) return classMap;

    // Detect header row
    let headerRowIdx = -1;
    let colClass = -1;
    let colGrade = -1;

    for (let r = 0; r < Math.min(10, rawRows.length); r++) {
      const row = rawRows[r];
      if (!row || !Array.isArray(row)) continue;

      for (let c = 0; c < row.length; c++) {
        const cellText = normalizeStr(row[c]);
        if (!cellText) continue;

        if (
          colClass === -1 &&
          (cellText === 'chi doan' ||
            cellText === 'chi đoàn' ||
            cellText === 'lop' ||
            cellText === 'lớp' ||
            cellText === 'ten lop' ||
            cellText === 'tên lớp' ||
            cellText.includes('chi doan') ||
            cellText.includes('ten lop'))
        ) {
          colClass = c;
        } else if (colGrade === -1 && (cellText === 'khoi' || cellText === 'khối' || cellText === 'grade')) {
          colGrade = c;
        }
      }

      if (colClass !== -1) {
        headerRowIdx = r;
        break;
      }
    }

    if (headerRowIdx === -1) {
      headerRowIdx = 0;
      colGrade = 1;
      colClass = 2;
    }

    const row0 = rawRows[headerRowIdx] || [];
    const row1 = rawRows[headerRowIdx + 1] || [];

    const hasSubHeaders = row1.some((cell) => {
      const norm = normalizeStr(cell);
      return (
        norm.includes('chuyen can') ||
        norm.includes('hinh thuc') ||
        norm.includes('noi dung') ||
        norm.includes('ne nep') ||
        norm.includes('ket qua') ||
        norm.includes('nhan xet')
      );
    });

    let dataStartRow = headerRowIdx + 1;
    let isMultiCriteria = false;

    let s1_cc = -1, s1_ht = -1, s1_nd = -1, s1_nn = -1, s1_kq = -1, s1_nx = -1, s1_total = -1;
    let s2_cc = -1, s2_ht = -1, s2_nd = -1, s2_nn = -1, s2_kq = -1, s2_nx = -1, s2_total = -1;
    let s3_cc = -1, s3_ht = -1, s3_nd = -1, s3_nn = -1, s3_kq = -1, s3_nx = -1, s3_total = -1;
    let colNote = -1;

    if (hasSubHeaders) {
      isMultiCriteria = true;
      dataStartRow = headerRowIdx + 2;

      let b1Start = 3;
      let b2Start = 9;
      let b3Start = 15;

      row0.forEach((cell, cIdx) => {
        const norm = normalizeStr(cell);
        if (norm.includes('buoi 1') || norm === 'b1') b1Start = cIdx;
        if (norm.includes('buoi 2') || norm === 'b2') b2Start = cIdx;
        if (norm.includes('buoi 3') || norm === 'b3') b3Start = cIdx;
      });

      s1_cc = b1Start;
      s1_ht = b1Start + 1;
      s1_nd = b1Start + 2;
      s1_nn = b1Start + 3;
      s1_kq = b1Start + 4;
      s1_nx = b1Start + 5;

      s2_cc = b2Start;
      s2_ht = b2Start + 1;
      s2_nd = b2Start + 2;
      s2_nn = b2Start + 3;
      s2_kq = b2Start + 4;
      s2_nx = b2Start + 5;

      s3_cc = b3Start;
      s3_ht = b3Start + 1;
      s3_nd = b3Start + 2;
      s3_nn = b3Start + 3;
      s3_kq = b3Start + 4;
      s3_nx = b3Start + 5;
    } else {
      dataStartRow = headerRowIdx + 1;
      row0.forEach((cell, cIdx) => {
        const norm = normalizeStr(cell);
        if (norm.includes('buoi 1') || norm === 'b1') s1_total = cIdx;
        else if (norm.includes('buoi 2') || norm === 'b2') s2_total = cIdx;
        else if (norm.includes('buoi 3') || norm === 'b3') s3_total = cIdx;
        else if (norm.includes('ghi chu') || norm.includes('nhan xet')) colNote = cIdx;
      });

      if (s1_total === -1) s1_total = 3;
      if (s2_total === -1) s2_total = 4;
      if (s3_total === -1) s3_total = 5;
    }

    const parseSingleSession = (
      row: any[],
      cfg: { cc?: number; ht?: number; nd?: number; nn?: number; kq?: number; nx?: number; total?: number }
    ): { detail: ParsedSessionDetail; error?: string } => {
      const detail = createEmptySessionDetail();

      if (isMultiCriteria) {
        const rawCC = cfg.cc !== undefined && cfg.cc !== -1 ? row[cfg.cc] : '';
        const rawHT = cfg.ht !== undefined && cfg.ht !== -1 ? row[cfg.ht] : '';
        const rawND = cfg.nd !== undefined && cfg.nd !== -1 ? row[cfg.nd] : '';
        const rawNN = cfg.nn !== undefined && cfg.nn !== -1 ? row[cfg.nn] : '';
        const rawKQ = cfg.kq !== undefined && cfg.kq !== -1 ? row[cfg.kq] : '';
        const rawNX = cfg.nx !== undefined && cfg.nx !== -1 ? String(row[cfg.nx] ?? '').trim() : '';

        const pCC = parseCellScore(rawCC);
        const pHT = parseCellScore(rawHT);
        const pND = parseCellScore(rawND);
        const pNN = parseCellScore(rawNN);
        const pKQ = parseCellScore(rawKQ);

        const isAnyExempt = pCC.isExempt || pHT.isExempt || pND.isExempt || pNN.isExempt || pKQ.isExempt;
        const isAnyInvalid = pCC.isInvalid || pHT.isInvalid || pND.isInvalid || pNN.isInvalid || pKQ.isInvalid;

        if (isAnyInvalid) {
          return { detail, error: 'Có điểm tiêu chí không hợp lệ (chấp nhận 0-20 hoặc K/P/Miễn)' };
        }

        if (isAnyExempt) {
          detail.isExempt = true;
          detail.hasInput = true;
          detail.teacherComment = rawNX;
          return { detail };
        }

        const scoresList = [pCC.score, pHT.score, pND.score, pNN.score, pKQ.score];
        const validCriteria = scoresList.filter((s) => s !== null) as number[];

        if (validCriteria.length === 0) {
          if (rawNX) {
            detail.teacherComment = rawNX;
            detail.hasInput = true;
          }
          return { detail };
        }

        // Single total score entered in criteria box (e.g. 95)
        if (validCriteria.length === 1 && validCriteria[0] > 20) {
          const singleVal = Math.min(100, Math.max(0, validCriteria[0]));
          const split = Math.round((singleVal / 5) * 100) / 100;
          detail.totalScore = singleVal;
          detail.chuyenCan = split;
          detail.hinhThuc = split;
          detail.noiDung = split;
          detail.neNep = split;
          detail.ketQua = split;
          detail.teacherComment = rawNX;
          detail.hasInput = true;
          detail.hasCriteria = false;
          return { detail };
        }

        const clampedCC = pCC.score !== null ? Math.min(20, Math.max(0, pCC.score)) : 20;
        const clampedHT = pHT.score !== null ? Math.min(20, Math.max(0, pHT.score)) : 20;
        const clampedND = pND.score !== null ? Math.min(20, Math.max(0, pND.score)) : 20;
        const clampedNN = pNN.score !== null ? Math.min(20, Math.max(0, pNN.score)) : 20;
        const clampedKQ = pKQ.score !== null ? Math.min(20, Math.max(0, pKQ.score)) : 20;

        const sum = Math.round((clampedCC + clampedHT + clampedND + clampedNN + clampedKQ) * 100) / 100;

        detail.chuyenCan = clampedCC;
        detail.hinhThuc = clampedHT;
        detail.noiDung = clampedND;
        detail.neNep = clampedNN;
        detail.ketQua = clampedKQ;
        detail.totalScore = Math.min(100, Math.max(0, sum));
        detail.teacherComment = rawNX;
        detail.hasInput = true;
        detail.hasCriteria = true;
        return { detail };
      } else {
        const rawVal = cfg.total !== undefined && cfg.total !== -1 ? row[cfg.total] : '';
        const p = parseCellScore(rawVal);
        if (p.isInvalid) {
          return { detail, error: `Điểm buổi không hợp lệ: "${rawVal}"` };
        }
        if (p.isExempt) {
          detail.isExempt = true;
          detail.hasInput = true;
          return { detail };
        }
        if (p.score !== null) {
          const val = Math.min(100, Math.max(0, p.score));
          const split = Math.round((val / 5) * 100) / 100;
          detail.totalScore = val;
          detail.chuyenCan = split;
          detail.hinhThuc = split;
          detail.noiDung = split;
          detail.neNep = split;
          detail.ketQua = split;
          detail.hasInput = true;
          detail.hasCriteria = false;
          return { detail };
        }
        return { detail };
      }
    };

    for (let r = dataStartRow; r < rawRows.length; r++) {
      const row = rawRows[r];
      if (!row || row.length === 0) continue;

      const rawClass = String(row[colClass] ?? '').trim();
      if (!rawClass) continue;

      const normClass = normalizeStr(rawClass);
      if (
        normClass === 'chi doan' ||
        normClass === 'chi đoàn' ||
        normClass === 'chuyen can' ||
        normClass.includes('chuyen can')
      ) {
        continue;
      }

      const rawGrade = colGrade !== -1 ? String(row[colGrade] ?? '').trim() : '';
      const rawNote = colNote !== -1 ? String(row[colNote] ?? '').trim() : '';
      const errors: string[] = [];

      const s1Res = parseSingleSession(row, {
        cc: s1_cc,
        ht: s1_ht,
        nd: s1_nd,
        nn: s1_nn,
        kq: s1_kq,
        nx: s1_nx,
        total: s1_total,
      });
      if (s1Res.error) errors.push(`B1: ${s1Res.error}`);

      const s2Res = parseSingleSession(row, {
        cc: s2_cc,
        ht: s2_ht,
        nd: s2_nd,
        nn: s2_nn,
        kq: s2_kq,
        nx: s2_nx,
        total: s2_total,
      });
      if (s2Res.error) errors.push(`B2: ${s2Res.error}`);

      const s3Res = parseSingleSession(row, {
        cc: s3_cc,
        ht: s3_ht,
        nd: s3_nd,
        nn: s3_nn,
        kq: s3_kq,
        nx: s3_nx,
        total: s3_total,
      });
      if (s3Res.error) errors.push(`B3: ${s3Res.error}`);

      const key = cleanClassCode(rawClass);
      classMap.set(key, {
        rowIdx: r + 1,
        rawClass,
        rawGrade,
        s1: s1Res.detail,
        s2: s2Res.detail,
        s3: s3Res.detail,
        note: rawNote,
        errors,
      });
    }

    return classMap;
  };

  // Process File (Handles Sheet "GV1" and Sheet "GV2")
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

        // Identify Sheet GV1 and Sheet GV2
        let sheetNameGV1: string | null = null;
        let sheetNameGV2: string | null = null;

        for (const name of workbook.SheetNames) {
          const norm = normalizeStr(name);
          if (
            norm === 'gv1' ||
            norm === 'gv 1' ||
            norm.includes('gv1') ||
            norm.includes('gv 1') ||
            norm.includes('giao vien 1')
          ) {
            sheetNameGV1 = name;
          } else if (
            norm === 'gv2' ||
            norm === 'gv 2' ||
            norm.includes('gv2') ||
            norm.includes('gv 2') ||
            norm.includes('giao vien 2')
          ) {
            sheetNameGV2 = name;
          }
        }

        // If neither strictly matches "gv1", look for first sheet as GV1
        if (!sheetNameGV1 && workbook.SheetNames.length > 0) {
          sheetNameGV1 = workbook.SheetNames[0];
        }

        // If second sheet exists and not set to GV2, check if it is GV2
        if (!sheetNameGV2 && workbook.SheetNames.length > 1) {
          const secondSheet = workbook.SheetNames[1];
          const norm2 = normalizeStr(secondSheet);
          if (norm2 !== 'huong dan su dung' && !norm2.includes('huong dan')) {
            sheetNameGV2 = secondSheet;
          }
        }

        setDetectedSheetsInfo({
          gv1Found: Boolean(sheetNameGV1),
          gv2Found: Boolean(sheetNameGV2),
          sheetNames: workbook.SheetNames,
        });

        // Parse Sheet GV1
        const mapGV1 = sheetNameGV1
          ? parseWorksheetData(workbook.Sheets[sheetNameGV1])
          : new Map();

        // Parse Sheet GV2
        const mapGV2 = sheetNameGV2
          ? parseWorksheetData(workbook.Sheets[sheetNameGV2])
          : new Map();

        if (mapGV1.size === 0 && mapGV2.size === 0) {
          setStatusMessage({ type: 'error', text: 'Không đọc được dữ liệu chi đoàn nào từ file Excel.' });
          setParsedRows([]);
          return;
        }

        // Sorted classes list
        const sortedClasses = [...classes].sort((a, b) => {
          if (a.grade !== b.grade) return a.grade - b.grade;
          return a.name.localeCompare(b.name, undefined, { numeric: true });
        });

        const parsed: ParsedSelfStudyRow[] = [];

        sortedClasses.forEach((cls, idx) => {
          const key = cleanClassCode(cls.name);

          // Find row in GV1 & GV2
          const gv1Entry = mapGV1.get(key) || mapGV1.get(cleanClassCode(cls.id));
          const gv2Entry = mapGV2.get(key) || mapGV2.get(cleanClassCode(cls.id));

          const s1_gv1 = gv1Entry?.s1 || createEmptySessionDetail();
          const s2_gv1 = gv1Entry?.s2 || createEmptySessionDetail();
          const s3_gv1 = gv1Entry?.s3 || createEmptySessionDetail();

          const s1_gv2 = gv2Entry?.s2 ? gv2Entry.s1 : createEmptySessionDetail();
          const s2_gv2 = gv2Entry?.s2 ? gv2Entry.s2 : createEmptySessionDetail();
          const s3_gv2 = gv2Entry?.s3 ? gv2Entry.s3 : createEmptySessionDetail();

          const messages: string[] = [];
          let status: 'valid' | 'warning' | 'error' = 'valid';

          if (!canUserEditClass(cls)) {
            status = 'error';
            messages.push(`Tài khoản không được phân công chấm điểm Khối ${cls.grade}.`);
          }

          if (gv1Entry?.errors?.length) messages.push(...gv1Entry.errors.map((e) => `[GV1] ${e}`));
          if (gv2Entry?.errors?.length) messages.push(...gv2Entry.errors.map((e) => `[GV2] ${e}`));

          // Merge function for each session
          const mergeSession = (d1: ParsedSessionDetail, d2: ParsedSessionDetail): ParsedSelfStudySession => {
            const isExempt = d1.isExempt || d2.isExempt;
            let finalScore: number | null = null;

            if (!isExempt) {
              if (d1.totalScore !== null && d2.totalScore !== null) {
                // Average of GV1 & GV2
                finalScore = Math.round(((d1.totalScore + d2.totalScore) / 2) * 100) / 100;
              } else if (d1.totalScore !== null) {
                finalScore = d1.totalScore;
              } else if (d2.totalScore !== null) {
                finalScore = d2.totalScore;
              }
            }

            return {
              gv1: d1,
              gv2: d2,
              finalScore,
              isExempt,
            };
          };

          const session1 = mergeSession(s1_gv1, s1_gv2);
          const session2 = mergeSession(s2_gv1, s2_gv2);
          const session3 = mergeSession(s3_gv1, s3_gv2);

          // Compute Weekly Average
          const activeScores: number[] = [];
          if (session1.finalScore !== null && !session1.isExempt) activeScores.push(session1.finalScore);
          if (session2.finalScore !== null && !session2.isExempt) activeScores.push(session2.finalScore);
          if (session3.finalScore !== null && !session3.isExempt) activeScores.push(session3.finalScore);

          let calculatedAvg = 100;
          if (activeScores.length > 0) {
            const sum = activeScores.reduce((a, b) => a + b, 0);
            calculatedAvg = Math.round((sum / activeScores.length) * 100) / 100;
          }

          const hasAnyScore =
            s1_gv1.hasInput || s2_gv1.hasInput || s3_gv1.hasInput ||
            s1_gv2.hasInput || s2_gv2.hasInput || s3_gv2.hasInput;

          if (!hasAnyScore) {
            if (status !== 'error') {
              status = 'warning';
              messages.push('Chưa có điểm từ cả 2 GV (sẽ giữ điểm cũ hoặc dùng mặc định 100đ).');
            }
          } else if (sheetNameGV1 && sheetNameGV2) {
            const gv1Has = s1_gv1.hasInput || s2_gv1.hasInput || s3_gv1.hasInput;
            const gv2Has = s1_gv2.hasInput || s2_gv2.hasInput || s3_gv2.hasInput;
            if (gv1Has && !gv2Has) {
              messages.push('Mới có điểm từ GV1, GV2 chưa chấm (áp dụng điểm GV1).');
            } else if (!gv1Has && gv2Has) {
              messages.push('Mới có điểm từ GV2, GV1 chưa chấm (áp dụng điểm GV2).');
            }
          }

          const combinedNote = [gv1Entry?.note, gv2Entry?.note].filter(Boolean).join(' | ');

          parsed.push({
            rowIdx: idx + 1,
            rawClass: cls.name,
            rawGrade: `Khối ${cls.grade}`,
            classItem: cls,
            className: cls.name,
            classId: cls.id,
            grade: cls.grade,
            session1,
            session2,
            session3,
            session1Score: session1.finalScore,
            session1Exempt: session1.isExempt,
            session2Score: session2.finalScore,
            session2Exempt: session2.isExempt,
            session3Score: session3.finalScore,
            session3Exempt: session3.isExempt,
            calculatedAvg,
            finalAvg: calculatedAvg,
            note: combinedNote,
            status,
            messages,
          });
        });

        setParsedRows(parsed);
      } catch (err: any) {
        setStatusMessage({ type: 'error', text: `Lỗi đọc file: ${err.message || 'Không thể đọc dữ liệu'}` });
        setParsedRows([]);
      }
    };

    reader.readAsArrayBuffer(uploadedFile);
  };

  // Download Excel Template with 2 Sheets: "GV1" and "GV2"
  const handleDownloadTemplate = () => {
    const wb = XLSX.utils.book_new();

    const sortedClasses = [...classes].sort((a, b) => {
      if (a.grade !== b.grade) return a.grade - b.grade;
      return a.name.localeCompare(b.name, undefined, { numeric: true });
    });

    const createSheetForTeacher = (teacherNum: 1 | 2) => {
      const headerRow1 = [
        'STT',
        'KHỐI',
        'CHI ĐOÀN',
        'BUỔI 1', '', '', '', '', '',
        'BUỔI 2', '', '', '', '', '',
        'BUỔI 3', '', '', '', '', '',
      ];

      const headerRow2 = [
        '',
        '',
        '',
        '1. Chuyên cần', '2. Hình thức', '3. Nội dung', '4. Nề nếp', '5. Kết quả', `6. Nhận xét của GV ${teacherNum}:`,
        '1. Chuyên cần', '2. Hình thức', '3. Nội dung', '4. Nề nếp', '5. Kết quả', `6. Nhận xét của GV ${teacherNum}:`,
        '1. Chuyên cần', '2. Hình thức', '3. Nội dung', '4. Nề nếp', '5. Kết quả', `6. Nhận xét của GV ${teacherNum}:`,
      ];

      const dataRows = sortedClasses.map((cls, idx) => {
        return [
          idx + 1,
          `Khối ${cls.grade}`,
          cls.name,
          '', '', '', '', '', '', // Buổi 1
          '', '', '', '', '', '', // Buổi 2
          '', '', '', '', '', '', // Buổi 3
        ];
      });

      const ws = XLSX.utils.aoa_to_sheet([headerRow1, headerRow2, ...dataRows]);

      ws['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 1, c: 0 } }, // STT
        { s: { r: 0, c: 1 }, e: { r: 1, c: 1 } }, // KHỐI
        { s: { r: 0, c: 2 }, e: { r: 1, c: 2 } }, // CHI ĐOÀN
        { s: { r: 0, c: 3 }, e: { r: 0, c: 8 } }, // BUỔI 1
        { s: { r: 0, c: 9 }, e: { r: 0, c: 14 } }, // BUỔI 2
        { s: { r: 0, c: 15 }, e: { r: 0, c: 20 } }, // BUỔI 3
      ];

      ws['!cols'] = [
        { wch: 6 },  // STT
        { wch: 10 }, // KHỐI
        { wch: 12 }, // CHI ĐOÀN
        { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 25 }, // Buổi 1
        { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 25 }, // Buổi 2
        { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 25 }, // Buổi 3
      ];

      return ws;
    };

    // 1. Sheet GV1
    const wsGV1 = createSheetForTeacher(1);
    XLSX.utils.book_append_sheet(wb, wsGV1, 'GV1');

    // 2. Sheet GV2
    const wsGV2 = createSheetForTeacher(2);
    XLSX.utils.book_append_sheet(wb, wsGV2, 'GV2');

    // 3. Instructions Sheet
    const guideRows = [
      { 'QUY ĐỊNH NHẬP ĐIỂM THI ĐUA TỰ HỌC': 'HƯỚNG DẪN SỬ DỤNG FILE 2 SHEET (GV1 & GV2)' },
      { 'QUY ĐỊNH NHẬP ĐIỂM THI ĐUA TỰ HỌC': '1. Sheet "GV1": Dành cho Giáo viên chấm 1 nhập điểm 5 tiêu chí và nhận xét.' },
      { 'QUY ĐỊNH NHẬP ĐIỂM THI ĐUA TỰ HỌC': '2. Sheet "GV2": Dành cho Giáo viên chấm 2 nhập điểm 5 tiêu chí và nhận xét.' },
      { 'QUY ĐỊNH NHẬP ĐIỂM THI ĐUA TỰ HỌC': '3. Điểm buổi thi đua tự học = (Điểm GV1 + Điểm GV2) / 2 (Hệ thống tự động cộng trung bình).' },
      { 'QUY ĐỊNH NHẬP ĐIỂM THI ĐUA TỰ HỌC': '4. Nếu chỉ có 1 giáo viên chấm (hoặc file chỉ có 1 sheet), hệ thống sẽ lấy điểm của giáo viên đó.' },
      { 'QUY ĐỊNH NHẬP ĐIỂM THI ĐUA TỰ HỌC': '5. Thang điểm: 5 tiêu chí (Chuyên cần, Hình thức, Nội dung, Nề nếp, Kết quả) tối đa 20đ/tiêu chí (tổng 100đ/buổi).' },
      { 'QUY ĐỊNH NHẬP ĐIỂM THI ĐUA TỰ HỌC': '6. Buổi không tổ chức hoặc được miễn chấm: Điền ký tự "K", "P", "Miễn" hoặc để trống.' },
      { 'QUY ĐỊNH NHẬP ĐIỂM THI ĐUA TỰ HỌC': '7. Cột CHI ĐOÀN: Giữ nguyên tên lớp theo danh sách trường (vd: 10A1, 11A2, 12A3...).' },
    ];
    const wsGuide = XLSX.utils.json_to_sheet(guideRows);
    wsGuide['!cols'] = [{ wch: 80 }];
    XLSX.utils.book_append_sheet(wb, wsGuide, 'Huong_Dan_Su_Dung');

    XLSX.writeFile(wb, `Mau_Nhap_Diem_Tu_Hoc_2_GV_Tuan_${targetWeek}.xlsx`);
  };

  // Helper to construct session scores with detailed criteria from GV1 & GV2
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
      const parsedSess = idx === 0 ? row.session1 : idx === 1 ? row.session2 : row.session3;
      const d1 = parsedSess.gv1;
      const d2 = parsedSess.gv2;

      let score1 = exSession?.scoreTeacher1 ?? 100;
      let is1Graded = Boolean(exSession?.teacher1Score?.isGraded);
      if (d1.isExempt) {
        is1Graded = false;
      } else if (d1.totalScore !== null) {
        score1 = d1.totalScore;
        is1Graded = true;
      }

      let score2 = exSession?.scoreTeacher2 ?? 100;
      let is2Graded = Boolean(exSession?.teacher2Score?.isGraded);
      if (d2.isExempt) {
        is2Graded = false;
      } else if (d2.totalScore !== null) {
        score2 = d2.totalScore;
        is2Graded = true;
      }

      // Final session score: average of graded teachers
      let finalSessionScore = 100;
      const isExempt = parsedSess.isExempt || (d1.isExempt && d2.isExempt);

      if (isExempt) {
        finalSessionScore = 100;
      } else if (is1Graded && is2Graded) {
        finalSessionScore = Math.round(((score1 + score2) / 2) * 100) / 100;
      } else if (is1Graded) {
        finalSessionScore = score1;
      } else if (is2Graded) {
        finalSessionScore = score2;
      } else if (exSession && exSession.totalScore !== undefined) {
        finalSessionScore = exSession.totalScore;
      }

      const critDefault1 = Math.round((score1 / 5) * 100) / 100;
      const cc1 = d1.chuyenCan !== null ? d1.chuyenCan : critDefault1;
      const ht1 = d1.hinhThuc !== null ? d1.hinhThuc : critDefault1;
      const nd1 = d1.noiDung !== null ? d1.noiDung : critDefault1;
      const nn1 = d1.neNep !== null ? d1.neNep : critDefault1;
      const kq1 = d1.ketQua !== null ? d1.ketQua : critDefault1;
      const comment1 = d1.teacherComment || exSession?.teacher1Score?.teacherComment || '';

      const critDefault2 = Math.round((score2 / 5) * 100) / 100;
      const cc2 = d2.chuyenCan !== null ? d2.chuyenCan : critDefault2;
      const ht2 = d2.hinhThuc !== null ? d2.hinhThuc : critDefault2;
      const nd2 = d2.noiDung !== null ? d2.noiDung : critDefault2;
      const nn2 = d2.neNep !== null ? d2.neNep : critDefault2;
      const kq2 = d2.ketQua !== null ? d2.ketQua : critDefault2;
      const comment2 = d2.teacherComment || exSession?.teacher2Score?.teacherComment || '';

      const t1Eval: TeacherGradingEvaluation = {
        teacherUsername: pair.teacher1 || exSession?.teacher1Score?.teacherUsername,
        teacherName: pair.teacher1 || exSession?.teacher1Score?.teacherName,
        criteriaChuyenCan: cc1,
        criteriaHinhThuc: ht1,
        criteriaNoiDung: nd1,
        criteriaNeNep: nn1,
        criteriaKetQua: kq1,
        teacherComment: comment1,
        totalScore: score1,
        isGraded: is1Graded,
      };

      const t2Eval: TeacherGradingEvaluation = {
        teacherUsername: pair.teacher2 || exSession?.teacher2Score?.teacherUsername,
        teacherName: pair.teacher2 || exSession?.teacher2Score?.teacherName,
        criteriaChuyenCan: cc2,
        criteriaHinhThuc: ht2,
        criteriaNoiDung: nd2,
        criteriaNeNep: nn2,
        criteriaKetQua: kq2,
        teacherComment: comment2,
        totalScore: score2,
        isGraded: is2Graded,
      };

      // Combined criteria
      const avgCC = Math.round(((cc1 + cc2) / 2) * 100) / 100;
      const avgHT = Math.round(((ht1 + ht2) / 2) * 100) / 100;
      const avgND = Math.round(((nd1 + nd2) / 2) * 100) / 100;
      const avgNN = Math.round(((nn1 + nn2) / 2) * 100) / 100;
      const avgKQ = Math.round(((kq1 + kq2) / 2) * 100) / 100;

      const combinedComments = [
        comment1 ? `[GV1]: ${comment1}` : '',
        comment2 ? `[GV2]: ${comment2}` : '',
      ].filter(Boolean).join(' • ');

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
        scoreTeacher1: score1,
        scoreTeacher2: score2,
        criteriaChuyenCan: avgCC,
        criteriaHinhThuc: avgHT,
        criteriaNoiDung: avgND,
        criteriaNeNep: avgNN,
        criteriaKetQua: avgKQ,
        chuyenCan: avgCC,
        hinhThuc: avgHT,
        noiDung: avgND,
        neNep: avgNN,
        ketQuaTuHoc: avgKQ,
        teacherComment: combinedComments || exSession?.teacherComment || '',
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

    if (!isUserAdmin) {
      setStatusMessage({
        type: 'error',
        text: 'Chỉ tài khoản Quản trị viên (Admin) mới có quyền nhập điểm từ file Excel.',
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
        text: `Đã nhập và cập nhật thành công điểm thi đua tự học (GV1 & GV2) Tuần ${targetWeek} cho ${scoresPayload.length} chi đoàn!`,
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

  if (!isOpen) return null;

  const renderSessionPreviewCell = (sess: ParsedSelfStudySession) => {
    if (viewTeacherMode === 'gv1') {
      const d1 = sess.gv1;
      if (d1.isExempt) return <span className="text-[11px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">Miễn</span>;
      if (d1.totalScore !== null) {
        return (
          <div className="flex flex-col items-center">
            <span className="font-bold text-slate-800 font-mono text-xs">{d1.totalScore.toFixed(1)}đ</span>
            {d1.hasCriteria && (
              <span className="text-[9px] font-mono text-slate-400">
                {d1.chuyenCan}/{d1.hinhThuc}/{d1.noiDung}/{d1.neNep}/{d1.ketQua}
              </span>
            )}
            {d1.teacherComment && (
              <span className="text-[9px] text-blue-600 italic truncate max-w-[100px]" title={d1.teacherComment}>
                {d1.teacherComment}
              </span>
            )}
          </div>
        );
      }
      return <span className="text-slate-300">-</span>;
    }

    if (viewTeacherMode === 'gv2') {
      const d2 = sess.gv2;
      if (d2.isExempt) return <span className="text-[11px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">Miễn</span>;
      if (d2.totalScore !== null) {
        return (
          <div className="flex flex-col items-center">
            <span className="font-bold text-slate-800 font-mono text-xs">{d2.totalScore.toFixed(1)}đ</span>
            {d2.hasCriteria && (
              <span className="text-[9px] font-mono text-slate-400">
                {d2.chuyenCan}/{d2.hinhThuc}/{d2.noiDung}/{d2.neNep}/{d2.ketQua}
              </span>
            )}
            {d2.teacherComment && (
              <span className="text-[9px] text-emerald-600 italic truncate max-w-[100px]" title={d2.teacherComment}>
                {d2.teacherComment}
              </span>
            )}
          </div>
        );
      }
      return <span className="text-slate-300">-</span>;
    }

    // Combined Mode
    if (sess.isExempt) {
      return (
        <span className="text-[11px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">
          Miễn
        </span>
      );
    }

    if (sess.finalScore !== null) {
      const gv1Text = sess.gv1.totalScore !== null ? `GV1: ${sess.gv1.totalScore.toFixed(1)}đ` : 'GV1: -';
      const gv2Text = sess.gv2.totalScore !== null ? `GV2: ${sess.gv2.totalScore.toFixed(1)}đ` : 'GV2: -';

      return (
        <div className="flex flex-col items-center gap-0.5">
          <span className="font-black text-slate-900 font-mono text-xs">{sess.finalScore.toFixed(1)}đ</span>
          <div className="flex items-center gap-1 text-[9px] font-mono text-slate-500">
            <span className={sess.gv1.totalScore !== null ? 'text-blue-700 font-bold' : 'text-slate-300'}>
              {gv1Text}
            </span>
            <span>•</span>
            <span className={sess.gv2.totalScore !== null ? 'text-emerald-700 font-bold' : 'text-slate-300'}>
              {gv2Text}
            </span>
          </div>
          {(sess.gv1.teacherComment || sess.gv2.teacherComment) && (
            <span
              className="text-[9px] text-slate-500 italic truncate max-w-[130px] flex items-center gap-0.5"
              title={`[GV1]: ${sess.gv1.teacherComment || 'Không có'} | [GV2]: ${sess.gv2.teacherComment || 'Không có'}`}
            >
              <MessageSquare className="w-2.5 h-2.5 text-blue-500 shrink-0" />
              <span>{sess.gv1.teacherComment || sess.gv2.teacherComment}</span>
            </span>
          )}
        </div>
      );
    }

    return <span className="text-slate-300">-</span>;
  };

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
                <span>File 2 Giáo viên (Sheet GV1 & GV2)</span>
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
              <span>Tuần áp dụng:</span>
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
            title="Tải về file Excel mẫu chuẩn gồm 2 sheet: GV1 và GV2"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>Tải file mẫu Excel (2 Sheet: GV1 & GV2)</span>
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
            className={`border-2 border-dashed rounded-3xl p-5 sm:p-7 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-2.5 ${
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
              className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all ${
                file
                  ? 'bg-emerald-600 text-white shadow-md'
                  : 'bg-[#00529C]/10 text-[#00529C]'
              }`}
            >
              {file ? <FileSpreadsheet className="w-6 h-6" /> : <Upload className="w-6 h-6" />}
            </div>

            <div className="space-y-1 max-w-lg">
              <div className="text-sm font-black text-slate-800">
                {file ? (
                  <span className="text-emerald-700 flex items-center justify-center gap-1.5">
                    <span>Đã chọn:</span>
                    <strong className="underline">{file.name}</strong>
                  </span>
                ) : (
                  <span>Kéo thả file Excel (2 Sheet: GV1 & GV2) vào đây hoặc bấm để chọn file</span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Hệ thống tự động đọc đồng thời <strong>Sheet GV1</strong> và <strong>Sheet GV2</strong>, tính điểm trung bình buổi = (Điểm GV1 + Điểm GV2) / 2.
              </p>
            </div>

            {/* Detected Sheets Badges */}
            {file && (
              <div className="flex items-center gap-2 flex-wrap justify-center pt-1">
                <span
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border flex items-center gap-1 ${
                    detectedSheetsInfo.gv1Found
                      ? 'bg-blue-100 text-blue-800 border-blue-300'
                      : 'bg-slate-100 text-slate-500 border-slate-300'
                  }`}
                >
                  <Users className="w-3 h-3 text-blue-600" />
                  <span>Sheet GV1: {detectedSheetsInfo.gv1Found ? 'Đã tìm thấy' : 'Không có'}</span>
                </span>

                <span
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border flex items-center gap-1 ${
                    detectedSheetsInfo.gv2Found
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      : 'bg-slate-100 text-slate-500 border-slate-300'
                  }`}
                >
                  <Users className="w-3 h-3 text-emerald-600" />
                  <span>Sheet GV2: {detectedSheetsInfo.gv2Found ? 'Đã tìm thấy' : 'Không có'}</span>
                </span>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFile(null);
                    setParsedRows([]);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  className="px-2.5 py-0.5 rounded-full bg-slate-200 hover:bg-rose-100 hover:text-rose-700 text-slate-700 text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1"
                >
                  <X className="w-3 h-3" />
                  <span>Đổi file khác</span>
                </button>
              </div>
            )}
          </div>

          {/* Quick Instructions & Format Rules */}
          <div className="bg-slate-50 rounded-2xl p-3 sm:p-4 border border-slate-200/90 space-y-2">
            <div className="text-xs font-black text-slate-800 uppercase flex items-center gap-1.5">
              <HelpCircle className="w-3.5 h-3.5 text-[#00529C]" />
              <span>Cơ chế chấm điểm 2 Giáo viên (Sheet GV1 & GV2):</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-slate-600">
              <div className="bg-white p-2.5 rounded-xl border border-slate-200/80">
                <span className="font-bold text-blue-800 block text-xs mb-0.5 flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-blue-600 inline-block" />
                  <span>Sheet GV1 (Giáo viên 1)</span>
                </span>
                Nhập 5 tiêu chí (0-20đ) & nhận xét của GV1 cho Buổi 1, 2, 3.
              </div>
              <div className="bg-white p-2.5 rounded-xl border border-slate-200/80">
                <span className="font-bold text-emerald-800 block text-xs mb-0.5 flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-600 inline-block" />
                  <span>Sheet GV2 (Giáo viên 2)</span>
                </span>
                Nhập 5 tiêu chí (0-20đ) & nhận xét của GV2 cho Buổi 1, 2, 3.
              </div>
              <div className="bg-white p-2.5 rounded-xl border border-slate-200/80">
                <span className="font-bold text-amber-800 block text-xs mb-0.5 flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-amber-600 inline-block" />
                  <span>Tổng hợp tự động</span>
                </span>
                Hệ thống cộng trung bình: Điểm buổi = (Điểm GV1 + Điểm GV2) / 2.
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
                    {stats.total} chi đoàn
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

                <div className="flex items-center gap-2 flex-wrap">
                  {/* Teacher View Mode Toggle */}
                  <div className="flex items-center gap-1 bg-blue-50/80 p-0.5 rounded-xl border border-blue-200">
                    <button
                      type="button"
                      onClick={() => setViewTeacherMode('combined')}
                      className={`px-2 py-1 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${
                        viewTeacherMode === 'combined'
                          ? 'bg-[#00529C] text-white shadow-2xs'
                          : 'text-blue-900 hover:bg-blue-100/60'
                      }`}
                      title="Xem điểm tổng hợp trung bình cả 2 GV"
                    >
                      Tổng hợp (GV1 & GV2)
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewTeacherMode('gv1')}
                      className={`px-2 py-1 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${
                        viewTeacherMode === 'gv1'
                          ? 'bg-blue-600 text-white shadow-2xs'
                          : 'text-blue-800 hover:bg-blue-100/60'
                      }`}
                      title="Xem riêng điểm của Giáo viên 1"
                    >
                      Xem GV1
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewTeacherMode('gv2')}
                      className={`px-2 py-1 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${
                        viewTeacherMode === 'gv2'
                          ? 'bg-emerald-600 text-white shadow-2xs'
                          : 'text-emerald-800 hover:bg-emerald-100/60'
                      }`}
                      title="Xem riêng điểm của Giáo viên 2"
                    >
                      Xem GV2
                    </button>
                  </div>

                  {/* Search Input */}
                  <div className="relative">
                    <Search className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Tìm lớp..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-7 pr-2.5 py-1 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:bg-white outline-none focus:ring-1 focus:ring-[#00529C] w-24 sm:w-32"
                    />
                  </div>
                </div>
              </div>

              {/* Table Preview */}
              <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-2xs max-h-72 overflow-y-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-100 text-slate-700 font-black uppercase text-[10px] tracking-wider sticky top-0 z-10 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3 text-center w-10">Trạng thái</th>
                      <th className="py-2.5 px-3">Chi đoàn</th>
                      <th className="py-2.5 px-3 text-center">Buổi 1</th>
                      <th className="py-2.5 px-3 text-center">Buổi 2</th>
                      <th className="py-2.5 px-3 text-center">Buổi 3</th>
                      <th className="py-2.5 px-3 text-center">Điểm TB Tuần</th>
                      <th className="py-2.5 px-3">Thông báo / Ghi nhận</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {filteredRows.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-400 italic">
                          Không tìm thấy chi đoàn nào phù hợp.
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

                          {/* Buổi 1 */}
                          <td className="py-2 px-3 text-center">
                            {renderSessionPreviewCell(row.session1)}
                          </td>

                          {/* Buổi 2 */}
                          <td className="py-2 px-3 text-center">
                            {renderSessionPreviewCell(row.session2)}
                          </td>

                          {/* Buổi 3 */}
                          <td className="py-2 px-3 text-center">
                            {renderSessionPreviewCell(row.session3)}
                          </td>

                          {/* Final Weekly Average */}
                          <td className="py-2 px-3 text-center font-mono font-black text-[#00529C] text-xs">
                            {row.finalAvg.toFixed(2)}đ
                          </td>

                          {/* Messages */}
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

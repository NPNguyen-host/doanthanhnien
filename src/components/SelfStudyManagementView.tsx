import React, { useState, useMemo, useRef } from 'react';
import {
  GraduationCap,
  Calendar,
  Award,
  BarChart3,
  TrendingUp,
  FileSpreadsheet,
  Download,
  Plus,
  Minus,
  Smartphone,
  Edit3,
  CheckCircle2,
  AlertCircle,
  Clock,
  Users,
  Search,
  Filter,
  Layers,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Printer,
  X,
  Save,
  Check,
  Info,
  Shield,
  FileText,
  Loader2,
  Eye,
  Settings,
  Lock,
  MessageSquare,
  Copy,
  UserCheck,
  Calculator,
  Flag,
  Trophy,
  Upload,
  Power,
  PowerOff,
  Ban,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import html2pdf from 'html2pdf.js';
import { SelfStudyExcelImporterModal } from './SelfStudyExcelImporterModal';
import {
  ClassItem,
  WeekInfo,
  SchoolInfo,
  SelfStudyScore,
  SelfStudySessionScore,
  TeacherGradingEvaluation,
  SelfStudyConfig,
  UserSession,
  isWeekSelfStudyLocked,
  isWeekSelfStudyDisabled,
} from '../types';
import {
  hasScoresInWeek,
  computeClassWeeklySelfStudyResult,
} from '../utils/selfStudyCalculations';
import { apiSaveSelfStudyScore, apiSaveWeek } from '../services/api';
import {
  isGoogleSheetsConnected,
  syncStoreToGoogleSheetsImmediately,
  clearPendingLocalChanges,
} from '../services/googleSheetsService';

interface SelfStudyManagementViewProps {
  selectedWeek: number;
  weeks: WeekInfo[];
  classes: ClassItem[];
  selfStudyScores: SelfStudyScore[];
  selfStudyConfig?: SelfStudyConfig;
  schoolInfo?: SchoolInfo;
  user: UserSession | null;
  token?: string | null;
  isAdmin: boolean;
  onSelectWeek: (weekNumber: number) => void;
  onRefreshData?: (updatedStore?: any) => void;
  onOpenLoginModal: () => void;
  onSelectClass?: (classId: string) => void;
}

type TabMode = 'weekly' | 'hk1' | 'hk2' | 'year';

export const SelfStudyManagementView: React.FC<SelfStudyManagementViewProps> = ({
  selectedWeek,
  weeks,
  classes,
  selfStudyScores,
  selfStudyConfig,
  schoolInfo,
  user,
  token,
  isAdmin,
  onSelectWeek,
  onRefreshData,
  onOpenLoginModal,
  onSelectClass,
}) => {
  // Main navigation tab
  const [mainTab, setMainTab] = useState<'weekly' | 'stats'>('weekly');
  const [statsPeriod, setStatsPeriod] = useState<'hk1' | 'hk2' | 'year'>('hk1');
  const activeTab: TabMode = mainTab === 'weekly' ? 'weekly' : statsPeriod;

  // Filters
  const [selectedGroup, setSelectedGroup] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Comment Table Filters
  const [commentGradeFilter, setCommentGradeFilter] = useState<string>('all');
  const [commentsOnlyFilter, setCommentsOnlyFilter] = useState<boolean>(false);
  const [commentSearchQuery, setCommentSearchQuery] = useState<string>('');

  // Modals & Detail State
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [detailItem, setDetailItem] = useState<SelfStudyScore | null>(null);

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editActiveSessionTab, setEditActiveSessionTab] = useState<number>(0);
  const [editTeacherTab, setEditTeacherTab] = useState<'both' | 'gv1' | 'gv2'>('both');
  const [editingItem, setEditingItem] = useState<{
    id?: string;
    classId: string;
    className: string;
    grade: number;
    group: string;
    week: number;
    sessions: SelfStudySessionScore[];
    note: string;
  } | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isExportingPDF, setIsExportingPDF] = useState(false);
  const [isExcelImporterOpen, setIsExcelImporterOpen] = useState(false);

  const printAreaRef = useRef<HTMLDivElement>(null);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToastMessage({ type, text });
    setTimeout(() => setToastMessage(null), 3500);
  };

  const currentWeekInfo = useMemo(() => {
    return weeks.find((w) => w.weekNumber === selectedWeek) || weeks[0];
  }, [weeks, selectedWeek]);

  // Overall check if user has permission to grade self-study
  const hasSelfStudyPermission = useMemo(() => {
    if (!user) return false;
    if (isAdmin || user.role === 'admin' || user.permissions?.includes('admin')) return true;
    return user.permissions?.includes('nhap_tuhoc') || false;
  }, [user, isAdmin]);

  // Check which grades current user is assigned to
  const userAssignedGradesText = useMemo(() => {
    if (!user) return 'Chưa đăng nhập';
    if (isAdmin || user.role === 'admin' || user.permissions?.includes('admin')) return 'Toàn quyền tất cả các khối';
    if (!user.permissions?.includes('nhap_tuhoc')) return 'Chưa được cấp quyền chấm điểm';

    const assigned: string[] = [];
    const username = user.username.toLowerCase();
    const fullName = (user.fullName || '').toLowerCase();

    selfStudyConfig?.groups?.forEach((g) => {
      let isAssigned = false;
      if (g.sessionTeachers) {
        Object.values(g.sessionTeachers).forEach((pair: any) => {
          if (pair?.teacher1 && (pair.teacher1.toLowerCase() === username || pair.teacher1.toLowerCase() === fullName)) isAssigned = true;
          if (pair?.teacher2 && (pair.teacher2.toLowerCase() === username || pair.teacher2.toLowerCase() === fullName)) isAssigned = true;
        });
      }
      if (g.supervisors) {
        g.supervisors.forEach((sup) => {
          if (sup && (sup.toLowerCase().includes(username) || (fullName && sup.toLowerCase().includes(fullName)))) isAssigned = true;
        });
      }
      if (isAssigned) {
        assigned.push(g.name || `Khối ${g.grade}`);
      }
    });

    if (assigned.length === 0) return 'Chưa được phân công khối cụ thể';
    return assigned.join(', ');
  }, [user, isAdmin, selfStudyConfig]);

  // Specific check if current user is authorized to grade a specific class/grade
  const canUserGradeThisClass = (classItem: { grade?: number; group?: string }): boolean => {
    if (!user) return false;
    if (isAdmin || user.role === 'admin' || user.permissions?.includes('admin')) return true;
    if (!user.permissions?.includes('nhap_tuhoc')) return false;

    const config = selfStudyConfig;
    if (!config?.groups || config.groups.length === 0) return true;

    const group = config.groups.find(
      (g) => (g.grades && g.grades.includes(classItem.grade || 0)) || g.grade === classItem.grade || g.name === classItem.group
    );

    if (!group) return false;

    const username = user.username.toLowerCase();
    const fullName = (user.fullName || '').toLowerCase();

    let isAssigned = false;

    if (group.sessionTeachers) {
      Object.values(group.sessionTeachers).forEach((pair: any) => {
        if (pair?.teacher1 && (pair.teacher1.toLowerCase() === username || pair.teacher1.toLowerCase() === fullName)) isAssigned = true;
        if (pair?.teacher2 && (pair.teacher2.toLowerCase() === username || pair.teacher2.toLowerCase() === fullName)) isAssigned = true;
      });
    }

    if (group.supervisors && Array.isArray(group.supervisors)) {
      group.supervisors.forEach((sup) => {
        if (sup && (sup.toLowerCase().includes(username) || (fullName && sup.toLowerCase().includes(fullName)))) {
          isAssigned = true;
        }
      });
    }

    if (group.teachersPerSession) {
      Object.values(group.teachersPerSession).forEach((t: any) => {
        if (t && typeof t === 'string' && (t.toLowerCase().includes(username) || (fullName && t.toLowerCase().includes(fullName)))) {
          isAssigned = true;
        }
      });
    }

    return isAssigned;
  };

  const isSelfStudyLocked = isWeekSelfStudyLocked(currentWeekInfo);
  const isWeekLocked = isSelfStudyLocked;
  const isSelfStudyDisabled = isWeekSelfStudyDisabled(
    weeks.find((w) => w.weekNumber === selectedWeek) || currentWeekInfo
  );

  const isUserAdmin = Boolean(isAdmin || user?.role === 'admin' || user?.permissions?.includes('admin'));
  const canToggleSelfStudy = Boolean(token && user && isUserAdmin);

  const [isTogglingSelfStudyDisabled, setIsTogglingSelfStudyDisabled] = useState(false);

  const handleToggleSelfStudyDisabled = async () => {
    if (!token || !user || !isUserAdmin) {
      showToast('error', 'Chỉ tài khoản Quản trị viên (Admin) mới có quyền tắt/bật chấm điểm thi đua tự học của tuần!');
      return;
    }

    const matchedWeek = weeks.find((w) => w.weekNumber === selectedWeek) || currentWeekInfo;
    const currentDisabled = isWeekSelfStudyDisabled(matchedWeek);
    const targetState = !currentDisabled;

    const confirmMsg = targetState
      ? `Bạn có chắc chắn muốn TẮT chấm điểm thi đua tự học Tuần ${selectedWeek}?\n\nKhi tắt:\n• Tuần này sẽ KHÔNG tính điểm thi đua tự học.\n• Tuần này sẽ KHÔNG hiển thị trong BẢNG THỐNG KÊ KẾT QUẢ TỰ HỌC (Học kì I, Học kì II và Cả năm).`
      : `Bạn có chắc chắn muốn BẬT LẠI chấm điểm thi đua tự học Tuần ${selectedWeek}?`;

    if (!window.confirm(confirmMsg)) {
      return;
    }

    setIsTogglingSelfStudyDisabled(true);
    try {
      const targetWeek: WeekInfo =
        matchedWeek && matchedWeek.weekNumber === selectedWeek
          ? { ...matchedWeek, isSelfStudyDisabled: targetState }
          : {
              weekNumber: selectedWeek,
              startDate: matchedWeek?.startDate || '',
              endDate: matchedWeek?.endDate || '',
              reportDate: matchedWeek?.reportDate || '',
              dutyClasses: matchedWeek?.dutyClasses || [],
              dutyTeachers: matchedWeek?.dutyTeachers || [],
              deputyHead: matchedWeek?.deputyHead || 'Phó Trưởng ban BQL Nề Nếp',
              unionSecretary: matchedWeek?.unionSecretary || 'Phan Hữu Hạnh',
              isLocked: matchedWeek?.isLocked || false,
              isFlagLocked: matchedWeek?.isFlagLocked || false,
              isSelfStudyLocked: matchedWeek?.isSelfStudyLocked || false,
              isSelfStudyDisabled: targetState,
            };

      const updatedStore = await apiSaveWeek(targetWeek, token);
      if (onRefreshData) {
        onRefreshData(updatedStore);
      }
      if (isGoogleSheetsConnected()) {
        syncStoreToGoogleSheetsImmediately(updatedStore, 'week-toggle-selfstudy').catch(() => {});
      }
      showToast(
        'success',
        targetState
          ? `Đã tắt tính điểm thi đua tự học Tuần ${selectedWeek}. Tuần này không tính thi đua và ẩn khỏi bảng thống kê.`
          : `Đã bật lại tính điểm thi đua tự học Tuần ${selectedWeek}.`
      );
    } catch (err: any) {
      showToast('error', err?.message || 'Không thể cập nhật trạng thái tuần');
    } finally {
      setIsTogglingSelfStudyDisabled(false);
    }
  };

  // Phân quyền xem kết quả thi đua tự học (activeTab === 'weekly'):
  // 1. Khi tuần đã tắt thi đua tự học hoặc đã khóa điểm: Khách và tất cả mọi người đều xem được bảng.
  // 2. Khi tuần chưa khóa: Chỉ Admin hoặc tài khoản có quyền "3. Chấm điểm tự học" (nhap_tuhoc) mới xem được để đối chiếu và chấm điểm.
  const canViewSelfStudyWeekly = useMemo(() => {
    if (isSelfStudyDisabled) return true;
    if (isSelfStudyLocked) return true;
    if (!user) return false;
    if (user.role === 'admin' || user.permissions?.includes('admin')) return true;
    if (user.permissions?.includes('nhap_tuhoc')) return true;
    return false;
  }, [isSelfStudyDisabled, isSelfStudyLocked, user]);

  // Helper to compute a teacher's total score (Criteria 1-5, sum max 100; Criteria 6 is comment only)
  const computeTeacherTotal = (evalRec?: TeacherGradingEvaluation | null): number => {
    if (!evalRec) return 100;
    const c = Number(evalRec.criteriaChuyenCan ?? 20);
    const h = Number(evalRec.criteriaHinhThuc ?? 20);
    const n = Number(evalRec.criteriaNoiDung ?? 20);
    const ne = Number(evalRec.criteriaNeNep ?? 20);
    const kq = Number(evalRec.criteriaKetQua ?? 20);
    return Math.round((c + h + n + ne + kq) * 100) / 100;
  };

  // Helper to compute session dual scores (scoreGV1, scoreGV2) and average (sessionAvg = (GV1 + GV2)/2)
  const getSessionScores = (s?: SelfStudySessionScore): { scoreGV1: number; scoreGV2: number; sessionAvg: number } => {
    if (!s) return { scoreGV1: 100, scoreGV2: 100, sessionAvg: 100 };

    let scoreGV1 = 100;
    let scoreGV2 = 100;

    if (s.teacher1Score) {
      scoreGV1 = computeTeacherTotal(s.teacher1Score);
    } else if (s.scoreTeacher1 !== undefined) {
      scoreGV1 = Number(s.scoreTeacher1);
    } else if (s.criteriaChuyenCan !== undefined) {
      const c = Number(s.criteriaChuyenCan ?? 20);
      const h = Number(s.criteriaHinhThuc ?? 20);
      const n = Number(s.criteriaNoiDung ?? 20);
      const ne = Number(s.criteriaNeNep ?? 20);
      const kq = Number(s.criteriaKetQua ?? 20);
      scoreGV1 = Math.round((c + h + n + ne + kq) * 100) / 100;
    }

    if (s.teacher2Score) {
      scoreGV2 = computeTeacherTotal(s.teacher2Score);
    } else if (s.scoreTeacher2 !== undefined) {
      scoreGV2 = Number(s.scoreTeacher2);
    } else if (s.criteriaChuyenCan !== undefined) {
      const c = Number(s.criteriaChuyenCan ?? 20);
      const h = Number(s.criteriaHinhThuc ?? 20);
      const n = Number(s.criteriaNoiDung ?? 20);
      const ne = Number(s.criteriaNeNep ?? 20);
      const kq = Number(s.criteriaKetQua ?? 20);
      scoreGV2 = Math.round((c + h + n + ne + kq) * 100) / 100;
    }

    const sessionAvg = Math.round(((scoreGV1 + scoreGV2) / 2) * 100) / 100;
    return { scoreGV1, scoreGV2, sessionAvg };
  };

  // Helper to compute overall weekly average of sessions (excluding exempt/unorganized sessions)
  const computeItemAverage = (sessions?: SelfStudySessionScore[]): number => {
    if (!sessions || sessions.length === 0) return 100;
    const activeSessions = sessions.filter((s) => !s.isExempt);
    if (activeSessions.length === 0) return 100;
    const sum = activeSessions.reduce((acc, curr) => acc + getSessionScores(curr).sessionAvg, 0);
    return Math.round((sum / activeSessions.length) * 100) / 100;
  };

  // Default sessions generator with 2 teachers per session configuration
  const createDefaultSessions = (grade: number, className: string): SelfStudySessionScore[] => {
    const group = selfStudyConfig?.groups?.find(
      (g) => (g.grades && g.grades.includes(grade)) || g.grade === grade
    );
    const sessionsCount = group?.sessionsPerWeek || 3;
    const days = group?.daysOfWeek || ['Thứ 3', 'Thứ 5', 'Thứ 7'];

    return Array.from({ length: sessionsCount }).map((_, idx) => {
      const sessionNum = idx + 1;
      const day = days[idx] || `Buổi ${sessionNum}`;
      const pair = group?.sessionTeachers?.[sessionNum] || { teacher1: '', teacher2: '' };
      const sup =
        group?.supervisors?.[idx] ||
        (pair.teacher1 && pair.teacher2
          ? `${pair.teacher1} & ${pair.teacher2}`
          : `GV phụ trách Khối ${grade} (Buổi ${sessionNum})`);

      const t1Eval: TeacherGradingEvaluation = {
        teacherUsername: pair.teacher1,
        teacherName: pair.teacher1,
        criteriaChuyenCan: 20,
        criteriaHinhThuc: 20,
        criteriaNoiDung: 20,
        criteriaNeNep: 20,
        criteriaKetQua: 20,
        teacherComment: '',
        totalScore: 100,
        isGraded: false,
      };

      const t2Eval: TeacherGradingEvaluation = {
        teacherUsername: pair.teacher2,
        teacherName: pair.teacher2,
        criteriaChuyenCan: 20,
        criteriaHinhThuc: 20,
        criteriaNoiDung: 20,
        criteriaNeNep: 20,
        criteriaKetQua: 20,
        teacherComment: '',
        totalScore: 100,
        isGraded: false,
      };

      return {
        sessionNumber: sessionNum,
        sessionName: `Buổi ${sessionNum} (${day})`,
        dayOfWeek: day,
        teacher1: pair.teacher1,
        teacher2: pair.teacher2,
        teacher1Name: pair.teacher1,
        teacher2Name: pair.teacher2,
        teacherInCharge: sup,
        supervisor: sup,
        teacher1Score: t1Eval,
        teacher2Score: t2Eval,
        scoreTeacher1: 100,
        scoreTeacher2: 100,
        criteriaChuyenCan: 20,
        criteriaHinhThuc: 20,
        criteriaNoiDung: 20,
        criteriaNeNep: 20,
        criteriaKetQua: 20,
        teacherComment: '',
        totalScore: 100,
        attendanceRate: 100,
        note: '',
      };
    });
  };

  // Current week self study scores mapped for all classes with ranking strictly per Khối
  const currentWeekScores = useMemo(() => {
    const list: (SelfStudyScore & {
      session1Total: number;
      session2Total: number;
      session3Total: number;
      isS1Exempt: boolean;
      isS2Exempt: boolean;
      isS3Exempt: boolean;
      isClassExempt: boolean;
      session1GV1: number;
      session1GV2: number;
      session2GV1: number;
      session2GV2: number;
      session3GV1: number;
      session3GV2: number;
      avgScore: number;
      gradeRank: number;
    })[] = [];

    classes.forEach((cls) => {
      const existing = selfStudyScores.find((s) => s.week === selectedWeek && s.classId === cls.id);
      let sessions: SelfStudySessionScore[];

      if (existing && Array.isArray(existing.sessions) && existing.sessions.length > 0) {
        sessions = existing.sessions;
      } else {
        sessions = createDefaultSessions(cls.grade, cls.name);
      }

      const group = selfStudyConfig?.groups?.find(
        (g) => (g.grades && g.grades.includes(cls.grade)) || g.grade === cls.grade
      );
      const sessionsCount = group?.sessionsPerWeek ?? 3;

      const s1Info = getSessionScores(sessions[0]);
      const s2Info = getSessionScores(sessions[1]);
      const s3Info = getSessionScores(sessions[2]);

      // Buổi hiển thị "Miễn" nếu:
      // 1. Tuần học đã tắt thi đua tự học (isSelfStudyDisabled)
      // 2. Buổi đó được miễn chấm / không tổ chức (isExempt)
      // 3. Buổi không tổ chức theo cấu hình (index >= sessionsCount)
      const isS1Exempt = isSelfStudyDisabled || Boolean(sessions[0]?.isExempt) || sessionsCount < 1;
      const isS2Exempt = isSelfStudyDisabled || Boolean(sessions[1]?.isExempt) || sessionsCount < 2;
      const isS3Exempt = isSelfStudyDisabled || Boolean(sessions[2]?.isExempt) || sessionsCount < 3;

      const validSessions = sessions.slice(0, sessionsCount);
      const activeSessions = isSelfStudyDisabled ? [] : validSessions.filter((s) => !s.isExempt);
      const isClassExempt = isSelfStudyDisabled || activeSessions.length === 0;

      const avg = isClassExempt
        ? 0
        : Math.round(
            (activeSessions.reduce((acc, curr) => acc + getSessionScores(curr).sessionAvg, 0) /
              activeSessions.length) *
              100
          ) / 100;

      list.push({
        id: existing?.id || `selfstudy-${selectedWeek}-${cls.id}`,
        week: selectedWeek,
        classId: cls.id,
        className: cls.name,
        grade: cls.grade,
        group: cls.group,
        sessions,
        score: avg,
        session1Total: s1Info.sessionAvg,
        session2Total: s2Info.sessionAvg,
        session3Total: s3Info.sessionAvg,
        isS1Exempt,
        isS2Exempt,
        isS3Exempt,
        isClassExempt,
        session1GV1: s1Info.scoreGV1,
        session1GV2: s1Info.scoreGV2,
        session2GV1: s2Info.scoreGV1,
        session2GV2: s2Info.scoreGV2,
        session3GV1: s3Info.scoreGV1,
        session3GV2: s3Info.scoreGV2,
        avgScore: avg,
        attendanceRate: existing?.attendanceRate ?? 100,
        hasFlag: Boolean(existing?.hasFlag),
        note: existing?.note || '',
        supervisor: existing?.supervisor || '',
        rank: 0,
        gradeRank: 0,
      });
    });

    // Assign gradeRank strictly per Khối (10, 11, 12)
    [10, 11, 12].forEach((g) => {
      const gradeItems = list.filter((item) => item.grade === g);
      if (isSelfStudyDisabled) {
        gradeItems.forEach((item) => {
          item.gradeRank = 0;
          item.rank = 0;
        });
        return;
      }

      const rankableItems = gradeItems.filter((item) => !item.isClassExempt);
      const exemptItems = gradeItems.filter((item) => item.isClassExempt);

      rankableItems.sort((a, b) => b.avgScore - a.avgScore);
      let rank = 1;
      rankableItems.forEach((item, index) => {
        if (index > 0) {
          const prev = rankableItems[index - 1];
          if (prev.avgScore === item.avgScore) {
            item.gradeRank = prev.gradeRank;
            item.rank = prev.gradeRank;
          } else {
            item.gradeRank = rank;
            item.rank = rank;
          }
        } else {
          item.gradeRank = 1;
          item.rank = 1;
        }
        rank++;
      });

      exemptItems.forEach((item) => {
        item.gradeRank = 0;
        item.rank = 0;
      });
    });

    // Sort list by grade (10 -> 11 -> 12), then by gradeRank ascending (exempt at bottom)
    list.sort((a, b) => {
      if (a.grade !== b.grade) return a.grade - b.grade;
      if (a.gradeRank === 0 && b.gradeRank === 0) {
        return a.className.localeCompare(b.className);
      }
      if (a.gradeRank === 0) return 1;
      if (b.gradeRank === 0) return -1;
      return a.gradeRank - b.gradeRank;
    });

    return list;
  }, [classes, selfStudyScores, selectedWeek, selfStudyConfig, isSelfStudyDisabled]);

  // Filtered weekly list
  const filteredWeeklyScores = useMemo(() => {
    return currentWeekScores.filter((item) => {
      if (selectedGroup !== 'all' && item.group !== selectedGroup) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchName = item.className?.toLowerCase().includes(q);
        const matchNote = item.note?.toLowerCase().includes(q);
        if (!matchName && !matchNote) return false;
      }
      return true;
    });
  }, [currentWeekScores, selectedGroup, searchQuery]);

  // Helper to extract session comments for both GV1 and GV2
  const getSessionCommentInfo = (sess?: SelfStudySessionScore) => {
    if (!sess) {
      return {
        t1Name: 'GV 1',
        t1Comment: '',
        t2Name: 'GV 2',
        t2Comment: '',
        note: '',
        hasAnyComment: false,
      };
    }
    const t1 = sess.teacher1Score;
    const t2 = sess.teacher2Score;
    const t1Name = sess.teacher1Name || sess.teacher1 || t1?.teacherName || t1?.teacherUsername || 'GV 1';
    const t2Name = sess.teacher2Name || sess.teacher2 || t2?.teacherName || t2?.teacherUsername || 'GV 2';
    const t1Comment = (t1?.teacherComment || (sess.teacherComment && !t2?.teacherComment ? sess.teacherComment : '') || '').trim();
    const t2Comment = (t2?.teacherComment || '').trim();
    const note = (sess.note || '').trim();

    return {
      t1Name,
      t1Comment,
      t2Name,
      t2Comment,
      note,
      hasAnyComment: Boolean(t1Comment || t2Comment || note),
    };
  };

  // Filtered list of scores for Comments Table
  const filteredCommentScores = useMemo(() => {
    return currentWeekScores.filter((item) => {
      if (commentGradeFilter !== 'all' && item.grade !== Number(commentGradeFilter)) {
        return false;
      }
      if (commentsOnlyFilter) {
        const hasAny = item.sessions.some((s) => getSessionCommentInfo(s).hasAnyComment);
        if (!hasAny) return false;
      }
      if (commentSearchQuery.trim()) {
        const q = commentSearchQuery.toLowerCase().trim();
        const matchName = item.className?.toLowerCase().includes(q);
        const matchComment = item.sessions.some((s) => {
          const info = getSessionCommentInfo(s);
          return (
            info.t1Comment.toLowerCase().includes(q) ||
            info.t2Comment.toLowerCase().includes(q) ||
            info.t1Name.toLowerCase().includes(q) ||
            info.t2Name.toLowerCase().includes(q) ||
            info.note.toLowerCase().includes(q)
          );
        });
        if (!matchName && !matchComment) return false;
      }
      return true;
    });
  }, [currentWeekScores, commentGradeFilter, commentsOnlyFilter, commentSearchQuery]);

  // Statistics Calculations (HKI: Weeks 1..18, HKII: Weeks 19..35, Year: Weeks 1..35)
  const weeksRange = useMemo(() => {
    if (activeTab === 'hk1') {
      return Array.from({ length: 18 }, (_, i) => i + 1); // 1..18
    } else if (activeTab === 'hk2') {
      return Array.from({ length: 17 }, (_, i) => i + 19); // 19..35
    } else if (activeTab === 'year') {
      return Array.from({ length: 35 }, (_, i) => i + 1); // 1..35
    }
    return [];
  }, [activeTab]);

  // Active weeks that actually have recorded data or configured weeks (excluding weeks where self-study is turned off)
  const activeWeeks = useMemo(() => {
    if (activeTab === 'weekly') return [];
    const enabledWeeks = weeks.filter((wk) => !isWeekSelfStudyDisabled(wk));
    const validWeekNumbers = new Set(enabledWeeks.map((wk) => wk.weekNumber));
    const weeksWithData = weeksRange.filter(
      (w) => validWeekNumbers.has(w) && hasScoresInWeek(w, selfStudyScores, weeks)
    );
    if (weeksWithData.length > 0) {
      return weeksWithData;
    }
    return [];
  }, [weeksRange, selfStudyScores, activeTab, weeks]);

  const periodEndDate = useMemo(() => {
    if (activeTab === 'hk1') return schoolInfo?.endDateHK1 || '17/01/2026';
    if (activeTab === 'hk2') return schoolInfo?.endDateHK2 || '23/05/2026';
    return schoolInfo?.summaryDate || '30/05/2026';
  }, [activeTab, schoolInfo]);

  const formatStatsDate = (str?: string) => {
    if (!str) {
      const now = new Date();
      return `ngày ${now.getDate().toString().padStart(2, '0')} tháng ${(now.getMonth() + 1).toString().padStart(2, '0')} năm ${now.getFullYear()}`;
    }
    if (str.includes('/')) {
      const parts = str.split('/');
      if (parts.length === 3) {
        return `ngày ${parts[0].padStart(2, '0')} tháng ${parts[1].padStart(2, '0')} năm ${parts[2]}`;
      }
    }
    if (str.includes('-')) {
      const parts = str.split('-');
      if (parts.length === 3) {
        if (parts[0].length === 4) {
          return `ngày ${parts[2].padStart(2, '0')} tháng ${parts[1].padStart(2, '0')} năm ${parts[0]}`;
        } else {
          return `ngày ${parts[0].padStart(2, '0')} tháng ${parts[1].padStart(2, '0')} năm ${parts[2]}`;
        }
      }
    }
    return str.startsWith('ngày') ? str : `ngày ${str}`;
  };

  interface StatClassRow {
    classId: string;
    className: string;
    grade: number;
    group: string;
    weeklyAvgScores: Record<number, number>; // week -> avgScore (thang 100)
    weeklyExemptMap: Record<number, boolean>; // week -> isExempt
    periodAverage: number;
    rank: number;
  }

  const periodStatsData = useMemo(() => {
    if (activeTab === 'weekly' || activeWeeks.length === 0) return [];

    const rows: StatClassRow[] = classes.map((cls) => {
      const weeklyScoresMap: Record<number, number> = {};
      const weeklyExemptMap: Record<number, boolean> = {};
      let totalSum = 0;
      let validWeeksCount = 0;

      activeWeeks.forEach((wNum) => {
        const res = computeClassWeeklySelfStudyResult(cls, wNum, selfStudyScores, weeks, selfStudyConfig);
        if (res.hasScore) {
          if (res.isExempt) {
            weeklyExemptMap[wNum] = true;
          } else if (res.avgScore > 0) {
            weeklyScoresMap[wNum] = res.avgScore;
            totalSum += res.avgScore;
            validWeeksCount++;
          }
        }
      });

      const periodAverage = validWeeksCount > 0 ? Math.round((totalSum / validWeeksCount) * 100) / 100 : 0;

      return {
        classId: cls.id,
        className: cls.name,
        grade: cls.grade,
        group: cls.group,
        weeklyAvgScores: weeklyScoresMap,
        weeklyExemptMap,
        periodAverage,
        rank: 0,
      };
    });

    return rows;
  }, [classes, selfStudyScores, activeTab, activeWeeks, weeks, selfStudyConfig]);

  // Split and rank per grade for official statistics layout
  const grade10Stats = useMemo(() => {
    if (periodStatsData.length === 0) return [];
    const items = periodStatsData.filter((s) => s.grade === 10);
    items.sort((a, b) => b.periodAverage - a.periodAverage);
    let r = 1;
    items.forEach((it, idx) => {
      if (it.periodAverage === 0) {
        it.rank = 0;
        return;
      }
      if (idx > 0 && items[idx - 1].periodAverage === it.periodAverage) {
        it.rank = items[idx - 1].rank;
      } else {
        it.rank = r;
      }
      r++;
    });
    return items;
  }, [periodStatsData]);

  const grade11Stats = useMemo(() => {
    if (periodStatsData.length === 0) return [];
    const items = periodStatsData.filter((s) => s.grade === 11);
    items.sort((a, b) => b.periodAverage - a.periodAverage);
    let r = 1;
    items.forEach((it, idx) => {
      if (it.periodAverage === 0) {
        it.rank = 0;
        return;
      }
      if (idx > 0 && items[idx - 1].periodAverage === it.periodAverage) {
        it.rank = items[idx - 1].rank;
      } else {
        it.rank = r;
      }
      r++;
    });
    return items;
  }, [periodStatsData]);

  const grade12Stats = useMemo(() => {
    if (periodStatsData.length === 0) return [];
    const items = periodStatsData.filter((s) => s.grade === 12);
    items.sort((a, b) => b.periodAverage - a.periodAverage);
    let r = 1;
    items.forEach((it, idx) => {
      if (it.periodAverage === 0) {
        it.rank = 0;
        return;
      }
      if (idx > 0 && items[idx - 1].periodAverage === it.periodAverage) {
        it.rank = items[idx - 1].rank;
      } else {
        it.rank = r;
      }
      r++;
    });
    return items;
  }, [periodStatsData]);

  // Leading class per week for each grade
  const topGradePerWeek = useMemo(() => {
    const result: Record<number, { k10: string[]; k11: string[]; k12: string[] }> = {};
    if (activeWeeks.length === 0) return result;
    activeWeeks.forEach((w) => {
      // K10
      let max10 = -1;
      grade10Stats.forEach((s) => {
        const sc = s.weeklyAvgScores[w] ?? 0;
        if (sc > max10) max10 = sc;
      });
      const k10Tops = grade10Stats.filter((s) => (s.weeklyAvgScores[w] ?? 0) === max10 && max10 > 0).map((s) => s.className);

      // K11
      let max11 = -1;
      grade11Stats.forEach((s) => {
        const sc = s.weeklyAvgScores[w] ?? 0;
        if (sc > max11) max11 = sc;
      });
      const k11Tops = grade11Stats.filter((s) => (s.weeklyAvgScores[w] ?? 0) === max11 && max11 > 0).map((s) => s.className);

      // K12
      let max12 = -1;
      grade12Stats.forEach((s) => {
        const sc = s.weeklyAvgScores[w] ?? 0;
        if (sc > max12) max12 = sc;
      });
      const k12Tops = grade12Stats.filter((s) => (s.weeklyAvgScores[w] ?? 0) === max12 && max12 > 0).map((s) => s.className);

      result[w] = {
        k10: k10Tops,
        k11: k11Tops,
        k12: k12Tops,
      };
    });
    return result;
  }, [activeWeeks, grade10Stats, grade11Stats, grade12Stats]);

  const topClassK10 = useMemo(() => {
    const top = grade10Stats.find((s) => s.rank === 1 && s.periodAverage > 0);
    return top ? top.className : '—';
  }, [grade10Stats]);

  const topClassK11 = useMemo(() => {
    const top = grade11Stats.find((s) => s.rank === 1 && s.periodAverage > 0);
    return top ? top.className : '—';
  }, [grade11Stats]);

  const topClassK12 = useMemo(() => {
    const top = grade12Stats.find((s) => s.rank === 1 && s.periodAverage > 0);
    return top ? top.className : '—';
  }, [grade12Stats]);

  // Helper to determine flag recipients in a grade for currentWeekScores
  // Rule: Nếu chỉ có 1 lớp hạng 1 duy nhất trong khối -> Tự động nhận cờ. Nếu có nhiều lớp đồng hạng 1 -> Chỉ lớp admin chọn (hasFlag === true) mới nhận cờ.
  const getWeeklyFlagged = (grade: number) => {
    if (isSelfStudyDisabled) return [];
    const gradeItems = currentWeekScores.filter((s) => s.grade === grade && !s.isClassExempt);
    const rank1Items = gradeItems.filter((s) => s.gradeRank === 1);
    if (rank1Items.length === 1) {
      return rank1Items;
    }
    return rank1Items.filter((s) => s.hasFlag);
  };

  // WEEKLY TOP CARDS (For Part 1: Selected Week)
  const weeklyTopK10 = useMemo(() => {
    if (isSelfStudyDisabled) {
      return { className: '—', score: 0, hasFlag: false, isExempt: true };
    }
    const k10s = currentWeekScores.filter((s) => s.grade === 10 && !s.isClassExempt && s.avgScore > 0);
    if (k10s.length === 0) return { className: '—', score: 0, hasFlag: false, isExempt: true };
    const rank1List = k10s.filter((s) => s.gradeRank === 1);
    if (rank1List.length === 1) {
      return { className: rank1List[0].className, score: rank1List[0].avgScore, hasFlag: true, isExempt: false };
    }
    const flagged = rank1List.filter((s) => s.hasFlag);
    if (flagged.length > 0) {
      return {
        className: flagged.map((s) => s.className).join(', '),
        score: flagged[0].avgScore,
        hasFlag: true,
        isExempt: false,
      };
    }
    return {
      className: rank1List.map((s) => s.className).join(', '),
      score: rank1List[0]?.avgScore ?? 0,
      hasFlag: false,
      isExempt: false,
    };
  }, [currentWeekScores, isSelfStudyDisabled]);

  const weeklyTopK11 = useMemo(() => {
    if (isSelfStudyDisabled) {
      return { className: '—', score: 0, hasFlag: false, isExempt: true };
    }
    const k11s = currentWeekScores.filter((s) => s.grade === 11 && !s.isClassExempt && s.avgScore > 0);
    if (k11s.length === 0) return { className: '—', score: 0, hasFlag: false, isExempt: true };
    const rank1List = k11s.filter((s) => s.gradeRank === 1);
    if (rank1List.length === 1) {
      return { className: rank1List[0].className, score: rank1List[0].avgScore, hasFlag: true, isExempt: false };
    }
    const flagged = rank1List.filter((s) => s.hasFlag);
    if (flagged.length > 0) {
      return {
        className: flagged.map((s) => s.className).join(', '),
        score: flagged[0].avgScore,
        hasFlag: true,
        isExempt: false,
      };
    }
    return {
      className: rank1List.map((s) => s.className).join(', '),
      score: rank1List[0]?.avgScore ?? 0,
      hasFlag: false,
      isExempt: false,
    };
  }, [currentWeekScores, isSelfStudyDisabled]);

  const weeklyTopK12 = useMemo(() => {
    if (isSelfStudyDisabled) {
      return { className: '—', score: 0, hasFlag: false, isExempt: true };
    }
    const k12s = currentWeekScores.filter((s) => s.grade === 12 && !s.isClassExempt && s.avgScore > 0);
    if (k12s.length === 0) return { className: '—', score: 0, hasFlag: false, isExempt: true };
    const rank1List = k12s.filter((s) => s.gradeRank === 1);
    if (rank1List.length === 1) {
      return { className: rank1List[0].className, score: rank1List[0].avgScore, hasFlag: true, isExempt: false };
    }
    const flagged = rank1List.filter((s) => s.hasFlag);
    if (flagged.length > 0) {
      return {
        className: flagged.map((s) => s.className).join(', '),
        score: flagged[0].avgScore,
        hasFlag: true,
        isExempt: false,
      };
    }
    return {
      className: rank1List.map((s) => s.className).join(', '),
      score: rank1List[0]?.avgScore ?? 0,
      hasFlag: false,
      isExempt: false,
    };
  }, [currentWeekScores, isSelfStudyDisabled]);

  // Classes that received flag in current selected week
  const weeklyFlaggedK10 = useMemo(() => getWeeklyFlagged(10), [currentWeekScores, isSelfStudyDisabled]);
  const weeklyFlaggedK11 = useMemo(() => getWeeklyFlagged(11), [currentWeekScores, isSelfStudyDisabled]);
  const weeklyFlaggedK12 = useMemo(() => getWeeklyFlagged(12), [currentWeekScores, isSelfStudyDisabled]);

  // FLAG RECIPIENTS PER WEEK (For Part 2: Official table and notes)
  // Rule: Nếu tuần w chỉ có 1 lớp hạng 1 duy nhất trong khối -> Tự động nhận cờ.
  // Nếu có nhiều lớp đồng hạng 1 -> Chỉ lớp có hasFlag = true mới nhận cờ; nếu không chọn lớp nào -> tuần đó không trao cờ.
  const weeklyFlagSchedule = useMemo(() => {
    if (activeWeeks.length === 0) return [];
    return activeWeeks.map((w) => {
      const getGradeFlagged = (grade: number) => {
        const gradeClasses = classes.filter((c) => c.grade === grade);
        const classResults = gradeClasses
          .map((cls) => {
            const res = computeClassWeeklySelfStudyResult(cls, w, selfStudyScores, weeks, selfStudyConfig);
            return {
              className: cls.name,
              avgScore: res.avgScore,
              isExempt: res.isExempt,
              hasScore: res.hasScore,
              hasFlag: res.hasFlag,
            };
          })
          .filter((s) => s.hasScore && !s.isExempt && s.avgScore > 0);

        if (classResults.length === 0) return [];
        const maxScore = Math.max(...classResults.map((s) => s.avgScore));
        const rank1List = classResults.filter((s) => s.avgScore === maxScore);
        if (rank1List.length === 1) {
          return [rank1List[0].className];
        }
        const flagged = rank1List.filter((s) => s.hasFlag);
        if (flagged.length > 0) {
          return flagged.map((s) => s.className);
        }
        return [];
      };

      return {
        week: w,
        k10: getGradeFlagged(10),
        k11: getGradeFlagged(11),
        k12: getGradeFlagged(12),
      };
    });
  }, [selfStudyScores, activeWeeks, classes, weeks, selfStudyConfig]);

  // FLAG TALLIES FOR PART 2 (Total number of flags received per class in active period)
  const flagTalliesByGrade = useMemo(() => {
    if (activeWeeks.length === 0) {
      return { k10: [], k11: [], k12: [] };
    }

    const computeForGrade = (grade: number) => {
      const gradeClasses = classes.filter((c) => c.grade === grade);
      const list = gradeClasses.map((cls) => {
        const flaggedWeeks: number[] = [];
        activeWeeks.forEach((w) => {
          const scheduleEntry = weeklyFlagSchedule.find((item) => item.week === w);
          const flaggedList =
            grade === 10 ? scheduleEntry?.k10 : grade === 11 ? scheduleEntry?.k11 : scheduleEntry?.k12;
          if (flaggedList && flaggedList.includes(cls.name)) {
            flaggedWeeks.push(w);
          }
        });
        return {
          classId: cls.id,
          className: cls.name,
          grade: cls.grade,
          flagCount: flaggedWeeks.length,
          flaggedWeeks,
        };
      });
      list.sort((a, b) => b.flagCount - a.flagCount || a.className.localeCompare(b.className));
      return list;
    };

    return {
      k10: computeForGrade(10),
      k11: computeForGrade(11),
      k12: computeForGrade(12),
    };
  }, [classes, activeWeeks, weeklyFlagSchedule]);

  // Lead tally count
  const leadTally = useMemo(() => {
    const counts: Record<string, number> = {};
    classes.forEach((c) => { counts[c.name] = 0; });
    activeWeeks.forEach((w) => {
      const entry = topGradePerWeek[w];
      if (entry) {
        entry.k10.forEach((name) => { counts[name] = (counts[name] || 0) + 1; });
        entry.k11.forEach((name) => { counts[name] = (counts[name] || 0) + 1; });
        entry.k12.forEach((name) => { counts[name] = (counts[name] || 0) + 1; });
      }
    });
    return Object.entries(counts)
      .map(([className, count]) => ({ className, count }))
      .filter((item) => item.count > 0)
      .sort((a, b) => b.count - a.count);
  }, [classes, activeWeeks, topGradePerWeek]);

  const filteredPeriodStats = useMemo(() => {
    return periodStatsData.filter((item) => {
      if (selectedGroup !== 'all' && item.group !== selectedGroup) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        return item.className.toLowerCase().includes(q);
      }
      return true;
    });
  }, [periodStatsData, selectedGroup, searchQuery]);

  // Handle Admin toggling flag award for a class in selected week
  const handleToggleFlag = async (item: any) => {
    if (!isAdmin && user?.role !== 'admin' && !user?.permissions?.includes('admin')) {
      showToast('error', 'Chỉ tài khoản Quản trị viên (Admin) mới có quyền chọn lớp nhận cờ');
      return;
    }

    if (isWeekLocked) {
      showToast('error', `Tuần ${selectedWeek} đã bị khóa trong Quản lý tuần học. Không thể thay đổi cờ thi đua.`);
      return;
    }

    if (!token) {
      onOpenLoginModal();
      return;
    }

    const nextFlag = !item.hasFlag;
    const existing = selfStudyScores.find((s) => s.week === selectedWeek && s.classId === item.classId);

    const payload: Partial<SelfStudyScore> = {
      id: existing?.id || `selfstudy-${selectedWeek}-${item.classId}`,
      week: selectedWeek,
      classId: item.classId,
      className: item.className,
      grade: item.grade,
      group: item.group,
      sessions: item.sessions,
      score: item.avgScore,
      sessionsCount: item.sessions ? item.sessions.length : 3,
      attendanceRate: item.attendanceRate ?? 100,
      hasFlag: nextFlag,
      note: item.note || '',
      supervisor: existing?.supervisor || user?.fullName || user?.username || 'BQL Tự học',
    };

    try {
      const res = await apiSaveSelfStudyScore(payload, token);
      showToast(
        'success',
        nextFlag
          ? `🚩 Đã chọn lớp ${item.className} nhận cờ Tuần ${selectedWeek}!`
          : `Đã bỏ chọn nhận cờ cho lớp ${item.className} Tuần ${selectedWeek}`
      );
      if (onRefreshData) onRefreshData(res.store);
    } catch (err: any) {
      showToast('error', err.message || 'Không thể cập nhật cờ thi đua');
    }
  };

  // Open Details Modal
  const handleOpenDetail = (item: SelfStudyScore) => {
    setDetailItem(item);
    setIsDetailModalOpen(true);
  };

  // Open Edit Modal for a class
  const handleOpenEdit = (item: any) => {
    if (isWeekLocked) {
      showToast('error', `Tuần ${selectedWeek} đã bị khóa trong Quản lý tuần học. Không thể chỉnh sửa điểm tự học.`);
      return;
    }

    if (!token) {
      onOpenLoginModal();
      return;
    }

    if (!canUserGradeThisClass(item)) {
      showToast('error', `Tài khoản của bạn chỉ được phân công chấm điểm cho: ${userAssignedGradesText}. Không được phép chấm Khối ${item.grade}.`);
      return;
    }

    const group = selfStudyConfig?.groups?.find(
      (g) => (g.grades && g.grades.includes(item.grade || 0)) || g.grade === item.grade || g.name === item.group
    );

    let rawSessions: SelfStudySessionScore[] = [];
    if (Array.isArray(item.sessions) && item.sessions.length > 0) {
      rawSessions = JSON.parse(JSON.stringify(item.sessions));
    } else {
      rawSessions = createDefaultSessions(item.grade, item.className);
    }

    // Ensure every session has initialized teacher1Score and teacher2Score structures
    const sessions: SelfStudySessionScore[] = rawSessions.map((s, idx) => {
      const sessionNum = s.sessionNumber || idx + 1;
      const pair = group?.sessionTeachers?.[sessionNum] || { teacher1: s.teacher1 || '', teacher2: s.teacher2 || '' };
      const t1 = s.teacher1 || pair.teacher1 || '';
      const t2 = s.teacher2 || pair.teacher2 || '';

      const t1Eval: TeacherGradingEvaluation = s.teacher1Score || {
        teacherUsername: t1,
        teacherName: s.teacher1Name || t1 || 'Giáo viên 1',
        criteriaChuyenCan: s.criteriaChuyenCan ?? s.chuyenCan ?? 20,
        criteriaHinhThuc: s.criteriaHinhThuc ?? s.hinhThuc ?? 20,
        criteriaNoiDung: s.criteriaNoiDung ?? s.noiDung ?? 20,
        criteriaNeNep: s.criteriaNeNep ?? s.neNep ?? 20,
        criteriaKetQua: s.criteriaKetQua ?? s.ketQuaTuHoc ?? 20,
        teacherComment: '',
        totalScore: s.scoreTeacher1 ?? 100,
        isGraded: true,
      };

      const t2Eval: TeacherGradingEvaluation = s.teacher2Score || {
        teacherUsername: t2,
        teacherName: s.teacher2Name || t2 || 'Giáo viên 2',
        criteriaChuyenCan: s.criteriaChuyenCan ?? s.chuyenCan ?? 20,
        criteriaHinhThuc: s.criteriaHinhThuc ?? s.hinhThuc ?? 20,
        criteriaNoiDung: s.criteriaNoiDung ?? s.noiDung ?? 20,
        criteriaNeNep: s.criteriaNeNep ?? s.neNep ?? 20,
        criteriaKetQua: s.criteriaKetQua ?? s.ketQuaTuHoc ?? 20,
        teacherComment: '',
        totalScore: s.scoreTeacher2 ?? 100,
        isGraded: true,
      };

      return {
        ...s,
        sessionNumber: sessionNum,
        isExempt: Boolean(s.isExempt),
        exemptReason: s.exemptReason || s.teacher2Score?.teacherComment || '',
        teacher1: t1,
        teacher2: t2,
        teacher1Name: s.teacher1Name || pair.teacher1 || t1,
        teacher2Name: s.teacher2Name || pair.teacher2 || t2,
        teacher1Score: t1Eval,
        teacher2Score: t2Eval,
      };
    });

    setEditActiveSessionTab(0);
    setEditTeacherTab('both');
    setEditingItem({
      id: item.id,
      classId: item.classId,
      className: item.className,
      grade: item.grade,
      group: item.group,
      week: selectedWeek,
      sessions,
      note: item.note || '',
    });
    setIsEditModalOpen(true);
  };

  // Quick action: Copy GV1 scores to GV2 for a session
  const handleCopyGV1ToGV2 = (sessionIdx: number) => {
    if (!editingItem) return;
    const updated = [...editingItem.sessions];
    const sess = updated[sessionIdx];
    if (sess && sess.teacher1Score) {
      sess.teacher2Score = {
        ...sess.teacher2Score,
        teacherUsername: sess.teacher2 || sess.teacher2Score?.teacherUsername,
        teacherName: sess.teacher2Name || sess.teacher2Score?.teacherName,
        criteriaChuyenCan: sess.teacher1Score.criteriaChuyenCan,
        criteriaHinhThuc: sess.teacher1Score.criteriaHinhThuc,
        criteriaNoiDung: sess.teacher1Score.criteriaNoiDung,
        criteriaNeNep: sess.teacher1Score.criteriaNeNep,
        criteriaKetQua: sess.teacher1Score.criteriaKetQua,
        teacherComment: sess.teacher2Score?.teacherComment || sess.teacher1Score.teacherComment,
        totalScore: computeTeacherTotal(sess.teacher1Score),
        isGraded: true,
      };
      setEditingItem({ ...editingItem, sessions: updated });
      showToast('success', `Đã sao chép điểm từ GV 1 sang GV 2 cho Buổi ${sessionIdx + 1}`);
    }
  };

  // Quick action: Copy GV2 scores to GV1 for a session
  const handleCopyGV2ToGV1 = (sessionIdx: number) => {
    if (!editingItem) return;
    const updated = [...editingItem.sessions];
    const sess = updated[sessionIdx];
    if (sess && sess.teacher2Score) {
      sess.teacher1Score = {
        ...sess.teacher1Score,
        teacherUsername: sess.teacher1 || sess.teacher1Score?.teacherUsername,
        teacherName: sess.teacher1Name || sess.teacher1Score?.teacherName,
        criteriaChuyenCan: sess.teacher2Score.criteriaChuyenCan,
        criteriaHinhThuc: sess.teacher2Score.criteriaHinhThuc,
        criteriaNoiDung: sess.teacher2Score.criteriaNoiDung,
        criteriaNeNep: sess.teacher2Score.criteriaNeNep,
        criteriaKetQua: sess.teacher2Score.criteriaKetQua,
        teacherComment: sess.teacher1Score?.teacherComment || sess.teacher2Score.teacherComment,
        totalScore: computeTeacherTotal(sess.teacher2Score),
        isGraded: true,
      };
      setEditingItem({ ...editingItem, sessions: updated });
      showToast('success', `Đã sao chép điểm từ GV 2 sang GV 1 cho Buổi ${sessionIdx + 1}`);
    }
  };

  // Quick action: Set max 20pts for all criteria in a session
  const handleSetMaxSession = (sessionIdx: number) => {
    if (!editingItem) return;
    const updated = [...editingItem.sessions];
    const sess = updated[sessionIdx];
    if (sess) {
      if (sess.teacher1Score) {
        sess.teacher1Score = {
          ...sess.teacher1Score,
          criteriaChuyenCan: 20,
          criteriaHinhThuc: 20,
          criteriaNoiDung: 20,
          criteriaNeNep: 20,
          criteriaKetQua: 20,
          totalScore: 100,
        };
      }
      if (sess.teacher2Score) {
        sess.teacher2Score = {
          ...sess.teacher2Score,
          criteriaChuyenCan: 20,
          criteriaHinhThuc: 20,
          criteriaNoiDung: 20,
          criteriaNeNep: 20,
          criteriaKetQua: 20,
          totalScore: 100,
        };
      }
      setEditingItem({ ...editingItem, sessions: updated });
      showToast('success', `Đã đặt điểm tối đa 100đ cho cả 2 GV ở Buổi ${sessionIdx + 1}`);
    }
  };

  // Quick action: Set all sessions to max 100pts
  const handleSetAllSessionsMax = () => {
    if (!editingItem) return;
    const updated = editingItem.sessions.map((sess) => {
      const t1 = sess.teacher1Score
        ? {
            ...sess.teacher1Score,
            criteriaChuyenCan: 20,
            criteriaHinhThuc: 20,
            criteriaNoiDung: 20,
            criteriaNeNep: 20,
            criteriaKetQua: 20,
            totalScore: 100,
            isGraded: true,
          }
        : undefined;
      const t2 = sess.teacher2Score
        ? {
            ...sess.teacher2Score,
            criteriaChuyenCan: 20,
            criteriaHinhThuc: 20,
            criteriaNoiDung: 20,
            criteriaNeNep: 20,
            criteriaKetQua: 20,
            totalScore: 100,
            isGraded: true,
          }
        : undefined;
      return {
        ...sess,
        teacher1Score: t1,
        teacher2Score: t2,
        scoreTeacher1: 100,
        scoreTeacher2: 100,
        criteriaChuyenCan: 20,
        criteriaHinhThuc: 20,
        criteriaNoiDung: 20,
        criteriaNeNep: 20,
        criteriaKetQua: 20,
        totalScore: 100,
      };
    });
    setEditingItem({ ...editingItem, sessions: updated });
    showToast('success', '⚡ Đã đặt tất cả các buổi 100đ tối đa');
  };

  // Handle saving score edit
  const handleSaveScore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isWeekLocked) {
      showToast('error', `Tuần ${selectedWeek} đã bị khóa trong Quản lý tuần học. Không thể lưu điểm.`);
      return;
    }
    if (!token) {
      onOpenLoginModal();
      return;
    }
    if (!editingItem) return;

    setIsSubmitting(true);
    try {
      // Validate: For any session marked as exempt (không tổ chức / không chấm điểm), teacher comment in GV 2 is mandatory
      for (let idx = 0; idx < editingItem.sessions.length; idx++) {
        const sess = editingItem.sessions[idx];
        if (sess.isExempt) {
          const reason = (sess.teacher2Score?.teacherComment || '').trim();
          if (!reason) {
            showToast(
              'error',
              `Vui lòng nhập lý do không chấm điểm vào mục "6. Nhận xét của GV 2 (Không tính điểm)" cho ${sess.sessionName || 'Buổi ' + (idx + 1)}.`
            );
            setIsSubmitting(false);
            return;
          }
        }
      }

      // Calculate each teacher total, average session score, and criterion averages
      const updatedSessions = editingItem.sessions.map((s) => {
        const scoreGV1 = computeTeacherTotal(s.teacher1Score);
        const scoreGV2 = computeTeacherTotal(s.teacher2Score);
        const sessionAvg = Math.round(((scoreGV1 + scoreGV2) / 2) * 100) / 100;
        const isExempt = Boolean(s.isExempt);
        const exemptReason = isExempt ? (s.teacher2Score?.teacherComment || '').trim() : undefined;

        const t1_cc = s.teacher1Score?.criteriaChuyenCan ?? 20;
        const t2_cc = s.teacher2Score?.criteriaChuyenCan ?? 20;
        const t1_ht = s.teacher1Score?.criteriaHinhThuc ?? 20;
        const t2_ht = s.teacher2Score?.criteriaHinhThuc ?? 20;
        const t1_nd = s.teacher1Score?.criteriaNoiDung ?? 20;
        const t2_nd = s.teacher2Score?.criteriaNoiDung ?? 20;
        const t1_ne = s.teacher1Score?.criteriaNeNep ?? 20;
        const t2_ne = s.teacher2Score?.criteriaNeNep ?? 20;
        const t1_kq = s.teacher1Score?.criteriaKetQua ?? 20;
        const t2_kq = s.teacher2Score?.criteriaKetQua ?? 20;

        const avg_cc = Math.round(((t1_cc + t2_cc) / 2) * 10) / 10;
        const avg_ht = Math.round(((t1_ht + t2_ht) / 2) * 10) / 10;
        const avg_nd = Math.round(((t1_nd + t2_nd) / 2) * 10) / 10;
        const avg_ne = Math.round(((t1_ne + t2_ne) / 2) * 10) / 10;
        const avg_kq = Math.round(((t1_kq + t2_kq) / 2) * 10) / 10;

        return {
          ...s,
          isExempt,
          exemptReason,
          exemptBy: isExempt ? s.exemptBy : undefined,
          exemptAuthor: isExempt ? s.exemptAuthor : undefined,
          teacher1Score: s.teacher1Score
            ? { ...s.teacher1Score, totalScore: scoreGV1, isGraded: !isExempt }
            : undefined,
          teacher2Score: s.teacher2Score
            ? { ...s.teacher2Score, totalScore: scoreGV2, isGraded: !isExempt }
            : undefined,
          scoreTeacher1: scoreGV1,
          scoreTeacher2: scoreGV2,
          chuyenCan: avg_cc,
          hinhThuc: avg_ht,
          noiDung: avg_nd,
          neNep: avg_ne,
          ketQuaTuHoc: avg_kq,
          criteriaChuyenCan: avg_cc,
          criteriaHinhThuc: avg_ht,
          criteriaNoiDung: avg_nd,
          criteriaNeNep: avg_ne,
          criteriaKetQua: avg_kq,
          totalScore: sessionAvg,
        };
      });

      const activeSessions = updatedSessions.filter((s) => !s.isExempt);
      const overallAvg = activeSessions.length > 0 ? computeItemAverage(updatedSessions) : 100;
      const activeSessionsCount = activeSessions.length;

      const payload: Partial<SelfStudyScore> = {
        id: editingItem.id || `selfstudy-${selectedWeek}-${editingItem.classId}`,
        week: selectedWeek,
        classId: editingItem.classId,
        className: editingItem.className,
        grade: editingItem.grade,
        group: editingItem.group,
        sessions: updatedSessions,
        score: overallAvg,
        sessionsCount: activeSessionsCount,
        note: editingItem.note,
        supervisor: user?.fullName || 'GV phụ trách chấm điểm',
      };

      const res = await apiSaveSelfStudyScore(payload, token);

      // Đảm bảo dữ liệu đã lưu thành công lên Supabase và dọn sạch hàng đợi localStorage trước khi đóng hộp chấm điểm
      if (isGoogleSheetsConnected()) {
        const syncRes = await syncStoreToGoogleSheetsImmediately(res.store);
        if (!syncRes || !syncRes.success) {
          showToast('error', `Không thể lưu điểm lên Supabase (${syncRes?.message || 'Lỗi kết nối'}). Hộp chấm điểm không đóng để bảo toàn dữ liệu!`);
          setIsSubmitting(false);
          return;
        }
        clearPendingLocalChanges();
      } else {
        clearPendingLocalChanges();
      }

      showToast('success', `Đã lưu kết quả tự học tuần ${selectedWeek} cho lớp ${editingItem.className} (Điểm TB: ${overallAvg.toFixed(2)}đ • ${activeSessionsCount} buổi) và đồng bộ Supabase thành công!`);
      setIsEditModalOpen(false);
      if (onRefreshData) onRefreshData(res.store);
    } catch (err: any) {
      showToast('error', err.message || 'Lỗi khi lưu điểm tự học');
    } finally {
      setIsSubmitting(false);
    }
  };
  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();

    if (activeTab === 'weekly') {
      const rows = currentWeekScores.map((s) => ({
        'KHỐI': `Khối ${s.grade}`,
        'CHI ĐOÀN': s.className,
        'BUỔI 1 (TB)': s.isS1Exempt ? 'Miễn' : s.session1Total,
        'BUỔI 2 (TB)': s.isS2Exempt ? 'Miễn' : s.session2Total,
        'BUỔI 3 (TB)': s.isS3Exempt ? 'Miễn' : s.session3Total,
        'TRUNG BÌNH TUẦN': s.isClassExempt ? '—' : s.avgScore,
        'HẠNG KHỐI': s.isClassExempt || !s.gradeRank ? '—' : s.gradeRank,
        'GHI CHÚ': s.note || '',
      }));

      const ws = XLSX.utils.json_to_sheet(rows);
      XLSX.utils.book_append_sheet(wb, ws, `Ket_Qua_Tuan_${selectedWeek}`);

      // Also add teacher comments sheet
      const commentRows = currentWeekScores.map((s) => {
        const s1 = getSessionCommentInfo(s.sessions?.[0]);
        const s2 = getSessionCommentInfo(s.sessions?.[1]);
        const s3 = getSessionCommentInfo(s.sessions?.[2]);
        return {
          'KHỐI': `Khối ${s.grade}`,
          'CHI ĐOÀN': s.className,
          'BUỔI 1 (GV1)': s1.t1Comment ? `[${s1.t1Name}]: ${s1.t1Comment}` : '',
          'BUỔI 1 (GV2)': s1.t2Comment ? `[${s1.t2Name}]: ${s1.t2Comment}` : '',
          'BUỔI 2 (GV1)': s2.t1Comment ? `[${s2.t1Name}]: ${s2.t1Comment}` : '',
          'BUỔI 2 (GV2)': s2.t2Comment ? `[${s2.t2Name}]: ${s2.t2Comment}` : '',
          'BUỔI 3 (GV1)': s3.t1Comment ? `[${s3.t1Name}]: ${s3.t1Comment}` : '',
          'BUỔI 3 (GV2)': s3.t2Comment ? `[${s3.t2Name}]: ${s3.t2Comment}` : '',
        };
      });
      const wsComments = XLSX.utils.json_to_sheet(commentRows);
      XLSX.utils.book_append_sheet(wb, wsComments, `Nhan_Xet_GV_Tuan_${selectedWeek}`);

      XLSX.writeFile(wb, `Ket_Qua_Tu_Hoc_Tuan_${selectedWeek}_${schoolInfo?.academicYear || '2025-2026'}.xlsx`);
    } else {
      if (activeWeeks.length === 0) {
        alert('Chưa có dữ liệu tuần nào để xuất file Excel.');
        return;
      }
      const periodLabel = activeTab === 'hk1' ? 'HKI' : activeTab === 'hk2' ? 'HKII' : 'Ca_Nam';
      const allRows = [...grade10Stats, ...grade11Stats, ...grade12Stats];

      const rows = allRows.map((s) => {
        const rowData: Record<string, any> = {
          'KHỐI': `Khối ${s.grade}`,
          'CHI ĐOÀN': s.className,
        };

        activeWeeks.forEach((wNum) => {
          if (s.weeklyExemptMap[wNum]) {
            rowData[`TUẦN ${wNum}`] = 'Miễn';
          } else {
            rowData[`TUẦN ${wNum}`] = s.weeklyAvgScores[wNum] !== undefined ? s.weeklyAvgScores[wNum] : '-';
          }
        });

        rowData['TRUNG BÌNH'] = s.periodAverage > 0 ? s.periodAverage : '-';
        rowData['HẠNG KHỐI'] = s.rank > 0 ? s.rank : '-';

        return rowData;
      });

      const ws = XLSX.utils.json_to_sheet(rows);
      XLSX.utils.book_append_sheet(wb, ws, `Thong_Ke_${periodLabel}`);
      XLSX.writeFile(wb, `Thong_Ke_Tu_Hoc_${periodLabel}_${schoolInfo?.academicYear || '2025-2026'}.xlsx`);
    }
  };

  // Sanitize CSS for html2canvas compatibility
  const sanitizeCssForHtml2Canvas = (cssText: string): string => {
    if (!cssText) return '';
    let result = cssText;

    const oklchToRgb = (p1: string): string => {
      try {
        const normalized = p1.replace(/\//g, ' ').trim();
        const parts = normalized.split(/\s+/);
        if (parts.length < 3) return 'rgb(0,0,0)';

        let l = parts[0] === 'none' ? 0 : parseFloat(parts[0]);
        if (parts[0].endsWith('%')) l /= 100;
        let c = parts[1] === 'none' ? 0 : parseFloat(parts[1]);
        if (parts[1].endsWith('%')) c /= 100;
        let h = parts[2] === 'none' ? 0 : parseFloat(parts[2]);
        if (isNaN(h)) h = 0;

        let a = 1;
        if (parts.length >= 4 && parts[3] !== 'none') {
          a = parseFloat(parts[3]);
          if (parts[3].endsWith('%')) a /= 100;
        }

        const rad = (h * Math.PI) / 180;
        const aLab = c * Math.cos(rad);
        const bLab = c * Math.sin(rad);

        const l_ = l + 0.3963377774 * aLab + 0.2158037573 * bLab;
        const m_ = l - 0.1055613458 * aLab - 0.0638541728 * bLab;
        const s_ = l - 0.0894841775 * aLab - 1.291485548 * bLab;

        const l3 = l_ * l_ * l_;
        const m3 = m_ * m_ * m_;
        const s3 = s_ * s_ * s_;

        const rLin = +4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3;
        const gLin = -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3;
        const bLin = -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3;

        const to255 = (val: number) => {
          const clamped = Math.max(0, Math.min(1, val));
          const srgb = clamped <= 0.0031308 ? clamped * 12.92 : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
          return Math.round(srgb * 255);
        };

        const r = to255(rLin);
        const g = to255(gLin);
        const b = to255(bLin);

        if (a < 1 && !isNaN(a)) {
          return `rgba(${r}, ${g}, ${b}, ${a})`;
        }
        return `rgb(${r}, ${g}, ${b})`;
      } catch {
        return 'rgb(0,0,0)';
      }
    };

    const oklabToRgb = (p1: string): string => {
      try {
        const normalized = p1.replace(/\//g, ' ').trim();
        const parts = normalized.split(/\s+/);
        if (parts.length < 3) return 'rgb(0,0,0)';

        let l = parts[0] === 'none' ? 0 : parseFloat(parts[0]);
        if (parts[0].endsWith('%')) l /= 100;
        let aLab = parts[1] === 'none' ? 0 : parseFloat(parts[1]);
        if (parts[1].endsWith('%')) aLab = (parseFloat(parts[1]) / 100) * 0.4;
        let bLab = parts[2] === 'none' ? 0 : parseFloat(parts[2]);
        if (parts[2].endsWith('%')) bLab = (parseFloat(parts[2]) / 100) * 0.4;

        let alpha = 1;
        if (parts.length >= 4 && parts[3] !== 'none') {
          alpha = parseFloat(parts[3]);
          if (parts[3].endsWith('%')) alpha /= 100;
        }

        const l_ = l + 0.3963377774 * aLab + 0.2158037573 * bLab;
        const m_ = l - 0.1055613458 * aLab - 0.0638541728 * bLab;
        const s_ = l - 0.0894841775 * aLab - 1.291485548 * bLab;

        const l3 = l_ * l_ * l_;
        const m3 = m_ * m_ * m_;
        const s3 = s_ * s_ * s_;

        const rLin = +4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3;
        const gLin = -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3;
        const bLin = -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3;

        const to255 = (val: number) => {
          const clamped = Math.max(0, Math.min(1, val));
          const srgb = clamped <= 0.0031308 ? clamped * 12.92 : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
          return Math.round(srgb * 255);
        };

        const r = to255(rLin);
        const g = to255(gLin);
        const b = to255(bLin);

        if (alpha < 1 && !isNaN(alpha)) {
          return `rgba(${r}, ${g}, ${b}, ${alpha})`;
        }
        return `rgb(${r}, ${g}, ${b})`;
      } catch {
        return 'rgb(0,0,0)';
      }
    };

    result = result.replace(/@supports\s*\([^)]*(?:oklab|oklch|color-mix)[^)]*\)\s*\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/gi, '');

    let count = 0;
    while (/color-mix\s*\(/i.test(result) && count < 10) {
      count++;
      result = result.replace(/color-mix\s*\((?:[^()]+|\([^()]*\))*\)/gi, 'rgb(100,100,100)');
    }

    count = 0;
    while (/oklch\s*\(/i.test(result) && count < 10) {
      count++;
      result = result.replace(/oklch\s*\((?:[^()]+|\([^()]*\))*\)/gi, (match) => {
        const start = match.indexOf('(');
        const end = match.lastIndexOf(')');
        if (start !== -1 && end > start) {
          return oklchToRgb(match.substring(start + 1, end));
        }
        return 'rgb(0,0,0)';
      });
    }

    count = 0;
    while (/oklab\s*\(/i.test(result) && count < 10) {
      count++;
      result = result.replace(/oklab\s*\((?:[^()]+|\([^()]*\))*\)/gi, (match) => {
        const start = match.indexOf('(');
        const end = match.lastIndexOf(')');
        if (start !== -1 && end > start) {
          return oklabToRgb(match.substring(start + 1, end));
        }
        return 'rgb(0,0,0)';
      });
    }

    result = result.replace(/\b(?:oklab|oklch|color-mix)\b/gi, 'rgb');
    return result;
  };

  const handlePrint = () => {
    window.print();
  };

  // PDF Export for A4 Landscape
  const handleExportPDF = async () => {
    const element = mainTab === 'stats'
      ? document.getElementById('printable-self-study-stats')
      : printAreaRef.current;

    if (!element) return;
    setIsExportingPDF(true);

    try {
      const periodLabel = activeTab === 'hk1' ? 'HKI' : activeTab === 'hk2' ? 'HKII' : 'Ca_Nam';
      const filename =
        mainTab === 'stats'
          ? `Bang_Thong_Ke_Ket_Qua_Tu_Hoc_${periodLabel}_THPT_Nguyen_Quang_Dieu.pdf`
          : `Bang_Ket_Qua_Tu_Hoc_Tuan_${selectedWeek}_THPT_Nguyen_Quang_Dieu.pdf`;

      const opt = {
        margin: [4, 6, 4, 6] as [number, number, number, number],
        filename,
        image: { type: 'jpeg' as const, quality: 0.98 },
        html2canvas: {
          scale: 2.2,
          useCORS: true,
          letterRendering: true,
          onclone: (clonedDoc: Document) => {
            const styles = clonedDoc.querySelectorAll('style, link[rel="stylesheet"]');
            styles.forEach((styleTag) => {
              if (styleTag.tagName === 'STYLE' && styleTag.textContent) {
                styleTag.textContent = sanitizeCssForHtml2Canvas(styleTag.textContent);
              }
            });
            const clonedTarget = clonedDoc.getElementById('printable-self-study-stats');
            if (clonedTarget) {
              clonedTarget.style.width = '100%';
              clonedTarget.style.maxWidth = '100%';
              clonedTarget.style.padding = '0';
              clonedTarget.style.margin = '0';
            }
          },
        },
        pagebreak: { mode: ['css', 'legacy'] },
        jsPDF: { unit: 'mm' as const, format: 'a4' as const, orientation: 'landscape' as const },
      };

      await (html2pdf as any)().set(opt).from(element).save();
      showToast('success', 'Đã xuất file PDF A4 ngang thành công');
    } catch (err) {
      console.error(err);
      showToast('error', 'Lỗi khi xuất file PDF');
    } finally {
      setIsExportingPDF(false);
    }
  };

  if (selfStudyConfig && selfStudyConfig.enabled === false) {
    return (
      <div className="bg-white rounded-3xl p-8 text-center border border-slate-200 shadow-xs max-w-2xl mx-auto my-12 space-y-4">
        <div className="w-16 h-16 bg-slate-100 text-slate-400 rounded-full flex items-center justify-center mx-auto">
          <GraduationCap className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-slate-800">Tính năng Quản lý tự học đang tắt</h2>
        <p className="text-sm text-slate-500">
          Hệ thống hiện đang tắt tính năng chấm điểm và thi đua tự học theo cấu hình quản trị. Vui lòng bật lại tính năng trong mục Quản trị &gt; 6. Quản lý tự học để sử dụng.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={`fixed top-16 right-6 z-50 px-4 py-3 rounded-2xl shadow-xl border flex items-center gap-3 text-sm font-bold animate-in slide-in-from-top-4 duration-200 ${
            toastMessage.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
              : 'bg-rose-50 border-rose-300 text-rose-800'
          }`}
        >
          {toastMessage.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          )}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* Main Table Area (Printable / Exportable) */}
      <div ref={printAreaRef} className="bg-white rounded-3xl p-5 sm:p-7 shadow-xs border border-slate-200/90 space-y-5">
        {/* Printable Header for Weekly Result */}
        {activeTab === 'weekly' && (
          <div className="border-b border-slate-200 pb-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-black tracking-wider text-[#00529C] uppercase">
                {schoolInfo?.unitName || 'TRƯỜNG THPT NGUYỄN QUANG DIÊU'}
              </div>
              <div className="flex items-center gap-2 flex-wrap mt-0.5">
                <h2 className="text-lg sm:text-xl font-black text-slate-900 uppercase tracking-tight">
                  BẢNG KẾT QUẢ THI ĐUA TỰ HỌC - TUẦN {selectedWeek}
                </h2>
                {isSelfStudyDisabled ? (
                  <span className="text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-300 px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow-2xs">
                    <PowerOff className="w-3 h-3 text-rose-700" />
                    <span>Đã tắt</span>
                  </span>
                ) : isSelfStudyLocked ? (
                  <span className="text-[11px] font-bold bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Đã khóa điểm</span>
                  </span>
                ) : canViewSelfStudyWeekly ? (
                  <span className="text-[11px] font-bold bg-amber-300 text-amber-950 px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow-2xs">
                    <Eye className="w-3 h-3 text-amber-900" />
                    <span>Chưa khóa điểm (Xem trước)</span>
                  </span>
                ) : (
                  <span className="text-[11px] font-bold bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                    <Lock className="w-3 h-3" />
                    <span>Chưa khóa điểm</span>
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-500 font-medium mt-0.5">
                Năm học: <strong className="text-slate-700">{schoolInfo?.academicYear || '2025 - 2026'}</strong>
                {currentWeekInfo?.startDate && currentWeekInfo?.endDate && (
                  <span> | Thời gian: {currentWeekInfo.startDate} - {currentWeekInfo.endDate}</span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 print:hidden">
              {(() => {
                const isUserAdmin = Boolean(isAdmin || user?.role === 'admin' || user?.permissions?.includes('admin'));
                const canImportExcel = Boolean(token && user && isUserAdmin);

                return (
                  <button
                    type="button"
                    onClick={() => {
                      if (!canImportExcel) return;
                      setIsExcelImporterOpen(true);
                    }}
                    disabled={!canImportExcel}
                    className={`w-9 h-9 rounded-xl shadow-2xs flex items-center justify-center transition-all ${
                      !canImportExcel
                        ? 'bg-slate-200 text-slate-400 cursor-not-allowed border border-slate-300'
                        : 'bg-[#00529C] hover:bg-[#003d75] text-white cursor-pointer active:scale-95'
                    }`}
                    title={
                      !token
                        ? 'Cần đăng nhập tài khoản Quản trị viên để nhập điểm từ Excel'
                        : !isUserAdmin
                        ? 'Chỉ tài khoản Quản trị viên (Admin) mới có quyền nhập điểm từ file Excel'
                        : 'Nhập điểm thi đua tự học từ file Excel'
                    }
                  >
                    <Upload className={`w-4 h-4 ${!canImportExcel ? 'text-slate-400' : 'text-white'}`} />
                  </button>
                );
              })()}
              <button
                type="button"
                onClick={handleExportExcel}
                disabled={!canViewSelfStudyWeekly}
                className="w-9 h-9 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white shadow-2xs flex items-center justify-center cursor-pointer transition-all active:scale-95"
                title={!canViewSelfStudyWeekly ? 'Cần đăng nhập hoặc chờ khóa điểm' : !isSelfStudyLocked ? 'Xuất file Excel kết quả tự học (Xem trước)' : 'Xuất file Excel kết quả tự học tuần'}
              >
                <FileSpreadsheet className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleExportPDF}
                disabled={!canViewSelfStudyWeekly || isExportingPDF}
                className="w-9 h-9 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white shadow-2xs flex items-center justify-center cursor-pointer transition-all active:scale-95"
                title={!canViewSelfStudyWeekly ? 'Cần đăng nhập hoặc chờ khóa điểm' : !isSelfStudyLocked ? 'Tải file PDF (Xem trước)' : 'Tải về file PDF chuẩn A4 giấy ngang'}
              >
                {isExportingPDF ? <Loader2 className="w-4 h-4 animate-spin text-white" /> : <Download className="w-4 h-4 text-white" />}
              </button>

              {/* Bổ sung nút tắt/bật chấm điểm thi đua tự học của tuần kế nút tải về */}
              {(() => {
                const isUserAdmin = Boolean(isAdmin || user?.role === 'admin' || user?.permissions?.includes('admin'));
                const canToggle = Boolean(token && user && isUserAdmin);

                return (
                  <button
                    type="button"
                    onClick={handleToggleSelfStudyDisabled}
                    disabled={!canToggle || isTogglingSelfStudyDisabled}
                    className={`w-9 h-9 rounded-xl shadow-2xs flex items-center justify-center transition-all ${
                      !canToggle
                        ? 'bg-slate-200 text-slate-400 cursor-not-allowed border border-slate-300'
                        : isSelfStudyDisabled
                        ? 'bg-amber-600 hover:bg-amber-700 text-white cursor-pointer active:scale-95 ring-2 ring-amber-300'
                        : 'bg-rose-700 hover:bg-rose-800 text-white cursor-pointer active:scale-95'
                    }`}
                    title={
                      !token
                        ? 'Cần đăng nhập tài khoản Quản trị viên để tắt/bật tính điểm thi đua tự học của tuần'
                        : !isUserAdmin
                        ? 'Chỉ tài khoản Quản trị viên (Admin) mới có quyền tắt/bật tính điểm thi đua tự học của tuần'
                        : isSelfStudyDisabled
                        ? `Bấm để BẬT LẠI tính điểm thi đua tự học Tuần ${selectedWeek}`
                        : `Bấm để TẮT tính điểm thi đua tự học Tuần ${selectedWeek} (khi tắt sẽ không tính đua và không hiện trong Bảng thống kê)`
                    }
                  >
                    {isTogglingSelfStudyDisabled ? (
                      <Loader2 className="w-4 h-4 animate-spin text-white" />
                    ) : isSelfStudyDisabled ? (
                      <Power className="w-4 h-4 text-white" />
                    ) : (
                      <PowerOff className="w-4 h-4 text-white" />
                    )}
                  </button>
                );
              })()}
            </div>
          </div>
        )}

        {/* 1. WEEKLY RESULT TABLE */}
        {activeTab === 'weekly' ? (
          !canViewSelfStudyWeekly ? (
            <div className="py-12 sm:py-16 text-center space-y-4">
              <div className="w-16 h-16 rounded-3xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto shadow-xs">
                <Lock className="w-8 h-8" />
              </div>
              <div className="max-w-md mx-auto space-y-2">
                <h3 className="text-lg font-black text-slate-900 uppercase">
                  Kết quả thi đua tự học chưa được công bố
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Điểm thi đua tự học của <strong>Tuần {selectedWeek}</strong> hiện đang trong quá trình ghi nhận/chấm điểm và chưa được khóa trong <strong>Quản trị tuần học</strong>.
                </p>
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-xs text-amber-900 text-left mt-3 max-w-sm mx-auto">
                  <div className="font-bold flex items-center gap-1 text-amber-800">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                    <span>Lưu ý:</span>
                  </div>
                  <p className="text-amber-800 font-medium mt-0.5">
                    Quản trị viên hoặc cán bộ được phân quyền <strong>Chấm điểm tự học</strong> có thể đăng nhập để xem trước kết quả và cập nhật điểm.
                  </p>
                </div>
              </div>
            </div>
          ) : (
          <div className="space-y-4">
            {isSelfStudyDisabled ? (
              <div className="bg-rose-50 border border-rose-200 text-rose-950 p-3.5 sm:p-4 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-2xs mb-2">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-rose-200 text-rose-800 flex items-center justify-center font-bold text-xs shrink-0">
                    <PowerOff className="w-4 h-4 text-rose-700" />
                  </div>
                  <div className="text-xs">
                    <div className="font-black text-rose-950 flex items-center gap-1.5">
                      <span>TUẦN {selectedWeek} ĐÃ TẮT THI ĐUA TỰ HỌC</span>
                    </div>
                    <p className="text-rose-800 font-medium mt-0.5 leading-relaxed">
                      Các buổi tự học trong tuần được miễn chấm (hiển thị "Miễn"). Hệ thống không tính điểm trung bình tuần, không xếp thứ hạng khối ("—") và không trao cờ luân lưu.
                    </p>
                  </div>
                </div>
                {canToggleSelfStudy && (
                  <button
                    type="button"
                    onClick={handleToggleSelfStudyDisabled}
                    disabled={isTogglingSelfStudyDisabled}
                    className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold transition-all shadow-2xs cursor-pointer active:scale-95"
                  >
                    {isTogglingSelfStudyDisabled ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                    ) : (
                      <Power className="w-3.5 h-3.5 text-white" />
                    )}
                    <span>Bật chấm điểm</span>
                  </button>
                )}
              </div>
            ) : !isSelfStudyLocked ? (
              <div className="bg-amber-50 border border-amber-200 text-amber-950 p-3.5 sm:p-4 rounded-2xl flex items-start sm:items-center gap-3 shadow-2xs mb-2">
                <div className="w-8 h-8 rounded-xl bg-amber-200 text-amber-900 flex items-center justify-center font-bold text-xs shrink-0 mt-0.5 sm:mt-0">
                  <Eye className="w-4 h-4" />
                </div>
                <div className="text-xs">
                  <div className="font-black text-amber-950 flex items-center gap-1.5">
                    <span>CHẾ ĐỘ XEM TRƯỚC NỘI BỘ (TUẦN {selectedWeek} CHƯA KHÓA ĐIỂM CHÍNH THỨC)</span>
                  </div>
                  <p className="text-amber-800 font-medium mt-0.5 leading-relaxed">
                    Bảng kết quả này đang được hiển thị ở chế độ xem trước nội bộ dành cho Ban Quản trị và Cán bộ có quyền <strong>Chấm điểm tự học</strong> để theo dõi, đối chiếu và nhập điểm. Sau khi Quản trị viên thực hiện khóa điểm trong Quản trị tuần học, kết quả sẽ được công bố công khai cho tất cả mọi người.
                  </p>
                </div>
              </div>
            ) : null}

            {/* 3 Lead Grade Boxes (Moved to Part 1 as requested) */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <div className="bg-gradient-to-br from-blue-50 to-blue-100/60 p-4 rounded-2xl border border-blue-200 flex items-center justify-between shadow-2xs">
                <div>
                  <div className="text-[11px] font-black text-blue-700 uppercase tracking-wide">🏆 HẠNG NHẤT KHỐI 10</div>
                  <div className="text-xl font-black text-[#00529C] mt-1">{weeklyTopK10.className}</div>
                  <div className="text-xs text-blue-800 font-semibold mt-0.5 flex items-center gap-1.5">
                    {isSelfStudyDisabled || weeklyTopK10.isExempt ? (
                      <span className="text-rose-700 font-bold bg-white/70 px-2 py-0.5 rounded-md border border-rose-200 text-[11px]">
                        Không tính thi đua tuần này
                      </span>
                    ) : (
                      <>
                        <span>ĐTB: <strong>{weeklyTopK10.score.toFixed(2)}</strong> đ</span>
                        {weeklyTopK10.hasFlag ? (
                          <span
                            className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-rose-600 text-white shadow-2xs shrink-0"
                            title="Nhận cờ thi đua"
                          >
                            <Flag className="w-2.5 h-2.5 fill-white text-white" />
                          </span>
                        ) : (
                          <span
                            className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-300 font-bold text-[10px] shrink-0"
                            title="Nhiều lớp đồng hạng nhất nhưng Admin chưa tích chọn lớp nhận cờ — tuần này không trao cờ"
                          >
                            Không trao cờ
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>
                <div className="w-11 h-11 rounded-2xl bg-[#00529C] text-white flex items-center justify-center font-black text-base shadow-xs">
                  10
                </div>
              </div>

              <div className="bg-gradient-to-br from-indigo-50 to-indigo-100/60 p-4 rounded-2xl border border-indigo-200 flex items-center justify-between shadow-2xs">
                <div>
                  <div className="text-[11px] font-black text-indigo-700 uppercase tracking-wide">🏆 HẠNG NHẤT KHỐI 11</div>
                  <div className="text-xl font-black text-indigo-900 mt-1">{weeklyTopK11.className}</div>
                  <div className="text-xs text-indigo-800 font-semibold mt-0.5 flex items-center gap-1.5">
                    {isSelfStudyDisabled || weeklyTopK11.isExempt ? (
                      <span className="text-rose-700 font-bold bg-white/70 px-2 py-0.5 rounded-md border border-rose-200 text-[11px]">
                        Không tính thi đua tuần này
                      </span>
                    ) : (
                      <>
                        <span>ĐTB: <strong>{weeklyTopK11.score.toFixed(2)}</strong> đ</span>
                        {weeklyTopK11.hasFlag ? (
                          <span
                            className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-rose-600 text-white shadow-2xs shrink-0"
                            title="Nhận cờ thi đua"
                          >
                            <Flag className="w-2.5 h-2.5 fill-white text-white" />
                          </span>
                        ) : (
                          <span
                            className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-300 font-bold text-[10px] shrink-0"
                            title="Nhiều lớp đồng hạng nhất nhưng Admin chưa tích chọn lớp nhận cờ — tuần này không trao cờ"
                          >
                            Không trao cờ
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>
                <div className="w-11 h-11 rounded-2xl bg-indigo-600 text-white flex items-center justify-center font-black text-base shadow-xs">
                  11
                </div>
              </div>

              <div className="bg-gradient-to-br from-purple-50 to-purple-100/60 p-4 rounded-2xl border border-purple-200 flex items-center justify-between shadow-2xs">
                <div>
                  <div className="text-[11px] font-black text-purple-700 uppercase tracking-wide">🏆 HẠNG NHẤT KHỐI 12</div>
                  <div className="text-xl font-black text-purple-900 mt-1">{weeklyTopK12.className}</div>
                  <div className="text-xs text-purple-800 font-semibold mt-0.5 flex items-center gap-1.5">
                    {isSelfStudyDisabled || weeklyTopK12.isExempt ? (
                      <span className="text-rose-700 font-bold bg-white/70 px-2 py-0.5 rounded-md border border-rose-200 text-[11px]">
                        Không tính thi đua tuần này
                      </span>
                    ) : (
                      <>
                        <span>ĐTB: <strong>{weeklyTopK12.score.toFixed(2)}</strong> đ</span>
                        {weeklyTopK12.hasFlag ? (
                          <span
                            className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-rose-600 text-white shadow-2xs shrink-0"
                            title="Nhận cờ thi đua"
                          >
                            <Flag className="w-2.5 h-2.5 fill-white text-white" />
                          </span>
                        ) : (
                          <span
                            className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-300 font-bold text-[10px] shrink-0"
                            title="Nhiều lớp đồng hạng nhất nhưng Admin chưa tích chọn lớp nhận cờ — tuần này không trao cờ"
                          >
                            Không trao cờ
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>
                <div className="w-11 h-11 rounded-2xl bg-purple-600 text-white flex items-center justify-center font-black text-base shadow-xs">
                  12
                </div>
              </div>
            </div>

            {isWeekLocked && (
              <div className="bg-amber-50 border border-amber-200 text-amber-900 px-4 py-3 rounded-2xl flex items-center gap-3 text-xs font-bold shadow-2xs">
                <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Tuần {selectedWeek} đã bị KHÓA trong Quản lý tuần học. Điểm tự học của tuần này được bảo lưu và không thể chỉnh sửa.</span>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100/90 text-slate-700 font-black border-y border-slate-200 uppercase text-[11px]">
                    <th className="py-3 px-2 sm:px-3 text-center sm:text-left">KHỐI</th>
                    <th className="py-3 px-2 sm:px-3">CHI ĐOÀN</th>
                    <th className="py-3 px-3 text-center hidden md:table-cell">BUỔI 1 (TB)</th>
                    <th className="py-3 px-3 text-center hidden md:table-cell">BUỔI 2 (TB)</th>
                    <th className="py-3 px-3 text-center hidden md:table-cell">BUỔI 3 (TB)</th>
                    <th className="py-3 px-2 sm:px-3 text-center bg-blue-50/50">
                      <span className="md:hidden">TRUNG BÌNH</span>
                      <span className="hidden md:inline">TRUNG BÌNH TUẦN</span>
                    </th>
                    <th className="py-3 px-2 sm:px-3 text-center w-14 sm:w-20">
                      <span className="md:hidden">HẠNG</span>
                      <span className="hidden md:inline">HẠNG KHỐI</span>
                    </th>
                    <th className="py-3 px-2 sm:px-3 text-center print:hidden">THAO TÁC</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                  {filteredWeeklyScores.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400 text-xs italic">
                        Không tìm thấy chi đoàn phù hợp với bộ lọc
                      </td>
                    </tr>
                  ) : (
                    filteredWeeklyScores.map((item) => {
                      const isClassExempt = isSelfStudyDisabled || item.isClassExempt;
                      const isTop1 = !isClassExempt && item.gradeRank === 1;
                      const isTop2 = !isClassExempt && item.gradeRank === 2;
                      const isTop3 = !isClassExempt && item.gradeRank === 3;
                      const canGrade = canUserGradeThisClass(item) && !isWeekLocked && !isClassExempt;
                      const canManageFlag = (isAdmin || user?.role === 'admin' || user?.permissions?.includes('admin')) && !isWeekLocked && !isClassExempt;

                      // Check tie for rank 1 in this grade
                      const rank1InGrade = currentWeekScores.filter((s) => s.grade === item.grade && !s.isClassExempt && s.gradeRank === 1);
                      const hasTieInGrade = rank1InGrade.length > 1;
                      // Flag winner rule: single rank 1 gets it automatically, otherwise must be selected by admin (hasFlag = true)
                      const isFlagWinner = !isClassExempt && isTop1 && (!hasTieInGrade || item.hasFlag);

                      return (
                        <tr
                          key={item.classId}
                          className={`hover:bg-blue-50/50 transition-colors ${
                            isFlagWinner ? 'bg-rose-50/30' : isTop1 ? 'bg-amber-50/40 font-semibold' : ''
                          }`}
                        >
                          {/* KHỐI */}
                          <td className="py-3 px-2 sm:px-3">
                            <span
                              className={`px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md text-[10px] font-extrabold ${
                                item.grade === 10
                                  ? 'bg-blue-100 text-blue-800'
                                  : item.grade === 11
                                  ? 'bg-indigo-100 text-indigo-800'
                                  : 'bg-purple-100 text-purple-800'
                              }`}
                            >
                              <span className="sm:hidden">{item.grade}</span>
                              <span className="hidden sm:inline">Khối {item.grade}</span>
                            </span>
                          </td>

                          {/* CHI ĐOÀN */}
                          <td className="py-3 px-2 sm:px-3">
                            <div className="flex items-center gap-1.5 sm:gap-2">
                              <button
                                onClick={() => onSelectClass && onSelectClass(item.classId)}
                                className="font-black text-xs sm:text-sm text-[#00529C] hover:underline cursor-pointer text-left"
                              >
                                {item.className}
                              </button>
                              {isFlagWinner && (
                                <span
                                  className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-rose-600 text-white shadow-2xs shrink-0"
                                  title="Nhận cờ thi đua"
                                >
                                  <Flag className="w-2.5 h-2.5 fill-white text-white" />
                                </span>
                              )}
                              {hasTieInGrade && isTop1 && !item.hasFlag && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 font-bold text-[9px] whitespace-nowrap">
                                  Đồng hạng 1
                                </span>
                              )}
                            </div>
                          </td>

                          {/* BUỔI 1 (TB) - Hidden on mobile */}
                          <td className="py-3 px-3 text-center hidden md:table-cell">
                            {item.isS1Exempt ? (
                              <span className="inline-block px-2.5 py-0.5 rounded-lg bg-amber-100 text-amber-800 font-bold text-xs border border-amber-200 shadow-2xs">
                                Miễn
                              </span>
                            ) : (
                              <span className="inline-block px-3 py-1 rounded-lg bg-slate-100 text-slate-800 font-black text-xs shadow-2xs">
                                {item.session1Total.toFixed(1)}
                              </span>
                            )}
                          </td>

                          {/* BUỔI 2 (TB) - Hidden on mobile */}
                          <td className="py-3 px-3 text-center hidden md:table-cell">
                            {item.isS2Exempt ? (
                              <span className="inline-block px-2.5 py-0.5 rounded-lg bg-amber-100 text-amber-800 font-bold text-xs border border-amber-200 shadow-2xs">
                                Miễn
                              </span>
                            ) : (
                              <span className="inline-block px-3 py-1 rounded-lg bg-slate-100 text-slate-800 font-black text-xs shadow-2xs">
                                {item.session2Total.toFixed(1)}
                              </span>
                            )}
                          </td>

                          {/* BUỔI 3 (TB) - Hidden on mobile */}
                          <td className="py-3 px-3 text-center hidden md:table-cell">
                            {item.isS3Exempt ? (
                              <span className="inline-block px-2.5 py-0.5 rounded-lg bg-amber-100 text-amber-800 font-bold text-xs border border-amber-200 shadow-2xs">
                                Miễn
                              </span>
                            ) : (
                              <span className="inline-block px-3 py-1 rounded-lg bg-slate-100 text-slate-800 font-black text-xs shadow-2xs">
                                {item.session3Total.toFixed(1)}
                              </span>
                            )}
                          </td>

                          {/* TRUNG BÌNH TUẦN */}
                          <td className="py-3 px-2 sm:px-3 text-center bg-blue-50/30">
                            {isClassExempt ? (
                              <span
                                className="inline-block px-2.5 py-1 rounded-lg font-bold text-xs text-slate-400 bg-slate-100 border border-slate-200"
                                title="Miễn tính điểm trung bình"
                              >
                                —
                              </span>
                            ) : (
                              <span
                                className={`inline-block px-2 sm:px-3 py-1 rounded-lg font-black text-xs ${
                                  item.avgScore >= 95
                                    ? 'bg-emerald-100 text-emerald-900'
                                    : item.avgScore >= 90
                                    ? 'bg-blue-100 text-blue-900'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {item.avgScore.toFixed(2)}
                              </span>
                            )}
                          </td>

                          {/* HẠNG KHỐI */}
                          <td className="py-3 px-2 sm:px-3 text-center">
                            {isClassExempt || !item.gradeRank ? (
                              <span className="text-slate-400 font-bold text-sm" title="Không xếp thứ hạng">—</span>
                            ) : isTop1 ? (
                              <span className="inline-flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-amber-400 text-white font-black text-xs shadow-xs">
                                1
                              </span>
                            ) : isTop2 ? (
                              <span className="inline-flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-slate-300 text-slate-800 font-black text-xs shadow-xs">
                                2
                              </span>
                            ) : isTop3 ? (
                              <span className="inline-flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-amber-600/80 text-white font-black text-xs shadow-xs">
                                3
                              </span>
                            ) : (
                              <span className="text-slate-600 font-bold">{item.gradeRank}</span>
                            )}
                          </td>

                          {/* THAO TÁC */}
                          <td className="py-3 px-2 sm:px-3 text-center print:hidden">
                            <div className="flex items-center justify-center gap-1 sm:gap-1.5">
                              <button
                                onClick={() => handleOpenDetail(item)}
                                className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-all cursor-pointer flex items-center justify-center shadow-2xs"
                                title={`Chi tiết: Xem điểm tiêu chí GV1, GV2 lớp ${item.className}`}
                              >
                                <Eye className="w-3.5 h-3.5 text-blue-600" />
                              </button>

                              {/* Flag Award Action / Badge:
                                  - Khi tuần bị tắt thi đua hoặc được miễn: Không trao cờ.
                                  - Nếu chỉ có 1 lớp hạng 1 duy nhất trong khối: Tự động nhận cờ, KHÔNG hiện nút chọn.
                                  - Nếu có nhiều lớp đồng hạng 1: Hiện nút "Chọn nhận cờ" cho Admin chọn.
                                  - Lớp hạng > 1 hoặc được miễn: Không hiện nút cờ.
                              */}
                              {!isClassExempt && isTop1 && (
                                !hasTieInGrade ? (
                                  <span
                                    className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-rose-600 text-white flex items-center justify-center shadow-2xs"
                                    title={`Lớp ${item.className} đạt Hạng 1 duy nhất Khối ${item.grade} và tự động nhận cờ`}
                                  >
                                    <Flag className="w-3.5 h-3.5 fill-white text-white" />
                                  </span>
                                ) : (isAdmin || user?.role === 'admin' || user?.permissions?.includes('admin')) ? (
                                  <button
                                    onClick={() => handleToggleFlag(item)}
                                    disabled={!canManageFlag}
                                    className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg transition-all flex items-center justify-center shadow-2xs ${
                                      !canManageFlag
                                        ? 'bg-slate-100 text-slate-400 cursor-not-allowed opacity-60'
                                        : item.hasFlag
                                        ? 'bg-rose-600 hover:bg-rose-700 text-white ring-2 ring-rose-300 cursor-pointer'
                                        : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 cursor-pointer'
                                    }`}
                                    title={
                                      !canManageFlag
                                        ? 'Tuần này đã bị khóa'
                                        : item.hasFlag
                                        ? `Hủy chọn nhận cờ: Bấm để hủy cờ của lớp ${item.className}`
                                        : `Chọn nhận cờ: Bấm để trao cờ cho lớp ${item.className} (Nếu Admin không chọn lớp nào, tuần này xem như không trao cờ cho Khối ${item.grade})`
                                    }
                                  >
                                    <Flag className={`w-3.5 h-3.5 ${item.hasFlag ? 'fill-white text-white' : 'text-amber-700'}`} />
                                  </button>
                                ) : item.hasFlag ? (
                                  <span
                                    className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-rose-600 text-white flex items-center justify-center shadow-2xs"
                                    title={`Lớp ${item.className} nhận cờ thi đua tự học`}
                                  >
                                    <Flag className="w-3.5 h-3.5 fill-white text-white" />
                                  </span>
                                ) : null
                              )}

                              {hasSelfStudyPermission && (
                                isWeekLocked ? (
                                  <span
                                    className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-slate-100 text-slate-400 flex items-center justify-center cursor-not-allowed shadow-2xs"
                                    title="Tuần này đã khóa điểm tự học"
                                  >
                                    <Lock className="w-3.5 h-3.5" />
                                  </span>
                                ) : (
                                  <button
                                    onClick={() => handleOpenEdit(item)}
                                    disabled={!canGrade}
                                    className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg transition-all flex items-center justify-center shadow-2xs ${
                                      canGrade
                                        ? 'bg-blue-50 hover:bg-[#00529C] text-[#00529C] hover:text-white cursor-pointer'
                                        : 'bg-slate-100 text-slate-400 cursor-not-allowed opacity-60'
                                    }`}
                                    title={
                                      canGrade
                                        ? `Chấm điểm: Chấm điểm tự học lớp ${item.className}`
                                        : `Chỉ GV phụ trách Khối ${item.grade} mới có quyền chấm điểm`
                                    }
                                  >
                                    {canGrade ? (
                                      <Edit3 className="w-3.5 h-3.5" />
                                    ) : (
                                      <Lock className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                )
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* 2. BẢNG NHẬN XÉT CỦA GIÁO VIÊN TRỰC */}
            <div className="space-y-4 pt-4">
              {/* Header toolbar card - Đóng khung thanh tiêu đề và bộ lọc theo yêu cầu */}
              <div className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-slate-200/90 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex items-start sm:items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-indigo-100 text-indigo-800 flex items-center justify-center font-black shadow-xs shrink-0">
                    <MessageSquare className="w-5 h-5 text-indigo-700" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-black text-slate-900 uppercase tracking-tight">
                        BẢNG NHẬN XÉT CỦA GIÁO VIÊN TRỰC
                      </h3>
                      <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-[#00529C] font-extrabold text-[11px]">
                        Tuần {selectedWeek}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                      Tổng hợp nhận xét chi tiết của các giáo viên trực (GV1, GV2) đối với từng chi đoàn qua 3 buổi tự học trong tuần
                    </p>
                  </div>
                </div>

                {/* Filter and Search Controls */}
                <div className="flex flex-wrap items-center gap-2">
                  {/* Grade Selector */}
                  <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setCommentGradeFilter('all')}
                      className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                        commentGradeFilter === 'all'
                          ? 'bg-white text-[#00529C] shadow-2xs font-extrabold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Tất cả khối
                    </button>
                    <button
                      type="button"
                      onClick={() => setCommentGradeFilter('10')}
                      className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                        commentGradeFilter === '10'
                          ? 'bg-white text-blue-700 shadow-2xs font-extrabold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Khối 10
                    </button>
                    <button
                      type="button"
                      onClick={() => setCommentGradeFilter('11')}
                      className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                        commentGradeFilter === '11'
                          ? 'bg-white text-indigo-700 shadow-2xs font-extrabold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Khối 11
                    </button>
                    <button
                      type="button"
                      onClick={() => setCommentGradeFilter('12')}
                      className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                        commentGradeFilter === '12'
                          ? 'bg-white text-purple-700 shadow-2xs font-extrabold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Khối 12
                    </button>
                  </div>

                  {/* Toggle Only Classes with Comments */}
                  <button
                    type="button"
                    onClick={() => setCommentsOnlyFilter(!commentsOnlyFilter)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 border ${
                      commentsOnlyFilter
                        ? 'bg-indigo-50 border-indigo-300 text-indigo-900 shadow-2xs'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Filter className="w-3.5 h-3.5" />
                    <span>Chỉ lớp có nhận xét</span>
                  </button>

                  {/* Search query */}
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={commentSearchQuery}
                      onChange={(e) => setCommentSearchQuery(e.target.value)}
                      placeholder="Tìm chi đoàn, GV, nhận xét..."
                      className="pl-8 pr-7 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C] w-48 sm:w-56"
                    />
                    {commentSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setCommentSearchQuery('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Comments Table (Không đóng khung viền bao quanh toàn bảng) */}
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100/90 text-slate-800 font-black border-y border-slate-200 uppercase text-[11px]">
                      <th className="py-3 px-2.5 text-center align-middle w-20">KHỐI</th>
                      <th className="py-3 px-3 text-center align-middle w-32">CHI ĐOÀN</th>
                      <th className="py-3 px-4 text-center align-middle min-w-[260px] bg-blue-50/40 text-blue-950">
                        NHẬN XÉT BUỔI 1 (GV1, GV2)
                      </th>
                      <th className="py-3 px-4 text-center align-middle min-w-[260px] bg-indigo-50/40 text-indigo-950">
                        NHẬN XÉT BUỔI 2 (GV1, GV2)
                      </th>
                      <th className="py-3 px-4 text-center align-middle min-w-[260px] bg-purple-50/40 text-purple-950">
                        NHẬN XÉT BUỔI 3 (GV1, GV2)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                    {filteredCommentScores.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center align-middle text-slate-400 text-xs italic">
                          Không tìm thấy nhận xét nào phù hợp với bộ lọc hiện tại
                        </td>
                      </tr>
                    ) : (
                      filteredCommentScores.map((item) => {
                        const s1 = getSessionCommentInfo(item.sessions?.[0]);
                        const s2 = getSessionCommentInfo(item.sessions?.[1]);
                        const s3 = getSessionCommentInfo(item.sessions?.[2]);

                        return (
                          <tr key={item.classId} className="hover:bg-slate-50/80 transition-colors align-middle">
                            {/* KHỐI */}
                            <td className="py-3.5 px-2.5 text-center align-middle">
                              <span
                                className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                                  item.grade === 10
                                    ? 'bg-blue-100 text-blue-800'
                                    : item.grade === 11
                                    ? 'bg-indigo-100 text-indigo-800'
                                    : 'bg-purple-100 text-purple-800'
                                }`}
                              >
                                Khối {item.grade}
                              </span>
                            </td>

                            {/* CHI ĐOÀN */}
                            <td className="py-3.5 px-3 text-center align-middle">
                              <button
                                type="button"
                                onClick={() => {
                                  if (onSelectClass) onSelectClass(item.classId);
                                }}
                                className="font-black text-sm text-[#00529C] hover:underline cursor-pointer text-center mx-auto block"
                              >
                                {item.className}
                              </button>
                            </td>

                            {/* NHẬN XÉT BUỔI 1 (GV1, GV2) */}
                            <td className="py-3.5 px-4 bg-blue-50/15 text-center align-middle">
                              {!s1.hasAnyComment ? (
                                <div className="text-slate-400 italic text-[11px] py-2 px-3 text-center bg-slate-50/70 rounded-xl border border-dashed border-slate-200 max-w-xs mx-auto">
                                  Chưa có nhận xét
                                </div>
                              ) : (
                                <div className="space-y-2 max-w-sm mx-auto text-left">
                                  {s1.t1Comment ? (
                                    <div className="bg-white p-2.5 rounded-xl border border-blue-200 shadow-2xs text-xs space-y-1">
                                      <div className="flex items-center justify-between gap-1">
                                        <span className="font-extrabold text-[10px] text-blue-900 uppercase tracking-wide flex items-center gap-1.5">
                                          <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                                          GV 1: {s1.t1Name}
                                        </span>
                                        {item.sessions?.[0]?.scoreTeacher1 !== undefined && (
                                          <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-100">
                                            {item.sessions[0].scoreTeacher1}đ
                                          </span>
                                        )}
                                      </div>
                                      <p className="text-slate-800 font-medium italic leading-relaxed pl-3 border-l-2 border-blue-300">
                                        "{s1.t1Comment}"
                                      </p>
                                    </div>
                                  ) : (
                                    <div className="text-[10px] text-slate-400 italic px-2 py-1 bg-slate-50/60 rounded-lg border border-slate-100 text-center">
                                      GV1 ({s1.t1Name}): Chưa có nhận xét
                                    </div>
                                  )}

                                  {s1.t2Comment ? (
                                    <div className="bg-white p-2.5 rounded-xl border border-indigo-200 shadow-2xs text-xs space-y-1">
                                      <div className="flex items-center justify-between gap-1">
                                        <span className="font-extrabold text-[10px] text-indigo-900 uppercase tracking-wide flex items-center gap-1.5">
                                          <span className="w-2 h-2 rounded-full bg-indigo-600"></span>
                                          GV 2: {s1.t2Name}
                                        </span>
                                        {item.sessions?.[0]?.scoreTeacher2 !== undefined && (
                                          <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-100">
                                            {item.sessions[0].scoreTeacher2}đ
                                          </span>
                                        )}
                                      </div>
                                      <p className="text-slate-800 font-medium italic leading-relaxed pl-3 border-l-2 border-indigo-300">
                                        "{s1.t2Comment}"
                                      </p>
                                    </div>
                                  ) : (
                                    <div className="text-[10px] text-slate-400 italic px-2 py-1 bg-slate-50/60 rounded-lg border border-slate-100 text-center">
                                      GV2 ({s1.t2Name}): Chưa có nhận xét
                                    </div>
                                  )}

                                  {s1.note && (
                                    <div className="text-[10px] text-amber-900 bg-amber-50/90 px-2 py-1 rounded-lg border border-amber-200 italic text-center">
                                      <strong>Ghi chú:</strong> {s1.note}
                                    </div>
                                  )}
                                </div>
                              )}
                            </td>

                            {/* NHẬN XÉT BUỔI 2 (GV1, GV2) */}
                            <td className="py-3.5 px-4 bg-indigo-50/15 text-center align-middle">
                              {!s2.hasAnyComment ? (
                                <div className="text-slate-400 italic text-[11px] py-2 px-3 text-center bg-slate-50/70 rounded-xl border border-dashed border-slate-200 max-w-xs mx-auto">
                                  Chưa có nhận xét
                                </div>
                              ) : (
                                <div className="space-y-2 max-w-sm mx-auto text-left">
                                  {s2.t1Comment ? (
                                    <div className="bg-white p-2.5 rounded-xl border border-blue-200 shadow-2xs text-xs space-y-1">
                                      <div className="flex items-center justify-between gap-1">
                                        <span className="font-extrabold text-[10px] text-blue-900 uppercase tracking-wide flex items-center gap-1.5">
                                          <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                                          GV 1: {s2.t1Name}
                                        </span>
                                        {item.sessions?.[1]?.scoreTeacher1 !== undefined && (
                                          <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-100">
                                            {item.sessions[1].scoreTeacher1}đ
                                          </span>
                                        )}
                                      </div>
                                      <p className="text-slate-800 font-medium italic leading-relaxed pl-3 border-l-2 border-blue-300">
                                        "{s2.t1Comment}"
                                      </p>
                                    </div>
                                  ) : (
                                    <div className="text-[10px] text-slate-400 italic px-2 py-1 bg-slate-50/60 rounded-lg border border-slate-100 text-center">
                                      GV1 ({s2.t1Name}): Chưa có nhận xét
                                    </div>
                                  )}

                                  {s2.t2Comment ? (
                                    <div className="bg-white p-2.5 rounded-xl border border-indigo-200 shadow-2xs text-xs space-y-1">
                                      <div className="flex items-center justify-between gap-1">
                                        <span className="font-extrabold text-[10px] text-indigo-900 uppercase tracking-wide flex items-center gap-1.5">
                                          <span className="w-2 h-2 rounded-full bg-indigo-600"></span>
                                          GV 2: {s2.t2Name}
                                        </span>
                                        {item.sessions?.[1]?.scoreTeacher2 !== undefined && (
                                          <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-100">
                                            {item.sessions[1].scoreTeacher2}đ
                                          </span>
                                        )}
                                      </div>
                                      <p className="text-slate-800 font-medium italic leading-relaxed pl-3 border-l-2 border-indigo-300">
                                        "{s2.t2Comment}"
                                      </p>
                                    </div>
                                  ) : (
                                    <div className="text-[10px] text-slate-400 italic px-2 py-1 bg-slate-50/60 rounded-lg border border-slate-100 text-center">
                                      GV2 ({s2.t2Name}): Chưa có nhận xét
                                    </div>
                                  )}

                                  {s2.note && (
                                    <div className="text-[10px] text-amber-900 bg-amber-50/90 px-2 py-1 rounded-lg border border-amber-200 italic text-center">
                                      <strong>Ghi chú:</strong> {s2.note}
                                    </div>
                                  )}
                                </div>
                              )}
                            </td>

                            {/* NHẬN XÉT BUỔI 3 (GV1, GV2) */}
                            <td className="py-3.5 px-4 bg-purple-50/15 text-center align-middle">
                              {!s3.hasAnyComment ? (
                                <div className="text-slate-400 italic text-[11px] py-2 px-3 text-center bg-slate-50/70 rounded-xl border border-dashed border-slate-200 max-w-xs mx-auto">
                                  Chưa có nhận xét
                                </div>
                              ) : (
                                <div className="space-y-2 max-w-sm mx-auto text-left">
                                  {s3.t1Comment ? (
                                    <div className="bg-white p-2.5 rounded-xl border border-blue-200 shadow-2xs text-xs space-y-1">
                                      <div className="flex items-center justify-between gap-1">
                                        <span className="font-extrabold text-[10px] text-blue-900 uppercase tracking-wide flex items-center gap-1.5">
                                          <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                                          GV 1: {s3.t1Name}
                                        </span>
                                        {item.sessions?.[2]?.scoreTeacher1 !== undefined && (
                                          <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-100">
                                            {item.sessions[2].scoreTeacher1}đ
                                          </span>
                                        )}
                                      </div>
                                      <p className="text-slate-800 font-medium italic leading-relaxed pl-3 border-l-2 border-blue-300">
                                        "{s3.t1Comment}"
                                      </p>
                                    </div>
                                  ) : (
                                    <div className="text-[10px] text-slate-400 italic px-2 py-1 bg-slate-50/60 rounded-lg border border-slate-100 text-center">
                                      GV1 ({s3.t1Name}): Chưa có nhận xét
                                    </div>
                                  )}

                                  {s3.t2Comment ? (
                                    <div className="bg-white p-2.5 rounded-xl border border-indigo-200 shadow-2xs text-xs space-y-1">
                                      <div className="flex items-center justify-between gap-1">
                                        <span className="font-extrabold text-[10px] text-indigo-900 uppercase tracking-wide flex items-center gap-1.5">
                                          <span className="w-2 h-2 rounded-full bg-indigo-600"></span>
                                          GV 2: {s3.t2Name}
                                        </span>
                                        {item.sessions?.[2]?.scoreTeacher2 !== undefined && (
                                          <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-100">
                                            {item.sessions[2].scoreTeacher2}đ
                                          </span>
                                        )}
                                      </div>
                                      <p className="text-slate-800 font-medium italic leading-relaxed pl-3 border-l-2 border-indigo-300">
                                        "{s3.t2Comment}"
                                      </p>
                                    </div>
                                  ) : (
                                    <div className="text-[10px] text-slate-400 italic px-2 py-1 bg-slate-50/60 rounded-lg border border-slate-100 text-center">
                                      GV2 ({s3.t2Name}): Chưa có nhận xét
                                    </div>
                                  )}

                                  {s3.note && (
                                    <div className="text-[10px] text-amber-900 bg-amber-50/90 px-2 py-1 rounded-lg border border-amber-200 italic text-center">
                                      <strong>Ghi chú:</strong> {s3.note}
                                    </div>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )
      ) : activeWeeks.length === 0 ? (
          <div className="bg-white rounded-3xl p-12 text-center border border-slate-200 shadow-sm max-w-2xl mx-auto my-8 space-y-3">
            <div className="w-14 h-14 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center mx-auto border border-amber-200">
              <AlertCircle className="w-7 h-7" />
            </div>
            <h3 className="text-lg font-bold text-slate-800">
              Chưa có dữ liệu thống kê tự học trong {activeTab === 'hk1' ? 'Học kì I' : activeTab === 'hk2' ? 'Học kì II' : 'Cả năm học'}
            </h3>
            <p className="text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
              Danh sách tuần học hoặc điểm chấm thi đua tự học hiện chưa có dữ liệu ghi nhận. Khi có điểm tự học được cập nhật theo tuần, hệ thống sẽ tự động tổng hợp bảng thống kê và xếp hạng tại đây.
            </p>
          </div>
        ) : (
          /* 2. STATISTICS REPORT TABLE (OFFICIAL ADMINISTRATIVE A4 LANDSCAPE FORMAT) */
          <div className="space-y-6">
            <div
              id="printable-self-study-stats"
              className="w-full bg-white p-2 sm:p-4 text-slate-900 font-sans border border-slate-200/90 rounded-2xl shadow-xs"
              style={{
                fontFamily: "'Segoe UI', -apple-system, BlinkMacSystemFont, 'Roboto', 'Times New Roman', serif",
              }}
            >
              {/* Official Administrative Header (School Name + National Motto) */}
              <div className="flex justify-between items-start text-xs font-bold leading-tight pb-2 border-b border-slate-300">
                <div className="text-center w-72">
                  <div className="uppercase tracking-tight text-slate-900 text-[11px] xl:text-[11.5px] font-bold">
                    {schoolInfo?.unitName || 'TRƯỜNG THPT NGUYỄN QUANG DIÊU'}
                  </div>
                  <div className="font-black uppercase tracking-tight text-slate-900 text-[11px] xl:text-[11.5px] mt-0.5">
                    BAN QUẢN LÝ TỰ HỌC
                  </div>
                  <div className="w-28 h-[1px] bg-slate-800 mx-auto mt-1"></div>
                </div>

                <div className="text-center w-80">
                  <div className="font-black uppercase tracking-tight text-slate-900 text-[11px] xl:text-[11.5px]">
                    CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
                  </div>
                  <div className="font-bold text-slate-900 text-[11px] xl:text-[11.5px] mt-0.5">
                    Độc lập - Tự do - Hạnh phúc
                  </div>
                  <div className="w-36 h-[1px] bg-slate-800 mx-auto mt-1"></div>
                </div>
              </div>

              {/* Document Title */}
              <div className="text-center my-2.5">
                <h1 className="text-base sm:text-lg lg:text-xl font-black uppercase tracking-tight text-[#00529C]">
                  BẢNG THỐNG KÊ KẾT QUẢ TỰ HỌC{' '}
                  {activeTab === 'hk1'
                    ? 'HỌC KÌ I'
                    : activeTab === 'hk2'
                    ? 'HỌC KÌ II'
                    : 'CẢ NĂM HỌC'}{' '}
                  - NĂM HỌC {schoolInfo?.academicYear || '2025 - 2026'}
                </h1>
                <p className="text-[10.5px] sm:text-[11px] italic font-medium text-slate-600 mt-0.5">
                  (Tính điểm các tuần thực tế có số liệu: Tuần {activeWeeks[0]} đến Tuần {activeWeeks[activeWeeks.length - 1]} • Tổng cộng {activeWeeks.length} tuần thi đua)
                </p>
              </div>

              {/* Official Report Table */}
              <div className="w-full overflow-x-auto my-2">
                <table className="w-full border-collapse border border-slate-700 text-center text-[9.5px] xl:text-[10px] leading-tight">
                  <thead>
                    <tr className="font-bold bg-slate-100 text-slate-900 text-[10px] xl:text-[10.5px]">
                      <th
                        rowSpan={2}
                        colSpan={2}
                        className="border border-slate-700 p-1 uppercase w-16 sm:w-20 font-black"
                      >
                        LỚP / TUẦN
                      </th>
                      <th
                        colSpan={activeWeeks.length}
                        className="border border-slate-700 p-1 uppercase font-black tracking-wider text-[#00529C]"
                      >
                        {activeTab === 'hk1'
                          ? 'HỌC KÌ I'
                          : activeTab === 'hk2'
                          ? 'HỌC KÌ II'
                          : 'CẢ NĂM HỌC'}
                      </th>
                      <th
                        rowSpan={2}
                        className="border border-slate-700 p-1 uppercase w-12 sm:w-14 font-black text-[#00529C]"
                      >
                        TB
                      </th>
                      <th rowSpan={2} className="border border-slate-700 p-1 uppercase w-10 sm:w-12 font-black">
                        HẠNG
                      </th>
                    </tr>
                    <tr className="font-bold bg-slate-100 text-slate-800 text-[9.5px] xl:text-[10px]">
                      {activeWeeks.map((wNum) => (
                        <th key={wNum} className="border border-slate-700 p-0.5 xl:p-1 font-bold">
                          {wNum}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {/* === KHỐI 10 SECTION === */}
                    {grade10Stats.map((item, idx) => (
                      <tr
                        key={item.classId}
                        className={item.rank === 1 ? 'bg-amber-50/60 font-bold' : idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/40'}
                      >
                        {idx === 0 && (
                          <td
                            rowSpan={grade10Stats.length}
                            className="border border-slate-700 p-0.5 font-black text-center text-[10px] xl:text-[11px] w-8 bg-blue-50/70 text-blue-900"
                          >
                            <div className="font-bold text-[9px] text-blue-700">Khối</div>
                            <div className="font-black text-xs sm:text-sm text-blue-900">10</div>
                          </td>
                        )}
                        <td className="border border-slate-700 p-0.5 xl:p-1 font-bold text-center text-[10px] xl:text-[10.5px] text-slate-900">
                          {item.className}
                        </td>
                        {activeWeeks.map((wNum) => {
                          const isExempt = item.weeklyExemptMap[wNum];
                          const sc = item.weeklyAvgScores[wNum];
                          return (
                            <td key={wNum} className="border border-slate-700 p-0.5 xl:p-1 font-mono text-[9px] xl:text-[10px]">
                              {isExempt ? (
                                <span className="font-bold text-amber-700 bg-amber-50 px-1 py-0.5 rounded">Miễn</span>
                              ) : sc !== undefined ? (
                                sc.toFixed(1)
                              ) : (
                                '-'
                              )}
                            </td>
                          );
                        })}
                        <td className="border border-slate-700 p-0.5 xl:p-1 font-mono font-black text-[#00529C] bg-blue-50/40 text-[9.5px] xl:text-[10.5px]">
                          {item.periodAverage > 0 ? item.periodAverage.toFixed(2) : '-'}
                        </td>
                        <td className="border border-slate-700 p-0.5 xl:p-1 font-black text-slate-900 text-[10px] xl:text-[10.5px]">
                          {item.rank > 0 ? item.rank : '-'}
                        </td>
                      </tr>
                    ))}
                    {/* Nhất Khối 10 summary row */}
                    <tr className="bg-amber-100/80 font-black text-amber-950 text-[9.5px] xl:text-[10px]">
                      <td colSpan={2} className="border border-slate-700 p-0.5 xl:p-1 text-left font-black">
                        🚩 NHẤT KHỐI 10
                      </td>
                      {activeWeeks.map((wNum) => {
                        const flagged = weeklyFlagSchedule.find((s) => s.week === wNum)?.k10;
                        const tops = topGradePerWeek[wNum]?.k10 || [];
                        const isTieNoFlag = (!flagged || flagged.length === 0) && tops.length > 1;
                        const leadNames = flagged && flagged.length > 0 ? flagged.join(', ') : isTieNoFlag ? 'Không cờ' : '-';
                        return (
                          <td
                            key={wNum}
                            className={`border border-slate-700 p-0.5 xl:p-1 ${
                              isTieNoFlag ? 'font-bold italic text-slate-500' : 'font-black text-amber-950'
                            }`}
                            title={isTieNoFlag ? `Đồng hạng 1 (${tops.join(', ')}) — Admin không tích chọn nên tuần này không trao cờ` : undefined}
                          >
                            {leadNames}
                          </td>
                        );
                      })}
                      <td colSpan={2} className="border border-slate-700 p-0.5 xl:p-1 font-black text-center bg-amber-200/80 text-amber-950">
                        {topClassK10} (Nhất K10)
                      </td>
                    </tr>

                    {/* === KHỐI 11 SECTION === */}
                    {grade11Stats.map((item, idx) => (
                      <tr
                        key={item.classId}
                        className={item.rank === 1 ? 'bg-indigo-50/60 font-bold' : idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/40'}
                      >
                        {idx === 0 && (
                          <td
                            rowSpan={grade11Stats.length}
                            className="border border-slate-700 p-0.5 font-black text-center text-[10px] xl:text-[11px] w-8 bg-indigo-50/70 text-indigo-900"
                          >
                            <div className="font-bold text-[9px] text-indigo-700">Khối</div>
                            <div className="font-black text-xs sm:text-sm text-indigo-900">11</div>
                          </td>
                        )}
                        <td className="border border-slate-700 p-0.5 xl:p-1 font-bold text-center text-[10px] xl:text-[10.5px] text-slate-900">
                          {item.className}
                        </td>
                        {activeWeeks.map((wNum) => {
                          const isExempt = item.weeklyExemptMap[wNum];
                          const sc = item.weeklyAvgScores[wNum];
                          return (
                            <td key={wNum} className="border border-slate-700 p-0.5 xl:p-1 font-mono text-[9px] xl:text-[10px]">
                              {isExempt ? (
                                <span className="font-bold text-amber-700 bg-amber-50 px-1 py-0.5 rounded">Miễn</span>
                              ) : sc !== undefined ? (
                                sc.toFixed(1)
                              ) : (
                                '-'
                              )}
                            </td>
                          );
                        })}
                        <td className="border border-slate-700 p-0.5 xl:p-1 font-mono font-black text-indigo-900 bg-indigo-50/40 text-[9.5px] xl:text-[10.5px]">
                          {item.periodAverage > 0 ? item.periodAverage.toFixed(2) : '-'}
                        </td>
                        <td className="border border-slate-700 p-0.5 xl:p-1 font-black text-slate-900 text-[10px] xl:text-[10.5px]">
                          {item.rank > 0 ? item.rank : '-'}
                        </td>
                      </tr>
                    ))}
                    {/* Nhất Khối 11 summary row */}
                    <tr className="bg-indigo-100/80 font-black text-indigo-950 text-[9.5px] xl:text-[10px]">
                      <td colSpan={2} className="border border-slate-700 p-0.5 xl:p-1 text-left font-black">
                        🚩 NHẤT KHỐI 11
                      </td>
                      {activeWeeks.map((wNum) => {
                        const flagged = weeklyFlagSchedule.find((s) => s.week === wNum)?.k11;
                        const tops = topGradePerWeek[wNum]?.k11 || [];
                        const isTieNoFlag = (!flagged || flagged.length === 0) && tops.length > 1;
                        const leadNames = flagged && flagged.length > 0 ? flagged.join(', ') : isTieNoFlag ? 'Không cờ' : '-';
                        return (
                          <td
                            key={wNum}
                            className={`border border-slate-700 p-0.5 xl:p-1 ${
                              isTieNoFlag ? 'font-bold italic text-slate-500' : 'font-black text-indigo-950'
                            }`}
                            title={isTieNoFlag ? `Đồng hạng 1 (${tops.join(', ')}) — Admin không tích chọn nên tuần này không trao cờ` : undefined}
                          >
                            {leadNames}
                          </td>
                        );
                      })}
                      <td colSpan={2} className="border border-slate-700 p-0.5 xl:p-1 font-black text-center bg-indigo-200/80 text-indigo-950">
                        {topClassK11} (Nhất K11)
                      </td>
                    </tr>

                    {/* === KHỐI 12 SECTION === */}
                    {grade12Stats.map((item, idx) => (
                      <tr
                        key={item.classId}
                        className={item.rank === 1 ? 'bg-purple-50/60 font-bold' : idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/40'}
                      >
                        {idx === 0 && (
                          <td
                            rowSpan={grade12Stats.length}
                            className="border border-slate-700 p-0.5 font-black text-center text-[10px] xl:text-[11px] w-8 bg-purple-50/70 text-purple-900"
                          >
                            <div className="font-bold text-[9px] text-purple-700">Khối</div>
                            <div className="font-black text-xs sm:text-sm text-purple-900">12</div>
                          </td>
                        )}
                        <td className="border border-slate-700 p-0.5 xl:p-1 font-bold text-center text-[10px] xl:text-[10.5px] text-slate-900">
                          {item.className}
                        </td>
                        {activeWeeks.map((wNum) => {
                          const isExempt = item.weeklyExemptMap[wNum];
                          const sc = item.weeklyAvgScores[wNum];
                          return (
                            <td key={wNum} className="border border-slate-700 p-0.5 xl:p-1 font-mono text-[9px] xl:text-[10px]">
                              {isExempt ? (
                                <span className="font-bold text-amber-700 bg-amber-50 px-1 py-0.5 rounded">Miễn</span>
                              ) : sc !== undefined ? (
                                sc.toFixed(1)
                              ) : (
                                '-'
                              )}
                            </td>
                          );
                        })}
                        <td className="border border-slate-700 p-0.5 xl:p-1 font-mono font-black text-purple-900 bg-purple-50/40 text-[9.5px] xl:text-[10.5px]">
                          {item.periodAverage > 0 ? item.periodAverage.toFixed(2) : '-'}
                        </td>
                        <td className="border border-slate-700 p-0.5 xl:p-1 font-black text-slate-900 text-[10px] xl:text-[10.5px]">
                          {item.rank > 0 ? item.rank : '-'}
                        </td>
                      </tr>
                    ))}
                    {/* Nhất Khối 12 summary row */}
                    <tr className="bg-purple-100/80 font-black text-purple-950 text-[9.5px] xl:text-[10px]">
                      <td colSpan={2} className="border border-slate-700 p-0.5 xl:p-1 text-left font-black">
                        🚩 NHẤT KHỐI 12
                      </td>
                      {activeWeeks.map((wNum) => {
                        const flagged = weeklyFlagSchedule.find((s) => s.week === wNum)?.k12;
                        const tops = topGradePerWeek[wNum]?.k12 || [];
                        const isTieNoFlag = (!flagged || flagged.length === 0) && tops.length > 1;
                        const leadNames = flagged && flagged.length > 0 ? flagged.join(', ') : isTieNoFlag ? 'Không cờ' : '-';
                        return (
                          <td
                            key={wNum}
                            className={`border border-slate-700 p-0.5 xl:p-1 ${
                              isTieNoFlag ? 'font-bold italic text-slate-500' : 'font-black text-purple-950'
                            }`}
                            title={isTieNoFlag ? `Đồng hạng 1 (${tops.join(', ')}) — Admin không tích chọn nên tuần này không trao cờ` : undefined}
                          >
                            {leadNames}
                          </td>
                        );
                      })}
                      <td colSpan={2} className="border border-slate-700 p-0.5 xl:p-1 font-black text-center bg-purple-200/80 text-purple-950">
                        {topClassK12} (Nhất K12)
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Official Report Notes & Signatures Block */}
              <div className="grid grid-cols-2 gap-6 pt-3 text-[10.5px] xl:text-[11px] leading-tight">
                {/* Notes */}
                <div className="border border-slate-300 bg-slate-50/70 p-3 rounded-xl text-slate-700 space-y-1">
                  <div className="font-black text-slate-900 uppercase text-[10.5px]">
                    Ghi chú kết quả thi đua tự học:
                  </div>
                  <div>• Dẫn đầu Khối 10: <strong className="text-[#00529C]">{topClassK10}</strong> {grade10Stats[0]?.periodAverage > 0 ? `(${grade10Stats[0].periodAverage.toFixed(2)}đ)` : ''}</div>
                  <div>• Dẫn đầu Khối 11: <strong className="text-indigo-900">{topClassK11}</strong> {grade11Stats[0]?.periodAverage > 0 ? `(${grade11Stats[0].periodAverage.toFixed(2)}đ)` : ''}</div>
                  <div>• Dẫn đầu Khối 12: <strong className="text-purple-900">{topClassK12}</strong> {grade12Stats[0]?.periodAverage > 0 ? `(${grade12Stats[0].periodAverage.toFixed(2)}đ)` : ''}</div>
                  <div className="text-[10px] text-slate-500 italic pt-0.5">
                    * Điểm tự học tính theo thang 100đ/buổi, tổng hợp từ 2 GV chấm độc lập theo từng khối. Nếu nhiều lớp đồng hạng nhất trong tuần mà Admin không tích chọn lớp nhận cờ thì tuần đó không trao cờ.
                  </div>
                </div>

                {/* Signatures (Căn giữa tất cả các nội dung theo yêu cầu) */}
                <div className="flex flex-col items-center justify-center text-center space-y-0.5 pr-2">
                  <div className="italic text-slate-600 text-[10.5px]">
                    Tân An, {formatStatsDate(periodEndDate)}
                  </div>
                  <div className="font-black text-slate-900 uppercase text-[11px]">
                    TM. BAN QUẢN LÝ TỰ HỌC
                  </div>
                  <div className="font-bold text-slate-800 text-[10.5px] uppercase">
                    PHÓ TRƯỞNG BAN
                  </div>
                  <div className="text-[10px] text-slate-400 italic py-2.5">(Đã ký)</div>
                  <div className="font-black text-slate-900 text-[11px] uppercase">
                    {schoolInfo?.adminPosition || 'BÍ THƯ ĐOÀN TRƯỜNG'}
                  </div>
                  <div className="font-bold text-[#00529C] text-xs">
                    {schoolInfo?.adminFullName || 'Nguyễn Phúc Nguyên'}
                  </div>
                </div>
              </div>
            </div>

            {/* BỔ SUNG THÊM CÁC HỘP BÊN DƯỚI BẢNG THỐNG KÊ (Yêu cầu 3 & 4) */}
            <div className="space-y-6 pt-2">
              {/* HỘP 1: CHI ĐOÀN DẪN ĐẦU HỌC KỲ */}
              <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-4">
                <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100">
                  <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center font-black">
                    <Trophy className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-900 uppercase tracking-tight">
                      CHI ĐOÀN HẠNG NHẤT {activeTab === 'hk1' ? 'HỌC KÌ I' : activeTab === 'hk2' ? 'HỌC KÌ II' : 'CẢ NĂM HỌC'}
                    </h3>
                    <p className="text-xs text-slate-500 font-medium">
                      Tổng kết điểm trung bình tự học cao nhất theo từng khối lớp
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Dẫn đầu Khối 10 */}
                  <div className="bg-gradient-to-br from-blue-50 to-blue-100/70 p-4 rounded-2xl border border-blue-200 flex items-center justify-between shadow-2xs">
                    <div>
                      <div className="text-[11px] font-black text-blue-700 uppercase">🏆 HẠNG NHẤT KHỐI 10</div>
                      <div className="text-2xl font-black text-[#00529C] mt-1">{topClassK10}</div>
                      <div className="text-xs text-blue-900 font-semibold mt-1">
                        Điểm TB: <strong>{grade10Stats[0]?.periodAverage > 0 ? grade10Stats[0].periodAverage.toFixed(2) : '—'}</strong> {grade10Stats[0]?.periodAverage > 0 ? 'đ' : ''}
                      </div>
                      <div className="text-[11px] text-blue-700 font-medium mt-0.5">
                        Số lần nhận cờ: <strong>{flagTalliesByGrade.k10.find((c) => c.className === topClassK10)?.flagCount || 0}</strong> lần
                      </div>
                    </div>
                    <div className="w-12 h-12 rounded-2xl bg-[#00529C] text-white flex items-center justify-center font-black text-lg shadow-xs">
                      10
                    </div>
                  </div>

                  {/* Dẫn đầu Khối 11 */}
                  <div className="bg-gradient-to-br from-indigo-50 to-indigo-100/70 p-4 rounded-2xl border border-indigo-200 flex items-center justify-between shadow-2xs">
                    <div>
                      <div className="text-[11px] font-black text-indigo-700 uppercase">🏆 HẠNG NHẤT KHỐI 11</div>
                      <div className="text-2xl font-black text-indigo-900 mt-1">{topClassK11}</div>
                      <div className="text-xs text-indigo-900 font-semibold mt-1">
                        Điểm TB: <strong>{grade11Stats[0]?.periodAverage > 0 ? grade11Stats[0].periodAverage.toFixed(2) : '—'}</strong> {grade11Stats[0]?.periodAverage > 0 ? 'đ' : ''}
                      </div>
                      <div className="text-[11px] text-indigo-700 font-medium mt-0.5">
                        Số lần nhận cờ: <strong>{flagTalliesByGrade.k11.find((c) => c.className === topClassK11)?.flagCount || 0}</strong> lần
                      </div>
                    </div>
                    <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center font-black text-lg shadow-xs">
                      11
                    </div>
                  </div>

                  {/* Dẫn đầu Khối 12 */}
                  <div className="bg-gradient-to-br from-purple-50 to-purple-100/70 p-4 rounded-2xl border border-purple-200 flex items-center justify-between shadow-2xs">
                    <div>
                      <div className="text-[11px] font-black text-purple-700 uppercase">🏆 HẠNG NHẤT KHỐI 12</div>
                      <div className="text-2xl font-black text-purple-900 mt-1">{topClassK12}</div>
                      <div className="text-xs text-purple-900 font-semibold mt-1">
                        Điểm TB: <strong>{grade12Stats[0]?.periodAverage > 0 ? grade12Stats[0].periodAverage.toFixed(2) : '—'}</strong> {grade12Stats[0]?.periodAverage > 0 ? 'đ' : ''}
                      </div>
                      <div className="text-[11px] text-purple-700 font-medium mt-0.5">
                        Số lần nhận cờ: <strong>{flagTalliesByGrade.k12.find((c) => c.className === topClassK12)?.flagCount || 0}</strong> lần
                      </div>
                    </div>
                    <div className="w-12 h-12 rounded-2xl bg-purple-600 text-white flex items-center justify-center font-black text-lg shadow-xs">
                      12
                    </div>
                  </div>
                </div>
              </div>

              {/* HỘP 2: TỔNG HỢP SỐ LẦN NHẬN CỜ TRONG HK.. */}
              <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-4">
                <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100">
                  <div className="w-8 h-8 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center font-black">
                    <Flag className="w-5 h-5 fill-rose-600" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-900 uppercase tracking-tight">
                      THỐNG KÊ SỐ LẦN NHẬN CỜ TRONG {activeTab === 'hk1' ? 'HỌC KÌ I' : activeTab === 'hk2' ? 'HỌC KÌ II' : 'CẢ NĂM HỌC'}
                    </h3>
                    <p className="text-xs text-slate-500 font-medium">
                      Thống kê tổng số lần các chi đoàn được vinh danh trao cờ thi đua tự học
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Bảng nhận cờ Khối 10 */}
                  <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200">
                    <div className="text-xs font-black text-blue-900 uppercase pb-2 border-b border-slate-200 mb-2 flex items-center justify-between">
                      <span>Khối 10</span>
                      <span className="text-[11px] font-bold text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full">
                        {flagTalliesByGrade.k10.filter((c) => c.flagCount > 0).length} lớp nhận cờ
                      </span>
                    </div>
                    <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                      {flagTalliesByGrade.k10.map((c) => (
                        <div
                          key={c.classId}
                          className={`flex items-center justify-between p-2 rounded-xl text-xs transition-colors ${
                            c.flagCount > 0
                              ? 'bg-white border border-rose-200 shadow-2xs font-semibold'
                              : 'bg-white/60 text-slate-500 border border-slate-100'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-extrabold text-[#00529C]">{c.className}</span>
                            {c.flaggedWeeks.length > 0 && (
                              <span className="text-[10px] text-slate-400 font-normal">
                                (Tuần {c.flaggedWeeks.join(', ')})
                              </span>
                            )}
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-md font-black text-xs ${
                              c.flagCount > 0
                                ? 'bg-rose-600 text-white'
                                : 'bg-slate-100 text-slate-400'
                            }`}
                          >
                            🚩 {c.flagCount} lần
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Bảng nhận cờ Khối 11 */}
                  <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200">
                    <div className="text-xs font-black text-indigo-900 uppercase pb-2 border-b border-slate-200 mb-2 flex items-center justify-between">
                      <span>Khối 11</span>
                      <span className="text-[11px] font-bold text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-full">
                        {flagTalliesByGrade.k11.filter((c) => c.flagCount > 0).length} lớp có cờ
                      </span>
                    </div>
                    <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                      {flagTalliesByGrade.k11.map((c) => (
                        <div
                          key={c.classId}
                          className={`flex items-center justify-between p-2 rounded-xl text-xs transition-colors ${
                            c.flagCount > 0
                              ? 'bg-white border border-rose-200 shadow-2xs font-semibold'
                              : 'bg-white/60 text-slate-500 border border-slate-100'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-extrabold text-indigo-900">{c.className}</span>
                            {c.flaggedWeeks.length > 0 && (
                              <span className="text-[10px] text-slate-400 font-normal">
                                (Tuần {c.flaggedWeeks.join(', ')})
                              </span>
                            )}
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-md font-black text-xs ${
                              c.flagCount > 0
                                ? 'bg-rose-600 text-white'
                                : 'bg-slate-100 text-slate-400'
                            }`}
                          >
                            🚩 {c.flagCount} lần
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Bảng nhận cờ Khối 12 */}
                  <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200">
                    <div className="text-xs font-black text-purple-900 uppercase pb-2 border-b border-slate-200 mb-2 flex items-center justify-between">
                      <span>Khối 12</span>
                      <span className="text-[11px] font-bold text-purple-700 bg-purple-100 px-2 py-0.5 rounded-full">
                        {flagTalliesByGrade.k12.filter((c) => c.flagCount > 0).length} lớp có cờ
                      </span>
                    </div>
                    <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                      {flagTalliesByGrade.k12.map((c) => (
                        <div
                          key={c.classId}
                          className={`flex items-center justify-between p-2 rounded-xl text-xs transition-colors ${
                            c.flagCount > 0
                              ? 'bg-white border border-rose-200 shadow-2xs font-semibold'
                              : 'bg-white/60 text-slate-500 border border-slate-100'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-extrabold text-purple-900">{c.className}</span>
                            {c.flaggedWeeks.length > 0 && (
                              <span className="text-[10px] text-slate-400 font-normal">
                                (Tuần {c.flaggedWeeks.join(', ')})
                              </span>
                            )}
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-md font-black text-xs ${
                              c.flagCount > 0
                                ? 'bg-rose-600 text-white'
                                : 'bg-slate-100 text-slate-400'
                            }`}
                          >
                            🚩 {c.flagCount} lần
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* HỘP 3: CHÚ THÍCH CÁC LỚP NHẬN CỜ THEO TỪNG TUẦN THI ĐUA */}
              <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-4">
                <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100">
                  <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center font-black">
                    <Calendar className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-900 uppercase tracking-tight">
                      CHÚ THÍCH CÁC LỚP NHẬN CỜ THEO TỪNG TUẦN THI ĐUA
                    </h3>
                    <p className="text-xs text-slate-500 font-medium">
                      Danh sách chi tiết các chi đoàn được nhận cờ thi đua tự học qua các tuần học
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-800 font-black border-y border-slate-200 uppercase text-[11px]">
                        <th className="py-2.5 px-3 w-28 text-center">TUẦN</th>
                        <th className="py-2.5 px-4 text-blue-900">KHỐI 10 NHẬN CỜ</th>
                        <th className="py-2.5 px-4 text-indigo-900">KHỐI 11 NHẬN CỜ</th>
                        <th className="py-2.5 px-4 text-purple-900">KHỐI 12 NHẬN CỜ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                      {weeklyFlagSchedule.map((item) => (
                        <tr key={item.week} className="hover:bg-slate-50 transition-colors">
                          <td className="py-2.5 px-3 text-center font-black text-slate-900 bg-slate-50/50">
                            Tuần {item.week}
                          </td>
                          <td className="py-2.5 px-4">
                            {item.k10.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5">
                                {item.k10.map((name, i) => (
                                  <span
                                    key={i}
                                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-900 font-black text-xs"
                                  >
                                    🚩 {name}
                                  </span>
                                ))}
                              </div>
                            ) : (topGradePerWeek[item.week]?.k10?.length || 0) > 1 ? (
                              <span className="text-amber-700 italic text-[11px] font-semibold">
                                Không trao cờ (Đồng hạng 1: {topGradePerWeek[item.week].k10.join(', ')})
                              </span>
                            ) : (
                              <span className="text-slate-400 italic text-[11px]">Không trao cờ</span>
                            )}
                          </td>
                          <td className="py-2.5 px-4">
                            {item.k11.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5">
                                {item.k11.map((name, i) => (
                                  <span
                                    key={i}
                                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-900 font-black text-xs"
                                  >
                                    🚩 {name}
                                  </span>
                                ))}
                              </div>
                            ) : (topGradePerWeek[item.week]?.k11?.length || 0) > 1 ? (
                              <span className="text-amber-700 italic text-[11px] font-semibold">
                                Không trao cờ (Đồng hạng 1: {topGradePerWeek[item.week].k11.join(', ')})
                              </span>
                            ) : (
                              <span className="text-slate-400 italic text-[11px]">Không trao cờ</span>
                            )}
                          </td>
                          <td className="py-2.5 px-4">
                            {item.k12.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5">
                                {item.k12.map((name, i) => (
                                  <span
                                    key={i}
                                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-purple-50 border border-purple-200 text-purple-900 font-black text-xs"
                                  >
                                    🚩 {name}
                                  </span>
                                ))}
                              </div>
                            ) : (topGradePerWeek[item.week]?.k12?.length || 0) > 1 ? (
                              <span className="text-amber-700 italic text-[11px] font-semibold">
                                Không trao cờ (Đồng hạng 1: {topGradePerWeek[item.week].k12.join(', ')})
                              </span>
                            ) : (
                              <span className="text-slate-400 italic text-[11px]">Không trao cờ</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Footer Signature Box for Printing Weekly Result */}
        {activeTab === 'weekly' && (
          <div className="hidden print:grid grid-cols-3 gap-6 pt-10 text-center text-xs">
            <div>
              <div className="font-bold uppercase text-slate-700">NGƯỜI LẬP BẢNG</div>
              <div className="text-[10px] text-slate-400 italic mb-12">(Ký, ghi rõ họ tên)</div>
              <div className="font-bold text-slate-800">{user?.fullName || 'Giáo viên phụ trách'}</div>
            </div>
            <div>
              <div className="font-bold uppercase text-slate-700">BCH ĐOÀN TRƯỜNG</div>
              <div className="text-[10px] text-slate-400 italic mb-12">(Ký, ghi rõ họ tên)</div>
              <div className="font-bold text-slate-800">Bí thư Đoàn</div>
            </div>
            <div>
              <div className="font-bold uppercase text-slate-700">BAN GIÁM HIỆU DUYỆT</div>
              <div className="text-[10px] text-slate-400 italic mb-12">(Ký, đóng dấu)</div>
              <div className="font-bold text-slate-800">Hiệu trưởng</div>
            </div>
          </div>
        )}
      </div>

      {/* DETAIL MODAL: Xem chi tiết rõ ràng Điểm GV1, Điểm GV2 và Điểm Trung Bình từng buổi */}
      {isDetailModalOpen && detailItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-3xl w-full shadow-2xl border border-slate-200 text-slate-800 space-y-5 animate-in zoom-in-95 duration-150 relative max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setIsDetailModalOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-all cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-blue-100 text-[#00529C] flex items-center justify-center shadow-xs">
                <GraduationCap className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-black text-[#00529C] uppercase">
                  Bảng Chi Tiết Điểm Tự Học Chi đoàn {detailItem.className}
                </h3>
                <p className="text-xs text-slate-500 font-medium">
                  Tuần {selectedWeek} • Khối {detailItem.grade} • Điểm TB cả tuần:{' '}
                  <strong className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                    {detailItem.score?.toFixed(2)} / 100đ
                  </strong>
                </p>
              </div>
            </div>

            {/* Sessions Detailed Breakdown Cards */}
            <div className="space-y-4">
              {detailItem.sessions?.map((sess, idx) => {
                const sScores = getSessionScores(sess);
                const t1 = sess.teacher1Score;
                const t2 = sess.teacher2Score;
                const t1Name = sess.teacher1Name || sess.teacher1 || t1?.teacherName || t1?.teacherUsername || 'Giáo viên 1';
                const t2Name = sess.teacher2Name || sess.teacher2 || t2?.teacherName || t2?.teacherUsername || 'Giáo viên 2';
                const isExempt = Boolean(sess.isExempt);

                return (
                  <div key={idx} className={`rounded-2xl p-4 sm:p-5 border space-y-4 ${
                    isExempt ? 'bg-amber-50/50 border-amber-200' : 'bg-slate-50 border-slate-200'
                  }`}>
                    {/* Header with Live Average Formula */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-200 pb-3 gap-2">
                      <div className="flex items-center gap-2">
                        <span className={`w-7 h-7 rounded-full text-white flex items-center justify-center font-black text-xs ${
                          isExempt ? 'bg-amber-600' : 'bg-[#00529C]'
                        }`}>
                          {sess.sessionNumber || idx + 1}
                        </span>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-extrabold text-sm text-slate-900 block">
                              {sess.sessionName || `Buổi ${idx + 1}`}
                            </span>
                            {isExempt && (
                              <span className="px-2 py-0.5 rounded-md bg-amber-200 text-amber-900 font-bold text-[10px]">
                                Không tổ chức (Miễn chấm)
                              </span>
                            )}
                          </div>
                          {sess.dayOfWeek && (
                            <span className="text-[11px] text-slate-500 font-bold">{sess.dayOfWeek}</span>
                          )}
                        </div>
                      </div>

                      {/* Average Result Ribbon */}
                      {isExempt ? (
                        <div className="flex items-center gap-2 bg-amber-100/80 px-3.5 py-1.5 rounded-xl border border-amber-300 text-amber-900">
                          <span className="text-xs font-black">🚫 Không tính điểm thi đua</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 bg-gradient-to-r from-blue-50 to-indigo-50 px-3.5 py-1.5 rounded-xl border border-blue-200">
                          <Calculator className="w-4 h-4 text-[#00529C]" />
                          <span className="text-xs text-slate-600 font-semibold">Điểm buổi (TB):</span>
                          <span className="font-black text-base text-[#00529C]">
                            {sScores.sessionAvg.toFixed(2)} đ
                          </span>
                          <span className="text-[10px] text-slate-500 font-medium hidden sm:inline">
                            ( = ({sScores.scoreGV1} + {sScores.scoreGV2}) / 2 )
                          </span>
                        </div>
                      )}
                    </div>

                    {isExempt && (
                      <div className="bg-amber-100/60 p-3 rounded-xl border border-amber-200 text-xs text-amber-950 space-y-1">
                        <div className="font-bold flex items-center gap-1.5 text-amber-900">
                          <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                          <span>Lý do không chấm điểm (theo nhận xét của GV 2):</span>
                        </div>
                        <p className="font-medium pl-5.5 italic">
                          {sess.exemptReason || t2?.teacherComment || 'Không tổ chức tiết tự học theo kế hoạch'}
                        </p>
                      </div>
                    )}

                    {/* Dual Teacher Scores Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {/* 1. GIÁO VIÊN 1 COLUMN */}
                      <div className="bg-white rounded-2xl p-3.5 border border-blue-200 shadow-2xs space-y-3">
                        <div className="flex items-center justify-between border-b border-blue-100 pb-2">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-lg bg-blue-100 text-blue-800 flex items-center justify-center font-black text-xs">
                              1
                            </div>
                            <div>
                              <div className="text-[10px] font-bold text-blue-700 uppercase tracking-wider">GIÁO VIÊN 1</div>
                              <div className="font-extrabold text-xs text-slate-800">{t1Name}</div>
                            </div>
                          </div>
                          <span className="px-2.5 py-1 rounded-xl bg-blue-50 text-blue-900 font-black text-xs border border-blue-200">
                            {sScores.scoreGV1} / 100đ
                          </span>
                        </div>

                        {/* 5 Criteria GV1 */}
                        <div className="grid grid-cols-5 gap-1.5 text-center text-xs">
                          <div className="bg-slate-50 p-1.5 rounded-lg border border-slate-200">
                            <span className="text-[9px] text-slate-500 block">Chuyên cần</span>
                            <strong className="text-slate-800">{t1?.criteriaChuyenCan ?? sess.criteriaChuyenCan ?? 20}</strong>
                          </div>
                          <div className="bg-slate-50 p-1.5 rounded-lg border border-slate-200">
                            <span className="text-[9px] text-slate-500 block">Hình thức</span>
                            <strong className="text-slate-800">{t1?.criteriaHinhThuc ?? sess.criteriaHinhThuc ?? 20}</strong>
                          </div>
                          <div className="bg-slate-50 p-1.5 rounded-lg border border-slate-200">
                            <span className="text-[9px] text-slate-500 block">Nội dung</span>
                            <strong className="text-slate-800">{t1?.criteriaNoiDung ?? sess.criteriaNoiDung ?? 20}</strong>
                          </div>
                          <div className="bg-slate-50 p-1.5 rounded-lg border border-slate-200">
                            <span className="text-[9px] text-slate-500 block">Nề nếp</span>
                            <strong className="text-slate-800">{t1?.criteriaNeNep ?? sess.criteriaNeNep ?? 20}</strong>
                          </div>
                          <div className="bg-slate-50 p-1.5 rounded-lg border border-slate-200">
                            <span className="text-[9px] text-slate-500 block">Kết quả</span>
                            <strong className="text-slate-800">{t1?.criteriaKetQua ?? sess.criteriaKetQua ?? 20}</strong>
                          </div>
                        </div>

                        {/* Comment GV1 */}
                        <div className="bg-blue-50/50 p-2.5 rounded-xl border border-blue-100 text-[11px]">
                          <div className="font-bold text-blue-900 mb-0.5 flex items-center gap-1">
                            <MessageSquare className="w-3 h-3 text-blue-600" />
                            <span>Nhận xét của GV:</span>
                          </div>
                          <p className="text-slate-700 italic">
                            {t1?.teacherComment || 'Không có nhận xét'}
                          </p>
                        </div>
                      </div>

                      {/* 2. GIÁO VIÊN 2 COLUMN */}
                      <div className="bg-white rounded-2xl p-3.5 border border-indigo-200 shadow-2xs space-y-3">
                        <div className="flex items-center justify-between border-b border-indigo-100 pb-2">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-lg bg-indigo-100 text-indigo-800 flex items-center justify-center font-black text-xs">
                              2
                            </div>
                            <div>
                              <div className="text-[10px] font-bold text-indigo-700 uppercase tracking-wider">GIÁO VIÊN 2</div>
                              <div className="font-extrabold text-xs text-slate-800">{t2Name}</div>
                            </div>
                          </div>
                          <span className="px-2.5 py-1 rounded-xl bg-indigo-50 text-indigo-900 font-black text-xs border border-indigo-200">
                            {sScores.scoreGV2} / 100đ
                          </span>
                        </div>

                        {/* 5 Criteria GV2 */}
                        <div className="grid grid-cols-5 gap-1.5 text-center text-xs">
                          <div className="bg-slate-50 p-1.5 rounded-lg border border-slate-200">
                            <span className="text-[9px] text-slate-500 block">Chuyên cần</span>
                            <strong className="text-slate-800">{t2?.criteriaChuyenCan ?? sess.criteriaChuyenCan ?? 20}</strong>
                          </div>
                          <div className="bg-slate-50 p-1.5 rounded-lg border border-slate-200">
                            <span className="text-[9px] text-slate-500 block">Hình thức</span>
                            <strong className="text-slate-800">{t2?.criteriaHinhThuc ?? sess.criteriaHinhThuc ?? 20}</strong>
                          </div>
                          <div className="bg-slate-50 p-1.5 rounded-lg border border-slate-200">
                            <span className="text-[9px] text-slate-500 block">Nội dung</span>
                            <strong className="text-slate-800">{t2?.criteriaNoiDung ?? sess.criteriaNoiDung ?? 20}</strong>
                          </div>
                          <div className="bg-slate-50 p-1.5 rounded-lg border border-slate-200">
                            <span className="text-[9px] text-slate-500 block">Nề nếp</span>
                            <strong className="text-slate-800">{t2?.criteriaNeNep ?? sess.criteriaNeNep ?? 20}</strong>
                          </div>
                          <div className="bg-slate-50 p-1.5 rounded-lg border border-slate-200">
                            <span className="text-[9px] text-slate-500 block">Kết quả</span>
                            <strong className="text-slate-800">{t2?.criteriaKetQua ?? sess.criteriaKetQua ?? 20}</strong>
                          </div>
                        </div>

                        {/* Comment GV2 */}
                        <div className="bg-indigo-50/50 p-2.5 rounded-xl border border-indigo-100 text-[11px]">
                          <div className="font-bold text-indigo-900 mb-0.5 flex items-center gap-1">
                            <MessageSquare className="w-3 h-3 text-indigo-600" />
                            <span>Nhận xét GV:</span>
                          </div>
                          <p className="text-slate-700 italic">
                            {t2?.teacherComment || 'Không có nhận xét'}
                          </p>
                        </div>
                      </div>
                    </div>

                    {sess.note && (
                      <div className="text-[11px] text-slate-600 bg-white p-2 rounded-xl border border-slate-200">
                        <strong>Ghi chú bổ sung:</strong> {sess.note}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setIsDetailModalOpen(false)}
                className="px-5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-all cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT MODAL: Tối ưu cho cả Điện thoại & Máy tính (Bàn phím số, Nút chấm nhanh 1 chạm, Stepper +/-, Sticky Header/Footer) */}
      {isEditModalOpen && editingItem && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-4xl w-full shadow-2xl border border-slate-200 text-slate-800 flex flex-col max-h-[94vh] sm:max-h-[90vh] overflow-hidden animate-in slide-in-from-bottom-5 sm:zoom-in-95 duration-200">
            {/* STICKY HEADER */}
            <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50/90 backdrop-blur-xs flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-blue-100 text-[#00529C] flex items-center justify-center shadow-xs shrink-0">
                  <Smartphone className="w-5 h-5 sm:w-6 sm:h-6" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base sm:text-lg font-black text-[#00529C] uppercase truncate">
                      Chấm Điểm: Lớp {editingItem.className}
                    </h3>
                    <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 font-extrabold text-[10px]">
                      Khối {editingItem.grade}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium truncate">
                    Tuần {selectedWeek} • Thang điểm 100đ/GV
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {/* Live Average Pill */}
                {(() => {
                  const activeSessions = editingItem.sessions.filter((s) => !s.isExempt);
                  const liveSum = activeSessions.reduce(
                    (acc, curr) => acc + getSessionScores(curr).sessionAvg,
                    0
                  );
                  const liveAvg =
                    activeSessions.length > 0
                      ? Math.round((liveSum / activeSessions.length) * 100) / 100
                      : 100;
                  return (
                    <div className="flex items-center gap-1.5 bg-white px-2.5 py-1.5 rounded-xl border border-blue-200 shadow-2xs">
                      <Calculator className="w-3.5 h-3.5 text-[#00529C]" />
                      <span className="text-[11px] text-slate-500 font-semibold hidden sm:inline">
                        Điểm TB ({activeSessions.length}/{editingItem.sessions.length} buổi):
                      </span>
                      <span className="font-black text-xs sm:text-sm text-[#00529C]">{liveAvg.toFixed(2)}đ</span>
                    </div>
                  );
                })()}

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    if (!isSubmitting) setIsEditModalOpen(false);
                  }}
                  className="p-2 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-200/80 transition-all cursor-pointer disabled:opacity-50"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* SCROLLABLE BODY */}
            <form onSubmit={handleSaveScore} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              {/* Notification when saving */}
              {isSubmitting && (
                <div className="p-3.5 bg-blue-50 border border-blue-200 text-blue-900 rounded-2xl flex items-center gap-3 font-bold text-xs shadow-xs animate-pulse">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-600 shrink-0" />
                  <span>Đang lưu điểm, vui lòng chờ...</span>
                </div>
              )}

              {/* TOP ACTION BAR: Session Tabs & Quick Reset */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  {/* Session Tabs */}
                  <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-2xl border border-slate-200 text-xs font-bold overflow-x-auto max-w-full">
                    {editingItem.sessions.map((sess, idx) => {
                      const sInfo = getSessionScores(sess);
                      const isCurrent = editActiveSessionTab === idx;
                      const isExempt = Boolean(sess.isExempt);
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setEditActiveSessionTab(idx)}
                          className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                            isCurrent
                              ? 'bg-white text-[#00529C] shadow-xs ring-1 ring-blue-200'
                              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                          }`}
                        >
                          <span>{sess.sessionName || `Buổi ${idx + 1}`}</span>
                          {isExempt ? (
                            <span className="px-1.5 py-0.2 rounded-md text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-300">
                              Miễn
                            </span>
                          ) : (
                            <span
                              className={`px-1.5 py-0.2 rounded-md text-[10px] font-black ${
                                isCurrent ? 'bg-blue-50 text-blue-800' : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {sInfo.sessionAvg.toFixed(1)}đ
                            </span>
                          )}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setEditActiveSessionTab(-1)}
                      className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                        editActiveSessionTab === -1
                          ? 'bg-white text-[#00529C] shadow-xs ring-1 ring-blue-200'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                      }`}
                    >
                      Tất cả các buổi
                    </button>
                  </div>

                  {/* Fast Action: Set all max */}
                  <button
                    type="button"
                    onClick={handleSetAllSessionsMax}
                    className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shrink-0"
                    title="Đặt 20đ tối đa (100đ) cho tất cả các buổi của tuần"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                    <span>⚡ Tất cả 100đ</span>
                  </button>
                </div>

                {/* Mobile Teacher Switcher (for small screens) */}
                <div className="flex sm:hidden items-center justify-center gap-1 bg-slate-100 p-1 rounded-xl text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setEditTeacherTab('both')}
                    className={`flex-1 py-1.5 rounded-lg transition-all ${
                      editTeacherTab === 'both' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                    }`}
                  >
                    Cả 2 GV
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditTeacherTab('gv1')}
                    className={`flex-1 py-1.5 rounded-lg transition-all ${
                      editTeacherTab === 'gv1' ? 'bg-blue-600 text-white shadow-2xs' : 'text-slate-500'
                    }`}
                  >
                    Giáo viên 1
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditTeacherTab('gv2')}
                    className={`flex-1 py-1.5 rounded-lg transition-all ${
                      editTeacherTab === 'gv2' ? 'bg-indigo-600 text-white shadow-2xs' : 'text-slate-500'
                    }`}
                  >
                    Giáo viên 2
                  </button>
                </div>
              </div>

              {/* SESSIONS LIST */}
              {editingItem.sessions.map((sess, sIdx) => {
                if (editActiveSessionTab !== -1 && editActiveSessionTab !== sIdx) return null;

                const t1Score = computeTeacherTotal(sess.teacher1Score);
                const t2Score = computeTeacherTotal(sess.teacher2Score);
                const sessionAvg = Math.round(((t1Score + t2Score) / 2) * 100) / 100;
                const t1Name = sess.teacher1Name || sess.teacher1 || 'Giáo viên 1';
                const t2Name = sess.teacher2Name || sess.teacher2 || 'Giáo viên 2';

                // Helper to update a field for a teacher
                const handleUpdateScore = (
                  isT1: boolean,
                  field: keyof TeacherGradingEvaluation,
                  rawVal: any
                ) => {
                  const updated = [...editingItem.sessions];
                  const currentSess = updated[sIdx];
                  const targetEval = isT1 ? currentSess.teacher1Score : currentSess.teacher2Score;
                  const defaultEval: TeacherGradingEvaluation = {
                    criteriaChuyenCan: 20,
                    criteriaHinhThuc: 20,
                    criteriaNoiDung: 20,
                    criteriaNeNep: 20,
                    criteriaKetQua: 20,
                    teacherComment: '',
                    totalScore: 100,
                    isGraded: true,
                  };

                  const base = targetEval ? { ...targetEval } : defaultEval;
                  if (field === 'teacherComment') {
                    base.teacherComment = String(rawVal);
                  } else {
                    const num = typeof rawVal === 'number' ? rawVal : parseFloat(rawVal) || 0;
                    const clamped = Math.min(20, Math.max(0, num));
                    (base as any)[field] = clamped;
                  }
                  base.totalScore = computeTeacherTotal(base);
                  base.isGraded = true;

                  if (isT1) {
                    currentSess.teacher1Score = base;
                  } else {
                    currentSess.teacher2Score = base;
                  }

                  setEditingItem({ ...editingItem, sessions: updated });
                };

                const isExempt = Boolean(sess.isExempt);
                const isUserAdmin = isAdmin || user?.role === 'admin' || user?.permissions?.includes('admin');
                const userFullName = (user?.fullName || '').toLowerCase().trim();
                const userUsername = (user?.username || '').toLowerCase().trim();
                const t1Match = user && (t1Name.toLowerCase().includes(userFullName) || t1Name.toLowerCase().includes(userUsername) || (userFullName && userFullName.includes(t1Name.toLowerCase())));
                const t2Match = user && (t2Name.toLowerCase().includes(userFullName) || t2Name.toLowerCase().includes(userUsername) || (userFullName && userFullName.includes(t2Name.toLowerCase())));
                const isOnlyTeacher2 = Boolean(t2Match && !t1Match && !isUserAdmin);
                const canToggleExempt = isUserAdmin || !isOnlyTeacher2;

                const isGV1Disabled = isExempt;
                const isGV2Disabled = isExempt;

                // Helper to render criterion row with phone-friendly numeric controls
                const renderCriterionInput = (
                  isT1: boolean,
                  label: string,
                  field: 'criteriaChuyenCan' | 'criteriaHinhThuc' | 'criteriaNoiDung' | 'criteriaNeNep' | 'criteriaKetQua',
                  indexNumber: number,
                  disabled?: boolean
                ) => {
                  const currentEval = isT1 ? sess.teacher1Score : sess.teacher2Score;
                  const val = currentEval?.[field] ?? 20;
                  const numVal = Number(val);

                  return (
                    <div className={`p-2 sm:p-2.5 rounded-xl border transition-all ${disabled ? 'bg-slate-100/90 border-slate-200 opacity-60' : 'bg-slate-50 border-slate-200'}`}>
                      <div className="flex items-center justify-between gap-1 mb-1.5">
                        <label className={`text-[11px] font-bold ${disabled ? 'text-slate-500' : 'text-slate-800'}`}>
                          {indexNumber}. {label} <span className="text-slate-400 font-normal text-[10px]">(Max 20)</span>
                        </label>
                        {/* Quick preset chips for 1-tap phone grading */}
                        <div className="flex items-center gap-1">
                          {[20, 19, 18, 17, 15].map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              disabled={disabled}
                              onClick={() => handleUpdateScore(isT1, field, preset)}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold transition-all ${
                                disabled
                                  ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                                  : numVal === preset
                                    ? isT1
                                      ? 'bg-blue-600 text-white shadow-2xs cursor-pointer'
                                      : 'bg-indigo-600 text-white shadow-2xs cursor-pointer'
                                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100 cursor-pointer'
                              }`}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {/* Stepper decrease button */}
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => handleUpdateScore(isT1, field, Math.max(0, Math.round((numVal - 1) * 10) / 10))}
                          className={`w-9 h-9 sm:w-8 sm:h-8 rounded-xl font-black text-sm flex items-center justify-center transition-all shrink-0 ${
                            disabled
                              ? 'bg-slate-200 text-slate-400 border border-slate-300 cursor-not-allowed'
                              : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 active:scale-95 cursor-pointer'
                          }`}
                          title="Giảm 1 điểm"
                        >
                          -
                        </button>

                        {/* Numeric input: numeric keypad popup on phone */}
                        <input
                          type="number"
                          disabled={disabled}
                          inputMode="decimal"
                          pattern="[0-9]*[.,]?[0-9]*"
                          step="any"
                          min={0}
                          max={20}
                          value={disabled ? '' : (numVal === 0 ? '0' : numVal || '')}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => {
                            if (disabled) return;
                            const raw = e.target.value;
                            if (raw === '') {
                              handleUpdateScore(isT1, field, 0);
                            } else {
                              handleUpdateScore(isT1, field, parseFloat(raw) || 0);
                            }
                          }}
                          className={`w-full text-center border rounded-xl py-1.5 px-2 font-black text-base sm:text-xs focus:outline-none focus:ring-2 shadow-2xs ${
                            disabled
                              ? 'bg-slate-200/80 border-slate-300 text-slate-400 cursor-not-allowed placeholder:text-slate-400'
                              : isT1
                                ? 'bg-white text-slate-900 border-blue-200 focus:ring-blue-600'
                                : 'bg-white text-slate-900 border-indigo-200 focus:ring-indigo-600'
                          }`}
                          placeholder={disabled ? 'Miễn chấm' : '0 - 20'}
                        />

                        {/* Stepper increase button */}
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => handleUpdateScore(isT1, field, Math.min(20, Math.round((numVal + 1) * 10) / 10))}
                          className={`w-9 h-9 sm:w-8 sm:h-8 rounded-xl font-black text-sm flex items-center justify-center transition-all shrink-0 ${
                            disabled
                              ? 'bg-slate-200 text-slate-400 border border-slate-300 cursor-not-allowed'
                              : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 active:scale-95 cursor-pointer'
                          }`}
                          title="Tăng 1 điểm"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  );
                };

                return (
                  <div
                    key={sIdx}
                    className={`p-3 sm:p-5 rounded-2xl border space-y-3.5 transition-all ${
                      isExempt
                        ? 'bg-amber-50/70 border-amber-300 ring-2 ring-amber-200/50'
                        : 'bg-slate-50/80 border-slate-200'
                    }`}
                  >
                    {/* Session Header with Live Average Bar & Action Tools */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-200/80 pb-3 gap-2.5">
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-7 h-7 rounded-full text-white flex items-center justify-center font-black text-xs shrink-0 ${
                            isExempt ? 'bg-amber-600' : 'bg-[#00529C]'
                          }`}
                        >
                          {sess.sessionNumber || sIdx + 1}
                        </span>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-extrabold text-sm text-slate-900 block">
                              {sess.sessionName || `Buổi ${sIdx + 1} (${sess.dayOfWeek || 'Thứ 3'})`}
                            </span>
                            {isExempt && (
                              <span className="px-2 py-0.5 rounded-md bg-amber-200 text-amber-900 font-black text-[10px] uppercase">
                                Không tổ chức tự học
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-500 font-medium">
                            GV: <strong className="text-slate-800">{t1Name} & {t2Name}</strong>
                          </span>
                        </div>
                      </div>

                      {/* Live calculation ribbon & Quick Action Buttons */}
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {isExempt ? (
                          <div className="flex items-center gap-1.5 bg-amber-100 px-3 py-1 rounded-xl border border-amber-300 shadow-2xs text-amber-900">
                            <AlertCircle className="w-3.5 h-3.5 text-amber-700" />
                            <span className="text-xs font-black">Miễn chấm (Tự trừ 1 buổi)</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-xl border border-blue-200 shadow-2xs">
                            <Calculator className="w-3.5 h-3.5 text-[#00529C]" />
                            <span className="text-[11px] text-slate-600 font-semibold">Điểm Buổi (TB):</span>
                            <span className="font-black text-xs sm:text-sm text-[#00529C]">
                              {sessionAvg.toFixed(2)} đ
                            </span>
                            <span className="text-[10px] text-slate-400 font-medium hidden sm:inline">
                              (= ({t1Score}+{t2Score})/2)
                            </span>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => handleCopyGV1ToGV2(sIdx)}
                          disabled={isExempt}
                          className="px-2 py-1 rounded-lg bg-blue-100 hover:bg-blue-200 text-blue-800 text-[10px] font-bold transition-all cursor-pointer flex items-center gap-1 disabled:opacity-40"
                          title="Sao chép điểm từ GV 1 sang GV 2"
                        >
                          <Copy className="w-3 h-3" />
                          <span>GV1 ➔ GV2</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleCopyGV2ToGV1(sIdx)}
                          disabled={isExempt}
                          className="px-2 py-1 rounded-lg bg-indigo-100 hover:bg-indigo-200 text-indigo-800 text-[10px] font-bold transition-all cursor-pointer flex items-center gap-1 disabled:opacity-40"
                          title="Sao chép điểm từ GV 2 sang GV 1"
                        >
                          <Copy className="w-3 h-3" />
                          <span>GV2 ➔ GV1</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleSetMaxSession(sIdx)}
                          disabled={isExempt}
                          className="px-2 py-1 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-[10px] font-bold transition-all cursor-pointer disabled:opacity-40"
                          title="Đặt 20đ tối đa cho cả 2 GV ở buổi này"
                        >
                          Max 100đ
                        </button>
                      </div>
                    </div>

                    {/* NÚT TÍCH KHÔNG CHẤM ĐIỂM TIẾT TỰ HỌC (YÊU CẦU 3) */}
                    <div className={`p-3 rounded-xl border transition-all ${
                      isExempt
                        ? 'bg-amber-100/90 border-amber-300 shadow-xs'
                        : 'bg-slate-100/70 border-slate-200'
                    }`}>
                      <div className="flex items-start sm:items-center justify-between gap-3">
                        <label className={`flex items-start sm:items-center gap-2.5 select-none ${canToggleExempt ? 'cursor-pointer' : 'cursor-not-allowed opacity-75'}`}>
                          <input
                            type="checkbox"
                            checked={isExempt}
                            disabled={!canToggleExempt}
                            onChange={(e) => {
                              if (!canToggleExempt) return;
                              const isChecked = e.target.checked;
                              const currentRole = isUserAdmin ? 'admin' : 'gv1';
                              const authorName = isUserAdmin ? (user?.fullName || user?.username || 'Admin') : (user?.fullName || user?.username || 'Giáo viên 1');
                              const updated = [...editingItem.sessions];
                              updated[sIdx] = {
                                ...updated[sIdx],
                                isExempt: isChecked,
                                exemptBy: isChecked ? currentRole : undefined,
                                exemptAuthor: isChecked ? authorName : undefined,
                                exemptReason: isChecked
                                  ? (updated[sIdx].teacher2Score?.teacherComment || updated[sIdx].exemptReason || '')
                                  : '',
                              };
                              setEditingItem({ ...editingItem, sessions: updated });
                            }}
                            className="w-4.5 h-4.5 mt-0.5 sm:mt-0 rounded text-amber-600 focus:ring-amber-500 border-amber-400 cursor-pointer accent-amber-600 shrink-0 disabled:cursor-not-allowed"
                          />
                          <div>
                            <span className="text-xs font-black text-amber-950 block">
                              Không chấm điểm tiết tự học này (Tiết không tổ chức / Miễn thi đua)
                            </span>
                            <p className="text-[11px] text-amber-900 font-medium">
                              Chỉ <strong>GV 1</strong> hoặc <strong>Admin</strong> mới có quyền bật nút này.
                            </p>
                            {!canToggleExempt && (
                              <p className="text-[10px] text-rose-700 font-bold mt-0.5 flex items-center gap-1">
                                <Lock className="w-3 h-3" />
                                <span>Tài khoản hiện tại không có quyền thay đổi nút này (chỉ GV 1 hoặc Admin).</span>
                              </p>
                            )}
                          </div>
                        </label>

                        {isExempt && (
                          <div className="text-right shrink-0">
                            <span className="inline-flex px-2.5 py-1 rounded-lg bg-amber-300 text-amber-950 font-black text-xs border border-amber-400">
                              🚫 ĐÃ MIỄN CHẤM ({sess.exemptBy === 'admin' ? 'Admin' : 'GV 1'})
                            </span>
                            {sess.exemptAuthor && (
                              <span className="block text-[10px] text-amber-800 font-semibold mt-0.5">
                                Bởi: {sess.exemptAuthor}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* 2 Teacher Grading Forms Side by Side on Desktop / Responsive on Mobile */}
                    <div className={`grid grid-cols-1 md:grid-cols-2 gap-3.5 ${isExempt ? 'opacity-95' : ''}`}>
                      {/* === PHIẾU CHẤM GIÁO VIÊN 1 === */}
                      {(editTeacherTab === 'both' || editTeacherTab === 'gv1') && (
                        <div className={`p-3.5 rounded-2xl border shadow-2xs space-y-2.5 ${
                          isExempt ? 'bg-amber-50/40 border-amber-200' : 'bg-white border-blue-200'
                        }`}>
                          <div className="flex items-center justify-between border-b border-blue-100 pb-2">
                            <div className="flex items-center gap-2">
                              <div className="w-6 h-6 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-xs">
                                1
                              </div>
                              <div>
                                <span className="text-[10px] font-bold text-blue-700 uppercase tracking-wider block">PHIẾU CHẤM GV 1</span>
                                <span className="font-extrabold text-xs text-slate-800">{t1Name}</span>
                              </div>
                            </div>
                            <div className="text-right">
                              <span className="text-[10px] text-slate-500 block">Tổng điểm GV1:</span>
                              <span className="font-black text-xs text-blue-900 bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-200 inline-block">
                                {isExempt ? 'Miễn chấm' : `${t1Score} / 100đ`}
                              </span>
                            </div>
                          </div>

                          {isExempt && (
                            <div className="p-2 rounded-xl bg-amber-100/80 border border-amber-300 text-[11px] text-amber-950 font-bold flex items-center gap-1.5">
                              <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                              <span>
                                {sess.exemptBy === 'admin'
                                  ? `Admin (${sess.exemptAuthor || 'Admin'}) đã tích miễn chấm điểm tiết này.`
                                  : `GV 1 (${sess.exemptAuthor || 'GV 1'}) đã tích miễn chấm điểm tiết này.`}
                              </span>
                            </div>
                          )}

                          {/* 5 Criteria Inputs for GV1 (Chuyên cần, Hình thức, Nội dung, Nề nếp, Kết quả) */}
                          <div className="space-y-2">
                            {renderCriterionInput(true, 'Chuyên cần', 'criteriaChuyenCan', 1, isGV1Disabled)}
                            {renderCriterionInput(true, 'Hình thức', 'criteriaHinhThuc', 2, isGV1Disabled)}
                            {renderCriterionInput(true, 'Nội dung', 'criteriaNoiDung', 3, isGV1Disabled)}
                            {renderCriterionInput(true, 'Nề nếp', 'criteriaNeNep', 4, isGV1Disabled)}
                            {renderCriterionInput(true, 'Kết quả', 'criteriaKetQua', 5, isGV1Disabled)}
                          </div>

                          {/* Criteria 6 Comment for GV1 */}
                          <div className="pt-1">
                            <label className="text-[10px] font-bold text-blue-900 block mb-1 flex items-center gap-1">
                              <MessageSquare className="w-3 h-3 text-blue-600" />
                              <span>6. Nhận xét của GV 1:</span>
                            </label>
                            <input
                              type="text"
                              value={sess.teacher1Score?.teacherComment || ''}
                              onChange={(e) => handleUpdateScore(true, 'teacherComment', e.target.value)}
                              placeholder="Nhận xét của GV 1 về buổi học này..."
                              className="w-full bg-slate-50 border border-blue-200 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-600"
                            />
                          </div>
                        </div>
                      )}

                      {/* === PHIẾU CHẤM GIÁO VIÊN 2 === */}
                      {(editTeacherTab === 'both' || editTeacherTab === 'gv2') && (
                        <div className={`p-3.5 rounded-2xl border shadow-2xs space-y-2.5 ${
                          isExempt ? 'bg-amber-50/40 border-amber-300 ring-2 ring-amber-200/60' : 'bg-white border-indigo-200'
                        }`}>
                          <div className="flex items-center justify-between border-b border-indigo-100 pb-2">
                            <div className="flex items-center gap-2">
                              <div className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-xs">
                                2
                              </div>
                              <div>
                                <span className="text-[10px] font-bold text-indigo-700 uppercase tracking-wider block">PHIẾU CHẤM GV 2</span>
                                <span className="font-extrabold text-xs text-slate-800">{t2Name}</span>
                              </div>
                            </div>
                            <div className="text-right">
                              <span className="text-[10px] text-slate-500 block">Tổng điểm GV2:</span>
                              <span className="font-black text-xs text-indigo-900 bg-indigo-50 px-2 py-0.5 rounded-lg border border-indigo-200 inline-block">
                                {isExempt ? 'Miễn chấm' : `${t2Score} / 100đ`}
                              </span>
                            </div>
                          </div>

                          {isExempt && (
                            <div className="p-2 rounded-xl bg-amber-100/90 border border-amber-300 text-[11px] text-amber-950 font-bold flex items-start gap-1.5">
                              <AlertCircle className="w-3.5 h-3.5 text-amber-700 mt-0.5 shrink-0" />
                              <div>
                                <span>
                                  {sess.exemptBy === 'admin'
                                    ? `Admin (${sess.exemptAuthor || 'Admin'}) đã tích không chấm điểm tiết này.`
                                    : `GV 1 (${sess.exemptAuthor || 'GV 1'}) đã tích không chấm điểm tiết này.`}
                                </span>
                                <p className="text-[10px] text-amber-900 font-medium mt-0.5">
                                  GV 2 không chấm điểm tiêu chí 1-5 mà chỉ nhập nhận xét / lý do ở mục 6 bên dưới.
                                </p>
                              </div>
                            </div>
                          )}

                          {/* 5 Criteria Inputs for GV2 (Chuyên cần, Hình thức, Nội dung, Nề nếp, Kết quả) */}
                          <div className="space-y-2">
                            {renderCriterionInput(false, 'Chuyên cần', 'criteriaChuyenCan', 1, isGV2Disabled)}
                            {renderCriterionInput(false, 'Hình thức', 'criteriaHinhThuc', 2, isGV2Disabled)}
                            {renderCriterionInput(false, 'Nội dung', 'criteriaNoiDung', 3, isGV2Disabled)}
                            {renderCriterionInput(false, 'Nề nếp', 'criteriaNeNep', 4, isGV2Disabled)}
                            {renderCriterionInput(false, 'Kết quả', 'criteriaKetQua', 5, isGV2Disabled)}
                          </div>

                          {/* Criteria 6 Comment for GV2 (MANDATORY IF EXEMPT) */}
                          <div className={`pt-1 rounded-xl p-2 transition-all ${
                            isExempt ? 'bg-amber-100/60 border border-amber-300' : ''
                          }`}>
                            <label className="text-[10px] font-bold text-indigo-900 block mb-1 flex items-center justify-between gap-1">
                              <div className="flex items-center gap-1">
                                <MessageSquare className="w-3 h-3 text-indigo-600" />
                                <span>6. Nhận xét của GV 2:</span>
                              </div>
                              {isExempt && (
                                <span className="text-[10px] font-black text-rose-600 uppercase">
                                  * Bắt buộc nhập lý do
                                </span>
                              )}
                            </label>
                            <input
                              type="text"
                              value={sess.teacher2Score?.teacherComment || ''}
                              onChange={(e) => {
                                handleUpdateScore(false, 'teacherComment', e.target.value);
                                if (isExempt) {
                                  const updated = [...editingItem.sessions];
                                  updated[sIdx] = {
                                    ...updated[sIdx],
                                    exemptReason: e.target.value,
                                  };
                                  setEditingItem({ ...editingItem, sessions: updated });
                                }
                              }}
                              placeholder={
                                isExempt
                                  ? 'Nhập lý do không tổ chức / không chấm điểm tiết này (Bắt buộc)...'
                                  : 'Nhận xét của GV 2 về buổi học này...'
                              }
                              className={`w-full rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 shadow-2xs ${
                                isExempt && !(sess.teacher2Score?.teacherComment || '').trim()
                                  ? 'bg-rose-50 border-2 border-rose-400 focus:ring-rose-500 placeholder:text-rose-400'
                                  : 'bg-slate-50 border border-indigo-200 focus:ring-indigo-600'
                              }`}
                            />
                            {isExempt && !(sess.teacher2Score?.teacherComment || '').trim() && (
                              <p className="text-[10px] text-rose-600 font-bold mt-1">
                                ⚠️ Vui lòng nhập lý do không chấm điểm để lưu kết quả.
                              </p>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Weekly Note Field */}
              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
                <label className="text-xs font-bold text-slate-700 block mb-1">Ghi chú / Nhận xét tổng kết tuần:</label>
                <textarea
                  rows={2}
                  value={editingItem.note}
                  onChange={(e) => setEditingItem({ ...editingItem, note: e.target.value })}
                  placeholder="Ghi chú nề nếp tự học cả tuần của lớp..."
                  className="w-full bg-white text-slate-800 font-medium px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-[#00529C]"
                />
              </div>

              {/* STICKY FOOTER (Inside Form for touch-friendly accessibility) */}
              <div className="pt-2 flex items-center justify-end gap-2.5 sticky bottom-0 bg-white/95 backdrop-blur-xs py-2 border-t border-slate-200">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    if (!isSubmitting) setIsEditModalOpen(false);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer transition-all min-h-[44px] disabled:opacity-50"
                >
                  Hủy
                </button>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-2.5 rounded-xl bg-[#00529C] hover:bg-[#00386E] text-white font-bold text-xs flex items-center gap-2 shadow-xs cursor-pointer transition-all disabled:opacity-75 min-h-[44px]"
                >
                  {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>{isSubmitting ? 'Đang lưu điểm, vui lòng chờ...' : 'Lưu'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Excel Importer Modal */}
      {isExcelImporterOpen && (
        <SelfStudyExcelImporterModal
          isOpen={isExcelImporterOpen}
          onClose={() => setIsExcelImporterOpen(false)}
          selectedWeek={selectedWeek}
          weeks={weeks}
          classes={classes}
          selfStudyScores={selfStudyScores}
          selfStudyConfig={selfStudyConfig}
          token={token}
          user={user}
          isAdmin={isAdmin}
          onRefreshData={onRefreshData}
          onOpenLoginModal={onOpenLoginModal}
        />
      )}
    </div>
  );
};

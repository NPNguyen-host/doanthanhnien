import React, { useState, useMemo } from 'react';
import {
  Trophy,
  Crown,
  Sparkles,
  FlaskConical,
  Sprout,
  Flag,
  GraduationCap,
  Filter,
  Search,
  ChevronDown,
  Download,
  Table as TableIcon,
  LayoutGrid,
  ChevronRight,
  Award,
  AlertCircle,
  Users,
  Layers,
  Lock,
  CheckCircle2,
  Eye,
  Heart,
  Flame,
  Zap,
  Star,
  Medal,
  Leaf,
  Dna,
  Microscope,
  Droplet,
  PowerOff,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  ClassItem,
  ClassWeeklySummary,
  SchoolInfo,
  SelfStudyScore,
  SelfStudyConfig,
  UserSession,
  WeekInfo,
  isWeekFlagLocked,
  isWeekSelfStudyLocked,
  isWeekSelfStudyDisabled,
} from '../types';

interface WeeklyRankingViewProps {
  weekInfo?: WeekInfo;
  summaries: ClassWeeklySummary[];
  classes?: ClassItem[];
  selfStudyScores?: SelfStudyScore[];
  selfStudyEnabled?: boolean;
  selfStudyConfig?: SelfStudyConfig;
  schoolInfo?: SchoolInfo;
  user?: UserSession | null;
  onSelectClass: (classId: string) => void;
  defaultSubTab?: 'under-flag' | 'self-study';
}

export const WeeklyRankingView: React.FC<WeeklyRankingViewProps> = ({
  weekInfo,
  summaries = [],
  classes = [],
  selfStudyScores = [],
  selfStudyEnabled = true,
  selfStudyConfig,
  schoolInfo,
  user,
  onSelectClass,
  defaultSubTab = 'under-flag',
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'under-flag' | 'self-study'>(
    selfStudyEnabled ? defaultSubTab : 'under-flag'
  );
  const effectiveSubTab = selfStudyEnabled ? activeSubTab : 'under-flag';
  const [selectedFilter, setSelectedFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isFilterDropdownOpen, setIsFilterDropdownOpen] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');

  // Filter options
  const filterOptions = [
    { id: 'ALL', label: 'Tất cả các nhóm / khối' },
    { id: 'K10', label: 'Khối 10' },
    { id: 'K11', label: 'Khối 11' },
    { id: 'K12', label: 'Khối 12' },
    { id: 'Nhóm I', label: 'Nhóm thi đua I' },
    { id: 'Nhóm II', label: 'Nhóm thi đua II' },
  ];

  // 1. Process "Thi đua dưới cờ" data
  const underFlagLeaderboard = useMemo(() => {
    // Sort summaries by average score descending
    const sorted = [...summaries].sort((a, b) => b.avgScore - a.avgScore);

    return sorted.filter((item) => {
      if (selectedFilter === 'K10' && item.grade !== 10) return false;
      if (selectedFilter === 'K11' && item.grade !== 11) return false;
      if (selectedFilter === 'K12' && item.grade !== 12) return false;
      if (selectedFilter === 'Nhóm I' && item.group !== 'Nhóm I') return false;
      if (selectedFilter === 'Nhóm II' && item.group !== 'Nhóm II') return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const clsName = item.className.toLowerCase();
        const info = (item.infractionSummaryText || '').toLowerCase();
        return clsName.includes(q) || info.includes(q);
      }
      return true;
    });
  }, [summaries, selectedFilter, searchQuery]);

  // Grouping for "Thi đua dưới cờ": By Competition Groups ("Nhóm thi đua")
  const underFlagByGroup = useMemo(() => {
    // Determine unique groups in available data or defaults
    const groupsMap = new Map<string, typeof underFlagLeaderboard>();

    underFlagLeaderboard.forEach((item) => {
      const gName = item.group?.trim() || 'Nhóm I';
      if (!groupsMap.has(gName)) {
        groupsMap.set(gName, []);
      }
      groupsMap.get(gName)!.push(item);
    });

    // Sort items within each group by avgScore descending
    const result: Array<{ groupName: string; items: typeof underFlagLeaderboard }> = [];
    const standardOrder = ['Nhóm I', 'Nhóm II', 'Nhóm III', 'Nhóm IV'];

    // Sort keys based on standard order
    const sortedKeys = Array.from(groupsMap.keys()).sort((a, b) => {
      const idxA = standardOrder.indexOf(a);
      const idxB = standardOrder.indexOf(b);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.localeCompare(b);
    });

    sortedKeys.forEach((key) => {
      const items = groupsMap.get(key)!;
      items.sort((a, b) => b.avgScore - a.avgScore);
      result.push({
        groupName: key,
        items,
      });
    });

    return result;
  }, [underFlagLeaderboard]);

  // 2. Process "Thi đua tự học" data
  const selfStudyLeaderboard = useMemo(() => {
    if (isWeekSelfStudyDisabled(weekInfo)) return [];
    const computeTeacherEvalTotal = (evalRec?: any): number => {
      if (!evalRec) return 100;
      const c = Number(evalRec.criteriaChuyenCan ?? 20);
      const h = Number(evalRec.criteriaHinhThuc ?? 20);
      const n = Number(evalRec.criteriaNoiDung ?? 20);
      const ne = Number(evalRec.criteriaNeNep ?? 20);
      const kq = Number(evalRec.criteriaKetQua ?? 20);
      return Math.round((c + h + n + ne + kq) * 100) / 100;
    };

    const getSessionScoreAvg = (s?: any): number | null => {
      if (!s) return null;
      if (s.isExempt) return null;
      let scoreGV1 = 100;
      let scoreGV2 = 100;

      if (s.teacher1Score) {
        scoreGV1 = computeTeacherEvalTotal(s.teacher1Score);
      } else if (s.scoreTeacher1 !== undefined) {
        scoreGV1 = Number(s.scoreTeacher1);
      } else if (s.criteriaChuyenCan !== undefined) {
        const c = Number(s.criteriaChuyenCan ?? 20);
        const h = Number(s.criteriaHinhThuc ?? 20);
        const n = Number(s.criteriaNoiDung ?? 20);
        const ne = Number(s.criteriaNeNep ?? 20);
        const kq = Number(s.criteriaKetQua ?? 20);
        scoreGV1 = Math.round((c + h + n + ne + kq) * 100) / 100;
      } else if (s.totalScore !== undefined) {
        return Number(s.totalScore);
      }

      if (s.teacher2Score) {
        scoreGV2 = computeTeacherEvalTotal(s.teacher2Score);
      } else if (s.scoreTeacher2 !== undefined) {
        scoreGV2 = Number(s.scoreTeacher2);
      } else if (s.criteriaChuyenCan !== undefined) {
        const c = Number(s.criteriaChuyenCan ?? 20);
        const h = Number(s.criteriaHinhThuc ?? 20);
        const n = Number(s.criteriaNoiDung ?? 20);
        const ne = Number(s.criteriaNeNep ?? 20);
        const kq = Number(s.criteriaKetQua ?? 20);
        scoreGV2 = Math.round((c + h + n + ne + kq) * 100) / 100;
      } else if (s.totalScore !== undefined) {
        return Number(s.totalScore);
      }

      return Math.round(((scoreGV1 + scoreGV2) / 2) * 100) / 100;
    };

    // Map self study scores with class info
    const mapped = classes.map((c) => {
      const gradeNum = c.grade || (c.name.startsWith('10') ? 10 : c.name.startsWith('11') ? 11 : 12);
      const groupConfig = selfStudyConfig?.groups?.find(
        (g) => (g.grades && g.grades.includes(gradeNum)) || g.grade === gradeNum
      );
      const maxSessions = groupConfig?.sessionsPerWeek ?? 3;

      const scoreObj = selfStudyScores.find(
        (s) => s.classId === c.id && s.week === (weekInfo?.weekNumber || 1)
      );
      const validSessions = Array.isArray(scoreObj?.sessions) ? scoreObj.sessions.slice(0, maxSessions) : [];
      const activeSessions = validSessions.filter((s) => !s.isExempt);
      const isExempt = Boolean(scoreObj?.isExempt) || (validSessions.length > 0 && activeSessions.length === 0);
      const attendedCount = isExempt
        ? 0
        : validSessions.length > 0
        ? activeSessions.length
        : (scoreObj?.sessionsCount ?? maxSessions);
      const sessionsCount = attendedCount;

      let scoreVal = scoreObj?.score !== undefined ? scoreObj.score : 0;
      if (scoreVal === 0 && activeSessions.length > 0 && !isExempt) {
        const sum = activeSessions.reduce((acc, curr) => acc + (getSessionScoreAvg(curr) ?? 100), 0);
        scoreVal = Math.round((sum / activeSessions.length) * 100) / 100;
      }

      const session1 = scoreObj?.sessions?.[0];
      const session2 = scoreObj?.sessions?.[1];
      const session3 = scoreObj?.sessions?.[2];

      const session1Avg = getSessionScoreAvg(session1);
      const session2Avg = getSessionScoreAvg(session2);
      const session3Avg = getSessionScoreAvg(session3);

      return {
        classId: c.id,
        className: c.name,
        grade: gradeNum,
        group: c.group || 'Nhóm I',
        teacherName: c.homeroomTeacher || '',
        score: isExempt ? 0 : scoreVal,
        sessionsCount,
        attendedCount,
        isExempt,
        session1Avg,
        session2Avg,
        session3Avg,
        session1IsExempt: Boolean(session1?.isExempt),
        session2IsExempt: Boolean(session2?.isExempt),
        session3IsExempt: Boolean(session3?.isExempt),
        hasFlag: scoreObj?.hasFlag || false,
        disciplineRating: scoreObj?.disciplineRating || (scoreVal >= 90 ? 'Xuất sắc' : scoreVal >= 80 ? 'Tốt' : 'Khá'),
        note: scoreObj?.note || '',
      };
    });

    // Compute per-grade rank and effective flag winner BEFORE applying UI filters
    // Rule: 1 class ranked #1 in grade -> auto flag; >1 tied at #1 -> only hasFlag === true receives flag (if none, no flag awarded)
    const gradeGroups = new Map<number, typeof mapped>();
    mapped.forEach((item) => {
      if (!gradeGroups.has(item.grade)) gradeGroups.set(item.grade, []);
      gradeGroups.get(item.grade)!.push(item);
    });

    const rankByClassId = new Map<string, { gradeRank: number; effectiveHasFlag: boolean; isTieRank1: boolean }>();
    gradeGroups.forEach((items) => {
      const rankable = items.filter((s) => !s.isExempt);
      rankable.sort((a, b) => b.score - a.score || a.className.localeCompare(b.className));
      let currentRank = 1;
      rankable.forEach((it, idx) => {
        if (idx > 0 && rankable[idx - 1].score === it.score) {
          // keep same rank
        } else {
          currentRank = idx + 1;
        }
        rankByClassId.set(it.classId, {
          gradeRank: currentRank,
          effectiveHasFlag: false,
          isTieRank1: false,
        });
      });

      const nonExemptPositive = rankable.filter((s) => s.score > 0);
      if (nonExemptPositive.length > 0) {
        const maxScore = Math.max(...nonExemptPositive.map((s) => s.score));
        const rank1List = nonExemptPositive.filter((s) => s.score === maxScore);
        if (rank1List.length === 1) {
          const info = rankByClassId.get(rank1List[0].classId);
          if (info) info.effectiveHasFlag = true;
        } else if (rank1List.length > 1) {
          rank1List.forEach((it) => {
            const info = rankByClassId.get(it.classId);
            if (info) {
              info.isTieRank1 = true;
              info.effectiveHasFlag = Boolean(it.hasFlag);
            }
          });
        }
      }

      items
        .filter((s) => s.isExempt)
        .forEach((it) => {
          rankByClassId.set(it.classId, {
            gradeRank: 0,
            effectiveHasFlag: false,
            isTieRank1: false,
          });
        });
    });

    const enriched = mapped.map((item) => {
      const info = rankByClassId.get(item.classId);
      return {
        ...item,
        gradeRank: info?.gradeRank ?? 0,
        hasFlag: info?.effectiveHasFlag ?? false,
        isTieRank1: info?.isTieRank1 ?? false,
      };
    });

    // Sort by score descending, exempt classes to bottom
    const sorted = enriched.sort((a, b) => {
      if (a.isExempt && !b.isExempt) return 1;
      if (!a.isExempt && b.isExempt) return -1;
      return b.score - a.score || a.className.localeCompare(b.className);
    });

    // Filter
    return sorted.filter((item) => {
      if (selectedFilter === 'K10' && item.grade !== 10) return false;
      if (selectedFilter === 'K11' && item.grade !== 11) return false;
      if (selectedFilter === 'K12' && item.grade !== 12) return false;
      if (selectedFilter === 'Nhóm I' && item.group !== 'Nhóm I') return false;
      if (selectedFilter === 'Nhóm II' && item.group !== 'Nhóm II') return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return item.className.toLowerCase().includes(q) || item.teacherName.toLowerCase().includes(q);
      }
      return true;
    });
  }, [classes, selfStudyScores, weekInfo, selectedFilter, searchQuery, selfStudyConfig]);

  // Grouping for "Thi đua tự học": By Grades ("Khối 10", "Khối 11", "Khối 12")
  const selfStudyByGrade = useMemo(() => {
    const gradesMap = new Map<number, typeof selfStudyLeaderboard>();
    [10, 11, 12].forEach((g) => gradesMap.set(g, []));

    selfStudyLeaderboard.forEach((item) => {
      const g = item.grade || 10;
      if (!gradesMap.has(g)) {
        gradesMap.set(g, []);
      }
      gradesMap.get(g)!.push(item);
    });

    const result: Array<{ grade: number; gradeName: string; items: typeof selfStudyLeaderboard }> = [];
    [10, 11, 12].forEach((g) => {
      const items = gradesMap.get(g) || [];
      if (items.length > 0) {
        items.sort((a, b) => {
          if (a.isExempt && !b.isExempt) return 1;
          if (!a.isExempt && b.isExempt) return -1;
          return b.score - a.score || a.className.localeCompare(b.className);
        });
        result.push({
          grade: g,
          gradeName: `Khối ${g}`,
          items,
        });
      }
    });

    // Include other grades if any
    gradesMap.forEach((items, g) => {
      if (![10, 11, 12].includes(g) && items.length > 0) {
        items.sort((a, b) => {
          if (a.isExempt && !b.isExempt) return 1;
          if (!a.isExempt && b.isExempt) return -1;
          return b.score - a.score || a.className.localeCompare(b.className);
        });
        result.push({
          grade: g,
          gradeName: `Khối ${g}`,
          items,
        });
      }
    });

    return result;
  }, [selfStudyLeaderboard]);

  // Current User's Class Highlight or Top Class Highlight
  const highlightedClassUnderFlag = useMemo(() => {
    const userClassId = (user as any)?.classId;
    if (userClassId) {
      const userItem = summaries.find((s) => s.classId === userClassId);
      if (userItem) return userItem;
    }
    // Default to the rank 1 class overall
    return underFlagLeaderboard[0] || summaries[0] || null;
  }, [user, summaries, underFlagLeaderboard]);

  const highlightedClassSelfStudy = useMemo(() => {
    const userClassId = (user as any)?.classId;
    if (userClassId) {
      const userItem = selfStudyLeaderboard.find((s) => s.classId === userClassId);
      if (userItem) return userItem;
    }
    // Default to rank 1 overall
    return selfStudyLeaderboard[0] || null;
  }, [user, selfStudyLeaderboard]);

  // Export Excel
  const handleExportExcel = () => {
    if (activeSubTab === 'under-flag') {
      const data = underFlagLeaderboard.map((s, idx) => ({
        'Hạng chung': idx + 1,
        'Hạng nhóm': s.rank || idx + 1,
        'Lớp / Chi đoàn': s.className,
        'Khối': s.grade,
        'Nhóm thi đua': s.group,
        'Điểm SĐB': s.sdbScore.toFixed(3),
        'Điểm Trực tuần': s.dutyScore.toFixed(3),
        'Điểm Trung Bình': s.avgScore.toFixed(3),
        'Cờ luân lưu': s.hasFlag ? 'Có' : '',
        'Vắng P': s.absentPCount,
        'Vắng KP': s.absentKCount,
        'Đi trễ': s.lateCount,
        'Vi phạm': s.infractionSummaryText,
      }));
      const ws = XLSX.utils.json_to_sheet(data);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, `Thi_Dua_Duoi_Co_Tuan_${weekInfo?.weekNumber || 1}`);
      XLSX.writeFile(wb, `Bang_Xep_Hang_Duoi_Co_Tuan_${weekInfo?.weekNumber || 1}.xlsx`);
    } else {
      if (isSelfStudyWeekDisabled) return;
      const data = selfStudyLeaderboard.map((s, idx) => ({
        'Hạng': idx + 1,
        'Lớp / Chi đoàn': s.className,
        'Khối': s.grade,
        'Nhóm': s.group,
        'GVCN': s.teacherName,
        'Điểm Tự học': s.score.toFixed(2),
        'Số buổi hoàn thành': s.attendedCount,
        'Đánh giá': s.disciplineRating,
        'Ghi chú': s.note,
      }));
      const ws = XLSX.utils.json_to_sheet(data);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, `Thi_Dua_Tu_Hoc_Tuan_${weekInfo?.weekNumber || 1}`);
      XLSX.writeFile(wb, `Bang_Xep_Hang_Tu_Hoc_Tuan_${weekInfo?.weekNumber || 1}.xlsx`);
    }
  };

  const getFilterLabel = () => {
    return filterOptions.find((f) => f.id === selectedFilter)?.label || 'Tất cả các nhóm / khối';
  };

  const isFlagLocked = isWeekFlagLocked(weekInfo);
  const isSelfStudyLocked = isWeekSelfStudyLocked(weekInfo);
  const isSelfStudyWeekDisabled = isWeekSelfStudyDisabled(weekInfo);

  // Phân quyền xem bảng xếp hạng thi đua dưới cờ:
  // 1. Khi tuần đã khóa điểm: Khách và tất cả tài khoản đều xem được.
  // 2. Khi tuần chưa khóa: Chỉ Admin hoặc tài khoản có quyền admin mới xem được chế độ xem trước.
  const canViewFlagResults = useMemo(() => {
    if (isFlagLocked) return true;
    if (!user) return false;
    if (user.role === 'admin' || user.permissions?.includes('admin')) return true;
    return false;
  }, [isFlagLocked, user]);

  // Phân quyền xem bảng xếp hạng tự học:
  // 1. Khi tuần đã khóa điểm: Khách và tất cả tài khoản đều xem được.
  // 2. Khi tuần chưa khóa: Chỉ Admin hoặc tài khoản có quyền "3. Chấm điểm tự học" (nhap_tuhoc) mới xem được chế độ xem trước.
  const canViewSelfStudyResults = useMemo(() => {
    if (isSelfStudyLocked) return true;
    if (!user) return false;
    if (user.role === 'admin' || user.permissions?.includes('admin')) return true;
    if (user.permissions?.includes('nhap_tuhoc')) return true;
    return false;
  }, [isSelfStudyLocked, user]);

  return (
    <div className="space-y-6 font-sans animate-in fade-in duration-300">
      {/* 1. TOP MAIN CARD CONTAINER */}
      <div className="bg-white rounded-3xl p-5 sm:p-7 shadow-sm border border-slate-200/90 space-y-6">
        {/* Header with Green Trophy Icon & Filter Dropdown */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-100">
          <div className="flex items-center gap-3.5">
            {/* Green Rounded Trophy Badge */}
            <div className="w-12 h-12 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-md shadow-emerald-500/20 shrink-0">
              <Trophy className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2 flex-wrap">
                <span>BẢNG XẾP HẠNG</span>
                {effectiveSubTab === 'under-flag' ? (
                  isFlagLocked ? (
                    <span className="text-[11px] font-bold bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Đã khóa</span>
                    </span>
                  ) : canViewFlagResults ? (
                    <span className="text-[11px] font-bold bg-amber-300 text-amber-950 px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow-2xs">
                      <Eye className="w-3 h-3 text-amber-900" />
                      <span>Chưa khóa (Xem trước)</span>
                    </span>
                  ) : (
                    <span className="text-[11px] font-bold bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                      <Lock className="w-3 h-3" />
                      <span>Chưa khóa điểm dưới cờ</span>
                    </span>
                  )
                ) : (
                  isSelfStudyLocked ? (
                    <span className="text-[11px] font-bold bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Đã khóa</span>
                    </span>
                  ) : canViewSelfStudyResults ? (
                    <span className="text-[11px] font-bold bg-amber-300 text-amber-950 px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow-2xs">
                      <Eye className="w-3 h-3 text-amber-900" />
                      <span>Chưa khóa (Xem trước)</span>
                    </span>
                  ) : (
                    <span className="text-[11px] font-bold bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                      <Lock className="w-3 h-3" />
                      <span>Chưa khóa điểm tự học</span>
                    </span>
                  )
                )}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
                {effectiveSubTab === 'under-flag'
                  ? 'Thi đua dưới cờ chia theo 2 Nhóm thi đua'
                  : 'Thi đua tự học chia theo khối học'}
              </p>
            </div>
          </div>

          {/* Right Top Filter Dropdown */}
          <div className="flex items-center gap-2 relative">
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsFilterDropdownOpen(!isFilterDropdownOpen)}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs sm:text-sm font-bold shadow-2xs transition-all cursor-pointer"
              >
                <Filter className="w-3.5 h-3.5 text-slate-500" />
                <span>{getFilterLabel()}</span>
                <ChevronDown className="w-4 h-4 text-slate-400" />
              </button>

              {isFilterDropdownOpen && (
                <div className="absolute right-0 mt-1.5 w-52 bg-white rounded-2xl shadow-xl border border-slate-200 py-1.5 z-30 animate-in fade-in zoom-in-95 duration-150">
                  {filterOptions.map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => {
                        setSelectedFilter(opt.id);
                        setIsFilterDropdownOpen(false);
                      }}
                      className={`w-full text-left px-4 py-2 text-xs font-semibold flex items-center justify-between cursor-pointer transition-colors ${
                        selectedFilter === opt.id
                          ? 'bg-blue-50 text-[#00529C] font-bold'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {selectedFilter === opt.id && <span className="w-1.5 h-1.5 rounded-full bg-[#00529C]" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Quick Search */}
            <div className="relative hidden md:block w-44">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm lớp..."
                className="w-full pl-8 pr-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>

        {/* 2. SUB-TABS NAVIGATION (Chỉ hiển thị khi bật tính năng Thi đua tự học) */}
        {selfStudyEnabled ? (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="inline-flex p-1 bg-slate-100/90 rounded-2xl border border-slate-200 gap-1">
              <button
                onClick={() => setActiveSubTab('under-flag')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  effectiveSubTab === 'under-flag'
                    ? 'bg-[#00529C] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <Flag className={`w-4 h-4 ${effectiveSubTab === 'under-flag' ? 'text-red-400 fill-red-400' : 'text-red-500'}`} />
                <span>Thi đua dưới cờ</span>
              </button>

              <button
                onClick={() => setActiveSubTab('self-study')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  effectiveSubTab === 'self-study'
                    ? 'bg-[#00529C] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <GraduationCap className={`w-4 h-4 ${effectiveSubTab === 'self-study' ? 'text-emerald-300' : 'text-emerald-600'}`} />
                <span>Thi đua tự học</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setViewMode(viewMode === 'cards' ? 'table' : 'cards')}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all cursor-pointer"
              >
                {viewMode === 'cards' ? (
                  <>
                    <TableIcon className="w-3.5 h-3.5" />
                    <span>Dạng bảng</span>
                  </>
                ) : (
                  <>
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>Dạng thẻ vinh danh</span>
                  </>
                )}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-end pt-1">
            <button
              onClick={() => setViewMode(viewMode === 'cards' ? 'table' : 'cards')}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all cursor-pointer"
            >
              {viewMode === 'cards' ? (
                <>
                  <TableIcon className="w-3.5 h-3.5" />
                  <span>Dạng bảng</span>
                </>
              ) : (
                <>
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Dạng thẻ vinh danh</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* 3. CONTENT AREA CONDITIONAL ON SUB-TAB & RESPECTIVE LOCK STATUS */}
        {effectiveSubTab === 'under-flag' ? (
          !canViewFlagResults ? (
            <div className="py-12 sm:py-16 text-center space-y-4 bg-slate-50/60 rounded-3xl border border-slate-200">
              <div className="w-16 h-16 rounded-3xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto shadow-xs">
                <Lock className="w-8 h-8" />
              </div>
              <div className="max-w-md mx-auto space-y-2 px-4">
                <h3 className="text-lg font-black text-slate-900 uppercase">
                  Bảng xếp hạng thi đua dưới cờ chưa công bố
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Điểm thi đua dưới cờ của <strong>Tuần {weekInfo?.weekNumber || 1}</strong> hiện chưa được khóa trong <strong>Quản trị tuần học</strong>. Bảng xếp hạng và cờ luân lưu sẽ hiển thị chính thức sau khi Quản trị viên thực hiện khóa điểm.
                </p>
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-xs text-amber-900 text-left mt-3">
                  <div className="font-bold flex items-center gap-1 text-amber-800">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                    <span>Lưu ý:</span>
                  </div>
                  <p className="text-amber-800 font-medium mt-0.5">
                    Quản trị viên có thể đăng nhập để xem trước kết quả hoặc vào tab <strong>Quản trị tuần học</strong> để thực hiện khóa điểm thi đua dưới cờ.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Internal preview banner when week is not locked yet */}
              {!isFlagLocked && (
                <div className="bg-amber-50 border border-amber-200 text-amber-950 p-3.5 sm:p-4 rounded-2xl flex items-start sm:items-center gap-3 shadow-2xs">
                  <div className="w-8 h-8 rounded-xl bg-amber-200 text-amber-900 flex items-center justify-center font-bold text-xs shrink-0 mt-0.5 sm:mt-0">
                    <Eye className="w-4 h-4" />
                  </div>
                  <div className="text-xs">
                    <div className="font-black text-amber-950 flex items-center gap-1.5">
                      <span>CHẾ ĐỘ XEM TRƯỚC NỘI BỘ (TUẦN {weekInfo?.weekNumber || 1} CHƯA KHÓA ĐIỂM DƯỚI CỜ)</span>
                    </div>
                    <p className="text-amber-800 font-medium mt-0.5 leading-relaxed">
                      Chỉ Quản trị viên mới xem được bảng xếp hạng này để đối chiếu, theo dõi. Khách và người dùng khác sẽ xem được sau khi Quản trị viên thực hiện khóa điểm trong Quản trị tuần học.
                    </p>
                  </div>
                </div>
              )}

              {/* HERO BLUE CARDS (CHI ĐOÀN DẪN ĐẦU TỪNG NHÓM THI ĐUA) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {underFlagByGroup.map((groupBlock) => {
                  const topClass = groupBlock.items[0];
                  if (!topClass) return null;

                  return (
                    <div
                      key={groupBlock.groupName}
                      className="bg-[#1242BA] rounded-2xl sm:rounded-3xl p-4 sm:p-5 text-white shadow-md relative overflow-hidden border border-blue-900/40 select-none flex flex-col justify-between gap-3.5"
                    >
                      {/* Subtle background glow */}
                      <div className="absolute top-0 right-0 -mr-12 -mt-12 w-48 h-48 bg-white/10 rounded-full blur-xl pointer-events-none" />

                      {/* Top: Rank Badge + Class Name */}
                      <div className="relative z-10 flex items-start gap-3">
                        <div className="w-12 h-12 rounded-xl bg-[#FACC15] text-slate-950 flex items-center justify-center font-black text-xl shadow-xs shrink-0 ring-2 ring-amber-300/60">
                          #1
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-blue-200">
                              HẠNG NHẤT {groupBlock.groupName.toUpperCase()}
                            </span>
                          </div>
                          <div className="text-base sm:text-lg font-black tracking-tight text-white flex items-center gap-1.5 flex-wrap mt-0.5">
                            <span className="truncate">CHI ĐOÀN {topClass.className}</span>
                            <span className="text-[10px] bg-red-600 text-amber-200 px-2 py-0.5 rounded-full font-bold shadow-2xs border border-amber-300/40 flex items-center gap-1 shrink-0">
                              <Flag className="w-2.5 h-2.5 fill-amber-200" />
                              <span>Cờ luân lưu 🚩</span>
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Bottom: Compact 2 Stats Capsule: ĐIỂM THI ĐUA & VẮNG (P/K) */}
                      <div className="relative z-10 bg-white/10 backdrop-blur-xs rounded-xl border border-white/15 p-2.5 flex items-center justify-around divide-x divide-white/20 gap-2">
                        <div className="text-center px-2 flex-1">
                          <div className="text-[9px] sm:text-[10px] text-blue-200 font-extrabold uppercase tracking-wider">
                            ĐIỂM THI ĐUA
                          </div>
                          <div className="text-base sm:text-lg font-black font-mono text-white">
                            {topClass.avgScore.toFixed(2)}
                          </div>
                        </div>

                        <div className="text-center px-2 flex-1">
                          <div className="text-[9px] sm:text-[10px] text-blue-200 font-extrabold uppercase tracking-wider whitespace-nowrap">
                            VẮNG (P/K)
                          </div>
                          <div className="text-xs sm:text-sm font-black text-white font-mono">
                            {topClass.absentPCount}P / {topClass.absentKCount}K
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* VIEW MODE: CARDS OR TABLE */}
              {viewMode === 'cards' ? (
                <div className="space-y-8 pt-2">
                  {underFlagByGroup.map((groupBlock) => (
                    <div key={groupBlock.groupName} className="space-y-3.5">
                      {/* Section Group Header */}
                      <div className="flex items-center justify-between bg-slate-50/80 px-4 py-2.5 rounded-2xl border border-slate-200/80">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-xs shadow-2xs">
                            <Layers className="w-4 h-4" />
                          </div>
                          <h2 className="text-sm sm:text-base font-black text-slate-800 tracking-tight">
                            {groupBlock.groupName}
                          </h2>
                          <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-100 text-[#00529C] font-bold">
                            {groupBlock.items.length} Chi đoàn
                          </span>
                        </div>

                        {groupBlock.items.length > 0 && (
                          <div className="text-xs font-semibold text-slate-500 hidden sm:block">
                            Hạng Nhất: <strong className="text-slate-800">{groupBlock.items[0]?.className}</strong> ({groupBlock.items[0]?.avgScore.toFixed(2)}điểm)
                          </div>
                        )}
                      </div>

                      {/* Cards Stack for this Group */}
                      <div className="space-y-2.5">
                        {groupBlock.items.map((item, index) => {
                          const rank = index + 1;
                          return (
                            <LeaderboardRowCard
                              key={item.classId}
                              rank={rank}
                              className={item.className}
                              score={item.avgScore}
                              hasFlag={item.hasFlag}
                              isSelfStudy={false}
                              onClick={() => onSelectClass(item.classId)}
                            />
                          );
                        })}
                      </div>
                    </div>
                  ))}

                  {underFlagByGroup.length === 0 && (
                    <div className="text-center py-12 bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-slate-500">
                      <AlertCircle className="w-8 h-8 mx-auto text-slate-400 mb-2" />
                      <p className="font-semibold text-sm">Không tìm thấy chi đoàn nào thuộc bộ lọc</p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-6">
                  {underFlagByGroup.map((groupBlock) => (
                    <div key={groupBlock.groupName} className="space-y-2">
                      <div className="flex items-center gap-2 px-1 font-black text-sm text-slate-800">
                        <Layers className="w-4 h-4 text-blue-600" />
                        <span>{groupBlock.groupName} ({groupBlock.items.length} Chi đoàn)</span>
                      </div>

                      <div className="overflow-x-auto rounded-2xl border border-slate-200">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="bg-slate-100 text-slate-700 font-bold uppercase tracking-wider border-b border-slate-200 text-[11px]">
                              <th className="py-3 px-3 text-center w-14">Hạng</th>
                              <th className="py-3 px-4 text-center">Chi đoàn</th>
                              <th className="py-3 px-3 text-center">Điểm SĐB</th>
                              <th className="py-3 px-3 text-center">Điểm Trực</th>
                              <th className="py-3 px-4 text-center font-black text-[#00529C]">ĐIỂM TB</th>
                              <th className="py-3 px-3 text-center whitespace-nowrap">Vắng (P/K)</th>
                              <th className="py-3 px-4">Tình trạng Nội quy / Vi phạm</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                            {groupBlock.items.map((item, idx) => (
                              <tr
                                key={item.classId}
                                className={`hover:bg-blue-50/40 transition-colors ${
                                  item.hasFlag ? 'bg-amber-50/60 font-semibold border-l-4 border-l-red-600' : ''
                                }`}
                              >
                                <td className="py-3 px-3 text-center font-bold font-mono">
                                  {idx + 1}
                                </td>
                                <td className="py-3 px-4 text-center">
                                  <div className="flex items-center justify-center gap-2">
                                    <span className="font-bold text-slate-900">
                                      {item.className}
                                    </span>
                                    {item.hasFlag && (
                                      <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-red-600 text-white shadow-2xs shrink-0" title="Nhận cờ thi đua">
                                        <Flag className="w-3 h-3 text-amber-300 fill-amber-300" />
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="py-3 px-3 text-center font-mono text-slate-600">{item.sdbScore.toFixed(2)}</td>
                                <td className="py-3 px-3 text-center font-mono text-slate-600">{item.dutyScore.toFixed(2)}</td>
                                <td className="py-3 px-4 text-center font-black text-[#00529C] font-mono text-sm">
                                  {item.avgScore.toFixed(2)}
                                </td>
                                <td className="py-3 px-3 text-center font-mono whitespace-nowrap font-bold text-red-600">
                                  {item.absentPCount}P / {item.absentKCount}K
                                </td>
                                <td className="py-3 px-4 text-slate-600 truncate max-w-xs">{item.infractionSummaryText}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        ) : (
          isSelfStudyWeekDisabled ? (
            <div className="py-12 sm:py-16 text-center space-y-4 bg-slate-50/60 rounded-3xl border border-slate-200">
              <div className="w-16 h-16 rounded-3xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto shadow-xs">
                <PowerOff className="w-8 h-8 text-rose-600" />
              </div>
              <div className="max-w-md mx-auto space-y-2 px-4">
                <h3 className="text-lg font-black text-slate-900 uppercase">
                  Tuần này không tính thi đua tự học
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Kết quả tự học của tuần này không áp dụng xếp hạng và không trao cờ luân lưu.
                </p>
              </div>
            </div>
          ) : !canViewSelfStudyResults ? (
            <div className="py-12 sm:py-16 text-center space-y-4 bg-slate-50/60 rounded-3xl border border-slate-200">
              <div className="w-16 h-16 rounded-3xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto shadow-xs">
                <Lock className="w-8 h-8" />
              </div>
              <div className="max-w-md mx-auto space-y-2 px-4">
                <h3 className="text-lg font-black text-slate-900 uppercase">
                  Bảng xếp hạng thi đua tự học chưa công bố
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Điểm thi đua tự học của <strong>Tuần {weekInfo?.weekNumber || 1}</strong> hiện chưa được khóa trong <strong>Quản trị tuần học</strong>. Bảng xếp hạng và cờ thi đua tự học sẽ hiển thị chính thức sau khi Quản trị viên thực hiện khóa điểm.
                </p>
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-xs text-amber-900 text-left mt-3">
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
            <div className="space-y-6">
              {/* Internal preview banner when week is not locked yet */}
              {!isSelfStudyLocked && (
                <div className="bg-amber-50 border border-amber-200 text-amber-950 p-3.5 sm:p-4 rounded-2xl flex items-start sm:items-center gap-3 shadow-2xs">
                  <div className="w-8 h-8 rounded-xl bg-amber-200 text-amber-900 flex items-center justify-center font-bold text-xs shrink-0 mt-0.5 sm:mt-0">
                    <Eye className="w-4 h-4" />
                  </div>
                  <div className="text-xs">
                    <div className="font-black text-amber-950 flex items-center gap-1.5">
                      <span>CHẾ ĐỘ XEM TRƯỚC NỘI BỘ (TUẦN {weekInfo?.weekNumber || 1} CHƯA KHÓA ĐIỂM CHÍNH THỨC)</span>
                    </div>
                    <p className="text-amber-800 font-medium mt-0.5 leading-relaxed">
                      Chỉ Quản trị viên và Cán bộ có quyền <strong>Chấm điểm tự học</strong> mới xem được bảng xếp hạng này để đối chiếu, theo dõi. Khách và tài khoản khác sẽ xem được sau khi Quản trị viên khóa điểm trong Quản trị tuần học.
                    </p>
                  </div>
                </div>
              )}

              {/* HERO BLUE CARDS (CHI ĐOÀN DẪN ĐẦU TỪNG KHỐI) */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                {selfStudyByGrade.map((gradeBlock) => {
                  const rank1Items = gradeBlock.items.filter((i) => !i.isExempt && i.gradeRank === 1);
                  const flaggedItems = rank1Items.filter((i) => i.hasFlag);
                  const displayTop = flaggedItems[0] || rank1Items[0] || gradeBlock.items[0];
                  if (!displayTop) return null;

                  const hasAwardedFlag = flaggedItems.length > 0;
                  const isTieNoFlag = rank1Items.length > 1 && !hasAwardedFlag;
                  const displayNames = hasAwardedFlag
                    ? flaggedItems.map((i) => i.className).join(', ')
                    : rank1Items.length > 1
                    ? rank1Items.map((i) => i.className).join(', ')
                    : displayTop.className;

                  return (
                    <div
                      key={gradeBlock.gradeName}
                      className="bg-[#1242BA] rounded-2xl sm:rounded-3xl p-4 text-white shadow-md relative overflow-hidden border border-blue-900/40 select-none flex flex-col justify-between gap-3.5"
                    >
                      {/* Subtle background glow */}
                      <div className="absolute top-0 right-0 -mr-12 -mt-12 w-48 h-48 bg-white/10 rounded-full blur-xl pointer-events-none" />

                      {/* Top: Rank Badge + Class Name */}
                      <div className="relative z-10 flex items-start gap-3">
                        <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-[#FACC15] text-slate-950 flex items-center justify-center font-black text-lg sm:text-xl shadow-xs shrink-0 ring-2 ring-amber-300/60">
                          #1
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-blue-200">
                              HẠNG NHẤT {gradeBlock.gradeName.toUpperCase()}
                            </span>
                          </div>
                          <div className="text-base font-black tracking-tight text-white flex items-center gap-1.5 flex-wrap mt-0.5">
                            <span className="truncate">CHI ĐOÀN {displayNames}</span>
                            {hasAwardedFlag ? (
                              <span className="text-[10px] bg-red-600 text-amber-200 px-2 py-0.5 rounded-full font-bold shadow-2xs border border-amber-300/40 flex items-center gap-1 shrink-0">
                                <Flag className="w-2.5 h-2.5 fill-amber-200" />
                                <span>Cờ luân lưu 🚩</span>
                              </span>
                            ) : isTieNoFlag ? (
                              <span className="text-[10px] bg-amber-400/20 text-amber-200 px-2 py-0.5 rounded-full font-bold border border-amber-300/40 shrink-0">
                                Đồng hạng 1 • Không trao cờ
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>

                      {/* Bottom: Compact 2 Stats Capsule: ĐIỂM TỰ HỌC & SỐ BUỔI TỰ HỌC */}
                      <div className="relative z-10 bg-white/10 backdrop-blur-xs rounded-xl border border-white/15 p-2.5 flex items-center justify-around divide-x divide-white/20 gap-2">
                        <div className="text-center px-2 flex-1">
                          <div className="text-[9px] text-blue-200 font-extrabold uppercase tracking-wider">
                            ĐIỂM TỰ HỌC
                          </div>
                          <div className="text-sm sm:text-base font-black font-mono text-white">
                            {displayTop.isExempt ? '—' : displayTop.score.toFixed(2)}
                          </div>
                        </div>

                        <div className="text-center px-2 flex-1">
                          <div className="text-[9px] text-blue-200 font-extrabold uppercase tracking-wider whitespace-nowrap">
                            SỐ BUỔI TỰ HỌC
                          </div>
                          <div className="text-xs sm:text-sm font-black text-white font-mono">
                            {displayTop.isExempt ? 'Miễn' : `${displayTop.attendedCount} buổi`}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* VIEW MODE: CARDS OR TABLE */}
              {viewMode === 'cards' ? (
                <div className="space-y-8 pt-2">
                  {selfStudyByGrade.map((gradeBlock) => (
                    <div key={gradeBlock.gradeName} className="space-y-3.5">
                      {/* Section Grade Header */}
                      <div className="flex items-center justify-between bg-slate-50/80 px-4 py-2.5 rounded-2xl border border-slate-200/80">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold text-xs shadow-2xs">
                            <GraduationCap className="w-4 h-4" />
                          </div>
                          <h2 className="text-sm sm:text-base font-black text-slate-800 tracking-tight">
                            {gradeBlock.gradeName}
                          </h2>
                          <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                            {gradeBlock.items.length} Chi đoàn
                          </span>
                        </div>

                        {gradeBlock.items.length > 0 && (
                          <div className="text-xs font-semibold text-slate-500 hidden sm:block">
                            Hạng Nhất khối: <strong className="text-slate-800">{gradeBlock.items[0]?.className}</strong> ({gradeBlock.items[0]?.isExempt ? 'Miễn' : `${gradeBlock.items[0]?.score.toFixed(2)}điểm`})
                          </div>
                        )}
                      </div>

                      {/* Cards Stack for this Grade */}
                      <div className="space-y-2.5">
                        {gradeBlock.items.map((item, index) => {
                          const rank = item.gradeRank || index + 1;
                          return (
                            <LeaderboardRowCard
                              key={item.classId}
                              rank={rank}
                              className={item.className}
                              score={item.score}
                              hasFlag={item.hasFlag}
                              isSelfStudy={true}
                              onClick={() => onSelectClass(item.classId)}
                            />
                          );
                        })}
                      </div>
                    </div>
                  ))}

                  {selfStudyByGrade.length === 0 && (
                    <div className="text-center py-12 bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-slate-500">
                      <AlertCircle className="w-8 h-8 mx-auto text-slate-400 mb-2" />
                      <p className="font-semibold text-sm">Không tìm thấy chi đoàn nào thuộc bộ lọc</p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-6">
                  {selfStudyByGrade.map((gradeBlock) => (
                    <div key={gradeBlock.gradeName} className="space-y-2">
                      <div className="flex items-center gap-2 px-1 font-black text-sm text-slate-800">
                        <GraduationCap className="w-4 h-4 text-emerald-600" />
                        <span>{gradeBlock.gradeName} ({gradeBlock.items.length} Chi đoàn)</span>
                      </div>

                      <div className="overflow-x-auto rounded-2xl border border-slate-200 shadow-2xs bg-white">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="bg-slate-100 text-slate-700 font-extrabold uppercase tracking-wider border-b border-slate-200 text-[11px]">
                              <th className="py-3 px-3 text-center w-16">KHỐI</th>
                              <th className="py-3 px-4">CHI ĐOÀN</th>
                              <th className="py-3 px-3 text-center font-mono">BUỔI 1 (TB)</th>
                              <th className="py-3 px-3 text-center font-mono">BUỔI 2 (TB)</th>
                              <th className="py-3 px-3 text-center font-mono">BUỔI 3 (TB)</th>
                              <th className="py-3 px-4 text-center font-black text-[#00529C]">TRUNG BÌNH TUẦN</th>
                              <th className="py-3 px-3 text-center w-24">HẠNG KHỐI</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                            {gradeBlock.items.map((item, idx) => {
                              const rank = item.gradeRank || idx + 1;
                              const isRank1 = !item.isExempt && rank === 1;
                              return (
                                <tr
                                  key={item.classId}
                                  className={`hover:bg-blue-50/40 transition-colors ${
                                    isRank1 ? 'bg-amber-50/50 font-semibold' : ''
                                  }`}
                                >
                                  <td className="py-3 px-3 text-center font-bold text-slate-600">
                                    {gradeBlock.gradeName.replace('Khối ', '')}
                                  </td>
                                  <td className="py-3 px-4">
                                    <div className="flex items-center gap-2">
                                      <span className="font-extrabold text-slate-950">
                                        {item.className}
                                      </span>
                                      {item.hasFlag && (
                                        <span
                                          className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-red-600 text-white shadow-2xs shrink-0"
                                          title="Nhận cờ thi đua tự học"
                                        >
                                          <Flag className="w-3 h-3 text-amber-300 fill-amber-300" />
                                        </span>
                                      )}
                                      {item.isTieRank1 && !item.hasFlag && (
                                        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-bold text-[10px] whitespace-nowrap">
                                          Đồng hạng 1
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="py-3 px-3 text-center font-mono text-slate-700">
                                    {item.session1IsExempt ? (
                                      <span className="font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded text-[10px]">Miễn</span>
                                    ) : item.session1Avg !== null && item.session1Avg !== undefined ? (
                                      item.session1Avg.toFixed(2)
                                    ) : (
                                      '-'
                                    )}
                                  </td>
                                  <td className="py-3 px-3 text-center font-mono text-slate-700">
                                    {item.session2IsExempt ? (
                                      <span className="font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded text-[10px]">Miễn</span>
                                    ) : item.session2Avg !== null && item.session2Avg !== undefined ? (
                                      item.session2Avg.toFixed(2)
                                    ) : (
                                      '-'
                                    )}
                                  </td>
                                  <td className="py-3 px-3 text-center font-mono text-slate-700">
                                    {item.session3IsExempt ? (
                                      <span className="font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded text-[10px]">Miễn</span>
                                    ) : item.session3Avg !== null && item.session3Avg !== undefined ? (
                                      item.session3Avg.toFixed(2)
                                    ) : (
                                      '-'
                                    )}
                                  </td>
                                  <td className="py-3 px-4 text-center font-black text-[#00529C] font-mono text-sm">
                                    {item.isExempt ? '—' : item.score.toFixed(2)}
                                  </td>
                                  <td className="py-3 px-3 text-center">
                                    <span
                                      className={`inline-flex items-center justify-center px-2.5 py-0.5 rounded-full font-black text-xs font-mono ${
                                        isRank1
                                          ? 'bg-amber-400 text-slate-950 ring-1 ring-amber-500/50 shadow-2xs'
                                          : rank === 2
                                          ? 'bg-emerald-200 text-emerald-950 font-bold'
                                          : rank === 3
                                          ? 'bg-purple-200 text-purple-950 font-bold'
                                          : 'text-slate-700 font-bold'
                                      }`}
                                    >
                                      {rank}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        )}
      </div>
    </div>
  );
};

/* =========================================================================
   REUSABLE GAMIFIED LEADERBOARD CARD COMPONENT (Matching User's Reference Image)
   - Rounded pill cards (rounded-2xl) with pastel solid background
   - Rank 1: Yellow (#FED440) + Crown icon 👑
   - Rank 2: Mint green (#72E6BE) + Leaf icon 🍃
   - Rank 3: Lavender purple (#C7C4FF) + Dna/Helix icon 🧬
   - Rank 4 (Under flag): Sky cyan (#7BE1FD) + Microscope icon 🔬
   - Rank 5 (Under flag): Soft pink (#FFB3C6) + Droplet icon 💧
   - Rank 4+ (Self study) / Rank 6+ (Under flag): Clean white/gray card with #rank
   - Avatar circle in white with class code/initial
   - Right side: Score number + "ĐIỂM" below (typography directly on card)
========================================================================= */
interface LeaderboardRowCardProps {
  rank: number;
  className: string;
  subtitle?: string;
  score: number;
  hasFlag?: boolean;
  isSelfStudy?: boolean;
  onClick?: () => void;
}

const LeaderboardRowCard: React.FC<LeaderboardRowCardProps> = ({
  rank,
  className,
  subtitle,
  score,
  hasFlag,
  isSelfStudy = false,
  onClick,
}) => {
  // Extract clean avatar text (e.g. "Chi đoàn 12C1" -> "12C1", "10A2" -> "10A2")
  const avatarText = className.replace(/Chi đoàn\s*/i, '').trim() || className;

  // Self Study: Only Top 3 have special colored cards (Rank 4+ are elegant white/gray cards)
  // Under Flag: Top 5 have special colored cards (Rank 6+ are elegant white/gray cards)
  const isColoredRank = isSelfStudy ? rank <= 3 : rank <= 5;
  const isTop3 = rank <= 3;

  let bgClass = 'bg-white hover:bg-slate-50/95';
  let borderClass = 'border-slate-200/90';
  let cardElevationClass = 'honor-card-default';
  let scoreUnitColor = 'text-slate-500';
  let avatarTextColor = 'text-slate-700';
  let avatarBorderColor = 'border-slate-300/80';
  let avatarBg = 'bg-slate-100';
  let sparkleColor = '';

  // Left marker element (Special icon for Top colored ranks, or crisp #Rank badge for normal ranks)
  let leftMarker: React.ReactNode = null;

  if (isColoredRank && rank === 1) {
    bgClass = 'bg-[#FED440]'; // Vibrant Warm Golden Yellow
    borderClass = 'border-[#E6BC24]';
    cardElevationClass = 'honor-card-top1 animate-golden-pulse';
    scoreUnitColor = 'text-[#854D0E]';
    avatarTextColor = 'text-[#854D0E]';
    avatarBorderColor = 'border-[#E6BC24]';
    avatarBg = 'bg-white';
    sparkleColor = 'text-[#854D0E]';

    leftMarker = (
      <div
        className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center shrink-0 animate-gentle-float group-hover:scale-125 group-hover:rotate-12 transition-transform duration-300 ease-out drop-shadow-xs"
        style={{ animationDelay: '0s' }}
        title="Hạng Nhất"
      >
        <Crown className="w-6 h-6 sm:w-7 sm:h-7 text-[#854D0E] stroke-[2.4]" />
      </div>
    );
  } else if (isColoredRank && rank === 2) {
    bgClass = 'bg-[#72E6BE]'; // Mint Teal / Green
    borderClass = 'border-[#50CE9F]';
    cardElevationClass = 'honor-card-top2 animate-emerald-pulse';
    scoreUnitColor = 'text-[#065F46]';
    avatarTextColor = 'text-[#065F46]';
    avatarBorderColor = 'border-[#50CE9F]';
    avatarBg = 'bg-white';
    sparkleColor = 'text-[#065F46]';

    leftMarker = (
      <div
        className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center shrink-0 animate-gentle-float group-hover:scale-125 group-hover:rotate-12 transition-transform duration-300 ease-out drop-shadow-xs"
        style={{ animationDelay: '0.4s' }}
        title="Hạng Nhì"
      >
        <Leaf className="w-6 h-6 sm:w-7 sm:h-7 text-[#065F46] stroke-[2.4]" />
      </div>
    );
  } else if (isColoredRank && rank === 3) {
    bgClass = 'bg-[#C7C4FF]'; // Lavender / Periwinkle Purple
    borderClass = 'border-[#AAA5FA]';
    cardElevationClass = 'honor-card-top3 animate-purple-pulse';
    scoreUnitColor = 'text-[#4A2085]';
    avatarTextColor = 'text-[#4A2085]';
    avatarBorderColor = 'border-[#AAA5FA]';
    avatarBg = 'bg-white';
    sparkleColor = 'text-[#4A2085]';

    leftMarker = (
      <div
        className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center shrink-0 animate-gentle-float group-hover:scale-125 group-hover:rotate-12 transition-transform duration-300 ease-out drop-shadow-xs"
        style={{ animationDelay: '0.8s' }}
        title="Hạng Ba"
      >
        <Dna className="w-6 h-6 sm:w-7 sm:h-7 text-[#4A2085] stroke-[2.4]" />
      </div>
    );
  } else if (isColoredRank && rank === 4) {
    // Only in Under Flag
    bgClass = 'bg-[#7BE1FD]'; // Cyan / Sky Blue
    borderClass = 'border-[#55CDEB]';
    cardElevationClass = 'honor-card-top4';
    scoreUnitColor = 'text-[#08698A]';
    avatarTextColor = 'text-[#08698A]';
    avatarBorderColor = 'border-[#55CDEB]';
    avatarBg = 'bg-white';

    leftMarker = (
      <div
        className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center shrink-0 animate-gentle-float group-hover:scale-125 group-hover:rotate-12 transition-transform duration-300 ease-out drop-shadow-xs"
        style={{ animationDelay: '1.2s' }}
        title="Hạng Tư"
      >
        <Microscope className="w-6 h-6 sm:w-7 sm:h-7 text-[#08698A] stroke-[2.4]" />
      </div>
    );
  } else if (isColoredRank && rank === 5) {
    // Only in Under Flag
    bgClass = 'bg-[#FFB3C6]'; // Soft Rose / Coral Pink
    borderClass = 'border-[#FA90AA]';
    cardElevationClass = 'honor-card-top5';
    scoreUnitColor = 'text-[#991B39]';
    avatarTextColor = 'text-[#991B39]';
    avatarBorderColor = 'border-[#FA90AA]';
    avatarBg = 'bg-white';

    leftMarker = (
      <div
        className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center shrink-0 animate-gentle-float group-hover:scale-125 group-hover:rotate-12 transition-transform duration-300 ease-out drop-shadow-xs"
        style={{ animationDelay: '1.6s' }}
        title="Hạng Năm"
      >
        <Droplet className="w-6 h-6 sm:w-7 sm:h-7 text-[#991B39] stroke-[2.4]" />
      </div>
    );
  } else {
    // Normal White / Gray Card (Rank 4+ for Self Study, Rank 6+ for Under Flag)
    // Clear, crisp #Rank badge
    leftMarker = (
      <div
        className="w-9 h-8 sm:w-10 sm:h-9 rounded-xl bg-slate-100 border border-slate-300/90 text-slate-700 font-mono font-black text-xs sm:text-sm flex items-center justify-center shrink-0 shadow-2xs group-hover:bg-slate-200/80 transition-colors"
        title={`Hạng ${rank}`}
      >
        #{rank}
      </div>
    );
  }

  return (
    <div
      onClick={onClick}
      className={`
        group relative w-full ${bgClass} ${borderClass} border
        rounded-2xl sm:rounded-[22px] px-3.5 sm:px-5 py-3 sm:py-3.5
        shadow-xs honor-card ${cardElevationClass} cursor-pointer select-none
        overflow-hidden flex items-center justify-between gap-3 active:scale-[0.99]
      `}
    >
      {/* Light shimmer sweep reflection across the card on hover */}
      <div className="card-shimmer-beam absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent skew-x-12 z-0" />

      {/* Twinkling sparkle star for Top 3 ranks */}
      {isTop3 && sparkleColor && (
        <Sparkles
          className={`w-4 h-4 sm:w-4.5 sm:h-4.5 ${sparkleColor} opacity-70 animate-sparkle-twinkle absolute top-2 right-2 sm:top-2.5 sm:right-3 pointer-events-none`}
        />
      )}

      {/* Left side: Rank Marker, Avatar Circle, Name */}
      <div className="relative z-10 flex items-center gap-2.5 sm:gap-4 min-w-0">
        {/* 1. Rank Marker Icon (Floating animate-gentle-float) or crisp #Rank Badge */}
        {leftMarker}

        {/* 2. Chi đoàn Avatar Circle (Khung tròn avatar riêng biệt trước tên chi đoàn) */}
        <div
          className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full ${avatarBg} border-2 ${avatarBorderColor} ${avatarTextColor} font-black text-xs sm:text-sm flex items-center justify-center shrink-0 shadow-xs ring-2 ring-black/5 group-hover:scale-110 group-hover:ring-white transition-all duration-200`}
          title={`Avatar Chi đoàn ${className}`}
        >
          {avatarText.length <= 4 ? avatarText : avatarText.slice(0, 3)}
        </div>

        {/* 3. Class Name & Subtitle */}
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold sm:font-black text-base sm:text-lg text-slate-900 tracking-tight font-sans">
              Chi đoàn {className}
            </span>
            {hasFlag && (
              <span className="text-[10px] sm:text-[11px] bg-red-600 text-white font-black px-2.5 py-0.5 rounded-full shadow-2xs flex items-center gap-1 shrink-0 animate-pulse">
                <Flag className="w-2.5 h-2.5 fill-white text-white" />
                <span>Cờ thi đua</span>
              </span>
            )}
          </div>
          {subtitle && (
            <p className="text-xs text-slate-800/85 font-medium truncate mt-0.5">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {/* Right side: Score Number with "ĐIỂM" underneath directly on card background */}
      <div className="relative z-10 text-right shrink-0 pr-1 sm:pr-2">
        <div className="text-2xl sm:text-3xl font-black font-sans text-slate-950 leading-none tracking-tight group-hover:scale-105 transition-transform duration-200">
          {score.toFixed(score % 1 === 0 ? 0 : 2)}
        </div>
        <div
          className={`text-[10px] sm:text-[11px] font-black uppercase tracking-wider ${scoreUnitColor} leading-tight mt-1 text-center`}
        >
          ĐIỂM
        </div>
      </div>
    </div>
  );
};


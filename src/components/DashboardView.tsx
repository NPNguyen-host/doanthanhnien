import React, { useState, useMemo } from 'react';
import {
  Users,
  TrendingUp,
  Award,
  Flag,
  AlertTriangle,
  Search,
  BarChart3,
  Layers,
  Flame,
  PieChart as PieIcon,
  ChevronRight,
  CheckCircle2,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  GraduationCap,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  BookOpen,
  Sparkles,
  Star,
  Medal,
  Lock,
  Eye,
  PowerOff,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
  ComposedChart,
} from 'recharts';
import {
  ClassItem,
  InfractionCategory,
  InfractionRecord,
  SDBScore,
  WeekInfo,
  ClassWeeklySummary,
  UserSession,
  SelfStudyScore,
  SelfStudyConfig,
  isWeekFlagLocked,
  isWeekSelfStudyLocked,
  isWeekSelfStudyDisabled,
} from '../types';
import {
  getAttendedSessionsCount,
  computeClassWeeklySelfStudyResult,
} from '../utils/selfStudyCalculations';

interface DashboardViewProps {
  selectedWeek: number;
  weeks: WeekInfo[];
  classes: ClassItem[];
  categories: InfractionCategory[];
  infractions: InfractionRecord[];
  sdbScores: SDBScore[];
  allSummariesPerWeek: Record<number, ClassWeeklySummary[]>;
  selfStudyScores?: SelfStudyScore[];
  selfStudyConfig?: SelfStudyConfig;
  onSelectClass: (classId: string) => void;
  onSelectWeek: (weekNumber: number) => void;
  onChangeTab?: (tab: string) => void;
  user?: UserSession | null;
}

const PIE_COLORS = [
  '#00529C',
  '#10B981',
  '#F59E0B',
  '#EF4444',
  '#06B6D4',
  '#8B5CF6',
  '#64748B',
  '#EC4899',
];

export const DashboardView: React.FC<DashboardViewProps> = ({
  selectedWeek,
  weeks,
  classes,
  categories,
  infractions,
  sdbScores,
  allSummariesPerWeek,
  selfStudyScores = [],
  selfStudyConfig,
  onSelectClass,
  onSelectWeek,
  onChangeTab,
  user,
}) => {
  // Filter States
  const [filterGroup, setFilterGroup] = useState<string>('ALL');
  const [filterGrade, setFilterGrade] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [insightTab, setInsightTab] = useState<'rank_shifts' | 'top_infractions'>('rank_shifts');

  // Current selected week summaries
  const currentSummaries = useMemo(() => {
    return allSummariesPerWeek[selectedWeek] || [];
  }, [allSummariesPerWeek, selectedWeek]);

  // Current week info & lock statuses
  const currentWeekInfo = useMemo(() => {
    return weeks.find((w) => w.weekNumber === selectedWeek);
  }, [weeks, selectedWeek]);

  const isFlagLocked = isWeekFlagLocked(currentWeekInfo);
  const isSelfStudyLocked = isWeekSelfStudyLocked(currentWeekInfo);

  // Phân quyền xem kết quả thi đua dưới cờ & báo cáo trực tuần:
  // 1. Khi tuần đã khóa điểm thi đua dưới cờ: Tất cả mọi người (kể cả khách chưa đăng nhập) đều xem được.
  // 2. Khi tuần chưa khóa: Chỉ Admin hoặc tài khoản có quyền admin mới xem trước được.
  const canViewFlagResults = useMemo(() => {
    if (isFlagLocked) return true;
    if (!user) return false;
    if (user.role === 'admin' || user.permissions?.includes('admin')) return true;
    return false;
  }, [isFlagLocked, user]);

  // Phân quyền xem kết quả thi đua tự học:
  // 1. Khi tuần đã khóa điểm tự học: Tất cả mọi người (kể cả khách chưa đăng nhập) đều xem được.
  // 2. Khi tuần chưa khóa: Chỉ Admin hoặc tài khoản có quyền "3. Chấm điểm tự học" (nhap_tuhoc) mới xem được để theo dõi/chấm điểm.
  const canViewSelfStudyResults = useMemo(() => {
    if (isSelfStudyLocked) return true;
    if (!user) return false;
    if (user.role === 'admin' || user.permissions?.includes('admin')) return true;
    if (user.permissions?.includes('nhap_tuhoc')) return true;
    return false;
  }, [isSelfStudyLocked, user]);

  // Filtered summaries for current week
  const filteredSummaries = useMemo(() => {
    return currentSummaries.filter((sum) => {
      if (filterGroup !== 'ALL' && sum.group !== filterGroup) return false;
      if (filterGrade !== 'ALL' && sum.grade !== Number(filterGrade)) return false;
      if (
        searchQuery &&
        !sum.className.toLowerCase().includes(searchQuery.toLowerCase()) &&
        !sum.classId.toLowerCase().includes(searchQuery.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [currentSummaries, filterGroup, filterGrade, searchQuery]);

  // KPI Calculations
  const totalClasses = classes.length;

  const topScore = useMemo(() => {
    if (!currentSummaries.length) return 20.0;
    return Math.max(...currentSummaries.map((s) => s.avgScore));
  }, [currentSummaries]);

  const flagWinners = useMemo(() => {
    if (!canViewFlagResults) return [];
    return currentSummaries.filter((s) => s.hasFlag);
  }, [currentSummaries, canViewFlagResults]);

  const weekInfractions = useMemo(() => {
    return infractions.filter((inf) => inf.week === selectedWeek);
  }, [infractions, selectedWeek]);

  const totalInfractionsCount = useMemo(() => {
    return weekInfractions.reduce((sum, inf) => sum + inf.quantity, 0);
  }, [weekInfractions]);

  const schoolAverage = useMemo(() => {
    if (!currentSummaries.length) return 0;
    const total = currentSummaries.reduce((sum, s) => sum + s.avgScore, 0);
    return Math.round((total / currentSummaries.length) * 1000) / 1000;
  }, [currentSummaries]);

  // Previous week comparison for school average
  const prevWeekAverage = useMemo(() => {
    const prevWeekSummaries = allSummariesPerWeek[selectedWeek - 1];
    if (!prevWeekSummaries || !prevWeekSummaries.length) return null;
    const total = prevWeekSummaries.reduce((sum, s) => sum + s.avgScore, 0);
    return Math.round((total / prevWeekSummaries.length) * 1000) / 1000;
  }, [allSummariesPerWeek, selectedWeek]);

  const avgScoreDiff = useMemo(() => {
    if (prevWeekAverage === null) return 0;
    return Math.round((schoolAverage - prevWeekAverage) * 1000) / 1000;
  }, [schoolAverage, prevWeekAverage]);

  // Chart Data 1: Score Comparison per Chi Đoàn (Current Week)
  const scoreComparisonData = useMemo(() => {
    const sorted = [...filteredSummaries].sort((a, b) => b.avgScore - a.avgScore);
    return sorted.map((s) => ({
      name: s.className,
      'Điểm SĐB': s.sdbScore,
      'Điểm Sổ Trực': s.dutyScore,
      'Điểm TB': s.avgScore,
      rank: s.rank,
      group: s.group,
      hasFlag: s.hasFlag,
    }));
  }, [filteredSummaries]);

  // Chart Data 2: Grade Level Average Performance (Khối 10 vs 11 vs 12)
  const gradePerformanceData = useMemo(() => {
    const grades = [10, 11, 12];
    return grades.map((g) => {
      const groupClasses = currentSummaries.filter((s) => s.grade === g);
      if (!groupClasses.length) return { grade: `Khối ${g}`, 'Điểm Trung Bình': 0, 'Số lớp 20 điểm': 0 };
      const avg =
        groupClasses.reduce((sum, s) => sum + s.avgScore, 0) / groupClasses.length;
      const perfectCount = groupClasses.filter((s) => s.avgScore >= 20.0).length;
      return {
        grade: `Khối ${g}`,
        'Điểm Trung Bình': Math.round(avg * 1000) / 1000,
        'Số lớp 20 điểm': perfectCount,
        'Tổng số lớp': groupClasses.length,
      };
    });
  }, [currentSummaries]);

  // Chart Data 3: Group Performance (Nhóm I vs Nhóm II)
  const groupPerformanceData = useMemo(() => {
    const groups: ('Nhóm I' | 'Nhóm II')[] = ['Nhóm I', 'Nhóm II'];
    return groups.map((grp) => {
      const items = currentSummaries.filter((s) => s.group === grp);
      const avgSDB = items.length
        ? items.reduce((sum, s) => sum + s.sdbScore, 0) / items.length
        : 0;
      const avgDuty = items.length
        ? items.reduce((sum, s) => sum + s.dutyScore, 0) / items.length
        : 0;
      const avgTotal = items.length
        ? items.reduce((sum, s) => sum + s.avgScore, 0) / items.length
        : 0;

      return {
        group: grp,
        'Điểm SĐB TB': Math.round(avgSDB * 1000) / 1000,
        'Điểm Sổ Trực TB': Math.round(avgDuty * 1000) / 1000,
        'Điểm Tổng TB': Math.round(avgTotal * 1000) / 1000,
      };
    });
  }, [currentSummaries]);

  // Insight Data: Rank Changes & Progress Compared to Previous Week
  const rankChangesData = useMemo(() => {
    const prevWeekNumber = selectedWeek - 1;
    const prevSummaries = allSummariesPerWeek[prevWeekNumber] || [];
    const prevMap = new Map<string, ClassWeeklySummary>(prevSummaries.map((s) => [s.classId, s]));

    const list = currentSummaries.map((curr) => {
      const prev = prevMap.get(curr.classId);
      const prevRank = prev ? prev.rank : null;
      const rankDiff = prevRank !== null ? prevRank - curr.rank : 0;
      const scoreDiff = prev ? Math.round((curr.avgScore - prev.avgScore) * 1000) / 1000 : 0;
      return {
        classId: curr.classId,
        className: curr.className,
        group: curr.group,
        grade: curr.grade,
        currentRank: curr.rank,
        prevRank,
        rankDiff,
        scoreDiff,
        currentAvgScore: curr.avgScore,
        prevAvgScore: prev?.avgScore ?? null,
        infractionsCount: curr.totalInfractionCount,
      };
    });

    const improved = list
      .filter((item) => item.rankDiff > 0)
      .sort((a, b) => b.rankDiff - a.rankDiff || b.scoreDiff - a.scoreDiff);

    const declined = list
      .filter((item) => item.rankDiff < 0)
      .sort((a, b) => a.rankDiff - b.rankDiff || a.scoreDiff - b.scoreDiff);

    const unchanged = list.filter((item) => item.rankDiff === 0 && item.prevRank !== null);

    return {
      hasPrevWeek: prevSummaries.length > 0,
      prevWeekNumber,
      improved,
      declined,
      unchanged,
      all: list,
    };
  }, [currentSummaries, allSummariesPerWeek, selectedWeek]);

  // Insight Data: Top Most Frequent Infractions This Week
  const topInfractionsData = useMemo(() => {
    const map: Record<string, { name: string; category: string; count: number; totalPoints: number; classes: Set<string> }> = {};
    weekInfractions.forEach((inf) => {
      const key = inf.categoryName?.trim() || 'Khác';
      if (!map[key]) {
        map[key] = {
          name: key,
          category: key,
          count: 0,
          totalPoints: 0,
          classes: new Set(),
        };
      }
      map[key].count += inf.quantity;
      map[key].totalPoints += inf.totalPenalty || 0;
      const clsName = classes.find((c) => c.id === inf.classId)?.name || inf.classId;
      map[key].classes.add(clsName);
    });

    const totalInfCount = weekInfractions.reduce((sum, inf) => sum + inf.quantity, 0) || 1;

    return Object.values(map)
      .map((item) => ({
        ...item,
        classCount: item.classes.size,
        percentage: Math.round((item.count / totalInfCount) * 100),
      }))
      .sort((a, b) => b.count - a.count || b.totalPoints - a.totalPoints)
      .slice(0, 5);
  }, [weekInfractions, classes]);

  // Chart Data: Infraction Categories Breakdown
  const infractionCategoryChartData = useMemo(() => {
    const map: Record<string, number> = {};
    weekInfractions.forEach((inf) => {
      const name = inf.categoryName || 'Khác';
      map[name] = (map[name] || 0) + inf.quantity;
    });

    const result = Object.keys(map).map((key) => ({
      name: key,
      value: map[key],
    }));

    if (result.length === 0) {
      return [{ name: 'Không có vi phạm', value: 1 }];
    }
    return result;
  }, [weekInfractions]);

  // Top Cleanest / Zero Infraction Classes
  const zeroInfractionClasses = useMemo(() => {
    return currentSummaries.filter((s) => s.totalInfractionCount === 0);
  }, [currentSummaries]);

  // Self-Study Status & Analytics Computations
  const isSelfStudyEnabled = selfStudyConfig?.enabled !== false;
  const isSelfStudyWeekDisabled = isWeekSelfStudyDisabled(currentWeekInfo);

  const weekSelfStudyScores = useMemo(() => {
    if (!isSelfStudyEnabled || !selfStudyScores || isSelfStudyWeekDisabled) return [];
    return selfStudyScores.filter((s) => s.week === selectedWeek);
  }, [selfStudyScores, selectedWeek, isSelfStudyEnabled, isSelfStudyWeekDisabled]);

  // Self-study leaders per grade (Khối 10, Khối 11, Khối 12)
  const selfStudyGradeLeaders = useMemo(() => {
    if (!isSelfStudyEnabled || isSelfStudyWeekDisabled) return [];

    return [10, 11, 12].map((grade) => {
      const gradeClasses = classes.filter((c) => c.grade === grade);
      const group = selfStudyConfig?.groups?.find(
        (g) => (g.grades && g.grades.includes(grade)) || g.grade === grade
      );
      const maxSessions = group?.sessionsPerWeek ?? 3;

      const scoredClasses = gradeClasses.map((cls) => {
        const scoreObj = weekSelfStudyScores.find((s) => s.classId === cls.id);
        const res = computeClassWeeklySelfStudyResult(cls, selectedWeek, selfStudyScores, weeks, selfStudyConfig);
        const isExempt = Boolean(scoreObj?.isExempt) || res.isExempt;
        const attendedCount = isExempt ? 0 : getAttendedSessionsCount(scoreObj || (res.hasScore ? res : null), maxSessions);
        const score = isExempt
          ? 0
          : (scoreObj?.score !== undefined ? scoreObj.score : (res.hasScore && res.avgScore > 0 ? res.avgScore : 100.0));

        return {
          classId: cls.id,
          className: cls.name,
          grade: cls.grade,
          teacherName: cls.homeroomTeacher || '',
          score,
          attendedCount,
          isExempt,
          disciplineRating: scoreObj?.disciplineRating ?? (score >= 90 ? 'Xuất sắc' : score >= 80 ? 'Tốt' : 'Khá'),
          hasFlag: Boolean(scoreObj?.hasFlag || res.hasFlag),
        };
      });

      const rankable = scoredClasses.filter((c) => !c.isExempt && c.attendedCount > 0);
      const candidates = rankable.length > 0 ? rankable : scoredClasses;
      candidates.sort((a, b) => b.score - a.score || a.className.localeCompare(b.className));
      const top = candidates[0];
      const avg = candidates.length > 0
        ? Number((candidates.reduce((acc, curr) => acc + curr.score, 0) / candidates.length).toFixed(3))
        : 100.0;

      return {
        grade,
        topClass: top,
        allClasses: scoredClasses,
        avgGradeScore: avg,
      };
    });
  }, [isSelfStudyEnabled, isSelfStudyWeekDisabled, weekSelfStudyScores, selfStudyScores, classes, weeks, selfStudyConfig, selectedWeek]);

  // Chart Data: Self-Study Grade Comparison
  const selfStudyGradeChartData = useMemo(() => {
    if (!isSelfStudyEnabled || isSelfStudyWeekDisabled) return [];
    return selfStudyGradeLeaders.map((g) => ({
      name: `Khối ${g.grade}`,
      'Điểm TB Tự Học': g.avgGradeScore,
      'Điểm Dẫn Đầu': g.topClass?.score || 100,
      leadingClass: g.topClass?.className || '',
    }));
  }, [isSelfStudyEnabled, isSelfStudyWeekDisabled, selfStudyGradeLeaders]);

  // Discipline rating distribution in self-study
  const selfStudyDisciplineChartData = useMemo(() => {
    if (!isSelfStudyEnabled || isSelfStudyWeekDisabled || weekSelfStudyScores.length === 0) return [];
    const counts: Record<string, number> = { 'Xuất sắc': 0, 'Tốt': 0, 'Khá': 0, 'Cần nhắc nhở': 0 };
    weekSelfStudyScores.forEach((s) => {
      const rating = s.disciplineRating || 'Xuất sắc';
      if (counts[rating] !== undefined) counts[rating]++;
      else counts['Xuất sắc']++;
    });
    return Object.entries(counts)
      .filter(([_, val]) => val > 0)
      .map(([name, value]) => ({ name, value }));
  }, [isSelfStudyEnabled, isSelfStudyWeekDisabled, weekSelfStudyScores]);

  // Ranked self-study classes grouped by Grade (Khối 10: 1->n, Khối 11: 1->n, Khối 12: 1->n)
  const selfStudyRankedByGrade = useMemo(() => {
    if (!isSelfStudyEnabled || isSelfStudyWeekDisabled) return [];
    
    const result: Array<{
      classId: string;
      className: string;
      grade: number;
      teacherName: string;
      score: number;
      attendedCount: number;
      isExempt: boolean;
      disciplineRating: string;
      hasFlag: boolean;
      rankInGrade: number;
    }> = [];

    [10, 11, 12].forEach((grade) => {
      const gradeClasses = classes.filter((c) => c.grade === grade);
      const group = selfStudyConfig?.groups?.find(
        (g) => (g.grades && g.grades.includes(grade)) || g.grade === grade
      );
      const maxSessions = group?.sessionsPerWeek ?? 3;

      const scoredList = gradeClasses.map((cls) => {
        const scoreObj = weekSelfStudyScores.find((s) => s.classId === cls.id);
        const res = computeClassWeeklySelfStudyResult(cls, selectedWeek, selfStudyScores, weeks, selfStudyConfig);
        const isExempt = Boolean(scoreObj?.isExempt) || res.isExempt;
        const attendedCount = isExempt ? 0 : getAttendedSessionsCount(scoreObj || (res.hasScore ? res : null), maxSessions);
        const score = isExempt
          ? 0
          : (scoreObj?.score !== undefined ? scoreObj.score : (res.hasScore && res.avgScore > 0 ? res.avgScore : 100.0));

        return {
          classId: cls.id,
          className: cls.name,
          grade: cls.grade,
          teacherName: cls.homeroomTeacher || '',
          score,
          attendedCount,
          isExempt,
          disciplineRating: scoreObj?.disciplineRating ?? (score >= 90 ? 'Xuất sắc' : score >= 80 ? 'Tốt' : 'Khá'),
          hasFlag: isSelfStudyLocked ? (scoreObj?.hasFlag ?? false) : Boolean(scoreObj?.hasFlag || res.hasFlag),
        };
      });

      scoredList.sort((a, b) => {
        if (a.isExempt && !b.isExempt) return 1;
        if (!a.isExempt && b.isExempt) return -1;
        return b.score - a.score || a.className.localeCompare(b.className);
      });
      
      let rankCounter = 1;
      scoredList.forEach((item) => {
        result.push({
          ...item,
          rankInGrade: item.isExempt ? 0 : rankCounter++,
        });
      });
    });

    return result;
  }, [isSelfStudyEnabled, isSelfStudyWeekDisabled, weekSelfStudyScores, selfStudyScores, classes, weeks, selfStudyConfig, selectedWeek, isSelfStudyLocked]);

  // Personalized Greeting
  const greetingText = user
    ? `👋 Xin chào, Thầy / Cô ${user.fullName || user.username}!`
    : '👋 Xin chào, Thầy / Cô!';

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      
      {/* 1. KHUNG BANNER CHÀO MỪNG (WELCOME BANNER) */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 shadow-xs border border-slate-200/80 flex flex-col sm:flex-row items-center justify-between gap-4 relative overflow-hidden">
        <div className="space-y-1.5 z-10">
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 flex items-center gap-2">
            <span>{greetingText}</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 font-medium">
            Xin thông tin đến Thầy / Cô tình hình ghi nhận nền nếp tuần {selectedWeek}
            {currentWeekInfo?.startDate && currentWeekInfo?.endDate
              ? ` (${currentWeekInfo.startDate} - ${currentWeekInfo.endDate})`
              : ''}
          </p>
        </div>

        {/* School Campus Vector Illustration */}
        <div className="shrink-0 flex items-center justify-center pointer-events-none select-none">
          <svg
            viewBox="0 0 240 85"
            className="w-52 sm:w-64 h-auto drop-shadow-xs"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            {/* Sun with Rays */}
            <circle cx="200" cy="20" r="13" fill="#FBBF24" />
            <circle cx="200" cy="20" r="17" stroke="#FDE68A" strokeWidth="2" strokeDasharray="3 3" />
            
            {/* Cloud */}
            <path
              d="M175 28 Q182 20 192 23 Q202 22 206 28 Z"
              fill="#FFFFFF"
              opacity="0.9"
            />

            {/* Grass Ground */}
            <ellipse cx="120" cy="76" rx="115" ry="9" fill="#86EFAC" />

            {/* Left Trees */}
            <rect x="22" y="48" width="5" height="24" fill="#92400E" rx="2" />
            <circle cx="24" cy="40" r="14" fill="#22C55E" />
            <circle cx="17" cy="44" r="10" fill="#16A34A" />

            <rect x="42" y="52" width="4" height="20" fill="#92400E" rx="1.5" />
            <circle cx="44" cy="45" r="11" fill="#15803D" />

            {/* School Building Base */}
            <rect x="68" y="32" width="104" height="42" rx="3" fill="#EA580C" />
            
            {/* Central Tower */}
            <rect x="98" y="20" width="44" height="54" rx="2" fill="#C2410C" />

            {/* Triangular Roofs */}
            <polygon points="120,4 92,20 148,20" fill="#B91C1C" />
            <polygon points="84,24 64,32 104,32" fill="#DC2626" />
            <polygon points="156,24 136,32 176,32" fill="#DC2626" />

            {/* Tower Clock */}
            <circle cx="120" cy="14" r="5.5" fill="#FEF08A" stroke="#78350F" strokeWidth="1" />
            <line x1="120" y1="12" x2="120" y2="14" stroke="#78350F" strokeWidth="1" />
            <line x1="120" y1="14" x2="122.5" y2="14" stroke="#78350F" strokeWidth="1" />

            {/* Windows Left */}
            <rect x="74" y="38" width="8" height="9" rx="1.5" fill="#FEF08A" />
            <rect x="85" y="38" width="8" height="9" rx="1.5" fill="#FEF08A" />
            <rect x="74" y="52" width="8" height="9" rx="1.5" fill="#FEF08A" />
            <rect x="85" y="52" width="8" height="9" rx="1.5" fill="#FEF08A" />

            {/* Windows Center */}
            <rect x="105" y="28" width="9" height="10" rx="1.5" fill="#FEF08A" />
            <rect x="126" y="28" width="9" height="10" rx="1.5" fill="#FEF08A" />

            {/* Main Entrance Door */}
            <rect x="110" y="48" width="20" height="26" rx="2" fill="#FFFFFF" />
            <rect x="112" y="50" width="7.5" height="24" rx="1" fill="#0284C7" />
            <rect x="120.5" y="50" width="7.5" height="24" rx="1" fill="#0284C7" />

            {/* Windows Right */}
            <rect x="147" y="38" width="8" height="9" rx="1.5" fill="#FEF08A" />
            <rect x="158" y="38" width="8" height="9" rx="1.5" fill="#FEF08A" />
            <rect x="147" y="52" width="8" height="9" rx="1.5" fill="#FEF08A" />
            <rect x="158" y="52" width="8" height="9" rx="1.5" fill="#FEF08A" />

            {/* Right Trees */}
            <rect x="184" y="50" width="4.5" height="22" fill="#92400E" rx="2" />
            <circle cx="186" cy="42" r="13" fill="#22C55E" />
            <circle cx="193" cy="45" r="9" fill="#16A34A" />

            <rect x="204" y="54" width="4" height="18" fill="#92400E" rx="1.5" />
            <circle cx="206" cy="47" r="10" fill="#15803D" />
          </svg>
        </div>
      </div>

      {/* 2. TOP 5 KPI STAT CARDS (IMAGE 2 DESIGN STYLE) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        
        {/* Card 1: LỚP HỌC / TỔNG CHI ĐOÀN */}
        <div className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200/90 hover:shadow-md transition-all flex flex-col justify-between">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#0256B4] text-white flex items-center justify-center shadow-xs shrink-0">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div>
              <div className="text-2xl sm:text-[26px] font-black text-[#0B2A59] leading-none">
                {totalClasses}
              </div>
              <div className="text-xs font-semibold text-slate-500 mt-1">
                Chi đoàn
              </div>
            </div>
          </div>
          <div className="mt-3.5 pt-2.5 border-t border-slate-100 flex items-center gap-1.5 text-[11px] text-slate-500 font-medium truncate">
            <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="truncate">Không đổi so với tuần trước</span>
          </div>
        </div>

        {/* Card 2: ĐIỂM THI ĐUA TB */}
        <div className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200/90 hover:shadow-md transition-all flex flex-col justify-between">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#16A34A] text-white flex items-center justify-center shadow-xs shrink-0">
              <TrendingUp className="w-6 h-6" />
            </div>
            <div>
              <div className="text-2xl sm:text-[26px] font-black text-[#0B2A59] leading-none font-mono">
                {schoolAverage.toFixed(3)}
              </div>
              <div className="text-xs font-semibold text-slate-500 mt-1">
                Điểm trung bình
              </div>
            </div>
          </div>
          <div className="mt-3.5 pt-2.5 border-t border-slate-100 flex items-center gap-1 text-[11px] font-medium truncate">
            {avgScoreDiff > 0 ? (
              <>
                <ArrowUp className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="text-emerald-600 font-bold">+{avgScoreDiff.toFixed(3)}</span>
                <span className="text-slate-500">so với tuần trước</span>
              </>
            ) : avgScoreDiff < 0 ? (
              <>
                <ArrowDown className="w-3.5 h-3.5 text-red-600 shrink-0" />
                <span className="text-red-600 font-bold">{avgScoreDiff.toFixed(3)}</span>
                <span className="text-slate-500">so với tuần trước</span>
              </>
            ) : (
              <>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="text-slate-500">Bằng điểm tuần trước</span>
              </>
            )}
          </div>
        </div>

        {/* Card 3: ĐIỂM CAO NHẤT TUẦN */}
        <div className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200/90 hover:shadow-md transition-all flex flex-col justify-between">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#00875A] text-white flex items-center justify-center shadow-xs shrink-0">
              <Award className="w-6 h-6" />
            </div>
            <div>
              <div className="text-2xl sm:text-[26px] font-black text-[#0B2A59] leading-none font-mono">
                {topScore.toFixed(3)}
              </div>
              <div className="text-xs font-semibold text-slate-500 mt-1">
                Điểm cao nhất
              </div>
            </div>
          </div>
          <div className="mt-3.5 pt-2.5 border-t border-slate-100 flex items-center gap-1.5 text-[11px] text-emerald-700 font-medium truncate">
            <span className="font-bold">★</span>
            <span className="truncate">
              {currentSummaries.filter((s) => Math.abs(s.avgScore - topScore) < 0.001).map((s) => s.className).join(', ') || '12A1, 12A4, 11A7'}
            </span>
          </div>
        </div>

        {/* Card 4: CỜ LUÂN LƯU TUẦN */}
        <div className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200/90 hover:shadow-md transition-all flex flex-col justify-between">
          <div className="flex items-center gap-3.5">
            <div className={`w-12 h-12 rounded-2xl ${canViewFlagResults ? 'bg-[#DC2626]' : 'bg-slate-400'} text-white flex items-center justify-center shadow-xs shrink-0`}>
              <Flag className="w-6 h-6 fill-white" />
            </div>
            <div>
              <div className="text-2xl sm:text-[26px] font-black text-[#0B2A59] leading-none">
                {canViewFlagResults ? flagWinners.length : 0}
              </div>
              <div className="text-xs font-semibold text-slate-500 mt-1">
                Cờ luân lưu
              </div>
            </div>
          </div>
          <div className="mt-3.5 pt-2.5 border-t border-slate-100 flex items-center gap-1.5 text-[11px] font-medium truncate">
            {isFlagLocked ? (
              <>
                <span className="font-bold text-rose-700">🚩</span>
                <span className="truncate text-rose-700">
                  {flagWinners.length > 0
                    ? flagWinners.map((w) => `${w.className} (${w.awardCode})`).join(', ')
                    : 'Chưa xét trao cờ'}
                </span>
              </>
            ) : canViewFlagResults ? (
              <>
                <Eye className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <span className="truncate text-indigo-700 font-semibold">
                  {flagWinners.length > 0
                    ? `Xem trước: ${flagWinners.map((w) => `${w.className} (${w.awardCode})`).join(', ')}`
                    : 'Chưa xét trao cờ'}
                </span>
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span className="truncate text-amber-700 font-semibold">Chưa khóa điểm dưới cờ</span>
              </>
            )}
          </div>
        </div>

        {/* Card 5: VI PHẠM TRỰC TUẦN */}
        <div className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200/90 hover:shadow-md transition-all flex flex-col justify-between">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#F04423] text-white flex items-center justify-center shadow-xs shrink-0">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <div className="text-2xl sm:text-[26px] font-black text-[#0B2A59] leading-none">
                {totalInfractionsCount}
              </div>
              <div className="text-xs font-semibold text-slate-500 mt-1">
                Lượt vi phạm
              </div>
            </div>
          </div>
          <div className="mt-3.5 pt-2.5 border-t border-slate-100 flex items-center gap-1.5 text-[11px] text-slate-500 font-medium truncate">
            <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="truncate">Ghi nhận toàn trường tuần {selectedWeek}</span>
          </div>
        </div>

      </div>

      {/* 2. FILTER TOOLBAR ROW */}
      <div className="bg-white p-3.5 rounded-2xl shadow-xs border border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-center">
        {/* Filter Group */}
        <div>
          <label className="block text-[10px] font-extrabold text-slate-700 uppercase tracking-wider mb-1">
            Lọc theo Nhóm Thi Đua
          </label>
          <select
            value={filterGroup}
            onChange={(e) => setFilterGroup(e.target.value)}
            className="w-full bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-[#1976D2] cursor-pointer"
          >
            <option value="ALL">Tất cả các Nhóm (I & II)</option>
            <option value="Nhóm I">Nhóm I ({classes.filter((c) => c.group?.trim() === 'Nhóm I').length} Chi đoàn)</option>
            <option value="Nhóm II">Nhóm II ({classes.filter((c) => c.group?.trim() === 'Nhóm II').length} Chi đoàn)</option>
          </select>
        </div>

        {/* Filter Grade */}
        <div>
          <label className="block text-[10px] font-extrabold text-slate-700 uppercase tracking-wider mb-1">
            Lọc theo Khối Lớp
          </label>
          <select
            value={filterGrade}
            onChange={(e) => setFilterGrade(e.target.value)}
            className="w-full bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-[#1976D2] cursor-pointer"
          >
            <option value="ALL">Tất cả</option>
            <option value="10">Khối 10</option>
            <option value="11">Khối 11</option>
            <option value="12">Khối 12</option>
          </select>
        </div>

        {/* Search Class */}
        <div>
          <label className="block text-[10px] font-extrabold text-slate-700 uppercase tracking-wider mb-1">
            Tìm Tên Chi Đoàn
          </label>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Nhập tên lớp (e.g. 10A1)..."
              className="w-full pl-8.5 pr-3 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-xs text-slate-800 font-medium outline-none focus:ring-2 focus:ring-[#1976D2]"
            />
          </div>
        </div>

        {/* Filter Counter Badge */}
        <div className="flex items-center justify-between bg-blue-50/80 px-4 py-2 rounded-xl border border-blue-200/80 h-full text-xs self-end">
          <span className="text-[#00529C] font-bold text-xs">Hiển thị:</span>
          <strong className="text-[#00529C] font-black text-sm">{filteredSummaries.length} / {totalClasses} Chi đoàn</strong>
        </div>
      </div>

      {/* 3. SECTION 1: SO SÁNH ĐIỂM THI ĐUA + CỜ LUÂN LƯU */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        
        {/* Left: So sánh điểm thi đua tuần (8 cols) */}
        <div className="lg:col-span-8 bg-white p-5 rounded-2xl shadow-xs border border-slate-200/80 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div>
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2 uppercase tracking-wide">
                <BarChart3 className="w-4 h-4 text-[#1976D2]" />
                <span>SO SÁNH ĐIỂM THI ĐUA TUẦN {selectedWeek}</span>
              </h3>
              <p className="text-[11px] text-slate-500">
                Chi tiết Điểm sổ đầu bài (SĐB), Điểm sổ trực và Điểm trung bình của từng Chi đoàn
              </p>
            </div>
            <span className="text-[10px] font-bold text-[#1976D2] bg-blue-50 px-2.5 py-1 rounded-full border border-blue-200 shrink-0 self-start sm:self-auto">
              Sắp xếp theo Điểm TB giảm dần
            </span>
          </div>

          <div className="h-72 w-full pt-1">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={scoreComparisonData} margin={{ top: 10, right: 10, left: -20, bottom: 25 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis
                  dataKey="name"
                  stroke="#64748b"
                  fontSize={10}
                  interval={0}
                  angle={-35}
                  textAnchor="end"
                  tickLine={false}
                />
                <YAxis domain={[18, 20.2]} stroke="#64748b" fontSize={10} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#002850',
                    borderRadius: '12px',
                    border: 'none',
                    color: '#fff',
                    fontSize: '11px',
                    padding: '8px 12px',
                  }}
                  formatter={(value: any, name: string) => [Number(value).toFixed(3), name]}
                  labelFormatter={(label: any) => `Chi đoàn ${label}`}
                />
                <Legend verticalAlign="top" height={32} iconType="circle" wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="Điểm SĐB" fill="#94A3B8" radius={[3, 3, 0, 0]} barSize={10} />
                <Bar dataKey="Điểm Sổ Trực" fill="#F59E0B" radius={[3, 3, 0, 0]} barSize={10} />
                <Line
                  type="monotone"
                  dataKey="Điểm TB"
                  stroke="#1976D2"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#1976D2', strokeWidth: 1.5, stroke: '#fff' }}
                  activeDot={{ r: 5 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right: Cờ luân lưu tuần + Chi đoàn 0 vi phạm (4 cols) */}
        <div className="lg:col-span-4 bg-white p-5 rounded-2xl shadow-xs border border-slate-200/80 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2 uppercase tracking-wide">
                <Flag className="w-4 h-4 text-red-600 fill-red-600" />
                <span>CỜ LUÂN LƯU TUẦN {selectedWeek}</span>
              </h3>
              {!isFlagLocked && (
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                  canViewFlagResults ? 'bg-amber-300 text-amber-950' : 'bg-amber-100 text-amber-800'
                }`}>
                  {canViewFlagResults ? <Eye className="w-2.5 h-2.5" /> : <Lock className="w-2.5 h-2.5" />}
                  <span>{canViewFlagResults ? 'Xem trước' : 'Chưa khóa'}</span>
                </span>
              )}
            </div>

            {!canViewFlagResults ? (
              <div className="py-6 px-3 text-center bg-amber-50/60 rounded-2xl border border-amber-200/80 mt-3 space-y-1.5">
                <div className="w-8 h-8 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
                  <Lock className="w-4 h-4" />
                </div>
                <div className="text-xs font-bold text-amber-900">Điểm thi đua dưới cờ chưa khóa</div>
                <p className="text-[11px] text-amber-700 leading-relaxed">
                  Danh sách nhận cờ luân lưu sẽ hiển thị chính thức sau khi Quản trị viên thực hiện khóa điểm tuần {selectedWeek}.
                </p>
              </div>
            ) : flagWinners.length === 0 ? (
              <div className="py-6 text-center text-slate-400 text-xs italic">
                Chưa có Chi đoàn nào đạt cờ thi đua trong tuần này.
              </div>
            ) : (
              <div className="space-y-2.5 mt-3">
                {!isFlagLocked && (
                  <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-xl font-medium flex items-center gap-1.5">
                    <Eye className="w-3 h-3 text-amber-700 shrink-0" />
                    <span>Xem trước danh sách nhận cờ (Tuần {selectedWeek} chưa khóa)</span>
                  </div>
                )}
                {flagWinners.map((winner) => (
                  <div
                    key={winner.classId}
                    onClick={() => onSelectClass(winner.classId)}
                    className="bg-amber-50/70 hover:bg-amber-100/70 p-3.5 rounded-2xl border border-amber-200 transition-all cursor-pointer flex items-center justify-between group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-red-600 text-amber-300 flex items-center justify-center font-black text-sm shadow-xs border border-amber-300">
                        {winner.awardCode}
                      </div>
                      <div>
                        <div className="font-extrabold text-slate-900 text-xs flex items-center gap-1.5">
                          <span>Chi đoàn {winner.className}</span>
                          <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-amber-200 text-amber-900 font-bold">
                            Hạng {winner.rank} ({winner.group})
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 font-mono mt-0.5">
                          Điểm TB: <strong className="text-[#1976D2]">{winner.avgScore.toFixed(3)}</strong>
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-amber-800 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Cleanest Classes / Zero Infractions */}
          <div className="pt-3 border-t border-slate-100">
            <h4 className="text-[11px] font-black text-slate-800 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>CHI ĐOÀN 0 VI PHẠM ({zeroInfractionClasses.length})</span>
            </h4>
            <p className="text-[10px] text-slate-500 mb-2">
              Các chi đoàn giữ vững điểm sổ trực 20 tuyệt đối trong tuần
            </p>
            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1">
              {zeroInfractionClasses.length > 0 ? (
                zeroInfractionClasses.map((cls) => (
                  <span
                    key={cls.classId}
                    onClick={() => onSelectClass(cls.classId)}
                    className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-800 text-[11px] font-bold border border-emerald-200 cursor-pointer hover:bg-emerald-100 transition-colors"
                  >
                    {cls.className}
                  </span>
                ))
              ) : (
                <span className="text-[11px] text-slate-400 italic">Không có chi đoàn nào</span>
              )}
            </div>
          </div>
        </div>

      </div>

      {/* 4. SECTION 2: HIỆU SUẤT THEO KHỐI + BIẾN ĐỘNG THỨ HẠNG */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        
        {/* Left: Hiệu suất theo khối lớp (5 cols) */}
        <div className="lg:col-span-5 bg-white p-5 rounded-2xl shadow-xs border border-slate-200/80 space-y-3">
          <div className="border-b border-slate-100 pb-2.5">
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2 uppercase tracking-wide">
              <Layers className="w-4 h-4 text-[#1976D2]" />
              <span>SO SÁNH THEO KHỐI LỚP</span>
            </h3>
            <p className="text-[11px] text-slate-500">
              Thống kê điểm trung bình & số lớp đạt điểm 20 tuyệt đối
            </p>
          </div>

          <div className="h-56 w-full pt-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={gradePerformanceData} margin={{ top: 10, right: 10, left: -20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="grade" stroke="#64748b" fontSize={11} tickLine={false} />
                <YAxis domain={[19, 20.2]} stroke="#64748b" fontSize={10} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#002850',
                    borderRadius: '12px',
                    border: 'none',
                    color: '#fff',
                    fontSize: '11px',
                  }}
                />
                <Legend verticalAlign="top" wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="Điểm Trung Bình" fill="#1976D2" radius={[4, 4, 0, 0]} barSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Group Comparison Pills */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            {groupPerformanceData.map((grp) => (
              <div key={grp.group} className="bg-slate-50 p-2.5 rounded-xl border border-slate-200/80 space-y-0.5">
                <div className="text-[10px] font-black text-[#1976D2] uppercase">{grp.group}</div>
                <div className="text-base font-mono font-black text-slate-900">{grp['Điểm Tổng TB'].toFixed(3)}</div>
                <div className="text-[9px] text-slate-500 font-mono">
                  SĐB: {grp['Điểm SĐB TB'].toFixed(3)} • Sổ Trực: {grp['Điểm Sổ Trực TB'].toFixed(3)}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Biến động thứ hạng & tiến bộ nổi bật (7 cols) */}
        <div className="lg:col-span-7 bg-white p-5 rounded-2xl shadow-xs border border-slate-200/80 flex flex-col justify-between space-y-3">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
              <div>
                <h3 className="text-sm font-black text-slate-900 flex items-center gap-2 uppercase tracking-wide">
                  <Flame className="w-4 h-4 text-amber-500" />
                  <span>BIẾN ĐỘNG THỨ HẠNG & TIẾN BỘ NỔI BẬT</span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  {rankChangesData.hasPrevWeek
                    ? `So sánh thứ hạng & điểm số với tuần ${rankChangesData.prevWeekNumber}`
                    : `Theo dõi tiến bộ thi đua và top lỗi vi phạm tuần ${selectedWeek}`}
                </p>
              </div>

              {/* View Toggle Tabs */}
              <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-xl shrink-0">
                <button
                  onClick={() => setInsightTab('rank_shifts')}
                  className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${
                    insightTab === 'rank_shifts'
                      ? 'bg-[#1976D2] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Hạng
                </button>
                <button
                  onClick={() => setInsightTab('top_infractions')}
                  className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${
                    insightTab === 'top_infractions'
                      ? 'bg-[#1976D2] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Top lỗi vi phạm
                </button>
              </div>
            </div>

            {/* Content Tab 1: Rank Shifts */}
            {insightTab === 'rank_shifts' ? (
              <div className="space-y-2.5 pt-2">
                {/* 3 Summary Mini Badges */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="bg-emerald-50 border border-emerald-200/80 rounded-xl p-2 text-center">
                    <div className="text-[10px] font-bold text-emerald-700 uppercase flex items-center justify-center gap-1">
                      <ArrowUpRight className="w-3 h-3 text-emerald-600" />
                      <span>Tăng Hạng</span>
                    </div>
                    <div className="text-lg font-black font-mono text-emerald-900">
                      {rankChangesData.improved.length}
                    </div>
                    <div className="text-[9px] text-emerald-600 font-medium">Chi đoàn</div>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-2 text-center">
                    <div className="text-[10px] font-bold text-slate-700 uppercase flex items-center justify-center gap-1">
                      <Minus className="w-3 h-3 text-slate-500" />
                      <span>Giữ Hạng</span>
                    </div>
                    <div className="text-lg font-black font-mono text-slate-800">
                      {rankChangesData.unchanged.length}
                    </div>
                    <div className="text-[9px] text-slate-500 font-medium">Chi đoàn</div>
                  </div>

                  <div className="bg-rose-50 border border-rose-200/80 rounded-xl p-2 text-center">
                    <div className="text-[10px] font-bold text-rose-700 uppercase flex items-center justify-center gap-1">
                      <ArrowDownRight className="w-3 h-3 text-rose-600" />
                      <span>Tụt Hạng</span>
                    </div>
                    <div className="text-lg font-black font-mono text-rose-900">
                      {rankChangesData.declined.length}
                    </div>
                    <div className="text-[9px] text-rose-600 font-medium">Chi đoàn</div>
                  </div>
                </div>

                {/* 2 Highlight Columns */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
                  {/* Top Improved */}
                  <div className="bg-emerald-50/50 rounded-xl p-2.5 border border-emerald-200/60 space-y-1.5">
                    <div className="text-[11px] font-extrabold text-emerald-900 flex items-center gap-1 border-b border-emerald-200/60 pb-1">
                      <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                      <span>BỨT PHÁ TIẾN BỘ NHẤT</span>
                    </div>
                    {rankChangesData.improved.length === 0 ? (
                      <p className="text-[11px] text-slate-400 italic py-1.5">Chưa có biến động tăng hạng</p>
                    ) : (
                      <div className="space-y-1">
                        {rankChangesData.improved.slice(0, 3).map((item) => (
                          <div
                            key={item.classId}
                            onClick={() => onSelectClass(item.classId)}
                            className="flex items-center justify-between bg-white px-2 py-1 rounded-lg border border-emerald-100 hover:border-emerald-300 transition-all cursor-pointer"
                          >
                            <div>
                              <div className="font-bold text-slate-900 text-xs flex items-center gap-1">
                                <span>{item.className}</span>
                                <span className="text-[9px] text-slate-400 font-normal">Hạng {item.currentRank}</span>
                              </div>
                            </div>
                            <span className="bg-emerald-100 text-emerald-800 text-[10px] font-black px-1.5 py-0.5 rounded-md flex items-center gap-0.5">
                              <ArrowUpRight className="w-3 h-3" />
                              +{item.rankDiff}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Needs Attention */}
                  <div className="bg-rose-50/50 rounded-xl p-2.5 border border-rose-200/60 space-y-1.5">
                    <div className="text-[11px] font-extrabold text-rose-900 flex items-center gap-1 border-b border-rose-200/60 pb-1">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                      <span>CHI ĐOÀN CẦN LƯU Ý</span>
                    </div>
                    {rankChangesData.declined.length === 0 ? (
                      <p className="text-[11px] text-slate-400 italic py-1.5">Tất cả giữ vững thành tích</p>
                    ) : (
                      <div className="space-y-1">
                        {rankChangesData.declined.slice(0, 3).map((item) => (
                          <div
                            key={item.classId}
                            onClick={() => onSelectClass(item.classId)}
                            className="flex items-center justify-between bg-white px-2 py-1 rounded-lg border border-rose-100 hover:border-rose-300 transition-all cursor-pointer"
                          >
                            <div>
                              <div className="font-bold text-slate-900 text-xs flex items-center gap-1">
                                <span>{item.className}</span>
                                <span className="text-[9px] text-slate-400 font-normal">Hạng {item.currentRank}</span>
                              </div>
                            </div>
                            <span className="bg-rose-100 text-rose-800 text-[10px] font-black px-1.5 py-0.5 rounded-md flex items-center gap-0.5">
                              <ArrowDownRight className="w-3 h-3" />
                              {item.rankDiff}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              /* Content Tab 2: Top Infractions */
              <div className="space-y-2 pt-2">
                {topInfractionsData.length === 0 ? (
                  <div className="text-center py-6 text-slate-400 text-xs italic">
                    Tuần này không ghi nhận lỗi vi phạm nào!
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {topInfractionsData.map((inf, idx) => (
                      <div key={inf.name} className="bg-slate-50 p-2 rounded-xl border border-slate-200/70 space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-1.5">
                            <span className="w-4 h-4 rounded-full bg-[#1976D2] text-white flex items-center justify-center text-[10px] font-bold shrink-0">
                              {idx + 1}
                            </span>
                            <span className="font-bold text-slate-900 truncate max-w-[200px]" title={inf.name}>
                              {inf.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="bg-red-50 text-red-700 font-bold px-1.5 py-0.5 rounded text-[10px] border border-red-200">
                              -{inf.totalPoints.toFixed(2)}đ
                            </span>
                            <span className="font-black text-slate-800 font-mono text-xs">
                              {inf.count} lượt
                            </span>
                          </div>
                        </div>

                        {/* Progress Bar */}
                        <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                          <div
                            className="bg-gradient-to-r from-blue-600 to-red-500 h-full rounded-full"
                            style={{ width: `${Math.min(100, Math.max(8, inf.percentage))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

      </div>

      {/* 5. SECTION 3: CƠ CẤU LỖI VI PHẠM + BẢNG TỔNG HỢP ĐIỂM THI ĐUA */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        
        {/* Left: Cơ cấu lỗi vi phạm (4 cols) */}
        <div className="lg:col-span-4 bg-white p-5 rounded-2xl shadow-xs border border-slate-200/80 space-y-3">
          <h3 className="text-sm font-black text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-2.5 uppercase tracking-wide">
            <PieIcon className="w-4 h-4 text-[#1976D2]" />
            <span>CÁC LỖI VI PHẠM TUẦN {selectedWeek}</span>
          </h3>

          <div className="h-48 w-full flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={infractionCategoryChartData}
                  cx="50%"
                  cy="50%"
                  innerRadius={44}
                  outerRadius={70}
                  paddingAngle={3}
                  dataKey="value"
                >
                  {infractionCategoryChartData.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#002850',
                    borderRadius: '12px',
                    border: 'none',
                    color: '#fff',
                    fontSize: '11px',
                  }}
                  formatter={(val: any, name: string) => [`${val} lượt`, name]}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="space-y-1 pt-1 border-t border-slate-100 max-h-40 overflow-y-auto pr-1">
            {infractionCategoryChartData.map((item, idx) => (
              <div key={item.name} className="flex items-center justify-between text-xs py-0.5">
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                  />
                  <span className="text-slate-700 font-medium truncate max-w-[170px]">{item.name}</span>
                </div>
                <strong className="text-slate-900 font-mono">{item.value} lượt</strong>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Bảng tổng hợp điểm thi đua tuần (8 cols) */}
        <div className="lg:col-span-8 bg-white rounded-2xl shadow-xs border border-slate-200/80 overflow-hidden flex flex-col justify-between">
          <div>
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-slate-900 flex items-center gap-2 uppercase tracking-wide">
                  <Award className="w-4 h-4 text-[#1976D2]" />
                  <span>BẢNG ĐIỂM THI ĐUA TUẦN {selectedWeek}</span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  Nhấp vào tên Chi đoàn để xem thông tin chi tiết
                </p>
              </div>
              <span className="text-xs font-black text-[#1976D2] bg-blue-50 px-2.5 py-1 rounded-full border border-blue-200">
                {filteredSummaries.length} Chi đoàn
              </span>
            </div>

            <div className="overflow-x-auto max-h-80">
              <table className="w-full text-center text-xs">
                <thead className="sticky top-0 bg-slate-100 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider z-10 text-[10px]">
                  <tr>
                    <th className="py-2.5 px-2 sm:px-3 w-10 sm:w-12 text-center">Hạng</th>
                    <th className="py-2.5 px-2 sm:px-3 text-center">Chi Đoàn</th>
                    <th className="py-2.5 px-3 text-center hidden md:table-cell">Nhóm</th>
                    <th className="py-2.5 px-3 text-center hidden md:table-cell">Điểm SĐB</th>
                    <th className="py-2.5 px-3 text-center hidden md:table-cell">Điểm Sổ Trực</th>
                    <th className="py-2.5 px-2 sm:px-3 text-center">Điểm TB</th>
                    <th className="py-2.5 px-2 sm:px-3 text-center">
                      <span className="md:hidden">Lượt Vắng</span>
                      <span className="hidden md:inline">Vắng (P/K)</span>
                    </th>
                    <th className="py-2.5 px-2 sm:px-3 text-center w-14 sm:w-20">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                  {filteredSummaries.map((sum) => (
                    <tr
                      key={sum.classId}
                      className="hover:bg-blue-50/40 transition-colors cursor-pointer group"
                      onClick={() => onSelectClass(sum.classId)}
                    >
                      <td className="py-2.5 px-2 sm:px-3 text-center">
                        <span
                          className={`inline-block w-5 h-5 rounded-full text-center leading-5 font-black text-[11px] ${
                            sum.rank === 1
                              ? 'bg-amber-400 text-amber-950 shadow-xs'
                              : sum.rank === 2
                              ? 'bg-slate-300 text-slate-800'
                              : sum.rank === 3
                              ? 'bg-amber-700 text-white'
                              : 'text-slate-600 bg-slate-100'
                          }`}
                        >
                          {sum.rank}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 sm:px-3 font-bold text-xs text-slate-900 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <span>{sum.className}</span>
                          {sum.hasFlag && canViewFlagResults && (
                            <span
                              className={`inline-flex items-center justify-center w-4 h-4 rounded-full text-white shadow-2xs shrink-0 ${
                                isFlagLocked ? 'bg-red-600' : 'bg-rose-500 ring-1 ring-amber-300'
                              }`}
                              title={isFlagLocked ? 'Nhận cờ luân lưu' : 'Dự kiến nhận cờ luân lưu (Xem trước)'}
                            >
                              <Flag className="w-2.5 h-2.5 fill-white text-white" />
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 text-[11px] hidden md:table-cell text-center">{sum.group}</td>
                      <td className="py-2.5 px-3 text-center font-mono text-slate-600 hidden md:table-cell">
                        {sum.sdbScore.toFixed(3)}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono text-slate-600 hidden md:table-cell">
                        {sum.dutyScore.toFixed(3)}
                      </td>
                      <td className="py-2.5 px-2 sm:px-3 text-center font-mono font-black text-[#1976D2]">
                        {sum.avgScore.toFixed(3)}
                      </td>
                      <td className="py-2.5 px-2 sm:px-3 text-center text-slate-600">
                        {sum.absentPCount + sum.absentKCount > 0 ? (
                          <span className="text-red-600 font-bold text-[10px] sm:text-[11px]">
                            {sum.absentPCount}P / {sum.absentKCount}K
                          </span>
                        ) : (
                          <span className="text-emerald-700 font-semibold text-[10px] sm:text-[11px]">0</span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 sm:px-3 text-center">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectClass(sum.classId);
                          }}
                          className="px-2 py-1 bg-slate-100 group-hover:bg-[#1976D2] group-hover:text-white text-slate-700 rounded-lg text-[10px] font-bold transition-all cursor-pointer inline-flex items-center gap-1"
                        >
                          <span>Chi tiết</span>
                          <ChevronRight className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="p-3 bg-slate-50 border-t border-slate-200 text-center text-[11px] text-slate-500">
            Nhấp vào bất kỳ hàng nào để tra cứu chi tiết quá trình thi đua và các lượt vi phạm của Chi đoàn đó.
          </div>
        </div>

      </div>

      {/* 6. SECTION 4: THI ĐUA TỰ HỌC BUỔI TỐI TUẦN {selectedWeek} (CHỈ HIỂN THỊ KHI TÍNH NĂNG QUẢN LÝ TỰ HỌC ĐANG BẬT) */}
      {isSelfStudyEnabled && (
        <div className="space-y-4 pt-2">
          {/* Header Banner for Self-Study */}
          <div className="bg-gradient-to-r from-indigo-900 via-indigo-800 to-purple-900 rounded-3xl p-5 sm:p-6 text-white shadow-lg relative overflow-hidden">
            <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-white/10 rounded-full blur-2xl pointer-events-none" />
            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <h3 className="text-xl sm:text-2xl font-black text-white tracking-tight uppercase">
                    📚 THI ĐUA TỰ HỌC TUẦN {selectedWeek}
                  </h3>
                  {!isSelfStudyWeekDisabled && !isSelfStudyLocked ? (
                    <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1 ${
                      canViewSelfStudyResults
                        ? 'bg-amber-300 text-amber-950 shadow-2xs'
                        : 'bg-amber-400 text-amber-950'
                    }`}>
                      {canViewSelfStudyResults ? <Eye className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                      <span>{canViewSelfStudyResults ? 'Chưa khóa điểm (Xem trước)' : 'Chưa khóa điểm'}</span>
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
          </div>

          {isSelfStudyWeekDisabled ? (
            <div className="bg-white rounded-3xl p-8 sm:p-12 text-center border border-slate-200/90 shadow-xs space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto shadow-2xs">
                <PowerOff className="w-7 h-7 text-rose-600" />
              </div>
              <h4 className="text-base sm:text-lg font-black text-slate-800 uppercase">
                Tuần {selectedWeek} không tính điểm
              </h4>
              <p className="text-xs sm:text-sm text-slate-500 max-w-lg mx-auto leading-relaxed">
                Các kết quả xếp hạng, điểm số và biểu đồ thi đua tự học của tuần này không hiển thị.
              </p>
            </div>
          ) : (
            <>
              {/* 3 Grade Leaders Cards (Khối 10, Khối 11, Khối 12) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {selfStudyGradeLeaders.map((g) => {
              const top = g.topClass;
              return (
                <div
                  key={g.grade}
                  onClick={() => canViewSelfStudyResults && top && onSelectClass(top.classId)}
                  className={`bg-white rounded-2xl p-4 sm:p-5 shadow-xs border border-indigo-100 flex flex-col justify-between ${
                    canViewSelfStudyResults
                      ? 'hover:border-indigo-300 hover:shadow-md transition-all cursor-pointer group'
                      : 'cursor-default'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center text-xs font-black">
                          {g.grade}
                        </div>
                        <span className="font-black text-xs uppercase tracking-wider text-slate-700">
                          HẠNG NHẤT KHỐI {g.grade}
                        </span>
                      </div>
                      {isSelfStudyLocked ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-black border border-emerald-200 flex items-center gap-1">
                          <span>🚩 Nhận cờ</span>
                        </span>
                      ) : canViewSelfStudyResults ? (
                        <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold border border-indigo-200 flex items-center gap-1">
                          <Eye className="w-2.5 h-2.5" />
                          <span>Xem trước</span>
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[10px] font-bold border border-amber-200 flex items-center gap-1">
                          <Lock className="w-2.5 h-2.5" />
                          <span>Chờ khóa điểm</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-baseline justify-between pt-1">
                      <div>
                        <div className={`text-xl sm:text-2xl font-black text-slate-900 ${canViewSelfStudyResults ? 'group-hover:text-indigo-600 transition-colors' : ''}`}>
                          {canViewSelfStudyResults
                            ? `CHI ĐOÀN ${top?.className || `Khối ${g.grade}`}`
                            : `CHI ĐOÀN ---`}
                        </div>
                        <div className="text-xs text-slate-500 font-medium">
                          {canViewSelfStudyResults
                            ? `GVCN: ${top?.teacherName || 'Chưa cập nhật'}`
                            : 'GVCN: ---'}
                        </div>
                      </div>
                      <div className="text-right font-mono">
                        <div className="text-2xl font-black text-indigo-600">
                          {canViewSelfStudyResults ? (top?.score.toFixed(2) || '20.00') : '--.--'}
                        </div>
                        <div className="text-[10px] text-slate-400">Điểm tự học</div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                    <span className="flex items-center gap-1 font-medium">
                      <span>Hoàn thành:</span>
                      <strong className="text-slate-900">
                        {canViewSelfStudyResults
                          ? top?.isExempt
                            ? 'Miễn'
                            : `${top?.attendedCount ?? 3} buổi`
                          : '---'}
                      </strong>
                    </span>
                    <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                      isSelfStudyLocked
                        ? 'text-indigo-700 bg-indigo-50'
                        : canViewSelfStudyResults
                        ? 'text-indigo-700 bg-indigo-50'
                        : 'text-amber-700 bg-amber-50'
                    }`}>
                      {canViewSelfStudyResults ? (top?.disciplineRating || 'Xuất sắc') : 'Chờ khóa điểm'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 2 Analytics Visualizers: Chart Comparison + Quick Leaderboard Table */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            
            {/* Chart: Điểm tự học theo Khối & Xếp loại (5 cols) */}
            <div className="lg:col-span-5 bg-white p-5 rounded-2xl shadow-xs border border-slate-200/80 space-y-4 flex flex-col justify-between">
              <div>
                <h4 className="text-sm font-black text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-2.5 uppercase tracking-wide">
                  <BarChart3 className="w-4 h-4 text-indigo-600" />
                  <span>SO SÁNH ĐIỂM TỰ HỌC THEO KHỐI</span>
                </h4>

                <div className="h-56 w-full pt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={selfStudyGradeChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                      <YAxis domain={[16, 20]} tick={{ fontSize: 10, fill: '#64748B' }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#1E1B4B',
                          borderRadius: '12px',
                          border: 'none',
                          color: '#fff',
                          fontSize: '11px',
                        }}
                        formatter={(val: any, name: string) => [`${Number(val).toFixed(2)} điểm`, name]}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                      <Bar dataKey="Điểm TB Tự Học" fill="#4F46E5" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="Điểm Dẫn Đầu" fill="#10B981" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Rating breakdown */}
              <div className="bg-indigo-50/50 rounded-xl p-3 border border-indigo-100/60">
                <div className="text-xs font-black text-indigo-950 uppercase tracking-wider mb-2 flex items-center justify-between">
                  <span>Cơ cấu xếp loại nề nếp tự học</span>
                  <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  {selfStudyDisciplineChartData.map((d) => (
                    <div key={d.name} className="bg-white rounded-lg p-1.5 border border-indigo-100/80 shadow-2xs">
                      <div className="text-xs font-black text-indigo-900">{d.value} lớp</div>
                      <div className="text-[10px] text-slate-500 truncate">{d.name}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Quick Leaderboard Table of Self-Study */}
            <div className="lg:col-span-7 bg-white rounded-2xl shadow-xs border border-slate-200/80 overflow-hidden flex flex-col justify-between">
              <div>
                <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Medal className="w-4 h-4 text-amber-600" />
                    <h4 className="text-xs sm:text-sm font-black text-slate-800 uppercase tracking-tight">
                      BẢNG ĐIỂM THI ĐUA TUẦN {selectedWeek}
                    </h4>
                  </div>
                  {!isSelfStudyLocked && canViewSelfStudyResults ? (
                    <span className="text-[11px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-200 flex items-center gap-1">
                      <Eye className="w-3 h-3 text-amber-700" />
                      <span>Xem trước (Chưa khóa)</span>
                    </span>
                  ) : (
                    <span className="text-[11px] font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-200">
                      Theo Khối / Hạng
                    </span>
                  )}
                </div>

                {!canViewSelfStudyResults ? (
                  <div className="py-12 px-4 text-center space-y-3 bg-slate-50/40">
                    <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto shadow-2xs">
                      <Lock className="w-6 h-6" />
                    </div>
                    <div className="max-w-xs mx-auto space-y-1">
                      <div className="text-xs font-bold text-amber-900 uppercase">
                        Bảng xếp hạng tự học chưa khóa
                      </div>
                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        Kết quả xếp hạng chi đoàn tự học tuần {selectedWeek} sẽ tự động hiển thị sau khi hoàn tất khóa điểm trong Quản trị tuần học.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="overflow-x-auto max-h-[320px]">
                    <table className="w-full text-center text-xs border-collapse">
                      <thead className="sticky top-0 bg-slate-100/95 backdrop-blur-xs text-slate-600 border-b border-slate-200 font-bold">
                        <tr>
                          <th className="py-2.5 px-3 w-12 text-center">HẠNG</th>
                          <th className="py-2.5 px-3 text-center">CHI ĐOÀN</th>
                          <th className="py-2.5 px-2 text-center">KHỐI</th>
                          <th className="py-2.5 px-3 text-center">SỐ BUỔI</th>
                          <th className="py-2.5 px-3 text-center">ĐIỂM TB</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selfStudyRankedByGrade.map((item) => (
                          <tr
                            key={item.classId}
                            onClick={() => onSelectClass(item.classId)}
                            className="hover:bg-indigo-50/40 cursor-pointer transition-colors group"
                          >
                            <td className="py-2.5 px-3 text-center">
                              {item.isExempt ? (
                                <span className="text-slate-400 font-bold">—</span>
                              ) : (
                                <span
                                  className={`inline-flex items-center justify-center w-5 h-5 rounded-full font-black text-[11px] ${
                                    item.rankInGrade === 1
                                      ? 'bg-amber-400 text-amber-950 shadow-2xs'
                                      : item.rankInGrade === 2
                                      ? 'bg-slate-300 text-slate-800'
                                      : item.rankInGrade === 3
                                      ? 'bg-amber-700 text-white'
                                      : 'text-slate-500'
                                  }`}
                                >
                                  {item.rankInGrade}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <div className="flex items-center justify-center gap-1.5 font-bold text-xs text-slate-900">
                                <span>{item.className}</span>
                                {item.hasFlag && (
                                  <span
                                    className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-red-600 text-white shrink-0 shadow-2xs"
                                    title="Chi đoàn nhận cờ tự học"
                                  >
                                    <Flag className="w-2.5 h-2.5 fill-white text-white" />
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-2 text-center text-slate-500 font-medium">Khối {item.grade}</td>
                            <td className="py-2.5 px-3 text-center font-medium text-slate-600">
                              {item.isExempt ? (
                                <span className="font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded text-[10px]">Miễn</span>
                              ) : (
                                `${item.attendedCount} buổi`
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-center font-mono font-black text-indigo-600">
                              {item.isExempt ? '—' : item.score.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="p-2.5 bg-slate-50 border-t border-slate-200 text-center text-[11px] text-slate-500">
                {isSelfStudyLocked
                  ? `Thống kê tự học tự động đồng bộ theo tuần ${selectedWeek}.`
                  : canViewSelfStudyResults
                  ? `Chế độ xem trước nội bộ dành cho Ban Quản trị & Cán bộ chấm điểm tự học (Tuần ${selectedWeek} chưa khóa).`
                  : `Dữ liệu sẽ được công bố khi tuần ${selectedWeek} được khóa.`}
              </div>
            </div>

          </div>
          </>
          )}
        </div>
      )}

    </div>
  );
};

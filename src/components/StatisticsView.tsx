import React, { useState, useMemo, useCallback } from 'react';
import {
  Download,
  FileSpreadsheet,
  Award,
  Calendar,
  Layers,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  FileText,
  Loader2,
  TrendingUp,
  ChevronRight,
  Info,
  Flag,
  BookOpen,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import html2pdf from 'html2pdf.js';
import {
  ClassItem,
  InfractionCategory,
  InfractionRecord,
  SDBScore,
  WeekInfo,
  ClassWeeklySummary,
  SchoolInfo,
  SelfStudyScore,
  SelfStudyConfig,
} from '../types';
import { INITIAL_CLASSES } from '../data/initialData';
import { SelfStudyStatisticsSubView } from './SelfStudyStatisticsSubView';

interface StatisticsViewProps {
  selectedWeek: number;
  weeks: WeekInfo[];
  classes: ClassItem[];
  categories: InfractionCategory[];
  infractions: InfractionRecord[];
  sdbScores: SDBScore[];
  allSummariesPerWeek: Record<number, ClassWeeklySummary[]>;
  selfStudyScores?: SelfStudyScore[];
  selfStudyConfig?: SelfStudyConfig;
  schoolInfo?: SchoolInfo;
  onSelectClass: (classId: string) => void;
  onSelectWeek: (weekNumber: number) => void;
}

export type CompetitionCategory = 'under_flag' | 'self_study';

type PeriodType = 'HK1' | 'HK2' | 'YEAR';

interface PeriodConfig {
  id: PeriodType;
  title: string;
  shortTitle: string;
  startWeek: number;
  endWeek: number;
  label: string;
  description: string;
}

const PERIOD_CONFIGS: Record<PeriodType, PeriodConfig> = {
  HK1: {
    id: 'HK1',
    title: 'HỌC KÌ I',
    shortTitle: 'HKI',
    startWeek: 1,
    endWeek: 18,
    label: 'Học kì I',
    description: 'Từ Tuần 1 đến Tuần 18',
  },
  HK2: {
    id: 'HK2',
    title: 'HỌC KÌ II',
    shortTitle: 'HKII',
    startWeek: 19,
    endWeek: 35,
    label: 'Học kì II',
    description: 'Từ Tuần 19 đến Tuần 35',
  },
  YEAR: {
    id: 'YEAR',
    title: 'CẢ NĂM',
    shortTitle: 'CẢ NĂM',
    startWeek: 1,
    endWeek: 35,
    label: 'Cả năm',
    description: 'Từ Tuần 1 đến Tuần 35',
  },
};

export const StatisticsView: React.FC<StatisticsViewProps> = ({
  selectedWeek,
  weeks,
  classes,
  categories,
  infractions,
  sdbScores,
  allSummariesPerWeek,
  selfStudyScores = [],
  selfStudyConfig,
  schoolInfo,
  onSelectClass,
  onSelectWeek,
}) => {
  // Competition Type: 1. Thi đua dưới cờ or 2. Thi đua tự học
  const isSelfStudyEnabled = selfStudyConfig?.enabled !== false;
  const [competitionType, setCompetitionType] = useState<CompetitionCategory>('under_flag');
  const effectiveCompetitionType = isSelfStudyEnabled ? competitionType : 'under_flag';

  // Default to HK2 since active weeks are 19-31
  const [selectedPeriod, setSelectedPeriod] = useState<PeriodType>('HK2');
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);

  const currentPeriod = PERIOD_CONFIGS[selectedPeriod];

  const formatStatsDate = (rawDate?: string) => {
    if (!rawDate) return 'ngày 25 tháng 04 năm 2026';
    const str = rawDate.trim();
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

  const periodEndDate = useMemo(() => {
    if (selectedPeriod === 'HK1') return schoolInfo?.endDateHK1 || '17/01/2026';
    if (selectedPeriod === 'HK2') return schoolInfo?.endDateHK2 || '23/05/2026';
    return schoolInfo?.summaryDate || '30/05/2026';
  }, [selectedPeriod, schoolInfo]);

  // Active weeks for HK1 (1..18) and HK2 (19..35)
  // Chỉ tính các tuần thực sự tồn tại trong danh mục Tuần học của trường (tuần đã bị xóa sẽ không xuất hiện)
  const activeWeeksHK1 = useMemo(() => {
    const list: number[] = [];
    const validWeekNumbers = new Set(weeks.map((wk) => wk.weekNumber));
    for (let w = 1; w <= 18; w++) {
      if (!validWeekNumbers.has(w)) continue;
      const hasSdb = sdbScores.some((s) => s.week === w);
      const hasInf = infractions.some((inf) => inf.week === w);
      if (hasSdb || hasInf || validWeekNumbers.has(w)) {
        list.push(w);
      }
    }
    return list.sort((a, b) => a - b);
  }, [sdbScores, infractions, weeks]);

  const activeWeeksHK2 = useMemo(() => {
    const list: number[] = [];
    const validWeekNumbers = new Set(weeks.map((wk) => wk.weekNumber));
    for (let w = 19; w <= 35; w++) {
      if (!validWeekNumbers.has(w)) continue;
      const hasSdb = sdbScores.some((s) => s.week === w);
      const hasInf = infractions.some((inf) => inf.week === w);
      if (hasSdb || hasInf || validWeekNumbers.has(w)) {
        list.push(w);
      }
    }
    return list.sort((a, b) => a - b);
  }, [sdbScores, infractions, weeks]);

  // 1. Determine active weeks in the chosen period (weeks that have entered data)
  // Chỉ tính các tuần thực sự tồn tại trong danh mục Tuần học của trường (tuần đã bị xóa sẽ không xuất hiện)
  const activeWeeks = useMemo(() => {
    const list: number[] = [];
    const validWeekNumbers = new Set(weeks.map((wk) => wk.weekNumber));
    for (let w = currentPeriod.startWeek; w <= currentPeriod.endWeek; w++) {
      if (!validWeekNumbers.has(w)) continue;
      const hasSdb = sdbScores.some((s) => s.week === w);
      const hasInf = infractions.some((inf) => inf.week === w);
      if (hasSdb || hasInf || validWeekNumbers.has(w)) {
        list.push(w);
      }
    }
    return list.sort((a, b) => a - b);
  }, [currentPeriod, sdbScores, infractions, weeks]);

  // Map of summaries per active week
  const periodWeeklySummaries = useMemo(() => {
    const map: Record<number, ClassWeeklySummary[]> = {};
    activeWeeks.forEach((w) => {
      map[w] = allSummariesPerWeek[w] || [];
    });
    return map;
  }, [activeWeeks, allSummariesPerWeek]);

  // Helper to determine if a class belongs to Nhóm I (đồng bộ theo phân công thi đua của trường)
  const isClassInGroup1 = useCallback((cls: ClassItem) => {
    const g = (cls.group || '').trim().toUpperCase();
    if (g.includes('II') || g.includes('2')) return false;
    if (g.includes('I') || g.includes('1')) return true;
    return true;
  }, []);

  // Standard natural sort: Grade ascending (Khối 10 -> 11 -> 12), then Class Name naturally (10A1, 10A2, 10A4, 10A5, 10A6...)
  const sortClassesNaturally = useCallback((a: ClassItem, b: ClassItem) => {
    if (a.grade !== b.grade) return a.grade - b.grade;
    return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
  }, []);

  // Dynamically derive class lists for Nhóm I and Nhóm II synchronized with `classes`
  const group1Classes = useMemo(() => {
    const base = classes && classes.length > 0 ? classes : INITIAL_CLASSES;
    return base.filter((c) => isClassInGroup1(c)).sort(sortClassesNaturally);
  }, [classes, isClassInGroup1, sortClassesNaturally]);

  const group2Classes = useMemo(() => {
    const base = classes && classes.length > 0 ? classes : INITIAL_CLASSES;
    return base.filter((c) => !isClassInGroup1(c)).sort(sortClassesNaturally);
  }, [classes, isClassInGroup1, sortClassesNaturally]);

  // 2. Calculate overall average score (TB) and rank for all classes in Nhóm I & Nhóm II
  const group1Stats = useMemo(() => {
    const rawList = group1Classes.map((clsObj) => {
      const classId = clsObj.id;
      const weekScores: Record<number, number> = {};
      let totalScore = 0;
      let totalAbsents = 0;

      activeWeeks.forEach((w) => {
        const weekSummary = periodWeeklySummaries[w]?.find((s) => s.classId === classId || s.className === clsObj.name);
        const score = weekSummary ? weekSummary.avgScore : 20.0;
        weekScores[w] = score;
        totalScore += score;
        if (weekSummary) {
          totalAbsents += weekSummary.absentPCount + weekSummary.absentKCount;
        }
      });

      // HK1 average calculation
      let hk1Total = 0;
      let hk1Abs = 0;
      activeWeeksHK1.forEach((w) => {
        const ws = allSummariesPerWeek[w]?.find((s) => s.classId === classId || s.className === clsObj.name);
        const sc = ws ? ws.avgScore : 20.0;
        hk1Total += sc;
        if (ws) hk1Abs += ws.absentPCount + ws.absentKCount;
      });
      const hk1Avg = activeWeeksHK1.length > 0 ? Math.round((hk1Total / activeWeeksHK1.length) * 1000) / 1000 : 20.0;

      // HK2 average calculation
      let hk2Total = 0;
      let hk2Abs = 0;
      activeWeeksHK2.forEach((w) => {
        const ws = allSummariesPerWeek[w]?.find((s) => s.classId === classId || s.className === clsObj.name);
        const sc = ws ? ws.avgScore : 20.0;
        hk2Total += sc;
        if (ws) hk2Abs += ws.absentPCount + ws.absentKCount;
      });
      const hk2Avg = activeWeeksHK2.length > 0 ? Math.round((hk2Total / activeWeeksHK2.length) * 1000) / 1000 : 20.0;

      let avgScore = 20.0;
      if (selectedPeriod === 'YEAR') {
        // Cả năm lấy trung bình của HK1 và HK2
        if (activeWeeksHK1.length > 0 && activeWeeksHK2.length > 0) {
          avgScore = Math.round(((hk1Avg + hk2Avg) / 2) * 1000) / 1000;
        } else if (activeWeeksHK1.length > 0) {
          avgScore = hk1Avg;
        } else if (activeWeeksHK2.length > 0) {
          avgScore = hk2Avg;
        } else {
          avgScore = 20.0;
        }
      } else {
        avgScore = activeWeeks.length > 0 ? Math.round((totalScore / activeWeeks.length) * 1000) / 1000 : 20.0;
      }

      return {
        classId,
        className: clsObj.name || classId,
        group: 'Nhóm I',
        grade: clsObj.grade,
        weekScores,
        totalScore,
        avgScore,
        hk1Avg,
        hk2Avg,
        totalAbsents,
        rank: 0,
      };
    });

    // Rank within Group 1
    const sorted = [...rawList].sort((a, b) => {
      if (Math.abs(b.avgScore - a.avgScore) > 0.0001) {
        return b.avgScore - a.avgScore;
      }
      if (a.totalAbsents !== b.totalAbsents) {
        return a.totalAbsents - b.totalAbsents;
      }
      return a.className.localeCompare(b.className);
    });

    for (let i = 0; i < sorted.length; i++) {
      if (i > 0) {
        const prev = sorted[i - 1];
        const curr = sorted[i];
        if (Math.abs(prev.avgScore - curr.avgScore) < 0.0001 && prev.totalAbsents === curr.totalAbsents) {
          curr.rank = prev.rank;
        } else {
          curr.rank = i + 1;
        }
      } else {
        sorted[0].rank = 1;
      }
    }

    // Return list in order of group1Classes with computed ranks
    return group1Classes
      .map((cls) => sorted.find((s) => s.classId === cls.id || s.className === cls.name))
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
  }, [group1Classes, activeWeeks, periodWeeklySummaries, selectedPeriod, activeWeeksHK1, activeWeeksHK2, allSummariesPerWeek]);

  const group2Stats = useMemo(() => {
    const rawList = group2Classes.map((clsObj) => {
      const classId = clsObj.id;
      const weekScores: Record<number, number> = {};
      let totalScore = 0;
      let totalAbsents = 0;

      activeWeeks.forEach((w) => {
        const weekSummary = periodWeeklySummaries[w]?.find((s) => s.classId === classId || s.className === clsObj.name);
        const score = weekSummary ? weekSummary.avgScore : 20.0;
        weekScores[w] = score;
        totalScore += score;
        if (weekSummary) {
          totalAbsents += weekSummary.absentPCount + weekSummary.absentKCount;
        }
      });

      // HK1 average calculation
      let hk1Total = 0;
      let hk1Abs = 0;
      activeWeeksHK1.forEach((w) => {
        const ws = allSummariesPerWeek[w]?.find((s) => s.classId === classId || s.className === clsObj.name);
        const sc = ws ? ws.avgScore : 20.0;
        hk1Total += sc;
        if (ws) hk1Abs += ws.absentPCount + ws.absentKCount;
      });
      const hk1Avg = activeWeeksHK1.length > 0 ? Math.round((hk1Total / activeWeeksHK1.length) * 1000) / 1000 : 20.0;

      // HK2 average calculation
      let hk2Total = 0;
      let hk2Abs = 0;
      activeWeeksHK2.forEach((w) => {
        const ws = allSummariesPerWeek[w]?.find((s) => s.classId === classId || s.className === clsObj.name);
        const sc = ws ? ws.avgScore : 20.0;
        hk2Total += sc;
        if (ws) hk2Abs += ws.absentPCount + ws.absentKCount;
      });
      const hk2Avg = activeWeeksHK2.length > 0 ? Math.round((hk2Total / activeWeeksHK2.length) * 1000) / 1000 : 20.0;

      let avgScore = 20.0;
      if (selectedPeriod === 'YEAR') {
        // Cả năm lấy trung bình của HK1 và HK2
        if (activeWeeksHK1.length > 0 && activeWeeksHK2.length > 0) {
          avgScore = Math.round(((hk1Avg + hk2Avg) / 2) * 1000) / 1000;
        } else if (activeWeeksHK1.length > 0) {
          avgScore = hk1Avg;
        } else if (activeWeeksHK2.length > 0) {
          avgScore = hk2Avg;
        } else {
          avgScore = 20.0;
        }
      } else {
        avgScore = activeWeeks.length > 0 ? Math.round((totalScore / activeWeeks.length) * 1000) / 1000 : 20.0;
      }

      return {
        classId,
        className: clsObj.name || classId,
        group: 'Nhóm II',
        grade: clsObj.grade,
        weekScores,
        totalScore,
        avgScore,
        hk1Avg,
        hk2Avg,
        totalAbsents,
        rank: 0,
      };
    });

    // Rank within Group 2
    const sorted = [...rawList].sort((a, b) => {
      if (Math.abs(b.avgScore - a.avgScore) > 0.0001) {
        return b.avgScore - a.avgScore;
      }
      if (a.totalAbsents !== b.totalAbsents) {
        return a.totalAbsents - b.totalAbsents;
      }
      return a.className.localeCompare(b.className);
    });

    for (let i = 0; i < sorted.length; i++) {
      if (i > 0) {
        const prev = sorted[i - 1];
        const curr = sorted[i];
        if (Math.abs(prev.avgScore - curr.avgScore) < 0.0001 && prev.totalAbsents === curr.totalAbsents) {
          curr.rank = prev.rank;
        } else {
          curr.rank = i + 1;
        }
      } else {
        sorted[0].rank = 1;
      }
    }

    // Return list in order of group2Classes with computed ranks
    return group2Classes
      .map((cls) => sorted.find((s) => s.classId === cls.id || s.className === cls.name))
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
  }, [group2Classes, activeWeeks, periodWeeklySummaries, selectedPeriod, activeWeeksHK1, activeWeeksHK2, allSummariesPerWeek]);

  // Top class for HK1 and HK2 specifically in Group 1 & 2
  const topClassHK1Group1 = useMemo(() => {
    const sorted = [...group1Stats].sort((a, b) => (b.hk1Avg ?? 0) - (a.hk1Avg ?? 0));
    return sorted[0]?.className || '---';
  }, [group1Stats]);

  const topClassHK2Group1 = useMemo(() => {
    const sorted = [...group1Stats].sort((a, b) => (b.hk2Avg ?? 0) - (a.hk2Avg ?? 0));
    return sorted[0]?.className || '---';
  }, [group1Stats]);

  const topClassHK1Group2 = useMemo(() => {
    const sorted = [...group2Stats].sort((a, b) => (b.hk1Avg ?? 0) - (a.hk1Avg ?? 0));
    return sorted[0]?.className || '---';
  }, [group2Stats]);

  const topClassHK2Group2 = useMemo(() => {
    const sorted = [...group2Stats].sort((a, b) => (b.hk2Avg ?? 0) - (a.hk2Avg ?? 0));
    return sorted[0]?.className || '---';
  }, [group2Stats]);

  // 3. Flags awarded per week
  const flagsPerWeek = useMemo(() => {
    const map: Record<number, { group1: string[]; group2: string[] }> = {};

    activeWeeks.forEach((w) => {
      const summaries = periodWeeklySummaries[w] || [];
      const g1Flags = summaries
        .filter((s) => s.group === 'Nhóm I' && s.hasFlag)
        .map((s) => s.className);
      const g2Flags = summaries
        .filter((s) => s.group === 'Nhóm II' && s.hasFlag)
        .map((s) => s.className);

      map[w] = {
        group1: g1Flags,
        group2: g2Flags,
      };
    });

    return map;
  }, [activeWeeks, periodWeeklySummaries]);

  // Top 1 overall class for Group 1 and Group 2 in this period
  const topClassGroup1 = useMemo(() => {
    const sorted = [...group1Stats].sort((a, b) => a.rank - b.rank);
    return sorted[0]?.className || '---';
  }, [group1Stats]);

  const topClassGroup2 = useMemo(() => {
    const sorted = [...group2Stats].sort((a, b) => a.rank - b.rank);
    return sorted[0]?.className || '---';
  }, [group2Stats]);

  // 4. Flag Tally across this period for Notes & Insights
  const flagTally = useMemo(() => {
    const tally: Record<string, number> = {};
    activeWeeks.forEach((w) => {
      const info = flagsPerWeek[w];
      if (info) {
        info.group1.forEach((cls) => {
          tally[cls] = (tally[cls] || 0) + 1;
        });
        info.group2.forEach((cls) => {
          tally[cls] = (tally[cls] || 0) + 1;
        });
      }
    });

    return Object.entries(tally)
      .map(([className, count]) => ({ className, count }))
      .sort((a, b) => b.count - a.count);
  }, [activeWeeks, flagsPerWeek]);

  // 5. PDF Export Sanitizer & Handler
  const sanitizeCssForHtml2Canvas = (cssText: string): string => {
    if (!cssText) return '';
    let result = cssText;

    const oklchToRgb = (p1: string): string => {
      try {
        const parts = p1.replace(/\//g, ' ').trim().split(/\s+/);
        if (parts.length < 3) return 'rgb(0,0,0)';
        const l = parseFloat(parts[0]);
        const c = parseFloat(parts[1]);
        const h = parseFloat(parts[2]) || 0;
        const hRad = (h * Math.PI) / 180;
        const a = c * Math.cos(hRad);
        const b = c * Math.sin(hRad);

        const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
        const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
        const s_ = l - 0.0894841775 * a - 1.291485548 * b;

        const l3 = l_ * l_ * l_;
        const m3 = m_ * m_ * m_;
        const s3 = s_ * s_ * s_;

        let r = +4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3;
        let g = -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3;
        let bl = -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3;

        r = Math.min(255, Math.max(0, Math.round(r * 255)));
        g = Math.min(255, Math.max(0, Math.round(g * 255)));
        bl = Math.min(255, Math.max(0, Math.round(bl * 255)));

        return `rgb(${r},${g},${bl})`;
      } catch {
        return 'rgb(0,0,0)';
      }
    };

    const oklabToRgb = (p1: string): string => {
      try {
        const parts = p1.replace(/\//g, ' ').trim().split(/\s+/);
        if (parts.length < 3) return 'rgb(0,0,0)';
        const l = parseFloat(parts[0]);
        const a = parseFloat(parts[1]);
        const b = parseFloat(parts[2]);

        const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
        const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
        const s_ = l - 0.0894841775 * a - 1.291485548 * b;

        const l3 = l_ * l_ * l_;
        const m3 = m_ * m_ * m_;
        const s3 = s_ * s_ * s_;

        let r = +4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3;
        let g = -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3;
        let bl = -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3;

        r = Math.min(255, Math.max(0, Math.round(r * 255)));
        g = Math.min(255, Math.max(0, Math.round(g * 255)));
        bl = Math.min(255, Math.max(0, Math.round(bl * 255)));

        return `rgb(${r},${g},${bl})`;
      } catch {
        return 'rgb(0,0,0)';
      }
    };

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

  const handleDownloadPDF = async () => {
    const element = document.getElementById('printable-semester-report');
    if (!element) return;

    try {
      setIsGeneratingPDF(true);
      const filename = `Thong_Ke_Ket_Qua_Thi_Dua_${currentPeriod.shortTitle}_THPT_Nguyen_Quang_Dieu.pdf`;
      const opt = {
        margin: [6, 6, 6, 6] as [number, number, number, number],
        filename,
        image: { type: 'jpeg' as const, quality: 0.99 },
        html2canvas: {
          scale: 2.2,
          useCORS: true,
          logging: false,
          letterRendering: true,
          onclone: (clonedDoc: Document) => {
            const styleElements = clonedDoc.querySelectorAll('style');
            styleElements.forEach((style) => {
              if (style.textContent && /oklch|oklab|color-mix/i.test(style.textContent)) {
                style.textContent = sanitizeCssForHtml2Canvas(style.textContent);
              }
            });

            const allElements = clonedDoc.querySelectorAll('*');
            allElements.forEach((el) => {
              const styleAttr = el.getAttribute('style');
              if (styleAttr && /oklch|oklab|color-mix/i.test(styleAttr)) {
                el.setAttribute('style', sanitizeCssForHtml2Canvas(styleAttr));
              }
            });

            // Set fixed landscape width for pristine PDF capture
            const reportEl = clonedDoc.getElementById('printable-semester-report');
            if (reportEl) {
              reportEl.style.width = '1080px';
              reportEl.style.maxWidth = '1080px';
              reportEl.style.boxSizing = 'border-box';
              reportEl.style.margin = '0 auto';
              reportEl.style.padding = '12px 14px';
            }
          },
        },
        pagebreak: { mode: ['avoid-all', 'css', 'legacy'] },
        jsPDF: { unit: 'mm' as const, format: 'a4' as const, orientation: 'landscape' as const },
      };

      await (html2pdf as any)().set(opt).from(element).save();
    } catch (error) {
      console.error('Error generating PDF:', error);
      alert('Không thể tạo file PDF. Vui lòng thử lại.');
    } finally {
      setIsGeneratingPDF(false);
    }
  };

  // 6. Excel Export
  const handleExportExcel = () => {
    const rows: any[] = [];

    if (selectedPeriod === 'YEAR') {
      // Nhóm I
      group1Stats.forEach((cls) => {
        rows.push({
          'Nhóm': 'Nhóm I',
          'Lớp': cls.className,
          'Học kì I': activeWeeksHK1.length > 0 && cls.hk1Avg !== undefined ? cls.hk1Avg.toFixed(3) : '-',
          'Học kì II': activeWeeksHK2.length > 0 && cls.hk2Avg !== undefined ? cls.hk2Avg.toFixed(3) : '-',
          'Trung bình': cls.avgScore.toFixed(3),
          'Hạng': cls.rank,
        });
      });

      // Nhóm II
      group2Stats.forEach((cls) => {
        rows.push({
          'Nhóm': 'Nhóm II',
          'Lớp': cls.className,
          'Học kì I': activeWeeksHK1.length > 0 && cls.hk1Avg !== undefined ? cls.hk1Avg.toFixed(3) : '-',
          'Học kì II': activeWeeksHK2.length > 0 && cls.hk2Avg !== undefined ? cls.hk2Avg.toFixed(3) : '-',
          'Trung bình': cls.avgScore.toFixed(3),
          'Hạng': cls.rank,
        });
      });

      // Row NHẬN CỜ N1
      rows.push({
        'Nhóm': 'NHẬN CỜ N1',
        'Lớp': 'NHẬN CỜ N1',
        'Học kì I': topClassHK1Group1,
        'Học kì II': topClassHK2Group1,
        'Trung bình': `${topClassGroup1} (Nhất Cả Năm N1)`,
        'Hạng': 1,
      });

      // Row NHẬN CỜ N2
      rows.push({
        'Nhóm': 'NHẬN CỜ N2',
        'Lớp': 'NHẬN CỜ N2',
        'Học kì I': topClassHK1Group2,
        'Học kì II': topClassHK2Group2,
        'Trung bình': `${topClassGroup2} (Nhất Cả Năm N2)`,
        'Hạng': 1,
      });
    } else {
      // Weekly breakdown for HK1 or HK2
      group1Stats.forEach((cls) => {
        const rowObj: any = {
          'Nhóm': 'Nhóm I',
          'Lớp': cls.className,
        };
        activeWeeks.forEach((w) => {
          rowObj[`Tuần ${w}`] = cls.weekScores[w]?.toFixed(3) || '20.000';
        });
        rowObj['Điểm TB'] = cls.avgScore.toFixed(3);
        rowObj['Hạng'] = cls.rank;
        rows.push(rowObj);
      });

      group2Stats.forEach((cls) => {
        const rowObj: any = {
          'Nhóm': 'Nhóm II',
          'Lớp': cls.className,
        };
        activeWeeks.forEach((w) => {
          rowObj[`Tuần ${w}`] = cls.weekScores[w]?.toFixed(3) || '20.000';
        });
        rowObj['Điểm TB'] = cls.avgScore.toFixed(3);
        rowObj['Hạng'] = cls.rank;
        rows.push(rowObj);
      });

      // Row NHẬN CỜ N1
      const flagRow1: any = { 'Nhóm': 'NHẬN CỜ N1', 'Lớp': 'NHẬN CỜ N1' };
      activeWeeks.forEach((w) => {
        flagRow1[`Tuần ${w}`] = (flagsPerWeek[w]?.group1 || []).join(', ');
      });
      flagRow1['Điểm TB'] = topClassGroup1;
      flagRow1['Hạng'] = topClassGroup1;
      rows.push(flagRow1);

      // Row NHẬN CỜ N2
      const flagRow2: any = { 'Nhóm': 'NHẬN CỜ N2', 'Lớp': 'NHẬN CỜ N2' };
      activeWeeks.forEach((w) => {
        flagRow2[`Tuần ${w}`] = (flagsPerWeek[w]?.group2 || []).join(', ');
      });
      flagRow2['Điểm TB'] = topClassGroup2;
      flagRow2['Hạng'] = topClassGroup2;
      rows.push(flagRow2);
    }

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, currentPeriod.shortTitle);
    XLSX.writeFile(workbook, `Thong_Ke_Thi_Dua_${currentPeriod.shortTitle}_THPT_Nguyen_Quang_Dieu.xlsx`);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* 2 SỰ LỰA CHỌN NỘI DUNG THỐNG KÊ THI ĐUA (Chỉ hiển thị khi bật tính năng Thi đua tự học) */}
      {isSelfStudyEnabled && (
        <div className="bg-white rounded-2xl sm:rounded-3xl p-3.5 sm:p-4 shadow-xs border border-slate-200">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-[#00529C]" />
                <span>XEM THỐNG KÊ:</span>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 flex-1 max-w-2xl">
              {/* 1. Thi đua dưới cờ */}
              <button
                type="button"
                onClick={() => setCompetitionType('under_flag')}
                className={`p-2.5 sm:p-3 rounded-2xl border transition-all cursor-pointer text-left flex items-center gap-3 ${
                  effectiveCompetitionType === 'under_flag'
                    ? 'bg-gradient-to-r from-blue-50 via-sky-50/60 to-white border-[#00529C] text-[#00529C] shadow-xs'
                    : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100/80'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    effectiveCompetitionType === 'under_flag'
                      ? 'bg-[#00529C] text-white shadow-2xs'
                      : 'bg-white text-slate-500 border border-slate-200'
                  }`}
                >
                  <Flag className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="font-black text-xs uppercase tracking-tight flex items-center gap-1.5">
                    <span>Thi đua dưới cờ</span>
                    {effectiveCompetitionType === 'under_flag' && (
                      <span className="w-2 h-2 rounded-full bg-[#00529C] animate-pulse"></span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 font-medium truncate mt-0.5">
                    Thống kê nề nếp, SĐB & cờ thi đua
                  </div>
                </div>
              </button>

              {/* 2. Thi đua tự học */}
              <button
                type="button"
                onClick={() => setCompetitionType('self_study')}
                className={`p-2.5 sm:p-3 rounded-2xl border transition-all cursor-pointer text-left flex items-center gap-3 ${
                  effectiveCompetitionType === 'self_study'
                    ? 'bg-gradient-to-r from-indigo-50 via-purple-50/60 to-white border-indigo-600 text-indigo-950 shadow-xs'
                    : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100/80'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    effectiveCompetitionType === 'self_study'
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'bg-white text-slate-500 border border-slate-200'
                  }`}
                >
                  <BookOpen className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="font-black text-xs uppercase tracking-tight flex items-center gap-1.5">
                    <span>Thi đua tự học</span>
                    {effectiveCompetitionType === 'self_study' && (
                      <span className="w-2 h-2 rounded-full bg-indigo-600 animate-pulse"></span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 font-medium truncate mt-0.5">
                    Thống kê điểm tự học theo Khối
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hiển thị nội dung tương ứng theo lựa chọn */}
      {isSelfStudyEnabled && effectiveCompetitionType === 'self_study' ? (
        <SelfStudyStatisticsSubView
          classes={classes}
          selfStudyScores={selfStudyScores}
          weeks={weeks}
          schoolInfo={schoolInfo}
          selfStudyConfig={selfStudyConfig}
          onSelectClass={onSelectClass}
          onSelectWeek={onSelectWeek}
        />
      ) : (
        <>
          {/* Top Controls Header for Thi đua dưới cờ */}
          <div className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-sm border border-slate-200">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              {/* Left: Label + Compact Period Selector Tabs */}
              <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                <div className="text-xs font-black uppercase tracking-wider text-[#00529C] flex items-center gap-1.5 shrink-0">
                  <Calendar className="w-4 h-4 text-[#00529C]" />
                  <span>CHỌN HỌC KÌ:</span>
                </div>

                <div className="inline-flex p-1 bg-slate-100/90 rounded-2xl border border-slate-200/90 gap-1">
                  {(['HK1', 'HK2', 'YEAR'] as PeriodType[]).map((periodKey) => {
                    const config = PERIOD_CONFIGS[periodKey];
                    const isSelected = selectedPeriod === periodKey;
                    return (
                      <button
                        key={periodKey}
                        onClick={() => setSelectedPeriod(periodKey)}
                        className={`px-3.5 py-1.5 rounded-xl font-extrabold text-xs transition-all flex items-center gap-1.5 cursor-pointer ${
                          isSelected
                            ? 'bg-[#00529C] text-white shadow-sm'
                            : 'text-slate-700 hover:text-[#00529C] hover:bg-white/60'
                        }`}
                      >
                        <span>{config.label}</span>
                        <span
                          className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono font-medium ${
                            isSelected ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-600'
                          }`}
                        >
                          {periodKey === 'HK1' ? 'T1-18' : periodKey === 'HK2' ? 'T19-35' : 'T1-35'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-3 shrink-0">
                <button
                  onClick={handleDownloadPDF}
                  disabled={isGeneratingPDF || activeWeeks.length === 0}
                  className="bg-[#DC2626] hover:bg-[#B91C1C] text-white px-4 py-2 rounded-2xl font-bold text-xs flex items-center gap-2 shadow-sm transition-all active:scale-95 cursor-pointer disabled:opacity-50"
                >
                  {isGeneratingPDF ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang tạo PDF...</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      <span>Tải về PDF</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

      {activeWeeks.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-slate-200 shadow-sm">
          <AlertCircle className="w-12 h-12 text-amber-500 mx-auto mb-3" />
          <h3 className="text-lg font-bold text-slate-800">Chưa có dữ liệu tuần nào trong {currentPeriod.title}</h3>
          <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
            Vui lòng chọn kỳ khác hoặc vào mục Quản trị để thiết lập và nhập điểm cho các tuần từ Tuần {currentPeriod.startWeek} đến Tuần {currentPeriod.endWeek}.
          </p>
        </div>
      ) : (
        <>
          {/* Printable & Interactive Statistics Table */}
          <div className="bg-white rounded-3xl p-3 sm:p-5 lg:p-6 shadow-sm border border-slate-200 overflow-x-auto lg:overflow-x-visible">
            {/* Printable Container Target */}
            <div
              id="printable-semester-report"
              className="w-full bg-white p-2 sm:p-4 text-slate-900 font-sans"
              style={{
                fontFamily: "'Segoe UI', -apple-system, BlinkMacSystemFont, 'Roboto', 'Times New Roman', serif",
              }}
            >
              {/* Official Administrative Header */}
              <div className="flex justify-between items-start text-xs font-bold leading-tight pb-3 border-b border-slate-300">
                <div className="text-center w-72">
                  <div className="uppercase tracking-tight text-slate-900 text-[11.5px] font-bold">
                    {schoolInfo?.unitName || 'TRƯỜNG THPT NGUYỄN QUANG DIÊU'}
                  </div>
                  <div className="font-black uppercase tracking-tight text-slate-900 text-[11.5px] mt-0.5">
                    {schoolInfo?.subUnitName || 'BAN QUẢN LÝ NỀ NẾP HỌC SINH'}
                  </div>
                  <div className="w-28 h-[1px] bg-slate-800 mx-auto mt-1"></div>
                </div>

                <div className="text-center w-80">
                  <div className="font-black uppercase tracking-tight text-slate-900 text-[11.5px]">
                    CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
                  </div>
                  <div className="font-bold text-slate-900 text-[11.5px] mt-0.5">
                    Độc lập - Tự do - Hạnh phúc
                  </div>
                  <div className="w-36 h-[1px] bg-slate-800 mx-auto mt-1"></div>
                </div>
              </div>

              {/* Title */}
              <div className="text-center my-4">
                <h1 className="text-base sm:text-lg lg:text-xl font-black uppercase tracking-tight text-[#00529C]">
                  THỐNG KÊ KẾT QUẢ THI ĐUA DƯỚI CỜ TRONG {currentPeriod.shortTitle} - NĂM HỌC {schoolInfo?.academicYear || '2026 - 2027'}
                </h1>
                <p className="text-[11px] sm:text-xs italic font-medium text-slate-600 mt-0.5">
                  {selectedPeriod === 'YEAR'
                    ? '(Điểm trung bình Cả năm được tính từ Điểm trung bình Học kì I và Học kì II)'
                    : `(Tính điểm các tuần thực tế có số liệu: tuần ${activeWeeks[0]} đến tuần ${activeWeeks[activeWeeks.length - 1]} • Tổng cộng ${activeWeeks.length} tuần thi đua)`}
                </p>
              </div>

              {/* Official Standard Table */}
              <div className="w-full overflow-x-auto lg:overflow-x-visible my-2">
                <table className="w-full border-collapse border border-slate-700 text-center text-[10px] xl:text-[11px]">
                  {/* Table Header */}
                  {selectedPeriod === 'YEAR' ? (
                    <thead>
                      <tr className="font-bold bg-slate-100 text-slate-900 text-[10px] xl:text-[11px]">
                        <th
                          rowSpan={2}
                          colSpan={2}
                          className="border border-slate-700 p-1 uppercase w-20 sm:w-28 font-black"
                        >
                          LỚP / HỌC KÌ
                        </th>
                        <th
                          colSpan={2}
                          className="border border-slate-700 p-1 uppercase font-black tracking-wider text-[#00529C]"
                        >
                          CẢ NĂM HỌC
                        </th>
                        <th rowSpan={2} className="border border-slate-700 p-1 uppercase w-20 sm:w-24 font-black text-[#00529C]">
                          TRUNG BÌNH
                        </th>
                        <th rowSpan={2} className="border border-slate-700 p-1 uppercase w-14 sm:w-16 font-black">
                          HẠNG
                        </th>
                      </tr>
                      <tr className="font-bold bg-slate-100 text-slate-800 text-[10px] xl:text-[11px]">
                        <th className="border border-slate-700 p-1 font-bold">Học kì I</th>
                        <th className="border border-slate-700 p-1 font-bold">Học kì II</th>
                      </tr>
                    </thead>
                  ) : (
                    <thead>
                      <tr className="font-bold bg-slate-100 text-slate-900 text-[10px] xl:text-[11px]">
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
                          {currentPeriod.title}
                        </th>
                        <th rowSpan={2} className="border border-slate-700 p-1 uppercase w-12 sm:w-14 font-black text-[#00529C]">
                          TB
                        </th>
                        <th rowSpan={2} className="border border-slate-700 p-1 uppercase w-10 sm:w-12 font-black">
                          HẠNG
                        </th>
                      </tr>
                      <tr className="font-bold bg-slate-100 text-slate-800 text-[10px] xl:text-[11px]">
                        {activeWeeks.map((w) => (
                          <th key={w} className="border border-slate-700 p-0.5 xl:p-1 font-bold">
                            {w}
                          </th>
                        ))}
                      </tr>
                    </thead>
                  )}

                  {/* Table Body */}
                  <tbody>
                    {/* NHÓM I SECTION */}
                    {group1Stats.map((item, idx) => (
                      <tr
                        key={item.classId}
                        className={item.rank === 1 ? 'bg-blue-50/60 font-bold' : idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/40'}
                      >
                        {/* Spanning cell for "Nhóm I" on first row */}
                        {idx === 0 && (
                          <td
                            rowSpan={group1Stats.length}
                            className="border border-slate-700 p-0.5 font-black text-center text-[10px] xl:text-[11px] w-8 bg-slate-100/70"
                          >
                            <div className="font-bold text-[9px] text-slate-600">Nhóm</div>
                            <div className="font-black text-xs sm:text-sm text-[#00529C]">I</div>
                          </td>
                        )}

                        <td className="border border-slate-700 p-0.5 xl:p-1 font-bold text-center text-[10px] xl:text-[11px] text-slate-900">
                          {item.className}
                        </td>

                        {selectedPeriod === 'YEAR' ? (
                          <>
                            <td className="border border-slate-700 p-0.5 xl:p-1 font-mono text-[10px] xl:text-[11px]">
                              {activeWeeksHK1.length > 0 && item.hk1Avg !== undefined ? item.hk1Avg.toFixed(3) : '-'}
                            </td>
                            <td className="border border-slate-700 p-0.5 xl:p-1 font-mono text-[10px] xl:text-[11px]">
                              {activeWeeksHK2.length > 0 && item.hk2Avg !== undefined ? item.hk2Avg.toFixed(3) : '-'}
                            </td>
                          </>
                        ) : (
                          activeWeeks.map((w) => {
                            const score = item.weekScores[w];
                            const scoreStr = score !== undefined ? score.toFixed(3) : '20.000';
                            return (
                              <td key={w} className="border border-slate-700 p-0.5 xl:p-1 font-mono text-[9.5px] sm:text-[10px] xl:text-[11px]">
                                {scoreStr}
                              </td>
                            );
                          })
                        )}

                        {/* Overall Average */}
                        <td className="border border-slate-700 p-0.5 xl:p-1 font-mono font-black text-[10px] xl:text-[11px] text-[#00529C]">
                          {item.avgScore.toFixed(3)}
                        </td>

                        {/* Rank */}
                        <td className={`border border-slate-700 p-0.5 xl:p-1 font-bold text-[10px] xl:text-[11px] ${item.rank === 1 ? 'text-red-700 font-black' : ''}`}>
                          {item.rank}
                        </td>
                      </tr>
                    ))}

                    {/* NHÓM II SECTION */}
                    {group2Stats.map((item, idx) => (
                      <tr
                        key={item.classId}
                        className={item.rank === 1 ? 'bg-emerald-50/60 font-bold' : idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/40'}
                      >
                        {/* Spanning cell for "Nhóm II" on first row */}
                        {idx === 0 && (
                          <td
                            rowSpan={group2Stats.length}
                            className="border border-slate-700 p-0.5 font-black text-center text-[10px] xl:text-[11px] w-8 bg-slate-100/70"
                          >
                            <div className="font-bold text-[9px] text-slate-600">Nhóm</div>
                            <div className="font-black text-xs sm:text-sm text-emerald-800">II</div>
                          </td>
                        )}

                        <td className="border border-slate-700 p-0.5 xl:p-1 font-bold text-center text-[10px] xl:text-[11px] text-slate-900">
                          {item.className}
                        </td>

                        {selectedPeriod === 'YEAR' ? (
                          <>
                            <td className="border border-slate-700 p-0.5 xl:p-1 font-mono text-[10px] xl:text-[11px]">
                              {activeWeeksHK1.length > 0 && item.hk1Avg !== undefined ? item.hk1Avg.toFixed(3) : '-'}
                            </td>
                            <td className="border border-slate-700 p-0.5 xl:p-1 font-mono text-[10px] xl:text-[11px]">
                              {activeWeeksHK2.length > 0 && item.hk2Avg !== undefined ? item.hk2Avg.toFixed(3) : '-'}
                            </td>
                          </>
                        ) : (
                          activeWeeks.map((w) => {
                            const score = item.weekScores[w];
                            const scoreStr = score !== undefined ? score.toFixed(3) : '20.000';
                            return (
                              <td key={w} className="border border-slate-700 p-0.5 xl:p-1 font-mono text-[9.5px] sm:text-[10px] xl:text-[11px]">
                                {scoreStr}
                              </td>
                            );
                          })
                        )}

                        {/* Overall Average */}
                        <td className="border border-slate-700 p-0.5 xl:p-1 font-mono font-black text-[10px] xl:text-[11px] text-emerald-800">
                          {item.avgScore.toFixed(3)}
                        </td>

                        {/* Rank */}
                        <td className={`border border-slate-700 p-0.5 xl:p-1 font-bold text-[10px] xl:text-[11px] ${item.rank === 1 ? 'text-red-700 font-black' : ''}`}>
                          {item.rank}
                        </td>
                      </tr>
                    ))}

                    {/* NHẬN CỜ N1 ROW */}
                    <tr className="font-bold bg-amber-50/90 text-amber-950">
                      <td colSpan={2} className="border border-slate-700 p-1 font-black text-[10px] xl:text-[11px] text-center uppercase tracking-wide">
                        🚩 NHẬN CỜ N1
                      </td>
                      {selectedPeriod === 'YEAR' ? (
                        <>
                          <td className="border border-slate-700 p-0.5 xl:p-1 font-black text-[10px] xl:text-[11px] leading-tight text-center text-red-700">
                            {activeWeeksHK1.length > 0 ? topClassHK1Group1 : '---'}
                          </td>
                          <td className="border border-slate-700 p-0.5 xl:p-1 font-black text-[10px] xl:text-[11px] leading-tight text-center text-red-700">
                            {activeWeeksHK2.length > 0 ? topClassHK2Group1 : '---'}
                          </td>
                          <td colSpan={2} className="border border-slate-700 p-1 font-black text-[10px] xl:text-[11px] text-center text-blue-900">
                            {topClassGroup1} (Nhất N1)
                          </td>
                        </>
                      ) : (
                        <>
                          {activeWeeks.map((w) => {
                            const flagClasses = flagsPerWeek[w]?.group1 || [];
                            return (
                              <td
                                key={w}
                                className="border border-slate-700 p-0.5 xl:p-1 font-black text-[9px] sm:text-[10px] xl:text-[10.5px] leading-tight text-center text-red-700"
                              >
                                {flagClasses.length > 0 ? flagClasses.join(', ') : '---'}
                              </td>
                            );
                          })}
                          <td colSpan={2} className="border border-slate-700 p-1 font-black text-[10px] xl:text-[11px] text-center text-blue-900">
                            {topClassGroup1} (Nhất N1)
                          </td>
                        </>
                      )}
                    </tr>

                    {/* NHẬN CỜ N2 ROW */}
                    <tr className="font-bold bg-amber-50/90 text-amber-950">
                      <td colSpan={2} className="border border-slate-700 p-1 font-black text-[10px] xl:text-[11px] text-center uppercase tracking-wide">
                        🚩 NHẬN CỜ N2
                      </td>
                      {selectedPeriod === 'YEAR' ? (
                        <>
                          <td className="border border-slate-700 p-0.5 xl:p-1 font-black text-[10px] xl:text-[11px] leading-tight text-center text-red-700">
                            {activeWeeksHK1.length > 0 ? topClassHK1Group2 : '---'}
                          </td>
                          <td className="border border-slate-700 p-0.5 xl:p-1 font-black text-[10px] xl:text-[11px] leading-tight text-center text-red-700">
                            {activeWeeksHK2.length > 0 ? topClassHK2Group2 : '---'}
                          </td>
                          <td colSpan={2} className="border border-slate-700 p-1 font-black text-[10px] xl:text-[11px] text-center text-emerald-900">
                            {topClassGroup2} (Nhất N2)
                          </td>
                        </>
                      ) : (
                        <>
                          {activeWeeks.map((w) => {
                            const flagClasses = flagsPerWeek[w]?.group2 || [];
                            return (
                              <td
                                key={w}
                                className="border border-slate-700 p-0.5 xl:p-1 font-black text-[9px] sm:text-[10px] xl:text-[10.5px] leading-tight text-center text-red-700"
                              >
                                {flagClasses.length > 0 ? flagClasses.join(', ') : '---'}
                              </td>
                            );
                          })}
                          <td colSpan={2} className="border border-slate-700 p-1 font-black text-[10px] xl:text-[11px] text-center text-emerald-900">
                            {topClassGroup2} (Nhất N2)
                          </td>
                        </>
                      )}
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Official Footer & Signatures Block */}
              <div
                className="grid grid-cols-2 gap-6 items-start mt-5 text-xs text-slate-800"
                style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}
              >
                {/* Notes Column */}
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1 text-[10.5px] sm:text-[11px] leading-relaxed">
                  <div className="font-black uppercase text-slate-900">* Ghi chú tổng hợp:</div>
                  <div>- Lớp có ĐTB cao nhất Nhóm I ({currentPeriod.shortTitle}): <strong className="text-[#00529C]">{topClassGroup1}</strong></div>
                  <div>- Lớp có ĐTB cao nhất Nhóm II ({currentPeriod.shortTitle}): <strong className="text-emerald-800">{topClassGroup2}</strong></div>
                  <div>- Điểm trung bình được tính theo các tuần thực tế có nhập điểm.</div>
                  <div>- <span className="italic">Quy tắc cờ thi đua: Nếu có trên 2 lớp đồng điểm và đồng số lượt vắng trong cùng một nhóm ở tuần nào thì không trao cờ cho nhóm đó ở tuần đó.</span></div>
                </div>

                {/* Signature Column */}
                <div className="text-center space-y-0.5">
                  <p className="italic text-slate-600 text-[11px] mb-1">
                    Tân An, {formatStatsDate(periodEndDate)}
                  </p>
                  <p className="font-black uppercase text-slate-900 text-xs">
                    TM. {schoolInfo?.subUnitName || 'BAN QUẢN LÝ NỀ NẾP HỌC SINH'}
                  </p>
                  <p className="font-black uppercase text-slate-900 text-xs">
                    {schoolInfo?.adminPosition ? `PHÓ TRƯỞNG BAN` : 'PHÓ TRƯỞNG BAN'}
                  </p>
                  <div className="h-9 flex items-center justify-center italic text-slate-400 font-serif text-xs my-0.5">
                    (Đã ký)
                  </div>
                  <p className="font-black uppercase text-slate-900 text-xs mt-0.5">
                    {schoolInfo?.adminPosition || 'BÍ THƯ ĐOÀN TRƯỜNG'}
                  </p>
                  <p className="font-black text-[#00529C] text-xs">
                    {schoolInfo?.adminFullName || weeks[0]?.unionSecretary || 'Phan Hữu Hạnh'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Detailed Flag Awards & Insights Section */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Flag Winner Summary Cards */}
            <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200 space-y-4">
              <div className="flex items-center gap-2 text-slate-800 font-bold text-sm">
                <Award className="w-5 h-5 text-amber-500" />
                <span>CHI ĐOÀN HẠNG NHẤT HỌC KÌ</span>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2">
                <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 text-center">
                  <div className="text-xs text-blue-700 font-semibold uppercase">Nhất Nhóm I</div>
                  <div className="text-2xl font-black text-[#00529C] font-mono mt-1">{topClassGroup1}</div>
                  <div className="text-[11px] text-blue-600 mt-1 font-mono">
                    ĐTB: {group1Stats.find((s) => s.className === topClassGroup1)?.avgScore.toFixed(3) || '20.000'}
                  </div>
                </div>

                <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-center">
                  <div className="text-xs text-emerald-700 font-semibold uppercase">Nhất Nhóm II</div>
                  <div className="text-2xl font-black text-emerald-700 font-mono mt-1">{topClassGroup2}</div>
                  <div className="text-[11px] text-emerald-600 mt-1 font-mono">
                    ĐTB: {group2Stats.find((s) => s.className === topClassGroup2)?.avgScore.toFixed(3) || '20.000'}
                  </div>
                </div>
              </div>

              <div className="pt-2 text-xs text-slate-500 leading-relaxed border-t border-slate-100">
                Lớp dẫn đầu được trao thưởng cờ danh dự và khen thưởng trong lễ tổng kết thi đua nề nếp của trường.
              </div>
            </div>

            {/* Total Flags Tally */}
            <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200 space-y-4 lg:col-span-2">
              <div className="flex items-center justify-between text-slate-800 font-bold text-sm">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-amber-500" />
                  <span>THỐNG KÊ SỐ LẦN NHẬN CỜ TRONG {currentPeriod.shortTitle}</span>
                </div>
                <span className="text-xs text-slate-500 font-normal">
                  Tổng cộng: {activeWeeks.length} tuần thi đua
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 pt-1">
                {flagTally.map((item) => (
                  <div
                    key={item.className}
                    className="flex items-center justify-between p-2.5 bg-slate-50 hover:bg-blue-50/60 rounded-xl border border-slate-200/80 transition-colors"
                  >
                    <span className="font-bold text-slate-800 text-xs">{item.className}</span>
                    <span className="bg-amber-100 text-amber-800 text-xs font-mono font-black px-2 py-0.5 rounded-md border border-amber-200">
                      {item.count} lần
                    </span>
                  </div>
                ))}
              </div>

              {flagTally.length === 0 && (
                <div className="text-xs text-slate-400 text-center py-4">Chưa có thông tin nhận cờ</div>
              )}
            </div>
          </div>

          {/* Weekly Detail Accordion / Notes */}
          <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200 space-y-3">
            <div className="flex items-center gap-2 text-slate-800 font-bold text-sm mb-2">
              <FileText className="w-4 h-4 text-[#00529C]" />
              <span>CHÚ THÍCH CÁC LỚP NHẬN CỜ THEO TỪNG TUẦN THI ĐUA</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {activeWeeks.map((w) => {
                const info = flagsPerWeek[w];
                const weekInfo = weeks.find((wk) => wk.weekNumber === w);
                return (
                  <div
                    key={w}
                    className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-xs text-[#00529C] bg-blue-100/70 px-2 py-0.5 rounded-md">
                        Tuần {w}
                      </span>
                      <span className="text-[11px] text-slate-500 font-mono">
                        {weekInfo?.startDate && weekInfo?.endDate ? `${weekInfo.startDate} - ${weekInfo.endDate}` : ''}
                      </span>
                    </div>

                    <div className="space-y-1 text-xs">
                      <div className="flex items-center justify-between text-slate-700">
                        <span className="text-slate-500">Cờ Nhóm I:</span>
                        <span className="font-bold text-amber-700">{(info?.group1 || []).join(', ') || '---'}</span>
                      </div>
                      <div className="flex items-center justify-between text-slate-700">
                        <span className="text-slate-500">Cờ Nhóm II:</span>
                        <span className="font-bold text-emerald-700">{(info?.group2 || []).join(', ') || '---'}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </>
  )}
</div>
);
};

import React, { useState, useMemo, useRef } from 'react';
import {
  Download,
  FileSpreadsheet,
  Layers,
  Calendar,
  Award,
  Trophy,
  Flag,
  Loader2,
  AlertCircle,
  TrendingUp,
  CheckCircle2,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import html2pdf from 'html2pdf.js';
import {
  ClassItem,
  SelfStudyScore,
  SelfStudySessionScore,
  TeacherGradingEvaluation,
  WeekInfo,
  SchoolInfo,
  SelfStudyConfig,
  isWeekSelfStudyDisabled,
} from '../types';
import {
  hasScoresInWeek,
  computeClassWeeklySelfStudyResult,
} from '../utils/selfStudyCalculations';

interface SelfStudyStatisticsSubViewProps {
  classes: ClassItem[];
  selfStudyScores: SelfStudyScore[];
  weeks: WeekInfo[];
  schoolInfo?: SchoolInfo;
  selfStudyConfig?: SelfStudyConfig;
  onSelectClass?: (classId: string) => void;
  onSelectWeek?: (weekNumber: number) => void;
}

type PeriodType = 'hk1' | 'hk2' | 'year';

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
  hk1: {
    id: 'hk1',
    title: 'HỌC KÌ I',
    shortTitle: 'HKI',
    startWeek: 1,
    endWeek: 18,
    label: 'Học kì I',
    description: 'Từ Tuần 1 đến Tuần 18',
  },
  hk2: {
    id: 'hk2',
    title: 'HỌC KÌ II',
    shortTitle: 'HKII',
    startWeek: 19,
    endWeek: 35,
    label: 'Học kì II',
    description: 'Từ Tuần 19 đến Tuần 35',
  },
  year: {
    id: 'year',
    title: 'CẢ NĂM HỌC',
    shortTitle: 'Cả năm',
    startWeek: 1,
    endWeek: 35,
    label: 'Cả năm',
    description: 'Từ Tuần 1 đến Tuần 35',
  },
};

export const SelfStudyStatisticsSubView: React.FC<SelfStudyStatisticsSubViewProps> = ({
  classes,
  selfStudyScores,
  weeks,
  schoolInfo,
  selfStudyConfig,
  onSelectClass,
  onSelectWeek,
}) => {
  // Default to HK2 (active weeks 19..35)
  const [activeTab, setActiveTab] = useState<PeriodType>('hk2');
  const [isExportingPDF, setIsExportingPDF] = useState(false);
  const printAreaRef = useRef<HTMLDivElement>(null);

  const currentPeriod = PERIOD_CONFIGS[activeTab];

  // Weeks range according to tab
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

  // Active weeks that actually have recorded data (excluding disabled self-study weeks)
  const activeWeeks = useMemo(() => {
    const enabledWeeks = weeks.filter((wk) => !isWeekSelfStudyDisabled(wk));
    const validWeekNumbers = new Set(enabledWeeks.map((wk) => wk.weekNumber));
    const weeksWithData = weeksRange.filter(
      (w) => validWeekNumbers.has(w) && hasScoresInWeek(w, selfStudyScores, weeks)
    );
    if (weeksWithData.length > 0) {
      return weeksWithData;
    }
    return [];
  }, [weeksRange, selfStudyScores, weeks]);

  // Active weeks for HK1 and HK2 (excluding disabled self-study weeks)
  const activeWeeksHK1 = useMemo(() => {
    const enabledWeeks = weeks.filter((wk) => !isWeekSelfStudyDisabled(wk));
    const validWeekNumbers = new Set(enabledWeeks.map((wk) => wk.weekNumber));
    const list: number[] = [];
    for (let w = 1; w <= 18; w++) {
      if (validWeekNumbers.has(w) && hasScoresInWeek(w, selfStudyScores, weeks)) {
        list.push(w);
      }
    }
    return list;
  }, [selfStudyScores, weeks]);

  const activeWeeksHK2 = useMemo(() => {
    const enabledWeeks = weeks.filter((wk) => !isWeekSelfStudyDisabled(wk));
    const validWeekNumbers = new Set(enabledWeeks.map((wk) => wk.weekNumber));
    const list: number[] = [];
    for (let w = 19; w <= 35; w++) {
      if (validWeekNumbers.has(w) && hasScoresInWeek(w, selfStudyScores, weeks)) {
        list.push(w);
      }
    }
    return list;
  }, [selfStudyScores, weeks]);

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
    hk1Avg: number;
    hk2Avg: number;
    periodAverage: number;
    rank: number;
  }

  const periodStatsData = useMemo(() => {
    if (activeWeeks.length === 0 && activeTab !== 'year') return [];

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

      // HK1 average
      let hk1Sum = 0;
      let hk1Count = 0;
      activeWeeksHK1.forEach((wNum) => {
        const res = computeClassWeeklySelfStudyResult(cls, wNum, selfStudyScores, weeks, selfStudyConfig);
        if (res.hasScore && !res.isExempt && res.avgScore > 0) {
          hk1Sum += res.avgScore;
          hk1Count++;
        }
      });
      const hk1Avg = hk1Count > 0 ? Math.round((hk1Sum / hk1Count) * 100) / 100 : 0;

      // HK2 average
      let hk2Sum = 0;
      let hk2Count = 0;
      activeWeeksHK2.forEach((wNum) => {
        const res = computeClassWeeklySelfStudyResult(cls, wNum, selfStudyScores, weeks, selfStudyConfig);
        if (res.hasScore && !res.isExempt && res.avgScore > 0) {
          hk2Sum += res.avgScore;
          hk2Count++;
        }
      });
      const hk2Avg = hk2Count > 0 ? Math.round((hk2Sum / hk2Count) * 100) / 100 : 0;

      let periodAverage = 0;
      if (activeTab === 'year') {
        if (hk1Avg > 0 && hk2Avg > 0) {
          periodAverage = Math.round(((hk1Avg + hk2Avg) / 2) * 100) / 100;
        } else if (hk1Avg > 0) {
          periodAverage = hk1Avg;
        } else if (hk2Avg > 0) {
          periodAverage = hk2Avg;
        } else {
          periodAverage = 0;
        }
      } else {
        periodAverage = validWeeksCount > 0 ? Math.round((totalSum / validWeeksCount) * 100) / 100 : 0;
      }

      return {
        classId: cls.id,
        className: cls.name,
        grade: cls.grade,
        group: cls.group,
        weeklyAvgScores: weeklyScoresMap,
        weeklyExemptMap,
        hk1Avg,
        hk2Avg,
        periodAverage,
        rank: 0,
      };
    });

    return rows;
  }, [classes, selfStudyScores, activeWeeks, activeTab, activeWeeksHK1, activeWeeksHK2, weeks, selfStudyConfig]);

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

  // Leading class for HK1 and HK2 per grade
  const topClassHK1K10 = useMemo(() => {
    const sorted = [...grade10Stats].sort((a, b) => b.hk1Avg - a.hk1Avg);
    return sorted[0]?.hk1Avg > 0 ? sorted[0].className : '—';
  }, [grade10Stats]);

  const topClassHK2K10 = useMemo(() => {
    const sorted = [...grade10Stats].sort((a, b) => b.hk2Avg - a.hk2Avg);
    return sorted[0]?.hk2Avg > 0 ? sorted[0].className : '—';
  }, [grade10Stats]);

  const topClassHK1K11 = useMemo(() => {
    const sorted = [...grade11Stats].sort((a, b) => b.hk1Avg - a.hk1Avg);
    return sorted[0]?.hk1Avg > 0 ? sorted[0].className : '—';
  }, [grade11Stats]);

  const topClassHK2K11 = useMemo(() => {
    const sorted = [...grade11Stats].sort((a, b) => b.hk2Avg - a.hk2Avg);
    return sorted[0]?.hk2Avg > 0 ? sorted[0].className : '—';
  }, [grade11Stats]);

  const topClassHK1K12 = useMemo(() => {
    const sorted = [...grade12Stats].sort((a, b) => b.hk1Avg - a.hk1Avg);
    return sorted[0]?.hk1Avg > 0 ? sorted[0].className : '—';
  }, [grade12Stats]);

  const topClassHK2K12 = useMemo(() => {
    const sorted = [...grade12Stats].sort((a, b) => b.hk2Avg - a.hk2Avg);
    return sorted[0]?.hk2Avg > 0 ? sorted[0].className : '—';
  }, [grade12Stats]);

  // Leading class per week for each grade
  const topGradePerWeek = useMemo(() => {
    const result: Record<number, { k10: string[]; k11: string[]; k12: string[] }> = {};
    if (activeWeeks.length === 0) return result;
    activeWeeks.forEach((w) => {
      // K10
      let max10 = -1;
      grade10Stats.forEach((s) => {
        if (!s.weeklyExemptMap[w] && s.weeklyAvgScores[w] !== undefined) {
          if (s.weeklyAvgScores[w] > max10) max10 = s.weeklyAvgScores[w];
        }
      });
      const k10Tops = grade10Stats
        .filter((s) => !s.weeklyExemptMap[w] && (s.weeklyAvgScores[w] ?? 0) === max10 && max10 > 0)
        .map((s) => s.className);

      // K11
      let max11 = -1;
      grade11Stats.forEach((s) => {
        if (!s.weeklyExemptMap[w] && s.weeklyAvgScores[w] !== undefined) {
          if (s.weeklyAvgScores[w] > max11) max11 = s.weeklyAvgScores[w];
        }
      });
      const k11Tops = grade11Stats
        .filter((s) => !s.weeklyExemptMap[w] && (s.weeklyAvgScores[w] ?? 0) === max11 && max11 > 0)
        .map((s) => s.className);

      // K12
      let max12 = -1;
      grade12Stats.forEach((s) => {
        if (!s.weeklyExemptMap[w] && s.weeklyAvgScores[w] !== undefined) {
          if (s.weeklyAvgScores[w] > max12) max12 = s.weeklyAvgScores[w];
        }
      });
      const k12Tops = grade12Stats
        .filter((s) => !s.weeklyExemptMap[w] && (s.weeklyAvgScores[w] ?? 0) === max12 && max12 > 0)
        .map((s) => s.className);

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

  // FLAG RECIPIENTS PER WEEK (For Official table and summary rows)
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

  // FLAG TALLIES (Total number of flags received per class in active period)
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
          return oklchToRgb(match.substring(start + 1, end));
        }
        return 'rgb(0,0,0)';
      });
    }

    result = result.replace(/\b(?:oklab|oklch|color-mix)\b/gi, 'rgb');
    return result;
  };

  const handleExportPDF = async () => {
    const element = document.getElementById('printable-self-study-stats');
    if (!element) return;

    try {
      setIsExportingPDF(true);
      const periodLabel = activeTab === 'hk1' ? 'HKI' : activeTab === 'hk2' ? 'HKII' : 'Ca_Nam';
      const filename = `Bang_Thong_Ke_Tu_Hoc_${periodLabel}_${schoolInfo?.academicYear || '2025-2026'}.pdf`;

      const opt = {
        margin: [4, 4, 4, 4] as [number, number, number, number],
        filename,
        image: { type: 'jpeg' as const, quality: 0.98 },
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
            const reportEl = clonedDoc.getElementById('printable-self-study-stats');
            if (reportEl) {
              reportEl.style.width = '1080px';
              reportEl.style.maxWidth = '1080px';
              reportEl.style.boxSizing = 'border-box';
              reportEl.style.margin = '0 auto';
              reportEl.style.padding = '8px 10px';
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
      setIsExportingPDF(false);
    }
  };

  const handleExportExcel = () => {
    if (activeTab !== 'year' && activeWeeks.length === 0) {
      alert('Chưa có dữ liệu tuần nào để xuất file Excel.');
      return;
    }
    const wb = XLSX.utils.book_new();
    const periodLabel = activeTab === 'hk1' ? 'HKI' : activeTab === 'hk2' ? 'HKII' : 'Ca_Nam';
    const allRows = [...grade10Stats, ...grade11Stats, ...grade12Stats];

    let rows: any[] = [];
    if (activeTab === 'year') {
      rows = allRows.map((s) => ({
        'KHỐI': `Khối ${s.grade}`,
        'CHI ĐOÀN': s.className,
        'Học kì I': s.hk1Avg > 0 ? s.hk1Avg : '-',
        'Học kì II': s.hk2Avg > 0 ? s.hk2Avg : '-',
        'Trung bình': s.periodAverage > 0 ? s.periodAverage : '-',
        'Hạng': s.rank > 0 ? s.rank : '-',
      }));
    } else {
      rows = allRows.map((s) => {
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
    }

    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, `Thong_Ke_${periodLabel}`);
    XLSX.writeFile(wb, `Thong_Ke_Tu_Hoc_${periodLabel}_${schoolInfo?.academicYear || '2025-2026'}.xlsx`);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Top Filter and Controls Bar (Tương tự Mục 2 trong Quản lý tự học) */}
      <div className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-xs border border-slate-200">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Period Selector */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="text-xs font-black uppercase tracking-wider text-[#00529C] flex items-center gap-1.5 shrink-0">
              <Calendar className="w-4 h-4 text-[#00529C]" />
              <span>CHỌN HỌC KÌ:</span>
            </div>

            <div className="inline-flex p-1 bg-slate-100 rounded-2xl border border-slate-200 gap-1">
              {(['hk1', 'hk2', 'year'] as PeriodType[]).map((pKey) => {
                const config = PERIOD_CONFIGS[pKey];
                const isSelected = activeTab === pKey;
                return (
                  <button
                    key={pKey}
                    type="button"
                    onClick={() => setActiveTab(pKey)}
                    className={`px-3.5 py-1.5 rounded-xl font-extrabold text-xs transition-all flex items-center gap-1.5 cursor-pointer ${
                      isSelected
                        ? 'bg-[#00529C] text-white shadow-2xs'
                        : 'text-slate-700 hover:text-[#00529C] hover:bg-white/60'
                    }`}
                  >
                    <span>{config.label}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono font-medium ${
                        isSelected ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-600'
                      }`}
                    >
                      {pKey === 'hk1' ? 'T1-18' : pKey === 'hk2' ? 'T19-35' : 'T1-35'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Action Buttons (Excel & PDF) */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={activeWeeks.length === 0}
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-2xl font-bold text-xs flex items-center gap-2 shadow-2xs transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Xuất Excel</span>
            </button>

            <button
              type="button"
              onClick={handleExportPDF}
              disabled={isExportingPDF || activeWeeks.length === 0}
              className="bg-[#DC2626] hover:bg-[#B91C1C] text-white px-4 py-2 rounded-2xl font-bold text-xs flex items-center gap-2 shadow-2xs transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isExportingPDF ? (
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

      {/* Main Table Area (Printable / Exportable A4 Format) */}
      {activeWeeks.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-slate-200 shadow-sm max-w-2xl mx-auto my-8 space-y-3">
          <div className="w-14 h-14 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center mx-auto border border-amber-200">
            <AlertCircle className="w-7 h-7" />
          </div>
          <h3 className="text-lg font-bold text-slate-800">
            Chưa có dữ liệu thống kê tự học trong {PERIOD_CONFIGS[activeTab].label}
          </h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
            Danh sách tuần học hoặc điểm chấm thi đua tự học hiện chưa có dữ liệu ghi nhận. Khi có điểm tự học được cập nhật theo tuần, hệ thống sẽ tự động tổng hợp bảng thống kê và xếp hạng tại đây.
          </p>
        </div>
      ) : (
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
              {activeTab === 'year'
                ? '(Điểm trung bình Cả năm được tính từ Điểm trung bình Học kì I và Học kì II)'
                : `(Tính điểm các tuần thực tế có số liệu: Tuần ${activeWeeks[0]} đến Tuần ${activeWeeks[activeWeeks.length - 1]} • Tổng cộng ${activeWeeks.length} tuần thi đua)`}
            </p>
          </div>

          {/* Official Report Table */}
          <div className="w-full overflow-x-auto my-2">
            <table className="w-full border-collapse border border-slate-700 text-center text-[9.5px] xl:text-[10px] leading-tight">
              {activeTab === 'year' ? (
                <thead>
                  <tr className="font-bold bg-slate-100 text-slate-900 text-[10px] xl:text-[10.5px]">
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
                    <th
                      rowSpan={2}
                      className="border border-slate-700 p-1 uppercase w-20 sm:w-24 font-black text-[#00529C]"
                    >
                      TRUNG BÌNH
                    </th>
                    <th rowSpan={2} className="border border-slate-700 p-1 uppercase w-14 sm:w-16 font-black">
                      HẠNG
                    </th>
                  </tr>
                  <tr className="font-bold bg-slate-100 text-slate-800 text-[9.5px] xl:text-[10px]">
                    <th className="border border-slate-700 p-1 font-bold">Học kì I</th>
                    <th className="border border-slate-700 p-1 font-bold">Học kì II</th>
                  </tr>
                </thead>
              ) : (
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
              )}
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
                    {activeTab === 'year' ? (
                      <>
                        <td className="border border-slate-700 p-0.5 xl:p-1 font-mono text-[9.5px] xl:text-[10px]">
                          {item.hk1Avg > 0 ? item.hk1Avg.toFixed(2) : '-'}
                        </td>
                        <td className="border border-slate-700 p-0.5 xl:p-1 font-mono text-[9.5px] xl:text-[10px]">
                          {item.hk2Avg > 0 ? item.hk2Avg.toFixed(2) : '-'}
                        </td>
                      </>
                    ) : (
                      activeWeeks.map((wNum) => {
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
                      })
                    )}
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
                  {activeTab === 'year' ? (
                    <>
                      <td className="border border-slate-700 p-0.5 xl:p-1 font-black text-amber-950">
                        {topClassHK1K10}
                      </td>
                      <td className="border border-slate-700 p-0.5 xl:p-1 font-black text-amber-950">
                        {topClassHK2K10}
                      </td>
                      <td colSpan={2} className="border border-slate-700 p-0.5 xl:p-1 font-black text-center bg-amber-200/80 text-amber-950">
                        {topClassK10} (Nhất K10)
                      </td>
                    </>
                  ) : (
                    <>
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
                    </>
                  )}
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
                    {activeTab === 'year' ? (
                      <>
                        <td className="border border-slate-700 p-0.5 xl:p-1 font-mono text-[9.5px] xl:text-[10px]">
                          {item.hk1Avg > 0 ? item.hk1Avg.toFixed(2) : '-'}
                        </td>
                        <td className="border border-slate-700 p-0.5 xl:p-1 font-mono text-[9.5px] xl:text-[10px]">
                          {item.hk2Avg > 0 ? item.hk2Avg.toFixed(2) : '-'}
                        </td>
                      </>
                    ) : (
                      activeWeeks.map((wNum) => {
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
                      })
                    )}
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
                  {activeTab === 'year' ? (
                    <>
                      <td className="border border-slate-700 p-0.5 xl:p-1 font-black text-indigo-950">
                        {topClassHK1K11}
                      </td>
                      <td className="border border-slate-700 p-0.5 xl:p-1 font-black text-indigo-950">
                        {topClassHK2K11}
                      </td>
                      <td colSpan={2} className="border border-slate-700 p-0.5 xl:p-1 font-black text-center bg-indigo-200/80 text-indigo-950">
                        {topClassK11} (Nhất K11)
                      </td>
                    </>
                  ) : (
                    <>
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
                    </>
                  )}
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
                    {activeTab === 'year' ? (
                      <>
                        <td className="border border-slate-700 p-0.5 xl:p-1 font-mono text-[9.5px] xl:text-[10px]">
                          {item.hk1Avg > 0 ? item.hk1Avg.toFixed(2) : '-'}
                        </td>
                        <td className="border border-slate-700 p-0.5 xl:p-1 font-mono text-[9.5px] xl:text-[10px]">
                          {item.hk2Avg > 0 ? item.hk2Avg.toFixed(2) : '-'}
                        </td>
                      </>
                    ) : (
                      activeWeeks.map((wNum) => {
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
                      })
                    )}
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
                  {activeTab === 'year' ? (
                    <>
                      <td className="border border-slate-700 p-0.5 xl:p-1 font-black text-purple-950">
                        {topClassHK1K12}
                      </td>
                      <td className="border border-slate-700 p-0.5 xl:p-1 font-black text-purple-950">
                        {topClassHK2K12}
                      </td>
                      <td colSpan={2} className="border border-slate-700 p-0.5 xl:p-1 font-black text-center bg-purple-200/80 text-purple-950">
                        {topClassK12} (Nhất K12)
                      </td>
                    </>
                  ) : (
                    <>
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
                    </>
                  )}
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

            {/* Signatures (Căn giữa tất cả các nội dung theo chuẩn hành chính) */}
            <div className="flex flex-col items-center justify-center text-center space-y-0.5 pr-2">
              <div className="italic text-slate-600 text-[10.5px]">
                Tân An, {formatStatsDate(periodEndDate)}
              </div>
              <div className="font-black text-slate-900 uppercase text-[11px]">
                TUQ. BAN QUẢN LÝ TỰ HỌC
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

        {/* BỔ SUNG CÁC HỘP BÊN DƯỚI BẢNG THỐNG KÊ (Đồng bộ hoàn toàn với Quản lý tự học) */}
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

          {/* HỘP 2: TỔNG HỢP SỐ LẦN NHẬN CỜ TRONG HỌC KỲ */}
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
        </div>
        </div>
      )}
    </div>
  );
};

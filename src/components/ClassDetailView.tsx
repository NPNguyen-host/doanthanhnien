import React, { useState, useMemo, useEffect } from 'react';
import {
  Award,
  Flag,
  User,
  Users,
  TrendingUp,
  AlertTriangle,
  CheckCircle,
  CheckCircle2,
  AlertCircle,
  Search,
  Filter,
  X,
  ChevronDown,
  ChevronRight,
  RotateCcw,
  BookOpen,
  Sparkles,
  Layers,
  ArrowUpDown,
  FileText,
  Eye,
  Loader2,
  Download,
  Check,
  ShieldAlert,
  Clock,
  Calendar,
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { ClassItem, InfractionRecord, WeekInfo, ClassWeeklySummary, InfractionCategory } from '../types';
import { apiSuggestMeasuresStream, StudentAttentionProfile } from '../services/api';
import { downloadPedagogicalAdviceWord } from '../utils/exportAdviceWord';

interface ClassDetailViewProps {
  classes: ClassItem[];
  selectedClassId: string; // 'ALL' or specific class ID e.g. '10A1'
  onSelectClassId: (id: string) => void;
  selectedWeek: number;
  onSelectWeek?: (week: number) => void;
  weeks: WeekInfo[];
  allSummariesPerWeek: Record<number, ClassWeeklySummary[]>;
  infractions: InfractionRecord[];
  categories?: InfractionCategory[];
}

export const ClassDetailView: React.FC<ClassDetailViewProps> = ({
  classes,
  selectedClassId,
  onSelectClassId,
  selectedWeek,
  onSelectWeek,
  weeks,
  allSummariesPerWeek,
  infractions,
  categories = []
}) => {
  // Local Filter States - start empty / unselected
  const [selectedGrade, setSelectedGrade] = useState<string>(''); // '', 'ALL', '10', '11', '12'
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>(''); // '', 'ALL', 'HAS_INFRACTIONS', 'ZERO_INFRACTIONS', or category.id / category.code
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<'rank' | 'name' | 'score' | 'infractions'>('rank');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  // Attention Box States (Học sinh cần chú ý)
  const [attentionGroupFilter, setAttentionGroupFilter] = useState<'ALL' | 'ABSENT' | 'DISCIPLINE'>('ALL');
  const [selectedStudentHistory, setSelectedStudentHistory] = useState<string | null>(null);

  // AI Modal States (Đề xuất biện pháp sư phạm cho GVCN)
  const [aiModalOpen, setAiModalOpen] = useState<boolean>(false);
  const [aiProfile, setAiProfile] = useState<StudentAttentionProfile | null>(null);
  const [aiAdvice, setAiAdvice] = useState<string>('');
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [wordExporting, setWordExporting] = useState<boolean>(false);
  const [wordExportedSuccess, setWordExportedSuccess] = useState<boolean>(false);

  // Reset student history filter when class selection changes
  useEffect(() => {
    setSelectedStudentHistory(null);
    setAttentionGroupFilter('ALL');
  }, [selectedClassId]);

  // Currently selected class object (undefined if 'ALL')
  const currentClass = useMemo(() => {
    if (selectedClassId === 'ALL' || selectedClassId === '') return null;
    return classes.find((c) => c.id === selectedClassId) || null;
  }, [classes, selectedClassId]);

  // Natural sorted classes (10A1 -> 10A7, 11A1 -> 11A8, 12A1 -> 12A8)
  const sortedClasses = useMemo(() => {
    return [...classes].sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
    );
  }, [classes]);

  // Current Week Info
  const currentWeekInfo = useMemo(() => {
    return weeks.find((w) => w.weekNumber === selectedWeek) || weeks[0];
  }, [weeks, selectedWeek]);

  // Helper to format date as dd/MM/yyyy
  const formatDateDMY = (dateStr?: string): string => {
    if (!dateStr) return '-';
    const clean = dateStr.split('T')[0];
    const parts = clean.split('-');
    if (parts.length === 3) {
      const [y, m, d] = parts;
      return `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`;
    }
    return dateStr;
  };

  // Summaries for selected week
  const currentWeekSummaries = useMemo(() => {
    return allSummariesPerWeek[selectedWeek] || [];
  }, [allSummariesPerWeek, selectedWeek]);

  // Current Class Summary (if specific class selected)
  const currentSummary = useMemo(() => {
    if (!currentClass) return null;
    return currentWeekSummaries.find((s) => s.classId === currentClass.id);
  }, [currentWeekSummaries, currentClass]);

  // Extract unique infraction categories used in infractions list or passed categories
  const availableCategories = useMemo(() => {
    if (categories && categories.length > 0) return categories;
    const catMap = new Map<string, { id: string; code: string; name: string }>();
    infractions.forEach((inf) => {
      if (!catMap.has(inf.categoryId)) {
        catMap.set(inf.categoryId, {
          id: inf.categoryId,
          code: (inf as any).categoryCode || inf.categoryId,
          name: inf.categoryName
        });
      }
    });
    return Array.from(catMap.values());
  }, [categories, infractions]);

  // Check if any filter is active (specific tag filter)
  const hasActiveFilters = useMemo(() => {
    return (
      (selectedClassId !== '' && selectedClassId !== 'ALL') ||
      (selectedGrade !== '' && selectedGrade !== 'ALL') ||
      (selectedCategoryFilter !== '' && selectedCategoryFilter !== 'ALL') ||
      searchQuery.trim() !== ''
    );
  }, [selectedClassId, selectedGrade, selectedCategoryFilter, searchQuery]);

  // Check if user has made any selection at all (including 'ALL' or specific)
  const isAnyFilterSelected = useMemo(() => {
    return (
      selectedClassId !== '' ||
      selectedGrade !== '' ||
      selectedCategoryFilter !== '' ||
      searchQuery.trim() !== ''
    );
  }, [selectedClassId, selectedGrade, selectedCategoryFilter, searchQuery]);

  // Reset all filters
  const handleResetFilters = () => {
    onSelectClassId('');
    setSelectedGrade('');
    setSelectedCategoryFilter('');
    setSearchQuery('');
    setSelectedStudentHistory(null);
    setAttentionGroupFilter('ALL');
  };

  // Filtered Summaries for "All Classes" View
  const filteredSummaries = useMemo(() => {
    return currentWeekSummaries.filter((sum) => {
      // 1. Filter by Grade
      if (selectedGrade !== '' && selectedGrade !== 'ALL' && sum.grade !== Number(selectedGrade)) {
        return false;
      }

      // 2. Filter by Category / Infraction Status
      if (selectedCategoryFilter === 'HAS_INFRACTIONS') {
        if (sum.totalInfractionCount === 0) return false;
      } else if (selectedCategoryFilter === 'ZERO_INFRACTIONS') {
        if (sum.totalInfractionCount > 0) return false;
      } else if (selectedCategoryFilter !== '' && selectedCategoryFilter !== 'ALL') {
        // Specific category filter
        const hasSpecificInfraction = infractions.some(
          (inf) =>
            inf.classId === sum.classId &&
            (inf.categoryId === selectedCategoryFilter || (inf as any).categoryCode === selectedCategoryFilter)
        );
        if (!hasSpecificInfraction) return false;
      }

      // 3. Search Query Filter
      if (searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase().trim();
        const classNameMatch = sum.className.toLowerCase().includes(q);
        const classObj = classes.find((c) => c.id === sum.classId);
        const teacherMatch = classObj?.homeroomTeacher?.toLowerCase().includes(q);
        const infractionMatch = infractions.some(
          (inf) =>
            inf.classId === sum.classId &&
            (inf.categoryName.toLowerCase().includes(q) ||
              (inf.studentName && inf.studentName.toLowerCase().includes(q)) ||
              (inf.note && inf.note.toLowerCase().includes(q)))
        );
        if (!classNameMatch && !teacherMatch && !infractionMatch) return false;
      }

      return true;
    }).sort((a, b) => {
      let multiplier = sortOrder === 'asc' ? 1 : -1;
      if (sortBy === 'rank') return (a.rank - b.rank) * multiplier;
      if (sortBy === 'score') return (b.avgScore - a.avgScore) * multiplier;
      if (sortBy === 'infractions') return (b.totalInfractionCount - a.totalInfractionCount) * multiplier;
      if (sortBy === 'name') return a.className.localeCompare(b.className) * multiplier;
      return 0;
    });
  }, [currentWeekSummaries, selectedGrade, selectedCategoryFilter, searchQuery, classes, infractions, sortBy, sortOrder]);

  // Filtered Infractions List (for single class or all classes across all weeks)
  const filteredInfractions = useMemo(() => {
    return infractions.filter((inf) => {
      // 1. Class filter
      if (selectedClassId !== 'ALL' && selectedClassId !== '' && inf.classId !== selectedClassId) return false;

      // 1b. Specific student history filter (from Attention Box)
      if (selectedStudentHistory) {
        if (inf.studentName !== selectedStudentHistory) return false;
      }

      // 2. Grade filter
      if (selectedGrade !== '' && selectedGrade !== 'ALL') {
        const classObj = classes.find((c) => c.id === inf.classId);
        if (classObj && classObj.grade !== Number(selectedGrade)) return false;
      }

      // 3. Category filter
      if (selectedCategoryFilter === 'HAS_INFRACTIONS') {
        // Keeps all infractions
      } else if (selectedCategoryFilter === 'ZERO_INFRACTIONS') {
        return false;
      } else if (selectedCategoryFilter !== '' && selectedCategoryFilter !== 'ALL') {
        if (inf.categoryId !== selectedCategoryFilter && (inf as any).categoryCode !== selectedCategoryFilter) {
          return false;
        }
      }

      // 4. Search Query
      if (searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase().trim();
        const matchClass = inf.classId.toLowerCase().includes(q);
        const matchCat = inf.categoryName.toLowerCase().includes(q);
        const matchStudent = inf.studentName ? inf.studentName.toLowerCase().includes(q) : false;
        const matchNote = inf.note ? inf.note.toLowerCase().includes(q) : false;
        const matchWeek = `tuần ${inf.week}`.includes(q) || `t${inf.week}`.includes(q);
        if (!matchClass && !matchCat && !matchStudent && !matchNote && !matchWeek) return false;
      }

      return true;
    });
  }, [infractions, selectedClassId, selectedStudentHistory, selectedGrade, selectedCategoryFilter, searchQuery, classes]);

  // Trend Data for single class chart
  const trendData = useMemo(() => {
    if (!currentClass) return [];
    const sortedWeeks = [...weeks].sort((a, b) => a.weekNumber - b.weekNumber);
    return sortedWeeks.map((w) => {
      const summaries = allSummariesPerWeek[w.weekNumber] || [];
      const classSum = summaries.find((s) => s.classId === currentClass.id);
      return {
        weekLabel: `Tuần ${w.weekNumber}`,
        score: classSum ? classSum.avgScore : 20,
        rank: classSum ? classSum.rank : 1,
        dutyScore: classSum ? classSum.dutyScore : 20,
        sdbScore: classSum ? classSum.sdbScore : 20
      };
    });
  }, [currentClass, weeks, allSummariesPerWeek]);

  // Cumulative Semester Range ("Cả học kỳ" - xét lũy kế cả kỳ)
  const semesterInfo = useMemo(() => {
    if (selectedWeek > 18) {
      return {
        term: 2,
        name: 'Học kỳ II',
        minWeek: 19,
        maxWeek: 35,
        label: 'Học kỳ II (Tuần 19 - 35)',
      };
    }
    return {
      term: 1,
      name: 'Học kỳ I',
      minWeek: 1,
      maxWeek: 18,
      label: 'Học kỳ I (Tuần 1 - 18)',
    };
  }, [selectedWeek]);

  // HỌC SINH CẦN CHÚ Ý (Lũy kế cả học kỳ cho Chi đoàn đang chọn)
  const attentionStudents = useMemo(() => {
    if (!currentClass) return [];

    // Filter infractions for this class across the whole semester
    const classSemInfractions = infractions.filter((inf) => {
      if (inf.classId !== currentClass.id) return false;
      if (inf.week < semesterInfo.minWeek || inf.week > semesterInfo.maxWeek) return false;
      if (inf.isCollective) return false;
      const sName = (inf.studentName || '').trim();
      if (!sName || sName === 'Tập thể Chi đoàn' || sName.toLowerCase().includes('tập thể')) return false;
      return true;
    });

    // Group infractions by student
    const studentMap = new Map<
      string,
      {
        studentName: string;
        absentCP: number;
        absentKP: number;
        totalAbsent: number;
        disciplineCount: number;
        disciplinePenalty: number;
        totalPenalty: number;
        categoryCounts: Record<string, number>;
        weeksSet: Set<number>;
      }
    >();

    for (const inf of classSemInfractions) {
      const sName = inf.studentName.trim();
      let entry = studentMap.get(sName);
      if (!entry) {
        entry = {
          studentName: sName,
          absentCP: 0,
          absentKP: 0,
          totalAbsent: 0,
          disciplineCount: 0,
          disciplinePenalty: 0,
          totalPenalty: 0,
          categoryCounts: {},
          weeksSet: new Set<number>(),
        };
        studentMap.set(sName, entry);
      }

      const catName = inf.categoryName || '';
      const catNameLower = catName.toLowerCase();
      const catId = inf.categoryId || '';
      const qty = inf.quantity || 1;
      const penalty = inf.totalPenalty || 0;

      // Check if absent
      const isCP =
        catId === 'CAT_19' ||
        catId === 'VANG_CP' ||
        catNameLower.includes('vắng cp') ||
        catNameLower.includes('có phép') ||
        catNameLower.includes('vắng có phép');

      const isKP =
        catId === 'CAT_20' ||
        catId === 'VANG_KP' ||
        catNameLower.includes('vắng kp') ||
        catNameLower.includes('không phép') ||
        catNameLower.includes('vắng không phép');

      const isGeneralAbsent = catNameLower.includes('vắng');

      if (isCP) {
        entry.absentCP += qty;
        entry.totalAbsent += qty;
      } else if (isKP) {
        entry.absentKP += qty;
        entry.totalAbsent += qty;
      } else if (isGeneralAbsent) {
        if (inf.note && inf.note.toLowerCase().includes('không phép')) {
          entry.absentKP += qty;
        } else {
          entry.absentCP += qty;
        }
        entry.totalAbsent += qty;
      } else {
        entry.disciplineCount += qty;
        entry.disciplinePenalty += penalty;
      }

      entry.totalPenalty += penalty;
      entry.categoryCounts[catName] = (entry.categoryCounts[catName] || 0) + qty;
      entry.weeksSet.add(inf.week);
    }

    // Filter students matching criteria
    const result: Array<{
      studentName: string;
      absentCP: number;
      absentKP: number;
      totalAbsent: number;
      isHighAlert: boolean;
      isFrequentAbsent: boolean;
      isFrequentViolator: boolean;
      disciplineCount: number;
      disciplinePenalty: number;
      totalPenalty: number;
      frequentIssuesSummary: string;
      weeks: number[];
      topIssues: Array<{ name: string; count: number }>;
    }> = [];

    studentMap.forEach((entry) => {
      // 1. Thường xuyên vắng: Chỉ hiện cảnh báo khi tổng lượt vắng từ 45 lượt trở lên (không cảnh báo cao khi vắng KP < 45 lượt)
      const isFrequentAbsent = entry.totalAbsent >= 45;
      const isHighAlert = entry.totalAbsent >= 45;

      // 2. Thường xuyên vi phạm:
      // Thống kê các lỗi nề nếp cùng tổng điểm trừ. Cảnh báo khi tổng điểm trừ là 5 điểm (hoặc từ 5 điểm trở lên)
      const isFrequentViolator = entry.disciplinePenalty >= 5 || entry.totalPenalty >= 5;

      if (isFrequentAbsent || isFrequentViolator) {
        const sortedCats = Object.entries(entry.categoryCounts)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([name, count]) => ({ name, count }));

        const sortedWeeks = Array.from(entry.weeksSet).sort((a, b) => a - b);
        const issuesText = sortedCats.map((c) => `${c.name} (${c.count})`).join(', ');
        const weeksText = sortedWeeks.length > 0 ? ` - Tuần: ${sortedWeeks.join(', ')}` : '';
        const frequentIssuesSummary = `${issuesText}${weeksText}`;

        result.push({
          studentName: entry.studentName,
          absentCP: entry.absentCP,
          absentKP: entry.absentKP,
          totalAbsent: entry.totalAbsent,
          isHighAlert,
          isFrequentAbsent,
          isFrequentViolator,
          disciplineCount: entry.disciplineCount,
          disciplinePenalty: Number(entry.disciplinePenalty.toFixed(2)),
          totalPenalty: Number(entry.totalPenalty.toFixed(2)),
          frequentIssuesSummary,
          weeks: sortedWeeks,
          topIssues: sortedCats,
        });
      }
    });

    // Sort order: Cảnh báo cao lên trước -> tổng điểm trừ cao nhất -> tổng lượt vắng cao nhất
    return result.sort((a, b) => {
      if (a.isHighAlert && !b.isHighAlert) return -1;
      if (!a.isHighAlert && b.isHighAlert) return 1;
      if (b.totalPenalty !== a.totalPenalty) return b.totalPenalty - a.totalPenalty;
      return b.totalAbsent - a.totalAbsent;
    });
  }, [currentClass, semesterInfo, infractions]);

  // Filtered by sub-group inside the box
  const filteredAttentionStudents = useMemo(() => {
    if (attentionGroupFilter === 'ABSENT') {
      return attentionStudents.filter((s) => s.isFrequentAbsent);
    }
    if (attentionGroupFilter === 'DISCIPLINE') {
      return attentionStudents.filter((s) => s.isFrequentViolator);
    }
    return attentionStudents;
  }, [attentionStudents, attentionGroupFilter]);

  // Count per group
  const countAll = attentionStudents.length;
  const countAbsent = attentionStudents.filter((s) => s.isFrequentAbsent).length;
  const countViolator = attentionStudents.filter((s) => s.isFrequentViolator).length;

  // Interaction: Xem lịch sử vi phạm học sinh
  const handleViewStudentHistory = (studentName: string) => {
    setSelectedStudentHistory(studentName);
    setTimeout(() => {
      const el = document.getElementById('infraction-log-table');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 80);
  };

  // Interaction: Mở AI Đề xuất biện pháp sư phạm (Streaming tốc độ cao)
  const handleOpenAiAdvice = async (student: (typeof attentionStudents)[0]) => {
    if (!currentClass) return;

    const now = new Date();
    const day = String(now.getDate()).padStart(2, '0');
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const year = String(now.getFullYear());
    const consultationDate = `${day}/${month}/${year}`;
    const consultationDateText = `Tân An, ngày ${day} tháng ${month} năm ${year}`;

    const profile: StudentAttentionProfile = {
      studentName: student.studentName,
      className: currentClass.name,
      grade: currentClass.grade,
      homeroomTeacher: currentClass.homeroomTeacher,
      absentCP: student.absentCP,
      absentKP: student.absentKP,
      totalAbsent: student.totalAbsent,
      isHighAlertAbsent: student.isHighAlert,
      disciplinePenalty: student.disciplinePenalty,
      totalPenalty: student.totalPenalty,
      weeks: student.weeks,
      frequentIssuesSummary: student.frequentIssuesSummary,
      consultationDate,
      consultationDateText,
    };

    setAiProfile(profile);
    setAiModalOpen(true);
    setAiLoading(true);
    setAiError(null);
    setAiAdvice('');
    setWordExportedSuccess(false);

    try {
      const res = await apiSuggestMeasuresStream(profile, (partialText) => {
        setAiAdvice(partialText);
      });
      if (res && res.advice) {
        setAiAdvice(res.advice);
      } else {
        throw new Error('Không nhận được nội dung phản hồi từ máy chủ');
      }
    } catch (err: any) {
      setAiError(err.message || 'Lỗi kết nối với AI');
    } finally {
      setAiLoading(false);
    }
  };

  const handleDownloadWord = async () => {
    if (!aiAdvice || !aiProfile || wordExporting) return;
    setWordExporting(true);
    try {
      await downloadPedagogicalAdviceWord(aiProfile, aiAdvice);
      setWordExportedSuccess(true);
      setTimeout(() => setWordExportedSuccess(false), 2500);
    } catch (err) {
      console.error('Export Word error:', err);
    } finally {
      setWordExporting(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Search & Multi-Filter Control Box */}
      <div className="bg-white p-5 md:p-6 rounded-3xl shadow-xs border border-blue-100 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2 text-[#00529C]">
            <Search className="w-5 h-5 text-[#00529C]" />
            <h2 className="text-base font-extrabold text-slate-900 uppercase tracking-tight">
              XEM CHI TIẾT & LỌC NỀ NẾP CHI ĐOÀN
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {hasActiveFilters && (
              <button
                onClick={handleResetFilters}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 border border-slate-200"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                <span>Đặt lại bộ lọc</span>
              </button>
            )}
            <span className="text-xs px-2.5 py-1 rounded-lg bg-blue-50 text-[#00529C] font-mono font-bold border border-blue-200">
              Tuần {selectedWeek}
            </span>
          </div>
        </div>

        {/* Filter Controls Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* 1. Chọn Chi Đoàn (Dropdown Sổ Xuống) */}
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-[#00529C]" />
              <span>1. Chi Đoàn</span>
            </label>
            <div className="relative">
              <select
                value={selectedClassId}
                onChange={(e) => onSelectClassId(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C] transition-all cursor-pointer appearance-none pr-8"
              >
                <option value="">-- Chọn Chi đoàn --</option>
                <option value="ALL">Tất cả Chi đoàn ({classes.length} Lớp)</option>
                <optgroup label="Khối 10">
                  {sortedClasses
                    .filter((c) => c.grade === 10)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        Lớp {c.name} ({c.group})
                      </option>
                    ))}
                </optgroup>
                <optgroup label="Khối 11">
                  {sortedClasses
                    .filter((c) => c.grade === 11)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        Lớp {c.name} ({c.group})
                      </option>
                    ))}
                </optgroup>
                <optgroup label="Khối 12">
                  {sortedClasses
                    .filter((c) => c.grade === 12)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        Lớp {c.name} ({c.group})
                      </option>
                    ))}
                </optgroup>
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
            </div>
          </div>

          {/* 2. Lọc theo Vi Phạm (Dropdown) */}
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
              <span>2. Lọc Vi Phạm</span>
            </label>
            <div className="relative">
              <select
                value={selectedCategoryFilter}
                onChange={(e) => setSelectedCategoryFilter(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C] transition-all cursor-pointer appearance-none pr-8 truncate"
              >
                <option value="">-- Chọn nội dung vi phạm --</option>
                <option value="ALL">Tất cả nội dung vi phạm</option>
                <option value="HAS_INFRACTIONS">Chỉ lớp / lượt CÓ VI PHẠM</option>
                <option value="ZERO_INFRACTIONS">Chỉ lớp ĐẠT 20.000 (Không vi phạm)</option>
                {availableCategories.length > 0 && (
                  <optgroup label="Theo Loại Vi Phạm Cụ Thể">
                    {availableCategories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        [{cat.code}] {cat.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
            </div>
          </div>

          {/* 3. Lọc theo Khối Lớp */}
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1">
              <Layers className="w-3.5 h-3.5 text-[#00529C]" />
              <span>3. Khối Lớp</span>
            </label>
            <div className="relative">
              <select
                value={selectedGrade}
                onChange={(e) => setSelectedGrade(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C] transition-all cursor-pointer appearance-none pr-8"
              >
                <option value="">-- Chọn Khối lớp --</option>
                <option value="ALL">Tất cả các khối</option>
                <option value="10">Khối 10</option>
                <option value="11">Khối 11</option>
                <option value="12">Khối 12</option>
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
            </div>
          </div>

          {/* 4. Tìm Kiếm Từ Khóa */}
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1">
              <Search className="w-3.5 h-3.5 text-slate-500" />
              <span>4. Từ Khóa Tìm Kiếm</span>
            </label>
            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tên học sinh, lỗi, tuần, GVCN..."
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-8 py-2 text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C] transition-all"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Active Filter Tags Bar */}
        {hasActiveFilters && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
            <span className="text-slate-500 font-medium text-[11px]">Đang xem:</span>

            {selectedClassId !== '' && selectedClassId !== 'ALL' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-50 text-[#00529C] border border-blue-200 rounded-lg font-bold">
                Chi đoàn: {selectedClassId}
                <X
                  className="w-3 h-3 cursor-pointer hover:text-red-600"
                  onClick={() => onSelectClassId('')}
                />
              </span>
            )}

            {selectedCategoryFilter !== '' && selectedCategoryFilter !== 'ALL' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-50 text-amber-900 border border-amber-200 rounded-lg font-bold">
                Vi phạm: {
                  selectedCategoryFilter === 'HAS_INFRACTIONS'
                    ? 'Có vi phạm'
                    : selectedCategoryFilter === 'ZERO_INFRACTIONS'
                    ? 'Đạt 20.000 điểm'
                    : availableCategories.find((c) => c.id === selectedCategoryFilter || c.code === selectedCategoryFilter)?.name || selectedCategoryFilter
                }
                <X
                  className="w-3 h-3 cursor-pointer hover:text-red-600"
                  onClick={() => setSelectedCategoryFilter('')}
                />
              </span>
            )}

            {selectedGrade !== '' && selectedGrade !== 'ALL' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 text-slate-800 border border-slate-200 rounded-lg font-bold">
                Khối {selectedGrade}
                <X
                  className="w-3 h-3 cursor-pointer hover:text-red-600"
                  onClick={() => setSelectedGrade('')}
                />
              </span>
            )}

            {searchQuery && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 text-emerald-900 border border-emerald-200 rounded-lg font-bold">
                Từ khóa: "{searchQuery}"
                <X
                  className="w-3 h-3 cursor-pointer hover:text-red-600"
                  onClick={() => setSearchQuery('')}
                />
              </span>
            )}
          </div>
        )}
      </div>

      {/* EMPTY STATE: NO FILTER SELECTED YET */}
      {!isAnyFilterSelected && (
        <div className="bg-white rounded-3xl p-10 text-center border border-dashed border-slate-200 shadow-xs space-y-3 max-w-xl mx-auto my-4">
          <div className="w-14 h-14 bg-blue-50 text-[#00529C] rounded-2xl flex items-center justify-center mx-auto">
            <Search className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-800">Chưa chọn nội dung tra cứu</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
              Vui lòng chọn <strong>Chi đoàn</strong>, <strong>Khối lớp</strong>, <strong>Nội dung vi phạm</strong> hoặc nhập <strong>Từ khóa tìm kiếm</strong> ở thanh lọc phía trên để hiển thị dữ liệu thi đua.
            </p>
          </div>
        </div>
      )}

      {/* VIEW MODE 1: SINGLE CLASS SELECTED */}
      {isAnyFilterSelected && selectedClassId !== 'ALL' && selectedClassId !== '' && currentClass && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Class Profile Card & Selected Week Stats */}
          <div className="space-y-6">
            {/* Class Profile Header Card */}
            <div className="bg-gradient-to-r from-[#00386E] via-[#00529C] to-[#0066CC] text-white p-6 rounded-3xl shadow-sm border border-blue-900 relative overflow-hidden">
              <div className="flex items-start justify-between">
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/15 text-amber-200 border border-white/20 mb-2">
                    {currentClass.group} • Khối {currentClass.grade}
                  </span>
                  <h2 className="text-2xl md:text-3xl font-extrabold text-white tracking-tight flex items-center gap-2">
                    <span>CHI ĐOÀN {currentClass.name}</span>
                  </h2>
                </div>
                {currentSummary?.hasFlag && (
                  <div className="bg-red-600 text-amber-300 p-2.5 rounded-2xl shadow-xs flex items-center gap-1.5 font-extrabold text-xs border border-amber-300">
                    <Flag className="w-5 h-5 text-amber-300 fill-amber-300" />
                    <span>CỜ THI ĐUA</span>
                  </div>
                )}
              </div>

              <div className="mt-6 pt-4 border-t border-blue-400/30 space-y-2.5 text-xs text-blue-100">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-blue-200">
                    <User className="w-3.5 h-3.5 text-amber-300" /> GVCN:
                  </span>
                  <strong className="text-white font-bold">{currentClass.homeroomTeacher || 'Chưa cập nhật'}</strong>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-blue-200">
                    <Users className="w-3.5 h-3.5 text-emerald-300" /> Sĩ số:
                  </span>
                  <strong className="text-white font-bold">{currentClass.studentCount || 42} Học sinh</strong>
                </div>
              </div>
            </div>

            {/* Current Week Stats */}
            {currentSummary && (
              <div className="bg-white p-6 rounded-3xl shadow-xs border border-blue-100 space-y-4">
                <h3 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3 flex items-center justify-between">
                  <span>KẾT QUẢ TUẦN {selectedWeek}</span>
                  <span className="text-xs text-[#00529C] font-extrabold font-mono">
                    Hạng {currentSummary.rank} / 12 ({currentSummary.group})
                  </span>
                </h3>

                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200">
                    <div className="text-[11px] text-slate-500">Điểm SĐB</div>
                    <div className="text-lg font-bold font-mono text-slate-900 mt-0.5">
                      {currentSummary.sdbScore.toFixed(3)}
                    </div>
                  </div>

                  <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200">
                    <div className="text-[11px] text-slate-500">Điểm sổ trực</div>
                    <div className="text-lg font-bold font-mono text-slate-900 mt-0.5">
                      {currentSummary.dutyScore.toFixed(3)}
                    </div>
                  </div>
                </div>

                <div className="bg-blue-50/80 p-4 rounded-2xl border border-blue-200 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-[#00529C]">Điểm trung bình tuần</div>
                    <div className="text-2xl font-black font-mono text-blue-950 mt-0.5">
                      {currentSummary.avgScore.toFixed(3)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-slate-500">Tổng lượt vi phạm</div>
                    <div className="text-sm font-bold text-slate-800 mt-0.5 font-mono">
                      {currentSummary.totalInfractionCount} lượt
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Box: HỌC SINH CẦN QUAN TÂM */}
            <div
              className={`p-6 rounded-3xl space-y-4 transition-all ${
                countAll > 0
                  ? 'bg-gradient-to-br from-amber-100/95 via-orange-50 to-rose-50/90 border-2 border-amber-400 shadow-md'
                  : 'bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/70 border-2 border-emerald-300/80 shadow-xs'
              }`}
            >
              {/* Box Header */}
              <div
                className={`pb-3 flex items-center justify-between gap-2 border-b ${
                  countAll > 0 ? 'border-amber-300/70' : 'border-emerald-200/80'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className={`p-2 rounded-xl shadow-xs ${
                      countAll > 0
                        ? 'bg-gradient-to-br from-amber-500 to-orange-600 text-white'
                        : 'bg-emerald-100 border border-emerald-300 text-emerald-700'
                    }`}
                  >
                    <ShieldAlert className="w-4 h-4" />
                  </div>
                  <h3
                    className={`text-sm font-black uppercase tracking-tight ${
                      countAll > 0 ? 'text-amber-950' : 'text-slate-900'
                    }`}
                  >
                    HỌC SINH CẦN QUAN TÂM
                  </h3>
                </div>

                {countAll > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-red-600 text-white shadow-2xs shrink-0">
                    {countAll} HS cảnh báo
                  </span>
                )}
              </div>

              {/* Sub-Group Filter Tabs */}
              <div
                className={`flex items-center gap-1.5 p-1 rounded-2xl border ${
                  countAll > 0
                    ? 'bg-amber-200/60 border-amber-300/70'
                    : 'bg-slate-100 border-slate-200/60'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setAttentionGroupFilter('ALL')}
                  className={`flex-1 py-1.5 px-2 rounded-xl text-[11px] font-bold transition-all cursor-pointer text-center ${
                    attentionGroupFilter === 'ALL'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : countAll > 0
                      ? 'text-amber-950/75 hover:text-amber-950'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Tất cả ({countAll})
                </button>
                <button
                  type="button"
                  onClick={() => setAttentionGroupFilter('ABSENT')}
                  className={`flex-1 py-1.5 px-2 rounded-xl text-[11px] font-bold transition-all cursor-pointer text-center ${
                    attentionGroupFilter === 'ABSENT'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : countAll > 0
                      ? 'text-amber-950/75 hover:text-amber-950'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Vắng ({countAbsent})
                </button>
                <button
                  type="button"
                  onClick={() => setAttentionGroupFilter('DISCIPLINE')}
                  className={`flex-1 py-1.5 px-2 rounded-xl text-[11px] font-bold transition-all cursor-pointer text-center ${
                    attentionGroupFilter === 'DISCIPLINE'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : countAll > 0
                      ? 'text-amber-950/75 hover:text-amber-950'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Vi phạm ({countViolator})
                </button>
              </div>

              {/* Students List or Empty State */}
              {filteredAttentionStudents.length === 0 ? (
                countAll === 0 ? (
                  <div className="p-5 bg-white/90 border border-emerald-200 rounded-2xl text-center space-y-2 shadow-2xs">
                    <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                    <p className="font-extrabold text-emerald-950 text-xs leading-relaxed">
                      Chi đoàn nề nếp tốt! Chưa có học sinh cần quan tâm.
                    </p>
                  </div>
                ) : (
                  <div className="py-6 text-center text-amber-900/70 text-xs font-semibold bg-white/70 rounded-2xl border border-amber-200/70">
                    Không có học sinh nào thuộc nhóm bộ lọc này.
                  </div>
                )
              ) : (
                <div className="space-y-3 max-h-[480px] overflow-y-auto pr-1">
                  {filteredAttentionStudents.map((st) => {
                    const isSelected = selectedStudentHistory === st.studentName;
                    return (
                      <div
                        key={st.studentName}
                        className={`p-3.5 rounded-2xl border transition-all space-y-2.5 ${
                          isSelected
                            ? 'bg-amber-50 border-red-400 ring-2 ring-red-400/30 shadow-sm'
                            : 'bg-white/95 hover:bg-white border-amber-200/90 shadow-2xs'
                        }`}
                      >
                        {/* Student Name & Warning Badges */}
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => handleViewStudentHistory(st.studentName)}
                            className="text-left font-black text-slate-900 text-xs hover:text-[#00529C] hover:underline cursor-pointer flex items-center gap-1.5"
                            title="Nhấn để xem toàn bộ lịch sử vi phạm của học sinh này ở bảng bên phải"
                          >
                            <User className="w-3.5 h-3.5 text-[#00529C] shrink-0" />
                            <span>{st.studentName}</span>
                          </button>

                          <div className="flex flex-wrap items-center gap-1 justify-end">
                            {st.isHighAlert && (
                              <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-red-600 text-white shadow-2xs flex items-center gap-0.5 animate-pulse">
                                <ShieldAlert className="w-2.5 h-2.5" />
                                <span>Cảnh báo cao (Vắng {st.totalAbsent} lượt)</span>
                              </span>
                            )}
                            {st.isFrequentViolator && (
                              <span className="px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-rose-100 text-rose-900 border border-rose-300">
                                Trừ {st.disciplinePenalty >= 5 ? `-${st.disciplinePenalty}đ` : `-${st.totalPenalty}đ`}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Breakdown Stats */}
                        <div className="grid grid-cols-2 gap-2 text-[11px] bg-white p-2 rounded-xl border border-slate-200/80">
                          <div>
                            <span className="text-slate-500 font-medium">Chuyên cần:</span>
                            <div className="font-bold text-slate-800 mt-0.5">
                              {st.absentCP} CP •{' '}
                              <span className={st.absentKP > 0 ? 'text-red-600 font-black' : 'text-slate-700'}>
                                {st.absentKP} KP
                              </span>
                            </div>
                          </div>

                          <div>
                            <span className="text-slate-500 font-medium">Tổng điểm trừ:</span>
                            <div className="font-extrabold font-mono text-red-600 mt-0.5">
                              -{st.totalPenalty} điểm
                            </div>
                          </div>
                        </div>

                        {/* Frequent Issues Summary */}
                        <div className="text-[11px] text-slate-700 bg-amber-500/5 p-2 rounded-xl border border-amber-500/15 space-y-0.5">
                          <div className="font-bold text-slate-800 flex items-center gap-1 text-[10px] text-amber-800 uppercase">
                            <Clock className="w-3 h-3 text-amber-600" />
                            <span>Tóm tắt vi phạm:</span>
                          </div>
                          <div className="text-slate-900 font-medium leading-relaxed">
                            {st.frequentIssuesSummary || 'Chưa ghi nhận chi tiết'}
                          </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="flex items-center gap-1.5 pt-1 border-t border-slate-200/60">
                          <button
                            type="button"
                            onClick={() => handleViewStudentHistory(st.studentName)}
                            className="flex-1 py-1.5 px-2 bg-white hover:bg-blue-50 text-[#00529C] border border-blue-200 rounded-xl text-[10px] font-bold transition-all flex items-center justify-center gap-1 cursor-pointer active:scale-95"
                            title="Lọc bảng chi tiết bên phải theo học sinh này"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Xem lịch sử</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenAiAdvice(st)}
                            className="flex-1 py-1.5 px-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black rounded-xl text-[10px] transition-all flex items-center justify-center gap-1 cursor-pointer active:scale-95 shadow-2xs"
                            title="AI gợi ý biện pháp sư phạm dành cho GVCN"
                          >
                            <Sparkles className="w-3 h-3 text-slate-950 fill-slate-950" />
                            <span>AI Đề xuất</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Chart & Filtered Infractions List */}
          <div className="lg:col-span-2 space-y-6">
            {/* Performance Trend Chart */}
            <div className="bg-white p-6 rounded-3xl shadow-xs border border-blue-100">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-[#00529C]" />
                    <span>THEO DÕI ĐIỂM SỐ QUA CÁC TUẦN</span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    Biểu đồ theo dõi sự thay đổi điểm thi đua của Chi đoàn {currentClass.name}
                  </p>
                </div>
              </div>

              <div className="h-56 w-full pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendData} margin={{ top: 10, right: 20, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="weekLabel" stroke="#64748b" fontSize={11} />
                    <YAxis domain={[19, 20]} stroke="#64748b" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#003E78',
                        borderRadius: '12px',
                        border: 'none',
                        color: '#fff',
                        fontSize: '12px'
                      }}
                      formatter={(value: any) => [Number(value).toFixed(3), 'Điểm Trung Bình']}
                    />
                    <Line
                      type="monotone"
                      dataKey="score"
                      stroke="#00529C"
                      strokeWidth={3}
                      dot={{ r: 5, fill: '#00529C', strokeWidth: 2, stroke: '#ffffff' }}
                      activeDot={{ r: 7 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Infraction Log for Selected Class */}
            <div id="infraction-log-table" className="bg-white rounded-3xl shadow-xs border border-blue-100 overflow-hidden scroll-mt-6">
              {selectedStudentHistory && (
                <div className="bg-gradient-to-r from-amber-50 via-amber-100/60 to-orange-50 px-6 py-3.5 border-b border-amber-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5 text-amber-950">
                    <span className="p-1.5 bg-amber-500 text-white rounded-xl shadow-2xs">
                      <User className="w-4 h-4" />
                    </span>
                    <div>
                      <span className="text-slate-600 font-medium">Lọc lịch sử vi phạm học sinh: </span>
                      <strong className="text-slate-950 text-sm font-extrabold">{selectedStudentHistory}</strong>
                      <span className="text-slate-500 ml-2">({filteredInfractions.length} lần vi phạm ghi nhận)</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedStudentHistory(null)}
                    className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 rounded-xl border border-slate-300 font-bold flex items-center gap-1.5 cursor-pointer transition-all active:scale-95 shadow-2xs"
                  >
                    <X className="w-3.5 h-3.5 text-slate-500" />
                    <span>Xem toàn bộ Chi đoàn</span>
                  </button>
                </div>
              )}

              <div className="px-6 py-4 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-slate-900 text-sm font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>
                    CHI TIẾT VI PHẠM {selectedStudentHistory ? `CỦA ${selectedStudentHistory.toUpperCase()}` : ''} ({filteredInfractions.length} ghi nhận)
                  </span>
                </h3>
              </div>

              {filteredInfractions.length === 0 ? (
                <div className="p-8 text-center text-slate-500 space-y-2">
                  <CheckCircle className="w-10 h-10 text-emerald-600 mx-auto opacity-80" />
                  <p className="font-bold text-slate-800 text-sm">
                    {hasActiveFilters
                      ? 'Không tìm thấy vi phạm nào khớp với bộ lọc đã chọn.'
                      : 'Xuất sắc! Không có vi phạm nào ghi nhận.'}
                  </p>
                  <p className="text-xs text-slate-400">
                    Chi đoàn {currentClass.name} đạt 20 điểm sổ trực.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                        <th className="py-3 px-4 text-center w-32">NGÀY GHI NHẬN</th>
                        <th className="py-3 px-4">HỌ & TÊN HS VI PHẠM</th>
                        <th className="py-3 px-4">NỘI DUNG VI PHẠM</th>
                        <th className="py-3 px-4 text-center w-28">ĐIỂM TRỪ</th>
                        <th className="py-3 px-4 text-center">GHI CHÚ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                      {filteredInfractions.map((inf) => (
                        <tr key={inf.id} className="hover:bg-blue-50/40">
                          <td className="py-3 px-4 text-center text-slate-500 font-mono">{formatDateDMY(inf.date)}</td>
                          <td className="py-3 px-4">
                            {inf.isCollective ? (
                              <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-bold text-[10px]">
                                Tập thể Chi đoàn
                              </span>
                            ) : (
                              <span className="font-semibold text-slate-800">{inf.studentName || '-'}</span>
                            )}
                          </td>
                          <td className="py-3 px-4 font-bold text-slate-900">{inf.categoryName}</td>
                          <td className="py-3 px-4 text-center font-mono font-bold text-red-600">
                            {Math.round(inf.totalPenalty) > 0 ? `-${Math.round(inf.totalPenalty)}` : '0'}
                          </td>
                          <td className="py-3 px-4 text-center text-slate-500 italic">{inf.note || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* VIEW MODE 2: ALL CLASSES OR MULTI-CLASS FILTER */}
      {isAnyFilterSelected && (!currentClass || selectedClassId === '' || selectedClassId === 'ALL') && (
        <div className="space-y-6">
          {/* Summary KPI Cards Bar */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-2xl border border-blue-100 shadow-xs">
              <div className="text-xs text-slate-500 font-medium">Chi đoàn hiển thị</div>
              <div className="text-2xl font-bold font-mono text-[#00529C] mt-1">
                {filteredSummaries.length} / {currentWeekSummaries.length}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Khối {selectedGrade === 'ALL' ? '10, 11, 12' : selectedGrade}</div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-blue-100 shadow-xs">
              <div className="text-xs text-slate-500 font-medium">Cờ luân lưu tuần {selectedWeek}</div>
              <div className="text-2xl font-bold font-mono text-amber-600 mt-1">
                {currentWeekSummaries.filter((s) => s.hasFlag).length} Lớp
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Nhóm I & Nhóm II</div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-blue-100 shadow-xs">
              <div className="text-xs text-slate-500 font-medium">Chi đoàn đạt 20 điểm</div>
              <div className="text-2xl font-bold font-mono text-emerald-600 mt-1">
                {currentWeekSummaries.filter((s) => s.dutyScore === 20).length} Lớp
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Không vi phạm sổ trực</div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-blue-100 shadow-xs">
              <div className="text-xs text-slate-500 font-medium">Lượt vi phạm trong kết quả</div>
              <div className="text-2xl font-bold font-mono text-red-600 mt-1">
                {filteredInfractions.length} lượt
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Theo bộ lọc hiện tại</div>
            </div>
          </div>

          {/* All Classes Overview Table */}
          <div className="bg-white rounded-3xl shadow-xs border border-blue-100 overflow-hidden">
            <div className="p-5 bg-slate-50/80 border-b border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Award className="w-5 h-5 text-[#00529C]" />
                  <span>BẢNG XẾP HẠNG TẤT CẢ CHI ĐOÀN (TUẦN {selectedWeek})</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Nhấp vào tên Chi đoàn hoặc nút "Xem chi tiết" để xem toàn bộ lịch sử điểm và chi tiết lỗi vi phạm.
                </p>
              </div>

              {/* Table Sorting Bar */}
              <div className="flex items-center gap-2 bg-white p-1 rounded-xl border border-slate-200 text-xs">
                <span className="text-slate-400 font-bold px-2">Sắp xếp:</span>
                <button
                  onClick={() => {
                    if (sortBy === 'rank') setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
                    else { setSortBy('rank'); setSortOrder('asc'); }
                  }}
                  className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                    sortBy === 'rank' ? 'bg-[#00529C] text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Thứ hạng
                </button>
                <button
                  onClick={() => {
                    if (sortBy === 'score') setSortOrder(sortOrder === 'desc' ? 'asc' : 'desc');
                    else { setSortBy('score'); setSortOrder('desc'); }
                  }}
                  className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                    sortBy === 'score' ? 'bg-[#00529C] text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Điểm TB
                </button>
                <button
                  onClick={() => {
                    if (sortBy === 'infractions') setSortOrder(sortOrder === 'desc' ? 'asc' : 'desc');
                    else { setSortBy('infractions'); setSortOrder('desc'); }
                  }}
                  className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                    sortBy === 'infractions' ? 'bg-[#00529C] text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Số lượt vi phạm
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                    <th className="py-3.5 px-4 text-center w-16">HẠNG</th>
                    <th className="py-3.5 px-4 text-center">CHI ĐOÀN</th>
                    <th className="py-3.5 px-4 text-center">KHỐI & NHÓM</th>
                    <th className="py-3.5 px-4 text-center">ĐIỂM SĐB</th>
                    <th className="py-3.5 px-4 text-center">ĐIỂM SỔ TRỰC</th>
                    <th className="py-3.5 px-4 text-center">ĐIỂM TB</th>
                    <th className="py-3.5 px-4 text-center">VẮNG (P/K)</th>
                    <th className="py-3.5 px-4 text-center">GHI CHÚ</th>
                    <th className="py-3.5 px-4 text-center w-28">THAO TÁC</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {filteredSummaries.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-500">
                        Không tìm thấy Chi đoàn nào phù hợp với bộ lọc hiện tại.
                      </td>
                    </tr>
                  ) : (
                    filteredSummaries.map((sum) => {
                      return (
                        <tr key={sum.classId} className="hover:bg-blue-50/50 transition-colors">
                          <td className="py-3 px-4 text-center font-mono font-bold text-slate-700">
                            {sum.rank < 10 ? `0${sum.rank}` : sum.rank}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <button
                              onClick={() => onSelectClassId(sum.classId)}
                              className="font-extrabold font-mono text-[#00529C] hover:underline cursor-pointer text-sm"
                            >
                              {sum.className}
                            </button>
                          </td>
                          <td className="py-3 px-4 text-center text-slate-600">
                            Khối {sum.grade} • <span className="font-semibold text-slate-800">{sum.group}</span>
                          </td>
                          <td className="py-3 px-4 text-center font-mono text-slate-700">
                            {sum.sdbScore.toFixed(3)}
                          </td>
                          <td className="py-3 px-4 text-center font-mono text-slate-700">
                            {sum.dutyScore.toFixed(3)}
                          </td>
                          <td className="py-3 px-4 text-center font-mono font-extrabold text-[#00529C] text-sm">
                            {sum.avgScore.toFixed(3)}
                          </td>
                          <td className="py-3 px-4 text-center font-mono">
                            {sum.absentPCount + sum.absentKCount > 0 ? (
                              <span className="text-red-600 font-bold text-xs">
                                {sum.absentPCount}P / {sum.absentKCount}K
                              </span>
                            ) : (
                              <span className="text-emerald-700 font-semibold text-xs">
                                0
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center">
                            {sum.hasFlag ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-600 text-amber-300 font-extrabold text-[10px] border border-amber-300">
                                <Flag className="w-3 h-3 fill-amber-300" />
                                <span>Cờ {sum.awardCode}</span>
                              </span>
                            ) : (
                              <span className="text-slate-400 text-[11px]">-</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <button
                              onClick={() => onSelectClassId(sum.classId)}
                              className="px-3 py-1 bg-blue-50 hover:bg-[#00529C] text-[#00529C] hover:text-white rounded-lg text-xs font-bold transition-all cursor-pointer border border-blue-200"
                            >
                              Chi tiết
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Combined Detailed Infractions List across School for Selected Filters */}
          <div className="bg-white rounded-3xl shadow-xs border border-blue-100 overflow-hidden">
            <div className="p-5 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <FileText className="w-5 h-5 text-amber-600" />
                  <span>
                    SỔ VI PHẠM TỔNG HỢP TOÀN TRƯỜNG ({filteredInfractions.length} ghi nhận)
                  </span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Danh sách chi tiết từng lượt vi phạm từ hệ thống Sổ trực thi đua.
                </p>
              </div>
            </div>

            {filteredInfractions.length === 0 ? (
              <div className="p-8 text-center text-slate-500 space-y-2">
                <CheckCircle className="w-10 h-10 text-emerald-600 mx-auto opacity-80" />
                <p className="font-bold text-slate-800 text-sm">
                  Không ghi nhận vi phạm nào khớp với các tiêu chí tìm kiếm/lọc hiện tại.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                      <th className="py-3.5 px-4 text-center w-28">CHI ĐOÀN</th>
                      <th className="py-3.5 px-4 text-center w-32">NGÀY GHI NHẬN</th>
                      <th className="py-3.5 px-4">HỌ & TÊN HS VI PHẠM</th>
                      <th className="py-3.5 px-4">NỘI DUNG LỖI VI PHẠM</th>
                      <th className="py-3.5 px-4 text-center w-28">ĐIỂM TRỪ</th>
                      <th className="py-3.5 px-4 text-center">GHI CHÚ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                    {filteredInfractions.map((inf) => (
                      <tr key={inf.id} className="hover:bg-blue-50/40">
                        <td className="py-3 px-4 text-center">
                          <button
                            onClick={() => onSelectClassId(inf.classId)}
                            className="font-bold font-mono text-[#00529C] hover:underline cursor-pointer"
                          >
                            {inf.classId}
                          </button>
                        </td>
                        <td className="py-3 px-4 text-center text-slate-500 font-mono">{formatDateDMY(inf.date)}</td>
                        <td className="py-3 px-4">
                          {inf.isCollective ? (
                            <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-bold text-[10px]">
                              Tập thể Chi đoàn
                            </span>
                          ) : (
                            <span className="font-semibold text-slate-800">{inf.studentName || '-'}</span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-900">{inf.categoryName}</td>
                        <td className="py-3 px-4 text-center font-mono font-bold text-red-600">
                          {Math.round(inf.totalPenalty) > 0 ? `-${Math.round(inf.totalPenalty)}` : '0'}
                        </td>
                        <td className="py-3 px-4 text-center text-slate-500 italic">{inf.note || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* AI Pedagogical Measures Modal */}
      {aiModalOpen && aiProfile && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200"
          onClick={() => {
            if (!aiLoading) setAiModalOpen(false);
          }}
        >
          <div
            className="bg-white w-full max-w-3xl rounded-3xl shadow-2xl border border-blue-100 my-auto relative animate-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-6 py-4 bg-gradient-to-r from-[#00386E] via-[#00529C] to-[#0066CC] text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-white/15 rounded-xl border border-white/20">
                  <Sparkles className="w-5 h-5 text-amber-300 fill-amber-300" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold uppercase tracking-tight flex items-center gap-2">
                    <span>AI ĐỀ XUẤT BIỆN PHÁP SƯ PHẠM CHO GVCN</span>
                  </h3>
                  <p className="text-xs text-blue-100 mt-0.5">
                    Học sinh: <strong className="text-amber-300 font-bold">{aiProfile.studentName}</strong> • Chi đoàn:{' '}
                    <strong className="text-white font-bold">{aiProfile.className}</strong> (GVCN:{' '}
                    {aiProfile.homeroomTeacher || 'Chưa cập nhật'})
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setAiModalOpen(false)}
                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Profile Highlight Card */}
            <div className="p-5 bg-slate-50 border-b border-slate-200 shrink-0">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-2xs">
                  <span className="text-slate-500 font-medium">Vắng có phép (CP)</span>
                  <div className="text-base font-extrabold text-slate-800 mt-0.5">{aiProfile.absentCP} buổi</div>
                </div>
                <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-2xs">
                  <span className="text-slate-500 font-medium">Vắng không phép (KP)</span>
                  <div className={`text-base font-extrabold mt-0.5 ${aiProfile.absentKP > 0 ? 'text-red-600' : 'text-slate-800'}`}>
                    {aiProfile.absentKP} buổi
                  </div>
                </div>
                <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-2xs">
                  <span className="text-slate-500 font-medium">Tổng điểm trừ lũy kế</span>
                  <div className="text-base font-extrabold text-red-600 font-mono mt-0.5">-{aiProfile.totalPenalty}đ</div>
                </div>
                <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-2xs">
                  <span className="text-slate-500 font-medium">Tuần vi phạm</span>
                  <div className="text-xs font-bold text-slate-800 mt-1 truncate">
                    {aiProfile.weeks.length > 0 ? `Tuần ${aiProfile.weeks.join(', ')}` : 'Chưa có'}
                  </div>
                </div>
              </div>
            </div>

            {/* Advice Content Body */}
            <div className="p-6 flex-1 overflow-y-auto space-y-4">
              {aiLoading && !aiAdvice ? (
                <div className="py-12 text-center space-y-4">
                  <Loader2 className="w-10 h-10 animate-spin text-[#00529C] mx-auto" />
                  <div className="space-y-1">
                    <p className="font-extrabold text-slate-800 text-sm">
                      Gemini AI đang phân tích dữ liệu thi đua & soạn thảo đề xuất sư phạm...
                    </p>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      Đề xuất được xây dựng dựa trên nguyên lý Kỷ luật tích cực theo Thông tư số 15/2026/TT-BGDĐT do Bộ GD&ĐT ban hành ngày 24/03/2026.
                    </p>
                  </div>
                </div>
              ) : aiError ? (
                <div className="p-6 bg-red-50 border border-red-200 rounded-2xl text-center space-y-3">
                  <AlertCircle className="w-8 h-8 text-red-600 mx-auto" />
                  <p className="text-xs font-bold text-red-800">{aiError}</p>
                  <button
                    type="button"
                    onClick={() => {
                      const st = attentionStudents.find((s) => s.studentName === aiProfile.studentName);
                      if (st) handleOpenAiAdvice(st);
                    }}
                    className="px-4 py-2 bg-red-600 text-white rounded-xl text-xs font-bold hover:bg-red-700 cursor-pointer"
                  >
                    Thử lại
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="text-xs text-slate-800 leading-relaxed space-y-3 bg-slate-50/70 p-5 rounded-2xl border border-slate-200 whitespace-pre-line font-sans">
                    <ReactMarkdown>{aiAdvice}</ReactMarkdown>
                  </div>
                  {aiLoading && (
                    <div className="flex items-center gap-2 text-xs text-[#00529C] font-semibold px-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Đang hoàn thiện nội dung đề xuất...</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 bg-slate-100 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <span className="text-[11px] text-slate-500 font-medium">
                Áp dụng chuẩn Kỷ luật tích cực theo Thông tư số 15/2026/TT-BGDĐT ngày 24/03/2026 của Bộ GD&ĐT.
              </span>

              <div className="flex items-center gap-2">
                {aiAdvice && !aiLoading && (
                  <button
                    type="button"
                    onClick={handleDownloadWord}
                    disabled={wordExporting}
                    className="px-3.5 py-2 bg-white hover:bg-blue-50 text-[#00529C] border border-blue-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 shadow-2xs disabled:opacity-60"
                  >
                    {wordExporting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-[#00529C]" />
                        <span>Đang tạo file Word...</span>
                      </>
                    ) : wordExportedSuccess ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-600" />
                        <span className="text-emerald-700">Đã tải file Word!</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-4 h-4 text-[#00529C]" />
                        <span>Tải về file word</span>
                      </>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setAiModalOpen(false)}
                  className="px-4 py-2 bg-[#00529C] hover:bg-[#003E78] text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs active:scale-95"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

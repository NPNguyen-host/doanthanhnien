import React, { useState, useMemo } from 'react';
import {
  Award,
  Flag,
  User,
  Users,
  TrendingUp,
  AlertTriangle,
  CheckCircle,
  Search,
  Filter,
  X,
  ChevronDown,
  RotateCcw,
  BookOpen,
  Sparkles,
  Layers,
  ArrowUpDown,
  FileText
} from 'lucide-react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { ClassItem, InfractionRecord, WeekInfo, ClassWeeklySummary, InfractionCategory } from '../types';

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
  }, [infractions, selectedClassId, selectedGrade, selectedCategoryFilter, searchQuery, classes]);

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
            <div className="bg-white rounded-3xl shadow-xs border border-blue-100 overflow-hidden">
              <div className="px-6 py-4 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-slate-900 text-sm font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>
                    CHI TIẾT VI PHẠM ({filteredInfractions.length} ghi nhận)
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
    </div>
  );
};

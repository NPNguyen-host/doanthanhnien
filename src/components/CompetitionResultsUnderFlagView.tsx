import React, { useMemo, useState, useRef } from 'react';
import {
  Layers,
  Flag,
  Eye,
  Download,
  AlertCircle,
  FileSpreadsheet,
  Loader2,
  Lock,
  CheckCircle2,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import html2pdf from 'html2pdf.js';
import {
  ClassWeeklySummary,
  WeekInfo,
  UserSession,
  ClassItem,
  SchoolInfo,
  isWeekFlagLocked,
} from '../types';

interface CompetitionResultsUnderFlagViewProps {
  weekInfo?: WeekInfo;
  summaries: ClassWeeklySummary[];
  classes?: ClassItem[];
  schoolInfo?: SchoolInfo;
  user?: UserSession | null;
  onSelectClass: (classId: string) => void;
}

export const CompetitionResultsUnderFlagView: React.FC<CompetitionResultsUnderFlagViewProps> = ({
  weekInfo,
  summaries = [],
  schoolInfo,
  user,
  onSelectClass,
}) => {
  const [isExportingPDF, setIsExportingPDF] = useState<boolean>(false);
  const printAreaRef = useRef<HTMLDivElement>(null);

  // Process data sorted by score
  const sortedSummaries = useMemo(() => {
    return [...summaries].sort((a, b) => b.avgScore - a.avgScore);
  }, [summaries]);

  // Lead classes per Competition Group (Nhóm I, Nhóm II)
  const weeklyTopGroup1 = useMemo(() => {
    const g1 = summaries.filter((s) => s.group?.trim() === 'Nhóm I').sort((a, b) => b.avgScore - a.avgScore);
    if (g1.length === 0) return { className: '10A1', score: 20, hasFlag: true };
    const top = g1[0];
    return {
      className: top.className,
      score: top.avgScore,
      hasFlag: top.hasFlag ?? true,
    };
  }, [summaries]);

  const weeklyTopGroup2 = useMemo(() => {
    const g2 = summaries.filter((s) => s.group?.trim() === 'Nhóm II').sort((a, b) => b.avgScore - a.avgScore);
    if (g2.length === 0) return { className: '11A7', score: 20, hasFlag: true };
    const top = g2[0];
    return {
      className: top.className,
      score: top.avgScore,
      hasFlag: top.hasFlag ?? true,
    };
  }, [summaries]);

  // Group by Competition Groups (Nhóm I, Nhóm II...)
  const groupsData = useMemo(() => {
    const groupsMap = new Map<string, typeof sortedSummaries>();

    sortedSummaries.forEach((item) => {
      const gName = item.group?.trim() || 'Nhóm I';
      if (!groupsMap.has(gName)) {
        groupsMap.set(gName, []);
      }
      groupsMap.get(gName)!.push(item);
    });

    const standardOrder = ['Nhóm I', 'Nhóm II', 'Nhóm III', 'Nhóm IV'];
    const sortedKeys = Array.from(groupsMap.keys()).sort((a, b) => {
      const idxA = standardOrder.indexOf(a);
      const idxB = standardOrder.indexOf(b);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.localeCompare(b);
    });

    return sortedKeys.map((key) => {
      const items = groupsMap.get(key)!;
      items.sort((a, b) => b.avgScore - a.avgScore);
      return {
        groupName: key,
        items,
      };
    });
  }, [sortedSummaries]);

  // Export Excel
  const handleExportExcel = () => {
    const data = sortedSummaries.map((s, idx) => ({
      'Hạng': idx + 1,
      'Nhóm thi đua': s.group,
      'Lớp / Chi đoàn': s.className,
      'Khối': s.grade,
      'Điểm SĐB': s.sdbScore.toFixed(2),
      'Điểm Trực tuần': s.dutyScore.toFixed(2),
      'Điểm Trung Bình': s.avgScore.toFixed(2),
      'Cờ luân lưu': s.hasFlag ? 'Nhận Cờ' : '',
      'Vắng (P/K)': `${s.absentPCount}P / ${s.absentKCount}K`,
      'Tình trạng vi phạm': s.infractionSummaryText,
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `Ket_Qua_Thi_Dua_Tuan_${weekInfo?.weekNumber || 1}`);
    XLSX.writeFile(wb, `Ket_Qua_Thi_Dua_Duoi_Co_Tuan_${weekInfo?.weekNumber || 1}.xlsx`);
  };

  // Helper to sanitize unsupported CSS for html2canvas
  const sanitizeCssForHtml2Canvas = (cssText: string): string => {
    let result = cssText;

    const oklchToRgb = (p1: string): string => {
      try {
        const normalized = p1.replace(/\//g, ' ').trim();
        const parts = normalized.split(/\s+/);
        if (parts.length < 3) return 'rgb(0,0,0)';

        let l = parts[0] === 'none' ? 0 : parseFloat(parts[0]);
        if (parts[0].endsWith('%')) l /= 100;
        let c = parts[1] === 'none' ? 0 : parseFloat(parts[1]);
        if (parts[1].endsWith('%')) c = (parseFloat(parts[1]) / 100) * 0.4;
        let h = parts[2] === 'none' ? 0 : parseFloat(parts[2]);
        if (parts[2].endsWith('deg')) h = parseFloat(parts[2]);
        if (parts[2].endsWith('rad')) h = (parseFloat(parts[2]) * 180) / Math.PI;
        if (parts[2].endsWith('grad')) h = (parseFloat(parts[2]) * 360) / 400;
        if (parts[2].endsWith('turn')) h = parseFloat(parts[2]) * 360;

        let a = 1;
        if (parts.length >= 4 && parts[3] !== 'none') {
          a = parseFloat(parts[3]);
          if (parts[3].endsWith('%')) a /= 100;
        }

        const hRad = (h * Math.PI) / 180;
        const aLab = c * Math.cos(hRad);
        const bLab = c * Math.sin(hRad);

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

  // PDF Export for A4 Landscape
  const handleExportPDF = async () => {
    const element = printAreaRef.current;
    if (!element) return;
    setIsExportingPDF(true);

    try {
      const filename = `Bang_Ket_Qua_Thi_Dua_Duoi_Co_Tuan_${weekInfo?.weekNumber || 1}_THPT_Nguyen_Quang_Dieu.pdf`;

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
            const clonedTarget = clonedDoc.getElementById('printable-under-flag-result');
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
    } catch (err) {
      console.error('Lỗi xuất PDF:', err);
    } finally {
      setIsExportingPDF(false);
    }
  };

  const isFlagLocked = isWeekFlagLocked(weekInfo);

  // Phân quyền xem kết quả thi đua dưới cờ:
  // 1. Khi tuần đã khóa điểm: Khách và tất cả mọi người đều xem được.
  // 2. Khi tuần chưa khóa: Chỉ Admin hoặc tài khoản có quyền admin mới xem được để đối chiếu và kiểm tra.
  const canViewFlagResults = useMemo(() => {
    if (isFlagLocked) return true;
    if (!user) return false;
    if (user.role === 'admin' || user.permissions?.includes('admin')) return true;
    return false;
  }, [isFlagLocked, user]);

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Main Table Area (Printable / Exportable) matching Image 2 */}
      <div
        ref={printAreaRef}
        id="printable-under-flag-result"
        className="bg-white rounded-3xl p-3 sm:p-7 shadow-xs border border-slate-200/90 space-y-5"
      >
        {/* Printable Header matching Image 2 */}
        <div className="border-b border-slate-200 pb-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <div className="text-xs font-black tracking-wider text-[#00529C] uppercase">
              {schoolInfo?.unitName || 'TRƯỜNG THPT NGUYỄN QUANG DIÊU'}
            </div>
            <div className="flex items-center gap-2 flex-wrap mt-0.5">
              <h2 className="text-lg sm:text-xl font-black text-slate-900 uppercase tracking-tight">
                BẢNG KẾT QUẢ THI ĐUA DƯỚI CỜ - TUẦN {weekInfo?.weekNumber || 1}
              </h2>
              {isFlagLocked ? (
                <span className="text-[11px] font-bold bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Đã khóa điểm</span>
                </span>
              ) : canViewFlagResults ? (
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
              {weekInfo?.startDate && weekInfo?.endDate && (
                <span> | Thời gian: {weekInfo.startDate} - {weekInfo.endDate}</span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={!canViewFlagResults}
              className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-xs font-bold shadow-2xs flex items-center gap-1.5 cursor-pointer transition-all active:scale-95"
              title={!canViewFlagResults ? 'Cần khóa điểm trước khi xuất file' : !isFlagLocked ? 'Xuất file Excel kết quả thi đua dưới cờ (Xem trước)' : 'Xuất file Excel kết quả thi đua dưới cờ'}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Xuất Excel</span>
            </button>
            <button
              type="button"
              onClick={handleExportPDF}
              disabled={!canViewFlagResults || isExportingPDF}
              className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-xs font-bold shadow-2xs flex items-center gap-1.5 cursor-pointer transition-all active:scale-95"
              title={!canViewFlagResults ? 'Cần khóa điểm trước khi xuất file' : !isFlagLocked ? 'Tải file PDF kết quả thi đua dưới cờ (Xem trước)' : 'Tải về file PDF chuẩn A4 giấy ngang'}
            >
              {isExportingPDF ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
              ) : (
                <Download className="w-3.5 h-3.5 text-white" />
              )}
              <span>Tải về PDF</span>
            </button>
          </div>
        </div>

        {!canViewFlagResults ? (
          <div className="py-12 sm:py-16 text-center space-y-4">
            <div className="w-16 h-16 rounded-3xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto shadow-xs">
              <Lock className="w-8 h-8" />
            </div>
            <div className="max-w-md mx-auto space-y-2">
              <h3 className="text-lg font-black text-slate-900 uppercase">
                Kết quả thi đua dưới cờ chưa được công bố
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Điểm thi đua dưới cờ của <strong>Tuần {weekInfo?.weekNumber || 1}</strong> hiện đang trong quá trình ghi nhận/kiểm tra và chưa được khóa trong <strong>Quản trị tuần học</strong>.
              </p>
              <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-4 text-xs text-amber-900 text-left space-y-1.5 mt-3">
                <div className="font-bold flex items-center gap-1.5 text-amber-800">
                  <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
                  <span>Quy định công bố dữ liệu:</span>
                </div>
                <ul className="list-disc pl-5 space-y-1 text-amber-800/90 font-medium">
                  <li>Bảng điểm thi đua, xếp hạng chi đoàn và cờ luân lưu tuần chỉ được hiển thị chính thức sau khi Quản trị viên thực hiện khóa điểm thi đua dưới cờ.</li>
                  <li>Quản trị viên có thể đăng nhập để xem trước kết quả nội bộ và thực hiện khóa điểm trong <strong>Quản trị tuần học</strong>.</li>
                </ul>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Internal preview banner when week is not locked yet */}
            {!isFlagLocked && (
              <div className="bg-amber-50 border border-amber-200 text-amber-950 p-3.5 sm:p-4 rounded-2xl flex items-start sm:items-center gap-3 shadow-2xs mb-1">
                <div className="w-8 h-8 rounded-xl bg-amber-200 text-amber-900 flex items-center justify-center font-bold text-xs shrink-0 mt-0.5 sm:mt-0">
                  <Eye className="w-4 h-4" />
                </div>
                <div className="text-xs">
                  <div className="font-black text-amber-950 flex items-center gap-1.5">
                    <span>CHẾ ĐỘ XEM TRƯỚC NỘI BỘ (TUẦN {weekInfo?.weekNumber || 1} CHƯA KHÓA ĐIỂM DƯỚI CỜ)</span>
                  </div>
                  <p className="text-amber-800 font-medium mt-0.5 leading-relaxed">
                    Bảng kết quả thi đua dưới cờ đang được hiển thị ở chế độ xem trước nội bộ dành cho Ban Quản trị để theo dõi, đối chiếu số liệu. Kết quả sẽ được công bố công khai sau khi Quản trị viên thực hiện khóa điểm trong Quản trị tuần học.
                  </p>
                </div>
              </div>
            )}

            {/* 2 Lead Group Boxes matching Competition Groups */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div className="bg-gradient-to-br from-blue-50 to-blue-100/60 p-4 rounded-2xl border border-blue-200 flex items-center justify-between shadow-2xs">
            <div>
              <div className="text-[11px] font-black text-blue-700 uppercase tracking-wide">
                🏆 HẠNG NHẤT NHÓM I
              </div>
              <div className="text-xl font-black text-[#00529C] mt-1">
                {weeklyTopGroup1.className}
              </div>
              <div className="text-xs text-blue-800 font-semibold mt-0.5 flex items-center gap-1.5">
                <span>ĐTB: <strong>{weeklyTopGroup1.score.toFixed(2)}</strong> đ</span>
                {weeklyTopGroup1.hasFlag && (
                  <span
                    className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-rose-600 text-white shadow-2xs shrink-0"
                    title="Nhận cờ thi đua"
                  >
                    <Flag className="w-2.5 h-2.5 fill-white text-white" />
                  </span>
                )}
              </div>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-[#00529C] text-white flex items-center justify-center font-black text-base shadow-xs">
              I
            </div>
          </div>

          <div className="bg-gradient-to-br from-indigo-50 to-indigo-100/60 p-4 rounded-2xl border border-indigo-200 flex items-center justify-between shadow-2xs">
            <div>
              <div className="text-[11px] font-black text-indigo-700 uppercase tracking-wide">
                🏆 HẠNG NHẤT NHÓM II
              </div>
              <div className="text-xl font-black text-indigo-900 mt-1">
                {weeklyTopGroup2.className}
              </div>
              <div className="text-xs text-indigo-800 font-semibold mt-0.5 flex items-center gap-1.5">
                <span>ĐTB: <strong>{weeklyTopGroup2.score.toFixed(2)}</strong> đ</span>
                {weeklyTopGroup2.hasFlag && (
                  <span
                    className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-rose-600 text-white shadow-2xs shrink-0"
                    title="Nhận cờ thi đua"
                  >
                    <Flag className="w-2.5 h-2.5 fill-white text-white" />
                  </span>
                )}
              </div>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-indigo-600 text-white flex items-center justify-center font-black text-base shadow-xs">
              II
            </div>
          </div>
        </div>

        {/* Render Tables grouped by Competition Groups */}
        <div className="space-y-6">
          {groupsData.map((groupBlock) => (
            <div key={groupBlock.groupName} className="space-y-3">
              {/* Header: icon + Nhóm I (12 Chi đoàn) */}
              <div className="flex items-center gap-2 px-1">
                <Layers className="w-4 h-4 text-blue-600 shrink-0" />
                <h3 className="font-black text-sm sm:text-base text-slate-900 tracking-tight">
                  {groupBlock.groupName} ({groupBlock.items.length} Chi đoàn)
                </h3>
              </div>

              {/* Table Container with responsive layout */}
              <div className="overflow-x-auto rounded-2xl border border-slate-200/90 shadow-2xs bg-white">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#F0F5FA] text-slate-700 font-extrabold uppercase tracking-wider border-b border-slate-200/80 text-[10px] sm:text-[11px]">
                      <th className="py-2.5 sm:py-3 px-1 sm:px-4 text-center w-10 sm:w-16 whitespace-nowrap">HẠNG</th>
                      <th className="py-2.5 sm:py-3 px-1 sm:px-4 text-center whitespace-nowrap">CHI ĐOÀN</th>
                      <th className="hidden md:table-cell py-3 px-4 text-center w-24 whitespace-nowrap">ĐIỂM SĐB</th>
                      <th className="hidden md:table-cell py-3 px-4 text-center w-24 whitespace-nowrap">ĐIỂM TRỰC</th>
                      <th className="py-2.5 sm:py-3 px-1 sm:px-4 text-center w-16 sm:w-28 font-black text-[#00529C] whitespace-nowrap">ĐIỂM TB</th>
                      <th className="py-2.5 sm:py-3 px-1 sm:px-4 text-center w-20 sm:w-28 whitespace-nowrap">VẮNG (P/K)</th>
                      <th className="hidden md:table-cell py-3 px-5">LỖI VI PHẠM</th>
                      <th className="py-2.5 sm:py-3 px-1 sm:px-4 text-center w-12 sm:w-20 whitespace-nowrap">THAO TÁC</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                    {groupBlock.items.map((item, idx) => {
                      const rank = idx + 1;
                      const isRank1 = rank === 1;

                      return (
                        <tr
                          key={item.classId}
                          onClick={() => onSelectClass(item.classId)}
                          className={`hover:bg-blue-50/50 transition-colors cursor-pointer relative ${
                            isRank1
                              ? 'bg-[#FFFDF0] font-semibold'
                              : ''
                          }`}
                        >
                          {/* Red vertical border bar on rank 1 left side if matching screenshot */}
                          <td className="py-2.5 sm:py-3.5 px-1 sm:px-4 text-center font-bold font-mono text-slate-800 text-xs sm:text-sm relative">
                            {isRank1 && (
                              <span className="absolute left-0 top-0 bottom-0 w-1 bg-red-600 rounded-r" />
                            )}
                            {rank}
                          </td>

                          {/* Class Name + Flag icon - CENTERED */}
                          <td className="py-2.5 sm:py-3.5 px-1 sm:px-4 text-center">
                            <div className="flex items-center justify-center gap-1 sm:gap-1.5">
                              <span className="font-extrabold text-slate-950 text-xs sm:text-[13px] whitespace-nowrap">
                                {item.className}
                              </span>
                              {isRank1 && (
                                <span
                                  className="inline-flex items-center justify-center w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-red-600 text-white shadow-2xs shrink-0"
                                  title="Chi đoàn nhận cờ thi đua luân lưu"
                                >
                                  <Flag className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-amber-300 fill-amber-300" />
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Scores - CENTERED */}
                          <td className="hidden md:table-cell py-3.5 px-4 text-center font-mono font-medium text-slate-700">
                            {item.sdbScore.toFixed(2)}
                          </td>
                          <td className="hidden md:table-cell py-3.5 px-4 text-center font-mono font-medium text-slate-700">
                            {item.dutyScore.toFixed(2)}
                          </td>
                          <td className="py-2.5 sm:py-3.5 px-1 sm:px-4 text-center font-black font-mono text-xs sm:text-sm text-[#00529C] whitespace-nowrap">
                            {item.avgScore.toFixed(2)}
                          </td>

                          {/* Absent Count - RED & CENTERED */}
                          <td className="py-2.5 sm:py-3.5 px-1 sm:px-4 text-center font-mono font-bold text-red-600 text-xs sm:text-sm whitespace-nowrap">
                            {item.absentPCount}P / {item.absentKCount}K
                          </td>

                          {/* Infraction text */}
                          <td className="hidden md:table-cell py-3.5 px-5 text-slate-700 text-xs">
                            {item.infractionSummaryText || 'Không có vi phạm'}
                          </td>

                          {/* Detail eye button matching Image 2 */}
                          <td className="py-2.5 sm:py-3.5 px-1 sm:px-4 text-center">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectClass(item.classId);
                              }}
                              className="w-7 h-7 sm:w-8 sm:h-8 mx-auto rounded-full bg-blue-50/90 hover:bg-blue-100 border border-blue-200/80 text-[#00529C] transition-all inline-flex items-center justify-center cursor-pointer shadow-2xs hover:scale-105 active:scale-95"
                              title="Xem chi tiết chi đoàn"
                            >
                              <Eye className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#00529C]" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}

          {groupsData.length === 0 && (
            <div className="text-center py-12 bg-white rounded-2xl border border-dashed border-slate-200 text-slate-500">
              <AlertCircle className="w-8 h-8 mx-auto text-slate-400 mb-2" />
              <p className="font-semibold text-sm">Không tìm thấy chi đoàn nào phù hợp với bộ lọc</p>
            </div>
          )}
        </div>
        </>
      )}
    </div>
  </div>
  );
};

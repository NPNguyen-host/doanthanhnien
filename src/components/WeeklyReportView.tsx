import React, { useState, useMemo } from 'react';
import { Download, FileText, Loader2, Flag, CheckCircle2, Lock, AlertCircle, ShieldAlert, Eye } from 'lucide-react';
import html2pdf from 'html2pdf.js';
import { ClassItem, ClassWeeklySummary, WeekInfo, SchoolInfo, InfractionRecord, UserSession, isWeekFlagLocked } from '../types';
import { generateReportStats, normalizeClassGroup } from '../utils/calculation';

interface WeeklyReportViewProps {
  weekInfo?: WeekInfo;
  summaries: ClassWeeklySummary[];
  classes?: ClassItem[];
  schoolInfo?: SchoolInfo;
  infractions?: InfractionRecord[];
  user?: UserSession | null;
}

export const WeeklyReportView: React.FC<WeeklyReportViewProps> = ({ weekInfo, summaries, classes, schoolInfo, infractions, user }) => {
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
  const stats = generateReportStats(summaries);

  const group1Summaries = summaries.filter((s) => normalizeClassGroup(s.group) === 'Nhóm I');
  const group2Summaries = summaries.filter((s) => normalizeClassGroup(s.group) === 'Nhóm II');
  const group1Count = classes && classes.length > 0
    ? classes.filter((c) => normalizeClassGroup(c.group) === 'Nhóm I').length
    : group1Summaries.length;
  const group2Count = classes && classes.length > 0
    ? classes.filter((c) => normalizeClassGroup(c.group) === 'Nhóm II').length
    : group2Summaries.length;
  const totalClassesCount = classes && classes.length > 0 ? classes.length : summaries.length;

  // Sắp xếp lớp theo thứ tự tự nhiên (10A1, 10A2,... 11A1, 11A2,...) cho mục 2 Báo cáo trực tuần
  const section2Summaries = [...summaries].sort((a, b) => {
    return a.className.localeCompare(b.className, undefined, { numeric: true, sensitivity: 'base' });
  });

  // Hiển thị đầy đủ vi phạm bao gồm cả Vắng CP và Vắng KP (áp dụng cho mục 2 Báo cáo trực tuần)
  // Cấu trúc: "nội dung vi phạm x số lần" (ví dụ: Đi trễ x3; Vắng CP x2)
  const getSection2InfractionText = (item: ClassWeeklySummary) => {
    if (infractions && weekInfo?.weekNumber) {
      const classInfs = infractions.filter(
        (inf) => inf.classId === item.classId && inf.week === weekInfo.weekNumber
      );
      if (classInfs.length === 0) {
        return 'Không có vi phạm';
      }

      // Nhóm theo tên nội dung vi phạm và cộng dồn số lượng
      const infGroupMap = new Map<string, { displayName: string; totalQty: number }>();
      classInfs.forEach((inf) => {
        const rawName = (inf.categoryName || 'Vi phạm khác').trim();
        const key = rawName.toLowerCase();
        const qty = Number(inf.quantity) || 1;
        const existing = infGroupMap.get(key);
        if (existing) {
          existing.totalQty += qty;
        } else {
          infGroupMap.set(key, { displayName: rawName, totalQty: qty });
        }
      });

      const parts: string[] = [];
      infGroupMap.forEach(({ displayName, totalQty }) => {
        parts.push(`${displayName} x${totalQty}`);
      });
      return parts.length > 0 ? parts.join('; ') : 'Không có vi phạm';
    }

    const parts: string[] = [];
    if (item.absentPCount > 0) parts.push(`Vắng CP x${item.absentPCount}`);
    if (item.absentKCount > 0) parts.push(`Vắng KP x${item.absentKCount}`);
    if (item.infractionSummaryText && item.infractionSummaryText !== 'Không có vi phạm') {
      parts.push(item.infractionSummaryText);
    }
    return parts.length > 0 ? parts.join('; ') : 'Không có vi phạm';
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

  const handleDownloadPDF = async () => {
    const element = document.getElementById('printable-report');
    if (!element) return;

    try {
      setIsGeneratingPDF(true);
      const filename = `Bao_Cao_Truc_Tuan_${weekInfo?.weekNumber || 1}_THPT_Nguyen_Quang_Dieu.pdf`;
      const opt = {
        margin: [6, 8, 6, 8] as [number, number, number, number],
        filename,
        image: { type: 'jpeg' as const, quality: 0.98 },
        html2canvas: {
          scale: 2.2,
          useCORS: true,
          logging: false,
          letterRendering: true,
          backgroundColor: '#FFFFFF',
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

            // Standardize width for crisp A4 portrait rendering
            const reportEl = clonedDoc.getElementById('printable-report');
            if (reportEl) {
              reportEl.style.width = '794px';
              reportEl.style.maxWidth = '794px';
              reportEl.style.boxSizing = 'border-box';
              reportEl.style.margin = '0 auto';
              reportEl.style.padding = '0';
              reportEl.style.backgroundColor = '#FFFFFF';
              reportEl.style.boxShadow = 'none';
              reportEl.style.border = 'none';
            }
          },
        },
        pagebreak: { mode: ['css', 'legacy'] },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' as const },
      };

      await (html2pdf as any)().set(opt).from(element).save();
    } catch (error) {
      console.error('Lỗi khi tạo file PDF:', error);
      alert('Không thể tạo file PDF. Vui lòng thử lại hoặc sử dụng chức năng In Báo Cáo.');
    } finally {
      setIsGeneratingPDF(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const formatReportDate = (rawDate?: string) => {
    if (!rawDate) return 'ngày 25 tháng 04 năm 2026';
    let dateStr = rawDate.trim();
    if (dateStr.toLowerCase().startsWith('ngày ')) {
      dateStr = dateStr.substring(5).trim();
    }
    if (dateStr.includes('/')) {
      const parts = dateStr.split('/');
      if (parts.length === 3) {
        return `ngày ${parts[0]} tháng ${parts[1]} năm ${parts[2]}`;
      }
    }
    if (dateStr.includes('-')) {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        if (parts[0].length === 4) {
          return `ngày ${parts[2]} tháng ${parts[1]} năm ${parts[0]}`;
        } else {
          return `ngày ${parts[0]} tháng ${parts[1]} năm ${parts[2]}`;
        }
      }
    }
    if (dateStr.includes('tháng')) {
      return dateStr.startsWith('ngày') ? dateStr : `ngày ${dateStr}`;
    }
    return `ngày ${dateStr}`;
  };

  const isFlagLocked = isWeekFlagLocked(weekInfo);

  // Phân quyền xem báo cáo trực tuần:
  // 1. Khi tuần đã khóa điểm thi đua dưới cờ: Khách và tất cả mọi người đều xem được.
  // 2. Khi tuần chưa khóa: Chỉ Admin hoặc tài khoản có quyền admin mới xem trước được.
  const canViewFlagResults = useMemo(() => {
    if (isFlagLocked) return true;
    if (!user) return false;
    if (user.role === 'admin' || user.permissions?.includes('admin')) return true;
    return false;
  }, [isFlagLocked, user]);

  return (
    <div className="space-y-6">
      {/* Top Action Bar (hidden when printing) */}
      <div className="bg-white p-5 rounded-3xl shadow-sm border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4 print:hidden">
        <div className="flex items-center gap-3.5">
          <div className={`w-11 h-11 rounded-2xl flex items-center justify-center font-bold border shadow-xs ${
            canViewFlagResults ? 'bg-blue-50 text-[#00529C] border-blue-200' : 'bg-amber-50 text-amber-600 border-amber-200'
          }`}>
            {canViewFlagResults ? <FileText className="w-6 h-6" /> : <Lock className="w-6 h-6" />}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-black text-slate-900 uppercase">
                BÁO CÁO TRỰC TUẦN (TUẦN {weekInfo?.weekNumber || 1})
              </h3>
              {weekInfo?.startDate && weekInfo?.endDate && (
                <span className="text-[11px] font-bold bg-blue-100 text-[#00529C] px-2.5 py-0.5 rounded-full">
                  {weekInfo.startDate} - {weekInfo.endDate}
                </span>
              )}
              {isFlagLocked ? (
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
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadPDF}
            disabled={!canViewFlagResults || isGeneratingPDF}
            className="px-5 py-2.5 bg-[#00529C] hover:bg-[#003E78] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white rounded-2xl text-xs font-bold flex items-center gap-2 shadow-md cursor-pointer transition-all active:scale-95"
            title={!canViewFlagResults ? 'Cần khóa điểm thi đua dưới cờ trước khi xuất PDF' : !isFlagLocked ? 'Tải về file PDF báo cáo (Xem trước)' : 'Tải về file PDF báo cáo'}
          >
            {isGeneratingPDF ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Đang xuất PDF...</span>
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

      {/* When Flag Score is NOT locked and user has NO preview permission */}
      {!canViewFlagResults ? (
        <div className="bg-white rounded-3xl p-8 sm:p-12 shadow-sm border border-slate-200 text-center space-y-5">
          <div className="w-16 h-16 rounded-3xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto shadow-xs">
            <Lock className="w-8 h-8" />
          </div>
          <div className="max-w-md mx-auto space-y-2">
            <h3 className="text-lg sm:text-xl font-black text-slate-900 uppercase">
              Báo cáo trực tuần chưa được công bố
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Điểm thi đua dưới cờ của <strong>Tuần {weekInfo?.weekNumber || 1}</strong> hiện chưa được khóa trong mục <strong>Quản trị tuần học</strong>.
            </p>
            <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-4 text-xs text-amber-900 text-left space-y-1.5 mt-4">
              <div className="font-bold flex items-center gap-1.5 text-amber-800">
                <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
                <span>Quy định hiển thị dữ liệu:</span>
              </div>
              <ul className="list-disc pl-5 space-y-1 text-amber-800/90 font-medium">
                <li>Báo cáo trực tuần, tổng hợp vi phạm {totalClassesCount} chi đoàn và bảng điểm thi đua chỉ được hiển thị chính thức sau khi điểm thi đua dưới cờ được khóa.</li>
                <li>Quản trị viên có thể đăng nhập tài khoản để xem trước báo cáo trực tuần nội bộ hoặc vào tab <strong>Quản trị tuần học</strong> để thực hiện khóa điểm khi đã hoàn tất kiểm tra dữ liệu.</li>
              </ul>
            </div>
          </div>
        </div>
      ) : (
        /* Official Printable Report Document */
        <div className="space-y-4">
          {/* Internal preview banner when week is not locked yet */}
          {!isFlagLocked && (
            <div className="bg-amber-50 border border-amber-200 text-amber-950 p-3.5 sm:p-4 rounded-2xl flex items-start sm:items-center gap-3 shadow-2xs print:hidden">
              <div className="w-8 h-8 rounded-xl bg-amber-200 text-amber-900 flex items-center justify-center font-bold text-xs shrink-0 mt-0.5 sm:mt-0">
                <Eye className="w-4 h-4" />
              </div>
              <div className="text-xs">
                <div className="font-black text-amber-950 flex items-center gap-1.5">
                  <span>CHẾ ĐỘ XEM TRƯỚC NỘI BỘ (TUẦN {weekInfo?.weekNumber || 1} CHƯA KHÓA ĐIỂM DƯỚI CỜ)</span>
                </div>
                <p className="text-amber-800 font-medium mt-0.5 leading-relaxed">
                  Báo cáo trực tuần đang được hiển thị ở chế độ xem trước nội bộ dành cho Ban Quản trị để phục vụ công tác kiểm tra, duyệt báo cáo. Người dùng thông thường sẽ xem được sau khi Quản trị viên thực hiện khóa điểm trong Quản trị tuần học.
                </p>
              </div>
            </div>
          )}
          <div
            id="printable-report"
            className="text-[#0F172A] font-sans leading-relaxed max-w-4xl mx-auto space-y-6 print:space-y-0"
            style={{
              fontFamily: "'Segoe UI', -apple-system, BlinkMacSystemFont, 'Roboto', 'Times New Roman', serif",
              color: '#0F172A',
            }}
          >
        {/* ========================================================================= */}
        {/* TRANG 1: HEADER, TIÊU ĐỀ, MỞ ĐẦU, SĨ SỐ CHUYÊN CẦN, BẢNG VI PHẠM (23 LỚP) */}
        {/* ========================================================================= */}
        <div
          id="report-page-1"
          className="bg-white p-6 md:p-8 rounded-3xl shadow-sm border border-slate-200 print:shadow-none print:border-none print:p-0 print:m-0"
          style={{
            backgroundColor: '#FFFFFF',
            pageBreakAfter: 'always',
            breakAfter: 'page',
          }}
        >
          {/* Header Block according to Vietnamese administrative format */}
          <div className="grid grid-cols-2 gap-2 pb-2 mb-2.5 items-start text-xs border-b border-slate-300">
            {/* Left Header: School & Management board */}
            <div className="text-center">
              <div className="font-bold uppercase tracking-tight text-slate-900 text-[11.5px] leading-tight">
                {schoolInfo?.unitName || 'TRƯỜNG THPT NGUYỄN QUANG DIÊU'}
              </div>
              <div className="font-black uppercase tracking-tight text-slate-900 text-[11.5px] mt-0.5 leading-tight">
                {schoolInfo?.subUnitName || 'BAN QUẢN LÝ NỀ NẾP HỌC SINH'}
              </div>
              <div className="w-28 h-[1.5px] bg-slate-900 mx-auto mt-1"></div>
            </div>

            {/* Right Header: National Motto */}
            <div className="text-center">
              <div className="font-black uppercase tracking-tight text-slate-900 text-[11.5px] leading-tight">
                CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
              </div>
              <div className="font-bold text-slate-900 text-[11.5px] mt-0.5 leading-tight">
                Độc lập - Tự do - Hạnh phúc
              </div>
              <div className="w-36 h-[1.5px] bg-slate-900 mx-auto mt-1"></div>
            </div>
          </div>

          {/* Title Block */}
          <div className="text-center my-3">
            <h1 className="text-lg md:text-xl font-black uppercase tracking-tight text-[#00529C] leading-snug">
              BÁO CÁO TRỰC TUẦN {weekInfo?.weekNumber || 1}
            </h1>
            <p className="text-[11px] md:text-xs italic font-bold text-slate-600 mt-0.5 uppercase tracking-wide">
              TỪ NGÀY {weekInfo?.startDate || '17/04/2026'} ĐẾN NGÀY {weekInfo?.endDate || '23/04/2026'}
            </p>
          </div>

          {/* Opening Salutation */}
          <div className="mb-3 space-y-1 text-xs text-slate-800 leading-snug">
            <p className="italic font-medium text-slate-700">
              Kính thưa: Ban Giám hiệu, quý thầy cô cùng tất cả các bạn học sinh thân mến!
            </p>
            <p>
              Được sự phân công của Ban Giám hiệu và Giáo viên chủ nhiệm, lớp trực tuần{' '}
              <strong className="text-[#00529C] font-bold">
                {(weekInfo?.dutyClasses || []).join(' và ') || '10A6 và 11A3'}
              </strong>{' '}
              xin báo cáo kết quả theo dõi nề nếp thi đua tuần qua như sau:
            </p>
          </div>

          {/* SECTION 1: SĨ SỐ CHUYÊN CẦN */}
          <div className="mb-3 space-y-1.5">
            <h2 className="font-black text-xs md:text-sm uppercase text-[#00529C] border-b-2 border-[#00529C]/20 pb-0.5">
              1. SĨ SỐ CHUYÊN CẦN
            </h2>
            <div className="bg-[#F8FAFC] p-2.5 rounded-xl border border-slate-200 text-xs text-[#0F172A] space-y-1 leading-snug">
              <div className="flex items-start gap-2">
                <span className="text-slate-400 font-bold">•</span>
                <div>
                  Trong tuần lớp có số lượt vắng nhiều nhất là lớp:{' '}
                  <span className="text-red-700 font-black">{stats.mostAbsentClassText}</span>.
                </div>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-slate-400 font-bold">•</span>
                <div>
                  Lớp có số lượt vắng ít nhất trong tuần là lớp:{' '}
                  <span className="text-emerald-700 font-black">{stats.leastAbsentClassText}</span>.
                </div>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-slate-400 font-bold">•</span>
                <div>
                  Lớp không có trường hợp vắng trong tuần là lớp:{' '}
                  <span className="text-emerald-700 font-black">{stats.zeroAbsentClassesText}</span>.
                </div>
              </div>
              <div className="flex items-start gap-2 pt-1 border-t border-slate-200 text-slate-900 font-medium">
                <span className="text-[#00529C] font-bold">→</span>
                <div>
                  Đề nghị Ban Giám hiệu <strong className="text-red-700">phê bình</strong> lớp:{' '}
                  <strong className="text-red-700">{stats.mostAbsentClassText}</strong> có nhiều lượt vắng và{' '}
                  <strong className="text-emerald-700">tuyên dương</strong> lớp:{' '}
                  <strong className="text-emerald-700">{stats.leastAbsentClassText}</strong> có ít lượt vắng.
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 2: THỰC HIỆN NỘI QUY NỀ NẾP & VI PHẠM TRONG TUẦN */}
          <div className="space-y-1.5">
            <h2 className="font-black text-xs md:text-sm uppercase text-[#00529C] border-b-2 border-[#00529C]/20 pb-0.5">
              2. THỰC HIỆN NỘI QUY NỀ NẾP & VI PHẠM TRONG TUẦN
            </h2>
            <div className="border border-slate-300 rounded-xl overflow-hidden shadow-2xs">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#00529C] text-white font-bold text-xs">
                    <th className="py-1 px-2 w-10 text-center border-r border-blue-900/40">STT</th>
                    <th className="py-1 px-2 w-16 text-center border-r border-blue-900/40 font-black">Lớp</th>
                    <th className="py-1 px-2.5 font-bold">Nội dung tình hình nội quy & Vi phạm ghi nhận</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {section2Summaries.map((item, idx) => {
                    const infractionContent = getSection2InfractionText(item);
                    return (
                      <tr
                        key={item.classId}
                        className={idx % 2 === 0 ? 'bg-[#FFFFFF]' : 'bg-[#F8FAFC]'}
                      >
                        <td className="py-0.5 px-2 text-center text-slate-500 font-mono font-medium border-r border-slate-200 text-[11px]">
                          {idx + 1}
                        </td>
                        <td className="py-0.5 px-2 font-bold text-slate-900 text-center border-r border-slate-200 text-[11.5px]">
                          {item.className}
                        </td>
                        <td className="py-0.5 px-2.5 text-[#0F172A] leading-tight text-[11.5px]">
                          {infractionContent === 'Không có vi phạm' ? (
                            <span className="text-emerald-700 font-semibold flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3 inline text-emerald-600 shrink-0" />
                              Không có vi phạm ghi nhận trong tuần
                            </span>
                          ) : (
                            infractionContent
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* TRANG 2: BẢNG XẾP HẠNG NHÓM I & II, NHẬN XÉT, LỜI CHÚC, CHỮ KÝ & CHÚ THÍCH */}
        {/* ========================================================================= */}
        <div
          id="report-page-2"
          className="bg-white p-6 md:p-8 rounded-3xl shadow-sm border border-slate-200 print:shadow-none print:border-none print:p-0 print:m-0"
          style={{
            backgroundColor: '#FFFFFF',
          }}
        >
          {/* SECTION 3: XÉT ĐIỂM THI ĐUA SỔ ĐẦU BÀI, SỔ TRỰC VÀ XẾP HẠNG CÁC LỚP */}
          <div className="mb-4 space-y-2.5">
            <h2 className="font-black text-xs md:text-sm uppercase text-[#00529C] border-b-2 border-[#00529C]/20 pb-0.5">
              3. XÉT ĐIỂM THI ĐUA SỔ ĐẦU BÀI, SỔ TRỰC VÀ XẾP HẠNG CÁC LỚP
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
              {/* Group I Table */}
              <div className="space-y-1">
                <div className="flex items-center justify-between bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200">
                  <span className="font-black text-xs uppercase text-[#00529C]">BẢNG NHÓM I</span>
                  <span className="text-[10px] font-bold text-blue-700 bg-white px-2 py-0.5 rounded-md border border-blue-200">
                    {group1Count} Lớp
                  </span>
                </div>
                <div className="border border-slate-300 rounded-xl overflow-hidden shadow-2xs">
                  <table className="w-full text-center text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#00529C] text-white font-bold text-[10.5px]">
                        <th className="py-1 px-1.5 border-r border-blue-900/40 font-black">Lớp</th>
                        <th className="py-1 px-1 border-r border-blue-900/40">SĐB</th>
                        <th className="py-1 px-1 border-r border-blue-900/40">Sổ Trực</th>
                        <th className="py-1 px-1.5 border-r border-blue-900/40 font-black text-blue-100">ĐTB</th>
                        <th className="py-1 px-1 border-r border-blue-900/40 font-black">Hạng</th>
                        <th className="py-1 px-1.5 font-bold">Ghi chú</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {group1Summaries.map((s, idx) => (
                        <tr
                          key={s.classId}
                          className={
                            s.hasFlag
                              ? 'bg-[#FEF3C7] font-bold text-amber-950'
                              : idx % 2 === 0
                              ? 'bg-[#FFFFFF]'
                              : 'bg-[#F8FAFC]'
                          }
                        >
                          <td className="py-1 px-1 font-bold text-slate-900 border-r border-slate-200 text-[11px]">
                            {s.className}
                          </td>
                          <td className="py-1 px-1 text-right font-mono border-r border-slate-200 text-[10.5px] pr-1.5">
                            {s.sdbScore.toFixed(3)}
                          </td>
                          <td className="py-1 px-1 text-right font-mono border-r border-slate-200 text-[10.5px] pr-1.5">
                            {s.dutyScore.toFixed(3)}
                          </td>
                          <td className="py-1 px-1 text-right font-mono font-black text-[#00529C] border-r border-slate-200 text-[10.5px] pr-1.5">
                            {s.avgScore.toFixed(3)}
                          </td>
                          <td className="py-1 px-1 font-bold border-r border-slate-200 text-slate-900 text-[11px]">
                            {s.rank}
                          </td>
                          <td className="py-1 px-1 text-center">
                            {s.hasFlag ? (
                              <span className="text-red-700 font-black inline-flex items-center gap-0.5 text-[10.5px]">
                                🚩 Nhận cờ
                              </span>
                            ) : (
                              <span className="text-slate-400 text-[10.5px]">-</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Group II Table */}
              <div className="space-y-1">
                <div className="flex items-center justify-between bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                  <span className="font-black text-xs uppercase text-emerald-800">BẢNG NHÓM II</span>
                  <span className="text-[10px] font-bold text-emerald-700 bg-white px-2 py-0.5 rounded-md border border-emerald-200">
                    {group2Count} Lớp
                  </span>
                </div>
                <div className="border border-slate-300 rounded-xl overflow-hidden shadow-2xs">
                  <table className="w-full text-center text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#00529C] text-white font-bold text-[10.5px]">
                        <th className="py-1 px-1.5 border-r border-blue-900/40 font-black">Lớp</th>
                        <th className="py-1 px-1 border-r border-blue-900/40">SĐB</th>
                        <th className="py-1 px-1 border-r border-blue-900/40">Sổ Trực</th>
                        <th className="py-1 px-1.5 border-r border-blue-900/40 font-black text-emerald-100">ĐTB</th>
                        <th className="py-1 px-1 border-r border-blue-900/40 font-black">Hạng</th>
                        <th className="py-1 px-1.5 font-bold">Ghi chú</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {group2Summaries.map((s, idx) => (
                        <tr
                          key={s.classId}
                          className={
                            s.hasFlag
                              ? 'bg-[#FEF3C7] font-bold text-amber-950'
                              : idx % 2 === 0
                              ? 'bg-[#FFFFFF]'
                              : 'bg-[#F8FAFC]'
                          }
                        >
                          <td className="py-1 px-1 font-bold text-slate-900 border-r border-slate-200 text-[11px]">
                            {s.className}
                          </td>
                          <td className="py-1 px-1 text-right font-mono border-r border-slate-200 text-[10.5px] pr-1.5">
                            {s.sdbScore.toFixed(3)}
                          </td>
                          <td className="py-1 px-1 text-right font-mono border-r border-slate-200 text-[10.5px] pr-1.5">
                            {s.dutyScore.toFixed(3)}
                          </td>
                          <td className="py-1 px-1 text-right font-mono font-black text-[#00529C] border-r border-slate-200 text-[10.5px] pr-1.5">
                            {s.avgScore.toFixed(3)}
                          </td>
                          <td className="py-1 px-1 font-bold border-r border-slate-200 text-slate-900 text-[11px]">
                            {s.rank}
                          </td>
                          <td className="py-1 px-1 text-center">
                            {s.hasFlag ? (
                              <span className="text-red-700 font-black inline-flex items-center gap-0.5 text-[10.5px]">
                                🚩 Nhận cờ
                              </span>
                            ) : (
                              <span className="text-slate-400 text-[10.5px]">-</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Evaluation Remarks */}
            <div className="bg-[#F8FAFC] p-3 rounded-xl border border-slate-200 text-xs text-[#0F172A] space-y-1.5 leading-snug">
              <p>
                • Như vậy lớp có số điểm cao nhất Nhóm I trong tuần là lớp:{' '}
                <strong className="text-[#00529C] font-black">{stats.topGroup1ClassesText}</strong>; lớp có số điểm cao nhất Nhóm II trong tuần là lớp:{' '}
                <strong className="text-emerald-800 font-black">{stats.topGroup2ClassesText}</strong>.
              </p>
              <p>
                • Lớp có điểm thấp nhất Nhóm I trong tuần là lớp:{' '}
                <strong className="text-red-700 font-black">{stats.bottomGroup1ClassesText}</strong>; lớp có điểm thấp nhất Nhóm II trong tuần là lớp:{' '}
                <strong className="text-red-700 font-black">{stats.bottomGroup2ClassesText}</strong>.
              </p>
              <p className="font-bold text-slate-900 pt-1 border-t border-slate-200">
                → Đề nghị Ban Giám hiệu: <span className="text-amber-800 font-black">{stats.flagAwardProposalText}</span>; đồng thời{' '}
                <span className="text-red-700 font-black">phê bình và nhắc nhở</span> các lớp{' '}
                <strong className="text-red-700 font-black">{stats.bottomGroup1ClassesText}, {stats.bottomGroup2ClassesText}</strong> có điểm thấp nhất tuần.
              </p>
            </div>
          </div>

          {/* Closing Greeting */}
          <div className="mb-4 text-xs text-slate-800 space-y-1 leading-snug">
            <p>
              Trên đây là báo cáo trực tuần của lớp{' '}
              <strong>{(weekInfo?.dutyClasses || []).join(' và ') || '10A6 và 11A3'}</strong>. Kính mong Ban Giám hiệu, quý thầy cô giáo và các bạn học sinh đóng góp ý kiến để công tác trực tuần các tuần tiếp theo đạt hiệu quả cao hơn.
            </p>
            <p className="italic font-bold mt-1 text-[#00529C]">
              Lớp trực tuần kính chúc quý thầy cô giáo và các bạn học sinh một tuần mới tràn đầy năng lượng, giảng dạy và học tập thật tốt!
            </p>
          </div>

          {/* Official Signatures Block */}
          <div className="pt-3 mb-3 border-t border-slate-200/80">
            {/* 2-column signature rows aligned side-by-side */}
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-center text-xs">
              {/* Row 0: Date line centered over the right column */}
              <div></div>
              <div className="text-xs italic text-slate-600 mb-0.5 text-center">
                Tân An, {formatReportDate(weekInfo?.reportDate)}
              </div>

              {/* Row 1: TM titles */}
              <div className="font-black uppercase text-slate-900 text-xs">
                TM. LỚP TRỰC TUẦN
              </div>
              <div className="font-black uppercase text-slate-900 text-xs">
                TUQ. {schoolInfo?.subUnitName || 'BAN QUẢN LÝ NỀ NẾP HỌC SINH'}
              </div>

              {/* Row 2: Roles */}
              <div className="font-bold text-slate-700 text-[11px]">
                GIÁO VIÊN CHỦ NHIỆM
              </div>
              <div />

              {/* Row 3: (Đã ký) */}
              <div className="h-8 flex items-center justify-center italic text-slate-400 font-serif text-[11px]">
                (Đã ký)
              </div>
              <div className="h-8 flex items-center justify-center italic text-slate-400 font-serif text-[11px]">
                (Đã ký)
              </div>

              {/* Row 4: Line 1 (Class 1 / Position) */}
              <div className="font-black text-slate-900 text-xs">
                1. Lớp {weekInfo?.dutyClasses?.[0] || '10A6'}: {weekInfo?.dutyTeachers?.[0] || 'Trần Thị Bé'}
              </div>
              <div className="font-black uppercase text-slate-900 text-xs">
                {schoolInfo?.adminPosition || 'BCH Đoàn trường'}
              </div>

              {/* Row 5: Line 2 (Class 2 / Full name) */}
              <div className="font-black text-slate-900 text-xs">
                2. Lớp {weekInfo?.dutyClasses?.[1] || '11A3'}: {weekInfo?.dutyTeachers?.[1] || 'Nguyễn Thị Mỹ Linh'}
              </div>
              <div className="font-bold text-[#00529C] text-xs">
                {schoolInfo?.adminFullName || weekInfo?.unionSecretary || 'Nguyễn Phúc Nguyên'}
              </div>
            </div>
          </div>

          {/* Note on Flag Rules */}
          <div className="bg-[#FFFBEB] border border-[#FDE68A] p-2.5 rounded-xl text-[10.5px] leading-relaxed text-[#78350F] space-y-1 shadow-2xs">
            <div className="font-black uppercase text-[#92400E] flex items-center gap-1.5">
              <Flag className="w-3 h-3 fill-red-600 text-amber-500" />
              <span>* Chú thích quy tắc xét trao cờ luân lưu (Quy tắc đồng hạng):</span>
            </div>
            <div>
              1. Nếu có nhiều lớp cùng đạt điểm cao nhất trong nhóm thì xét trao cờ cho lớp có số lượt vắng ít nhất (tổng lượt Vắng CP và Vắng KP để so sánh).
            </div>
            <div>
              2. Nếu có đồng điểm và đồng số lượt vắng ở mỗi nhóm:
              <ul className="list-disc pl-4 mt-0.5 space-y-0.5">
                <li>Trường hợp có 1 hoặc 2 lớp: Trao cờ luân lưu cho các lớp đó (tối đa 2 cờ luân lưu ở mỗi nhóm).</li>
                <li>Trường hợp có <strong>trên 2 lớp (từ 3 lớp trở lên) đồng điểm và đồng số lượt vắng</strong> trong cùng một nhóm thì <strong>KHÔNG trao cờ thi đua</strong> cho nhóm đó ở tuần đó.</li>
              </ul>
            </div>
          </div>
        </div>
        </div>
        </div>
      )}
    </div>
  );
};

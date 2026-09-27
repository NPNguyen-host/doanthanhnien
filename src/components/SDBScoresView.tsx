import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Save,
  CheckCircle2,
  AlertCircle,
  Layers,
  Grid,
  Table,
  Sparkles,
  Trash2,
  Lock,
  UserCheck,
  Calendar,
  PenLine,
  X,
  FileSpreadsheet,
  Download,
  Upload,
} from 'lucide-react';
import { ClassItem, SDBScore, WeekInfo, UserSession } from '../types';
import { apiSaveSDBScoresBatch } from '../services/api';
import { parseSDBExcel, exportSDBTemplateExcel } from '../utils/sdbExcelHelper';

interface SDBScoresViewProps {
  token: string | null;
  user: UserSession | null;
  selectedWeek: number;
  weeks: WeekInfo[];
  onSelectWeek: (week: number) => void;
  classes: ClassItem[];
  sdbScores: SDBScore[];
  onRefreshData: (updatedStore?: any) => void;
  onOpenLoginModal: () => void;
}

export const SDB_DAYS = [
  { id: 'thu6cu', label: 'Thứ 6 (Tuần cũ)' },
  { id: 'thu2', label: 'Thứ 2' },
  { id: 'thu3', label: 'Thứ 3' },
  { id: 'thu4', label: 'Thứ 4' },
  { id: 'thu5', label: 'Thứ 5' },
];

export const MORNING_PERIODS = [1, 2, 3, 4, 5];
export const AFTERNOON_PERIODS = [1, 2, 3, 4];

export const getLessonKey = (session: 'morning' | 'afternoon', dayId: string, period: number) => {
  return `${session}_${dayId}_${period}`;
};

export const SDBScoresView: React.FC<SDBScoresViewProps> = ({
  token,
  user,
  selectedWeek,
  weeks,
  onSelectWeek,
  classes,
  sdbScores,
  onRefreshData,
  onOpenLoginModal,
}) => {
  const isAdmin = user?.role === 'admin' || user?.permissions?.includes('admin');
  const hasSdbPerm = isAdmin || (user && user.permissions?.includes('nhap_sdb'));

  const isWeekLocked = weeks.find((w) => w.weekNumber === selectedWeek)?.isLocked === true;

  // Selected class for single-class view
  const [selectedClassId, setSelectedClassId] = useState<string>(classes[0]?.id || '10A1');
  // View mode: 'CLASS' or 'MATRIX'
  const [viewMode, setViewMode] = useState<'CLASS' | 'MATRIX'>('CLASS');

  // Matrix state: classId -> lessonKey -> scoreString
  const [matrixData, setMatrixData] = useState<Record<string, Record<string, string>>>({});
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [showConfirmClearAll, setShowConfirmClearAll] = useState(false);

  // Excel import/export state & ref
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isImporting, setIsImporting] = useState(false);

  // Handle template download
  const handleDownloadTemplate = () => {
    try {
      exportSDBTemplateExcel(sortedClasses, selectedWeek, matrixData);
    } catch (err: any) {
      setMsg({ type: 'error', text: `Lỗi tải file mẫu Excel: ${err?.message || 'Không xác định'}` });
    }
  };

  // Handle click to trigger file browser
  const handleUploadClick = () => {
    if (!isAdmin) {
      setMsg({ type: 'error', text: 'Chỉ tài khoản Quản trị viên (Admin) mới có quyền tải lên file Excel để nhập điểm SĐB!' });
      return;
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  // Handle Excel file selection
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!isAdmin || isWeekLocked) {
      setMsg({
        type: 'error',
        text: !isAdmin
          ? 'Chỉ tài khoản Quản trị viên (Admin) mới có quyền tải lên file Excel để nhập điểm SĐB!'
          : 'Tuần học này đã bị khóa!',
      });
      return;
    }

    setIsImporting(true);
    setMsg(null);

    try {
      const result = await parseSDBExcel(file, sortedClasses, matrixData);
      if (result.success && result.matrixData) {
        setMatrixData(result.matrixData);
        let text = `Đã tải lên và nạp thành công điểm SĐB từ file "${file.name}" cho ${result.importedClasses.length} Chi đoàn (${result.totalFilledPeriods} lượt tiết học).`;
        if (result.missingClasses.length > 0) {
          text += ` (Lưu ý: File không có dữ liệu của: ${result.missingClasses.join(', ')}).`;
        }
        text += ' Vui lòng kiểm tra lại bảng điểm và bấm "Lưu dữ liệu" để cập nhật chính thức.';
        setMsg({ type: 'success', text });
      } else {
        setMsg({ type: 'error', text: result.message || 'Không thể đọc dữ liệu từ file Excel.' });
      }
    } catch (err: any) {
      setMsg({ type: 'error', text: `Lỗi xử lý file Excel: ${err?.message || 'Không xác định'}` });
    } finally {
      setIsImporting(false);
    }
  };

  // Helper to reset matrix from sdbScores
  const resetMatrixFromScores = () => {
    const currentWeekSDB = sdbScores.filter((s) => s.week === selectedWeek);
    const newMatrix: Record<string, Record<string, string>> = {};

    classes.forEach((c) => {
      const found = currentWeekSDB.find((s) => s.classId === c.id);
      newMatrix[c.id] = {};

      if (found && found.lessons && Object.keys(found.lessons).length > 0) {
        Object.entries(found.lessons).forEach(([key, val]) => {
          newMatrix[c.id][key] = val !== null && val !== undefined ? String(val) : '';
        });
      } else {
        // Default standard 30-33 lessons with 20 points
        SDB_DAYS.forEach((d) => {
          MORNING_PERIODS.forEach((p) => {
            newMatrix[c.id][getLessonKey('morning', d.id, p)] = '20';
          });
          AFTERNOON_PERIODS.forEach((p) => {
            if (p <= 2) {
              newMatrix[c.id][getLessonKey('afternoon', d.id, p)] = '20';
            } else {
              newMatrix[c.id][getLessonKey('afternoon', d.id, p)] = '';
            }
          });
        });
      }
    });

    setMatrixData(newMatrix);
  };

  // Sorted classes in natural order (10A1 -> 10A7, 11A1 -> 11A8, 12A1 -> 12A8)
  const sortedClasses = useMemo(() => {
    return [...classes].sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
    );
  }, [classes]);

  // Initialize matrix from sdbScores or defaults
  useEffect(() => {
    resetMatrixFromScores();
    setIsEditing(false);
  }, [classes, sdbScores, selectedWeek]);

  // Handle cancel editing
  const handleCancelEdit = () => {
    resetMatrixFromScores();
    setIsEditing(false);
    setMsg(null);
  };

  // Handle cell change with strict validation 0..20
  const handleCellChange = (clsId: string, lessonKey: string, value: string) => {
    if (!hasSdbPerm || isWeekLocked) return;

    if (value === '') {
      setMatrixData((prev) => ({
        ...prev,
        [clsId]: {
          ...(prev[clsId] || {}),
          [lessonKey]: '',
        },
      }));
      return;
    }

    const num = parseFloat(value);
    if (!isNaN(num)) {
      if (num < 0 || num > 20) return;
      setMatrixData((prev) => ({
        ...prev,
        [clsId]: {
          ...(prev[clsId] || {}),
          [lessonKey]: String(num),
        },
      }));
    }
  };

  // Quick fill all periods to 20 for a class
  const fillClassWith20 = (clsId: string) => {
    if (!hasSdbPerm || isWeekLocked) return;
    const updatedLessons: Record<string, string> = {};
    SDB_DAYS.forEach((d) => {
      MORNING_PERIODS.forEach((p) => {
        updatedLessons[getLessonKey('morning', d.id, p)] = '20';
      });
      AFTERNOON_PERIODS.forEach((p) => {
        if (p <= 2) {
          updatedLessons[getLessonKey('afternoon', d.id, p)] = '20';
        } else {
          updatedLessons[getLessonKey('afternoon', d.id, p)] = '';
        }
      });
    });
    setMatrixData((prev) => ({ ...prev, [clsId]: updatedLessons }));
  };

  // Clear all cells for a class
  const clearClassLessons = (clsId: string) => {
    if (!hasSdbPerm || isWeekLocked) return;
    setMatrixData((prev) => ({ ...prev, [clsId]: {} }));
  };

  // Fill all 24 classes with default 20s
  const fillAllWith20 = () => {
    if (!hasSdbPerm || isWeekLocked) return;
    const newMatrix: Record<string, Record<string, string>> = {};
    classes.forEach((c) => {
      newMatrix[c.id] = {};
      SDB_DAYS.forEach((d) => {
        MORNING_PERIODS.forEach((p) => {
          newMatrix[c.id][getLessonKey('morning', d.id, p)] = '20';
        });
        AFTERNOON_PERIODS.forEach((p) => {
          if (p <= 2) {
            newMatrix[c.id][getLessonKey('afternoon', d.id, p)] = '20';
          } else {
            newMatrix[c.id][getLessonKey('afternoon', d.id, p)] = '';
          }
        });
      });
    });
    setMatrixData(newMatrix);
  };

  // Clear all cells for all classes
  const clearAllClasses = () => {
    if (!hasSdbPerm || isWeekLocked) return;
    const newMatrix: Record<string, Record<string, string>> = {};
    classes.forEach((c) => {
      newMatrix[c.id] = {};
    });
    setMatrixData(newMatrix);
  };

  // Confirm and clear all scores for all classes in summary view
  const handleConfirmClearAll = () => {
    clearAllClasses();
    setShowConfirmClearAll(false);
    setMsg({
      type: 'success',
      text: `Đã xóa trống toàn bộ điểm SĐB của các Chi đoàn trong Tuần ${selectedWeek}. Vui lòng bấm "Lưu tất cả dữ liệu" để áp dụng thay đổi hoặc "Hủy bỏ" để hoàn tác.`,
    });
  };

  // Compute stats for any class
  const getClassStats = (clsId: string) => {
    const classLessons = matrixData[clsId] || {};
    let taughtCount = 0;
    let totalDeductions = 0;
    const lessonsPayload: Record<string, number | null> = {};

    Object.entries(classLessons).forEach(([key, val]) => {
      const strVal = String(val ?? '');
      if (strVal !== '') {
        const num = parseFloat(strVal);
        if (!isNaN(num) && num >= 0 && num <= 20) {
          taughtCount++;
          totalDeductions += 20 - num;
          lessonsPayload[key] = num;
        } else {
          lessonsPayload[key] = null;
        }
      } else {
        lessonsPayload[key] = null;
      }
    });

    const finalScore = taughtCount > 0 ? Number((20 - totalDeductions / taughtCount).toFixed(3)) : 20.0;

    return {
      taughtCount,
      totalDeductions,
      finalScore,
      lessonsPayload,
    };
  };

  // Save batch scores to backend
  const handleSaveAll = async () => {
    if (!hasSdbPerm || !token) return;
    if (isWeekLocked) {
      setMsg({ type: 'error', text: `Tuần ${selectedWeek} đã bị khóa trong Quản lý tuần học. Không thể chỉnh sửa điểm SĐB.` });
      return;
    }
    setSaving(true);
    setMsg(null);

    try {
      const payload = classes.map((c) => {
        const stats = getClassStats(c.id);
        return {
          classId: c.id,
          score: stats.finalScore,
          totalPeriods: stats.taughtCount,
          totalDeduction: stats.totalDeductions,
          lessons: stats.lessonsPayload,
        };
      });

      const updatedStore = await apiSaveSDBScoresBatch(selectedWeek, payload, token);
      onRefreshData(updatedStore);
      setIsEditing(false);
      setMsg({
        type: 'success',
        text: `Đã lưu thành công chi tiết Sổ Đầu Bài Tuần ${selectedWeek} cho tất cả 24 Chi đoàn!`,
      });
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Lưu điểm SĐB thất bại' });
    } finally {
      setSaving(false);
    }
  };

  const selectedClassStats = getClassStats(selectedClassId);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header Banner */}
      <div className="bg-[#00386E] text-white p-6 rounded-3xl shadow-sm border border-blue-900 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-white/15 rounded-2xl border border-white/20 shrink-0">
            <Layers className="w-8 h-8 text-emerald-300" />
          </div>
          <div>
            <h2 className="text-2xl font-extrabold text-white tracking-tight uppercase">SỔ ĐIỂM SỔ ĐẦU BÀI (SĐB)</h2>
            <p className="text-xs text-blue-100 mt-1">
              {hasSdbPerm ? (
                <span>
                  Tài khoản: <strong className="text-amber-300 font-mono">{user?.fullName || user?.username}</strong> • Nhập & Quản lý điểm SĐB theo tiết
                </span>
              ) : (
                <span>Tra cứu chi tiết điểm sổ đầu bài của các Chi đoàn</span>
              )}
            </p>
          </div>
        </div>

        {/* Right Action Group: Mode Buttons ("Xem theo lớp", "Tổng hợp") + Status Badge + "Nhập & Sửa điểm SĐB" button */}
        <div className="flex flex-wrap items-center gap-3">
          {/* 1. Mode Switcher (Xem theo lớp & Tổng hợp) matching height */}
          <div className="bg-white/15 p-1 rounded-2xl border border-white/20 flex items-center gap-1">
            <button
              type="button"
              onClick={() => setViewMode('CLASS')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                viewMode === 'CLASS'
                  ? 'bg-white text-[#00386E] shadow-sm font-black'
                  : 'text-white/85 hover:text-white hover:bg-white/10'
              }`}
            >
              <Grid className="w-4 h-4" />
              <span>LỚP</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('MATRIX')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                viewMode === 'MATRIX'
                  ? 'bg-white text-[#00386E] shadow-sm font-black'
                  : 'text-white/85 hover:text-white hover:bg-white/10'
              }`}
            >
              <Table className="w-4 h-4" />
              <span>TỔNG HỢP</span>
            </button>
          </div>

          {/* 2. Login notice or user status */}
          {!user ? (
            <div className="bg-white/10 px-3.5 py-2.5 rounded-2xl border border-white/20 flex items-center gap-2 text-xs">
              <Lock className="w-4 h-4 text-amber-300 shrink-0" />
              <span className="text-blue-100 font-medium">Đăng nhập để Nhập hoặc Chỉnh sửa</span>
            </div>
          ) : isWeekLocked ? (
            <div className="bg-rose-500/30 px-4 py-2.5 rounded-2xl border border-rose-300/40 text-xs font-bold text-rose-200 flex items-center gap-2 shrink-0">
              <Lock className="w-4 h-4 text-rose-300" />
              <span>Tuần {selectedWeek} đã KHÓA (Không thể sửa)</span>
            </div>
          ) : !hasSdbPerm ? (
            <div className="bg-amber-500/20 px-4 py-2.5 rounded-2xl border border-amber-300/30 text-xs font-semibold text-amber-200 shrink-0">
              Tài khoản chưa có quyền nhập điểm SĐB (Chế độ Xem)
            </div>
          ) : (
            /* 3. Button "Nhập & Sửa điểm SĐB" */
            <button
              type="button"
              onClick={() => {
                if (!user) {
                  if (onOpenLoginModal) onOpenLoginModal();
                  else setMsg({ type: 'error', text: 'Vui lòng đăng nhập để nhập hoặc sửa điểm SĐB!' });
                  return;
                }
                if (isWeekLocked) {
                  setMsg({ type: 'error', text: `Tuần ${selectedWeek} đã bị khóa trong Quản lý tuần học. Không thể chỉnh sửa điểm SĐB.` });
                  return;
                }
                if (!hasSdbPerm) {
                  setMsg({ type: 'error', text: 'Tài khoản chưa có quyền nhập hoặc chỉnh sửa điểm SĐB!' });
                  return;
                }
                setIsEditing((prev) => !prev);
                setMsg(null);
              }}
              className={`${
                isEditing
                  ? 'bg-amber-400 text-slate-950 ring-2 ring-amber-300 shadow-md'
                  : 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-sm'
              } px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 cursor-pointer transition-all active:scale-95 shrink-0`}
            >
              <PenLine className="w-4 h-4 text-slate-950 stroke-[2.5]" />
              <span>{isEditing ? 'Đang sửa' : 'Chỉnh sửa'}</span>
            </button>
          )}

          {/* 4. Excel Import/Download Buttons - Only visible when in editing mode (Icon-only) */}
          {hasSdbPerm && isEditing && (
            <div className="flex items-center gap-2">
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept=".xlsx, .xls, .csv"
                className="hidden"
                id="sdb-excel-file-input"
              />
              <button
                type="button"
                id="btn-upload-sdb-excel"
                onClick={handleUploadClick}
                disabled={isImporting || !isAdmin}
                className={`w-10 h-10 rounded-2xl flex items-center justify-center shadow-xs transition-all shrink-0 ${
                  !isAdmin
                    ? 'bg-slate-200 text-slate-400 cursor-not-allowed border border-slate-300'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer active:scale-95 border border-emerald-400/40'
                }`}
                title={
                  !isAdmin
                    ? 'Chỉ tài khoản Quản trị viên (Admin) mới có quyền tải lên file Excel để nhập điểm SĐB'
                    : isImporting
                    ? 'Đang đọc file Excel...'
                    : 'Tải lên file Excel để nhập điểm SĐB'
                }
                aria-label="Tải lên file Excel"
              >
                <FileSpreadsheet className={`w-4 h-4 ${!isAdmin ? 'text-slate-400' : 'text-emerald-100'}`} />
              </button>
              <button
                type="button"
                id="btn-download-sdb-template"
                onClick={handleDownloadTemplate}
                className="w-10 h-10 bg-white/15 hover:bg-white/25 text-white rounded-2xl flex items-center justify-center cursor-pointer border border-white/25 transition-all active:scale-95 shrink-0"
                title="Tải file Excel mẫu đúng định dạng để điền điểm"
                aria-label="Tải file mẫu Excel"
              >
                <Download className="w-4 h-4 text-blue-200" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Messages */}
      {msg && (
        <div
          className={`p-4 rounded-2xl text-xs font-semibold flex items-center gap-2 ${
            msg.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-red-50 text-red-800 border border-red-200'
          }`}
        >
          {msg.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          )}
          <span>{msg.text}</span>
        </div>
      )}

      {/* VIEW MODE 1: SINGLE CLASS VIEW */}
      {viewMode === 'CLASS' && (
        <div className="space-y-6">
          {/* Class Selector Bar */}
          <div className="bg-white p-4 rounded-3xl shadow-xs border border-blue-100 space-y-3">
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              CHỌN CHI ĐOÀN CẦN XEM / NHẬP ĐIỂM SĐB:
            </label>
            <div className="space-y-2">
              {[10, 11, 12].map((grade) => {
                const gradeClasses = sortedClasses.filter((c) => c.grade === grade);
                if (gradeClasses.length === 0) return null;
                return (
                  <div key={grade} className="flex flex-wrap items-center gap-1.5">
                    {gradeClasses.map((cls) => {
                      const isSelected = cls.id === selectedClassId;
                      const stats = getClassStats(cls.id);
                      return (
                        <button
                          key={cls.id}
                          type="button"
                          onClick={() => setSelectedClassId(cls.id)}
                          className={`px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                            isSelected
                              ? 'bg-[#00529C] text-white shadow-xs ring-2 ring-blue-300'
                              : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                          }`}
                        >
                          <span>{cls.name}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono ${
                              isSelected ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {stats.finalScore.toFixed(3)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Stats Bar for Selected Class */}
          <div className="bg-white p-6 rounded-3xl shadow-xs border border-blue-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xl font-bold text-slate-900">CHI ĐOÀN {selectedClassId}</span>
                <span className="px-2.5 py-0.5 bg-slate-100 text-slate-700 border border-slate-200 rounded-full text-xs font-bold font-mono">
                  Khối {classes.find((c) => c.id === selectedClassId)?.grade}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Bảng ghi chép điểm số chi tiết từng tiết học theo sổ đầu bài tuần {selectedWeek}
              </p>
            </div>

            <div className="flex items-center gap-4">
              <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200 text-center min-w-24">
                <div className="text-[10px] text-slate-500 font-bold uppercase">Số tiết học</div>
                <div className="text-lg font-bold text-slate-900 font-mono">
                  {selectedClassStats.taughtCount}
                </div>
              </div>

              <div className="bg-red-50/50 p-3 rounded-2xl border border-red-200/60 text-center min-w-24">
                <div className="text-[10px] text-red-700 font-bold uppercase">Điểm trừ</div>
                <div className="text-lg font-bold text-red-700 font-mono">
                  {selectedClassStats.totalDeductions}
                </div>
              </div>

              <div className="bg-blue-50 p-3 rounded-2xl border border-blue-200 text-center min-w-32">
                <div className="text-[10px] text-[#00529C] font-bold uppercase">Điểm SĐB quy đổi</div>
                <div className="text-xl font-bold text-[#00529C] font-mono">
                  {selectedClassStats.finalScore.toFixed(3)}
                </div>
              </div>

              {hasSdbPerm && isEditing && (
                <div className="flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() => fillClassWith20(selectedClassId)}
                    className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 rounded-xl text-xs font-semibold cursor-pointer border border-amber-200 flex items-center justify-center gap-1"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                    <span>Điền 20đ tất cả tiết</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => clearClassLessons(selectedClassId)}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-medium cursor-pointer border border-slate-200 flex items-center justify-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-slate-500" />
                    <span>Xóa trống</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Detailed Table for Selected Class */}
          <div className="bg-white rounded-3xl shadow-xs border border-blue-100 overflow-hidden">
            <div className="p-4 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-900 font-mono">
              CHI TIẾT ĐIỂM SỔ ĐẦU BÀI - CHI ĐOÀN {selectedClassId} (TUẦN {selectedWeek})
            </div>

            <div className="p-6 space-y-6">
              {/* BUỔI SÁNG */}
              <div className="space-y-2">
                <div className="bg-[#00386E] text-white px-4 py-2 rounded-xl text-xs font-bold tracking-wide uppercase flex items-center justify-between">
                  <span>BUỔI SÁNG (Tiết 1 - Tiết 5)</span>
                  <span className="text-[10px] text-blue-100 font-normal font-sans">
                    {hasSdbPerm && isEditing ? 'Nhập điểm từ 0 đến 20' : 'Chế độ xem bảng điểm'}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-center text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                        <th className="py-2.5 px-3 text-left w-36">Thứ / Tiết</th>
                        {MORNING_PERIODS.map((p) => (
                          <th key={p} className="py-2.5 px-3 border-l border-slate-200">
                            Tiết {p}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {SDB_DAYS.map((day) => (
                        <tr key={day.id} className="hover:bg-slate-50/50">
                          <td className="py-3 px-4 font-bold text-left text-slate-800 bg-slate-50">
                            {day.label}
                          </td>
                          {MORNING_PERIODS.map((p) => {
                            const lessonKey = getLessonKey('morning', day.id, p);
                            const val = matrixData[selectedClassId]?.[lessonKey] ?? '';
                            const numVal = parseFloat(val);
                            const isDeducted = !isNaN(numVal) && numVal < 20 && val !== '';

                            return (
                              <td key={p} className="py-2 px-2 border-l border-slate-200">
                                <div className="flex flex-col items-center gap-0.5">
                                  {hasSdbPerm && isEditing ? (
                                    <input
                                      type="number"
                                      inputMode="decimal"
                                      step="any"
                                      min="0"
                                      max="20"
                                      placeholder="--"
                                      value={val}
                                      onChange={(e) =>
                                        handleCellChange(selectedClassId, lessonKey, e.target.value)
                                      }
                                      className={`w-16 h-9 text-center font-mono text-sm rounded-xl border transition-all focus:outline-none ${
                                        isDeducted
                                          ? 'bg-red-50 border-red-500 text-red-700 ring-2 ring-red-400/30 font-extrabold'
                                          : val !== ''
                                          ? 'bg-white border-slate-300 text-slate-800 focus:border-[#00529C] font-bold'
                                          : 'bg-slate-100/50 border-slate-200 text-slate-400 font-bold'
                                      }`}
                                    />
                                  ) : (
                                    <span
                                      className={`inline-block px-3 py-1 rounded-xl font-mono text-sm min-w-12 ${
                                        isDeducted
                                          ? 'bg-red-100 text-red-700 border border-red-300 font-extrabold'
                                          : val !== ''
                                          ? 'bg-slate-100 text-slate-800 border border-slate-200 font-bold'
                                          : 'text-slate-300 font-normal'
                                      }`}
                                    >
                                      {val !== '' ? val : '--'}
                                    </span>
                                  )}
                                  {isDeducted && (
                                    <span className="text-[10px] font-mono font-extrabold text-red-600">
                                      -{20 - numVal}đ
                                    </span>
                                  )}
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* BUỔI CHIỀU */}
              <div className="space-y-2">
                <div className="bg-[#00529C] text-white px-4 py-2 rounded-xl text-xs font-bold tracking-wide uppercase flex items-center justify-between">
                  <span>BUỔI CHIỀU (Tiết 1 - Tiết 4)</span>
                  <span className="text-[10px] text-blue-100 font-normal font-sans">
                    {hasSdbPerm && isEditing ? 'Nhập điểm từ 0 đến 20' : 'Chế độ xem bảng điểm'}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-center text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                        <th className="py-2.5 px-3 text-left w-36">Thứ / Tiết</th>
                        {AFTERNOON_PERIODS.map((p) => (
                          <th key={p} className="py-2.5 px-3 border-l border-slate-200">
                            Tiết {p}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {SDB_DAYS.map((day) => (
                        <tr key={day.id} className="hover:bg-slate-50/50">
                          <td className="py-3 px-4 font-bold text-left text-slate-800 bg-slate-50">
                            {day.label}
                          </td>
                          {AFTERNOON_PERIODS.map((p) => {
                            const lessonKey = getLessonKey('afternoon', day.id, p);
                            const val = matrixData[selectedClassId]?.[lessonKey] ?? '';
                            const numVal = parseFloat(val);
                            const isDeducted = !isNaN(numVal) && numVal < 20 && val !== '';

                            return (
                              <td key={p} className="py-2 px-2 border-l border-slate-200">
                                <div className="flex flex-col items-center gap-0.5">
                                  {hasSdbPerm && isEditing ? (
                                    <input
                                      type="number"
                                      inputMode="decimal"
                                      step="any"
                                      min="0"
                                      max="20"
                                      placeholder="--"
                                      value={val}
                                      onChange={(e) =>
                                        handleCellChange(selectedClassId, lessonKey, e.target.value)
                                      }
                                      className={`w-16 h-9 text-center font-mono text-sm rounded-xl border transition-all focus:outline-none ${
                                        isDeducted
                                          ? 'bg-red-50 border-red-500 text-red-700 ring-2 ring-red-400/30 font-extrabold'
                                          : val !== ''
                                          ? 'bg-white border-slate-300 text-slate-800 focus:border-[#00529C] font-bold'
                                          : 'bg-slate-100/50 border-slate-200 text-slate-400 font-bold'
                                      }`}
                                    />
                                  ) : (
                                    <span
                                      className={`inline-block px-3 py-1 rounded-xl font-mono text-sm min-w-12 ${
                                        isDeducted
                                          ? 'bg-red-100 text-red-700 border border-red-300 font-extrabold'
                                          : val !== ''
                                          ? 'bg-slate-100 text-slate-800 border border-slate-200 font-bold'
                                          : 'text-slate-300 font-normal'
                                      }`}
                                    >
                                      {val !== '' ? val : '--'}
                                    </span>
                                  )}
                                  {isDeducted && (
                                    <span className="text-[10px] font-mono font-extrabold text-red-600">
                                      -{20 - numVal}đ
                                    </span>
                                  )}
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {hasSdbPerm && isEditing && (
              <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-slate-500">
                  * Nhập hoặc sửa điểm các tiết (0 - 20) hoặc tải lên file Excel để nhập nhanh tất cả các lớp.
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl text-xs font-bold transition-colors cursor-pointer border border-slate-200 flex items-center gap-1.5"
                  >
                    <X className="w-4 h-4 text-slate-500" />
                    <span>Hủy bỏ</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSaveAll}
                    disabled={saving}
                    className="px-6 py-2.5 bg-[#00529C] hover:bg-[#003E78] text-white rounded-2xl text-xs font-bold flex items-center gap-2 shadow-xs cursor-pointer active:scale-95 transition-all"
                  >
                    <Save className="w-4 h-4" />
                    <span>{saving ? 'Đang lưu...' : 'Lưu'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW MODE 2: FULL 24-CLASS MATRIX VIEW */}
      {viewMode === 'MATRIX' && (
        <div className="bg-white rounded-3xl shadow-xs border border-blue-100 overflow-hidden space-y-0">
          <div className="p-4 bg-[#00386E] text-white font-bold text-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="font-mono">BẢNG TỔNG HỢP ĐIỂM SỔ ĐẦU BÀI CÁC CHI ĐOÀN TUẦN {selectedWeek}</span>
              <span className="text-[10px] text-blue-100 font-sans font-normal hidden md:inline">
                (Cuộn ngang để xem đủ 23 Chi đoàn)
              </span>
            </div>
            {hasSdbPerm && isEditing && (
              <button
                type="button"
                id="btn-matrix-header-clear-all"
                onClick={() => setShowConfirmClearAll(true)}
                className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 border border-rose-400/40 shadow-xs cursor-pointer transition-all active:scale-95"
                title="Xóa trống tất cả điểm của toàn bộ 23 Chi đoàn"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-200" />
                <span>Xóa tất cả điểm</span>
              </button>
            )}
          </div>

          <div className="overflow-x-auto max-h-[70vh]">
            <table className="w-full text-center text-[11px] border-collapse font-sans min-w-[1400px]">
              <thead className="sticky top-0 z-20 bg-[#1e293b] text-white font-bold">
                <tr>
                  <th className="py-2.5 px-2 border-r border-slate-700 w-24 bg-[#0f172a] sticky left-0 z-30">
                    Thứ
                  </th>
                  <th className="py-2.5 px-2 border-r border-slate-700 w-12 bg-[#0f172a] sticky left-24 z-30">
                    TIẾT
                  </th>
                  {sortedClasses.map((c) => (
                    <th key={c.id} className="py-2.5 px-2 border-r border-slate-700 min-w-14 text-amber-300">
                      {c.name}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {/* BUỔI SÁNG HEADER */}
                <tr className="bg-amber-100 text-amber-900 font-bold border-b border-amber-300">
                  <td colSpan={2} className="py-1.5 px-2 text-center uppercase tracking-wider sticky left-0 bg-amber-100 z-10 border-r border-amber-300">
                    BUỔI SÁNG
                  </td>
                  <td colSpan={sortedClasses.length} className="py-1.5 px-2 text-center text-[10px] text-amber-800">
                    (Tiết 1 - Tiết 5)
                  </td>
                </tr>

                {SDB_DAYS.map((day) => (
                  <React.Fragment key={`morning_${day.id}`}>
                    {MORNING_PERIODS.map((p, idx) => (
                      <tr key={`m_${day.id}_${p}`} className="border-b border-slate-200 hover:bg-slate-50">
                        {idx === 0 && (
                          <td
                            rowSpan={5}
                            className="py-2 px-2 font-bold text-center bg-slate-100 text-slate-800 border-r border-slate-300 sticky left-0 z-10 text-[11px] align-middle"
                          >
                            {day.label}
                          </td>
                        )}
                        <td className="py-1 px-1 font-bold text-red-700 bg-red-50/40 border-r border-slate-300 sticky left-24 z-10 font-mono">
                          {p}
                        </td>
                        {sortedClasses.map((cls) => {
                          const lessonKey = getLessonKey('morning', day.id, p);
                          const val = matrixData[cls.id]?.[lessonKey] ?? '';
                          const numVal = parseFloat(val);
                          const isDeducted = !isNaN(numVal) && numVal < 20 && val !== '';

                          return (
                            <td
                              key={cls.id}
                              className={`py-1 px-1 border-r border-slate-200 ${
                                isDeducted
                                  ? 'bg-red-100 text-red-700 font-extrabold border-red-200'
                                  : val !== ''
                                  ? 'bg-sky-50/50 text-slate-800'
                                  : 'bg-slate-50/30'
                              }`}
                            >
                              {hasSdbPerm && isEditing ? (
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  step="any"
                                  min="0"
                                  max="20"
                                  value={val}
                                  onChange={(e) => handleCellChange(cls.id, lessonKey, e.target.value)}
                                  className={`w-10 text-center font-mono text-xs bg-transparent focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#00529C] rounded ${
                                    isDeducted ? 'text-red-700 font-extrabold' : 'font-bold'
                                  }`}
                                />
                              ) : (
                                <span className={`font-mono text-xs ${isDeducted ? 'text-red-700 font-extrabold' : 'font-bold'}`}>
                                  {val !== '' ? val : '--'}
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </React.Fragment>
                ))}

                {/* BUỔI CHIỀU HEADER */}
                <tr className="bg-[#1e293b] text-sky-200 font-bold border-b border-slate-700">
                  <td colSpan={2} className="py-1.5 px-2 text-center uppercase tracking-wider sticky left-0 bg-[#1e293b] z-10 border-r border-slate-700">
                    BUỔI CHIỀU
                  </td>
                  <td colSpan={sortedClasses.length} className="py-1.5 px-2 text-center text-[10px] text-slate-300">
                    (Tiết 1 - Tiết 4)
                  </td>
                </tr>

                {SDB_DAYS.map((day) => (
                  <React.Fragment key={`afternoon_${day.id}`}>
                    {AFTERNOON_PERIODS.map((p, idx) => (
                      <tr key={`a_${day.id}_${p}`} className="border-b border-slate-200 hover:bg-slate-50">
                        {idx === 0 && (
                          <td
                            rowSpan={4}
                            className="py-2 px-2 font-bold text-center bg-slate-100 text-slate-800 border-r border-slate-300 sticky left-0 z-10 text-[11px] align-middle"
                          >
                            {day.label}
                          </td>
                        )}
                        <td className="py-1 px-1 font-bold text-red-700 bg-red-50/40 border-r border-slate-300 sticky left-24 z-10 font-mono">
                          {p}
                        </td>
                        {sortedClasses.map((cls) => {
                          const lessonKey = getLessonKey('afternoon', day.id, p);
                          const val = matrixData[cls.id]?.[lessonKey] ?? '';
                          const numVal = parseFloat(val);
                          const isDeducted = !isNaN(numVal) && numVal < 20 && val !== '';

                          return (
                            <td
                              key={cls.id}
                              className={`py-1 px-1 border-r border-slate-200 ${
                                isDeducted
                                  ? 'bg-red-100 text-red-700 font-extrabold border-red-200'
                                  : val !== ''
                                  ? 'bg-sky-50/50 text-slate-800'
                                  : 'bg-slate-50/30'
                              }`}
                            >
                              {hasSdbPerm && isEditing ? (
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  step="any"
                                  min="0"
                                  max="20"
                                  value={val}
                                  onChange={(e) => handleCellChange(cls.id, lessonKey, e.target.value)}
                                  className={`w-10 text-center font-mono text-xs bg-transparent focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#00529C] rounded ${
                                    isDeducted ? 'text-red-700 font-extrabold' : 'font-bold'
                                  }`}
                                />
                              ) : (
                                <span className={`font-mono text-xs ${isDeducted ? 'text-red-700 font-extrabold' : 'font-bold'}`}>
                                  {val !== '' ? val : '--'}
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </React.Fragment>
                ))}
              </tbody>

              {/* SUMMARY ROWS AT BOTTOM */}
              <tfoot className="sticky bottom-0 z-20 font-bold font-mono">
                {/* Row 1: Số tiết */}
                <tr className="bg-slate-200 text-slate-900 border-t-2 border-slate-400">
                  <td colSpan={2} className="py-2 px-2 text-left text-xs sticky left-0 bg-slate-200 z-30 border-r border-slate-400">
                    Số tiết:
                  </td>
                  {sortedClasses.map((cls) => {
                    const stats = getClassStats(cls.id);
                    return (
                      <td key={cls.id} className="py-2 px-1 border-r border-slate-300 text-center text-xs font-bold text-slate-900">
                        {stats.taughtCount}
                      </td>
                    );
                  })}
                </tr>

                {/* Row 2: Điểm trừ */}
                <tr className="bg-red-100 text-red-900 border-t border-red-300">
                  <td colSpan={2} className="py-2 px-2 text-left text-xs sticky left-0 bg-red-100 z-30 border-r border-red-300">
                    Điểm trừ:
                  </td>
                  {sortedClasses.map((cls) => {
                    const stats = getClassStats(cls.id);
                    return (
                      <td key={cls.id} className="py-2 px-1 border-r border-red-200 text-center text-xs font-bold text-red-800">
                        {stats.totalDeductions}
                      </td>
                    );
                  })}
                </tr>

                {/* Row 3: Điểm SĐB quy đổi */}
                <tr className="bg-[#00529C] text-white border-t border-blue-900">
                  <td colSpan={2} className="py-2.5 px-2 text-left text-xs sticky left-0 bg-[#00529C] z-30 border-r border-blue-900">
                    Điểm SĐB:
                  </td>
                  {sortedClasses.map((cls) => {
                    const stats = getClassStats(cls.id);
                    return (
                      <td key={cls.id} className="py-2.5 px-1 border-r border-blue-900 text-center text-xs font-bold text-amber-300 font-mono">
                        {stats.finalScore.toFixed(3)}
                      </td>
                    );
                  })}
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-500 font-sans">
              * Quy đổi: <strong>Điểm SĐB = (20 * Số tiết đã học - Tổng điểm trừ) / Số tiết đã học</strong>
            </span>
            {hasSdbPerm && isEditing && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl text-xs font-bold transition-colors cursor-pointer border border-slate-200 flex items-center gap-1.5"
                >
                  <X className="w-4 h-4 text-slate-500" />
                  <span>Hủy bỏ</span>
                </button>
                <button
                  type="button"
                  onClick={handleSaveAll}
                  disabled={saving}
                  className="px-6 py-2.5 bg-[#00529C] hover:bg-[#003E78] text-white rounded-2xl text-xs font-bold flex items-center gap-2 shadow-xs cursor-pointer active:scale-95 transition-all"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'Đang lưu...' : 'Lưu'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Xác nhận xóa tất cả điểm SĐB */}
      {showConfirmClearAll && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-5">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-rose-100 flex items-center justify-center shrink-0">
                <Trash2 className="w-6 h-6 text-rose-600" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Xác nhận xóa tất cả điểm</h3>
                <p className="text-xs text-slate-500 font-medium">Bảng điểm tổng hợp SĐB - Tuần {selectedWeek}</p>
              </div>
            </div>

            <div className="bg-rose-50/80 border border-rose-200 rounded-2xl p-4 text-xs text-rose-900 space-y-2">
              <p className="font-semibold">
                Bạn có chắc chắn muốn xóa trống toàn bộ điểm Sổ đầu bài của {sortedClasses.length} Chi đoàn trong Tuần {selectedWeek}?
              </p>
              <p className="text-rose-700 leading-relaxed">
                Tất cả các tiết học (sáng và chiều) sẽ được chuyển về trạng thái trống (chưa nhập điểm).
              </p>
              <div className="pt-2 text-[11px] text-slate-600 border-t border-rose-200/70 font-medium">
                * Dữ liệu chỉ được cập nhật trên hệ thống sau khi bạn bấm nút <strong>"Lưu tất cả dữ liệu điểm SĐB"</strong>. Bạn có thể bấm <strong>"Hủy bỏ"</strong> để hoàn tác lại.
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowConfirmClearAll(false)}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl text-xs font-bold transition-colors cursor-pointer"
              >
                Đóng / Giữ lại
              </button>
              <button
                type="button"
                id="btn-confirm-execute-clear-all"
                onClick={handleConfirmClearAll}
                className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-2xl text-xs font-bold transition-all shadow-xs cursor-pointer active:scale-95 flex items-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                <span>Xác nhận xóa tất cả</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

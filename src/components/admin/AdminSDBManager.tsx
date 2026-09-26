import React, { useState, useEffect, useMemo } from 'react';
import { Save, CheckCircle2, AlertCircle, RefreshCw, Layers, Grid, Table, Check, Sparkles, Trash2, Lock } from 'lucide-react';
import { ClassItem, SDBScore, WeekInfo } from '../../types';
import { apiSaveSDBScoresBatch } from '../../services/api';

interface AdminSDBManagerProps {
  token: string;
  selectedWeek: number;
  weeks?: WeekInfo[];
  classes: ClassItem[];
  sdbScores: SDBScore[];
  onRefreshData: (updatedStore?: any) => void;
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

export const AdminSDBManager: React.FC<AdminSDBManagerProps> = ({
  token,
  selectedWeek,
  weeks = [],
  classes,
  sdbScores,
  onRefreshData,
}) => {
  const isWeekLocked = weeks.find((w) => w.weekNumber === selectedWeek)?.isLocked === true;

  // Selected class for single-class view
  const [selectedClassId, setSelectedClassId] = useState<string>(classes[0]?.id || '10A1');
  // View mode: 'CLASS' or 'MATRIX'
  const [viewMode, setViewMode] = useState<'CLASS' | 'MATRIX'>('CLASS');

  // Matrix state: classId -> lessonKey -> scoreString
  const [matrixData, setMatrixData] = useState<Record<string, Record<string, string>>>({});
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Sorted classes in natural order (10A1 -> 10A7, 11A1 -> 11A8, 12A1 -> 12A8)
  const sortedClasses = useMemo(() => {
    return [...classes].sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
    );
  }, [classes]);

  // Initialize matrix from sdbScores or defaults
  useEffect(() => {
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
            // Default 2 afternoon periods taught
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
  }, [classes, sdbScores, selectedWeek]);

  // Handle cell change with strict validation 0..20
  const handleCellChange = (clsId: string, lessonKey: string, value: string) => {
    // Allow empty string for untaught class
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
      if (num < 0 || num > 20) return; // ignore out-of-range values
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
    setMatrixData((prev) => ({ ...prev, [clsId]: {} }));
  };

  // Fill all 24 classes with default 20s
  const fillAllWith20 = () => {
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
    if (isWeekLocked) {
      setMsg({ type: 'error', text: `Tuần ${selectedWeek} đã bị khóa. Không thể lưu điểm SĐB.` });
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
    <div className="space-y-6">
      {/* Locked warning banner */}
      {isWeekLocked && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-center gap-3 text-xs font-bold text-amber-800">
          <Lock className="w-5 h-5 text-amber-600 shrink-0" />
          <div>
            <div>Tuần {selectedWeek} đã bị KHÓA trong Quản lý tuần học.</div>
            <div className="text-[11px] font-normal text-amber-700 mt-0.5">Không thể sửa hoặc lưu điểm Sổ đầu bài cho tuần này.</div>
          </div>
        </div>
      )}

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

      {/* Top Controls Bar */}
      <div className={`bg-white p-5 rounded-3xl shadow-xs border border-blue-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${isWeekLocked ? 'opacity-80' : ''}`}>
        <div>
          <h3 className="text-slate-900 text-base font-bold flex items-center gap-2">
            <Layers className="w-5 h-5 text-[#00529C]" />
            <span>NHẬP ĐIỂM SỔ ĐẦU BÀI (SĐB) TUẦN {selectedWeek}</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Nhập số điểm từng tiết từ 0 đến 20. Ô để trống là tiết không học và không tính vào tổng tiết.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Mode Switcher */}
          <div className="bg-slate-100 p-1 rounded-xl border border-slate-200 flex items-center gap-1">
            <button
              type="button"
              onClick={() => setViewMode('CLASS')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                viewMode === 'CLASS' ? 'bg-white text-[#00529C] shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              <span>XEM THEO LỚP</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('MATRIX')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                viewMode === 'MATRIX' ? 'bg-white text-[#00529C] shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Table className="w-3.5 h-3.5" />
              <span>TỔNG HỢP</span>
            </button>
          </div>

          <button
            type="button"
            disabled={isWeekLocked}
            onClick={fillAllWith20}
            className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors border border-slate-200 flex items-center gap-1 ${
              isWeekLocked
                ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-600" />
            <span>Điền 20đ chuẩn tất cả lớp</span>
          </button>

          <button
            type="button"
            disabled={saving || isWeekLocked}
            onClick={handleSaveAll}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs transition-all ${
              isWeekLocked
                ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                : 'bg-[#00529C] hover:bg-[#003E78] text-white cursor-pointer active:scale-95'
            }`}
          >
            {isWeekLocked ? <Lock className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            <span>{isWeekLocked ? 'Tuần Đã Khóa' : saving ? 'Đang lưu...' : 'Lưu Điểm SĐB Tất Cả Lớp'}</span>
          </button>
        </div>
      </div>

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
                <span className="text-xl font-bold text-slate-900">Chi Đoàn {selectedClassId}</span>
                <span className="px-2.5 py-0.5 bg-slate-100 text-slate-700 border border-slate-200 rounded-full text-xs font-bold font-mono">
                  Khối {classes.find((c) => c.id === selectedClassId)?.grade}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Bảng ghi chép điểm số chi tiết từng tiết học theo Sổ Đầu Bài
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
                <div className="text-[10px] text-[#00529C] font-bold uppercase">Điểm SĐB Quy Đổi</div>
                <div className="text-xl font-bold text-[#00529C] font-mono">
                  {selectedClassStats.finalScore.toFixed(3)}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => fillClassWith20(selectedClassId)}
                  className="px-3 py-1.5 bg-[#f5f5f0] hover:bg-[#e8e8e2] text-stone-700 rounded-xl text-xs font-semibold cursor-pointer border border-[#e5e5df] flex items-center justify-center gap-1"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                  <span>Điền 20đ tất cả tiết</span>
                </button>
                <button
                  type="button"
                  onClick={() => clearClassLessons(selectedClassId)}
                  className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-600 rounded-xl text-xs font-medium cursor-pointer border border-stone-200 flex items-center justify-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5 text-stone-500" />
                  <span>Xóa trống</span>
                </button>
              </div>
            </div>
          </div>

          {/* Detailed Input Grid for Selected Class */}
          <div className="bg-white rounded-3xl shadow-xs border border-blue-100 overflow-hidden">
            <div className="p-4 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-900 font-mono">
              CHI TIẾT ĐIỂM SỔ ĐẦU BÀI - CHI ĐOÀN {selectedClassId} (TUẦN {selectedWeek})
            </div>

            <div className="p-6 space-y-6">
              {/* BUỔI SÁNG */}
              <div className="space-y-2">
                <div className="bg-[#00386E] text-white px-4 py-2 rounded-xl text-xs font-bold tracking-wide uppercase flex items-center justify-between">
                  <span>BUỔI SÁNG (Tiết 1 - Tiết 5)</span>
                  <span className="text-[10px] text-blue-100 font-normal font-sans">Nhập điểm từ 0 đến 20</span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-center text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#f5f5f0] text-stone-700 font-bold border-b border-[#e5e5df]">
                        <th className="py-2.5 px-3 text-left w-36">Thứ / Tiết</th>
                        {MORNING_PERIODS.map((p) => (
                          <th key={p} className="py-2.5 px-3 border-l border-[#e5e5df]">
                            Tiết {p}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e5e5df]">
                      {SDB_DAYS.map((day) => (
                        <tr key={day.id} className="hover:bg-[#fcfcf9]">
                          <td className="py-3 px-4 font-bold text-left text-stone-800 bg-[#f9f9f6]">
                            {day.label}
                          </td>
                          {MORNING_PERIODS.map((p) => {
                            const lessonKey = getLessonKey('morning', day.id, p);
                            const val = matrixData[selectedClassId]?.[lessonKey] ?? '';
                            const numVal = parseFloat(val);
                            const isDeducted = !isNaN(numVal) && numVal < 20 && val !== '';

                            return (
                              <td key={p} className="py-2 px-2 border-l border-[#e5e5df]">
                                <div className="flex flex-col items-center gap-0.5">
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
                                    className={`w-16 h-9 text-center font-mono font-bold text-sm rounded-xl border transition-all focus:outline-none ${
                                      isDeducted
                                        ? 'bg-amber-50 border-amber-400 text-amber-900 ring-2 ring-amber-400/20'
                                        : val !== ''
                                        ? 'bg-white border-[#e5e5df] text-[#5A5A40] focus:border-[#5A5A40]'
                                        : 'bg-[#f5f5f0]/50 border-[#e5e5df] text-stone-400'
                                    }`}
                                  />
                                  {isDeducted && (
                                    <span className="text-[10px] font-mono font-bold text-amber-700">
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
                  <span className="text-[10px] text-blue-100 font-normal font-sans">Nhập điểm từ 0 đến 20</span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-center text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#f5f5f0] text-stone-700 font-bold border-b border-[#e5e5df]">
                        <th className="py-2.5 px-3 text-left w-36">Thứ / Tiết</th>
                        {AFTERNOON_PERIODS.map((p) => (
                          <th key={p} className="py-2.5 px-3 border-l border-[#e5e5df]">
                            Tiết {p}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e5e5df]">
                      {SDB_DAYS.map((day) => (
                        <tr key={day.id} className="hover:bg-[#fcfcf9]">
                          <td className="py-3 px-4 font-bold text-left text-stone-800 bg-[#f9f9f6]">
                            {day.label}
                          </td>
                          {AFTERNOON_PERIODS.map((p) => {
                            const lessonKey = getLessonKey('afternoon', day.id, p);
                            const val = matrixData[selectedClassId]?.[lessonKey] ?? '';
                            const numVal = parseFloat(val);
                            const isDeducted = !isNaN(numVal) && numVal < 20 && val !== '';

                            return (
                              <td key={p} className="py-2 px-2 border-l border-[#e5e5df]">
                                <div className="flex flex-col items-center gap-0.5">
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
                                    className={`w-16 h-9 text-center font-mono font-bold text-sm rounded-xl border transition-all focus:outline-none ${
                                      isDeducted
                                        ? 'bg-amber-50 border-amber-400 text-amber-900 ring-2 ring-amber-400/20'
                                        : val !== ''
                                        ? 'bg-white border-[#e5e5df] text-[#5A5A40] focus:border-[#5A5A40]'
                                        : 'bg-[#f5f5f0]/50 border-[#e5e5df] text-stone-400'
                                    }`}
                                  />
                                  {isDeducted && (
                                    <span className="text-[10px] font-mono font-bold text-amber-700">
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

            <div className="p-4 bg-[#fcfcf9] border-t border-[#e5e5df] flex justify-end">
              <button
                type="button"
                onClick={handleSaveAll}
                disabled={saving}
                className="px-6 py-2.5 bg-[#5A5A40] hover:bg-[#4a4a34] text-white rounded-2xl text-xs font-bold flex items-center gap-2 shadow-xs cursor-pointer active:scale-95 transition-all"
              >
                <Save className="w-4 h-4" />
                <span>Lưu Điểm SĐB Chi Đoàn {selectedClassId}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIEW MODE 2: FULL 24-CLASS MATRIX VIEW (MATCHING ATTACHED IMAGE) */}
      {viewMode === 'MATRIX' && (
        <div className="bg-white rounded-3xl shadow-xs border border-blue-100 overflow-hidden space-y-0">
          <div className="p-4 bg-[#00386E] text-white font-bold text-xs flex items-center justify-between">
            <span className="font-mono">BẢNG TỔNG HỢP ĐIỂM SỔ ĐẦU BÀI CÁC CHI ĐOÀN TUẦN {selectedWeek}</span>
            <span className="text-[10px] text-blue-100 font-sans font-normal">
              Dùng thanh cuộn ngang để xem đủ 24 lớp. Nhập số từ 0 đến 20 vào từng ô.
            </span>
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
                      <tr key={`m_${day.id}_${p}`} className="border-b border-stone-200 hover:bg-slate-50">
                        {idx === 0 && (
                          <td
                            rowSpan={5}
                            className="py-2 px-2 font-bold text-center bg-stone-100 text-stone-800 border-r border-stone-300 sticky left-0 z-10 text-[11px] align-middle"
                          >
                            {day.label}
                          </td>
                        )}
                        <td className="py-1 px-1 font-bold text-red-700 bg-red-50/40 border-r border-stone-300 sticky left-24 z-10 font-mono">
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
                              className={`py-1 px-1 border-r border-stone-200 ${
                                isDeducted
                                  ? 'bg-amber-100/80 text-amber-900'
                                  : val !== ''
                                  ? 'bg-sky-50/50 text-slate-800'
                                  : 'bg-stone-50/30'
                              }`}
                            >
                              <input
                                type="number"
                                inputMode="decimal"
                                step="any"
                                min="0"
                                max="20"
                                value={val}
                                onChange={(e) => handleCellChange(cls.id, lessonKey, e.target.value)}
                                className="w-10 text-center font-mono font-bold text-xs bg-transparent focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#5A5A40] rounded"
                              />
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
                      <tr key={`a_${day.id}_${p}`} className="border-b border-stone-200 hover:bg-slate-50">
                        {idx === 0 && (
                          <td
                            rowSpan={4}
                            className="py-2 px-2 font-bold text-center bg-stone-100 text-stone-800 border-r border-stone-300 sticky left-0 z-10 text-[11px] align-middle"
                          >
                            {day.label}
                          </td>
                        )}
                        <td className="py-1 px-1 font-bold text-red-700 bg-red-50/40 border-r border-stone-300 sticky left-24 z-10 font-mono">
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
                              className={`py-1 px-1 border-r border-stone-200 ${
                                isDeducted
                                  ? 'bg-amber-100/80 text-amber-900'
                                  : val !== ''
                                  ? 'bg-sky-50/50 text-slate-800'
                                  : 'bg-stone-50/30'
                              }`}
                            >
                              <input
                                type="number"
                                inputMode="decimal"
                                step="any"
                                min="0"
                                max="20"
                                value={val}
                                onChange={(e) => handleCellChange(cls.id, lessonKey, e.target.value)}
                                className="w-10 text-center font-mono font-bold text-xs bg-transparent focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#5A5A40] rounded"
                              />
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </React.Fragment>
                ))}
              </tbody>

              {/* SUMMARY ROWS AT BOTTOM (EXACTLY MATCHING ATTACHED IMAGE) */}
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

          <div className="p-4 bg-[#fcfcf9] border-t border-[#e5e5df] flex items-center justify-between">
            <span className="text-xs text-stone-500 font-sans">
              * Hệ thống tự động tính: <strong>Điểm SĐB = 20 - (Tổng điểm trừ / Số tiết đã học)</strong>
            </span>
            <button
              type="button"
              onClick={handleSaveAll}
              disabled={saving}
              className="px-6 py-2.5 bg-[#5A5A40] hover:bg-[#4a4a34] text-white rounded-2xl text-xs font-bold flex items-center gap-2 shadow-xs cursor-pointer active:scale-95 transition-all"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Đang lưu...' : 'Lưu Tất Cả Dữ Liệu Ma Trận SĐB'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

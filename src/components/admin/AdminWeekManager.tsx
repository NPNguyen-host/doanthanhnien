import React, { useState, useEffect, useMemo } from 'react';
import { Plus, Lock, Unlock, CheckCircle2, AlertCircle, Trash2, Calendar, Flag, BookOpen, ShieldCheck, PowerOff, Power } from 'lucide-react';
import { WeekInfo, ClassItem, isWeekFlagLocked, isWeekSelfStudyLocked, isWeekBothLocked, isWeekSelfStudyDisabled } from '../../types';
import { apiSaveWeek, apiDeleteWeek } from '../../services/api';

interface AdminWeekManagerProps {
  token: string;
  weeks: WeekInfo[];
  classes: ClassItem[];
  onRefreshData: (updatedStore?: any) => void;
}

export const AdminWeekManager: React.FC<AdminWeekManagerProps> = ({
  token,
  weeks,
  classes,
  onRefreshData,
}) => {
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const sortedClasses = useMemo(() => {
    return [...classes].sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
    );
  }, [classes]);

  // New Week Form
  const nextWeekNum = (weeks[0]?.weekNumber || 0) + 1;
  const [weekNum, setWeekNum] = useState<number>(nextWeekNum);
  const [startDate, setStartDate] = useState<string>('05/09/2025');
  const [endDate, setEndDate] = useState<string>('11/09/2025');
  const [reportDate, setReportDate] = useState<string>('13/09/2025');
  const [dutyClass1, setDutyClass1] = useState<string>(classes[0]?.id || '10A1');
  const [dutyClass2, setDutyClass2] = useState<string>(classes[1]?.id || '11A1');
  const [teacher1, setTeacher1] = useState<string>('');
  const [teacher2, setTeacher2] = useState<string>('');
  const [initialFlagLocked, setInitialFlagLocked] = useState<boolean>(false);
  const [initialSelfStudyLocked, setInitialSelfStudyLocked] = useState<boolean>(false);

  // Cập nhật số thứ tự tuần kế tiếp khi danh sách tuần thay đổi
  useEffect(() => {
    const nextNum = (weeks[0]?.weekNumber || 0) + 1;
    setWeekNum(nextNum);
  }, [weeks]);

  // Tự động lấy GVCN cho Lớp Trực 1
  useEffect(() => {
    if (dutyClass1 && classes.length > 0) {
      const cls = classes.find((c) => c.id === dutyClass1);
      if (cls?.homeroomTeacher) {
        setTeacher1(cls.homeroomTeacher);
      }
    }
  }, [dutyClass1, classes]);

  // Tự động lấy GVCN cho Lớp Trực 2
  useEffect(() => {
    if (dutyClass2 && classes.length > 0) {
      const cls = classes.find((c) => c.id === dutyClass2);
      if (cls?.homeroomTeacher) {
        setTeacher2(cls.homeroomTeacher);
      }
    }
  }, [dutyClass2, classes]);

  const handleCreateWeek = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      const cls1 = classes.find((c) => c.id === dutyClass1);
      const cls2 = classes.find((c) => c.id === dutyClass2);
      const autoTeachers = [cls1?.homeroomTeacher, cls2?.homeroomTeacher].filter(
        Boolean
      ) as string[];

      const weekInfo: WeekInfo = {
        weekNumber: weekNum,
        startDate,
        endDate,
        reportDate,
        dutyClasses: [dutyClass1, dutyClass2],
        dutyTeachers: autoTeachers.length > 0 ? autoTeachers : [teacher1, teacher2].filter(Boolean),
        deputyHead: 'Phó Trưởng ban',
        unionSecretary: 'Phan Hữu Hạnh',
        isFlagLocked: initialFlagLocked,
        isSelfStudyLocked: initialSelfStudyLocked,
        isLocked: initialFlagLocked && initialSelfStudyLocked,
      };

      const updated = await apiSaveWeek(weekInfo, token);
      onRefreshData(updated);
      setMsg({ type: 'success', text: `Đã khởi tạo/cập nhật thành công Tuần ${weekNum}!` });
      setWeekNum(weekNum + 1);
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Không thể lưu tuần mới' });
    }
  };

  const toggleFlagLock = async (w: WeekInfo) => {
    try {
      const currentFlagLocked = isWeekFlagLocked(w);
      const newFlagLocked = !currentFlagLocked;
      const currentSelfStudyLocked = isWeekSelfStudyLocked(w);
      const updatedWeek: WeekInfo = {
        ...w,
        isFlagLocked: newFlagLocked,
        isSelfStudyLocked: currentSelfStudyLocked,
        isLocked: newFlagLocked && currentSelfStudyLocked,
      };
      const updated = await apiSaveWeek(updatedWeek, token);
      onRefreshData(updated);
      setMsg({
        type: 'success',
        text: `Đã ${newFlagLocked ? 'khóa' : 'mở khóa'} điểm thi đua Dưới Cờ Tuần ${w.weekNumber}!`,
      });
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Không thể thay đổi trạng thái khóa điểm dưới cờ' });
    }
  };

  const toggleSelfStudyLock = async (w: WeekInfo) => {
    try {
      const currentSelfStudyLocked = isWeekSelfStudyLocked(w);
      const newSelfStudyLocked = !currentSelfStudyLocked;
      const currentFlagLocked = isWeekFlagLocked(w);
      const updatedWeek: WeekInfo = {
        ...w,
        isFlagLocked: currentFlagLocked,
        isSelfStudyLocked: newSelfStudyLocked,
        isLocked: currentFlagLocked && newSelfStudyLocked,
      };
      const updated = await apiSaveWeek(updatedWeek, token);
      onRefreshData(updated);
      setMsg({
        type: 'success',
        text: `Đã ${newSelfStudyLocked ? 'khóa' : 'mở khóa'} điểm thi đua Tự Học Tuần ${w.weekNumber}!`,
      });
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Không thể thay đổi trạng thái khóa điểm tự học' });
    }
  };

  const toggleSelfStudyDisabled = async (w: WeekInfo) => {
    try {
      const currentDisabled = isWeekSelfStudyDisabled(w);
      const newDisabled = !currentDisabled;
      const updatedWeek: WeekInfo = {
        ...w,
        isSelfStudyDisabled: newDisabled,
      };
      const updated = await apiSaveWeek(updatedWeek, token);
      onRefreshData(updated);
      setMsg({
        type: 'success',
        text: `Đã ${newDisabled ? 'tắt' : 'bật lại'} tính điểm thi đua Tự Học Tuần ${w.weekNumber}!`,
      });
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Không thể thay đổi trạng thái tự học của tuần' });
    }
  };

  const toggleBothLocks = async (w: WeekInfo) => {
    try {
      const isBoth = isWeekBothLocked(w);
      const targetState = !isBoth;
      const updatedWeek: WeekInfo = {
        ...w,
        isFlagLocked: targetState,
        isSelfStudyLocked: targetState,
        isLocked: targetState,
      };
      const updated = await apiSaveWeek(updatedWeek, token);
      onRefreshData(updated);
      setMsg({
        type: 'success',
        text: `Đã ${targetState ? 'khóa toàn bộ' : 'mở khóa toàn bộ'} cả 2 loại điểm Tuần ${w.weekNumber}!`,
      });
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Không thể thay đổi trạng thái tuần' });
    }
  };

  const handleDeleteWeek = async (weekNumber: number) => {
    const confirmed = window.confirm(
      `XÁC NHẬN XÓA TUẦN ${weekNumber} & RÀNG BUỘC TOÀN VẸN DỮ LIỆU:\n\n` +
      `Bạn có chắc chắn muốn xóa Tuần ${weekNumber}?\n\n` +
      `⚠️ LƯU Ý QUAN TRỌNG: Hệ thống áp dụng ràng buộc xóa toàn bộ dữ liệu của Tuần ${weekNumber}:\n` +
      `  • Tất cả điểm Sổ đầu bài của các lớp trong Tuần ${weekNumber}\n` +
      `  • Tất cả biên bản Vi phạm nề nếp của các lớp trong Tuần ${weekNumber}\n` +
      `  • Tất cả điểm Thi đua tự học của các lớp trong Tuần ${weekNumber}\n\n` +
      `Toàn bộ dữ liệu của tuần này sẽ bị XÓA HOÀN TOÀN khỏi hệ thống và không còn lưu lại trên Bảng xếp hạng cũng như Thống kê thi đua.\n\n` +
      `Bấm OK để đồng ý xóa tuần và toàn bộ dữ liệu liên quan.`
    );
    if (!confirmed) return;
    try {
      const updated = await apiDeleteWeek(weekNumber, token);
      onRefreshData(updated);
      setMsg({ 
        type: 'success', 
        text: `Đã xóa Tuần ${weekNumber} và toàn bộ dữ liệu phát sinh (Sổ đầu bài, Vi phạm nề nếp, Điểm tự học) thành công!` 
      });
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Không thể xóa tuần học' });
    }
  };

  return (
    <div className="space-y-6">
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

      {/* Guidance Card for 2 Locks */}
      <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-3xl p-5 text-xs text-blue-950">
        <div className="flex items-start gap-3">
          <div className="p-2 bg-[#00529C] text-white rounded-xl shadow-xs shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h4 className="font-bold text-sm text-[#00529C]">Quy tắc Quản lý Tuần & Khóa tuần độc lập</h4>
            <p className="text-slate-700 leading-relaxed">
              • <strong>Khóa Điểm Thi Đua Dưới Cờ (🚩):</strong> Khi bật khóa, sẽ khóa toàn bộ nhập liệu Sổ đầu bài, Sổ vi phạm nề nếp. Đồng thời, Báo cáo trực tuần và Bảng xếp hạng Thi đua dưới cờ sẽ được chính thức hiển thị.<br />
              • <strong>Khóa Điểm Thi Đua Tự Học (📖):</strong> Khi bật khóa, sẽ khóa toàn bộ bảng chấm điểm tự học tuần. Bảng xếp hạng Thi đua tự học sẽ được chính thức công bố.<br />
              • <strong>Biểu tượng ổ khóa trên thanh Header:</strong> Chỉ xuất hiện khi <strong>CẢ HAI</strong> loại điểm đều đã được khóa an toàn.<br />
              • <strong>Ràng buộc xóa tuần:</strong> Khi xóa một tuần học trong danh sách, toàn bộ dữ liệu phát sinh của tuần đó (Sổ đầu bài, Vi phạm nề nếp, Điểm tự học) sẽ tự động bị xóa sạch đồng thời để bảo đảm không tồn tại dữ liệu rác hay mồ côi trong thống kê thi đua.
            </p>
          </div>
        </div>
      </div>

      {/* Create New Week Form */}
      <div className="bg-white p-6 rounded-3xl shadow-xs border border-blue-100">
        <h3 className="text-slate-900 text-sm font-bold mb-4 flex items-center gap-2">
          <Calendar className="w-5 h-5 text-[#00529C]" />
          <span>QUẢN LÝ & TẠO MỚI TUẦN HỌC THI ĐUA</span>
        </h3>

        <form onSubmit={handleCreateWeek} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">Số tuần học</label>
            <input
              type="number"
              required
              min="1"
              max="52"
              value={weekNum}
              onChange={(e) => setWeekNum(parseInt(e.target.value) || 1)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold font-mono text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">Ngày bắt đầu</label>
            <input
              type="text"
              required
              placeholder="17/04/2026"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">Ngày kết thúc</label>
            <input
              type="text"
              required
              placeholder="23/04/2026"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">Ngày báo cáo</label>
            <input
              type="text"
              required
              placeholder="25/04/2026"
              value={reportDate}
              onChange={(e) => setReportDate(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">Lớp trực 1</label>
            <select
              value={dutyClass1}
              onChange={(e) => setDutyClass1(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold font-mono text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
            >
              {sortedClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">Lớp trực 2</label>
            <select
              value={dutyClass2}
              onChange={(e) => setDutyClass2(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold font-mono text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
            >
              {sortedClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={initialFlagLocked}
                  onChange={(e) => setInitialFlagLocked(e.target.checked)}
                  className="rounded text-[#00529C] focus:ring-[#00529C]"
                />
                <span className="font-semibold text-slate-700">Khóa điểm Dưới cờ</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={initialSelfStudyLocked}
                  onChange={(e) => setInitialSelfStudyLocked(e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-600"
                />
                <span className="font-semibold text-slate-700">Khóa điểm Tự học</span>
              </label>
            </div>

            <button
              type="submit"
              className="w-full sm:w-auto bg-[#00529C] hover:bg-[#003E78] text-white font-bold text-xs py-2.5 px-6 rounded-xl shadow-xs cursor-pointer transition-all flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Lưu tuần học</span>
            </button>
          </div>
        </form>
      </div>

      {/* List of Weeks Table */}
      <div className="bg-white rounded-3xl shadow-xs border border-blue-100 overflow-hidden">
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 font-bold text-xs text-slate-900 flex items-center justify-between">
          <span className="font-mono">DANH SÁCH TẤT CẢ TUẦN HỌC & TRẠNG THÁI KHÓA ĐỘC LẬP</span>
          <span className="text-[11px] text-slate-500 font-normal">
            Tổng cộng: <strong className="font-mono">{weeks.length}</strong> tuần
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#f5f5f0] text-stone-600 font-bold border-b border-[#e5e5df] uppercase text-[11px]">
                <th className="py-3 px-4 text-center">Tuần</th>
                <th className="py-3 px-4">Thời gian</th>
                <th className="py-3 px-4">Lớp & GVCN trực</th>
                <th className="py-3 px-4 text-center">Thi đua Dưới Cờ</th>
                <th className="py-3 px-4 text-center">Thi đua Tự Học</th>
                <th className="py-3 px-4 text-center">Trạng thái</th>
                <th className="py-3 px-4 text-center w-36">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 font-medium">
              {weeks.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400 font-medium italic">
                    Chưa có tuần học nào trong hệ thống. Hãy điền biểu mẫu phía trên để bắt đầu thêm Tuần 1.
                  </td>
                </tr>
              ) : (
                weeks.map((w) => {
                  const flagLocked = isWeekFlagLocked(w);
                  const selfStudyLocked = isWeekSelfStudyLocked(w);
                  const bothLocked = isWeekBothLocked(w);

                  return (
                    <tr key={w.weekNumber} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3.5 px-4 text-center font-bold font-mono text-[#00529C] text-sm">
                        Tuần {w.weekNumber}
                      </td>
                      <td className="py-3.5 px-4 text-stone-700 font-mono">
                        <div>{w.startDate} - {w.endDate}</div>
                        <div className="text-[10px] text-slate-400">Báo cáo: {w.reportDate || 'N/A'}</div>
                      </td>
                      <td className="py-3.5 px-4 text-stone-800">
                        <div className="font-bold text-[#1a1a1a]">{(w.dutyClasses || []).join(' & ')}</div>
                        <div className="text-[11px] text-stone-500">{(w.dutyTeachers || []).join(', ')}</div>
                      </td>
                      
                      {/* Cột Khóa Điểm Dưới Cờ */}
                      <td className="py-3.5 px-4 text-center">
                        <div className="inline-flex flex-col items-center gap-1">
                          <button
                            type="button"
                            onClick={() => toggleFlagLock(w)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-all border shadow-2xs ${
                              flagLocked
                                ? 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                            }`}
                            title={flagLocked ? 'Bấm để Mở khóa điểm Dưới cờ' : 'Bấm để Khóa điểm Dưới cờ'}
                          >
                            {flagLocked ? <Lock className="w-3.5 h-3.5 text-red-600" /> : <Unlock className="w-3.5 h-3.5 text-emerald-600" />}
                            <span>{flagLocked ? 'Đã khoá' : 'Đang mở'}</span>
                          </button>
                        </div>
                      </td>

                      {/* Cột Khóa Điểm Tự Học */}
                      <td className="py-3.5 px-4 text-center">
                        <div className="inline-flex flex-col items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => toggleSelfStudyLock(w)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-all border shadow-2xs ${
                              selfStudyLocked
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                            }`}
                            title={selfStudyLocked ? 'Bấm để Mở khóa điểm Tự học' : 'Bấm để Khóa điểm Tự học'}
                          >
                            {selfStudyLocked ? <Lock className="w-3.5 h-3.5 text-indigo-600" /> : <Unlock className="w-3.5 h-3.5 text-emerald-600" />}
                            <span>{selfStudyLocked ? 'Đã khoá' : 'Đang mở'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleSelfStudyDisabled(w)}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition-all border ${
                              w.isSelfStudyDisabled
                                ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                            }`}
                            title={w.isSelfStudyDisabled ? 'Bấm để Bật lại thi đua tự học của tuần' : 'Bấm để Tắt tính điểm thi đua tự học của tuần'}
                          >
                            {w.isSelfStudyDisabled ? (
                              <>
                                <PowerOff className="w-3 h-3 text-rose-600" />
                                <span>Đã tắt thi đua</span>
                              </>
                            ) : (
                              <>
                                <Power className="w-3 h-3 text-slate-500" />
                                <span>Bật thi đua</span>
                              </>
                            )}
                          </button>
                        </div>
                      </td>

                      {/* Cột Trạng Thái Tổng */}
                      <td className="py-3.5 px-4 text-center">
                        {bothLocked ? (
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-purple-100 text-purple-900 border border-purple-200 inline-flex items-center gap-1">
                            <Lock className="w-3 h-3 text-purple-700" /> Khóa toàn bộ
                          </span>
                        ) : flagLocked || selfStudyLocked ? (
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-200 inline-flex items-center gap-1">
                            <AlertCircle className="w-3 h-3 text-amber-700" /> Khóa 1 phần
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            Mở toàn bộ
                          </span>
                        )}
                      </td>

                      {/* Cột Thao Tác */}
                      <td className="py-3.5 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => toggleBothLocks(w)}
                            className={`p-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors border ${
                              bothLocked
                                ? 'text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                                : 'text-purple-700 bg-purple-50 border-purple-200 hover:bg-purple-100'
                            }`}
                            title={bothLocked ? 'Mở khóa cả 2 loại điểm' : 'Khóa nhanh cả 2 loại điểm'}
                          >
                            {bothLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteWeek(w.weekNumber)}
                            className="p-1.5 text-red-600 hover:text-red-800 hover:bg-red-50 rounded-lg cursor-pointer transition-colors border border-transparent hover:border-red-200"
                            title="Xóa tuần học"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

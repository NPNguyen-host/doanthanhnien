import React, { useState, useEffect, useMemo } from 'react';
import { Plus, Edit2, Trash2, Save, CheckCircle2, AlertCircle, Users, User, ShieldAlert, FileSpreadsheet, Lock, X } from 'lucide-react';
import { InfractionRecord, ClassItem, InfractionCategory, WeekInfo } from '../../types';
import { apiAddInfraction, apiUpdateInfraction, apiDeleteInfraction } from '../../services/api';
import { ExcelInfractionImporter } from './ExcelInfractionImporter';

interface AdminInfractionsManagerProps {
  token: string;
  selectedWeek: number;
  weeks: WeekInfo[];
  classes: ClassItem[];
  categories: InfractionCategory[];
  infractions: InfractionRecord[];
  onRefreshData: (updatedStore?: any) => void;
}

export const AdminInfractionsManager: React.FC<AdminInfractionsManagerProps> = ({
  token,
  selectedWeek,
  weeks,
  classes,
  categories,
  infractions,
  onRefreshData,
}) => {
  const currentWeekInfractions = infractions.filter((inf) => inf.week === selectedWeek);
  const isWeekLocked = weeks.find((w) => w.weekNumber === selectedWeek)?.isLocked === true;

  // Form State
  const [classId, setClassId] = useState<string>(classes[0]?.id || '10A1');
  const [isCollective, setIsCollective] = useState<boolean>(false);
  const [studentName, setStudentName] = useState<string>('');
  const [customStudentName, setCustomStudentName] = useState<string>('');
  const [date, setDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [categoryId, setCategoryId] = useState<string>(categories[0]?.id || 'DI_TRE');
  const [note, setNote] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isExcelOpen, setIsExcelOpen] = useState(false);

  // Editing State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<InfractionRecord | null>(null);
  const [editClassId, setEditClassId] = useState<string>(classes[0]?.id || '10A1');
  const [editIsCollective, setEditIsCollective] = useState<boolean>(false);
  const [editStudentName, setEditStudentName] = useState<string>('');
  const [editCustomStudentName, setEditCustomStudentName] = useState<string>('');
  const [editCategoryId, setEditCategoryId] = useState<string>(categories[0]?.id || 'DI_TRE');
  const [editDate, setEditDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [editNote, setEditNote] = useState<string>('');
  const [savingEdit, setSavingEdit] = useState(false);

  const selectedClass = classes.find((c) => c.id === classId) || classes[0];
  const selectedCategory = categories.find((c) => c.id === categoryId) || categories[0];

  const selectedEditClass = classes.find((c) => c.id === editClassId) || classes[0];
  const selectedEditCategory = categories.find((c) => c.id === editCategoryId) || categories[0];
  const autoCalculatedPenalty = selectedEditCategory ? selectedEditCategory.penaltyPoints : 0.25;

  const sortedClasses = useMemo(() => {
    return [...classes].sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
    );
  }, [classes]);

  // Auto-reset student selector when class changes
  useEffect(() => {
    if (selectedClass && selectedClass.students && selectedClass.students.length > 0) {
      setStudentName(selectedClass.students[0].name);
    } else {
      setStudentName('');
    }
  }, [classId]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isWeekLocked) {
      setMsg({ type: 'error', text: `Tuần ${selectedWeek} đã bị khóa. Không thể thêm vi phạm mới.` });
      return;
    }
    setSaving(true);
    setMsg(null);

    try {
      const finalCategory = selectedCategory || categories[0];
      const penaltyPerItem = finalCategory ? finalCategory.penaltyPoints : 0.25;
      const quantity = 1;
      const totalPenalty = penaltyPerItem * quantity;

      let finalStudentName = 'Tập thể Chi đoàn';
      if (!isCollective) {
        if (studentName === '__CUSTOM__') {
          finalStudentName = customStudentName.trim() || 'Học sinh chưa rõ';
        } else if (studentName) {
          finalStudentName = studentName;
        } else {
          finalStudentName = 'Tập thể Chi đoàn';
        }
      }

      const record: Omit<InfractionRecord, 'id' | 'createdAt'> = {
        week: selectedWeek,
        date,
        classId,
        studentName: finalStudentName,
        isCollective,
        categoryId: finalCategory.id,
        categoryName: finalCategory.name,
        quantity,
        penaltyPerItem,
        totalPenalty,
        note: note.trim() || (isCollective ? `Tập thể - ${finalCategory.name}` : `${finalStudentName} - ${finalCategory.name}`),
      };

      const updatedStore = await apiAddInfraction(record, token);
      onRefreshData(updatedStore);
      setMsg({
        type: 'success',
        text: `Đã ghi nhận vi phạm cho ${isCollective ? 'Tập thể Chi đoàn' : finalStudentName} (Lớp ${classId})!`,
      });
      setNote('');
      setCustomStudentName('');
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Không thể ghi nhận vi phạm' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string, className: string) => {
    if (isWeekLocked) {
      alert(`Tuần ${selectedWeek} đã bị khóa trong Quản lý tuần học. Không thể xóa vi phạm.`);
      return;
    }
    if (!window.confirm(`Bạn có chắc chắn muốn xóa lượt vi phạm này của lớp ${className}?`)) return;

    try {
      const updatedStore = await apiDeleteInfraction(id, token);
      onRefreshData(updatedStore);
      setMsg({ type: 'success', text: 'Đã xóa lượt vi phạm thành công!' });
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Xóa thất bại' });
    }
  };

  const startEdit = (inf: InfractionRecord) => {
    if (isWeekLocked) {
      alert(`Tuần ${selectedWeek} đã bị khóa trong Quản lý tuần học. Không thể sửa vi phạm.`);
      return;
    }
    setEditingRecord(inf);
    setEditClassId(inf.classId);
    const isColl = inf.isCollective === true || inf.studentName === 'Tập thể Chi đoàn';
    setEditIsCollective(isColl);

    const matchedClass = classes.find((c) => c.id === inf.classId);
    const studentInList = matchedClass?.students?.some((s) => s.name === inf.studentName);

    if (isColl) {
      setEditStudentName('');
      setEditCustomStudentName('');
    } else if (studentInList) {
      setEditStudentName(inf.studentName || '');
      setEditCustomStudentName('');
    } else {
      setEditStudentName('__CUSTOM__');
      setEditCustomStudentName(inf.studentName || '');
    }

    const matchedCat = categories.find((c) => c.id === inf.categoryId || c.name === inf.categoryName) || categories[0];
    setEditCategoryId(matchedCat?.id || categories[0]?.id || 'DI_TRE');
    setEditDate(inf.date || new Date().toISOString().split('T')[0]);
    setEditNote(inf.note || '');
    setIsEditModalOpen(true);
  };

  const handleEditClassChange = (newClassId: string) => {
    setEditClassId(newClassId);
    const newClass = classes.find((c) => c.id === newClassId);
    if (!editIsCollective) {
      if (newClass && newClass.students && newClass.students.length > 0) {
        setEditStudentName(newClass.students[0].name);
      } else {
        setEditStudentName('__CUSTOM__');
      }
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecord || !token) return;
    if (isWeekLocked) {
      alert(`Tuần ${selectedWeek} đã bị khóa. Không thể lưu chỉnh sửa.`);
      return;
    }

    setSavingEdit(true);
    try {
      const finalCategory = selectedEditCategory || categories[0];
      const penaltyPerItem = finalCategory ? finalCategory.penaltyPoints : 0.25;
      const totalPenalty = penaltyPerItem; // Điểm trừ tự động lấy từ hệ thống

      let finalStudentName = 'Tập thể Chi đoàn';
      if (!editIsCollective) {
        if (editStudentName === '__CUSTOM__') {
          finalStudentName = editCustomStudentName.trim() || 'Học sinh chưa rõ';
        } else if (editStudentName) {
          finalStudentName = editStudentName;
        } else {
          finalStudentName = 'Tập thể Chi đoàn';
        }
      }

      const updatedStore = await apiUpdateInfraction(
        editingRecord.id,
        {
          classId: editClassId,
          studentName: finalStudentName,
          isCollective: editIsCollective,
          categoryId: finalCategory.id,
          categoryName: finalCategory.name,
          date: editDate,
          quantity: 1,
          penaltyPerItem,
          totalPenalty,
          note: editNote.trim(),
        },
        token
      );
      onRefreshData(updatedStore);
      setIsEditModalOpen(false);
      setEditingRecord(null);
      setMsg({
        type: 'success',
        text: `Đã cập nhật vi phạm của ${editIsCollective ? 'Tập thể Chi đoàn' : finalStudentName} (Lớp ${editClassId}) thành công! (Điểm trừ tự động: -${totalPenalty.toFixed(2)}đ)`,
      });
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Cập nhật thất bại' });
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Messages */}
      {isWeekLocked && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-center gap-3 text-xs font-bold text-amber-800">
          <Lock className="w-5 h-5 text-amber-600 shrink-0" />
          <div>
            <div>Tuần {selectedWeek} đã bị KHÓA trong Quản lý tuần học.</div>
            <div className="text-[11px] font-normal text-amber-700 mt-0.5">Không thể thêm mới, sửa hoặc xóa các vi phạm của tuần này.</div>
          </div>
        </div>
      )}

      {msg && (
        <div
          className={`p-4 rounded-xl text-xs font-semibold flex items-center gap-2 ${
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

      {/* Input Form Box */}
      <div className={`bg-white p-6 rounded-3xl shadow-xs border border-blue-100 ${isWeekLocked ? 'opacity-70' : ''}`}>
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-200">
          <div>
            <h3 className="text-slate-900 text-base font-bold flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-amber-600" />
              <span>NHẬP DỮ LIỆU VI PHẠM TUẦN {selectedWeek} (Sheet NHAPVP)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Chọn Chi đoàn, chọn Học sinh vi phạm (hoặc tích chọn Vi phạm tập thể), chọn Lỗi và nhập Ghi chú.
            </p>
          </div>

          <button
            type="button"
            disabled={isWeekLocked}
            onClick={() => setIsExcelOpen(true)}
            className={`font-bold text-xs py-2 px-3.5 rounded-xl shadow-xs transition-all flex items-center gap-2 ${
              isWeekLocked
                ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-200" />
            <span>Tải File Excel Lên</span>
          </button>
        </div>

        <form onSubmit={handleAdd} className="space-y-4">
          <fieldset disabled={isWeekLocked}>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {/* 1. Chọn Chi đoàn */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">1. Chọn Chi đoàn</label>
              <select
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
              >
                {sortedClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    Chi đoàn {c.name} ({c.group})
                  </option>
                ))}
              </select>
            </div>

            {/* 2. Chọn Họ tên Học sinh vi phạm hoặc Tích tập thể */}
            <div className="sm:col-span-2 bg-slate-50 p-2.5 rounded-2xl border border-slate-200">
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                  <User className="w-3.5 h-3.5 text-[#00529C]" />
                  <span>2. Họ tên Học sinh vi phạm</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 px-2 py-0.5 rounded-lg text-[11px] font-bold transition-colors">
                  <input
                    type="checkbox"
                    checked={isCollective}
                    onChange={(e) => setIsCollective(e.target.checked)}
                    className="w-3.5 h-3.5 accent-amber-600 rounded cursor-pointer"
                  />
                  <span>Vi phạm của Tập thể Chi đoàn</span>
                </label>
              </div>

              {isCollective ? (
                <div className="bg-amber-100/80 border border-amber-200 text-amber-900 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2">
                  <Users className="w-4 h-4 text-amber-700" />
                  <span>Đã chọn: Lỗi của Tập thể Chi đoàn {classId}</span>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <select
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00529C]"
                  >
                    {selectedClass?.students && selectedClass.students.length > 0 ? (
                      selectedClass.students.map((st) => (
                        <option key={st.id} value={st.name}>
                          {st.name} ({st.role || 'Thành viên'})
                        </option>
                      ))
                    ) : (
                      <option value="">(Chưa có danh sách học sinh cho lớp này)</option>
                    )}
                    <option value="__CUSTOM__">+ Nhập tên học sinh khác...</option>
                  </select>

                  {studentName === '__CUSTOM__' && (
                    <input
                      type="text"
                      placeholder="Nhập họ và tên học sinh..."
                      value={customStudentName}
                      onChange={(e) => setCustomStudentName(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00529C]"
                    />
                  )}
                </div>
              )}
            </div>

            {/* 3. Ngày vi phạm */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">3. Ngày vi phạm</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
              />
            </div>

            {/* 4. Chọn Lỗi vi phạm */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">4. Lỗi vi phạm</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name} ({cat.penaltyPoints > 0 ? `-${cat.penaltyPoints}` : '0'})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 lg:grid-cols-6 gap-4 pt-2">
            {/* 5. Nhập Cột Ghi chú (Full width remaining) */}
            <div className="sm:col-span-3 lg:col-span-5">
              <label className="block text-[11px] font-bold text-slate-700 mb-1">5. Ghi chú chi tiết</label>
              <input
                type="text"
                placeholder="Nhập ghi chú (ví dụ: Tiết 2 môn Toán, tái phạm lần 2...)"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
              />
            </div>

            {/* Submit */}
            <div className="flex items-end">
              <button
                type="submit"
                disabled={saving || isWeekLocked}
                className={`w-full font-bold text-xs py-2.5 px-4 rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5 ${
                  isWeekLocked
                    ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                    : 'bg-[#00529C] hover:bg-[#003E78] text-white active:scale-95 cursor-pointer'
                }`}
              >
                {isWeekLocked ? <Lock className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                <span>{isWeekLocked ? 'Tuần Đã Bị Khóa' : 'Ghi Nhận Vi Phạm'}</span>
              </button>
            </div>
          </div>
          </fieldset>
        </form>
      </div>

      {/* Edit Infraction Modal */}
      {isEditModalOpen && editingRecord && (
        <div 
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200"
          onClick={() => setIsEditModalOpen(false)}
        >
          <div 
            className="bg-white w-full max-w-5xl rounded-3xl p-6 md:p-8 shadow-2xl border border-blue-100 my-auto relative animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-200">
              <div className="flex items-start gap-2.5">
                <div className="p-2 bg-blue-50 rounded-xl border border-blue-200 mt-0.5">
                  <Edit2 className="w-5 h-5 text-[#00529C]" />
                </div>
                <div>
                  <h3 className="text-slate-900 text-base font-extrabold flex items-center gap-2">
                    <span>SỬA LƯỢT VI PHẠM (TUẦN {editingRecord.week})</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Cho phép chỉnh sửa Chi đoàn, Họ tên học sinh, Nội dung vi phạm, Ngày vi phạm và Ghi chú. Điểm trừ tự động áp dụng theo hệ thống.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                title="Đóng hộp thoại"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Edit Form */}
            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                {/* 1. Chi đoàn */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">1. Chi đoàn</label>
                  <select
                    value={editClassId}
                    onChange={(e) => handleEditClassChange(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
                  >
                    {sortedClasses.map((c) => (
                      <option key={c.id} value={c.id}>
                        Chi đoàn {c.name} ({c.group})
                      </option>
                    ))}
                  </select>
                </div>

                {/* 2. Họ tên Học sinh vi phạm hoặc Tích tập thể */}
                <div className="sm:col-span-2 bg-slate-50 p-2.5 rounded-2xl border border-slate-200">
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                      <User className="w-3.5 h-3.5 text-[#00529C]" />
                      <span>2. Họ tên Học sinh vi phạm</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 px-2 py-0.5 rounded-lg text-[11px] font-bold transition-colors">
                      <input
                        type="checkbox"
                        checked={editIsCollective}
                        onChange={(e) => setEditIsCollective(e.target.checked)}
                        className="w-3.5 h-3.5 accent-amber-600 rounded cursor-pointer"
                      />
                      <span>Vi phạm của Tập thể Chi đoàn</span>
                    </label>
                  </div>

                  {editIsCollective ? (
                    <div className="bg-amber-100/80 border border-amber-200 text-amber-900 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2">
                      <Users className="w-4 h-4 text-amber-700" />
                      <span>Đã chọn: Lỗi của Tập thể Chi đoàn {editClassId}</span>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <select
                        value={editStudentName}
                        onChange={(e) => setEditStudentName(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00529C]"
                      >
                        {selectedEditClass?.students && selectedEditClass.students.length > 0 ? (
                          selectedEditClass.students.map((st) => (
                            <option key={st.id} value={st.name}>
                              {st.name} ({st.role || 'Thành viên'})
                            </option>
                          ))
                        ) : (
                          <option value="">(Chưa có danh sách học sinh cho lớp này)</option>
                        )}
                        <option value="__CUSTOM__">+ Nhập tên học sinh khác...</option>
                      </select>

                      {editStudentName === '__CUSTOM__' && (
                        <input
                          type="text"
                          placeholder="Nhập họ và tên học sinh..."
                          value={editCustomStudentName}
                          onChange={(e) => setEditCustomStudentName(e.target.value)}
                          className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00529C]"
                        />
                      )}
                    </div>
                  )}
                </div>

                {/* 3. Ngày vi phạm */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">3. Ngày vi phạm</label>
                  <input
                    type="date"
                    required
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
                  />
                </div>

                {/* 4. Nội dung vi phạm */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">4. Nội dung vi phạm</label>
                  <select
                    value={editCategoryId}
                    onChange={(e) => setEditCategoryId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name} ({cat.penaltyPoints > 0 ? `-${cat.penaltyPoints}` : '0'})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Second Row */}
              <div className="grid grid-cols-1 sm:grid-cols-4 lg:grid-cols-6 gap-4 pt-2">
                {/* 5. Điểm trừ (Không cho phép sửa) */}
                <div className="sm:col-span-1">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center justify-between">
                    <span>5. Điểm trừ</span>
                    <span className="text-[10px] text-red-600 font-extrabold flex items-center gap-0.5">
                      <Lock className="w-3 h-3" /> Tự động
                    </span>
                  </label>
                  <div className="w-full bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-xs font-mono font-black text-red-600 flex items-center justify-between">
                    <span>{autoCalculatedPenalty > 0 ? `-${autoCalculatedPenalty.toFixed(2)}đ` : '0.00đ'}</span>
                    <span className="text-[10px] text-slate-500 font-semibold">(Theo lỗi)</span>
                  </div>
                </div>

                {/* 6. Ghi chú chi tiết */}
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">6. Ghi chú chi tiết</label>
                  <input
                    type="text"
                    placeholder="Nhập ghi chú chi tiết..."
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
                  />
                </div>

                {/* Submit & Cancel Buttons */}
                <div className="sm:col-span-1 lg:col-span-2 flex items-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditModalOpen(false)}
                    className="w-1/3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs py-2.5 px-3 rounded-xl transition-all cursor-pointer text-center"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="w-2/3 bg-[#00529C] hover:bg-[#003E78] text-white font-bold text-xs py-2.5 px-4 rounded-xl shadow-xs active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <Save className="w-4 h-4" />
                    <span>{savingEdit ? 'Đang lưu...' : 'Lưu Thay Đổi'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Excel Importer Modal */}
      <ExcelInfractionImporter
        isOpen={isExcelOpen}
        onClose={() => setIsExcelOpen(false)}
        token={token}
        isAdmin={true}
        selectedWeek={selectedWeek}
        classes={classes}
        categories={categories}
        infractions={infractions}
        onRefreshData={onRefreshData}
      />

      {/* Existing Infractions Table */}
      <div className="bg-white rounded-3xl shadow-xs border border-blue-100 overflow-hidden">
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-slate-900 text-xs font-bold font-mono">
            DANH SÁCH VI PHẠM ĐÃ CẬP NHẬT TUẦN {selectedWeek} ({currentWeekInfractions.length} lượt)
          </h3>
          {isWeekLocked && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 text-[10px] font-bold">
              <Lock className="w-3 h-3 text-amber-700" />
              <span>Đã khóa chỉnh sửa</span>
            </span>
          )}
        </div>

        {currentWeekInfractions.length === 0 ? (
          <div className="p-8 text-center text-stone-500 text-xs">Chưa có vi phạm nào trong tuần này.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#f5f5f0] text-stone-600 font-bold border-b border-[#e5e5df] uppercase tracking-wider">
                  <th className="py-3 px-4">Ngày</th>
                  <th className="py-3 px-4">Chi Đoàn</th>
                  <th className="py-3 px-4">Họ Tên Học Sinh / Đối Tượng</th>
                  <th className="py-3 px-4">Lỗi Vi Phạm</th>
                  <th className="py-3 px-4 text-right">Điểm Trừ</th>
                  <th className="py-3 px-4">Ghi Chú</th>
                  <th className="py-3 px-4 text-center w-28">Thao Tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f5f5f0] font-medium text-[#2d2d2a]">
                {currentWeekInfractions.map((inf) => {
                  return (
                    <tr key={inf.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 text-slate-500 font-mono">{inf.date}</td>
                      <td className="py-3 px-4 font-bold font-mono text-[#00529C]">{inf.classId}</td>
                      <td className="py-3 px-4">
                        {inf.isCollective || inf.studentName === 'Tập thể Chi đoàn' ? (
                          <span className="px-2 py-0.5 bg-amber-100 text-amber-900 border border-amber-200 rounded text-[10px] font-bold">
                            Tập thể Chi đoàn
                          </span>
                        ) : (
                          <span className="font-bold text-[#1a1a1a]">{inf.studentName || 'Chưa rõ'}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-semibold text-stone-900">{inf.categoryName}</td>

                      <td className="py-3 px-4 text-right font-mono font-bold text-red-600">
                        {inf.totalPenalty > 0 ? `-${inf.totalPenalty.toFixed(2)}đ` : '0.00đ'}
                      </td>

                      {/* Notes */}
                      <td className="py-3 px-4">
                        <span className="text-stone-500 italic">{inf.note || '-'}</span>
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            disabled={isWeekLocked}
                            onClick={() => startEdit(inf)}
                            className={`p-1 rounded ${
                              isWeekLocked
                                ? 'text-slate-300 cursor-not-allowed'
                                : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100 cursor-pointer'
                            }`}
                            title={isWeekLocked ? 'Tuần đã bị khóa' : 'Sửa lượt vi phạm'}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            disabled={isWeekLocked}
                            onClick={() => handleDelete(inf.id, inf.classId)}
                            className={`p-1 rounded ${
                              isWeekLocked
                                ? 'text-slate-300 cursor-not-allowed'
                                : 'text-red-600 hover:text-red-800 hover:bg-red-50 cursor-pointer'
                            }`}
                            title={isWeekLocked ? 'Tuần đã bị khóa' : 'Xóa lượt vi phạm'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

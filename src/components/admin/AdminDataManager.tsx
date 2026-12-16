import React, { useState, useMemo } from 'react';
import {
  Plus,
  Trash2,
  Edit2,
  CheckCircle2,
  AlertCircle,
  Users,
  FileText,
  X,
  UserCheck,
  ClipboardList,
  Sparkles,
} from 'lucide-react';
import { ClassItem, GroupType, StudentItem } from '../../types';
import { apiSaveClass, apiDeleteClass } from '../../services/api';

interface AdminDataManagerProps {
  token: string;
  classes: ClassItem[];
  onRefreshData: (updatedStore?: any) => void;
}

// Universal parser for student line with "(X)" female indicator
export const parseStudentLine = (rawLine: string, index: number, classId: string): StudentItem => {
  let clean = rawLine.replace(/^\d+[\.\)\-\s]+/, '').trim();
  const femaleRegex = /[\s\(\[\{]+(x|X)[\)\]\}]*$/;
  let gender: 'Nam' | 'Nữ' = 'Nam';

  if (femaleRegex.test(clean)) {
    gender = 'Nữ';
    clean = clean.replace(femaleRegex, '').trim();
  } else if (/\s+(nữ|nu|f|female)$/i.test(clean)) {
    gender = 'Nữ';
    clean = clean.replace(/\s+(nữ|nu|f|female)$/i, '').trim();
  }

  return {
    id: `st-${classId}-${index + 1}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: clean,
    gender,
    role: 'Thành viên',
  };
};

export const AdminDataManager: React.FC<AdminDataManagerProps> = ({
  token,
  classes,
  onRefreshData,
}) => {
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const sortedClasses = useMemo(() => {
    return [...classes].sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
    );
  }, [classes]);

  // Class Form state
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [clsName, setClsName] = useState('');
  const [clsGrade, setClsGrade] = useState<number>(10);
  const [clsGroup, setClsGroup] = useState<GroupType>('Nhóm I');
  const [clsTeacher, setClsTeacher] = useState('');
  const [studentText, setStudentText] = useState<string>(''); // Line-by-line paste for quick roster entry

  // Roster Modal state
  const [selectedClassForRoster, setSelectedClassForRoster] = useState<ClassItem | null>(null);
  const [rosterList, setRosterList] = useState<StudentItem[]>([]);
  const [newStudentName, setNewStudentName] = useState('');
  const [newStudentGender, setNewStudentGender] = useState<'Nam' | 'Nữ'>('Nam');
  const [showBulkPasteInModal, setShowBulkPasteInModal] = useState(false);
  const [bulkModalText, setBulkModalText] = useState('');

  // Edit class handler
  const handleStartEditClass = (cls: ClassItem) => {
    setEditingClassId(cls.id);
    setClsName(cls.name);
    setClsGrade(cls.grade);
    setClsGroup(cls.group);
    setClsTeacher(cls.homeroomTeacher || '');
    if (cls.students && cls.students.length > 0) {
      setStudentText(
        cls.students
          .map((s) => (s.gender === 'Nữ' ? `${s.name} (X)` : s.name))
          .join('\n')
      );
    } else {
      setStudentText('');
    }
  };

  const handleCancelEditClass = () => {
    setEditingClassId(null);
    setClsName('');
    setClsTeacher('');
    setStudentText('');
  };

  // Add / Edit Class
  const handleSaveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      const trimmedClassName = clsName.trim().toUpperCase();
      // Parse student names from text area with (X) rule
      const lines = studentText
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0);

      const parsedStudents: StudentItem[] = lines.map((line, idx) =>
        parseStudentLine(line, idx, trimmedClassName)
      );

      const existingClass = classes.find((c) => c.id === (editingClassId || trimmedClassName));

      const clsItem: ClassItem = {
        id: trimmedClassName,
        name: trimmedClassName,
        grade: clsGrade,
        group: clsGroup,
        homeroomTeacher: clsTeacher.trim() || 'Chưa cập nhật',
        studentCount:
          parsedStudents.length > 0
            ? parsedStudents.length
            : existingClass?.students?.length || existingClass?.studentCount || 42,
        students: parsedStudents.length > 0 ? parsedStudents : existingClass?.students || [],
      };

      const updated = await apiSaveClass(clsItem, token);
      onRefreshData(updated);
      setMsg({ type: 'success', text: `Đã lưu thông tin Chi đoàn ${clsItem.name} thành công!` });
      handleCancelEditClass();
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Không thể lưu lớp' });
    }
  };

  const handleDeleteClass = async (id: string) => {
    if (!window.confirm(`Bạn có chắc chắn muốn xóa Chi đoàn ${id}?`)) return;
    try {
      const updated = await apiDeleteClass(id, token);
      onRefreshData(updated);
      setMsg({ type: 'success', text: `Đã xóa Chi đoàn ${id} thành công!` });
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Không thể xóa Chi đoàn' });
    }
  };

  // Fast Initialization for Standard 23 Classes Structure (Group I: 12 classes, Group II: 11 classes)
  const handleInitStandardStructure = async () => {
    if (!window.confirm('Bạn có chắc chắn muốn khởi tạo danh sách 23 Chi đoàn theo cấu trúc chuẩn (Nhóm I: 12 Chi đoàn, Nhóm II: 11 Chi đoàn)?')) {
      return;
    }
    try {
      const standard23Classes: ClassItem[] = [
        // Khối 10 (4 Nhóm I, 3 Nhóm II = 7 lớp)
        { id: '10A1', name: '10A1', grade: 10, group: 'Nhóm I', homeroomTeacher: 'Chưa cập nhật', studentCount: 42 },
        { id: '10A2', name: '10A2', grade: 10, group: 'Nhóm I', homeroomTeacher: 'Chưa cập nhật', studentCount: 40 },
        { id: '10A3', name: '10A3', grade: 10, group: 'Nhóm II', homeroomTeacher: 'Chưa cập nhật', studentCount: 40 },
        { id: '10A4', name: '10A4', grade: 10, group: 'Nhóm I', homeroomTeacher: 'Chưa cập nhật', studentCount: 41 },
        { id: '10A5', name: '10A5', grade: 10, group: 'Nhóm II', homeroomTeacher: 'Chưa cập nhật', studentCount: 42 },
        { id: '10A6', name: '10A6', grade: 10, group: 'Nhóm II', homeroomTeacher: 'Chưa cập nhật', studentCount: 41 },
        { id: '10A7', name: '10A7', grade: 10, group: 'Nhóm I', homeroomTeacher: 'Chưa cập nhật', studentCount: 39 },

        // Khối 11 (4 Nhóm I, 4 Nhóm II = 8 lớp)
        { id: '11A1', name: '11A1', grade: 11, group: 'Nhóm I', homeroomTeacher: 'Chưa cập nhật', studentCount: 43 },
        { id: '11A2', name: '11A2', grade: 11, group: 'Nhóm I', homeroomTeacher: 'Chưa cập nhật', studentCount: 40 },
        { id: '11A3', name: '11A3', grade: 11, group: 'Nhóm II', homeroomTeacher: 'Chưa cập nhật', studentCount: 44 },
        { id: '11A4', name: '11A4', grade: 11, group: 'Nhóm I', homeroomTeacher: 'Chưa cập nhật', studentCount: 42 },
        { id: '11A5', name: '11A5', grade: 11, group: 'Nhóm II', homeroomTeacher: 'Chưa cập nhật', studentCount: 40 },
        { id: '11A6', name: '11A6', grade: 11, group: 'Nhóm II', homeroomTeacher: 'Chưa cập nhật', studentCount: 42 },
        { id: '11A7', name: '11A7', grade: 11, group: 'Nhóm II', homeroomTeacher: 'Chưa cập nhật', studentCount: 41 },
        { id: '11A8', name: '11A8', grade: 11, group: 'Nhóm I', homeroomTeacher: 'Chưa cập nhật', studentCount: 41 },

        // Khối 12 (4 Nhóm I, 4 Nhóm II = 8 lớp)
        { id: '12A1', name: '12A1', grade: 12, group: 'Nhóm I', homeroomTeacher: 'Chưa cập nhật', studentCount: 45 },
        { id: '12A2', name: '12A2', grade: 12, group: 'Nhóm I', homeroomTeacher: 'Chưa cập nhật', studentCount: 43 },
        { id: '12A3', name: '12A3', grade: 12, group: 'Nhóm I', homeroomTeacher: 'Chưa cập nhật', studentCount: 42 },
        { id: '12A4', name: '12A4', grade: 12, group: 'Nhóm II', homeroomTeacher: 'Chưa cập nhật', studentCount: 43 },
        { id: '12A5', name: '12A5', grade: 12, group: 'Nhóm I', homeroomTeacher: 'Chưa cập nhật', studentCount: 44 },
        { id: '12A6', name: '12A6', grade: 12, group: 'Nhóm II', homeroomTeacher: 'Chưa cập nhật', studentCount: 41 },
        { id: '12A7', name: '12A7', grade: 12, group: 'Nhóm II', homeroomTeacher: 'Chưa cập nhật', studentCount: 40 },
        { id: '12A8', name: '12A8', grade: 12, group: 'Nhóm II', homeroomTeacher: 'Chưa cập nhật', studentCount: 42 },
      ];

      let lastUpdatedStore: any = null;
      for (const cls of standard23Classes) {
        lastUpdatedStore = await apiSaveClass(cls, token);
      }
      onRefreshData(lastUpdatedStore);
      setMsg({
        type: 'success',
        text: 'Đã khởi tạo thành công cấu trúc chuẩn 23 Chi đoàn (12 Chi đoàn Nhóm I và 11 Chi đoàn Nhóm II)!',
      });
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Lỗi khi khởi tạo danh sách Chi đoàn' });
    }
  };

  // Open Roster Editor Modal for a Class
  const handleOpenRosterModal = (cls: ClassItem) => {
    setSelectedClassForRoster(cls);
    setRosterList(cls.students || []);
    setNewStudentName('');
    setNewStudentGender('Nam');
    setShowBulkPasteInModal(false);
    setBulkModalText('');
  };

  const handleAddStudentToRoster = () => {
    if (!newStudentName.trim()) return;
    let name = newStudentName.trim();
    let gender: 'Nam' | 'Nữ' = newStudentGender;

    const femaleRegex = /[\s\(\[\{]+(x|X)[\)\]\}]*$/;
    if (femaleRegex.test(name)) {
      gender = 'Nữ';
      name = name.replace(femaleRegex, '').trim();
    } else if (/\s+(nữ|nu|f|female)$/i.test(name)) {
      gender = 'Nữ';
      name = name.replace(/\s+(nữ|nu|f|female)$/i, '').trim();
    }

    const newSt: StudentItem = {
      id: `st-${selectedClassForRoster?.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      gender,
      role: 'Thành viên',
    };
    setRosterList([...rosterList, newSt]);
    setNewStudentName('');
    setNewStudentGender('Nam');
  };

  const handleApplyBulkModalRoster = () => {
    if (!bulkModalText.trim() || !selectedClassForRoster) return;
    const lines = bulkModalText
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    const parsed = lines.map((line, idx) =>
      parseStudentLine(line, idx, selectedClassForRoster.id)
    );

    setRosterList(parsed);
    setShowBulkPasteInModal(false);
    setBulkModalText('');
  };

  const handleRemoveStudentFromRoster = (studentId: string) => {
    setRosterList(rosterList.filter((s) => s.id !== studentId));
  };

  const handleSaveRosterModal = async () => {
    if (!selectedClassForRoster) return;
    try {
      const updatedCls: ClassItem = {
        ...selectedClassForRoster,
        students: rosterList,
        studentCount: rosterList.length,
      };
      const updated = await apiSaveClass(updatedCls, token);
      onRefreshData(updated);
      setMsg({
        type: 'success',
        text: `Đã cập nhật danh sách ${rosterList.length} học sinh cho Chi đoàn ${selectedClassForRoster.name}!`,
      });
      setSelectedClassForRoster(null);
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Không thể cập nhật danh sách học sinh' });
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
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

      {/* Add / Edit Class Form */}
      <div className="bg-white p-6 rounded-3xl shadow-xs border border-blue-100">
        <h3 className="text-slate-900 text-sm font-bold mb-4 flex items-center gap-2">
          <Users className="w-4 h-4 text-[#00529C]" />
          <span>{editingClassId ? `CẬP NHẬT THÔNG TIN CHI ĐOÀN ${editingClassId}` : 'THÊM MỚI CHI ĐOÀN'}</span>
        </h3>

        <form onSubmit={handleSaveClass} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Tên Chi đoàn (VD: 10A1)</label>
              <input
                type="text"
                required
                disabled={!!editingClassId}
                placeholder="10A1"
                value={clsName}
                onChange={(e) => setClsName(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold font-mono text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C] disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Khối lớp</label>
              <select
                value={clsGrade}
                onChange={(e) => setClsGrade(Number(e.target.value))}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
              >
                <option value={10}>Khối 10</option>
                <option value={11}>Khối 11</option>
                <option value={12}>Khối 12</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Phân nhóm thi đua</label>
              <select
                value={clsGroup}
                onChange={(e) => setClsGroup(e.target.value as GroupType)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
              >
                <option value="Nhóm I">Nhóm I ({classes.filter((c) => c.group?.trim() === 'Nhóm I').length} Chi đoàn)</option>
                <option value="Nhóm II">Nhóm II ({classes.filter((c) => c.group?.trim() === 'Nhóm II').length} Chi đoàn)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Giáo viên chủ nhiệm (GVCN)</label>
              <input
                type="text"
                placeholder="Tên GVCN..."
                value={clsTeacher}
                onChange={(e) => setClsTeacher(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
              />
            </div>
          </div>

          {/* Student Roster Textarea Entry */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-[11px] font-bold text-slate-700">
                Danh sách học sinh (Tùy chọn - Dán mỗi học sinh trên 1 dòng):
              </label>
              <span className="text-[11px] text-slate-500 italic">
                Ghi <strong className="text-pink-600 font-mono font-bold">(X)</strong> ở cuối tên nếu là Nữ (VD:{' '}
                <span className="font-mono">Nguyễn Thị B (X)</span>)
              </span>
            </div>
            <textarea
              rows={3}
              placeholder={`Nguyễn Văn A\nNguyễn Thị B (X)\nTrần Văn C\nLê Thị D (X)...`}
              value={studentText}
              onChange={(e) => setStudentText(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs font-mono text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            {editingClassId && (
              <button
                type="button"
                onClick={handleCancelEditClass}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
              >
                Hủy bỏ
              </button>
            )}
            <button
              type="submit"
              className="bg-[#00529C] hover:bg-[#003E78] text-white font-bold text-xs py-2.5 px-6 rounded-xl shadow-xs cursor-pointer transition-all"
            >
              {editingClassId ? 'Lưu cập nhật Chi đoàn' : 'Thêm mới Chi đoàn'}
            </button>
          </div>
        </form>
      </div>

      {/* Classes Table */}
      <div className="bg-white rounded-3xl shadow-xs border border-blue-100 overflow-hidden">
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 text-slate-900 font-bold text-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="font-mono uppercase">DANH SÁCH TẤT CẢ CHI ĐOÀN</span>
            <span className="text-[11px] text-slate-500 font-normal">
              Tổng số: <strong className="font-mono font-bold text-slate-800">{classes.length}</strong> Chi đoàn
              {classes.length > 0 && (
                <span className="ml-2 text-slate-400 font-mono text-[10.5px]">
                  (Nhóm I: {classes.filter((c) => c.group === 'Nhóm I').length} lớp | Nhóm II: {classes.filter((c) => c.group === 'Nhóm II').length} lớp)
                </span>
              )}
            </span>
          </div>

          <button
            type="button"
            onClick={handleInitStandardStructure}
            className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-[#00529C] border border-blue-200/80 rounded-xl font-bold text-[11px] flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
            title="Khởi tạo danh sách 23 Chi đoàn theo cấu trúc chuẩn: 12 lớp Nhóm I và 11 lớp Nhóm II"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#00529C]" />
            <span>Khởi tạo 23 Chi đoàn chuẩn (Nhóm I: 12 lớp, Nhóm II: 11 lớp)</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#f5f5f0] text-stone-600 font-bold border-b border-[#e5e5df] uppercase">
                <th className="py-3 px-4">Tên Chi đoàn</th>
                <th className="py-3 px-4">Khối</th>
                <th className="py-3 px-4">Phân nhóm</th>
                <th className="py-3 px-4">GVCN</th>
                <th className="py-3 px-4 text-center">Sĩ số học sinh</th>
                <th className="py-3 px-4 text-center">Danh sách học sinh</th>
                <th className="py-3 px-4 text-center w-28">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {sortedClasses.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-slate-500">
                    <div className="flex flex-col items-center justify-center space-y-3 max-w-md mx-auto">
                      <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#00529C] flex items-center justify-center shadow-xs">
                        <Users className="w-6 h-6" />
                      </div>
                      <div className="space-y-1 text-center">
                        <p className="font-bold text-slate-800 text-sm">Danh sách Chi đoàn hiện đang trống</p>
                        <p className="text-xs text-slate-500 leading-relaxed">
                          Bạn đã xóa danh sách Chi đoàn. Bạn có thể thêm từng lớp ở form phía trên, hoặc bấm nút dưới đây để tạo nhanh cấu trúc chuẩn 23 Chi đoàn (12 lớp Nhóm I và 11 lớp Nhóm II).
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleInitStandardStructure}
                        className="px-4 py-2 bg-[#00529C] hover:bg-[#003E78] text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer inline-flex items-center gap-2"
                      >
                        <Sparkles className="w-4 h-4 text-sky-300" />
                        <span>Khởi tạo 23 Chi đoàn chuẩn (Nhóm I: 12 lớp, Nhóm II: 11 lớp)</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                sortedClasses.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{c.name}</td>
                    <td className="py-3 px-4 font-semibold text-slate-800">Khối {c.grade}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                          c.group === 'Nhóm I'
                            ? 'bg-blue-100 text-[#00529C]'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {c.group}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{c.homeroomTeacher || 'Chưa cập nhật'}</td>
                    <td className="py-3 px-4 text-center font-mono font-bold text-slate-800">
                      {c.students?.length || c.studentCount || 0} HS
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button
                        onClick={() => handleOpenRosterModal(c)}
                        className="px-3 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-[11px] font-bold transition-all cursor-pointer inline-flex items-center gap-1"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Xem/Sửa danh sách ({c.students?.length || 0})</span>
                      </button>
                    </td>
                    <td className="py-3 px-4 text-center space-x-1">
                      <button
                        onClick={() => handleStartEditClass(c)}
                        className="p-1.5 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-lg cursor-pointer"
                        title="Sửa Chi đoàn"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteClass(c.id)}
                        className="p-1.5 text-red-600 hover:text-red-800 hover:bg-red-50 rounded-lg cursor-pointer"
                        title="Xóa Chi đoàn"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Roster Management Modal */}
      {selectedClassForRoster && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 border border-slate-200 shadow-2xl space-y-4 max-h-[90vh] flex flex-col animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-[#00529C]" />
                <h3 className="font-bold text-base md:text-lg text-slate-900">
                  QUẢN LÝ DANH SACH HỌC SINH - CHI ĐOÀN <span className="font-mono text-[#00529C]">{selectedClassForRoster.name}</span>
                </h3>
              </div>
              <button
                onClick={() => setSelectedClassForRoster(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Add single student form */}
            <div className="bg-slate-50/80 p-4 rounded-2xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs text-slate-900">Thêm học sinh vào lớp:</span>
                <button
                  type="button"
                  onClick={() => setShowBulkPasteInModal(!showBulkPasteInModal)}
                  className="text-[11px] font-bold text-[#00529C] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <ClipboardList className="w-3.5 h-3.5" />
                  <span>{showBulkPasteInModal ? 'Ẩn ô dán cả lớp' : 'Dán danh sách cả lớp (nhanh)'}</span>
                </button>
              </div>

              {/* Bulk paste collapsible area */}
              {showBulkPasteInModal && (
                <div className="p-3 bg-white rounded-xl border border-blue-200 space-y-2">
                  <div className="text-[11px] text-slate-600">
                    Dán mỗi học sinh trên 1 dòng. Thêm <strong className="text-pink-600 font-mono">(X)</strong> ở cuối tên nếu là Nữ (VD: <span className="font-mono">Nguyễn Thị B (X)</span>):
                  </div>
                  <textarea
                    rows={4}
                    value={bulkModalText}
                    onChange={(e) => setBulkModalText(e.target.value)}
                    placeholder={`Nguyễn Văn A\nNguyễn Thị B (X)\nTrần Văn C\nLê Thị D (X)...`}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs font-mono text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowBulkPasteInModal(false)}
                      className="px-3 py-1.5 bg-slate-100 text-slate-700 text-xs font-bold rounded-lg cursor-pointer"
                    >
                      Đóng
                    </button>
                    <button
                      type="button"
                      onClick={handleApplyBulkModalRoster}
                      className="px-4 py-1.5 bg-[#00529C] text-white text-xs font-bold rounded-lg cursor-pointer"
                    >
                      Thêm học sinh trong danh sách đã dán vào Chi đoàn
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-center gap-2">
                <input
                  type="text"
                  placeholder="Họ và tên học sinh..."
                  value={newStudentName}
                  onChange={(e) => setNewStudentName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddStudentToRoster();
                    }
                  }}
                  className="flex-1 w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00529C]"
                />
                <select
                  aria-label="Giới tính học sinh"
                  value={newStudentGender}
                  onChange={(e) => setNewStudentGender(e.target.value as 'Nam' | 'Nữ')}
                  className="w-full sm:w-28 bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 cursor-pointer"
                >
                  <option value="Nam">Nam</option>
                  <option value="Nữ">Nữ</option>
                </select>
                <button
                  type="button"
                  onClick={handleAddStudentToRoster}
                  className="w-full sm:w-auto bg-[#00529C] hover:bg-[#003E78] text-white font-bold text-xs py-2 px-5 rounded-xl cursor-pointer transition-colors flex items-center justify-center gap-1 shadow-xs"
                >
                  <Plus className="w-4 h-4" />
                  <span>Thêm</span>
                </button>
              </div>
            </div>

            {/* Roster list table */}
            <div className="flex-1 overflow-y-auto border border-[#e5e5df] rounded-2xl min-h-[220px]">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-[#f5f5f0] text-stone-600 font-bold border-b border-[#e5e5df]">
                  <tr>
                    <th className="py-2.5 px-3 w-12 text-center">STT</th>
                    <th className="py-2.5 px-3">Họ và Tên</th>
                    <th className="py-2.5 px-3 w-28 text-center">Giới tính</th>
                    <th className="py-2.5 px-3 text-center w-16">Xóa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 font-medium">
                  {rosterList.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-stone-400">
                        Chưa có học sinh nào trong danh sách. Hãy dán danh sách hoặc thêm ở trên.
                      </td>
                    </tr>
                  ) : (
                    rosterList.map((st, i) => (
                      <tr key={st.id || i} className="hover:bg-stone-50/80">
                        <td className="py-2 px-3 font-mono text-center text-stone-400">{i + 1}</td>
                        <td className="py-2 px-3 font-bold text-[#1a1a1a]">{st.name}</td>
                        <td className="py-2 px-3 text-center">
                          {st.gender === 'Nữ' ? (
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-pink-100 text-pink-700 border border-pink-200">
                              Nữ (X)
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-700 border border-blue-200">
                              Nam
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveStudentFromRoster(st.id)}
                            className="p-1 text-red-600 hover:text-red-800 hover:bg-red-50 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Modal actions */}
            <div className="flex items-center justify-between border-t border-[#e5e5df] pt-3">
              <span className="text-xs text-stone-600">
                Tổng cộng: <strong className="font-mono text-stone-900">{rosterList.length}</strong> học sinh
                {rosterList.length > 0 && (
                  <span className="text-[11px] text-stone-500 ml-1.5">
                    (Nam: {rosterList.filter((s) => s.gender !== 'Nữ').length} | Nữ: {rosterList.filter((s) => s.gender === 'Nữ').length})
                  </span>
                )}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedClassForRoster(null)}
                  className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold text-xs rounded-xl cursor-pointer"
                >
                  Hủy Bỏ
                </button>
                <button
                  type="button"
                  onClick={handleSaveRosterModal}
                  className="px-5 py-2 bg-[#00529C] hover:bg-[#003E78] text-white font-bold text-xs rounded-xl cursor-pointer shadow-xs transition-all"
                >
                  Lưu danh sách học sinh
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

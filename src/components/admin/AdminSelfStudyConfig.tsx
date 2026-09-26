import React, { useState, useEffect, useMemo } from 'react';
import {
  BookOpen,
  Save,
  CheckCircle2,
  AlertCircle,
  Users,
  Calendar,
  Award,
  Power,
  PowerOff,
  Check,
  X,
  Edit3,
} from 'lucide-react';
import { SelfStudyConfig, SelfStudyGroupSetting, UserAccount, CriteriaMaxScores } from '../../types';
import { apiGetSelfStudyConfig, apiSaveSelfStudyConfig, apiGetUsers } from '../../services/api';

interface AdminSelfStudyConfigProps {
  token: string;
  onRefreshData?: (store?: any) => void;
}

const AVAILABLE_DAYS = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];

const DEFAULT_CRITERIA_MAX: CriteriaMaxScores = {
  criteriaChuyenCan: 20,
  criteriaHinhThuc: 20,
  criteriaNoiDung: 20,
  criteriaNeNep: 20,
  criteriaKetQua: 20,
};

export const AdminSelfStudyConfig: React.FC<AdminSelfStudyConfigProps> = ({ token, onRefreshData }) => {
  const [config, setConfig] = useState<SelfStudyConfig>({
    enabled: true,
    groupMode: 'by_grade',
    maxCriteriaScore: 20,
    criteriaMaxScores: { ...DEFAULT_CRITERIA_MAX },
    totalMaxScore: 100,
    groups: [
      {
        id: 'group-10',
        name: 'Nhóm Khối 10',
        grade: 10,
        grades: [10],
        sessionsPerWeek: 3,
        daysOfWeek: ['Thứ 3', 'Thứ 5', 'Thứ 7'],
        sessionTeachers: {
          1: { teacher1: 'nguyenan', teacher2: 'tranthibinh' },
          2: { teacher1: 'tranthibinh', teacher2: 'lehoangcuong' },
          3: { teacher1: 'lehoangcuong', teacher2: 'nguyenan' },
        },
        supervisors: [
          'Thầy Nguyễn Văn An & Cô Trần Thị Bình',
          'Cô Trần Thị Bình & Thầy Lê Hoàng Cường',
          'Thầy Lê Hoàng Cường & Thầy Nguyễn Văn An',
        ],
      },
      {
        id: 'group-11',
        name: 'Nhóm Khối 11',
        grade: 11,
        grades: [11],
        sessionsPerWeek: 3,
        daysOfWeek: ['Thứ 3', 'Thứ 5', 'Thứ 7'],
        sessionTeachers: {
          1: { teacher1: 'phamminhduc', teacher2: 'hoangthuha' },
          2: { teacher1: 'hoangthuha', teacher2: 'vuquanghuy' },
          3: { teacher1: 'vuquanghuy', teacher2: 'phamminhduc' },
        },
        supervisors: [
          'Thầy Phạm Minh Đức & Cô Hoàng Thu Hà',
          'Cô Hoàng Thu Hà & Thầy Vũ Quang Huy',
          'Thầy Vũ Quang Huy & Thầy Phạm Minh Đức',
        ],
      },
      {
        id: 'group-12',
        name: 'Nhóm Khối 12',
        grade: 12,
        grades: [12],
        sessionsPerWeek: 3,
        daysOfWeek: ['Thứ 3', 'Thứ 5', 'Thứ 7'],
        sessionTeachers: {
          1: { teacher1: 'dohuukien', teacher2: 'buimailan' },
          2: { teacher1: 'buimailan', teacher2: 'ngoquocnam' },
          3: { teacher1: 'ngoquocnam', teacher2: 'dohuukien' },
        },
        supervisors: [
          'Thầy Đỗ Hữu Kiên & Cô Bùi Mai Lan',
          'Cô Bùi Mai Lan & Thầy Ngô Quốc Nam',
          'Thầy Ngô Quốc Nam & Thầy Đỗ Hữu Kiên',
        ],
      },
    ],
    updatedAt: new Date().toISOString(),
  });

  const [users, setUsers] = useState<UserAccount[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [originalConfig, setOriginalConfig] = useState<SelfStudyConfig | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const isEnabled = config.enabled ?? true;

  // Filter accounts with permission 'nhap_tuhoc' or admin
  const eligibleTeachers = useMemo(() => {
    return users.filter(
      (u) =>
        u.permissions?.includes('nhap_tuhoc') ||
        u.role === 'admin' ||
        u.permissions?.includes('admin')
    );
  }, [users]);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    setStatusMsg(null);
    try {
      const [configData, usersData] = await Promise.all([
        apiGetSelfStudyConfig().catch(() => null),
        apiGetUsers(token).catch(() => []),
      ]);

      if (Array.isArray(usersData)) {
        setUsers(usersData);
      }

      if (configData && Array.isArray(configData.groups) && configData.groups.length > 0) {
        setConfig({
          ...configData,
          enabled: configData.enabled ?? true,
          criteriaMaxScores: configData.criteriaMaxScores || { ...DEFAULT_CRITERIA_MAX },
        });
      }
    } catch (err: any) {
      console.error('Failed to load self-study config & users:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleEnabled = async () => {
    const nextState = !isEnabled;
    const newConfig: SelfStudyConfig = {
      ...config,
      enabled: nextState,
      updatedAt: new Date().toISOString(),
    };
    setConfig(newConfig);
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await apiSaveSelfStudyConfig(newConfig, token);
      setConfig(res.config);
      setStatusMsg({
        type: 'success',
        text: nextState
          ? 'Đã BẬT tính năng Quản lý tự học! Tab "Quản lý tự học" đã hiển thị trên thanh bên và sẵn sàng cập nhật thông tin.'
          : 'Đã TẮT tính năng Quản lý tự học! Hệ thống đã ẩn tab "Quản lý tự học" trên thanh bên và không tính thi đua tự học.',
      });
      if (onRefreshData) onRefreshData(res.store);
    } catch (err: any) {
      // Revert if error
      setConfig(config);
      setStatusMsg({ type: 'error', text: err.message || 'Lỗi khi thay đổi trạng thái tự học' });
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateGroup = (idx: number, updates: Partial<SelfStudyGroupSetting>) => {
    setConfig((prev) => {
      const newGroups = [...prev.groups];
      newGroups[idx] = { ...newGroups[idx], ...updates };
      return { ...prev, groups: newGroups };
    });
  };

  const handleDayToggle = (groupIdx: number, day: string) => {
    if (!isEditing) return;
    const currentDays = config.groups[groupIdx].daysOfWeek || [];
    let updatedDays: string[];
    if (currentDays.includes(day)) {
      updatedDays = currentDays.filter((d) => d !== day);
    } else {
      updatedDays = [...currentDays, day];
    }
    handleUpdateGroup(groupIdx, { daysOfWeek: updatedDays });
  };

  // Helper to format teacher display name
  const getTeacherDisplayName = (identifier: string): string => {
    if (!identifier) return '';
    const found = users.find(
      (u) => u.username.toLowerCase() === identifier.toLowerCase() || u.id === identifier || u.fullName.toLowerCase() === identifier.toLowerCase()
    );
    if (found) {
      return `${found.fullName} (${found.username})`;
    }
    return identifier;
  };

  const handleTeacherChange = (
    groupIdx: number,
    sessionNum: number,
    teacherField: 'teacher1' | 'teacher2',
    value: string
  ) => {
    const group = config.groups[groupIdx];
    const sessionTeachers = { ...(group.sessionTeachers || {}) };
    const currentPair = sessionTeachers[sessionNum] || { teacher1: '', teacher2: '' };

    const updatedPair = {
      ...currentPair,
      [teacherField]: value,
    };
    sessionTeachers[sessionNum] = updatedPair;

    // Also update supervisors array for backward compatibility & display
    const supervisors = [...(group.supervisors || [])];
    const s1Name = getTeacherDisplayName(updatedPair.teacher1);
    const s2Name = getTeacherDisplayName(updatedPair.teacher2);
    let combinedName = '';
    if (s1Name && s2Name) {
      combinedName = `${s1Name} & ${s2Name}`;
    } else {
      combinedName = s1Name || s2Name || `GV phụ trách buổi ${sessionNum}`;
    }
    supervisors[sessionNum - 1] = combinedName;

    handleUpdateGroup(groupIdx, {
      sessionTeachers,
      supervisors,
    });
  };

  const criteriaMax = config.criteriaMaxScores || DEFAULT_CRITERIA_MAX;
  const currentTotalMax =
    (criteriaMax.criteriaChuyenCan || 0) +
    (criteriaMax.criteriaHinhThuc || 0) +
    (criteriaMax.criteriaNoiDung || 0) +
    (criteriaMax.criteriaNeNep || 0) +
    (criteriaMax.criteriaKetQua || 0);

  const handleCriteriaChange = (field: keyof CriteriaMaxScores, val: number) => {
    const updated = {
      ...criteriaMax,
      [field]: Math.max(0, val),
    };
    const total =
      updated.criteriaChuyenCan +
      updated.criteriaHinhThuc +
      updated.criteriaNoiDung +
      updated.criteriaNeNep +
      updated.criteriaKetQua;

    setConfig((prev) => ({
      ...prev,
      criteriaMaxScores: updated,
      totalMaxScore: total,
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    setStatusMsg(null);
    try {
      const payload: SelfStudyConfig = {
        ...config,
        enabled: config.enabled ?? true,
        criteriaMaxScores: config.criteriaMaxScores || DEFAULT_CRITERIA_MAX,
        totalMaxScore: currentTotalMax || 100,
        updatedAt: new Date().toISOString(),
      };
      const res = await apiSaveSelfStudyConfig(payload, token);
      setConfig(res.config);
      setStatusMsg({
        type: 'success',
        text: 'Cập nhật cấu hình & phân công giáo viên chấm điểm tự học thành công!',
      });
      if (onRefreshData) onRefreshData(res.store);
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'Lỗi khi lưu cấu hình tự học' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. BẬT / TẮT TÍNH NĂNG QUẢN LÝ TỰ HỌC CARD */}
      <div className={`p-6 rounded-3xl shadow-sm border transition-all duration-300 ${
        isEnabled
          ? 'bg-gradient-to-br from-white via-emerald-50/40 to-teal-50/30 border-emerald-200 shadow-emerald-900/5'
          : 'bg-gradient-to-br from-white via-slate-50 to-rose-50/30 border-slate-200'
      }`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-xs transition-all ${
              isEnabled
                ? 'bg-emerald-600 text-white shadow-emerald-600/30'
                : 'bg-slate-200 text-slate-500'
            }`}>
              {isEnabled ? <Power className="w-6 h-6 stroke-[2.5]" /> : <PowerOff className="w-6 h-6 stroke-[2.2]" />}
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h3 className="text-base font-black text-slate-900 uppercase tracking-tight">
                  Bật / Tắt Tính Năng Quản Lý Tự Học
                </h3>
                {isEnabled ? (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-black border border-emerald-300">
                    <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse"></span>
                    ĐANG BẬT
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-slate-200 text-slate-700 text-xs font-black border border-slate-300">
                    <span className="w-2 h-2 rounded-full bg-slate-400"></span>
                    ĐANG TẮT
                  </span>
                )}
              </div>
              {!isEnabled && (
                <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
                  Tính năng đang <strong className="text-rose-700 font-bold">TẮT</strong>: Tab <strong className="text-slate-800 font-bold">"Quản lý tự học"</strong> ở thanh bên đã được <strong className="text-rose-700 font-bold">ẩn hoàn toàn</strong> và hệ thống <strong className="text-rose-700 font-bold">không tính thi đua tự học</strong>.
                </p>
              )}
            </div>
          </div>

          {/* Toggle Switch Action Button */}
          <div className="flex items-center gap-3 shrink-0 self-start md:self-center">
            <button
              type="button"
              onClick={handleToggleEnabled}
              disabled={saving || loading}
              className={`relative inline-flex h-11 w-24 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-300 ease-in-out focus:outline-none focus:ring-2 focus:ring-offset-2 shadow-sm ${
                isEnabled
                  ? 'bg-emerald-600 focus:ring-emerald-500'
                  : 'bg-slate-300 hover:bg-slate-400 focus:ring-slate-400'
              } ${saving ? 'opacity-60 cursor-not-allowed' : ''}`}
              title={isEnabled ? 'Nhấn để tắt tính năng tự học' : 'Nhấn để bật tính năng tự học'}
            >
              <span className="sr-only">Bật tắt tính năng tự học</span>
              <span
                className={`pointer-events-none flex items-center justify-center h-10 w-10 transform rounded-full bg-white shadow-md ring-0 transition duration-300 ease-in-out font-black text-[10px] ${
                  isEnabled ? 'translate-x-13 text-emerald-600' : 'translate-x-0 text-slate-400'
                }`}
              >
                {isEnabled ? <Check className="w-5 h-5 stroke-[3]" /> : <X className="w-5 h-5 stroke-[3]" />}
              </span>
              <span
                className={`absolute inset-y-0 flex items-center font-black text-[11px] tracking-wider select-none ${
                  isEnabled ? 'left-2.5 text-white' : 'right-2.5 text-slate-700'
                }`}
              >
                {isEnabled ? 'BẬT' : 'TẮT'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {statusMsg && (
        <div
          className={`p-4 rounded-2xl flex items-center gap-3 text-xs font-bold animate-in fade-in duration-200 ${
            statusMsg.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-rose-50 text-rose-800 border border-rose-200'
          }`}
        >
          {statusMsg.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {!isEnabled ? (
        <div className="bg-slate-50 border border-slate-200 rounded-3xl p-8 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-slate-200 text-slate-500 flex items-center justify-center mx-auto shadow-inner">
            <PowerOff className="w-7 h-7 stroke-[2]" />
          </div>
          <h4 className="text-base font-black text-slate-800 uppercase tracking-tight">
            Tính Năng Quản Lý Tự Học Đang Tắt
          </h4>
          <p className="text-xs text-slate-600 max-w-xl mx-auto leading-relaxed">
            Hệ thống đã ẩn tab <strong>"Quản lý tự học"</strong> trên thanh bên và không tính điểm thi đua tự học vào bảng xếp hạng. 
            Toàn bộ cấu hình phân công giáo viên và dữ liệu trước đó vẫn được lưu trữ an toàn. 
            Gạt công tắc phía trên sang <strong>"BẬT"</strong> để kích hoạt lại và hiển thị phân công giáo viên chấm điểm tự học.
          </p>
        </div>
      ) : (
        <>
          {/* Header Info & Actions */}
          <div className="bg-white p-6 rounded-3xl shadow-xs border border-blue-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-[#00529C] font-extrabold text-sm uppercase tracking-wide">
              <BookOpen className="w-5 h-5 text-[#00529C]" />
              <span>Phân Công Giáo Viên Chấm Điểm Tự Học (2 GV / Buổi)</span>
            </div>

            <div className="flex items-center gap-2">
              {!isEditing ? (
                <button
                  type="button"
                  onClick={() => {
                    setOriginalConfig(JSON.parse(JSON.stringify(config)));
                    setIsEditing(true);
                  }}
                  className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-[#00529C] hover:bg-[#003E78] shadow-xs transition-all cursor-pointer"
                >
                  <Edit3 className="w-4 h-4" />
                  <span>Chỉnh sửa</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (originalConfig) {
                        setConfig(originalConfig);
                      }
                      setIsEditing(false);
                    }}
                    disabled={saving}
                    className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                    <span>Hủy</span>
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      await handleSave();
                      setIsEditing(false);
                    }}
                    disabled={saving}
                    className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-xs transition-all cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>{saving ? 'Đang lưu...' : 'Lưu'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* 6 Criteria Guide Banner */}
          <div className="bg-gradient-to-r from-blue-50 via-indigo-50 to-purple-50 p-4 rounded-2xl border border-blue-200">
            <div className="flex flex-wrap items-center justify-between gap-2 font-bold text-xs text-blue-900 mb-2">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-[#00529C]" />
                <span>Quy Định Chấm Điểm Tự Học Theo 6 Tiêu Chí (Thang Điểm {currentTotalMax}đ / Buổi):</span>
              </div>
              {isEditing && (
                <span className="text-[10px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200 font-semibold">
                  Đang mở chế độ sửa điểm tối đa & phân công
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
              {/* 1. CHUYÊN CẦN */}
              <div className="bg-white p-2.5 rounded-xl border border-blue-100 shadow-2xs">
                <span className="text-slate-500 block text-[10px] font-semibold">1. CHUYÊN CẦN</span>
                {isEditing ? (
                  <div className="flex items-center gap-1 mt-1">
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={criteriaMax.criteriaChuyenCan}
                      onChange={(e) => handleCriteriaChange('criteriaChuyenCan', Number(e.target.value) || 0)}
                      className="w-14 bg-slate-50 border border-slate-300 rounded px-1.5 py-0.5 text-xs font-bold text-[#00529C] text-center focus:bg-white focus:border-[#00529C] focus:outline-none"
                    />
                    <span className="text-[11px] font-bold text-slate-700">điểm</span>
                  </div>
                ) : (
                  <span className="font-extrabold text-[#00529C]">Tối đa {criteriaMax.criteriaChuyenCan} điểm</span>
                )}
              </div>

              {/* 2. HÌNH THỨC */}
              <div className="bg-white p-2.5 rounded-xl border border-blue-100 shadow-2xs">
                <span className="text-slate-500 block text-[10px] font-semibold">2. HÌNH THỨC</span>
                {isEditing ? (
                  <div className="flex items-center gap-1 mt-1">
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={criteriaMax.criteriaHinhThuc}
                      onChange={(e) => handleCriteriaChange('criteriaHinhThuc', Number(e.target.value) || 0)}
                      className="w-14 bg-slate-50 border border-slate-300 rounded px-1.5 py-0.5 text-xs font-bold text-[#00529C] text-center focus:bg-white focus:border-[#00529C] focus:outline-none"
                    />
                    <span className="text-[11px] font-bold text-slate-700">điểm</span>
                  </div>
                ) : (
                  <span className="font-extrabold text-[#00529C]">Tối đa {criteriaMax.criteriaHinhThuc} điểm</span>
                )}
              </div>

              {/* 3. NỘI DUNG */}
              <div className="bg-white p-2.5 rounded-xl border border-blue-100 shadow-2xs">
                <span className="text-slate-500 block text-[10px] font-semibold">3. NỘI DUNG</span>
                {isEditing ? (
                  <div className="flex items-center gap-1 mt-1">
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={criteriaMax.criteriaNoiDung}
                      onChange={(e) => handleCriteriaChange('criteriaNoiDung', Number(e.target.value) || 0)}
                      className="w-14 bg-slate-50 border border-slate-300 rounded px-1.5 py-0.5 text-xs font-bold text-[#00529C] text-center focus:bg-white focus:border-[#00529C] focus:outline-none"
                    />
                    <span className="text-[11px] font-bold text-slate-700">điểm</span>
                  </div>
                ) : (
                  <span className="font-extrabold text-[#00529C]">Tối đa {criteriaMax.criteriaNoiDung} điểm</span>
                )}
              </div>

              {/* 4. NỀ NẾP */}
              <div className="bg-white p-2.5 rounded-xl border border-blue-100 shadow-2xs">
                <span className="text-slate-500 block text-[10px] font-semibold">4. NỀ NẾP</span>
                {isEditing ? (
                  <div className="flex items-center gap-1 mt-1">
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={criteriaMax.criteriaNeNep}
                      onChange={(e) => handleCriteriaChange('criteriaNeNep', Number(e.target.value) || 0)}
                      className="w-14 bg-slate-50 border border-slate-300 rounded px-1.5 py-0.5 text-xs font-bold text-[#00529C] text-center focus:bg-white focus:border-[#00529C] focus:outline-none"
                    />
                    <span className="text-[11px] font-bold text-slate-700">điểm</span>
                  </div>
                ) : (
                  <span className="font-extrabold text-[#00529C]">Tối đa {criteriaMax.criteriaNeNep} điểm</span>
                )}
              </div>

              {/* 5. KẾT QUẢ TỰ HỌC */}
              <div className="bg-white p-2.5 rounded-xl border border-blue-100 shadow-2xs">
                <span className="text-slate-500 block text-[10px] font-semibold">5. KẾT QUẢ TỰ HỌC</span>
                {isEditing ? (
                  <div className="flex items-center gap-1 mt-1">
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={criteriaMax.criteriaKetQua}
                      onChange={(e) => handleCriteriaChange('criteriaKetQua', Number(e.target.value) || 0)}
                      className="w-14 bg-slate-50 border border-slate-300 rounded px-1.5 py-0.5 text-xs font-bold text-[#00529C] text-center focus:bg-white focus:border-[#00529C] focus:outline-none"
                    />
                    <span className="text-[11px] font-bold text-slate-700">điểm</span>
                  </div>
                ) : (
                  <span className="font-extrabold text-[#00529C]">Tối đa {criteriaMax.criteriaKetQua} điểm</span>
                )}
              </div>

              {/* 6. NHẬN XÉT CỦA GV */}
              <div className="bg-white p-2.5 rounded-xl border border-purple-200 bg-purple-50/50 shadow-2xs">
                <span className="text-purple-700 block text-[10px] font-bold">6. NHẬN XÉT CỦA GV</span>
                <span className="font-extrabold text-purple-900">Không tính điểm</span>
              </div>
            </div>
          </div>

          {/* Groups Configuration Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {config.groups.map((grp, gIdx) => {
              const groupGrade = grp.grade || grp.grades?.[0] || 10;
              return (
                <div
                  key={grp.id || gIdx}
                  className={`bg-white rounded-3xl shadow-xs border border-slate-200 overflow-hidden flex flex-col justify-between transition-opacity ${
                    !isEnabled ? 'opacity-75' : ''
                  }`}
                >
                  {/* Card Header */}
                  <div className="bg-[#00529C] text-white p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Users className="w-5 h-5 text-amber-300" />
                        <span className="font-extrabold text-sm">{grp.name}</span>
                      </div>
                      <span className="bg-white/20 text-white text-[11px] font-black px-2.5 py-0.5 rounded-full">
                        Khối {groupGrade}
                      </span>
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="p-5 space-y-4 flex-1">
                    {/* Group Name */}
                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                        Tên nhóm thi đua:
                      </label>
                      <input
                        type="text"
                        disabled={!isEditing}
                        value={grp.name}
                        onChange={(e) => handleUpdateGroup(gIdx, { name: e.target.value })}
                        className={`w-full border rounded-xl px-3 py-2 text-xs font-bold ${
                          isEditing
                            ? 'bg-slate-50 border-slate-300 text-slate-800 focus:bg-white focus:border-[#00529C] focus:outline-none'
                            : 'bg-slate-100 border-slate-200 text-slate-600 cursor-not-allowed'
                        }`}
                      />
                    </div>

                    {/* Sessions Count */}
                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                        Số buổi tự học / tuần:
                      </label>
                      <select
                        disabled={!isEditing}
                        value={grp.sessionsPerWeek || 3}
                        onChange={(e) => {
                          const newCount = Number(e.target.value);
                          handleUpdateGroup(gIdx, {
                            sessionsPerWeek: newCount,
                          });
                        }}
                        className={`w-full border rounded-xl px-3 py-2 text-xs font-bold ${
                          isEditing
                            ? 'bg-slate-50 border-slate-300 text-slate-800 focus:bg-white focus:border-[#00529C] focus:outline-none cursor-pointer'
                            : 'bg-slate-100 border-slate-200 text-slate-600 cursor-not-allowed'
                        }`}
                      >
                        <option value={1}>1 buổi / tuần</option>
                        <option value={2}>2 buổi / tuần</option>
                        <option value={3}>3 buổi / tuần (Chuẩn)</option>
                        <option value={4}>4 buổi / tuần</option>
                        <option value={5}>5 buổi / tuần</option>
                      </select>
                    </div>

                    {/* Days of week */}
                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1 flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-blue-600" />
                        <span>Thứ tự học hàng tuần:</span>
                      </label>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {AVAILABLE_DAYS.map((day) => {
                          const isSelected = (grp.daysOfWeek || []).includes(day);
                          return (
                            <button
                              key={day}
                              type="button"
                              disabled={!isEditing}
                              onClick={() => handleDayToggle(gIdx, day)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                                isSelected
                                  ? 'bg-[#00529C] text-white'
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                              } ${!isEditing ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'}`}
                            >
                              {day}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Assigned 2 Teachers Per Session */}
                    <div className="space-y-3 pt-3 border-t border-slate-200">
                      <div className="flex items-center justify-between">
                        <label className="block text-[11px] font-black text-slate-800 uppercase">
                          2 Giáo viên chấm / buổi:
                        </label>
                        <span className="text-[10px] font-bold text-[#00529C] bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                          Mỗi buổi 2 GV
                        </span>
                      </div>

                      {Array.from({ length: grp.sessionsPerWeek || 3 }).map((_, sIdx) => {
                        const sessionNum = sIdx + 1;
                        const dayName = grp.daysOfWeek?.[sIdx] || `Buổi ${sessionNum}`;
                        const pair = grp.sessionTeachers?.[sessionNum] || {
                          teacher1: '',
                          teacher2: '',
                        };

                        return (
                          <div
                            key={sessionNum}
                            className="bg-slate-50 p-3 rounded-2xl border border-slate-200 space-y-2"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-extrabold text-[#00529C] flex items-center gap-1.5">
                                <span className="w-5 h-5 rounded-full bg-[#00529C] text-white flex items-center justify-center text-[10px]">
                                  {sessionNum}
                                </span>
                                Buổi {sessionNum} ({dayName})
                              </span>
                            </div>

                            {/* Teacher 1 Selector */}
                            <div className="space-y-1">
                              <label className="text-[10px] font-bold text-slate-600 flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-blue-600"></span>
                                Giáo viên 1:
                              </label>
                              <select
                                disabled={!isEditing}
                                value={pair.teacher1 || ''}
                                onChange={(e) =>
                                  handleTeacherChange(gIdx, sessionNum, 'teacher1', e.target.value)
                                }
                                className={`w-full border rounded-xl px-2.5 py-1.5 text-xs font-semibold ${
                                  isEditing
                                    ? 'bg-white border-slate-300 text-slate-800 focus:border-[#00529C] focus:outline-none cursor-pointer'
                                    : 'bg-slate-100 border-slate-200 text-slate-600 cursor-not-allowed'
                                }`}
                              >
                                <option value="">-- Chọn Giáo viên 1 (có quyền chấm) --</option>
                                {eligibleTeachers.map((u) => (
                                  <option key={u.id} value={u.username}>
                                    {u.fullName} ({u.username}) {u.position ? ` - ${u.position}` : ''}
                                  </option>
                                ))}
                                {pair.teacher1 &&
                                  !eligibleTeachers.some((u) => u.username === pair.teacher1) && (
                                    <option value={pair.teacher1}>{pair.teacher1} (Tùy chỉnh)</option>
                                  )}
                              </select>
                            </div>

                            {/* Teacher 2 Selector */}
                            <div className="space-y-1">
                              <label className="text-[10px] font-bold text-slate-600 flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-indigo-600"></span>
                                Giáo viên 2:
                              </label>
                              <select
                                disabled={!isEditing}
                                value={pair.teacher2 || ''}
                                onChange={(e) =>
                                  handleTeacherChange(gIdx, sessionNum, 'teacher2', e.target.value)
                                }
                                className={`w-full border rounded-xl px-2.5 py-1.5 text-xs font-semibold ${
                                  isEditing
                                    ? 'bg-white border-slate-300 text-slate-800 focus:border-[#00529C] focus:outline-none cursor-pointer'
                                    : 'bg-slate-100 border-slate-200 text-slate-600 cursor-not-allowed'
                                }`}
                              >
                                <option value="">-- Chọn Giáo viên 2 (có quyền chấm) --</option>
                                {eligibleTeachers.map((u) => (
                                  <option key={u.id} value={u.username}>
                                    {u.fullName} ({u.username}) {u.position ? ` - ${u.position}` : ''}
                                  </option>
                                ))}
                                {pair.teacher2 &&
                                  !eligibleTeachers.some((u) => u.username === pair.teacher2) && (
                                    <option value={pair.teacher2}>{pair.teacher2} (Tùy chỉnh)</option>
                                  )}
                              </select>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};

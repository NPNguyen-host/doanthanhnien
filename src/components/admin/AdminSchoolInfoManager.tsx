import React, { useState, useEffect } from 'react';
import {
  Building2,
  Calendar,
  Save,
  CheckCircle2,
  AlertCircle,
  Clock,
  ShieldCheck,
  GraduationCap,
  Sparkles,
  Info,
  CalendarDays,
  FileCheck2,
  UserCheck,
  Edit3,
  XCircle,
} from 'lucide-react';
import { SchoolInfo } from '../../types';
import { apiUpdateSchoolInfo } from '../../services/api';

interface AdminSchoolInfoManagerProps {
  token: string;
  schoolInfo: SchoolInfo;
  onRefreshData: (updatedStore?: any) => void;
}

export const AdminSchoolInfoManager: React.FC<AdminSchoolInfoManagerProps> = ({
  token,
  schoolInfo,
  onRefreshData,
}) => {
  const [formData, setFormData] = useState<SchoolInfo>({
    unitName: schoolInfo?.unitName || 'TRƯỜNG THPT NGUYỄN QUANG DIÊU',
    subUnitName: schoolInfo?.subUnitName || 'BAN QUẢN LÝ NỀ NẾP HỌC SINH',
    adminPosition: schoolInfo?.adminPosition || 'BCH Đoàn trường',
    adminFullName: schoolInfo?.adminFullName || 'Nguyễn Phúc Nguyên',
    academicYear: schoolInfo?.academicYear || '2025 - 2026',
    startDateYear: schoolInfo?.startDateYear || '05/09/2025',
    endDateHK1: schoolInfo?.endDateHK1 || '17/01/2026',
    endDateHK2: schoolInfo?.endDateHK2 || '23/05/2026',
    summaryDate: schoolInfo?.summaryDate || '30/05/2026',
  });

  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (schoolInfo && !isEditing) {
      setFormData({
        unitName: schoolInfo.unitName || 'TRƯỜNG THPT NGUYỄN QUANG DIÊU',
        subUnitName: schoolInfo.subUnitName || 'BAN QUẢN LÝ NỀ NẾP HỌC SINH',
        adminPosition: schoolInfo.adminPosition || 'BCH Đoàn trường',
        adminFullName: schoolInfo.adminFullName || 'Nguyễn Phúc Nguyên',
        academicYear: schoolInfo.academicYear || '2025 - 2026',
        startDateYear: schoolInfo.startDateYear || '05/09/2025',
        endDateHK1: schoolInfo.endDateHK1 || '17/01/2026',
        endDateHK2: schoolInfo.endDateHK2 || '23/05/2026',
        summaryDate: schoolInfo.summaryDate || '30/05/2026',
      });
    }
  }, [schoolInfo, isEditing]);

  const handleChange = (field: keyof SchoolInfo, val: string) => {
    setFormData((prev) => ({ ...prev, [field]: val }));
    setMsg(null);
  };

  const handleCancelEdit = () => {
    if (schoolInfo) {
      setFormData({
        unitName: schoolInfo.unitName || 'TRƯỜNG THPT NGUYỄN QUANG DIÊU',
        subUnitName: schoolInfo.subUnitName || 'BAN QUẢN LÝ NỀ NẾP HỌC SINH',
        adminPosition: schoolInfo.adminPosition || 'BCH Đoàn trường',
        adminFullName: schoolInfo.adminFullName || 'Nguyễn Phúc Nguyên',
        academicYear: schoolInfo.academicYear || '2025 - 2026',
        startDateYear: schoolInfo.startDateYear || '05/09/2025',
        endDateHK1: schoolInfo.endDateHK1 || '17/01/2026',
        endDateHK2: schoolInfo.endDateHK2 || '23/05/2026',
        summaryDate: schoolInfo.summaryDate || '30/05/2026',
      });
    }
    setIsEditing(false);
    setMsg(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);

    if (!formData.unitName.trim()) {
      setMsg({ type: 'error', text: 'Vui lòng nhập Tên đơn vị (Trường học)' });
      return;
    }

    setSaving(true);
    try {
      const res = await apiUpdateSchoolInfo(formData, token);
      setMsg({
        type: 'success',
        text: 'Cập nhật thông tin đơn vị và người ký thành công! Toàn bộ hệ thống và các báo cáo đã được tự động đồng bộ.',
      });
      setIsEditing(false);
      if (onRefreshData) {
        onRefreshData(res.store);
      }
      setTimeout(() => {
        setMsg(null);
      }, 4000);
    } catch (err: unknown) {
      if (err instanceof Error) {
        setMsg({ type: 'error', text: err.message });
      } else {
        setMsg({ type: 'error', text: 'Không thể lưu thông tin. Vui lòng thử lại!' });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Info Card */}
      <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-200">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#00529C] border border-blue-200 flex items-center justify-center shadow-xs">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-black text-slate-900 uppercase tracking-tight">
                1. THÔNG TIN ĐƠN VỊ & MỐC THỜI GIAN
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Thiết lập thông tin đơn vị, chức vụ tài khoản quản trị, họ tên người ký và các mốc ngày tháng đồng bộ tự động vào Báo cáo trực tuần và Thống kê thi đua.
              </p>
            </div>
          </div>
        </div>

        {/* Feedback Message */}
        {msg && (
          <div
            className={`mt-4 p-3.5 rounded-2xl text-xs font-semibold flex items-center gap-2 border animate-in fade-in duration-200 ${
              msg.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-700'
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

        {/* Form Container */}
        <form onSubmit={handleSave} className="mt-6 space-y-6">
          {/* Section 1: Thông tin cơ bản đơn vị & Người ký */}
          <div className="bg-slate-50/70 p-5 rounded-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-[#00529C]" />
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">
                  Thông tin đơn vị, chức vụ quản trị & Người ký báo cáo
                </h4>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* 1. Tên đơn vị */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1">
                  <span>1. Tên đơn vị (Trường học)</span>
                  <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  disabled={!isEditing}
                  value={formData.unitName}
                  onChange={(e) => handleChange('unitName', e.target.value)}
                  placeholder="Ví dụ: TRƯỜNG THPT NGUYỄN QUANG DIÊU"
                  className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                    isEditing
                      ? 'bg-white border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00529C] focus:border-[#00529C]'
                      : 'bg-slate-100/90 border border-slate-200 text-slate-700 cursor-not-allowed select-none'
                  }`}
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Tự động đồng bộ lên thanh tiêu đề, menu bên, báo cáo và bảng thống kê.
                </p>
              </div>

              {/* Tên đơn vị trực thuộc / Ban quản lý */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Ban quản lý / Đơn vị trực thuộc
                </label>
                <input
                  type="text"
                  disabled={!isEditing}
                  value={formData.subUnitName || ''}
                  onChange={(e) => handleChange('subUnitName', e.target.value)}
                  placeholder="Ví dụ: BAN QUẢN LÝ NỀ NẾP HỌC SINH"
                  className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                    isEditing
                      ? 'bg-white border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00529C] focus:border-[#00529C]'
                      : 'bg-slate-100/90 border border-slate-200 text-slate-700 cursor-not-allowed select-none'
                  }`}
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Mặc định: BAN QUẢN LÝ NỀ NẾP HỌC SINH
                </p>
              </div>

              {/* 2. Chức vụ của tài khoản admin / chức danh ký */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                  <span>2. Chức vụ tài khoản admin & Chức danh ký</span>
                  <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  disabled={!isEditing}
                  value={formData.adminPosition}
                  onChange={(e) => handleChange('adminPosition', e.target.value)}
                  placeholder="Ví dụ: BCH Đoàn trường hoặc Bí thư Đoàn trường"
                  className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                    isEditing
                      ? 'bg-white border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00529C] focus:border-[#00529C]'
                      : 'bg-slate-100/90 border border-slate-200 text-slate-700 cursor-not-allowed select-none'
                  }`}
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Hiển thị chức danh trên thanh đầu trang, thẻ tài khoản và góc ký duyệt.
                </p>
              </div>

              {/* 3. Họ và tên người ký Báo cáo trực tuần và Thống kê thi đua */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1">
                  <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>3. Họ và tên người ký Báo cáo & Thống kê thi đua</span>
                  <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  disabled={!isEditing}
                  value={formData.adminFullName || ''}
                  onChange={(e) => handleChange('adminFullName', e.target.value)}
                  placeholder="Ví dụ: Nguyễn Phúc Nguyên hoặc Phan Hữu Hạnh"
                  className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                    isEditing
                      ? 'bg-white border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00529C] focus:border-[#00529C]'
                      : 'bg-slate-100/90 border border-slate-200 text-slate-700 cursor-not-allowed select-none'
                  }`}
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Tự động đồng bộ vào chữ ký Báo cáo trực tuần và Thống kê thi đua.
                </p>
              </div>

              {/* 4. Năm học */}
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                  <span>4. Năm học</span>
                  <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  disabled={!isEditing}
                  value={formData.academicYear}
                  onChange={(e) => handleChange('academicYear', e.target.value)}
                  placeholder="Ví dụ: 2025 - 2026 hoặc 2026 - 2027"
                  className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all max-w-md ${
                    isEditing
                      ? 'bg-white border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00529C] focus:border-[#00529C]'
                      : 'bg-slate-100/90 border border-slate-200 text-slate-700 cursor-not-allowed select-none'
                  }`}
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Hiển thị trong tiêu đề Bảng thống kê thi đua, Báo cáo tuần và toàn bộ văn bản.
                </p>
              </div>
            </div>
          </div>

          {/* Section 2: Mốc thời gian năm học & Học kỳ */}
          <div className="bg-slate-50/70 p-5 rounded-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-emerald-700" />
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">
                  Mốc ngày tháng học kì & Tính toán thống kê thi đua
                </h4>
              </div>
              <span className="text-[11px] bg-blue-100 text-[#00529C] px-2.5 py-0.5 rounded-full font-bold">
                Định dạng: DD/MM/YYYY
              </span>
            </div>

            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2.5">
              <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong>Quy tắc thời gian:</strong> Các ngày <em>(Ngày kết thúc HKI, Ngày kết thúc HKII, Ngày tổng kết)</em> được sử dụng làm thời gian ký và làm mốc thời gian hiển thị chính xác trong mục <strong>Thống kê thi đua</strong> (HKI, HKII và Cả năm).
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* 5. Ngày bắt đầu năm học */}
              <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  5. Ngày bắt đầu năm học
                </label>
                <input
                  type="text"
                  required
                  disabled={!isEditing}
                  value={formData.startDateYear}
                  onChange={(e) => handleChange('startDateYear', e.target.value)}
                  placeholder="05/09/2025"
                  className={`w-full px-3 py-2 rounded-lg text-xs font-mono font-bold transition-all ${
                    isEditing
                      ? 'bg-slate-50 border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00529C] focus:bg-white'
                      : 'bg-slate-100 border border-slate-200 text-slate-600 cursor-not-allowed select-none'
                  }`}
                />
                <span className="text-[10px] text-slate-400 mt-1 block">Mặc định: 05/09/2025</span>
              </div>

              {/* 6. Ngày kết thúc HKI */}
              <div className="bg-white p-3.5 rounded-xl border border-blue-200 shadow-2xs">
                <label className="block text-[11px] font-bold text-[#00529C] mb-1">
                  6. Ngày kết thúc HKI
                </label>
                <input
                  type="text"
                  required
                  disabled={!isEditing}
                  value={formData.endDateHK1}
                  onChange={(e) => handleChange('endDateHK1', e.target.value)}
                  placeholder="17/01/2026"
                  className={`w-full px-3 py-2 rounded-lg text-xs font-mono font-bold transition-all ${
                    isEditing
                      ? 'bg-blue-50/50 border border-blue-300 text-blue-950 focus:outline-none focus:ring-2 focus:ring-[#00529C] focus:bg-white'
                      : 'bg-slate-100 border border-slate-200 text-slate-600 cursor-not-allowed select-none'
                  }`}
                />
                <span className="text-[10px] text-blue-600 mt-1 block">Dùng ký Thống kê HKI</span>
              </div>

              {/* 7. Ngày kết thúc HKII */}
              <div className="bg-white p-3.5 rounded-xl border border-emerald-200 shadow-2xs">
                <label className="block text-[11px] font-bold text-emerald-800 mb-1">
                  7. Ngày kết thúc HKII
                </label>
                <input
                  type="text"
                  required
                  disabled={!isEditing}
                  value={formData.endDateHK2}
                  onChange={(e) => handleChange('endDateHK2', e.target.value)}
                  placeholder="23/05/2026"
                  className={`w-full px-3 py-2 rounded-lg text-xs font-mono font-bold transition-all ${
                    isEditing
                      ? 'bg-emerald-50/50 border border-emerald-300 text-emerald-950 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white'
                      : 'bg-slate-100 border border-slate-200 text-slate-600 cursor-not-allowed select-none'
                  }`}
                />
                <span className="text-[10px] text-emerald-700 mt-1 block">Dùng ký Thống kê HKII</span>
              </div>

              {/* 8. Ngày tổng kết */}
              <div className="bg-white p-3.5 rounded-xl border border-purple-200 shadow-2xs">
                <label className="block text-[11px] font-bold text-purple-900 mb-1">
                  8. Ngày tổng kết (Cả năm)
                </label>
                <input
                  type="text"
                  required
                  disabled={!isEditing}
                  value={formData.summaryDate}
                  onChange={(e) => handleChange('summaryDate', e.target.value)}
                  placeholder="30/05/2026"
                  className={`w-full px-3 py-2 rounded-lg text-xs font-mono font-bold transition-all ${
                    isEditing
                      ? 'bg-purple-50/50 border border-purple-300 text-purple-950 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white'
                      : 'bg-slate-100 border border-slate-200 text-slate-600 cursor-not-allowed select-none'
                  }`}
                />
                <span className="text-[10px] text-purple-700 mt-1 block">Dùng ký Thống kê Cả năm</span>
              </div>
            </div>
          </div>

          {/* Action Buttons: Chỉnh sửa vs (Hủy bỏ & Lưu & Cập nhật thông tin) */}
          <div className="flex items-center justify-end gap-3 pt-2">
            {!isEditing ? (
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="px-6 py-2.5 bg-[#00529C] hover:bg-[#003E78] text-white rounded-2xl font-bold text-xs flex items-center gap-2 shadow-md cursor-pointer transition-all active:scale-95"
              >
                <Edit3 className="w-4 h-4" />
                <span>Chỉnh sửa</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  disabled={saving}
                  className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-all active:scale-95 disabled:opacity-50"
                >
                  <XCircle className="w-4 h-4 text-slate-500" />
                  <span>Hủy bỏ</span>
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2.5 bg-[#00529C] hover:bg-[#003E78] disabled:opacity-50 text-white rounded-2xl font-bold text-xs flex items-center gap-2 shadow-md cursor-pointer transition-all active:scale-95"
                >
                  {saving ? (
                    <>
                      <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                      <span>Đang lưu thông tin...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>Lưu & Cập nhật thông tin</span>
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};

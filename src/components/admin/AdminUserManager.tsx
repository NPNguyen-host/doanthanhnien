import React, { useState, useEffect } from 'react';
import {
  UserPlus,
  Shield,
  UserCheck,
  Trash2,
  KeyRound,
  AlertCircle,
  CheckCircle2,
  User,
  Briefcase,
  RotateCcw,
  Edit2,
  X,
  Save,
  RefreshCw,
} from 'lucide-react';
import { UserAccount, UserPermission, SchoolInfo } from '../../types';
import { apiGetUsers, apiSaveUser, apiDeleteUser, apiResetUserPassword } from '../../services/api';
import { pullStoreFromGoogleSheets } from '../../services/googleSheetsService';

interface AdminUserManagerProps {
  token: string;
  schoolInfo?: SchoolInfo;
  onRefreshData?: (updatedStore?: any) => void;
}

export const AdminUserManager: React.FC<AdminUserManagerProps> = ({ token, schoolInfo, onRefreshData }) => {
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [loading, setLoading] = useState(false);
  const [syncingSheets, setSyncingSheets] = useState(false);
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Form states for creating new user
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('123');
  const [position, setPosition] = useState('');
  const [role, setRole] = useState<'admin' | 'user'>('user');
  const [permVipham, setPermVipham] = useState(true);
  const [permSdb, setPermSdb] = useState(false);
  const [permTuHoc, setPermTuHoc] = useState(false);
  const [permAdmin, setPermAdmin] = useState(false);

  // Edit Permissions Modal state
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [editPermVipham, setEditPermVipham] = useState(true);
  const [editPermSdb, setEditPermSdb] = useState(false);
  const [editPermTuHoc, setEditPermTuHoc] = useState(false);
  const [editPermAdmin, setEditPermAdmin] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete & Reset Confirmation Modals state
  const [userToDelete, setUserToDelete] = useState<UserAccount | null>(null);
  const [deletingUser, setDeletingUser] = useState(false);
  const [userToReset, setUserToReset] = useState<UserAccount | null>(null);
  const [resettingUser, setResettingUser] = useState(false);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const data = await apiGetUsers(token);
      setUsers(data || []);
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Không thể tải danh sách tài khoản' });
    } finally {
      setLoading(false);
    }
  };

  const handleSyncFromGoogleSheets = async () => {
    setSyncingSheets(true);
    setMsg(null);
    try {
      const res = await pullStoreFromGoogleSheets(token);
      if (res.success) {
        setMsg({
          type: 'success',
          text: 'Đã đồng bộ thành công danh sách tài khoản từ Supabase (Sheet TAI_KHOAN)! Các tài khoản mới thêm đã được kích hoạt với mật khẩu mặc định 123 (yêu cầu đổi mật khẩu ở lần đăng nhập đầu tiên).',
        });
        await loadUsers();
        if (onRefreshData && res.updatedStore) onRefreshData(res.updatedStore);
      } else {
        setMsg({
          type: 'error',
          text: res.message || 'Không thể đồng bộ dữ liệu từ Supabase.',
        });
      }
    } catch (err: any) {
      setMsg({
        type: 'error',
        text: err.message || 'Lỗi khi đồng bộ từ Supabase.',
      });
    } finally {
      setSyncingSheets(false);
    }
  };

  useEffect(() => {
    if (token) {
      loadUsers();
    }
  }, [token]);

  const resetCreateForm = () => {
    setFullName('');
    setUsername('');
    setPassword('123');
    setPosition('');
    setRole('user');
    setPermVipham(true);
    setPermSdb(false);
    setPermTuHoc(false);
    setPermAdmin(false);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);

    const isAdministrator = permAdmin || role === 'admin';
    const permissions: UserPermission[] = [];
    if (isAdministrator) {
      permissions.push('admin', 'nhap_vipham', 'nhap_sdb', 'nhap_tuhoc');
    } else {
      if (permVipham) permissions.push('nhap_vipham');
      if (permSdb) permissions.push('nhap_sdb');
      if (permTuHoc) permissions.push('nhap_tuhoc');
    }

    try {
      const payload: Partial<UserAccount> = {
        fullName: fullName.trim(),
        username: username.trim(),
        position: position.trim() || (isAdministrator ? 'BCH Đoàn trường' : 'Cán bộ Trực tuần'),
        role: isAdministrator ? 'admin' : 'user',
        permissions,
        password: password.trim() || '123',
      };

      const res = await apiSaveUser(payload, token);
      setUsers(res.users);
      setMsg({
        type: 'success',
        text: `Đã tạo mới tài khoản "${payload.fullName}" thành công! (Mật khẩu mặc định: ${payload.password})`,
      });
      resetCreateForm();
      if (onRefreshData) onRefreshData(res.store);
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Lỗi khi tạo tài khoản' });
    }
  };

  // Open Edit Permissions Modal
  const handleOpenEditModal = (u: UserAccount) => {
    setEditingUser(u);
    const isUserAdmin = u.role === 'admin' || (u.permissions && u.permissions.includes('admin'));
    setEditPermAdmin(isUserAdmin);
    setEditPermVipham(isUserAdmin || (u.permissions && u.permissions.includes('nhap_vipham')));
    setEditPermSdb(isUserAdmin || (u.permissions && u.permissions.includes('nhap_sdb')));
    setEditPermTuHoc(isUserAdmin || (u.permissions && u.permissions.includes('nhap_tuhoc')));
    setIsEditModalOpen(true);
  };

  // Save Edit Permissions
  const handleSavePermissions = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setMsg(null);
    setSavingEdit(true);

    const isAdministrator = editPermAdmin;
    const permissions: UserPermission[] = [];
    if (isAdministrator) {
      permissions.push('admin', 'nhap_vipham', 'nhap_sdb', 'nhap_tuhoc');
    } else {
      if (editPermVipham) permissions.push('nhap_vipham');
      if (editPermSdb) permissions.push('nhap_sdb');
      if (editPermTuHoc) permissions.push('nhap_tuhoc');
    }

    try {
      const payload: Partial<UserAccount> = {
        id: editingUser.id,
        fullName: editingUser.fullName,
        username: editingUser.username,
        position: editingUser.position,
        role: isAdministrator ? 'admin' : 'user',
        permissions,
      };

      const res = await apiSaveUser(payload, token);
      setUsers(res.users);
      setIsEditModalOpen(false);
      setEditingUser(null);
      setMsg({
        type: 'success',
        text: `Đã cập nhật Phân Quyền Chức Năng cho tài khoản "${editingUser.fullName}" thành công!`,
      });
      if (onRefreshData) onRefreshData(res.store);
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Lỗi khi cập nhật phân quyền tài khoản' });
    } finally {
      setSavingEdit(false);
    }
  };

  // Reset Password to 123
  const handleConfirmResetPassword = async () => {
    if (!userToReset) return;
    setMsg(null);
    setResettingUser(true);
    try {
      const res = await apiResetUserPassword(userToReset.id, token);
      setUsers(res.users);
      setMsg({
        type: 'success',
        text: `Đã đặt lại mật khẩu tài khoản "${userToReset.fullName}" (@${userToReset.username}) về mặc định 123 thành công!`,
      });
      setUserToReset(null);
      if (onRefreshData) onRefreshData(res.store);
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Lỗi khi đặt lại mật khẩu' });
    } finally {
      setResettingUser(false);
    }
  };

  // Delete User
  const handleConfirmDeleteUser = async () => {
    if (!userToDelete) return;
    setMsg(null);
    setDeletingUser(true);
    try {
      const res = await apiDeleteUser(userToDelete.id, token);
      setUsers(res.users);
      setMsg({ type: 'success', text: `Đã xóa tài khoản "${userToDelete.fullName}" (@${userToDelete.username}) khỏi hệ thống thành công.` });
      setUserToDelete(null);
      if (onRefreshData) onRefreshData(res.store);
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Lỗi khi xóa tài khoản' });
    } finally {
      setDeletingUser(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {msg && (
        <div
          className={`p-4 rounded-xl border text-xs font-semibold flex items-center gap-2.5 ${
            msg.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-red-50 text-red-800 border-red-200'
          }`}
        >
          {msg.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
          )}
          <span>{msg.text}</span>
        </div>
      )}

      {/* Account Creation Form */}
      <div className="bg-white p-6 rounded-3xl shadow-xs border border-blue-100">
        <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-100">
          <h4 className="text-sm font-extrabold text-[#00529C] uppercase flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-[#00529C]" />
            <span>Tạo tài khoản</span>
          </h4>
        </div>

        <form onSubmit={handleCreateUser} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Full Name */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Họ và Tên người dùng / Giáo viên <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ví dụ: Thầy Nguyễn Văn A"
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
                />
              </div>
            </div>

            {/* Position */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Chức vụ công tác / Đoàn thể
              </label>
              <div className="relative">
                <Briefcase className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                <input
                  type="text"
                  value={position}
                  onChange={(e) => setPosition(e.target.value)}
                  placeholder="Ví dụ: Phó Bí thư Đoàn, GVCN 10A1..."
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
                />
              </div>
            </div>

            {/* Username */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Tên đăng nhập <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <UserCheck className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Ví dụ: gv_nguyenvana"
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
                />
              </div>
            </div>
          </div>

          {/* Permissions Selection */}
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-extrabold text-slate-800 uppercase tracking-wide">
                Phân Quyền Chức Năng Cập Nhật:
              </label>
              {permAdmin && (
                <span className="text-[11px] text-amber-700 font-bold bg-amber-100 px-2 py-0.5 rounded-full">
                  ★ Quyền Quản trị viên bao gồm toàn quyền (Vi phạm, SĐB, Tự học)
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              <label className="flex items-center gap-2.5 bg-white p-3 rounded-xl border border-slate-200 cursor-pointer hover:border-blue-400 transition-colors">
                <input
                  type="checkbox"
                  checked={permAdmin || permVipham}
                  disabled={permAdmin}
                  onChange={(e) => setPermVipham(e.target.checked)}
                  className="w-4 h-4 text-[#00529C] rounded border-slate-300 focus:ring-[#00529C]"
                />
                <div>
                  <span className="text-xs font-bold text-slate-800 block">1. Nhập Vi phạm</span>
                  <span className="text-[11px] text-slate-500 block">Ghi nhận vi phạm & trừ điểm</span>
                </div>
              </label>

              <label className="flex items-center gap-2.5 bg-white p-3 rounded-xl border border-slate-200 cursor-pointer hover:border-emerald-400 transition-colors">
                <input
                  type="checkbox"
                  checked={permAdmin || permSdb}
                  disabled={permAdmin}
                  onChange={(e) => setPermSdb(e.target.checked)}
                  className="w-4 h-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
                />
                <div>
                  <span className="text-xs font-bold text-slate-800 block">2. Nhập điểm SĐB</span>
                  <span className="text-[11px] text-slate-500 block">Nhập và tính điểm tiết học SĐB</span>
                </div>
              </label>

              <label className="flex items-center gap-2.5 bg-white p-3 rounded-xl border border-slate-200 cursor-pointer hover:border-purple-400 transition-colors">
                <input
                  type="checkbox"
                  checked={permAdmin || permTuHoc}
                  disabled={permAdmin}
                  onChange={(e) => setPermTuHoc(e.target.checked)}
                  className="w-4 h-4 text-purple-600 rounded border-slate-300 focus:ring-purple-500"
                />
                <div>
                  <span className="text-xs font-bold text-slate-800 block">3. Chấm điểm Tự học</span>
                  <span className="text-[11px] text-slate-500 block">Chấm 6 tiêu chí buổi tự học</span>
                </div>
              </label>

              <label className="flex items-center gap-2.5 bg-white p-3 rounded-xl border border-amber-300 bg-amber-50/30 cursor-pointer hover:border-amber-500 transition-colors">
                <input
                  type="checkbox"
                  checked={permAdmin}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setPermAdmin(checked);
                    if (checked) {
                      setRole('admin');
                      setPermVipham(true);
                      setPermSdb(true);
                      setPermTuHoc(true);
                    }
                  }}
                  className="w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500"
                />
                <div>
                  <span className="text-xs font-bold text-amber-950 block">Quyền quản trị viên</span>
                  <span className="text-[11px] text-amber-800 block">Toàn quyền hệ thống</span>
                </div>
              </label>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="bg-[#00529C] hover:bg-[#003E78] text-white font-bold text-xs py-2.5 px-6 rounded-xl shadow-xs transition-all flex items-center gap-2 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Tạo tài khoản</span>
            </button>
          </div>
        </form>
      </div>

      {/* Edit Permissions Modal (Only allows editing "Phân Quyền Chức Năng Cập Nhật") */}
      {isEditModalOpen && editingUser && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200"
          onClick={() => setIsEditModalOpen(false)}
        >
          <div
            className="bg-white w-full max-w-2xl rounded-3xl p-6 md:p-8 shadow-2xl border border-blue-100 my-auto relative animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-200">
              <div className="flex items-start gap-2.5">
                <div className="p-2 bg-blue-50 rounded-xl border border-blue-200 mt-0.5">
                  <Edit2 className="w-5 h-5 text-[#00529C]" />
                </div>
                <div>
                  <h3 className="text-slate-900 text-base font-extrabold flex items-center gap-2">
                    <span>SỬA PHÂN QUYỀN TÀI KHOẢN</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Chỉnh sửa quyền hạn truy cập và cập nhật dữ liệu cho tài khoản người dùng.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                title="Đóng hộp thoại"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Read-only User Summary Card */}
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 mb-5">
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-[#00529C]" />
                <span>Thông tin tài khoản (Chỉ đọc)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-white p-2.5 rounded-xl border border-slate-200/80">
                  <span className="text-[10px] text-slate-400 font-bold block">Họ và Tên</span>
                  <span className="text-xs font-bold text-slate-900 block truncate">{editingUser.fullName}</span>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-slate-200/80">
                  <span className="text-[10px] text-slate-400 font-bold block">Tên đăng nhập</span>
                  <span className="text-xs font-mono font-bold text-[#00529C] block truncate">@{editingUser.username}</span>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-slate-200/80">
                  <span className="text-[10px] text-slate-400 font-bold block">Chức vụ</span>
                  <span className="text-xs font-semibold text-slate-700 block truncate">{editingUser.position || 'Cán bộ Trực tuần'}</span>
                </div>
              </div>
            </div>

            {/* Permissions Form */}
            <form onSubmit={handleSavePermissions} className="space-y-5">
              <div className="bg-blue-50/40 p-4 rounded-2xl border border-blue-200/70 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-extrabold text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
                    <Shield className="w-4 h-4 text-amber-500" />
                    <span>Phân Quyền Chức Năng Cập Nhật:</span>
                  </label>
                  {editPermAdmin && (
                    <span className="text-[11px] text-amber-800 font-bold bg-amber-100 border border-amber-200 px-2 py-0.5 rounded-full">
                      ★ Quản trị viên (Toàn quyền)
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  {/* 1. Nhập Vi phạm */}
                  <label className="flex items-start gap-2.5 bg-white p-3 rounded-xl border border-slate-200 cursor-pointer hover:border-blue-400 transition-colors">
                    <input
                      type="checkbox"
                      checked={editPermAdmin || editPermVipham}
                      disabled={editPermAdmin}
                      onChange={(e) => setEditPermVipham(e.target.checked)}
                      className="w-4 h-4 text-[#00529C] rounded border-slate-300 focus:ring-[#00529C] mt-0.5"
                    />
                    <div>
                      <span className="text-xs font-bold text-slate-800 block">1. Nhập Vi phạm</span>
                      <span className="text-[11px] text-slate-500 block">Ghi nhận vi phạm & trừ điểm chi đoàn</span>
                    </div>
                  </label>

                  {/* 2. Nhập điểm SĐB */}
                  <label className="flex items-start gap-2.5 bg-white p-3 rounded-xl border border-slate-200 cursor-pointer hover:border-emerald-400 transition-colors">
                    <input
                      type="checkbox"
                      checked={editPermAdmin || editPermSdb}
                      disabled={editPermAdmin}
                      onChange={(e) => setEditPermSdb(e.target.checked)}
                      className="w-4 h-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500 mt-0.5"
                    />
                    <div>
                      <span className="text-xs font-bold text-slate-800 block">2. Nhập điểm SĐB</span>
                      <span className="text-[11px] text-slate-500 block">Nhập và tính điểm tiết học Sổ Đầu Bài</span>
                    </div>
                  </label>

                  {/* 3. Chấm điểm Tự học */}
                  <label className="flex items-start gap-2.5 bg-white p-3 rounded-xl border border-slate-200 cursor-pointer hover:border-purple-400 transition-colors">
                    <input
                      type="checkbox"
                      checked={editPermAdmin || editPermTuHoc}
                      disabled={editPermAdmin}
                      onChange={(e) => setEditPermTuHoc(e.target.checked)}
                      className="w-4 h-4 text-purple-600 rounded border-slate-300 focus:ring-purple-500 mt-0.5"
                    />
                    <div>
                      <span className="text-xs font-bold text-slate-800 block">3. Chấm điểm Tự học</span>
                      <span className="text-[11px] text-slate-500 block">Chấm 6 tiêu chí buổi tự học (thang 100đ)</span>
                    </div>
                  </label>

                  {/* 4. Quyền Quản trị viên */}
                  <label className="flex items-start gap-2.5 bg-amber-50/50 p-3 rounded-xl border border-amber-300 cursor-pointer hover:border-amber-500 transition-colors">
                    <input
                      type="checkbox"
                      checked={editPermAdmin}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setEditPermAdmin(checked);
                        if (checked) {
                          setEditPermVipham(true);
                          setEditPermSdb(true);
                          setEditPermTuHoc(true);
                        }
                      }}
                      className="w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500 mt-0.5"
                    />
                    <div>
                      <span className="text-xs font-bold text-amber-950 block">Quyền Quản trị viên</span>
                      <span className="text-[11px] text-amber-800 block">Toàn quyền cấu hình và quản trị hệ thống</span>
                    </div>
                  </label>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs py-2.5 px-4 rounded-xl transition-all cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="bg-[#00529C] hover:bg-[#003E78] text-white font-bold text-xs py-2.5 px-5 rounded-xl shadow-xs active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingEdit ? 'Đang lưu...' : 'Lưu Phân Quyền'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Users Table */}
      <div className="bg-white rounded-3xl shadow-xs border border-blue-100 overflow-hidden">
        <div className="bg-slate-100/80 px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <h4 className="text-sm font-extrabold text-slate-800 uppercase flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-[#00529C]" />
            <span>Danh Sách Tài Khoản Hệ Thống ({users.length + 1})</span>
          </h4>

          <button
            type="button"
            onClick={handleSyncFromGoogleSheets}
            disabled={syncingSheets || loading}
            className="flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-3.5 py-2 rounded-xl shadow-xs transition-all active:scale-95 cursor-pointer disabled:opacity-60"
            title="Đồng bộ ngay danh sách tài khoản từ sheet TAI_KHOAN trên Supabase"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingSheets ? 'animate-spin' : ''}`} />
            <span>{syncingSheets ? 'Đang đồng bộ...' : 'Đồng bộ từ Supabase'}</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                <th className="py-3 px-4">STT</th>
                <th className="py-3 px-4">Họ và Tên</th>
                <th className="py-3 px-4">Chức Vụ</th>
                <th className="py-3 px-4">Tên Đăng Nhập</th>
                <th className="py-3 px-4">Vai Trò</th>
                <th className="py-3 px-4">Quyền Chức Năng</th>
                <th className="py-3 px-4 text-center w-32">Thao Tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-800 font-medium">
              {/* Default Admin Account */}
              <tr className="bg-amber-50/40 hover:bg-amber-50/70 transition-colors">
                <td className="py-3 px-4 font-bold text-slate-400">0</td>
                <td className="py-3 px-4 font-bold text-amber-950 flex items-center gap-2">
                  <Shield className="w-4 h-4 text-amber-600" />
                  <div>
                    <span>{schoolInfo?.adminFullName || 'Nguyễn Phúc Nguyên'}</span>
                    <span className="block text-[10px] text-amber-700 font-medium">ADMINISTRATOR (Tài khoản Quản trị)</span>
                  </div>
                </td>
                <td className="py-3 px-4 font-bold text-blue-900">
                  {schoolInfo?.adminPosition || 'Phó Bí thư Đoàn trường'}
                </td>
                <td className="py-3 px-4 font-mono font-bold text-amber-900">admin.c3nguyenquangdieu</td>
                <td className="py-3 px-4">
                  <span className="bg-amber-200 text-amber-900 px-2 py-0.5 rounded-full font-bold text-[10px] uppercase">
                    Admin
                  </span>
                </td>
                <td className="py-3 px-4">
                  <div className="flex flex-wrap gap-1">
                    <span className="bg-blue-100 text-blue-800 px-2 py-0.5 rounded text-[10px] font-bold">
                      1. Nhập vi phạm
                    </span>
                    <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded text-[10px] font-bold">
                      2. Nhập điểm SĐB
                    </span>
                    <span className="bg-purple-100 text-purple-800 px-2 py-0.5 rounded text-[10px] font-bold">
                      3. Chấm điểm Tự học
                    </span>
                    <span className="bg-amber-100 text-amber-900 px-2 py-0.5 rounded text-[10px] font-bold">
                      Quản trị toàn quyền
                    </span>
                  </div>
                </td>
                <td className="py-3 px-4 text-center font-mono text-[11px] text-slate-400">
                  Mặc định
                </td>
              </tr>

              {/* Custom Users */}
              {users
                .filter(
                  (u) =>
                    u.username.toLowerCase() !== 'admin.c3nguyenquangdieu' &&
                    u.id !== 'admin_system'
                )
                .map((u, idx) => {
                const isUserAdmin = u.role === 'admin' || (u.permissions && u.permissions.includes('admin'));
                return (
                  <tr key={u.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4 text-slate-500 font-bold">{idx + 1}</td>
                    <td className="py-3 px-4 font-bold text-slate-900">{u.fullName}</td>
                    <td className="py-3 px-4 font-semibold text-slate-700">
                      {u.position || (isUserAdmin ? 'BCH Đoàn trường' : 'Cán bộ Trực tuần')}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-[#00529C]">
                      <div>@{u.username}</div>
                      {u.mustChangePassword && (
                        <span className="inline-block mt-0.5 text-[9px] font-sans font-bold text-rose-700 bg-rose-50 border border-rose-200 px-1.5 py-0.2 rounded">
                          Cần đổi MK lần đầu (123)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {isUserAdmin ? (
                        <span className="bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full font-bold text-[10px] uppercase">
                          Admin
                        </span>
                      ) : (
                        <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full font-bold text-[10px] uppercase">
                          Người dùng
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap gap-1">
                        {(isUserAdmin || u.permissions?.includes('nhap_vipham')) && (
                          <span className="bg-blue-100 text-blue-800 px-2 py-0.5 rounded text-[10px] font-bold">
                            1. Nhập vi phạm
                          </span>
                        )}
                        {(isUserAdmin || u.permissions?.includes('nhap_sdb')) && (
                          <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded text-[10px] font-bold">
                            2. Nhập điểm SĐB
                          </span>
                        )}
                        {(isUserAdmin || u.permissions?.includes('nhap_tuhoc')) && (
                          <span className="bg-purple-100 text-purple-800 px-2 py-0.5 rounded text-[10px] font-bold">
                            3. Chấm điểm Tự học
                          </span>
                        )}
                        {isUserAdmin && (
                          <span className="bg-amber-100 text-amber-900 px-2 py-0.5 rounded text-[10px] font-bold">
                            Quản trị viên
                          </span>
                        )}
                        {!isUserAdmin && (!u.permissions || u.permissions.length === 0) && (
                          <span className="text-slate-400 text-[11px] italic">Chưa cấp quyền</span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        {/* 1. Sửa Phân Quyền (Icon only) */}
                        <button
                          onClick={() => handleOpenEditModal(u)}
                          className="p-1.5 text-[#00529C] hover:text-[#003E78] hover:bg-blue-100/70 bg-blue-50 border border-blue-200/60 rounded-lg transition-colors cursor-pointer"
                          title="Sửa phân quyền chức năng"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>

                        {/* 2. Reset Mật khẩu về 123 (Icon only) */}
                        <button
                          onClick={() => setUserToReset(u)}
                          className="p-1.5 text-amber-700 hover:text-amber-900 hover:bg-amber-100/70 bg-amber-50 border border-amber-200/60 rounded-lg transition-colors cursor-pointer"
                          title="Reset mật khẩu về mặc định 123"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>

                        {/* 3. Xóa tài khoản (Icon only) */}
                        <button
                          onClick={() => setUserToDelete(u)}
                          className="p-1.5 text-red-600 hover:text-red-800 hover:bg-red-100/70 bg-red-50 border border-red-200/60 rounded-lg transition-colors cursor-pointer"
                          title="Xóa tài khoản"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {users.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400 italic">
                    Chưa tạo thêm tài khoản phụ nào. Hãy sử dụng form ở trên để cấp tài khoản cho Giáo viên.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Delete User Confirmation Modal */}
      {userToDelete && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200"
          onClick={() => !deletingUser && setUserToDelete(null)}
        >
          <div
            className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl border border-red-100 my-auto relative animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3 mb-4">
              <div className="p-3 bg-red-100 text-red-600 rounded-2xl shrink-0">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Xác nhận xóa tài khoản?
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Hành động này sẽ xóa hoàn toàn tài khoản khỏi hệ thống và không thể khôi phục.
                </p>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 mb-5 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Họ và tên:</span>
                <span className="font-bold text-slate-900">{userToDelete.fullName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Tên đăng nhập:</span>
                <span className="font-mono font-bold text-[#00529C]">@{userToDelete.username}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Chức vụ:</span>
                <span className="font-semibold text-slate-700">{userToDelete.position || 'Cán bộ'}</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={deletingUser}
                onClick={() => setUserToDelete(null)}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all cursor-pointer disabled:opacity-50"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={deletingUser}
                onClick={handleConfirmDeleteUser}
                className="px-5 py-2.5 bg-red-600 hover:bg-red-700 active:scale-95 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {deletingUser ? (
                  <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    <span>Xác nhận xóa</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset Password Confirmation Modal */}
      {userToReset && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200"
          onClick={() => !resettingUser && setUserToReset(null)}
        >
          <div
            className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl border border-amber-100 my-auto relative animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3 mb-4">
              <div className="p-3 bg-amber-100 text-amber-700 rounded-2xl shrink-0">
                <RotateCcw className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Đặt lại mật khẩu về mặc định
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Mật khẩu sẽ được khôi phục về <strong className="text-amber-700">123</strong>.
                </p>
              </div>
            </div>

            <div className="bg-amber-50/60 border border-amber-200 rounded-2xl p-3.5 mb-5 space-y-1.5 text-xs text-amber-950">
              <p>
                Tài khoản <strong className="text-slate-900 font-bold">{userToReset.fullName}</strong> (@{userToReset.username}) sẽ được yêu cầu đổi mật khẩu mới ở lần đăng nhập tiếp theo.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={resettingUser}
                onClick={() => setUserToReset(null)}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all cursor-pointer disabled:opacity-50"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={resettingUser}
                onClick={handleConfirmResetPassword}
                className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 active:scale-95 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {resettingUser ? (
                  <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                ) : (
                  <>
                    <RotateCcw className="w-4 h-4" />
                    <span>Đặt lại mật khẩu</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

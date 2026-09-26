import React, { useState, useMemo } from 'react';
import {
  FileText,
  Search,
  Filter,
  RefreshCw,
  User,
  Shield,
  Calendar,
  Clock,
  Download,
  AlertCircle,
  Tag,
  CheckCircle2,
  Database,
  ArrowUpDown,
} from 'lucide-react';
import { AuditLogRecord } from '../../types';

interface AdminLogsManagerProps {
  auditLogs: AuditLogRecord[];
  onRefreshLogs?: () => void;
  isLoading?: boolean;
}

export const AdminLogsManager: React.FC<AdminLogsManagerProps> = ({
  auditLogs = [],
  onRefreshLogs,
  isLoading = false,
}) => {
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [filterAction, setFilterAction] = useState<string>('ALL');
  const [filterTargetType, setFilterTargetType] = useState<string>('ALL');
  const [filterUser, setFilterUser] = useState<string>('ALL');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const itemsPerPage = 20;

  // Extract unique user list for filtering
  const userList = useMemo(() => {
    const map = new Map<string, string>();
    auditLogs.forEach((log) => {
      const key = log.username || log.user || 'unknown';
      const label = log.userFullName ? `${log.userFullName} (@${key})` : `@${key}`;
      if (!map.has(key)) {
        map.set(key, label);
      }
    });
    return Array.from(map.entries()).map(([username, label]) => ({ username, label }));
  }, [auditLogs]);

  // Filter and sort logs
  const filteredLogs = useMemo(() => {
    return auditLogs
      .filter((log) => {
        const uName = log.username || log.user || '';
        // Search term
        if (searchTerm.trim()) {
          const term = searchTerm.toLowerCase();
          const matchUser = (log.userFullName || '').toLowerCase().includes(term) || uName.toLowerCase().includes(term);
          const matchTarget = (log.targetLabel || '').toLowerCase().includes(term);
          const matchDetails = (log.details || '').toLowerCase().includes(term);
          const matchAction = (log.actionLabel || '').toLowerCase().includes(term);
          if (!matchUser && !matchTarget && !matchDetails && !matchAction) return false;
        }

        // Action filter
        if (filterAction !== 'ALL' && log.action !== filterAction) {
          return false;
        }

        // Target type filter
        if (filterTargetType !== 'ALL' && log.targetType !== filterTargetType) {
          return false;
        }

        // User filter
        if (filterUser !== 'ALL' && uName.toLowerCase() !== filterUser.toLowerCase()) {
          return false;
        }

        return true;
      })
      .sort((a, b) => {
        const timeA = new Date(a.timestamp).getTime();
        const timeB = new Date(b.timestamp).getTime();
        return sortOrder === 'desc' ? timeB - timeA : timeA - timeB;
      });
  }, [auditLogs, searchTerm, filterAction, filterTargetType, filterUser, sortOrder]);

  // Pagination
  const totalPages = Math.ceil(filteredLogs.length / itemsPerPage) || 1;
  const paginatedLogs = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredLogs.slice(start, start + itemsPerPage);
  }, [filteredLogs, currentPage]);

  const handleExportCsv = () => {
    if (filteredLogs.length === 0) {
      alert('Không có dữ liệu nhật ký để xuất file');
      return;
    }

    const headers = ['STT', 'Thời gian', 'Người thực hiện', 'Tài khoản', 'Chức vụ', 'Hành động', 'Phân hệ', 'Đối tượng', 'Chi tiết'];
    const rows = filteredLogs.map((log, idx) => [
      idx + 1,
      new Date(log.timestamp).toLocaleString('vi-VN'),
      `"${log.userFullName || ''}"`,
      `"${log.username || log.user || ''}"`,
      `"${log.userRole === 'admin' ? 'Admin' : log.userPosition || 'Cán bộ'}"`,
      `"${log.actionLabel || log.action}"`,
      `"${log.targetType}"`,
      `"${(log.targetLabel || '').replace(/"/g, '""')}"`,
      `"${(log.details || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `NhatKy_NhapVaSua_DuLieu_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const getActionBadge = (action: string, label: string) => {
    switch (action) {
      case 'CREATE':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
            {label || 'Thêm mới'}
          </span>
        );
      case 'UPDATE':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
            {label || 'Chỉnh sửa'}
          </span>
        );
      case 'DELETE':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-50 text-red-700 border border-red-200">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500"></span>
            {label || 'Xóa bỏ'}
          </span>
        );
      case 'IMPORT':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-purple-50 text-purple-700 border border-purple-200">
            <span className="w-1.5 h-1.5 rounded-full bg-purple-500"></span>
            {label || 'Nhập hàng loạt'}
          </span>
        );
      case 'RESET':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
            {label || 'Đặt lại'}
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
            {label || action}
          </span>
        );
    }
  };

  const getTargetTypeBadge = (targetType: string) => {
    switch (targetType) {
      case 'infraction':
        return <span className="text-[11px] font-medium text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200">Vi phạm nề nếp</span>;
      case 'sdb':
        return <span className="text-[11px] font-medium text-sky-700 bg-sky-50 px-2 py-0.5 rounded-md border border-sky-200">Sổ Đầu Bài</span>;
      case 'self_study':
        return <span className="text-[11px] font-medium text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200">Tự học</span>;
      case 'class':
        return <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">Chi đoàn</span>;
      case 'category':
        return <span className="text-[11px] font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">Biểu điểm lỗi</span>;
      case 'week':
        return <span className="text-[11px] font-medium text-teal-700 bg-teal-50 px-2 py-0.5 rounded-md border border-teal-200">Tuần học</span>;
      case 'user':
        return <span className="text-[11px] font-medium text-violet-700 bg-violet-50 px-2 py-0.5 rounded-md border border-violet-200">Tài khoản</span>;
      case 'school_info':
        return <span className="text-[11px] font-medium text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200">Thông tin đơn vị</span>;
      case 'config':
        return <span className="text-[11px] font-medium text-orange-700 bg-orange-50 px-2 py-0.5 rounded-md border border-orange-200">Cấu hình</span>;
      default:
        return <span className="text-[11px] font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">Hệ thống</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Info & Stats */}
      <div className="bg-white p-6 rounded-3xl shadow-xs border border-blue-100 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-start gap-3">
            <div className="p-3 bg-blue-50 text-[#00529C] rounded-2xl">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                7. NHẬT KÝ NHẬP & SỬA HỆ THỐNG
                <span className="text-xs font-semibold px-2.5 py-0.5 bg-blue-100 text-blue-800 rounded-full">
                  Chỉ xem (Read-only)
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Lưu trữ toàn bộ nhật ký ghi nhận thao tác nhập, chỉnh sửa, xóa và thay đổi dữ liệu của tất cả tài khoản (bao gồm cả Quản trị viên).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onRefreshLogs && (
              <button
                id="btn-refresh-audit-logs"
                onClick={onRefreshLogs}
                disabled={isLoading}
                className="px-3.5 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
                title="Tải lại nhật ký"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                <span>Làm mới</span>
              </button>
            )}

            <button
              id="btn-export-audit-csv"
              onClick={handleExportCsv}
              className="px-3.5 py-2 text-xs font-semibold bg-[#00529C] hover:bg-[#003E78] text-white rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Xuất CSV</span>
            </button>
          </div>
        </div>

        {/* Quick Stats Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
            <div className="text-[11px] font-medium text-slate-500">Tổng số nhật ký</div>
            <div className="text-xl font-bold text-slate-900 mt-0.5">{auditLogs.length}</div>
          </div>
          <div className="bg-emerald-50/70 p-3.5 rounded-2xl border border-emerald-200">
            <div className="text-[11px] font-medium text-emerald-700">Lượt tạo mới / Nhập</div>
            <div className="text-xl font-bold text-emerald-800 mt-0.5">
              {auditLogs.filter((l) => l.action === 'CREATE' || l.action === 'IMPORT').length}
            </div>
          </div>
          <div className="bg-blue-50/70 p-3.5 rounded-2xl border border-blue-200">
            <div className="text-[11px] font-medium text-blue-700">Lượt chỉnh sửa</div>
            <div className="text-xl font-bold text-blue-800 mt-0.5">
              {auditLogs.filter((l) => l.action === 'UPDATE').length}
            </div>
          </div>
          <div className="bg-red-50/70 p-3.5 rounded-2xl border border-red-200">
            <div className="text-[11px] font-medium text-red-700">Lượt xóa / Đặt lại</div>
            <div className="text-xl font-bold text-red-800 mt-0.5">
              {auditLogs.filter((l) => l.action === 'DELETE' || l.action === 'RESET').length}
            </div>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-3xl shadow-xs border border-blue-100 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Search box */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Tìm theo người dùng, lớp, nội dung..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-9 pr-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#00529C]"
            />
          </div>

          {/* Action Filter */}
          <select
            value={filterAction}
            onChange={(e) => {
              setFilterAction(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#00529C]"
          >
            <option value="ALL">Tất cả hành động</option>
            <option value="CREATE">Thêm mới (CREATE)</option>
            <option value="UPDATE">Chỉnh sửa (UPDATE)</option>
            <option value="DELETE">Xóa (DELETE)</option>
            <option value="IMPORT">Nhập hàng loạt (IMPORT)</option>
            <option value="RESET">Đặt lại / Reset (RESET)</option>
          </select>

          {/* Target Type Filter */}
          <select
            value={filterTargetType}
            onChange={(e) => {
              setFilterTargetType(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#00529C]"
          >
            <option value="ALL">Tất cả phân hệ</option>
            <option value="infraction">Vi phạm nề nếp</option>
            <option value="sdb">Sổ Đầu Bài</option>
            <option value="self_study">Thi đua Tự học</option>
            <option value="class">Chi đoàn</option>
            <option value="category">Danh mục lỗi</option>
            <option value="week">Quản lý tuần học</option>
            <option value="user">Tài khoản</option>
            <option value="school_info">Thông tin đơn vị</option>
            <option value="config">Cấu hình tự học</option>
            <option value="other">Sao lưu / Khôi phục</option>
          </select>

          {/* User Filter */}
          <select
            value={filterUser}
            onChange={(e) => {
              setFilterUser(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#00529C]"
          >
            <option value="ALL">Tất cả người thực hiện</option>
            {userList.map((u) => (
              <option key={u.username} value={u.username}>
                {u.label}
              </option>
            ))}
          </select>
        </div>

        {/* Filter Summary & Sorting */}
        <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
          <div>
            Hiển thị <span className="font-bold text-slate-800">{filteredLogs.length}</span> / {auditLogs.length} bản ghi
          </div>

          <button
            onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
            className="flex items-center gap-1 text-[#00529C] hover:underline font-semibold cursor-pointer"
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
            <span>{sortOrder === 'desc' ? 'Mới nhất trước' : 'Cũ nhất trước'}</span>
          </button>
        </div>
      </div>

      {/* Logs Table */}
      <div className="bg-white rounded-3xl shadow-xs border border-blue-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/80 text-slate-700 font-bold border-b border-slate-200">
                <th className="py-3.5 px-4 w-12 text-center">STT</th>
                <th className="py-3.5 px-4 w-40">Thời gian</th>
                <th className="py-3.5 px-4 w-48">Người thực hiện</th>
                <th className="py-3.5 px-4 w-36">Hành động</th>
                <th className="py-3.5 px-4 w-32">Phân hệ</th>
                <th className="py-3.5 px-4 w-48">Đối tượng</th>
                <th className="py-3.5 px-4 min-w-[280px]">Chi tiết thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedLogs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <FileText className="w-8 h-8 text-slate-300" />
                      <span>Không tìm thấy bản ghi nhật ký nào phù hợp với bộ lọc</span>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedLogs.map((log, index) => {
                  const itemIndex = (currentPage - 1) * itemsPerPage + index + 1;
                  const logDate = new Date(log.timestamp);
                  const uName = log.username || log.user || 'system';
                  const isLogAdmin = log.userRole === 'admin' || uName.toLowerCase().includes('admin');

                  return (
                    <tr key={log.id} className="hover:bg-blue-50/40 transition-colors">
                      <td className="py-3.5 px-4 text-center font-medium text-slate-500">
                        {itemIndex}
                      </td>

                      {/* Timestamp */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5 text-slate-900 font-semibold">
                          <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>
                            {logDate.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                          <span>
                            {logDate.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                          </span>
                        </div>
                      </td>

                      {/* User Info */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-start gap-2">
                          <div className={`p-1 rounded-lg shrink-0 ${isLogAdmin ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'}`}>
                            {isLogAdmin ? <Shield className="w-3.5 h-3.5" /> : <User className="w-3.5 h-3.5" />}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900">
                              {log.userFullName || uName || 'Hệ thống'}
                            </div>
                            <div className="text-[11px] text-slate-500 flex items-center gap-1">
                              <span>@{uName}</span>
                              <span className="text-slate-300">•</span>
                              <span className={isLogAdmin ? 'text-amber-700 font-semibold' : 'text-slate-600'}>
                                {isLogAdmin ? 'Admin' : log.userPosition || 'Cán bộ'}
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Action Badge */}
                      <td className="py-3.5 px-4">
                        {getActionBadge(log.action, log.actionLabel)}
                      </td>

                      {/* Target Type */}
                      <td className="py-3.5 px-4">
                        {getTargetTypeBadge(log.targetType)}
                      </td>

                      {/* Target Label */}
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-800">
                          {log.targetLabel || '—'}
                        </div>
                      </td>

                      {/* Details */}
                      <td className="py-3.5 px-4">
                        <div className="text-slate-700 leading-relaxed font-normal">
                          {log.details || 'Không có mô tả chi tiết'}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Controls */}
        {totalPages > 1 && (
          <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
            <div className="text-slate-500">
              Trang <span className="font-bold text-slate-800">{currentPage}</span> / {totalPages}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed font-semibold text-slate-700 cursor-pointer"
              >
                Trước
              </button>

              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .filter((p) => p === 1 || p === totalPages || Math.abs(p - currentPage) <= 1)
                .map((page, idx, arr) => {
                  const prevPage = arr[idx - 1];
                  return (
                    <React.Fragment key={page}>
                      {prevPage && page - prevPage > 1 && (
                        <span className="px-1 text-slate-400">...</span>
                      )}
                      <button
                        onClick={() => setCurrentPage(page)}
                        className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                          currentPage === page
                            ? 'bg-[#00529C] text-white'
                            : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {page}
                      </button>
                    </React.Fragment>
                  );
                })}

              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed font-semibold text-slate-700 cursor-pointer"
              >
                Sau
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

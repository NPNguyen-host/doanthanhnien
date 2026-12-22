import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Calendar,
  Wifi,
  WifiOff,
  RefreshCw,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Key,
  LogOut,
  LogIn,
  Menu,
  Bell,
  CheckCircle2,
  AlertCircle,
  Info,
  X,
  Trash2,
  CheckCheck,
  Clock,
  BookOpen,
  GraduationCap,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { WeekInfo, UserSession, SchoolInfo, SystemNotification, isWeekBothLocked } from '../types';
import { ChangePasswordModal } from './ChangePasswordModal';
import logoDoanImg from '../assets/images/logodoan.png';
import {
  apiFetchNotifications,
  apiMarkAllNotificationsAsRead,
  apiDeleteNotification,
  apiClearAllNotifications,
} from '../services/api';

interface HeaderProps {
  weeks: WeekInfo[];
  selectedWeek: number;
  onSelectWeek: (weekNumber: number) => void;
  activeTab: string;
  onChangeTab: (tab: string) => void;
  user: UserSession | null;
  token?: string | null;
  isAdmin: boolean;
  schoolInfo?: SchoolInfo;
  isConnected?: boolean;
  lastSyncedTime?: Date | string | null;
  onRefreshData?: () => Promise<void> | void;
  onOpenLoginModal: () => void;
  onLogoutAdmin: () => void;
  onToggleSidebar?: () => void;
  isSidebarCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  weeks,
  selectedWeek,
  onSelectWeek,
  activeTab,
  onChangeTab,
  user,
  token = null,
  isAdmin,
  schoolInfo,
  isConnected = true,
  lastSyncedTime,
  onRefreshData,
  onOpenLoginModal,
  onLogoutAdmin,
  onToggleSidebar,
  isSidebarCollapsed = false,
  onToggleCollapse,
}) => {
  const [isChangePassOpen, setIsChangePassOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isMobileUserMenuOpen, setIsMobileUserMenuOpen] = useState(false);
  const [isTabletUserMenuOpen, setIsTabletUserMenuOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);

  const mobileUserMenuRef = useRef<HTMLDivElement>(null);
  const tabletUserMenuRef = useRef<HTMLDivElement>(null);
  const notificationMenuRef = useRef<HTMLDivElement>(null);

  const currentWeekInfo = weeks.find((w) => w.weekNumber === selectedWeek);
  const isUserAdmin = isAdmin || user?.role === 'admin' || user?.permissions?.includes('admin');

  const [notifications, setNotifications] = useState<SystemNotification[]>([]);
  const [isNotifLoading, setIsNotifLoading] = useState(false);

  const loadNotifications = useCallback(async () => {
    if (!isUserAdmin) return;
    try {
      setIsNotifLoading(true);
      const list = await apiFetchNotifications();
      setNotifications(list);
    } catch {
      // ignore
    } finally {
      setIsNotifLoading(false);
    }
  }, [isUserAdmin]);

  useEffect(() => {
    if (isUserAdmin) {
      loadNotifications();
      const timer = setInterval(loadNotifications, 25000);
      return () => clearInterval(timer);
    } else {
      setNotifications([]);
    }
  }, [isUserAdmin, loadNotifications]);

  const handleMarkAllRead = async () => {
    try {
      const updated = await apiMarkAllNotificationsAsRead();
      setNotifications(updated);
    } catch (e) {
      console.error(e);
    }
  };

  const handleDeleteNotification = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const updated = await apiDeleteNotification(id);
      setNotifications(updated);
    } catch (e) {
      console.error(e);
    }
  };

  const handleClearAllNotifications = async () => {
    try {
      const updated = await apiClearAllNotifications();
      setNotifications(updated);
    } catch (e) {
      console.error(e);
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  const formatNotificationTime = (timeStr?: string) => {
    if (!timeStr) return '';
    try {
      const d = new Date(timeStr);
      if (isNaN(d.getTime())) return timeStr;
      const now = new Date();
      const diffMs = now.getTime() - d.getTime();
      const diffMins = Math.floor(diffMs / 60000);
      if (diffMins < 1) return 'Vừa xong';
      if (diffMins < 60) return `${diffMins} phút trước`;
      const diffHours = Math.floor(diffMins / 60);
      if (diffHours < 24) return `${diffHours} giờ trước`;
      const pad = (n: number) => n.toString().padStart(2, '0');
      return `${pad(d.getHours())}:${pad(d.getMinutes())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
    } catch {
      return timeStr;
    }
  };

  const getNotificationIcon = (n: SystemNotification) => {
    if (n.actionType === 'violation') {
      return (
        <div className="w-7 h-7 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0 border border-rose-200">
          <ShieldAlert className="w-4 h-4" />
        </div>
      );
    }
    if (n.actionType === 'selfstudy') {
      return (
        <div className="w-7 h-7 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0 border border-blue-200">
          <GraduationCap className="w-4 h-4" />
        </div>
      );
    }
    if (n.actionType === 'sdb') {
      return (
        <div className="w-7 h-7 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0 border border-indigo-200">
          <BookOpen className="w-4 h-4" />
        </div>
      );
    }
    if (n.actionType === 'sync') {
      return (
        <div className="w-7 h-7 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 border border-emerald-200">
          <CheckCircle2 className="w-4 h-4" />
        </div>
      );
    }
    if (n.actionType === 'login') {
      return (
        <div className="w-7 h-7 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 border border-amber-200">
          <Sparkles className="w-4 h-4" />
        </div>
      );
    }
    return (
      <div className="w-7 h-7 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 border border-slate-200">
        <Bell className="w-4 h-4" />
      </div>
    );
  };

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        mobileUserMenuRef.current &&
        !mobileUserMenuRef.current.contains(e.target as Node)
      ) {
        setIsMobileUserMenuOpen(false);
      }
      if (
        tabletUserMenuRef.current &&
        !tabletUserMenuRef.current.contains(e.target as Node)
      ) {
        setIsTabletUserMenuOpen(false);
      }
      if (
        notificationMenuRef.current &&
        !notificationMenuRef.current.contains(e.target as Node)
      ) {
        setIsNotificationsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSync = async () => {
    setIsSyncing(true);
    try {
      if (onRefreshData) {
        await onRefreshData();
      }
    } finally {
      setTimeout(() => {
        setIsSyncing(false);
      }, 500);
    }
  };

  // Format date to dd/MM/yyyy for mobile smartphones (e.g. 17/04/2026)
  const formatDateToDayMonthYear = (dateStr: string) => {
    if (!dateStr) return '';
    const clean = dateStr.trim();
    if (clean.includes('/')) {
      const parts = clean.split('/');
      if (parts.length === 3) {
        const dd = parts[0].padStart(2, '0');
        const mm = parts[1].padStart(2, '0');
        let yyyy = parts[2];
        if (yyyy.length === 2) {
          yyyy = (Number(yyyy) > 50 ? '19' : '20') + yyyy;
        }
        return `${dd}/${mm}/${yyyy}`;
      } else if (parts.length === 2) {
        const dd = parts[0].padStart(2, '0');
        const mm = parts[1].padStart(2, '0');
        const currentYear = new Date().getFullYear();
        return `${dd}/${mm}/${currentYear}`;
      }
    } else if (clean.includes('-')) {
      const parts = clean.split('-');
      if (parts.length === 3) {
        let yyyy = parts[0];
        let mm = parts[1].padStart(2, '0');
        let dd = parts[2].padStart(2, '0');
        if (yyyy.length <= 2 && dd.length === 4) {
          const temp = yyyy;
          yyyy = dd;
          dd = temp.padStart(2, '0');
        } else if (yyyy.length === 2) {
          yyyy = (Number(yyyy) > 50 ? '19' : '20') + yyyy;
        }
        return `${dd}/${mm}/${yyyy}`;
      }
    }
    return dateStr;
  };

  const isDefaultAdminAccount = (u: UserSession | null) =>
    Boolean(u?.username && u.username.toLowerCase() === 'admin.c3nguyenquangdieu');

  const getDisplayName = (u: UserSession | null, fallback = 'Quản trị viên') => {
    if (!u) return fallback;
    if (isDefaultAdminAccount(u)) return 'Administrator';
    return u.fullName || u.username || fallback;
  };

  const getUserInitials = (u: UserSession | null) => {
    if (!u) return '';
    const displayName = getDisplayName(u, '');
    if (displayName) {
      const parts = displayName.trim().split(/\s+/).filter(Boolean);
      if (parts.length >= 2) {
        return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
      }
      return displayName.substring(0, 2).toUpperCase();
    }
    return (u.username || 'AD').substring(0, 2).toUpperCase();
  };

  const formatSyncTime = (date?: Date | string | null) => {
    const d = date ? (typeof date === 'string' ? new Date(date) : date) : new Date();
    if (isNaN(d.getTime())) return '';
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `Cập nhật lúc ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const getRoleLabel = () => {
    if (user?.username?.toLowerCase() === 'admin.c3nguyenquangdieu') {
      return 'BCH Đoàn trường';
    }
    if (user?.position) return user.position;
    if (isAdmin || user?.role === 'admin' || user?.permissions?.includes('admin')) {
      return 'BCH Đoàn trường';
    }
    if ((user as any)?.role === 'truc_tuan') return 'Cán bộ Trực tuần';
    if ((user as any)?.role === 'gvcn') return 'Giáo viên Chủ nhiệm';
    return 'Cán bộ Trực tuần';
  };

  const schoolTitle = schoolInfo?.unitName?.trim() || 'TRƯỜNG THPT NGUYỄN QUANG DIÊU';
  const systemTitle = 'QUẢN LÝ NỀ NẾP';

  return (
    <header className="bg-[#004E92] text-white shadow-md sticky top-0 z-20 border-b border-[#00386E]">
      {/* ========================================================================= */}
      {/* 1. MOBILE SMARTPHONE HEADER LAYOUT (md:hidden) */}
      {/* ========================================================================= */}
      <div className="md:hidden px-3.5 py-2.5 space-y-2 bg-[#004889]">
        {/* ROW 1: Hamburger Menu | Đoàn Logo & School Title | Notifications & Avatar */}
        <div className="flex items-center justify-between gap-2">
          {/* Left: Hamburger Button + Logo + Title */}
          <div className="flex items-center gap-2 min-w-0">
            {onToggleSidebar && (
              <button
                type="button"
                onClick={onToggleSidebar}
                className="p-1.5 rounded-xl text-white bg-white/10 hover:bg-amber-400 hover:text-slate-950 hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer shrink-0 border border-white/15"
                title="Mở danh mục điều hướng"
              >
                <Menu className="w-5 h-5 stroke-[2.5]" />
              </button>
            )}

            {/* Đoàn Logo */}
            <img
              src={logoDoanImg}
              alt="Huy hiệu Đoàn"
              className="w-8.5 h-8.5 object-contain shrink-0 drop-shadow-xs"
            />

            {/* Header Title & School Name */}
            <div className="min-w-0 leading-tight">
              <h1 className="text-white font-black text-[13px] uppercase tracking-wide truncate">
                {systemTitle}
              </h1>
              <p className="text-amber-300 font-bold text-[10.5px] truncate tracking-tight">
                {schoolTitle}
              </p>
            </div>
          </div>

          {/* Right: Notifications Button & Avatar Circle (ONLY visible when logged in on mobile) */}
          {user && (
            <div className="flex items-center gap-1.5 shrink-0">
              {/* Mobile Notifications Bell - ONLY FOR ADMIN */}
              {isUserAdmin && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setIsNotificationsOpen((prev) => !prev)}
                    title="Thông báo"
                    className="w-8 h-8 rounded-xl bg-white/10 hover:bg-amber-400 hover:text-slate-950 hover:scale-105 active:scale-95 text-amber-300 flex items-center justify-center transition-all duration-200 cursor-pointer border border-white/15 relative"
                  >
                    <Bell className="w-4 h-4" />
                    {unreadCount > 0 && (
                      <>
                        <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-red-500 ring-2 ring-[#004889] animate-ping" />
                        <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-red-500 ring-1 ring-[#004889]" />
                      </>
                    )}
                  </button>

                  {/* Mobile Notification Dropdown Popup */}
                  {isNotificationsOpen && (
                    <div className="fixed inset-x-3 top-14 bg-white rounded-2xl shadow-2xl border border-slate-200 py-3 z-50 text-slate-800 animate-in fade-in zoom-in-95 max-h-[82vh] flex flex-col">
                      <div className="px-3.5 pb-2.5 border-b border-slate-100 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
                            <Bell className="w-4 h-4" />
                          </div>
                          <div className="flex items-center gap-1.5">
                            <h4 className="text-xs font-black text-slate-900 uppercase">Thông báo</h4>
                            {unreadCount > 0 && (
                              <span className="bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full">
                                {unreadCount}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          {notifications.length > 0 && (
                            <>
                              <button
                                type="button"
                                onClick={handleMarkAllRead}
                                className="w-7 h-7 rounded-lg text-blue-600 hover:bg-blue-50 hover:text-blue-700 flex items-center justify-center transition-colors cursor-pointer"
                                title="Đánh dấu đã đọc tất cả"
                                aria-label="Đánh dấu đã đọc tất cả"
                              >
                                <CheckCheck className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={handleClearAllNotifications}
                                className="w-7 h-7 rounded-lg text-rose-500 hover:bg-rose-50 hover:text-rose-600 flex items-center justify-center transition-colors cursor-pointer"
                                title="Xóa tất cả thông báo"
                                aria-label="Xóa tất cả thông báo"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => setIsNotificationsOpen(false)}
                            className="p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="flex-1 overflow-y-auto p-3 space-y-2">
                        {notifications.length === 0 ? (
                          <div className="text-center py-6 text-slate-400 text-xs italic bg-slate-50 rounded-xl border border-slate-100">
                            Chưa có thông báo mới nào.
                          </div>
                        ) : (
                          notifications.map((item) => (
                            <div
                              key={item.id}
                              className={`p-2.5 rounded-xl border transition-all ${
                                !item.read
                                  ? 'bg-amber-50/50 border-amber-200/90 shadow-xs'
                                  : 'bg-slate-50/80 border-slate-200/80'
                              }`}
                            >
                              <div className="flex items-start gap-2">
                                {getNotificationIcon(item)}
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between gap-1">
                                    <p className="text-xs font-bold text-slate-900 leading-snug">
                                      {item.message}
                                    </p>
                                    <button
                                      type="button"
                                      onClick={(e) => handleDeleteNotification(item.id, e)}
                                      title="Xóa thông báo này"
                                      className="text-slate-400 hover:text-rose-600 p-1 rounded-md hover:bg-rose-50 transition-colors shrink-0 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                  <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-500">
                                    <span className="flex items-center gap-1 font-mono">
                                      <Clock className="w-3 h-3 text-slate-400" />
                                      {formatNotificationTime(item.timestamp)}
                                    </span>
                                    {item.author && (
                                      <span className="font-semibold text-blue-700 bg-blue-50 px-1.5 py-0.2 rounded">
                                        {item.author}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))
                        )}
                      </div>

                      <div className="px-4 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                        <span className="text-slate-400 italic">Phiên bản 2026.1</span>
                        <button
                          type="button"
                          onClick={() => setIsNotificationsOpen(false)}
                          className="text-blue-600 hover:text-blue-800 font-bold cursor-pointer"
                        >
                          Đóng
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* User Avatar Circle */}
              <div className="relative shrink-0" ref={mobileUserMenuRef}>
                <button
                  type="button"
                  onClick={() => setIsMobileUserMenuOpen((prev) => !prev)}
                  className="w-8.5 h-8.5 rounded-full bg-white hover:bg-amber-300 text-[#004E92] hover:text-slate-950 font-black text-xs flex items-center justify-center shadow-md border-2 border-white/95 cursor-pointer hover:scale-105 active:scale-95 transition-all duration-200"
                  title={getDisplayName(user, 'Tài khoản')}
                >
                  {getUserInitials(user)}
                </button>

                {/* Mobile User Dropdown Popup */}
                {isMobileUserMenuOpen && (
                  <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl shadow-2xl border border-slate-200 py-1.5 z-50 text-slate-800 animate-in fade-in zoom-in-95">
                    <div className="px-3.5 py-2 border-b border-slate-100 bg-slate-50 rounded-t-2xl">
                      <p className="text-xs font-black text-slate-900 truncate">
                        {getDisplayName(user)}
                      </p>
                      <p className="text-[10px] text-blue-700 font-bold">{getRoleLabel()}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setIsMobileUserMenuOpen(false);
                        setIsChangePassOpen(true);
                      }}
                      className="w-full text-left px-3.5 py-2.5 text-xs text-slate-700 hover:bg-amber-400 hover:text-slate-950 hover:font-bold flex items-center gap-2 cursor-pointer font-semibold transition-all duration-150"
                    >
                      <Key className="w-4 h-4 text-blue-600 group-hover:text-slate-950" />
                      <span>Đổi mật khẩu</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsMobileUserMenuOpen(false);
                        onLogoutAdmin();
                      }}
                      className="w-full text-left px-3.5 py-2.5 text-xs text-rose-600 hover:bg-rose-600 hover:text-white hover:font-bold flex items-center gap-2 cursor-pointer font-semibold border-t border-slate-100 transition-all duration-150"
                    >
                      <LogOut className="w-4 h-4 text-rose-600 group-hover:text-white" />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* ROW 2: Week Selector Pill (dd/MM/yyyy format) & Wifi / Sync Pill */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          {/* Left: Week Selector Pill with dd/MM/yyyy Date Range */}
          <div className="h-9 bg-[#00386E]/85 backdrop-blur-md px-2.5 rounded-full border border-white/20 shadow-xs flex items-center gap-2 min-w-0">
            <Calendar className="w-3.5 h-3.5 text-amber-400 shrink-0" />

            {/* Custom styled select pill with gold border */}
            <div className="relative inline-flex items-center">
              <div className="bg-[#002244] border border-amber-400/90 text-white font-black text-xs px-2 py-0.5 rounded-xl flex items-center gap-1 shadow-xs pointer-events-none">
                <span>{selectedWeek}</span>
                <ChevronDown className="w-3 h-3 text-white stroke-[2.5]" />
              </div>
              <select
                aria-label="Chọn tuần học"
                value={selectedWeek}
                onChange={(e) => onSelectWeek(Number(e.target.value))}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              >
                {weeks.length === 0 ? (
                  <option value={selectedWeek || 1} className="bg-[#002850] text-white">
                    Tuần {selectedWeek || 1}
                  </option>
                ) : (
                  weeks.map((w) => (
                    <option key={w.weekNumber} value={w.weekNumber} className="bg-[#002850] text-white">
                      Tuần {w.weekNumber} {isWeekBothLocked(w) ? '🔒' : ''}
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* Date Range Text in dd/MM/yyyy */}
            {currentWeekInfo?.startDate && currentWeekInfo?.endDate ? (
              <span className="text-[11px] font-medium text-white/95 whitespace-nowrap truncate pl-0.5 font-mono">
                {formatDateToDayMonthYear(currentWeekInfo.startDate)} - {formatDateToDayMonthYear(currentWeekInfo.endDate)}
              </span>
            ) : (
              <span className="text-[11px] font-medium text-amber-200/90 whitespace-nowrap truncate pl-0.5">
                (Chưa có tuần)
              </span>
            )}
          </div>

          {/* Right: Wifi Status & Sync Button with hover glow (Icon only) */}
          <div className="h-9 flex items-center gap-1.5 bg-[#00386E]/85 backdrop-blur-md px-2 rounded-full border border-white/20 shadow-xs shrink-0">
            {isConnected ? (
              <div
                className="flex items-center justify-center p-1.5 rounded-full border border-emerald-500/70 bg-[#002244]/80 text-emerald-400 select-none shadow-2xs"
                title="Đã kết nối với Supabase (connect)"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0 shadow-[0_0_6px_rgba(52,211,153,0.8)] animate-pulse" />
                <Wifi className="w-3.5 h-3.5 text-emerald-400 shrink-0 stroke-[2.5] ml-1" />
              </div>
            ) : (
              <div
                className="flex items-center justify-center p-1.5 rounded-full border border-rose-500/70 bg-[#002244]/80 text-rose-400 select-none animate-pulse shadow-2xs"
                title="Chưa kết nối với Supabase (disconnect)"
              >
                <span className="w-2 h-2 rounded-full bg-rose-400 shrink-0" />
                <WifiOff className="w-3.5 h-3.5 text-rose-400 shrink-0 stroke-[2.5] ml-1" />
              </div>
            )}

            <button
              type="button"
              onClick={handleSync}
              disabled={isSyncing}
              title={user ? "Đồng bộ" : "Cập nhật"}
              className="w-7 h-7 rounded-full bg-[#1877F2] hover:bg-emerald-500 text-white flex items-center justify-center transition-all duration-200 cursor-pointer shadow-xs shrink-0 border border-white/20 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. DESKTOP & TABLET HEADER LAYOUT (hidden md:flex) */}
      {/* ========================================================================= */}
      <div className="hidden md:flex w-full px-2.5 sm:px-3.5 lg:px-6 py-2.5 items-center justify-between gap-1.5 lg:gap-3 bg-[#004889]">
        {/* Left: Sidebar Collapse/Expand button (Desktop) + Week Selector */}
        <div className="flex items-center gap-1.5 lg:gap-2.5 shrink-0">
          {/* Desktop Toggle: Thu gọn / Mở rộng thanh bên with hover highlight */}
          {onToggleCollapse && (
            <button
              onClick={onToggleCollapse}
              title={isSidebarCollapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
              className="flex items-center justify-center w-7.5 h-7.5 lg:w-8 lg:h-8 rounded-xl bg-white/10 hover:bg-amber-400 hover:text-slate-950 hover:border-amber-300 hover:shadow-md hover:scale-105 active:scale-95 text-amber-300 transition-all duration-200 cursor-pointer border border-white/15 shadow-xs shrink-0"
            >
              {isSidebarCollapsed ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>
          )}

          {/* Week Selector Capsule */}
          <div className="bg-[#00386E]/85 backdrop-blur-md px-2.5 lg:px-3.5 py-1 lg:py-1.5 rounded-2xl border border-white/20 shadow-xs flex items-center gap-2">
            <label className="text-xs text-amber-300 font-bold flex items-center gap-1.5 whitespace-nowrap">
              <Calendar className="w-4 h-4 text-amber-300" />
              <span className="hidden lg:inline">TUẦN:</span>
            </label>

            <select
              aria-label="Chọn tuần học"
              value={selectedWeek}
              onChange={(e) => onSelectWeek(Number(e.target.value))}
              className="bg-[#002850] hover:bg-[#001f40] text-white font-black text-xs px-2.5 sm:px-3 py-1 rounded-xl border border-amber-300/60 focus:outline-none focus:ring-2 focus:ring-amber-300 cursor-pointer shadow-xs min-w-[48px] sm:min-w-[50px] text-center transition-colors"
            >
              {weeks.length === 0 ? (
                <option value={selectedWeek || 1} className="bg-[#002850] text-white">
                  {selectedWeek || 1}
                </option>
              ) : (
                weeks.map((w) => (
                  <option key={w.weekNumber} value={w.weekNumber} className="bg-[#002850] text-white">
                    {w.weekNumber} {isWeekBothLocked(w) ? '🔒︎' : ''}
                  </option>
                ))
              )}
            </select>

            {currentWeekInfo?.startDate && currentWeekInfo?.endDate ? (
              <span className="hidden lg:inline-block text-[11px] font-semibold text-blue-200/90 pl-1.5 border-l border-white/20 whitespace-nowrap font-mono">
                {currentWeekInfo.startDate} - {currentWeekInfo.endDate}
              </span>
            ) : (
              <span className="hidden lg:inline-block text-[11px] font-semibold text-amber-200/90 pl-1.5 border-l border-white/20 whitespace-nowrap">
                Chưa có tuần
              </span>
            )}
          </div>
        </div>


        {/* Right: Connection Status, Notifications, User Profile Capsule & Direct Action Buttons */}
        <div className="flex items-center gap-1.5 lg:gap-2.5 shrink-0">
          {/* Connection & Sync Capsule (Always visible on desktop & tablet - Icon only) */}
          <div className="flex items-center md:h-8 lg:h-9 p-0.5 lg:p-1 rounded-xl lg:rounded-2xl bg-[#00386E]/85 backdrop-blur-md border border-white/20 shadow-xs gap-1 lg:gap-1.5">
            {isConnected ? (
              <div
                title="Đã kết nối với Supabase (connect)"
                className="flex items-center justify-center gap-1 bg-teal-950/70 border border-teal-400/50 px-2 lg:px-2.5 py-1 rounded-lg lg:rounded-xl text-teal-300 select-none shadow-xs font-bold"
              >
                <span className="w-2 h-2 lg:w-2.5 lg:h-2.5 rounded-full bg-emerald-400 animate-pulse inline-block shadow-[0_0_8px_rgba(52,211,153,0.8)] shrink-0" />
                <Wifi className="w-3.5 h-3.5 text-teal-300 shrink-0 stroke-[2.5]" />
              </div>
            ) : (
              <div
                title="Chưa kết nối với Supabase (disconnect)"
                className="flex items-center justify-center gap-1 bg-rose-950/70 border border-rose-500/50 px-2 lg:px-2.5 py-1 rounded-lg lg:rounded-xl text-rose-300 select-none animate-pulse shadow-xs font-bold"
              >
                <span className="w-2 h-2 lg:w-2.5 lg:h-2.5 rounded-full bg-rose-500 inline-block shrink-0" />
                <WifiOff className="w-3.5 h-3.5 text-rose-300 shrink-0 stroke-[2.5]" />
              </div>
            )}

            {/* Nút đồng bộ với Supabase */}
            <button
              type="button"
              onClick={handleSync}
              disabled={isSyncing}
              title={user ? "Đồng bộ" : "Cập nhật"}
              className="w-7 h-7 lg:w-7.5 lg:h-7.5 flex items-center justify-center rounded-lg lg:rounded-xl bg-blue-500 hover:bg-emerald-500 hover:text-slate-950 hover:shadow-[0_0_12px_rgba(16,185,129,0.7)] hover:scale-105 active:scale-95 text-white transition-all duration-200 cursor-pointer shadow-xs border border-white/15 shrink-0 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {user ? (
            <>
              {/* Desktop Notification Bell Button - ONLY FOR ADMIN */}
              {isUserAdmin && (
                <div className="relative" ref={notificationMenuRef}>
                  <button
                    type="button"
                    onClick={() => setIsNotificationsOpen((prev) => !prev)}
                    title="Thông báo"
                    className="w-7.5 h-7.5 lg:w-9 lg:h-9 rounded-2xl bg-[#00386E]/85 hover:bg-amber-400 hover:text-slate-950 hover:border-amber-300 hover:shadow-md hover:scale-105 active:scale-90 border border-white/20 text-amber-300 flex items-center justify-center transition-all duration-200 cursor-pointer shadow-xs relative shrink-0"
                  >
                    <Bell className="w-3.5 h-3.5 lg:w-4 lg:h-4" />
                    {unreadCount > 0 && (
                      <>
                        <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-red-500 ring-2 ring-[#00386E] animate-ping" />
                        <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-red-500 ring-1 ring-[#00386E]" />
                      </>
                    )}
                  </button>

                  {/* Notification Popover Dropdown */}
                  {isNotificationsOpen && (
                    <div className="absolute right-0 mt-2 w-84 sm:w-96 bg-white rounded-3xl shadow-2xl border border-slate-200 py-3 z-50 text-slate-800 animate-in fade-in zoom-in-95 overflow-hidden flex flex-col max-h-[85vh]">
                      <div className="px-4 pb-2.5 border-b border-slate-100 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
                            <Bell className="w-4 h-4" />
                          </div>
                          <div className="flex items-center gap-1.5">
                            <h4 className="text-xs font-black text-slate-900 uppercase">Thông báo</h4>
                            {unreadCount > 0 && (
                              <span className="bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full">
                                {unreadCount}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          {notifications.length > 0 && (
                            <>
                              <button
                                type="button"
                                onClick={handleMarkAllRead}
                                className="w-7 h-7 rounded-lg text-blue-600 hover:bg-blue-50 hover:text-blue-700 flex items-center justify-center transition-colors cursor-pointer"
                                title="Đánh dấu đã đọc tất cả"
                                aria-label="Đánh dấu đã đọc tất cả"
                              >
                                <CheckCheck className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={handleClearAllNotifications}
                                className="w-7 h-7 rounded-lg text-rose-500 hover:bg-rose-50 hover:text-rose-600 flex items-center justify-center transition-colors cursor-pointer"
                                title="Xóa tất cả thông báo"
                                aria-label="Xóa tất cả thông báo"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => setIsNotificationsOpen(false)}
                            className="p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="flex-1 overflow-y-auto p-3 space-y-2">
                        {notifications.length === 0 ? (
                          <div className="text-center py-6 text-slate-400 text-xs italic bg-slate-50 rounded-2xl border border-slate-100">
                            Chưa có thông báo mới nào.
                          </div>
                        ) : (
                          notifications.map((item) => (
                            <div
                              key={item.id}
                              className={`p-2.5 rounded-2xl border transition-all ${
                                !item.read
                                  ? 'bg-amber-50/50 border-amber-200/90 shadow-xs'
                                  : 'bg-slate-50/80 border-slate-200/80 hover:bg-slate-100/80'
                              }`}
                            >
                              <div className="flex items-start gap-2.5">
                                {getNotificationIcon(item)}
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between gap-1">
                                    <p className="text-xs font-bold text-slate-900 leading-snug">
                                      {item.message}
                                    </p>
                                    <button
                                      type="button"
                                      onClick={(e) => handleDeleteNotification(item.id, e)}
                                      title="Xóa thông báo này"
                                      className="text-slate-400 hover:text-rose-600 p-1 rounded-md hover:bg-rose-50 transition-colors shrink-0 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                  <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-500">
                                    <span className="flex items-center gap-1 font-mono">
                                      <Clock className="w-3 h-3 text-slate-400" />
                                      {formatNotificationTime(item.timestamp)}
                                    </span>
                                    {item.author && (
                                      <span className="font-semibold text-blue-700 bg-blue-50 px-1.5 py-0.2 rounded">
                                        {item.author}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))
                        )}
                      </div>

                      <div className="px-4 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                        <span className="text-slate-400 italic">Phiên bản 2026.1</span>
                        <button
                          type="button"
                          onClick={() => setIsNotificationsOpen(false)}
                          className="text-blue-600 hover:text-blue-800 font-bold cursor-pointer"
                        >
                          Đóng
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* User Account Capsule & Direct Action Buttons */}
              <div className="flex items-center gap-1.5 lg:gap-2 shrink-0">
                {/* Account Capsule / Avatar button (Opens dropdown on tablet) */}
                <div className="relative shrink-0" ref={tabletUserMenuRef}>
                  <button
                    type="button"
                    onClick={() => setIsTabletUserMenuOpen((prev) => !prev)}
                    title={`${getDisplayName(user)} (${getRoleLabel()})`}
                    className="flex items-center justify-center gap-2.5 p-0.5 md:h-8 md:w-8 lg:h-auto lg:w-auto lg:px-3 lg:py-1 rounded-full lg:rounded-2xl bg-[#00386E]/85 backdrop-blur-md border border-white/20 shadow-xs select-none cursor-pointer lg:cursor-default hover:border-amber-300/60 lg:hover:border-white/20 transition-all shrink-0"
                  >
                    <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-amber-400 via-orange-500 to-red-500 flex items-center justify-center text-slate-950 font-black text-xs tracking-tight shadow-xs shrink-0">
                      {getUserInitials(user)}
                    </div>

                    <div className="hidden lg:block leading-tight pr-1 text-left">
                      <div className="text-white font-black text-xs tracking-wide">
                        {getDisplayName(user)}
                      </div>
                      <div className="text-[10px] text-blue-200 font-medium">
                        {getRoleLabel()}
                      </div>
                    </div>
                  </button>

                  {/* Tablet User Popup Menu */}
                  {isTabletUserMenuOpen && (
                    <div
                      className="lg:hidden absolute right-0 top-full mt-2 w-52 bg-white rounded-2xl shadow-2xl border border-slate-200/90 py-2.5 z-50 animate-in fade-in zoom-in-95 duration-150 overflow-hidden select-none"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {/* User Info Header */}
                      <div className="px-4 py-1.5">
                        <div className="text-slate-900 font-extrabold text-xs uppercase tracking-wider truncate">
                          {getDisplayName(user, 'ADMINISTRATOR')}
                        </div>
                        <div className="text-[11px] font-semibold text-blue-600 truncate mt-0.5">
                          {getRoleLabel() || 'BCH Đoàn trường'}
                        </div>
                      </div>

                      <div className="h-px bg-slate-100 my-1.5" />

                      {/* Đổi mật khẩu item */}
                      <button
                        type="button"
                        onClick={() => {
                          setIsTabletUserMenuOpen(false);
                          setIsChangePassOpen(true);
                        }}
                        className="w-full px-4 py-2 text-left text-xs font-semibold text-slate-700 hover:text-blue-600 hover:bg-blue-50/80 flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <Key className="w-4 h-4 text-blue-600 shrink-0 stroke-[2.2]" />
                        <span>Đổi mật khẩu</span>
                      </button>

                      {/* Đăng xuất item */}
                      <button
                        type="button"
                        onClick={() => {
                          setIsTabletUserMenuOpen(false);
                          onLogoutAdmin();
                        }}
                        className="w-full px-4 py-2 text-left text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50/80 flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <LogOut className="w-4 h-4 text-rose-600 shrink-0 stroke-[2.2]" />
                        <span>Đăng xuất</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Action Button 1: Đổi mật khẩu with prominent hover highlight (Desktop only) */}
                <button
                  onClick={() => setIsChangePassOpen(true)}
                  title="Đổi mật khẩu"
                  className="hidden lg:flex w-9 h-9 rounded-2xl bg-[#40549A]/50 hover:bg-amber-400 hover:text-slate-950 hover:border-amber-300 hover:shadow-md hover:scale-105 active:scale-90 border border-[#758DE0]/60 text-[#96BAFF] items-center justify-center transition-all duration-200 cursor-pointer shadow-xs shrink-0"
                >
                  <Key className="w-4 h-4" />
                </button>

                {/* Action Button 2: Đăng xuất with prominent hover highlight (Desktop only) */}
                <button
                  onClick={onLogoutAdmin}
                  title="Đăng xuất"
                  className="hidden lg:flex w-9 h-9 rounded-2xl bg-[#7C2D54]/50 hover:bg-rose-600 hover:text-white hover:border-rose-400 hover:shadow-md hover:scale-105 active:scale-90 border border-[#DE688F]/60 text-[#FFA9C2] items-center justify-center transition-all duration-200 cursor-pointer shadow-xs shrink-0"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </>
          ) : (
            <button
              onClick={onOpenLoginModal}
              className="flex md:h-8 lg:h-auto bg-white hover:bg-amber-400 active:bg-amber-500 text-[#004E92] hover:text-slate-950 px-3 lg:px-4 py-1 lg:py-1.5 rounded-xl lg:rounded-2xl font-black text-xs shadow-md border border-white/90 transition-all duration-200 items-center justify-center gap-1.5 lg:gap-2 cursor-pointer active:scale-95 hover:scale-105 shrink-0"
            >
              <LogIn className="w-3.5 h-3.5 lg:w-4 lg:h-4 stroke-[2.5]" />
              <span className="font-extrabold">Đăng nhập</span>
            </button>
          )}
        </div>
      </div>

      <ChangePasswordModal
        isOpen={isChangePassOpen}
        onClose={() => setIsChangePassOpen(false)}
        token={token}
        username={user?.username || 'admin.c3nguyenquangdieu'}
      />
    </header>
  );
};



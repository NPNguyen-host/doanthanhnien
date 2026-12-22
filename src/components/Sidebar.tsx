import React, { useState } from 'react';
import {
  LayoutDashboard,
  AlertTriangle,
  BookOpen,
  GraduationCap,
  Award,
  Search,
  BarChart3,
  FileText,
  Layers,
  Settings,
  ChevronLeft,
  ChevronRight,
  Globe,
  Briefcase,
  User as UserIcon,
  LogIn,
  Shield,
  ShieldCheck,
  ShieldAlert,
  X,
  Trophy,
} from 'lucide-react';
import { UserSession, SchoolInfo } from '../types';
import logoDoanImg from '../assets/images/logodoan.png';

interface SidebarProps {
  activeTab: string;
  onChangeTab: (tab: string) => void;
  user: UserSession | null;
  isAdmin: boolean;
  selfStudyEnabled?: boolean;
  schoolInfo?: SchoolInfo;
  onOpenLoginModal: () => void;
  onSelectClassDetail?: (classId: string) => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  onCloseMobile?: () => void;
}

export const getInitials = (name?: string): string => {
  if (!name) return 'AD';
  const clean = name.trim();
  if (!clean) return 'AD';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  const first = parts[0].charAt(0).toUpperCase();
  const last = parts[parts.length - 1].charAt(0).toUpperCase();
  return `${first}${last}`;
};

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onChangeTab,
  user,
  isAdmin,
  selfStudyEnabled = true,
  schoolInfo,
  onOpenLoginModal,
  isCollapsed = false,
  onToggleCollapse,
  onCloseMobile,
}) => {
  const [showNoPermissionModal, setShowNoPermissionModal] = useState(false);

  const isItemActive = (tabKey: string) => activeTab === tabKey;

  const handleAdminAction = (tabKey: string) => {
    if (isAdmin) {
      onChangeTab(tabKey);
    } else if (user) {
      setShowNoPermissionModal(true);
    } else {
      onOpenLoginModal();
    }
  };

  const navItems: Array<{
    id: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    onClick?: () => void;
    href?: string;
  }> = [
    {
      id: 'dashboard',
      label: 'Tổng quan',
      icon: LayoutDashboard,
      onClick: () => onChangeTab('dashboard'),
    },
    {
      id: 'infractions',
      label: 'Sổ Vi phạm',
      icon: AlertTriangle,
      onClick: () => onChangeTab('infractions'),
    },
    {
      id: 'sdb',
      label: 'Sổ điểm SĐB',
      icon: BookOpen,
      onClick: () => onChangeTab('sdb'),
    },
    {
      id: 'self-study',
      label: 'Kết quả thi đua',
      icon: Trophy,
      onClick: () => onChangeTab('self-study'),
    },
    {
      id: 'stats',
      label: 'Thống kê thi đua',
      icon: BarChart3,
      onClick: () => onChangeTab('stats'),
    },
    {
      id: 'ranking',
      label: 'Bảng xếp hạng',
      icon: Award,
      onClick: () => onChangeTab('ranking'),
    },
    {
      id: 'report',
      label: 'Báo cáo trực tuần',
      icon: FileText,
      onClick: () => onChangeTab('report'),
    },
    {
      id: 'class-detail',
      label: 'Tra cứu',
      icon: Search,
      onClick: () => onChangeTab('class-detail'),
    },
    {
      id: 'rules',
      label: 'Quy định & Điểm trừ',
      icon: Layers,
      onClick: () => onChangeTab('rules'),
    },
    ...(user
      ? [
          {
            id: 'admin',
            label: 'Quản trị',
            icon: Settings,
            onClick: () => handleAdminAction('admin'),
          },
        ]
      : []),
  ];

  return (
    <aside
      className={`${
        isCollapsed ? 'w-20' : 'w-full md:w-64 lg:w-72'
      } bg-[#0070BA] text-white shrink-0 h-full flex flex-col justify-between select-none shadow-xl border-r border-[#005B9E] transition-all duration-300 relative overflow-hidden`}
    >
      {/* 1. TOP HEADER & APP BRANDING */}
      <div className="p-3.5 pb-3 border-b border-white/15 shrink-0">
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-11 h-11 flex items-center justify-center shrink-0">
              <img
                src={logoDoanImg}
                alt="Huy hiệu Đoàn"
                className="w-full h-full object-contain filter drop-shadow-md"
                referrerPolicy="no-referrer"
              />
            </div>
            {!isCollapsed && (
              <div className="overflow-hidden min-w-0">
                <div className="text-base font-black tracking-wider text-white uppercase whitespace-nowrap drop-shadow-xs">
                  QUẢN LÝ NỀ NẾP
                </div>
                <div className="text-xs font-bold text-amber-300 whitespace-nowrap truncate" title={schoolInfo?.unitName || 'Trường THPT Nguyễn Quang Diêu'}>
                  {schoolInfo?.unitName || 'Trường THPT Nguyễn Quang Diêu'}
                </div>
              </div>
            )}
          </div>

          {/* Close button omitted on smartphone as requested */}
        </div>
      </div>

      {/* 2. NAVIGATION LIST */}
      <div className="px-3 py-2.5 space-y-1.5 overflow-y-auto flex-1 min-h-0 scrollbar-thin scrollbar-thumb-white/20">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = isItemActive(item.id);

          if (item.href) {
            return (
              <a
                key={item.id}
                id={`sidebar-nav-${item.id}`}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  onCloseMobile?.();
                }}
                title={isCollapsed ? `${item.label} (Mở liên kết mới)` : undefined}
                className={`w-full flex items-center ${
                  isCollapsed ? 'justify-center px-0 py-3.5' : 'gap-3.5 px-4 py-3'
                } rounded-2xl text-[13.5px] transition-all duration-200 text-left cursor-pointer group text-white hover:bg-amber-400 hover:text-slate-950 hover:font-black hover:shadow-md hover:translate-x-1 font-bold no-underline`}
              >
                <Icon
                  className="w-5 h-5 shrink-0 transition-all duration-200 text-white group-hover:text-slate-950 group-hover:scale-110"
                />
                {!isCollapsed && (
                  <span className="truncate flex-1">{item.label}</span>
                )}
              </a>
            );
          }

          return (
            <button
              key={item.id}
              id={`sidebar-nav-${item.id}`}
              onClick={item.onClick}
              title={isCollapsed ? item.label : undefined}
              className={`w-full flex items-center ${
                isCollapsed ? 'justify-center px-0 py-3.5' : 'gap-3.5 px-4 py-3'
              } rounded-2xl text-[13.5px] transition-all duration-200 text-left cursor-pointer group ${
                active
                  ? 'bg-white text-[#0070BA] font-black shadow-md transform scale-[1.01]'
                  : 'text-white hover:bg-amber-400 hover:text-slate-950 hover:font-black hover:shadow-md hover:translate-x-1 font-bold'
              }`}
            >
              <Icon
                className={`w-5 h-5 shrink-0 transition-all duration-200 ${
                  active
                    ? 'text-[#0070BA]'
                    : 'text-white group-hover:text-slate-950 group-hover:scale-110'
                }`}
              />
              {!isCollapsed && (
                <div className="flex items-center justify-between flex-1 overflow-hidden">
                  <span className="truncate">{item.label}</span>
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* 3. BOTTOM USER PROFILE & SCHOOL INFO (Always docked and visible on mobile, tablet and desktop) */}
      <div className="p-3 pt-2.5 shrink-0 mt-auto sticky bottom-0 z-20 bg-[#005B9E] border-t border-white/20 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-lg">
        <div>
          {user ? (
            <div
              className={`bg-[#004e87] rounded-2xl border border-white/20 ${
                isCollapsed ? 'p-2 flex flex-col items-center' : 'p-3.5'
              } backdrop-blur-xs shadow-md`}
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white text-[#0070BA] flex items-center justify-center font-black text-sm tracking-tight shrink-0 shadow-sm">
                  {getInitials(
                    user.username?.toLowerCase() === 'admin.c3nguyenquangdieu'
                      ? 'Administrator'
                      : (user.fullName || user.username)
                  )}
                </div>
                {!isCollapsed && (
                  <div className="overflow-hidden min-w-0">
                    <div className="text-[11px] font-black uppercase tracking-wider text-blue-200">
                      {user.role === 'admin' || user.permissions?.includes('admin')
                        ? 'QUẢN TRỊ VIÊN'
                        : 'BAN QUẢN LÝ'}
                    </div>
                    <div className="text-[13px] font-black text-amber-300 tracking-wide truncate">
                      {user.username?.toLowerCase() === 'admin.c3nguyenquangdieu'
                        ? 'Administrator'
                        : (user.fullName || user.username)}
                    </div>
                  </div>
                )}
              </div>

              {!isCollapsed && (
                <div className="mt-2.5 pt-2 border-t border-white/15 space-y-1.5 text-xs text-blue-100 font-medium">
                  <div className="flex items-center gap-2 truncate" title={schoolInfo?.unitName || 'THPT Nguyễn Quang Diêu'}>
                    <Globe className="w-4 h-4 text-blue-200 shrink-0" />
                    <span className="truncate">{schoolInfo?.unitName || 'THPT Nguyễn Quang Diêu'}</span>
                  </div>
                  <div className="flex items-center gap-2 truncate">
                    <Briefcase className="w-4 h-4 text-amber-300 shrink-0" />
                    <span className="truncate">
                      Chức vụ:{' '}
                      <strong className="text-amber-200 font-bold">
                        {user.username?.toLowerCase() === 'admin.c3nguyenquangdieu'
                          ? 'BCH Đoàn trường'
                          : (user.position ||
                            (user.role === 'admin' || user.permissions?.includes('admin')
                              ? 'BCH Đoàn trường'
                              : 'Cán bộ Trực tuần'))}
                      </strong>
                    </span>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              onClick={onOpenLoginModal}
              title={isCollapsed ? 'Khu vực quản trị' : undefined}
              className={`w-full bg-white/15 hover:bg-white/25 active:scale-98 text-white border border-white/25 rounded-2xl transition-all cursor-pointer shadow-sm ${
                isCollapsed ? 'p-2.5 flex justify-center' : 'p-3.5 flex items-center gap-3'
              }`}
            >
              <ShieldCheck className="w-5 h-5 text-amber-300 shrink-0" />
              {!isCollapsed && (
                <div className="text-left">
                  <div className="font-bold text-xs sm:text-[13px] uppercase tracking-wide flex items-center gap-1.5">
                    <span>KHU VỰC QUẢN TRỊ</span>
                  </div>
                  <div className="text-[11px] text-blue-100 font-normal truncate mt-0.5">
                    {schoolInfo?.subUnitName || 'BAN QUẢN LÝ NỀ NẾP HỌC SINH'}
                  </div>
                </div>
              )}
            </button>
          )}
        </div>
      </div>

      {/* No Permission Alert Modal */}
      {showNoPermissionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-sm w-full shadow-2xl border border-slate-200 text-slate-800 space-y-4 animate-in zoom-in-95 duration-150 relative">
            <button
              onClick={() => setShowNoPermissionModal(false)}
              className="absolute top-4 right-4 p-1.5 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-all cursor-pointer"
              title="Đóng"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex flex-col items-center text-center space-y-3 pt-2">
              <div className="w-14 h-14 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shadow-xs">
                <ShieldAlert className="w-8 h-8 stroke-[2.2]" />
              </div>

              <div className="space-y-1">
                <h3 className="text-lg font-black text-rose-600 tracking-tight uppercase">
                  Bạn không có quyền quản trị
                </h3>
                <p className="text-xs text-slate-600 font-medium leading-relaxed">
                  Tài khoản <strong className="text-slate-800">{user?.fullName || user?.username}</strong> hiện không được cấp quyền quản trị hệ thống.
                </p>
                <p className="text-[11px] text-slate-500">
                  Vui lòng liên hệ Đoàn Thanh niên để được hỗ trợ phân quyền.
                </p>
              </div>
            </div>

            <button
              onClick={() => setShowNoPermissionModal(false)}
              className="w-full py-2.5 px-4 bg-[#00529C] hover:bg-[#00386E] active:scale-98 text-white font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer"
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )}
    </aside>
  );
};

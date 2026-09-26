import React, { useState, useEffect, useCallback } from 'react';
import {
  Building2,
  UserPlus,
  Users,
  Calendar,
  ShieldCheck,
  ShieldAlert,
  Sliders,
  BookOpen,
  FileText,
  Server,
  FileSpreadsheet,
} from 'lucide-react';
import { AdminSchoolInfoManager } from './AdminSchoolInfoManager';
import { AdminUserManager } from './AdminUserManager';
import { AdminDataManager } from './AdminDataManager';
import { AdminWeekManager } from './AdminWeekManager';
import { AdminCategoriesManager } from './AdminCategoriesManager';
import { AdminSelfStudyConfig } from './AdminSelfStudyConfig';
import { AdminLogsManager } from './AdminLogsManager';
import { AdminServerManager } from './AdminServerManager';
import { AdminAdvancedManager } from './AdminAdvancedManager';
import { AdminGoogleSheetsManager } from './AdminGoogleSheetsManager';
import {
  ClassItem,
  InfractionCategory,
  InfractionRecord,
  SDBScore,
  WeekInfo,
  SchoolInfo,
  AuditLogRecord,
  SelfStudyScore,
  SelfStudyConfig,
} from '../../types';
import { apiFetchAuditLogs, StoreData } from '../../services/api';

interface AdminDashboardProps {
  token: string;
  selectedWeek: number;
  weeks: WeekInfo[];
  classes: ClassItem[];
  categories: InfractionCategory[];
  infractions: InfractionRecord[];
  sdbScores: SDBScore[];
  selfStudyScores?: SelfStudyScore[];
  selfStudyConfig?: SelfStudyConfig;
  schoolInfo?: SchoolInfo;
  auditLogs?: AuditLogRecord[];
  onRefreshData: (updatedStore?: any) => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  token,
  selectedWeek,
  weeks,
  classes,
  categories,
  infractions,
  sdbScores,
  selfStudyScores = [],
  selfStudyConfig,
  schoolInfo = {
    unitName: 'TRƯỜNG THPT NGUYỄN QUANG DIÊU',
    subUnitName: 'BAN QUẢN LÝ NỀ NẾP HỌC SINH',
    adminPosition: 'BCH Đoàn trường',
    adminFullName: 'Nguyễn Phúc Nguyên',
    academicYear: '2025 - 2026',
    startDateYear: '05/09/2025',
    endDateHK1: '17/01/2026',
    endDateHK2: '23/05/2026',
    summaryDate: '30/05/2026',
  },
  auditLogs: initialAuditLogs = [],
  onRefreshData,
}) => {
  const [adminTab, setAdminTab] = useState<
    'INFO' | 'SHEETS' | 'USERS' | 'CLASSES' | 'WEEKS' | 'CATEGORIES' | 'SELF_STUDY' | 'LOGS' | 'SERVER' | 'ADVANCED'
  >('SHEETS');

  const [currentLogs, setCurrentLogs] = useState<AuditLogRecord[]>(initialAuditLogs);
  const [loadingLogs, setLoadingLogs] = useState<boolean>(false);

  const fullStoreObject: StoreData = {
    classes,
    categories,
    weeks,
    ruleConfig: {
      baseScore: 100,
      sdbWeight: 1,
      dutyWeight: 1,
      tieBreakerText: 'Ưu tiên xếp theo tổng điểm trừ nề nếp thấp hơn',
    },
    sdbScores,
    infractions,
    selfStudyScores,
    selfStudyConfig,
    schoolInfo,
    auditLogs: currentLogs,
  };


  const fetchLogs = useCallback(async () => {
    try {
      setLoadingLogs(true);
      const logs = await apiFetchAuditLogs(token);
      if (Array.isArray(logs)) {
        setCurrentLogs(logs);
      }
    } catch {
      // ignore
    } finally {
      setLoadingLogs(false);
    }
  }, [token]);

  useEffect(() => {
    if (adminTab === 'LOGS') {
      fetchLogs();
    }
  }, [adminTab, fetchLogs]);

  useEffect(() => {
    if (initialAuditLogs && initialAuditLogs.length > 0) {
      setCurrentLogs(initialAuditLogs);
    }
  }, [initialAuditLogs]);

  const handleRefreshAndReload = (updatedStore?: any) => {
    onRefreshData(updatedStore);
    if (adminTab === 'LOGS') {
      fetchLogs();
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Top Banner */}
      <div className="bg-[#00386E] text-white p-6 rounded-3xl shadow-sm border border-blue-900">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-white/15 rounded-2xl border border-white/20">
            <ShieldCheck className="w-8 h-8 text-amber-300" />
          </div>
          <div>
            <h2 className="text-2xl font-extrabold text-white tracking-tight uppercase">QUẢN TRỊ HỆ THỐNG</h2>
            <p className="text-xs text-blue-100 mt-0.5">
              Cấu hình thông tin trường, tài khoản, chi đoàn, tuần học, quy chế vi phạm, tự học, nhật ký, quản lý server và hệ thống
            </p>
          </div>
        </div>
      </div>

      {/* Admin Sub-Navigation: Exact requested order */}
      <div className="bg-white p-2 rounded-2xl shadow-xs border border-blue-100 flex flex-wrap items-center gap-2">
        <button
          id="tab-admin-info"
          onClick={() => setAdminTab('INFO')}
          className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            adminTab === 'INFO'
              ? 'bg-[#00529C] text-white shadow-xs'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Building2 className="w-4 h-4 text-emerald-400" />
          <span>1. Thông tin đơn vị</span>
        </button>

        <button
          id="tab-admin-users"
          onClick={() => setAdminTab('USERS')}
          className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            adminTab === 'USERS'
              ? 'bg-[#00529C] text-white shadow-xs'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <UserPlus className="w-4 h-4 text-amber-400" />
          <span>2. Cấp & Tạo tài khoản</span>
        </button>

        <button
          id="tab-admin-classes"
          onClick={() => setAdminTab('CLASSES')}
          className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            adminTab === 'CLASSES'
              ? 'bg-[#00529C] text-white shadow-xs'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Users className="w-4 h-4 text-sky-400" />
          <span>3. Quản lý Chi đoàn</span>
        </button>

        <button
          id="tab-admin-weeks"
          onClick={() => setAdminTab('WEEKS')}
          className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            adminTab === 'WEEKS'
              ? 'bg-[#00529C] text-white shadow-xs'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Calendar className="w-4 h-4 text-amber-400" />
          <span>4. Quản lý tuần học</span>
        </button>

        <button
          id="tab-admin-categories"
          onClick={() => setAdminTab('CATEGORIES')}
          className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            adminTab === 'CATEGORIES'
              ? 'bg-[#00529C] text-white shadow-xs'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <ShieldAlert className="w-4 h-4 text-rose-400" />
          <span>5. Danh mục lỗi & Điểm trừ</span>
        </button>

        <button
          id="tab-admin-self-study"
          onClick={() => setAdminTab('SELF_STUDY')}
          className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            adminTab === 'SELF_STUDY'
              ? 'bg-[#00529C] text-white shadow-xs'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <BookOpen className="w-4 h-4 text-purple-400" />
          <span>6. Quản lý tự học</span>
        </button>

        <button
          id="tab-admin-logs"
          onClick={() => setAdminTab('LOGS')}
          className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            adminTab === 'LOGS'
              ? 'bg-[#00529C] text-white shadow-xs'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <FileText className="w-4 h-4 text-cyan-400" />
          <span>7. Nhật ký nhập & sửa</span>
        </button>

        <button
          id="tab-admin-server"
          onClick={() => setAdminTab('SERVER')}
          className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            adminTab === 'SERVER'
              ? 'bg-[#00529C] text-white shadow-xs'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Server className="w-4 h-4 text-teal-400" />
          <span>8. Quản lý server</span>
        </button>

        <button
          id="tab-admin-sheets"
          onClick={() => setAdminTab('SHEETS')}
          className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            adminTab === 'SHEETS'
              ? 'bg-emerald-700 text-white shadow-xs'
              : 'text-emerald-900 bg-emerald-50 hover:bg-emerald-100'
          }`}
        >
          <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
          <span>9. Lưu trữ Supabase</span>
        </button>

        <button
          id="tab-admin-advanced"
          onClick={() => setAdminTab('ADVANCED')}
          className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            adminTab === 'ADVANCED'
              ? 'bg-red-700 text-white shadow-xs'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Sliders className="w-4 h-4 text-amber-400" />
          <span>10. Nâng cao</span>
        </button>
      </div>

      {/* Tab Contents */}
      {adminTab === 'SHEETS' && (
        <AdminGoogleSheetsManager
          token={token}
          store={fullStoreObject}
          onRefreshData={handleRefreshAndReload}
        />
      )}

      {adminTab === 'INFO' && (
        <AdminSchoolInfoManager
          token={token}
          schoolInfo={schoolInfo}
          onRefreshData={handleRefreshAndReload}
        />
      )}

      {adminTab === 'USERS' && (
        <AdminUserManager
          token={token}
          schoolInfo={schoolInfo}
          onRefreshData={handleRefreshAndReload}
        />
      )}

      {adminTab === 'CLASSES' && (
        <AdminDataManager
          token={token}
          classes={classes}
          onRefreshData={handleRefreshAndReload}
        />
      )}

      {adminTab === 'WEEKS' && (
        <AdminWeekManager
          token={token}
          weeks={weeks}
          classes={classes}
          onRefreshData={handleRefreshAndReload}
        />
      )}

      {adminTab === 'CATEGORIES' && (
        <AdminCategoriesManager
          token={token}
          categories={categories}
          onRefreshData={handleRefreshAndReload}
        />
      )}

      {adminTab === 'SELF_STUDY' && (
        <AdminSelfStudyConfig
          token={token}
          onRefreshData={handleRefreshAndReload}
        />
      )}

      {adminTab === 'LOGS' && (
        <AdminLogsManager
          auditLogs={currentLogs}
          onRefreshLogs={fetchLogs}
          isLoading={loadingLogs}
        />
      )}

      {adminTab === 'SERVER' && (
        <AdminServerManager
          token={token}
        />
      )}

      {adminTab === 'ADVANCED' && (
        <AdminAdvancedManager
          token={token}
          onRefreshData={handleRefreshAndReload}
        />
      )}
    </div>
  );
};

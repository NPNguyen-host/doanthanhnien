import React, { useState } from 'react';
import { PlusCircle, AlertTriangle, Layers, Lock } from 'lucide-react';
import { AdminInfractionsManager } from './admin/AdminInfractionsManager';
import { AdminSDBManager } from './admin/AdminSDBManager';
import { ClassItem, InfractionCategory, InfractionRecord, SDBScore, WeekInfo, UserSession } from '../types';

interface AddDataViewProps {
  token: string;
  user: UserSession | null;
  selectedWeek: number;
  weeks: WeekInfo[];
  classes: ClassItem[];
  categories: InfractionCategory[];
  infractions: InfractionRecord[];
  sdbScores: SDBScore[];
  onRefreshData: (updatedStore?: any) => void;
}

export const AddDataView: React.FC<AddDataViewProps> = ({
  token,
  user,
  selectedWeek,
  weeks,
  classes,
  categories,
  infractions,
  sdbScores,
  onRefreshData,
}) => {
  const isAdmin = user?.role === 'admin' || user?.permissions?.includes('admin');
  const hasViphamPerm = isAdmin || user?.permissions?.includes('nhap_vipham');
  const hasSdbPerm = isAdmin || user?.permissions?.includes('nhap_sdb');

  // Default active sub-tab based on permissions
  const [subTab, setSubTab] = useState<'VIPHAM' | 'SDB'>(() => {
    if (hasViphamPerm) return 'VIPHAM';
    if (hasSdbPerm) return 'SDB';
    return 'VIPHAM';
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Top Banner */}
      <div className="bg-[#00386E] text-white p-6 rounded-3xl shadow-sm border border-blue-900">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-white/15 rounded-2xl border border-white/20">
              <PlusCircle className="w-8 h-8 text-amber-300" />
            </div>
            <div>
              <h2 className="text-2xl font-extrabold text-white tracking-tight">Thêm Dữ Liệu Thi Đua</h2>
              <p className="text-xs text-blue-100 mt-1">
                Tài khoản: <strong className="text-amber-300 font-mono">{user?.fullName || user?.username}</strong> • Cập nhật vi phạm & Điểm Sổ Đầu Bài
              </p>
            </div>
          </div>

          <div className="bg-white/10 px-3 py-1.5 rounded-xl border border-white/20 text-xs font-mono text-amber-200">
            Tuần học đang chọn: <strong>Tuần {selectedWeek}</strong>
          </div>
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div className="bg-white p-2 rounded-2xl shadow-xs border border-blue-100 flex flex-wrap items-center gap-2">
        <button
          onClick={() => {
            if (hasViphamPerm) setSubTab('VIPHAM');
          }}
          disabled={!hasViphamPerm}
          className={`flex items-center gap-2 px-5 py-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            subTab === 'VIPHAM'
              ? 'bg-[#00529C] text-white shadow-xs'
              : hasViphamPerm
              ? 'text-slate-700 hover:bg-slate-100'
              : 'text-slate-400 opacity-50 cursor-not-allowed'
          }`}
        >
          <AlertTriangle className={`w-4 h-4 ${subTab === 'VIPHAM' ? 'text-amber-300' : 'text-amber-500'}`} />
          <span>1. Nhập Vi Phạm Nề Nếp</span>
          {!hasViphamPerm && <Lock className="w-3 h-3 text-slate-400 ml-1" />}
        </button>

        <button
          onClick={() => {
            if (hasSdbPerm) setSubTab('SDB');
          }}
          disabled={!hasSdbPerm}
          className={`flex items-center gap-2 px-5 py-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            subTab === 'SDB'
              ? 'bg-[#00529C] text-white shadow-xs'
              : hasSdbPerm
              ? 'text-slate-700 hover:bg-slate-100'
              : 'text-slate-400 opacity-50 cursor-not-allowed'
          }`}
        >
          <Layers className={`w-4 h-4 ${subTab === 'SDB' ? 'text-emerald-300' : 'text-emerald-500'}`} />
          <span>2. Nhập Điểm Sổ Đầu Bài (SĐB)</span>
          {!hasSdbPerm && <Lock className="w-3 h-3 text-slate-400 ml-1" />}
        </button>
      </div>

      {/* Main Sub-Tab View */}
      {subTab === 'VIPHAM' && hasViphamPerm && (
        <AdminInfractionsManager
          token={token}
          selectedWeek={selectedWeek}
          weeks={weeks}
          classes={classes}
          categories={categories}
          infractions={infractions}
          onRefreshData={onRefreshData}
        />
      )}

      {subTab === 'SDB' && hasSdbPerm && (
        <AdminSDBManager
          token={token}
          selectedWeek={selectedWeek}
          weeks={weeks}
          classes={classes}
          sdbScores={sdbScores}
          onRefreshData={onRefreshData}
        />
      )}

      {((subTab === 'VIPHAM' && !hasViphamPerm) || (subTab === 'SDB' && !hasSdbPerm)) && (
        <div className="bg-white p-12 text-center rounded-3xl border border-slate-200">
          <Lock className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-700">Tài khoản chưa được cấp quyền truy cập mục này</h3>
          <p className="text-xs text-slate-500 mt-1">
            Vui lòng liên hệ Quản trị viên Đoàn trường để cấp thêm quyền tương ứng.
          </p>
        </div>
      )}
    </div>
  );
};

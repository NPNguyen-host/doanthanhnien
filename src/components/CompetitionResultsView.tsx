import React, { useState } from 'react';
import { Flag, GraduationCap, Award } from 'lucide-react';
import { CompetitionResultsUnderFlagView } from './CompetitionResultsUnderFlagView';
import { SelfStudyManagementView } from './SelfStudyManagementView';
import {
  ClassItem,
  ClassWeeklySummary,
  SchoolInfo,
  SelfStudyScore,
  SelfStudyConfig,
  UserSession,
  WeekInfo,
  isWeekSelfStudyDisabled,
} from '../types';

interface CompetitionResultsViewProps {
  selectedWeek: number;
  weeks: WeekInfo[];
  classes: ClassItem[];
  summaries: ClassWeeklySummary[];
  selfStudyScores: SelfStudyScore[];
  selfStudyConfig?: SelfStudyConfig;
  selfStudyEnabled?: boolean;
  schoolInfo?: SchoolInfo;
  user: UserSession | null;
  token: string | null;
  isAdmin: boolean;
  onSelectWeek: (weekNumber: number) => void;
  onRefreshData?: (updatedStore?: any) => void;
  onOpenLoginModal: () => void;
  onSelectClass: (classId: string) => void;
  defaultSubTab?: 'under-flag' | 'self-study';
}

export const CompetitionResultsView: React.FC<CompetitionResultsViewProps> = ({
  selectedWeek,
  weeks,
  classes,
  summaries,
  selfStudyScores,
  selfStudyConfig,
  selfStudyEnabled,
  schoolInfo,
  user,
  token,
  isAdmin,
  onSelectWeek,
  onRefreshData,
  onOpenLoginModal,
  onSelectClass,
  defaultSubTab = 'under-flag',
}) => {
  const isSelfStudyEnabled = selfStudyEnabled !== undefined
    ? selfStudyEnabled
    : (selfStudyConfig?.enabled !== false);

  const [activeSubTab, setActiveSubTab] = useState<'under-flag' | 'self-study'>(
    isSelfStudyEnabled ? defaultSubTab : 'under-flag'
  );

  const currentWeekInfo = weeks.find((w) => w.weekNumber === selectedWeek);
  const effectiveSubTab = isSelfStudyEnabled ? activeSubTab : 'under-flag';

  return (
    <div className="space-y-6">
      {/* Sub-tab Navigation Bar (Chỉ hiển thị khi bật tính năng Thi đua tự học) */}
      {isSelfStudyEnabled && (
        <div className="bg-white p-2 sm:p-2.5 rounded-2xl shadow-xs border border-slate-200/90 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setActiveSubTab('under-flag')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                effectiveSubTab === 'under-flag'
                  ? 'bg-[#00529C] text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Flag className={`w-4 h-4 ${effectiveSubTab === 'under-flag' ? 'text-red-400' : 'text-red-500'}`} />
              <span>Thi đua dưới cờ</span>
            </button>

            <button
              onClick={() => setActiveSubTab('self-study')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                effectiveSubTab === 'self-study'
                  ? 'bg-[#00529C] text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <GraduationCap className={`w-4 h-4 ${effectiveSubTab === 'self-study' ? 'text-emerald-400' : 'text-emerald-600'}`} />
              <span>Thi đua tự học</span>
              {isWeekSelfStudyDisabled(currentWeekInfo) && (
                <span className="text-[10px] bg-rose-100 text-rose-700 px-1.5 py-0.5 rounded-full font-bold ml-1 border border-rose-200">
                  Đã tắt
                </span>
              )}
            </button>
          </div>

          <div className="hidden md:flex items-center gap-2 pr-2 text-xs font-semibold text-slate-500">
            <Award className="w-4 h-4 text-amber-500" />
            <span>KẾT QUẢ THI ĐUA DƯỚI CỜ & THI ĐUA TỰ HỌC</span>
          </div>
        </div>
      )}

      {/* Sub-tab Content */}
      {effectiveSubTab === 'under-flag' && (
        <CompetitionResultsUnderFlagView
          weekInfo={currentWeekInfo}
          summaries={summaries}
          classes={classes}
          schoolInfo={schoolInfo}
          user={user}
          onSelectClass={onSelectClass}
        />
      )}

      {effectiveSubTab === 'self-study' && isSelfStudyEnabled && (
        <SelfStudyManagementView
          selectedWeek={selectedWeek}
          weeks={weeks}
          classes={classes}
          selfStudyScores={selfStudyScores}
          selfStudyConfig={selfStudyConfig}
          schoolInfo={schoolInfo}
          user={user}
          token={token}
          isAdmin={isAdmin}
          onSelectWeek={onSelectWeek}
          onRefreshData={onRefreshData}
          onOpenLoginModal={onOpenLoginModal}
          onSelectClass={onSelectClass}
        />
      )}
    </div>
  );
};

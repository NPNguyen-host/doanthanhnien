import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { User, ShieldAlert, CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { AdminLoginModal } from './components/AdminLoginModal';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { DashboardView } from './components/DashboardView';
import { WeeklyRankingView } from './components/WeeklyRankingView';
import { WeeklyReportView } from './components/WeeklyReportView';
import { ClassDetailView } from './components/ClassDetailView';
import { RulesView } from './components/RulesView';
import { InfractionsListView } from './components/InfractionsListView';
import { SDBScoresView } from './components/SDBScoresView';
import { SelfStudyManagementView } from './components/SelfStudyManagementView';
import { CompetitionResultsView } from './components/CompetitionResultsView';
import { StatisticsView } from './components/StatisticsView';
import { AdminDashboard } from './components/admin/AdminDashboard';

import {
  INITIAL_CLASSES,
  INITIAL_CATEGORIES,
  INITIAL_WEEKS,
  INITIAL_RULE_CONFIG,
  INITIAL_SDB_SCORES,
  INITIAL_INFRACTIONS,
  INITIAL_SELF_STUDY_SCORES,
  INITIAL_SELF_STUDY_CONFIG,
  INITIAL_SCHOOL_INFO,
  getCurrentAcademicWeek,
} from './data/initialData';

import {
  ClassItem,
  InfractionCategory,
  InfractionRecord,
  SDBScore,
  WeekInfo,
  RuleConfig,
  ClassWeeklySummary,
  UserSession,
  SchoolInfo,
  SelfStudyScore,
  SelfStudyConfig,
} from './types';

import { calculateWeeklySummaries } from './utils/calculation';
import logoDoanImg from './assets/images/logodoan.png';
import { 
  fetchStoreData, 
  checkUserAuth, 
  logoutAdmin, 
  checkServerHealth, 
  apiGetGoogleSheetsStatus, 
  StoreData,
} from './services/api';
import { 
  syncStoreToGoogleSheetsSilently, 
  syncStoreToGoogleSheetsImmediately,
  pullStoreFromGoogleSheets,
  isGoogleSheetsConnected,
  initAutoSyncBackgroundQueue,
  clearPendingLocalChanges,
  getPendingLocalChanges,
  hasPendingLocalChanges,
  hasUserLoginSession,
  getCurrentUserSession,
} from './services/googleSheetsService';

export default function App() {
  // Store Data States (Khởi tạo từ bộ dữ liệu chuẩn và tự động đồng bộ thời gian thực với Supabase)
  const [classes, setClasses] = useState<ClassItem[]>(INITIAL_CLASSES);
  const [categories, setCategories] = useState<InfractionCategory[]>(INITIAL_CATEGORIES);
  const [weeks, setWeeks] = useState<WeekInfo[]>(INITIAL_WEEKS);
  const [ruleConfig, setRuleConfig] = useState<RuleConfig>(INITIAL_RULE_CONFIG);
  const [sdbScores, setSdbScores] = useState<SDBScore[]>(INITIAL_SDB_SCORES);
  const [infractions, setInfractions] = useState<InfractionRecord[]>(INITIAL_INFRACTIONS);
  const [selfStudyScores, setSelfStudyScores] = useState<SelfStudyScore[]>(INITIAL_SELF_STUDY_SCORES);
  const [selfStudyConfig, setSelfStudyConfig] = useState<SelfStudyConfig>(INITIAL_SELF_STUDY_CONFIG);
  const [schoolInfo, setSchoolInfo] = useState<SchoolInfo>(INITIAL_SCHOOL_INFO);

  // App UI States
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);
  const [loadingStatusText, setLoadingStatusText] = useState<string>(
    'Đang kết nối và đồng bộ dữ liệu mới nhất từ Supabase...'
  );
  const [selectedWeek, setSelectedWeek] = useState<number>(() =>
    getCurrentAcademicWeek(INITIAL_WEEKS, INITIAL_SCHOOL_INFO)
  );
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [isConnected, setIsConnected] = useState<boolean>(navigator.onLine);
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [lastSyncedTime, setLastSyncedTime] = useState<Date>(new Date());

  // Admin / User Auth States (Tự động lưu và phục hồi tài khoản từ localStorage khi tải lại hoặc tắt mở trình duyệt)
  const [adminToken, setAdminToken] = useState<string | null>(() => {
    try {
      return localStorage.getItem('token_admin_nqd') || null;
    } catch {
      return null;
    }
  });
  const [currentUser, setCurrentUser] = useState<UserSession | null>(() => {
    try {
      const saved = localStorage.getItem('user_session_nqd');
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      console.warn('Failed to parse cached user session:', e);
    }
    return null;
  });
  const [isAdmin, setIsAdmin] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('user_session_nqd');
      if (saved) {
        const parsed = JSON.parse(saved);
        return parsed?.role === 'admin' || parsed?.permissions?.includes('admin') || false;
      }
    } catch {}
    return false;
  });
  const [isLoginModalOpen, setIsLoginModalOpen] = useState<boolean>(false);
  const [isForceChangePassOpen, setIsForceChangePassOpen] = useState<boolean>(false);

  // Check Supabase connection status (Supabase API or OAuth)
  const checkConnection = useCallback(async () => {
    if (!navigator.onLine) {
      setIsConnected(false);
      return false;
    }
    let sheetsConnected = isGoogleSheetsConnected();
    try {
      const serverStatus = await apiGetGoogleSheetsStatus();
      if (serverStatus && serverStatus.isConnected) {
        sheetsConnected = true;
      }
    } catch (_) {}

    setIsConnected(sheetsConnected);
    return sheetsConnected;
  }, []);

  // Monitor Server Connection Status
  useEffect(() => {
    checkConnection();
    const interval = setInterval(checkConnection, 6000);

    const handleOnline = () => checkConnection();
    const handleOffline = () => setIsConnected(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      clearInterval(interval);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [checkConnection]);

  // Load Data from Express Backend & Supabase Web App on system startup
  const loadData = useCallback(async (isInitial = false) => {
    if (isInitial) {
      setLoadingStatusText('Đang kết nối, vui lòng chờ...');
    }
    try {
      // 1. Tải trước dữ liệu cơ sở từ Backend Server (nếu có)
      let currentBaseData: StoreData | null = null;
      try {
        currentBaseData = await fetchStoreData();
        if (currentBaseData) {
          if (Array.isArray(currentBaseData.classes)) setClasses(currentBaseData.classes);
          if (Array.isArray(currentBaseData.categories)) setCategories(currentBaseData.categories);
          if (Array.isArray(currentBaseData.weeks)) {
            setWeeks(currentBaseData.weeks);
            if (currentBaseData.weeks.length > 0) {
              setSelectedWeek((prev) => {
                if (currentBaseData!.weeks.some((w: WeekInfo) => w.weekNumber === prev)) return prev;
                return getCurrentAcademicWeek(currentBaseData!.weeks, currentBaseData!.schoolInfo);
              });
            } else {
              setSelectedWeek(1);
            }
          }
          if (currentBaseData.ruleConfig) setRuleConfig(currentBaseData.ruleConfig);
          if (Array.isArray(currentBaseData.sdbScores)) setSdbScores(currentBaseData.sdbScores);
          if (Array.isArray(currentBaseData.infractions)) setInfractions(currentBaseData.infractions);
          if (Array.isArray(currentBaseData.selfStudyScores)) setSelfStudyScores(currentBaseData.selfStudyScores);
          if (currentBaseData.selfStudyConfig) setSelfStudyConfig(currentBaseData.selfStudyConfig);
          if (currentBaseData.schoolInfo) setSchoolInfo(currentBaseData.schoolInfo);
        }
      } catch (_) {}

      // 2. Kéo dữ liệu mới nhất trực tiếp từ Supabase về hệ thống (Vercel)
      if (isInitial) {
        setLoadingStatusText('Đang tải dữ liệu, vui lòng chờ...');
      }

      try {
        const pullRes = await pullStoreFromGoogleSheets(adminToken || undefined);
        if (pullRes && pullRes.success && (pullRes.updatedStore || pullRes.data)) {
          const fresh = pullRes.updatedStore || pullRes.data!;
          if (Array.isArray(fresh.classes) && fresh.classes.length > 0) setClasses(fresh.classes);
          if (Array.isArray(fresh.categories)) setCategories(fresh.categories);
          if (Array.isArray(fresh.weeks) && fresh.weeks.length > 0) {
            setWeeks(fresh.weeks);
            setSelectedWeek((prev) => {
              if (fresh.weeks.some((w: WeekInfo) => w.weekNumber === prev)) return prev;
              return getCurrentAcademicWeek(fresh.weeks, fresh.schoolInfo);
            });
          }
          if (fresh.ruleConfig) setRuleConfig(fresh.ruleConfig);
          if (Array.isArray(fresh.sdbScores)) setSdbScores(fresh.sdbScores);
          if (Array.isArray(fresh.infractions)) setInfractions(fresh.infractions);
          if (Array.isArray(fresh.selfStudyScores)) setSelfStudyScores(fresh.selfStudyScores);
          if (fresh.selfStudyConfig) setSelfStudyConfig(fresh.selfStudyConfig);
          if (fresh.schoolInfo) setSchoolInfo(fresh.schoolInfo);
        }
      } catch (sheetsErr) {
        console.warn('Không thể tự động đồng bộ Supabase lúc khởi động:', sheetsErr);
      }

      setIsConnected(true);
      setLastSyncedTime(new Date());
    } catch {
      // Fallback already in place with initial states
      setIsConnected(navigator.onLine);
    } finally {
      setIsInitialLoading(false);
    }
  }, [adminToken]);

  useEffect(() => {
    initAutoSyncBackgroundQueue();
    loadData(true);
    // Safety fallback: Dismiss loading state within 10s max if connection or sheets is exceedingly slow
    const fallbackTimer = setTimeout(() => {
      setIsInitialLoading(false);
    }, 10000);
    return () => clearTimeout(fallbackTimer);
  }, [loadData]);

  // Check Token Validity and Load User Session
  useEffect(() => {
    if (adminToken) {
      checkUserAuth(adminToken).then((res) => {
        if (res.authenticated && res.user) {
          setCurrentUser(res.user);
          try {
            localStorage.setItem('user_session_nqd', JSON.stringify(res.user));
          } catch {}
          const adminCheck = res.user.role === 'admin' || res.user.permissions?.includes('admin') || false;
          setIsAdmin(adminCheck);
          if (res.user.mustChangePassword) {
            setIsForceChangePassOpen(true);
          }
        } else if (res.isNetworkError) {
          // Khi mạng lag hoặc máy chủ đang khởi động lại, không xóa phiên trên trình duyệt
          console.warn('Không thể kết nối Server để xác thực tức thì, giữ nguyên phiên làm việc đã lưu.');
        } else {
          // Token không còn hợp lệ trên Server
          setAdminToken(null);
          setCurrentUser(null);
          setIsAdmin(false);
          setIsForceChangePassOpen(false);
          try {
            localStorage.removeItem('token_admin_nqd');
            localStorage.removeItem('user_session_nqd');
          } catch {}
        }
      });
    } else {
      setCurrentUser(null);
      setIsAdmin(false);
      setIsForceChangePassOpen(false);
      try {
        localStorage.removeItem('user_session_nqd');
      } catch {}
    }
  }, [adminToken]);

  const handleLoginSuccess = async (token: string, userSession: UserSession) => {
    setAdminToken(token);
    setCurrentUser(userSession);
    const adminCheck = userSession.role === 'admin' || userSession.permissions?.includes('admin') || false;
    setIsAdmin(adminCheck);
    try {
      localStorage.setItem('token_admin_nqd', token);
      localStorage.setItem('user_session_nqd', JSON.stringify(userSession));
    } catch (e) {
      console.warn('Failed to save session to localStorage:', e);
    }

    // If account was newly created with default password (123), force password change modal
    if (userSession.mustChangePassword) {
      setIsForceChangePassOpen(true);
    }

    // Mặc định luôn ở tab "Tổng quan" sau khi đăng nhập
    setActiveTab('dashboard');

    // Tự động đồng bộ dữ liệu với Supabase và máy chủ sau khi đăng nhập
    try {
      await syncStoreToGoogleSheetsSilently();
    } catch (err) {
      console.warn('Sync on login error:', err);
    }
    await loadData();
  };

  const handleForceChangePassSuccess = () => {
    setIsForceChangePassOpen(false);
    if (currentUser) {
      const updatedUser = {
        ...currentUser,
        mustChangePassword: false,
      };
      setCurrentUser(updatedUser);
      try {
        localStorage.setItem('user_session_nqd', JSON.stringify(updatedUser));
      } catch {}
    }
  };

  const handleLogout = async () => {
    // Khi đã đăng nhập nếu dữ liệu đã được ghi lên google sheet trước đó (do cơ chế lưu tự động)
    // thì khi đăng xuất không cần lưu nữa chỉ cần xóa sạch localStorage
    clearPendingLocalChanges();
    try {
      localStorage.removeItem('token_admin_nqd');
      localStorage.removeItem('user_session_nqd');
      localStorage.removeItem('nqd_cached_store_data');
      localStorage.removeItem('nqd_pending_sheets_sync');
      localStorage.removeItem('nqd_google_access_token');
      localStorage.removeItem('nqd_google_token_expiry');
      sessionStorage.clear();
    } catch {}

    if (adminToken) {
      try {
        await logoutAdmin(adminToken);
      } catch (err) {
        console.error('Logout error:', err);
      }
    }
    setAdminToken(null);
    setCurrentUser(null);
    setIsAdmin(false);
    if (activeTab === 'admin') {
      setActiveTab('ranking');
    }

    setSyncToast({
      type: 'success',
      message: 'Đăng xuất thành công! Dữ liệu đã được lưu trữ an toàn trên Supabase.',
    });

    // Làm mới dữ liệu hiển thị từ Supabase sau khi đăng xuất
    await loadData();
  };

  const [syncToast, setSyncToast] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  // Auto-dismiss sync toast
  useEffect(() => {
    if (syncToast) {
      const timer = setTimeout(() => {
        setSyncToast(null);
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [syncToast]);

  const handleRefreshStore = async (updatedStore?: any) => {
    setLastSyncedTime(new Date());
    let storeToSync: StoreData;

    if (updatedStore) {
      if (Array.isArray(updatedStore.classes)) setClasses(updatedStore.classes);
      if (Array.isArray(updatedStore.categories)) setCategories(updatedStore.categories);
      if (Array.isArray(updatedStore.weeks)) {
        setWeeks(updatedStore.weeks);
        setSelectedWeek((prev) => {
          if (updatedStore.weeks.some((w: WeekInfo) => w.weekNumber === prev)) return prev;
          if (updatedStore.weeks.length > 0) return updatedStore.weeks[0].weekNumber;
          return 1;
        });
      }
      if (updatedStore.ruleConfig) setRuleConfig(updatedStore.ruleConfig);
      if (Array.isArray(updatedStore.sdbScores)) setSdbScores(updatedStore.sdbScores);
      if (Array.isArray(updatedStore.infractions)) setInfractions(updatedStore.infractions);
      if (Array.isArray(updatedStore.selfStudyScores)) setSelfStudyScores(updatedStore.selfStudyScores);
      if (updatedStore.selfStudyConfig) setSelfStudyConfig(updatedStore.selfStudyConfig);
      if (updatedStore.schoolInfo) setSchoolInfo(updatedStore.schoolInfo);

      storeToSync = {
        classes: Array.isArray(updatedStore.classes) ? updatedStore.classes : classes,
        categories: Array.isArray(updatedStore.categories) ? updatedStore.categories : categories,
        weeks: Array.isArray(updatedStore.weeks) ? updatedStore.weeks : weeks,
        ruleConfig: updatedStore.ruleConfig || ruleConfig,
        sdbScores: Array.isArray(updatedStore.sdbScores) ? updatedStore.sdbScores : sdbScores,
        infractions: Array.isArray(updatedStore.infractions) ? updatedStore.infractions : infractions,
        selfStudyScores: Array.isArray(updatedStore.selfStudyScores) ? updatedStore.selfStudyScores : selfStudyScores,
        selfStudyConfig: updatedStore.selfStudyConfig || selfStudyConfig,
        schoolInfo: updatedStore.schoolInfo || schoolInfo,
      };
    } else {
      storeToSync = {
        classes,
        categories,
        weeks,
        ruleConfig,
        sdbScores,
        infractions,
        selfStudyScores,
        selfStudyConfig,
        schoolInfo,
      };
    }

    // Tự động ghi ngay lập tức vào Supabase nếu đã đăng nhập (theo phân quyền)
    try {
      syncStoreToGoogleSheetsSilently(storeToSync).catch((err) => {
        console.warn('Lỗi tự động ghi Supabase:', err);
      });
    } catch (err) {
      console.warn('Lỗi chạy syncStoreToGoogleSheetsSilently:', err);
    }
  };

  // Nút đồng bộ trên thanh đầu trang:
  // - Khi ĐÃ ĐĂNG NHẬP: Ghi dữ liệu hiện tại vào Supabase (nếu chưa ghi) và xóa sạch localStorage đối với dữ liệu đã ghi xong
  // - Khi CHƯA ĐĂNG NHẬP: Lấy dữ liệu mới nhất từ Supabase về Vercel / ứng dụng (chỉ đọc, tuyệt đối không ghi)
  const handleManualSync = async () => {
    setLastSyncedTime(new Date());

    // 1. Trường hợp ĐÃ ĐĂNG NHẬP: Ghi dữ liệu hiện tại vào Supabase & xóa sạch localStorage
    if (currentUser || hasUserLoginSession()) {
      setLoadingStatusText('Đang ghi và đồng bộ dữ liệu lên Supabase...');
      setIsInitialLoading(true);

      const currentStoreToSync: StoreData = getPendingLocalChanges() || {
        schoolInfo,
        classes,
        categories,
        weeks,
        ruleConfig,
        sdbScores,
        infractions,
        selfStudyScores,
        selfStudyConfig,
        users: [],
        auditLogs: [],
      };

      try {
        const syncRes = await syncStoreToGoogleSheetsImmediately(currentStoreToSync, currentUser);
        if (syncRes && syncRes.success) {
          clearPendingLocalChanges();
          setSyncToast({
            type: 'success',
            message: 'Đã ghi dữ liệu hiện tại vào Supabase thành công và dọn sạch bộ nhớ tạm!',
          });
        } else {
          setSyncToast({
            type: 'error',
            message: syncRes?.message || 'Lỗi khi ghi dữ liệu lên Supabase.',
          });
        }
      } catch (err: any) {
        console.warn('Manual push sync error:', err);
        setSyncToast({
          type: 'error',
          message: err?.message || 'Có lỗi xảy ra khi ghi dữ liệu vào Supabase.',
        });
      } finally {
        setIsInitialLoading(false);
        await checkConnection();
      }
      return;
    }

    // 2. Trường hợp CHƯA ĐĂNG NHẬP: Chỉ lấy dữ liệu từ Supabase về hệ thống
    setLoadingStatusText('Đang tải dữ liệu từ Supabase về hệ thống...');
    setIsInitialLoading(true);
    try {
      const pullResult = await pullStoreFromGoogleSheets(adminToken || undefined);
      const fresh = pullResult.updatedStore || pullResult.data;
      if (pullResult.success && fresh) {
        if (Array.isArray(fresh.classes)) setClasses(fresh.classes);
        if (Array.isArray(fresh.categories)) setCategories(fresh.categories);
        if (Array.isArray(fresh.weeks)) setWeeks(fresh.weeks);
        if (fresh.ruleConfig) setRuleConfig(fresh.ruleConfig);
        if (Array.isArray(fresh.sdbScores)) setSdbScores(fresh.sdbScores);
        if (Array.isArray(fresh.infractions)) setInfractions(fresh.infractions);
        if (Array.isArray(fresh.selfStudyScores)) setSelfStudyScores(fresh.selfStudyScores);
        if (fresh.selfStudyConfig) setSelfStudyConfig(fresh.selfStudyConfig);
        if (fresh.schoolInfo) setSchoolInfo(fresh.schoolInfo);
        setSyncToast({
          type: 'success',
          message: 'Đã cập nhật dữ liệu mới nhất từ Supabase về hệ thống thành công!',
        });
      } else {
        await loadData();
        setSyncToast({
          type: 'info',
          message: pullResult.message || 'Đã làm mới dữ liệu từ hệ thống.',
        });
      }
    } catch (err: any) {
      console.warn('Manual pull sync error:', err);
      await loadData();
      setSyncToast({
        type: 'error',
        message: err?.message || 'Có lỗi xảy ra khi lấy dữ liệu từ Supabase.',
      });
    } finally {
      setIsInitialLoading(false);
      await checkConnection();
    }
  };

  const isSelfStudyEnabled = selfStudyConfig.enabled !== false;

  // Selected Week Info
  const currentWeekInfo = useMemo(() => {
    return weeks.find((w) => w.weekNumber === selectedWeek) || weeks[0];
  }, [weeks, selectedWeek]);

  // Calculate Summaries for current selected week
  const currentWeekSummaries = useMemo(() => {
    return calculateWeeklySummaries(selectedWeek, classes, sdbScores, infractions);
  }, [selectedWeek, classes, sdbScores, infractions]);

  // Calculate Summaries for ALL weeks (used for Class Detail trend chart)
  const allSummariesPerWeek = useMemo(() => {
    const map: Record<number, ClassWeeklySummary[]> = {};
    weeks.forEach((w) => {
      map[w.weekNumber] = calculateWeeklySummaries(w.weekNumber, classes, sdbScores, infractions);
    });
    return map;
  }, [weeks, classes, sdbScores, infractions]);

  const handleSelectClassDetail = (classId: string) => {
    setSelectedClassId(classId);
    setActiveTab('class-detail');
  };

  // Full Screen Loading State to prevent flashing default Week 35 before server/sheets data is ready
  if (isInitialLoading) {
    return (
      <div className="min-h-[100dvh] w-full bg-gradient-to-b from-[#082b5c] via-[#072550] to-[#041938] text-slate-100 flex flex-col items-center justify-center p-4 sm:p-6 selection:bg-[#00529C] select-none">
        {/* Unboxed, seamlessly centered content for desktop, tablet, and mobile */}
        <div className="w-full max-w-sm sm:max-w-md flex flex-col items-center text-center animate-in fade-in duration-300">
          
          {/* Logo Đoàn */}
          <div className="mb-4 sm:mb-5 flex justify-center">
            <img
              src={logoDoanImg}
              alt="Logo Đoàn Trường THPT Nguyễn Quang Diêu"
              className="w-32 h-32 sm:w-32 sm:h-32 object-contain filter drop-shadow-[0_6px_16px_rgba(0,0,0,0.45)]"
            />
          </div>

          {/* School Name Pill */}
          <div className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-white/10 border border-white/15 rounded-full text-[11px] sm:text-xs font-bold tracking-wider text-white uppercase mb-4 sm:mb-5 shadow-2xs backdrop-blur-xs">
            <span>TRƯỜNG THPT NGUYỄN QUANG DIÊU</span>
          </div>

          {/* System Title */}
          <h1 className="text-[19px] sm:text-[22px] md:text-2xl font-black text-[#facc15] tracking-wide uppercase leading-tight drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)] px-2">
            HỆ THỐNG QUẢN LÝ NỀ NẾP HỌC SINH
          </h1>

          {/* Developer / Copyright Subtitle */}
          <p className="text-[11px] sm:text-xs text-white/80 font-semibold mt-1.5 mb-6 sm:mb-8 uppercase tracking-wider drop-shadow-xs">
            © Phát triển bởi Nguyễn Phúc Nguyên
          </p>

          {/* Loading Status Pill */}
          <div className="flex items-center gap-3 px-5 py-3 bg-white/10 border border-white/15 rounded-full w-full max-w-[290px] sm:max-w-[340px] justify-center shadow-inner backdrop-blur-xs">
            <div className="w-4 h-4 border-2 border-sky-300 border-t-transparent rounded-full animate-spin shrink-0"></div>
            <span className="text-xs sm:text-sm font-semibold text-sky-100 leading-snug">
              {loadingStatusText}
            </span>
          </div>

          {/* Progress Indicator Line */}
          <div className="w-full max-w-[290px] sm:max-w-[340px] bg-white/15 h-1.5 rounded-full mt-3 overflow-hidden">
            <div className="bg-sky-400 h-full rounded-full animate-pulse w-3/4 shadow-[0_0_8px_rgba(56,189,248,0.6)]"></div>
          </div>

        </div>
      </div>
    );
  }

  return (
    <div className="h-screen md:h-screen min-h-[100dvh] max-h-[100dvh] bg-[#F0F4F8] text-slate-800 flex flex-row font-sans antialiased selection:bg-[#00529C] selection:text-white relative overflow-hidden">
      {/* Left Navigation Sidebar - Full height covering top to bottom */}
      <div
        className={`shrink-0 transition-all duration-300 z-30 ${
          isSidebarOpen
            ? 'fixed inset-y-0 left-0 top-0 z-50 block bg-[#0070BA] shadow-2xl h-[100dvh] max-h-[100dvh] w-[280px] max-w-[85vw]'
            : 'hidden md:block sticky top-0 h-screen overflow-hidden'
        }`}
      >
        <Sidebar
          activeTab={activeTab}
          onChangeTab={(tab) => {
            if (tab === 'class-detail') {
              setSelectedClassId('');
            }
            setActiveTab(tab);
            setIsSidebarOpen(false);
          }}
          user={currentUser}
          isAdmin={isAdmin}
          selfStudyEnabled={isSelfStudyEnabled}
          schoolInfo={schoolInfo}
          onOpenLoginModal={() => {
            setIsSidebarOpen(false);
            setIsLoginModalOpen(true);
          }}
          onSelectClassDetail={handleSelectClassDetail}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
          onCloseMobile={() => setIsSidebarOpen(false)}
        />
      </div>

      {/* Backdrop for mobile drawer */}
      {isSidebarOpen && (
        <div
          onClick={() => setIsSidebarOpen(false)}
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-40 md:hidden"
        />
      )}

      {/* Right Column: Top Header + Main Content Area + Footer */}
      <div className="flex-1 flex flex-col min-w-0 h-full max-h-[100dvh] overflow-y-auto md:overflow-hidden relative scroll-smooth">
        {/* Top Header */}
        <Header
          weeks={weeks}
          selectedWeek={selectedWeek}
          onSelectWeek={(wk) => setSelectedWeek(wk)}
          activeTab={activeTab}
          onChangeTab={(tab) => {
            if (tab === 'class-detail') {
              setSelectedClassId('');
            }
            setActiveTab(tab);
          }}
          user={currentUser}
          token={adminToken}
          isAdmin={isAdmin}
          schoolInfo={schoolInfo}
          isConnected={isConnected}
          lastSyncedTime={lastSyncedTime}
          onRefreshData={handleManualSync}
          onOpenLoginModal={() => setIsLoginModalOpen(true)}
          onLogoutAdmin={handleLogout}
          onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
          isSidebarCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
        />

        {/* Main Content View Area */}
        <main className="flex-1 min-w-0 md:overflow-y-auto p-4 md:p-6 lg:p-8">
          {/* 1. Tổng quan */}
          {activeTab === 'dashboard' && (
            <DashboardView
              selectedWeek={selectedWeek}
              weeks={weeks}
              classes={classes}
              categories={categories}
              infractions={infractions}
              sdbScores={sdbScores}
              allSummariesPerWeek={allSummariesPerWeek}
              selfStudyScores={selfStudyScores}
              selfStudyConfig={selfStudyConfig}
              onSelectClass={handleSelectClassDetail}
              onSelectWeek={setSelectedWeek}
              onChangeTab={setActiveTab}
              user={currentUser}
            />
          )}

          {/* 2. Bảng xếp hạng (Bao gồm 1. Thi đua dưới cờ & 2. Thi đua tự học) */}
          {activeTab === 'ranking' && (
            <WeeklyRankingView
              weekInfo={currentWeekInfo}
              summaries={currentWeekSummaries}
              classes={classes}
              selfStudyScores={selfStudyScores}
              selfStudyEnabled={isSelfStudyEnabled}
              selfStudyConfig={selfStudyConfig}
              schoolInfo={schoolInfo}
              user={currentUser}
              onSelectClass={handleSelectClassDetail}
            />
          )}

          {/* 3. Báo cáo Trực tuần */}
          {activeTab === 'report' && (
            <WeeklyReportView
              weekInfo={currentWeekInfo}
              summaries={currentWeekSummaries}
              classes={classes}
              schoolInfo={schoolInfo}
              infractions={infractions}
              user={currentUser}
            />
          )}

          {/* 4. Sổ Vi phạm */}
          {activeTab === 'infractions' && (
            <InfractionsListView
              token={adminToken}
              user={currentUser}
              infractions={infractions}
              classes={classes}
              categories={categories}
              weeks={weeks}
              selectedWeek={selectedWeek}
              onSelectWeek={setSelectedWeek}
              onRefreshData={handleRefreshStore}
              onOpenLoginModal={() => setIsLoginModalOpen(true)}
            />
          )}

          {/* 5. Sổ Điểm SĐB */}
          {activeTab === 'sdb' && (
            <SDBScoresView
              token={adminToken}
              user={currentUser}
              selectedWeek={selectedWeek}
              weeks={weeks}
              onSelectWeek={setSelectedWeek}
              classes={classes}
              sdbScores={sdbScores}
              onRefreshData={handleRefreshStore}
              onOpenLoginModal={() => setIsLoginModalOpen(true)}
            />
          )}

          {/* 6. Kết quả thi đua (1. Thi đua dưới cờ & 2. Thi đua tự học) */}
          {activeTab === 'self-study' && (
            <CompetitionResultsView
              selectedWeek={selectedWeek}
              weeks={weeks}
              classes={classes}
              summaries={currentWeekSummaries}
              selfStudyScores={selfStudyScores}
              selfStudyConfig={selfStudyConfig}
              selfStudyEnabled={isSelfStudyEnabled}
              schoolInfo={schoolInfo}
              user={currentUser}
              token={adminToken}
              isAdmin={isAdmin}
              onSelectWeek={setSelectedWeek}
              onRefreshData={handleRefreshStore}
              onOpenLoginModal={() => setIsLoginModalOpen(true)}
              onSelectClass={handleSelectClassDetail}
              defaultSubTab="under-flag"
            />
          )}

          {/* 7. Thống kê */}
          {activeTab === 'stats' && (
            <StatisticsView
              selectedWeek={selectedWeek}
              weeks={weeks}
              classes={classes}
              categories={categories}
              infractions={infractions}
              sdbScores={sdbScores}
              allSummariesPerWeek={allSummariesPerWeek}
              selfStudyScores={selfStudyScores}
              selfStudyConfig={selfStudyConfig}
              schoolInfo={schoolInfo}
              onSelectClass={handleSelectClassDetail}
              onSelectWeek={setSelectedWeek}
            />
          )}

          {/* 7. Tra cứu */}
          {activeTab === 'class-detail' && (
            <ClassDetailView
              classes={classes}
              selectedClassId={selectedClassId}
              onSelectClassId={setSelectedClassId}
              selectedWeek={selectedWeek}
              onSelectWeek={setSelectedWeek}
              weeks={weeks}
              allSummariesPerWeek={allSummariesPerWeek}
              infractions={infractions}
              categories={categories}
            />
          )}

          {/* 8. Quy định & Điểm trừ */}
          {activeTab === 'rules' && (
            <RulesView
              categories={categories}
              ruleConfig={ruleConfig}
            />
          )}

          {/* 9. Quản trị */}
          {activeTab === 'admin' && (
            isAdmin ? (
              <AdminDashboard
                token={adminToken || ''}
                selectedWeek={selectedWeek}
                weeks={weeks}
                classes={classes}
                categories={categories}
                infractions={infractions}
                sdbScores={sdbScores}
                selfStudyScores={selfStudyScores}
                selfStudyConfig={selfStudyConfig}
                schoolInfo={schoolInfo}
                onRefreshData={handleRefreshStore}
              />
            ) : (
              <div className="bg-white rounded-3xl p-8 sm:p-10 shadow-xs border border-slate-200 text-center max-w-md mx-auto my-12 space-y-4 animate-in fade-in zoom-in-95 duration-200">
                <div className="w-16 h-16 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto shadow-xs">
                  <ShieldAlert className="w-8 h-8 stroke-[2.2]" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-xl font-black text-rose-600 uppercase tracking-tight">
                    Bạn không có quyền quản trị
                  </h3>
                  <p className="text-xs text-slate-600 font-medium leading-relaxed">
                    Tài khoản của bạn không được cấp quyền truy cập vào trang Quản trị hệ thống. Vui lòng liên hệ Ban Quản trị Đoàn trường.
                  </p>
                </div>
                <button
                  onClick={() => setActiveTab('dashboard')}
                  className="px-5 py-2.5 bg-[#00529C] hover:bg-[#00386E] text-white text-xs font-bold rounded-xl cursor-pointer shadow-xs transition-all"
                >
                  Về trang Tổng quan
                </button>
              </div>
            )
          )}
        </main>

        {/* Footer inside right column - Always visible on screen, matching mockup */}
        <footer className="sticky bottom-0 z-20 shrink-0 bg-[#002244] text-slate-300 py-2.5 px-3 sm:px-6 border-t border-[#00386E]/80 print:hidden text-xs shadow-md backdrop-blur-md select-none pb-[max(0.625rem,env(safe-area-inset-bottom))]">
          <div className="w-full flex flex-row items-center justify-between gap-2 sm:gap-4">
            {/* Left: User Icon + Developer Credit */}
            <div className="flex items-center gap-1.5 sm:gap-2 text-slate-200 min-w-0 overflow-hidden">
              <User className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#38BDF8] shrink-0 stroke-[2]" />
              <span className="text-[10.5px] sm:text-xs truncate">
                Phát triển bởi <strong className="text-amber-400 font-bold">Nguyễn Phúc Nguyên</strong> - Phó Bí thư Đoàn trường
              </span>
            </div>

            {/* Right: Copyright - Hidden on smartphone devices */}
            <div className="hidden sm:block text-[11px] sm:text-xs text-slate-300 whitespace-nowrap">
              © 2025 - All rights reserved
            </div>
          </div>
        </footer>
      </div>

      {/* Admin / User Login Modal */}
      <AdminLoginModal
        isOpen={isLoginModalOpen}
        onClose={() => setIsLoginModalOpen(false)}
        onLoginSuccess={handleLoginSuccess}
      />

      {/* Forced Password Change Modal for First-time Users */}
      <ChangePasswordModal
        isOpen={isForceChangePassOpen}
        onClose={() => {}}
        token={adminToken}
        username={currentUser?.username || ''}
        isForced={true}
        onSuccessChange={handleForceChangePassSuccess}
      />

      {/* Floating Sync Notification Toast */}
      {syncToast && (
        <div className="fixed bottom-14 right-4 sm:right-6 z-50 max-w-md animate-in slide-in-from-bottom-5 fade-in duration-200">
          <div
            className={`p-3.5 sm:p-4 rounded-2xl shadow-xl border flex items-start gap-3 text-xs backdrop-blur-md ${
              syncToast.type === 'success'
                ? 'bg-emerald-900/95 text-white border-emerald-500/60 shadow-emerald-950/40'
                : syncToast.type === 'error'
                ? 'bg-rose-900/95 text-white border-rose-500/60 shadow-rose-950/40'
                : 'bg-blue-900/95 text-white border-blue-500/60 shadow-blue-950/40'
            }`}
          >
            {syncToast.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
            ) : syncToast.type === 'error' ? (
              <AlertCircle className="w-5 h-5 text-rose-300 shrink-0 mt-0.5" />
            ) : (
              <Info className="w-5 h-5 text-blue-300 shrink-0 mt-0.5" />
            )}
            <div className="flex-1 pr-1 font-medium leading-relaxed">
              {syncToast.message}
            </div>
            <button
              onClick={() => setSyncToast(null)}
              className="text-white/70 hover:text-white p-0.5 rounded-lg hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

import React, { useState, useEffect } from 'react';
import {
  Lock,
  User,
  AlertCircle,
  Eye,
  EyeOff,
  Megaphone,
  LogIn,
  X,
  Bell,
  Headphones,
  CheckCircle2,
} from 'lucide-react';
import { loginUser, apiGetGoogleSheetsStatus } from '../services/api';
import { isGoogleSheetsConnected } from '../services/googleSheetsService';
import { UserSession } from '../types';
import schoolBgImg from '../assets/images/school_campus_bg_1786626043854.jpg';
import combinedLogoImg from '../assets/images/combined_school_logo_1786626993477.png';
import logoDoanImg from '../assets/images/logodoan.png';

interface AdminLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (token: string, user: UserSession) => void;
  onLoginSuccess?: (token: string, user: UserSession) => void;
}

export const AdminLoginModal: React.FC<AdminLoginModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  onLoginSuccess,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [isConnected, setIsConnected] = useState<boolean>(true);
  const [supportNotice, setSupportNotice] = useState<React.ReactNode | null>(null);
  const [showSupportModal, setShowSupportModal] = useState<boolean>(false);

  // Check connection status
  useEffect(() => {
    if (!isOpen) return;
    let isMounted = true;
    const verifyConnection = async () => {
      let sheetsConnected = isGoogleSheetsConnected();
      try {
        const serverStatus = await apiGetGoogleSheetsStatus();
        if (serverStatus && serverStatus.isConnected) {
          sheetsConnected = true;
        }
      } catch (_) {}

      if (isMounted) {
        setIsConnected(sheetsConnected);
      }
    };
    verifyConnection();
    const interval = setInterval(verifyConnection, 6000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSupportNotice(null);
    const cleanU = username.trim();
    const cleanP = password.trim();

    if (!cleanU) {
      setError('Vui lòng nhập tên đăng nhập');
      return;
    }
    if (!cleanP) {
      setError('Vui lòng nhập mật khẩu');
      return;
    }

    setLoading(true);

    try {
      const res = await loginUser(cleanU, cleanP);
      const handleSuccess = onLoginSuccess || onSuccess;
      if (handleSuccess) {
        handleSuccess(res.token, res.user);
      }
      setUsername('');
      setPassword('');
      onClose();
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = () => {
    setSupportNotice(
      'Vui lòng liên hệ Ban Chấp hành Đoàn trường hoặc Quản trị viên hệ thống để được cấp lại mật khẩu.'
    );
  };

  const handleSupportContact = () => {
    setSupportNotice(
      <div className="space-y-0.5 text-left">
        <div className="font-bold text-blue-700 tracking-wide text-[11px] uppercase">
          HỖ TRỢ KỸ THUẬT:
        </div>
        <div className="font-semibold text-slate-800 text-[11.5px] leading-snug">
          Thầy Nguyễn Phúc Nguyên - Phó Bí thư ĐTN
        </div>
        <div className="text-slate-600 text-[11px]">
          Email: <a href="mailto:npnguyen.c3nqd@gmail.com" className="text-blue-600 font-medium hover:underline select-all">npnguyen.c3nqd@gmail.com</a>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto animate-in fade-in duration-200 bg-slate-900 flex items-stretch md:items-center justify-center p-0 select-none">
      
      {/* ========================================================================= */}
      {/* 1. MOBILE SMARTPHONE VIEW (md:hidden) - EXACTLY MATCHING USER'S MOCKUP    */}
      {/* ========================================================================= */}
      <div className="md:hidden w-full h-[100dvh] max-h-[100dvh] flex flex-col justify-between bg-[#0b48a0] relative overflow-hidden select-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        
        {/* Support / Notice Toast on Mobile */}
        {supportNotice && (
          <div className="fixed inset-x-3 top-3 z-50 p-3 bg-white/95 backdrop-blur-md rounded-xl shadow-2xl border border-blue-200 animate-in slide-in-from-top-3 duration-200">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <div className="flex-1 text-[11px] text-slate-700 leading-relaxed font-medium">
                {supportNotice}
              </div>
              <button
                type="button"
                onClick={() => setSupportNotice(null)}
                className="text-slate-400 hover:text-slate-600 p-0.5 -mr-0.5 -mt-0.5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Top Close / Return Button (compact, semi-transparent) */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-2.5 right-2.5 z-30 w-7 h-7 rounded-full bg-black/25 hover:bg-black/40 active:scale-95 text-white flex items-center justify-center backdrop-blur-md transition-all cursor-pointer shadow-xs"
          title="Đóng giao diện đăng nhập"
        >
          <X className="w-3.5 h-3.5" />
        </button>

        {/* TOP HERO SECTION: Campus photo & School Branding */}
        <div className="relative w-full h-[28dvh] min-h-[28dvh] max-h-[30dvh] flex flex-col justify-center items-center text-center px-4 overflow-hidden bg-gradient-to-b from-[#0e4b9d] via-[#0b4291] to-[#093b82] shrink-0">
          {/* Campus photo background overlay */}
          <img
            src={schoolBgImg}
            alt="Trường THPT Nguyễn Quang Diêu"
            className="absolute inset-0 w-full h-full object-cover object-center filter brightness-95 contrast-105 opacity-30 mix-blend-overlay"
            referrerPolicy="no-referrer"
          />

          {/* Decorative Wave Swoosh at the bottom left */}
          <div className="absolute -bottom-1 left-0 w-36 h-12 pointer-events-none opacity-40 z-0">
            <svg viewBox="0 0 144 48" fill="none" className="w-full h-full">
              <path
                d="M0 48C35 48 50 20 90 20C120 20 135 35 144 48H0Z"
                fill="#1e5cb3"
              />
            </svg>
          </div>

          {/* Branding Content */}
          <div className="relative z-10 flex flex-col items-center">
            {/* Dual Logos (School Emblem & Youth Union Badge) */}
            <div className="flex items-center justify-center mb-3">
              <img
                src={combinedLogoImg}
                alt="Logo Trường THPT Nguyễn Quang Diêu & Đoàn TNCS Hồ Chí Minh"
                className="h-[85px] sm:h-[100px] object-contain filter drop-shadow-[0_4px_10px_rgba(0,0,0,0.55)]"
                referrerPolicy="no-referrer"
              />
            </div>

            {/* School Name Pill Box - Increased gap from logo (mb-3 above) and from title (mb-2.5 below) */}
            <div className="inline-flex items-center justify-center px-3.5 py-1 bg-white/10 border border-white/20 rounded-full text-[11px] sm:text-[12px] font-bold tracking-wider text-white uppercase shadow-2xs backdrop-blur-xs mb-2.5">
              <span>TRƯỜNG THPT NGUYỄN QUANG DIÊU</span>
            </div>

            {/* System Title */}
            <h2 className="text-[#facc15] font-black text-[15.5px] sm:text-[17.5px] tracking-wide uppercase drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)] leading-tight">
              QUẢN LÝ NỀ NẾP HỌC SINH
            </h2>
          </div>
        </div>

        {/* WHITE FORM CARD: Distributed evenly to fill the frame naturally without excessive top/bottom blank margins */}
        <div className="relative w-full flex-1 min-h-0 bg-white rounded-t-[32px] px-6 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] -mt-3 z-20 flex flex-col justify-between shadow-[0_-12px_36px_rgba(0,0,0,0.18)] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          
          {/* Decorative Dot Matrix Pattern on Top Right */}
          <div className="absolute top-4 right-5 grid grid-cols-6 gap-1.5 opacity-50 pointer-events-none z-10">
            {Array.from({ length: 24 }).map((_, i) => (
              <div key={i} className="w-1.5 h-1.5 rounded-full bg-[#cbd5e1]" />
            ))}
          </div>

          {/* Card Content: Spaced out smoothly and evenly across the card height */}
          <div className="w-full max-w-xs sm:max-w-sm mx-auto flex flex-col flex-1 justify-around py-1">
            
            {/* Header: Avatar, Title & Subtitle */}
            <div className="flex flex-col items-center text-center">
              {/* User Avatar Circle - Increased size and comfortable padding */}
              <div className="w-15 h-15 sm:w-16 sm:h-16 rounded-full bg-[#eff6ff] border border-blue-100 flex items-center justify-center mb-2 shadow-xs">
                <User className="w-7 h-7 sm:w-8 sm:h-8 text-[#2563eb] stroke-[1.75]" />
              </div>

              {/* Title & Subtitle */}
              <h3 className="text-[19px] sm:text-[21px] font-black text-blue-600 tracking-tight uppercase leading-tight">
                ĐĂNG NHẬP
              </h3>
              <p className="text-[12px] sm:text-[13px] text-slate-500 font-normal mt-1 leading-tight">
                Nhập thông tin tài khoản của bạn để truy cập
              </p>
            </div>

            {/* Error Banner */}
            {error && (
              <div className="my-1.5 p-2 px-2.5 bg-rose-50 border border-rose-200 text-rose-700 text-[11.5px] rounded-lg flex items-center gap-1.5 animate-in fade-in leading-tight">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-500" />
                <span>{error}</span>
              </div>
            )}

            {/* Login Form */}
            <form onSubmit={handleSubmit} className="space-y-3 my-1">
              
              {/* Username Input Field */}
              <div>
                <label className="block text-[12px] sm:text-[12.5px] font-bold text-[#1e293b] mb-1.5">
                  Tên đăng nhập (Username):
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <User className="w-[18px] h-[18px]" />
                  </div>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Nhập tên đăng nhập"
                    className="w-full pl-10 pr-3.5 py-2 bg-white border border-slate-200 rounded-xl text-[13px] font-medium text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0b57d0]/25 focus:border-[#0b57d0] transition-all shadow-2xs h-11"
                  />
                </div>
              </div>

              {/* Password Input Field */}
              <div>
                <label className="block text-[12px] sm:text-[12.5px] font-bold text-[#1e293b] mb-1.5">
                  Mật khẩu (Password):
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Lock className="w-[18px] h-[18px]" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value.replace(/\D/g, ''))}
                    placeholder="Nhập mật khẩu"
                    className="w-full pl-10 pr-10 py-2 bg-white border border-slate-200 rounded-xl text-[13px] font-medium text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0b57d0]/25 focus:border-[#0b57d0] transition-all shadow-2xs tracking-wider h-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
                  </button>
                </div>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 px-4 bg-[#2563eb] hover:bg-[#094bb7] active:scale-[0.99] text-white text-[14px] font-bold rounded-xl shadow-[0_4px_14px_-2px_rgba(11,87,208,0.4)] hover:shadow-md transition-all disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer mt-1"
              >
                {loading ? (
                  <div className="flex items-center gap-2">
                    <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    <span>Đang đăng nhập...</span>
                  </div>
                ) : (
                  <>
                    <LogIn className="w-[18px] h-[18px] stroke-[2.2]" />
                    <span>Đăng nhập</span>
                  </>
                )}
              </button>
            </form>

            {/* Announcement / Notice Box */}
            <div className="bg-[#eff6ff] border border-blue-100 rounded-xl p-2.5 px-3.5 flex items-center gap-2.5 my-1 shadow-2xs">
              <div className="w-7 h-7 rounded-full bg-[#dbeafe] flex items-center justify-center shrink-0">
                <Bell className="w-3.5 h-3.5 text-[#2563eb] fill-[#2563eb]" />
              </div>
              <div className="text-left leading-tight">
                <h4 className="text-[11.5px] font-bold text-[#0f2b5c]">Thông báo</h4>
                <p className="text-[10.5px] text-slate-500 mt-0.5 leading-snug">
                  Phần này chỉ dành cho giáo viên quản lý.
                </p>
              </div>
            </div>

            {/* Support Info - Positioned with natural spacing */}
            <div className="pt-1 text-center shrink-0">
              <p className="text-[11.5px] text-slate-400 font-medium leading-none mb-1.5">
                Bạn cần hỗ trợ?
              </p>
              <button
                type="button"
                onClick={handleSupportContact}
                className="text-[12.5px] font-semibold text-[#0b57d0] hover:text-blue-700 hover:underline flex items-center justify-center gap-1.5 mx-auto cursor-pointer leading-none"
              >
                <Headphones className="w-3.5 h-3.5 stroke-[2.2]" />
                <span>Liên hệ quản trị hệ thống</span>
              </button>
            </div>

          </div>

        </div>

      </div>

      {/* ========================================================================= */}
      {/* 2. DESKTOP & TABLET VIEW (hidden md:flex) - FULL-SCREEN CAMPUS EXPERIENCE  */}
      {/*    Optimized to fit laptop screens (1366x600) comfortably without overflow */}
      {/* ========================================================================= */}
      <div className="hidden md:flex fixed inset-0 z-10 w-full h-full overflow-y-auto items-center justify-center p-3 sm:p-4 lg:p-6 select-none">
        
        {/* Full-Screen Campus Background Image - Crisp, sharp and clear matching reference image */}
        <img
          src={schoolBgImg}
          alt="Khuôn viên Trường THPT Nguyễn Quang Diêu"
          className="fixed inset-0 w-full h-full object-cover object-center filter brightness-[0.95] contrast-[1.02] saturate-[1.05] scale-100 transition-all duration-700 pointer-events-none"
          referrerPolicy="no-referrer"
        />

        {/* Soft, clear overlay preserving full sharpness of campus photo without blur */}
        <div className="fixed inset-0 bg-gradient-to-r from-slate-950/55 via-slate-900/35 to-slate-950/45 pointer-events-none" />

        {/* Floating Top-Right Exit Button */}
        <button
          type="button"
          onClick={onClose}
          className="fixed top-4 right-4 lg:top-5 lg:right-5 z-40 w-10 h-10 rounded-full bg-black/40 hover:bg-black/60 active:scale-95 text-white flex items-center justify-center backdrop-blur-md transition-all cursor-pointer shadow-xl border border-white/20 hover:border-white/40"
          title="Đóng giao diện đăng nhập"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Inner Two-Column Container - Scaled to fit 1366x600 */}
        <div className="relative z-20 w-full max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6 lg:gap-10 xl:gap-14 my-auto py-2">
          
          {/* KHU VỰC NHẬN DIỆN THƯƠNG HIỆU TRƯỜNG (BÊN TRÁI) */}
          <div className="w-full md:w-1/2 lg:w-7/12 flex flex-col items-center text-center text-white px-2 sm:px-4">
            
            {/* Logo Đoàn Thanh Niên */}
            <div className="flex items-center justify-center mb-3 lg:mb-4">
              <img
                src={logoDoanImg}
                alt="Đoàn TNCS Hồ Chí Minh - Trường THPT Nguyễn Quang Diêu"
                className="h-20 sm:h-24 md:h-26 lg:h-32 xl:h-36 object-contain filter drop-shadow-[0_10px_20px_rgba(0,0,0,0.65)] hover:scale-105 transition-transform duration-300"
                referrerPolicy="no-referrer"
              />
            </div>

            {/* Dòng tiêu đề chính: HỆ THỐNG */}
            <h1 className="text-xl sm:text-2xl lg:text-3xl xl:text-4xl font-black text-white tracking-[0.08em] uppercase drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)] leading-tight">
              HỆ THỐNG
            </h1>

            {/* Phụ đề nền tảng: QUẢN LÝ NỀ NẾP HỌC SINH */}
            <h2 className="text-base sm:text-lg lg:text-xl xl:text-2xl font-black text-amber-300 tracking-wide uppercase drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)] mt-0.5 leading-tight">
              QUẢN LÝ NỀ NẾP HỌC SINH
            </h2>

            {/* Ngôi sao vàng biểu trưng: ★ */}
            <div className="flex items-center justify-center gap-3 my-1.5 lg:my-2">
              <div className="h-0.5 w-12 sm:w-16 lg:w-20 bg-gradient-to-r from-transparent via-amber-400 to-amber-400/90 rounded-full shadow-xs" />
              <span className="text-amber-300 text-base lg:text-lg drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)]">★</span>
              <div className="h-0.5 w-12 sm:w-16 lg:w-20 bg-gradient-to-l from-transparent via-amber-400 to-amber-400/90 rounded-full shadow-xs" />
            </div>

            {/* Tên đơn vị: TRƯỜNG THPT NGUYỄN QUANG DIÊU – AN GIANG */}
            <p className="text-[11px] sm:text-xs lg:text-sm font-extrabold text-white tracking-[0.15em] uppercase drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]">
              TRƯỜNG THPT NGUYỄN QUANG DIÊU – AN GIANG
            </p>

            {/* 2 HỘP TRẠNG THÁI NỔI BẬT */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-md mt-3.5 lg:mt-4">
              
              {/* Hộp 1: TRẠNG THÁI KẾT NỐI */}
              <div className="flex flex-col items-center justify-center bg-slate-900/80 hover:bg-slate-900/90 border border-white/20 rounded-xl px-3 py-2 backdrop-blur-md text-center shadow-lg transition-all">
                <span className="text-[9.5px] lg:text-[10px] uppercase text-sky-200 tracking-wider font-bold">
                  TRẠNG THÁI KẾT NỐI
                </span>
                <div className={`flex items-center justify-center gap-1.5 font-black text-xs mt-0.5 ${isConnected ? 'text-emerald-400' : 'text-rose-400'}`}>
                  <span className="relative flex h-2 w-2">
                    {isConnected && (
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    )}
                    <span className={`relative inline-flex rounded-full h-2 w-2 ${isConnected ? 'bg-emerald-400' : 'bg-rose-500'}`}></span>
                  </span>
                  <span>{isConnected ? 'ĐÃ ĐỒNG BỘ DỮ LIỆU' : 'MẤT KẾT NỐI SERVER'}</span>
                </div>
              </div>

              {/* Hộp 2: © PHÁT TRIỂN BỞI */}
              <div className="flex flex-col items-center justify-center bg-slate-900/80 hover:bg-slate-900/90 border border-white/20 rounded-xl px-3 py-2 backdrop-blur-md text-center shadow-lg transition-all">
                <span className="text-[9.5px] lg:text-[10px] uppercase text-sky-200 tracking-wider font-bold">
                  © PHÁT TRIỂN BỞI
                </span>
                <div className="font-black text-xs text-amber-300 mt-0.5 uppercase tracking-wider drop-shadow-xs">
                  NGUYỄN PHÚC NGUYÊN
                </div>
              </div>

            </div>

          </div>

          {/* HỘP ĐĂNG NHẬP MÀU TRẮNG NỔI BẬT (FLOATING WHITE CARD - BÊN PHẢI) */}
          <div className="w-full md:w-1/2 lg:w-5/12 flex items-center justify-center py-1">
            <div className="w-full max-w-[360px] lg:max-w-[380px] bg-white rounded-[24px] lg:rounded-[28px] p-4 sm:p-5 lg:p-6 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.38),0_10px_25px_-5px_rgba(0,0,0,0.15)] border border-white/80 relative animate-in zoom-in-95 duration-200">
              
              <div className="w-full space-y-3 pt-0.5">
                
                {/* Header User Icon & Title */}
                <div className="text-center space-y-0.5 mb-1">
                  <div className="mx-auto w-11 h-11 bg-blue-50 border border-blue-100 rounded-full flex items-center justify-center text-[#00529C] shadow-xs mb-1">
                    <User className="w-5 h-5 stroke-[1.8] text-[#00529C]" />
                  </div>
                  <h2 className="text-lg lg:text-xl font-black text-blue-600 tracking-tight uppercase">
                    ĐĂNG NHẬP
                  </h2>
                  <p className="text-[11px] sm:text-xs font-normal text-slate-500">
                    Nhập thông tin tài khoản của bạn để truy cập
                  </p>
                </div>

                {/* Error Banner */}
                {error && (
                  <div className="p-2 sm:p-2.5 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-center gap-2 animate-in fade-in">
                    <AlertCircle className="w-4 h-4 shrink-0 text-red-500" />
                    <span>{error}</span>
                  </div>
                )}

                {/* Login Form */}
                <form onSubmit={handleSubmit} className="space-y-2.5 pt-0.5">
                  
                  {/* Username Input */}
                  <div>
                    <label className="block text-[11px] sm:text-xs font-bold text-slate-700 mb-1">
                      Tên đăng nhập (Username):
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                        <User className="w-3.5 h-3.5" />
                      </div>
                      <input
                        type="text"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Nhập tên đăng nhập"
                        className="w-full pl-8 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C] focus:border-transparent transition-all shadow-xs"
                      />
                    </div>
                  </div>

                  {/* Password Input */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] sm:text-xs font-bold text-slate-700">
                        Mật khẩu (Password):
                      </label>
                    </div>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                        <Lock className="w-3.5 h-3.5" />
                      </div>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        inputMode="numeric"
                        pattern="[0-9]*"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value.replace(/\D/g, ''))}
                        placeholder="Nhập mật khẩu"
                        className="w-full pl-8 pr-9 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C] focus:border-transparent transition-all shadow-xs tracking-wider"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                        tabIndex={-1}
                      >
                        {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  {/* Submit Button */}
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 px-4 bg-[#2563eb] hover:bg-[#003E78] active:scale-[0.99] text-white text-xs sm:text-sm font-bold rounded-xl shadow-md hover:shadow-lg transition-all disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer mt-2"
                  >
                    {loading ? (
                      <div className="flex items-center gap-2">
                        <span className="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                        <span>Đang kết nối & đăng nhập...</span>
                      </div>
                    ) : (
                      <>
                        <LogIn className="w-4 h-4" />
                        <span>Đăng nhập</span>
                      </>
                    )}
                  </button>
                </form>

                {/* Announcement / Notice Box */}
                <div className="bg-[#f0f7ff] border border-blue-100 rounded-xl p-2 sm:p-2.5 flex items-center gap-2 mt-2">
                  <Megaphone className="w-3.5 h-3.5 text-[#00529C] shrink-0" />
                  <div className="flex-1">
                    <p className="text-[11px] text-[#00386E] leading-tight font-medium">
                      <span className="font-bold">Thông báo:</span> Phần này chỉ dành cho giáo viên quản lý.
                    </p>
                  </div>
                </div>

                {/* Support Contact Button - Opens Center Modal Popup */}
                <div className="pt-1 text-center">
                  <button
                    type="button"
                    onClick={() => setShowSupportModal(true)}
                    className="text-[11px] sm:text-xs font-semibold text-[#00529C] hover:text-blue-700 hover:underline inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Headphones className="w-3.5 h-3.5 stroke-[2.2]" />
                    <span>Hỗ trợ kỹ thuật</span>
                  </button>
                </div>

              </div>

            </div>
          </div>

        </div>
      </div>

      {/* ========================================================================= */}
      {/* 3. CENTER POPUP MODAL FOR TECHNICAL SUPPORT (DESKTOP & TABLET)             */}
      {/* ========================================================================= */}
      {showSupportModal && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200 select-none"
          onClick={() => setShowSupportModal(false)}
        >
          <div 
            className="relative w-full max-w-sm bg-white rounded-[24px] p-5 sm:p-6 shadow-2xl border border-slate-100 text-slate-800 animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Close button */}
            <button
              type="button"
              onClick={() => setShowSupportModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 rounded-full p-1.5 hover:bg-slate-100 transition-all cursor-pointer"
              title="Đóng thông báo"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Header */}
            <div className="flex items-center gap-3 mb-4 pr-6">
              <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-[#00529C] shrink-0 shadow-xs">
                <Headphones className="w-5 h-5 stroke-[2]" />
              </div>
              <div>
                <h3 className="text-base font-black text-[#00529C] uppercase tracking-tight">
                  Hỗ trợ kỹ thuật
                </h3>
              </div>
            </div>

            {/* Content: Chỉ hiện các thông tin được yêu cầu */}
            <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 space-y-3">
              <div className="text-sm font-bold text-slate-800 leading-snug">
                Thầy Nguyễn Phúc Nguyên - Phó Bí thư ĐTN
              </div>
              <div className="text-xs sm:text-sm text-slate-700 font-medium">
                Email: <a href="mailto:npnguyen.c3nqd@gmail.com" className="font-bold text-blue-700 hover:text-blue-900 hover:underline select-all">npnguyen.c3nqd@gmail.com</a>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};


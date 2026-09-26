import React, { useState, useEffect, useRef } from 'react';
import {
  Key,
  Lock,
  Unlock,
  CheckCircle2,
  AlertCircle,
  X,
  Eye,
  EyeOff,
  Check,
  Loader2,
  Info,
  ShieldCheck,
} from 'lucide-react';
import { apiVerifyCurrentPassword, apiChangePassword } from '../services/api';

interface ChangePasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  token: string | null;
  username: string;
  isForced?: boolean;
  onSuccessChange?: () => void;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({
  isOpen,
  onClose,
  token,
  username,
  isForced = false,
  onSuccessChange,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [isCurrentValid, setIsCurrentValid] = useState<boolean>(false);
  const [checkingCurrent, setCheckingCurrent] = useState<boolean>(false);
  const [currentError, setCurrentError] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const newPassInputRef = useRef<HTMLInputElement>(null);

  // Reset form when modal opens or closes
  useEffect(() => {
    if (isOpen) {
      setCurrentPassword('');
      setIsCurrentValid(false);
      setCheckingCurrent(false);
      setCurrentError(null);
      setNewPassword('');
      setConfirmPassword('');
      setMsg(null);
    }
  }, [isOpen]);

  // Function to verify current password against server
  const handleVerifyCurrentPassword = async (passToVerify?: string) => {
    const pass = (passToVerify !== undefined ? passToVerify : currentPassword).trim();
    if (!pass) {
      setCurrentError('Vui lòng nhập mật khẩu hiện tại');
      setIsCurrentValid(false);
      return false;
    }
    if (!token) {
      setCurrentError('Chưa đăng nhập vào hệ thống');
      setIsCurrentValid(false);
      return false;
    }

    setCheckingCurrent(true);
    setCurrentError(null);

    try {
      await apiVerifyCurrentPassword(token, pass);
      setIsCurrentValid(true);
      setCurrentError(null);
      setTimeout(() => {
        newPassInputRef.current?.focus();
      }, 100);
      return true;
    } catch (err: unknown) {
      setIsCurrentValid(false);
      if (err instanceof Error) {
        setCurrentError(err.message || 'Mật khẩu hiện tại không đúng');
      } else {
        setCurrentError('Mật khẩu hiện tại không đúng');
      }
      return false;
    } finally {
      setCheckingCurrent(false);
    }
  };

  const handleCurrentPasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawVal = e.target.value.replace(/\D/g, '');
    setCurrentPassword(rawVal);
    setIsCurrentValid(false);
    setCurrentError(null);
    setMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);

    if (!isCurrentValid) {
      const valid = await handleVerifyCurrentPassword();
      if (!valid) return;
    }

    const cleanNewPass = newPassword.trim();
    if (!cleanNewPass) {
      setMsg({ type: 'error', text: 'Vui lòng nhập mật khẩu mới' });
      return;
    }

    if (!/^\d+$/.test(cleanNewPass)) {
      setMsg({ type: 'error', text: 'Mật khẩu mới phải hoàn toàn là các chữ số (0-9)' });
      return;
    }

    if (cleanNewPass.length < 8) {
      setMsg({ type: 'error', text: 'Mật khẩu mới phải là dãy số gồm tối thiểu 8 chữ số' });
      return;
    }

    if (cleanNewPass === currentPassword.trim()) {
      setMsg({ type: 'error', text: 'Mật khẩu mới không được trùng với mật khẩu hiện tại' });
      return;
    }

    if (cleanNewPass !== confirmPassword.trim()) {
      setMsg({ type: 'error', text: 'Mật khẩu xác nhận không trùng khớp' });
      return;
    }

    if (!token) {
      setMsg({ type: 'error', text: 'Bạn chưa đăng nhập vào hệ thống' });
      return;
    }

    setLoading(true);

    try {
      const res = await apiChangePassword(token, currentPassword.trim(), cleanNewPass);
      setMsg({
        type: 'success',
        text: res.message || 'Thay đổi mật khẩu thành công! Mật khẩu mới đã được lưu.',
      });
      if (onSuccessChange) {
        onSuccessChange();
      }
      setTimeout(() => {
        setMsg(null);
        onClose();
      }, 1300);
    } catch (err: unknown) {
      if (err instanceof Error) {
        setMsg({ type: 'error', text: err.message });
      } else {
        setMsg({ type: 'error', text: 'Không thể thay đổi mật khẩu. Vui lòng thử lại sau.' });
      }
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const isSubmitDisabled =
    loading ||
    !isCurrentValid ||
    newPassword.length < 8 ||
    newPassword !== confirmPassword ||
    !/^\d+$/.test(newPassword);

  return (
    <div
      id="change-password-modal-backdrop"
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-3 overflow-y-auto animate-in fade-in duration-150"
    >
      {/* Modal Dialog Card */}
      <div
        id="change-password-modal-card"
        className="relative w-full max-w-[380px] max-h-[min(540px,94vh)] flex flex-col bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-100 overflow-y-auto my-auto animate-in zoom-in-95 duration-150 p-3.5 sm:p-4"
      >
        {/* Close Button top-right */}
        {!isForced && (
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3 right-3 z-10 p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg text-xs font-medium transition-all cursor-pointer flex items-center gap-1"
            title="Đóng"
          >
            <span>Đóng</span>
            <X className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Modal Top Header */}
        <div className="text-center pt-0.5 pb-1.5 shrink-0">
          <div className="w-9 h-9 rounded-full bg-blue-50 text-[#00529C] border border-blue-100 flex items-center justify-center mx-auto shadow-2xs mb-1.5">
            <Key className="w-4.5 h-4.5 stroke-[2]" />
          </div>
          <h2 className="text-base font-black tracking-tight uppercase text-[#00386E]">
            ĐỔI MẬT KHẨU
          </h2>
          <p className="text-[11px] text-slate-500 font-medium">
            Nhập mật khẩu hiện tại rồi đặt mật khẩu mới
          </p>
        </div>

        {/* Modal Body Form */}
        <div className="space-y-2 pt-0.5">
          {/* Rules Banner */}
          <div className="bg-[#f0f6ff] border border-blue-200/80 rounded-lg py-1 px-2.5 text-[11px] text-[#00386E] flex items-center gap-1.5">
            <Key className="w-3 h-3 text-blue-600 shrink-0" />
            <p className="leading-tight">
              Mật khẩu mới <strong className="font-bold text-slate-900">chỉ gồm số</strong>, tối thiểu <strong className="font-bold text-slate-900">8 chữ số</strong>.
            </p>
          </div>

          {/* Forced first login banner if active */}
          {isForced && (
            <div className="bg-amber-50 border border-amber-300 rounded-lg py-1 px-2.5 text-[11px] text-amber-900 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <p className="leading-tight">
                Mật khẩu ban đầu là <strong>123</strong>. Vui lòng đổi mật khẩu để tiếp tục.
              </p>
            </div>
          )}

          {/* Main Success/Error Toast inside form */}
          {msg && (
            <div
              className={`py-1 px-2.5 rounded-lg text-xs flex items-center gap-1.5 border animate-in fade-in duration-150 ${
                msg.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800 font-bold'
                  : 'bg-red-50 border-red-200 text-red-700 font-semibold'
              }`}
            >
              {msg.type === 'success' ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5 shrink-0 text-red-500" />
              )}
              <span className="text-[11px]">{msg.text}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-2">
            {/* BOX 1: MẬT KHẨU HIỆN TẠI */}
            <div
              className={`p-2 rounded-xl border transition-all ${
                isCurrentValid
                  ? 'bg-emerald-50/40 border-emerald-300'
                  : currentError
                  ? 'bg-red-50/30 border-red-300'
                  : 'bg-white border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 rounded-full bg-[#00529C] text-white text-[9px] font-bold flex items-center justify-center">
                    1
                  </span>
                  <label className="text-[11px] font-bold text-slate-800">
                    Mật khẩu hiện tại
                  </label>
                </div>
                <span className="text-[10px] font-medium text-slate-400">
                  Bắt buộc
                </span>
              </div>

              <div className="relative flex items-center">
                <div className="absolute inset-y-0 left-0 pl-2 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-3.5 h-3.5" />
                </div>
                <input
                  type={showCurrentPassword ? 'text' : 'password'}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  required
                  value={currentPassword}
                  onChange={handleCurrentPasswordChange}
                  onBlur={() => {
                    if (currentPassword.trim() && !isCurrentValid) {
                      handleVerifyCurrentPassword();
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleVerifyCurrentPassword();
                    }
                  }}
                  placeholder="Nhập mật khẩu đang dùng"
                  className={`w-full pl-7 pr-7 py-1.5 bg-white border rounded-lg text-xs font-mono font-bold text-slate-900 placeholder:text-slate-400 placeholder:font-sans placeholder:font-normal focus:outline-none focus:ring-2 transition-all ${
                    isCurrentValid
                      ? 'border-emerald-500 ring-1 ring-emerald-500'
                      : currentError
                      ? 'border-red-400 ring-1 ring-red-400'
                      : 'border-slate-300 focus:ring-[#00529C] focus:border-[#00529C]'
                  }`}
                />

                <button
                  type="button"
                  onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                  className="absolute inset-y-0 right-0 pr-2 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                  tabIndex={-1}
                >
                  {showCurrentPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>

              {/* Status helper under Box 1 */}
              {isCurrentValid ? (
                <div className="mt-1 text-[10px] text-emerald-700 font-bold flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                  <span>Mật khẩu hiện tại chính xác.</span>
                </div>
              ) : currentError ? (
                <div className="mt-1 text-[10px] text-red-600 font-medium flex items-center gap-1">
                  <AlertCircle className="w-3 h-3 text-red-500 shrink-0" />
                  <span>{currentError}</span>
                </div>
              ) : null}
            </div>

            {/* BOX 2: MẬT KHẨU MỚI */}
            <div
              className={`p-2 rounded-xl border transition-all ${
                isCurrentValid
                  ? 'bg-white border-slate-200'
                  : 'bg-slate-50/70 border-slate-200 opacity-60 pointer-events-none select-none'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`w-3.5 h-3.5 rounded-full text-white text-[9px] font-bold flex items-center justify-center ${
                      isCurrentValid ? 'bg-[#00529C]' : 'bg-slate-300 text-slate-600'
                    }`}
                  >
                    2
                  </span>
                  <label
                    className={`text-[11px] font-bold ${
                      isCurrentValid ? 'text-slate-800' : 'text-slate-500'
                    }`}
                  >
                    Mật khẩu mới
                  </label>
                </div>
                <span className="text-[10px] font-medium text-blue-600">
                  (Tối thiểu 8 số)
                </span>
              </div>

              <div className="relative flex items-center">
                <div className="absolute inset-y-0 left-0 pl-2 flex items-center pointer-events-none text-slate-400">
                  {isCurrentValid ? <Unlock className="w-3.5 h-3.5 text-emerald-600" /> : <Lock className="w-3.5 h-3.5" />}
                </div>
                <input
                  ref={newPassInputRef}
                  type={showNewPassword ? 'text' : 'password'}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  disabled={!isCurrentValid}
                  required
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value.replace(/\D/g, ''));
                    setMsg(null);
                  }}
                  placeholder={
                    isCurrentValid ? 'Nhập mật khẩu mới' : 'Khóa: Nhập MK hiện tại trước'
                  }
                  className="w-full pl-7 pr-7 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-900 placeholder:text-slate-400 placeholder:font-sans placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-[#00529C] focus:border-[#00529C] transition-all disabled:bg-slate-50 disabled:text-slate-400"
                />
                <button
                  type="button"
                  disabled={!isCurrentValid}
                  onClick={() => setShowNewPassword(!showNewPassword)}
                  className="absolute inset-y-0 right-0 pr-2 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer disabled:cursor-not-allowed"
                  tabIndex={-1}
                >
                  {showNewPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>

              {isCurrentValid && newPassword.length > 0 && (
                <div className="mt-1 flex items-center justify-between text-[10px]">
                  <span
                    className={
                      newPassword.length >= 8 ? 'text-emerald-600 font-bold' : 'text-amber-600 font-medium'
                    }
                  >
                    {newPassword.length >= 8
                      ? `✓ Đủ ${newPassword.length} số`
                      : `Cần thêm ${8 - newPassword.length} số`}
                  </span>
                  {newPassword === currentPassword && (
                    <span className="text-red-500 font-bold">Không trùng MK cũ</span>
                  )}
                </div>
              )}
            </div>

            {/* BOX 3: XÁC NHẬN MẬT KHẨU MỚI */}
            <div
              className={`p-2 rounded-xl border transition-all ${
                isCurrentValid
                  ? 'bg-white border-slate-200'
                  : 'bg-slate-50/70 border-slate-200 opacity-60 pointer-events-none select-none'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`w-3.5 h-3.5 rounded-full text-white text-[9px] font-bold flex items-center justify-center ${
                      isCurrentValid ? 'bg-[#00529C]' : 'bg-slate-300 text-slate-600'
                    }`}
                  >
                    3
                  </span>
                  <label
                    className={`text-[11px] font-bold ${
                      isCurrentValid ? 'text-slate-800' : 'text-slate-500'
                    }`}
                  >
                    Xác nhận mật khẩu mới
                  </label>
                </div>
                <span className="text-[10px] font-medium text-blue-600">
                  (Chỉ nhập số)
                </span>
              </div>

              <div className="relative flex items-center">
                <div className="absolute inset-y-0 left-0 pl-2 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-3.5 h-3.5" />
                </div>
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  disabled={!isCurrentValid}
                  required
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value.replace(/\D/g, ''));
                    setMsg(null);
                  }}
                  placeholder={
                    isCurrentValid ? 'Nhập lại mật khẩu mới' : 'Khóa: Nhập MK hiện tại trước'
                  }
                  className={`w-full pl-7 pr-7 py-1.5 bg-white border rounded-lg text-xs font-mono font-bold text-slate-900 placeholder:text-slate-400 placeholder:font-sans placeholder:font-normal focus:outline-none focus:ring-2 transition-all disabled:bg-slate-50 disabled:text-slate-400 ${
                    confirmPassword && confirmPassword === newPassword
                      ? 'border-emerald-500 ring-1 ring-emerald-500'
                      : confirmPassword && confirmPassword !== newPassword
                      ? 'border-red-400 ring-1 ring-red-400'
                      : 'border-slate-300 focus:ring-[#00529C] focus:border-[#00529C]'
                  }`}
                />
                <button
                  type="button"
                  disabled={!isCurrentValid}
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute inset-y-0 right-0 pr-2 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer disabled:cursor-not-allowed"
                  tabIndex={-1}
                >
                  {showConfirmPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>

              {isCurrentValid && confirmPassword.length > 0 && (
                <div className="mt-1 text-[10px]">
                  {confirmPassword === newPassword ? (
                    <span className="text-emerald-600 font-bold flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      Khớp với mật khẩu mới
                    </span>
                  ) : (
                    <span className="text-red-500 font-semibold flex items-center gap-1">
                      <AlertCircle className="w-3 h-3 text-red-500" />
                      Mật khẩu xác nhận chưa khớp
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* ACTION SUBMIT BUTTON */}
            <div className="pt-0.5">
              <button
                type="submit"
                disabled={isSubmitDisabled}
                className={`w-full py-2 px-3 text-white text-xs font-black uppercase tracking-wider rounded-xl shadow-xs hover:shadow-md active:scale-[0.99] transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  isSubmitDisabled
                    ? 'bg-[#7aa2c7] opacity-85 cursor-not-allowed'
                    : 'bg-[#00529C] hover:bg-[#00386E]'
                }`}
              >
                {loading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Đang cập nhật...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>XÁC NHẬN ĐỔI MẬT KHẨU</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

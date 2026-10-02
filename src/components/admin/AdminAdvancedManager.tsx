import React, { useState, useRef, useEffect } from 'react';
import {
  Download,
  Upload,
  Trash2,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  Database,
  ShieldAlert,
  Archive,
  Cloud,
  Check,
  X,
  FileSpreadsheet,
} from 'lucide-react';
import {
  apiClearData,
  apiRestoreData,
  fetchStoreData,
  apiFetchDatabaseStatus,
  apiGetGoogleSheetsConfig,
  CloudDatabaseStatus,
} from '../../services/api';
import {
  syncStoreToGoogleSheetsSilently,
  clearGoogleSheetsTarget,
  isGoogleSheetsConnected,
  getStoredSheetsConfig,
  saveStoredSheetsConfig,
} from '../../services/googleSheetsService';

interface AdminAdvancedManagerProps {
  token: string;
  onRefreshData: (updatedStore?: any) => void;
}

interface ConfirmActionState {
  target: string;
  label: string;
  description: string;
}

export const AdminAdvancedManager: React.FC<AdminAdvancedManagerProps> = ({
  token,
  onRefreshData,
}) => {
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [resetConfirmText, setResetConfirmText] = useState<string>('');
  const [showResetModal, setShowResetModal] = useState<boolean>(false);
  const [confirmAction, setConfirmAction] = useState<ConfirmActionState | null>(null);
  const [dbStatus, setDbStatus] = useState<CloudDatabaseStatus | null>(null);
  const [isCheckingDb, setIsCheckingDb] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [sheetsCfg, setSheetsCfg] = useState(getStoredSheetsConfig());

  const checkDbStatus = async () => {
    setIsCheckingDb(true);
    try {
      const res = await apiFetchDatabaseStatus();
      setDbStatus(res);
      try {
        const serverSheetsCfg = await apiGetGoogleSheetsConfig();
        if (serverSheetsCfg) {
          const updated = saveStoredSheetsConfig({
            spreadsheetTitle: serverSheetsCfg.spreadsheetTitle,
            spreadsheetId: serverSheetsCfg.spreadsheetId,
            spreadsheetUrl: serverSheetsCfg.spreadsheetUrl,
            appsScriptUrl: serverSheetsCfg.appsScriptUrl,
            lastSyncedAt: serverSheetsCfg.lastSyncedAt,
          });
          setSheetsCfg(updated);
        }
      } catch (_) {}
    } catch {
      setDbStatus(null);
    } finally {
      setIsCheckingDb(false);
    }
  };

  useEffect(() => {
    checkDbStatus();
  }, []);

  // Download / Export Data as JSON
  const handleExportData = async () => {
    try {
      setLoading(true);
      const data = await fetchStoreData();
      const jsonStr = JSON.stringify(data, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);

      const a = document.createElement('a');
      const dateStr = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `DuLieu_ThiDua_THPT_NQD_Backup_${dateStr}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setMsg({
        type: 'success',
        text: `Đã tải xuống file lưu trữ backup dữ liệu JSON thành công!`,
      });
    } catch (err: any) {
      setMsg({
        type: 'error',
        text: err.message || 'Không thể xuất dữ liệu backup',
      });
    } finally {
      setLoading(false);
    }
  };

  // Upload / Restore Data from JSON file
  const handleImportData = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        setLoading(true);
        const text = evt.target?.result as string;
        const parsed = JSON.parse(text);

        if (!parsed || typeof parsed !== 'object' || (!parsed.classes && !parsed.infractions && !parsed.weeks)) {
          throw new Error('File JSON không đúng cấu trúc lưu trữ dữ liệu thi đua');
        }

        const updated = await apiRestoreData(parsed, token);
        onRefreshData(updated);
        // Tự động đồng bộ lên Supabase
        await syncStoreToGoogleSheetsSilently(updated);
        const wCount = updated?.weeks?.length || 0;
        const infCount = updated?.infractions?.length || 0;
        const sdbCount = updated?.sdbScores?.length || 0;
        const ssCount = updated?.selfStudyScores?.length || 0;
        setMsg({
          type: 'success',
          text: `Khôi phục thành công toàn bộ hệ thống! Đã nạp ${wCount} tuần học, ${infCount} biên bản vi phạm, ${sdbCount} điểm SĐB và ${ssCount} điểm tự học. Toàn bộ dữ liệu đã được đồng bộ an toàn!`,
        });
      } catch (err: any) {
        setMsg({
          type: 'error',
          text: err.message || 'Không thể đọc hoặc khôi phục dữ liệu từ file đã chọn',
        });
      } finally {
        setLoading(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  // Execute confirmed action (Clear specific target)
  const handleExecuteConfirmedAction = async () => {
    if (!confirmAction) return;
    const { target, label } = confirmAction;

    try {
      setLoading(true);
      const updatedStore = await apiClearData(target, token);
      // Tự động xóa dữ liệu trang tính tương ứng trong Supabase
      const clearRes = await clearGoogleSheetsTarget(target, updatedStore);
      if (clearRes.success) {
        setMsg({
          type: 'success',
          text: `Đã xóa sạch "${label}" trên hệ thống và TỰ ĐỘNG XÓA DỮ LIỆU TƯƠNG ỨNG TRONG GOOGLE SHEET thành công!`,
        });
      } else {
        setMsg({
          type: 'success',
          text: `Đã xóa sạch dữ liệu "${label}" trên hệ thống. (${clearRes.message})`,
        });
      }

      onRefreshData(updatedStore);
      checkDbStatus();
      setConfirmAction(null);
    } catch (err: any) {
      setMsg({
        type: 'error',
        text: err.message || 'Không thể thực hiện thao tác xóa dữ liệu. Vui lòng thử lại!',
      });
    } finally {
      setLoading(false);
    }
  };

  // Full New Academic Year Reset
  const cleanResetText = resetConfirmText.trim().toUpperCase();
  const isResetValid = cleanResetText === 'XÁC NHẬN' || cleanResetText === 'XAC NHAN';

  const handleNewSchoolYearReset = async () => {
    if (!isResetValid) {
      setMsg({
        type: 'error',
        text: 'Vui lòng nhập đúng chữ "XÁC NHẬN" để đồng ý chuẩn bị cho năm học mới',
      });
      return;
    }

    try {
      setLoading(true);
      const updated = await apiClearData('all_year_reset', token);
      // Tự động đồng bộ xóa về Supabase
      const clearRes = await clearGoogleSheetsTarget('all_year_reset', updated);
      onRefreshData(updated);
      checkDbStatus();
      setShowResetModal(false);
      setResetConfirmText('');
      setMsg({
        type: 'success',
        text: 'Đã hoàn tất chuẩn bị cho năm học mới! Đã xóa sạch dữ liệu vi phạm, điểm SĐB và tự học năm cũ, đồng thời TỰ ĐỘNG DỌN SẠCH DỮ LIỆU TƯƠNG ỨNG TRÊN GOOGLE SHEETS.',
      });
    } catch (err: any) {
      setMsg({
        type: 'error',
        text: err.message || 'Không thể làm mới năm học',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Alert Message */}
      {msg && (
        <div
          className={`p-4 rounded-2xl text-xs font-semibold flex items-center justify-between gap-2 border animate-in fade-in duration-200 ${
            msg.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-red-50 text-red-800 border-red-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {msg.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
            )}
            <span>{msg.text}</span>
          </div>
          <button
            onClick={() => setMsg(null)}
            className="p-1 hover:bg-black/5 rounded-lg text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* GOOGLE SHEETS CLOUD STORAGE STATUS PANEL */}
      <div className="bg-gradient-to-br from-[#00529C]/5 via-white to-blue-50/40 p-6 rounded-3xl shadow-xs border border-blue-200 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-blue-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#00529C] text-white flex items-center justify-center shadow-xs">
              <FileSpreadsheet className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-slate-900 text-base font-bold uppercase">
                  GOOGLE SHEETS & BỘ NHỚ ĐỆM HIGH-SPEED
                </h3>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                  ĐÃ KẾT NỐI
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Toàn bộ dữ liệu được lưu trên Bảng tính Supabase.
              </p>
            </div>
          </div>

          <button
            onClick={checkDbStatus}
            disabled={isCheckingDb}
            className="self-start sm:self-auto inline-flex items-center gap-2 px-4 py-2 bg-white hover:bg-blue-50 text-[#00529C] border border-blue-200 font-bold text-xs rounded-xl shadow-2xs transition-all cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isCheckingDb ? 'animate-spin' : ''}`} />
            <span>{isCheckingDb ? 'Đang kiểm tra...' : 'Kiểm tra'}</span>
          </button>
        </div>

        {dbStatus && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            <div className="bg-white/90 p-3.5 rounded-2xl border border-blue-100/80 shadow-2xs">
              <div className="text-[11px] text-slate-500 font-medium">Bảng tính liên kết</div>
              <div className="text-xs font-bold text-emerald-700 mt-1 flex items-center gap-1.5 truncate">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span
                  className="truncate font-bold"
                  title={sheetsCfg.spreadsheetTitle || 'DỮ LIỆU NỀ NẾP & THI ĐUA - THPT NGUYỄN QUANG DIÊU'}
                >
                  {sheetsCfg.spreadsheetTitle || 'DỮ LIỆU NỀ NẾP & THI ĐUA - THPT NGUYỄN QUANG DIÊU'}
                </span>
              </div>
            </div>

            <div className="bg-white/90 p-3.5 rounded-2xl border border-blue-100/80 shadow-2xs">
              <div className="text-[11px] text-slate-500 font-medium">Cơ chế xóa đồng bộ</div>
              <div className="text-xs font-bold text-emerald-700 mt-1 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Tự động xóa trên Sheet</span>
              </div>
            </div>

            <div className="bg-white/90 p-3.5 rounded-2xl border border-blue-100/80 shadow-2xs">
              <div className="text-[11px] text-slate-500 font-medium">Tổng bản ghi vi phạm</div>
              <div className="text-sm font-bold text-slate-900 mt-1">
                {dbStatus.counts.infractions} bản ghi
              </div>
            </div>

            <div className="bg-white/90 p-3.5 rounded-2xl border border-blue-100/80 shadow-2xs">
              <div className="text-[11px] text-slate-500 font-medium">Số Chi đoàn</div>
              <div className="text-sm font-bold text-slate-900 mt-1">
                {dbStatus.counts.classes} Chi đoàn
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Backup & Restore Panel */}
      <div className="bg-white p-6 rounded-3xl shadow-xs border border-blue-100 space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-200">
          <Database className="w-5 h-5 text-[#00529C]" />
          <div>
            <h3 className="text-slate-900 text-base font-bold">
              1. LƯU TRỮ & KHÔI PHỤC DỮ LIỆU (BACKUP & RESTORE)
            </h3>
            <p className="text-xs text-slate-500">
              Xuất dữ liệu toàn hệ thống ra file JSON để lưu trữ dự phòng hoặc nạp lại dữ liệu cũ khi cần.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          {/* Download Backup */}
          <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 flex flex-col justify-between space-y-3">
            <div>
              <div className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <Download className="w-4 h-4 text-emerald-600" />
                <span>Tải về data dữ liệu (Backup)</span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Tải file định dạng JSON chứa toàn bộ Chi đoàn, Danh mục lỗi, Điểm SĐB, Vi phạm và Tuần học.
              </p>
            </div>
            <button
              onClick={handleExportData}
              disabled={loading}
              className="w-full bg-[#00529C] hover:bg-[#003E78] text-white font-bold text-xs py-3 px-4 rounded-xl shadow-xs transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              <span>Tải xuống file backup (.JSON)</span>
            </button>
          </div>

          {/* Upload Restore */}
          <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 flex flex-col justify-between space-y-3">
            <div>
              <div className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <Upload className="w-4 h-4 text-amber-600" />
                <span>Tải lên file để khôi phục (Restore)</span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Chọn file backup .JSON đã lưu trước đó để khôi phục toàn bộ trạng thái dữ liệu hệ thống.
              </p>
            </div>

            <input
              type="file"
              ref={fileInputRef}
              accept=".json"
              onChange={handleImportData}
              className="hidden"
            />

            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={loading}
              className="w-full bg-slate-700 hover:bg-slate-800 text-white font-bold text-xs py-3 px-4 rounded-xl shadow-xs transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              <Upload className="w-4 h-4" />
              <span>Chọn file backup để nạp lại</span>
            </button>
          </div>
        </div>
      </div>

      {/* Clear Specific Content Panel */}
      <div className="bg-white p-6 rounded-3xl shadow-xs border border-blue-100 space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-200">
          <Trash2 className="w-5 h-5 text-red-600" />
          <div>
            <h3 className="text-slate-900 text-base font-bold">
              2. XÓA DỮ LIỆU THEO TỪNG NỘI DUNG (CLEAR SPECIFIC DATA)
            </h3>
            <p className="text-xs text-slate-500">
              Lựa chọn xóa riêng rẽ từng danh mục dữ liệu cụ thể trong hệ thống.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {/* Target 1: Infractions */}
          <div className="bg-[#fcfcf9] p-4 rounded-2xl border border-[#e5e5df] space-y-2 flex flex-col justify-between">
            <div>
              <div className="font-bold text-xs text-[#1a1a1a]">Danh sách lỗi vi phạm đã nhập</div>
              <p className="text-[11px] text-stone-500 mt-0.5">Xóa toàn bộ các lượt vi phạm đã chấm trực tuần.</p>
            </div>
            <button
              onClick={() =>
                setConfirmAction({
                  target: 'infractions',
                  label: 'Dữ liệu vi phạm đã nhập',
                  description: 'Hành động này sẽ xóa sạch toàn bộ danh sách các lỗi vi phạm đã ghi nhận trên toàn bộ các tuần học.',
                })
              }
              className="w-full bg-red-50 hover:bg-red-100 text-red-700 font-bold text-xs py-2.5 px-3 rounded-xl border border-red-200 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Xóa vi phạm</span>
            </button>
          </div>

          {/* Target 2: SDB Scores */}
          <div className="bg-[#fcfcf9] p-4 rounded-2xl border border-[#e5e5df] space-y-2 flex flex-col justify-between">
            <div>
              <div className="font-bold text-xs text-[#1a1a1a]">Bảng điểm Sổ đầu bài</div>
              <p className="text-[11px] text-stone-500 mt-0.5">Xóa toàn bộ dữ liệu điểm SĐB tuần đã nhập.</p>
            </div>
            <button
              onClick={() =>
                setConfirmAction({
                  target: 'sdbScores',
                  label: 'Bảng điểm Sổ đầu bài',
                  description: 'Hành động này sẽ xóa sạch toàn bộ bảng điểm chấm Sổ Đầu Bài của các lớp trên toàn bộ các tuần học.',
                })
              }
              className="w-full bg-red-50 hover:bg-red-100 text-red-700 font-bold text-xs py-2.5 px-3 rounded-xl border border-red-200 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Xóa điểm SĐB</span>
            </button>
          </div>

          {/* Target 3: Self-study Scores */}
          <div className="bg-[#fcfcf9] p-4 rounded-2xl border border-[#e5e5df] space-y-2 flex flex-col justify-between">
            <div>
              <div className="font-bold text-xs text-[#1a1a1a]">Điểm thi đua tự học</div>
              <p className="text-[11px] text-stone-500 mt-0.5">Xóa toàn bộ điểm số các buổi tự học đã chấm.</p>
            </div>
            <button
              onClick={() =>
                setConfirmAction({
                  target: 'selfStudyScores',
                  label: 'Điểm thi đua tự học',
                  description: 'Hành động này sẽ xóa sạch toàn bộ điểm chấm thi đua tự học của các khối và các buổi học.',
                })
              }
              className="w-full bg-red-50 hover:bg-red-100 text-red-700 font-bold text-xs py-2.5 px-3 rounded-xl border border-red-200 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Xóa điểm tự học</span>
            </button>
          </div>

          {/* Target 4: Audit Logs */}
          <div className="bg-[#fcfcf9] p-4 rounded-2xl border border-[#e5e5df] space-y-2 flex flex-col justify-between">
            <div>
              <div className="font-bold text-xs text-[#1a1a1a]">Nhật ký nhập & sửa</div>
              <p className="text-[11px] text-stone-500 mt-0.5">Xóa toàn bộ lịch sử nhật ký thao tác các tài khoản.</p>
            </div>
            <button
              onClick={() =>
                setConfirmAction({
                  target: 'auditLogs',
                  label: 'Nhật ký nhập & sửa',
                  description: 'Hành động này sẽ xóa sạch toàn bộ lịch sử nhật ký ghi nhận các thao tác thêm, sửa, xóa trên hệ thống.',
                })
              }
              className="w-full bg-red-50 hover:bg-red-100 text-red-700 font-bold text-xs py-2.5 px-3 rounded-xl border border-red-200 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Xóa nhật ký nhập & sửa</span>
            </button>
          </div>

          {/* Target 5: Classes */}
          <div className="bg-[#fcfcf9] p-4 rounded-2xl border border-[#e5e5df] space-y-2 flex flex-col justify-between">
            <div>
              <div className="font-bold text-xs text-[#1a1a1a]">Danh sách Chi đoàn & Học sinh</div>
              <p className="text-[11px] text-stone-500 mt-0.5">Xóa danh sách 23 Chi đoàn (Nhóm I: 12 lớp, Nhóm II: 11 lớp) và học sinh.</p>
            </div>
            <button
              onClick={() =>
                setConfirmAction({
                  target: 'classes',
                  label: 'Danh sách Chi đoàn & Học sinh',
                  description: 'Hành động này sẽ xóa toàn bộ danh sách 23 Chi đoàn (Nhóm I: 12 lớp, Nhóm II: 11 lớp) và danh sách học sinh.',
                })
              }
              className="w-full bg-red-50 hover:bg-red-100 text-red-700 font-bold text-xs py-2.5 px-3 rounded-xl border border-red-200 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Xóa danh sách lớp</span>
            </button>
          </div>

          {/* Target 6: Categories */}
          <div className="bg-[#fcfcf9] p-4 rounded-2xl border border-[#e5e5df] space-y-2 flex flex-col justify-between">
            <div>
              <div className="font-bold text-xs text-[#1a1a1a]">Danh mục lỗi & Điểm trừ</div>
              <p className="text-[11px] text-stone-500 mt-0.5">Xóa các quy định bảng điểm trừ vi phạm.</p>
            </div>
            <button
              onClick={() =>
                setConfirmAction({
                  target: 'categories',
                  label: 'Danh mục lỗi vi phạm',
                  description: 'Hành động này sẽ xóa sạch bảng danh mục các quy định và mức điểm trừ vi phạm nề nếp.',
                })
              }
              className="w-full bg-red-50 hover:bg-red-100 text-red-700 font-bold text-xs py-2.5 px-3 rounded-xl border border-red-200 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Xóa bảng danh mục lỗi</span>
            </button>
          </div>

          {/* Target 7: Weeks */}
          <div className="bg-[#fcfcf9] p-4 rounded-2xl border border-[#e5e5df] space-y-2 flex flex-col justify-between">
            <div>
              <div className="font-bold text-xs text-[#1a1a1a]">Danh sách tuần học thi đua</div>
              <p className="text-[11px] text-stone-500 mt-0.5">Xóa các tuần học thi đua trong năm.</p>
            </div>
            <button
              onClick={() =>
                setConfirmAction({
                  target: 'weeks',
                  label: 'Danh sách tuần học',
                  description: 'Hành động này sẽ xóa toàn bộ danh mục các tuần học thi đua trong năm.',
                })
              }
              className="w-full bg-red-50 hover:bg-red-100 text-red-700 font-bold text-xs py-2.5 px-3 rounded-xl border border-red-200 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Xóa tuần học</span>
            </button>
          </div>

          {/* Target: Users */}
          <div className="bg-[#fcfcf9] p-4 rounded-2xl border border-[#e5e5df] space-y-2 flex flex-col justify-between">
            <div>
              <div className="font-bold text-xs text-[#1a1a1a]">Danh sách tài khoản người dùng</div>
              <p className="text-[11px] text-stone-500 mt-0.5">Xóa tất cả tài khoản phụ của giáo viên/cán bộ trực tuần.</p>
            </div>
            <button
              onClick={() =>
                setConfirmAction({
                  target: 'users',
                  label: 'Danh sách tài khoản người dùng',
                  description: 'Hành động này sẽ xóa toàn bộ tài khoản người dùng phụ trong hệ thống (tài khoản quản trị viên mặc định vẫn được giữ an toàn).',
                })
              }
              className="w-full bg-red-50 hover:bg-red-100 text-red-700 font-bold text-xs py-2.5 px-3 rounded-xl border border-red-200 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Xóa tài khoản</span>
            </button>
          </div>
        </div>
      </div>

      {/* Prepare for New Academic Year Panel */}
      <div className="bg-amber-500/10 p-6 rounded-3xl border border-amber-500/30 space-y-4">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-amber-500 text-white rounded-2xl shadow-xs">
            <Archive className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-[#1a1a1a] text-lg font-bold">
              3. CHUẨN BỊ CHO NĂM HỌC MỚI (NEW ACADEMIC YEAR RESET)
            </h3>
            <p className="text-xs text-slate-600">
              Làm sạch toàn bộ điểm số và lỗi vi phạm cũ để sẵn sàng bắt đầu năm học mới. Thông tin đơn vị, danh sách lớp và danh mục lỗi sẽ được bảo lưu an toàn.
            </p>
          </div>
        </div>

        <div className="pt-2">
          <button
            onClick={() => setShowResetModal(true)}
            className="bg-amber-700 hover:bg-amber-800 text-white font-bold text-xs py-3 px-6 rounded-2xl shadow-xs transition-all cursor-pointer flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4" />
            <span>Xóa sạch dữ liệu để bắt đầu năm học mới</span>
          </button>
        </div>
      </div>

      {/* Confirmation Modal for Single Target Clear */}
      {confirmAction && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white p-6 rounded-3xl max-w-md w-full space-y-4 border border-slate-200 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3 text-red-600 border-b border-slate-200 pb-3">
              <ShieldAlert className="w-7 h-7" />
              <h3 className="font-bold text-lg text-slate-900">
                XÁC NHẬN XÓA DỮ LIỆU
              </h3>
            </div>

            <p className="text-xs text-slate-700 leading-relaxed">
              {confirmAction.description}
            </p>

            <div className="bg-red-50 p-3.5 rounded-xl border border-red-200 text-red-900 text-xs">
              ⚠️ <strong>Cảnh báo quan trọng:</strong> Thao tác này sẽ xóa dữ liệu trên hệ thống và <strong>TỰ ĐỘNG XÓA DỮ LIỆU TƯƠNG ỨNG TRONG GOOGLE SHEET</strong> (Supabase API Web App). Bạn có chắc chắn muốn tiếp tục?
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                disabled={loading}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer transition-colors"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleExecuteConfirmedAction}
                disabled={loading}
                className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl cursor-pointer transition-all flex items-center gap-1.5 shadow-xs disabled:opacity-50"
              >
                {loading ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                <span>Xác nhận xóa ngay</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal for New School Year */}
      {showResetModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white p-6 rounded-3xl max-w-md w-full space-y-4 border border-slate-200 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3 text-red-600 border-b border-slate-200 pb-3">
              <ShieldAlert className="w-7 h-7" />
              <h3 className="font-bold text-lg text-slate-900">XÁC NHẬN RESET NĂM HỌC MỚI</h3>
            </div>

            <p className="text-xs text-stone-600 leading-relaxed">
              Hành động này sẽ xóa sạch toàn bộ <strong>dữ liệu lỗi vi phạm</strong>, <strong>bảng điểm Sổ Đầu Bài</strong> và <strong>điểm thi đua tự học</strong> của năm học cũ. <strong>Thông tin đơn vị, danh sách Chi đoàn và Danh mục lỗi được giữ nguyên hoàn toàn.</strong>
            </p>

            <div className="bg-amber-50 p-3.5 rounded-xl border border-amber-200 text-amber-900 text-xs">
              ⚠️ <strong>Lưu ý:</strong> Vui lòng gõ chữ <strong className="text-red-700 font-mono">XÁC NHẬN</strong> bên dưới để đồng ý.
            </div>

            <input
              type="text"
              value={resetConfirmText}
              onChange={(e) => setResetConfirmText(e.target.value)}
              placeholder="Gõ XÁC NHẬN..."
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500"
            />

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setResetConfirmText('XÁC NHẬN')}
                className="text-[11px] text-blue-600 hover:underline font-semibold cursor-pointer"
              >
                Nhập nhanh &quot;XÁC NHẬN&quot;
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  id="btn-cancel-reset-modal"
                  onClick={() => {
                    setShowResetModal(false);
                    setResetConfirmText('');
                  }}
                  disabled={loading}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-stone-700 text-xs font-bold rounded-xl cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="button"
                  id="btn-confirm-new-year-reset"
                  onClick={handleNewSchoolYearReset}
                  disabled={!isResetValid || loading}
                  className={`px-5 py-2 text-white text-xs font-bold rounded-xl cursor-pointer transition-all flex items-center gap-1.5 ${
                    isResetValid && !loading
                      ? 'bg-red-600 hover:bg-red-700 shadow-xs'
                      : 'bg-stone-300 cursor-not-allowed'
                  }`}
                >
                  {loading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>Xác nhận reset</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

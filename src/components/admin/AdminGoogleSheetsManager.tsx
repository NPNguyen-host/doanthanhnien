import React, { useCallback, useEffect, useState } from 'react';
import { Database, CheckCircle2, AlertCircle, RefreshCw, ShieldCheck } from 'lucide-react';
import { StoreData, apiFetchDatabaseStatus } from '../../services/api';

interface AdminGoogleSheetsManagerProps {
  token: string;
  store: StoreData;
  onRefreshData: (updatedStore?: any) => void;
}

/**
 * Giữ tên component để không phải sửa các màn hình admin cũ.
 * UI này hiện quản lý trạng thái Supabase PostgreSQL, không còn Supabase.
 */
export const AdminGoogleSheetsManager: React.FC<AdminGoogleSheetsManagerProps> = ({ token, onRefreshData }) => {
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<any>(null);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const s = await apiFetchDatabaseStatus();
      setStatus(s);
      if (!s?.connected) setError(s?.error || 'Không thể kết nối Supabase.');
    } catch (e:any) { setError(e?.message || 'Không thể kiểm tra database.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-slate-100 p-3"><Database className="h-6 w-6" /></div>
          <div>
            <h3 className="text-xl font-black uppercase tracking-tight">9. Cơ sở dữ liệu Supabase</h3>
            <p className="text-sm text-slate-500">Vercel API → Supabase PostgreSQL. Không còn Supabase API/Supabase.</p>
          </div>
        </div>
        <button onClick={refresh} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border px-4 py-2 font-semibold hover:bg-slate-50 disabled:opacity-50">
          <RefreshCw className={loading ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} /> Kiểm tra
        </button>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border p-4"><div className="text-xs font-bold text-slate-500">DATABASE</div><div className="mt-1 font-black">Supabase PostgreSQL</div></div>
        <div className="rounded-xl border p-4"><div className="text-xs font-bold text-slate-500">TRẠNG THÁI</div><div className="mt-1 flex items-center gap-2 font-black">{status?.status === 'connected' ? <><CheckCircle2 className="h-4 w-4" /> Kết nối tốt</> : <><AlertCircle className="h-4 w-4" /> Chưa kết nối</>}</div></div>
        <div className="rounded-xl border p-4"><div className="text-xs font-bold text-slate-500">VI PHẠM</div><div className="mt-1 font-black">{status?.counts?.infractions ?? '—'}</div></div>
        <div className="rounded-xl border p-4"><div className="text-xs font-bold text-slate-500">TÀI KHOẢN</div><div className="mt-1 font-black">{status?.counts?.users ?? '—'}</div></div>
      </div>

      {error && <div className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      <div className="mt-5 rounded-xl bg-slate-50 p-4 text-sm leading-6">
        <div className="flex items-center gap-2 font-bold"><ShieldCheck className="h-4 w-4" /> Mô hình mới</div>
        <p className="mt-1">Các thao tác nhập/sửa/xóa được ghi trực tiếp vào database theo từng bản ghi. Không còn cơ chế xóa toàn bộ Sheet rồi ghi lại, vì vậy nhiều giáo viên có thể làm việc đồng thời an toàn hơn.</p>
        <p className="mt-2 text-slate-600">Token Supabase service-role chỉ nằm trên server/Vercel, tuyệt đối không đưa vào frontend.</p>
      </div>
    </section>
  );
};

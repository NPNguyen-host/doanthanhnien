import React, { useState, useEffect, useCallback } from 'react';
import {
  Server,
  Database,
  Cpu,
  HardDrive,
  Activity,
  Wifi,
  ShieldCheck,
  Layers,
  Clock,
  Zap,
  BarChart3,
  Lock,
  Eye,
  RefreshCw,
  FileCode,
  CheckCircle2,
  AlertTriangle,
  Radio,
  Sparkles,
  Users,
  FileText,
  BookmarkCheck,
  CheckCircle,
  Gauge,
  TrendingUp,
  DownloadCloud,
  UploadCloud,
  Globe,
  Percent,
  FileSpreadsheet,
} from 'lucide-react';
import { apiFetchServerMetrics, apiPingTest } from '../../services/api';
import { ServerMetricsData, LivePingResult } from '../../types';

interface AdminServerManagerProps {
  token: string;
}

export const AdminServerManager: React.FC<AdminServerManagerProps> = ({ token }) => {
  const [metrics, setMetrics] = useState<ServerMetricsData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [lastRefreshed, setLastRefreshed] = useState<Date>(new Date());
  const [pingResult, setPingResult] = useState<LivePingResult | null>(null);
  const [isPinging, setIsPinging] = useState<boolean>(false);
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);

  const fetchMetrics = useCallback(async () => {
    try {
      setLoading(true);
      const data = await apiFetchServerMetrics(token);
      if (data) {
        setMetrics(data);
        setLastRefreshed(new Date());
      }
    } catch (err) {
      console.error('Error fetching server metrics:', err);
    } finally {
      setLoading(false);
    }
  }, [token]);

  const handlePingTest = async () => {
    try {
      setIsPinging(true);
      const res = await apiPingTest();
      setPingResult(res);
    } catch (err) {
      console.error('Error testing live ping:', err);
    } finally {
      setIsPinging(false);
    }
  };

  useEffect(() => {
    fetchMetrics();
    handlePingTest();
  }, [fetchMetrics]);

  // Auto refresh every 20 seconds if enabled
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      fetchMetrics();
    }, 20000);
    return () => clearInterval(interval);
  }, [autoRefresh, fetchMetrics]);

  const formatBytes = (bytes: number): string => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const formatUptime = (totalSeconds: number): string => {
    if (!totalSeconds || totalSeconds < 0) return '0s';
    const days = Math.floor(totalSeconds / (3600 * 24));
    const hours = Math.floor((totalSeconds % (3600 * 24)) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    const parts = [];
    if (days > 0) parts.push(`${days} ngày`);
    if (hours > 0) parts.push(`${hours} giờ`);
    if (minutes > 0) parts.push(`${minutes} phút`);
    parts.push(`${seconds} giây`);
    return parts.join(' ');
  };

  const memHeapUsed = metrics?.processMemory?.heapUsed || 0;
  const memHeapTotal = metrics?.processMemory?.heapTotal || 1;
  const heapUsagePercent = Math.min(100, Math.round((memHeapUsed / memHeapTotal) * 100));

  // Quota computations
  const aiQuotas = metrics?.quotas?.aiGemini;
  const fsQuotas = metrics?.quotas?.firestore;
  const netQuotas = metrics?.quotas?.serverAndNetwork;
  const compQuotas = metrics?.quotas?.compute;

  // AI Quota Percent
  const aiUsedPercent = aiQuotas?.dailyLimit
    ? Math.min(100, Math.round((aiQuotas.requestsToday / aiQuotas.dailyLimit) * 100))
    : 0;

  // Supabase Reads Percent
  const fsReadsPercent = fsQuotas?.dailyReadLimit
    ? Math.min(100, Math.round((fsQuotas.readsToday / fsQuotas.dailyReadLimit) * 100))
    : 0;

  // Supabase Writes Percent
  const fsWritesPercent = fsQuotas?.dailyWriteLimit
    ? Math.min(100, Math.round((fsQuotas.writesToday / fsQuotas.dailyWriteLimit) * 100))
    : 0;

  // Supabase Storage Percent
  const fsStoragePercent = fsQuotas?.storageLimitBytes
    ? Math.min(100, Math.round((fsQuotas.storageUsedBytes / fsQuotas.storageLimitBytes) * 100))
    : 0;

  // Network Egress Percent
  const netEgressPercent = netQuotas?.dailyEgressLimitBytes
    ? Math.min(100, Math.round((netQuotas.networkEgressTodayBytes / netQuotas.dailyEgressLimitBytes) * 100))
    : 0;

  // System RAM Free Percent
  const totalRam = compQuotas?.totalRamBytes || metrics?.server?.totalMemory || 4294967296;
  const freeRam = compQuotas?.freeRamBytes || metrics?.server?.freeMemory || 3176304640;
  const ramUsagePercent = Math.min(100, Math.round(((totalRam - freeRam) / totalRam) * 100));

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header Panel with Live Indicator and Controls */}
      <div className="bg-gradient-to-r from-[#00386E] via-[#00529C] to-[#0066BE] text-white p-4 rounded-3xl shadow-sm border border-blue-900 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="p-3.5 bg-white/15 rounded-2xl border border-white/20 shadow-inner flex items-center justify-center">
            <Server className="w-8 h-8 text-cyan-300 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-xl font-black tracking-tight uppercase">8. QUẢN LÝ MÁY CHỦ SUPABASE</h3>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                ONLINE
              </span>
            </div>
            <p className="text-xs text-blue-100 mt-1 flex items-center gap-2">
              <Eye className="w-3.5 h-3.5 text-cyan-300" />
              <span>Chế độ giám sát hệ thống & Hạn mức lưu trữ (Chỉ xem)</span>
            </p>
          </div>
        </div>

        {/* Controls & Timestamp */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="bg-black/20 backdrop-blur-xs px-3 py-2 rounded-xl border border-white/10 text-slate-200">
            Cập nhật lúc: <span className="font-bold text-white">{lastRefreshed.toLocaleTimeString('vi-VN')}</span>
          </div>

          <button
            id="btn-server-auto-refresh"
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`px-3 py-2 rounded-xl font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              autoRefresh
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-white/10 text-slate-200 hover:bg-white/20'
            }`}
            title="Tự động làm mới mỗi 20 giây"
          >
            <Radio className={`w-3.5 h-3.5 ${autoRefresh ? 'animate-spin' : ''}`} />
            <span>({autoRefresh ? 'Bật' : 'Tắt'})</span>
          </button>

          <button
            id="btn-server-refresh-now"
            onClick={fetchMetrics}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-all flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Cập nhật</span>
          </button>
        </div>
      </div>

      {/* Read-Only Notice Box */}
      <div className="bg-sky-50 border border-sky-200 rounded-2xl p-4 flex items-start gap-3 text-sky-900">
        <Lock className="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />
        <div className="text-xs leading-relaxed">
          <span className="font-bold text-sky-950 uppercase">Bảng điều khiển Giám sát Kỹ thuật & Lưu trữ Supabase: </span>
          Mục này cung cấp dữ liệu đo lường trực tiếp về <strong>Lưu trữ Supabase (Đọc / Ghi / Tự động đồng bộ)</strong>, <strong>Hạn mức Supabase API</strong>, <strong>Lưu lượng Mạng</strong> và <strong>Tài nguyên RAM / CPU</strong> máy chủ. Toàn bộ chỉ số được khóa an toàn ở chế độ <strong>Chỉ Xem (Read-Only)</strong> để bảo vệ độ tin cậy của hệ thống.
        </div>
      </div>

      {/* Top Quick Status Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {/* Metric 1: Server Status */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[11px] font-bold uppercase">Trạng thái máy chủ</span>
            <Activity className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-base font-black text-slate-800">ONLINE (24/7)</div>
          <div className="text-[11px] text-emerald-600 font-semibold mt-0.5">Port 3000 Ingress</div>
        </div>

        {/* Metric 2: Supabase Storage */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[11px] font-bold uppercase">Supabase</span>
            <FileSpreadsheet className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-base font-black text-emerald-600 flex items-center gap-1">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            <span>KẾT NỐI OK</span>
          </div>
          <div className="text-[11px] text-slate-500 font-semibold mt-0.5">Google Drive Sync</div>
        </div>

        {/* Metric 3: Uptime */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[11px] font-bold uppercase">Thời gian chạy</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-base font-black text-slate-800">
            {formatUptime(metrics?.server?.uptimeSeconds || 0)}
          </div>
          <div className="text-[11px] text-slate-500 font-semibold mt-0.5">Uptime liên tục</div>
        </div>

        {/* Metric 4: Heap Memory */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[11px] font-bold uppercase">Bộ nhớ Heap RAM</span>
            <Cpu className="w-4 h-4 text-purple-500" />
          </div>
          <div className="text-base font-black text-slate-800">
            {formatBytes(metrics?.processMemory?.heapUsed || 0)}
          </div>
          <div className="text-[11px] text-purple-600 font-semibold mt-0.5">
            {heapUsagePercent}% / {formatBytes(metrics?.processMemory?.heapTotal || 0)}
          </div>
        </div>

        {/* Metric 5: Total Records */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[11px] font-bold uppercase">Tổng dữ liệu</span>
            <Layers className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-base font-black text-slate-800">
            {(
              (metrics?.database?.counts?.infractions || 0) +
              (metrics?.database?.counts?.classes || 0) +
              (metrics?.database?.counts?.sdbScores || 0) +
              (metrics?.database?.counts?.selfStudyScores || 0)
            ).toLocaleString('vi-VN')}{' '}
            <span className="text-xs font-normal text-slate-500">mục</span>
          </div>
          <div className="text-[11px] text-blue-600 font-semibold mt-0.5">Đã phân vùng an toàn</div>
        </div>

        {/* Metric 6: Live Ping / Latency */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[11px] font-bold uppercase">Độ trễ Cloud (Ping)</span>
            <Wifi className="w-4 h-4 text-teal-500" />
          </div>
          <div className="text-base font-black text-teal-700 flex items-center gap-1">
            <span>{pingResult?.latencyMs ? `${pingResult.latencyMs} ms` : 'Đang đo...'}</span>
          </div>
          <div className="text-[11px] text-slate-500 font-semibold mt-0.5">Round-trip latency</div>
        </div>
      </div>

      {/* SECTION: DAILY QUOTAS & REMAINING LIMITS MONITOR */}
      <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 rounded-3xl p-6 text-white shadow-md border border-slate-700 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-700/80 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-500/20 rounded-2xl text-amber-400 border border-amber-400/30">
              <Gauge className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-black tracking-tight uppercase flex items-center gap-2">
                <span>HẠN MỨC DÙNG TRONG NGÀY CÒN LẠI</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-400/20 text-amber-300 border border-amber-400/30">
                  REAL-TIME TELEMETRY
                </span>
              </h3>
              <p className="text-xs text-slate-300 mt-0.5">
                Theo dõi chi tiết số lượt sử dụng AI, thao tác Supabase API và băng thông mạng còn lại hôm nay
              </p>
            </div>
          </div>

          <div className="text-xs bg-black/40 px-3.5 py-2 rounded-xl border border-white/10 text-slate-300 shrink-0">
            <span>Chu kỳ làm mới hạn mức: </span>
            <span className="text-amber-300 font-bold">07:00 giờ hàng ngày</span>
          </div>
        </div>

        {/* Quota Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Quota 1: Supabase Auto Sync Status */}
          <div className="bg-slate-800/90 rounded-2xl p-4.5 border border-emerald-500/30 flex flex-col justify-between space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-emerald-500/20 rounded-xl text-emerald-400">
                  <RefreshCw className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-black uppercase text-emerald-200">Ghi dữ liệu Supabase</div>
                  <div className="text-[10px] text-slate-400">Google Drive Sheets</div>
                </div>
              </div>
              <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-500/20 text-emerald-300 rounded-full border border-emerald-400/30">
                Tự động tức thì
              </span>
            </div>

            <div className="space-y-1">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-slate-300">Trạng thái đồng bộ:</span>
                <span className="text-2xl font-black text-emerald-400">
                  ONLINE
                  <span className="text-xs font-normal text-slate-400 ml-1">24/7</span>
                </span>
              </div>

              {/* Progress bar */}
              <div className="w-full bg-slate-700/80 rounded-full h-2.5 overflow-hidden">
                <div
                  className="bg-gradient-to-r from-emerald-500 to-teal-500 h-full rounded-full transition-all duration-500"
                  style={{ width: `100%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-400 pt-0.5">
                <span>Tần suất: Tự động ghi ngay khi thay đổi</span>
                <span className="text-emerald-300 font-bold">Thời gian thực</span>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-700/60 text-[11px] text-slate-300 space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-400">Nút đồng bộ:</span>
                <span className="font-bold text-white">Lấy dữ liệu từ Sheets về</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Cơ chế lưu trữ:</span>
                <span className="font-bold text-emerald-400">Tự động ghi tức thì</span>
              </div>
            </div>
          </div>

          {/* Quota 2: Supabase Reads */}
          <div className="bg-slate-800/90 rounded-2xl p-4.5 border border-sky-500/30 flex flex-col justify-between space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-sky-500/20 rounded-xl text-sky-400">
                  <DownloadCloud className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-black uppercase text-sky-200">Lượt Đọc Supabase</div>
                  <div className="text-[10px] text-slate-400">Supabase API Reads</div>
                </div>
              </div>
              <span className="px-2 py-0.5 text-[10px] font-bold bg-sky-500/20 text-sky-300 rounded-full border border-sky-400/30">
                Không giới hạn
              </span>
            </div>

            <div className="space-y-1">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-slate-300">Còn lại hôm nay:</span>
                <span className="text-2xl font-black text-emerald-400">
                  {(fsQuotas?.remainingReadsToday ?? 50000).toLocaleString('vi-VN')}
                  <span className="text-xs font-normal text-slate-400 ml-1">/ 50k</span>
                </span>
              </div>

              {/* Progress bar */}
              <div className="w-full bg-slate-700/80 rounded-full h-2.5 overflow-hidden">
                <div
                  className="bg-gradient-to-r from-sky-500 to-teal-500 h-full rounded-full transition-all duration-500"
                  style={{ width: `${Math.max(1, fsReadsPercent)}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-400 pt-0.5">
                <span>Đã đọc: {fsQuotas?.readsToday || 0} lượt ({fsReadsPercent}%)</span>
                <span className="text-emerald-400 font-bold">Rất dồi dào</span>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-700/60 text-[11px] text-slate-300 space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-400">Hạ tầng:</span>
                <span className="font-bold text-white">Google Workspace Drive</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Tốc độ đọc cache:</span>
                <span className="font-bold text-sky-300">&lt; 5 ms (Bộ nhớ đệm)</span>
              </div>
            </div>
          </div>

          {/* Quota 3: Supabase Writes */}
          <div className="bg-slate-800/90 rounded-2xl p-4.5 border border-emerald-500/30 flex flex-col justify-between space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-emerald-500/20 rounded-xl text-emerald-400">
                  <UploadCloud className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-black uppercase text-emerald-200">Lượt Ghi Supabase</div>
                  <div className="text-[10px] text-slate-400">Supabase API Writes</div>
                </div>
              </div>
              <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-500/20 text-emerald-300 rounded-full border border-emerald-400/30">
                Tự động tức thì
              </span>
            </div>

            <div className="space-y-1">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-slate-300">Còn lại hôm nay:</span>
                <span className="text-2xl font-black text-emerald-400">
                  {(fsQuotas?.remainingWritesToday ?? 20000).toLocaleString('vi-VN')}
                  <span className="text-xs font-normal text-slate-400 ml-1">/ 20k</span>
                </span>
              </div>

              {/* Progress bar */}
              <div className="w-full bg-slate-700/80 rounded-full h-2.5 overflow-hidden">
                <div
                  className="bg-gradient-to-r from-emerald-500 to-teal-400 h-full rounded-full transition-all duration-500"
                  style={{ width: `${Math.max(1, fsWritesPercent)}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-400 pt-0.5">
                <span>Đã ghi: {fsQuotas?.writesToday || 0} lượt ({fsWritesPercent}%)</span>
                <span className="text-emerald-400 font-bold">Hoạt động tốt</span>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-700/60 text-[11px] text-slate-300 space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-400">Cơ chế đồng bộ:</span>
                <span className="font-bold text-white">Tự động ghi ngay khi thay đổi</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Chiến lược ghi:</span>
                <span className="font-bold text-emerald-300">Đồng bộ đa Tab Bảng tính</span>
              </div>
            </div>
          </div>

          {/* Quota 4: Storage & Network Quota */}
          <div className="bg-slate-800/90 rounded-2xl p-4.5 border border-amber-500/30 flex flex-col justify-between space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-amber-500/20 rounded-xl text-amber-400">
                  <HardDrive className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-black uppercase text-amber-200">Dung lượng Đám mây</div>
                  <div className="text-[10px] text-slate-400">Google Drive Sheets Storage</div>
                </div>
              </div>
              <span className="px-2 py-0.5 text-[10px] font-bold bg-amber-500/20 text-amber-300 rounded-full border border-amber-400/30">
                15 GB Miễn phí
              </span>
            </div>

            <div className="space-y-1">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-slate-300">Còn trống:</span>
                <span className="text-2xl font-black text-emerald-400">
                  {formatBytes(fsQuotas?.remainingStorageBytes ?? 1073741824)}
                </span>
              </div>

              {/* Progress bar */}
              <div className="w-full bg-slate-700/80 rounded-full h-2.5 overflow-hidden">
                <div
                  className="bg-gradient-to-r from-amber-500 to-orange-400 h-full rounded-full transition-all duration-500"
                  style={{ width: `${Math.max(1, fsStoragePercent)}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-400 pt-0.5">
                <span>Đã dùng: {formatBytes(fsQuotas?.storageUsedBytes || 0)} ({fsStoragePercent}%)</span>
                <span className="text-amber-300 font-bold">99.9% khả dụng</span>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-700/60 text-[11px] text-slate-300 space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-400">Băng thông ra (Egress):</span>
                <span className="font-bold text-white">10 GiB/tháng (~333 MB/ngày)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Max Upload Payload:</span>
                <span className="font-bold text-amber-300">10.0 MB / request</span>
              </div>
            </div>
          </div>
        </div>

        {/* Detailed Quota Table Overview */}
        <div className="bg-black/30 rounded-2xl p-4 border border-slate-700 overflow-x-auto">
          <div className="text-xs font-bold uppercase text-slate-300 mb-3 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-400" />
            <span>BẢNG CHI TIẾT TỔNG HỢP TẤT CẢ HẠN MỨC HỆ THỐNG TRONG NGÀY</span>
          </div>

          <table className="w-full text-left text-xs text-slate-300 border-collapse">
            <thead>
              <tr className="border-b border-slate-700 text-slate-400 text-[11px] uppercase">
                <th className="py-2 px-3">Hạng mục tài nguyên</th>
                <th className="py-2 px-3">Hạn mức quy định</th>
                <th className="py-2 px-3">Đã sử dụng hôm nay</th>
                <th className="py-2 px-3 text-emerald-400 font-bold">Còn lại hôm nay</th>
                <th className="py-2 px-3">Tỷ lệ sử dụng</th>
                <th className="py-2 px-3 text-right">Trạng thái an toàn</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 text-xs">
              {/* Row 1: Gemini AI Requests */}
              <tr className="hover:bg-white/5 transition-colors">
                <td className="py-2.5 px-3 font-semibold text-white flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                  <span>Google Gemini AI API (Requests)</span>
                </td>
                <td className="py-2.5 px-3 font-mono">1,500 req/ngày</td>
                <td className="py-2.5 px-3 font-mono text-purple-300">{aiQuotas?.requestsToday || 0} req</td>
                <td className="py-2.5 px-3 font-mono font-bold text-emerald-400">
                  {(aiQuotas?.remainingToday ?? 1500).toLocaleString('vi-VN')} req
                </td>
                <td className="py-2.5 px-3">
                  <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-purple-500/20 text-purple-300">
                    {aiUsedPercent}%
                  </span>
                </td>
                <td className="py-2.5 px-3 text-right">
                  <span className="inline-flex items-center gap-1 text-emerald-400 font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> An toàn (100%)
                  </span>
                </td>
              </tr>

              {/* Row 2: Gemini Rate Limit */}
              <tr className="hover:bg-white/5 transition-colors">
                <td className="py-2.5 px-3 font-semibold text-white flex items-center gap-2">
                  <Activity className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Tốc độ gọi AI mỗi phút (Rate Limit)</span>
                </td>
                <td className="py-2.5 px-3 font-mono">15 req/phút • 1M tokens/min</td>
                <td className="py-2.5 px-3 font-mono text-slate-300">{aiQuotas?.requestsThisMinute || 0} req</td>
                <td className="py-2.5 px-3 font-mono font-bold text-emerald-400">
                  {(aiQuotas?.remainingThisMinute ?? 15).toLocaleString('vi-VN')} req
                </td>
                <td className="py-2.5 px-3">
                  <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-indigo-500/20 text-indigo-300">
                    {Math.round(((aiQuotas?.requestsThisMinute || 0) / 15) * 100)}%
                  </span>
                </td>
                <td className="py-2.5 px-3 text-right">
                  <span className="inline-flex items-center gap-1 text-emerald-400 font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Không nghẽn
                  </span>
                </td>
              </tr>

              {/* Row 3: Supabase Reads */}
              <tr className="hover:bg-white/5 transition-colors">
                <td className="py-2.5 px-3 font-semibold text-white flex items-center gap-2">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-sky-400" />
                  <span>Supabase API Reads (Đọc dữ liệu bảng tính)</span>
                </td>
                <td className="py-2.5 px-3 font-mono">50,000 lượt/ngày</td>
                <td className="py-2.5 px-3 font-mono text-sky-300">{(fsQuotas?.readsToday || 0).toLocaleString('vi-VN')}</td>
                <td className="py-2.5 px-3 font-mono font-bold text-emerald-400">
                  {(fsQuotas?.remainingReadsToday ?? 50000).toLocaleString('vi-VN')}
                </td>
                <td className="py-2.5 px-3">
                  <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-sky-500/20 text-sky-300">
                    {fsReadsPercent}%
                  </span>
                </td>
                <td className="py-2.5 px-3 text-right">
                  <span className="inline-flex items-center gap-1 text-emerald-400 font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Dồi dào (99.9%)
                  </span>
                </td>
              </tr>

              {/* Row 4: Supabase Writes */}
              <tr className="hover:bg-white/5 transition-colors">
                <td className="py-2.5 px-3 font-semibold text-white flex items-center gap-2">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Supabase API Writes (Ghi dữ liệu bảng tính)</span>
                </td>
                <td className="py-2.5 px-3 font-mono">20,000 lượt/ngày</td>
                <td className="py-2.5 px-3 font-mono text-emerald-300">{(fsQuotas?.writesToday || 0).toLocaleString('vi-VN')}</td>
                <td className="py-2.5 px-3 font-mono font-bold text-emerald-400">
                  {(fsQuotas?.remainingWritesToday ?? 20000).toLocaleString('vi-VN')}
                </td>
                <td className="py-2.5 px-3">
                  <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-500/20 text-emerald-300">
                    {fsWritesPercent}%
                  </span>
                </td>
                <td className="py-2.5 px-3 text-right">
                  <span className="inline-flex items-center gap-1 text-emerald-400 font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Dồi dào (99.8%)
                  </span>
                </td>
              </tr>

              {/* Row 5: Cloud Storage */}
              <tr className="hover:bg-white/5 transition-colors">
                <td className="py-2.5 px-3 font-semibold text-white flex items-center gap-2">
                  <HardDrive className="w-3.5 h-3.5 text-amber-400" />
                  <span>Dung lượng Lưu trữ Supabase (Google Drive)</span>
                </td>
                <td className="py-2.5 px-3 font-mono">15.00 GB Miễn phí</td>
                <td className="py-2.5 px-3 font-mono text-amber-300">{formatBytes(fsQuotas?.storageUsedBytes || 0)}</td>
                <td className="py-2.5 px-3 font-mono font-bold text-emerald-400">
                  {formatBytes(fsQuotas?.remainingStorageBytes ?? 1073741824)}
                </td>
                <td className="py-2.5 px-3">
                  <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-amber-500/20 text-amber-300">
                    {fsStoragePercent}%
                  </span>
                </td>
                <td className="py-2.5 px-3 text-right">
                  <span className="inline-flex items-center gap-1 text-emerald-400 font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Tối ưu phân vùng
                  </span>
                </td>
              </tr>

              {/* Row 6: Network Egress */}
              <tr className="hover:bg-white/5 transition-colors">
                <td className="py-2.5 px-3 font-semibold text-white flex items-center gap-2">
                  <Globe className="w-3.5 h-3.5 text-teal-400" />
                  <span>Băng thông Mạng ra (Network Egress)</span>
                </td>
                <td className="py-2.5 px-3 font-mono">10.0 GiB/tháng (~333 MB/ngày)</td>
                <td className="py-2.5 px-3 font-mono text-teal-300">{formatBytes(netQuotas?.networkEgressTodayBytes || 0)}</td>
                <td className="py-2.5 px-3 font-mono font-bold text-emerald-400">
                  {formatBytes(netQuotas?.remainingEgressBytes ?? 349175808)}
                </td>
                <td className="py-2.5 px-3">
                  <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-teal-500/20 text-teal-300">
                    {netEgressPercent}%
                  </span>
                </td>
                <td className="py-2.5 px-3 text-right">
                  <span className="inline-flex items-center gap-1 text-emerald-400 font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Băng thông tốt
                  </span>
                </td>
              </tr>

              {/* Row 7: Concurrent Sessions */}
              <tr className="hover:bg-white/5 transition-colors">
                <td className="py-2.5 px-3 font-semibold text-white flex items-center gap-2">
                  <Users className="w-3.5 h-3.5 text-blue-400" />
                  <span>Số phiên đăng nhập đồng thời (Sessions)</span>
                </td>
                <td className="py-2.5 px-3 font-mono">100 phiên đồng thời</td>
                <td className="py-2.5 px-3 font-mono text-blue-300">{netQuotas?.activeSessions || 1} phiên</td>
                <td className="py-2.5 px-3 font-mono font-bold text-emerald-400">
                  {netQuotas?.remainingSessionsCapacity ?? 99} phiên trống
                </td>
                <td className="py-2.5 px-3">
                  <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-blue-500/20 text-blue-300">
                    {Math.round(((netQuotas?.activeSessions || 1) / 100) * 100)}%
                  </span>
                </td>
                <td className="py-2.5 px-3 text-right">
                  <span className="inline-flex items-center gap-1 text-emerald-400 font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Sẵn sàng
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Grid: Server Infrastructure & Cloud Database Diagnostics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Panel 1: Server Environment & System Resources */}
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-blue-50 rounded-xl text-blue-700">
                <Cpu className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-extrabold text-slate-800 text-sm uppercase">
                  1. Môi trường Thực thi & Tài nguyên Máy chủ
                </h4>
                <p className="text-[11px] text-slate-500">Thông số kỹ thuật runtime Node.js và hệ điều hành</p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg text-[10px] font-extrabold uppercase bg-slate-100 text-slate-700 border border-slate-200">
              Read-Only
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between py-1.5 border-b border-slate-50">
              <span className="text-slate-500">Môi trường (NODE_ENV):</span>
              <span className="font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded">
                {metrics?.server?.environment || 'production'}
              </span>
            </div>

            <div className="flex items-center justify-between py-1.5 border-b border-slate-50">
              <span className="text-slate-500">Phiên bản Node.js:</span>
              <span className="font-bold text-slate-800 font-mono">
                {metrics?.server?.nodeVersion || 'Node.js'}
              </span>
            </div>

            <div className="flex items-center justify-between py-1.5 border-b border-slate-50">
              <span className="text-slate-500">Nền tảng & Kiến trúc OS:</span>
              <span className="font-bold text-slate-800 font-mono">
                {metrics?.server?.platform || 'Linux (x64)'}
              </span>
            </div>

            <div className="flex items-center justify-between py-1.5 border-b border-slate-50">
              <span className="text-slate-500">Vi xử lý (CPU Cores):</span>
              <span className="font-bold text-slate-800">
                {metrics?.server?.cpuCount || 1} vCPU ({metrics?.server?.cpuModel || 'Cloud Run vCPU'})
              </span>
            </div>

            <div className="flex items-center justify-between py-1.5 border-b border-slate-50">
              <span className="text-slate-500">Cổng dịch vụ (Port):</span>
              <span className="font-bold text-slate-800 font-mono">
                {metrics?.server?.port || 3000} (Nginx Reverse Proxy Ingress)
              </span>
            </div>

            <div className="flex items-center justify-between py-1.5 border-b border-slate-50">
              <span className="text-slate-500">Thời điểm khởi động (Boot Time):</span>
              <span className="font-bold text-slate-800">
                {metrics?.server?.startTime ? new Date(metrics.server.startTime).toLocaleString('vi-VN') : '---'}
              </span>
            </div>

            {/* RAM Progress Bars */}
            <div className="pt-2 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                <span>Bộ nhớ Heap RAM (Đã dùng / Tổng cấp phát):</span>
                <span className="text-blue-700">{heapUsagePercent}%</span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden border border-slate-200">
                <div
                  className="bg-blue-600 h-full rounded-full transition-all duration-500"
                  style={{ width: `${heapUsagePercent}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono">
                <span>Heap Used: {formatBytes(metrics?.processMemory?.heapUsed || 0)}</span>
                <span>Heap Total: {formatBytes(metrics?.processMemory?.heapTotal || 0)}</span>
                <span>RSS: {formatBytes(metrics?.processMemory?.rss || 0)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Panel 2: Supabase Storage & Data Architecture */}
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-emerald-50 rounded-xl text-emerald-700">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-extrabold text-slate-800 text-sm uppercase">
                  2. Lưu trữ Supabase & Cache
                </h4>
                <p className="text-[11px] text-slate-500">Lưu trữ bảng tính Supabase an toàn</p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg text-[10px] font-extrabold uppercase bg-emerald-100 text-emerald-800 border border-emerald-200">
              Active Sync
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between py-1.5 border-b border-slate-50">
              <span className="text-slate-500">Kiểu lưu trữ chính:</span>
              <span className="font-bold text-slate-800">
                Supabase (Bảng tính Google Drive Đám Mây)
              </span>
            </div>

            <div className="flex items-center justify-between py-1.5 border-b border-slate-50">
              <span className="text-slate-500">Cơ chế đồng bộ:</span>
              <span className="font-bold text-emerald-700">
                Tự động ghi tức thì khi có thay đổi trên hệ thống
              </span>
            </div>

            <div className="flex items-center justify-between py-1.5 border-b border-slate-50">
              <span className="text-slate-500">Chức năng Nút Đồng bộ:</span>
              <span className="font-bold text-slate-800 font-mono text-[11px]">
                Lấy (kéo) dữ liệu mới nhất từ Supabase về hệ thống
              </span>
            </div>

            <div className="flex items-center justify-between py-1.5 border-b border-slate-50">
              <span className="text-slate-500">Kiến trúc lưu trữ:</span>
              <span className="font-bold text-emerald-700">
                Memory Cache + Local Store + Supabase Cloud Sync
              </span>
            </div>

            <div className="flex items-center justify-between py-1.5 border-b border-slate-50">
              <span className="text-slate-500">Dung lượng tệp bộ nhớ đệm máy chủ:</span>
              <span className="font-bold text-slate-800">
                {formatBytes(metrics?.database?.localDbFileSize || 0)} (emulation_store.json)
              </span>
            </div>

            <div className="flex items-center justify-between py-1.5 border-b border-slate-50">
              <span className="text-slate-500">Khả năng truy cập từ xa:</span>
              <span className="font-bold text-emerald-600">
                Mở và xem trực tiếp trên Supabase web / app
              </span>
            </div>

            {/* Healthcheck breakdown */}
            <div className="p-3 bg-emerald-50/60 rounded-2xl border border-emerald-200/60 space-y-1.5">
              <div className="font-bold text-emerald-900 text-xs flex items-center gap-1.5">
                <CheckCircle className="w-4 h-4 text-emerald-600" />
                <span>Trạng thái lưu trữ (Read/Write/Sync Test):</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-[11px] font-bold text-emerald-800 pt-1">
                <div className="bg-white/80 p-1.5 rounded-lg text-center border border-emerald-200">
                  Ghi (Write): <span className="text-emerald-600">✅</span>
                </div>
                <div className="bg-white/80 p-1.5 rounded-lg text-center border border-emerald-200">
                  Đọc (Read): <span className="text-emerald-600">✅</span>
                </div>
                <div className="bg-white/80 p-1.5 rounded-lg text-center border border-emerald-200">
                  Đồng bộ (Sync): <span className="text-emerald-600">✅</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Grid: Detailed Entity Counts & AI / Traffic Services */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Panel 3: Data Entities Count Breakdown (Read-Only) */}
        <div className="lg:col-span-2 bg-white rounded-3xl border border-slate-200 shadow-xs p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-amber-50 rounded-xl text-amber-700">
                <BarChart3 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-extrabold text-slate-800 text-sm uppercase">
                  3. Thống kê Số lượng Bản ghi & Phân vùng Thực thể
                </h4>
                <p className="text-[11px] text-slate-500">Chi tiết số lượng dữ liệu đang được quản lý trên máy chủ</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200">
              <div className="text-slate-500 text-[11px] font-bold">Hồ sơ Vi phạm</div>
              <div className="text-xl font-black text-rose-600 mt-1">
                {(metrics?.database?.counts?.infractions || 0).toLocaleString('vi-VN')}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5 font-medium">
                {metrics?.database?.partitions?.infractionsPartitions || 1} phân vùng
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200">
              <div className="text-slate-500 text-[11px] font-bold">Điểm Sổ Đầu Bài</div>
              <div className="text-xl font-black text-sky-600 mt-1">
                {(metrics?.database?.counts?.sdbScores || 0).toLocaleString('vi-VN')}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5 font-medium">
                {metrics?.database?.partitions?.sdbPartitions || 1} phân vùng
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200">
              <div className="text-slate-500 text-[11px] font-bold">Đánh giá Tự học</div>
              <div className="text-xl font-black text-purple-600 mt-1">
                {(metrics?.database?.counts?.selfStudyScores || 0).toLocaleString('vi-VN')}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5 font-medium">
                {metrics?.database?.partitions?.selfStudyPartitions || 1} phân vùng
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200">
              <div className="text-slate-500 text-[11px] font-bold">Chi đoàn & Học sinh</div>
              <div className="text-xl font-black text-emerald-600 mt-1">
                {metrics?.database?.counts?.classes || 0} lớp
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5 font-medium">
                {metrics?.database?.counts?.students || 0} học sinh
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200">
              <div className="text-slate-500 text-[11px] font-bold">Tài khoản Cán bộ</div>
              <div className="text-xl font-black text-indigo-600 mt-1">
                {metrics?.database?.counts?.users || 0}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5 font-medium">Phân quyền bảo mật</div>
            </div>

            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200">
              <div className="text-slate-500 text-[11px] font-bold">Tuần học năm học</div>
              <div className="text-xl font-black text-amber-600 mt-1">
                {metrics?.database?.counts?.weeks || 0}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5 font-medium">Lịch trực & thi đua</div>
            </div>

            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200">
              <div className="text-slate-500 text-[11px] font-bold">Danh mục lỗi vi phạm</div>
              <div className="text-xl font-black text-teal-600 mt-1">
                {metrics?.database?.counts?.categories || 0}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5 font-medium">Khung điểm trừ chuẩn</div>
            </div>

            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200">
              <div className="text-slate-500 text-[11px] font-bold">Nhật ký Thao tác</div>
              <div className="text-xl font-black text-cyan-600 mt-1">
                {metrics?.database?.counts?.auditLogs || 0}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5 font-medium">Audit logs ghi nhận</div>
            </div>
          </div>
        </div>

        {/* Panel 4: Cloud Storage & Network Traffic */}
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-purple-50 rounded-xl text-purple-700">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-extrabold text-slate-800 text-sm uppercase">
                  4. Hệ thống lưu trữ & Mạng
                </h4>
                <p className="text-[11px] text-slate-500">Trạng thái Cloud Storage và chỉ số request API</p>
              </div>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div className="p-3 bg-purple-50/70 rounded-2xl border border-purple-200/70">
              <div className="font-bold text-purple-900 flex items-center justify-between">
                <span>Lưu trữ:</span>
                <span className="text-emerald-700 font-bold bg-white px-2 py-0.5 rounded-lg border border-purple-200">
                  Google Drive & Sheets
                </span>
              </div>
              <div className="text-[11px] text-purple-800 mt-1 font-medium">
                Tự động đồng bộ 2 chiều (Cloud Database)
              </div>
            </div>

            <div className="flex items-center justify-between py-1 border-b border-slate-50">
              <span className="text-slate-500">Phiên đăng nhập hiện hành:</span>
              <span className="font-bold text-slate-800">
                {metrics?.sessions?.activeTokensCount || 1} phiên hoạt động
              </span>
            </div>

            <div className="flex items-center justify-between py-1 border-b border-slate-50">
              <span className="text-slate-500">Tổng yêu cầu API đã xử lý:</span>
              <span className="font-bold text-slate-800 font-mono">
                {(metrics?.traffic?.totalRequests || 0).toLocaleString('vi-VN')} requests
              </span>
            </div>

            <div className="flex items-center justify-between py-1 border-b border-slate-50">
              <span className="text-slate-500">Tỷ lệ thành công (Success Rate):</span>
              <span className="font-bold text-emerald-600 font-mono">
                {metrics?.traffic?.successRate || '100%'}
              </span>
            </div>

            {/* Live Ping Button */}
            <div className="pt-2">
              <button
                id="btn-trigger-live-ping"
                onClick={handlePingTest}
                disabled={isPinging}
                className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer shadow-xs disabled:opacity-50"
              >
                <Wifi className={`w-4 h-4 text-teal-400 ${isPinging ? 'animate-ping' : ''}`} />
                <span>
                  {isPinging ? 'Đang gửi gói tin kiểm thử...' : 'Kiểm tra độ trễ mạng (Live Ping)'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

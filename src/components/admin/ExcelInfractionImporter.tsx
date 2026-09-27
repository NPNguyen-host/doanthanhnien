import React, { useState } from 'react';
import { Upload, Download, FileSpreadsheet, AlertTriangle, CheckCircle2, AlertCircle, X, ShieldCheck } from 'lucide-react';
import * as XLSX from 'xlsx';
import { ClassItem, InfractionCategory, InfractionRecord } from '../../types';
import { apiAddBulkInfractions } from '../../services/api';
import {
  isGoogleSheetsConnected,
  syncStoreToGoogleSheetsImmediately,
  clearPendingLocalChanges,
} from '../../services/googleSheetsService';

interface ExcelInfractionImporterProps {
  isOpen: boolean;
  onClose: () => void;
  token: string | null;
  isAdmin?: boolean;
  selectedWeek: number;
  classes: ClassItem[];
  categories: InfractionCategory[];
  infractions: InfractionRecord[];
  onRefreshData: (updatedStore?: any) => void;
}

interface ParsedRow {
  rowNum: number;
  rawClass: string;
  rawStudent: string;
  rawDate: string;
  rawCategory: string;
  rawNote: string;
  classId: string;
  studentName: string;
  isCollective: boolean;
  date: string;
  categoryId: string;
  categoryName: string;
  penaltyPerItem: number;
  totalPenalty: number;
  note: string;
  status: 'valid' | 'warning' | 'error';
  messages: string[];
}

export const ExcelInfractionImporter: React.FC<ExcelInfractionImporterProps> = ({
  isOpen,
  onClose,
  token,
  isAdmin = true,
  selectedWeek,
  classes,
  categories,
  infractions,
  onRefreshData,
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [parsedRows, setParsedRows] = useState<ParsedRow[]>([]);
  const [skipDuplicates, setSkipDuplicates] = useState<boolean>(true);
  const [importing, setImporting] = useState<boolean>(false);
  const [resultMsg, setResultMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  if (!isOpen) return null;

  // Helper to parse dates from Excel numbers or strings
  const parseExcelDate = (val: any): string => {
    if (!val) return new Date().toISOString().split('T')[0];
    if (typeof val === 'number') {
      const dateObj = new Date(Math.round((val - 25569) * 86400 * 1000));
      if (!isNaN(dateObj.getTime())) {
        return dateObj.toISOString().split('T')[0];
      }
    }
    const str = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    const parts = str.split(/[/.-]/);
    if (parts.length === 3) {
      if (parts[0].length === 4) {
        return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
      } else if (parts[2].length === 4) {
        return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
      }
    }
    return new Date().toISOString().split('T')[0];
  };

  // Handle File Change & Read Excel
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const uploadedFile = e.target.files?.[0];
    if (!uploadedFile) return;

    setFile(uploadedFile);
    setResultMsg(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = new Uint8Array(event.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const rows: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

        if (rows.length === 0) {
          setResultMsg({ type: 'error', text: 'File Excel không có dữ liệu' });
          setParsedRows([]);
          return;
        }

        // Detect header row vs data rows
        let startIdx = 0;
        const firstRowStr = (rows[0] || []).join(' ').toLowerCase();
        if (
          firstRowStr.includes('chidoan') ||
          firstRowStr.includes('chi đoàn') ||
          firstRowStr.includes('họ tên') ||
          firstRowStr.includes('ho_va_ten')
        ) {
          startIdx = 1;
        }

        const newParsedRows: ParsedRow[] = [];
        const seenInFile = new Set<string>();

        for (let i = startIdx; i < rows.length; i++) {
          const row = rows[i];
          if (!row || row.length === 0 || row.every((c) => c === undefined || c === null || String(c).trim() === '')) {
            continue; // Skip blank rows
          }

          const rawClass = String(row[0] || '').trim();
          const rawStudent = String(row[1] || '').trim();
          const rawDate = String(row[2] || '').trim();
          const rawCategory = String(row[3] || '').trim();
          const rawNote = String(row[4] || '').trim();

          const messages: string[] = [];
          let status: 'valid' | 'warning' | 'error' = 'valid';

          // 1. Validate Chi đoàn
          let cleanClass = rawClass.replace(/^(chi đoàn|lớp)\s+/i, '').trim();
          const matchedClass = classes.find(
            (c) => c.id.toLowerCase() === cleanClass.toLowerCase() || c.name.toLowerCase() === cleanClass.toLowerCase()
          );

          let finalClassId = '';
          if (matchedClass) {
            finalClassId = matchedClass.id;
          } else if (cleanClass) {
            finalClassId = cleanClass.toUpperCase();
            messages.push(`Lớp/Chi đoàn "${rawClass}" không có trong danh sách chuẩn (vẫn ghi nhận theo tên nhập).`);
          } else {
            status = 'error';
            messages.push('Thiếu tên Chi đoàn (Cột A)');
          }

          // 2. Validate Student or Collective
          let isCollective = false;
          let studentName = rawStudent;

          if (
            !rawStudent ||
            rawStudent.toLowerCase() === rawClass.toLowerCase() ||
            rawStudent.toLowerCase() === finalClassId.toLowerCase() ||
            rawStudent.toLowerCase().includes('tập thể') ||
            rawStudent.toLowerCase().includes('tap the')
          ) {
            isCollective = true;
            studentName = 'Tập thể Chi đoàn';
          }

          // 3. Parse Date
          const parsedDate = parseExcelDate(row[2]);

          // 4. Validate Category (Lỗi vi phạm)
          let matchedCat: InfractionCategory | undefined;
          if (rawCategory) {
            matchedCat = categories.find(
              (cat) =>
                cat.name.toLowerCase() === rawCategory.toLowerCase() ||
                cat.id.toLowerCase() === rawCategory.toLowerCase()
            );
            if (!matchedCat) {
              matchedCat = categories.find(
                (cat) =>
                  cat.name.toLowerCase().includes(rawCategory.toLowerCase()) ||
                  rawCategory.toLowerCase().includes(cat.name.toLowerCase())
              );
            }
          }

          let categoryId = 'DI_TRE';
          let categoryName = rawCategory || 'Chưa rõ lỗi';
          let penaltyPerItem = 0.25;

          if (matchedCat) {
            categoryId = matchedCat.id;
            categoryName = matchedCat.name;
            penaltyPerItem = matchedCat.penaltyPoints;
          } else if (rawCategory) {
            messages.push(`Cảnh báo: Không tìm thấy lỗi "${rawCategory}" trong quy định (tự động gán 0.25đ trừ).`);
            if (status !== 'error') status = 'warning';
          } else {
            status = 'error';
            messages.push('Thiếu Lỗi vi phạm (Cột D)');
          }

          const totalPenalty = penaltyPerItem;
          const finalNote = rawNote || (isCollective ? `Tập thể - ${categoryName}` : `${studentName} - ${categoryName}`);

          // 5. Check Duplicates (Trùng lặp)
          const dupeKey = `${finalClassId}_${studentName.toLowerCase()}_${parsedDate}_${categoryId}_${finalNote.toLowerCase()}`;
          
          // Check duplicate within the uploaded file
          if (seenInFile.has(dupeKey)) {
            if (status !== 'error') status = 'warning';
            messages.push('Trùng lặp với một dòng khác trong cùng file Excel này.');
          } else {
            seenInFile.add(dupeKey);
          }

          // Check duplicate with existing database
          const isSystemDupe = infractions.some(
            (inf) =>
              inf.week === selectedWeek &&
              inf.classId.toLowerCase() === finalClassId.toLowerCase() &&
              inf.studentName.toLowerCase() === studentName.toLowerCase() &&
              inf.date === parsedDate &&
              inf.categoryId === categoryId
          );

          if (isSystemDupe) {
            if (status !== 'error') status = 'warning';
            messages.push('Phát hiện lượt vi phạm đã tồn tại trên hệ thống trong Tuần ' + selectedWeek);
          }

          newParsedRows.push({
            rowNum: i + 1,
            rawClass,
            rawStudent,
            rawDate,
            rawCategory,
            rawNote,
            classId: finalClassId,
            studentName,
            isCollective,
            date: parsedDate,
            categoryId,
            categoryName,
            penaltyPerItem,
            totalPenalty,
            note: finalNote,
            status,
            messages,
          });
        }

        setParsedRows(newParsedRows);
      } catch (err: any) {
        console.error('Excel parse error:', err);
        setResultMsg({ type: 'error', text: 'Không thể đọc file Excel. Vui lòng kiểm tra định dạng file.' });
      }
    };

    reader.readAsArrayBuffer(uploadedFile);
  };

  // Download Sample Template
  const downloadTemplate = () => {
    const templateData = [
      {
        CHIDOAN: '10A1',
        HO_VA_TEN: 'Nguyễn Văn A',
        NGAY_VI_PHAM: new Date().toISOString().split('T')[0],
        NOI_DUNG_VI_PHAM: 'Đi trễ',
        GHI_CHU: 'Đi trễ tiết 1 (15 phút)',
      },
      {
        CHIDOAN: '10A1',
        HO_VA_TEN: '10A1',
        NGAY_VI_PHAM: new Date().toISOString().split('T')[0],
        NOI_DUNG_VI_PHAM: 'Không vệ sinh lớp',
        GHI_CHU: 'Tập thể không quét dọn phòng học',
      },
      {
        CHIDOAN: '11B2',
        HO_VA_TEN: 'Lê Thị B',
        NGAY_VI_PHAM: new Date().toISOString().split('T')[0],
        NOI_DUNG_VI_PHAM: 'Không mang bảng tên',
        GHI_CHU: 'Quên bảng tên',
      },
    ];

    const worksheet = XLSX.utils.json_to_sheet(templateData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'MAU_NHAP_VI_PHAM');
    XLSX.writeFile(workbook, 'Mau_Nhap_Vi_Pham_Chi_Doan.xlsx');
  };

  // Perform Bulk Import
  const handleImport = async () => {
    if (!token) return;

    if (!isAdmin) {
      setResultMsg({
        type: 'error',
        text: 'Chỉ tài khoản Quản trị viên (Admin) mới có quyền nhập vi phạm từ file Excel.',
      });
      return;
    }

    const rowsToImport = parsedRows.filter((r) => {
      if (r.status === 'error') return false;
      if (r.status === 'warning' && skipDuplicates && r.messages.some((m) => m.includes('Trùng lặp') || m.includes('tồn tại'))) {
        return false;
      }
      return true;
    });

    if (rowsToImport.length === 0) {
      setResultMsg({ type: 'error', text: 'Không có dữ liệu hợp lệ để nhập vào hệ thống.' });
      return;
    }

    setImporting(true);
    setResultMsg(null);

    try {
      const recordsToSubmit: Omit<InfractionRecord, 'id' | 'createdAt'>[] = rowsToImport.map((r) => ({
        week: selectedWeek,
        date: r.date,
        classId: r.classId,
        studentName: r.studentName,
        isCollective: r.isCollective,
        categoryId: r.categoryId,
        categoryName: r.categoryName,
        quantity: 1, // Default quantity = 1 as requested
        penaltyPerItem: r.penaltyPerItem,
        totalPenalty: r.totalPenalty,
        note: r.note,
      }));

      const updatedStore = await apiAddBulkInfractions(recordsToSubmit, token);

      if (isGoogleSheetsConnected()) {
        const syncRes = await syncStoreToGoogleSheetsImmediately(updatedStore);
        if (!syncRes || !syncRes.success) {
          setResultMsg({
            type: 'error',
            text: `Đã ghi nhận nội bộ nhưng không thể đồng bộ lên Supabase (${syncRes?.message || 'Lỗi kết nối'}). Hộp thoại không đóng để bảo toàn dữ liệu!`,
          });
          setImporting(false);
          return;
        }
        clearPendingLocalChanges();
      } else {
        clearPendingLocalChanges();
      }

      onRefreshData(updatedStore);

      setResultMsg({
        type: 'success',
        text: `Đã nhập thành công ${rowsToImport.length} lượt vi phạm vào Sổ Vi Phạm Tuần ${selectedWeek} và lưu Supabase thành công!`,
      });

      setTimeout(() => {
        onClose();
      }, 1500);
    } catch (err: any) {
      setResultMsg({ type: 'error', text: err.message || 'Lỗi khi nhập dữ liệu từ Excel' });
    } finally {
      setImporting(false);
    }
  };

  const validCount = parsedRows.filter((r) => r.status === 'valid').length;
  const warningCount = parsedRows.filter((r) => r.status === 'warning').length;
  const errorCount = parsedRows.filter((r) => r.status === 'error').length;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl shadow-xl border border-blue-100 w-full max-w-5xl overflow-hidden my-8 animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="bg-[#00386E] text-white px-6 py-4 flex items-center justify-between border-b border-blue-900">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-white/10 rounded-xl">
              <FileSpreadsheet className="w-6 h-6 text-emerald-300" />
            </div>
            <div>
              <h3 className="font-extrabold text-lg text-white">NHẬP VI PHẠM TỪ FILE EXCEL (TUẦN {selectedWeek})</h3>
              <p className="text-xs text-blue-100">Tải file Excel lên để rà soát và ghi nhận lượt vi phạm hàng loạt</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 text-blue-200 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
          {!isAdmin && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
              <span>
                Tính năng này chỉ dành riêng cho tài khoản <strong>Quản trị viên (Admin)</strong>. Bạn chỉ có thể xem hoặc tải file mẫu.
              </span>
            </div>
          )}

          {/* Result Alert */}
          {resultMsg && (
            <div
              className={`p-4 rounded-2xl text-xs font-semibold flex items-center gap-2 ${
                resultMsg.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-red-50 text-red-800 border border-red-200'
              }`}
            >
              {resultMsg.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
              )}
              <span>{resultMsg.text}</span>
            </div>
          )}

          {/* Action box: Upload or Download Template */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Download Template Box */}
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 flex flex-col justify-between">
              <div>
                <h4 className="text-xs font-bold text-slate-800 flex items-center gap-2 mb-1">
                  <Download className="w-4 h-4 text-[#00529C]" />
                  <span>1. File Excel mẫu chuẩn</span>
                </h4>
                <p className="text-[11px] text-slate-500 mb-3">
                  Cấu trúc 5 cột: <strong>CHIDOAN | HO_VA_TEN | NGAY_VI_PHAM | NOI_DUNG_VI_PHAM | GHI_CHU</strong>
                </p>
              </div>
              <button
                onClick={downloadTemplate}
                className="w-full bg-white hover:bg-slate-100 text-[#00529C] border border-[#00529C]/30 text-xs font-bold py-2 px-3 rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Tải File Mẫu Excel (.xlsx)</span>
              </button>
            </div>

            {/* Upload File Box */}
            <div className="md:col-span-2 bg-blue-50/50 p-4 rounded-2xl border border-blue-200/60 flex flex-col justify-between">
              <div>
                <h4 className="text-xs font-bold text-blue-900 flex items-center gap-2 mb-1">
                  <Upload className="w-4 h-4 text-[#00529C]" />
                  <span>2. Chọn file Excel để tải lên</span>
                </h4>
                <p className="text-[11px] text-blue-700 mb-3">
                  Chọn file <code>.xlsx</code> hoặc <code>.xls</code> từ máy tính của bạn
                </p>
              </div>

              <div className="relative">
                <input
                  type="file"
                  accept=".xlsx, .xls"
                  onChange={handleFileChange}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
                <div className="w-full bg-white border border-blue-300 hover:border-[#00529C] text-slate-700 text-xs font-semibold py-2 px-4 rounded-xl flex items-center justify-center gap-2 transition-all shadow-2xs">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                  <span>{file ? file.name : 'Nhấp vào đây để chọn file Excel...'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Parsed Results Overview */}
          {parsedRows.length > 0 && (
            <div className="space-y-4">
              {/* Summary Stats */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
                <div className="flex items-center gap-4 text-xs font-bold">
                  <span className="text-slate-700">Tổng cộng: <strong>{parsedRows.length} dòng</strong></span>
                  <span className="text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-lg border border-emerald-200">
                    🟢 {validCount} hợp lệ
                  </span>
                  <span className="text-amber-800 bg-amber-100 px-2.5 py-1 rounded-lg border border-amber-200">
                    ⚠️ {warningCount} cảnh báo / trùng
                  </span>
                  <span className="text-red-800 bg-red-100 px-2.5 py-1 rounded-lg border border-red-200">
                    🔴 {errorCount} lỗi dữ liệu
                  </span>
                </div>

                <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700 bg-white px-3 py-1.5 rounded-xl border border-slate-200">
                  <input
                    type="checkbox"
                    checked={skipDuplicates}
                    onChange={(e) => setSkipDuplicates(e.target.checked)}
                    className="w-4 h-4 accent-[#00529C] rounded cursor-pointer"
                  />
                  <span>Tự động bỏ qua các lượt vi phạm trùng lặp</span>
                </label>
              </div>

              {/* Table of Parsed Rows */}
              <div className="border border-slate-200 rounded-2xl overflow-hidden max-h-80 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 sticky top-0 font-bold text-slate-700 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3 w-10 text-center">#</th>
                      <th className="py-2.5 px-3">Chi đoàn</th>
                      <th className="py-2.5 px-3">Họ tên Học sinh</th>
                      <th className="py-2.5 px-3">Ngày</th>
                      <th className="py-2.5 px-3">Lỗi vi phạm</th>
                      <th className="py-2.5 px-3">Ghi chú</th>
                      <th className="py-2.5 px-3">Trạng thái / Rà soát</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 font-medium text-slate-800">
                    {parsedRows.map((r, idx) => (
                      <tr
                        key={idx}
                        className={`hover:bg-slate-50 transition-colors ${
                          r.status === 'error'
                            ? 'bg-red-50/60'
                            : r.status === 'warning'
                            ? 'bg-amber-50/60'
                            : ''
                        }`}
                      >
                        <td className="py-2.5 px-3 text-center text-slate-400 font-mono">{r.rowNum}</td>
                        <td className="py-2.5 px-3 font-bold text-[#00529C] font-mono">{r.classId || r.rawClass}</td>
                        <td className="py-2.5 px-3">
                          {r.isCollective ? (
                            <span className="px-2 py-0.5 bg-amber-100 text-amber-900 rounded text-[10px] font-bold border border-amber-200">
                              Tập thể Chi đoàn
                            </span>
                          ) : (
                            <span className="font-semibold text-slate-900">{r.studentName || r.rawStudent}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-600">{r.date}</td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">{r.categoryName}</td>
                        <td className="py-2.5 px-3 text-slate-500 italic max-w-xs truncate">{r.note}</td>
                        <td className="py-2.5 px-3">
                          {r.status === 'valid' && (
                            <span className="inline-flex items-center gap-1 text-emerald-700 text-[11px] font-bold">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Hợp lệ
                            </span>
                          )}
                          {r.status === 'warning' && (
                            <div className="text-amber-800 text-[11px] font-bold space-y-0.5">
                              <div className="flex items-center gap-1">
                                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                <span>Cảnh báo trùng / Cần xem xét</span>
                              </div>
                              {r.messages.map((m, mi) => (
                                <p key={mi} className="text-[10px] text-amber-900 font-normal">
                                  • {m}
                                </p>
                              ))}
                            </div>
                          )}
                          {r.status === 'error' && (
                            <div className="text-red-800 text-[11px] font-bold space-y-0.5">
                              <div className="flex items-center gap-1">
                                <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                                <span>Lỗi dữ liệu</span>
                              </div>
                              {r.messages.map((m, mi) => (
                                <p key={mi} className="text-[10px] text-red-700 font-normal">
                                  • {m}
                                </p>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="bg-slate-50 px-6 py-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={onClose}
            className="px-5 py-2.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs rounded-xl cursor-pointer transition-colors"
          >
            Hủy Bỏ
          </button>

          <button
            onClick={handleImport}
            disabled={!isAdmin || importing || parsedRows.length === 0 || (validCount === 0 && warningCount === 0)}
            className="px-6 py-2.5 bg-[#00529C] hover:bg-[#003E78] text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>
              {importing
                ? 'Đang nhập...'
                : `Xác Nhận Nhập ${
                    skipDuplicates
                      ? validCount + (skipDuplicates ? 0 : warningCount)
                      : validCount + warningCount
                  } Lượt Vi Phạm`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import {
  ShieldAlert,
  Plus,
  Trash2,
  Edit2,
  CheckCircle2,
  AlertCircle,
  FileText,
  X,
  Search,
} from 'lucide-react';
import { InfractionCategory } from '../../types';
import { apiSaveCategory, apiDeleteCategory } from '../../services/api';
import { MASTER_RULES } from '../../data/initialData';

interface AdminCategoriesManagerProps {
  token: string;
  categories: InfractionCategory[];
  onRefreshData: (updatedStore?: any) => void;
}

export const AdminCategoriesManager: React.FC<AdminCategoriesManagerProps> = ({
  token,
  categories,
  onRefreshData,
}) => {
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Category Form state
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catCode, setCatCode] = useState('');
  const [catName, setCatName] = useState('');
  const [catPenalty, setCatPenalty] = useState<number | string>(-1);

  const handleStartEditCategory = (cat: InfractionCategory) => {
    setEditingCatId(cat.id);
    setCatCode(cat.code || '');
    setCatName(cat.name);
    setCatPenalty(-Math.abs(cat.penaltyPoints));
  };

  const handleCancelEditCategory = () => {
    setEditingCatId(null);
    setCatCode('');
    setCatName('');
    setCatPenalty(-1);
  };

  const handleSelectRuleCode = (code: string) => {
    setCatCode(code);
    const matched = MASTER_RULES.find((r) => r.code === code);
    if (matched) {
      setCatName(matched.detail);
      if (code.startsWith('VP 1.') || code.startsWith('VP1.')) setCatPenalty(-1);
      else if (code.startsWith('VP 2.') || code.startsWith('VP2.')) setCatPenalty(-2);
      else if (code.startsWith('VP 3.') || code.startsWith('VP3.')) setCatPenalty(-3);
      else if (code.startsWith('VP 4.') || code.startsWith('VP4.')) setCatPenalty(-4);
      else if (code.startsWith('VP 5.') || code.startsWith('VP5.')) setCatPenalty(-5);
      else if (code.startsWith('VP 20.') || code.startsWith('VP20.')) setCatPenalty(-20);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      const numVal = typeof catPenalty === 'string' ? parseFloat(catPenalty) : catPenalty;
      const penaltyPoints = Math.abs(isNaN(numVal) ? 0 : numVal);

      const codeTrimmed = catCode.trim();
      const id =
        editingCatId ||
        (codeTrimmed ? 'CAT_' + codeTrimmed.replace(/[^a-zA-Z0-9]/g, '_') : 'VP_' + Date.now().toString().slice(-4));

      const catItem: InfractionCategory = {
        id,
        code: codeTrimmed,
        name: catName.trim(),
        penaltyPoints,
        type: 'rule_violation',
      };
      const updated = await apiSaveCategory(catItem, token);
      onRefreshData(updated);
      setMsg({ type: 'success', text: `Đã lưu danh mục vi phạm "${catItem.name}" thành công!` });
      handleCancelEditCategory();
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Không thể lưu danh mục' });
    }
  };

  const handleDeleteCategory = async (id: string, name: string) => {
    if (!window.confirm(`Xác nhận xóa loại lỗi vi phạm "${name}"?`)) return;
    try {
      const updated = await apiDeleteCategory(id, token);
      onRefreshData(updated);
      setMsg({ type: 'success', text: `Đã xóa danh mục vi phạm "${name}" thành công!` });
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Không thể xóa danh mục' });
    }
  };

  const filteredCategories = categories.filter((c) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      c.name.toLowerCase().includes(q) ||
      (c.code && c.code.toLowerCase().includes(q)) ||
      c.id.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {msg && (
        <div
          className={`p-4 rounded-2xl text-xs font-semibold flex items-center gap-2 ${
            msg.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-red-50 text-red-800 border border-red-200'
          }`}
        >
          {msg.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          )}
          <span>{msg.text}</span>
        </div>
      )}

      {/* Add / Edit Category Form */}
      <div className="bg-white p-6 rounded-3xl shadow-xs border border-blue-100">
        <h3 className="text-slate-900 text-sm font-bold mb-4 flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 text-amber-500" />
          <span>
            {editingCatId
              ? `CHỈNH SỬA LOẠI LỖI VI PHẠM: ${editingCatId}`
              : 'THÊM LOẠI LỖI VI PHẠM & ĐIỂM TRỪ MỚI'}
          </span>
        </h3>

        <form onSubmit={handleSaveCategory} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-5">
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Mã lỗi (VD: VP 1.1, VP 2.1)
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  placeholder="VP 1.1"
                  value={catCode}
                  onChange={(e) => setCatCode(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold font-mono text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
                />
                <select
                  aria-label="Chọn từ quy chế chuẩn"
                  value=""
                  onChange={(e) => handleSelectRuleCode(e.target.value)}
                  className="bg-slate-100 border border-slate-300 rounded-xl px-2 text-xs font-bold text-slate-700 hover:bg-slate-200 cursor-pointer shrink-0"
                  title="Chọn nhanh từ quy định nề nếp"
                >
                  <option value="">Chọn từ mẫu...</option>
                  {MASTER_RULES.slice(0, 30).map((r) => (
                    <option key={r.code} value={r.code}>
                      {r.code} - {r.detail.slice(0, 30)}...
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="md:col-span-5">
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Tên chi tiết hành vi vi phạm
              </label>
              <input
                type="text"
                required
                placeholder="VD: Không mặc đồng phục, Đi trễ..."
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Điểm trừ / 1 lượt
              </label>
              <input
                type="number"
                step="0.1"
                required
                placeholder="-1"
                value={catPenalty}
                onChange={(e) => setCatPenalty(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-black font-mono text-red-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            {editingCatId && (
              <button
                type="button"
                onClick={handleCancelEditCategory}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
              >
                Hủy chỉnh sửa
              </button>
            )}
            <button
              type="submit"
              className="px-5 py-2.5 bg-[#00529C] hover:bg-[#003E78] text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer flex items-center gap-1.5 transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>{editingCatId ? 'Cập nhật loại lỗi' : 'Thêm vào danh mục'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Categories Table */}
      <div className="bg-white rounded-3xl shadow-xs border border-blue-100 overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="font-bold text-xs uppercase text-slate-700 tracking-wider flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#00529C]" />
              <span>DANH MỤC LỖI & MỨC ĐIỂM TRỪ HIỆN HÀNH</span>
            </h4>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Tổng số: <strong>{categories.length}</strong> quy định lỗi đã thiết lập
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Tìm mã hoặc tên lỗi..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-50 text-xs pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#00529C]"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4 w-12 text-center">STT</th>
                <th className="py-3 px-4 w-28">Mã quy chế</th>
                <th className="py-3 px-4">Tên lỗi / Nội dung quy định</th>
                <th className="py-3 px-4 w-32 text-center">Điểm trừ / lượt</th>
                <th className="py-3 px-4 w-24 text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {filteredCategories.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400 italic">
                    Không tìm thấy danh mục lỗi phù hợp
                  </td>
                </tr>
              ) : (
                filteredCategories.map((cat, idx) => (
                  <tr key={cat.id} className="hover:bg-blue-50/40 transition-colors">
                    <td className="py-3 px-4 text-center font-mono text-slate-400">{idx + 1}</td>
                    <td className="py-3 px-4 font-mono font-bold text-blue-900">
                      {cat.code || cat.id}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900">{cat.name}</td>
                    <td className="py-3 px-4 text-center">
                      <span className="px-2.5 py-1 rounded-md text-xs font-black font-mono bg-red-50 text-red-700 border border-red-200">
                        -{Math.abs(cat.penaltyPoints)}đ
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          onClick={() => handleStartEditCategory(cat)}
                          title="Sửa"
                          className="p-1.5 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-lg cursor-pointer transition-colors"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteCategory(cat.id, cat.name)}
                          title="Xóa"
                          className="p-1.5 text-red-600 hover:text-red-800 hover:bg-red-50 rounded-lg cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

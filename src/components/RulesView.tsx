import React, { useState, useMemo } from 'react';
import { Layers, ShieldAlert, Award, Flag, CheckCircle2, Search } from 'lucide-react';
import { InfractionCategory, RuleConfig } from '../types';
import { MASTER_RULES, MasterRule } from '../data/initialData';

interface RulesViewProps {
  categories: InfractionCategory[];
  ruleConfig: RuleConfig;
}

const normalizeCode = (code?: string): string => {
  if (!code) return '';
  return code.replace(/\s+/g, '').toUpperCase();
};

export const RulesView: React.FC<RulesViewProps> = ({ categories, ruleConfig }) => {
  const [searchTerm, setSearchTerm] = useState('');

  // Group categories under fixed master rules
  const ruleGroups = useMemo(() => {
    // Master rules list copy
    const result: { rule: MasterRule; items: InfractionCategory[] }[] = MASTER_RULES.map((rule) => ({
      rule,
      items: [],
    }));

    // Create lookup map of master rule normalized code -> index in result
    const codeToIndex = new Map<string, number>();
    MASTER_RULES.forEach((r, idx) => {
      codeToIndex.set(normalizeCode(r.code), idx);
    });

    const unassignedItems: InfractionCategory[] = [];

    // Assign categories to their matching master rule
    categories.forEach((cat) => {
      const norm = normalizeCode(cat.code);
      if (norm && codeToIndex.has(norm)) {
        const idx = codeToIndex.get(norm)!;
        result[idx].items.push(cat);
      } else {
        unassignedItems.push(cat);
      }
    });

    // If there are unassigned categories (e.g. Vắng CP, Nhắc nhở)
    if (unassignedItems.length > 0) {
      result.push({
        rule: {
          tt: MASTER_RULES.length + 1,
          code: '-',
          detail: 'Thông tin / Điểm danh / Nhắc nhở chung',
        },
        items: unassignedItems,
      });
    }

    return result;
  }, [categories]);

  // Filter groups based on search term
  const filteredGroups = useMemo(() => {
    if (!searchTerm.trim()) return ruleGroups;
    const term = searchTerm.toLowerCase().trim();

    return ruleGroups
      .map((group) => {
        const ruleMatches =
          group.rule.code.toLowerCase().includes(term) ||
          group.rule.detail.toLowerCase().includes(term);

        if (ruleMatches) {
          return group;
        }

        const matchingItems = group.items.filter(
          (item) => item.name.toLowerCase().includes(term)
        );

        if (matchingItems.length > 0) {
          return {
            ...group,
            items: matchingItems,
          };
        }

        return null;
      })
      .filter((g): g is { rule: MasterRule; items: InfractionCategory[] } => g !== null);
  }, [ruleGroups, searchTerm]);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Overview Banner */}
      <div className="bg-[#00386E] text-white p-3 rounded-3xl shadow-sm border border-blue-900">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-white/15 rounded-2xl border border-white/20">
            <Layers className="w-8 h-8 text-amber-300" />
          </div>
          <div>
            <h2 className="text-2xl font-extrabold text-white tracking-tight uppercase">
              QUY ĐỊNH THI ĐUA & THANG ĐIỂM TRỪ
            </h2>
          </div>
        </div>
      </div>

      {/* Rules Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Rule Card 1: Score Formula */}
        <div className="bg-white p-6 rounded-3xl shadow-xs border border-blue-100 space-y-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#00529C] flex items-center justify-center font-bold mx-auto">
            <Award className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-blue-900 text-center justify-center">THANG ĐIỂM & CÔNG THỨC</h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Mỗi lớp bắt đầu tuần học với <strong className="text-[#00529C]">20 điểm chuẩn sổ trực (9 buổi)</strong>.
          </p>
          <div className="bg-blue-50/50 p-3 rounded-2xl border border-blue-100 font-mono text-xs space-y-1 text-slate-800">
            <div>• Điểm sổ trực = (180 điểm - Tổng điểm trừ)/9</div>
            <div>• Điểm SĐB = Nhập từ sổ đầu bài (SĐB)</div>
            <div className="font-bold text-[#00529C] pt-1 border-t border-blue-200">
              • Điểm TB = (Điểm SĐB + Điểm sổ trực) / 2
            </div>
          </div>
        </div>

        {/* Rule Card 2: Flag Awarding */}
        <div className="bg-white p-6 rounded-3xl shadow-xs border border-blue-100 space-y-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-800 flex items-center justify-center font-bold mx-auto">
            <Flag className="w-5 h-5 text-amber-600 fill-amber-600" />
          </div>
          <h3 className="text-base font-bold text-orange-900 text-center justify-center">XÉT TRAO CỜ LUÂN LƯU</h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Hàng tuần Ban Giám hiệu xét trao cờ luân lưu cho lớp hạng Nhất mỗi nhóm:
          </p>
          <ul className="text-xs text-slate-700 space-y-1.5 pl-4 list-disc">
            <li>Lớp hạng Nhất <strong className="text-[#00529C]">nhóm I</strong> nhận Cờ luân lưu T1.</li>
            <li>Lớp hạng Nhất <strong className="text-blue-800">nhóm II</strong> nhận Cờ luân lưu T2.</li>
            <li>Nếu có đồng hạng: Xét chọn lớp nhận cờ theo "Quy tắc đồng hạng".</li>
          </ul>
        </div>

        {/* Rule Card 3: Tie-Breaker Rule */}
        <div className="bg-white p-6 rounded-3xl shadow-xs border border-blue-100 space-y-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-800 flex items-center justify-center font-bold mx-auto">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          </div>
          <h3 className="text-base font-bold text-green-900 text-center justify-center">QUY TẮC ĐỒNG HẠNG</h3>
          <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl text-xs text-slate-800 font-medium leading-relaxed whitespace-pre-line space-y-1">
            {ruleConfig.tieBreakerText}
          </div>
          <p className="text-[11px] text-slate-500 italic">
            Quy tắc này đảm bảo tính công bằng và minh bạch khi xét duyệt cờ luân lưu hàng tuần.
          </p>
        </div>
      </div>

      {/* Categories Table (DATA2 & DATA3) */}
      <div className="bg-white rounded-3xl shadow-xs border border-blue-100 overflow-hidden">
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <h3 className="text-blue-900 text-sm font-bold flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-600" />
            <span>DANH MỤC LỖI VI PHẠM & ĐIỂM TRỪ QUY ĐỊNH</span>
          </h3>

          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              placeholder="Tìm mã lỗi, quy định hoặc tên vi phạm..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-[#f5f5f0] border border-[#e5e5df] rounded-xl pl-8 pr-3 py-1.5 text-xs text-[#2d2d2a] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#f5f5f0] text-stone-800 font-bold uppercase tracking-wider border-b border-[#d5d5cd]">
                <th className="py-3 px-3 w-12 text-center border-r border-[#e5e5df]">TT</th>
                <th className="py-3 px-3 w-28 text-center border-r border-[#e5e5df]">MÃ LỖI</th>
                <th className="py-3 px-3 w-2/5 border-r border-[#e5e5df] text-center justify-center">NỘI DUNG CHI TIẾT QUY ĐỊNH</th>
                <th className="py-3 px-3 border-r border-[#e5e5df] text-center justify-center">NỘI DUNG VI PHẠM</th>
                <th className="py-3 px-3 text-right w-36 font-bold text-red-600 text-center justify-center">ĐIỂM TRỪ / LƯỢT</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5e5df] font-medium text-[#2d2d2a]">
              {filteredGroups.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-stone-500 italic">
                    Không tìm thấy quy định phù hợp với từ khóa "{searchTerm}"
                  </td>
                </tr>
              ) : (
                filteredGroups.map(({ rule, items }) => {
                  const rowCount = items.length > 0 ? items.length : 1;

                  if (items.length === 0) {
                    return (
                      <tr key={rule.code} className="hover:bg-[#fcfcf9] transition-colors border-b border-[#e5e5df]">
                        <td className="py-3 px-3 text-center justify-center font-bold text-stone-500 border-r border-[#e5e5df] bg-white">
                          {rule.tt}
                        </td>
                        <td className="py-3 px-3 text-center justify-center font-mono font-bold text-stone-800 border-r border-[#e5e5df] bg-[#f5f5f0]/40 whitespace-nowrap">
                          {rule.code}
                        </td>
                        <td className="py-3 px-3 text-stone-700 font-medium border-r border-[#e5e5df] bg-white leading-relaxed justify-center">
                          {rule.detail}
                        </td>
                        <td className="py-3 px-3 text-stone-400 italic border-r border-[#e5e5df]">
                          (Chưa có nội dung vi phạm cụ thể)
                        </td>
                        <td className="py-3 px-3 text-center justify-center font-mono text-stone-400">
                          -
                        </td>
                      </tr>
                    );
                  }

                  return items.map((cat, itemIdx) => {
                    const points = cat.penaltyPoints;
                    const penaltyStr = points > 0 ? `-${points}` : '0';

                    return (
                      <tr key={cat.id || `${rule.code}_${itemIdx}`} className="hover:bg-[#fcfcf9] transition-colors border-b border-[#e5e5df]">
                        {itemIdx === 0 && (
                          <>
                            <td
                              rowSpan={rowCount}
                              className="py-3 px-3 text-center justify-center font-bold text-stone-500 border-r border-[#e5e5df] align-top bg-white"
                            >
                              {rule.tt}
                            </td>
                            <td
                              rowSpan={rowCount}
                              className="py-3 px-3 text-center font-mono font-bold text-stone-800 border-r border-[#e5e5df] align-top bg-[#f5f5f0]/40 whitespace-nowrap"
                            >
                              <span className="inline-block px-2 py-0.5 rounded font-mono font-bold bg-[#f5f5f0] text-stone-800 border border-stone-200">
                                {rule.code}
                              </span>
                            </td>
                            <td
                              rowSpan={rowCount}
                              className="py-3 px-3 font-semibold text-stone-800 border-r border-[#e5e5df] align-top bg-white leading-relaxed"
                            >
                              {rule.detail}
                            </td>
                          </>
                        )}
                        <td className="py-3 px-3 font-bold text-[#1a1a1a] border-r border-[#e5e5df]">
                          {cat.name}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-red-600 text-sm">
                          {penaltyStr}
                        </td>
                      </tr>
                    );
                  });
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

import { ClassItem, InfractionRecord, SDBScore, ClassWeeklySummary, GroupType } from '../types';

export function normalizeClassGroup(group?: string): GroupType {
  const clean = (group || '').trim().toLowerCase();
  if (
    clean === 'nhóm ii' ||
    clean === 'nhom ii' ||
    clean === 'nhóm 2' ||
    clean === 'nhom 2' ||
    clean === 'ii' ||
    clean === '2'
  ) {
    return 'Nhóm II';
  }
  return 'Nhóm I';
}

export function calculateWeeklySummaries(
  weekNumber: number,
  classes: ClassItem[],
  sdbScores: SDBScore[],
  infractions: InfractionRecord[]
): ClassWeeklySummary[] {
  const weekInfractions = infractions.filter((inf) => inf.week === weekNumber);
  const weekSDBScores = sdbScores.filter((sdb) => sdb.week === weekNumber);

  const rawSummaries = classes.map((cls) => {
    const clsInfractions = weekInfractions.filter((inf) => inf.classId === cls.id);
    const clsSDB = weekSDBScores.find((sdb) => sdb.classId === cls.id);

    const sdbScore = clsSDB ? Number(clsSDB.score) : 20.0;

    // Calculate total penalty points
    const totalPenalty = clsInfractions.reduce((sum, inf) => sum + (inf.totalPenalty || 0), 0);
    // Điểm Sổ Trực = (180 điểm - Tổng điểm trừ VP)/9
    const dutyScore = Math.max(0, Math.min(20, Math.round(((180 - totalPenalty) / 9) * 1000) / 1000));

    // Calculate average score rounded to 3 decimal places
    const avgScore = Math.round(((sdbScore + dutyScore) / 2) * 1000) / 1000;

    // Count absents & lates
    let absentPCount = 0;
    let absentKCount = 0;
    let lateCount = 0;
    let totalInfractionCount = 0;

    // Nhóm vi phạm theo nội dung vi phạm và cộng dồn số lần: "nội dung vi phạm x số lần"
    const infGroupMap = new Map<string, { displayName: string; totalQty: number }>();

    clsInfractions.forEach((inf) => {
      totalInfractionCount += inf.quantity;
      const catId = (inf.categoryId || '').toUpperCase();
      const catName = (inf.categoryName || '').toLowerCase();

      const isAbsentP = catId === 'VANG_CP' || catName.includes('vắng cp') || catName.includes('vắng có phép');
      const isAbsentK = catId === 'VANG_KP' || catName.includes('vắng kp') || catName.includes('vắng không phép');
      const isLate = catId === 'DI_TRE' || catName.includes('đi trễ');

      if (isAbsentP) {
        absentPCount += inf.quantity;
      } else if (isAbsentK) {
        absentKCount += inf.quantity;
      } else if (isLate) {
        lateCount += inf.quantity;
      }

      // Không hiển thị "Vắng CP" và "Vắng KP" trong cột tóm tắt lỗi vi phạm
      if (!isAbsentP && !isAbsentK) {
        const rawName = (inf.categoryName || 'Vi phạm khác').trim();
        const key = rawName.toLowerCase();
        const qty = Number(inf.quantity) || 1;
        const existing = infGroupMap.get(key);
        if (existing) {
          existing.totalQty += qty;
        } else {
          infGroupMap.set(key, { displayName: rawName, totalQty: qty });
        }
      }
    });

    const infParts: string[] = [];
    infGroupMap.forEach(({ displayName, totalQty }) => {
      infParts.push(`${displayName} x${totalQty}`);
    });

    const infractionSummaryText = infParts.length > 0 ? infParts.join('; ') : 'Không có vi phạm';

    return {
      classId: cls.id,
      className: cls.name,
      group: normalizeClassGroup(cls.group),
      grade: cls.grade,
      sdbScore,
      dutyScore,
      avgScore,
      rank: 0,
      awardCode: 'F1' as 'T1' | 'T2' | 'F1' | 'F2',
      hasFlag: false,
      absentPCount,
      absentKCount,
      lateCount,
      totalInfractionCount,
      infractionSummaryText,
    };
  });

  // Helper to sort and rank a subgroup of classes
  const processGroup = (groupSummaries: ClassWeeklySummary[], groupAwardPrefix: 'T1' | 'T2', defaultCode: 'F1' | 'F2') => {
    if (groupSummaries.length === 0) return [];

    // Sort descending by avgScore, then ascending by total absents (absentP + absentK), then by className
    const sorted = [...groupSummaries].sort((a, b) => {
      if (Math.abs(b.avgScore - a.avgScore) > 0.0001) {
        return b.avgScore - a.avgScore;
      }
      const totalAbsentA = a.absentPCount + a.absentKCount;
      const totalAbsentB = b.absentPCount + b.absentKCount;
      if (totalAbsentA !== totalAbsentB) {
        return totalAbsentA - totalAbsentB; // Less absents is better
      }
      return a.className.localeCompare(b.className);
    });

    // Assign ranks handling ties
    for (let i = 0; i < sorted.length; i++) {
      if (i > 0) {
        const prev = sorted[i - 1];
        const curr = sorted[i];
        if (
          Math.abs(prev.avgScore - curr.avgScore) < 0.0001 &&
          prev.absentPCount + prev.absentKCount === curr.absentPCount + curr.absentKCount
        ) {
          curr.rank = prev.rank;
        } else {
          curr.rank = i + 1;
        }
      } else {
        sorted[0].rank = 1;
      }

      sorted[i].awardCode = defaultCode;
      sorted[i].hasFlag = false;
    }

    // Tie-breaker & Flag awarding logic:
    // 1. Find top average score in this group
    const maxScore = sorted[0].avgScore;
    const topScoreClasses = sorted.filter((s) => Math.abs(s.avgScore - maxScore) < 0.0001);

    if (topScoreClasses.length === 1) {
      // Single class with top score -> award flag
      topScoreClasses[0].hasFlag = true;
      topScoreClasses[0].awardCode = groupAwardPrefix;
    } else if (topScoreClasses.length > 1) {
      // Multiple classes tied for top score -> check tie-breaker rule 1: least total absents
      const minAbsents = Math.min(...topScoreClasses.map((s) => s.absentPCount + s.absentKCount));
      const topAbsentTiedClasses = topScoreClasses.filter(
        (s) => s.absentPCount + s.absentKCount === minAbsents
      );

      // Check tie-breaker rule 2:
      // - Nếu có 1 hoặc 2 lớp có số lượt vắng ít nhất -> Trao cờ cho 1 hoặc 2 lớp đó (tối đa 2 cờ luân lưu ở mỗi nhóm).
      // - Nếu có TRÊN 2 LỚP (tức từ 3 lớp trở lên) đồng điểm và đồng số lượt vắng trong cùng một nhóm -> KHÔNG trao cờ thi đua cho nhóm đó ở tuần đó.
      if (topAbsentTiedClasses.length <= 2) {
        topAbsentTiedClasses.forEach((cls) => {
          cls.hasFlag = true;
          cls.awardCode = groupAwardPrefix;
        });
      } else {
        // Có trên 2 lớp (>= 3 lớp) đồng điểm và đồng lượt vắng -> KHÔNG trao cờ thi đua cho nhóm này ở tuần này
        sorted.forEach((cls) => {
          cls.hasFlag = false;
          cls.awardCode = defaultCode;
        });
      }
    }

    return sorted;
  };

  const group1 = processGroup(
    rawSummaries.filter((s) => normalizeClassGroup(s.group) === 'Nhóm I'),
    'T1',
    'F1'
  );
  const group2 = processGroup(
    rawSummaries.filter((s) => normalizeClassGroup(s.group) === 'Nhóm II'),
    'T2',
    'F2'
  );

  return [...group1, ...group2];
}

export function generateReportStats(summaries: ClassWeeklySummary[]) {
  if (!summaries || summaries.length === 0) {
    return {
      mostAbsentClassText: 'Không có',
      leastAbsentClassText: 'Không có',
      zeroAbsentClassesText: 'Không có',
      topGroup1ClassesText: 'Không có',
      topGroup2ClassesText: 'Không có',
      bottomGroup1ClassesText: 'Không có',
      bottomGroup2ClassesText: 'Không có',
    };
  }

  // Calculate absents
  const sortedByAbsent = [...summaries].sort(
    (a, b) => b.absentPCount + b.absentKCount - (a.absentPCount + a.absentKCount)
  );

  const maxAbsentCount = sortedByAbsent[0].absentPCount + sortedByAbsent[0].absentKCount;
  const mostAbsentClasses = sortedByAbsent
    .filter((c) => c.absentPCount + c.absentKCount === maxAbsentCount && maxAbsentCount > 0)
    .map((c) => c.className);

  const minAbsentCount = sortedByAbsent[sortedByAbsent.length - 1].absentPCount + sortedByAbsent[sortedByAbsent.length - 1].absentKCount;
  const leastAbsentClasses = sortedByAbsent
    .filter((c) => c.absentPCount + c.absentKCount === minAbsentCount)
    .map((c) => c.className);

  const zeroAbsentClasses = summaries
    .filter((c) => c.absentPCount + c.absentKCount === 0)
    .map((c) => c.className);

  // Group top & bottom
  const group1 = summaries.filter((c) => normalizeClassGroup(c.group) === 'Nhóm I');
  const group2 = summaries.filter((c) => normalizeClassGroup(c.group) === 'Nhóm II');

  const topG1 = group1.filter((c) => c.rank === 1).map((c) => c.className);
  const topG2 = group2.filter((c) => c.rank === 1).map((c) => c.className);

  const flagG1 = group1.filter((c) => c.hasFlag).map((c) => c.className);
  const flagG2 = group2.filter((c) => c.hasFlag).map((c) => c.className);

  const maxRankG1 = Math.max(...group1.map((c) => c.rank), 1);
  const maxRankG2 = Math.max(...group2.map((c) => c.rank), 1);

  const bottomG1 = group1.filter((c) => c.rank === maxRankG1).map((c) => c.className);
  const bottomG2 = group2.filter((c) => c.rank === maxRankG2).map((c) => c.className);

  // Proposal text for flag awarding
  let flagAwardProposalText = '';
  if (flagG1.length > 0 && flagG2.length > 0) {
    flagAwardProposalText = `Tuyên dương và trao cờ luân lưu cho các lớp: ${[...flagG1, ...flagG2].join(', ')}`;
  } else if (flagG1.length > 0 && flagG2.length === 0) {
    flagAwardProposalText = `Tuyên dương và trao cờ luân lưu Nhóm I cho lớp: ${flagG1.join(', ')} (Nhóm II không trao cờ do có trên 2 lớp đồng điểm và đồng lượt vắng)`;
  } else if (flagG2.length > 0 && flagG1.length === 0) {
    flagAwardProposalText = `Tuyên dương và trao cờ luân lưu Nhóm II cho lớp: ${flagG2.join(', ')} (Nhóm I không trao cờ do có trên 2 lớp đồng điểm và đồng lượt vắng)`;
  } else {
    flagAwardProposalText = `Tuần này cả 2 nhóm không trao cờ luân lưu (do mỗi nhóm đều có trên 2 lớp đồng điểm và đồng lượt vắng)`;
  }

  return {
    mostAbsentClassText: mostAbsentClasses.length > 0 ? mostAbsentClasses.join(', ') : 'Không có',
    leastAbsentClassText: leastAbsentClasses.length > 0 ? leastAbsentClasses.join(', ') : 'Không có',
    zeroAbsentClassesText: zeroAbsentClasses.length > 0 ? zeroAbsentClasses.join(', ') : 'Không',
    topGroup1ClassesText: topG1.length > 0 ? topG1.join(', ') : 'Không',
    topGroup2ClassesText: topG2.length > 0 ? topG2.join(', ') : 'Không',
    bottomGroup1ClassesText: bottomG1.length > 0 ? bottomG1.join(', ') : 'Không',
    bottomGroup2ClassesText: bottomG2.length > 0 ? bottomG2.join(', ') : 'Không',
    flagG1Classes: flagG1,
    flagG2Classes: flagG2,
    flagAwardProposalText,
  };
}

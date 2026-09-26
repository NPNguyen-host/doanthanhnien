import * as XLSX from 'xlsx';
import { ClassItem } from '../types';
import { SDB_DAYS, MORNING_PERIODS, AFTERNOON_PERIODS, getLessonKey } from '../components/SDBScoresView';

export interface SDBImportResult {
  success: boolean;
  matrixData?: Record<string, Record<string, string>>;
  importedClasses: string[];
  missingClasses: string[];
  totalFilledPeriods: number;
  message: string;
  error?: string;
}

// Normalize Vietnamese string for robust matching
export const normalizeStr = (val: any): string => {
  if (val === null || val === undefined) return '';
  return String(val)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
};

export const cleanClassCode = (val: any): string => {
  if (!val) return '';
  return String(val).toUpperCase().replace(/\s+/g, '').trim();
};

/**
 * Parses an Excel or CSV file matching "Mau import diem SĐB"
 */
export async function parseSDBExcel(
  file: File,
  validClasses: ClassItem[],
  currentMatrix: Record<string, Record<string, string>> = {}
): Promise<SDBImportResult> {
  try {
    let buffer: ArrayBuffer;
    if (typeof file.arrayBuffer === 'function') {
      buffer = await file.arrayBuffer();
    } else {
      buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as ArrayBuffer);
        reader.onerror = reject;
        reader.readAsArrayBuffer(file);
      });
    }

    if (!buffer) {
      return {
        success: false,
        importedClasses: [],
        missingClasses: [],
        totalFilledPeriods: 0,
        message: 'Không thể đọc nội dung file.',
        error: 'File rỗng hoặc không đọc được.',
      };
    }

        const workbook = XLSX.read(buffer, { type: 'array', codepage: 65001 });
        if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
          return {
            success: false,
            importedClasses: [],
            missingClasses: [],
            totalFilledPeriods: 0,
            message: 'File Excel không có trang tính nào.',
            error: 'Không tìm thấy sheet nào trong file.',
          };
        }

        // Pick first sheet or one containing 'SDB' / 'sổ đầu bài'
        let sheetName = workbook.SheetNames[0];
        for (const name of workbook.SheetNames) {
          const norm = normalizeStr(name);
          if (norm.includes('sdb') || norm.includes('so dau bai') || norm.includes('diem')) {
            sheetName = name;
            break;
          }
        }

        const sheet = workbook.Sheets[sheetName];
        const rawRows: any[][] = XLSX.utils.sheet_to_json(sheet, {
          header: 1,
          defval: '',
          raw: false,
        });

        if (!rawRows || rawRows.length === 0) {
          return {
            success: false,
            importedClasses: [],
            missingClasses: [],
            totalFilledPeriods: 0,
            message: 'File Excel không có dữ liệu.',
            error: 'Trang tính rỗng.',
          };
        }

        // Step 1: Find the Header Row with Class Names
        const validClassMap = new Map<string, ClassItem>();
        validClasses.forEach((c) => {
          validClassMap.set(cleanClassCode(c.id), c);
          validClassMap.set(cleanClassCode(c.name), c);
        });

        let headerRowIndex = -1;
        let colToClassId: Record<number, string> = {};
        let dayColIndex = 1;
        let periodColIndex = 2;

        for (let r = 0; r < Math.min(rawRows.length, 15); r++) {
          const row = rawRows[r];
          if (!row || !Array.isArray(row)) continue;

          let matchesCount = 0;
          const tempColMap: Record<number, string> = {};

          row.forEach((cell, colIdx) => {
            const code = cleanClassCode(cell);
            if (code && validClassMap.has(code)) {
              const matchedClass = validClassMap.get(code)!;
              tempColMap[colIdx] = matchedClass.id;
              matchesCount++;
            }
          });

          // If row has >= 2 matching class names, it's definitely the header row
          if (matchesCount >= 2) {
            headerRowIndex = r;
            colToClassId = tempColMap;

            // Detect day and period columns in this header row or nearby
            row.forEach((cell, colIdx) => {
              const norm = normalizeStr(cell);
              if (norm.includes('thu') || norm.includes('ngay')) {
                dayColIndex = colIdx;
              }
              if (norm.includes('tiet')) {
                periodColIndex = colIdx;
              }
            });
            break;
          }
        }

        if (headerRowIndex === -1 || Object.keys(colToClassId).length === 0) {
          return {
            success: false,
            importedClasses: [],
            missingClasses: [],
            totalFilledPeriods: 0,
            message:
              'Không nhận diện được hàng tiêu đề chứa tên các Chi đoàn (10A1, 10A2...). Vui lòng kiểm tra file theo mẫu.',
            error: 'Không tìm thấy cột lớp trong file Excel.',
          };
        }

        // Clone current matrix or init empty
        const newMatrix: Record<string, Record<string, string>> = {};
        validClasses.forEach((c) => {
          newMatrix[c.id] = { ...(currentMatrix[c.id] || {}) };
        });

        let currentSession: 'morning' | 'afternoon' = 'morning';
        let currentDayId: string | null = null;
        let totalFilledPeriods = 0;
        const importedClassIdsSet = new Set<string>();

        // Step 2: Iterate through data rows
        for (let r = headerRowIndex + 1; r < rawRows.length; r++) {
          const row = rawRows[r];
          if (!row || !Array.isArray(row)) continue;

          const rowTextJoined = row.map((c) => normalizeStr(c)).join(' ');

          // Check if row is a summary footer
          if (
            rowTextJoined.startsWith('so tiet') ||
            rowTextJoined.startsWith('tong diem') ||
            rowTextJoined.startsWith('diem tru') ||
            rowTextJoined.includes('so tiet:') ||
            rowTextJoined.includes('tong diem:') ||
            rowTextJoined.includes('diem tru:')
          ) {
            continue;
          }

          // Check if session switches to afternoon
          const firstCellNorm = normalizeStr(row[0]);
          const secondCellNorm = normalizeStr(row[1]);
          const isAfternoonHeader =
            rowTextJoined.includes('buoi chieu') ||
            firstCellNorm.includes('chieu') ||
            firstCellNorm.includes('buoi chieu') ||
            (secondCellNorm.includes('chieu') && !secondCellNorm.includes('tiet'));

          if (isAfternoonHeader) {
            currentSession = 'afternoon';
          }

          // Check day name from cells in this row (typically dayColIndex, col 0, or col 1)
          const potentialDayCells = [
            row[dayColIndex],
            row[0],
            row[1],
            row[2],
          ].filter(Boolean);

          for (const dCell of potentialDayCells) {
            const dNorm = normalizeStr(dCell);
            if (dNorm.includes('thu 6') || dNorm.includes('tuan cu')) {
              currentDayId = 'thu6cu';
              break;
            } else if (dNorm.includes('thu 2')) {
              currentDayId = 'thu2';
              break;
            } else if (dNorm.includes('thu 3')) {
              currentDayId = 'thu3';
              break;
            } else if (dNorm.includes('thu 4')) {
              currentDayId = 'thu4';
              break;
            } else if (dNorm.includes('thu 5')) {
              currentDayId = 'thu5';
              break;
            }
          }

          // Check period number (tiết)
          let periodNum: number | null = null;

          // Try periodColIndex first
          const rawPeriod = row[periodColIndex];
          if (rawPeriod !== undefined && rawPeriod !== null && String(rawPeriod).trim() !== '') {
            const p = parseInt(String(rawPeriod).trim(), 10);
            if (!isNaN(p) && p >= 1 && p <= 5) {
              periodNum = p;
            }
          }

          // Fallback: search columns before the first class column for a standalone number 1..5
          if (periodNum === null) {
            const classColIndices = Object.keys(colToClassId).map(Number);
            const minClassCol = classColIndices.length > 0 ? Math.min(...classColIndices) : 3;
            for (let cIdx = 0; cIdx < minClassCol; cIdx++) {
              if (cIdx === dayColIndex) continue;
              const val = String(row[cIdx] || '').trim();
              if (/^[1-5]$/.test(val)) {
                periodNum = parseInt(val, 10);
                break;
              }
            }
          }

          // If we have a valid day and period, extract scores for each class
          if (currentDayId && periodNum !== null) {
            // Afternoon typically only has periods 1-4, but morning can have 1-5
            if (currentSession === 'afternoon' && periodNum > 4) {
              // Ignore or accept if school has 5 afternoon periods
            }

            const lessonKey = getLessonKey(currentSession, currentDayId, periodNum);

            // Read scores from mapped columns
            Object.entries(colToClassId).forEach(([colStr, classId]) => {
              const colIdx = parseInt(colStr, 10);
              const rawScore = row[colIdx];

              if (!newMatrix[classId]) {
                newMatrix[classId] = {};
              }

              if (rawScore !== undefined && rawScore !== null && String(rawScore).trim() !== '') {
                const cleanedStr = String(rawScore).trim().replace(',', '.');
                const num = parseFloat(cleanedStr);

                if (!isNaN(num)) {
                  // Clamp between 0 and 20
                  const validScore = Math.min(20, Math.max(0, num));
                  newMatrix[classId][lessonKey] = String(validScore);
                  totalFilledPeriods++;
                  importedClassIdsSet.add(classId);
                } else {
                  newMatrix[classId][lessonKey] = '';
                }
              } else {
                // Empty cell in Excel means untaught or empty period
                newMatrix[classId][lessonKey] = '';
              }
            });
          }
        }

        const importedClasses = Array.from(importedClassIdsSet);
        const missingClasses = validClasses
          .map((c) => c.id)
          .filter((id) => !importedClassIdsSet.has(id));

        if (importedClasses.length === 0 || totalFilledPeriods === 0) {
          return {
            success: false,
            importedClasses: [],
            missingClasses: validClasses.map((c) => c.id),
            totalFilledPeriods: 0,
            message:
              'Không tìm thấy điểm số nào trong các hàng tiết học. Vui lòng kiểm tra lại cấu trúc file Excel.',
            error: 'Không trích xuất được tiết học nào.',
          };
        }

        return {
          success: true,
          matrixData: newMatrix,
          importedClasses,
          missingClasses,
          totalFilledPeriods,
          message: `Đã nhập thành công điểm SĐB từ file Excel cho ${importedClasses.length} Chi đoàn (${totalFilledPeriods} lượt tiết học).`,
        };
      } catch (err: any) {
        return {
          success: false,
          importedClasses: [],
          missingClasses: [],
          totalFilledPeriods: 0,
          message: `Lỗi xử lý file Excel: ${err?.message || 'Không xác định'}`,
          error: err?.message,
        };
      }
}

/**
 * Exports an Excel template file exactly following the "Mau import diem SĐB" format
 */
export function exportSDBTemplateExcel(
  classes: ClassItem[],
  weekNumber: number,
  existingMatrix?: Record<string, Record<string, string>>
) {
  // Sort classes naturally (10A1 -> 10A8, 11A1 -> 11A7, 12A1 -> 12A8)
  const sortedClasses = [...classes].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
  );

  const rows: any[][] = [];

  // Header Row
  const headerRow: any[] = ['', 'Thứ', 'TIẾT', ...sortedClasses.map((c) => c.name)];
  rows.push(headerRow);

  // BUỔI SÁNG
  SDB_DAYS.forEach((day) => {
    MORNING_PERIODS.forEach((p, pIdx) => {
      const row: any[] = [];
      row.push(''); // Column 0 empty
      row.push(pIdx === 0 ? day.label : ''); // Column 1: Day label on first period, blank on others
      row.push(p); // Column 2: Period 1..5

      // Class columns
      sortedClasses.forEach((cls) => {
        const lessonKey = getLessonKey('morning', day.id, p);
        const existingVal = existingMatrix?.[cls.id]?.[lessonKey];
        if (existingVal !== undefined && existingVal !== '') {
          row.push(parseFloat(existingVal) || existingVal);
        } else {
          // Standard default 20
          row.push(20);
        }
      });
      rows.push(row);
    });
  });

  // BUỔI CHIỀU Divider
  const afternoonDivider = ['BUỔI CHIỀU', ...new Array(sortedClasses.length + 2).fill('')];
  rows.push(afternoonDivider);

  // BUỔI CHIỀU Rows
  SDB_DAYS.forEach((day, dayIdx) => {
    AFTERNOON_PERIODS.forEach((p, pIdx) => {
      const row: any[] = [];
      // Column 0: "CHIỀU" on the very first row or blank
      row.push(dayIdx === 0 && pIdx === 0 ? 'CHIỀU' : '');
      // Column 1: Day label on first period
      row.push(pIdx === 0 ? day.label : '');
      // Column 2: Period 1..4
      row.push(p);

      sortedClasses.forEach((cls) => {
        const lessonKey = getLessonKey('afternoon', day.id, p);
        const existingVal = existingMatrix?.[cls.id]?.[lessonKey];
        if (existingVal !== undefined && existingVal !== '') {
          row.push(parseFloat(existingVal) || existingVal);
        } else {
          // Typically periods 1-2 default to 20, periods 3-4 default to empty
          if (p <= 2) {
            row.push(20);
          } else {
            row.push('');
          }
        }
      });
      rows.push(row);
    });
  });

  // Calculate summary rows
  const countRow: any[] = ['Số tiết: ', '', ''];
  const totalPointsRow: any[] = ['Tổng điểm: ', '', ''];
  const deductionRow: any[] = ['Điểm trừ: ', '', ''];

  sortedClasses.forEach((cls) => {
    let count = 0;
    let totalScore = 0;
    let deduction = 0;

    // Iterate morning
    SDB_DAYS.forEach((d) => {
      MORNING_PERIODS.forEach((p) => {
        const k = getLessonKey('morning', d.id, p);
        const v = existingMatrix?.[cls.id]?.[k];
        const num = parseFloat(String(v ?? ''));
        if (!isNaN(num) && num >= 0 && num <= 20) {
          count++;
          totalScore += num;
          deduction += 20 - num;
        } else if (!existingMatrix) {
          count++;
          totalScore += 20;
        }
      });
      // Iterate afternoon
      AFTERNOON_PERIODS.forEach((p) => {
        const k = getLessonKey('afternoon', d.id, p);
        const v = existingMatrix?.[cls.id]?.[k];
        const num = parseFloat(String(v ?? ''));
        if (!isNaN(num) && num >= 0 && num <= 20) {
          count++;
          totalScore += num;
          deduction += 20 - num;
        } else if (!existingMatrix && p <= 2) {
          count++;
          totalScore += 20;
        }
      });
    });

    countRow.push(count);
    totalPointsRow.push(totalScore);
    deductionRow.push(deduction);
  });

  rows.push(countRow);
  rows.push(totalPointsRow);
  rows.push(deductionRow);

  const ws = XLSX.utils.aoa_to_sheet(rows);

  // Set column widths for readability
  ws['!cols'] = [
    { wch: 14 }, // Col 0: Buổi
    { wch: 18 }, // Col 1: Thứ
    { wch: 8 },  // Col 2: Tiết
    ...sortedClasses.map(() => ({ wch: 8 })), // Class columns
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, `SDB_Tuan_${weekNumber}`);

  XLSX.writeFile(wb, `Mau_import_diem_SDB_Tuan_${weekNumber}.xlsx`);
}

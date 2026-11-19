import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import type { StudentAttentionProfile } from '../services/api';

const FONT_FAMILY = 'Times New Roman';

// Twips helpers (1 cm ≈ 567 twips)
const cmToTwips = (cm: number) => Math.round(cm * 566.93);

function sanitizeFilenamePart(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

const STANDARD_TITLE = 'ĐỀ XUẤT BIỆN PHÁP SƯ PHẠM DÀNH CHO GVCN';
const STANDARD_SUBTITLE =
  '(Theo chuẩn Thông tư số 15/2026/TT-BGDĐT do Bộ GD&ĐT ban hành ngày 24/03/2026)';

/**
 * Chuẩn hóa nội dung markdown trước khi đưa vào file Word:
 * - Bỏ dòng "Tân An, ngày ..." lặp lại ở đầu/cuối nội dung (đã có trong quốc hiệu)
 * - Đổi "BẢN ĐỀ XUẤT BIỆN PHÁP SƯ PHẠM DÀNH CHO GVCN" -> "ĐỀ XUẤT BIỆN PHÁP SƯ PHẠM DÀNH CHO GVCN"
 * - Đổi "(Theo chuẩn Kỷ luật tích cực - Thông tư số 15/2026/TT-BGDĐT...)" -> "(Theo chuẩn Thông tư số 15/2026/TT-BGDĐT...)"
 */
function preprocessAdviceMarkdownForWord(markdown: string): string {
  const rawLines = markdown.replace(/\r\n/g, '\n').split('\n');
  const cleanedLines: string[] = [];

  for (let i = 0; i < rawLines.length; i++) {
    const rawLine = rawLines[i];
    const trimmed = rawLine.trim();

    // Bỏ dòng ngày tháng ở phần đầu/cuối nội dung (đã hiển thị dưới Quốc hiệu)
    if (
      /^[*_]{0,2}Tân An,\s*ngày\s+\d{1,2}\s+tháng\s+\d{1,2}\s+năm\s+\d{4}[*_]{0,2}\.?$/i.test(
        trimmed
      )
    ) {
      continue;
    }

    let updated = rawLine;

    // Chuẩn hóa tiêu đề chính
    if (
      /^(#{1,4}\s*)?[*_]{0,2}(BẢN\s+)?ĐỀ\s+XUẤT\s+BIỆN\s+PHÁP\s+SƯ\s+PHẠM\s+DÀNH\s+CHO\s+GVCN[*_]{0,2}:?$/i.test(
        trimmed
      )
    ) {
      updated = `### ${STANDARD_TITLE}`;
    } else {
      // Chuẩn hóa dòng chú thích Thông tư 15/2026
      updated = updated.replace(
        /Theo chuẩn Kỷ luật tích cực\s*[-–—,:]\s*Thông tư số 15\/2026\/TT-BGDĐT/gi,
        'Theo chuẩn Thông tư số 15/2026/TT-BGDĐT'
      );
    }

    cleanedLines.push(updated);
  }

  let result = cleanedLines.join('\n').trim();

  if (!result.toUpperCase().includes(STANDARD_TITLE)) {
    result = `### ${STANDARD_TITLE}\n*${STANDARD_SUBTITLE}*\n\n${result}`;
  } else if (!result.includes('Theo chuẩn Thông tư số 15/2026/TT-BGDĐT')) {
    result = result.replace(
      `### ${STANDARD_TITLE}`,
      `### ${STANDARD_TITLE}\n*${STANDARD_SUBTITLE}*`
    );
  }

  return result;
}

/**
 * Parse inline markdown (**bold**, *italic*, ***bold italic***) into docx TextRun[]
 */
function parseInlineMarkdown(
  text: string,
  baseOpts: { size?: number; bold?: boolean; italics?: boolean; color?: string } = {}
): TextRun[] {
  const size = baseOpts.size ?? 26; // 13pt = 26 half-points
  const baseBold = baseOpts.bold ?? false;
  const baseItalics = baseOpts.italics ?? false;
  const color = baseOpts.color ?? '1E293B';

  const runs: TextRun[] = [];
  const tokenRegex = /(\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      const plain = text.slice(lastIndex, match.index);
      if (plain) {
        runs.push(
          new TextRun({
            text: plain,
            font: FONT_FAMILY,
            size,
            bold: baseBold,
            italics: baseItalics,
            color,
          })
        );
      }
    }

    const token = match[0];
    if (token.startsWith('***') && token.endsWith('***')) {
      runs.push(
        new TextRun({
          text: token.slice(3, -3),
          font: FONT_FAMILY,
          size,
          bold: true,
          italics: true,
          color,
        })
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      runs.push(
        new TextRun({
          text: token.slice(2, -2),
          font: FONT_FAMILY,
          size,
          bold: true,
          italics: baseItalics,
          color,
        })
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      runs.push(
        new TextRun({
          text: token.slice(1, -1),
          font: FONT_FAMILY,
          size,
          bold: baseBold,
          italics: true,
          color,
        })
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      runs.push(
        new TextRun({
          text: token.slice(1, -1),
          font: FONT_FAMILY,
          size,
          bold: baseBold,
          italics: baseItalics,
          color,
        })
      );
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    const remaining = text.slice(lastIndex);
    if (remaining) {
      runs.push(
        new TextRun({
          text: remaining,
          font: FONT_FAMILY,
          size,
          bold: baseBold,
          italics: baseItalics,
          color,
        })
      );
    }
  }

  if (runs.length === 0) {
    runs.push(
      new TextRun({
        text,
        font: FONT_FAMILY,
        size,
        bold: baseBold,
        italics: baseItalics,
        color,
      })
    );
  }

  return runs;
}

function buildMarkdownParagraphs(markdown: string): Paragraph[] {
  const paragraphs: Paragraph[] = [];
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (!trimmed) {
      continue;
    }

    // Horizontal rule
    if (/^[-*_]{3,}$/.test(trimmed)) {
      paragraphs.push(
        new Paragraph({
          spacing: { before: 120, after: 120 },
          border: {
            bottom: {
              style: BorderStyle.SINGLE,
              size: 6,
              color: 'CBD5E1',
              space: 4,
            },
          },
          children: [],
        })
      );
      continue;
    }

    // Headings (#, ##, ###, ####)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const content = headingMatch[2].trim();
      const isMainTitle =
        content.toUpperCase() === STANDARD_TITLE || (level <= 3 && paragraphs.length < 2);

      paragraphs.push(
        new Paragraph({
          alignment: isMainTitle ? AlignmentType.CENTER : AlignmentType.LEFT,
          spacing: {
            before: isMainTitle ? 120 : 200,
            after: isMainTitle ? 80 : 80,
            line: 276,
          },
          children: parseInlineMarkdown(content, {
            size: isMainTitle ? 30 : 26, // 15pt main title, 13pt section heading
            bold: true,
            color: isMainTitle ? '00386E' : '00529C',
          }),
        })
      );
      continue;
    }

    // Nested bullet list (indented with >=2 spaces before -, *, +)
    const subBulletMatch = rawLine.match(/^\s{2,}[*+-]\s+(.+)$/);
    if (subBulletMatch) {
      paragraphs.push(
        new Paragraph({
          indent: { left: 720, hanging: 260 },
          spacing: { before: 40, after: 60, line: 276 },
          children: [
            new TextRun({
              text: '+  ',
              font: FONT_FAMILY,
              size: 26,
              bold: true,
              color: '00529C',
            }),
            ...parseInlineMarkdown(subBulletMatch[1].trim(), { size: 26 }),
          ],
        })
      );
      continue;
    }

    // Top-level bullet list (-, *, +)
    const bulletMatch = trimmed.match(/^[*+-]\s+(.+)$/);
    if (bulletMatch) {
      paragraphs.push(
        new Paragraph({
          indent: { left: 420, hanging: 240 },
          spacing: { before: 50, after: 70, line: 276 },
          children: [
            new TextRun({
              text: '•  ',
              font: FONT_FAMILY,
              size: 26,
              bold: true,
              color: '00529C',
            }),
            ...parseInlineMarkdown(bulletMatch[1].trim(), { size: 26 }),
          ],
        })
      );
      continue;
    }

    // Numbered section / item (e.g. "1. **...**" or "1. ...")
    const numberedMatch = trimmed.match(/^(\d+\.)\s+(.+)$/);
    if (numberedMatch) {
      const isSectionHeading = /^\*\*/.test(numberedMatch[2].trim());
      paragraphs.push(
        new Paragraph({
          indent: isSectionHeading ? undefined : { left: 360, hanging: 260 },
          spacing: {
            before: isSectionHeading ? 180 : 60,
            after: 70,
            line: 276,
          },
          children: [
            new TextRun({
              text: `${numberedMatch[1]} `,
              font: FONT_FAMILY,
              size: 26,
              bold: true,
              color: isSectionHeading ? '00529C' : '1E293B',
            }),
            ...parseInlineMarkdown(numberedMatch[2].trim(), {
              size: 26,
              color: isSectionHeading ? '00529C' : '1E293B',
            }),
          ],
        })
      );
      continue;
    }

    // Standalone italic date/subtitle line right near the top
    const isItalicLine = /^\*[^*].*[^*]\*$/.test(trimmed);
    const isSubtitleLine = /^\*?\(?Theo chuẩn Thông tư số 15\/2026\/TT-BGDĐT/i.test(trimmed);
    const isTopMetadata = paragraphs.length <= 3 && (isItalicLine || isSubtitleLine);

    paragraphs.push(
      new Paragraph({
        alignment: isTopMetadata ? AlignmentType.CENTER : AlignmentType.LEFT,
        spacing: { before: 40, after: 80, line: 276 },
        children: parseInlineMarkdown(trimmed, { size: 26 }),
      })
    );
  }

  return paragraphs;
}

export async function downloadPedagogicalAdviceWord(
  profile: StudentAttentionProfile,
  adviceMarkdown: string
): Promise<void> {
  const now = new Date();
  const day = String(now.getDate()).padStart(2, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const year = String(now.getFullYear());
  const dateText = profile.consultationDateText || `Tân An, ngày ${day} tháng ${month} năm ${year}`;

  // Administrative Header Banner Table
  const headerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 48, type: WidthType.PERCENTAGE },
            borders: {
              top: { style: BorderStyle.NONE },
              bottom: { style: BorderStyle.NONE },
              left: { style: BorderStyle.NONE },
              right: { style: BorderStyle.NONE },
            },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 40 },
                children: [
                  new TextRun({
                    text: 'TRƯỜNG THPT NGUYỄN QUANG DIÊU',
                    font: FONT_FAMILY,
                    size: 22,
                    bold: true,
                    color: '00386E',
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: 'BAN TƯ VẤN HỌC ĐƯỜNG',
                    font: FONT_FAMILY,
                    size: 21,
                    bold: true,
                    underline: {},
                    color: '00529C',
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 52, type: WidthType.PERCENTAGE },
            borders: {
              top: { style: BorderStyle.NONE },
              bottom: { style: BorderStyle.NONE },
              left: { style: BorderStyle.NONE },
              right: { style: BorderStyle.NONE },
            },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 40 },
                children: [
                  new TextRun({
                    text: 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM',
                    font: FONT_FAMILY,
                    size: 22,
                    bold: true,
                    color: '0F172A',
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 40 },
                children: [
                  new TextRun({
                    text: 'Độc lập - Tự do - Hạnh phúc',
                    font: FONT_FAMILY,
                    size: 22,
                    bold: true,
                    underline: {},
                    color: '0F172A',
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 20, after: 0 },
                children: [
                  new TextRun({
                    text: dateText,
                    font: FONT_FAMILY,
                    size: 22,
                    italics: true,
                    color: '334155',
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const normalizedMarkdown = preprocessAdviceMarkdownForWord(adviceMarkdown);
  const bodyParagraphs = buildMarkdownParagraphs(normalizedMarkdown);

  // Dòng xác nhận nguồn AI ở cuối nội dung
  const aiFooterParagraph = new Paragraph({
    alignment: AlignmentType.LEFT,
    spacing: { before: 220, after: 40, line: 276 },
    children: [
      new TextRun({
        text: 'Nội dung được tạo bởi Gemini AI',
        font: FONT_FAMILY,
        size: 26,
        bold: true,
        color: '0F172A',
      }),
    ],
  });

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: cmToTwips(1.8),
              bottom: cmToTwips(1.8),
              left: cmToTwips(2.2),
              right: cmToTwips(1.8),
            },
          },
        },
        children: [
          headerTable,
          new Paragraph({ spacing: { before: 120, after: 40 }, children: [] }),
          ...bodyParagraphs,
          aiFooterParagraph,
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeStudent = sanitizeFilenamePart(profile.studentName) || 'HocSinh';
  const safeClass = sanitizeFilenamePart(profile.className) || 'ChiDoan';
  a.href = url;
  a.download = `De_xuat_su_pham_${safeStudent}_${safeClass}.docx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

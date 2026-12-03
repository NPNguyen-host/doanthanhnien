import React, { useState, useMemo, useEffect } from 'react';
import {
  AlertTriangle,
  Search,
  Download,
  Plus,
  Edit2,
  Trash2,
  Save,
  CheckCircle2,
  AlertCircle,
  Users,
  User,
  ShieldAlert,
  Lock,
  UserCheck,
  FileSpreadsheet,
  X,
  Check,
  Calendar,
  Loader2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ExternalLink,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  InfractionRecord,
  ClassItem,
  InfractionCategory,
  WeekInfo,
  UserSession,
} from '../types';
import {
  apiAddInfraction,
  apiAddBulkInfractions,
  apiUpdateInfraction,
  apiDeleteInfraction,
} from '../services/api';
import {
  isGoogleSheetsConnected,
  syncStoreToGoogleSheetsImmediately,
  clearPendingLocalChanges,
} from '../services/googleSheetsService';
import { ExcelInfractionImporter } from './admin/ExcelInfractionImporter';

interface InfractionsListViewProps {
  token: string | null;
  user: UserSession | null;
  infractions: InfractionRecord[];
  classes: ClassItem[];
  categories: InfractionCategory[];
  weeks: WeekInfo[];
  selectedWeek: number;
  onSelectWeek: (week: number) => void;
  onRefreshData: (updatedStore?: any) => void;
  onOpenLoginModal: () => void;
}

export const InfractionsListView: React.FC<InfractionsListViewProps> = ({
  token,
  user,
  infractions,
  classes,
  categories,
  weeks,
  selectedWeek,
  onSelectWeek,
  onRefreshData,
  onOpenLoginModal,
}) => {
  const isAdmin = user?.role === 'admin' || user?.permissions?.includes('admin');
  const hasViphamPerm = isAdmin || (user && user.permissions?.includes('nhap_vipham'));

  // Filters
  const [weekFilter, setWeekFilter] = useState<string>(String(selectedWeek));
  const [filterClass, setFilterClass] = useState<string>('ALL');
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Pagination State
  const [pageSize, setPageSize] = useState<number | 'ALL'>(50);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Form State (for adding new infractions)
  const [modalWeek, setModalWeek] = useState<number>(() => {
    return selectedWeek > 0 ? selectedWeek : (weeks[0]?.weekNumber || 7);
  });
  const [classId, setClassId] = useState<string>(classes[0]?.id || '10A1');
  const [isCollective, setIsCollective] = useState<boolean>(false);
  const [studentName, setStudentName] = useState<string>('');
  const [customStudentName, setCustomStudentName] = useState<string>('');
  const [date, setDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [categoryId, setCategoryId] = useState<string>(categories[0]?.id || 'DI_TRE');
  const [note, setNote] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isExcelOpen, setIsExcelOpen] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // Quick Absent Modal State
  const [isQuickAbsentModalOpen, setIsQuickAbsentModalOpen] = useState(false);
  const [absentWeek, setAbsentWeek] = useState<number>(() => {
    return selectedWeek > 0 ? selectedWeek : (weeks[0]?.weekNumber || 7);
  });
  const [absentClassId, setAbsentClassId] = useState<string>(classes[0]?.id || '10A1');
  const [absentDate, setAbsentDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [absentType, setAbsentType] = useState<'CP' | 'KP'>('CP');
  const [selectedStudentNames, setSelectedStudentNames] = useState<string[]>([]);
  const [studentSearchQuery, setStudentSearchQuery] = useState('');
  const [customAbsentStudentName, setCustomAbsentStudentName] = useState('');
  const [absentNote, setAbsentNote] = useState('');
  const [savingAbsent, setSavingAbsent] = useState(false);
  const [absentModalError, setAbsentModalError] = useState<string | null>(null);

  // Editing State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<InfractionRecord | null>(null);
  const [editClassId, setEditClassId] = useState<string>(classes[0]?.id || '10A1');
  const [editIsCollective, setEditIsCollective] = useState<boolean>(false);
  const [editStudentName, setEditStudentName] = useState<string>('');
  const [editCustomStudentName, setEditCustomStudentName] = useState<string>('');
  const [editCategoryId, setEditCategoryId] = useState<string>(categories[0]?.id || 'DI_TRE');
  const [editDate, setEditDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [editNote, setEditNote] = useState<string>('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Helper to format date as dd/MM/yyyy
  const formatDateDMY = (dateStr?: string): string => {
    if (!dateStr) return '-';
    const clean = dateStr.split('T')[0];
    const parts = clean.split('-');
    if (parts.length === 3) {
      const [y, m, d] = parts;
      return `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`;
    }
    return dateStr;
  };

  const selectedClass = classes.find((c) => c.id === classId) || classes[0];
  const selectedCategory = categories.find((c) => c.id === categoryId) || categories[0];

  const selectedEditClass = classes.find((c) => c.id === editClassId) || classes[0];
  const selectedEditCategory = categories.find((c) => c.id === editCategoryId) || categories[0];
  const autoCalculatedPenalty = selectedEditCategory ? selectedEditCategory.penaltyPoints : 0.25;

  // Natural sorted classes (10A1 -> 10A2 -> 10A3 ... 11A1 ... 12A8)
  const sortedClasses = useMemo(() => {
    return [...classes].sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
    );
  }, [classes]);

  // Auto-reset student selector when class changes
  useEffect(() => {
    if (selectedClass && selectedClass.students && selectedClass.students.length > 0) {
      setStudentName(selectedClass.students[0].name);
    } else {
      setStudentName('');
    }
  }, [classId]);

  // Sync weekFilter when selectedWeek prop updates if not in special filter mode
  useEffect(() => {
    if (selectedWeek > 0 && weekFilter !== 'ALL' && weekFilter !== 'HK1' && weekFilter !== 'HK2') {
      setWeekFilter(String(selectedWeek));
    }
  }, [selectedWeek]);

  const filteredInfractions = useMemo(() => {
    const list = infractions.filter((inf) => {
      // Week filter
      if (weekFilter === 'HK1') {
        if (inf.week < 1 || inf.week > 18) return false;
      } else if (weekFilter === 'HK2') {
        if (inf.week < 19 || inf.week > 35) return false;
      } else if (weekFilter !== 'ALL') {
        const targetWeek = Number(weekFilter);
        if (!isNaN(targetWeek) && targetWeek > 0 && inf.week !== targetWeek) return false;
      }

      // Class filter
      if (filterClass !== 'ALL' && inf.classId !== filterClass) return false;
      // Category filter
      if (filterCategory !== 'ALL' && inf.categoryId !== filterCategory) return false;
      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          inf.classId.toLowerCase().includes(q) ||
          inf.categoryName.toLowerCase().includes(q) ||
          (inf.studentName && inf.studentName.toLowerCase().includes(q)) ||
          (inf.note && inf.note.toLowerCase().includes(q))
        );
      }
      return true;
    });

    // Sort order: Tên chi đoàn -> Họ và tên học sinh -> Ngày vi phạm
    return list.sort((a, b) => {
      // 1. Tên chi đoàn
      const classComp = a.classId.localeCompare(b.classId, 'vi', { numeric: true });
      if (classComp !== 0) return classComp;

      // 2. Họ và tên học sinh
      const nameA = a.studentName || (a.isCollective ? 'Tập thể Chi đoàn' : '');
      const nameB = b.studentName || (b.isCollective ? 'Tập thể Chi đoàn' : '');
      const nameComp = nameA.localeCompare(nameB, 'vi');
      if (nameComp !== 0) return nameComp;

      // 3. Ngày vi phạm
      return a.date.localeCompare(b.date);
    });
  }, [infractions, weekFilter, filterClass, filterCategory, searchQuery]);

  // Reset page to 1 when filters or pageSize change
  useEffect(() => {
    setCurrentPage(1);
  }, [weekFilter, filterClass, filterCategory, searchQuery, pageSize]);

  const totalInfractions = filteredInfractions.length;
  const totalPages = pageSize === 'ALL' ? 1 : Math.max(1, Math.ceil(totalInfractions / Number(pageSize)));
  const currentSafePage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedInfractions = useMemo(() => {
    if (pageSize === 'ALL') return filteredInfractions;
    const size = Number(pageSize);
    const startIndex = (currentSafePage - 1) * size;
    return filteredInfractions.slice(startIndex, startIndex + size);
  }, [filteredInfractions, pageSize, currentSafePage]);

  const targetWeekNum = useMemo(() => {
    const num = Number(weekFilter);
    if (!isNaN(num) && num > 0) return num;
    return selectedWeek;
  }, [weekFilter, selectedWeek]);

  const isCurrentWeekLocked = useMemo(() => {
    const w = weeks.find((x) => x.weekNumber === targetWeekNum);
    return w ? (typeof w.isFlagLocked === 'boolean' ? w.isFlagLocked : !!w.isLocked) : false;
  }, [weeks, targetWeekNum]);

  const openAddModal = () => {
    if (!user) {
      if (onOpenLoginModal) onOpenLoginModal();
      else setMsg({ type: 'error', text: 'Vui lòng đăng nhập để thêm lượt vi phạm mới!' });
      return;
    }
    if (!hasViphamPerm) {
      setMsg({ type: 'error', text: 'Tài khoản chưa có quyền thêm vi phạm!' });
      return;
    }
    // Set default modal week: prefer selectedWeek if unlocked, otherwise pick latest unlocked week
    const curWeekLocked = weeks.find((w) => w.weekNumber === selectedWeek)?.isLocked === true;
    if (!curWeekLocked) {
      setModalWeek(selectedWeek);
    } else {
      const unlocked = weeks.slice().reverse().find((w) => !w.isLocked);
      setModalWeek(unlocked ? unlocked.weekNumber : selectedWeek);
    }
    setIsAddModalOpen(true);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasViphamPerm || !token) return;

    const targetWeekInfo = weeks.find((w) => w.weekNumber === modalWeek);
    const isTargetWeekLocked = targetWeekInfo?.isLocked === true;

    if (!isAdmin && isTargetWeekLocked) {
      setMsg({
        type: 'error',
        text: `Tuần ${modalWeek} đã bị khóa trong Quản lý tuần học. Vui lòng chọn tuần chưa khóa hoặc liên hệ Quản trị viên để mở khóa.`,
      });
      return;
    }

    setSaving(true);
    setMsg(null);

    try {
      const finalCategory = selectedCategory || categories[0];
      const penaltyPerItem = finalCategory ? finalCategory.penaltyPoints : 0.25;
      const quantity = 1;
      const totalPenalty = penaltyPerItem * quantity;

      let finalStudentName = 'Tập thể Chi đoàn';
      if (!isCollective) {
        if (studentName === '__CUSTOM__') {
          finalStudentName = customStudentName.trim() || 'Học sinh chưa rõ';
        } else if (studentName) {
          finalStudentName = studentName;
        } else {
          finalStudentName = 'Tập thể Chi đoàn';
        }
      }

      const record: Omit<InfractionRecord, 'id' | 'createdAt'> = {
        week: modalWeek,
        date,
        classId,
        studentName: finalStudentName,
        isCollective,
        categoryId: finalCategory.id,
        categoryName: finalCategory.name,
        quantity,
        penaltyPerItem,
        totalPenalty,
        note: note.trim() || (isCollective ? `Tập thể - ${finalCategory.name}` : `${finalStudentName} - ${finalCategory.name}`),
      };

      const updatedStore = await apiAddInfraction(record, token);

      // Đảm bảo dữ liệu đã lưu thành công lên Supabase và dọn sạch hàng đợi localStorage trước khi đóng hộp
      if (isGoogleSheetsConnected()) {
        const syncRes = await syncStoreToGoogleSheetsImmediately(updatedStore);
        if (!syncRes || !syncRes.success) {
          setMsg({
            type: 'error',
            text: `Không thể lưu vi phạm lên Supabase (${syncRes?.message || 'Lỗi kết nối'}). Hộp nhập vi phạm không đóng để bảo toàn dữ liệu!`,
          });
          setSaving(false);
          return;
        }
        clearPendingLocalChanges();
      } else {
        clearPendingLocalChanges();
      }

      onRefreshData(updatedStore);
      setMsg({
        type: 'success',
        text: `Đã ghi nhận vi phạm cho ${isCollective ? 'Tập thể Chi đoàn' : finalStudentName} (Lớp ${classId} - Tuần ${modalWeek}) thành công!`,
      });
      setNote('');
      setCustomStudentName('');
      setIsAddModalOpen(false);
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Không thể ghi nhận vi phạm' });
    } finally {
      setSaving(false);
    }
  };

  // Selected Absent Class & Students
  const selectedAbsentClass = classes.find((c) => c.id === absentClassId) || classes[0];

  const classRosterStudents = useMemo(() => {
    if (!selectedAbsentClass) return [];
    const list: { name: string; role?: string }[] = [];
    const nameSet = new Set<string>();

    if (selectedAbsentClass.students && selectedAbsentClass.students.length > 0) {
      selectedAbsentClass.students.forEach((s) => {
        const sName = (s.name || '').trim();
        if (sName && !nameSet.has(sName)) {
          nameSet.add(sName);
          list.push({ name: sName, role: s.role });
        }
      });
    }

    // Also include any students already registered in past infractions for this class
    infractions
      .filter(
        (inf) =>
          inf.classId === selectedAbsentClass.id &&
          inf.studentName &&
          !inf.isCollective &&
          inf.studentName !== 'Tập thể Chi đoàn' &&
          inf.studentName !== 'Học sinh chưa rõ'
      )
      .forEach((inf) => {
        const sName = (inf.studentName || '').trim();
        if (sName && !nameSet.has(sName)) {
          nameSet.add(sName);
          list.push({ name: sName, role: 'Đã từng vi phạm' });
        }
      });

    return list.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }, [selectedAbsentClass, infractions]);

  const filteredRosterStudents = useMemo(() => {
    if (!studentSearchQuery.trim()) return classRosterStudents;
    const q = studentSearchQuery.toLowerCase();
    return classRosterStudents.filter((s) => s.name.toLowerCase().includes(q));
  }, [classRosterStudents, studentSearchQuery]);

  const openQuickAbsentModal = () => {
    if (!user) {
      if (onOpenLoginModal) onOpenLoginModal();
      else setMsg({ type: 'error', text: 'Vui lòng đăng nhập để nhập nhanh lượt vắng!' });
      return;
    }
    if (!hasViphamPerm) {
      setMsg({ type: 'error', text: 'Tài khoản chưa có quyền nhập lượt vắng!' });
      return;
    }
    const curWeekLocked = weeks.find((w) => w.weekNumber === selectedWeek)?.isLocked === true;
    if (!curWeekLocked) {
      setAbsentWeek(selectedWeek);
    } else {
      const unlocked = weeks.slice().reverse().find((w) => !w.isLocked);
      setAbsentWeek(unlocked ? unlocked.weekNumber : selectedWeek);
    }
    setAbsentClassId(classId || classes[0]?.id || '10A1');
    setAbsentDate(new Date().toISOString().split('T')[0]);
    setAbsentType('CP');
    setSelectedStudentNames([]);
    setStudentSearchQuery('');
    setCustomAbsentStudentName('');
    setAbsentNote('');
    setAbsentModalError(null);
    setIsQuickAbsentModalOpen(true);
  };

  const handleAbsentClassChange = (newClassId: string) => {
    setAbsentClassId(newClassId);
    setSelectedStudentNames([]);
    setStudentSearchQuery('');
    setCustomAbsentStudentName('');
    setAbsentModalError(null);
  };

  const toggleStudent = (name: string) => {
    setSelectedStudentNames((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]
    );
  };

  const handleSelectAllStudents = (namesToSelect: string[]) => {
    setSelectedStudentNames((prev) => {
      const combined = new Set([...prev, ...namesToSelect]);
      return Array.from(combined);
    });
  };

  const handleDeselectAllStudents = () => {
    setSelectedStudentNames([]);
  };

  const handleAddCustomStudent = () => {
    const trimmed = customAbsentStudentName.trim();
    if (!trimmed) return;
    const splitNames = trimmed.split(/[,;\n]+/).map((n) => n.trim()).filter(Boolean);
    setSelectedStudentNames((prev) => {
      const set = new Set([...prev, ...splitNames]);
      return Array.from(set);
    });
    setCustomAbsentStudentName('');
  };

  const handleSaveQuickAbsent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasViphamPerm || !token) return;

    const targetWeekInfo = weeks.find((w) => w.weekNumber === absentWeek);
    const isAbsentWeekLocked = targetWeekInfo?.isLocked === true;

    if (!isAdmin && isAbsentWeekLocked) {
      setAbsentModalError(
        `Tuần ${absentWeek} đã bị khóa trong Quản lý tuần học. Vui lòng chọn tuần chưa khóa hoặc liên hệ Quản trị viên để mở khóa.`
      );
      return;
    }

    if (selectedStudentNames.length === 0) {
      setAbsentModalError('Vui lòng chọn ít nhất một học sinh vắng!');
      return;
    }

    if (!absentDate) {
      setAbsentModalError('Vui lòng chọn ngày vắng!');
      return;
    }

    setSavingAbsent(true);
    setAbsentModalError(null);

    try {
      // Find category for Vắng CP vs Vắng KP
      const targetCat =
        absentType === 'CP'
          ? categories.find(
              (c) =>
                c.id === 'CAT_19' ||
                c.id === 'VANG_CP' ||
                c.name.toLowerCase().includes('vắng cp') ||
                c.name.toLowerCase().includes('có phép') ||
                c.type === 'absent_p'
            ) || {
              id: 'CAT_19',
              code: '',
              name: 'Vắng CP',
              penaltyPoints: 0,
              type: 'absent_p' as const,
            }
          : categories.find(
              (c) =>
                c.id === 'CAT_20' ||
                c.id === 'VANG_KP' ||
                c.name.toLowerCase().includes('vắng kp') ||
                c.name.toLowerCase().includes('không phép') ||
                c.type === 'absent_k'
            ) || {
              id: 'CAT_20',
              code: 'VP3.2',
              name: 'Vắng KP',
              penaltyPoints: 0,
              type: 'absent_k' as const,
            };

      const penaltyPerItem = targetCat.penaltyPoints || 0;
      const quantity = 1;
      const totalPenalty = penaltyPerItem * quantity;

      const records: Omit<InfractionRecord, 'id' | 'createdAt'>[] = selectedStudentNames.map(
        (sName) => ({
          week: absentWeek,
          date: absentDate,
          classId: absentClassId,
          studentName: sName,
          isCollective: false,
          categoryId: targetCat.id,
          categoryName: targetCat.name,
          quantity,
          penaltyPerItem,
          totalPenalty,
          note: absentNote.trim() || `${targetCat.name}: ${sName}`,
        })
      );

      let updatedStore: any;
      if (records.length === 1) {
        updatedStore = await apiAddInfraction(records[0], token);
      } else {
        updatedStore = await apiAddBulkInfractions(records, token);
      }

      // Đảm bảo dữ liệu đã lưu thành công lên Supabase và dọn sạch hàng đợi localStorage trước khi đóng hộp
      if (isGoogleSheetsConnected()) {
        const syncRes = await syncStoreToGoogleSheetsImmediately(updatedStore);
        if (!syncRes || !syncRes.success) {
          setAbsentModalError(
            `Không thể lưu lượt vắng lên Supabase (${syncRes?.message || 'Lỗi kết nối'}). Hộp nhập vắng không đóng để bảo toàn dữ liệu!`
          );
          setSavingAbsent(false);
          return;
        }
        clearPendingLocalChanges();
      } else {
        clearPendingLocalChanges();
      }

      onRefreshData(updatedStore);
      setMsg({
        type: 'success',
        text: `Đã ghi nhận thành công ${records.length} lượt ${targetCat.name} cho Chi đoàn ${absentClassId} (Tuần ${absentWeek})!`,
      });
      setIsQuickAbsentModalOpen(false);
      setSelectedStudentNames([]);
      setAbsentNote('');
      setCustomAbsentStudentName('');
    } catch (err: any) {
      setAbsentModalError(err.message || 'Không thể lưu lượt vắng');
    } finally {
      setSavingAbsent(false);
    }
  };

  const handleDelete = async (id: string, className: string, infWeek: number) => {
    if (!hasViphamPerm || !token) return;
    const isWeekLocked = weeks.find((w) => w.weekNumber === infWeek)?.isLocked === true;
    if (!isAdmin && isWeekLocked) {
      setMsg({ type: 'error', text: `Tuần ${infWeek} đã bị khóa trong Quản lý tuần học. Không thể xóa vi phạm.` });
      return;
    }
    if (!window.confirm(`Bạn có chắc chắn muốn xóa lượt vi phạm này của lớp ${className}?`)) return;

    try {
      const updatedStore = await apiDeleteInfraction(id, token);
      if (isGoogleSheetsConnected()) {
        await syncStoreToGoogleSheetsImmediately(updatedStore);
        clearPendingLocalChanges();
      } else {
        clearPendingLocalChanges();
      }
      onRefreshData(updatedStore);
      setMsg({ type: 'success', text: 'Đã xóa lượt vi phạm thành công!' });
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Xóa thất bại' });
    }
  };

  const startEdit = (inf: InfractionRecord) => {
    const isWeekLocked = weeks.find((w) => w.weekNumber === inf.week)?.isLocked === true;
    if (!isAdmin && isWeekLocked) {
      setMsg({ type: 'error', text: `Tuần ${inf.week} đã bị khóa trong Quản lý tuần học. Không thể sửa vi phạm.` });
      return;
    }
    setEditingRecord(inf);
    setEditClassId(inf.classId);
    const isColl = inf.isCollective === true || inf.studentName === 'Tập thể Chi đoàn';
    setEditIsCollective(isColl);

    const matchedClass = classes.find((c) => c.id === inf.classId);
    const studentInList = matchedClass?.students?.some((s) => s.name === inf.studentName);

    if (isColl) {
      setEditStudentName('');
      setEditCustomStudentName('');
    } else if (studentInList) {
      setEditStudentName(inf.studentName || '');
      setEditCustomStudentName('');
    } else {
      setEditStudentName('__CUSTOM__');
      setEditCustomStudentName(inf.studentName || '');
    }

    const matchedCat = categories.find((c) => c.id === inf.categoryId || c.name === inf.categoryName) || categories[0];
    setEditCategoryId(matchedCat?.id || categories[0]?.id || 'DI_TRE');
    setEditDate(inf.date || new Date().toISOString().split('T')[0]);
    setEditNote(inf.note || '');
    setIsEditModalOpen(true);
  };

  const handleEditClassChange = (newClassId: string) => {
    setEditClassId(newClassId);
    const newClass = classes.find((c) => c.id === newClassId);
    if (!editIsCollective) {
      if (newClass && newClass.students && newClass.students.length > 0) {
        setEditStudentName(newClass.students[0].name);
      } else {
        setEditStudentName('__CUSTOM__');
      }
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecord || !hasViphamPerm || !token) return;
    const isWeekLocked = weeks.find((w) => w.weekNumber === editingRecord.week)?.isLocked === true;
    if (!isAdmin && isWeekLocked) {
      setMsg({ type: 'error', text: `Tuần ${editingRecord.week} đã bị khóa trong Quản lý tuần học. Không thể lưu chỉnh sửa.` });
      return;
    }

    setSavingEdit(true);
    try {
      const finalCategory = selectedEditCategory || categories[0];
      const penaltyPerItem = finalCategory ? finalCategory.penaltyPoints : 0.25;
      const totalPenalty = penaltyPerItem; // Điểm trừ tự động lấy từ hệ thống theo nội dung vi phạm

      let finalStudentName = 'Tập thể Chi đoàn';
      if (!editIsCollective) {
        if (editStudentName === '__CUSTOM__') {
          finalStudentName = editCustomStudentName.trim() || 'Học sinh chưa rõ';
        } else if (editStudentName) {
          finalStudentName = editStudentName;
        } else {
          finalStudentName = 'Tập thể Chi đoàn';
        }
      }

      const updatedStore = await apiUpdateInfraction(
        editingRecord.id,
        {
          classId: editClassId,
          studentName: finalStudentName,
          isCollective: editIsCollective,
          categoryId: finalCategory.id,
          categoryName: finalCategory.name,
          date: editDate,
          quantity: 1,
          penaltyPerItem,
          totalPenalty,
          note: editNote.trim(),
        },
        token
      );

      if (isGoogleSheetsConnected()) {
        const syncRes = await syncStoreToGoogleSheetsImmediately(updatedStore);
        if (!syncRes || !syncRes.success) {
          setMsg({
            type: 'error',
            text: `Không thể lưu cập nhật lên Supabase (${syncRes?.message || 'Lỗi kết nối'}). Hộp sửa không đóng để bảo toàn dữ liệu!`,
          });
          setSavingEdit(false);
          return;
        }
        clearPendingLocalChanges();
      } else {
        clearPendingLocalChanges();
      }

      onRefreshData(updatedStore);
      setIsEditModalOpen(false);
      setEditingRecord(null);
      setMsg({
        type: 'success',
        text: `Đã cập nhật lượt vi phạm của ${editIsCollective ? 'Tập thể Chi đoàn' : finalStudentName} (Lớp ${editClassId}) và lưu Supabase thành công! (Điểm trừ: -${totalPenalty.toFixed(2)}đ)`,
      });
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message || 'Cập nhật thất bại' });
    } finally {
      setSavingEdit(false);
    }
  };

  const exportExcel = () => {
    const dataToExport = filteredInfractions.map((i, idx) => ({
      'STT': idx + 1,
      'TUẦN': i.week,
      'CHI ĐOÀN': i.classId,
      'HỌ TÊN HỌC SINH VI PHẠM': i.isCollective ? 'Tập thể Chi đoàn' : (i.studentName || 'Chưa rõ'),
      'NỘI DUNG VI PHẠM': i.categoryName,
      'NGÀY VI PHẠM': i.date,
      'ĐIỂM TRỪ': i.totalPenalty > 0 ? -i.totalPenalty : 0,
      'GHI CHÚ': i.note || '',
    }));

    const sheetSuffix = weekFilter === 'ALL' ? 'Tat_Ca_Cac_Tuan' : weekFilter === 'HK1' ? 'Hoc_Ky_I' : weekFilter === 'HK2' ? 'Hoc_Ky_II' : `Tuan_${weekFilter}`;
    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, `So_Vi_Pham_${sheetSuffix}`);
    XLSX.writeFile(workbook, `So_Vi_Pham_${sheetSuffix}.xlsx`);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Top Banner */}
      <div className="bg-[#00386E] text-white p-6 rounded-3xl shadow-sm border border-blue-900 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-white/15 rounded-2xl border border-white/20">
            <AlertTriangle className="w-8 h-8 text-amber-300" />
          </div>
          <div>
            <h2 className="text-2xl font-extrabold text-white tracking-tight uppercase">SỔ VI PHẠM</h2>
            <p className="text-xs text-blue-100 mt-1">
              {hasViphamPerm ? (
                <span>
                  Tài khoản: <strong className="text-amber-300 font-mono">{user?.fullName || user?.username}</strong> • Ghi nhận & Quản lý các lượt vi phạm
                </span>
              ) : (
                <span>Tổng hợp vi phạm được ghi nhận</span>
              )}
            </p>
          </div>
        </div>

        {/* Login notice or User status */}
        <div className="flex flex-wrap items-center gap-3">
          {!user ? (
            <button
              type="button"
              onClick={onOpenLoginModal}
              className="bg-white/10 hover:bg-white/20 px-3.5 py-2.5 rounded-2xl border border-white/20 flex items-center gap-2 text-xs font-semibold cursor-pointer transition-all active:scale-95 text-blue-100"
              title="Nhấn để đăng nhập vào hệ thống"
            >
              <Lock className="w-4 h-4 text-amber-300 shrink-0" />
              <span>Đăng nhập để thêm/sửa</span>
            </button>
          ) : !hasViphamPerm ? (
            <div className="bg-amber-500/20 px-4 py-2 rounded-2xl border border-amber-300/30 text-xs font-semibold text-amber-200">
              Tài khoản chưa có quyền nhập vi phạm (Chế độ Xem)
            </div>
          ) : isCurrentWeekLocked ? (
            <div
              className="bg-slate-900/80 px-4 py-2.5 rounded-2xl border border-slate-600 text-xs font-bold text-slate-300 flex items-center gap-2 shrink-0 shadow-xs"
              title={`Tuần ${targetWeekNum} đã bị khóa trong Quản lý tuần học. Không thể thêm mới vi phạm hoặc lượt vắng.`}
            >
              <Lock className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Tuần {targetWeekNum} đã khóa</span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openAddModal}
                className="bg-amber-500 hover:bg-amber-400 text-slate-950 px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 cursor-pointer transition-all shadow-sm active:scale-95 shrink-0"
                title="Ghi nhận lượt vi phạm mới"
              >
                <Plus className="w-4 h-4 text-slate-950 stroke-[2.5]" />
                <span>Thêm mới Vi phạm</span>
              </button>

              <button
                type="button"
                onClick={openQuickAbsentModal}
                className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 cursor-pointer transition-all shadow-sm active:scale-95 shrink-0"
                title="Nhập nhanh lượt vắng cho nhiều học sinh (Vắng CP / Vắng KP)"
              >
                <UserCheck className="w-4 h-4 text-slate-950 stroke-[2.5]" />
                <span>Nhập nhanh lượt vắng</span>
              </button>
            </div>
          )}

          <a
            href="https://angiang01-my.sharepoint.com/:x:/g/personal/npnguyen_angiang_itrithuc_vn/IQB6DnUrI7lmQpiDGdFN6jIgAR5R6nstvKH5JBOMSu4StiI?e=By72k1"
            target="_blank"
            rel="noopener noreferrer"
            className="bg-sky-500/25 hover:bg-sky-500/40 text-white px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 cursor-pointer transition-all border border-sky-300/40 shadow-xs shrink-0 active:scale-95"
            title="Mở bảng theo dõi xem trước vi phạm"
          >
            <ExternalLink className="w-4 h-4 text-sky-300 shrink-0" />
            <span>Xem trước vi phạm</span>
          </a>

          <button
            onClick={exportExcel}
            className="bg-white/15 hover:bg-white/25 text-white px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 cursor-pointer transition-all border border-white/20 shadow-xs shrink-0"
          >
            <Download className="w-4 h-4 text-amber-300" />
            <span>Xuất Excel</span>
          </button>
        </div>
      </div>

      {/* Messages */}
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

      {/* Modal Dialog: NHẬP LƯỢT VI PHẠM MỚI (TUẦN ...) */}
      {isAddModalOpen && (
        <div 
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200"
          onClick={() => {
            if (!saving) setIsAddModalOpen(false);
          }}
        >
          <div 
            className="bg-white w-full max-w-5xl rounded-3xl p-6 md:p-8 shadow-2xl border border-blue-100 my-auto relative animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-200">
              <div className="flex items-start gap-2.5">
                <div className="p-2 bg-amber-50 rounded-xl border border-amber-200 mt-0.5">
                  <ShieldAlert className="w-5 h-5 text-amber-600" />
                </div>
                <div>
                  <h3 className="text-slate-900 text-base font-extrabold flex items-center gap-2">
                    <span>NHẬP LƯỢT VI PHẠM MỚI</span>
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-blue-100 text-[#00529C] border border-blue-200">
                      TUẦN {modalWeek}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Chọn Tuần học, Chi đoàn, Học sinh vi phạm (hoặc vi phạm tập thể), Lỗi vi phạm và nhập Ghi chú.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={saving || !isAdmin}
                  onClick={() => {
                    if (!isAdmin) {
                      setMsg({ type: 'error', text: 'Chỉ tài khoản Quản trị viên (Admin) mới có quyền nhập vi phạm từ file Excel!' });
                      return;
                    }
                    setIsExcelOpen(true);
                  }}
                  className={`font-bold text-xs py-2 px-3.5 rounded-xl shadow-xs transition-all flex items-center gap-2 ${
                    !isAdmin
                      ? 'bg-slate-200 text-slate-400 cursor-not-allowed border border-slate-300'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer active:scale-95'
                  }`}
                  title={
                    !isAdmin
                      ? 'Chỉ tài khoản Quản trị viên (Admin) mới có quyền nhập vi phạm từ file Excel'
                      : 'Tải File Excel Lên'
                  }
                >
                  <FileSpreadsheet className={`w-4 h-4 ${!isAdmin ? 'text-slate-400' : 'text-emerald-200'}`} />
                  <span>Tải File Excel Lên</span>
                </button>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    if (!saving) setIsAddModalOpen(false);
                  }}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors disabled:opacity-50 cursor-pointer"
                  title="Đóng hộp thoại"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Notification when saving */}
            {saving && (
              <div className="mb-4 p-3.5 bg-blue-50 border border-blue-200 text-blue-900 rounded-2xl flex items-center gap-3 font-bold text-xs shadow-xs animate-pulse">
                <Loader2 className="w-4 h-4 animate-spin text-blue-600 shrink-0" />
                <span>Đang lưu vi phạm, vui lòng chờ...</span>
              </div>
            )}

            {/* Week locked warning if applicable */}
            {weeks.find((w) => w.weekNumber === modalWeek)?.isLocked && (
              <div
                className={`mb-4 p-3.5 rounded-2xl text-xs font-semibold flex items-center gap-2.5 border ${
                  isAdmin
                    ? 'bg-amber-50 text-amber-900 border-amber-200'
                    : 'bg-red-50 text-red-800 border-red-200'
                }`}
              >
                <Lock className={`w-4 h-4 shrink-0 ${isAdmin ? 'text-amber-600' : 'text-red-600'}`} />
                <span>
                  {isAdmin
                    ? `Lưu ý: Tuần ${modalWeek} đã bị khóa điểm thi đua dưới cờ. Với vai trò Quản trị viên (Admin), bạn vẫn có thể thêm/điều chỉnh vi phạm.`
                    : `Tuần ${modalWeek} đã bị khóa trong Quản lý tuần học. Vui lòng chọn tuần chưa khóa (như Tuần 7) hoặc liên hệ Quản trị viên để mở khóa.`}
                </span>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleAdd} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
                {/* 1. Chọn Tuần học */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    1. Chọn Tuần học <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={modalWeek}
                    onChange={(e) => setModalWeek(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
                  >
                    {weeks.map((w) => {
                      const locked = w.isLocked === true;
                      return (
                        <option key={w.weekNumber} value={w.weekNumber}>
                          Tuần {w.weekNumber} {locked ? '🔒 (Đã khóa)' : '🔓 (Mở)'}
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* 2. Chọn Chi đoàn */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">2. Chọn Chi đoàn</label>
                  <select
                    value={classId}
                    onChange={(e) => setClassId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
                  >
                    {sortedClasses.map((c) => (
                      <option key={c.id} value={c.id}>
                        Chi đoàn {c.name} ({c.group})
                      </option>
                    ))}
                  </select>
                </div>

                {/* 3. Chọn Họ tên Học sinh vi phạm hoặc Tích tập thể */}
                <div className="sm:col-span-2 bg-slate-50 p-2.5 rounded-2xl border border-slate-200">
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                      <User className="w-3.5 h-3.5 text-[#00529C]" />
                      <span>3. Họ tên Học sinh vi phạm</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 px-2 py-0.5 rounded-lg text-[11px] font-bold transition-colors">
                      <input
                        type="checkbox"
                        checked={isCollective}
                        onChange={(e) => setIsCollective(e.target.checked)}
                        className="w-3.5 h-3.5 accent-amber-600 rounded cursor-pointer"
                      />
                      <span>Vi phạm Tập thể</span>
                    </label>
                  </div>

                  {isCollective ? (
                    <div className="bg-amber-100/80 border border-amber-200 text-amber-900 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2">
                      <Users className="w-4 h-4 text-amber-700" />
                      <span>Đã chọn: Lỗi của Tập thể Chi đoàn {classId}</span>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <select
                        value={studentName}
                        onChange={(e) => setStudentName(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00529C]"
                      >
                        {selectedClass?.students && selectedClass.students.length > 0 ? (
                          selectedClass.students.map((st) => (
                            <option key={st.id} value={st.name}>
                              {st.name} ({st.role || 'Thành viên'})
                            </option>
                          ))
                        ) : (
                          <option value="">(Chưa có danh sách học sinh cho lớp này)</option>
                        )}
                        <option value="__CUSTOM__">+ Nhập tên học sinh khác...</option>
                      </select>

                      {studentName === '__CUSTOM__' && (
                        <input
                          type="text"
                          placeholder="Nhập họ và tên học sinh..."
                          value={customStudentName}
                          onChange={(e) => setCustomStudentName(e.target.value)}
                          className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00529C]"
                        />
                      )}
                    </div>
                  )}
                </div>

                {/* 4. Ngày vi phạm */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">4. Ngày vi phạm</label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
                  />
                </div>

                {/* 5. Chọn Lỗi vi phạm */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">5. Lỗi vi phạm</label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name} ({cat.penaltyPoints > 0 ? `-${cat.penaltyPoints}` : '0'})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 lg:grid-cols-6 gap-4 pt-2">
                {/* 6. Ghi chú (Full width remaining) */}
                <div className="sm:col-span-3 lg:col-span-5">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">6. Ghi chú chi tiết</label>
                  <input
                    type="text"
                    placeholder="Nhập ghi chú (ví dụ: Tiết 2 môn Toán, tái phạm lần 2...)"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
                  />
                </div>

                {/* Submit */}
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={saving || (!isAdmin && weeks.find((w) => w.weekNumber === modalWeek)?.isLocked === true)}
                    className="w-full bg-[#00529C] hover:bg-[#003E78] text-white font-bold text-xs py-2.5 px-4 rounded-xl shadow-xs active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed min-h-[44px]"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                    <span>{saving ? 'Đang lưu...' : 'Lưu Vi phạm'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Absent Entry Modal (Nhập nhanh lượt vắng) */}
      {isQuickAbsentModalOpen && (
        <div 
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200"
          onClick={() => {
            if (!savingAbsent) setIsQuickAbsentModalOpen(false);
          }}
        >
          <div 
            className="bg-white w-full max-w-4xl rounded-3xl p-6 md:p-8 shadow-2xl border border-emerald-100 my-auto relative animate-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-200 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shadow-2xs">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base md:text-lg font-black text-slate-900 flex items-center gap-2">
                    <span>NHẬP NHANH LƯỢT VẮNG</span>
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                      TUẦN {absentWeek}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Ghi nhận nhanh lượt vắng (có phép / không phép) cho nhiều học sinh cùng một lúc
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={savingAbsent}
                onClick={() => {
                  if (!savingAbsent) setIsQuickAbsentModalOpen(false);
                }}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Notification when saving */}
            {savingAbsent && (
              <div className="mb-4 p-3.5 bg-blue-50 border border-blue-200 text-blue-900 rounded-2xl flex items-center gap-3 font-bold text-xs shadow-xs animate-pulse shrink-0">
                <Loader2 className="w-4 h-4 animate-spin text-blue-600 shrink-0" />
                <span>Đang lưu lượt vắng, vui lòng chờ...</span>
              </div>
            )}

            {/* Week locked warning if applicable */}
            {weeks.find((w) => w.weekNumber === absentWeek)?.isLocked && (
              <div
                className={`mb-4 p-3.5 rounded-2xl text-xs font-semibold flex items-center gap-2.5 border shrink-0 ${
                  isAdmin
                    ? 'bg-amber-50 text-amber-900 border-amber-200'
                    : 'bg-red-50 text-red-800 border-red-200'
                }`}
              >
                <Lock className={`w-4 h-4 shrink-0 ${isAdmin ? 'text-amber-600' : 'text-red-600'}`} />
                <span>
                  {isAdmin
                    ? `Lưu ý: Tuần ${absentWeek} đã bị khóa điểm thi đua dưới cờ. Với vai trò Quản trị viên (Admin), bạn vẫn có thể thêm/điều chỉnh lượt vắng.`
                    : `Tuần ${absentWeek} đã bị khóa trong Quản lý tuần học. Vui lòng chọn tuần chưa khóa (như Tuần 7) hoặc liên hệ Quản trị viên để mở khóa.`}
                </span>
              </div>
            )}

            {/* Error in modal if any */}
            {absentModalError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-semibold flex items-center gap-2 shrink-0">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                <span>{absentModalError}</span>
              </div>
            )}

            {/* Modal Form Scrollable Body */}
            <form onSubmit={handleSaveQuickAbsent} className="flex-1 overflow-y-auto pr-1 space-y-4">
              {/* Row 1: Tuần học, Chi đoàn, Ngày vắng, và Phân loại vắng */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                {/* 1. Chọn Tuần học */}
                <div className="md:col-span-3">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    1. Tuần học <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={absentWeek}
                    onChange={(e) => setAbsentWeek(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {weeks.map((w) => {
                      const locked = w.isLocked === true;
                      return (
                        <option key={w.weekNumber} value={w.weekNumber}>
                          Tuần {w.weekNumber} {locked ? '🔒 (Đã khóa)' : '🔓 (Mở)'}
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* 2. Chọn Chi đoàn */}
                <div className="md:col-span-3">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    2. Chọn Chi đoàn
                  </label>
                  <select
                    value={absentClassId}
                    onChange={(e) => handleAbsentClassChange(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {sortedClasses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.group ? `(${c.group})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 3. Ngày vắng */}
                <div className="md:col-span-3">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    3. Ngày vắng
                  </label>
                  <input
                    type="date"
                    value={absentDate}
                    onChange={(e) => setAbsentDate(e.target.value)}
                    required
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                {/* 4. Phân loại Vắng (CP vs KP) */}
                <div className="md:col-span-3">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    4. Hình thức vắng
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setAbsentType('CP')}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                        absentType === 'CP'
                          ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-500/20 shadow-xs'
                          : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                            absentType === 'CP'
                              ? 'border-emerald-600 bg-emerald-600'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {absentType === 'CP' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                        </span>
                        <div>
                          <div className="font-extrabold text-xs text-emerald-950">Vắng CP</div>
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setAbsentType('KP')}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                        absentType === 'KP'
                          ? 'bg-rose-50 border-rose-500 ring-2 ring-rose-500/20 shadow-xs'
                          : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                            absentType === 'KP'
                              ? 'border-rose-600 bg-rose-600'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {absentType === 'KP' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                        </span>
                        <div>
                          <div className="font-extrabold text-xs text-rose-950">Vắng KP</div>
                        </div>
                      </div>
                    </button>
                  </div>
                </div>
              </div>

              {/* Row 2: Chọn tên học sinh (có thể chọn nhiều học sinh) */}
              <div className="bg-slate-50/80 border border-slate-200/90 rounded-2xl p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-emerald-600" />
                    <span className="text-xs font-black text-slate-800">
                      4. Chọn tên học sinh vắng của Chi đoàn {absentClassId}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      ({classRosterStudents.length} học sinh trong danh sách)
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                        selectedStudentNames.length > 0
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      Đã chọn: {selectedStudentNames.length} HS
                    </span>
                    {filteredRosterStudents.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          handleSelectAllStudents(filteredRosterStudents.map((s) => s.name))
                        }
                        className="text-xs font-bold text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                      >
                        Chọn tất cả ({filteredRosterStudents.length})
                      </button>
                    )}
                    {selectedStudentNames.length > 0 && (
                      <button
                        type="button"
                        onClick={handleDeselectAllStudents}
                        className="text-xs font-bold text-slate-600 hover:text-red-700 bg-white hover:bg-red-50 border border-slate-200 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                      >
                        Bỏ chọn tất cả
                      </button>
                    )}
                  </div>
                </div>

                {/* Filter Search Input */}
                <div className="relative mb-2.5">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={studentSearchQuery}
                    onChange={(e) => setStudentSearchQuery(e.target.value)}
                    placeholder="Tìm nhanh học sinh theo tên..."
                    className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  {studentSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setStudentSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Student Selection Grid */}
                <div className="max-h-48 overflow-y-auto p-2 bg-white border border-slate-200 rounded-xl">
                  {filteredRosterStudents.length === 0 ? (
                    <div className="py-6 text-center text-slate-400 text-xs">
                      {classRosterStudents.length === 0
                        ? `Lớp ${absentClassId} chưa có danh sách học sinh. Vui lòng nhập tên học sinh ở ô thêm bên dưới.`
                        : 'Không tìm thấy học sinh nào phù hợp từ khóa tìm kiếm.'}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5">
                      {filteredRosterStudents.map((st) => {
                        const isSelected = selectedStudentNames.includes(st.name);
                        return (
                          <div
                            key={st.name}
                            onClick={() => toggleStudent(st.name)}
                            className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border text-xs cursor-pointer select-none transition-all ${
                              isSelected
                                ? 'bg-emerald-50 border-emerald-400 text-emerald-950 font-bold shadow-2xs'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300'
                            }`}
                          >
                            <div
                              className={`w-4 h-4 rounded flex items-center justify-center border transition-colors shrink-0 ${
                                isSelected
                                  ? 'bg-emerald-600 border-emerald-600 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                            </div>
                            <span className="truncate flex-1">{st.name}</span>
                            {st.role && (
                              <span className="text-[10px] text-slate-400 font-normal shrink-0">
                                {st.role}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Manual Add Student Input */}
                <div className="mt-2.5 flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="+ Thêm tên học sinh ngoài danh sách (hoặc phân cách dấu phẩy)..."
                    value={customAbsentStudentName}
                    onChange={(e) => setCustomAbsentStudentName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomStudent();
                      }
                    }}
                    className="flex-1 bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomStudent}
                    disabled={!customAbsentStudentName.trim()}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
                      customAbsentStudentName.trim()
                        ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                        : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    + Thêm HS
                  </button>
                </div>

                {/* Selected Students Tag Cloud */}
                {selectedStudentNames.length > 0 && (
                  <div className="mt-2.5 pt-2 border-t border-slate-200">
                    <div className="text-[11px] font-bold text-slate-700 mb-1.5 flex items-center justify-between">
                      <span>
                        Danh sách học sinh được chọn ({selectedStudentNames.length} em):
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                      {selectedStudentNames.map((name) => (
                        <span
                          key={name}
                          className="inline-flex items-center gap-1 bg-emerald-50 border border-emerald-300 text-emerald-950 text-xs px-2 py-0.5 rounded-lg shadow-2xs font-semibold"
                        >
                          <span>{name}</span>
                          <button
                            type="button"
                            onClick={() => toggleStudent(name)}
                            className="text-slate-400 hover:text-red-600 cursor-pointer ml-0.5"
                            title="Bỏ chọn học sinh này"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Row 3: Ghi chú */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  5. Ghi chú
                </label>
                <input
                  type="text"
                  placeholder="Nhập ghi chú (ví dụ: Sáng hoặc Chiều)"
                  value={absentNote}
                  onChange={(e) => setAbsentNote(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              {/* Footer / Submit */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 shrink-0">
                <div className="text-xs text-slate-600">
                  Lớp: <strong className="text-slate-900">{absentClassId}</strong> • Đã chọn:{' '}
                  <strong className="text-emerald-700">{selectedStudentNames.length}</strong> học sinh •{' '}
                  <strong className={absentType === 'CP' ? 'text-emerald-600' : 'text-rose-600'}>
                    {absentType === 'CP' ? 'Vắng CP' : 'Vắng KP'}
                  </strong>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={savingAbsent}
                    onClick={() => {
                      if (!savingAbsent) setIsQuickAbsentModalOpen(false);
                    }}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all cursor-pointer disabled:opacity-50 min-h-[44px]"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={
                      savingAbsent ||
                      selectedStudentNames.length === 0 ||
                      (!isAdmin && weeks.find((w) => w.weekNumber === absentWeek)?.isLocked === true)
                    }
                    className={`px-5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all shadow-xs min-h-[44px] ${
                      savingAbsent ||
                      selectedStudentNames.length === 0 ||
                      (!isAdmin && weeks.find((w) => w.weekNumber === absentWeek)?.isLocked === true)
                        ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer active:scale-95'
                    }`}
                  >
                    {savingAbsent ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserCheck className="w-4 h-4" />}
                    <span>
                      {savingAbsent
                        ? 'Đang lưu, vui lòng chờ...'
                        : `Lưu (${selectedStudentNames.length} HS)`}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Infraction Modal */}
      {isEditModalOpen && editingRecord && (
        <div 
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200"
          onClick={() => {
            if (!savingEdit) setIsEditModalOpen(false);
          }}
        >
          <div 
            className="bg-white w-full max-w-5xl rounded-3xl p-6 md:p-8 shadow-2xl border border-blue-100 my-auto relative animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-200">
              <div className="flex items-start gap-2.5">
                <div className="p-2 bg-blue-50 rounded-xl border border-blue-200 mt-0.5">
                  <Edit2 className="w-5 h-5 text-[#00529C]" />
                </div>
                <div>
                  <h3 className="text-slate-900 text-base font-extrabold flex items-center gap-2">
                    <span>SỬA LƯỢT VI PHẠM (TUẦN {editingRecord.week})</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Cho phép chỉnh sửa Chi đoàn, Họ tên học sinh, Nội dung vi phạm, Ngày vi phạm và Ghi chú. Điểm trừ tự động áp dụng theo hệ thống.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={savingEdit}
                onClick={() => {
                  if (!savingEdit) setIsEditModalOpen(false);
                }}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors disabled:opacity-50"
                title="Đóng"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Notification when saving */}
            {savingEdit && (
              <div className="mb-4 p-3.5 bg-blue-50 border border-blue-200 text-blue-900 rounded-2xl flex items-center gap-3 font-bold text-xs shadow-xs animate-pulse">
                <Loader2 className="w-4 h-4 animate-spin text-blue-600 shrink-0" />
                <span>Đang lưu, vui lòng chờ...</span>
              </div>
            )}

            {/* Edit Form */}
            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                {/* 1. Chi đoàn */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">1. Chi đoàn</label>
                  <select
                    value={editClassId}
                    onChange={(e) => handleEditClassChange(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
                  >
                    {sortedClasses.map((c) => (
                      <option key={c.id} value={c.id}>
                        Chi đoàn {c.name} ({c.group})
                      </option>
                    ))}
                  </select>
                </div>

                {/* 2. Họ tên Học sinh vi phạm hoặc Tích tập thể */}
                <div className="sm:col-span-2 bg-slate-50 p-2.5 rounded-2xl border border-slate-200">
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                      <User className="w-3.5 h-3.5 text-[#00529C]" />
                      <span>2. Họ tên Học sinh vi phạm</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 px-2 py-0.5 rounded-lg text-[11px] font-bold transition-colors">
                      <input
                        type="checkbox"
                        checked={editIsCollective}
                        onChange={(e) => setEditIsCollective(e.target.checked)}
                        className="w-3.5 h-3.5 accent-amber-600 rounded cursor-pointer"
                      />
                      <span>Vi phạm của Tập thể Chi đoàn</span>
                    </label>
                  </div>

                  {editIsCollective ? (
                    <div className="bg-amber-100/80 border border-amber-200 text-amber-900 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2">
                      <Users className="w-4 h-4 text-amber-700" />
                      <span>Đã chọn: Lỗi của Tập thể Chi đoàn {editClassId}</span>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <select
                        value={editStudentName}
                        onChange={(e) => setEditStudentName(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00529C]"
                      >
                        {selectedEditClass?.students && selectedEditClass.students.length > 0 ? (
                          selectedEditClass.students.map((st) => (
                            <option key={st.id} value={st.name}>
                              {st.name} ({st.role || 'Thành viên'})
                            </option>
                          ))
                        ) : (
                          <option value="">(Chưa có danh sách học sinh cho lớp này)</option>
                        )}
                        <option value="__CUSTOM__">+ Nhập tên học sinh khác...</option>
                      </select>

                      {editStudentName === '__CUSTOM__' && (
                        <input
                          type="text"
                          placeholder="Nhập họ và tên học sinh..."
                          value={editCustomStudentName}
                          onChange={(e) => setEditCustomStudentName(e.target.value)}
                          className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00529C]"
                        />
                      )}
                    </div>
                  )}
                </div>

                {/* 3. Ngày vi phạm */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">3. Ngày vi phạm</label>
                  <input
                    type="date"
                    required
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
                  />
                </div>

                {/* 4. Nội dung vi phạm */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">4. Nội dung vi phạm</label>
                  <select
                    value={editCategoryId}
                    onChange={(e) => setEditCategoryId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name} ({cat.penaltyPoints > 0 ? `-${cat.penaltyPoints}` : '0'})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Second Row */}
              <div className="grid grid-cols-1 sm:grid-cols-4 lg:grid-cols-6 gap-4 pt-2">
                {/* 5. Điểm trừ (Không cho phép sửa) */}
                <div className="sm:col-span-1">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center justify-between">
                    <span>5. Điểm trừ</span>
                    <span className="text-[10px] text-red-600 font-extrabold flex items-center gap-0.5">
                      <Lock className="w-3 h-3" /> Tự động
                    </span>
                  </label>
                  <div className="w-full bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-xs font-mono font-black text-red-600 flex items-center justify-between">
                    <span>{autoCalculatedPenalty > 0 ? `-${autoCalculatedPenalty.toFixed(2)}đ` : '0.00đ'}</span>
                    <span className="text-[10px] text-slate-500 font-semibold">(Theo lỗi)</span>
                  </div>
                </div>

                {/* 6. Ghi chú chi tiết */}
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">6. Ghi chú chi tiết</label>
                  <input
                    type="text"
                    placeholder="Nhập ghi chú chi tiết..."
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
                  />
                </div>

                {/* Submit & Cancel Buttons */}
                <div className="sm:col-span-1 lg:col-span-2 flex items-end gap-2">
                  <button
                    type="button"
                    disabled={savingEdit}
                    onClick={() => {
                      if (!savingEdit) setIsEditModalOpen(false);
                    }}
                    className="w-1/3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs py-2.5 px-3 rounded-xl transition-all cursor-pointer text-center disabled:opacity-50 min-h-[44px]"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="w-2/3 bg-[#00529C] hover:bg-[#003E78] text-white font-bold text-xs py-2.5 px-4 rounded-xl shadow-xs active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-75 min-h-[44px]"
                  >
                    {savingEdit ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    <span>{savingEdit ? 'Đang lưu, vui lòng chờ...' : 'Lưu thay đổi'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Excel Importer Modal */}
      <ExcelInfractionImporter
        isOpen={isExcelOpen}
        onClose={() => setIsExcelOpen(false)}
        token={token}
        isAdmin={isAdmin}
        selectedWeek={selectedWeek}
        classes={classes}
        categories={categories}
        infractions={infractions}
        onRefreshData={onRefreshData}
      />

      {/* Filter Controls */}
      <div className="bg-white p-4 rounded-3xl shadow-xs border border-blue-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Week Selector */}
        <div>
          <label className="block text-[11px] font-bold text-blue-900 mb-1 uppercase tracking-wider">Tuần học / Học kì</label>
          <select
            value={weekFilter}
            onChange={(e) => {
              const val = e.target.value;
              setWeekFilter(val);
              const num = Number(val);
              if (!isNaN(num) && num > 0) {
                onSelectWeek(num);
              }
            }}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
          >
            <option value="ALL">🌟 Tất cả các tuần (Tuần 1 - 35)</option>
            <option value="HK1">📚 Học kì I (Tuần 1 - 18)</option>
            <option value="HK2">📖 Học kì II (Tuần 19 - 35)</option>
            <optgroup label="─── TỪNG TUẦN CỤ THỂ ───">
              {weeks.map((w) => (
                <option key={w.weekNumber} value={String(w.weekNumber)}>
                  Tuần {w.weekNumber} ({w.startDate} - {w.endDate})
                </option>
              ))}
            </optgroup>
          </select>
        </div>

        {/* Class Filter */}
        <div>
          <label className="block text-[11px] font-bold text-blue-900 mb-1 uppercase tracking-wider">Lớp / Chi đoàn</label>
          <select
            value={filterClass}
            onChange={(e) => setFilterClass(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
          >
            <option value="ALL">Tất cả các lớp ({classes.length} Lớp)</option>
            {sortedClasses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.group})
              </option>
            ))}
          </select>
        </div>

        {/* Category Filter */}
        <div>
          <label className="block text-[11px] font-bold text-blue-900 mb-1 uppercase tracking-wider">Loại lỗi vi phạm</label>
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
          >
            <option value="ALL">Tất cả lỗi vi phạm</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name} ({cat.penaltyPoints > 0 ? `-${cat.penaltyPoints}` : '0'})
              </option>
            ))}
          </select>
        </div>

        {/* Search Bar */}
        <div>
          <label className="block text-[11px] font-bold text-blue-900 mb-1 uppercase tracking-wider">Tìm từ khóa</label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Nhập tên học sinh, lớp, lỗi..."
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00529C]"
            />
          </div>
        </div>
      </div>

      {/* Infractions Table */}
      <div className="bg-white rounded-3xl shadow-xs border border-blue-100 overflow-hidden">
        <div className="px-6 py-4 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-slate-900 text-xs font-bold font-mono uppercase">
            DANH SÁCH LƯỢT VI PHẠM {weekFilter === 'ALL' ? 'TẤT CẢ CÁC TUẦN' : weekFilter === 'HK1' ? 'HỌC KÌ I (TUẦN 1 - 18)' : weekFilter === 'HK2' ? 'HỌC KÌ II (TUẦN 19 - 35)' : `TUẦN ${weekFilter}`} (Tổng số: {totalInfractions.toLocaleString('vi-VN')} lượt)
          </h3>

          {/* Quick page size selector */}
          <div className="flex items-center gap-2 text-xs text-slate-600 font-medium">
            <span>Hiển thị:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                const val = e.target.value === 'ALL' ? 'ALL' : Number(e.target.value);
                setPageSize(val);
              }}
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00529C]"
            >
              <option value={30}>30 dòng / trang</option>
              <option value={50}>50 dòng / trang</option>
              <option value={100}>100 dòng / trang</option>
              <option value={200}>200 dòng / trang</option>
              <option value="ALL">Xem tất cả ({totalInfractions.toLocaleString('vi-VN')} dòng)</option>
            </select>
          </div>
        </div>

        {filteredInfractions.length === 0 ? (
          <div className="p-12 text-center text-slate-500">
            <p className="font-semibold text-sm">Không tìm thấy lượt vi phạm nào phù hợp với bộ lọc.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200 uppercase tracking-wider">
                  <th className="py-3 px-4 w-28 text-center">CHI ĐOÀN</th>
                  <th className="py-3 px-4">HỌ TÊN HỌC SINH VI PHẠM</th>
                  <th className="py-3 px-4">NỘI DUNG VI PHẠM</th>
                  <th className="py-3 px-4 w-32 text-center">NGÀY VI PHẠM</th>
                  <th className="py-3 px-4 text-center w-28 font-bold">ĐIỂM TRỪ</th>
                  <th className="py-3 px-4">GHI CHÚ</th>
                  {hasViphamPerm && <th className="py-3 px-4 text-center w-24">THAO TÁC</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                {paginatedInfractions.map((inf) => {
                  return (
                    <tr key={inf.id} className="hover:bg-blue-50/40">
                      {/* 1. CHI ĐOÀN */}
                      <td className="py-3 px-4 font-bold text-[#00529C] text-center">{inf.classId}</td>

                      {/* 2. HỌ TÊN HỌC SINH VI PHẠM */}
                      <td className="py-3 px-4">
                        {inf.isCollective || inf.studentName === 'Tập thể Chi đoàn' ? (
                          <span className="px-2 py-0.5 bg-amber-100 text-amber-900 border border-amber-200 rounded text-[10px] font-bold">
                            Tập thể Chi đoàn
                          </span>
                        ) : (
                          <span className="font-bold text-slate-900">{inf.studentName || 'Chưa rõ'}</span>
                        )}
                      </td>

                      {/* 3. NỘI DUNG VI PHẠM */}
                      <td className="py-3 px-4 font-bold text-slate-900">{inf.categoryName}</td>

                      {/* 4. NGÀY VI PHẠM */}
                      <td className="py-3 px-4 text-slate-600 font-mono text-center">
                        <div>{formatDateDMY(inf.date)}</div>
                        {(weekFilter === 'ALL' || weekFilter === 'HK1' || weekFilter === 'HK2') && (
                          <span className="inline-block mt-0.5 text-[10px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.2 rounded border border-blue-200">
                            Tuần {inf.week}
                          </span>
                        )}
                      </td>

                      {/* 5. ĐIỂM TRỪ */}
                      <td className="py-3 px-4 text-center font-mono font-bold text-red-600">
                        {Math.round(inf.totalPenalty) > 0 ? `-${Math.round(inf.totalPenalty)}` : '0'}
                      </td>

                      {/* 6. GHI CHÚ */}
                      <td className="py-3 px-4 text-slate-600 italic">
                        {inf.note || '-'}
                      </td>

                      {/* 7. THAO TÁC */}
                      {hasViphamPerm && (
                        <td className="py-3 px-4 text-center">
                          {(() => {
                            const w = weeks.find((x) => x.weekNumber === inf.week);
                            const isInfWeekLocked = w ? (typeof w.isFlagLocked === 'boolean' ? w.isFlagLocked : !!w.isLocked) : false;
                            if (isInfWeekLocked) {
                              return (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-400 text-[10px] font-bold" title={`Tuần ${inf.week} đã bị khóa`}>
                                  <Lock className="w-3 h-3 text-slate-400" />
                                  <span>Đã khóa</span>
                                </span>
                              );
                            }
                            return (
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  onClick={() => startEdit(inf)}
                                  className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded cursor-pointer"
                                  title="Sửa lượt vi phạm"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => handleDelete(inf.id, inf.classId, inf.week)}
                                  className="p-1 text-red-600 hover:text-red-800 hover:bg-red-50 rounded cursor-pointer"
                                  title="Xóa lượt vi phạm"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            );
                          })()}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Controls Footer */}
        {totalPages > 1 && pageSize !== 'ALL' && (
          <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <div className="text-slate-600 font-medium">
              Đang xem dòng <span className="font-bold text-slate-900">{(currentSafePage - 1) * Number(pageSize) + 1}</span> -{' '}
              <span className="font-bold text-slate-900">
                {Math.min(currentSafePage * Number(pageSize), totalInfractions)}
              </span>{' '}
              trong tổng số <span className="font-bold text-[#00529C]">{totalInfractions.toLocaleString('vi-VN')}</span> bản ghi
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentSafePage <= 1}
                onClick={() => setCurrentPage(1)}
                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-slate-700 cursor-pointer"
                title="Về trang đầu"
              >
                <ChevronsLeft className="w-4 h-4" />
              </button>

              <button
                type="button"
                disabled={currentSafePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-slate-700 cursor-pointer"
                title="Trang trước"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <span className="px-3 py-1 bg-white border border-slate-200 rounded-lg font-bold text-slate-800">
                Trang {currentSafePage} / {totalPages}
              </span>

              <button
                type="button"
                disabled={currentSafePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-slate-700 cursor-pointer"
                title="Trang kế tiếp"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                disabled={currentSafePage >= totalPages}
                onClick={() => setCurrentPage(totalPages)}
                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-slate-700 cursor-pointer"
                title="Đến trang cuối"
              >
                <ChevronsRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

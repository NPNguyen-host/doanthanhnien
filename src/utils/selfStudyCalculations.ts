import {
  ClassItem,
  WeekInfo,
  SelfStudyScore,
  SelfStudySessionScore,
  TeacherGradingEvaluation,
  SelfStudyConfig,
  isWeekSelfStudyDisabled,
} from '../types';

export const computeTeacherTotal = (evalScore?: TeacherGradingEvaluation): number => {
  if (!evalScore) return 100;
  const c = Number(evalScore.criteriaChuyenCan ?? 20);
  const h = Number(evalScore.criteriaHinhThuc ?? 20);
  const n = Number(evalScore.criteriaNoiDung ?? 20);
  const ne = Number(evalScore.criteriaNeNep ?? 20);
  const kq = Number(evalScore.criteriaKetQua ?? 20);
  return Math.round((c + h + n + ne + kq) * 100) / 100;
};

export const getSessionScores = (s?: SelfStudySessionScore) => {
  if (!s) return { scoreGV1: 100, scoreGV2: 100, sessionAvg: 100 };
  let scoreGV1 = 100;
  let scoreGV2 = 100;

  if (s.teacher1Score) {
    scoreGV1 = computeTeacherTotal(s.teacher1Score);
  } else if (s.scoreTeacher1 !== undefined) {
    scoreGV1 = Number(s.scoreTeacher1);
  } else if (s.criteriaChuyenCan !== undefined) {
    const c = Number(s.criteriaChuyenCan ?? 20);
    const h = Number(s.criteriaHinhThuc ?? 20);
    const n = Number(s.criteriaNoiDung ?? 20);
    const ne = Number(s.criteriaNeNep ?? 20);
    const kq = Number(s.criteriaKetQua ?? 20);
    scoreGV1 = Math.round((c + h + n + ne + kq) * 100) / 100;
  }

  if (s.teacher2Score) {
    scoreGV2 = computeTeacherTotal(s.teacher2Score);
  } else if (s.scoreTeacher2 !== undefined) {
    scoreGV2 = Number(s.scoreTeacher2);
  } else if (s.criteriaChuyenCan !== undefined) {
    const c = Number(s.criteriaChuyenCan ?? 20);
    const h = Number(s.criteriaHinhThuc ?? 20);
    const n = Number(s.criteriaNoiDung ?? 20);
    const ne = Number(s.criteriaNeNep ?? 20);
    const kq = Number(s.criteriaKetQua ?? 20);
    scoreGV2 = Math.round((c + h + n + ne + kq) * 100) / 100;
  }

  const sessionAvg = Math.round(((scoreGV1 + scoreGV2) / 2) * 100) / 100;
  return { scoreGV1, scoreGV2, sessionAvg };
};

export const createDefaultSessions = (
  grade: number,
  className: string,
  selfStudyConfig?: SelfStudyConfig
): SelfStudySessionScore[] => {
  const group = selfStudyConfig?.groups?.find(
    (g) => (g.grades && g.grades.includes(grade)) || g.grade === grade
  );
  const sessionsCount = group?.sessionsPerWeek || 3;
  const days = group?.daysOfWeek || ['Thứ 3', 'Thứ 5', 'Thứ 7'];

  return Array.from({ length: sessionsCount }).map((_, idx) => {
    const sessionNum = idx + 1;
    const day = days[idx] || `Buổi ${sessionNum}`;
    const pair = group?.sessionTeachers?.[sessionNum] || { teacher1: '', teacher2: '' };
    const sup =
      group?.supervisors?.[idx] ||
      (pair.teacher1 && pair.teacher2
        ? `${pair.teacher1} & ${pair.teacher2}`
        : `GV phụ trách Khối ${grade} (Buổi ${sessionNum})`);

    const t1Eval: TeacherGradingEvaluation = {
      teacherUsername: pair.teacher1,
      teacherName: pair.teacher1,
      criteriaChuyenCan: 20,
      criteriaHinhThuc: 20,
      criteriaNoiDung: 20,
      criteriaNeNep: 20,
      criteriaKetQua: 20,
      teacherComment: '',
      totalScore: 100,
      isGraded: false,
    };

    const t2Eval: TeacherGradingEvaluation = {
      teacherUsername: pair.teacher2,
      teacherName: pair.teacher2,
      criteriaChuyenCan: 20,
      criteriaHinhThuc: 20,
      criteriaNoiDung: 20,
      criteriaNeNep: 20,
      criteriaKetQua: 20,
      teacherComment: '',
      totalScore: 100,
      isGraded: false,
    };

    return {
      sessionNumber: sessionNum,
      sessionName: `Buổi ${sessionNum} (${day})`,
      dayOfWeek: day,
      teacher1: pair.teacher1,
      teacher2: pair.teacher2,
      teacher1Name: pair.teacher1,
      teacher2Name: pair.teacher2,
      teacherInCharge: sup,
      supervisor: sup,
      teacher1Score: t1Eval,
      teacher2Score: t2Eval,
      scoreTeacher1: 100,
      scoreTeacher2: 100,
      criteriaChuyenCan: 20,
      criteriaHinhThuc: 20,
      criteriaNoiDung: 20,
      criteriaNeNep: 20,
      criteriaKetQua: 20,
      teacherComment: '',
      totalScore: 100,
      attendanceRate: 100,
      note: '',
    };
  });
};

export function getAttendedSessionsCount(
  scoreObj?: Partial<SelfStudyScore> | null,
  maxPlannedSessions: number = 3
): number {
  if (!scoreObj) return maxPlannedSessions;
  if (scoreObj.isExempt) return 0;
  if (Array.isArray(scoreObj.sessions) && scoreObj.sessions.length > 0) {
    const validSessions = scoreObj.sessions.slice(0, maxPlannedSessions);
    const active = validSessions.filter((s) => !s.isExempt);
    return active.length;
  }
  if (scoreObj.sessionsCount !== undefined) {
    return scoreObj.sessionsCount;
  }
  return maxPlannedSessions;
}

export function hasScoresInWeek(
  w: number,
  selfStudyScores: SelfStudyScore[],
  weeks: WeekInfo[]
): boolean {
  const wkObj = weeks.find((wk) => wk.weekNumber === w);
  if (isWeekSelfStudyDisabled(wkObj)) return false;
  return selfStudyScores.some(
    (s) =>
      s.week === w &&
      ((Array.isArray(s.sessions) && s.sessions.length > 0) || (s.score !== undefined && s.score > 0))
  );
}

export interface ClassWeeklySelfStudyResult {
  avgScore: number;
  isExempt: boolean;
  hasScore: boolean;
  hasFlag: boolean;
  sessions: SelfStudySessionScore[];
  attendedCount: number;
  totalPlannedSessions: number;
}

export function computeClassWeeklySelfStudyResult(
  cls: ClassItem,
  weekNumber: number,
  selfStudyScores: SelfStudyScore[],
  weeks: WeekInfo[],
  selfStudyConfig?: SelfStudyConfig
): ClassWeeklySelfStudyResult {
  const wkObj = weeks.find((w) => w.weekNumber === weekNumber);
  const isWeekDisabled = isWeekSelfStudyDisabled(wkObj);

  const group = selfStudyConfig?.groups?.find(
    (g) => (g.grades && g.grades.includes(cls.grade)) || g.grade === cls.grade
  );
  const sessionsCount = group?.sessionsPerWeek ?? 3;

  if (isWeekDisabled) {
    return {
      avgScore: 0,
      isExempt: true,
      hasScore: false,
      hasFlag: false,
      sessions: [],
      attendedCount: 0,
      totalPlannedSessions: 0,
    };
  }

  const weekHasData = hasScoresInWeek(weekNumber, selfStudyScores, weeks);
  const existing = selfStudyScores.find((s) => s.week === weekNumber && s.classId === cls.id);

  if (!existing && !weekHasData) {
    return {
      avgScore: 0,
      isExempt: false,
      hasScore: false,
      hasFlag: false,
      sessions: [],
      attendedCount: 0,
      totalPlannedSessions: sessionsCount,
    };
  }

  let sessions: SelfStudySessionScore[];
  if (existing && Array.isArray(existing.sessions) && existing.sessions.length > 0) {
    sessions = existing.sessions;
  } else {
    sessions = createDefaultSessions(cls.grade, cls.name, selfStudyConfig);
  }

  const validSessions = sessions.slice(0, sessionsCount);
  const activeSessions = validSessions.filter((s) => !s.isExempt);
  const isClassExempt = Boolean(existing?.isExempt) || activeSessions.length === 0;

  let avg = 0;
  if (isClassExempt) {
    avg = 0;
  } else if (activeSessions.length > 0) {
    const sum = activeSessions.reduce((acc, curr) => acc + getSessionScores(curr).sessionAvg, 0);
    avg = Math.round((sum / activeSessions.length) * 100) / 100;
  } else if (existing?.score !== undefined) {
    avg = existing.score > 10 ? existing.score : existing.score * 10;
  } else {
    avg = 100;
  }

  const attendedCount = isClassExempt
    ? 0
    : existing && (!existing.sessions || existing.sessions.length === 0) && existing.sessionsCount !== undefined
    ? existing.sessionsCount
    : activeSessions.length;

  return {
    avgScore: isClassExempt ? 0 : avg,
    isExempt: isClassExempt,
    hasScore: true,
    hasFlag: Boolean(existing?.hasFlag),
    sessions,
    attendedCount,
    totalPlannedSessions: sessionsCount,
  };
}

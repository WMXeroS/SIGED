import type { Activity, DashboardFilters, PermissionsMap, ProfileType } from '../types/siged';

export const MONTHS_2026 = [
  { num: 1, label: 'Ene' },
  { num: 2, label: 'Feb' },
  { num: 3, label: 'Mar' },
  { num: 4, label: 'Abr' },
  { num: 5, label: 'May' },
  { num: 6, label: 'Jun' },
  { num: 7, label: 'Jul' },
  { num: 8, label: 'Ago' },
  { num: 9, label: 'Sep' },
  { num: 10, label: 'Oct' },
  { num: 11, label: 'Nov' },
  { num: 12, label: 'Dic' },
];

export function defaultPermissionsForProfile(profile: ProfileType): PermissionsMap {
  if (profile === 'admin') {
    return {
      viewGlobalDashboard: true,
      exportExcel: true,
      createActivities: true,
      editOwnActivities: true,
      editDueDates: true,
      gradeActivities: true,
      deleteActivities: true,
      configurePenalties: true,
      manageUsers: true,
      manageCatalogs: true,
    };
  }
  if (profile === 'subdirectora') {
    return {
      viewGlobalDashboard: true,
      exportExcel: true,
      createActivities: true,
      editOwnActivities: true,
      editDueDates: true,
      gradeActivities: true,
      deleteActivities: true,
      configurePenalties: true,
      manageUsers: false,
      manageCatalogs: false,
    };
  }
  if (profile === 'director') {
    return {
      viewGlobalDashboard: true,
      exportExcel: true,
      createActivities: false,
      editOwnActivities: false,
      editDueDates: false,
      gradeActivities: false,
      deleteActivities: false,
      configurePenalties: false,
      manageUsers: false,
      manageCatalogs: false,
    };
  }
  return {
    viewGlobalDashboard: false,
    exportExcel: false,
    createActivities: true,
    editOwnActivities: true,
    editDueDates: false,
    gradeActivities: false,
    deleteActivities: false,
    configurePenalties: false,
    manageUsers: false,
    manageCatalogs: false,
  };
}

export function generateLocalBaseUsername(fullName: string): string {
  const normalized = fullName
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\s]/g, '')
    .toLowerCase()
    .trim();
  const tokens = normalized.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return '';
  if (tokens.length === 1) return tokens[0];
  const surname = tokens.length >= 4 ? tokens[2] : tokens[1];
  return `${tokens[0][0]}${surname}`;
}

export function filterActivities(
  activities: Activity[],
  filters: DashboardFilters,
  isGlobalView: boolean,
  currentUserId: number,
): Activity[] {
  return activities.filter((act) => {
    // Aislamiento estricto en frontend para Gestor
    if (!isGlobalView && act.user_id !== currentUserId) {
      return false;
    }
    if (filters.months.length > 0) {
      const m = Number(act.record_date.slice(5, 7));
      if (!filters.months.includes(m)) return false;
    }
    if (filters.priorities.length > 0 && !filters.priorities.includes(act.priority)) {
      return false;
    }
    if (filters.weeks.length > 0 && !filters.weeks.includes(act.iso_week)) {
      return false;
    }
    if (isGlobalView) {
      if (filters.userIds.length > 0 && !filters.userIds.includes(act.user_id)) {
        return false;
      }
      if (filters.roles.length > 0 && !filters.roles.includes(act.role_name)) {
        return false;
      }
      if (filters.teams.length > 0 && !filters.teams.includes(act.team_name)) {
        return false;
      }
    }
    if (filters.origins.length > 0 && !filters.origins.includes(act.origin)) {
      return false;
    }
    return true;
  });
}

export function average(nums: number[]): number {
  if (nums.length === 0) return 0;
  return Number((nums.reduce((acc, v) => acc + v, 0) / nums.length).toFixed(2));
}

export interface KpiSummary {
  totalActivities: number;
  highPriorityCount: number;
  totalHours: number;
  avgProductivity: number;
  avgQuality: number | null;
  avgTimeliness: number | null;
  totalBonus: number;
  totalPenalty: number;
  netPoints: number;
  pendingGradeCount: number;
  idActual: number;
  idGlobal: number;
}

export function computeKpiSummary(filtered: Activity[], allScoped: Activity[]): KpiSummary {
  const withIdFiltered = filtered.filter((a) => a.id_final !== null);
  const withIdAll = allScoped.filter((a) => a.id_final !== null);
  const withQual = filtered.filter((a) => a.quality_score !== null);
  const withTime = filtered.filter((a) => a.timeliness_score !== null);

  const totalBonus = Number(filtered.reduce((s, a) => s + a.bonus_points, 0).toFixed(1));
  const totalPenalty = Number(filtered.reduce((s, a) => s + a.penalty_points, 0).toFixed(1));

  return {
    totalActivities: filtered.length,
    highPriorityCount: filtered.filter((a) => a.priority === 'Alta').length,
    totalHours: Number(filtered.reduce((s, a) => s + a.assigned_hours, 0).toFixed(1)),
    avgProductivity: average(filtered.map((a) => a.productivity_score)),
    avgQuality:
      withQual.length > 0
        ? average(withQual.map((a) => a.quality_score as number))
        : null,
    avgTimeliness:
      withTime.length > 0
        ? average(withTime.map((a) => a.timeliness_score as number))
        : null,
    totalBonus,
    totalPenalty,
    netPoints: Number((totalBonus - totalPenalty).toFixed(1)),
    pendingGradeCount: filtered.filter(
      (a) => a.quality_score === null || a.timeliness_score === null,
    ).length,
    idActual:
      withIdFiltered.length > 0
        ? average(withIdFiltered.map((a) => a.id_final as number))
        : 0,
    idGlobal:
      withIdAll.length > 0 ? average(withIdAll.map((a) => a.id_final as number)) : 0,
  };
}

export interface WeeklyTrendPoint {
  week: number;
  label: string;
  avgId: number;
  avgProductivity: number;
  totalHours: number;
  count: number;
}

export function computeWeeklyTrend(activities: Activity[]): WeeklyTrendPoint[] {
  const byWeek = new Map<number, Activity[]>();
  for (const act of activities) {
    const arr = byWeek.get(act.iso_week) || [];
    arr.push(act);
    byWeek.set(act.iso_week, arr);
  }
  return Array.from(byWeek.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([week, list]) => {
      const graded = list.filter((x) => x.id_final !== null);
      return {
        week,
        label: `S${week}`,
        avgId:
          graded.length > 0
            ? average(graded.map((x) => x.id_final ?? 0))
            : average(list.map((x) => x.productivity_score)),
        avgProductivity: average(list.map((x) => x.productivity_score)),
        totalHours: Number(list.reduce((s, x) => s + x.assigned_hours, 0).toFixed(1)),
        count: list.length,
      };
    });
}

export interface PersonMetric {
  userId: number;
  name: string;
  shortName: string;
  username: string;
  role: string;
  team: string;
  activities: number;
  gradedCount: number;
  totalHours: number;
  avgProductivity: number;
  avgQuality: number;
  avgTimeliness: number;
  avgId: number;
  bonusPoints: number;
  penaltyPoints: number;
  netPoints: number;
}

export function computePersonMetrics(activities: Activity[]): PersonMetric[] {
  const byUser = new Map<number, Activity[]>();
  for (const act of activities) {
    const arr = byUser.get(act.user_id) || [];
    arr.push(act);
    byUser.set(act.user_id, arr);
  }
  const rows: PersonMetric[] = [];
  for (const [userId, list] of byUser.entries()) {
    const sample = list[0];
    const withId = list.filter((a) => a.id_final !== null);
    const withQual = list.filter((a) => a.quality_score !== null);
    const withTime = list.filter((a) => a.timeliness_score !== null);
    const parts = sample.user_full_name.trim().split(/\s+/);
    const shortName = parts.length >= 2 ? `${parts[0]} ${parts[1][0]}.` : sample.user_full_name;
    const bonusPoints = Number(list.reduce((s, a) => s + a.bonus_points, 0).toFixed(1));
    const penaltyPoints = Number(list.reduce((s, a) => s + a.penalty_points, 0).toFixed(1));
    rows.push({
      userId,
      name: sample.user_full_name,
      shortName,
      username: sample.user_username,
      role: sample.role_name,
      team: sample.team_name,
      activities: list.length,
      gradedCount: withId.length,
      totalHours: Number(list.reduce((s, a) => s + a.assigned_hours, 0).toFixed(1)),
      avgProductivity: average(list.map((a) => a.productivity_score)),
      avgQuality: withQual.length > 0 ? average(withQual.map((a) => a.quality_score as number)) : 0,
      avgTimeliness: withTime.length > 0 ? average(withTime.map((a) => a.timeliness_score as number)) : 0,
      avgId: withId.length > 0 ? average(withId.map((a) => a.id_final as number)) : 0,
      bonusPoints,
      penaltyPoints,
      netPoints: Number((bonusPoints - penaltyPoints).toFixed(1)),
    });
  }
  return rows.sort((a, b) => b.avgId - a.avgId || b.avgProductivity - a.avgProductivity);
}

export function computeStatusDistribution(activities: Activity[]) {
  const terminado = activities.filter((a) => a.status === 'Terminado').length;
  const enProceso = activities.filter((a) => a.status === 'En Proceso').length;
  const retrasado = activities.filter((a) => a.status === 'Retrasado').length;
  return [
    { name: 'Terminado', value: terminado, color: '#92D050', textColor: '#4D8B1F' },
    { name: 'En Proceso', value: enProceso, color: '#FACC15', textColor: '#A16207' },
    { name: 'Retrasado', value: retrasado, color: '#EF1D23', textColor: '#DC2626' },
  ];
}

export function computeTeamHours(activities: Activity[]) {
  const total = activities.reduce((s, a) => s + a.assigned_hours, 0);
  const map = new Map<string, number>();
  for (const a of activities) {
    map.set(a.team_name, (map.get(a.team_name) || 0) + a.assigned_hours);
  }
  return Array.from(map.entries())
    .map(([team, hours]) => ({
      name: team,
      hours: Number(hours.toFixed(1)),
      pct: total > 0 ? Number(((hours / total) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.hours - a.hours);
}

export function computeOriginHours(activities: Activity[]) {
  const totalHours = activities.reduce((s, a) => s + a.assigned_hours, 0);
  const map = new Map<string, { hours: number; count: number }>();
  for (const a of activities) {
    const prev = map.get(a.origin) || { hours: 0, count: 0 };
    prev.hours += a.assigned_hours;
    prev.count += 1;
    map.set(a.origin, prev);
  }
  return Array.from(map.entries())
    .map(([origin, info]) => ({
      name: origin,
      hours: Number(info.hours.toFixed(1)),
      count: info.count,
      pct: totalHours > 0 ? Number(((info.hours / totalHours) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.hours - a.hours);
}

export function computeMacroMetrics(activities: Activity[]) {
  const map = new Map<string, Activity[]>();
  for (const a of activities) {
    const arr = map.get(a.macro_activity) || [];
    arr.push(a);
    map.set(a.macro_activity, arr);
  }
  return Array.from(map.entries())
    .map(([macro, list]) => {
      const graded = list.filter((x) => x.id_final !== null);
      return {
        name: macro,
        activities: list.length,
        totalHours: Number(list.reduce((s, x) => s + x.assigned_hours, 0).toFixed(1)),
        avgProductivity: average(list.map((x) => x.productivity_score)),
        avgQuality: graded.length > 0 ? average(graded.map((x) => x.quality_score ?? 0)) : 0,
        avgTimeliness: graded.length > 0 ? average(graded.map((x) => x.timeliness_score ?? 0)) : 0,
        avgId: graded.length > 0 ? average(graded.map((x) => x.id_final ?? 0)) : 0,
        gradedCount: graded.length,
      };
    })
    .sort((a, b) => b.avgId - a.avgId);
}

export function getScoreColor(score: number | null): { text: string; bg: string; hex: string } {
  if (score === null) {
    return { text: 'text-[#A16207]', bg: 'bg-[#FEF9C3]', hex: '#FACC15' };
  }
  if (score >= 90) {
    return { text: 'text-[#4D8B1F]', bg: 'bg-[#EAF7DC]', hex: '#92D050' };
  }
  if (score >= 75) {
    return { text: 'text-[#A16207]', bg: 'bg-[#FEF9C3]', hex: '#FACC15' };
  }
  return { text: 'text-[#DC2626]', bg: 'bg-[#FEE2E2]', hex: '#EF1D23' };
}

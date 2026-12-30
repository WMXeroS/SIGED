export type ProfileType = 'admin' | 'subdirectora' | 'director' | 'gestor';

export type RiskDomain = 'Operativo' | 'Financiero' | 'Continuidad';

export type PriorityType = 'Alta' | 'Media' | 'Normal';

export type ActivityStatus = 'Terminado' | 'En Proceso' | 'Retrasado';

export type CatalogType = 'ROLES' | 'TEAMS' | 'ORIGINS' | 'MACRO_ACTIVITIES';

export type ActiveTab = 'indicadores' | 'desempeno' | 'tabla' | 'plan_trabajo' | 'admin';

export type PermissionKey =
  | 'viewGlobalDashboard'
  | 'exportExcel'
  | 'createActivities'
  | 'editOwnActivities'
  | 'editDueDates'
  | 'gradeActivities'
  | 'deleteActivities'
  | 'configurePenalties'
  | 'manageUsers'
  | 'manageCatalogs';

export type PermissionsMap = Record<PermissionKey, boolean>;

export const PERMISSION_DEFINITIONS: {
  key: PermissionKey;
  label: string;
  description: string;
}[] = [
  {
    key: 'viewGlobalDashboard',
    label: 'Visibilidad Global del Tablero',
    description: 'Si está desactivado, aplica aislamiento estricto solo a registros propios.',
  },
  {
    key: 'exportExcel',
    label: 'Exportar Excel e Histórico',
    description: 'Generar reportes .xlsx multi-hoja y registrar cortes en el histórico.',
  },
  {
    key: 'createActivities',
    label: 'Crear Actividades',
    description: 'Registrar nuevas actividades, prioridad y horas asignadas.',
  },
  {
    key: 'editOwnActivities',
    label: 'Editar Actividades',
    description: 'Editar descripciones, prioridad, horas asignadas y entrega real.',
  },
  {
    key: 'editDueDates',
    label: 'Editar Fechas Compromiso',
    description: 'Establecer o reprogramar la fecha límite (due_date) de actividades.',
  },
  {
    key: 'gradeActivities',
    label: 'Calificar y Justificar',
    description: 'Evaluar Calidad y Oportuno (0–100) y registrar justificaciones inmutables.',
  },
  {
    key: 'deleteActivities',
    label: 'Eliminar Actividades',
    description: 'Eliminar registros de la bitácora y recalcular horas semanales.',
  },
  {
    key: 'configurePenalties',
    label: 'Configurar Reglas de Puntos',
    description: 'Ajustar penalizaciones, bonificaciones y umbral (85 pts) con recálculo total.',
  },
  {
    key: 'manageUsers',
    label: 'Administrar Usuarios y Permisos',
    description: 'Crear/editar cuentas institucionales y modificar los 10 permisos granulares.',
  },
  {
    key: 'manageCatalogs',
    label: 'Administrar Catálogos Maestros',
    description: 'Gestionar en vivo ROLES, TEAMS, ORIGINS y MACRO_ACTIVITIES.',
  },
];

export const PROFILE_LABELS: Record<ProfileType, string> = {
  admin: 'Administrador',
  subdirectora: 'Subdirectora / Evaluador',
  director: 'Director (Solo Lectura)',
  gestor: 'Gestor',
};

export interface User {
  id: number;
  full_name: string;
  username: string;
  profile: ProfileType;
  role_name: string;
  team_name: string;
  risk_domain?: RiskDomain | string;
  weekly_goal_hours: number;
  active: boolean;
  is_staff_only?: boolean;
  permissions: PermissionsMap;
  created_at: string;
  updated_at: string;
}

export interface UserOption {
  id: number;
  full_name: string;
  username: string;
  profile: ProfileType;
  role_name: string;
  team_name: string;
  risk_domain?: RiskDomain | string;
  weekly_goal_hours: number;
  active: boolean;
  is_staff_only?: boolean;
}

export interface UserCreatePayload {
  full_name: string;
  username?: string;
  password: string;
  profile: ProfileType;
  role_name: string;
  team_name: string;
  risk_domain?: RiskDomain;
  weekly_goal_hours: number;
  active: boolean;
  permissions: PermissionsMap;
}

export interface UserUpdatePayload {
  full_name?: string;
  username?: string;
  password?: string;
  profile?: ProfileType;
  role_name?: string;
  team_name?: string;
  risk_domain?: RiskDomain;
  weekly_goal_hours?: number;
  active?: boolean;
  permissions?: PermissionsMap;
}

export interface CatalogItem {
  id: number;
  name: string;
  description: string | null;
  active: boolean;
  created_at: string;
}

export type CatalogsMap = Record<CatalogType, CatalogItem[]>;

export interface PointRule {
  id: number;
  penalizacion_dia_puntos: number;
  penalizacion_max_puntos: number;
  bonificacion_dia_puntos: number;
  bonificacion_max_puntos: number;
  umbral_bonificacion: number;
  updated_by_id: number | null;
  updated_at: string;
}

export interface PointRuleUpdate {
  penalizacion_dia_puntos: number;
  penalizacion_max_puntos: number;
  bonificacion_dia_puntos: number;
  bonificacion_max_puntos: number;
  umbral_bonificacion: number;
}

export interface Activity {
  id: number;
  user_id: number;
  user_full_name: string;
  user_username: string;
  role_name: string;
  team_name: string;
  risk_domain?: RiskDomain | string;
  weekly_goal_hours: number;

  record_date: string;
  iso_year: number;
  iso_week: number;
  week_label: string;

  origin: string;
  macro_activity: string;
  description: string;
  priority: PriorityType;
  assigned_hours: number;

  due_date: string | null;
  actual_delivery: string | null;
  is_historical_import?: boolean;

  weekly_total_hours: number;
  factor_p: number;
  delay_days: number;
  early_days: number;
  status: ActivityStatus;

  penalty_points: number;
  bonus_points: number;
  net_points: number;

  productivity_score: number;
  quality_score: number | null;
  timeliness_score: number | null;
  id_base: number | null;
  id_final: number | null;
  latest_justification: string | null;
  evaluation_count: number;

  created_at: string;
  updated_at: string;
}

export interface ActivityCreatePayload {
  user_id?: number;
  risk_domain?: RiskDomain;
  record_date: string;
  origin: string;
  macro_activity: string;
  description: string;
  priority: PriorityType;
  assigned_hours: number;
  due_date?: string | null;
  actual_delivery?: string | null;
}

export interface ActivityUpdatePayload {
  user_id?: number;
  risk_domain?: RiskDomain;
  record_date?: string;
  origin?: string;
  macro_activity?: string;
  description?: string;
  priority?: PriorityType;
  assigned_hours?: number;
  due_date?: string;
  actual_delivery?: string | null;
  clear_actual_delivery?: boolean;
}

export interface EvaluationEntry {
  id: number;
  activity_id: number;
  evaluator_id: number | null;
  evaluator_name: string;
  quality_score: number;
  timeliness_score: number;
  productivity_score_snapshot: number;
  id_base_snapshot: number;
  bonus_points_snapshot: number;
  id_final_snapshot: number;
  justification: string;
  created_at: string;
}

export interface EvaluationCreatePayload {
  quality_score: number;
  timeliness_score: number;
  justification: string;
}

export interface ExportHistoryEntry {
  id: number;
  exported_by_id: number | null;
  exported_by_name: string;
  cutoff_note: string;
  filename: string;
  sheets_included: string[];
  record_count: number;
  filters_snapshot: Record<string, unknown>;
  created_at: string;
}

export interface ExportRequestPayload {
  cutoff_note: string;
  include_evaluations_sheet: boolean;
  include_ranking_sheet: boolean;
  filters: DashboardFilters;
}

export interface DashboardFilters {
  months: number[];
  priorities: PriorityType[];
  weeks: number[];
  userIds: number[];
  roles: string[];
  teams: string[];
  origins: string[];
}

export const EMPTY_FILTERS: DashboardFilters = {
  months: [],
  priorities: [],
  weeks: [],
  userIds: [],
  roles: [],
  teams: [],
  origins: [],
};

export type PlanType = 'plan_trabajo' | 'levantamiento' | 'plan_accion';

export type AssignmentType = 'responsable' | 'coordinador' | 'subdireccion' | 'responsable_corte';

export type WorkPlanViewMode = 'split' | 'matrix' | 'gantt';

export type GanttZoomLevel = 'month' | 'week' | 'day';

export const EMPTY_FILTER_TOKEN = '__empty__';

export const PLAN_TYPE_TABS: { id: PlanType; label: string; shortLabel: string }[] = [
  { id: 'plan_trabajo', label: 'Plan de Trabajo 2026', shortLabel: 'Plan de Trabajo' },
  { id: 'levantamiento', label: 'Levantamiento 2026', shortLabel: 'Levantamiento' },
  { id: 'plan_accion', label: 'Plan de Acción 2026', shortLabel: 'Plan de Acción' },
];

export interface WorkPlanCategory {
  id: number;
  name: string;
  parent_id: number | null;
  sort_order: number;
  level: number;
  project_count: number;
  created_at: string;
  children: WorkPlanCategory[];
}

export interface WorkPlanAssignment {
  id?: number;
  activity_id?: number;
  user_id: number | null;
  person_name: string;
  role_title: string | null;
  assignment_type: AssignmentType;
  user_full_name?: string | null;
}

export interface WorkPlanAssignmentPayload {
  user_id?: number | null;
  person_name: string;
  role_title?: string | null;
  assignment_type: AssignmentType;
}

export interface WorkPlanActivity {
  id: number;
  project_id: number;
  description: string;
  expected_product: string | null;
  working_days: number | null;
  start_date: string | null;
  end_date: string | null;
  dnri_subdirection: string | null;
  responsible_area: string | null;
  interacting_area: string | null;
  required_resource: string | null;
  project_weight_pct: number | null;
  target_pct_2025: number | null;
  target_pct_2026: number | null;
  executed_pct_2026: number | null;
  validation_status: string | null;
  cutoff_date: string | null;
  sort_order: number;

  // Columnas exactas del Excel
  nro_dias: number | null;
  nro_meses: number | null;
  dias_fecha_limite: number | null;
  total_target_pct_2025: number | null;
  weighted_executed_pct: number | null;
  mes: number | null;
  avance_proyectado: number | null;
  avance_efectivo: number | null;
  responsible_role: string | null;
  coordinator_role: string | null;

  created_at: string;
  updated_at: string;
  assignments: WorkPlanAssignment[];

  // Campos derivados en respuesta
  total_days: number | null;
  total_months: number | null;
  days_remaining: number | null;
  month_number: number | null;
  projected_progress: number | null;
  effective_progress: number | null;
  is_overdue: boolean;
}

export interface WorkPlanActivityCreatePayload {
  project_id: number;
  description: string;
  expected_product?: string | null;
  working_days?: number | null;
  start_date?: string | null;
  end_date?: string | null;
  dnri_subdirection?: string | null;
  responsible_area?: string | null;
  interacting_area?: string | null;
  required_resource?: string | null;
  project_weight_pct?: number | null;
  target_pct_2025?: number | null;
  target_pct_2026?: number | null;
  executed_pct_2026?: number | null;
  validation_status?: string | null;
  cutoff_date?: string | null;
  sort_order?: number;
  nro_dias?: number | null;
  nro_meses?: number | null;
  dias_fecha_limite?: number | null;
  total_target_pct_2025?: number | null;
  weighted_executed_pct?: number | null;
  mes?: number | null;
  avance_proyectado?: number | null;
  avance_efectivo?: number | null;
  responsible_role?: string | null;
  coordinator_role?: string | null;
  assignments: WorkPlanAssignmentPayload[];
}

export interface WorkPlanActivityUpdatePayload {
  project_id?: number;
  description?: string;
  expected_product?: string | null;
  working_days?: number | null;
  start_date?: string | null;
  end_date?: string | null;
  dnri_subdirection?: string | null;
  responsible_area?: string | null;
  interacting_area?: string | null;
  required_resource?: string | null;
  project_weight_pct?: number | null;
  target_pct_2025?: number | null;
  target_pct_2026?: number | null;
  executed_pct_2026?: number | null;
  validation_status?: string | null;
  cutoff_date?: string | null;
  sort_order?: number;
  nro_dias?: number | null;
  nro_meses?: number | null;
  dias_fecha_limite?: number | null;
  total_target_pct_2025?: number | null;
  weighted_executed_pct?: number | null;
  mes?: number | null;
  avance_proyectado?: number | null;
  avance_efectivo?: number | null;
  responsible_role?: string | null;
  coordinator_role?: string | null;
  assignments?: WorkPlanAssignmentPayload[];
}

export interface WorkPlanProject {
  id: number;
  plan_year: number;
  plan_type: PlanType;
  item_number: number | null;
  category_id: number | null;
  category_name: string | null;
  parent_category_id: number | null;
  parent_category_name: string | null;
  name: string;
  weight_total: number | null;
  weight_2025: number | null;
  weight_2026: number | null;
  sheet_factor: number | null;
  alert_flag: string | null;
  created_at: string;
  updated_at: string;
  activities: WorkPlanActivity[];

  projected_progress: number | null;
  effective_progress: number | null;
  weighted_executed_pct: number | null;
  executed_ratio: number | null;
  start_date: string | null;
  end_date: string | null;
  activity_count: number;
  overdue_count: number;
}

export interface WorkPlanProjectCreatePayload {
  plan_year: number;
  plan_type: PlanType;
  item_number?: number | null;
  category_id?: number | null;
  name: string;
  weight_total?: number | null;
  weight_2025?: number | null;
  weight_2026?: number | null;
  sheet_factor?: number | null;
  alert_flag?: string | null;
}

export interface WorkPlanProjectUpdatePayload {
  plan_year?: number;
  plan_type?: PlanType;
  item_number?: number | null;
  category_id?: number | null;
  clear_category?: boolean;
  name?: string;
  weight_total?: number | null;
  weight_2025?: number | null;
  weight_2026?: number | null;
  sheet_factor?: number | null;
  alert_flag?: string | null;
  clear_alert_flag?: boolean;
}

export interface WorkPlanBreakdownItem {
  key: string;
  projects: number;
  activities: number;
  projected_progress: number | null;
  effective_progress: number | null;
  overdue: number;
  without_validation: number;
}

export interface WorkPlanMonthItem {
  month: number;
  activities: number;
  projected_progress: number | null;
  effective_progress: number | null;
  cumulative_projected: number | null;
  cumulative_effective: number | null;
}

export interface WorkPlanSummary {
  plan_year: number;
  plan_type: string | null;
  as_of: string;
  projected_progress: number | null;
  effective_progress: number | null;
  total_weight_2026: number | null;
  total_weighted_executed: number | null;
  weighted_progress_ratio: number | null;
  total_projects: number;
  total_activities: number;
  overdue_activities: number;
  without_validation: number;
  with_validation: number;
  by_subdirection: WorkPlanBreakdownItem[];
  by_month: WorkPlanMonthItem[];
  by_plan_type: WorkPlanBreakdownItem[];
}

export interface WorkPlanSnapshotCreatePayload {
  plan_year: number;
  plan_month: number;
  plan_type?: PlanType | null;
}

export interface WorkPlanSnapshotPeriod {
  snapshot_year: number;
  snapshot_month: number;
  plan_type: string | null;
  activities: number;
  projected_progress: number;
  effective_progress: number;
  with_validation: number;
  without_validation: number;
  created_at: string | null;
}

export interface WorkPlanSnapshotResult {
  snapshot_year: number;
  snapshot_month: number;
  plan_type: string | null;
  inserted: number;
  updated: number;
  projected_progress: number;
  effective_progress: number;
}

export interface WorkPlanResponsibleOption {
  person_name: string;
  user_id: number | null;
  assignment_types: string[];
  activity_count: number;
}

export interface WorkPlanSubdirectionOption {
  value: string;
  activity_count: number;
}

export interface WorkPlanPermissions {
  can_edit: boolean;
  can_validate: boolean;
  can_delete: boolean;
  can_manage_categories: boolean;
  can_snapshot: boolean;
  scope: string;
}

export interface WorkPlanQueryParams {
  plan_year?: number;
  plan_type?: PlanType;
  subdirection?: string;
  category_id?: number | null;
  validation_status?: string;
  responsible?: string;
  user_id?: number | null;
  search?: string;
}

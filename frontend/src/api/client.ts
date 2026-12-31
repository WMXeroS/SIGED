import type {
  Activity,
  ActivityCreatePayload,
  ActivityUpdatePayload,
  CatalogItem,
  CatalogsMap,
  CatalogType,
  EvaluationCreatePayload,
  EvaluationEntry,
  ExportHistoryEntry,
  ExportRequestPayload,
  PointRule,
  PointRuleUpdate,
  User,
  UserCreatePayload,
  UserOption,
  UserUpdatePayload,
} from '../types/siged';
import type {
  PlanType,
  WorkPlanActivity,
  WorkPlanActivityCreatePayload,
  WorkPlanActivityUpdatePayload,
  WorkPlanCategory,
  WorkPlanPermissions,
  WorkPlanProject,
  WorkPlanProjectCreatePayload,
  WorkPlanProjectUpdatePayload,
  WorkPlanQueryParams,
  WorkPlanResponsibleOption,
  WorkPlanSnapshotCreatePayload,
  WorkPlanSnapshotPeriod,
  WorkPlanSnapshotResult,
  WorkPlanSubdirectionOption,
  WorkPlanSummary,
} from '../types/workPlan';

const RAW_API_URL = (import.meta.env.VITE_API_URL as string | undefined) || 'http://localhost:8000';
export const API_BASE_URL = RAW_API_URL.replace(/\/+$/, '');

const TOKEN_STORAGE_KEY = 'siged_access_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init.headers || {});
  if (!headers.has('Content-Type') && init.body && !(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
  });

  if (!response.ok) {
    let message = `Error HTTP ${response.status}`;
    try {
      const errData = await response.json();
      if (typeof errData?.detail === 'string') {
        message = errData.detail;
      } else if (Array.isArray(errData?.detail)) {
        message = errData.detail.map((d: { msg?: string }) => d.msg).join(', ');
      }
    } catch {
      // keep fallback message
    }
    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export const sigedApi = {
  // Autenticación
  login(username: string, password: string) {
    return request<{ access_token: string; token_type: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
  },
  getMe() {
    return request<User>('/api/auth/me');
  },
  getDemoAccounts() {
    return request<UserOption[]>('/api/auth/demo-accounts');
  },

  // Usuarios
  getUserOptions() {
    return request<UserOption[]>('/api/users/options');
  },
  listUsers() {
    return request<User[]>('/api/users');
  },
  suggestUsername(fullName: string, excludeUserId?: number) {
    const params = new URLSearchParams({ full_name: fullName });
    if (excludeUserId) params.set('exclude_user_id', String(excludeUserId));
    return request<{ suggested_username: string }>(`/api/users/suggest-username?${params.toString()}`);
  },
  createUser(payload: UserCreatePayload) {
    return request<User>('/api/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateUser(userId: number, payload: UserUpdatePayload) {
    return request<User>(`/api/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
  deleteUser(userId: number) {
    return request<void>(`/api/users/${userId}`, { method: 'DELETE' });
  },

  // Catálogos Maestros
  getCatalogs() {
    return request<CatalogsMap>('/api/catalogs');
  },
  createCatalogItem(catalogType: CatalogType, payload: { name: string; description?: string; active?: boolean }) {
    return request<CatalogItem>(`/api/catalogs/${catalogType}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateCatalogItem(
    catalogType: CatalogType,
    itemId: number,
    payload: { name?: string; description?: string; active?: boolean },
  ) {
    return request<CatalogItem>(`/api/catalogs/${catalogType}/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
  deleteCatalogItem(catalogType: CatalogType, itemId: number) {
    return request<void>(`/api/catalogs/${catalogType}/${itemId}`, { method: 'DELETE' });
  },

  // Reglas de Puntos
  getPointRules() {
    return request<PointRule>('/api/rules');
  },
  updatePointRules(payload: PointRuleUpdate) {
    return request<{ rules: PointRule; recalculated_activities: number }>('/api/rules', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  // Actividades
  listActivities() {
    return request<Activity[]>('/api/activities');
  },
  createActivity(payload: ActivityCreatePayload) {
    return request<Activity>('/api/activities', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateActivity(activityId: number, payload: ActivityUpdatePayload) {
    return request<Activity>(`/api/activities/${activityId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
  deleteActivity(activityId: number) {
    return request<void>(`/api/activities/${activityId}`, { method: 'DELETE' });
  },

  // Evaluaciones
  listEvaluations(activityId: number) {
    return request<EvaluationEntry[]>(`/api/evaluations/activity/${activityId}`);
  },
  gradeActivity(activityId: number, payload: EvaluationCreatePayload) {
    return request<{ activity: Activity; evaluation: EvaluationEntry }>(
      `/api/evaluations/activity/${activityId}`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },

  // Exportaciones
  listExportHistory() {
    return request<ExportHistoryEntry[]>('/api/exports/history');
  },
  async exportExcel(payload: ExportRequestPayload): Promise<{ blob: Blob; filename: string }> {
    const token = getStoredToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (token) headers.Authorization = `Bearer ${token}`;

    const response = await fetch(`${API_BASE_URL}/api/exports/excel`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      let msg = `Error HTTP ${response.status}`;
      try {
        const err = await response.json();
        if (err?.detail) msg = String(err.detail);
      } catch {
        // ignore
      }
      throw new Error(msg);
    }

    const headerName = response.headers.get('X-Export-Filename');
    const disp = response.headers.get('Content-Disposition') || '';
    const match = disp.match(/filename="?([^"]+)"?/i);
    const filename = headerName || (match ? match[1] : `SIGED_Reporte_${Date.now()}.xlsx`);
    const blob = await response.blob();
    return { blob, filename };
  },

  // Plan de Trabajo 2026 (módulo independiente)
  getWorkPlanPermissions() {
    return request<WorkPlanPermissions>('/api/work-plan/permissions');
  },
  getWorkPlanSummary(params: WorkPlanQueryParams = {}) {
    const qs = buildWorkPlanQuery(params);
    return request<WorkPlanSummary>(`/api/work-plan/summary${qs}`);
  },
  listWorkPlanCategories(opts: { tree?: boolean; plan_year?: number; plan_type?: PlanType } = {}) {
    const sp = new URLSearchParams();
    if (opts.tree) sp.set('tree', 'true');
    if (opts.plan_year) sp.set('plan_year', String(opts.plan_year));
    if (opts.plan_type) sp.set('plan_type', opts.plan_type);
    const qs = sp.toString() ? `?${sp.toString()}` : '';
    return request<WorkPlanCategory[]>(`/api/work-plan/categories${qs}`);
  },
  listWorkPlanResponsibles(opts: { plan_year?: number; plan_type?: PlanType } = {}) {
    const sp = new URLSearchParams();
    if (opts.plan_year) sp.set('plan_year', String(opts.plan_year));
    if (opts.plan_type) sp.set('plan_type', opts.plan_type);
    const qs = sp.toString() ? `?${sp.toString()}` : '';
    return request<WorkPlanResponsibleOption[]>(`/api/work-plan/responsibles${qs}`);
  },
  listWorkPlanSubdirections(opts: { plan_year?: number; plan_type?: PlanType } = {}) {
    const sp = new URLSearchParams();
    if (opts.plan_year) sp.set('plan_year', String(opts.plan_year));
    if (opts.plan_type) sp.set('plan_type', opts.plan_type);
    const qs = sp.toString() ? `?${sp.toString()}` : '';
    return request<WorkPlanSubdirectionOption[]>(`/api/work-plan/subdirections${qs}`);
  },
  listWorkPlanValidations(opts: { plan_year?: number; plan_type?: PlanType } = {}) {
    const sp = new URLSearchParams();
    if (opts.plan_year) sp.set('plan_year', String(opts.plan_year));
    if (opts.plan_type) sp.set('plan_type', opts.plan_type);
    const qs = sp.toString() ? `?${sp.toString()}` : '';
    return request<string[]>(`/api/work-plan/validations${qs}`);
  },
  listWorkPlanProjects(params: WorkPlanQueryParams = {}) {
    const qs = buildWorkPlanQuery(params);
    return request<WorkPlanProject[]>(`/api/work-plan/projects${qs}`);
  },
  createWorkPlanProject(payload: WorkPlanProjectCreatePayload) {
    return request<WorkPlanProject>('/api/work-plan/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateWorkPlanProject(projectId: number, payload: WorkPlanProjectUpdatePayload) {
    return request<WorkPlanProject>(`/api/work-plan/projects/${projectId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  deleteWorkPlanProject(projectId: number) {
    return request<void>(`/api/work-plan/projects/${projectId}`, { method: 'DELETE' });
  },
  createWorkPlanActivity(payload: WorkPlanActivityCreatePayload) {
    return request<WorkPlanActivity>('/api/work-plan/activities', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateWorkPlanActivity(activityId: number, payload: WorkPlanActivityUpdatePayload) {
    return request<WorkPlanActivity>(`/api/work-plan/activities/${activityId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  deleteWorkPlanActivity(activityId: number) {
    return request<void>(`/api/work-plan/activities/${activityId}`, { method: 'DELETE' });
  },
  listWorkPlanSnapshots(opts: { plan_year?: number; plan_month?: number; plan_type?: PlanType } = {}) {
    const sp = new URLSearchParams();
    if (opts.plan_year) sp.set('plan_year', String(opts.plan_year));
    if (opts.plan_month) sp.set('plan_month', String(opts.plan_month));
    if (opts.plan_type) sp.set('plan_type', opts.plan_type);
    const qs = sp.toString() ? `?${sp.toString()}` : '';
    return request<WorkPlanSnapshotPeriod[]>(`/api/work-plan/snapshots${qs}`);
  },
  createWorkPlanSnapshot(payload: WorkPlanSnapshotCreatePayload) {
    return request<WorkPlanSnapshotResult>('/api/work-plan/snapshots', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};

function buildWorkPlanQuery(params: WorkPlanQueryParams): string {
  const sp = new URLSearchParams();
  if (params.plan_year) sp.set('plan_year', String(params.plan_year));
  if (params.plan_type) sp.set('plan_type', params.plan_type);
  if (params.subdirection && params.subdirection.trim()) {
    sp.set('subdirection', params.subdirection.trim());
  }
  if (params.category_id) sp.set('category_id', String(params.category_id));
  if (params.validation_status && params.validation_status.trim()) {
    sp.set('validation_status', params.validation_status.trim());
  }
  if (params.responsible && params.responsible.trim()) {
    sp.set('responsible', params.responsible.trim());
  }
  if (params.user_id) {
    sp.set('user_id', String(params.user_id));
  }
  if (params.search && params.search.trim()) {
    sp.set('search', params.search.trim());
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

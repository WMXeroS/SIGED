import React, { useEffect, useState } from 'react';
import {
  Check,
  Database,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { sigedApi } from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  PERMISSION_DEFINITIONS,
  PROFILE_LABELS,
  type CatalogItem,
  type CatalogsMap,
  type CatalogType,
  type PermissionsMap,
  type ProfileType,
  type User,
} from '../types/siged';
import {
  defaultPermissionsForProfile,
  generateLocalBaseUsername,
} from '../utils/analytics';

interface AdminPageProps {
  catalogs: CatalogsMap | null;
  onRefreshGlobalData: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const CATALOG_TABS: { key: CatalogType; label: string; subtitle: string }[] = [
  { key: 'ROLES', label: 'Roles Técnicos', subtitle: 'Cargos institucionales asignables a usuarios' },
  { key: 'TEAMS', label: 'Equipos', subtitle: 'Agrupaciones organizacionales (Operativo, Estratégico...)' },
  { key: 'ORIGINS', label: 'Orígenes', subtitle: 'Fuentes de planeación (POA, PAA, Eventual...)' },
  { key: 'MACRO_ACTIVITIES', label: 'Macro-Actividades', subtitle: 'Líneas maestras de trabajo' },
];

export const AdminPage: React.FC<AdminPageProps> = ({
  catalogs,
  onRefreshGlobalData,
  onNotify,
}) => {
  const { user: currentUser, hasPermission } = useAuth();
  const canManageUsers = hasPermission('manageUsers');
  const canManageCatalogs = hasPermission('manageCatalogs');

  const [section, setSection] = useState<'users' | 'catalogs'>(
    canManageUsers ? 'users' : 'catalogs',
  );

  // Estado Usuarios
  const [users, setUsers] = useState<User[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [showUserForm, setShowUserForm] = useState(false);

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [usernameTouched, setUsernameTouched] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [profile, setProfile] = useState<ProfileType>('gestor');
  const [roleName, setRoleName] = useState('Analista 1');
  const [teamName, setTeamName] = useState('Operativo');
  const [weeklyGoal, setWeeklyGoal] = useState('24');
  const [active, setActive] = useState(true);
  const [permissions, setPermissions] = useState<PermissionsMap>(
    defaultPermissionsForProfile('gestor'),
  );
  const [savingUser, setSavingUser] = useState(false);
  const [userError, setUserError] = useState<string | null>(null);

  // Estado Catálogos
  const [activeCatalog, setActiveCatalog] = useState<CatalogType>('ROLES');
  const [newItemName, setNewItemName] = useState('');
  const [newItemDesc, setNewItemDesc] = useState('');
  const [editingCatItem, setEditingCatItem] = useState<CatalogItem | null>(null);
  const [editCatName, setEditCatName] = useState('');
  const [editCatDesc, setEditCatDesc] = useState('');
  const [catError, setCatError] = useState<string | null>(null);

  const loadUsers = async () => {
    if (!canManageUsers) return;
    setLoadingUsers(true);
    try {
      const list = await sigedApi.listUsers();
      setUsers(list);
    } catch {
      // handled silently
    } finally {
      setLoadingUsers(false);
    }
  };

  useEffect(() => {
    void loadUsers();
  }, [canManageUsers]);

  // Generación automática en tiempo real del username (con verificación de colisión en servidor)
  useEffect(() => {
    if (!showUserForm || usernameTouched || !fullName.trim()) return;
    const localPreview = generateLocalBaseUsername(fullName);
    setUsername(localPreview);

    const timer = setTimeout(() => {
      sigedApi
        .suggestUsername(fullName, editingUser?.id)
        .then((res) => {
          setUsername((curr) => (!usernameTouched ? res.suggested_username : curr));
        })
        .catch(() => {
          // keep local preview
        });
    }, 260);
    return () => clearTimeout(timer);
  }, [fullName, showUserForm, usernameTouched, editingUser]);

  const openCreateUser = () => {
    setEditingUser(null);
    setFullName('');
    setUsername('');
    setUsernameTouched(false);
    setPassword('');
    setShowPassword(false);
    setProfile('gestor');
    setRoleName(catalogs?.ROLES?.[0]?.name || 'Analista 1');
    setTeamName(catalogs?.TEAMS?.[0]?.name || 'Operativo');
    setWeeklyGoal('24');
    setActive(true);
    setPermissions(defaultPermissionsForProfile('gestor'));
    setUserError(null);
    setShowUserForm(true);
  };

  const openEditUser = (u: User) => {
    setEditingUser(u);
    setFullName(u.full_name);
    setUsername(u.username);
    setUsernameTouched(true);
    setPassword('');
    setShowPassword(false);
    setProfile(u.profile);
    setRoleName(u.role_name);
    setTeamName(u.team_name);
    setWeeklyGoal(String(u.weekly_goal_hours));
    setActive(u.active);
    setPermissions({ ...u.permissions });
    setUserError(null);
    setShowUserForm(true);
  };

  const handleProfileChange = (nextProfile: ProfileType) => {
    setProfile(nextProfile);
    setPermissions(defaultPermissionsForProfile(nextProfile));
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserError(null);
    const goalNum = Number(weeklyGoal);
    if (!Number.isFinite(goalNum) || goalNum <= 0) {
      setUserError('La meta semanal de horas debe ser mayor a 0.');
      return;
    }
    if (!editingUser && password.length < 4) {
      setUserError('La contraseña inicial debe tener al menos 4 caracteres.');
      return;
    }
    setSavingUser(true);
    try {
      if (editingUser) {
        await sigedApi.updateUser(editingUser.id, {
          full_name: fullName.trim(),
          username: username.trim().toLowerCase(),
          password: password.trim() || undefined,
          profile,
          role_name: roleName,
          team_name: teamName,
          weekly_goal_hours: goalNum,
          active,
          permissions,
        });
        onNotify(`Usuario @${username.trim().toLowerCase()} actualizado.`);
      } else {
        await sigedApi.createUser({
          full_name: fullName.trim(),
          username: username.trim().toLowerCase() || undefined,
          password,
          profile,
          role_name: roleName,
          team_name: teamName,
          weekly_goal_hours: goalNum,
          active,
          permissions,
        });
        onNotify(`Cuenta creada para ${fullName.trim()}.`);
      }
      setShowUserForm(false);
      await loadUsers();
      await onRefreshGlobalData();
    } catch (err) {
      setUserError(err instanceof Error ? err.message : 'No se pudo guardar el usuario.');
    } finally {
      setSavingUser(false);
    }
  };

  const handleToggleUserActive = async (u: User) => {
    try {
      await sigedApi.updateUser(u.id, { active: !u.active });
      await loadUsers();
      await onRefreshGlobalData();
      onNotify(`Usuario @${u.username} ${!u.active ? 'activado' : 'desactivado'}.`);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'No se pudo cambiar el estado.');
    }
  };

  const handleDeleteUser = async (u: User) => {
    if (!window.confirm(`¿Eliminar definitivamente al usuario ${u.full_name} (@${u.username}) y sus actividades?`)) {
      return;
    }
    try {
      await sigedApi.deleteUser(u.id);
      await loadUsers();
      await onRefreshGlobalData();
      onNotify(`Usuario @${u.username} eliminado.`);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'No se pudo eliminar el usuario.');
    }
  };

  // Acciones de Catálogos
  const handleAddCatalogItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemName.trim()) return;
    setCatError(null);
    try {
      await sigedApi.createCatalogItem(activeCatalog, {
        name: newItemName.trim(),
        description: newItemDesc.trim() || undefined,
        active: true,
      });
      setNewItemName('');
      setNewItemDesc('');
      await onRefreshGlobalData();
      onNotify(`Elemento agregado a ${activeCatalog}.`);
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Error al agregar elemento.');
    }
  };

  const handleUpdateCatalogItem = async (itemId: number) => {
    setCatError(null);
    try {
      await sigedApi.updateCatalogItem(activeCatalog, itemId, {
        name: editCatName.trim(),
        description: editCatDesc.trim(),
      });
      setEditingCatItem(null);
      await onRefreshGlobalData();
      onNotify('Catálogo actualizado en vivo.');
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Error al actualizar.');
    }
  };

  const handleDeleteCatalogItem = async (item: CatalogItem) => {
    if (!window.confirm(`¿Eliminar "${item.name}" de ${activeCatalog}?`)) return;
    try {
      await sigedApi.deleteCatalogItem(activeCatalog, item.id);
      await onRefreshGlobalData();
      onNotify(`Elemento "${item.name}" eliminado.`);
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Error al eliminar.');
    }
  };

  const currentCatalogItems = catalogs?.[activeCatalog] || [];
  const rolesOptions = catalogs?.ROLES?.map((r) => r.name) || [
    'Administrador',
    'Experto',
    'Analista 1',
    'Analista 2',
    'Especialista',
  ];
  const teamsOptions = catalogs?.TEAMS?.map((t) => t.name) || ['Operativo', 'Estratégico'];

  return (
    <div className="space-y-4">
      {/* Sub-navegación de Administración */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#002060] text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-sm font-extrabold uppercase tracking-wide text-[#002060]">
              Panel de Administración Institucional
            </h1>
            <p className="text-xs text-slate-500">
              Control de usuarios sin autorregistro, matriz de 10 permisos granulares y 4 tablas maestras en vivo.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {canManageUsers && (
            <button
              type="button"
              onClick={() => setSection('users')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                section === 'users'
                  ? 'bg-[#002060] text-white'
                  : 'border border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>Usuarios y Permisos ({users.length})</span>
            </button>
          )}
          {canManageCatalogs && (
            <button
              type="button"
              onClick={() => setSection('catalogs')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                section === 'catalogs'
                  ? 'bg-[#002060] text-white'
                  : 'border border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Database className="h-3.5 w-3.5" />
              <span>Catálogos Maestros (4)</span>
            </button>
          )}
        </div>
      </div>

      {/* SECCIÓN 1: USUARIOS Y 10 PERMISOS GRANULARES */}
      {section === 'users' && canManageUsers && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wide text-[#002060]">
              Cuentas Institucionales Registradas
            </h2>
            <button
              type="button"
              onClick={openCreateUser}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#002060] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#0A2540]"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Nuevo Usuario</span>
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white shadow-xs">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-[#002060] text-white">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">Nombre Completo</th>
                  <th className="px-3 py-2.5 font-semibold">Usuario</th>
                  <th className="px-3 py-2.5 font-semibold">Perfil</th>
                  <th className="px-3 py-2.5 font-semibold">Rol / Equipo</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Meta Sem.</th>
                  <th className="px-3 py-2.5 text-center font-semibold">Permisos</th>
                  <th className="px-3 py-2.5 text-center font-semibold">Estado</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {loadingUsers ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      Cargando usuarios...
                    </td>
                  </tr>
                ) : (
                  users.map((u) => {
                    const permCount = Object.values(u.permissions || {}).filter(Boolean).length;
                    return (
                      <tr key={u.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5 font-semibold text-[#0A2540]">
                          {u.full_name}
                        </td>
                        <td className="font-num px-3 py-2.5 font-bold text-[#002060]">
                          @{u.username}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-[#002060]">
                            {PROFILE_LABELS[u.profile]}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-slate-600">
                          {u.role_name} • {u.team_name}
                        </td>
                        <td className="font-num px-3 py-2.5 text-right font-semibold">
                          {u.weekly_goal_hours}h
                        </td>
                        <td className="font-num px-3 py-2.5 text-center">
                          <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-bold text-[#002060]">
                            {permCount}/10
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <button
                            type="button"
                            disabled={u.id === currentUser?.id}
                            onClick={() => handleToggleUserActive(u)}
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold transition disabled:cursor-not-allowed ${
                              u.active
                                ? 'bg-[#EAF7DC] text-[#4D8B1F] hover:bg-green-200/70'
                                : 'bg-[#FEE2E2] text-[#DC2626] hover:bg-red-200/70'
                            }`}
                          >
                            {u.active ? 'Activo' : 'Inactivo'}
                          </button>
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditUser(u)}
                              className="rounded p-1 text-slate-600 hover:bg-blue-50 hover:text-[#002060]"
                              title="Editar cuenta y permisos"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            {u.id !== currentUser?.id && (
                              <button
                                type="button"
                                onClick={() => handleDeleteUser(u)}
                                className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-[#DC2626]"
                                title="Eliminar usuario"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL CREAR / EDITAR USUARIO CON 10 PERMISOS GRANULARES */}
      {showUserForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 backdrop-blur-[1px]">
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col rounded-xl border border-[#E2E8F0] bg-white shadow-xl">
            <div className="flex items-center justify-between rounded-t-xl bg-[#002060] px-4 py-3 text-white">
              <div>
                <h2 className="text-sm font-bold">
                  {editingUser ? `Editar Cuenta — @${editingUser.username}` : 'Crear Cuenta Institucional'}
                </h2>
                <p className="text-[11px] text-blue-200">
                  El usuario se autogenera (inicial + primer apellido) y resuelve colisiones automáticamente.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowUserForm(false)}
                className="rounded-lg p-1 text-blue-100 hover:bg-white/15"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
              {userError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 font-medium text-[#DC2626]">
                  {userError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Nombre Completo</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ej. Carlos Mendoza"
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 focus:border-[#002060] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 flex items-center justify-between font-semibold text-slate-700">
                    <span>Username (Autogenerado / Editable)</span>
                    {usernameTouched && (
                      <button
                        type="button"
                        onClick={() => setUsernameTouched(false)}
                        className="text-[10px] font-semibold text-[#002060] underline"
                      >
                        Autogenerar
                      </button>
                    )}
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => {
                      setUsernameTouched(true);
                      setUsername(e.target.value.toLowerCase().replace(/\s+/g, ''));
                    }}
                    placeholder="cmendoza"
                    className="font-num w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 font-bold text-[#002060] focus:border-[#002060] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Contraseña {editingUser ? '(dejar vacío para mantener)' : '(obligatoria)'}
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required={!editingUser}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 pr-9 focus:border-[#002060] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 transition hover:text-[#002060]"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Perfil Base</label>
                  <select
                    value={profile}
                    onChange={(e) => handleProfileChange(e.target.value as ProfileType)}
                    className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 focus:border-[#002060] focus:outline-none"
                  >
                    <option value="admin">Administrador</option>
                    <option value="subdirectora">Subdirectora / Evaluador</option>
                    <option value="director">Director (Solo Lectura)</option>
                    <option value="gestor">Gestor</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Rol Técnico</label>
                  <select
                    value={roleName}
                    onChange={(e) => setRoleName(e.target.value)}
                    className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 focus:border-[#002060] focus:outline-none"
                  >
                    {rolesOptions.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Equipo</label>
                  <select
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 focus:border-[#002060] focus:outline-none"
                  >
                    {teamsOptions.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Base Productiva Semanal (Horas)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="168"
                    step="1"
                    required
                    value={weeklyGoal}
                    onChange={(e) => setWeeklyGoal(e.target.value)}
                    className="font-num w-full rounded-lg border border-[#E2E8F0] px-3 py-2 font-bold text-[#002060] focus:border-[#002060] focus:outline-none"
                  />
                </div>

                <div className="flex items-end">
                  <label className="flex w-full cursor-pointer items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={(e) => setActive(e.target.checked)}
                      className="accent-[#002060]"
                    />
                    <span className="font-semibold text-slate-700">Cuenta Activa</span>
                  </label>
                </div>
              </div>

              {/* Checklist de 10 permisos granulares */}
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wide text-[#002060]">
                  Checklist de 10 Permisos Granulares (JSONB)
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {PERMISSION_DEFINITIONS.map((perm) => (
                    <label
                      key={perm.key}
                      className="flex cursor-pointer items-start gap-2 rounded-lg border border-[#E2E8F0] bg-white p-2.5 hover:border-[#002060]/40"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(permissions[perm.key])}
                        onChange={(e) =>
                          setPermissions((prev) => ({
                            ...prev,
                            [perm.key]: e.target.checked,
                          }))
                        }
                        className="mt-0.5 accent-[#002060]"
                      />
                      <div className="leading-tight">
                        <div className="font-bold text-[#0A2540]">{perm.label}</div>
                        <div className="mt-0.5 text-[10px] text-slate-500">
                          {perm.description}
                        </div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
                <button
                  type="button"
                  onClick={() => setShowUserForm(false)}
                  className="rounded-lg border border-[#E2E8F0] px-3.5 py-2 font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingUser}
                  className="rounded-lg bg-[#002060] px-4 py-2 font-semibold text-white hover:bg-[#0A2540] disabled:opacity-50"
                >
                  {savingUser ? 'Guardando...' : editingUser ? 'Guardar Cambios' : 'Crear Usuario'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SECCIÓN 2: 4 TABLAS MAESTRAS DE CATÁLOGOS */}
      {section === 'catalogs' && canManageCatalogs && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {CATALOG_TABS.map((ct) => {
              const count = catalogs?.[ct.key]?.length || 0;
              const isSelected = activeCatalog === ct.key;
              return (
                <button
                  key={ct.key}
                  type="button"
                  onClick={() => {
                    setActiveCatalog(ct.key);
                    setEditingCatItem(null);
                    setCatError(null);
                  }}
                  className={`rounded-xl border p-3 text-left transition ${
                    isSelected
                      ? 'border-[#002060] bg-[#002060] text-white shadow-xs'
                      : 'border-[#E2E8F0] bg-white text-[#0A2540] hover:border-[#002060]/50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">{ct.label}</span>
                    <span
                      className={`font-num rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                        isSelected ? 'bg-white/20 text-white' : 'bg-[#F1F5F9] text-[#002060]'
                      }`}
                    >
                      {count}
                    </span>
                  </div>
                  <p
                    className={`mt-1 text-[10px] ${
                      isSelected ? 'text-blue-200' : 'text-slate-500'
                    }`}
                  >
                    {ct.subtitle}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs text-xs">
            {catError && (
              <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 font-medium text-[#DC2626]">
                {catError}
              </div>
            )}

            <form
              onSubmit={handleAddCatalogItem}
              className="mb-4 flex flex-col gap-2 sm:flex-row"
            >
              <input
                type="text"
                required
                value={newItemName}
                onChange={(e) => setNewItemName(e.target.value)}
                placeholder={`Nuevo valor en ${activeCatalog}...`}
                className="flex-1 rounded-lg border border-[#E2E8F0] px-3 py-2 focus:border-[#002060] focus:outline-none"
              />
              <input
                type="text"
                value={newItemDesc}
                onChange={(e) => setNewItemDesc(e.target.value)}
                placeholder="Descripción opcional"
                className="flex-1 rounded-lg border border-[#E2E8F0] px-3 py-2 focus:border-[#002060] focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#002060] px-4 py-2 font-semibold text-white hover:bg-[#0A2540]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Agregar</span>
              </button>
            </form>

            <div className="divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0]">
              {currentCatalogItems.length === 0 ? (
                <div className="py-6 text-center text-slate-400">Sin registros en este catálogo.</div>
              ) : (
                currentCatalogItems.map((item) => {
                  const isEdit = editingCatItem?.id === item.id;
                  return (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 hover:bg-slate-50"
                    >
                      {isEdit ? (
                        <div className="flex flex-1 flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={editCatName}
                            onChange={(e) => setEditCatName(e.target.value)}
                            className="rounded border border-[#002060] px-2 py-1 font-semibold"
                          />
                          <input
                            type="text"
                            value={editCatDesc}
                            onChange={(e) => setEditCatDesc(e.target.value)}
                            placeholder="Descripción"
                            className="flex-1 rounded border border-[#E2E8F0] px-2 py-1"
                          />
                          <button
                            type="button"
                            onClick={() => handleUpdateCatalogItem(item.id)}
                            className="inline-flex items-center gap-1 rounded bg-[#002060] px-2.5 py-1 font-semibold text-white"
                          >
                            <Check className="h-3 w-3" /> Guardar
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingCatItem(null)}
                            className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] bg-white px-2.5 py-1 font-semibold text-slate-600 hover:bg-slate-50"
                          >
                            <X className="h-3 w-3" /> Cancelar
                          </button>
                        </div>
                      ) : (
                        <>
                          <div>
                            <div className="font-semibold text-[#0A2540]">{item.name}</div>
                            {item.description && (
                              <div className="text-[11px] text-slate-500">{item.description}</div>
                            )}
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCatItem(item);
                                setEditCatName(item.name);
                                setEditCatDesc(item.description || '');
                              }}
                              className="rounded p-1 text-slate-600 hover:bg-blue-50 hover:text-[#002060]"
                              title="Editar elemento"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCatalogItem(item)}
                              className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-[#DC2626]"
                              title="Eliminar elemento"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

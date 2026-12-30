const { sql, pool } = require('../config/database');
const {
  PERMISSION_CATALOG,
  PERMISSION_KEYS,
  PERMISSION_KEY_SET,
  ROLE_KEYS,
  DEFAULT_ROLE_DEFINITIONS,
  DEFAULT_ROLE_PERMISSIONS,
  ROLE_PRESETS,
} = require('../constants/role-permission-catalog');

const CACHE_TTL_MS = 30 * 1000;

let cache = {
  loadedAt: 0,
  roles: null,
};
let inFlightMatrixLoad = null;
let seededOnce = false;

// Builds a fresh in-memory matrix from the static built-in role defaults.
function buildDefaultMatrix() {
  const result = {};
  for (const roleKey of ROLE_KEYS) {
    result[roleKey] = {
      ...DEFAULT_ROLE_DEFINITIONS[roleKey],
      permissions: new Set(DEFAULT_ROLE_PERMISSIONS[roleKey]),
    };
  }
  return result;
}

// Anti-lockout guard: ensures the admin role always retains roles.manage and staff portal access.
function enforceSystemSafeguards(roleKey, definition) {
  if (roleKey !== 'admin') return definition;
  const perms = new Set(definition.permissions);
  perms.add('roles.manage');
  return {
    ...definition,
    can_access_staff_portal: true,
    permissions: perms,
  };
}

// Seeds default role definitions and permission rows if the tables are missing entries.
async function ensureSeeded() {
  const existing = await pool.request().query(`SELECT COUNT(*) AS total FROM dbo.lms_role_definitions`);
  if (Number(existing.recordset[0]?.total || 0) >= ROLE_KEYS.length) return;

  await Promise.all(
    ROLE_KEYS.map(async (roleKey) => {
      const def = DEFAULT_ROLE_DEFINITIONS[roleKey];
      await pool
        .request()
        .input('key', sql.VarChar(30), def.role_key)
        .input('name', sql.NVarChar(100), def.display_name)
        .input('desc', sql.NVarChar(500), def.description)
        .input('portal', sql.VarChar(30), def.portal_target)
        .input('staff', sql.Bit, def.can_access_staff_portal ? 1 : 0)
        .query(`IF NOT EXISTS (SELECT 1 FROM dbo.lms_role_definitions WHERE role_key=@key)
        INSERT INTO dbo.lms_role_definitions(role_key,display_name,description,portal_target,can_access_staff_portal)
        VALUES(@key,@name,@desc,@portal,@staff);`);

      const defaultAllowed = new Set(DEFAULT_ROLE_PERMISSIONS[roleKey] || []);
      await Promise.all(
        PERMISSION_KEYS.map((permKey) =>
          pool
            .request()
            .input('role', sql.VarChar(30), roleKey)
            .input('perm', sql.VarChar(80), permKey)
            .input('allowed', sql.Bit, defaultAllowed.has(permKey) ? 1 : 0)
            .query(`IF NOT EXISTS (SELECT 1 FROM dbo.lms_role_permissions WHERE role_key=@role AND permission_key=@perm)
        INSERT INTO dbo.lms_role_permissions(role_key,permission_key,is_allowed)
        VALUES(@role,@perm,@allowed);`)
        )
      );
    })
  );
}

function mergeRoleDefinitionsIntoMatrix(matrix, defRows) {
  for (const row of defRows) {
    if (!matrix[row.role_key]) continue;
    matrix[row.role_key] = {
      ...matrix[row.role_key],
      role_key: row.role_key,
      display_name: row.display_name,
      description: row.description,
      portal_target: row.portal_target,
      can_access_staff_portal: Boolean(row.can_access_staff_portal),
      updated_by: row.updated_by || null,
      updated_at: row.updated_at || null,
      permissions: new Set(),
    };
  }
}

function mergePermissionsIntoMatrix(matrix, permRows) {
  const seenByRole = new Map(ROLE_KEYS.map((k) => [k, new Set()]));
  for (const row of permRows) {
    if (!matrix[row.role_key] || !PERMISSION_KEY_SET.has(row.permission_key)) continue;
    seenByRole.get(row.role_key).add(row.permission_key);
    if (row.is_allowed) matrix[row.role_key].permissions.add(row.permission_key);
  }
  for (const roleKey of ROLE_KEYS) {
    const seen = seenByRole.get(roleKey);
    const defaults = new Set(DEFAULT_ROLE_PERMISSIONS[roleKey] || []);
    for (const permKey of PERMISSION_KEYS) {
      if (!seen.has(permKey) && defaults.has(permKey)) {
        matrix[roleKey].permissions.add(permKey);
      }
    }
    matrix[roleKey] = enforceSystemSafeguards(roleKey, matrix[roleKey]);
  }
}

// Loads the active role-permission matrix from SQL Server with 30s cache + singleflight coalescing (falls back to defaults on error).
async function loadRoleMatrix({ forceRefresh = false } = {}) {
  const now = Date.now();
  if (!forceRefresh && cache.roles && now - cache.loadedAt < CACHE_TTL_MS) {
    return cache.roles;
  }
  if (!forceRefresh && inFlightMatrixLoad) {
    return inFlightMatrixLoad;
  }

  const run = (async () => {
    try {
      if (!pool.connected) return buildDefaultMatrix();
      if (!seededOnce || forceRefresh) {
        await ensureSeeded();
        seededOnce = true;
      }
      const [defsRes, permsRes] = await Promise.all([
        pool
          .request()
          .query(
            `SELECT role_key,display_name,description,portal_target,can_access_staff_portal,updated_by,updated_at FROM dbo.lms_role_definitions`
          ),
        pool.request().query(`SELECT role_key,permission_key,is_allowed FROM dbo.lms_role_permissions`),
      ]);

      const matrix = buildDefaultMatrix();
      mergeRoleDefinitionsIntoMatrix(matrix, defsRes.recordset);
      mergePermissionsIntoMatrix(matrix, permsRes.recordset);

      cache = { loadedAt: Date.now(), roles: matrix };
      return matrix;
    } catch (error) {
      if (process.env.NODE_ENV !== 'test') {
        console.error('Role matrix load fallback to defaults:', error.message);
      }
      return buildDefaultMatrix();
    }
  })();

  if (!forceRefresh) {
    inFlightMatrixLoad = run.finally(() => {
      inFlightMatrixLoad = null;
    });
    return inFlightMatrixLoad;
  }
  return run;
}

function invalidateRoleCache() {
  cache = { loadedAt: 0, roles: null };
  seededOnce = false;
}

// Returns the effective portal access flag and permission list for a single role.
async function getRoleAccessProfile(roleKey) {
  if (!ROLE_KEYS.includes(roleKey)) {
    return { role_key: roleKey, canAccessStaffPortal: false, permissions: [] };
  }
  const matrix = await loadRoleMatrix();
  const entry = matrix[roleKey] || DEFAULT_ROLE_DEFINITIONS[roleKey];
  const permissions =
    entry?.permissions instanceof Set ? Array.from(entry.permissions) : [...(DEFAULT_ROLE_PERMISSIONS[roleKey] || [])];
  return {
    role_key: roleKey,
    display_name: entry.display_name,
    canAccessStaffPortal: Boolean(entry.can_access_staff_portal),
    permissions,
  };
}

// Returns true if the role holds at least one of the required permissions.
async function hasRolePermission(roleKey, requiredPermissions = []) {
  if (!ROLE_KEYS.includes(roleKey)) return false;
  const list = Array.isArray(requiredPermissions) ? requiredPermissions : [requiredPermissions];
  if (!list.length) return true;
  const matrix = await loadRoleMatrix();
  const entry = matrix[roleKey];
  if (!entry) return false;
  return list.some((perm) => entry.permissions.has(perm));
}

// Computes added and removed permission keys between two states for audit logging.
function computePermissionDiff(previousPerms, nextPerms) {
  const prevSet = previousPerms instanceof Set ? previousPerms : new Set(previousPerms);
  const nextSet = nextPerms instanceof Set ? nextPerms : new Set(nextPerms);
  const added = [];
  const removed = [];
  for (const key of PERMISSION_KEYS) {
    if (!prevSet.has(key) && nextSet.has(key)) added.push(key);
    if (prevSet.has(key) && !nextSet.has(key)) removed.push(key);
  }
  return { added, removed };
}

// Updates role metadata and permissions transactionally, writes audit/activity logs, and invalidates the cache.
async function updateRolePermissions({
  roleKey,
  displayName,
  description,
  canAccessStaffPortal,
  permissions,
  actorNpk,
  note = '',
}) {
  if (!ROLE_KEYS.includes(roleKey)) {
    const error = new Error('Role tidak dikenal.');
    error.status = 400;
    throw error;
  }

  const currentMatrix = await loadRoleMatrix({ forceRefresh: true });
  const prevEntry = currentMatrix[roleKey];
  const validPerms = (Array.isArray(permissions) ? permissions : []).filter((key) => PERMISSION_KEY_SET.has(key));
  const nextSafe = enforceSystemSafeguards(roleKey, {
    ...prevEntry,
    display_name: String(displayName || prevEntry.display_name)
      .trim()
      .slice(0, 100),
    description: String(description ?? prevEntry.description)
      .trim()
      .slice(0, 500),
    can_access_staff_portal: Boolean(canAccessStaffPortal),
    permissions: new Set(validPerms),
  });

  const diff = computePermissionDiff(prevEntry.permissions, nextSafe.permissions);
  const portalChanged = prevEntry.can_access_staff_portal !== nextSafe.can_access_staff_portal;
  const summaryParts = [];
  if (diff.added.length) summaryParts.push(`+${diff.added.length} izin`);
  if (diff.removed.length) summaryParts.push(`-${diff.removed.length} izin`);
  if (portalChanged) {
    summaryParts.push(nextSafe.can_access_staff_portal ? 'Portal Staff dibuka' : 'Portal Staff ditutup');
  }
  if (!summaryParts.length) summaryParts.push('Profil role diperbarui');
  const noteSuffix = note ? ` · ${note}` : '';
  const summary = `${summaryParts.join(', ')}${noteSuffix}`.slice(0, 500);

  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    await new sql.Request(tx)
      .input('key', sql.VarChar(30), roleKey)
      .input('name', sql.NVarChar(100), nextSafe.display_name)
      .input('desc', sql.NVarChar(500), nextSafe.description)
      .input('staff', sql.Bit, nextSafe.can_access_staff_portal ? 1 : 0)
      .input('actor', sql.VarChar(50), actorNpk).query(`UPDATE dbo.lms_role_definitions
        SET display_name=@name, description=@desc, can_access_staff_portal=@staff, updated_by=@actor, updated_at=SYSUTCDATETIME()
        WHERE role_key=@key;`);

    const mergeReq = new sql.Request(tx)
      .input('role', sql.VarChar(30), roleKey)
      .input('actor', sql.VarChar(50), actorNpk);
    const mergeValues = PERMISSION_KEYS.map((permKey, idx) => {
      mergeReq
        .input(`perm${idx}`, sql.VarChar(80), permKey)
        .input(`allowed${idx}`, sql.Bit, nextSafe.permissions.has(permKey) ? 1 : 0);
      return `(@role, @perm${idx}, @allowed${idx})`;
    });
    await mergeReq.query(`MERGE dbo.lms_role_permissions AS target
      USING (VALUES ${mergeValues.join(',')}) AS source(role_key, permission_key, is_allowed)
      ON target.role_key = source.role_key AND target.permission_key = source.permission_key
      WHEN MATCHED THEN UPDATE SET is_allowed=source.is_allowed, updated_by=@actor, updated_at=SYSUTCDATETIME()
      WHEN NOT MATCHED THEN INSERT(role_key, permission_key, is_allowed, updated_by) VALUES(source.role_key, source.permission_key, source.is_allowed, @actor);`);

    await new sql.Request(tx)
      .input('role', sql.VarChar(30), roleKey)
      .input('actor', sql.VarChar(50), actorNpk)
      .input('summary', sql.NVarChar(500), summary)
      .input(
        'changes',
        sql.NVarChar(sql.MAX),
        JSON.stringify({
          added: diff.added,
          removed: diff.removed,
          portalAccess: portalChanged
            ? { from: prevEntry.can_access_staff_portal, to: nextSafe.can_access_staff_portal }
            : null,
          note: note || null,
        })
      ).query(`INSERT INTO dbo.lms_role_audit_logs(role_key, changed_by, summary, changes_json)
        VALUES(@role, @actor, @summary, @changes);
        INSERT INTO dbo.activity_logs(employee_npk, activity_type, description)
        VALUES(@actor, 'role_permissions_updated', CONCAT(N'Mengubah hak akses role ', @role, N': ', @summary));`);

    await tx.commit();
    invalidateRoleCache();
    return { diff, summary };
  } catch (error) {
    await tx.rollback().catch(() => {});
    throw error;
  }
}

// Fetches the most recent role-permission audit entries.
async function getRoleAuditLogs(limit = 50) {
  if (!pool.connected) return [];
  const safeLimit = Math.max(1, Math.min(200, Number(limit) || 50));
  const result = await pool.request().input('limit', sql.Int, safeLimit)
    .query(`SELECT TOP (@limit) l.audit_id, l.role_key, l.changed_by,
      COALESCE(ea.fullname, l.changed_by) AS changed_by_name,
      l.summary, l.changes_json, l.created_at
      FROM dbo.lms_role_audit_logs l
      LEFT JOIN dbo.employee_accounts ea ON ea.employee_npk = l.changed_by
      ORDER BY l.audit_id DESC`);
  return result.recordset.map((row) => {
    let parsedChanges = {};
    try {
      parsedChanges = JSON.parse(row.changes_json || '{}');
    } catch {
      /* ignore */
    }
    return {
      audit_id: row.audit_id,
      role_key: row.role_key,
      changed_by: row.changed_by,
      changed_by_name: row.changed_by_name,
      summary: row.summary,
      changes: parsedChanges,
      created_at: row.created_at,
    };
  });
}

// Returns the full role management payload (catalog, categories, roles, presets, audit logs) for the Admin UI.
async function getRoleManagementSnapshot() {
  const matrix = await loadRoleMatrix({ forceRefresh: true });
  const roles = ROLE_KEYS.map((key) => ({
    role_key: matrix[key].role_key,
    display_name: matrix[key].display_name,
    description: matrix[key].description,
    portal_target: matrix[key].portal_target,
    can_access_staff_portal: matrix[key].can_access_staff_portal,
    updated_by: matrix[key].updated_by || null,
    updated_at: matrix[key].updated_at || null,
    permissions: Array.from(matrix[key].permissions),
  }));
  const categories = Array.from(
    PERMISSION_CATALOG.reduce((map, item) => {
      if (!map.has(item.category)) map.set(item.category, item.categoryLabel);
      return map;
    }, new Map())
  ).map(([key, label]) => ({ key, label }));
  const presets = Object.values(ROLE_PRESETS).map(({ key, label, description, applicableRoles }) => ({
    key,
    label,
    description,
    applicableRoles,
  }));
  const auditLogs = await getRoleAuditLogs(40);
  return {
    catalog: PERMISSION_CATALOG,
    categories,
    roles,
    presets,
    auditLogs,
  };
}

module.exports = {
  PERMISSION_CATALOG,
  PERMISSION_KEYS,
  PERMISSION_KEY_SET,
  ROLE_KEYS,
  DEFAULT_ROLE_DEFINITIONS,
  DEFAULT_ROLE_PERMISSIONS,
  ROLE_PRESETS,
  loadRoleMatrix,
  invalidateRoleCache,
  enforceSystemSafeguards,
  getRoleAccessProfile,
  hasRolePermission,
  computePermissionDiff,
  updateRolePermissions,
  getRoleAuditLogs,
  getRoleManagementSnapshot,
};

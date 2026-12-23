// Checks whether the user has at least one required RBAC permission (OR logic).
export function hasPermission(user, requiredPermissions) {
  if (!user || !user.role) return false;
  if (!requiredPermissions || (Array.isArray(requiredPermissions) && requiredPermissions.length === 0)) {
    return true;
  }
  const list = Array.isArray(requiredPermissions) ? requiredPermissions : [requiredPermissions];
  const granted = Array.isArray(user.permissions) ? user.permissions : null;
  if (!granted) {
    return user.role === 'admin';
  }
  return list.some(perm => granted.includes(perm));
}

// Checks whether the user is allowed into the React Staff Portal (falls back to admin/teacher roles).
export function canAccessStaffPortal(user) {
  if (!user || !user.role) return false;
  if (typeof user.canAccessStaffPortal === 'boolean') {
    return user.canAccessStaffPortal;
  }
  return user.role === 'admin' || user.role === 'teacher';
}

// Returns the display label for an RBAC role key.
export function resolveRoleLabel(role) {
  switch (role) {
    case 'admin':
      return 'Administrator';
    case 'teacher':
      return 'Teacher';
    case 'reviewer':
      return 'Reviewer';
    case 'student':
      return 'Student';
    default:
      return role || '-';
  }
}

// Checks admin-management portal access by role string or permission flags.
export function canAccessAdminManagement(userOrRole) {
  if (typeof userOrRole === 'string') return userOrRole === 'admin';
  return hasPermission(userOrRole, ['reviewers.view', 'reviewers.manage', 'roles.manage', 'settings.api']);
}

// Checks user-directory access by role string or permission flags.
export function canManageUsers(userOrRole) {
  if (typeof userOrRole === 'string') return userOrRole === 'admin' || userOrRole === 'teacher';
  return hasPermission(userOrRole, ['users.view', 'users.manage']);
}

// Shared role badge and author chip components for forum threads and replies.
import PropTypes from 'prop-types';
import StatusBadge from '../../../components/StatusBadge';
import UserAvatar from '../../../components/UserAvatar';

const ROLE_TONES = {
  admin: 'bg-red-50 text-primary border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-900/60',
  teacher: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-900/60',
  reviewer:
    'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-900/60',
  student: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-[#242424] dark:text-[#dedede] dark:border-[#3f3f3f]',
};

const ROLE_LABELS = {
  admin: 'Admin',
  teacher: 'Teacher',
  reviewer: 'Reviewer',
  student: 'Student',
};

export function AuthorAvatar({ name, role, size = 'md', avatar = null }) {
  const tone = ROLE_TONES[role] || ROLE_TONES.student;

  const sizeClass = size === 'sm' ? 'size-7 text-xs' : 'size-9 text-sm';

  if (String(avatar || '').trim()) {
    return (
      <UserAvatar
        name={name}
        avatarPath={avatar}
        sizeClass={size === 'sm' ? 'size-7' : 'size-9'}
        roundedClass="rounded-full"
        textClass={size === 'sm' ? 'text-xs font-bold' : 'text-sm font-bold'}
        fallbackClass={`${tone} border`}
      />
    );
  }

  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full border font-bold ${sizeClass} ${tone}`}
      aria-hidden="true"
    >
      {String(name || '?')
        .trim()
        .slice(0, 1)
        .toLocaleUpperCase('id')}
    </span>
  );
}

AuthorAvatar.propTypes = {
  name: PropTypes.string,
  role: PropTypes.string,
  size: PropTypes.oneOf(['sm', 'md']),
  avatar: PropTypes.string,
};

export function RoleBadge({ role }) {
  const label = ROLE_LABELS[role] || ROLE_LABELS.student;
  return <StatusBadge status={role || 'student'} label={label} showRoleLabel />;
}

RoleBadge.propTypes = {
  role: PropTypes.string,
};

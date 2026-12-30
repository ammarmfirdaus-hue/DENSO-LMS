import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

// Role-gated quick navigation cards on the operational dashboard.
export default function DashboardQuickActions({ quickActions }) {
  return (
    <section
      id="quick-actions"
      aria-labelledby="quick-actions-title"
      className="dls-card-surface rounded-xl p-4 sm:p-5"
    >
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-primary">Langkah cepat</p>
          <h2 id="quick-actions-title" className="mt-0.5 text-lg font-bold text-on-surface">
            Mulai dari sini
          </h2>
          <p className="mt-1 text-sm text-muted">Akses menu yang paling sering digunakan.</p>
        </div>
        <span className="text-xs text-muted">{quickActions.length} pilihan</span>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {quickActions.map(({ key, to, title, description, count, countLabel, Icon, iconColor }) => (
          <Link
            key={key}
            to={to}
            className="dls-card-surface dls-card-interactive group flex min-h-32 flex-col rounded-xl p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <Icon className={`size-6 shrink-0 ${iconColor}`} aria-hidden="true" />
            <span className="mt-3 flex items-start justify-between gap-2">
              <span className="text-sm font-semibold text-on-surface">{title}</span>
              <ArrowRight
                className="mt-0.5 size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                aria-hidden="true"
              />
            </span>
            <span className="mt-1 text-xs leading-relaxed text-muted">{description}</span>
            {count !== undefined && (
              <span className="mt-auto pt-3 text-xs font-semibold text-on-surface-variant">
                {count} {countLabel}
              </span>
            )}
          </Link>
        ))}
      </div>
    </section>
  );
}

DashboardQuickActions.propTypes = {
  quickActions: PropTypes.array,
};

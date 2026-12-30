import PropTypes from 'prop-types';
import Button from '../../../../components/Button';
import Card from '../../../../components/Card';
import Pagination from '../../../../components/Pagination';
import SearchInput from '../../../../components/SearchInput';
import StatusBadge from '../../../../components/StatusBadge';
import { formatDateTimeId } from '../../utils/courseDetailUtils';

const PARTICIPANT_STATUS_META = {
  completed: { label: 'Selesai', badge: 'approved' },
  in_progress: { label: 'Sedang Mengerjakan', badge: 'in_progress' },
};

function renderEvaluationReleaseNote(p) {
  if (p.avg_released_score !== null) {
    return (
      <p className="mt-0.5 text-[11px] text-emerald-700 dark:text-emerald-300">
        Rata-rata nilai rilis: <strong className="font-mono">{p.avg_released_score}</strong> ({p.released_quizzes}{' '}
        rilis)
      </p>
    );
  }
  if (p.attempted_quizzes > 0) {
    return <p className="mt-0.5 text-[11px] text-amber-700 dark:text-amber-300">Menunggu publikasi nilai</p>;
  }
  return <p className="mt-0.5 text-[11px] text-muted">Belum ada evaluasi</p>;
}

function ParticipantsTableSection({ participantsLoading, participantsCount, filteredParticipants, participantsPage }) {
  if (participantsLoading && participantsCount === 0) {
    return (
      <div className="rounded-xl border border-outline/50 bg-surface-low/50 p-8 text-center text-sm text-muted">
        Memuat daftar student...
      </div>
    );
  }
  if (filteredParticipants.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-outline/70 bg-surface-low/40 p-8 text-center text-sm text-muted">
        Tidak ada student yang cocok dengan filter saat ini.
      </div>
    );
  }
  return (
    <div className="overflow-x-auto rounded-xl border border-outline/60 dark:border-[#2e2e2e]">
      <table className="min-w-full divide-y divide-outline/50 text-center text-sm dark:divide-[#2e2e2e]">
        <thead className="bg-surface-low/80 text-[11px] font-bold uppercase tracking-wider text-muted dark:bg-[#1a1a1a]/70">
          <tr>
            <th className="px-4 py-3 text-center">Student</th>
            <th className="px-4 py-3 text-center">Status</th>
            <th className="px-4 py-3 text-center">Progres Materi</th>
            <th className="px-4 py-3 text-center">Evaluasi &amp; Nilai</th>
            <th className="px-4 py-3 text-center">Waktu Dibuka &amp; Aktivitas</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-outline/40 bg-surface dark:divide-[#2e2e2e]/80 dark:bg-[#1a1a1a]/30">
          {(participantsPage.pagedItems || []).map((p) => {
            const statusMeta = PARTICIPANT_STATUS_META[p.learning_status] || { label: 'Belum Mulai', badge: 'draft' };
            return (
              <tr key={p.student_id || p.npk} className="transition hover:bg-surface-low/50 dark:hover:bg-[#242424]/40">
                <td className="px-4 py-3 text-left align-middle">
                  <p className="font-semibold text-on-surface">{p.fullname}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    <span className="font-mono font-semibold">{p.npk}</span>
                    {p.department ? ` · ${p.department}` : ''}
                  </p>
                  {p.email && <p className="text-[11px] text-muted">{p.email}</p>}
                </td>
                <td className="px-4 py-3 text-center align-middle whitespace-nowrap">
                  <StatusBadge status={statusMeta.badge} label={statusMeta.label} />
                </td>
                <td className="px-4 py-3 text-center align-middle">
                  <div className="flex items-center justify-center gap-2">
                    <div className="h-2 w-24 overflow-hidden rounded-full bg-surface-low dark:bg-[#242424]">
                      <div
                        className={`h-full rounded-full ${p.learning_status === 'completed' ? 'bg-emerald-500' : 'bg-primary'}`}
                        style={{ width: `${Math.min(100, Math.max(0, Number(p.progress || 0)))}%` }}
                      />
                    </div>
                    <span className="font-mono text-xs font-bold text-on-surface">{p.progress}%</span>
                  </div>
                  <p className="mt-1 text-[11px] text-muted">
                    {p.completed_materials} / {p.total_materials} materi selesai
                  </p>
                </td>
                <td className="px-4 py-3 text-left align-middle text-xs">
                  <p className="font-semibold text-on-surface">
                    {p.attempted_quizzes} / {p.total_quizzes} evaluasi dikerjakan
                  </p>
                  {renderEvaluationReleaseNote(p)}
                </td>
                <td className="px-4 py-3 text-left align-middle text-xs text-muted whitespace-nowrap">
                  <p>
                    Dibuka: <span className="font-medium text-on-surface">{formatDateTimeId(p.opened_at)}</span>
                  </p>
                  {p.completed_at ? (
                    <p className="mt-0.5 text-emerald-700 dark:text-emerald-300">
                      Selesai: <span className="font-medium">{formatDateTimeId(p.completed_at)}</span>
                    </p>
                  ) : (
                    <p className="mt-0.5">
                      Aktivitas:{' '}
                      <span className="font-medium text-on-surface">{formatDateTimeId(p.latest_activity_at)}</span>
                    </p>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

ParticipantsTableSection.propTypes = {
  participantsLoading: PropTypes.bool,
  participantsCount: PropTypes.number.isRequired,
  filteredParticipants: PropTypes.array.isRequired,
  participantsPage: PropTypes.object.isRequired,
};

// Enrolled student progress table with KPI status filter chips, search, and pagination.
export default function ParticipantsPanel({
  participantsSummary,
  participantsState,
  participantsLoading,
  loadParticipants,
  participantStatusFilter,
  setParticipantStatusFilter,
  participantSearch,
  setParticipantSearch,
  filteredParticipants,
  participantsPage,
}) {
  return (
    <Card
      title="Daftar Student & Progres Course"
      actions={
        <Button type="button" variant="outline" size="sm" loading={participantsLoading} onClick={loadParticipants}>
          Muat Ulang
        </Button>
      }
    >
      <div className="space-y-4">
        {/* Filter KPI Chips */}
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {[
            {
              key: 'all',
              label: 'Total Terdaftar',
              count: participantsSummary.total,
              cls: 'border-outline/60 bg-surface-low/60 text-on-surface',
            },
            {
              key: 'in_progress',
              label: 'Sedang Mengerjakan',
              count: participantsSummary.in_progress,
              cls: 'border-blue-200 bg-blue-50/70 text-blue-900 dark:border-blue-800/60 dark:bg-blue-950/30 dark:text-blue-200',
            },
            {
              key: 'completed',
              label: 'Selesai (100%)',
              count: participantsSummary.completed,
              cls: 'border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-950/30 dark:text-emerald-200',
            },
            {
              key: 'not_started',
              label: 'Belum Mulai',
              count: participantsSummary.not_started,
              cls: 'border-amber-200 bg-amber-50/70 text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200',
            },
          ].map((item) => {
            const active = participantStatusFilter === item.key;
            return (
              <button
                key={item.key}
                type="button"
                data-dls-action-ignore="true"
                onClick={() => setParticipantStatusFilter(item.key)}
                className={`cursor-pointer rounded-xl border px-3.5 py-2.5 text-left transition ${item.cls} ${
                  active
                    ? 'ring-2 ring-primary ring-offset-1 dark:ring-offset-slate-900'
                    : 'opacity-85 hover:opacity-100'
                }`}
              >
                <span className="block text-[11px] font-semibold uppercase tracking-wider opacity-75">
                  {item.label}
                </span>
                <span className="mt-1 block text-xl font-extrabold tabular-nums">{item.count}</span>
              </button>
            );
          })}
        </div>

        {/* Pencarian Student */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SearchInput
            wrapperClassName="w-full max-w-md"
            value={participantSearch}
            onChange={(e) => setParticipantSearch(e.target.value)}
            onClear={() => setParticipantSearch('')}
            placeholder="Cari nama student, NPK, email, atau departemen..."
            className="w-full rounded-lg border border-outline bg-surface py-2 pl-9 text-sm text-on-surface placeholder:text-muted focus:border-primary focus:outline-none dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
          />
          <span className="text-xs font-medium text-muted">
            Menampilkan <strong className="text-on-surface">{filteredParticipants.length}</strong> dari{' '}
            {participantsSummary.total} student
          </span>
        </div>

        {/* Tabel Detail Student */}
        {filteredParticipants.length > 0 && (
          <Pagination
            position="top"
            page={participantsPage.page}
            pageCount={participantsPage.pageCount}
            total={participantsPage.total}
            pageSize={participantsPage.pageSize}
            onPageChange={participantsPage.setPage}
            onPageSizeChange={participantsPage.setPageSize}
          />
        )}
        <ParticipantsTableSection
          participantsLoading={participantsLoading}
          participantsCount={participantsState.participants.length}
          filteredParticipants={filteredParticipants}
          participantsPage={participantsPage}
        />

        {filteredParticipants.length > 0 && (
          <Pagination
            page={participantsPage.page}
            pageCount={participantsPage.pageCount}
            total={participantsPage.total}
            pageSize={participantsPage.pageSize}
            onPageChange={participantsPage.setPage}
            onPageSizeChange={participantsPage.setPageSize}
          />
        )}
      </div>
    </Card>
  );
}

ParticipantsPanel.propTypes = {
  participantsSummary: PropTypes.object.isRequired,
  participantsState: PropTypes.object.isRequired,
  participantsLoading: PropTypes.bool,
  loadParticipants: PropTypes.func.isRequired,
  participantStatusFilter: PropTypes.string.isRequired,
  setParticipantStatusFilter: PropTypes.func.isRequired,
  participantSearch: PropTypes.string.isRequired,
  setParticipantSearch: PropTypes.func.isRequired,
  filteredParticipants: PropTypes.array.isRequired,
  participantsPage: PropTypes.object.isRequired,
};

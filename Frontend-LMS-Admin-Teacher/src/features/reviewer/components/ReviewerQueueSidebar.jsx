import PropTypes from 'prop-types';
import { BookOpen } from 'lucide-react';
import ListSkeleton from '../../../components/ListSkeleton';
import Pagination from '../../../components/Pagination';
import SearchInput from '../../../components/SearchInput';
import SearchableSelect from '../../../components/SearchableSelect';
import StatusBadge from '../../../components/StatusBadge';
import { statusLabel } from '../utils/reviewerUtils';

// Searchable, paginated sidebar list of courses assigned to the current reviewer session.
export default function ReviewerQueueSidebar({
  coursesCount,
  filteredCoursesCount,
  search,
  setSearch,
  status,
  setStatus,
  loading,
  reviewerPage,
  selectedCourse,
  onSelectCourse,
}) {
  return (
    <section className="dls-card-surface flex min-w-0 flex-col overflow-hidden rounded-xl lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)]">
      <div className="shrink-0 border-b border-outline p-5">
        <p className="text-xs font-semibold uppercase tracking-[0.05em] text-muted">Antrean Review Course</p>
        <h2 className="mt-1 text-base font-bold text-on-surface">
          Course Ditugaskan <span className="font-mono text-sm font-semibold text-muted">({filteredCoursesCount})</span>
        </h2>
        <SearchInput
          wrapperClassName="mt-4"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onClear={() => setSearch('')}
          placeholder="Cari judul atau kode kursus…"
          className="h-10 w-full rounded-md border border-outline bg-white pl-9 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
        />
        <div className="mt-2.5">
          <SearchableSelect
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            title="Filter Status Kursus"
            placeholder="Perlu ditinjau"
            clearable={false}
            aria-label="Filter status kursus"
            className="h-10 w-full cursor-pointer rounded-md border border-outline bg-white px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
            options={[
              { value: 'all', label: 'Semua riwayat kursus' },
              { value: 'pending_review', label: 'Perlu ditinjau' },
              { value: 'approved', label: 'Disetujui' },
              { value: 'revision_requested', label: 'Perlu revisi' },
              { value: 'published', label: 'Terbit' },
              { value: 'draft', label: 'Draft (Ditarik)' },
            ]}
          />
        </div>
      </div>

      <div className="divide-y divide-outline lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
        {loading || reviewerPage.listLoading ? (
          <div className="p-3">
            <ListSkeleton variant="rows" count={5} />
          </div>
        ) : (
          <>
            {reviewerPage.pagedItems.map((item) => {
              const isSelected = (selectedCourse?.course_id || selectedCourse?.id) === (item.course_id || item.id);
              return (
                <button
                  type="button"
                  key={item.course_id || item.public_id || item.id}
                  data-dls-action-ignore="true"
                  data-dls-spin-ignore="true"
                  onClick={() => onSelectCourse(item)}
                  aria-pressed={isSelected}
                  className={`block w-full cursor-pointer border-l-[3px] p-4 text-left transition ${
                    isSelected
                      ? 'border-l-primary bg-primary/[0.05]'
                      : 'border-l-transparent bg-transparent hover:bg-surface-low/80'
                  }`}
                >
                  <span className="flex items-start gap-3">
                    <BookOpen className="mt-0.5 size-4 shrink-0 text-primary" />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-sm font-semibold text-on-surface">{item.title}</span>
                      <span className="mt-1 block text-xs text-muted">
                        {item.course_code} · {item.category === 'Pilihan' ? 'Opsional' : 'Mandatory'}
                      </span>
                      <span className="mt-2 flex flex-wrap items-center gap-2">
                        <StatusBadge
                          status={item.review_status}
                          label={statusLabel[item.review_status] || item.review_status}
                        />
                        {(item.reviewed_at || item.published_at) && (
                          <span className="text-[11px] text-muted">
                            {new Date(item.reviewed_at || item.published_at).toLocaleDateString('id-ID', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </span>
                        )}
                      </span>
                    </span>
                  </span>
                </button>
              );
            })}

            {!reviewerPage.pagedItems.length && (
              <div className="p-8 text-center">
                <p className="text-sm font-semibold text-on-surface">
                  {coursesCount ? 'Tidak ada kursus yang cocok.' : 'Belum ada kursus yang ditugaskan.'}
                </p>
              </div>
            )}
          </>
        )}
      </div>

      <div className="shrink-0">
        <Pagination
          {...reviewerPage}
          onPageChange={reviewerPage.setPage}
          onPageSizeChange={reviewerPage.setPageSize}
          pageSizes={[25, 50, 100, 200]}
        />
      </div>
    </section>
  );
}

ReviewerQueueSidebar.propTypes = {
  coursesCount: PropTypes.number.isRequired,
  filteredCoursesCount: PropTypes.number.isRequired,
  search: PropTypes.string.isRequired,
  setSearch: PropTypes.func.isRequired,
  status: PropTypes.string.isRequired,
  setStatus: PropTypes.func.isRequired,
  loading: PropTypes.bool,
  reviewerPage: PropTypes.shape({
    listLoading: PropTypes.bool,
    pagedItems: PropTypes.array,
    setPage: PropTypes.func,
    setPageSize: PropTypes.func,
  }).isRequired,
  selectedCourse: PropTypes.shape({
    course_id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  }),
  onSelectCourse: PropTypes.func.isRequired,
};

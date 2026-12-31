import PropTypes from 'prop-types';
import Button from '../../../components/Button';
import SearchableSelect from '../../../components/SearchableSelect';

export const MATERIAL_FIELD_CLASS =
  'h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 text-xs font-medium text-on-surface outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:opacity-50 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]';

function renderSessionInputField({
  selectedCourseId,
  showNewSessionInput,
  selectedSessionId,
  setSelectedSessionId,
  loadingSessions,
  busy,
  sessions,
  newSessionTitle,
  setNewSessionTitle,
  creatingSession,
  onCreateSession,
  setShowNewSessionInput,
}) {
  if (!selectedCourseId) {
    return (
      <div className="flex h-10 items-center rounded-md border border-dashed border-outline bg-surface-lowest px-3 text-xs text-muted dark:border-[#3f3f3f] dark:bg-[#1a1a1a]">
        Pilih kursus terlebih dahulu
      </div>
    );
  }
  if (!showNewSessionInput) {
    return (
      <SearchableSelect
        title="Pilih Sesi Pembelajaran"
        value={selectedSessionId}
        onChange={(e) => setSelectedSessionId(e.target.value)}
        disabled={loadingSessions || busy}
        options={sessions.map((s) => ({ value: String(s.session_id), label: s.title }))}
        placeholder={loadingSessions ? 'Memuat sesi...' : 'Cari sesi pembelajaran...'}
        className={MATERIAL_FIELD_CLASS}
      />
    );
  }
  return (
    <div className="flex gap-2">
      <input
        type="text"
        placeholder="Nama sesi baru, misal: Sesi 1 - Pengantar Kualitas"
        value={newSessionTitle}
        onChange={(e) => setNewSessionTitle(e.target.value)}
        maxLength={200}
        className={MATERIAL_FIELD_CLASS}
      />
      <Button
        type="button"
        size="sm"
        variant="secondary"
        disabled={creatingSession || !newSessionTitle.trim()}
        loading={creatingSession}
        onClick={onCreateSession}
      >
        Simpan Sesi
      </Button>
      {sessions.length > 0 && (
        <Button type="button" size="sm" variant="outline" onClick={() => setShowNewSessionInput(false)}>
          Batal
        </Button>
      )}
    </div>
  );
}

// Renders either the locked direct-course banner or cascading Course + Session selector / quick session creator.
export default function CourseSessionPicker({
  directCourseMode,
  initialCourseTitle,
  initialSessionTitle,
  selectedCourseId,
  setSelectedCourseId,
  selectedSessionId,
  setSelectedSessionId,
  courses,
  sessions,
  loadingCourses,
  loadingSessions,
  busy,
  showNewSessionInput,
  setShowNewSessionInput,
  newSessionTitle,
  setNewSessionTitle,
  creatingSession,
  onCreateSession,
}) {
  if (directCourseMode) {
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-outline/40 bg-surface-low/50 px-4 py-3 text-xs dark:border-[#2e2e2e] dark:bg-[#242424]/40">
        <span className="font-semibold text-muted">Target Konten:</span>
        <span className="rounded-md bg-surface-lowest px-2.5 py-1 font-bold text-on-surface ring-1 ring-outline/40 dark:bg-[#1a1a1a] dark:text-[#ededed]">
          Course: {initialCourseTitle || selectedCourseId}
        </span>
        <span className="text-muted">›</span>
        <span className="rounded-md bg-primary/10 px-2.5 py-1 font-bold text-primary dark:bg-red-950/50 dark:text-red-300">
          Sesi: {initialSessionTitle || selectedSessionId}
        </span>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-outline/40 bg-surface-low/50 p-4 sm:p-5 dark:border-[#2e2e2e] dark:bg-[#242424]/40">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <span className="mb-1.5 block text-xs font-bold text-on-surface-variant">
            Pilih Kursus Pembelajaran <span className="text-red-600">*</span>
          </span>
          <SearchableSelect
            title="Pilih Kursus Pembelajaran"
            value={selectedCourseId}
            onChange={(e) => setSelectedCourseId(e.target.value)}
            disabled={loadingCourses || busy}
            options={courses.map((c) => ({ value: String(c.course_id), label: `[${c.course_code}] ${c.title}` }))}
            placeholder={loadingCourses ? 'Memuat daftar kursus...' : 'Cari course berdasarkan kode atau nama...'}
            className={MATERIAL_FIELD_CLASS}
          />
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="block text-xs font-bold text-on-surface-variant">
              Pilih Sesi Pembelajaran <span className="text-red-600">*</span>
            </span>
            {selectedCourseId && !showNewSessionInput && (
              <button
                type="button"
                data-dls-action-ignore="true"
                onClick={() => setShowNewSessionInput(true)}
                className="text-[11px] font-bold text-primary hover:underline"
              >
                + Buat Sesi Baru
              </button>
            )}
          </div>

          {renderSessionInputField({
            selectedCourseId,
            showNewSessionInput,
            selectedSessionId,
            setSelectedSessionId,
            loadingSessions,
            busy,
            sessions,
            newSessionTitle,
            setNewSessionTitle,
            creatingSession,
            onCreateSession,
            setShowNewSessionInput,
          })}
        </div>
      </div>
    </div>
  );
}

CourseSessionPicker.propTypes = {
  directCourseMode: PropTypes.bool,
  initialCourseTitle: PropTypes.string,
  initialSessionTitle: PropTypes.string,
  selectedCourseId: PropTypes.string.isRequired,
  setSelectedCourseId: PropTypes.func.isRequired,
  selectedSessionId: PropTypes.string.isRequired,
  setSelectedSessionId: PropTypes.func.isRequired,
  courses: PropTypes.array.isRequired,
  sessions: PropTypes.array.isRequired,
  loadingCourses: PropTypes.bool,
  loadingSessions: PropTypes.bool,
  busy: PropTypes.bool,
  showNewSessionInput: PropTypes.bool,
  setShowNewSessionInput: PropTypes.func.isRequired,
  newSessionTitle: PropTypes.string.isRequired,
  setNewSessionTitle: PropTypes.func.isRequired,
  creatingSession: PropTypes.bool,
  onCreateSession: PropTypes.func.isRequired,
};

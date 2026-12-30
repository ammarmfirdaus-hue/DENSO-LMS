import PropTypes from 'prop-types';
import { Send } from 'lucide-react';
import Button from '../../../components/Button';
import Card from '../../../components/Card';
import SearchableSelect from '../../../components/SearchableSelect';

const INPUT_CLASS =
  'min-h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 py-2 text-sm text-on-surface outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]';

// Teacher recommendation form card with debounced student autocomplete and owned course selector.
export default function RecommendationCard({
  selectedStudent,
  setSelectedStudent,
  studentSearch,
  setStudentSearch,
  students,
  courses,
  courseCode,
  setCourseCode,
  note,
  setNote,
  busy,
  onSubmit,
}) {
  return (
    <div id="recommend-student" className="scroll-mt-20">
      <Card
        title="Rekomendasikan Student"
        subtitle="Ajukan rekomendasi peserta untuk bergabung ke course yang Anda ampu."
      >
        <form onSubmit={onSubmit} data-persist-form="true" className="grid gap-4 lg:grid-cols-2">
          <div className="relative">
            <label htmlFor="student-search" className="mb-1.5 block text-xs font-semibold text-on-surface-variant">
              Cari Student Aktif <span className="text-red-600">*</span>
            </label>
            {selectedStudent ? (
              <div className="flex min-h-10 items-center justify-between gap-3 rounded-md border border-primary/40 bg-primary/5 px-3 text-sm dark:bg-red-950/30">
                <span className="truncate">
                  <strong className="text-on-surface">{selectedStudent.fullname}</strong>
                  <span className="ml-2 font-mono text-xs text-muted">{selectedStudent.npk}</span>
                </span>
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  onClick={() => {
                    setSelectedStudent(null);
                    setStudentSearch('');
                  }}
                >
                  Ubah
                </Button>
              </div>
            ) : (
              <>
                <input
                  id="student-search"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  className={INPUT_CLASS}
                  placeholder="Masukkan NPK atau nama student..."
                  autoComplete="off"
                />
                {studentSearch.trim() && (
                  <div className="dls-card-surface absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-lg shadow-xl">
                    {students.length ? (
                      students.map((student) => (
                        <button
                          key={student.npk}
                          type="button"
                          data-dls-action-ignore="true"
                          onClick={() => {
                            setSelectedStudent(student);
                            setStudentSearch(`${student.fullname} (${student.npk})`);
                          }}
                          className="block w-full border-b border-outline/30 px-3 py-2.5 text-left text-sm last:border-0 hover:bg-surface-low dark:border-[#2e2e2e] dark:hover:bg-[#242424]"
                        >
                          <span className="font-semibold text-on-surface">{student.fullname}</span>
                          <span className="ml-2 font-mono text-xs text-muted">{student.npk}</span>
                        </button>
                      ))
                    ) : (
                      <p className="p-3 text-sm text-muted">Student aktif tidak ditemukan.</p>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          <div>
            <label htmlFor="course-select" className="mb-1.5 block text-xs font-semibold text-on-surface-variant">
              Course dalam Tanggung Jawab Anda <span className="text-red-600">*</span>
            </label>
            <SearchableSelect
              id="course-select"
              title="Pilih Course Tanggung Jawab"
              required
              value={courseCode}
              onChange={(e) => setCourseCode(e.target.value)}
              options={courses.map((course) => ({
                value: course.course_code,
                label: `${course.title} (${course.course_code})`,
              }))}
              placeholder="Cari course berdasarkan nama atau kode..."
              className={INPUT_CLASS}
            />
            {!courses.length && (
              <p className="mt-1 text-xs text-muted">Belum ada course aktif yang ditugaskan atau dibuat oleh Anda.</p>
            )}
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="recommendation-note" className="mb-1.5 block text-xs font-semibold text-on-surface-variant">
              Catatan untuk Admin (opsional)
            </label>
            <textarea
              id="recommendation-note"
              maxLength={1000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className={`${INPUT_CLASS} min-h-20 resize-y`}
              placeholder="Contoh: Student perlu mengikuti course ini untuk kompetensi area produksi."
            />
          </div>

          <div className="flex justify-end lg:col-span-2">
            <Button
              type="submit"
              variant="primary"
              disabled={busy || !courses.length}
              loading={busy}
              icon={<Send className="size-4" />}
            >
              Kirim Rekomendasi
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

RecommendationCard.propTypes = {
  selectedStudent: PropTypes.shape({
    npk: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    name: PropTypes.string,
    fullname: PropTypes.string,
  }),
  setSelectedStudent: PropTypes.func.isRequired,
  studentSearch: PropTypes.string.isRequired,
  setStudentSearch: PropTypes.func.isRequired,
  students: PropTypes.array.isRequired,
  courses: PropTypes.array.isRequired,
  courseCode: PropTypes.string.isRequired,
  setCourseCode: PropTypes.func.isRequired,
  note: PropTypes.string.isRequired,
  setNote: PropTypes.func.isRequired,
  busy: PropTypes.bool,
  onSubmit: PropTypes.func.isRequired,
};

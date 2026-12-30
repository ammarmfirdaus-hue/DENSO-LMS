import PropTypes from 'prop-types';
import { Save } from 'lucide-react';
import Button from '../../../../components/Button';
import Card from '../../../../components/Card';
import PostTestEditor from '../../../quizzes/components/PostTestEditor';
import TargetStudentSelector from '../TargetStudentSelector';

// Enrollment target configuration tab card (All active students vs Specific list).
export function EnrollmentTabCard({
  storageKey,
  enrollmentScope,
  setEnrollmentScope,
  targetStudentNpks,
  setTargetStudentNpks,
  isCourseEditLocked,
  busy,
  editLockTitle,
  saveEnrollmentTarget,
}) {
  return (
    <Card
      title="Target Enrollment Student"
      subtitle="Atur apakah course diikuti semua student aktif (All) atau hanya student tertentu (Specific)."
      actions={
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={isCourseEditLocked || busy}
          title={isCourseEditLocked ? editLockTitle : undefined}
          icon={<Save className="size-3.5" />}
          onClick={saveEnrollmentTarget}
        >
          Simpan Target Enrollment
        </Button>
      }
    >
      <TargetStudentSelector
        scope={enrollmentScope}
        onScopeChange={setEnrollmentScope}
        selectedNpks={targetStudentNpks}
        onSelectedNpksChange={setTargetStudentNpks}
        storageKey={storageKey}
        disabled={isCourseEditLocked || busy}
      />
    </Card>
  );
}

// Final Post Test evaluation editor tab card.
export function PostTestTabCard({
  hasExistingQuiz,
  postTest,
  setPostTest,
  isCourseEditLocked,
  busy,
  editLockTitle,
  savePostTest,
}) {
  return (
    <section
      id="course-post-test"
      data-persist-form={!hasExistingQuiz ? 'true' : undefined}
      data-no-persist={hasExistingQuiz ? 'true' : undefined}
      className="scroll-mt-20"
    >
      <Card
        title="Post Test (Tahap Akhir Course)"
        subtitle="Post Test menjadi tahap akhir penilaian student setelah menyelesaikan seluruh materi sesi (tidak ada Final Assessment terpisah)."
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-muted">
              Pastikan total bobot skor seluruh soal tepat <strong>100 poin</strong> sebelum menyimpan.
            </span>
            <Button
              type="button"
              size="sm"
              variant="primary"
              disabled={isCourseEditLocked || busy}
              loading={busy}
              title={isCourseEditLocked ? editLockTitle : undefined}
              icon={<Save className="size-3.5" />}
              onClick={savePostTest}
            >
              Simpan Post Test
            </Button>
          </div>
        }
      >
        <PostTestEditor value={postTest} onChange={setPostTest} disabled={isCourseEditLocked || busy} />
      </Card>
    </section>
  );
}

EnrollmentTabCard.propTypes = {
  storageKey: PropTypes.string,
  enrollmentScope: PropTypes.string.isRequired,
  setEnrollmentScope: PropTypes.func.isRequired,
  targetStudentNpks: PropTypes.array.isRequired,
  setTargetStudentNpks: PropTypes.func.isRequired,
  isCourseEditLocked: PropTypes.bool,
  busy: PropTypes.bool,
  editLockTitle: PropTypes.string,
  saveEnrollmentTarget: PropTypes.func.isRequired,
};

PostTestTabCard.propTypes = {
  hasExistingQuiz: PropTypes.bool,
  postTest: PropTypes.object.isRequired,
  setPostTest: PropTypes.func.isRequired,
  isCourseEditLocked: PropTypes.bool,
  busy: PropTypes.bool,
  editLockTitle: PropTypes.string,
  savePostTest: PropTypes.func.isRequired,
};

import { describe, expect, jest, test } from '@jest/globals';
import PropTypes from 'prop-types';
import { render, act } from '@testing-library/react';
import { useQueueRefresh } from '../../src/hooks/useQueueRefresh';
import { exportUsersExcel } from '../../src/features/users/utils/usersUtils';
import { exportReviewersExcel } from '../../src/features/reviewers/services/exportReviewersExcel';
import { exportCoursesExcel } from '../../src/features/courses/services/exportCoursesExcel';

const mockDownloadStyledXlsx = jest.fn();

jest.mock('../../src/utils/xlsx-export', () => ({
  downloadStyledXlsx: (...args) => mockDownloadStyledXlsx(...args),
  formatNpkAndName: (npk, name) => `${npk || '-'} - ${name || '-'}`,
}));

function QueueProbe({ onRefresh, itemDebounceMs = 150 }) {
  useQueueRefresh(onRefresh, { includeItemSettled: true, itemDebounceMs });
  return <div>probe</div>;
}

QueueProbe.propTypes = {
  onRefresh: PropTypes.func.isRequired,
  itemDebounceMs: PropTypes.number,
};

describe('queue refresh hook & selective Excel exporters', () => {
  test('useQueueRefresh debounces rapid item settlements and flushes immediately on dls_job_settled', () => {
    jest.useFakeTimers();
    const refresh = jest.fn();
    render(<QueueProbe onRefresh={refresh} itemDebounceMs={200} />);

    act(() => {
      window.dispatchEvent(new CustomEvent('dls_job_item_settled', { detail: { jobId: 99, item: { item_no: 1 } } }));
      window.dispatchEvent(new CustomEvent('dls_job_item_settled', { detail: { jobId: 99, item: { item_no: 2 } } }));
      window.dispatchEvent(new CustomEvent('dls_job_item_settled', { detail: { jobId: 99, item: { item_no: 3 } } }));
    });
    expect(refresh).not.toHaveBeenCalled();

    act(() => {
      jest.advanceTimersByTime(220);
    });
    expect(refresh).toHaveBeenCalledTimes(1);

    act(() => {
      window.dispatchEvent(new CustomEvent('dls_job_item_settled', { detail: { jobId: 99, item: { item_no: 4 } } }));
      window.dispatchEvent(new CustomEvent('dls_job_settled', { detail: { jobId: 99 } }));
    });
    expect(refresh).toHaveBeenCalledTimes(2);

    act(() => {
      jest.advanceTimersByTime(300);
    });
    expect(refresh).toHaveBeenCalledTimes(2);
    jest.useRealTimers();
  });

  test('selective Excel exports work for even 1 checked user, reviewer, or course', () => {
    mockDownloadStyledXlsx.mockClear();

    exportUsersExcel(
      [
        {
          employee_npk: '400001',
          fullname: 'Dina Rahmawati',
          email: 'dina@denso.co.id',
          role: 'student',
          status: 'active',
        },
      ],
      { selectedOnly: true }
    );
    expect(mockDownloadStyledXlsx).toHaveBeenLastCalledWith(
      expect.stringContaining('pengguna-terpilih-denso-lms-'),
      expect.objectContaining({
        title: expect.stringContaining('TERPILIH'),
        rows: [expect.arrayContaining([1, '400001 - Dina Rahmawati'])],
      })
    );

    exportReviewersExcel(
      [
        {
          employee_npk: '200001',
          fullname: 'Budi Santoso',
          email: 'budi@denso.co.id',
          status: 'active',
          total_reviews: 4,
          active_reviews: 1,
        },
      ],
      { selectedOnly: true }
    );
    expect(mockDownloadStyledXlsx).toHaveBeenLastCalledWith(
      expect.stringContaining('reviewer-terpilih-denso-lms-'),
      expect.objectContaining({
        title: expect.stringContaining('TERPILIH'),
        rows: [expect.arrayContaining([1, '200001 - Budi Santoso'])],
      })
    );

    exportCoursesExcel(
      [
        {
          course_code: 'DX-K3-001',
          title: 'Safety K3',
          category: 'Wajib',
          session_count: 3,
          material_count: 6,
          review_status: 'published',
        },
      ],
      { selectedOnly: true }
    );
    expect(mockDownloadStyledXlsx).toHaveBeenLastCalledWith(
      expect.stringContaining('daftar-course-terpilih-denso-lms-'),
      expect.objectContaining({
        title: expect.stringContaining('TERPILIH'),
        rows: [expect.arrayContaining([1, 'DX-K3-001', 'Safety K3'])],
      })
    );
  });
});

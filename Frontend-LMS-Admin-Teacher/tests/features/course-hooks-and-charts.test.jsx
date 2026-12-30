import React from 'react';
import { describe, it, expect, jest, afterEach } from '@jest/globals';
import { render, screen, cleanup, act } from '@testing-library/react';
import { renderHook } from '@testing-library/react';

jest.mock('react-chartjs-2', () => {
  const PropTypes = require('prop-types');
  const Line = ({ data }) => <div data-testid="chart-line">{data.labels?.join(',')}</div>;
  const Bar = ({ data }) => <div data-testid="chart-bar">{data.labels?.join(',')}</div>;
  const Doughnut = ({ data }) => <div data-testid="chart-doughnut">{data.labels?.join(',')}</div>;
  const chartPropTypes = { data: PropTypes.object };
  Line.propTypes = chartPropTypes;
  Bar.propTypes = chartPropTypes;
  Doughnut.propTypes = chartPropTypes;
  return { Line, Bar, Doughnut };
});

jest.mock('../../src/api/client', () => ({
  api: jest.fn(async () => ({ ok: true })),
  API_BASE: 'http://127.0.0.1:3001/api/v1',
}));

jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    error: jest.fn(),
    warning: jest.fn(),
    success: jest.fn(),
    confirm: jest.fn(async () => true),
  },
}));

import {
  KpiSparklineChart,
  ActivityTrendChart,
  CoursePerformanceChart,
  MaterialPipelineChart,
  ProgressBucketChart,
  MaterialTypeChart,
} from '../../src/components/charts/DashboardCharts.jsx';
import {
  youtubeEmbed,
  normalizeQuizQuestions,
  computeContentCompleteness,
  formatDateTimeId,
  formatDateId,
} from '../../src/features/courses/utils/courseDetailUtils.js';
const { useCourseQuizActions } = require('../../src/features/courses/hooks/useCourseQuizActions.js');

describe('DashboardCharts, course-detail utils, and quiz hook', () => {
  afterEach(() => {
    cleanup();
  });

  // Verifies dashboardCharts render empty states and populated charts cleanly.
  it('DashboardCharts render empty states and populated charts cleanly', () => {
    const { rerender } = render(<ActivityTrendChart trends={[]} />);
    expect(screen.getByText(/Data tren harian belum tersedia/i)).toBeTruthy();

    rerender(
      <div>
        <KpiSparklineChart values={[1, 3, 5]} unit="sesi" />
        <ActivityTrendChart trends={[{ label: '22 Des', studentUpdates: 4, activities: 2, submissions: 1 }]} />
        <CoursePerformanceChart
          courses={[
            { course_code: 'DX-01', title: 'Safety', student_count: 10, completed_count: 5, material_count: 3 },
          ]}
        />
        <MaterialPipelineChart
          pipeline={{ published: 3, approved: 1, pending_review: 2, draft: 1, revision_requested: 0 }}
        />
        <ProgressBucketChart buckets={[{ label: '100%', count: 5 }]} />
        <MaterialTypeChart materialTypes={[{ type: 'video', count: 4 }]} />
      </div>
    );
    expect(screen.getAllByTestId('chart-line')).toHaveLength(2);
    expect(screen.getAllByTestId('chart-bar')).toHaveLength(3);
    expect(screen.getByTestId('chart-doughnut')).toBeTruthy();
  });

  // Verifies course-detail utils validate YouTube embeds and edge cases.
  it('course-detail utils validate YouTube embeds and edge cases', () => {
    expect(youtubeEmbed('https://youtu.be/dQw4w9WgXcQ')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    expect(youtubeEmbed('https://www.youtube.com/embed/dQw4w9WgXcQ')).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'
    );
    expect(youtubeEmbed('bad-url')).toBeNull();

    const normalized = normalizeQuizQuestions([
      { questionType: 'pg', text: 'Q1', options: ['A', 'B'], correctOption: 5, points: 50 },
      { questionType: 'essay', text: 'Q2', answerKey: 'kunci', points: 50 },
      { questionType: 'pg', text: 'x', options: ['A'], points: 10 },
    ]);
    expect(normalized).toHaveLength(2);
    expect(normalized[0].correctOption).toBe(1);

    const incomplete = computeContentCompleteness({ course: {}, sessions: [], quiz: { questions: [] } });
    expect(incomplete.isComplete).toBe(false);
    expect(incomplete.missing.length).toBeGreaterThanOrEqual(4);

    const complete = computeContentCompleteness({
      course: { assigned_trainer_npk: '300001' },
      sessions: [
        { session_id: 1, title: 'Pretest', session_category: 'pretest', status: 'active', materials: [] },
        {
          session_id: 2,
          title: 'Modul 1',
          session_category: 'modul',
          status: 'active',
          materials: [{ material_id: 1 }],
        },
      ],
      moduleQuizzes: {
        1: { questions: [{ text: 'Q1', points: 100 }] },
      },
      quiz: { questions: [{ text: 'PT', points: 100 }] },
    });
    expect(complete.isComplete).toBe(true);
    expect(formatDateTimeId(null)).toBe('—');
    expect(formatDateId('2026-12-22T00:00:00Z').length).toBeGreaterThan(4);
  });

  // Verifies useCourseQuizActions hydrates quiz state and validates 100-point.
  it('useCourseQuizActions hydrates quiz state and validates 100-point', async () => {
    const setBusy = jest.fn();
    const load = jest.fn(async () => {});
    const { result } = renderHook(() =>
      useCourseQuizActions({
        detail: { course: { course_code: 'DX-01', title: 'Safety' } },
        setBusy,
        load,
      })
    );

    act(() => {
      result.current.hydrateQuizzes({
        moduleQuizzes: { 1: { title: 'Pretest' } },
        quiz: {
          title: 'Post Test',
          passing_score: 75,
          max_tab_violations: 3,
          status: 'published',
          questions: [{ question_type: 'pg', text: 'Q1', options: ['A', 'B'], correct_option: 0, points: 100 }],
        },
      });
    });
    expect(result.current.hasExistingQuiz).toBe(true);
    await act(async () => {
      await result.current.savePostTest();
    });
    expect(load).toHaveBeenCalled();
  });
});

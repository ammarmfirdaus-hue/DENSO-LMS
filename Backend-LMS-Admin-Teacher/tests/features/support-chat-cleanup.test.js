// Support chat cleanup tests: stale conversation deletion, deduplicated SSE events, and overlap prevention.

const mockQuery = jest.fn();
const mockPublish = jest.fn();

jest.mock('../../src/config/database', () => ({
  sql: { Int: 'Int' },
  pool: {
    request: () => ({
      input() {
        return this;
      },
      query: (...args) => mockQuery(...args),
    }),
  },
}));

jest.mock('../../src/services/events/support-chat-events', () => ({
  publishSupportChatEvent: (...args) => mockPublish(...args),
}));

const { cleanupInactiveSupportChats, startSupportChatCleanup } = require('../../src/services/support-chat-cleanup');

// Verifies the periodic cleanup service and its event emission behavior.
describe('services/support-chat-cleanup', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // Duplicate student IDs collapse to unique clears, and one SSE event fires per cleared conversation.
  test('deletes stale conversations and emits unique cleared SSE events', async () => {
    mockQuery.mockResolvedValueOnce({
      recordset: [{ student_id: 12 }, { student_id: 12 }, { student_id: 0 }, { student_id: 15 }],
    });

    const cleared = await cleanupInactiveSupportChats();
    expect(cleared).toEqual([12, 15]);
    expect(mockPublish).toHaveBeenCalledTimes(2);
    expect(mockPublish).toHaveBeenCalledWith({ type: 'cleared', student_id: 12 });
    expect(mockPublish).toHaveBeenCalledWith({ type: 'cleared', student_id: 15 });
  });

  // A running cleanup blocks overlapping runs, and the interval starts and stops without errors.
  test('prevents overlapping cleanup runs and starts/stops interval', async () => {
    jest.useFakeTimers();
    let releaseQuery;
    mockQuery.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          releaseQuery = resolve;
        })
    );

    const firstRun = cleanupInactiveSupportChats();
    const skippedRun = await cleanupInactiveSupportChats();
    expect(skippedRun).toEqual([]);
    releaseQuery({ recordset: [] });
    await firstRun;

    const spyErr = jest.spyOn(console, 'error').mockImplementation(() => {});
    mockQuery.mockRejectedValueOnce(new Error('DB temporarily down'));
    const stop = startSupportChatCleanup();
    await Promise.resolve();
    await Promise.resolve();
    stop();
    spyErr.mockRestore();
    jest.useRealTimers();
  });
});

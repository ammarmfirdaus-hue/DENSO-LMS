// Verifies forum replies render with the |__> tree connector style used on
// course detail session trees.
import React from 'react';
import { describe, it, expect, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react';

jest.mock('../../src/api/client', () => ({
  __esModule: true,
  API_BASE: 'http://localhost:3001/api/v1',
  default: { get: jest.fn(), post: jest.fn() },
}));

import ForumReplyBranch from '../../src/features/forum/components/ForumReplyBranch.jsx';
import ForumThreadRow from '../../src/features/forum/components/ForumThreadRow.jsx';

const thread = {
  thread_id: 9,
  title: 'Tanya LOTO',
  body: 'Bagaimana prosedur?',
  author_name: 'Raka Pratama',
  author_role: 'teacher',
  status: 'visible',
  likes_count: 0,
  replies_count: 2,
  created_at: '2026-12-22T10:00:00Z',
};

const detail = {
  replies: [
    {
      reply_id: 11,
      body: 'Pakai gembok merah',
      author_name: 'Hendra Wijaya',
      author_role: 'admin',
      likes_count: 1,
      created_at: '2026-12-22T11:00:00Z',
    },
    {
      reply_id: 12,
      body: 'Tambah kartu rambu',
      author_name: 'Hendra Wijaya',
      author_role: 'admin',
      likes_count: 0,
      created_at: '2026-12-22T11:05:00Z',
    },
  ],
};

describe('ForumReplyBranch connector', () => {
  it('renders vertical line, corner, and arrowhead when hasNext', () => {
    const { container } = render(
      <ForumReplyBranch hasNext>
        <div>Balasan</div>
      </ForumReplyBranch>
    );
    const spans = container.querySelectorAll('span[aria-hidden="true"]');
    expect(spans).toHaveLength(3); // vertical line + corner + arrowhead
    expect(container.innerHTML).toContain('border-l-2');
    expect(container.innerHTML).toContain('rounded-bl-lg');
    expect(container.innerHTML).toContain('border-l-[6px]');
  });

  it('omits the vertical line for the last reply', () => {
    const { container } = render(
      <ForumReplyBranch>
        <div>Balasan</div>
      </ForumReplyBranch>
    );
    const spans = container.querySelectorAll('span[aria-hidden="true"]');
    expect(spans).toHaveLength(2); // corner + arrowhead only
  });
});

describe('ForumThreadRow reply tree', () => {
  it('wraps every expanded reply in a tree branch connector', () => {
    render(
      <ForumThreadRow
        thread={thread}
        detail={detail}
        isExpanded
        sessionIsOpen
        canParticipate
        canModerate={false}
        busy={false}
        onToggleExpand={() => {}}
        onReply={async () => true}
        onLike={() => {}}
        onUpdateStatus={() => {}}
      />
    );
    expect(screen.getByText('Pakai gembok merah')).toBeTruthy();
    expect(screen.getByText('Tambah kartu rambu')).toBeTruthy();
    // One connector group per reply (corner + arrowhead minimum each).
    const connectors = document.querySelectorAll('.rounded-bl-lg');
    expect(connectors).toHaveLength(2);
  });
});

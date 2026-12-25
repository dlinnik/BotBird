import React, { useState } from 'react';
import { Button } from 'antd';
import type { ApprovalDto } from '../types';

interface ApprovalBoxProps {
  approval: ApprovalDto;
  onDecision: (decision: 'approve' | 'decline') => Promise<void>;
}

export const ApprovalBox: React.FC<ApprovalBoxProps> = ({ approval, onDecision }) => {
  const [busy, setBusy] = useState<'approve' | 'decline' | null>(null);

  const handle = async (decision: 'approve' | 'decline'): Promise<void> => {
    setBusy(decision);
    try {
      await onDecision(decision);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      style={{
        width: '100%',
        border: '1px solid #d9d9d9',
        borderRadius: 8,
        background: '#fafafa',
        padding: '12px 14px',
        marginBottom: 16,
      }}
    >
      <div style={{ fontSize: 13, fontWeight: 600, color: '#262626', marginBottom: 6 }}>
        Запрос разрешения на изменения
      </div>
      <div style={{ fontSize: 13, color: '#434343', lineHeight: 1.45, whiteSpace: 'pre-wrap' }}>
        {approval.summary}
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <Button
          type="primary"
          size="small"
          loading={busy === 'approve'}
          disabled={busy !== null}
          onClick={() => void handle('approve')}
        >
          Подтвердить
        </Button>
        <Button
          size="small"
          loading={busy === 'decline'}
          disabled={busy !== null}
          onClick={() => void handle('decline')}
        >
          Отклонить
        </Button>
      </div>
      <div style={{ fontSize: 12, color: '#8c8c8c', marginTop: 6, lineHeight: 1.4 }}>
        Без подтверждения изменения в проекте не выполняются.
      </div>
    </div>
  );
};

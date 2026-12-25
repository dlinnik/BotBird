import React from 'react';
import { Button, Layout } from 'antd';
import { CloseOutlined } from '@ant-design/icons';

const { Header } = Layout;

interface WidgetHeaderProps {
  onClose: () => void;
  aiMode: boolean;
  onToggleAiMode: () => void;
}

export const WidgetHeader: React.FC<WidgetHeaderProps> = ({
  onClose,
  aiMode,
  onToggleAiMode,
}) => {
  return (
    <Header
      style={{
        height: 48,
        lineHeight: '48px',
        padding: '0 16px',
        background: '#fff',
        borderBottom: '1px solid #f0f0f0',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
        <span style={{ fontWeight: 600, fontSize: 16 }}>Техподдержка</span>
        <span
          onDoubleClick={onToggleAiMode}
          title="AI-режим (двойной клик)"
          style={{
            fontSize: 11,
            letterSpacing: 0.4,
            color: aiMode ? '#1677ff' : '#bfbfbf',
            fontWeight: aiMode ? 600 : 400,
            userSelect: 'none',
            cursor: 'default',
          }}
        >
          AI
        </span>
      </div>
      <Button
        type="text"
        icon={<CloseOutlined />}
        onClick={onClose}
        aria-label="Закрыть чат"
      />
    </Header>
  );
};

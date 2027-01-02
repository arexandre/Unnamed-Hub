'use client';

import React from 'react';
import { ModuleGuard } from '@/components/shell/ModuleGuard';
import { InaraWorkspace, type InaraTabKey } from '@/components/inara/InaraWorkspace';

export function InaraView({ initialTab = 'overview' }: { initialTab?: InaraTabKey }) {
  return (
    <ModuleGuard moduleId="inara">
      <InaraWorkspace initialTab={initialTab} basePath="/inara" />
    </ModuleGuard>
  );
}

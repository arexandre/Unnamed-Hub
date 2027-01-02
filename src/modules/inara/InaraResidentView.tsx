'use client';

import React from 'react';
import { InaraWorkspace } from '@/components/inara/InaraWorkspace';

export function InaraResidentView() {
  return <InaraWorkspace initialTab="overview" isResident />;
}

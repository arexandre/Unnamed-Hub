'use client';

import React from 'react';
import { InaraWorkspace } from './InaraWorkspace';

export function InaraResidentView() {
  return <InaraWorkspace apiBase="/api/inara/morador" isResident />;
}

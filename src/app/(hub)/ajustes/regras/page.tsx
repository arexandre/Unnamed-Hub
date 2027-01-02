import React, { Suspense } from 'react';
import { SettingsRegrasView } from '@/components/settings/SettingsRegrasView';

export default function AjustesRegrasPage() {
  return (
    <Suspense fallback={null}>
      <SettingsRegrasView />
    </Suspense>
  );
}

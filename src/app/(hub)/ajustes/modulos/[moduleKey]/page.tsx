import React from 'react';
import { ModuleSettingsDetailView } from '@/components/settings/ModuleSettingsDetailView';

export default async function ModuleSettingsDetailPage({
  params,
}: {
  params: Promise<{ moduleKey: string }>;
}) {
  const { moduleKey } = await params;
  return <ModuleSettingsDetailView moduleKey={moduleKey} />;
}

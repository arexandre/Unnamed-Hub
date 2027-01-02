import { GoalsView } from '@/modules/goals/GoalsView';
import { ModuleGuard } from '@/components/shell/ModuleGuard';

export default function MetasPage() {
  return (
    <ModuleGuard moduleId="metas">
      <GoalsView />
    </ModuleGuard>
  );
}

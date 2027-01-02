import { CalendarView } from '@/components/calendar/CalendarView';
import { ModuleGuard } from '@/components/shell/ModuleGuard';

export default function CalendarioPage() {
  return (
    <ModuleGuard moduleId="calendario">
      <CalendarView />
    </ModuleGuard>
  );
}

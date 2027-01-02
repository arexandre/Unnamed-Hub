import React from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  Dumbbell,
  FlaskConical,
  Home,
  Layers,
  ListChecks,
  Play,
  ShieldAlert,
  Sparkles,
  Sun,
  Target,
  User,
  Users,
  Utensils,
  Wallet,
} from 'lucide-react';
import type { HubModuleIconKey } from '@/core/modules/registry';

export function ModuleIcon({
  id,
  size = 18,
}: {
  id: HubModuleIconKey;
  size?: number;
}) {
  const props = { size, strokeWidth: 1.75, 'aria-hidden': true as const };
  switch (id) {
    case 'companero':
      return <Utensils {...props} />;
    case 'academia':
      return <Dumbbell {...props} />;
    case 'leitura':
      return <BookOpen {...props} />;
    case 'avenca':
      return <CheckSquare {...props} />;
    case 'inara':
      return <Home {...props} />;
    case 'layers':
      return <Layers {...props} />;
    case 'financas':
      return <Wallet {...props} />;
    case 'metas':
      return <Target {...props} />;
    case 'calendario':
      return <CalendarDays {...props} />;
  }
}

export function ModuleSubIcon({
  iconKey,
  size = 18,
}: {
  iconKey: string;
  size?: number;
}) {
  const props = { size, strokeWidth: 1.75, 'aria-hidden': true as const };
  switch (iconKey) {
    case 'sun':
      return <Sun {...props} />;
    case 'flask':
      return <FlaskConical {...props} />;
    case 'list':
      return <ListChecks {...props} />;
    case 'shield_alert':
      return <ShieldAlert {...props} />;
    case 'user':
      return <User {...props} />;
    case 'bar_chart':
      return <BarChart3 {...props} />;
    case 'users':
      return <Users {...props} />;
    case 'play':
      return <Play {...props} />;
    case 'check':
      return <CheckCircle2 {...props} />;
    case 'activity':
      return <Activity {...props} />;
    default:
      return <Sparkles {...props} />;
  }
}

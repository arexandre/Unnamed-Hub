import React from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  Bot,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  ChefHat,
  Dumbbell,
  FlaskConical,
  Home,
  Layers,
  ListChecks,
  MessageSquare,
  Package,
  Play,
  Plus,
  ShieldAlert,
  ShoppingCart,
  Sparkles,
  StickyNote,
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
    case 'home':
      return <Home {...props} />;
    case 'shopping_cart':
      return <ShoppingCart {...props} />;
    case 'wallet':
      return <Wallet {...props} />;
    case 'sticky_note':
      return <StickyNote {...props} />;
    case 'bot':
      return <Bot {...props} />;
    case 'plus':
      return <Plus {...props} />;
    case 'package':
      return <Package {...props} />;
    case 'chef_hat':
      return <ChefHat {...props} />;
    case 'message_square':
      return <MessageSquare {...props} />;
    default:
      return <Sparkles {...props} />;
  }
}

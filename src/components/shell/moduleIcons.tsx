import React from 'react';
import {
  Activity,
  BarChart3,
  Bot,
  CheckCircle2,
  ChefHat,
  FlaskConical,
  Home,
  ListChecks,
  MessageSquare,
  Newspaper,
  Package,
  Play,
  Plus,
  Settings,
  ShieldAlert,
  ShoppingCart,
  Sparkles,
  StickyNote,
  Sun,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import {
  HUB_MODULE_MAP,
  type HubModuleIconKey,
  type HubModuleLogoKey,
} from '@/core/modules/registry';

/**
 * Authorial inline SVG brand logos per module.
 * Uses strictly `currentColor` (zero hardcoded hex values).
 */
export function ModuleBrandLogo({
  logoKey,
  size = 18,
  className,
}: {
  logoKey: HubModuleLogoKey;
  size?: number;
  className?: string;
}) {
  const baseProps = {
    viewBox: '0 0 24 24',
    width: size,
    height: size,
    className,
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.85,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
  };

  switch (logoKey) {
    case 'leaf_branch':
      return (
        <svg {...baseProps}>
          <path d="M5 19c1.5-5.5 5.5-10.5 14-14" />
          <path d="M19 5c-1.5 6-5 10.5-11.5 12" />
          <path d="M8.5 12.5c-.5-2.6 1-5 3.5-5.5" />
          <path d="M11.5 15.5c2.2.4 4.3-.6 5.2-2.6" />
        </svg>
      );
    case 'house_flame':
      return (
        <svg {...baseProps}>
          <path d="M3.5 10.8 12 4l8.5 6.8" />
          <path d="M6 9.5V19a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V9.5" />
          <path
            d="M12 17c1.6 0 2.6-1.1 2.6-2.5 0-1.2-.8-2.3-1.9-3.2-.1 1-.6 1.6-1.1 1.9-.2-.5-.4-.9-.4-1.3-.9.8-1.8 1.8-1.8 2.8 0 1.3 1 2.3 2.6 2.3Z"
            fill="currentColor"
            stroke="none"
          />
        </svg>
      );
    case 'open_book':
      return (
        <svg {...baseProps}>
          <path d="M3.5 6.2A2.2 2.2 0 0 1 5.7 4H10a2 2 0 0 1 2 2v13a1.8 1.8 0 0 0-1.8-1.5H4.5a1 1 0 0 1-1-1V6.2Z" />
          <path d="M20.5 6.2A2.2 2.2 0 0 0 18.3 4H14a2 2 0 0 0-2 2v13a1.8 1.8 0 0 1 1.8-1.5h5.7a1 1 0 0 0 1-1V6.2Z" />
          <path d="M16 4v5l1.4-1 1.4 1V4" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'dumbbell_bar':
      return (
        <svg {...baseProps}>
          <path d="M7.5 12h9" />
          <rect x="4" y="8" width="3" height="8" rx="1.2" fill="currentColor" stroke="none" />
          <rect x="17" y="8" width="3" height="8" rx="1.2" fill="currentColor" stroke="none" />
          <path d="M2.2 10v4" />
          <path d="M21.8 10v4" />
        </svg>
      );
    case 'utensils_spark':
      return (
        <svg {...baseProps}>
          <path d="M5.5 4v6.2a2.3 2.3 0 0 0 4.6 0V4" />
          <path d="M7.8 4v16" />
          <path d="M15.8 4c-1.8 1.6-2.4 4.2-1.8 6.8h2.6V20" />
          <path d="M19.5 4.2l.6 1.5 1.5.6-1.5.6-.6 1.5-.6-1.5-1.5-.6 1.5-.6.6-1.5Z" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'wallet_coin':
      return (
        <svg {...baseProps}>
          <rect x="3" y="6" width="18" height="13" rx="3" />
          <path d="M15 12.5h6" />
          <circle cx="15.5" cy="12.5" r="1.4" fill="currentColor" stroke="none" />
          <path d="M6.5 6V5a1.8 1.8 0 0 1 1.8-1.8h7.4A1.8 1.8 0 0 1 17.5 5v1" />
        </svg>
      );
    case 'layers_stack':
      return (
        <svg {...baseProps}>
          <path d="M12 4 3.5 8.5 12 13l8.5-4.5L12 4Z" fill="currentColor" fillOpacity="0.18" />
          <path d="M3.5 12.5 12 17l8.5-4.5" />
          <path d="M3.5 16.5 12 21l8.5-4.5" />
        </svg>
      );
    case 'target_star':
      return (
        <svg {...baseProps}>
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="12" cy="12" r="4.5" />
          <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'calendar_grid':
    default:
      return (
        <svg {...baseProps}>
          <rect x="3.5" y="5" width="17" height="15.5" rx="2.8" />
          <path d="M3.5 9.8h17" />
          <path d="M8 3v3.6M16 3v3.6" />
          <circle cx="9" cy="14.2" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="14.8" cy="14.2" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      );
  }
}

export function ModuleIcon({
  id,
  size = 18,
}: {
  id: HubModuleIconKey;
  size?: number;
}) {
  const entry = HUB_MODULE_MAP[id];
  return <ModuleBrandLogo logoKey={entry.logoIconKey} size={size} />;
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
    case 'newspaper':
      return <Newspaper {...props} />;
    case 'settings':
      return <Settings {...props} />;
    default:
      return <Sparkles {...props} />;
  }
}

import type { PendingFormItem } from './assessmentsEngine';
import { getProductPaoStatus } from './clinicalEngine';
import { evaluateEventPrep } from './clinicalTriage';
import type {
  AvencaProductFull,
  AvencaProfileState,
  AvencaSosCrisis,
  AvencaSubview,
} from './types';

export interface LabNotificationItem {
  id: string;
  guardian: 'Araci' | 'Jaci' | 'Araci & Jaci';
  severity: 'info' | 'warn' | 'alert';
  title: string;
  message: string;
  targetSubview: AvencaSubview;
  targetQuery?: Record<string, string>;
  read: boolean;
}

export function buildLabNotifications(
  profile: Pick<
    AvencaProfileState,
    'menstruates' | 'cyclePhase' | 'eventPrep' | 'readNotificationIds'
  >,
  products: readonly AvencaProductFull[],
  pendingForms: readonly PendingFormItem[],
  activeSos: AvencaSosCrisis | null,
  todaySp: string,
  options?: { enableLabAlerts?: boolean; enablePaoAlerts?: boolean }
): {
  allNotices: LabNotificationItem[];
  unreadNotices: LabNotificationItem[];
  unreadCount: number;
} {
  const enableLabAlerts = options?.enableLabAlerts !== false;
  const enablePaoAlerts = options?.enablePaoAlerts !== false;
  const readSet = new Set(profile.readNotificationIds ?? []);
  const allNotices: LabNotificationItem[] = [];

  const push = (item: Omit<LabNotificationItem, 'read'>) => {
    allNotices.push({
      ...item,
      read: readSet.has(item.id),
    });
  };

  if (!enableLabAlerts && !enablePaoAlerts) {
    return { allNotices: [], unreadNotices: [], unreadCount: 0 };
  }

  // 1. Active SOS
  if (enableLabAlerts && activeSos?.isActive) {
    push({
      id: `sos-active-${activeSos.id}`,
      guardian: 'Jaci',
      severity: 'alert',
      title: 'Modo Cuidado ativo',
      message: `${activeSos.reason}. Ativos fortes seguem pausados.`,
      targetSubview: 'sos',
    });
  }

  // 2. Event Prep countdown
  if (enableLabAlerts) {
    const ev = evaluateEventPrep(profile.eventPrep, todaySp);
    if (ev.active && ev.daysUntil !== null && ev.daysUntil >= 0 && ev.daysUntil <= 14) {
      push({
        id: `event-${ev.eventDate}-${ev.daysUntil <= 5 ? 'shield' : 'prep'}`,
        guardian: 'Araci & Jaci',
        severity: ev.clinicalShieldActive ? 'warn' : 'info',
        title: ev.clinicalShieldActive
          ? `Reta final (${ev.daysUntil}d): ${ev.eventTitle}`
          : `Evento em ${ev.daysUntil}d: ${ev.eventTitle}`,
        message: ev.clinicalShieldActive
          ? 'Ácidos e ativos fortes pausados automaticamente até passar o evento.'
          : 'Mantenha hidratação e FPS para chegar com a pele estável.',
        targetSubview: 'sos',
      });
    }
  }

  // 3. PAO expired / expiring <= 25d / oxidation
  if (enablePaoAlerts) {
    for (const prod of products) {
      if (prod.status === 'archived' || prod.quarantined) continue;
      const pao = getProductPaoStatus(
        prod.openedAt,
        prod.paoMonths,
        [...prod.keyActives, prod.activeIngredient],
        todaySp
      );
      if (pao.status === 'expired') {
        push({
          id: `pao-exp-${prod.id}`,
          guardian: 'Araci',
          severity: 'alert',
          title: `Validade após aberto vencida: ${prod.name}`,
          message: 'Considere renovar este item na Bancada.',
          targetSubview: 'bancada',
        });
      } else if (pao.status === 'expiring_soon' || pao.oxidationAlert) {
        push({
          id: `pao-warn-${prod.id}`,
          guardian: 'Araci',
          severity: 'warn',
          title: pao.oxidationAlert
            ? `Atenção à oxidação: ${prod.name}`
            : `Validade após aberto em ${pao.daysRemaining}d: ${prod.name}`,
          message:
            pao.oxidationReason ??
            `Faltam ${pao.daysRemaining} dia(s) para completar ${prod.paoMonths} meses após aberto.`,
          targetSubview: 'bancada',
        });
      }
    }
  }

  // 4. Pending clinical assessments
  if (enableLabAlerts) {
    for (const form of pendingForms) {
      push({
        id: `form-${form.kind}-${todaySp.slice(0, 7)}`,
        guardian: 'Araci & Jaci',
        severity: 'info',
        title: `Pendente: ${form.title}`,
        message: form.reason,
        targetSubview: 'perfil',
        targetQuery: { openForm: form.kind },
      });
    }

    // 5. Predictive 28d cycle window ONLY if menstruates === true
    if (profile.menstruates === true && profile.cyclePhase === 'lutea') {
      push({
        id: `cycle-lutea-${todaySp.slice(0, 7)}`,
        guardian: 'Jaci',
        severity: 'info',
        title: 'Janela Pré-Menstrual (Fase Lútea)',
        message:
          'Oscilação de progesterona pode aumentar oleosidade e sensibilidade na Zona T/queixo. Evite esfoliações extras.',
        targetSubview: 'perfil',
      });
    }
  }

  const unreadNotices = allNotices.filter((n) => !n.read);
  return {
    allNotices,
    unreadNotices,
    unreadCount: unreadNotices.length,
  };
}

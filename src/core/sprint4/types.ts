import type { LogicalDate } from '../types';
import type {
  AvencaAdherenceDay,
  AvencaBottleStyle,
  AvencaBottleTone,
  AvencaProductCategory,
  AvencaProductStatus,
  AvencaShift,
} from './avenca';

export interface D1AvencaProduct {
  id: string;
  userId: string;
  name: string;
  brand: string;
  category: AvencaProductCategory;
  bottleStyle: AvencaBottleStyle;
  bottleTone: AvencaBottleTone;
  status: AvencaProductStatus;
  openedAt: string | null;
  expiresAt: string | null;
  restockCount: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface D1AvencaStep {
  id: string;
  userId: string;
  productId: string;
  productName: string;
  productBrand: string;
  productCategory: AvencaProductCategory;
  bottleStyle: AvencaBottleStyle;
  bottleTone: AvencaBottleTone;
  productStatus: AvencaProductStatus;
  shift: AvencaShift;
  stepOrder: number;
  daysOfWeek: number[];
  waitSeconds: number;
  instruction: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface D1AvencaLog {
  id: string;
  businessDate: LogicalDate;
  shift: AvencaShift;
  completedStepIds: string[];
  notes: string;
  habitEventId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AvencaOverviewResponse {
  ok: true;
  logicalToday: LogicalDate;
  currentShift: AvencaShift;
  todayWeekday: number;
  products: D1AvencaProduct[];
  steps: D1AvencaStep[];
  logs: D1AvencaLog[];
  todayLogs: {
    manha: D1AvencaLog | null;
    noite: D1AvencaLog | null;
  };
  adherence30: AvencaAdherenceDay[];
}

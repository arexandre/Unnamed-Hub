import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import {
  buildAvencaAdherenceGrid,
  detectAvencaShift,
  getLogicalWeekday,
  parseDaysOfWeek,
  type AvencaBottleStyle,
  type AvencaBottleTone,
  type AvencaProductCategory,
  type AvencaProductStatus,
  type AvencaShift,
} from '@/core/sprint4/avenca';
import type { D1AvencaLog, D1AvencaProduct, D1AvencaStep } from '@/core/sprint4/types';
import { getLogicalDate } from '@/core/time';

export const dynamic = 'force-dynamic';

interface ProductRow {
  id: string;
  user_id: string;
  name: string;
  brand: string;
  category: AvencaProductCategory;
  bottle_style: AvencaBottleStyle;
  bottle_tone: AvencaBottleTone;
  status: AvencaProductStatus;
  opened_at: string | null;
  expires_at: string | null;
  restock_count: number;
  notes: string;
  created_at: string;
  updated_at: string;
}

interface StepRow {
  id: string;
  user_id: string;
  product_id: string;
  product_name: string;
  product_brand: string;
  product_category: AvencaProductCategory;
  bottle_style: AvencaBottleStyle;
  bottle_tone: AvencaBottleTone;
  product_status: AvencaProductStatus;
  shift: AvencaShift;
  step_order: number;
  days_of_week_json: string;
  wait_seconds: number;
  instruction: string;
  is_active: number;
  created_at: string;
  updated_at: string;
}

interface LogRow {
  id: string;
  business_date: string;
  shift: AvencaShift;
  completed_step_ids_json: string;
  notes: string;
  habit_event_id: string | null;
  created_at: string;
  updated_at: string;
}

function mapProduct(r: ProductRow): D1AvencaProduct {
  return {
    id: r.id,
    userId: r.user_id,
    name: r.name,
    brand: r.brand ?? '',
    category: r.category,
    bottleStyle: r.bottle_style,
    bottleTone: r.bottle_tone,
    status: r.status,
    openedAt: r.opened_at,
    expiresAt: r.expires_at,
    restockCount: Number(r.restock_count ?? 0),
    notes: r.notes ?? '',
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapStep(r: StepRow): D1AvencaStep {
  return {
    id: r.id,
    userId: r.user_id,
    productId: r.product_id,
    productName: r.product_name,
    productBrand: r.product_brand ?? '',
    productCategory: r.product_category,
    bottleStyle: r.bottle_style,
    bottleTone: r.bottle_tone,
    productStatus: r.product_status,
    shift: r.shift,
    stepOrder: Number(r.step_order ?? 0),
    daysOfWeek: parseDaysOfWeek(r.days_of_week_json),
    waitSeconds: Number(r.wait_seconds ?? 0),
    instruction: r.instruction ?? '',
    isActive: r.is_active === 1,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapLog(r: LogRow): D1AvencaLog {
  let completedStepIds: string[] = [];
  try {
    const parsed = JSON.parse(r.completed_step_ids_json);
    if (Array.isArray(parsed)) {
      completedStepIds = parsed.filter((id): id is string => typeof id === 'string');
    }
  } catch {
    completedStepIds = [];
  }
  return {
    id: r.id,
    businessDate: r.business_date,
    shift: r.shift,
    completedStepIds,
    notes: r.notes ?? '',
    habitEventId: r.habit_event_id,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  const logicalToday = getLogicalDate(new Date());
  const currentShift = detectAvencaShift(new Date());
  const todayWeekday = getLogicalWeekday(logicalToday);

  const [productsRes, stepsRes, logsRes] = await Promise.all([
    db
      .prepare(
        `SELECT * FROM avenca_products
          WHERE user_id = ?
          ORDER BY
            CASE status WHEN 'active' THEN 0 WHEN 'low' THEN 1 ELSE 2 END,
            name ASC`
      )
      .bind(user.id)
      .all<ProductRow>(),
    db
      .prepare(
        `SELECT s.id, s.user_id, s.product_id, s.shift, s.step_order, s.days_of_week_json,
                s.wait_seconds, s.instruction, s.is_active, s.created_at, s.updated_at,
                p.name AS product_name, p.brand AS product_brand, p.category AS product_category,
                p.bottle_style, p.bottle_tone, p.status AS product_status
           FROM avenca_routine_steps s
           INNER JOIN avenca_products p ON p.id = s.product_id AND p.user_id = s.user_id
          WHERE s.user_id = ? AND p.status != 'archived'
          ORDER BY s.shift ASC, s.step_order ASC, s.created_at ASC`
      )
      .bind(user.id)
      .all<StepRow>(),
    db
      .prepare(
        `SELECT id, business_date, shift, completed_step_ids_json, notes, habit_event_id, created_at, updated_at
           FROM avenca_logs
          WHERE user_id = ? AND deleted_at IS NULL
          ORDER BY business_date DESC, created_at DESC
          LIMIT 90`
      )
      .bind(user.id)
      .all<LogRow>(),
  ]);

  const products = (productsRes.results ?? []).map(mapProduct);
  const steps = (stepsRes.results ?? []).map(mapStep);
  const logs = (logsRes.results ?? []).map(mapLog);

  const todayManha =
    logs.find((l) => l.businessDate === logicalToday && l.shift === 'manha') ?? null;
  const todayNoite =
    logs.find((l) => l.businessDate === logicalToday && l.shift === 'noite') ?? null;

  const adherence30 = buildAvencaAdherenceGrid(
    logs.map((l) => ({ businessDate: l.businessDate, shift: l.shift })),
    logicalToday,
    30
  );

  return NextResponse.json({
    ok: true,
    logicalToday,
    currentShift,
    todayWeekday,
    products,
    steps,
    logs,
    todayLogs: {
      manha: todayManha,
      noite: todayNoite,
    },
    adherence30,
  });
}

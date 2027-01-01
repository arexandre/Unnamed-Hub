import { NextResponse } from 'next/server';
import {
  DEFAULT_APPEARANCE,
  normalizeAppearance,
  type UserAppearance,
} from '@/core/appearance/presets';
import { requireAuth } from '@/core/auth/serverAuth';

export const dynamic = 'force-dynamic';

interface AppearanceRow {
  user_id: string;
  greeting_name: string;
  greeting_enabled: number;
  brand_icon: string;
  palette_preset: string;
  custom_colors_json: string;
  display_font: string;
  body_font: string;
  updated_at: string;
}

export async function GET(request: Request) {
  const auth = await requireAuth(request, { allowRestricted: true });
  if (!auth.ok) return auth.response;

  const row = await auth.db
    .prepare(
      `SELECT user_id, greeting_name, greeting_enabled, brand_icon, palette_preset,
              custom_colors_json, display_font, body_font, updated_at
         FROM user_appearance
        WHERE user_id = ?`
    )
    .bind(auth.user.id)
    .first<AppearanceRow>();

  const appearance: UserAppearance = row ? normalizeAppearance(row) : { ...DEFAULT_APPEARANCE };
  return NextResponse.json({ ok: true, appearance });
}

export async function PATCH(request: Request) {
  const auth = await requireAuth(request, { allowRestricted: true });
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const normalized = normalizeAppearance(body);
  const nowIso = new Date().toISOString();

  await auth.db
    .prepare(
      `INSERT INTO user_appearance
         (user_id, greeting_name, greeting_enabled, brand_icon, palette_preset,
          custom_colors_json, display_font, body_font, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         greeting_name = excluded.greeting_name,
         greeting_enabled = excluded.greeting_enabled,
         brand_icon = excluded.brand_icon,
         palette_preset = excluded.palette_preset,
         custom_colors_json = excluded.custom_colors_json,
         display_font = excluded.display_font,
         body_font = excluded.body_font,
         updated_at = excluded.updated_at`
    )
    .bind(
      auth.user.id,
      normalized.greetingName,
      normalized.greetingEnabled ? 1 : 0,
      normalized.brandIcon,
      normalized.palettePreset,
      JSON.stringify(normalized.customColors),
      normalized.displayFont,
      normalized.bodyFont,
      nowIso
    )
    .run();

  return NextResponse.json({ ok: true, appearance: normalized });
}

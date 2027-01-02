import { NextResponse } from 'next/server';
import {
  ADMIN_ACCOUNT_RESTRICTED_CODE,
  ADMIN_ACCOUNT_RESTRICTED_MESSAGE,
  canAccessInaraFullApi,
  canAccessInaraResidentApi,
} from '../auth/permissions';
import { requireAuth, type RequireAuthResult } from '../auth/serverAuth';
import {
  isModuleAllowedForUser,
  MODULE_DISABLED_BY_ADMIN_CODE,
  MODULE_DISABLED_BY_ADMIN_MESSAGE,
} from '../auth/policies';
import { loadUserAllowedModules } from './policiesService';
import {
  clearCheckedShoppingItemsRecord,
  createInaraNoteRecord,
  createInaraTaskRecord,
  createShoppingItemRecord,
  deleteShoppingItemRecord,
  getInaraOverview,
  softDeleteInaraNoteRecord,
  softDeleteInaraTaskRecord,
  updateInaraNoteRecord,
  updateInaraTaskRecord,
  updateShoppingItemRecord,
} from './inaraService';

export type InaraApiMode = 'full' | 'resident';

async function authorize(request: Request, mode: InaraApiMode): Promise<RequireAuthResult> {
  const auth = await requireAuth(request, { allowRestricted: mode === 'resident' });
  if (!auth.ok) return auth;
  if (auth.user.role === 'admin') {
    return {
      ok: false,
      response: NextResponse.json(
        {
          ok: false,
          error: ADMIN_ACCOUNT_RESTRICTED_MESSAGE,
          code: ADMIN_ACCOUNT_RESTRICTED_CODE,
        },
        { status: 403 }
      ),
    };
  }
  const allowed =
    mode === 'resident'
      ? canAccessInaraResidentApi(auth.user)
      : canAccessInaraFullApi(auth.user);
  if (!allowed) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: 'Acesso não autorizado ao módulo da casa.' },
        { status: 403 }
      ),
    };
  }
  if (mode === 'full') {
    const allowedModules = await loadUserAllowedModules(auth.db, auth.user.id);
    if (!isModuleAllowedForUser(allowedModules, 'inara')) {
      return {
        ok: false,
        response: NextResponse.json(
          {
            ok: false,
            error: MODULE_DISABLED_BY_ADMIN_MESSAGE,
            code: MODULE_DISABLED_BY_ADMIN_CODE,
          },
          { status: 403 }
        ),
      };
    }
  }
  return auth;
}

async function readJsonBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    return (await request.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function handleInaraOverviewGet(request: Request, mode: InaraApiMode) {
  const auth = await authorize(request, mode);
  if (!auth.ok) return auth.response;
  const overview = await getInaraOverview(auth.db, auth.user);
  return NextResponse.json(overview);
}

export async function handleInaraTaskPost(request: Request, mode: InaraApiMode) {
  const auth = await authorize(request, mode);
  if (!auth.ok) return auth.response;
  const body = await readJsonBody(request);
  if (!body) return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  const result = await createInaraTaskRecord(auth.db, auth.user, body);
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
  }
  return NextResponse.json({ ok: true, task: result.task }, { status: 201 });
}

export async function handleInaraTaskPatch(
  request: Request,
  id: string,
  mode: InaraApiMode
) {
  const auth = await authorize(request, mode);
  if (!auth.ok) return auth.response;
  const body = await readJsonBody(request);
  if (!body) return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  const result = await updateInaraTaskRecord(auth.db, auth.user, id, body);
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
  }
  return NextResponse.json({
    ok: true,
    task: result.task,
    spawnedTask: result.spawnedTask,
    eventId: result.eventId,
    clientEventId: result.clientEventId,
  });
}

export async function handleInaraTaskDelete(
  request: Request,
  id: string,
  mode: InaraApiMode
) {
  const auth = await authorize(request, mode);
  if (!auth.ok) return auth.response;
  const ok = await softDeleteInaraTaskRecord(auth.db, id);
  if (!ok) {
    return NextResponse.json({ ok: false, error: 'Tarefa não encontrada.' }, { status: 404 });
  }
  return NextResponse.json({ ok: true, id });
}

export async function handleShoppingPost(request: Request, mode: InaraApiMode) {
  const auth = await authorize(request, mode);
  if (!auth.ok) return auth.response;
  const body = await readJsonBody(request);
  if (!body) return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });

  if (typeof body.quickLine === 'string' && body.quickLine.trim()) {
    const { parseQuickShoppingInput } = await import('../inara/quickShopping');
    const { addItemsToShoppingNoDuplicate } = await import('../inara/pantryRecipesRepo');
    const catalogRes = await auth.db
      .prepare(
        `SELECT name, shopping_category, default_unit
           FROM catalog_shopping_staples
          LIMIT 300`
      )
      .all<{ name: string; shopping_category: string; default_unit: string }>()
      .catch(() => ({ results: [] }));
    const parsed = parseQuickShoppingInput(
      body.quickLine,
      (catalogRes.results ?? []).map((r) => ({
        name: r.name,
        shoppingCategory: r.shopping_category,
        defaultUnit: r.default_unit,
      }))
    );
    if (parsed.length === 0) {
      return NextResponse.json({ ok: false, error: 'Informe ao menos um item.' }, { status: 400 });
    }
    const res = await addItemsToShoppingNoDuplicate(
      auth.db,
      auth.user.id,
      parsed.map((item) => ({
        name: item.name,
        category: item.category,
        quantity: item.quantity,
        urgency: 'Normal',
      }))
    );
    return NextResponse.json(
      {
        ok: true,
        addedCount: res.addedNames.length,
        addedNames: res.addedNames,
        skippedCount: res.skippedNames.length,
      },
      { status: 201 }
    );
  }

  const result = await createShoppingItemRecord(auth.db, auth.user, body);
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
  }
  return NextResponse.json({ ok: true, item: result.item }, { status: 201 });
}

export async function handleShoppingPatch(
  request: Request,
  id: string,
  mode: InaraApiMode
) {
  const auth = await authorize(request, mode);
  if (!auth.ok) return auth.response;
  const body = await readJsonBody(request);
  if (!body) return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  const result = await updateShoppingItemRecord(auth.db, auth.user, id, body);
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
  }
  return NextResponse.json({ ok: true, item: result.item });
}

export async function handleShoppingDelete(
  request: Request,
  id: string,
  mode: InaraApiMode
) {
  const auth = await authorize(request, mode);
  if (!auth.ok) return auth.response;
  const ok = await deleteShoppingItemRecord(auth.db, id);
  if (!ok) {
    return NextResponse.json({ ok: false, error: 'Item não encontrado.' }, { status: 404 });
  }
  return NextResponse.json({ ok: true, id });
}

export async function handleShoppingClearChecked(request: Request, mode: InaraApiMode) {
  const auth = await authorize(request, mode);
  if (!auth.ok) return auth.response;
  const summary = await clearCheckedShoppingItemsRecord(auth.db);
  return NextResponse.json({ ok: true, ...summary });
}

export async function handleNotePost(request: Request, mode: InaraApiMode) {
  const auth = await authorize(request, mode);
  if (!auth.ok) return auth.response;
  const body = await readJsonBody(request);
  if (!body) return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  const result = await createInaraNoteRecord(auth.db, auth.user, body);
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
  }
  return NextResponse.json({ ok: true, note: result.note }, { status: 201 });
}

export async function handleNotePatch(
  request: Request,
  id: string,
  mode: InaraApiMode
) {
  const auth = await authorize(request, mode);
  if (!auth.ok) return auth.response;
  const body = await readJsonBody(request);
  if (!body) return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  const result = await updateInaraNoteRecord(auth.db, id, body);
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
  }
  return NextResponse.json({ ok: true, note: result.note });
}

export async function handleNoteDelete(
  request: Request,
  id: string,
  mode: InaraApiMode
) {
  const auth = await authorize(request, mode);
  if (!auth.ok) return auth.response;
  const ok = await softDeleteInaraNoteRecord(auth.db, id);
  if (!ok) {
    return NextResponse.json({ ok: false, error: 'Recado não encontrado.' }, { status: 404 });
  }
  return NextResponse.json({ ok: true, id });
}

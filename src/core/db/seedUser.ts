import { createId } from '../id';
import { computeNextRunAt } from '../cron/schedule';
import { DEFAULT_TIME_WINDOW_TEMPLATES } from '../timeWindows';
import type { D1Database } from './d1';

const DEFAULT_MEMORY_DOCS = [
  {
    sectorKey: 'core_perfil',
    title: 'Perfil Central',
    toneOverride: 'Direto, objetivo e sem rodeios.',
    contentMd: '# Perfil Central\n\n- Foco atual: consistência diária sem sobrecarga.\n- Virada lógica do dia: 04:00 (America/Sao_Paulo).\n',
  },
  {
    sectorKey: 'setor_saude_treino',
    title: 'Saúde e Treino',
    toneOverride: 'Prático e encorajador com moderação.',
    contentMd: '# Saúde e Treino\n\n- Priorizar treinos sustentáveis e atenção à saciedade (1–4).\n',
  },
  {
    sectorKey: 'setor_avenca',
    title: 'Avenca (Rotinas)',
    toneOverride: 'Conciso em lista.',
    contentMd: '# Avenca\n\n- Turnos principais: Manhã e Noite.\n',
  },
  {
    sectorKey: 'setor_inara',
    title: 'Inara (Casa)',
    toneOverride: 'Claro e organizado.',
    contentMd: '# Inara\n\n- Coordenar tarefas domésticas sem ruído.\n',
  },
  {
    sectorKey: 'setor_layers',
    title: 'Layers (Estudos)',
    toneOverride: 'Técnico e estruturado.',
    contentMd: '# Layers\n\n- Acompanhamento de aulas e sessões de estudo.\n',
  },
  {
    sectorKey: 'setor_metas',
    title: 'Metas e Ano',
    toneOverride: 'Estratégico e realista.',
    contentMd: '# Metas\n\n- Equilibrar frequência semanal com marcos trimestrais.\n',
  },
];

export async function ensureUserSeeded(db: D1Database, userId: string): Promise<void> {
  const now = new Date();
  const nowIso = now.toISOString();

  // 1) Time windows
  const twCount = await db
    .prepare('SELECT COUNT(*) as total FROM time_windows WHERE user_id = ?')
    .bind(userId)
    .first<{ total: number }>();

  if ((twCount?.total ?? 0) === 0) {
    for (const tpl of DEFAULT_TIME_WINDOW_TEMPLATES) {
      await db
        .prepare(
          `INSERT INTO time_windows
             (id, user_id, name, start_hhmm, end_hhmm, module_ids_json, sort_order, is_active, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
        )
        .bind(
          createId('tw'),
          userId,
          tpl.name,
          tpl.startHhmm,
          tpl.endHhmm,
          JSON.stringify(tpl.moduleIds),
          tpl.sortOrder,
          nowIso,
          nowIso
        )
        .run();
    }
  }

  // 2) AI memory docs (.md per sector)
  const memCount = await db
    .prepare('SELECT COUNT(*) as total FROM ai_memory_docs WHERE user_id = ?')
    .bind(userId)
    .first<{ total: number }>();

  if ((memCount?.total ?? 0) === 0) {
    for (const doc of DEFAULT_MEMORY_DOCS) {
      await db
        .prepare(
          `INSERT OR IGNORE INTO ai_memory_docs
             (id, user_id, sector_key, title, tone_override, content_md, version, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
        )
        .bind(createId('mem'), userId, doc.sectorKey, doc.title, doc.toneOverride, doc.contentMd, nowIso)
        .run();
    }
  }

  // 3) AI scheduled jobs
  const jobCount = await db
    .prepare('SELECT COUNT(*) as total FROM ai_scheduled_jobs WHERE user_id = ?')
    .bind(userId)
    .first<{ total: number }>();

  if ((jobCount?.total ?? 0) === 0) {
    const defaultJobs = [
      {
        name: 'Resumo noturno',
        actionType: 'nightly_digest',
        hhmm: '22:30',
        days: [0, 1, 2, 3, 4, 5, 6],
        triggerOnAll: 0,
      },
      {
        name: 'Revisão semanal',
        actionType: 'weekly_review',
        hhmm: '19:00',
        days: [0],
        triggerOnAll: 0,
      },
      {
        name: 'Checagem de conquistas',
        actionType: 'auto_achievements_check',
        hhmm: '23:00',
        days: [0, 1, 2, 3, 4, 5, 6],
        triggerOnAll: 1,
      },
    ];
    for (const job of defaultJobs) {
      await db
        .prepare(
          `INSERT INTO ai_scheduled_jobs
             (id, user_id, name, action_type, schedule_hhmm, days_of_week_json, enabled, trigger_on_all_completed, last_run_at, next_run_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 1, ?, NULL, ?, ?, ?)`
        )
        .bind(
          createId('job'),
          userId,
          job.name,
          job.actionType,
          job.hhmm,
          JSON.stringify(job.days),
          job.triggerOnAll,
          computeNextRunAt(job.hhmm, job.days, now),
          nowIso,
          nowIso
        )
        .run();
    }
  }

  // 4) Initial pending suggestions (sample rows so UI actions work right away while AI is dormant)
  const sugCount = await db
    .prepare('SELECT COUNT(*) as total FROM ai_suggestions WHERE user_id = ?')
    .bind(userId)
    .first<{ total: number }>();

  if ((sugCount?.total ?? 0) === 0) {
    const initialSuggestions = [
      {
        type: 'mission',
        title: 'Consolidar janela da manhã por 3 dias',
        description: 'Fazer check-in de pelo menos 2 módulos na janela Manhã antes das 12:00.',
      },
      {
        type: 'achievement',
        title: 'Leitura constante na semana',
        description: 'Registrar sessão de leitura em 5 dias distintos na mesma semana lógica.',
      },
    ];
    for (const s of initialSuggestions) {
      await db
        .prepare(
          `INSERT INTO ai_suggestions
             (id, user_id, suggestion_type, title, description, payload_json, status, created_at, resolved_at)
           VALUES (?, ?, ?, ?, ?, '{}', 'pending', ?, NULL)`
        )
        .bind(createId('sug'), userId, s.type, s.title, s.description, nowIso)
        .run();
    }
  }
}

'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CalendarDays,
  Check,
  Droplets,
  Dumbbell,
  Heart,
  Home,
  Leaf,
  Pencil,
  Pill,
  Plus,
  Sparkles,
  Sun,
  Trash2,
  Utensils,
  Wallet,
  Zap,
} from 'lucide-react';
import {
  addQuickShortcut,
  EVENT_CAPABLE_MODULES,
  MODULE_ACTION_CATALOG,
  moveQuickShortcut,
  QUICK_SHORTCUT_ICONS,
  removeQuickShortcut,
  updateQuickShortcut,
  type HomeQuickShortcut,
  type QuickShortcutIconKey,
  type QuickShortcutKind,
  type QuickShortcutModuleActionId,
} from '@/core/home/quickShortcuts';
import { HUB_MODULE_MAP, type HubModuleKey } from '@/core/modules/registry';
import { useSession } from '@/core/SessionProvider';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { Sheet } from '@/components/ui/Sheet';
import styles from './QuickShortcutsSheet.module.scss';

export function ShortcutIcon({
  iconKey,
  size = 16,
}: {
  iconKey: QuickShortcutIconKey;
  size?: number;
}) {
  const props = { size, strokeWidth: 1.8, 'aria-hidden': true as const };
  switch (iconKey) {
    case 'pill':
      return <Pill {...props} />;
    case 'droplets':
      return <Droplets {...props} />;
    case 'book':
      return <BookOpen {...props} />;
    case 'leaf':
      return <Leaf {...props} />;
    case 'home':
      return <Home {...props} />;
    case 'wallet':
      return <Wallet {...props} />;
    case 'calendar':
      return <CalendarDays {...props} />;
    case 'dumbbell':
      return <Dumbbell {...props} />;
    case 'utensils':
      return <Utensils {...props} />;
    case 'heart':
      return <Heart {...props} />;
    case 'sun':
      return <Sun {...props} />;
    case 'zap':
      return <Zap {...props} />;
    case 'check':
      return <Check {...props} />;
    case 'sparkles':
    default:
      return <Sparkles {...props} />;
  }
}

export interface QuickShortcutsSheetProps {
  open: boolean;
  onClose: () => void;
  shortcuts: HomeQuickShortcut[];
  onSave: (next: HomeQuickShortcut[]) => Promise<{ ok: boolean; error?: string }>;
}

export function QuickShortcutsSheet({
  open,
  onClose,
  shortcuts,
  onSave,
}: QuickShortcutsSheetProps) {
  const { authUser, isModuleAllowed } = useSession();

  const [mode, setMode] = useState<'list' | 'form'>('list');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [kind, setKind] = useState<QuickShortcutKind>('custom_habit');
  const [actionId, setActionId] = useState<QuickShortcutModuleActionId>('water_250');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [iconKey, setIconKey] = useState<QuickShortcutIconKey>('sparkles');
  const [moduleKey, setModuleKey] = useState<HubModuleKey>('companero');
  const [points, setPoints] = useState('1');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const availableActions = useMemo(
    () =>
      MODULE_ACTION_CATALOG.filter((act) => {
        if (!isModuleAllowed(act.moduleKey)) return false;
        if (act.requiresHousehold && !authUser?.inHousehold) return false;
        return true;
      }),
    [authUser?.inHousehold, isModuleAllowed]
  );

  const availableEventModules = useMemo(
    () =>
      EVENT_CAPABLE_MODULES.filter((k) => {
        if (!isModuleAllowed(k)) return false;
        if (k === 'inara' && !authUser?.inHousehold) return false;
        return true;
      }),
    [authUser?.inHousehold, isModuleAllowed]
  );

  function resetForm() {
    setEditingId(null);
    setKind('custom_habit');
    setActionId(availableActions[0]?.actionId ?? 'water_250');
    setTitle('');
    setSubtitle('');
    setIconKey('sparkles');
    setModuleKey(availableEventModules[0] ?? 'companero');
    setPoints('1');
    setError('');
  }

  function openNew() {
    resetForm();
    setMode('form');
  }

  function openEdit(sc: HomeQuickShortcut) {
    setEditingId(sc.id);
    setKind(sc.kind);
    setActionId(sc.actionId ?? (availableActions[0]?.actionId ?? 'water_250'));
    setTitle(sc.title);
    setSubtitle(sc.subtitle ?? '');
    setIconKey(sc.iconKey);
    setModuleKey(sc.moduleKey);
    setPoints(String(sc.points ?? 1));
    setError('');
    setMode('form');
  }

  async function persist(next: HomeQuickShortcut[]) {
    setSaving(true);
    setError('');
    const res = await onSave(next);
    setSaving(false);
    if (!res.ok) {
      setError(res.error ?? 'Não foi possível salvar os atalhos.');
      return false;
    }
    return true;
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;

    let draft: HomeQuickShortcut;
    if (kind === 'module_action') {
      const actionMeta =
        MODULE_ACTION_CATALOG.find((a) => a.actionId === actionId) ?? MODULE_ACTION_CATALOG[0];
      draft = {
        id: editingId ?? `sc_mod_${actionMeta.actionId}_${Date.now()}`,
        kind: 'module_action',
        actionId: actionMeta.actionId,
        title: title.trim() || actionMeta.label,
        subtitle: subtitle.trim() || actionMeta.defaultSubtitle,
        iconKey: actionMeta.iconKey,
        moduleKey: actionMeta.moduleKey,
        points: 1,
      };
    } else {
      const cleanTitle = title.trim();
      if (!cleanTitle) {
        setError('Informe um título para o atalho.');
        return;
      }
      draft = {
        id: editingId ?? `sc_custom_${Date.now()}`,
        kind: 'custom_habit',
        title: cleanTitle,
        subtitle: subtitle.trim() || undefined,
        iconKey,
        moduleKey,
        points: Math.max(0, Math.min(5, Number(points) || 0)),
      };
    }

    const nextList = editingId
      ? updateQuickShortcut(shortcuts, editingId, draft)
      : addQuickShortcut(shortcuts, draft);

    const ok = await persist(nextList);
    if (ok) {
      resetForm();
      setMode('list');
    }
  }

  return (
    <Sheet
      open={open}
      onClose={() => {
        setMode('list');
        setError('');
        onClose();
      }}
      title={
        mode === 'form'
          ? editingId
            ? 'Editar atalho'
            : 'Novo atalho rápido'
          : 'Personalizar atalhos'
      }
    >
      <div className={styles.wrap}>
        {error ? <p className={styles.error}>{error}</p> : null}

        {mode === 'list' ? (
          <>
            <p className={styles.hint}>
              Escolha quais botões aparecem no Acesso rápido da sua Home. Você pode editar,
              reordenar ou remover qualquer item — incluindo os padrões iniciais.
            </p>

            {shortcuts.length === 0 ? (
              <div className={styles.empty}>
                Nenhum atalho na Home. Adicione um atalho abaixo quando quiser.
              </div>
            ) : (
              <div className={styles.list}>
                {shortcuts.map((sc, idx) => {
                  const modMeta = HUB_MODULE_MAP[sc.moduleKey];
                  return (
                    <div key={sc.id} className={styles.row}>
                      <span
                        className={styles.iconBox}
                        data-module-accent={modMeta?.accentToken ?? 'calendario'}
                      >
                        <ShortcutIcon iconKey={sc.iconKey} size={16} />
                      </span>
                      <div className={styles.copy}>
                        <span className={styles.title}>{sc.title}</span>
                        <span className={styles.meta}>
                          {sc.kind === 'custom_habit'
                            ? `${modMeta?.shortLabel ?? modMeta?.label ?? sc.moduleKey} · +${sc.points ?? 1} pt`
                            : sc.subtitle || modMeta?.label}
                        </span>
                      </div>
                      <div className={styles.actions}>
                        <button
                          type="button"
                          className={styles.miniBtn}
                          disabled={saving || idx === 0}
                          onClick={() => void persist(moveQuickShortcut(shortcuts, sc.id, -1))}
                          aria-label={`Subir ${sc.title}`}
                        >
                          <ArrowUp size={14} strokeWidth={1.85} />
                        </button>
                        <button
                          type="button"
                          className={styles.miniBtn}
                          disabled={saving || idx === shortcuts.length - 1}
                          onClick={() => void persist(moveQuickShortcut(shortcuts, sc.id, 1))}
                          aria-label={`Descer ${sc.title}`}
                        >
                          <ArrowDown size={14} strokeWidth={1.85} />
                        </button>
                        <button
                          type="button"
                          className={styles.miniBtn}
                          disabled={saving}
                          onClick={() => openEdit(sc)}
                          aria-label={`Editar ${sc.title}`}
                        >
                          <Pencil size={14} strokeWidth={1.85} />
                        </button>
                        <button
                          type="button"
                          className={`${styles.miniBtn} ${styles.miniBtnDanger}`}
                          disabled={saving}
                          onClick={() => void persist(removeQuickShortcut(shortcuts, sc.id))}
                          aria-label={`Excluir ${sc.title}`}
                        >
                          <Trash2 size={14} strokeWidth={1.85} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <Button variant="primary" fullWidth onClick={openNew}>
              <Plus size={16} strokeWidth={2} aria-hidden="true" />
              <span>Adicionar novo atalho</span>
            </Button>
          </>
        ) : (
          <form className={styles.form} onSubmit={(e) => void handleFormSubmit(e)}>
            <div className={styles.kindRow}>
              <button
                type="button"
                className={`${styles.kindBtn} ${kind === 'custom_habit' ? styles.kindBtnActive : ''}`}
                onClick={() => setKind('custom_habit')}
              >
                Atalho livre
              </button>
              <button
                type="button"
                className={`${styles.kindBtn} ${kind === 'module_action' ? styles.kindBtnActive : ''}`}
                onClick={() => {
                  setKind('module_action');
                  const act = availableActions.find((a) => a.actionId === actionId);
                  if (act && !title.trim()) setTitle(act.label);
                }}
              >
                Ação de módulo
              </button>
            </div>

            {kind === 'module_action' ? (
              <>
                <Select
                  id="qs-action"
                  label="Ação"
                  value={actionId}
                  onChange={(e) => {
                    const nextId = e.target.value as QuickShortcutModuleActionId;
                    setActionId(nextId);
                    const act = availableActions.find((a) => a.actionId === nextId);
                    if (act) {
                      setTitle(act.label);
                      setSubtitle(act.defaultSubtitle);
                      setIconKey(act.iconKey);
                      setModuleKey(act.moduleKey);
                    }
                  }}
                >
                  {availableActions.map((act) => (
                    <option key={act.actionId} value={act.actionId}>
                      {act.label} ({HUB_MODULE_MAP[act.moduleKey].shortLabel ?? HUB_MODULE_MAP[act.moduleKey].label})
                    </option>
                  ))}
                </Select>
                <Input
                  id="qs-mod-title"
                  label="Rótulo do botão (opcional)"
                  placeholder="Deixe vazio para usar o nome padrão"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
                <Input
                  id="qs-mod-sub"
                  label="Descrição curta (opcional)"
                  placeholder="Ex.: Após acordar"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                />
              </>
            ) : (
              <>
                <Input
                  id="qs-custom-title"
                  label="Nome do atalho"
                  placeholder="Ex.: Tomei Whey, Suplemento, Alongamento"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
                <Input
                  id="qs-custom-sub"
                  label="Descrição opcional"
                  placeholder="Ex.: 1 dose com água"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                />
                <div className={styles.row2}>
                  <Select
                    id="qs-custom-mod"
                    label="Módulo associado"
                    value={moduleKey}
                    onChange={(e) => setModuleKey(e.target.value as HubModuleKey)}
                  >
                    {availableEventModules.map((k) => (
                      <option key={k} value={k}>
                        {HUB_MODULE_MAP[k].shortLabel ?? HUB_MODULE_MAP[k].label}
                      </option>
                    ))}
                  </Select>
                  <Input
                    id="qs-custom-pts"
                    type="number"
                    min={0}
                    max={5}
                    label="Pontos (0–5)"
                    value={points}
                    onChange={(e) => setPoints(e.target.value)}
                  />
                </div>
                <div>
                  <span className={styles.fieldLabel}>Ícone</span>
                  <div className={styles.iconGrid}>
                    {QUICK_SHORTCUT_ICONS.map((ic) => (
                      <button
                        key={ic.key}
                        type="button"
                        className={`${styles.iconPick} ${iconKey === ic.key ? styles.iconPickActive : ''}`}
                        onClick={() => setIconKey(ic.key)}
                        title={ic.label}
                        aria-label={ic.label}
                      >
                        <ShortcutIcon iconKey={ic.key} size={16} />
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            <div className={styles.formActions}>
              <Button
                variant="ghost"
                onClick={() => {
                  resetForm();
                  setMode('list');
                }}
              >
                Voltar
              </Button>
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? 'Salvando...' : editingId ? 'Salvar alterações' : 'Adicionar atalho'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </Sheet>
  );
}

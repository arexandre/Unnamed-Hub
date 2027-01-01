'use client';

import React, { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useSession } from '@/core/SessionProvider';
import { MODULE_REGISTRY } from '@/core/moduleRegistry';
import type { TimeWindow } from '@/core/timeWindows';
import type { ModuleId } from '@/core/types';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Sheet } from '@/components/ui/Sheet';
import { Toggle } from '@/components/ui/Toggle';
import styles from './Settings.module.scss';

export function SettingsJanelasView() {
  const { timeWindows, setTimeWindowsLocal, refreshServerState } = useSession();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [startHhmm, setStartHhmm] = useState('06:00');
  const [endHhmm, setEndHhmm] = useState('12:00');
  const [moduleIds, setModuleIds] = useState<ModuleId[]>([]);
  const [feedback, setFeedback] = useState('');

  function showMsg(msg: string) {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(''), 2500);
  }

  function openCreate() {
    setEditingId(null);
    setName('');
    setStartHhmm('06:00');
    setEndHhmm('12:00');
    setModuleIds(['academia']);
    setSheetOpen(true);
  }

  function openEdit(win: TimeWindow) {
    setEditingId(win.id);
    setName(win.name);
    setStartHhmm(win.startHhmm);
    setEndHhmm(win.endHhmm);
    setModuleIds(win.moduleIds);
    setSheetOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const url = editingId
      ? `/api/time-windows/${encodeURIComponent(editingId)}`
      : '/api/time-windows';
    const method = editingId ? 'PATCH' : 'POST';
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, startHhmm, endHhmm, moduleIds }),
    });
    if (res.ok) {
      setSheetOpen(false);
      await refreshServerState();
      showMsg('Janela de horário salva no D1.');
    } else {
      const err = (await res.json()) as { error?: string };
      showMsg(err.error ?? 'Erro ao salvar janela.');
    }
  }

  async function handleToggle(win: TimeWindow) {
    const res = await fetch(`/api/time-windows/${encodeURIComponent(win.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !win.isActive }),
    });
    if (res.ok) {
      setTimeWindowsLocal(
        timeWindows.map((w) => (w.id === win.id ? { ...w, isActive: !win.isActive } : w))
      );
    }
  }

  async function handleDelete(win: TimeWindow) {
    const res = await fetch(`/api/time-windows/${encodeURIComponent(win.id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setTimeWindowsLocal(timeWindows.filter((w) => w.id !== win.id));
      showMsg('Janela excluída.');
    }
  }

  return (
    <>
      <PageHeader
        title="Janelas de Horário"
        subtitle="Edite, crie ou exclua faixas"
        backHref="/ajustes"
        right={
          <Button size="sm" onClick={openCreate}>
            <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>Nova</span>
          </Button>
        }
      />

      <div className={`${styles.page} ${styles.pageReading}`}>
        {feedback ? <p className={`${styles.feedback} ${styles.toneOk}`}>{feedback}</p> : null}

        {timeWindows.length === 0 ? (
          <EmptyState
            title="Nenhuma janela configurada"
            description="Crie sua primeira janela de horário para organizar a Home."
            action={
              <Button variant="primary" onClick={openCreate}>
                Criar janela
              </Button>
            }
          />
        ) : (
          <div className={styles.cardsGrid}>
            {timeWindows.map((win) => (
              <Card key={win.id} compact>
                <div className={styles.sectionCard}>
                  <Toggle
                    checked={win.isActive}
                    onChange={() => void handleToggle(win)}
                    label={win.name}
                    description={`${win.startHhmm} – ${win.endHhmm} · ${win.moduleIds.length} módulo(s)`}
                  />
                  <div className={styles.btnGrid}>
                    <Button size="sm" onClick={() => openEdit(win)}>
                      <Pencil size={14} strokeWidth={1.75} aria-hidden="true" />
                      <span>Editar</span>
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => void handleDelete(win)}>
                      <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
                      <span>Excluir</span>
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Sheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editingId ? 'Editar janela' : 'Nova janela'}
      >
        <form className={styles.form} onSubmit={handleSave}>
          <Input
            id="tw-name"
            label="Nome"
            placeholder="Ex.: Foco profundo"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <div className={styles.kvGrid}>
            <Input
              id="tw-start"
              type="time"
              label="Início"
              value={startHhmm}
              onChange={(e) => setStartHhmm(e.target.value)}
              required
            />
            <Input
              id="tw-end"
              type="time"
              label="Fim"
              value={endHhmm}
              onChange={(e) => setEndHhmm(e.target.value)}
              required
            />
          </div>
          <div>
            <span className={styles.fieldLabel}>Módulos desta janela</span>
            <div className={styles.chipGroup}>
              {MODULE_REGISTRY.map((mod) => {
                const active = moduleIds.includes(mod.id);
                return (
                  <button
                    key={mod.id}
                    type="button"
                    className={`${styles.chip} ${active ? styles.chipActive : ''}`}
                    onClick={() =>
                      setModuleIds((prev) =>
                        prev.includes(mod.id)
                          ? prev.filter((id) => id !== mod.id)
                          : [...prev, mod.id]
                      )
                    }
                  >
                    {mod.shortName}
                  </button>
                );
              })}
            </div>
          </div>
          <Button type="submit" variant="primary" fullWidth>
            Salvar janela
          </Button>
        </form>
      </Sheet>
    </>
  );
}

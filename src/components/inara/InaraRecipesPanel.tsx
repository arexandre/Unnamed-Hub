'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ChefHat, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import type { EvaluatedRecipe, PantryCookDeduction } from '@/core/inara/recipesEngine';
import styles from './InaraWorkspace.module.scss';

export function InaraRecipesPanel({
  onNotify,
}: {
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}) {
  const [recipes, setRecipes] = useState<EvaluatedRecipe[]>([]);
  const [filter, setFilter] = useState<'all' | 'ready' | 'expiring'>('all');
  const [multiplier, setMultiplier] = useState<number>(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [lowStockAfterCook, setLowStockAfterCook] = useState<PantryCookDeduction[]>([]);

  const [title, setTitle] = useState('');
  const [servings, setServings] = useState('2');
  const [prepMinutes, setPrepMinutes] = useState('25');
  const [ingredientsText, setIngredientsText] = useState('');
  const [stepsMd, setStepsMd] = useState('');

  const loadRecipes = useCallback(async (mult = multiplier) => {
    const res = await fetch(`/api/inara/recipes?multiplier=${mult}`, { cache: 'no-store' });
    const json = (await res.json()) as { ok?: boolean; recipes?: EvaluatedRecipe[] };
    if (res.ok && json.ok) {
      setRecipes(json.recipes ?? []);
    }
  }, [multiplier]);

  useEffect(() => {
    void loadRecipes(multiplier);
  }, [multiplier, loadRecipes]);

  async function handleCreateRecipe(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;

    const ingredients = ingredientsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        // Format: "2 un Ovo" or "200 g Farinha" or "Leite"
        const match = line.match(/^(\d+(?:[.,]\d+)?)\s*([a-zA-Z]+)?\s+(.+)$/);
        if (match) {
          return {
            quantity: Number(match[1].replace(',', '.')) || 1,
            unit: match[2] || 'un',
            ingredientName: match[3].trim(),
          };
        }
        return { quantity: 1, unit: 'un', ingredientName: line };
      });

    const res = await fetch('/api/inara/recipes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: title.trim(),
        servings: Number(servings) || 2,
        prepMinutes: Number(prepMinutes) || 20,
        stepsMd: stepsMd.trim(),
        ingredients,
      }),
    });
    if (res.ok) {
      setTitle('');
      setIngredientsText('');
      setStepsMd('');
      onNotify('Receita salva!');
      void loadRecipes(multiplier);
    } else {
      onNotify('Erro ao criar receita.', 'err');
    }
  }

  async function handleCook(recipe: EvaluatedRecipe) {
    const res = await fetch(`/api/inara/recipes/${recipe.id}/cook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ servingsMultiplier: multiplier }),
    });
    const json = (await res.json()) as {
      ok?: boolean;
      deductions?: PantryCookDeduction[];
      lowStockItems?: PantryCookDeduction[];
    };
    if (res.ok && json.ok) {
      setLowStockAfterCook(json.lowStockItems ?? []);
      onNotify(
        `Baixa realizada na despensa (${json.deductions?.length ?? 0} item(ns) atualizado(s)).`
      );
      void loadRecipes(multiplier);
    }
  }

  async function handleMissingToShopping(recipe: EvaluatedRecipe) {
    const res = await fetch(`/api/inara/recipes/${recipe.id}/missing-to-shopping`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ servingsMultiplier: multiplier }),
    });
    const json = (await res.json()) as { addedNames?: string[] };
    if (res.ok) {
      onNotify(
        `${json.addedNames?.length ?? 0} ingrediente(s) faltante(s) adicionado(s) às Compras.`
      );
    }
  }

  async function handleAddLowStockToShopping() {
    for (const item of lowStockAfterCook) {
      await fetch(`/api/inara/pantry/${item.pantryItemId}/to-shopping`, { method: 'POST' });
    }
    setLowStockAfterCook([]);
    onNotify('Itens que acabaram adicionados às Compras!');
  }

  const filtered = recipes.filter((r) => {
    if (filter === 'ready') return r.isReady;
    if (filter === 'expiring') return r.usesExpiringItem;
    return true;
  });

  const selectedRecipe = recipes.find((r) => r.id === selectedId) ?? filtered[0] ?? null;

  return (
    <>
      <section className={styles.sectionCard}>
        <h2 className={styles.sectionTitle}>
          <span>
            <Plus size={16} aria-hidden="true" /> Nova Receita da Casa
          </span>
        </h2>
        <form
          style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
          onSubmit={(e) => void handleCreateRecipe(e)}
        >
          <div className={styles.formRow}>
            <div className={styles.field}>
              <label className={styles.fieldLabel}>Título</label>
              <input
                className={styles.input}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Panqueca de Aveia"
                required
              />
            </div>
            <div className={styles.field} style={{ maxWidth: 100 }}>
              <label className={styles.fieldLabel}>Porções</label>
              <input
                className={styles.input}
                type="number"
                min="1"
                value={servings}
                onChange={(e) => setServings(e.target.value)}
              />
            </div>
            <div className={styles.field} style={{ maxWidth: 110 }}>
              <label className={styles.fieldLabel}>Tempo (min)</label>
              <input
                className={styles.input}
                type="number"
                min="1"
                value={prepMinutes}
                onChange={(e) => setPrepMinutes(e.target.value)}
              />
            </div>
          </div>
          <div className={styles.twoCol}>
            <div className={styles.field}>
              <label className={styles.fieldLabel}>
                Ingredientes (1 por linha, ex.: 2 un Ovo)
              </label>
              <textarea
                className={styles.textarea}
                value={ingredientsText}
                onChange={(e) => setIngredientsText(e.target.value)}
                placeholder={'2 un Ovo\n200 ml Leite\n100 g Aveia'}
              />
            </div>
            <div className={styles.field}>
              <label className={styles.fieldLabel}>Passo a passo</label>
              <textarea
                className={styles.textarea}
                value={stepsMd}
                onChange={(e) => setStepsMd(e.target.value)}
                placeholder="Misture tudo e grelhe em fogo baixo..."
              />
            </div>
          </div>
          <div>
            <Button type="submit" size="sm">
              Salvar receita
            </Button>
          </div>
        </form>
      </section>

      {lowStockAfterCook.length > 0 && (
        <div className={styles.bannerOk} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <span>
            Estoque baixo após preparo:{' '}
            {lowStockAfterCook.map((i) => i.name).join(', ')}
          </span>
          <Button size="sm" onClick={() => void handleAddLowStockToShopping()}>
            Adicionar às Compras
          </Button>
        </div>
      )}

      <div className={styles.twoCol}>
        <section className={styles.sectionCard}>
          <div className={styles.headerRow}>
            <h2 className={styles.sectionTitle}>
              <span>
                <ChefHat size={16} aria-hidden="true" /> Receitas ({filtered.length})
              </span>
            </h2>
            <div className={styles.tabBar}>
              {[
                ['all', 'Todas'],
                ['ready', 'Prontas'],
                ['expiring', 'Usam vencendo'],
              ].map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  className={`${styles.tabBtn} ${filter === k ? styles.tabBtnActive : ''}`}
                  onClick={() => setFilter(k as typeof filter)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <p className={styles.subtitle}>Nenhuma receita encontrada com este filtro.</p>
          ) : (
            filtered.map((r) => (
              <div
                key={r.id}
                className={styles.listItem}
                style={{ cursor: 'pointer' }}
                onClick={() => setSelectedId(r.id)}
              >
                <div>
                  <strong>{r.title}</strong>
                  <div className={styles.subtitle}>
                    {r.prepMinutes} min · {r.servings} porções
                    {r.usesExpiringItem ? ' · Usa item vencendo' : ''}
                  </div>
                </div>
                <span className={r.isReady ? styles.urgencyBaixa : styles.urgencyNormal}>
                  {r.isReady ? 'Pronta' : `Faltam ${r.missingCount}`}
                </span>
              </div>
            ))
          )}
        </section>

        <section className={styles.sectionCard}>
          {!selectedRecipe ? (
            <p className={styles.subtitle}>Selecione uma receita para ver detalhes.</p>
          ) : (
            <>
              <div className={styles.headerRow}>
                <h2 className={styles.sectionTitle}>{selectedRecipe.title}</h2>
                <div className={styles.taskActions}>
                  {[0.5, 1, 2].map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={`${styles.miniBtn} ${multiplier === m ? styles.miniBtnPrimary : ''}`}
                      onClick={() => setMultiplier(m)}
                    >
                      ×{m}
                    </button>
                  ))}
                  <button
                    type="button"
                    className={styles.miniBtn}
                    onClick={() =>
                      void fetch(`/api/inara/recipes/${selectedRecipe.id}`, {
                        method: 'DELETE',
                      }).then(() => loadRecipes(multiplier))
                    }
                  >
                    <Trash2 size={12} aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {selectedRecipe.ingredients.map((ing) => (
                  <div key={ing.id} className={styles.listItem}>
                    <span>
                      {ing.requiredQuantity} {ing.unit} de <strong>{ing.ingredientName}</strong>
                    </span>
                    <span
                      className={
                        ing.status === 'available'
                          ? styles.urgencyBaixa
                          : ing.status === 'partial'
                            ? styles.urgencyNormal
                            : styles.urgencyAlta
                      }
                    >
                      {ing.status === 'available'
                        ? `Tem (${ing.availableQuantity})`
                        : ing.status === 'partial'
                          ? `Parcial (${ing.availableQuantity})`
                          : 'Falta'}
                    </span>
                  </div>
                ))}
              </div>

              {selectedRecipe.stepsMd && (
                <div className={styles.journalBox}>{selectedRecipe.stepsMd}</div>
              )}

              <div className={styles.taskActions}>
                <Button size="sm" onClick={() => void handleCook(selectedRecipe)}>
                  <ChefHat size={14} aria-hidden="true" /> Cozinhei — dar baixa na despensa
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void handleMissingToShopping(selectedRecipe)}
                >
                  <ShoppingCart size={14} aria-hidden="true" /> Jogar faltantes nas Compras
                </Button>
              </div>
            </>
          )}
        </section>
      </div>
    </>
  );
}

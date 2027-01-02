'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { BookOpen, Check, Plus, Search, Trash2 } from 'lucide-react';
import { useSession } from '@/core/SessionProvider';
import { computeReadingSessionDelta, type ReadingInputMode } from '@/core/sprint2/leitura';
import type { BookStatus, D1Book, LeituraApiResponse } from '@/core/sprint2/types';
import { formatShortDate } from '@/core/time';
import { ModuleGuard } from '@/components/shell/ModuleGuard';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Sheet } from '@/components/ui/Sheet';
import styles from './Leitura.module.scss';
import { HubLoadingScreen } from '@/components/ui/HubLoadingScreen';

type ShelfTab = 'reading' | 'want' | 'done';

export function LeituraView() {
  const { dataVersion, notifyDataChanged, refreshProgress, showUndoToast } = useSession();
  const [data, setData] = useState<LeituraApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [shelfTab, setShelfTab] = useState<ShelfTab>('reading');

  // Quick log state
  const [selectedBookId, setSelectedBookId] = useState<string>('');
  const [mode, setMode] = useState<ReadingInputMode>('pages_read');
  const [valueInput, setValueInput] = useState('15');
  const [minutesInput, setMinutesInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [logBusy, setLogBusy] = useState(false);

  // Book modal state
  const [bookSheetOpen, setBookSheetOpen] = useState(false);
  const [editingBookId, setEditingBookId] = useState<string | null>(null);
  const [bookTitle, setBookTitle] = useState('');
  const [bookAuthor, setBookAuthor] = useState('');
  const [bookTotalPages, setBookTotalPages] = useState('');
  const [bookCurrentPage, setBookCurrentPage] = useState('0');
  const [bookStatus, setBookStatus] = useState<BookStatus>('reading');
  const [bookBusy, setBookBusy] = useState(false);
  const [olQuery, setOlQuery] = useState('');
  const [olSearching, setOlSearching] = useState(false);
  const [olResults, setOlResults] = useState<
    Array<{
      key: string;
      title: string;
      author: string;
      totalPages: number | null;
      firstPublishYear: number | null;
    }>
  >([]);

  const loadData = useCallback(async () => {
    try {
      setError('');
      const res = await fetch('/api/leitura', { cache: 'no-store' });
      const json = (await res.json()) as LeituraApiResponse & { error?: string };
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Erro ao carregar Leitura.');
        return;
      }
      setData(json);
      const readingList = json.books.filter((b) => b.status === 'reading');
      setSelectedBookId((prev) => {
        if (prev && json.books.some((b) => b.id === prev)) return prev;
        return readingList[0]?.id ?? json.books[0]?.id ?? '';
      });
    } catch {
      setError('Sem conexão ao carregar Leitura.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData, dataVersion]);

  const booksByStatus = useMemo(() => {
    const books = data?.books ?? [];
    return {
      reading: books.filter((b) => b.status === 'reading' || b.status === 'paused'),
      want: books.filter((b) => b.status === 'want'),
      done: books.filter((b) => b.status === 'done'),
    };
  }, [data?.books]);

  const activeBook = useMemo(
    () =>
      data?.books.find((b) => b.id === selectedBookId) ??
      booksByStatus.reading[0] ??
      null,
    [data?.books, selectedBookId, booksByStatus.reading]
  );

  const previewDelta = useMemo(() => {
    if (!activeBook) return null;
    const parsed = Number(valueInput);
    if (!Number.isFinite(parsed) || !valueInput.trim()) return null;
    return computeReadingSessionDelta({
      currentPage: activeBook.currentPage,
      totalPages: activeBook.totalPages,
      mode,
      value: parsed,
    });
  }, [activeBook, mode, valueInput]);

  function openNewBook(defaultStatus: BookStatus = 'reading') {
    setEditingBookId(null);
    setBookTitle('');
    setBookAuthor('');
    setBookTotalPages('');
    setBookCurrentPage('0');
    setBookStatus(defaultStatus);
    setBookSheetOpen(true);
  }

  function openEditBook(book: D1Book) {
    setEditingBookId(book.id);
    setBookTitle(book.title);
    setBookAuthor(book.author);
    setBookTotalPages(book.totalPages ? String(book.totalPages) : '');
    setBookCurrentPage(String(book.currentPage));
    setBookStatus(book.status);
    setBookSheetOpen(true);
  }

  async function handleSaveBook(e: React.FormEvent) {
    e.preventDefault();
    if (!bookTitle.trim() || bookBusy) return;
    setBookBusy(true);
    setError('');
    try {
      const payload = {
        title: bookTitle.trim(),
        author: bookAuthor.trim(),
        totalPages: bookTotalPages.trim() ? Number(bookTotalPages) : null,
        currentPage: Number(bookCurrentPage) || 0,
        status: bookStatus,
      };
      const res = await fetch(
        editingBookId ? `/api/leitura/books/${editingBookId}` : '/api/leitura/books',
        {
          method: editingBookId ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const json = (await res.json()) as { ok: boolean; book?: D1Book; error?: string };
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Erro ao salvar livro.');
        return;
      }
      setBookSheetOpen(false);
      if (json.book?.id && json.book.status === 'reading') {
        setSelectedBookId(json.book.id);
      }
      await loadData();
      notifyDataChanged();
      void refreshProgress();
    } catch {
      setError('Sem conexão ao salvar livro.');
    } finally {
      setBookBusy(false);
    }
  }

  async function handleChangeBookStatus(book: D1Book, status: BookStatus) {
    try {
      const res = await fetch(`/api/leitura/books/${book.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        if (status === 'reading') setSelectedBookId(book.id);
        await loadData();
        notifyDataChanged();
        void refreshProgress();
      }
    } catch {
      setError('Erro ao atualizar livro.');
    }
  }

  async function handleDeleteBook(book: D1Book) {
    try {
      const res = await fetch(`/api/leitura/books/${book.id}`, { method: 'DELETE' });
      if (res.ok) {
        await loadData();
        notifyDataChanged();
        void refreshProgress();
      }
    } catch {
      setError('Erro ao excluir livro.');
    }
  }

  async function handleLogSession(e: React.FormEvent) {
    e.preventDefault();
    if (!activeBook || logBusy) return;
    setLogBusy(true);
    setError('');
    try {
      const res = await fetch('/api/leitura/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookId: activeBook.id,
          mode,
          value: Number(valueInput),
          minutes: minutesInput ? Number(minutesInput) : null,
          note: noteInput,
          businessDate: data?.logicalToday,
          markCompleted: true,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        session?: { pagesRead: number };
        markedCompleted?: boolean;
        clientEventId?: string;
        eventId?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Erro ao registrar leitura.');
        return;
      }
      setNoteInput('');
      setMinutesInput('');
      setValueInput(mode === 'pages_read' ? '15' : '');
      if (json.clientEventId || json.eventId) {
        showUndoToast({
          clientEventId: json.clientEventId ?? json.eventId!,
          label: json.markedCompleted
            ? `Livro concluído (+${json.session?.pagesRead ?? 0} págs)`
            : `Leitura (+${json.session?.pagesRead ?? 0} págs)`,
          moduleId: 'leitura',
          queued: false,
        });
      }
      await loadData();
      notifyDataChanged();
      void refreshProgress();
    } catch {
      setError('Sem conexão ao registrar leitura.');
    } finally {
      setLogBusy(false);
    }
  }

  async function handleDeleteSession(id: string) {
    try {
      const res = await fetch(`/api/leitura/sessions/${id}`, { method: 'DELETE' });
      if (res.ok) {
        await loadData();
        notifyDataChanged();
        void refreshProgress();
      }
    } catch {
      setError('Erro ao desfazer sessão.');
    }
  }

  const shelfList = booksByStatus[shelfTab];

  return (
    <ModuleGuard moduleId="leitura">
      <PageHeader
        title="Leitura"
        subtitle={
          data
            ? `Mês: ${data.totals.monthPages} págs · Semana: ${data.totals.weekPages} págs`
            : 'Estante pessoal e registro rápido'
        }
        backHref="/"
        right={
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Link href="/ajustes/regras?tab=leitura">
              <Button size="sm" variant="ghost">Regras</Button>
            </Link>
            <Button size="sm" variant="primary" onClick={() => openNewBook('reading')}>
              <Plus size={15} strokeWidth={2} aria-hidden="true" />
              <span>Novo livro</span>
            </Button>
          </div>
        }
      />

      <div className={styles.page}>
        {error ? <p className={styles.errorText}>{error}</p> : null}

        <Card compact>
          <div className={styles.summaryGrid}>
            <div className={styles.summaryItem}>
              <span className={styles.summaryLabel}>Semana</span>
              <span className={styles.summaryValue}>{data?.totals.weekPages ?? 0} págs</span>
              <span className={styles.summarySub}>{data?.totals.weekSessions ?? 0} sessões</span>
            </div>
            <div className={styles.summaryItem}>
              <span className={styles.summaryLabel}>Mês</span>
              <span className={styles.summaryValue}>{data?.totals.monthPages ?? 0} págs</span>
              <span className={styles.summarySub}>{data?.totals.monthSessions ?? 0} sessões</span>
            </div>
            <div className={styles.summaryItem}>
              <span className={styles.summaryLabel}>Concluídos</span>
              <span className={styles.summaryValue}>{booksByStatus.done.length}</span>
              <span className={styles.summarySub}>{booksByStatus.reading.length} em andamento</span>
            </div>
          </div>
        </Card>

        <div className={styles.grid}>
          <div className={styles.column}>
            {activeBook ? (
              <Card>
                <form onSubmit={(e) => void handleLogSession(e)} className={styles.sectionCard}>
                  <div className={styles.bookHeader}>
                    <div>
                      <h2 className={styles.bookTitle}>
                        <BookOpen size={16} strokeWidth={1.75} aria-hidden="true" />
                        {activeBook.title}
                      </h2>
                      {activeBook.author ? (
                        <p className={styles.bookAuthor}>{activeBook.author}</p>
                      ) : null}
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => openEditBook(activeBook)}>
                      Editar
                    </Button>
                  </div>

                  {activeBook.totalPages ? (
                    <>
                      <ProgressBar
                        value={activeBook.currentPage}
                        max={activeBook.totalPages}
                        thin
                        label="Progresso do livro"
                      />
                      <div className={styles.progressMeta}>
                        <span>
                          Pág. {activeBook.currentPage} de {activeBook.totalPages}
                        </span>
                        <span>
                          {Math.min(
                            100,
                            Math.round((activeBook.currentPage / activeBook.totalPages) * 100)
                          )}
                          %
                        </span>
                      </div>
                    </>
                  ) : (
                    <p className={styles.progressMeta}>
                      Página atual: {activeBook.currentPage}
                    </p>
                  )}

                  <div className={styles.segmented} role="tablist" aria-label="Modo de registro">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === 'pages_read'}
                      className={`${styles.segBtn} ${mode === 'pages_read' ? styles.segActive : ''}`}
                      onClick={() => {
                        setMode('pages_read');
                        setValueInput('15');
                      }}
                    >
                      Páginas lidas
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === 'end_page'}
                      className={`${styles.segBtn} ${mode === 'end_page' ? styles.segActive : ''}`}
                      onClick={() => {
                        setMode('end_page');
                        setValueInput(String(activeBook.currentPage + 10));
                      }}
                    >
                      Página atual
                    </button>
                  </div>

                  <div className={styles.row2}>
                    <Input
                      id="reading-value"
                      type="number"
                      min={1}
                      label={mode === 'pages_read' ? 'Páginas lidas' : 'Parei na página'}
                      value={valueInput}
                      onChange={(e) => setValueInput(e.target.value)}
                      required
                    />
                    <Input
                      id="reading-minutes"
                      type="number"
                      min={1}
                      max={600}
                      label="Minutos (opc.)"
                      placeholder="Ex.: 25"
                      value={minutesInput}
                      onChange={(e) => setMinutesInput(e.target.value)}
                    />
                  </div>

                  {previewDelta ? (
                    previewDelta.ok ? (
                      <p className={styles.deltaHint}>
                        +{previewDelta.pagesRead} página(s) → pág. {previewDelta.newCurrentPage}
                        {previewDelta.reachedEnd ? ' (conclui o livro)' : ''}
                      </p>
                    ) : (
                      <p className={styles.errorText}>{previewDelta.error}</p>
                    )
                  ) : null}

                  <Textarea
                    id="reading-note"
                    label="Anotação ou trecho (opcional)"
                    placeholder="Ideia principal ou citação marcante"
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                  />

                  <Button type="submit" variant="primary" fullWidth disabled={logBusy}>
                    {logBusy ? 'Registrando...' : 'Registrar leitura'}
                  </Button>
                </form>
              </Card>
            ) : (
              <EmptyState
                title="Nenhum livro selecionado"
                description="Adicione um livro na estante para registrar suas leituras em 1 toque."
                action={
                  <Button variant="primary" onClick={() => openNewBook('reading')}>
                    Adicionar livro
                  </Button>
                }
              />
            )}

            <SectionHeader title="Sessões recentes" />
            {!data || data.sessions.length === 0 ? (
              <EmptyState
                title="Sem sessões ainda"
                description="Cada registro atualiza automaticamente a página do livro."
              />
            ) : (
              <div className={styles.list}>
                {data.sessions.slice(0, 12).map((s) => (
                  <div key={s.id} className={styles.row}>
                    <div className={styles.copy}>
                      <span className={styles.title}>
                        +{s.pagesRead} págs · pág. {s.endPage}
                      </span>
                      <span className={styles.meta}>
                        {s.businessDate === data.logicalToday
                          ? 'Hoje'
                          : formatShortDate(s.businessDate)}{' '}
                        · {s.bookTitle}
                        {s.minutes ? ` · ${s.minutes} min` : ''}
                      </span>
                      {s.note ? <p className={styles.note}>{s.note}</p> : null}
                    </div>
                    <button
                      type="button"
                      className={styles.deleteBtn}
                      onClick={() => void handleDeleteSession(s.id)}
                      aria-label="Desfazer sessão de leitura"
                      title="Desfazer e reverter página"
                    >
                      <Trash2 size={16} strokeWidth={1.75} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className={styles.column}>
            <SectionHeader title="Estante" />
            <div className={styles.shelfTabs} role="tablist" aria-label="Filtrar estante">
              <button
                type="button"
                role="tab"
                aria-selected={shelfTab === 'reading'}
                className={`${styles.segBtn} ${shelfTab === 'reading' ? styles.segActive : ''}`}
                onClick={() => setShelfTab('reading')}
              >
                Lendo ({booksByStatus.reading.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={shelfTab === 'want'}
                className={`${styles.segBtn} ${shelfTab === 'want' ? styles.segActive : ''}`}
                onClick={() => setShelfTab('want')}
              >
                Quero ler ({booksByStatus.want.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={shelfTab === 'done'}
                className={`${styles.segBtn} ${shelfTab === 'done' ? styles.segActive : ''}`}
                onClick={() => setShelfTab('done')}
              >
                Concluídos ({booksByStatus.done.length})
              </button>
            </div>

            {loading && !data ? (
              <HubLoadingScreen variant="panel" label="Carregando estante..." onRetry={() => void loadData()} />
            ) : shelfList.length === 0 ? (
              <EmptyState
                title="Estante vazia nesta aba"
                description="Adicione livros para organizar suas leituras."
                action={
                  <Button variant="secondary" onClick={() => openNewBook(shelfTab)}>
                    + Adicionar livro
                  </Button>
                }
              />
            ) : (
              <div className={styles.list}>
                {shelfList.map((book) => {
                  const pct = book.totalPages
                    ? Math.min(100, Math.round((book.currentPage / book.totalPages) * 100))
                    : null;
                  const isActive = activeBook?.id === book.id;
                  return (
                    <div
                      key={book.id}
                      className={`${styles.bookRow} ${isActive ? styles.bookRowActive : ''}`}
                    >
                      <div className={styles.copy}>
                        <span className={styles.title}>{book.title}</span>
                        <span className={styles.meta}>
                          {book.author ? `${book.author} · ` : ''}
                          {book.totalPages
                            ? `${book.currentPage}/${book.totalPages} págs (${pct}%)`
                            : `${book.currentPage} págs`}
                          {book.finishedAt ? ` · Fim ${formatShortDate(book.finishedAt)}` : ''}
                        </span>
                      </div>
                      <div className={styles.rowActions}>
                        {book.status === 'reading' && !isActive ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setSelectedBookId(book.id)}
                          >
                            Ler
                          </Button>
                        ) : null}
                        {book.status !== 'reading' ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => void handleChangeBookStatus(book, 'reading')}
                          >
                            {book.status === 'want' ? 'Iniciar' : 'Retomar'}
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => void handleChangeBookStatus(book, 'done')}
                            title="Concluir"
                          >
                            <Check size={15} strokeWidth={2} aria-hidden="true" />
                          </Button>
                        )}
                        <button
                          type="button"
                          className={styles.deleteBtn}
                          onClick={() => void handleDeleteBook(book)}
                          aria-label={`Remover ${book.title}`}
                        >
                          <Trash2 size={15} strokeWidth={1.75} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <Sheet
        open={bookSheetOpen}
        onClose={() => setBookSheetOpen(false)}
        title={editingBookId ? 'Editar livro' : 'Novo livro'}
      >
        <form onSubmit={(e) => void handleSaveBook(e)} className={styles.form}>
          {!editingBookId ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: 10, borderRadius: 10, background: 'var(--bg-subtle)', border: '1px solid var(--border-subtle)' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 600 }}>
                Buscar livro (Open Library — opcional)
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  type="text"
                  placeholder="Título ou ISBN (ex.: Hábitos Atômicos)"
                  value={olQuery}
                  onChange={(e) => setOlQuery(e.target.value)}
                  style={{ flex: 1, padding: '6px 10px', borderRadius: 8, border: '1px solid var(--border-subtle)', background: 'var(--surface)', color: 'var(--text)', fontSize: '0.84rem' }}
                />
                <Button
                  size="sm"
                  type="button"
                  variant="secondary"
                  disabled={olSearching || !olQuery.trim()}
                  onClick={() => {
                    if (!olQuery.trim()) return;
                    setOlSearching(true);
                    void fetch(`/api/catalogs/books?q=${encodeURIComponent(olQuery.trim())}`)
                      .then((r) => r.json())
                      .then((j: { ok?: boolean; items?: typeof olResults }) => {
                        if (j.ok && Array.isArray(j.items)) {
                          setOlResults(j.items);
                        }
                      })
                      .finally(() => setOlSearching(false));
                  }}
                >
                  <Search size={13} aria-hidden="true" />
                  {olSearching ? 'Buscando...' : 'Buscar'}
                </Button>
              </div>
              {olResults.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 150, overflowY: 'auto' }}>
                  {olResults.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        setBookTitle(item.title);
                        setBookAuthor(item.author);
                        if (item.totalPages) setBookTotalPages(String(item.totalPages));
                        setOlResults([]);
                      }}
                      style={{ textAlign: 'left', padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border-subtle)', background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer', fontSize: '0.82rem' }}
                    >
                      <strong>{item.title}</strong> — {item.author}
                      {item.totalPages ? ` (${item.totalPages} págs)` : ''}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
          <Input
            id="book-title"
            label="Título"
            placeholder="Ex.: O Design do Dia a Dia"
            value={bookTitle}
            onChange={(e) => setBookTitle(e.target.value)}
            required
          />
          <Input
            id="book-author"
            label="Autor (opcional)"
            placeholder="Ex.: Don Norman"
            value={bookAuthor}
            onChange={(e) => setBookAuthor(e.target.value)}
          />
          <div className={styles.row2}>
            <Input
              id="book-total"
              type="number"
              min={1}
              label="Total de páginas"
              placeholder="Ex.: 320"
              value={bookTotalPages}
              onChange={(e) => setBookTotalPages(e.target.value)}
            />
            <Input
              id="book-current"
              type="number"
              min={0}
              label="Página atual"
              value={bookCurrentPage}
              onChange={(e) => setBookCurrentPage(e.target.value)}
            />
          </div>
          <Select
            id="book-status"
            label="Status"
            value={bookStatus}
            onChange={(e) => setBookStatus(e.target.value as BookStatus)}
          >
            <option value="reading">Lendo</option>
            <option value="want">Quero ler</option>
            <option value="paused">Pausado</option>
            <option value="done">Concluído</option>
          </Select>
          <Button type="submit" variant="primary" fullWidth disabled={bookBusy}>
            {bookBusy ? 'Salvando...' : 'Salvar livro'}
          </Button>
        </form>
      </Sheet>
    </ModuleGuard>
  );
}

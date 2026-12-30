'use client';

import React, { useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { useHub } from '@/core/HubProvider';
import { formatShortDate } from '@/core/time';
import type { ReadingUnit } from '@/core/types';
import { ModuleGuard } from '@/components/shell/ModuleGuard';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input, Textarea } from '@/components/ui/Input';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Sheet } from '@/components/ui/Sheet';
import styles from './Leitura.module.scss';

export function LeituraView() {
  const {
    state,
    logicalToday,
    streak,
    logReading,
    deleteReadingLog,
    saveBook,
    finishCurrentBook,
    activateBook,
  } = useHub();

  const activeBook = state.books.find((b) => b.status === 'reading');
  const finishedBooks = state.books.filter((b) => b.status === 'finished');

  const [unit, setUnit] = useState<ReadingUnit>('pages');
  const [amount, setAmount] = useState('15');
  const [note, setNote] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  const [bookSheetOpen, setBookSheetOpen] = useState(false);
  const [editingBookId, setEditingBookId] = useState<string | undefined>(undefined);
  const [bookTitle, setBookTitle] = useState('');
  const [bookAuthor, setBookAuthor] = useState('');
  const [bookTotalPages, setBookTotalPages] = useState('');
  const [bookCurrentPage, setBookCurrentPage] = useState('0');

  function openNewBook() {
    setEditingBookId(undefined);
    setBookTitle('');
    setBookAuthor('');
    setBookTotalPages('');
    setBookCurrentPage('0');
    setBookSheetOpen(true);
  }

  function openEditBook() {
    if (!activeBook) return openNewBook();
    setEditingBookId(activeBook.id);
    setBookTitle(activeBook.title);
    setBookAuthor(activeBook.author);
    setBookTotalPages(activeBook.totalPages ? String(activeBook.totalPages) : '');
    setBookCurrentPage(String(activeBook.currentPage));
    setBookSheetOpen(true);
  }

  function handleSaveBook(e: React.FormEvent) {
    e.preventDefault();
    if (!bookTitle.trim()) return;
    const total = bookTotalPages.trim() ? Math.max(1, Number(bookTotalPages)) : undefined;
    saveBook({
      id: editingBookId,
      title: bookTitle,
      author: bookAuthor,
      totalPages: Number.isFinite(total) ? total : undefined,
      currentPage: Number(bookCurrentPage) || 0,
    });
    setBookSheetOpen(false);
  }

  function handleLogSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeBook) return;
    const value = Math.max(1, Number(amount) || 0);
    logReading({ unit, amount: value, note, bookId: activeBook.id });
    setNote('');
    setSavedMsg(`Registrado: ${value} ${unit === 'pages' ? 'página(s)' : 'min'}.`);
    window.setTimeout(() => setSavedMsg(''), 2500);
  }

  return (
    <ModuleGuard moduleId="leitura">
      <PageHeader
        title="Leitura Lite"
        subtitle={`Hoje: ${streak.todayByModule.leitura}/${state.settings.moduleWeights.leitura} pts`}
        backHref="/"
        right={
          <Button size="sm" onClick={openNewBook}>
            <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>Livro</span>
          </Button>
        }
      />

      <div className={styles.page}>
        {activeBook ? (
          <Card>
            <div className={styles.sectionCard}>
              <div className={styles.bookHeader}>
                <div>
                  <h2 className={styles.bookTitle}>{activeBook.title}</h2>
                  {activeBook.author ? <p className={styles.bookAuthor}>{activeBook.author}</p> : null}
                </div>
              </div>

              {activeBook.totalPages ? (
                <>
                  <ProgressBar
                    value={activeBook.currentPage}
                    max={activeBook.totalPages}
                    thin
                    label="Progresso de leitura"
                  />
                  <div className={styles.progressMeta}>
                    <span>
                      Pág. {activeBook.currentPage} de {activeBook.totalPages}
                    </span>
                    <span>
                      {Math.min(100, Math.round((activeBook.currentPage / activeBook.totalPages) * 100))}%
                    </span>
                  </div>
                </>
              ) : (
                <p className={styles.progressMeta}>
                  {activeBook.currentPage} página(s) registrada(s) · total opcional não informado
                </p>
              )}

              <div className={styles.bookActions}>
                <Button size="sm" onClick={openEditBook}>
                  Editar / trocar
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => finishCurrentBook(activeBook.id)}
                >
                  <Check size={15} strokeWidth={1.75} aria-hidden="true" />
                  <span>Concluir livro</span>
                </Button>
              </div>
            </div>
          </Card>
        ) : (
          <EmptyState
            title="Nenhum livro em andamento"
            description="Adicione um livro atual ou retome um da lista de concluídos."
            action={
              <Button variant="primary" onClick={openNewBook}>
                Adicionar livro
              </Button>
            }
          />
        )}

        {activeBook ? (
          <Card>
            <form onSubmit={handleLogSubmit} className={styles.sectionCard}>
              <div className={styles.segmented} role="tablist" aria-label="Unidade de leitura">
                <button
                  type="button"
                  role="tab"
                  aria-selected={unit === 'pages'}
                  className={`${styles.segBtn} ${unit === 'pages' ? styles.segActive : ''}`}
                  onClick={() => {
                    setUnit('pages');
                    setAmount('15');
                  }}
                >
                  Páginas
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={unit === 'minutes'}
                  className={`${styles.segBtn} ${unit === 'minutes' ? styles.segActive : ''}`}
                  onClick={() => {
                    setUnit('minutes');
                    setAmount('20');
                  }}
                >
                  Minutos
                </button>
              </div>

              <Input
                id="reading-amount"
                type="number"
                min={1}
                max={600}
                label={unit === 'pages' ? 'Páginas lidas' : 'Minutos lidos'}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />

              <Textarea
                id="reading-note"
                label="Nota opcional"
                placeholder="Trecho ou ideia que valeu registrar"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />

              {savedMsg ? <p className={styles.feedback}>{savedMsg}</p> : null}

              <Button type="submit" variant="primary" fullWidth>
                Registrar leitura
              </Button>
            </form>
          </Card>
        ) : null}

        <SectionHeader title="Histórico de sessões" />
        {state.readingLogs.length === 0 ? (
          <EmptyState
            title="Sem sessões ainda"
            description="Seus registros de páginas ou minutos aparecerão aqui."
          />
        ) : (
          <div className={styles.list}>
            {state.readingLogs.map((log) => (
              <div key={log.id} className={styles.row}>
                <div className={styles.copy}>
                  <span className={styles.title}>
                    {log.amount} {log.unit === 'pages' ? 'página(s)' : 'min'}
                  </span>
                  <span className={styles.meta}>
                    {log.logicalDate === logicalToday ? 'Hoje' : formatShortDate(log.logicalDate)} ·{' '}
                    {log.bookTitle}
                  </span>
                  {log.note ? <p className={styles.note}>{log.note}</p> : null}
                </div>
                <button
                  type="button"
                  className={styles.deleteBtn}
                  onClick={() => deleteReadingLog(log.id)}
                  aria-label="Remover sessão de leitura"
                >
                  <Trash2 size={16} strokeWidth={1.75} />
                </button>
              </div>
            ))}
          </div>
        )}

        {finishedBooks.length > 0 ? (
          <>
            <SectionHeader title="Concluídos" />
            <div className={styles.list}>
              {finishedBooks.map((book) => (
                <div key={book.id} className={styles.row}>
                  <div className={styles.copy}>
                    <span className={styles.title}>{book.title}</span>
                    <span className={styles.meta}>
                      {book.author ? `${book.author} · ` : ''}
                      {book.finishedAt ? `Concluído em ${formatShortDate(book.finishedAt)}` : 'Concluído'}
                    </span>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => activateBook(book.id)}>
                    Retomar
                  </Button>
                </div>
              ))}
            </div>
          </>
        ) : null}
      </div>

      <Sheet
        open={bookSheetOpen}
        onClose={() => setBookSheetOpen(false)}
        title={editingBookId ? 'Editar livro atual' : 'Novo livro'}
      >
        <form onSubmit={handleSaveBook} className={styles.form}>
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
              id="book-current"
              type="number"
              min={0}
              label="Página atual"
              value={bookCurrentPage}
              onChange={(e) => setBookCurrentPage(e.target.value)}
            />
            <Input
              id="book-total"
              type="number"
              min={1}
              label="Total (opcional)"
              value={bookTotalPages}
              onChange={(e) => setBookTotalPages(e.target.value)}
            />
          </div>
          <Button type="submit" variant="primary" fullWidth>
            Salvar livro
          </Button>
        </form>
      </Sheet>
    </ModuleGuard>
  );
}

'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Search } from 'lucide-react';
import { useSession } from '@/core/SessionProvider';
import {
  fuzzySearchSettings,
  SETTINGS_FOLDERS,
  type SettingsFolderGroup,
} from '@/core/settings/catalog';
import { PageHeader } from '@/components/shell/PageHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { SectionHeader } from '@/components/ui/SectionHeader';
import styles from './Settings.module.scss';

const GROUP_SECTIONS: { key: SettingsFolderGroup; title: string }[] = [
  { key: 'perfil', title: 'Meu Perfil & Visual' },
  { key: 'ofensiva', title: 'Ofensiva & Regras' },
  { key: 'sistema', title: 'Sistema & Dados' },
  { key: 'admin', title: 'Administração' },
];

export function SettingsHomeView() {
  const { authUser } = useSession();
  const [query, setQuery] = useState('');
  const isAdmin = authUser?.role === 'admin';

  const visibleFolders = useMemo(
    () =>
      SETTINGS_FOLDERS.filter((f) => {
        if (isAdmin) return Boolean(f.adminVisible);
        return !f.adminOnly;
      }),
    [isAdmin]
  );

  const searchResults = useMemo(
    () => fuzzySearchSettings(query, isAdmin),
    [query, isAdmin]
  );

  return (
    <>
      <PageHeader
        title="Ajustes"
        subtitle={
          isAdmin ? 'Administração, aparência e backups' : 'Perfil, ofensiva, regras e dados'
        }
      />

      <div className={styles.page}>
        <div className={styles.searchWrap}>
          <Search size={17} strokeWidth={1.75} className={styles.searchIcon} aria-hidden="true" />
          <input
            type="search"
            className={styles.searchInput}
            placeholder="Buscar ajuste (ex.: regras, piso, recompensa, fonte, pin)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Buscar configurações"
          />
        </div>

        {query.trim().length > 0 ? (
          <>
            <SectionHeader
              title="Resultados da busca"
              action={`${searchResults.length} encontrado(s)`}
            />
            {searchResults.length === 0 ? (
              <EmptyState
                title="Nenhum ajuste encontrado"
                description="Tente termos como regras, ofensiva, recompensa, janela, notificações ou exportar."
              />
            ) : (
              <div className={styles.list}>
                {searchResults.map((res) => (
                  <Link key={res.id} href={res.route} className={styles.rowLink}>
                    <span className={styles.rowCopy}>
                      <span className={styles.rowTitle}>{res.title}</span>
                      <span className={styles.rowDesc}>
                        {res.folderTitle} · {res.description}
                      </span>
                    </span>
                    <ChevronRight size={18} strokeWidth={1.75} className={styles.chevron} />
                  </Link>
                ))}
              </div>
            )}
          </>
        ) : (
          GROUP_SECTIONS.map((group) => {
            const items = visibleFolders.filter((f) => f.group === group.key);
            if (items.length === 0) return null;
            return (
              <div key={group.key} className={styles.sectionCard}>
                <SectionHeader title={group.title} />
                <div className={styles.folderGrid}>
                  {items.map((folder) => (
                    <Link key={folder.id} href={folder.route} className={styles.rowLink}>
                      <span className={styles.rowCopy}>
                        <span className={styles.rowTitle}>{folder.title}</span>
                        <span className={styles.rowDesc}>{folder.description}</span>
                      </span>
                      <ChevronRight size={18} strokeWidth={1.75} className={styles.chevron} />
                    </Link>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>
    </>
  );
}

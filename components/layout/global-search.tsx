"use client";

import { Loader2, Search } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import {
  type KeyboardEvent as ReactKeyboardEvent,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import styles from "./app-shell.module.css";

interface SearchItem {
  id: string;
  type: "customer" | "pet" | "appointment" | "quote";
  title: string;
  subtitle: string;
  meta?: string | null;
  href: string;
}

interface SearchSection {
  key: string;
  label: string;
  items: SearchItem[];
}

interface SearchResponse {
  query: string;
  sections: SearchSection[];
}

const SEARCH_CACHE_LIMIT = 12;

function searchTypeLabel(type: SearchItem["type"]) {
  if (type === "customer") return "Cliente";
  if (type === "pet") return "Pet";
  if (type === "appointment") return "Agenda";
  return "Orçamento";
}

export function GlobalSearch() {
  const router = useRouter();
  const pathname = usePathname();
  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchSections, setSearchSections] = useState<SearchSection[]>([]);
  const deferredSearchQuery = useDeferredValue(searchQuery.trim());
  const searchRef = useRef<HTMLDivElement | null>(null);
  const searchCacheRef = useRef(new Map<string, SearchSection[]>());

  const firstSearchResult = useMemo(
    () => searchSections.flatMap((section) => section.items)[0] ?? null,
    [searchSections]
  );

  const searchPanelVisible =
    searchOpen &&
    (searchQuery.trim().length > 0 ||
      searchLoading ||
      Boolean(searchError) ||
      searchSections.length > 0);

  useEffect(() => {
    setSearchOpen(false);
    setSearchQuery("");
    setSearchSections([]);
    setSearchError(null);
  }, [pathname]);

  useEffect(() => {
    if (!searchOpen) {
      return undefined;
    }

    function handleOutsideClick(event: MouseEvent) {
      const target = event.target as Node;
      if (!searchRef.current?.contains(target)) {
        setSearchOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSearchOpen(false);
      }
    }

    window.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("keydown", handleEscape);
    return () => {
      window.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [searchOpen]);

  useEffect(() => {
    if (deferredSearchQuery.length < 3) {
      setSearchLoading(false);
      setSearchError(null);
      setSearchSections([]);
      return;
    }

    const cachedSections = searchCacheRef.current.get(deferredSearchQuery);
    if (cachedSections) {
      setSearchLoading(false);
      setSearchError(null);
      setSearchSections(cachedSections);
      return;
    }

    const controller = new AbortController();
    setSearchLoading(true);
    setSearchError(null);

    void fetch(`/api/shell/search?q=${encodeURIComponent(deferredSearchQuery)}`, {
      signal: controller.signal,
      cache: "no-store"
    })
      .then(async (response) => {
        const result = (await response.json().catch(() => null)) as SearchResponse | null;
        if (!response.ok) {
          throw new Error("Não foi possível consultar a busca global.");
        }

        const nextSections = result?.sections ?? [];
        searchCacheRef.current.set(deferredSearchQuery, nextSections);
        if (searchCacheRef.current.size > SEARCH_CACHE_LIMIT) {
          const oldestKey = searchCacheRef.current.keys().next().value;
          if (oldestKey) {
            searchCacheRef.current.delete(oldestKey);
          }
        }
        setSearchSections(nextSections);
        setSearchLoading(false);
      })
      .catch((error) => {
        if (controller.signal.aborted) {
          return;
        }

        setSearchSections([]);
        setSearchLoading(false);
        setSearchError(error instanceof Error ? error.message : "Falha ao buscar.");
      });

    return () => controller.abort();
  }, [deferredSearchQuery]);

  useEffect(() => {
    if (!searchOpen || searchSections.length === 0) {
      return;
    }

    searchSections
      .flatMap((section) => section.items)
      .slice(0, 6)
      .forEach((item) => {
        router.prefetch(item.href);
      });
  }, [router, searchOpen, searchSections]);

  function handleRouteChange(href: string) {
    setSearchOpen(false);
    setSearchQuery("");
    setSearchSections([]);
    setSearchError(null);
    router.push(href);
  }

  function handleSearchSubmit(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter" || !firstSearchResult) {
      return;
    }

    event.preventDefault();
    handleRouteChange(firstSearchResult.href);
  }

  return (
    <div className={styles.topbarCenter} ref={searchRef}>
      <label className={styles.searchWrap} htmlFor="global-search">
        <Search size={16} className={styles.searchIcon} />
        <input
          id="global-search"
          className={styles.searchInput}
          value={searchQuery}
          onChange={(event) => {
            setSearchQuery(event.target.value);
            setSearchOpen(true);
          }}
          onFocus={() => setSearchOpen(true)}
          onKeyDown={handleSearchSubmit}
          placeholder="Buscar clientes, pets, agenda ou orçamentos"
        />
      </label>

      {searchPanelVisible ? (
        <div className={styles.panelSurface}>
          <div className={styles.panelHeader}>
            <strong>Busca global</strong>
            <span>Digite pelo menos 3 caracteres</span>
          </div>

          {searchLoading ? (
            <div className={styles.panelEmpty}>
              <Loader2 size={16} className={styles.spin} />
              <span>Buscando resultados...</span>
            </div>
          ) : null}

          {!searchLoading &&
          !searchError &&
          deferredSearchQuery.length > 0 &&
          deferredSearchQuery.length < 3 ? (
            <div className={styles.panelEmpty}>
              <span>Continue digitando para buscar com pelo menos 3 caracteres.</span>
            </div>
          ) : null}

          {!searchLoading && searchError ? (
            <div className={styles.panelEmpty}>
              <span>{searchError}</span>
            </div>
          ) : null}

          {!searchLoading &&
          !searchError &&
          deferredSearchQuery.length >= 3 &&
          searchSections.length === 0 ? (
            <div className={styles.panelEmpty}>
              <span>Nenhum resultado encontrado para este termo.</span>
            </div>
          ) : null}

          {!searchLoading &&
            !searchError &&
            searchSections.map((section) => (
              <section key={section.key} className={styles.searchSection}>
                <div className={styles.sectionLabel}>{section.label}</div>
                <div className={styles.searchList}>
                  {section.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={styles.searchResult}
                      data-prefetch-href={item.href}
                      onClick={() => handleRouteChange(item.href)}
                    >
                      <div className={styles.searchResultMain}>
                        <span className={styles.searchResultTitle}>{item.title}</span>
                        <span className={styles.searchResultSubtitle}>{item.subtitle}</span>
                        {item.meta ? <span className={styles.searchResultMeta}>{item.meta}</span> : null}
                      </div>
                      <span className={styles.searchTypeTag}>{searchTypeLabel(item.type)}</span>
                    </button>
                  ))}
                </div>
              </section>
            ))}
        </div>
      ) : null}
    </div>
  );
}

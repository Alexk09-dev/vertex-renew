import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

interface RouterValue {
  path: string;
  segments: string[];
  query: URLSearchParams;
  navigate: (to: string, options?: { replace?: boolean }) => void;
}

const RouterContext = createContext<RouterValue | null>(null);

function currentPath(): string {
  const hash = window.location.hash.replace(/^#/, '').split('?')[0];
  return hash.startsWith('/') ? hash : `/${hash}`;
}

function currentQuery(): URLSearchParams {
  const hash = window.location.hash.replace(/^#/, '');
  const index = hash.indexOf('?');
  return new URLSearchParams(index >= 0 ? hash.slice(index + 1) : '');
}

export function RouterProvider({ children }: { children: React.ReactNode }) {
  const [path, setPath] = useState(currentPath);
  const [query, setQuery] = useState(currentQuery);

  useEffect(() => {
    if (!window.location.hash) window.history.replaceState(null, '', '#/');
    const onHash = () => {
      setPath(currentPath());
      setQuery(currentQuery());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigate = useCallback((to: string, options?: { replace?: boolean }) => {
    const target = `#${to.startsWith('/') ? to : `/${to}`}`;
    if (options?.replace) {
      window.history.replaceState(null, '', target);
      setPath(currentPath());
      setQuery(currentQuery());
    } else if (window.location.hash === target) {
      setPath(currentPath());
      setQuery(currentQuery());
    } else {
      window.location.hash = target;
    }
  }, []);

  const value = useMemo<RouterValue>(
    () => ({
      path,
      segments: path.split('/').filter(Boolean),
      query,
      navigate,
    }),
    [navigate, path, query]
  );

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useRouter(): RouterValue {
  const ctx = useContext(RouterContext);
  if (!ctx) throw new Error('useRouter must be used inside RouterProvider');
  return ctx;
}

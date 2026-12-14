import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { Company, TeamMember } from './types';

export interface Profile {
  id: string;
  email: string;
  company_id: string;
  role: 'owner' | 'admin' | 'member';
}

interface AuthValue {
  session: Session | null;
  profile: Profile | null;
  company: Company | null;
  loading: boolean;
  error: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, companyName: string) => Promise<{ needsConfirmation: boolean }>;
  magicLink: (email: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  reloadProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadProfile = useCallback(async (active: Session | null) => {
    if (!active) {
      setProfile(null);
      setCompany(null);
      return;
    }
    // The signup trigger runs in the same transaction, but give it a moment.
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, email, company_id, role, companies(*)')
        .eq('id', active.user.id)
        .maybeSingle();
      if (data) {
        const row = data as Profile & { companies: Company | Company[] | null };
        const companyRow = Array.isArray(row.companies) ? row.companies[0] : row.companies;
        setProfile({ id: row.id, email: row.email, company_id: row.company_id, role: row.role });
        if (companyRow) setCompany(companyRow);
        return;
      }
      if (error && error.code !== 'PGRST116') {
        setError(error.message);
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 700));
    }
    setError('profile_missing');
  }, []);

  useEffect(() => {
    let mounted = true;
    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!mounted) return;
        setSession(data.session ?? null);
        await loadProfile(data.session ?? null);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next ?? null);
      void loadProfile(next ?? null);
    });
    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const signIn = useCallback(async (email: string, password: string) => {
    setError(null);
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (signInError) throw new Error(signInError.message);
  }, []);

  const signUp = useCallback(async (email: string, password: string, companyName: string) => {
    setError(null);
    const { data, error: signUpError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { company_name: companyName.trim() } },
    });
    if (signUpError) throw new Error(signUpError.message);
    return { needsConfirmation: !data.session };
  }, []);

  const magicLink = useCallback(async (email: string) => {
    setError(null);
    const { error: otpError } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/` },
    });
    if (otpError) throw new Error(otpError.message);
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    setError(null);
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth?reset=1`,
    });
    if (resetError) throw new Error(resetError.message);
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setProfile(null);
    setCompany(null);
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      session,
      profile,
      company,
      loading,
      error,
      signIn,
      signUp,
      magicLink,
      resetPassword,
      signOut,
      reloadProfile: () => loadProfile(session),
    }),
    [company, error, loadProfile, loading, magicLink, profile, resetPassword, session, signIn, signOut, signUp]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}

export type { TeamMember };

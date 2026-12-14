import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './auth';
import { documentPath, invokeEdge, STORAGE_BUCKET, supabase } from './supabase';
import type {
  Alternative,
  AppEvent,
  Benchmark,
  Company,
  Contract,
  Database,
  EventType,
  Language,
  Negotiation,
  NegotiationMessage,
  Notification,
  TeamMember,
  Vendor,
} from './types';
import { annualValue } from './utils';

export interface ContractInput {
  vendor_name: string;
  vendor_website?: string | null;
  category?: string | null;
  product: string;
  price_amount: number;
  currency: Contract['currency'];
  billing_cycle: Contract['billing_cycle'];
  seats_purchased: number;
  seats_used: number | null;
  start_date: string;
  end_date: string;
  notice_days: number;
  auto_renew: boolean;
  price_increase_cap_percent: number | null;
  notes: string | null;
  status: Contract['status'];
  source: Contract['source'];
  document_path?: string | null;
  document_name?: string | null;
}

export interface BenchmarkInput {
  product: string;
  tier: string;
  company_size_bucket: Benchmark['company_size_bucket'];
  price_per_seat: number;
  currency: Benchmark['currency'];
  source: string;
  confidence: Benchmark['confidence'];
  notes: string | null;
}

interface StoreValue {
  db: Database;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  vendorName: (id: string) => string;
  vendorOf: (contract: Contract) => Vendor | undefined;
  contractsOf: (companyId?: string) => Contract[];
  negotiationsFor: (contractId: string) => Negotiation[];
  messagesFor: (negotiationId: string) => NegotiationMessage[];
  alternativesFor: (contractId: string) => Alternative[];
  benchFor: (contract: Contract) => Benchmark | undefined;
  benchmarksFor: (vendorName: string) => Benchmark[];
  unreadCount: number;
  addContract: (input: ContractInput) => Promise<Contract>;
  updateContract: (id: string, input: ContractInput) => Promise<void>;
  deleteContract: (id: string) => Promise<void>;
  createNegotiation: (contractId: string) => Promise<Negotiation>;
  updateNegotiation: (id: string, patch: Partial<Negotiation>) => Promise<void>;
  closeNegotiation: (id: string, finalPrice: number) => Promise<void>;
  addMessage: (
    negotiationId: string,
    message: Omit<NegotiationMessage, 'id' | 'created_at' | 'negotiation_id'>
  ) => Promise<NegotiationMessage>;
  updateMessage: (id: string, patch: Partial<NegotiationMessage>) => Promise<void>;
  addAlternative: (contractId: string, alt: { alt_product: string; alt_price_per_seat: number; notes: string | null }) => Promise<void>;
  removeAlternative: (id: string) => Promise<void>;
  addBenchmark: (input: BenchmarkInput) => Promise<Benchmark>;
  updateBenchmark: (id: string, input: BenchmarkInput) => Promise<void>;
  deleteBenchmark: (id: string) => Promise<void>;
  updateCompany: (patch: Partial<Company>) => Promise<void>;
  inviteMember: (email: string, role?: TeamMember['role']) => Promise<{ ok: boolean; warning?: string }>;
  removeMember: (id: string) => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  logEvent: (type: EventType, payload: Record<string, unknown>) => Promise<void>;
  addVendor: (name: string, website: string | null, category: string | null) => Promise<Vendor>;
  uploadDocument: (file: File) => Promise<{ path: string; name: string }>;
  documentUrl: (path: string) => Promise<string>;
  exportCompanyData: () => Promise<void>;
  deleteCompany: () => Promise<void>;
  sendFeedback: (message: string, page: string) => Promise<void>;
}

const emptyCompany: Company = {
  id: '',
  name: '',
  size_employees: 10,
  default_language: 'sk',
  timezone: 'Europe/Bratislava',
  alert_lead_days: [120, 90, 60, 30, 7],
  llm_daily_limit: 100,
  fee_rate: 20,
  created_at: new Date().toISOString(),
};

const emptyDatabase: Database = {
  company: emptyCompany,
  vendors: [],
  contracts: [],
  negotiations: [],
  messages: [],
  benchmarks: [],
  alternatives: [],
  events: [],
  notifications: [],
  team: [],
};

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const { profile, company: authCompany, session } = useAuth();
  const companyId = profile?.company_id ?? '';
  const [db, setDb] = useState<Database>(emptyDatabase);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loadingRef = useRef(false);

  const reload = useCallback(async () => {
    if (!companyId || !session) {
      setDb(emptyDatabase);
      setLoading(false);
      return;
    }
    if (loadingRef.current) return;
    loadingRef.current = true;
    try {
      setError(null);
      const [company, vendors, contracts, negotiations, messages, benchmarks, alternatives, events, notifications, team] =
        await Promise.all([
          supabase.from('companies').select('*').eq('id', companyId).single(),
          supabase.from('vendors').select('*').order('name'),
          supabase.from('contracts').select('*').order('end_date'),
          supabase.from('negotiations').select('*').order('created_at', { ascending: false }),
          supabase.from('negotiation_messages').select('*').order('created_at'),
          supabase.from('benchmarks').select('*').order('created_at', { ascending: false }),
          supabase.from('alternatives').select('*'),
          supabase.from('events').select('*').order('created_at', { ascending: false }).limit(400),
          supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(100),
          supabase.from('team_members').select('*').order('invited_at'),
        ]);

      const firstError = [company, vendors, contracts, negotiations, messages, benchmarks, alternatives, events, notifications, team]
        .map((result) => result.error)
        .find(Boolean);
      if (firstError) throw new Error(firstError.message);

      setDb({
        company: (company.data as Company) ?? authCompany ?? emptyCompany,
        vendors: (vendors.data ?? []) as Vendor[],
        contracts: (contracts.data ?? []) as Contract[],
        negotiations: (negotiations.data ?? []) as Negotiation[],
        messages: (messages.data ?? []) as NegotiationMessage[],
        benchmarks: (benchmarks.data ?? []) as Benchmark[],
        alternatives: (alternatives.data ?? []) as Alternative[],
        events: (events.data ?? []) as AppEvent[],
        notifications: (notifications.data ?? []) as Notification[],
        team: (team.data ?? []) as TeamMember[],
      });
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'load_failed');
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, [authCompany, companyId, session]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const logEvent = useCallback(
    async (type: EventType, payload: Record<string, unknown>) => {
      if (!companyId) return;
      await supabase.from('events').insert({
        company_id: companyId,
        actor_id: profile?.id ?? null,
        type,
        payload,
      });
    },
    [companyId, profile?.id]
  );

  const addVendor = useCallback(
    async (name: string, website: string | null, category: string | null): Promise<Vendor> => {
      const clean = name.trim();
      const existing = db.vendors.find((vendor) => vendor.name.toLowerCase() === clean.toLowerCase());
      if (existing) return existing;
      const { data, error: insertError } = await supabase
        .from('vendors')
        .insert({ company_id: companyId, name: clean, website, category })
        .select('*')
        .single();
      if (insertError) throw new Error(insertError.message);
      const vendor = data as Vendor;
      setDb((current) => ({ ...current, vendors: [...current.vendors, vendor] }));
      return vendor;
    },
    [companyId, db.vendors]
  );

  const addContract = useCallback(
    async (input: ContractInput): Promise<Contract> => {
      const vendor = await addVendor(input.vendor_name, input.vendor_website ?? null, input.category ?? null);
      const { data, error: insertError } = await supabase
        .from('contracts')
        .insert({
          company_id: companyId,
          vendor_id: vendor.id,
          product: input.product,
          price_amount: input.price_amount,
          currency: input.currency,
          billing_cycle: input.billing_cycle,
          seats_purchased: input.seats_purchased,
          seats_used: input.seats_used,
          start_date: input.start_date,
          end_date: input.end_date,
          notice_days: input.notice_days,
          auto_renew: input.auto_renew,
          price_increase_cap_percent: input.price_increase_cap_percent,
          notes: input.notes,
          status: input.status,
          source: input.source,
          document_path: input.document_path ?? null,
          document_name: input.document_name ?? null,
        })
        .select('*')
        .single();
      if (insertError) throw new Error(insertError.message);
      const contract = data as Contract;
      setDb((current) => ({ ...current, contracts: [contract, ...current.contracts] }));
      await logEvent(input.source === 'manual' ? 'contract.created' : 'contract.imported', {
        contract_id: contract.id,
        vendor: vendor.name,
        source: input.source,
      });
      return contract;
    },
    [addVendor, companyId, logEvent]
  );

  const updateContract = useCallback(
    async (id: string, input: ContractInput) => {
      const vendor = await addVendor(input.vendor_name, input.vendor_website ?? null, input.category ?? null);
      const { data, error: updateError } = await supabase
        .from('contracts')
        .update({
          vendor_id: vendor.id,
          product: input.product,
          price_amount: input.price_amount,
          currency: input.currency,
          billing_cycle: input.billing_cycle,
          seats_purchased: input.seats_purchased,
          seats_used: input.seats_used,
          start_date: input.start_date,
          end_date: input.end_date,
          notice_days: input.notice_days,
          auto_renew: input.auto_renew,
          price_increase_cap_percent: input.price_increase_cap_percent,
          notes: input.notes,
          status: input.status,
          document_path: input.document_path ?? null,
          document_name: input.document_name ?? null,
        })
        .eq('id', id)
        .select('*')
        .single();
      if (updateError) throw new Error(updateError.message);
      setDb((current) => ({
        ...current,
        contracts: current.contracts.map((contract) => (contract.id === id ? (data as Contract) : contract)),
      }));
      await logEvent('contract.updated', { contract_id: id });
    },
    [addVendor, logEvent]
  );

  const deleteContract = useCallback(
    async (id: string) => {
      const contract = db.contracts.find((item) => item.id === id);
      const { error: deleteError } = await supabase.from('contracts').delete().eq('id', id);
      if (deleteError) throw new Error(deleteError.message);
      if (contract?.document_path) {
        await supabase.storage.from(STORAGE_BUCKET).remove([contract.document_path]);
      }
      setDb((current) => ({
        ...current,
        contracts: current.contracts.filter((item) => item.id !== id),
        negotiations: current.negotiations.filter((item) => item.contract_id !== id),
        alternatives: current.alternatives.filter((item) => item.contract_id !== id),
      }));
      await logEvent('contract.deleted', { contract_id: id });
    },
    [db.contracts, logEvent]
  );

  const createNegotiation = useCallback(
    async (contractId: string): Promise<Negotiation> => {
      const contract = db.contracts.find((item) => item.id === contractId);
      const { data, error: insertError } = await supabase
        .from('negotiations')
        .insert({
          contract_id: contractId,
          status: 'draft',
          original_price: contract ? annualValue(contract.price_amount, contract.billing_cycle) : 0,
        })
        .select('*')
        .single();
      if (insertError) throw new Error(insertError.message);
      const negotiation = data as Negotiation;
      await supabase.from('contracts').update({ status: 'negotiating' }).eq('id', contractId);
      setDb((current) => ({
        ...current,
        negotiations: [negotiation, ...current.negotiations],
        contracts: current.contracts.map((item) =>
          item.id === contractId ? { ...item, status: 'negotiating' } : item
        ),
      }));
      return negotiation;
    },
    [db.contracts]
  );

  const updateNegotiation = useCallback(
    async (id: string, patch: Partial<Negotiation>) => {
      const { data, error: updateError } = await supabase
        .from('negotiations')
        .update(patch)
        .eq('id', id)
        .select('*')
        .single();
      if (updateError) throw new Error(updateError.message);
      setDb((current) => ({
        ...current,
        negotiations: current.negotiations.map((item) => (item.id === id ? (data as Negotiation) : item)),
      }));
    },
    []
  );

  const closeNegotiation = useCallback(
    async (id: string, finalPrice: number) => {
      const negotiation = db.negotiations.find((item) => item.id === id);
      if (!negotiation) return;
      const { data, error: closeError } = await supabase
        .from('negotiations')
        .update({ status: 'closed', final_price: finalPrice })
        .eq('id', id)
        .select('*')
        .single();
      if (closeError) throw new Error(closeError.message);
      await supabase
        .from('contracts')
        .update({ status: 'renewed', price_amount: finalPrice })
        .eq('id', negotiation.contract_id);
      setDb((current) => ({
        ...current,
        negotiations: current.negotiations.map((item) => (item.id === id ? (data as Negotiation) : item)),
        contracts: current.contracts.map((item) =>
          item.id === negotiation.contract_id
            ? { ...item, status: 'renewed', price_amount: finalPrice }
            : item
        ),
      }));
      await logEvent('negotiation.closed', {
        negotiation_id: id,
        final_price: finalPrice,
        savings: (data as Negotiation).savings_amount,
      });
    },
    [db.negotiations, logEvent]
  );

  const addMessage = useCallback(
    async (
      negotiationId: string,
      message: Omit<NegotiationMessage, 'id' | 'created_at' | 'negotiation_id'>
    ): Promise<NegotiationMessage> => {
      const { data, error: insertError } = await supabase
        .from('negotiation_messages')
        .insert({ ...message, negotiation_id: negotiationId })
        .select('*')
        .single();
      if (insertError) throw new Error(insertError.message);
      const created = data as NegotiationMessage;
      setDb((current) => ({
        ...current,
        messages: [...current.messages, created],
        negotiations: current.negotiations.map((item) =>
          item.id === negotiationId && item.status === 'draft'
            ? { ...item, status: 'awaiting_approval' }
            : item
        ),
      }));
      return created;
    },
    []
  );

  const updateMessage = useCallback(
    async (id: string, patch: Partial<NegotiationMessage>) => {
      const { data, error: updateError } = await supabase
        .from('negotiation_messages')
        .update(patch)
        .eq('id', id)
        .select('*')
        .single();
      if (updateError) throw new Error(updateError.message);
      const updated = data as NegotiationMessage;
      setDb((current) => ({
        ...current,
        messages: current.messages.map((item) => (item.id === id ? updated : item)),
        negotiations: current.negotiations.map((negotiation) => {
          if (negotiation.id !== updated.negotiation_id) return negotiation;
          if (patch.status === 'sent') return { ...negotiation, status: 'sent' };
          return negotiation;
        }),
      }));
      if (patch.status === 'approved') await logEvent('message.approved', { message_id: id });
      if (patch.status === 'sent') await logEvent('message.sent', { message_id: id });
    },
    [logEvent]
  );

  const addAlternative = useCallback(
    async (contractId: string, alt: { alt_product: string; alt_price_per_seat: number; notes: string | null }) => {
      const { data, error: insertError } = await supabase
        .from('alternatives')
        .insert({ contract_id: contractId, ...alt })
        .select('*')
        .single();
      if (insertError) throw new Error(insertError.message);
      setDb((current) => ({ ...current, alternatives: [...current.alternatives, data as Alternative] }));
    },
    []
  );

  const removeAlternative = useCallback(async (id: string) => {
    const { error: deleteError } = await supabase.from('alternatives').delete().eq('id', id);
    if (deleteError) throw new Error(deleteError.message);
    setDb((current) => ({ ...current, alternatives: current.alternatives.filter((item) => item.id !== id) }));
  }, []);

  const addBenchmark = useCallback(
    async (input: BenchmarkInput): Promise<Benchmark> => {
      const { data, error: insertError } = await supabase
        .from('benchmarks')
        .insert({ ...input, company_id: companyId })
        .select('*')
        .single();
      if (insertError) throw new Error(insertError.message);
      const benchmark = data as Benchmark;
      setDb((current) => ({ ...current, benchmarks: [benchmark, ...current.benchmarks] }));
      return benchmark;
    },
    [companyId]
  );

  const updateBenchmark = useCallback(async (id: string, input: BenchmarkInput) => {
    const { data, error: updateError } = await supabase
      .from('benchmarks')
      .update(input)
      .eq('id', id)
      .select('*')
      .single();
    if (updateError) throw new Error(updateError.message);
    setDb((current) => ({
      ...current,
      benchmarks: current.benchmarks.map((item) => (item.id === id ? (data as Benchmark) : item)),
    }));
  }, []);

  const deleteBenchmark = useCallback(async (id: string) => {
    const { error: deleteError } = await supabase.from('benchmarks').delete().eq('id', id);
    if (deleteError) throw new Error(deleteError.message);
    setDb((current) => ({ ...current, benchmarks: current.benchmarks.filter((item) => item.id !== id) }));
  }, []);

  const updateCompany = useCallback(
    async (patch: Partial<Company>) => {
      const { data, error: updateError } = await supabase
        .from('companies')
        .update(patch)
        .eq('id', companyId)
        .select('*')
        .single();
      if (updateError) throw new Error(updateError.message);
      setDb((current) => ({ ...current, company: data as Company }));
    },
    [companyId]
  );

  const inviteMember = useCallback(async (email: string, role: TeamMember['role'] = 'member') => {
    return await invokeEdge<{ ok: boolean; warning?: string }>('invite-member', { email, role });
  }, []);

  const removeMember = useCallback(async (id: string) => {
    const { error: deleteError } = await supabase.from('team_members').delete().eq('id', id);
    if (deleteError) throw new Error(deleteError.message);
    setDb((current) => ({ ...current, team: current.team.filter((item) => item.id !== id) }));
  }, []);

  const markNotificationRead = useCallback(async (id: string) => {
    await supabase.from('notifications').update({ read: true }).eq('id', id);
    setDb((current) => ({
      ...current,
      notifications: current.notifications.map((item) => (item.id === id ? { ...item, read: true } : item)),
    }));
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    await supabase.from('notifications').update({ read: true }).eq('company_id', companyId).eq('read', false);
    setDb((current) => ({
      ...current,
      notifications: current.notifications.map((item) => ({ ...item, read: true })),
    }));
  }, [companyId]);

  const uploadDocument = useCallback(
    async (file: File) => {
      const path = documentPath(companyId, file.name);
      const { error: uploadError } = await supabase.storage
        .from(STORAGE_BUCKET)
        .upload(path, file, { contentType: file.type || 'application/octet-stream', upsert: false });
      if (uploadError) throw new Error(uploadError.message);
      return { path, name: file.name };
    },
    [companyId]
  );

  const documentUrl = useCallback(async (path: string) => {
    const { data, error: signedError } = await supabase.storage
      .from(STORAGE_BUCKET)
      .createSignedUrl(path, 60 * 10);
    if (signedError) throw new Error(signedError.message);
    return data.signedUrl;
  }, []);

  const exportCompanyData = useCallback(async () => {
    const payload = {
      exported_at: new Date().toISOString(),
      company: db.company,
      vendors: db.vendors,
      contracts: db.contracts,
      negotiations: db.negotiations,
      negotiation_messages: db.messages,
      benchmarks: db.benchmarks,
      alternatives: db.alternatives,
      events: db.events,
      notifications: db.notifications,
      team_members: db.team,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `vertex-renew-${db.company.name || 'company'}-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }, [db]);

  const deleteCompany = useCallback(async () => {
    await invokeEdge('delete-company', {});
  }, []);

  const sendFeedback = useCallback(
    async (message: string, page: string) => {
      const { error: insertError } = await supabase.from('feedback').insert({
        company_id: companyId,
        user_id: profile?.id ?? null,
        message,
        page,
      });
      if (insertError) throw new Error(insertError.message);
    },
    [companyId, profile?.id]
  );

  const value = useMemo<StoreValue>(() => {
    const vendorName = (id: string) => db.vendors.find((item) => item.id === id)?.name ?? '—';
    const benchmarksFor = (name: string) =>
      db.benchmarks.filter((benchmark) => benchmark.product.toLowerCase() === name.toLowerCase());
    return {
      db,
      loading,
      error,
      reload,
      vendorName,
      vendorOf: (contract) => db.vendors.find((item) => item.id === contract.vendor_id),
      contractsOf: (companyIdFilter) =>
        db.contracts.filter((contract) => (companyIdFilter ? contract.company_id === companyIdFilter : true)),
      negotiationsFor: (contractId) => db.negotiations.filter((item) => item.contract_id === contractId),
      messagesFor: (negotiationId) =>
        db.messages
          .filter((item) => item.negotiation_id === negotiationId)
          .sort((a, b) => a.created_at.localeCompare(b.created_at)),
      alternativesFor: (contractId) => db.alternatives.filter((item) => item.contract_id === contractId),
      benchFor: (contract) => {
        const vendor = db.vendors.find((item) => item.id === contract.vendor_id);
        if (!vendor) return undefined;
        const rows = benchmarksFor(vendor.name);
        return (
          rows.find((row) => row.tier.toLowerCase() === contract.product.toLowerCase()) ?? rows[0]
        );
      },
      benchmarksFor,
      unreadCount: db.notifications.filter((item) => !item.read).length,
      addContract,
      updateContract,
      deleteContract,
      createNegotiation,
      updateNegotiation,
      closeNegotiation,
      addMessage,
      updateMessage,
      addAlternative,
      removeAlternative,
      addBenchmark,
      updateBenchmark,
      deleteBenchmark,
      updateCompany,
      inviteMember,
      removeMember,
      markNotificationRead,
      markAllNotificationsRead,
      logEvent,
      addVendor,
      uploadDocument,
      documentUrl,
      exportCompanyData,
      deleteCompany,
      sendFeedback,
    };
  }, [
    addAlternative,
    addBenchmark,
    addContract,
    addMessage,
    addVendor,
    closeNegotiation,
    createNegotiation,
    db,
    deleteBenchmark,
    deleteContract,
    deleteCompany,
    documentUrl,
    error,
    exportCompanyData,
    inviteMember,
    loading,
    logEvent,
    markAllNotificationsRead,
    markNotificationRead,
    reload,
    removeAlternative,
    removeMember,
    sendFeedback,
    updateBenchmark,
    updateCompany,
    updateContract,
    updateMessage,
    updateNegotiation,
    uploadDocument,
  ]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}

export const MESSAGE_LANGUAGES: Language[] = ['sk', 'en', 'cz'];

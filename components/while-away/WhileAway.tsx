"use client";

import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppData } from '../../data/data';
import {
  getSupabaseClient,
  getSupabaseErrorMessage,
  getSupabaseSetupError,
  type AwayActivity,
  type AwayActivityAction,
  type AwayActor
} from '../../lib/supabase';

type WhileAwayProps = {
  data: AppData;
  day: number;
  active: boolean;
};

function isAwayActivity(value: unknown): value is AwayActivity {
  return typeof value === 'object'
    && value !== null
    && 'id' in value
    && typeof value.id === 'string'
    && 'actor' in value
    && (value.actor === 'erick' || value.actor === 'rafaela')
    && 'action' in value
    && (
      value.action === 'opened_page'
      || value.action === 'miss_you'
      || value.action === 'smile_reason'
      || value.action === 'reveal_message'
      || value.action === 'checklist_checked'
      || value.action === 'checklist_unchecked'
    )
    && 'item_index' in value
    && (value.item_index === null || typeof value.item_index === 'number')
    && 'created_at' in value
    && typeof value.created_at === 'string';
}

export default function WhileAway({ data, day, active }: WhileAwayProps) {
  const [saudade, setSaudade] = useState('Toque para receber um abraço em palavras.');
  const [motivo, setMotivo] = useState('');
  const [reveal, setReveal] = useState('');
  const [done, setDone] = useState<Record<number, boolean>>({});
  const [actor, setActor] = useState<AwayActor | ''>('');
  const [activityNotice, setActivityNotice] = useState('');
  const [activityError, setActivityError] = useState<string | null>(null);
  const [identityError, setIdentityError] = useState<string | null>(null);
  const [realtimeState, setRealtimeState] = useState<'connecting' | 'connected' | 'disconnected'>('connecting');
  const [realtimeError, setRealtimeError] = useState<string | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | 'unsupported'>('unsupported');
  const [requestingPermission, setRequestingPermission] = useState(false);
  const [notificationError, setNotificationError] = useState<string | null>(null);
  const [loadingChecklist, setLoadingChecklist] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savingIndex, setSavingIndex] = useState<number | null>(null);
  const [reloadChecklist, setReloadChecklist] = useState(0);
  const openedPage = useRef(false);
  const setupError = getSupabaseSetupError();
  const supabase = setupError ? null : getSupabaseClient();
  const randomItem = (key: 'sau' | 'mot'): string => {
    const items = data[key];
    return items[Math.floor(Math.random() * items.length)];
  };

  useEffect(() => {
    try {
      const savedActor = window.localStorage.getItem('while-away-actor');
      if (savedActor === 'erick' || savedActor === 'rafaela') setActor(savedActor);
    } catch (error) {
      setIdentityError(`Não foi possível carregar a identificação salva: ${getSupabaseErrorMessage(error)}`);
    }

    if ('Notification' in window) setNotificationPermission(window.Notification.permission);
  }, []);

  const updateActor = (value: string) => {
    const selectedActor = value === 'erick' || value === 'rafaela' ? value : '';
    setActor(selectedActor);
    setIdentityError(null);
    setActivityNotice('');
    setActivityError(null);

    try {
      if (selectedActor) window.localStorage.setItem('while-away-actor', selectedActor);
      else window.localStorage.removeItem('while-away-actor');
    } catch (error) {
      setIdentityError(`Não foi possível salvar a identificação neste navegador: ${getSupabaseErrorMessage(error)}`);
    }
  };

  const recordActivity = useCallback(async (action: AwayActivityAction, itemIndex?: number) => {
    if (!supabase || !actor) return;

    setActivityError(null);
    try {
      const { error } = await supabase
        .from('while_away_activities')
        .insert({ actor, action, item_index: itemIndex ?? null });

      if (error) throw error;
    } catch (error) {
      setActivityError(`Não foi possível registrar essa atividade: ${getSupabaseErrorMessage(error)}`);
    }
  }, [actor, supabase]);

  const describeActivity = useCallback((activity: AwayActivity): string => {
    if (activity.action === 'opened_page') return 'abriu “Enquanto isso” e viu a mensagem da semana e as surpresas.';
    if (activity.action === 'miss_you') return 'tocou em “Estou com saudade”.';
    if (activity.action === 'smile_reason') return 'pediu outro motivo para sorrir.';
    if (activity.action === 'reveal_message') return 'revelou uma mensagem.';

    const item = activity.item_index === null ? undefined : data.todo[activity.item_index];
    if (activity.action === 'checklist_checked') {
      return item ? `marcou “${item}” para quando vocês se reencontrarem.` : 'marcou um plano para quando vocês se reencontrarem.';
    }
    return item ? `desmarcou “${item}” da lista de planos.` : 'desmarcou um plano da lista.';
  }, [data.todo]);

  useEffect(() => {
    if (!active) {
      openedPage.current = false;
      return;
    }
    if (actor !== 'rafaela' || !supabase || openedPage.current) return;
    openedPage.current = true;
    void recordActivity('opened_page');
  }, [active, actor, recordActivity, supabase]);

  useEffect(() => {
    if (actor !== 'erick' || !supabase) {
      setRealtimeState('disconnected');
      return;
    }

    let active = true;
    setRealtimeState('connecting');
    setRealtimeError(null);
    const channel = supabase
      .channel('while-away-activities')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'while_away_activities', filter: 'actor=eq.rafaela' },
        (payload) => {
          const incoming: unknown = payload.new;
          if (!active || !isAwayActivity(incoming) || incoming.actor !== 'rafaela') return;

          const description = describeActivity(incoming);
          const message = `Rafaela ${description}`;
          setActivityNotice(message);

          if ('Notification' in window && window.Notification.permission === 'granted') {
            try {
              new window.Notification('Rafaela está em “Enquanto isso”', { body: description });
            } catch (error) {
              setNotificationError(`Não foi possível exibir a notificação do navegador: ${getSupabaseErrorMessage(error)}`);
            }
          }
        }
      )
      .subscribe((status) => {
        if (!active) return;
        if (status === 'SUBSCRIBED') {
          setRealtimeState('connected');
          setRealtimeError(null);
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setRealtimeState('disconnected');
          setRealtimeError('A conexão ao vivo falhou. Confira se while_away_activities foi habilitada no Realtime do Supabase.');
        } else if (status === 'CLOSED') {
          setRealtimeState('disconnected');
        }
      });

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [actor, describeActivity, supabase]);

  const enableNotifications = async () => {
    if (!('Notification' in window)) {
      setNotificationPermission('unsupported');
      return;
    }

    setRequestingPermission(true);
    setNotificationError(null);
    try {
      setNotificationPermission(await window.Notification.requestPermission());
    } catch (error) {
      setNotificationError(`Não foi possível ativar as notificações: ${getSupabaseErrorMessage(error)}`);
    } finally {
      setRequestingPermission(false);
    }
  };

  useEffect(() => {
    if (!active || !supabase || setupError) {
      if (active) setLoadingChecklist(false);
      return;
    }

    let isMounted = true;
    const loadChecklist = async () => {
      setLoadingChecklist(true);
      setLoadError(null);

      try {
        const { data: rows, error } = await supabase
          .from('away_checklist')
          .select('item_index, checked');

        if (error) throw error;
        if (isMounted) {
          const checkedItems: Record<number, boolean> = {};
          rows.forEach(({ item_index, checked }) => {
            checkedItems[item_index] = checked;
          });
          setDone(checkedItems);
        }
      } catch (error) {
        if (isMounted) setLoadError(`Não foi possível carregar as marcações: ${getSupabaseErrorMessage(error)}`);
      } finally {
        if (isMounted) setLoadingChecklist(false);
      }
    };

    void loadChecklist();
    return () => {
      isMounted = false;
    };
  }, [active, supabase, setupError, reloadChecklist]);

  const updateChecklist = async (itemIndex: number, checked: boolean) => {
    if (!supabase || loadError || savingIndex !== null) return;

    const previousValue = !!done[itemIndex];
    setDone((current) => ({ ...current, [itemIndex]: checked }));
    setSavingIndex(itemIndex);
    setSaveError(null);

    try {
      const { error } = await supabase
        .from('away_checklist')
        .upsert({ item_index: itemIndex, checked }, { onConflict: 'item_index' });

      if (error) throw error;
      void recordActivity(checked ? 'checklist_checked' : 'checklist_unchecked', itemIndex);
    } catch (error) {
      setDone((current) => ({ ...current, [itemIndex]: previousValue }));
      setSaveError(`Não foi possível salvar a marcação: ${getSupabaseErrorMessage(error)}`);
    } finally {
      setSavingIndex(null);
    }
  };

  return (
    <>
      <h2>Enquanto você estiver <em>aí...</em></h2>
      <section className="card away-notifications">
        <div className="mono">Acompanhar esta página</div>
        <p className="muted">Escolha quem está usando para registrar a visita e as ações. A identificação fica salva neste navegador.</p>
        <label htmlFor="while-away-actor">Quem está usando?</label>
        <select id="while-away-actor" value={actor} onChange={(event) => updateActor(event.target.value)}>
          <option value="">Escolha uma opção</option>
          <option value="erick">Erick</option>
          <option value="rafaela">Rafaela</option>
        </select>
        {actor === 'erick' && (
          <>
            <button type="button" onClick={() => void enableNotifications()} disabled={requestingPermission || notificationPermission === 'granted'}>
              {requestingPermission ? 'Ativando...' : notificationPermission === 'granted' ? 'Notificações ativadas' : 'Ativar notificações neste navegador'}
            </button>
            <p className="muted" role="status">
              {notificationPermission === 'unsupported'
                ? 'Este navegador não oferece notificações nativas; o aviso ao vivo na página continua disponível.'
                : notificationPermission === 'denied'
                  ? 'As notificações estão bloqueadas no navegador. Você ainda verá os avisos enquanto esta página estiver aberta.'
                  : 'Os avisos chegam enquanto “Enquanto isso” estiver aberto; o navegador pedirá sua permissão.'}
            </p>
            <p className={`mural-connection ${realtimeState}`} role="status">
              {realtimeState === 'connected' ? 'Avisos ao vivo conectados' : realtimeState === 'connecting' ? 'Conectando os avisos...' : 'Avisos ao vivo desconectados'}
            </p>
            {realtimeError && <p className="presence-error" role="alert">{realtimeError}</p>}
            {activityNotice && <p className="away-activity-notice" aria-live="polite">{activityNotice}</p>}
            {notificationError && <p className="presence-error" role="alert">{notificationError}</p>}
          </>
        )}
        {actor === 'rafaela' && <p className="muted">Pronto — sua visita e suas ações nesta página serão avisadas ao Erick.</p>}
        {!actor && <p className="muted">Selecione seu nome para que suas ações possam ser identificadas.</p>}
        {identityError && <p className="presence-error" role="alert">{identityError}</p>}
        {activityError && <p className="presence-error" role="alert">{activityError}</p>}
        {setupError && <p className="presence-error" role="alert">{setupError}</p>}
      </section>
      <div className="g2">
        <section className="card">
          <div className="mono">Mensagem da semana · {Math.floor(Math.max(0, day) / 7) + 1}</div>
          <p>{data.sem[Math.min(Math.floor(Math.max(0, day) / 7), data.sem.length - 1)]}</p>
        </section>
        <section className="card">
          <div className="mono">Estou com saudade</div>
          <p>{saudade}</p>
          <button onClick={() => {
            setSaudade(randomItem('sau'));
            void recordActivity('miss_you');
          }}>Estou com saudade</button>
        </section>
        <section className="card">
          <div className="mono">Motivos para sorrir</div>
          <p>{motivo || 'Às vezes, tudo que a gente precisa é de um pequeno motivo para sorrir.'}</p>
          <button onClick={() => {
            setMotivo(randomItem('mot'));
            void recordActivity('smile_reason');
          }}>Outro motivo</button>
        </section>
        <section className="card">
          <div className="mono">Quero te contar uma coisa</div>
          <p>{reveal || 'Tem uma coisa que quero que você saiba...'}</p>
          <button onClick={() => {
            setReveal(data.conta);
            void recordActivity('reveal_message');
          }}>Revelar</button>
        </section>
      </div>
      <h3 className="section-title">Surpresas desbloqueáveis</h3>
      <div className="g2">
        {data.sur.map(surprise => (
          <section className="card" key={surprise[0]}>
            <div className="mono">{surprise[0]} dias</div>
            <h3>{surprise[1]}</h3>
            <p>{day >= surprise[0] ? surprise[2] : `🔒 Libera ao completar ${surprise[0]} dias.`}</p>
          </section>
        ))}
      </div>
      <h3 className="section-title">Quando você voltar, nós vamos…</h3>
      <section className="card checklist">
        {setupError && <p className="presence-error" role="alert">{setupError}</p>}
        {loadingChecklist && <p className="muted">Carregando as marcações...</p>}
        {loadError && (
          <div role="alert">
            <p className="presence-error">{loadError}</p>
            <button type="button" onClick={() => setReloadChecklist((value) => value + 1)}>
              Tentar novamente
            </button>
          </div>
        )}
        {saveError && <p className="presence-error" role="alert">{saveError}</p>}
        {data.todo.map((item, index) => (
          <label key={index}>
            <input
              type="checkbox"
              checked={!!done[index]}
              disabled={!!setupError || loadingChecklist || !!loadError || savingIndex !== null}
              onChange={(event) => void updateChecklist(index, event.currentTarget.checked)}
            />
            <span>{item}</span>
          </label>
        ))}
      </section>
    </>
  );
}

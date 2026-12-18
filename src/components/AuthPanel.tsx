import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

type Mode = 'login' | 'signup' | 'reset' | 'new-password';

// Demo-stage kill switch: do not collect or send account credentials before launch approval.
const authEnabled = false;

export default function AuthPanel() {
  const [mode, setMode] = useState<Mode>('login');
  const [session, setSession] = useState<Session | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!supabase || !authEnabled) return;
    let alive = true;
    supabase.auth.getSession().then(({ data }) => { if (alive) setSession(data.session); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      if (event === 'PASSWORD_RECOVERY') { setMode('new-password'); setMessage('Установите новый пароль.'); }
    });
    return () => { alive = false; subscription.unsubscribe(); };
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage(''); setError('');
    if (!authEnabled) { setError('Регистрация и вход временно отключены. Не вводите реальные email и пароли.'); return; }
    if (!supabase) { setError('Supabase не настроен в окружении приложения.'); return; }
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') ?? '').trim();
    const password = String(form.get('password') ?? '');
    const displayName = String(form.get('display_name') ?? '').trim();
    setBusy(true);
    try {
      if (mode === 'signup') {
        const { error: authError } = await supabase.auth.signUp({
          email, password,
          options: { data: { display_name: displayName } },
        });
        if (authError) throw authError;
        setMessage('Если адрес подтверждён, на него придёт письмо для завершения регистрации.');
        setMode('login');
      } else if (mode === 'new-password') {
        const { error: authError } = await supabase.auth.updateUser({ password });
        if (authError) throw authError;
        setMessage('Пароль обновлён.');
        setMode('login');
      } else if (mode === 'login') {
        const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
        if (authError) throw authError;
        setMessage('Вход выполнен.');
      } else {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/`,
        });
        if (authError) throw authError;
        setMessage('Если аккаунт существует, инструкция по восстановлению отправлена на почту.');
      }
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : 'Неизвестная ошибка';
      setError(detail);
    } finally { setBusy(false); }
  };

  const signOut = async () => {
    if (!authEnabled || !supabase) return;
    setBusy(true); setError(''); setMessage('');
    const { error: authError } = await supabase.auth.signOut();
    if (authError) setError(authError.message);
    else setMessage('Вы вышли из аккаунта.');
    setBusy(false);
  };

  return <section className="auth-panel" id="account" aria-labelledby="account-title">
    <div className="auth-copy"><span className="form-kicker">АККАУНТ</span><h2 id="account-title">Личный<br/><em>кабинет</em></h2><p>Публичные разделы доступны без регистрации. Аккаунт пока используется только для входа и управления сессией.</p></div>
    <div className="auth-card">
      {!authEnabled && <p className="auth-message" role="status">Регистрация и вход подготовлены, но отключены на демонстрационном этапе. Не вводите реальные email и пароли.</p>}
      {!supabase && <p className="auth-error" role="alert">Supabase не настроен. Проверьте переменные окружения и пересоберите приложение.</p>}
      {session && mode !== 'new-password' ? <div className="auth-signed-in"><span className="auth-status">Вы вошли как</span><strong>{session.user.email}</strong><p>Роль назначается сервером. Публичная регистрация всегда создаёт обычный аккаунт USER.</p><button className="button button-dark" type="button" onClick={signOut} disabled={busy}>{busy ? 'Выходим…' : 'Выйти'}</button></div> : <>
        {mode !== 'new-password' && <div className="auth-tabs" role="tablist" aria-label="Действие аккаунта">
          <button type="button" role="tab" aria-selected={mode === 'login'} onClick={() => { setMode('login'); setError(''); setMessage(''); }}>Вход</button>
          <button type="button" role="tab" aria-selected={mode === 'signup'} onClick={() => { setMode('signup'); setError(''); setMessage(''); }}>Регистрация</button>
        </div>}
        <form className="auth-form" onSubmit={submit}>
          {mode === 'signup' && <><label htmlFor="auth-name">ИМЯ</label><input id="auth-name" name="display_name" autoComplete="name" minLength={2} maxLength={100} required disabled={!authEnabled}/></>}
          <label htmlFor="auth-email">EMAIL</label><input id="auth-email" name="email" type="email" autoComplete="email" maxLength={254} required disabled={!authEnabled}/>
          {mode !== 'reset' && <><label htmlFor="auth-password">{mode === 'new-password' ? 'НОВЫЙ ПАРОЛЬ' : 'ПАРОЛЬ'}</label><input id="auth-password" name="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'signup' || mode === 'new-password' ? 10 : 1} maxLength={128} required disabled={!authEnabled}/>{(mode === 'signup' || mode === 'new-password') && <small>Не менее 10 символов.</small>}</>}
          <button className="button button-dark" type="submit" disabled={busy || !supabase || !authEnabled}>{busy ? 'Подождите…' : mode === 'signup' ? 'Создать USER-аккаунт' : mode === 'reset' ? 'Отправить ссылку' : mode === 'new-password' ? 'Сохранить пароль' : 'Войти'}</button>
        </form>
        {(mode === 'login' || mode === 'reset') && <button type="button" className="auth-reset" onClick={() => { setMode(mode === 'reset' ? 'login' : 'reset'); setError(''); setMessage(''); }}>{mode === 'reset' ? 'Назад ко входу' : 'Забыли пароль?'}</button>}
      </>}
      {error && <p className="auth-error" role="alert">{error}</p>}
      {message && <p className="auth-message" role="status">{message}</p>}
    </div>
  </section>;
}

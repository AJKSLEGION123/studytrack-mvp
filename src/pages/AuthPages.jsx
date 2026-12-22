import { useEffect, useState } from "react";
import { api } from "../api/client.js";
import { FormError, PasswordField, TextField } from "../components/Field.jsx";
import { PublicLayout } from "../components/PublicLayout.jsx";
import { RecoveryCode } from "../components/RecoveryCode.jsx";
import { emailError, nameError, PASSWORD_MIN, passwordError } from "../domain/account.js";
import { useAsyncAction } from "../hooks/useAsyncAction.js";
import { Link, navigate } from "../hooks/useRoute.jsx";
import { useTitle } from "../hooks/useTitle.js";
import { useSession } from "../state/session.jsx";

const openApp = () => navigate("/app", { replace: true });

function AuthLayout({ title, text, children }) {
  useTitle(title);
  return (
    <PublicLayout>
      <div className="auth">
        <h1>{title}</h1>
        {text && <p className="muted">{text}</p>}
        {children}
      </div>
    </PublicLayout>
  );
}

/** Состояние формы: значения, ошибки полей и отправка. `check` возвращает ошибки по именам полей. */
function useForm(initial, check, submit) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const action = useAsyncAction(submit);

  function field(name) {
    return {
      value: values[name],
      error: errors[name],
      onChange(value) {
        setValues((previous) => ({ ...previous, [name]: value }));
        setErrors((previous) => ({ ...previous, [name]: "" }));
      },
    };
  }

  function handleSubmit(event) {
    event.preventDefault();
    const found = check(values);
    setErrors(found);
    if (!Object.values(found).some(Boolean)) return action.run(values);
    const form = event.currentTarget;
    return requestAnimationFrame(() => form.querySelector("[aria-invalid]")?.focus());
  }

  return { field, handleSubmit, isBusy: action.isBusy, error: action.error };
}

/** Уже вошедшего человека со страниц входа отправляет в приложение. */
function useSignedInRedirect(isPaused = false) {
  const { user, isChecking, isExpired } = useSession();
  // Пока сервер не ответил, неизвестно, жива ли сессия: иначе с истёкшей на эту страницу было бы не попасть.
  const shouldLeave = Boolean(user) && !isChecking && !isExpired && !isPaused;
  useEffect(() => {
    if (shouldLeave) openApp();
  }, [shouldLeave]);
}

/** Показывает код восстановления и только потом впускает в приложение. */
function useRecoveryStep() {
  const { signIn } = useSession();
  const [result, setResult] = useState(null);
  useSignedInRedirect(Boolean(result));
  return {
    setResult,
    screen: result && (
      <AuthLayout title="Код восстановления">
        <RecoveryCode
          code={result.recoveryCode}
          email={result.user.email}
          onDone={() => {
            signIn(result.user);
            openApp();
          }}
        />
      </AuthLayout>
    ),
  };
}

export function LoginPage() {
  const { user, signIn } = useSession();
  useSignedInRedirect();
  const form = useForm(
    { email: user?.email ?? "", password: "" },
    ({ email, password }) => ({ email: emailError(email), password: password ? "" : "Введите пароль." }),
    async (values) => {
      signIn((await api.post("/auth/login", values)).user);
      openApp();
    }
  );

  return (
    <AuthLayout title="Вход">
      <form onSubmit={form.handleSubmit} noValidate>
        <TextField label="Email" type="email" autoComplete="username" placeholder="name@example.com" {...form.field("email")} />
        <PasswordField label="Пароль" autoComplete="current-password" {...form.field("password")} />
        <FormError>{form.error}</FormError>
        <button type="submit" className="btn btn-primary btn-wide" disabled={form.isBusy}>
          {form.isBusy ? "Вхожу…" : "Войти"}
        </button>
      </form>
      <p className="auth-links">
        <Link href="/recover">Забыли пароль?</Link>
        <span>
          Нет аккаунта? <Link href="/register">Создать</Link>
        </span>
      </p>
    </AuthLayout>
  );
}

export function RegisterPage() {
  const { screen, setResult } = useRecoveryStep();
  const form = useForm(
    { name: "", email: "", password: "" },
    ({ name, email, password }) => ({ name: nameError(name), email: emailError(email), password: passwordError(password, email) }),
    async (values) => {
      const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
      setResult(await api.post("/auth/register", { ...values, timeZone }));
    }
  );
  if (screen) return screen;

  return (
    <AuthLayout title="Создать аккаунт" text="Задания будут на всех ваших устройствах. Письмо с подтверждением ждать не нужно.">
      <form onSubmit={form.handleSubmit} noValidate>
        <TextField label="Имя" autoComplete="given-name" maxLength={60} {...form.field("name")} />
        <TextField label="Email" type="email" autoComplete="username" placeholder="name@example.com" {...form.field("email")} />
        <PasswordField
          label="Пароль"
          autoComplete="new-password"
          hint={`Не короче ${PASSWORD_MIN} символов. Лучше несколько слов подряд.`}
          {...form.field("password")}
        />
        <FormError>{form.error}</FormError>
        <button type="submit" className="btn btn-primary btn-wide" disabled={form.isBusy}>
          {form.isBusy ? "Создаю…" : "Создать аккаунт"}
        </button>
      </form>
      <p className="auth-links">
        <span>
          Уже есть аккаунт? <Link href="/login">Войти</Link>
        </span>
        <Link href="/privacy">Какие данные хранятся</Link>
      </p>
    </AuthLayout>
  );
}

export function RecoverPage() {
  const { screen, setResult } = useRecoveryStep();
  const form = useForm(
    { email: "", code: "", password: "" },
    ({ email, code, password }) => ({
      email: emailError(email),
      code: code.trim() ? "" : "Введите код восстановления.",
      password: passwordError(password, email),
    }),
    async (values) => setResult(await api.post("/auth/recover", values))
  );
  if (screen) return screen;

  return (
    <AuthLayout title="Восстановить доступ" text="Понадобится код, который вы сохранили при регистрации.">
      <form onSubmit={form.handleSubmit} noValidate>
        <TextField label="Email" type="email" autoComplete="username" placeholder="name@example.com" {...form.field("email")} />
        <TextField
          label="Код восстановления"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="XXXXX-XXXXX-XXXXX-XXXXX"
          {...form.field("code")}
        />
        <PasswordField label="Новый пароль" autoComplete="new-password" hint={`Не короче ${PASSWORD_MIN} символов.`} {...form.field("password")} />
        <FormError>{form.error}</FormError>
        <button type="submit" className="btn btn-primary btn-wide" disabled={form.isBusy}>
          {form.isBusy ? "Проверяю…" : "Сменить пароль и войти"}
        </button>
      </form>
      <details className="muted small">
        <summary>Нет кода?</summary>
        <p>
          Если вы ещё где-то вошли в аккаунт, откройте там «Настройки» и создайте новый код. Без кода и пароля восстановить доступ нельзя:
          проверить, что аккаунт ваш, больше нечем.
        </p>
      </details>
      <p className="auth-links">
        <Link href="/login">Вернуться ко входу</Link>
      </p>
    </AuthLayout>
  );
}

"use client";

import { useActionState, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { signInWithPassword, signUpWithPassword, type PasswordFormState } from "@/app/(auth)/login/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/password-rules";

type Mode = "signin" | "signup";

/** Sign in or create an account with email and password; the email survives switching between the two. */
export function PasswordForm() {
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  return (
    <div className="flex flex-col gap-3">
      <ModeForm key={mode} mode={mode} email={email} onEmail={setEmail} />
      <p className="text-center text-sm text-muted-foreground">
        {mode === "signin" ? "Нет аккаунта?" : "Уже есть аккаунт?"}{" "}
        <Button
          type="button"
          variant="link"
          className="h-auto p-0"
          onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
        >
          {mode === "signin" ? "Зарегистрироваться" : "Войти"}
        </Button>
      </p>
    </div>
  );
}

const INITIAL: PasswordFormState = { error: null, email: "" };

function ModeForm({ mode, email, onEmail }: { mode: Mode; email: string; onEmail: (email: string) => void }) {
  const signup = mode === "signup";
  const [state, action, pending] = useActionState(signup ? signUpWithPassword : signInWithPassword, INITIAL);
  const [visible, setVisible] = useState(false);

  return (
    <form action={action} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="auth-email">Почта</Label>
        <Input
          id="auth-email"
          name="email"
          type="email"
          autoComplete={signup ? "email" : "username"}
          required
          value={email}
          onChange={(e) => onEmail(e.target.value)}
          placeholder="you@example.com"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="auth-password">Пароль</Label>
        <div className="relative">
          <Input
            id="auth-password"
            name="password"
            type={visible ? "text" : "password"}
            autoComplete={signup ? "new-password" : "current-password"}
            required
            minLength={signup ? PASSWORD_MIN_LENGTH : undefined}
            maxLength={PASSWORD_MAX_LENGTH}
            aria-describedby={signup ? "auth-password-hint" : undefined}
            className="pr-9"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="absolute top-1/2 right-0.5 -translate-y-1/2 text-muted-foreground"
            aria-label={visible ? "Скрыть пароль" : "Показать пароль"}
            aria-pressed={visible}
            onClick={() => setVisible(!visible)}
          >
            {visible ? <EyeOff /> : <Eye />}
          </Button>
        </div>
        {signup && (
          <p id="auth-password-hint" className="text-xs text-muted-foreground">
            Минимум {PASSWORD_MIN_LENGTH} символов
          </p>
        )}
      </div>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={pending}>
        {signup ? (pending ? "Создаём аккаунт…" : "Создать аккаунт") : pending ? "Входим…" : "Войти"}
      </Button>
    </form>
  );
}

"use client";

import { useState } from "react";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { authClient, explain } from "@/lib/auth-client";
import { loginHint, minPassword } from "@/lib/rules";
import { createFirstUser } from "./actions";

export function LoginForm({ first, needsCode }: { first: boolean; needsCode: boolean }) {
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const username = String(data.get("username")).trim(), password = String(data.get("password"));
    setBusy(true);
    setError(undefined);
    try {
      if (first) {
        const problem = await createFirstUser({ name: String(data.get("name")), username, password, code: String(data.get("code") ?? "") });
        if (problem) return setError(problem);
      }
      const { error } = await authClient.signIn.username({ username, password });
      if (error) return setError(explain(error));
      location.replace("/");
    } catch {
      setError("Нет связи с сервером");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="w-full max-w-[380px]">
      <div className="mb-6 flex flex-col items-center gap-3 text-center">
        <Logo className="size-14 rounded-[14px] shadow-md" />
        <h1 className="text-[26px] font-bold tracking-tight">{first ? "Добро пожаловать в Ideoto" : "Вход в Ideoto"}</h1>
        {first && <p className="text-muted-foreground">Создайте первый аккаунт. Он будет администратором и сможет добавлять других людей.</p>}
      </div>
      <form onSubmit={submit} className="rounded-2xl bg-card p-5 shadow-[0_0_0_1px_var(--border),0_8px_30px_#0000000f]">
        <FieldGroup className="gap-4">
          {first && needsCode && (
            <Field>
              <FieldLabel htmlFor="code">Код установки</FieldLabel>
              <Input id="code" name="code" required autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} className="h-11" />
              <FieldDescription>SETUP_CODE из файла .env на сервере</FieldDescription>
            </Field>
          )}
          {first && (
            <Field>
              <FieldLabel htmlFor="name">Имя</FieldLabel>
              <Input id="name" name="name" required maxLength={60} autoComplete="name" className="h-11" />
            </Field>
          )}
          <Field>
            <FieldLabel htmlFor="username">Логин</FieldLabel>
            <Input id="username" name="username" required minLength={3} maxLength={30} autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} className="h-11" />
            {first && <FieldDescription>{loginHint}</FieldDescription>}
          </Field>
          <Field>
            <FieldLabel htmlFor="password">Пароль</FieldLabel>
            <Input id="password" name="password" type="password" required minLength={first ? minPassword : undefined} autoComplete={first ? "new-password" : "current-password"} className="h-11" />
            {first && <FieldDescription>Не короче {minPassword} знаков</FieldDescription>}
          </Field>
          {error && <FieldError>{error}</FieldError>}
          <Button type="submit" disabled={busy} className="h-11 text-base font-semibold">{first ? "Создать аккаунт" : "Войти"}</Button>
        </FieldGroup>
      </form>
    </div>
  );
}

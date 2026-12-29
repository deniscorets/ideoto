"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Welcome } from "@/components/welcome";
import { authClient, explain } from "@/lib/auth-client";
import { loginHint, minPassword } from "@/lib/rules";

export function LoginForm({ first, needsCode, footer }: { first: boolean; needsCode: boolean; footer?: React.ReactNode }) {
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
        const r = await fetch("/api/setup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: data.get("name"), username, password, code: data.get("code") }) });
        if (!r.ok) return setError((await r.json().catch(() => null))?.problem ?? "Не получилось. Попробуйте ещё раз.");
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
    <Welcome title={first ? "Добро пожаловать в Ideoto" : "Вход в Ideoto"} hint={first && "Создайте первый аккаунт. Он будет администратором и сможет добавлять других людей."} footer={footer}>
      <form onSubmit={submit}>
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
    </Welcome>
  );
}

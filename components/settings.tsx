"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { IconDeviceDesktop, IconDeviceMobile, IconKey, IconLogout, IconServer2, IconSettings, IconTrash, IconUserPlus } from "@tabler/icons-react";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { authClient, explain } from "@/lib/auth-client";
import { when, type User, type Workspace } from "@/lib/data";
import { upload } from "@/lib/image";
import { loginHint, loginPattern, minPassword } from "@/lib/rules";
import { flush } from "@/lib/sync";
import { readTheme, setTheme, type Theme } from "@/lib/theme";
import { PhotoCropper } from "./photo-cropper";
import { ServerStatus } from "./server-status";
import { Transfer } from "./transfer";
import { UserAvatar } from "./user-avatar";

/** The server an app is connected to. The site has none to choose. */
export type ServerLink = { name: string; onChange: () => void; /** What the app tells about itself. */ about?: React.ReactNode };

export function SettingsPage({ me, onMe, onData, server }: { me: User; onMe: (u: User) => void; onData: (data: Workspace) => void; server?: ServerLink }) {
  return (
    <>
      <h2 className="mb-2 flex items-center gap-3 text-[30px] font-bold tracking-tight"><IconSettings size={31} className="text-muted-foreground" /> Настройки</h2>
      <Profile me={me} onMe={onMe} />
      <Section title="Сервер" action={server && <Button variant="secondary" onClick={server.onChange} className="mb-1.5 h-9 px-3.5 text-[15px]">Сменить</Button>}>
        <div className="mb-4 flex items-center gap-3">
          <IconServer2 className="size-[22px] shrink-0 text-tone" />
          <span className="min-w-0 truncate text-[17px]">{server?.name ?? location.host}</span>
        </div>
        <ServerStatus />
      </Section>
      {server?.about}
      <Look />
      <Install />
      <Section title="Импорт и экспорт"><Transfer onData={onData} /></Section>
      <Password username={me.username} />
      <Devices />
      {me.admin && <Users me={me} />}
      <Button variant="outline" className="mt-10 h-11 px-4 text-[15px]" onClick={async () => {
        await flush();
        const { error } = await authClient.signOut();
        if (error) return void toast.error(explain(error));
        location.replace("/login");
      }}><IconLogout className="size-5" /> Выйти</Button>
    </>
  );
}

export function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="mt-9">
      <div className="mb-4 flex min-h-10 items-center justify-between gap-3 border-b border-border">
        <h3 className="text-[17px] font-bold text-tone">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

const field = "h-11 md:text-base";
const loginProps = { required: true, minLength: 3, maxLength: 30, autoCapitalize: "none", autoCorrect: "off", spellCheck: false, className: field } as const;

function Profile({ me, onMe }: { me: User; onMe: (u: User) => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<File>();
  const [name, setName] = useState(me.name);
  const [username, setUsername] = useState(me.username);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function update(change: { name?: string; username?: string; image?: string | null }) {
    const { error } = await authClient.updateUser(change);
    if (error) throw new Error(explain(error));
    onMe({ ...me, ...change, image: change.image === null ? undefined : change.image ?? me.image });
  }
  async function run(job: () => Promise<void>) {
    setBusy(true);
    setError(undefined);
    try {
      await job();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const changed = name.trim() !== me.name || username.trim().toLowerCase() !== me.username;

  return (
    <Section title="Профиль">
      <div className="mb-5 flex items-center gap-4">
        <UserAvatar name={me.name} image={me.image} size={80} />
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" className="h-10 px-3.5 text-[15px]" disabled={busy} onClick={() => file.current?.click()}>{me.image ? "Сменить фото" : "Добавить фото"}</Button>
          {me.image && <Button variant="ghost" className="h-10 px-3.5 text-[15px] text-muted-foreground" disabled={busy} onClick={() => run(() => update({ image: null }))}>Убрать</Button>}
        </div>
        <input ref={file} hidden type="file" accept="image/*" aria-label="Файл аватарки" onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) setPicked(f);
        }} />
        {picked && <PhotoCropper title="Аватарка" file={picked} onClose={() => setPicked(undefined)} onSave={async (area) => update({ image: await upload(picked, 400, area) })} />}
      </div>
      <form onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          if (!loginPattern.test(username.trim())) throw new Error(loginHint);
          const next = username.trim().toLowerCase();
          await update({ name: name.trim(), ...(next !== me.username && { username: next }) });
          setName(name.trim());
          setUsername(next);
          toast.success("Профиль сохранён");
        });
      }}>
        <FieldGroup className="max-w-md gap-4">
          <Field><FieldLabel htmlFor="me-name">Имя</FieldLabel><Input id="me-name" required maxLength={60} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={field} /></Field>
          <Field><FieldLabel htmlFor="me-login">Логин</FieldLabel><Input id="me-login" {...loginProps} autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} /></Field>
          {error && <FieldError>{error}</FieldError>}
          {changed && <Button type="submit" disabled={busy || !name.trim()} className="h-11 text-base font-semibold">Сохранить</Button>}
        </FieldGroup>
      </form>
    </Section>
  );
}

function Look() {
  const [theme, change] = useState<Theme>(readTheme);
  return (
    <Section title="Оформление">
      <ToggleGroup type="single" aria-label="Тема" spacing={0} value={theme} onValueChange={(v) => { if (v) { change(v as Theme); setTheme(v as Theme); } }} className="rounded-[10px] bg-secondary p-0.5">
        {([["auto", "Как в системе"], ["light", "Светлая"], ["dark", "Тёмная"]] as const).map(([id, label]) => (
          <ToggleGroupItem key={id} value={id} className="h-9 rounded-lg! px-3! text-[15px] font-normal data-[state=on]:bg-card data-[state=on]:font-semibold data-[state=on]:shadow-sm dark:data-[state=on]:bg-[#59606d]">{label}</ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Section>
  );
}

function Install() {
  const [hidden] = useState(() => matchMedia("(display-mode: standalone)").matches || !/iPhone|iPad/.test(navigator.userAgent));
  if (hidden) return null;
  return (
    <Section title="Приложение на экране «Домой»">
      <p className="text-[17px] leading-relaxed">Откройте эту страницу в Safari, нажмите «Поделиться», затем «На экран „Домой“». Ideoto появится среди приложений и будет открываться без рамок браузера.</p>
    </Section>
  );
}

function Password({ username }: { username: string }) {
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  return (
    <Section title="Пароль">
      <form onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget, data = new FormData(form);
        if (data.get("next") !== data.get("again")) return setError("Новый пароль введён по-разному");
        setBusy(true);
        const { error } = await authClient.changePassword({ currentPassword: String(data.get("current")), newPassword: String(data.get("next")), revokeOtherSessions: true });
        setBusy(false);
        setError(error ? explain(error) : undefined);
        if (error) return;
        form.reset();
        dispatchEvent(new Event("sessions"));
        toast.success("Пароль изменён, на других устройствах выполнен выход");
      }}>
        <FieldGroup className="max-w-md gap-4">
          <input hidden readOnly autoComplete="username" value={username} />
          <Field><FieldLabel htmlFor="pw-current">Текущий пароль</FieldLabel><Input id="pw-current" name="current" type="password" required autoComplete="current-password" className={field} /></Field>
          <Field><FieldLabel htmlFor="pw-next">Новый пароль</FieldLabel><Input id="pw-next" name="next" type="password" required minLength={minPassword} maxLength={128} autoComplete="new-password" className={field} /><FieldDescription>Не короче {minPassword} знаков</FieldDescription></Field>
          <Field><FieldLabel htmlFor="pw-again">Новый пароль ещё раз</FieldLabel><Input id="pw-again" name="again" type="password" required autoComplete="new-password" className={field} /></Field>
          {error && <FieldError>{error}</FieldError>}
          <Button type="submit" variant="secondary" disabled={busy} className="h-11 text-base font-semibold">Сменить пароль</Button>
        </FieldGroup>
      </form>
    </Section>
  );
}

function deviceName(agent = "") {
  const system = [["iPhone", /iPhone/], ["iPad", /iPad/], ["Android", /Android/], ["Mac", /Macintosh/], ["Windows", /Windows/], ["Linux", /Linux/]].find(([, r]) => (r as RegExp).test(agent))?.[0];
  const browser = [["Edge", /Edg\//], ["Яндекс Браузер", /YaBrowser/], ["Firefox", /Firefox|FxiOS/], ["Chrome", /Chrome|CriOS/], ["Safari", /Safari/]].find(([, r]) => (r as RegExp).test(agent))?.[0];
  return { name: [system, browser].filter(Boolean).join(", ") || "Неизвестное устройство", phone: /iPhone|iPad|Android/.test(agent) };
}

type Session = { id: string; token: string; userAgent?: string | null; updatedAt: Date };

function Devices() {
  const [sessions, setSessions] = useState<Session[]>();
  const [current, setCurrent] = useState<string>();
  const load = useCallback(async () => {
    const [list, mine] = await Promise.all([authClient.listSessions(), authClient.getSession()]);
    if (list.data) setSessions(list.data);
    setCurrent(mine.data?.session.id);
  }, []);
  useEffect(() => {
    const run = () => void load();
    run();
    addEventListener("sessions", run);
    return () => removeEventListener("sessions", run);
  }, [load]);

  const sorted = sessions?.toSorted((a, b) => Number(b.id === current) - Number(a.id === current) || +new Date(b.updatedAt) - +new Date(a.updatedAt));
  return (
    <Section title="Устройства" action={sessions && sessions.length > 1 && (
      <Button variant="ghost" className="h-9 text-[15px] text-tone" onClick={async () => { const { error } = await authClient.revokeOtherSessions(); if (error) toast.error(explain(error)); load(); }}>Выйти на остальных</Button>
    )}>
      <ul>
        {sorted?.map((s) => {
          const { name, phone } = deviceName(s.userAgent ?? "");
          const Icon = phone ? IconDeviceMobile : IconDeviceDesktop;
          return (
            <li key={s.id} className="flex min-h-14 items-center gap-3">
              <Icon className="size-6 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1"><span className="block truncate text-[17px]">{name}</span><span className="block text-sm text-muted-foreground">{s.id === current ? "Это устройство" : when(new Date(s.updatedAt).toISOString())}</span></span>
              {s.id !== current && <Button variant="ghost" className="h-10 text-[15px] text-muted-foreground" onClick={async () => { const { error } = await authClient.revokeSession({ token: s.token }); if (error) toast.error(explain(error)); load(); }}>Выйти</Button>}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

type Person = { id: string; name: string; image?: string | null; role?: string | null; username?: string | null };

function Users({ me }: { me: User }) {
  const [people, setPeople] = useState<Person[]>();
  const [adding, setAdding] = useState(false);
  const [resetting, setResetting] = useState<Person>();
  const [removing, setRemoving] = useState<Person>();
  const load = useCallback(async () => {
    const { data, error } = await authClient.admin.listUsers({ query: { limit: 500, sortBy: "createdAt" } });
    if (error) toast.error(explain(error));
    else setPeople(data.users as Person[]);
  }, []);
  useEffect(() => {
    const run = () => void load();
    run();
  }, [load, me]);

  return (
    <Section title="Пользователи" action={<Button variant="ghost" className="h-9 text-[15px] text-tone" onClick={() => setAdding(true)}><IconUserPlus className="size-5" /> Добавить</Button>}>
      <ul>
        {people?.map((p) => (
          <li key={p.id} className="flex min-h-16 items-center gap-3">
            <UserAvatar name={p.name} image={p.image} size={40} />
            <span className="min-w-0 flex-1"><span className="block truncate text-[17px]">{p.name}</span><span className="block truncate text-sm text-muted-foreground">{p.username}{p.role === "admin" && ", администратор"}</span></span>
            {p.id === me.id ? <span className="pr-2 text-sm text-muted-foreground">Это вы</span> : (
              <>
                <Button variant="ghost" size="icon" aria-label={`Новый пароль: ${p.name}`} title="Новый пароль" className="size-11 text-muted-foreground" onClick={() => setResetting(p)}><IconKey className="size-5" /></Button>
                <Button variant="ghost" size="icon" aria-label={`Удалить: ${p.name}`} title="Удалить" className="size-11 text-muted-foreground hover:text-destructive" onClick={() => setRemoving(p)}><IconTrash className="size-5" /></Button>
              </>
            )}
          </li>
        ))}
      </ul>

      <FormDialog open={adding} onClose={() => setAdding(false)} title="Новый пользователь" about="У каждого свои проекты, другие пользователи их не видят." button="Добавить" onSubmit={async (data) => {
        const username = String(data.get("username")).trim();
        if (!loginPattern.test(username)) return loginHint;
        const { error } = await authClient.admin.createUser({ email: `${crypto.randomUUID()}@ideoto.local`, name: String(data.get("name")).trim(), password: String(data.get("password")), role: data.get("admin") ? "admin" : "user", data: { username } });
        if (error) return explain(error);
        load();
        toast.success("Пользователь добавлен");
      }}>
        <Field><FieldLabel htmlFor="new-name">Имя</FieldLabel><Input id="new-name" name="name" required maxLength={60} autoComplete="off" className={field} /></Field>
        <Field><FieldLabel htmlFor="new-login">Логин</FieldLabel><Input id="new-login" name="username" {...loginProps} autoComplete="off" /></Field>
        <NewPassword />
        <Field orientation="horizontal"><FieldLabel htmlFor="new-admin" className="flex-1">Администратор</FieldLabel><Switch id="new-admin" name="admin" /></Field>
      </FormDialog>

      <FormDialog open={!!resetting} onClose={() => setResetting(undefined)} title="Новый пароль" about={`${resetting?.name ?? ""}: на всех устройствах потребуется войти заново.`} button="Сохранить" onSubmit={async (data) => {
        const { error } = await authClient.admin.setUserPassword({ userId: resetting!.id, newPassword: String(data.get("password")) });
        if (error) return explain(error);
        const out = await authClient.admin.revokeUserSessions({ userId: resetting!.id });
        if (out.error) return "Пароль изменён, но выйти на устройствах не удалось. Повторите.";
        toast.success("Пароль изменён");
      }}>
        <NewPassword />
      </FormDialog>

      <AlertDialog open={!!removing} onOpenChange={(open) => !open && setRemoving(undefined)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Удалить пользователя {removing?.name}?</AlertDialogTitle>
            <AlertDialogDescription>Вместе с аккаунтом удалятся все его проекты, записи и комментарии. Вернуть их будет нельзя.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11">Отмена</AlertDialogCancel>
            <AlertDialogAction variant="destructive" className="h-11" onClick={async () => {
              const { error } = await authClient.admin.removeUser({ userId: removing!.id });
              if (error) toast.error(explain(error));
              load();
            }}>Удалить</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Section>
  );
}

function NewPassword() {
  return <Field><FieldLabel htmlFor="new-password">Пароль</FieldLabel><Input id="new-password" name="password" type="text" required minLength={minPassword} maxLength={128} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} className={field} /><FieldDescription>Не короче {minPassword} знаков. Передайте его человеку, потом его можно сменить в настройках.</FieldDescription></Field>;
}

/** onSubmit returns the text of a problem, or nothing when it worked. */
function FormDialog({ open, onClose, title, about, button, onSubmit, children }: {
  open: boolean; onClose: () => void; title: string; about: string; button: string; onSubmit: (data: FormData) => Promise<string | undefined>; children: React.ReactNode;
}) {
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const close = () => { setError(undefined); onClose(); };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent>
        <DialogHeader><DialogTitle className="text-lg font-bold">{title}</DialogTitle><DialogDescription>{about}</DialogDescription></DialogHeader>
        <form onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const problem = await onSubmit(new FormData(e.currentTarget)).catch(() => "Нет связи с сервером");
          setBusy(false);
          setError(problem);
          if (!problem) close();
        }}>
          <FieldGroup className="gap-4">
            {children}
            {error && <FieldError>{error}</FieldError>}
            <Button type="submit" disabled={busy} className="h-11 text-base font-semibold">{button}</Button>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  );
}

import { useEffect, useState } from "react";
import { IconCheck, IconServer2, IconTrash } from "@tabler/icons-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Welcome } from "@/components/welcome";
import { app, type Server } from "./bridge";

export const screen = "fixed inset-0 z-40 grid place-items-center overflow-y-auto bg-background px-4 py-14";

/** The servers this computer knows and a field for a new one. */
export function Servers({ initial, current, onClose }: { initial: Server[]; current?: string; onClose?: () => void }) {
  const [servers, setServers] = useState(initial);
  const [address, setAddress] = useState("");
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<Server>();
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || !onClose) return;
      e.preventDefault();
      onClose();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [onClose]);

  async function choose(message: Parameters<typeof app>[0]) {
    setBusy(true);
    setProblem(undefined);
    const answer = await app(message);
    setServers(answer.servers);
    setProblem(answer.problem);
    setBusy(false);
  }

  return (
    <main className={screen}>
      <Welcome title={servers.length ? "Серверы" : "Добро пожаловать в Ideoto"} hint={servers.length ? undefined : "Укажите адрес сервера, на котором лежат ваши проекты."}
        footer={onClose && <Button variant="ghost" onClick={onClose} className="-ml-2.5 h-9 px-2.5 text-[15px] font-normal text-tone hover:text-tone">Отмена</Button>}>
        {!!servers.length && (
          <ul aria-label="Серверы" className="-mx-2 mb-4 border-b border-border pb-4">
            {servers.map((s) => (
              <li key={s.id} className="flex items-center rounded-lg hover:bg-muted/60">
                <button type="button" disabled={busy} aria-current={s.id === current || undefined} onClick={() => (s.id === current && onClose ? onClose() : choose({ do: "pick", id: s.id }))} className="flex h-11 min-w-0 flex-1 items-center gap-2.5 px-2 text-left text-[17px]">
                  <IconServer2 className="size-[22px] shrink-0 text-tone" />
                  <span className="min-w-0 flex-1 truncate">{s.name}</span>
                  {s.id === current && <IconCheck className="size-5 shrink-0 text-tone" />}
                </button>
                <Button variant="ghost" size="icon" disabled={busy} aria-label={"Убрать: " + s.name} title="Убрать из списка" onClick={() => { setRemoving(s); setAsking(true); }} className="size-10 text-muted-foreground hover:text-destructive"><IconTrash className="size-5" /></Button>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={(e) => { e.preventDefault(); choose({ do: "add", address }); }}>
          <FieldGroup className="gap-4">
            <Field>
              <FieldLabel htmlFor="address">{servers.length ? "Другой сервер" : "Адрес сервера"}</FieldLabel>
              <Input id="address" autoFocus={!servers.length} required placeholder="ideoto.example.com" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={address} onChange={(e) => setAddress(e.target.value)} className="h-11 md:text-base" />
            </Field>
            {problem && <FieldError>{problem}</FieldError>}
            <Button type="submit" disabled={busy || !address.trim()} className="h-11 text-base font-semibold">{busy ? "Подключение…" : "Подключить"}</Button>
          </FieldGroup>
        </form>
      </Welcome>
      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Убрать {removing?.name}?</AlertDialogTitle>
            <AlertDialogDescription>Приложение забудет адрес и вход. Данные на сервере останутся.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11">Отмена</AlertDialogCancel>
            <AlertDialogAction variant="destructive" className="h-11" onClick={() => choose({ do: "remove", id: removing!.id })}>Убрать</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}

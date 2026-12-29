import { Logo } from "./logo";

/** The frame of the screens outside the workspace: signing in and choosing a server. The card is the same as an open record. */
export function Welcome({ title, hint, footer, children }: { title: string; hint?: React.ReactNode; footer?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="w-full max-w-[400px]">
      <div className="mb-7 flex flex-col items-center gap-3 text-center">
        <Logo className="size-14 rounded-[14px]" />
        <h1 className="text-[28px] font-bold leading-tight tracking-tight">{title}</h1>
        {hint && <p className="text-[17px] leading-relaxed text-muted-foreground">{hint}</p>}
      </div>
      {children && (
        <div className="overflow-hidden rounded-[14px] bg-card shadow-[0_0_0_1px_var(--border),0_3px_8px_#0000000f,0_16px_40px_#0000001f]">
          <div className="p-5">{children}</div>
          {footer && <div className="flex min-h-12 items-center gap-2 border-t border-border bg-sidebar px-5 py-1.5 text-[15px]">{footer}</div>}
        </div>
      )}
    </div>
  );
}

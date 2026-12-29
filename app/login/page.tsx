import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { currentUser, hasUsers } from "@/lib/session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Вход в Ideoto" };

export default function Page() {
  return (
    <main className="grid min-h-dvh place-items-center bg-background px-4 py-[max(1.5rem,env(safe-area-inset-top))]">
      <Suspense>
        <Login />
      </Suspense>
    </main>
  );
}

async function Login() {
  if (await currentUser()) redirect("/");
  return <LoginForm first={!(await hasUsers())} needsCode={!!process.env.SETUP_CODE} />;
}

import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Workspace } from "@/components/workspace";
import { currentUser } from "@/lib/session";
import { loadWorkspace } from "@/lib/workspace";

export default function Page() {
  return (
    <Suspense>
      <Home />
    </Suspense>
  );
}

async function Home() {
  const user = await currentUser();
  if (!user) redirect("/login");
  return <Workspace me={user} initial={await loadWorkspace(user.id)} />;
}

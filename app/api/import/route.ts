import { importFile, parseFile } from "@/lib/import";
import { maxImport } from "@/lib/rules";
import { currentUser } from "@/lib/session";

/** Loads an export file. With ?check it only tells what would be added. */
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return new Response(null, { status: 401 });
  if (Number(request.headers.get("content-length") ?? 0) > maxImport) return new Response(null, { status: 413 });
  const text = await request.text();
  if (text.length > maxImport) return new Response(null, { status: 413 });
  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch {
    return new Response(null, { status: 400 });
  }
  const file = parseFile(input);
  if (!file.success) return new Response(null, { status: 400 });
  return Response.json(await importFile(user.id, file.data, new URL(request.url).searchParams.has("check")));
}

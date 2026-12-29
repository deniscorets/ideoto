import { connection } from "next/server";

/** The shortest answer there is, to measure the way to the server and back. */
export async function GET() {
  await connection();
  return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
}

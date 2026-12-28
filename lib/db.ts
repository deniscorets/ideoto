import "server-only";
import { Pool } from "pg";

// One pool per process, also across hot reloads in development.
const store = globalThis as unknown as { ideotoPool?: Pool };
export const db = (store.ideotoPool ??= new Pool({ connectionString: process.env.DATABASE_URL, max: 10 }));

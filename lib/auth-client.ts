import { adminClient, usernameClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import { minPassword } from "./rules";

// The library accepts only http addresses, and the page inside the apps has one of its own.
const base = "http://app", inApp = typeof location !== "undefined" && location.protocol === "ideoto:";
const viaApp = { baseURL: base, fetchOptions: { customFetchImpl: (url: string | URL | Request, init?: RequestInit) => fetch(String(url).replace(base, ""), init) } };

export const authClient = createAuthClient({ plugins: [usernameClient(), adminClient()], ...(inApp ? viaApp : {}) });

const messages: Record<string, string> = {
  INVALID_USERNAME_OR_PASSWORD: "Неверный логин или пароль",
  INVALID_PASSWORD: "Текущий пароль введён неверно",
  USERNAME_IS_ALREADY_TAKEN: "Такой логин уже занят",
  INVALID_USERNAME: "В логине есть недопустимые знаки",
  USERNAME_TOO_SHORT: "Логин слишком короткий",
  USERNAME_TOO_LONG: "Логин слишком длинный",
  PASSWORD_TOO_SHORT: `Пароль должен быть не короче ${minPassword} знаков`,
  PASSWORD_TOO_LONG: "Пароль слишком длинный",
};
export function explain(error: { code?: string; status: number }) {
  if (error.status === 429) return "Слишком много попыток. Подождите минуту.";
  return messages[error.code ?? ""] ?? (error.status ? "Не получилось. Попробуйте ещё раз." : "Нет связи с сервером");
}

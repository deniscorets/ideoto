import { adminClient, usernameClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import { minPassword } from "./rules";

export const authClient = createAuthClient({ plugins: [usernameClient(), adminClient()] });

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

// Limits shared by the forms and the server.
export const minPassword = 8;
export const loginPattern = /^[a-z0-9._-]{3,30}$/i;
export const loginHint = "От 3 до 30 знаков: латинские буквы, цифры, точка, дефис, подчёркивание";
export const ownFile = /^\/api\/files\/[0-9a-f-]{36}$/;
export const maxFile = 3 * 1024 * 1024;
export const maxImport = 8 * 1024 * 1024;
export const maxMemo = 50000;
export const maxSection = 80;

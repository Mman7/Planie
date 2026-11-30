import { request } from "./api";

export function deleteAccount(password: string, confirmation: string) {
  return request<{ deleted: boolean }>("/api/account", {
    method: "DELETE",
    body: JSON.stringify({ password, confirmation }),
  });
}

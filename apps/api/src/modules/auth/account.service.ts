import { isAPIError } from "better-auth/api";
import type { Database } from "@repo/database";
import { AppError, ConflictError } from "../../lib/errors";
import type { Bindings } from "../../config/env";
import { deletePersonalAccount } from "./account.repository";
import { createAuth } from "./auth";

export function createAccountService(env: Bindings, db: Database) {
  const auth = createAuth(env, db);
  return {
    async deleteAccount(userId: string, headers: Headers, password: string) {
      try {
        await auth.api.verifyPassword({ headers, body: { password } });
      } catch (error) {
        if (!isAPIError(error) || error.statusCode !== 400) throw error;
        throw new AppError("INVALID_PASSWORD", "The current password is incorrect", 400);
      }
      const deleted = await deletePersonalAccount(db, userId);
      if (!deleted)
        throw new ConflictError(
          "TRANSFER_PROJECTS_FIRST",
          "Transfer ownership of your shared projects before deleting your account",
        );
      return { deleted: true };
    },
  };
}

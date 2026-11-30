import { Hono } from "hono";
import type { AppEnv } from "../../config/env";
import { deleteAccount } from "./account.controller";

export const accountRoutes = new Hono<AppEnv>();
accountRoutes.delete("/", deleteAccount);

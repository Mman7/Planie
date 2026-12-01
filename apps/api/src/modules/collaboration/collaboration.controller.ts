import { readJson } from "../../lib/request";
import { createDatabase } from "@repo/database";
import type { Context } from "hono";
import type { AppEnv } from "../../config/env";
import { successResponse } from "../../lib/response";
import { requireUserId } from "../auth/auth.session";
import { acceptProjectInvitation, createCollaborationService } from "./collaboration.service";
import { roleSchema } from "./collaboration.validation";

async function service(c: Context<AppEnv>) {
  return createCollaborationService(createDatabase(c.env.DB), {
    actorId: await requireUserId(c),
    projectId: c.req.param("projectId") ?? "",
  });
}

export async function listMembers(c: Context<AppEnv>) {
  return c.json(successResponse(await (await service(c)).list()));
}

export async function createInvitation(c: Context<AppEnv>) {
  const collaboration = await service(c);
  const { role } = roleSchema.parse(await readJson(c));
  return c.json(successResponse(await collaboration.invite(role)), 201);
}

export async function revokeInvitation(c: Context<AppEnv>) {
  return c.json(successResponse(await (await service(c)).revoke(c.req.param("token") ?? "")));
}

export async function updateMember(c: Context<AppEnv>) {
  const collaboration = await service(c);
  const { role } = roleSchema.parse(await readJson(c));
  return c.json(successResponse(await collaboration.update(c.req.param("memberId") ?? "", role)));
}

export async function removeMember(c: Context<AppEnv>) {
  return c.json(successResponse(await (await service(c)).remove(c.req.param("memberId") ?? "")));
}

export async function transferProject(c: Context<AppEnv>) {
  return c.json(successResponse(await (await service(c)).transfer(c.req.param("memberId") ?? "")));
}

export async function acceptInvitation(c: Context<AppEnv>) {
  const userId = await requireUserId(c);
  return c.json(
    successResponse(
      await acceptProjectInvitation(createDatabase(c.env.DB), userId, c.req.param("token") ?? ""),
    ),
  );
}

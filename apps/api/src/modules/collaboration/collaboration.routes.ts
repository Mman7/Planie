import { Hono } from "hono";
import type { AppEnv } from "../../config/env";
import * as controller from "./collaboration.controller";

const MEMBERS = "/:projectId/members";
export const collaborationRoutes = new Hono<AppEnv>();
collaborationRoutes.get(MEMBERS, controller.listMembers);
collaborationRoutes.post("/:projectId/invitations", controller.createInvitation);
collaborationRoutes.delete("/:projectId/invitations/:token", controller.revokeInvitation);
collaborationRoutes.patch(`${MEMBERS}/:memberId`, controller.updateMember);
collaborationRoutes.delete(`${MEMBERS}/:memberId`, controller.removeMember);
collaborationRoutes.post(`${MEMBERS}/:memberId/transfer`, controller.transferProject);
export const invitationRoutes = new Hono<AppEnv>();
invitationRoutes.post("/:token/accept", controller.acceptInvitation);

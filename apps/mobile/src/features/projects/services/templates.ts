import { z } from "zod";
import { authedRequest } from "@/lib/api/authed";

const templateSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  taskCount: z.number().int().nonnegative(),
  builtIn: z.boolean(),
});

export type ProjectTemplate = z.infer<typeof templateSchema>;

export async function listTemplates(signal?: AbortSignal) {
  return authedRequest("/api/templates", z.array(templateSchema), { signal });
}

export async function createFromTemplate(id: string) {
  return authedRequest(
    `/api/templates/${encodeURIComponent(id)}/projects`,
    z.object({ id: z.string() }),
    { method: "POST", body: {} },
  );
}

export async function saveTemplate(projectId: string, name: string) {
  return authedRequest("/api/templates", z.object({ id: z.string() }), {
    method: "POST",
    body: { projectId, name },
  });
}

export async function deleteTemplate(id: string) {
  return authedRequest(`/api/templates/${encodeURIComponent(id)}`, z.object({ id: z.string() }), {
    method: "DELETE",
  });
}

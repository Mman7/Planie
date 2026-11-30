import { Priority } from "@repo/shared";
import type { TemplatePlan } from "./template.validation";

function starter(id: string, name: string, description: string, phases: [string, string[]][]) {
  const plan: TemplatePlan = {
    description,
    phases: phases.map(([name], index) => ({ ref: String(index), name, description: null })),
    tasks: phases.flatMap(([, titles], phaseIndex) =>
      titles.map((title, index) => ({
        ref: `${String(phaseIndex)}-${String(index)}`,
        title,
        description: null,
        phaseRef: String(phaseIndex),
        priority: Priority.Medium,
        estimatedMinutes: null,
        dependencies: [],
      })),
    ),
  };
  return { id, name, plan };
}

export const STARTER_TEMPLATES = [
  starter("starter-launch", "Product launch", "Plan a product release from scope to follow-up.", [
    ["Planning", ["Define launch goals", "Agree on launch scope"]],
    ["Release", ["Prepare release notes", "Run launch checklist"]],
    ["Follow-up", ["Review metrics and feedback"]],
  ]),
  starter("starter-website", "Website redesign", "Organize discovery, build, and rollout.", [
    ["Discovery", ["Audit current content", "Collect requirements"]],
    ["Build", ["Design key pages", "Implement new site"]],
    ["Rollout", ["Test accessibility and responsiveness", "Publish the site"]],
  ]),
  starter("starter-event", "Team event", "Plan a team event and its logistics.", [
    ["Setup", ["Confirm the budget", "Book a location"]],
    ["Preparation", ["Prepare the agenda", "Share event details"]],
    ["Wrap-up", ["Collect attendee feedback"]],
  ]),
];

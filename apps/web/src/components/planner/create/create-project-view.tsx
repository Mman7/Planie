import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { PageHeader } from "../view-common";

export function CreateProjectView({
  onCreateProject,
}: {
  onCreateProject: (
    name: string,
    description: string,
    options: { dueDate?: string; teamSize?: string },
    withAI: boolean,
  ) => Promise<void>;
}) {
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState<"ai" | "manual" | null>(null);
  const [name, setName] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [teamSize, setTeamSize] = useState("");
  const [error, setError] = useState("");
  const examples = ["Launch a podcast", "Redesign our website", "Plan a team offsite"];
  const submit = async (withAI: boolean) => {
    setError("");
    setSubmitting(withAI ? "ai" : "manual");
    try {
      await onCreateProject(
        name.trim() || description.trim().slice(0, 60),
        description.trim(),
        {
          dueDate: targetDate || undefined,
          teamSize: teamSize.trim() || undefined,
        },
        withAI,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to create your project.");
    } finally {
      setSubmitting(null);
    }
  };
  return (
    <div>
      <PageHeader
        title="Create your project"
        description="Describe it to generate a plan, or start with a blank project and add details later."
      />
      <div className="rounded-lg border border-[#e2e4ec] bg-white p-4 md:p-5">
        <label htmlFor="project-description" className="text-sm font-semibold">
          What are you planning to build? (optional)
        </label>
        <Textarea
          id="project-description"
          value={description}
          onChange={(event) => {
            setDescription(event.target.value);
          }}
          placeholder="e.g. A mobile app for booking local fitness classes, launching in 3 months with a team of 4..."
          className="mt-3 min-h-29 resize-none"
        />
        <p className="mt-3 text-xs text-[#77788a]">Try an example</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {examples.map((example) => (
            <Button
              key={example}
              variant="outline"
              size="sm"
              onClick={() => {
                setDescription(example);
              }}
            >
              {example}
            </Button>
          ))}
        </div>
      </div>
      <div className="mt-4 grid gap-4 rounded-lg border border-[#e2e4ec] bg-white p-4 md:grid-cols-3 md:p-5">
        <label className="text-xs font-medium">
          Project name (optional)
          <Input
            className="mt-2"
            placeholder="e.g. Website redesign"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
            }}
          />
        </label>
        <label className="text-xs font-medium">
          Target date (optional)
          <DatePicker value={targetDate} onChange={setTargetDate} />
        </label>
        <div className="text-xs font-medium">
          Team size (for AI plan)
          <Select
            value={teamSize}
            onValueChange={(value) => {
              setTeamSize(value ?? "");
            }}
          >
            <SelectTrigger className="mt-2 w-full" aria-label="Team size">
              <SelectValue placeholder="Select team size" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="1">Just me</SelectItem>
              <SelectItem value="2-3">2–3 people</SelectItem>
              <SelectItem value="4-6">4–6 people</SelectItem>
              <SelectItem value="7-10">7–10 people</SelectItem>
              <SelectItem value="10+">More than 10 people</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button variant="outline" onClick={() => void submit(false)} disabled={submitting !== null}>
          {submitting === "manual" ? "Creating project..." : "Create project without AI"}
        </Button>
        <Button
          onClick={() => void submit(true)}
          disabled={submitting !== null || !description.trim()}
        >
          {submitting === "ai" ? "Generating plan..." : "Create with AI"}
        </Button>
        {description && (
          <span className="text-xs text-[#77788a]">
            Choose “Create with AI” for suggested phases, tasks, and dates.
          </span>
        )}
      </div>
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}
    </div>
  );
}

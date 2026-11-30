"use client";

import { Loader2 } from "lucide-react";
import { useSettingsStore, type SettingsSection } from "@/lib/settings";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SettingsGroup, SettingRow } from "../settings-view";

interface SectionProps {
  registerRef: (id: SettingsSection, el: HTMLElement | null) => void;
}

export function AIProviderSettingsSection({ registerRef }: SectionProps) {
  const status = useSettingsStore((state) => state.geminiStatus);
  const checkGemini = useSettingsStore((state) => state.checkGemini);
  const checking = status === "CHECKING";

  return (
    <SettingsGroup id="ai-provider" title="AI provider" registerRef={registerRef}>
      <SettingRow label="Provider" description="Uses the server’s Gemini configuration">
        <span className="text-xs text-[#77788a]">Google Gemini</span>
      </SettingRow>
      <SettingRow label="Connection">
        <div role="status">
          {status === "CONNECTED" && <Badge variant="secondary">Connected</Badge>}
          {status === "FAILED" && <Badge variant="destructive">Connection failed</Badge>}
          {status === "UNCHECKED" && <Badge variant="secondary">Unchecked</Badge>}
        </div>
        <Button size="sm" onClick={() => void checkGemini()} disabled={checking}>
          {checking && <Loader2 size={14} className="animate-spin" />}
          {checking ? "Checking…" : "Check connection"}
        </Button>
      </SettingRow>
    </SettingsGroup>
  );
}

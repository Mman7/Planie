"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { signOut } from "@/lib/auth";
import { usePlannerLayout } from "@/hooks/planner/usePlannerLayout";
import type { SettingsSection } from "@/lib/settings";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { SettingsGroup, SettingRow } from "../settings-view";
import { ChangePasswordDialog } from "./ChangePasswordDialog";
import { DeleteAccountDialog } from "./DeleteAccountDialog";

type SectionProps = {
  registerRef: (id: SettingsSection, el: HTMLElement | null) => void;
};

export function AccountSettingsSection({ registerRef }: SectionProps) {
  const { user } = usePlannerLayout();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      router.replace("/login");
    } catch {
      setSigningOut(false);
    }
  };

  return (
    <SettingsGroup id="account" title="Account" registerRef={registerRef}>
      <SettingRow label="Email">
        <span className="text-xs text-[#77788a]">{user?.email ?? "—"}</span>
      </SettingRow>
      <SettingRow label="Account status">
        <Badge className="bg-[#e8f4ec] text-[#568568]">Active</Badge>
      </SettingRow>
      <SettingRow label="Password">
        <ChangePasswordDialog />
      </SettingRow>
      <div className="border-t border-[#e5e7ef] px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <AlertDialog>
            <AlertDialogTrigger
              render={
                <Button variant="outline" size="sm" disabled={signingOut}>
                  <LogOut size={14} />
                  {signingOut ? "Signing out..." : "Sign out"}
                </Button>
              }
            />
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Sign out</AlertDialogTitle>
                <AlertDialogDescription>
                  Are you sure you want to sign out? Any unsaved changes will be lost.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => {
                    void handleSignOut();
                  }}
                >
                  Sign out
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <DeleteAccountDialog />
        </div>
      </div>
    </SettingsGroup>
  );
}

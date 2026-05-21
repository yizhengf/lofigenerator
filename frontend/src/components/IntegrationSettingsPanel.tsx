"use client";

import { FalKeySettingsCard } from "@/components/FalKeySettingsCard";

type IntegrationSettingsPanelProps = {
  compact?: boolean;
};

export function IntegrationSettingsPanel({ compact = false }: IntegrationSettingsPanelProps) {
  return (
    <FalKeySettingsCard compact={compact} />
  );
}

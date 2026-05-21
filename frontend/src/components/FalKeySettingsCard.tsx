"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { getIntegrationSettings, updateFalKey } from "@/lib/api";
import { ProviderCredentialStatus } from "@/lib/types";

type FalKeySettingsCardProps = {
  compact?: boolean;
  onStatusChange?: (status: ProviderCredentialStatus) => void;
  showSettingsLink?: boolean;
};

const EMPTY_STATUS: ProviderCredentialStatus = {
  configured: false,
  masked_value: null,
  source: "missing",
};

function sourceLabel(source: string) {
  return {
    database: "当前使用手动保存的 Key",
    environment: "当前使用系统预设 Key",
    missing: "尚未配置",
  }[source] || source;
}

export function FalKeySettingsCard({
  compact = false,
  onStatusChange,
  showSettingsLink = false,
}: FalKeySettingsCardProps) {
  const [status, setStatus] = useState<ProviderCredentialStatus>(EMPTY_STATUS);
  const [falKeyInput, setFalKeyInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  function syncStatus(nextStatus: ProviderCredentialStatus) {
    setStatus(nextStatus);
    onStatusChange?.(nextStatus);
  }

  useEffect(() => {
    async function loadSettings() {
      try {
        const response = await getIntegrationSettings();
        syncStatus(response.fal);
        setErrorMessage("");
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : "读取设置失败");
      } finally {
        setLoading(false);
      }
    }

    loadSettings().catch(() => undefined);
  }, []);

  async function handleSave() {
    setSaving(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const response = await updateFalKey(falKeyInput);
      const nextStatus = {
        configured: response.configured,
        masked_value: response.masked_value,
        source: response.source,
      };
      syncStatus(nextStatus);
      setStatusMessage(response.message);
      setFalKeyInput("");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "保存失败");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={`surface-card ${compact ? "fal-card fal-card-compact" : "fal-card"}`}>
      <div className="section-heading compact-heading">
        <div>
          <span className="section-kicker">模型密钥</span>
          <h2>Fal API Key</h2>
        </div>
        {showSettingsLink ? (
          <Link className="secondary-link" href="/settings">
            打开设置页
          </Link>
        ) : null}
      </div>

      {errorMessage ? <div className="banner-error">{errorMessage}</div> : null}
      {statusMessage ? <div className="banner-success">{statusMessage}</div> : null}

      <div className="fal-status-grid">
        <div className="fal-status-tile">
          <span>当前状态</span>
          <strong>{loading ? "读取中…" : status.configured ? "已配置" : "未配置"}</strong>
          <p>{loading ? "读取中" : sourceLabel(status.source)}</p>
        </div>
        <div className="fal-status-tile">
          <span>当前 Key</span>
          <strong>{status.masked_value || "未保存"}</strong>
          <p>{status.configured ? "可用" : "未启用"}</p>
        </div>
      </div>

      <label className="field">
        <span>{status.configured ? "替换 Fal API Key" : "填写 Fal API Key"}</span>
        <input
          onChange={(event) => setFalKeyInput(event.target.value)}
          placeholder="输入你的 fal.ai API Key"
          type="password"
          value={falKeyInput}
        />
        <small className="field-note">留空并保存，可清除手动保存的 Key。</small>
      </label>

      <div className="fal-card-actions">
        <button className="primary-button" disabled={saving} onClick={() => handleSave().catch(() => undefined)} type="button">
          {saving ? "保存中…" : "保存 Key"}
        </button>
      </div>
    </section>
  );
}

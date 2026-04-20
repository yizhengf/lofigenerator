"use client";

import { useEffect, useMemo, useState } from "react";

import { disconnectYouTubeAccount, getYouTubeAccounts, getYouTubeConnectUrl } from "@/lib/api";
import { formatDateTime } from "@/lib/time";
import { YouTubeAccount, YouTubeAccountsState } from "@/lib/types";

function fallbackLabel(account: YouTubeAccount) {
  return (account.channel_title || account.google_account_name || "YT").slice(0, 1).toUpperCase();
}

function emptyAccountsState(): YouTubeAccountsState {
  return {
    oauth_configured: false,
    accounts: [],
  };
}

function ChannelAvatar({ account }: { account: YouTubeAccount }) {
  const [avatarSrc, setAvatarSrc] = useState(account.thumbnail_url || account.google_account_picture || "");

  useEffect(() => {
    setAvatarSrc(account.thumbnail_url || account.google_account_picture || "");
  }, [account.google_account_picture, account.thumbnail_url]);

  if (!avatarSrc) {
    return <div className="channel-avatar channel-avatar-fallback">{fallbackLabel(account)}</div>;
  }

  return (
    <img
      alt={account.channel_title}
      className="channel-avatar"
      loading="lazy"
      onError={() => {
        if (avatarSrc !== account.google_account_picture && account.google_account_picture) {
          setAvatarSrc(account.google_account_picture);
          return;
        }
        setAvatarSrc("");
      }}
      referrerPolicy="no-referrer"
      src={avatarSrc}
    />
  );
}

export function YouTubeSettingsPanel() {
  const [state, setState] = useState<YouTubeAccountsState>(emptyAccountsState());
  const [loading, setLoading] = useState(true);
  const [disconnectingId, setDisconnectingId] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const connectUrl = useMemo(() => {
    if (typeof window === "undefined") {
      return getYouTubeConnectUrl();
    }
    return getYouTubeConnectUrl(`${window.location.origin}/youtube`);
  }, []);

  async function loadAccounts() {
    setLoading(true);
    try {
      const nextState = await getYouTubeAccounts();
      setState(nextState);
      setErrorMessage("");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "读取 YouTube 频道失败");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAccounts().catch(() => undefined);

    const params = new URLSearchParams(window.location.search);
    const youtubeStatus = params.get("youtube");
    const message = params.get("message");
    const count = params.get("count");
    if (youtubeStatus === "connected") {
      setStatusMessage(count ? `已新增 ${count} 个频道。` : "已新增频道。");
      window.history.replaceState({}, "", window.location.pathname);
    } else if (youtubeStatus === "error") {
      setErrorMessage(message || "绑定失败");
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  async function handleDisconnect(accountId: number) {
    if (!window.confirm("确认移除这个频道吗？")) return;
    setDisconnectingId(accountId);
    setErrorMessage("");
    setStatusMessage("");
    try {
      await disconnectYouTubeAccount(accountId);
      setStatusMessage("已移除频道。");
      await loadAccounts();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "移除频道失败");
    } finally {
      setDisconnectingId(null);
    }
  }

  return (
    <div className="channel-page">
      {errorMessage ? <div className="banner-error">{errorMessage}</div> : null}
      {statusMessage ? <div className="banner-success">{statusMessage}</div> : null}

      <section className="channel-header-bar">
        <div className="channel-header-copy">
          <span className="section-kicker">频道管理</span>
          <h2>已连接频道</h2>
        </div>
        {state.oauth_configured ? (
          <a className="primary-button" href={connectUrl}>
            添加账号
          </a>
        ) : (
          <button className="ghost-button" disabled type="button">
            未配置 OAuth
          </button>
        )}
      </section>

      {loading ? (
        <div className="surface-card empty-state-card">
          <strong>读取中…</strong>
        </div>
      ) : state.accounts.length ? (
        <section className="channel-list">
          {state.accounts.map((account) => (
            <article className="surface-card channel-tile" key={account.id}>
              <div className="channel-tile-main">
                <ChannelAvatar account={account} />

                <div className="channel-tile-copy">
                  <h3>{account.channel_title}</h3>
                  <span>{account.google_account_email || account.channel_handle || account.channel_id}</span>
                  <small>{formatDateTime(account.connected_at)}</small>
                </div>
              </div>

              <div className="channel-tile-actions">
                <span className="channel-status">已连接</span>
                <a className="secondary-link" href={connectUrl}>
                  重新连接
                </a>
                <button
                  className="ghost-button ghost-danger"
                  disabled={disconnectingId === account.id}
                  onClick={() => handleDisconnect(account.id)}
                  type="button"
                >
                  {disconnectingId === account.id ? "移除中…" : "移除"}
                </button>
              </div>
            </article>
          ))}
        </section>
      ) : (
        <div className="surface-card empty-state-card">
          <strong>{state.oauth_configured ? "暂无已连接频道" : "未配置 YouTube OAuth"}</strong>
          {state.oauth_configured ? (
            <a className="primary-button inline-action" href={connectUrl}>
              添加账号
            </a>
          ) : null}
        </div>
      )}
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  fetchNotificationSummary,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationItem,
} from "@/app/lib/notifications";

export default function NotificationBell() {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [ready, setReady] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState<NotificationItem[]>([]);

  async function loadSummary() {
    const token = localStorage.getItem("accessToken");
    if (!token) {
      setLoggedIn(false);
      setUnreadCount(0);
      setItems([]);
      return;
    }
    setLoggedIn(true);
    const summary = await fetchNotificationSummary();
    if (summary) {
      setUnreadCount(summary.unreadCount ?? 0);
      setItems(summary.items ?? []);
    }
  }

  useEffect(() => {
    setReady(true);
    void loadSummary();
    const timer = setInterval(() => {
      void loadSummary();
    }, 30000);
    const onUpdated = () => {
      void loadSummary();
    };
    window.addEventListener('tickernet:notifications-updated', onUpdated);
    window.addEventListener('tickernet:auth-updated', onUpdated);
    return () => {
      clearInterval(timer);
      window.removeEventListener('tickernet:notifications-updated', onUpdated);
      window.removeEventListener('tickernet:auth-updated', onUpdated);
    };
  }, []);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (!rootRef.current) return;
      if (!rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next) await loadSummary();
  }

  async function onItemClick(item: NotificationItem) {
    if (!item.read) {
      const nextCount = await markNotificationRead(item.id);
      if (nextCount !== null) setUnreadCount(nextCount);
      setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, read: true } : n)));
    }
    setOpen(false);
    if (item.targetUrl) {
      if (item.targetUrl.startsWith("http")) window.location.href = item.targetUrl;
      else router.push(item.targetUrl);
    }
  }

  async function onMarkAllRead() {
    const nextCount = await markAllNotificationsRead();
    if (nextCount !== null) {
      setUnreadCount(nextCount);
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
    }
  }

  if (!ready || !loggedIn) return null;

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={toggle}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-100"
        aria-label="알림"
        title="알림"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 3a5 5 0 00-5 5v2.6l-.8 2.4A2 2 0 008.1 16h7.8a2 2 0 001.9-2.6l-.8-2.4V8a5 5 0 00-5-5z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M9 16a3 3 0 006 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>

        {unreadCount > 0 && (
          <span className="absolute -right-1.5 -top-1.5 min-w-[18px] rounded-full bg-red-500 px-1 py-0.5 text-center text-[10px] font-bold leading-none text-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-30 mt-2 w-[340px] rounded-2xl border border-slate-200 bg-white shadow-lg">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="text-sm font-bold text-slate-900">알림</p>
            <button
              type="button"
              onClick={onMarkAllRead}
              className="text-[11px] text-slate-500 hover:text-slate-700"
            >
              모두 읽음
            </button>
          </div>

          {items.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-slate-400">새 알림이 없습니다.</p>
          ) : (
            <ul className="max-h-96 overflow-auto py-1">
              {items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => void onItemClick(item)}
                    className={`flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-slate-50 ${item.read ? "opacity-70" : ""}`}
                  >
                    <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${item.read ? "bg-slate-200" : "bg-blue-500"}`} />
                    <div className="min-w-0 flex-1">
                      <p className={`text-sm ${item.read ? "font-medium text-slate-600" : "font-semibold text-slate-900"}`}>
                        {item.title}
                      </p>
                      {item.body && <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{item.body}</p>}
                      {item.createdAt && <p className="mt-1 text-[11px] text-slate-400">{formatKst(item.createdAt)}</p>}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function formatKst(iso: string) {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return new Intl.DateTimeFormat("ko-KR", {
      timeZone: "Asia/Seoul",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(d);
  } catch {
    return iso;
  }
}

"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { fetchRecentViews, type RecentViewItem } from "@/app/lib/recentViews";

type StoredUser = { name?: string; email?: string };

export default function AuthButton() {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [user, setUser] = useState<StoredUser | null>(null);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [recentViews, setRecentViews] = useState<RecentViewItem[]>([]);
  const [loadingRecent, setLoadingRecent] = useState(false);

  useEffect(() => {
    function sync() {
      const token = localStorage.getItem("accessToken");
      const raw = localStorage.getItem("tickernet_user");
      if (token && raw) {
        try {
          setUser(JSON.parse(raw) as StoredUser);
        } catch {
          setUser({ name: "사용자" });
        }
      } else if (token) {
        setUser({ name: "사용자" });
      } else {
        setUser(null);
      }
      setReady(true);
    }
    sync();
    window.addEventListener("tickernet:auth-updated", sync);
    return () => window.removeEventListener("tickernet:auth-updated", sync);
  }, []);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (!rootRef.current) return;
      if (!rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  async function loadRecent() {
    setLoadingRecent(true);
    const items = await fetchRecentViews(10);
    setRecentViews(items);
    setLoadingRecent(false);
  }

  async function toggleOpen() {
    const next = !open;
    setOpen(next);
    if (next) {
      await loadRecent();
    }
  }

  function logout() {
    localStorage.removeItem("accessToken");
    localStorage.removeItem("tickernet_user");
    setUser(null);
    setRecentViews([]);
    setOpen(false);
    router.push("/");
    router.refresh();
  }

  if (!ready) {
    return <div className="h-9 w-[72px] rounded-xl bg-slate-100" />;
  }

  if (user) {
    const label = user.name || user.email || "사용자";
    return (
      <div className="relative" ref={rootRef}>
        <button
          type="button"
          onClick={toggleOpen}
          className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
        >
          {label}님
        </button>

        {open && (
          <div className="absolute right-0 top-full z-30 mt-2 w-[320px] rounded-2xl border border-slate-200 bg-white p-4 shadow-lg">
            <div className="border-b border-slate-100 pb-3">
              <p className="text-sm font-bold text-slate-900">{label}</p>
              <p className="mt-1 text-xs text-slate-500">{user.email || "이메일 정보 없음"}</p>
            </div>

            <div className="mt-3">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-700">최근 조회 종목</p>
                <button
                  type="button"
                  onClick={loadRecent}
                  className="text-[11px] text-slate-400 hover:text-slate-600"
                >
                  새로고침
                </button>
              </div>

              {loadingRecent ? (
                <div className="space-y-2 py-1">
                  <div className="h-8 animate-pulse rounded bg-slate-100" />
                  <div className="h-8 animate-pulse rounded bg-slate-100" />
                  <div className="h-8 animate-pulse rounded bg-slate-100" />
                </div>
              ) : recentViews.length === 0 ? (
                <p className="py-3 text-xs text-slate-400">최근 조회한 종목이 없습니다.</p>
              ) : (
                <ul className="max-h-64 space-y-1 overflow-auto">
                  {recentViews.map((item) => (
                    <li key={`${item.symbol}-${item.viewedAt ?? ""}`}>
                      <button
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          router.push(`/ticker/${encodeURIComponent(item.symbol)}`);
                        }}
                        className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-left hover:bg-slate-50"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-800">
                            {item.name || item.symbol}
                          </p>
                          <p className="text-[11px] text-slate-400">{item.symbol}</p>
                        </div>
                        {item.market && (
                          <span className="ml-2 shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                            {item.market}
                          </span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="mt-3 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={logout}
                className="w-full rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                로그아웃
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <Link
      href="/login"
      className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
    >
      로그인
    </Link>
  );
}

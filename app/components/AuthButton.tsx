"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type StoredUser = { name?: string; email?: string };

export default function AuthButton() {
  const router = useRouter();
  const [user, setUser] = useState<StoredUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem("accessToken");
    const raw = localStorage.getItem("tickernet_user");
    if (token && raw) {
      try {
        setUser(JSON.parse(raw) as StoredUser);
      } catch {
        setUser(null);
      }
    } else if (token) {
      setUser({ name: "사용자" });
    } else {
      setUser(null);
    }
    setReady(true);
  }, []);

  function logout() {
    localStorage.removeItem("accessToken");
    localStorage.removeItem("tickernet_user");
    setUser(null);
    router.push("/");
    router.refresh();
  }

  if (!ready) {
    return <div className="h-9 w-[72px] rounded-xl bg-slate-100" />;
  }

  if (user) {
    const label = user.name || user.email || "사용자";
    return (
      <div className="flex items-center gap-2">
        <span className="hidden max-w-[160px] truncate text-xs font-medium text-slate-700 sm:inline">
          {label}님
        </span>
        <button
          type="button"
          onClick={logout}
          className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
        >
          로그아웃
        </button>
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

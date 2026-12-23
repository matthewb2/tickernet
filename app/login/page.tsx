"use client";

import { useEffect, useRef, useState } from "react";
import { apiUrl } from "@/app/lib/apiBase";
import Link from "next/link";
import Script from "next/script";
import { useRouter } from "next/navigation";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (options: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: Record<string, string | number | boolean>
          ) => void;
        };
      };
    };
  }
}

function maskClientId(id: string) {
  if (!id) return "(empty)";
  if (id.length <= 16) return id;
  return `${id.slice(0, 10)}...${id.slice(-18)} (len=${id.length})`;
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleReady, setGoogleReady] = useState(false);
  const [debugOrigin, setDebugOrigin] = useState("");
  const googleButtonRef = useRef<HTMLDivElement | null>(null);
  const googleInitializedRef = useRef<string>("");
  const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";

  useEffect(() => {
    setDebugOrigin(window.location.origin);
  }, []);

  async function handleLoginResponse(res: Response) {
    const json = await res.json();
    if (!res.ok || !json.ok) {
      throw new Error(json.message || "로그인에 실패했습니다.");
    }
    const token = json.item?.token?.accessToken;
    if (token) localStorage.setItem("accessToken", token);

    const user = {
      name: json.item?.name ?? "",
      email: json.item?.email ?? "",
    };
    localStorage.setItem("tickernet_user", JSON.stringify(user));

    setMessage("로그인되었습니다. 메인 화면으로 이동합니다.");
    router.push("/");
    router.refresh();
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMessage(null);
    try {
      const res = await fetch(apiUrl("/users/login"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      await handleLoginResponse(res);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "로그인에 실패했습니다.");
    } finally {
      setLoading(false);
    }
  }

  async function onGoogleCredential(credential?: string) {
    if (!credential) {
      setMessage("Google 로그인에 실패했습니다.");
      return;
    }
    setLoading(true);
    setMessage(null);
    try {
      const res = await fetch(apiUrl("/users/login/google"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential }),
      });
      await handleLoginResponse(res);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Google 로그인에 실패했습니다.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!googleReady || !googleButtonRef.current || !window.google || !googleClientId) return;

    const origin = window.location.origin;
    console.info("[GoogleLoginDebug]", {
      origin,
      href: window.location.href,
      googleReady,
      hasGoogleObject: !!window.google,
      clientId: googleClientId,
      clientIdMasked: maskClientId(googleClientId),
    });

    if (googleInitializedRef.current !== googleClientId) {
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: (response) => {
          console.info("[GoogleLoginDebug] credential callback", {
            origin: window.location.origin,
            hasCredential: !!response?.credential,
            credentialLength: response?.credential?.length ?? 0,
          });
          void onGoogleCredential(response.credential);
        },
      });
      googleInitializedRef.current = googleClientId;
      console.info("[GoogleLoginDebug] initialize() called");
    }

    const render = () => {
      if (!googleButtonRef.current || !window.google) return;
      const containerWidth = Math.floor(googleButtonRef.current.clientWidth || 384);
      const width = Math.max(200, Math.min(384, containerWidth));
      googleButtonRef.current.innerHTML = "";
      window.google.accounts.id.renderButton(googleButtonRef.current, {
        theme: "outline",
        size: "large",
        shape: "pill",
        text: "continue_with",
        width,
        locale: "ko",
      });
      console.info("[GoogleLoginDebug] renderButton()", { origin: window.location.origin, width, containerWidth });
    };

    render();

    const ro = new ResizeObserver(() => render());
    ro.observe(googleButtonRef.current);
    return () => ro.disconnect();
  }, [googleReady, googleClientId]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <Script
        src="https://accounts.google.com/gsi/client"
        strategy="afterInteractive"
        onLoad={() => {
          console.info("[GoogleLoginDebug] GSI script loaded", { origin: window.location.origin });
          setGoogleReady(true);
        }}
        onError={(e) => {
          console.error("[GoogleLoginDebug] GSI script load error", e);
        }}
      />
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 text-center">
          <Link href="/" className="inline-block text-2xl font-bold tracking-tight text-slate-900">
            TickerNet <span className="text-blue-600">티커넷</span>
          </Link>
          <h1 className="mt-4 text-2xl font-bold text-slate-900">로그인</h1>
          <p className="mt-2 text-sm text-slate-500">TickerNet 계정으로 로그인하세요.</p>
        </div>

        <div className="space-y-4">
          <div className="flex justify-center">
            {googleClientId ? (
              <div ref={googleButtonRef} className="min-h-[44px] w-full max-w-[384px]" />
            ) : (
              <div className="w-full rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                Google 로그인을 사용하려면 <code>NEXT_PUBLIC_GOOGLE_CLIENT_ID</code> 환경변수를 설정하세요.
              </div>
            )}
          </div>

          <div className="flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="text-xs text-slate-400">또는 이메일로 로그인</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <form onSubmit={onSubmit} className="space-y-4">
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-700">이메일</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500"
                required
              />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-700">비밀번호</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="비밀번호"
                className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500"
                required
              />
            </label>
            {message && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                {message}
              </div>
            )}
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
            >
              {loading ? "로그인 중..." : "로그인"}
            </button>
          </form>
        </div>

        <div className="mt-5 text-center">
          <Link href="/" className="text-sm text-slate-500 hover:text-slate-700 hover:underline">
            메인으로 돌아가기
          </Link>
        </div>

        <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
          <div className="mb-1 font-semibold text-slate-700">Google 로그인 디버그</div>
          <div>origin: <code className="break-all">{debugOrigin || "(loading)"}</code></div>
          <div>clientId: <code className="break-all">{maskClientId(googleClientId)}</code></div>
          <div>google script ready: <code>{String(googleReady)}</code></div>
          <div className="mt-1 text-slate-500">브라우저 콘솔의 <code>[GoogleLoginDebug]</code> 로그도 확인하세요.</div>
        </div>
      </div>
    </main>
  );
}

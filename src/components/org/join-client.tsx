"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn, signOut } from "next-auth/react";
import { Loader2 } from "lucide-react";

import { useT } from "@/i18n/client";
import { acceptInviteAction, registerViaInviteAction, takeOverProfileAction } from "@/actions/org-onboarding";

/**
 * Klientdelen av /join: gå med, skapa konto (mejlen förifylld och låst) eller
 * ta över en hanterad profil. Efter konto/övertagande loggas man in direkt
 * (samma signIn("credentials") som registreringen) och hamnar i medlemsguiden.
 */

type Mode = "accept" | "register" | "login" | "takeover" | "alreadyMember" | "wrongAccount";

const inputClass =
  "w-full rounded-xl border border-nordic-highlight/40 bg-nordic-primary px-4 py-3 text-nordic-secondary placeholder:text-nordic-highlight/60 focus:border-nordic-accent focus:outline-none focus:ring-2 focus:ring-nordic-accent/60";
const primary =
  "flex w-full min-h-[48px] items-center justify-center gap-2 rounded-xl bg-nordic-secondary font-bold text-nordic-primary transition hover:bg-nordic-support disabled:opacity-50";

export function JoinClient({
  token,
  mode,
  email,
  sessionEmail,
  orgName,
}: {
  token: string;
  mode: Mode;
  email: string;
  sessionEmail: string | null;
  orgName: string;
}) {
  const t = useT();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [username, setUsername] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");

  const loginHref = `/login?callbackUrl=${encodeURIComponent(`/join?token=${token}`)}`;

  const goToGuide = () => {
    router.push("/onboarding/member");
    router.refresh();
  };

  const signInAndGo = async (loginEmail: string) => {
    const result = await signIn("credentials", { redirect: false, email: loginEmail, password });
    if (result?.error) {
      router.push(loginHref);
      return;
    }
    goToGuide();
  };

  const accept = () => {
    setError(null);
    startTransition(async () => {
      const result = await acceptInviteAction(token);
      if (!result.ok) setError(t(`org.errors.${result.error}`));
      else goToGuide();
    });
  };

  const register = (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await registerViaInviteAction(token, { username, password, name });
      if (!result.ok) {
        setError(t(`org.errors.${result.error}`));
        return;
      }
      await signInAndGo(result.email);
    });
  };

  const takeover = (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await takeOverProfileAction(token, { password });
      if (!result.ok) {
        setError(t(`org.errors.${result.error}`));
        return;
      }
      await signInAndGo(result.email);
    });
  };

  const errorBox = error && (
    <p role="alert" className="rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400">
      {error}
    </p>
  );

  const emailField = (
    <div className="space-y-2">
      <label htmlFor="join-email" className="block text-sm font-medium text-nordic-highlight">
        {t("common.email")}
      </label>
      <input id="join-email" type="email" value={email} readOnly aria-readonly className={`${inputClass} opacity-70`} />
      <p className="text-xs text-nordic-highlight">{t("org.join.emailLocked")}</p>
    </div>
  );

  const passwordField = (
    <div className="space-y-2">
      <label htmlFor="join-password" className="block text-sm font-medium text-nordic-highlight">
        {t("common.password")}
      </label>
      <input
        id="join-password"
        type="password"
        required
        minLength={6}
        autoComplete="new-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className={inputClass}
        placeholder="••••••••"
      />
    </div>
  );

  if (mode === "alreadyMember") {
    return (
      <div className="space-y-4">
        <p className="text-sm text-nordic-highlight">{t("org.join.alreadyMember", { org: orgName })}</p>
        <Link href="/dashboard" className={primary}>
          {t("org.member.toDashboard")}
        </Link>
      </div>
    );
  }

  if (mode === "wrongAccount") {
    // Inbjudan gäller ett annat konto: logga ut och tillbaka till /join via inloggningen.
    return (
      <div className="space-y-4">
        <h2 className="text-lg font-semibold">{t("org.join.wrongAccountTitle")}</h2>
        <p role="alert" className="text-sm text-amber-200">
          {t("org.join.wrongAccountBody", { email, current: sessionEmail ?? "" })}
        </p>
        <button
          type="button"
          onClick={() => startTransition(() => signOut({ callbackUrl: loginHref }))}
          disabled={isPending}
          className={primary}
        >
          {isPending ? <Loader2 className="animate-spin" /> : t("org.join.switchAccount")}
        </button>
      </div>
    );
  }

  if (mode === "accept") {
    return (
      <div className="space-y-4">
        {errorBox}
        <button type="button" onClick={accept} disabled={isPending} className={primary}>
          {isPending ? <Loader2 className="animate-spin" /> : t("org.join.accept", { org: orgName })}
        </button>
      </div>
    );
  }

  if (mode === "login") {
    return (
      <div className="space-y-4">
        <p className="text-sm text-nordic-highlight">{t("org.join.hasAccount", { email })}</p>
        <Link href={loginHref} className={primary}>
          {t("org.join.login")}
        </Link>
      </div>
    );
  }

  if (mode === "takeover") {
    return (
      <form onSubmit={takeover} className="space-y-5">
        {sessionEmail && <p className="text-xs text-amber-200">{t("org.join.takeoverSwitchAccount")}</p>}
        {emailField}
        {passwordField}
        {errorBox}
        <button type="submit" disabled={isPending} className={primary}>
          {isPending ? <Loader2 className="animate-spin" /> : t("org.join.takeoverSubmit")}
        </button>
      </form>
    );
  }

  return (
    <div className="space-y-5">
      <form onSubmit={register} className="space-y-5">
        {emailField}
        <div className="space-y-2">
          <label htmlFor="join-name" className="block text-sm font-medium text-nordic-highlight">
            {t("org.join.name")}
          </label>
          <input id="join-name" type="text" autoComplete="name" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </div>
        <div className="space-y-2">
          <label htmlFor="join-username" className="block text-sm font-medium text-nordic-highlight">
            {t("auth.register.username")}
          </label>
          <input
            id="join-username"
            type="text"
            required
            minLength={3}
            maxLength={30}
            pattern="[a-zA-Z0-9_]+"
            autoCapitalize="none"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className={inputClass}
            placeholder={t("auth.register.usernamePlaceholder")}
          />
        </div>
        {passwordField}
        {errorBox}
        <button type="submit" disabled={isPending} className={primary}>
          {isPending ? <Loader2 className="animate-spin" /> : t("org.join.register")}
        </button>
      </form>
      <p className="text-center text-sm text-nordic-highlight">
        {t("org.join.haveAccount")}{" "}
        <Link href={loginHref} className="font-semibold text-nordic-accent">
          {t("org.join.login")}
        </Link>
      </p>
    </div>
  );
}

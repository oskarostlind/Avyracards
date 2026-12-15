"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, CreditCard, Loader2, Minus, Plus, Sparkles } from "lucide-react";

import { useLocaleTag, useT } from "@/i18n/client";
import { useNativePlatform } from "@/hooks/useNativePlatform";
import {
  ORG_MAX_SEATS,
  orgPriceLadder,
  orgSeatDiscount,
  clampSeats,
  orgMinSeats,
  orgSeatUnitPriceOre,
  orgTotalOre,
} from "@/lib/org/pricing";

/**
 * Betalningsfliken i org-dashboarden. Priset räknas med samma funktioner som
 * kassan (src/lib/org/pricing.ts), så det som visas är det som debiteras.
 *
 * Guideline 3.1.1/3.1.3: i iOS-appen (och Android-appen) visas inga köp- eller
 * betalportalsknappar — bara status och "hantera på webben", precis som
 * privat premium (billing-view.tsx / premium-checkout-form.tsx). Knapparna
 * renderas först när plattformen är känd och är "web", så de blinkar aldrig
 * förbi i appen.
 */

export type OrgBillingState = {
  orgId: string;
  canManage: boolean;
  premium: boolean;
  paidSeats: number;
  compSeats: number;
  usedSeats: number;
  status: string | null;
  /** ISO-sträng. */
  currentPeriodEnd: string | null;
  hasLiveSubscription: boolean;
  hasCustomer: boolean;
  justPaid: boolean;
};

function useSek() {
  const tag = useLocaleTag();
  return useMemo(() => {
    // Hela kronor utan decimaler, annars alltid två (269,10 kr — inte 269,1 kr).
    const whole = new Intl.NumberFormat(tag, { style: "currency", currency: "SEK", minimumFractionDigits: 0, maximumFractionDigits: 0 });
    const cents = new Intl.NumberFormat(tag, { style: "currency", currency: "SEK", minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return (ore: number) => (ore % 100 === 0 ? whole : cents).format(ore / 100);
  }, [tag]);
}

async function postJson(url: string, body?: unknown): Promise<{ ok: boolean; data: Record<string, unknown> }> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = ((await res.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
    return { ok: res.ok, data };
  } catch {
    return { ok: false, data: {} };
  }
}

function SeatPicker({
  value,
  min,
  onChange,
  id,
}: {
  value: number;
  min: number;
  onChange: (n: number) => void;
  id: string;
}) {
  const t = useT();
  const clamp = (n: number) => clampSeats(n, min);
  // Fältet klampas först när man lämnar det (blur/Enter) — klampning per
  // tangenttryck gjorde att t.ex. "12" med minimum 5 blev 5 → 52. Giltiga
  // värden slår igenom direkt (live-pris).
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    onChange(clamp(draft.trim() === "" ? min : Number(draft)));
    setDraft(null);
  };
  const btn =
    "flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 text-nordic-secondary transition hover:bg-white/5 disabled:opacity-40";
  return (
    <div className="flex items-center gap-2">
      <button type="button" className={btn} onClick={() => onChange(clamp(value - 1))} disabled={value <= min} aria-label={t("org.billing.decrease")}>
        <Minus size={16} aria-hidden />
      </button>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        max={ORG_MAX_SEATS}
        value={draft ?? String(value)}
        onChange={(e) => {
          setDraft(e.target.value);
          // Giltigt värde → priset uppdateras direkt; annat väntar till blur.
          const n = Number(e.target.value);
          if (e.target.value.trim() !== "" && Number.isInteger(n) && n >= min && n <= ORG_MAX_SEATS) onChange(n);
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
        }}
        className="h-11 w-24 rounded-xl border border-white/10 bg-slate-900 px-3 text-center text-base font-semibold text-nordic-secondary outline-none focus:border-nordic-accent"
      />
      <button type="button" className={btn} onClick={() => onChange(clamp(value + 1))} disabled={value >= ORG_MAX_SEATS} aria-label={t("org.billing.increase")}>
        <Plus size={16} aria-hidden />
      </button>
    </div>
  );
}

function Quote({ seats }: { seats: number }) {
  const t = useT();
  const sek = useSek();
  const discount = orgSeatDiscount(seats);
  return (
    <dl data-testid="org-billing-quote" className="grid grid-cols-1 gap-1 text-sm sm:grid-cols-3">
      <div>
        <dt className="text-xs text-slate-500">{t("org.billing.perSeatLabel")}</dt>
        <dd className="font-semibold text-nordic-secondary">{t("org.billing.perSeat", { price: sek(orgSeatUnitPriceOre(seats)) })}</dd>
      </div>
      <div>
        <dt className="text-xs text-slate-500">{t("org.billing.discountLabel")}</dt>
        <dd className="font-semibold text-nordic-secondary">
          {discount > 0 ? t("org.billing.discount", { percent: Math.round(discount * 100) }) : t("org.billing.noDiscount")}
        </dd>
      </div>
      <div>
        <dt className="text-xs text-slate-500">{t("org.billing.totalLabel")}</dt>
        <dd className="text-base font-bold text-nordic-secondary">{t("org.billing.total", { price: sek(orgTotalOre(seats)) })}</dd>
      </div>
    </dl>
  );
}

export function OrgBillingPanel({ state }: { state: OrgBillingState }) {
  const t = useT();
  const sek = useSek();
  const tag = useLocaleTag();
  const router = useRouter();
  const platform = useNativePlatform();
  const isWeb = platform === "web";
  const inApp = platform === "ios" || platform === "android";

  // Samma regel som servern (validateSeatCount): gratisplatserna täcker en del
  // av medlemmarna, så minimum är max(1, used − comp) betalda platser.
  const minSeats = orgMinSeats(state.usedSeats, state.compSeats);
  const [seats, setSeats] = useState(Math.max(minSeats, state.paidSeats || minSeats));
  const [busy, setBusy] = useState<null | "checkout" | "seats" | "portal">(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(state.justPaid ? t("org.billing.success") : null);

  const errorText = (data: Record<string, unknown>) => {
    const key = typeof data.error === "string" ? data.error : "generic";
    return t(`org.billing.errors.${key}`, { min: Number(data.min ?? minSeats), max: Number(data.max ?? ORG_MAX_SEATS) });
  };

  const startCheckout = async () => {
    setBusy("checkout");
    setError(null);
    const { ok, data } = await postJson(`/api/org/${state.orgId}/billing/checkout`, { seats });
    if (ok && typeof data.url === "string") {
      window.location.href = data.url;
      return;
    }
    setError(errorText(data));
    setBusy(null);
  };

  const changeSeats = async () => {
    setBusy("seats");
    setError(null);
    setNotice(null);
    const { ok, data } = await postJson(`/api/org/${state.orgId}/billing/seats`, { seats });
    setBusy(null);
    if (!ok) {
      setError(errorText(data));
      return;
    }
    setNotice(t("org.billing.seatsUpdated"));
    router.refresh();
  };

  const openPortal = async () => {
    setBusy("portal");
    setError(null);
    const { ok, data } = await postJson(`/api/org/${state.orgId}/billing/portal`);
    if (ok && typeof data.url === "string") {
      window.location.href = data.url;
      return;
    }
    setError(errorText(data));
    setBusy(null);
  };

  const ladder = orgPriceLadder();
  const planLabel = state.hasLiveSubscription
    ? t("org.billing.planPremium", { count: state.paidSeats })
    : state.premium
      ? t("org.billing.planComp")
      : t("org.billing.planFree");
  const periodEnd = state.currentPeriodEnd
    ? new Intl.DateTimeFormat(tag, { dateStyle: "medium" }).format(new Date(state.currentPeriodEnd))
    : null;

  const card = "space-y-4 rounded-3xl border border-white/10 bg-slate-900/40 p-4 sm:p-5";
  const primary =
    "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-nordic-secondary px-5 text-sm font-bold text-nordic-primary transition hover:bg-nordic-support disabled:opacity-60";
  const secondary =
    "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/15 px-5 text-sm font-semibold text-nordic-secondary transition hover:bg-white/5 disabled:opacity-60";

  return (
    <div className="space-y-6" data-testid="org-billing">
      {notice && (
        <p role="status" className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      )}

      {/* Nuvarande plan */}
      <section className={card}>
        <h2 className="flex items-center gap-2 text-lg font-semibold text-nordic-secondary">
          <CreditCard size={18} aria-hidden /> {t("org.billing.currentPlan")}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <span data-testid="org-billing-plan" className="text-xl font-bold text-nordic-secondary">
            {planLabel}
          </span>
          {state.compSeats > 0 && (
            <span className="rounded-full border border-nordic-accent/30 bg-nordic-accent/10 px-2 py-0.5 text-xs font-semibold text-nordic-accent">
              {t("org.billing.compSeats", { count: state.compSeats })}
            </span>
          )}
          {state.status && state.hasLiveSubscription && (
            <span className="rounded-full border border-white/15 px-2 py-0.5 text-xs font-semibold text-nordic-highlight">
              {t(`org.billing.status.${state.status}`)}
            </span>
          )}
        </div>
        {state.hasLiveSubscription && (
          <>
            <Quote seats={state.paidSeats} />
            {periodEnd && <p className="text-sm text-nordic-highlight">{t("org.billing.renews", { date: periodEnd })}</p>}
          </>
        )}
        {state.premium && (
          <p className="text-sm text-nordic-highlight">
            {t("org.billing.seatsUsed", { used: state.usedSeats, total: state.paidSeats + state.compSeats })}
          </p>
        )}
      </section>

      {/* Vad premium ger (gratisorg) */}
      {!state.premium && (
        <section className={card}>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-nordic-secondary">
            <Sparkles size={18} className="text-nordic-accent" aria-hidden /> {t("org.billing.freeTitle")}
          </h2>
          <ul className="space-y-2 text-sm text-nordic-highlight">
            {(["themes", "brand", "apply", "seats"] as const).map((key) => (
              <li key={key} className="flex gap-2">
                <Check size={16} className="mt-0.5 shrink-0 text-emerald-400" aria-hidden />
                <span>{t(`org.billing.benefits.${key}`)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Köp / ändra / hantera */}
      {inApp && (
        <p data-testid="org-billing-in-app" className="rounded-2xl border border-amber-500/20 bg-amber-500/10 px-4 py-3 text-sm text-amber-200/90">
          {t("org.billing.inApp")}
        </p>
      )}
      {isWeb && !state.canManage && <p className="text-sm text-nordic-highlight">{t("org.billing.ownerOnly")}</p>}
      {isWeb && state.canManage && (
        <section className={card}>
          <h2 className="text-lg font-semibold text-nordic-secondary">
            {state.hasLiveSubscription ? t("org.billing.changeTitle") : t("org.billing.upgradeTitle")}
          </h2>
          <label htmlFor="org-billing-seats" className="block text-[13px] font-semibold text-slate-300">
            {t("org.billing.seatsLabel")}
          </label>
          <SeatPicker id="org-billing-seats" value={seats} min={minSeats} onChange={setSeats} />
          <p className="text-[13px] text-slate-500">{t("org.billing.seatsMin", { min: minSeats })}</p>
          <Quote seats={seats} />
          {state.hasLiveSubscription ? (
            <>
              <p className="text-[13px] text-slate-500">{t("org.billing.changeHint")}</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={primary} onClick={changeSeats} disabled={busy !== null || seats === state.paidSeats}>
                  {busy === "seats" && <Loader2 size={16} className="animate-spin" aria-hidden />}
                  {t("org.billing.changeSubmit")}
                </button>
              </div>
            </>
          ) : (
            <button type="button" className={primary} onClick={startCheckout} disabled={busy !== null}>
              {busy === "checkout" && <Loader2 size={16} className="animate-spin" aria-hidden />}
              {t("org.billing.upgrade")}
            </button>
          )}
          {state.hasCustomer && (
            <div className="space-y-2 border-t border-white/10 pt-4">
              <p className="text-[13px] text-slate-500">{t("org.billing.manageHint")}</p>
              <button type="button" className={secondary} onClick={openPortal} disabled={busy !== null}>
                {busy === "portal" && <Loader2 size={16} className="animate-spin" aria-hidden />}
                {t("org.billing.manage")}
              </button>
            </div>
          )}
        </section>
      )}

      {/* Prisstege */}
      <section className={card}>
        <h2 className="text-lg font-semibold text-nordic-secondary">{t("org.billing.ladderTitle")}</h2>
        <table className="w-full text-left text-sm" data-testid="org-billing-ladder">
          <thead className="text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="py-2 pr-3 font-semibold">{t("org.billing.ladderSeats")}</th>
              <th className="py-2 pr-3 font-semibold">{t("org.billing.ladderDiscount")}</th>
              <th className="py-2 font-semibold">{t("org.billing.ladderPrice")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5 text-nordic-highlight">
            {ladder.map((step, i) => {
              const next = ladder[i + 1];
              return (
                <tr key={step.minSeats}>
                  <td className="py-2 pr-3">
                    {next
                      ? t("org.billing.ladderRange", { from: step.minSeats, to: next.minSeats - 1 })
                      : t("org.billing.ladderFrom", { from: step.minSeats })}
                  </td>
                  <td className="py-2 pr-3">{step.discount > 0 ? `${Math.round(step.discount * 100)} %` : "—"}</td>
                  <td className="py-2 font-semibold text-nordic-secondary">{sek(step.unitOre)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="text-[13px] text-slate-500">{t("org.billing.ladderHint")}</p>
      </section>
    </div>
  );
}

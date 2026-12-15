"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

import { useT } from "@/i18n/client";

/**
 * "Ta bort" i org-dashboardens medlemslista (fas 5). En riktig dialog i
 * stället för window.confirm, med valen som gäller för profilen:
 * - eget konto: Koppla loss
 * - hanterad profil: Överlämna till (kort + ev. direktlänk) eller Ta bort profil
 * - ägaren: kan inte tas bort
 * Själva åtgärderna är server actions (src/actions/org-dashboard.ts).
 */

type FormAction = (formData: FormData) => void | Promise<void>;

export function OffboardDialog({
  name,
  isManaged,
  isOwner,
  adminProtected = false,
  successors,
  detachAction,
  handOverAction,
  suspendAction,
}: {
  name: string;
  isManaged: boolean;
  isOwner: boolean;
  /** Målet är ADMIN och aktören inte OWNER/plattformsadmin (servern vägrar också). */
  adminProtected?: boolean;
  successors: { id: string; label: string }[];
  detachAction: FormAction;
  handOverAction: FormAction;
  suspendAction: FormAction;
}) {
  const t = useT();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const successorId = useId();
  const reasonId = useId();

  // Dialogen renderas först när den öppnas (en lista med efterträdare per rad
  // hade blivit tung i stora företag) och i <body> via portal: raden ska bara
  // innehålla sin egen text, och <dialog> hör inte hemma i en <td>.
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (open && ref.current && !ref.current.open) ref.current.showModal();
  }, [open]);

  const close = () => ref.current?.close();
  const section = "space-y-3 rounded-2xl border border-white/10 bg-slate-950/40 p-4";
  const danger = "min-h-[44px] rounded-xl border border-red-500/40 px-4 text-sm font-semibold text-red-300 transition hover:bg-red-500/10";
  const neutral =
    "min-h-[44px] rounded-xl bg-nordic-secondary px-4 text-sm font-bold text-nordic-primary transition hover:bg-nordic-support disabled:opacity-50";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-[36px] rounded-lg border border-red-500/30 px-3 text-xs font-semibold text-red-300 transition hover:bg-red-500/10"
      >
        {t("org.dashboard.members.remove")}
      </button>
      {open &&
        createPortal(
          <dialog
            ref={ref}
            onClose={() => setOpen(false)}
            aria-labelledby={titleId}
            className="w-[min(92vw,32rem)] rounded-3xl border border-white/10 bg-slate-900 p-0 text-left text-nordic-secondary backdrop:bg-black/70"
          >
            <div className="max-h-[85vh] space-y-4 overflow-y-auto p-5">
              <div className="flex items-start justify-between gap-3">
                <h2 id={titleId} className="text-lg font-bold">
                  {t("org.dashboard.offboard.title", { name })}
                </h2>
                <button
                  type="button"
                  onClick={close}
                  aria-label={t("org.dashboard.offboard.cancel")}
                  className="text-nordic-highlight hover:text-white"
                >
                  <X size={18} aria-hidden />
                </button>
              </div>

              {isOwner ? (
                <div className={section}>
                  <h3 className="font-semibold">{t("org.dashboard.offboard.ownerTitle")}</h3>
                  <p className="text-sm text-nordic-highlight">{t("org.dashboard.offboard.ownerBody")}</p>
                </div>
              ) : adminProtected ? (
                <div className={section}>
                  <h3 className="font-semibold">{t("org.dashboard.offboard.adminTitle")}</h3>
                  <p className="text-sm text-nordic-highlight">{t("org.dashboard.offboard.adminBody")}</p>
                </div>
              ) : isManaged ? (
                <>
                  <form action={handOverAction} className={section}>
                    <h3 className="font-semibold">{t("org.dashboard.offboard.handoverTitle")}</h3>
                    <p className="text-sm text-nordic-highlight">{t("org.dashboard.offboard.handoverBody")}</p>
                    {successors.length === 0 ? (
                      <p className="text-sm text-amber-200">{t("org.dashboard.offboard.noSuccessor")}</p>
                    ) : (
                      <>
                        {/* Etiketten omsluter inte select:en — då hade valt alternativ blivit en del av namnet. */}
                        <div className="flex flex-col gap-1.5">
                          <label htmlFor={successorId} className="text-[13px] font-semibold text-slate-300">
                            {t("org.dashboard.offboard.successor")}
                          </label>
                          <select
                            id={successorId}
                            name="successorId"
                            required
                            defaultValue=""
                            className="min-h-[44px] rounded-xl border border-white/10 bg-slate-950 px-3 text-sm text-nordic-secondary"
                          >
                            <option value="" disabled>
                              {t("org.dashboard.offboard.successorPlaceholder")}
                            </option>
                            {successors.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <label className="flex items-start gap-2 text-sm text-nordic-highlight">
                          <input type="checkbox" name="redirect" defaultChecked className="mt-1" />
                          <span>{t("org.dashboard.offboard.redirect")}</span>
                        </label>
                        <button type="submit" className={neutral}>
                          {t("org.dashboard.offboard.handoverSubmit")}
                        </button>
                      </>
                    )}
                  </form>
                  <form action={suspendAction} className={section}>
                    <h3 className="font-semibold">{t("org.dashboard.offboard.removeTitle")}</h3>
                    <p className="text-sm text-nordic-highlight">{t("org.dashboard.offboard.removeBody")}</p>
                    <label htmlFor={reasonId} className="flex flex-col gap-1.5 text-[13px] font-semibold text-slate-300">
                      {t("org.dashboard.offboard.reason")}
                      <input
                        id={reasonId}
                        name="reason"
                        maxLength={300}
                        className="min-h-[44px] rounded-xl border border-white/10 bg-slate-950 px-3 text-sm text-nordic-secondary"
                      />
                    </label>
                    <button type="submit" className={danger}>
                      {t("org.dashboard.offboard.removeSubmit")}
                    </button>
                  </form>
                </>
              ) : (
                <form action={detachAction} className={section}>
                  <h3 className="font-semibold">{t("org.dashboard.offboard.detachTitle")}</h3>
                  <p className="text-sm text-nordic-highlight">{t("org.dashboard.offboard.detachBody", { name })}</p>
                  <button type="submit" className={danger}>
                    {t("org.dashboard.offboard.detachSubmit")}
                  </button>
                </form>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={close}
                  className="min-h-[44px] px-4 text-sm font-semibold text-nordic-highlight hover:text-white"
                >
                  {t("org.dashboard.offboard.cancel")}
                </button>
              </div>
            </div>
          </dialog>,
          document.body,
        )}
    </>
  );
}

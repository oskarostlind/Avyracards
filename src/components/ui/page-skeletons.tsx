import { Skeleton, SkeletonPage } from "@/components/ui/skeleton";
import { getT } from "@/i18n/server";

/*
 * Skelettsidor för route-nivåns loading.tsx. Next visar dem direkt vid
 * navigering medan serverkomponenten hämtar data, så användaren ser sidans
 * form i stället för en tom skärm. Formerna följer de riktiga sidorna
 * (samma bakgrund, bredd och ungefärliga blockhöjder) så att inget hoppar
 * när innehållet ersätter skelettet.
 */

function Glows() {
  return (
    <>
      <div className="pointer-events-none fixed left-0 top-0 h-[500px] w-[500px] rounded-full bg-indigo-500/10 blur-[100px]" />
      <div className="pointer-events-none fixed bottom-0 right-0 h-[500px] w-[500px] rounded-full bg-emerald-500/10 blur-[100px]" />
    </>
  );
}

/** /dashboard — rubrik, lägesväljare, flikrad och en lista med kort. */
export function DashboardSkeleton() {
  return (
    <SkeletonPage label={getT()("common.loading")} className="relative min-h-screen overflow-x-clip bg-slate-950">
      <Glows />
      <div className="relative z-10 mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-5 sm:py-8">
        <div className="space-y-4">
          <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-2">
              <Skeleton className="h-8 w-48" />
              <Skeleton className="hidden h-4 w-64 sm:block" />
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="h-[54px] flex-1 rounded-[14px] sm:w-56 sm:flex-none" />
              <Skeleton className="h-[54px] w-28 rounded-[14px]" />
            </div>
          </div>
          <Skeleton className="h-[54px] w-full rounded-[14px]" />
          <div className="space-y-3 pb-6">
            <Skeleton className="h-40 w-full rounded-3xl" />
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-16 w-full rounded-2xl" />
            ))}
          </div>
        </div>
      </div>
    </SkeletonPage>
  );
}

/** /dashboard/analytics — nyckeltal och diagram. */
export function AnalyticsSkeleton() {
  return (
    <SkeletonPage label={getT()("common.loading")} className="relative min-h-screen overflow-hidden bg-slate-950">
      <Glows />
      <div className="container relative z-10 mx-auto max-w-4xl space-y-6 px-4 py-8">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-9 w-56" />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-72 w-full rounded-3xl" />
        <div className="grid gap-3 md:grid-cols-2">
          <Skeleton className="h-56 rounded-3xl" />
          <Skeleton className="h-56 rounded-3xl" />
        </div>
      </div>
    </SkeletonPage>
  );
}

/** Smal lista (t.ex. välj organisation). */
export function NarrowListSkeleton() {
  return (
    <SkeletonPage label={getT()("common.loading")} className="min-h-screen bg-slate-950">
      <div className="mx-auto max-w-xl space-y-6 px-4 py-10">
        <Skeleton className="h-8 w-56" />
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-2xl" />
          ))}
        </div>
      </div>
    </SkeletonPage>
  );
}

/** /profile/settings — flikar och formulärkort. */
export function SettingsSkeleton() {
  return (
    <SkeletonPage label={getT()("common.loading")} className="relative min-h-screen overflow-hidden bg-slate-950">
      <Glows />
      <div className="container relative z-10 mx-auto max-w-4xl space-y-6 px-4 py-8">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-9 w-48" />
        <div className="flex gap-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-24 rounded-full" />
          ))}
        </div>
        <div className="space-y-4 rounded-3xl border border-white/5 p-6">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-12 w-full" />
            </div>
          ))}
          <Skeleton className="h-12 w-40" />
        </div>
      </div>
    </SkeletonPage>
  );
}

/** /profile/themes — förhandsvisning bredvid redigeringspanelen. */
export function ThemesSkeleton() {
  return (
    <SkeletonPage label={getT()("common.loading")} className="min-h-screen bg-slate-950">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          <Skeleton className="h-9 w-48" />
          <div className="flex gap-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-24 rounded-full" />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="aspect-[3/4] rounded-2xl" />
            ))}
          </div>
        </div>
        <Skeleton className="hidden h-[640px] rounded-[40px] lg:block" />
      </div>
    </SkeletonPage>
  );
}

/** /admin/** — rubrik, nyckeltal och tabell. */
export function AdminSkeleton() {
  return (
    <SkeletonPage label={getT()("common.loading")} className="min-h-screen bg-nordic-primary p-4 md:p-8">
      <div className="mx-auto max-w-6xl space-y-8">
        <div className="space-y-2">
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-4 w-80" />
        </div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
        <div className="space-y-2 rounded-2xl border border-white/5 p-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      </div>
    </SkeletonPage>
  );
}

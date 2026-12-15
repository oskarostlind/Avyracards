import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo-metadata";
import RegisterForm from "@/components/auth/register-form";

// Vi tar emot searchParams för att se om användaren valde "free" eller "premium"
export function generateMetadata(): Metadata {
  return pageMetadata({ key: "register", path: "/register" });
}

export default function RegisterPage({
  searchParams,
}: {
  searchParams: { plan?: string; mode?: string; type?: string };
}) {
  const selectedPlan = searchParams.plan || "free";
  // ?type=company: företagsflödet (konto → /onboarding/company).
  // ?mode=business: ensam business-profil.
  const company = searchParams.type === "company";
  const initialMode = company || searchParams.mode === "business" ? "business" : "social";

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-8">
      {/* Skicka vidare vald plan till formuläret */}
      <RegisterForm selectedPlan={selectedPlan} initialMode={initialMode} company={company} />
    </div>
  );
}
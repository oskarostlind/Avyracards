/**
 * Länkarna till guiderna i sidfoten och på startsidan. Egen fil så att
 * startsidan (klientkomponent) inte drar in all guidetext från content.ts.
 * Ny guide: lägg till den här också, annars hittar Google den bara via sitemap.
 */
export const GUIDE_LINKS = [
  { href: "/gratis-digitalt-visitkort", labelKey: "footer.guideFreeCard" },
  { href: "/basta-digitala-visitkort", labelKey: "footer.guideBestCards" },
  { href: "/apple-wallet-visitkort", labelKey: "footer.guideAppleWallet" },
  { href: "/guide/nfc-eller-qr-kod", labelKey: "footer.guideNfcOrQr" },
  { href: "/guide/visitkorten-ar-slut", labelKey: "footer.guideOutOfCards" },
] as const;

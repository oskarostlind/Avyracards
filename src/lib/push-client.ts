/**
 * Klientdelen av push-kopplingen. Kontot har EN token, så notiserna går till
 * telefonen där appen användes senast.
 */

/** true om löftet blev klart i tid, false vid timeout. Fel från löftet kastas vidare. */
export function withTimeout(promise: Promise<unknown>, ms: number): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(false), ms);
    promise.then(
      () => {
        clearTimeout(timer);
        resolve(true);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

export async function sendTokenToBackend(token: string): Promise<void> {
  const res = await fetch("/api/user/push-token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
    credentials: "include",
  });
  if (!res.ok) {
    throw new Error(`push-token API responded with ${res.status}`);
  }
}

let currentToken: string | null = null;
let listening = false;

/**
 * Tar tillbaka notiserna varje gång appen kommer i förgrunden. Appen ligger
 * ofta kvar i minnet utan att sidan laddas om, och då körs inte PushManager
 * igen. Lyssnaren lever medvetet kvar när dashboarden avmonteras.
 */
export function reclaimPushOnResume(token: string): void {
  currentToken = token;
  if (listening) return;
  listening = true;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || !currentToken) return;
    // 401 (utloggad) och nätverksfel är ofarliga: nästa öppning försöker igen.
    void sendTokenToBackend(currentToken).catch(() => undefined);
  });
}

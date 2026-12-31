// 取引完了のお祝い（クラッカー）を、取引ごとに1回だけ出すための記録（この端末の中だけ）
const key = (offerId: string) => `kaecco-celebrated:${offerId}`;

export function wasCelebrated(offerId: string): boolean {
  try {
    return localStorage.getItem(key(offerId)) === "1";
  } catch {
    return false;
  }
}

export function markCelebrated(offerId: string) {
  try {
    localStorage.setItem(key(offerId), "1");
  } catch {}
}

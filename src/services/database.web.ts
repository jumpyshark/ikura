// Web build: no SQLite. OCR is native-only, so custom merchant rules are not needed here.
export type MerchantRule = { name: string; category: string; aliases: string[] };
export function getDatabase(): Promise<never> { return Promise.reject(new Error('SQLite is not used on web.')); }
export async function loadMerchantRules(): Promise<MerchantRule[]> { return []; }

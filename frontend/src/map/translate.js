import { apiRequest } from "../api.js";
import { readStorage, writeStorage } from "./storage.js";

// 서버 번역 API(/api/translate) + 브라우저 캐시. 오래된 것부터 지워 limit개까지만 둔다.
// 예전 페이지가 값을 문자열로 저장한 캐시도 그대로 읽는다.
export async function cachedTranslate({ storageKey, key, text, targetLanguage, limit }) {
    const cache = readStorage(storageKey, {});
    const hit = typeof cache[key] === "string" ? cache[key] : cache[key]?.translatedText;
    if (hit) return hit;
    const result = await apiRequest("/api/translate", { method: "POST", body: { text, targetLanguage } });
    const translatedText = String(result?.translatedText || "").trim();
    if (!translatedText) return "";
    cache[key] = { translatedText, savedAt: Date.now() };
    const keys = Object.keys(cache);
    if (keys.length > limit) {
        keys.sort((a, b) => Number(cache[a]?.savedAt || 0) - Number(cache[b]?.savedAt || 0))
            .slice(0, keys.length - limit).forEach(old => delete cache[old]);
    }
    writeStorage(storageKey, cache);
    return translatedText;
}

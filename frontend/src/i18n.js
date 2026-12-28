import { useEffect, useState } from "react";
import { STORAGE_KEYS } from "./map/storage.js";

// 지도 페이지와 같은 localStorage 키를 공유한다.
export function useLanguage(messages) {
    const [language, setLanguage] = useState(() => {
        const saved = localStorage.getItem(STORAGE_KEYS.language);
        return messages[saved] ? saved : "ko";
    });

    useEffect(() => {
        localStorage.setItem(STORAGE_KEYS.language, language);
        document.documentElement.lang = language;
    }, [language]);

    const t = key => messages[language]?.[key] || messages.ko[key] || key;
    const select = next => setLanguage(messages[next] ? next : "ko");
    return { language, setLanguage: select, t };
}

export function formatPhone(value) {
    const numbers = String(value || "").replace(/\D/g, "").slice(0, 11);
    if (numbers.length < 4) return numbers;
    if (numbers.length < 8) return `${numbers.slice(0, 3)}-${numbers.slice(3)}`;
    return `${numbers.slice(0, 3)}-${numbers.slice(3, 7)}-${numbers.slice(7)}`;
}

export const LANGUAGES = [
    ["ko", "한국어"],
    ["ja", "日本語"],
    ["en", "EN"]
];

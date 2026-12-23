import { useEffect, useRef, useState } from "react";
import { useApp } from "../AppContext.jsx";
import { STORAGE_KEYS, readStorage } from "../storage.js";

const LIMIT = 8;
const TEXT = {
    ko: { title: "최근 검색어", clear: "전체 삭제", remove: "이 검색어 삭제" },
    ja: { title: "最近の検索", clear: "すべて削除", remove: "この検索語を削除" },
    en: { title: "Recent searches", clear: "Clear all", remove: "Delete this search" }
};

const normalize = value => String(value || "").trim().toLowerCase().replace(/\s+/g, "");

function readRecent() {
    const saved = readStorage(STORAGE_KEYS.recentSearches, []);
    return Array.isArray(saved) ? saved.filter(item => typeof item === "string" && item.trim()).slice(0, LIMIT) : [];
}

function writeRecent(list) {
    if (list.length) localStorage.setItem(STORAGE_KEYS.recentSearches, JSON.stringify(list));
    else localStorage.removeItem(STORAGE_KEYS.recentSearches);
}

// 헤더 검색창 + 최근 검색어. 실제 검색은 onSearch(검색어)가 하고, 찾았으면 true를 돌려준다.
export default function SearchBox({ onSearch }) {
    const { language, t, showToast } = useApp();
    const text = TEXT[language] || TEXT.ko;
    const [query, setQuery] = useState("");
    const [recent, setRecent] = useState([]);
    const [showRecent, setShowRecent] = useState(false);
    const areaRef = useRef(null);
    const inputRef = useRef(null);

    useEffect(() => {
        if (!showRecent) return;
        const close = event => !areaRef.current?.contains(event.target) && setShowRecent(false);
        document.addEventListener("pointerdown", close);
        return () => document.removeEventListener("pointerdown", close);
    }, [showRecent]);

    const openRecent = () => {
        const list = readRecent();
        setRecent(list);
        setShowRecent(list.length > 0);
    };

    const updateRecent = list => {
        writeRecent(list);
        setRecent(list);
        if (!list.length) setShowRecent(false);
    };

    const search = async (value = query) => {
        const keyword = String(value || "").trim();
        setShowRecent(false);
        if (!keyword) {
            showToast("toast.searchRequired");
            inputRef.current?.focus();
            return;
        }
        if (!(await onSearch(keyword))) {
            showToast("toast.noResult");
            return;
        }
        writeRecent([keyword, ...readRecent().filter(item => normalize(item) !== normalize(keyword))].slice(0, LIMIT));
        showToast("toast.searchFound");
    };

    // 드롭다운 버튼을 눌러도 검색창 포커스가 빠지지 않게 한다.
    const keepFocus = event => event.preventDefault();

    return (
        <div className="search-area" ref={areaRef}>
            <span className="search-icon"><i className="ti ti-search"></i></span>
            <input
                ref={inputRef}
                type="search"
                placeholder={t("search.placeholder")}
                autoComplete="off"
                spellCheck={false}
                value={query}
                onChange={event => setQuery(event.target.value)}
                onFocus={openRecent}
                onClick={openRecent}
                onKeyDown={event => {
                    if (event.key === "Enter") {
                        event.preventDefault();
                        search();
                    } else if (event.key === "Escape") {
                        setShowRecent(false);
                    }
                }}
            />
            <button type="button" id="searchButton" onClick={() => search()}>{t("search.button")}</button>

            <div className="recent-search-dropdown" hidden={!showRecent}>
                <div className="recent-search-header">
                    <strong>{text.title}</strong>
                    <button type="button" className="recent-search-clear" onMouseDown={keepFocus} onClick={() => updateRecent([])}>{text.clear}</button>
                </div>
                <div className="recent-search-list">
                    {recent.map(keyword => (
                        <div className="recent-search-item" key={keyword}>
                            <button type="button" className="recent-search-keyword" onMouseDown={keepFocus}
                                onClick={() => { setQuery(keyword); search(keyword); }}>
                                <i className="ti ti-history"></i>
                                <span>{keyword}</span>
                            </button>
                            <button type="button" className="recent-search-delete" title={text.remove} aria-label={text.remove} onMouseDown={keepFocus}
                                onClick={() => updateRecent(recent.filter(item => normalize(item) !== normalize(keyword)))}>
                                <i className="ti ti-x"></i>
                            </button>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}

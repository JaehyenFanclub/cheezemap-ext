// 지도 페이지(예전 core.js)와 같은 localStorage 키를 쓴다.
export const STORAGE_KEYS = {
    language: "cheeseMapLanguage",
    user: "cheeseMapUser",
    likes: "cheeseMapLikes",
    favorites: "cheeseMapFavorites",
    darkMode: "cheeseMapDarkMode",
    settings: "cheeseMapSettings",
    recentSearches: "cheeseMapRecentSearches",
    groups: "cheeseMapGroups"
};

export function readStorage(key, fallbackValue) {
    try {
        const value = localStorage.getItem(key);
        return value ? JSON.parse(value) : fallbackValue;
    } catch (error) {
        console.error(`${key} 데이터를 읽지 못했습니다.`, error);
        return fallbackValue;
    }
}

export function writeStorage(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
        console.error(`${key} 데이터를 저장하지 못했습니다.`, error);
    }
}

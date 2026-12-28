import { apiRequest } from "../api.js";

// 같은 요청을 다시 보내지 않도록 Promise를 메모리에 둔다. 실패하면 지워서 다음에 다시 시도한다.
export function cachedRequest(cache, key, load) {
    if (!cache.has(key)) {
        const request = load();
        request.catch(() => cache.delete(key));
        cache.set(key, request);
    }
    return cache.get(key);
}

// 백엔드 Place 조회 (GET /place/{id}).
const placeCache = new Map();
export function getBackendPlace(placeId) {
    const id = Number(placeId);
    if (!Number.isFinite(id) || id <= 0) return Promise.reject(new Error("유효한 장소 ID가 아닙니다."));
    return cachedRequest(placeCache, id, () => apiRequest(`/place/${id}`));
}

// 좋아요/즐겨찾기는 "place:{id}" 형태의 키로 저장한다 (예전 likedPlaces/favoritePlaces와 같은 형식).
export const placeKey = placeId => `place:${Number(placeId)}`;

export function placeIdFromKey(key) {
    const match = String(key || "").match(/^place:(\d+)$/);
    return match ? Number(match[1]) : null;
}

export const placeKeysFromRows = rows => [
    ...new Set(
        (Array.isArray(rows) ? rows : [])
            .map(place => Number(place?.placeId))
            .filter(id => Number.isFinite(id) && id > 0)
            .map(placeKey)
    )
];

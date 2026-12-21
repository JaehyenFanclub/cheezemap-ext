import { apiRequest } from "../api.js";
import { getBackendPlace } from "./places.js";
import { readStorage, writeStorage } from "./storage.js";

// 그룹 API (/group/...). 서버는 그룹 장소를 우리 DB placeId 목록으로만 준다.

const pad = value => String(value).padStart(2, "0");
// 서버 형식 "YYYY-MM-DD HH:mm:ss" (브라우저 로컬 시간 그대로)
export const groupDateNow = (date = new Date()) =>
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:00`;

// datetime-local 입력값("YYYY-MM-DDTHH:mm") → 서버 형식
export const inputToGroupDate = value => (value ? `${value.replace("T", " ")}:00` : groupDateNow());

export function formatGroupDate(value, language) {
    if (!value) return "-";
    const date = new Date(String(value).replace(" ", "T"));
    if (Number.isNaN(date.getTime())) return String(value);
    return new Intl.DateTimeFormat(language === "ja" ? "ja-JP" : language === "en" ? "en-US" : "ko-KR",
        { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(date);
}

// 내 그룹 전체 + 각 그룹의 장소 정보. 장소 조회가 실패해도 placeIds에는 남겨 둬서 수정할 때 지워지지 않게 한다.
export async function loadGroups() {
    const response = await apiRequest("/group/my", { auth: true });
    const ids = Array.isArray(response) ? response : (Array.isArray(response?.groups) ? response.groups : []);
    return Promise.all(ids.map(async id => {
        const detail = await apiRequest(`/group/${id}`, { auth: true });
        const placeIds = [].concat(detail?.placeIds ?? detail?.placeId ?? []).map(Number).filter(n => n > 0);
        const places = (await Promise.all(placeIds.map(placeId => getBackendPlace(placeId)
            .then(row => ({ placeId, row }))
            .catch(error => {
                console.warn("그룹 장소 로드 실패:", placeId, error);
                return null;
            })))).filter(Boolean);
        return {
            groupId: Number(id),
            groupName: detail?.groupName || "",
            groupDate: detail?.groupDate || "",
            groupMemo: detail?.groupMemo || "",
            placeIds,
            places,
            cloneCount: Math.max(0, Number(detail?.cloneCount) || 0)
        };
    }));
}

const placeBody = (groupId, placeId) => ({ placeId: Number(placeId), groupId: Number(groupId) });
export const addGroupPlace = (groupId, placeId) =>
    apiRequest(`/group/${groupId}/addPlace`, { method: "POST", auth: true, body: placeBody(groupId, placeId) });

// 체크 목록과 서버 목록의 차이만 추가/삭제한다.
export async function syncGroupPlaces(groupId, oldIds, newIds) {
    const before = new Set(oldIds.map(Number));
    const after = new Set(newIds.map(Number));
    for (const id of after) if (!before.has(id)) await addGroupPlace(groupId, id);
    for (const id of before) {
        if (!after.has(id)) {
            await apiRequest(`/group/${groupId}/deletePlace`, { method: "DELETE", auth: true, body: placeBody(groupId, id) });
        }
    }
}

export const saveGroup = (groupId, { groupName, groupMemo, groupDate }) => groupId
    ? apiRequest(`/group/${groupId}/update`, { method: "PUT", auth: true, body: { groupName, groupMemo, groupDate } })
    : apiRequest("/group/create", { method: "POST", auth: true, body: { groupName, groupMemo, groupDate } });

export const deleteGroup = groupId => apiRequest(`/group/${groupId}/delete`, { method: "DELETE", auth: true });

// 공유 링크는 서버 라우트와 같은 /group/{id} 형식 (예전 페이지와 같음).
export async function groupShareUrl(groupId) {
    await apiRequest(`/group/${groupId}/share`, { auth: true });
    return `${window.location.origin}/group/${groupId}`;
}

export const sharedGroupId = url => {
    try {
        return new URL(url, window.location.origin).pathname.match(/\/group\/(\d+)\/?$/)?.[1] || null;
    } catch {
        return null;
    }
};

export const cloneGroup = (groupId, body) => apiRequest(`/group/${groupId}/clone`, { method: "POST", auth: true, body });

// 그룹 장소 메모는 서버에 칸이 없어서 이 브라우저에만 둔다. 예전 페이지와 같은 키 형식(그룹ID:google_구글ID).
const MEMO_KEY = "cheeseMapGroupPlaceMemosV1";
const memoKey = (groupId, row, placeId) => `${groupId}:${row?.googlePlaceId ? `google_${row.googlePlaceId}` : `place:${placeId}`}`;
export const getPlaceMemo = (groupId, row, placeId) => readStorage(MEMO_KEY, {})[memoKey(groupId, row, placeId)] || "";
export function savePlaceMemo(groupId, row, placeId, memo) {
    const all = readStorage(MEMO_KEY, {});
    const key = memoKey(groupId, row, placeId);
    const cleaned = String(memo || "").trim();
    if (cleaned) all[key] = cleaned;
    else delete all[key];
    writeStorage(MEMO_KEY, all);
}

// 그룹 카드 아이콘/분류 (예전 페이지와 같은 한국어 이름).
const PRESETS = [
    [/(restaurant|food|meal|라멘|음식|식당|맛집|고기|초밥|스시|이자카야)/i, "food", "음식점", "ti-bowl-chopsticks", "맛집 · 식사"],
    [/(cafe|coffee|카페|커피|베이커리|디저트)/i, "cafe", "카페", "ti-coffee", "카페 · 디저트"],
    [/(convenience|편의점|store|마트)/i, "convenience", "편의점", "ti-building-store", "편의 · 쇼핑"],
    [/(museum|gallery|박물관|미술관|전시|문화센터|문화센)/i, "museum", "박물관 · 문화", "ti-building-community", "문화 · 전시"],
    [/(station|subway|train|rail|역|교통|버스)/i, "transit", "교통 · 역", "ti-train", "교통 · 이동"],
    [/(park|garden|공원|정원)/i, "park", "공원", "ti-trees", "공원 · 산책"],
    [/(university|college|school|대학교|대학|학교)/i, "education", "교육", "ti-school", "대학 · 교육"],
    [/(hotel|lodging|motel|hostel|guest_house|inn|resort|호텔|숙소|숙박|료칸)/i, "hotel", "호텔", "ti-bed", "호텔 · 숙박"],
    [/(shopping|mall|department|백화점|쇼핑|상점)/i, "shopping", "쇼핑", "ti-shopping-bag", "쇼핑 · 상점"],
    [/(hospital|clinic|병원|의원|약국)/i, "medical", "의료", "ti-building-hospital", "병원 · 의료"],
    [/(tour|attraction|landmark|관광|명소|사찰|신사|temple|shrine)/i, "tour", "관광지", "ti-camera", "관광 · 명소"]
];
export function categoryPreset(...texts) {
    const raw = texts.filter(Boolean).join(" ").toLowerCase();
    const hit = PRESETS.find(([test]) => test.test(raw));
    if (hit) return { key: hit[1], label: hit[2], icon: hit[3], detail: hit[4] };
    return { key: "place", label: texts.find(Boolean) || "장소", icon: "ti-map-pin", detail: "장소" };
}

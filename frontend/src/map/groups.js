import { apiRequest } from "../api.js";
import { getBackendPlace } from "./places.js";
import { readStorage } from "./storage.js";

// 그룹 API (/group/...). 서버는 그룹 장소를 우리 DB placeId 목록으로만 준다.

const pad = value => String(value).padStart(2, "0");
// 서버 형식 "YYYY-MM-DD HH:mm:ss" (브라우저 로컬 시간 그대로)
export const groupDateNow = (date = new Date()) =>
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:00`;

// datetime-local 입력값("YYYY-MM-DDTHH:mm") ↔ 서버 형식
export const inputToGroupDate = value => `${value.replace("T", " ")}:00`;
export const groupDateToInput = value => value.replace(" ", "T").slice(0, 16);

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
    // 서버는 순서를 정하지 않아서, 그룹을 고쳐도 목록이 뒤바뀌지 않게 만든 순서로 맞춘다.
    return Promise.all([...ids].sort((a, b) => a - b).map(async id => {
        const detail = await apiRequest(`/group/${id}`, { auth: true });
        const placeIds = [].concat(detail?.placeIds ?? detail?.placeId ?? []).map(Number).filter(n => n > 0);
        const places = (await Promise.all(placeIds.map(placeId => getBackendPlace(placeId)
            .then(row => ({ placeId, row, memo: detail.placeMemos?.[placeId] || localPlaceMemo(id, row, placeId) }))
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
// 이미 있는 장소에 memo를 주면 메모만 바뀐다.
export const addGroupPlace = (groupId, placeId, memo) =>
    apiRequest(`/group/${groupId}/addPlace`, { method: "POST", auth: true, body: { ...placeBody(groupId, placeId), memo } });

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

// 공유 링크를 열면 앱이 뜨도록 ?sharedGroup= 형식을 쓴다 (/group/{id}는 API 경로라 JSON이 나온다).
export async function groupShareUrl(groupId) {
    await apiRequest(`/group/${groupId}/share`, { auth: true });
    return `${window.location.origin}/?sharedGroup=${groupId}`;
}

// 예전에 보낸 /group/{id} 링크도 붙여넣기로 계속 받는다.
export const sharedGroupId = url => {
    try {
        const { pathname, search } = new URL(url, window.location.origin);
        return `${pathname}${search}`.match(/(?:\/group\/|[?&]sharedGroup=)(\d+)(?:[/?&]|$)/)?.[1] || null;
    } catch {
        return null;
    }
};

export const cloneGroup = (groupId, body) => apiRequest(`/group/${groupId}/clone`, { method: "POST", auth: true, body });

// 예전에는 장소 메모를 이 브라우저에만 저장했다. 서버에 메모가 없으면 그때 쓴 것을 보여 준다.
const localPlaceMemo = (groupId, row, placeId) =>
    readStorage("cheeseMapGroupPlaceMemosV1", {})[`${groupId}:${row?.googlePlaceId ? `google_${row.googlePlaceId}` : `place:${placeId}`}`] || "";

// 그룹 카드 아이콘. key는 CSS 색 이름이다.
const PRESETS = [
    [/(restaurant|food|meal|라멘|음식|식당|맛집|고기|초밥|스시|이자카야)/i, "food", "ti-bowl-chopsticks"],
    [/(cafe|coffee|카페|커피|베이커리|디저트)/i, "cafe", "ti-coffee"],
    [/(convenience|편의점|마트)/i, "convenience", "ti-building-store"],
    [/(museum|gallery|박물관|미술관|전시|문화센터|문화센)/i, "museum", "ti-building-community"],
    [/(station|subway|train|rail|역|교통|버스)/i, "transit", "ti-train"],
    [/(park|garden|공원|정원)/i, "park", "ti-trees"],
    [/(university|college|school|대학교|대학|학교)/i, "education", "ti-school"],
    [/(hotel|lodging|motel|hostel|guest_house|inn|resort|호텔|숙소|숙박|료칸)/i, "hotel", "ti-bed"],
    [/(shopping|mall|store|백화점|쇼핑|상점)/i, "shopping", "ti-shopping-bag"],
    [/(hospital|clinic|병원|의원|약국)/i, "medical", "ti-building-hospital"],
    [/(tour|attraction|landmark|관광|명소|사찰|신사|temple|shrine)/i, "tour", "ti-camera"]
];
export function categoryPreset(...texts) {
    const raw = texts.filter(Boolean).join(" ");
    const [, key, icon] = PRESETS.find(([test]) => test.test(raw)) || [null, "place", "ti-map-pin"];
    return { key, icon };
}

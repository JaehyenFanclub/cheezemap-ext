// 길찾기 계산과 표시용 도우미 (예전 routes.js에서 옮김).
// 도보/자동차는 Google Routes, 대중교통은 백엔드 /api/route/transit(NAVITIME)을 쓴다.
import { getCurrentPosition, reverseGeocodeArea } from "./googleMaps.js";
import { TOKYO_STATION, searchPlaces, toLatLng } from "./googlePlaces.js";
import { cachedTranslate } from "./translate.js";

export const TRAVEL_MODES = [["TRANSIT", "ti-train", "route.transit"], ["WALKING", "ti-walk", "route.walking"], ["DRIVING", "ti-car", "route.driving"]];
export const LOCALES = { ko: "ko-KR", ja: "ja-JP", en: "en-US" };
export const rt = (language, ko, ja, en) => (language === "ko" ? ko : language === "en" ? en : ja);

export const meterText = meters => (meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters)} m`);
export const minuteText = (minutes, language) => rt(language, `${minutes}분`, `${minutes}分`, `${minutes} min`);
const yenText = amount => `${Math.round(amount).toLocaleString()}円`;
export const clockText = value => {
    const raw = String(value || "").trim();
    const match = raw.match(/T(\d{2}):(\d{2})/);
    return match ? `${match[1]}:${match[2]}` : raw;
};

const isCurrentLocationText = value =>
    ["현재위치", "현재지", "currentlocation", "現在地"].includes(String(value || "").replace(/\s+/g, "").toLowerCase());

// 출발지 글자를 경로 계산용 값으로. 비었거나 "현재 위치"면 실제 위치, 권한이 없거나 일본 밖이면 null.
export async function resolveOrigin(text) {
    if (text === "도쿄역" || text === "東京駅") return { ...TOKYO_STATION };
    if (text && !isCurrentLocationText(text)) return text;
    try {
        const position = await getCurrentPosition({ enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 });
        return (await reverseGeocodeArea(position))?.inJapan ? position : null;
    } catch (error) {
        console.warn("현재 위치를 출발지로 쓸 수 없습니다:", error);
        return null;
    }
}

// 짧은 장소명은 Google이 다른 나라로 해석할 수 있어 일본 힌트를 붙인다.
const withJapanHint = value =>
    (typeof value === "object" || /japan|日本|東京都|東京|都|道|府|県/i.test(value) ? value : `${value}, Japan`);

/* ---------- Google (도보 / 자동차) ---------- */

export async function computeGoogleRoutes(origin, destination, travelMode, language) {
    const { Route } = await window.google.maps.importLibrary("routes");
    const { routes = [] } = await Route.computeRoutes({
        origin: withJapanHint(origin),
        destination: withJapanHint(destination),
        travelMode,
        language: LOCALES[language],
        units: window.google.maps.UnitSystem.METRIC,
        computeAlternativeRoutes: true,
        fields: ["path", "viewport", "legs", "routeLabels", "localizedValues", "durationMillis", "travelAdvisory"],
        // 통행료는 자동차에서만 계산한다.
        ...(travelMode === "DRIVING" ? { extraComputations: ["TOLLS"], routeModifiers: { vehicleInfo: { emissionType: "GASOLINE" } } } : {})
    });
    return routes;
}

export const durationMillis = route => Number(route?.durationMillis) || Number(route?.legs?.[0]?.durationMillis) || 0;

export function durationText(route, language) {
    const localized = route?.localizedValues?.duration || route?.legs?.[0]?.localizedValues?.duration;
    if (localized) return localized;
    const millis = durationMillis(route);
    return millis > 0 ? minuteText(Math.max(1, Math.round(millis / 60000)), language) : "-";
}

export function distanceText(route) {
    const localized = route?.localizedValues?.distance || route?.legs?.[0]?.localizedValues?.distance;
    if (localized) return localized;
    const meters = Number(route?.distanceMeters);
    return meters > 0 ? meterText(meters) : "-";
}

// 도보/자동차 단계별 안내. Google이 화면 언어로 준 문구를 그대로 쓴다.
export function routeSteps(route, travelMode) {
    const accepted = travelMode === "WALKING" ? ["WALKING", "WALK"] : ["DRIVING", "DRIVE"];
    return (route?.legs || []).flatMap(leg => leg?.steps || [])
        .filter(step => {
            const mode = String(step?.travelMode || "").toUpperCase();
            return !mode || accepted.includes(mode);
        })
        .map(step => {
            const meters = Number(step?.distanceMeters);
            return {
                instruction: String(step?.instructions || step?.navigationInstruction?.instructions || "").replace(/<[^>]*>/g, "").trim(),
                maneuver: String(step?.maneuver || step?.navigationInstruction?.maneuver || "").toUpperCase(),
                distance: String(step?.localizedValues?.distance || (Number.isFinite(meters) ? meterText(meters) : "")).trim()
            };
        })
        .filter(step => step.instruction || step.distance);
}

export function maneuverIcon(maneuver) {
    if (maneuver.includes("LEFT")) return "ti-arrow-left";
    if (maneuver.includes("RIGHT")) return "ti-arrow-right";
    if (maneuver.includes("UTURN") || maneuver.includes("U_TURN")) return "ti-arrow-back-up";
    if (maneuver.includes("ROUNDABOUT")) return "ti-rotate-clockwise";
    if (maneuver.includes("MERGE")) return "ti-arrows-join";
    if (maneuver.includes("FORK")) return "ti-git-branch";
    if (maneuver.includes("DEPART") || maneuver.includes("START")) return "ti-map-pin";
    if (maneuver.includes("ARRIVE") || maneuver.includes("END")) return "ti-flag";
    return "ti-arrow-up";
}

// 자동차 통행료 (travelAdvisory.tollInfo.estimatedPrices).
export function tollText(route, language) {
    const toll = route?.travelAdvisory?.tollInfo || route?.legs?.[0]?.travelAdvisory?.tollInfo;
    if (!toll) return "";
    const price = [toll.estimatedPrices, toll.estimatedPrice].find(Array.isArray)?.[0];
    const amount = Number(price?.units ?? 0) + Number(price?.nanos ?? 0) / 1e9;
    if (!price || !Number.isFinite(amount)) return rt(language, "통행료 정보 확인 필요", "通行料金情報を確認してください", "Toll information unavailable");
    const currency = String(price.currencyCode || "JPY").trim();
    if (currency === "JPY") return yenText(amount);
    try {
        return new Intl.NumberFormat(LOCALES[language], { style: "currency", currency }).format(amount);
    } catch {
        return `${currency} ${amount}`;
    }
}

/* ---------- NAVITIME (대중교통) ---------- */

const NAVITIME_TRANSLATION_KEY = "cheeseMapNavitimeTranslationV1";

const lineColor = (value, fallback = "#5B8DEF") => {
    const raw = String(value || "").trim();
    if (/^#[0-9a-f]{6}$/i.test(raw) || /^rgb\(/i.test(raw)) return raw;
    return /^[0-9a-f]{6}$/i.test(raw) ? `#${raw}` : fallback;
};
const pointCoord = point => toLatLng({ lat: point?.coord?.lat, lng: point?.coord?.lon });
// NAVITIME은 좌표만 받으므로 직접 입력한 글자는 장소 검색으로 좌표를 찾는다.
const navitimePoint = async (location, language) => {
    const point = toLatLng(typeof location === "string"
        ? (await searchPlaces(location, TOKYO_STATION, language, ["location"], 1))[0]?.location
        : location);
    return point ? `${point.lat},${point.lng}` : "";
};
const localTime = (date = new Date()) => {
    const pad = value => String(value).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:00`;
};

// 총 운임: IC 최저 → 승차권 최저 → 요약 IC → 요약 승차권 순서.
function navitimeFare(raw) {
    const move = raw?.summary?.move || {};
    const reference = move.reference_fare || raw?.summary?.reference_fare || raw?.reference_fare || {};
    const amount = [reference.lowest_total_ic, reference.lowest_total_ticket, move.fare?.unit_48, move.fare?.unit_0].map(Number).find(Number.isFinite);
    return amount === undefined ? "" : yenText(amount);
}

// NAVITIME 응답 하나를 화면용 경로로 바꾼다. 출발/도착 지점 이름("start"/"goal")은 입력한 이름으로 바꾼다.
export function normalizeNavitimeRoute(raw, language, labels = {}) {
    const sections = Array.isArray(raw?.sections) ? raw.sections : [];
    const pointAt = index => (sections[index]?.type === "point" ? sections[index] : null);
    const pointName = (point, fallback) => {
        const name = String(point?.name || "").trim();
        return ["start", "origin", "goal", "destination"].includes(name.toLowerCase()) ? fallback : name;
    };
    const moves = sections.flatMap((section, index) => {
        if (String(section?.type || "").toLowerCase() !== "move") return [];
        const from = pointAt(index - 1);
        const to = pointAt(index + 1);
        const transport = section.transport || {};
        const fare = Number(transport.fare?.unit_48 ?? transport.fare?.unit_0);
        const move = String(section.move || "").trim();
        return [{
            move,
            walk: move.toLowerCase().includes("walk"),
            lineName: String(transport.self_name || section.line_name || transport.type || "").trim(),
            fromName: pointName(from, labels.start || rt(language, "출발지", "出発地", "Origin")),
            toName: pointName(to, labels.end || rt(language, "도착지", "目的地", "Destination")),
            fromTime: String(section.from_time || ""),
            toTime: String(section.to_time || ""),
            time: Number(section.time || 0),
            distance: Number(section.distance || 0),
            nextTransit: Boolean(section.next_transit),
            fare: Number.isFinite(fare) ? fare : null,
            // fare_break가 true인 구간에서만 운임을 보여 준다 (unit_48 = IC, unit_0 = 승차권).
            fareBreak: transport.fare_break?.unit_48 === true || transport.fare_break?.unit_0 === true,
            color: lineColor(transport.color),
            companyName: String(transport.company?.name || "").trim(),
            destinationName: String(transport.destination?.name || "").trim(),
            fromPlatform: String(from?.start_platform || "").trim(),
            toPlatform: String(to?.goal_platform || "").trim(),
            fromGateway: String(from?.gateway || "").trim(),
            toGateway: String(to?.gateway || "").trim()
        }];
    });

    // shape=true 응답의 GeoJSON 선. 없으면 지점 좌표를 이어서 그린다.
    const segments = (Array.isArray(raw?.shapes?.features) ? raw.shapes.features : [])
        .map(feature => ({
            path: (feature?.geometry?.coordinates || []).map(coord => toLatLng({ lat: coord?.[1], lng: coord?.[0] })).filter(Boolean),
            walk: String(feature?.properties?.ways || "").toLowerCase() === "walk",
            color: lineColor(feature?.properties?.inline?.color)
        }))
        .filter(segment => segment.path.length >= 2);

    const summary = raw?.summary?.move || {};
    const minutes = Number(summary.time);
    const meters = Number(summary.distance);
    return {
        navitime: true,
        sections: moves,
        segments,
        path: segments.length ? segments.flatMap(segment => segment.path) : sections.filter(s => s?.type === "point").map(pointCoord).filter(Boolean),
        transferCount: Number(summary.transit_count) || 0,
        durationMillis: Number.isFinite(minutes) ? minutes * 60000 : 0,
        fromTime: String(summary.from_time || ""),
        toTime: String(summary.to_time || ""),
        fare: navitimeFare(raw),
        localizedValues: {
            duration: Number.isFinite(minutes) ? minuteText(minutes, language) : "",
            distance: Number.isFinite(meters) ? meterText(meters) : ""
        }
    };
}

// NAVITIME은 일본어 이름만 준다. 한국어/영어 화면이면 역/노선/회사/방면 이름을 번역한다 (같은 글자는 한 번만).
const TRANSLATED_FIELDS = ["fromName", "toName", "lineName", "companyName", "destinationName"];
async function localizeSections(routes, language, labels) {
    if (language === "ja") return;
    const own = new Set(Object.values(labels));
    const texts = [...new Set(routes.flatMap(route => route.sections.flatMap(section => TRANSLATED_FIELDS.map(field => section[field]))))]
        .filter(text => text && !own.has(text));
    const translated = new Map(await Promise.all(texts.map(async text => {
        try {
            const result = await cachedTranslate({
                storageKey: NAVITIME_TRANSLATION_KEY, key: `${language}:${text}`, text, targetLanguage: language, limit: 600
            });
            return [text, result || text];
        } catch (error) {
            console.warn("NAVITIME 경로명 번역 실패:", text, error);
            return [text, text];
        }
    })));
    routes.forEach(route => route.sections.forEach(section => TRANSLATED_FIELDS.forEach(field => {
        if (translated.has(section[field])) section[field] = translated.get(section[field]);
    })));
}

export async function fetchTransitRoutes(origin, destination, language, labels, startTime) {
    const [start, goal] = await Promise.all([origin, destination].map(location => navitimePoint(location, language)));
    if (!start || !goal) {
        throw new Error(rt(language, "출발지 또는 도착지를 찾지 못했습니다. 역 이름이나 정확한 장소명을 입력해주세요.", "出発地または目的地が見つかりませんでした。駅名や正確な場所名を入力してください。",
            "Could not find the origin or destination. Enter a station or exact place name."));
    }
    const query = new URLSearchParams({ start, goal, startTime: startTime || localTime() });
    const response = await fetch(`/api/route/transit?${query}`, { headers: { Accept: "application/json" } });
    const text = await response.text();
    let data = null;
    try {
        data = text ? JSON.parse(text) : {};
    } catch {
        if (response.ok) throw new Error("NAVITIME 응답을 읽지 못했습니다.");
    }
    if (!response.ok) throw new Error(String(data?.message || data?.error || `NAVITIME TRANSIT ${response.status}`));
    const routes = (Array.isArray(data?.items) ? data.items : []).map(item => normalizeNavitimeRoute(item, language, labels));
    await localizeSections(routes, language, labels);
    return routes;
}

// 상단 요약: 도보를 뺀 노선 이름.
export const transitLineSummary = route =>
    [...new Set(route.sections.filter(section => !section.walk).map(section => section.lineName || section.companyName).filter(Boolean))].join(" → ");

// 플랫폼 이름 정리 (번역 API에 태우지 않는다). 예: 1番線 → 1번(ko) / 1番線(ja) / 1(en), 3番ホーム → 3번 / 3番 / 3
export const platformText = (value, language) => {
    const text = String(value || "").trim().replace(/\s+/g, " ").replace(/ホーム$/u, "");
    return (language === "ja" ? text : text.replace(/番線?$/u, language === "ko" ? "번" : "")).trim();
};

const GATE_KO = {
    "東口": "동쪽", "西口": "서쪽", "南口": "남쪽", "北口": "북쪽", "中央口": "중앙", "東改札口": "동쪽 개찰구", "西改札口": "서쪽 개찰구",
    "南改札口": "남쪽 개찰구", "北改札口": "북쪽 개찰구", "中央改札口": "중앙 개찰구", "新南口": "신남쪽", "新北口": "신북쪽"
};
const GATE_EN = { "東口": "East", "西口": "West", "南口": "South", "北口": "North", "中央口": "Central", "新南口": "New South", "新北口": "New North" };

// 출입구 이름: 번호/영문 코드는 두고 방향만 바꾼다. 예: 1番口 → 1번, 東口 → 동쪽, A1出口 → A1
export function gatewayText(value, language) {
    const raw = String(value || "").trim();
    if (!raw || language === "ja") return raw;
    const known = (language === "ko" ? GATE_KO : GATE_EN)[raw];
    if (known) return known;
    const number = language === "ko" ? "번" : "";
    let text = raw.replace(/番出口$/u, number).replace(/番口$/u, number).replace(/出口$/u, "").replace(/出入口$/u, "").replace(/入口$/u, "");
    if (language === "ko") text = text.replace(/改札口$/u, " 개찰구");
    text = text.replace(/口$/u, "").trim();
    return text || raw;
}

// 역 이름 옆 안내: 플랫폼, 그리고 도보와 이어지는 곳에서만 입구/출구.
export function stationAssist({ platform, gateway, role }, language) {
    const items = [];
    const platformLabel = platformText(platform, language);
    if (platformLabel) items.push({ type: "platform", label: rt(language, "플랫폼", "ホーム", "Platform"), text: platformLabel });
    const gatewayLabel = role ? gatewayText(gateway, language) : "";
    if (gatewayLabel) {
        const entrance = role === "entrance";
        items.push({
            type: entrance ? "entrance" : "exit",
            label: entrance ? rt(language, "입구", "入口", "Entrance") : rt(language, "출구", "出口", "Exit"),
            text: gatewayLabel
        });
    }
    return items;
}

// 구간 운임: 도보 제외, fare_break 구간의 0보다 큰 운임만.
export const sectionFareText = section => (!section.walk && section.fareBreak && section.fare > 0 ? yenText(section.fare) : "");

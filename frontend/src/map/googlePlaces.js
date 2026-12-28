// Google Places (New) 호출과 장소 표시용 도우미. 예전 map.js / interactions.js에서 옮겼다.
import { apiRequest } from "../api.js";
import { cachedRequest } from "./places.js";

const STATION_TYPES = new Set(["train_station", "subway_station", "transit_station"]);
export const TOKYO_STATION = { lat: 35.681236, lng: 139.767125 };

const pick = (language, values) => values[language] || values.ko;
export const LOADING_NAME = { ko: "장소 정보 불러오는 중...", ja: "場所情報を読み込み中...", en: "Loading place..." };

const isStationType = type => STATION_TYPES.has(String(type || "").toLowerCase());
export const normalizeGooglePlaceId = id => String(id || "").trim().replace(/^places\//, "");

// Google LatLng(함수형 lat()/lng())와 일반 객체를 모두 {lat, lng} 숫자로 바꾼다.
export function toLatLng(location) {
    if (!location) return null;
    const lat = typeof location.lat === "function" ? location.lat() : Number(location.lat);
    const lng = typeof location.lng === "function" ? location.lng() : Number(location.lng);
    return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

export function distanceMeters(a, b) {
    const p = toLatLng(a);
    const q = toLatLng(b);
    if (!p || !q) return Infinity;
    const rad = value => value * Math.PI / 180;
    const dLat = rad(q.lat - p.lat);
    const dLng = rad(q.lng - p.lng);
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(p.lat)) * Math.cos(rad(q.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * 6371000 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

const GENERIC_NAMES = ["선택한 장소", "選択した場所", "selected place", "google place", "place"];
const isGenericName = value => {
    const name = String(value || "").trim().toLowerCase();
    return !name || GENERIC_NAMES.includes(name);
};
export const firstRealName = (...values) => values.map(v => String(v || "").trim()).find(v => !isGenericName(v)) || "";

const placesLibrary = () => window.google.maps.importLibrary("places");

// 장소 상세. 같은 장소를 동시에 두 번 부르지 않도록 진행 중인 요청만 공유한다.
const detailsInFlight = new Map();
export function fetchPoiDetails(placeId, language) {
    const key = `${language}:${placeId}`;
    if (!detailsInFlight.has(key)) {
        const request = (async () => {
            const { Place } = await placesLibrary();
            const poi = new Place({ id: placeId, requestedLanguage: language, requestedRegion: "JP" });
            await poi.fetchFields({
                fields: ["displayName", "formattedAddress", "location", "primaryType", "primaryTypeDisplayName",
                    "rating", "userRatingCount", "currentOpeningHours", "businessStatus", "photos"]
            });
            return {
                id: poi.id || placeId,
                displayName: poi.displayName || "",
                formattedAddress: poi.formattedAddress || "",
                location: toLatLng(poi.location),
                primaryType: poi.primaryType || "",
                primaryTypeDisplayName: poi.primaryTypeDisplayName || "",
                rating: poi.rating,
                currentOpeningHours: poi.currentOpeningHours || null,
                photos: Array.isArray(poi.photos) ? poi.photos : []
            };
        })().finally(() => detailsInFlight.delete(key));
        detailsInFlight.set(key, request);
    }
    return detailsInFlight.get(key);
}

// Google 텍스트 검색 (일본 지역, 중심 50km 우선).
export async function searchPlaces(query, center, language, fields, maxResultCount = 20) {
    const { Place } = await placesLibrary();
    const request = { textQuery: query, fields, language, region: "JP", maxResultCount };
    if (center) request.locationBias = { center, radius: 50000 };
    const { places = [] } = await Place.searchByText(request);
    return places;
}

// 검색창 검색: 역 검색이면 역을, 아니면 사진/리뷰가 있는 대표 장소를 앞에 둔다.
export async function searchRankedPlaces(query, center, language) {
    const places = await searchPlaces(query, center, language,
        ["id", "displayName", "formattedAddress", "location", "primaryType", "photos", "rating", "userRatingCount"]);
    const stationQuery = /(?:역|駅|station|jr|전철|철도|지하철|metro|subway)/iu.test(query);
    const score = (candidate, index) => {
        const photos = Array.isArray(candidate.photos) ? candidate.photos.length : 0;
        const reviews = Number(candidate.userRatingCount) || 0;
        const rating = Number(candidate.rating) || 0;
        let value = 1000 - index * 10;
        if (stationQuery) value += isStationType(candidate.primaryType) ? 3000 : -1200;
        if (photos) value += 500 + Math.min(photos, 10) * 15;
        if (reviews) value += 400 + Math.min(reviews, 5000) / 25;
        return value + rating * 20;
    };
    return places.filter(place => place.id && place.location)
        .map((place, index) => ({
            id: place.id, name: place.displayName || query, address: place.formattedAddress || "",
            position: toLatLng(place.location), primaryType: place.primaryType || "", value: score(place, index)
        }))
        .sort((a, b) => b.value - a.value);
}
export const searchBestPlace = async (...args) => (await searchRankedPlaces(...args))[0] || null;

// 지도에서 JR/전철 아이콘을 누르면 placeId가 없을 때가 있다. 그 근처의 실제 역을 찾는다.
const transitCache = new Map();
export async function findNearbyStation(position, language) {
    const key = `${position.lat.toFixed(4)},${position.lng.toFixed(4)}`;
    if (transitCache.has(key)) return transitCache.get(key);
    let result = null;
    try {
        const { Place } = await placesLibrary();
        const fields = ["id", "displayName", "location", "primaryType", "photos", "userRatingCount"];
        let { places = [] } = await Place.searchNearby({
            fields,
            locationRestriction: { center: position, radius: 180 },
            includedPrimaryTypes: [...STATION_TYPES],
            maxResultCount: 20,
            rankPreference: "DISTANCE",
            language,
            region: "JP"
        });
        if (!places.length) {
            ({ places = [] } = await Place.searchByText({
                textQuery: "駅", fields, locationBias: { center: position, radius: 250 }, language, region: "JP", maxResultCount: 20
            }));
        }
        const best = places
            .map(candidate => {
                const distance = distanceMeters(position, candidate.location);
                if (!candidate.id || distance > 220) return null;
                let score = 1000 - Math.min(900, distance * 4);
                if (isStationType(candidate.primaryType)) score += 350;
                if (candidate.photos?.length) score += 80;
                if (Number(candidate.userRatingCount) > 0) score += 60;
                return { candidate, distance, score };
            })
            .filter(Boolean)
            .sort((a, b) => b.score - a.score || a.distance - b.distance)[0]?.candidate;
        result = best ? { id: best.id, name: String(best.displayName || "").trim(), position: toLatLng(best.location) || position } : null;
    } catch (error) {
        console.debug("전철/JR 아이콘 주변 역 검색 실패:", error);
    }
    transitCache.set(key, result);
    return result;
}

export function isTransitIconClick(event) {
    if (event?.placeId || !event?.latLng) return false;
    const target = event.domEvent?.target;
    const labelled = target?.closest?.("[aria-label], [title], [role='button']") || target;
    const label = [labelled?.getAttribute?.("aria-label"), labelled?.getAttribute?.("title"), labelled?.textContent]
        .filter(Boolean).join(" ").toLowerCase();
    return /(^|\s)jr($|\s)|station|train|railway|subway|metro|transit|駅|電車|鉄道|地下鉄|전철|철도|지하철|(?:^|\s)역(?:$|\s)/i.test(label);
}

export function stationDisplayName(name, language) {
    const base = String(name || "").trim().replace(/\s*(駅|역|station)\s*$/iu, "").trim();
    if (language === "ja") return `${base}駅`;
    if (language === "en") return base ? `${base} Station` : "Station";
    return `${base}역`;
}

// 역 장소에 사진이 없으면 같은 이름의 가까운 역 장소에서 사진만 빌려 온다 (다른 장소 사진은 섞지 않는다).
export const stationBase = value => String(value || "").normalize("NFKC").toLowerCase()
    .replace(/jr東日本|jr東海|jr西日本|jr|東京メトロ|都営地下鉄|都営/g, "")
    .replace(/\s*(station|駅|역)\s*$/iu, "")
    .replace(/[\s\-‐‑‒–—―・･·.,，。'"’“”()（）[\]【】]/g, "")
    .trim();

export async function findStationPhotos(names, position) {
    const rawNames = [...new Set(names.map(name => String(name || "").trim()).filter(Boolean))];
    if (!position || !rawNames.length) return [];
    const expected = [...new Set(rawNames.map(stationBase).filter(Boolean))];
    const queries = [...new Set(rawNames.flatMap(name => {
        const base = name.replace(/\s*(station|駅|역)\s*$/iu, "").trim();
        return base ? [name, `${base}駅`, `${base} station`] : [name];
    }))];
    try {
        const { Place } = await placesLibrary();
        const candidates = new Map();
        for (const textQuery of queries) {
            try {
                const { places = [] } = await Place.searchByText({
                    textQuery,
                    fields: ["id", "displayName", "location", "primaryType", "photos"],
                    locationBias: { center: position, radius: 500 },
                    language: /[ぁ-んァ-ヶ一-龯駅]/u.test(textQuery) ? "ja" : undefined,
                    region: "JP",
                    maxResultCount: 20
                });
                places.forEach(place => place?.id && !candidates.has(place.id) && candidates.set(place.id, place));
            } catch (error) {
                console.debug("역 사진 fallback 검색 실패:", textQuery, error);
            }
        }
        const best = [...candidates.values()]
            .map(candidate => {
                if (!candidate.photos?.length || !isStationType(candidate.primaryType)) return null;
                const distance = distanceMeters(position, candidate.location);
                if (distance > 600) return null;
                const base = stationBase(candidate.displayName);
                const nameScore = Math.max(0, ...expected.map(e =>
                    base === e ? 1400 : (base && (base.includes(e) || e.includes(base)) ? 900 : 0)));
                return nameScore >= 900 ? { photos: candidate.photos, distance, score: nameScore - Math.min(500, distance * 1.2) } : null;
            })
            .filter(Boolean)
            .sort((a, b) => b.score - a.score || a.distance - b.distance)[0];
        return best?.photos || [];
    } catch (error) {
        console.warn("동일 역 사진 fallback 실패:", error);
        return [];
    }
}

// Google 장소를 우리 DB 장소(placeId)와 연결한다. 서버가 없으면 만들어서 돌려준다.
const autoPlaceCache = new Map();
export function getAutoPlace(googlePlaceId) {
    const id = normalizeGooglePlaceId(googlePlaceId);
    return cachedRequest(autoPlaceCache, id, () => apiRequest(`/api/places/${encodeURIComponent(id)}`).then(row => {
        if (!(Number(row?.placeId) > 0)) throw new Error("백엔드에서 Google 장소의 placeId를 반환하지 않았습니다.");
        return row;
    }));
}

const GENERIC_PLACE = { ko: "장소", ja: "スポット", en: "Place" };
// 영어는 Google이 준 이름을 쓴다.
const TYPE_LABELS = {
    train_station: { ko: "기차역", ja: "鉄道駅" }, subway_station: { ko: "지하철역", ja: "地下鉄駅" },
    transit_station: { ko: "교통 시설", ja: "交通施設" }, bus_station: { ko: "버스 터미널", ja: "バスターミナル" },
    bus_stop: { ko: "버스 정류장", ja: "バス停" }, restaurant: { ko: "음식점", ja: "飲食店" }, cafe: { ko: "카페", ja: "カフェ" },
    tourist_attraction: { ko: "관광지", ja: "観光地" }, museum: { ko: "박물관", ja: "博物館" },
    shopping_mall: { ko: "쇼핑몰", ja: "ショッピングモール" }, department_store: { ko: "백화점", ja: "百貨店" },
    hospital: { ko: "병원", ja: "病院" }, school: { ko: "학교", ja: "学校" }, university: { ko: "대학교", ja: "大学" },
    park: { ko: "공원", ja: "公園" }, lodging: { ko: "숙박 시설", ja: "宿泊施設" }, hotel: { ko: "호텔", ja: "ホテル" },
    motel: { ko: "모텔", ja: "モーテル" }, hostel: { ko: "호스텔", ja: "ホステル" }, guest_house: { ko: "게스트하우스", ja: "ゲストハウス" },
    inn: { ko: "숙박 시설", ja: "宿泊施設" }, resort_hotel: { ko: "리조트 호텔", ja: "リゾートホテル" },
    bed_and_breakfast: { ko: "숙박 시설", ja: "B&B" }, extended_stay_hotel: { ko: "레지던스 호텔", ja: "長期滞在型ホテル" },
    japanese_inn: { ko: "료칸", ja: "旅館" }, convenience_store: { ko: "편의점", ja: "コンビニ" }
};

// 넓은 분류 (추천 장소 필터와 카드 이름, DB에 저장된 Google 종류를 보여 줄 때 쓴다).
const KINDS = [
    ["transit", /(train|subway|transit|bus|taxi|light_rail)_(station|stop|stand)|교통/], ["convenience", /convenience|pharmacy|drugstore|hospital|clinic|편의점|약국|병원/],
    ["karaoke", /karaoke|カラオケ|노래방/], ["ramen", /ramen|ラーメン|라멘/], ["izakaya", /izakaya|居酒屋|이자카야/],
    ["yakiniku", /yakiniku|焼肉|야키니쿠|barbecue/], ["nightlife", /night_club|(^|[\s_])(bar|pub)([\s_]|$)|バー/],
    ["amusement", /amusement|arcade|game|ゲーム|오락|게임/], ["cafe", /cafe|coffee|カフェ|喫茶|카페|커피/],
    ["dessert", /bakery|dessert|ice_cream|ベーカリー|スイーツ|디저트|베이커리/],
    ["shopping", /shopping|department_store|mall|clothing|store|ショッピング|百貨店|쇼핑|백화점/],
    ["culture", /museum|art_gallery|gallery|博物館|美術館|박물관|미술관/], ["park", /park(?!ing)|garden|公園|庭園|공원/],
    ["restaurant", /restaurant|food|meal|レストラン|料理|음식|식당/]
];
const KIND_LABELS = {
    transit: ["교통", "交通", "Transit"], convenience: ["편의 · 의료", "コンビニ・医療", "Convenience"],
    karaoke: ["노래방", "カラオケ", "Karaoke"], ramen: ["라멘", "ラーメン", "Ramen"], izakaya: ["이자카야", "居酒屋", "Izakaya"],
    yakiniku: ["야키니쿠", "焼肉", "Yakiniku"], nightlife: ["바 · 술집", "バー", "Bar"], amusement: ["오락", "アミューズメント", "Amusement"],
    cafe: ["카페", "カフェ", "Cafe"], dessert: ["디저트", "スイーツ", "Dessert"], shopping: ["쇼핑", "ショッピング", "Shopping"],
    culture: ["문화 · 전시", "文化・展示", "Culture"], park: ["공원", "公園", "Park"], restaurant: ["음식점", "レストラン", "Restaurant"],
    other: ["주변 장소", "周辺スポット", "Nearby"]
};
export const placeKind = (type, name = "") => {
    const text = `${type || ""} ${name || ""}`.toLowerCase();
    return KINDS.find(([, pattern]) => pattern.test(text))?.[0] || "other";
};
export const kindLabel = (kind, language) => KIND_LABELS[kind][{ ko: 0, ja: 1, en: 2 }[language] ?? 0];

// DB에 저장된 분류(Google 종류 원문 "ramen_restaurant" 등) → 화면 언어 이름.
export function categoryLabel(raw, language) {
    const type = String(raw || "").trim().toLowerCase();
    if (type && !/^[a-z_]+$/.test(type)) return raw;
    const kind = placeKind(type);
    return TYPE_LABELS[type]?.[language] || (kind === "other" ? pick(language, GENERIC_PLACE) : kindLabel(kind, language));
}

// 카드 위쪽 분류 이름: 역이면 "교통", 아는 종류면 우리 이름, 아니면 Google이 준 이름.
export function poiCategoryLabel(poi, language, forceTransport = false) {
    if (forceTransport || isStationType(poi?.primaryType)) return pick(language, { ko: "교통", ja: "交通", en: "Transit" });
    const name = String(poi?.primaryTypeDisplayName || "").trim();
    return TYPE_LABELS[String(poi?.primaryType || "").toLowerCase()]?.[language]
        || (!name.includes("_") && name) || pick(language, GENERIC_PLACE); // "administrative_area_level_1" 같은 코드는 보여 주지 않는다
}

const VISUALS = {
    station: { iconClass: "ti ti-train", iconColor: "#2563eb", bg: "linear-gradient(135deg, #dbeafe, #60a5fa)" },
    bus_station: { iconClass: "ti ti-bus", iconColor: "#2563eb", bg: "linear-gradient(135deg, #dbeafe, #60a5fa)" },
    bus_stop: { iconClass: "ti ti-bus-stop", iconColor: "#2563eb", bg: "linear-gradient(135deg, #dbeafe, #60a5fa)" },
    park: { iconClass: "ti ti-trees", iconColor: "#15803d", bg: "linear-gradient(135deg, #dcfce7, #4ade80)" },
    museum: { iconClass: "ti ti-building-bank", iconColor: "#7e22ce", bg: "linear-gradient(135deg, #f3e8ff, #c084fc)" },
    art_gallery: { iconClass: "ti ti-palette", iconColor: "#7e22ce", bg: "linear-gradient(135deg, #f3e8ff, #c084fc)" },
    cafe: { iconClass: "ti ti-coffee", iconColor: "#92400e", bg: "linear-gradient(135deg, #fef3c7, #d97706)" },
    restaurant: { iconClass: "ti ti-bowl-chopsticks", iconColor: "#c2410c", bg: "linear-gradient(135deg, #ffedd5, #fb923c)" },
    shopping_mall: { iconClass: "ti ti-shopping-bag", iconColor: "#be185d", bg: "linear-gradient(135deg, #fce7f3, #f472b6)" },
    department_store: { iconClass: "ti ti-building-store", iconColor: "#be185d", bg: "linear-gradient(135deg, #fce7f3, #f472b6)" },
    hospital: { iconClass: "ti ti-building-hospital", iconColor: "#dc2626", bg: "linear-gradient(135deg, #fee2e2, #f87171)" },
    school: { iconClass: "ti ti-school", iconColor: "#0f766e", bg: "linear-gradient(135deg, #ccfbf1, #5eead4)" },
    university: { iconClass: "ti ti-school", iconColor: "#0f766e", bg: "linear-gradient(135deg, #ccfbf1, #5eead4)" },
    lodging: { iconClass: "ti ti-bed", iconColor: "#4f46e5", bg: "linear-gradient(135deg, #e0e7ff, #818cf8)" },
    convenience_store: { iconClass: "ti ti-building-store", iconColor: "#a16207", bg: "linear-gradient(135deg, #fef9c3, #facc15)" },
    tourist_attraction: { iconClass: "ti ti-camera", iconColor: "#0f766e", bg: "linear-gradient(135deg, #ccfbf1, #2dd4bf)" },
    other: { iconClass: "ti ti-map-pin", iconColor: "#a16207", bg: "linear-gradient(135deg, #ffe5a7, #f4bc45)" }
};

// VISUALS에 없는 종류(coffee_shop, ramen_restaurant 등)는 넓은 분류의 그림을 쓴다.
const KIND_VISUALS = {
    transit: "station", convenience: "convenience_store", ramen: "restaurant", izakaya: "restaurant", yakiniku: "restaurant", restaurant: "restaurant",
    cafe: "cafe", dessert: "cafe", shopping: "shopping_mall", culture: "museum", park: "park"
};
export const poiVisual = type => VISUALS[String(type || "").toLowerCase()] || VISUALS[KIND_VISUALS[placeKind(type)]] || VISUALS.other;

// 도쿄 시간 기준 지금 영업 중인지. Google이 영업시간을 안 주면 null (추측해서 표시하지 않는다).
export function openingSummary(openingHours, now = new Date()) {
    const periods = Array.isArray(openingHours?.periods) ? openingHours.periods : [];
    if (!periods.length) return null;
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
        timeZone: "Asia/Tokyo", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
    }).formatToParts(now).map(part => [part.type, part.value]));
    const day = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[parts.weekday];
    const week = 7 * 24 * 60;
    const current = day * 1440 + Number(parts.hour) * 60 + Number(parts.minute);
    for (const period of periods) {
        if (!period?.open) continue;
        if (!period.close) return { isOpen: true, closingTime: null };
        const start = period.open.day * 1440 + period.open.hour * 60 + period.open.minute;
        let end = period.close.day * 1440 + period.close.hour * 60 + period.close.minute;
        if (end <= start) end += week;
        if ([current, current + week].some(value => value >= start && value < end)) {
            // 24시간 영업은 00:00~23:59로 오기도 한다. 하루 종일이면 종료 시각을 보여 주지 않는다.
            if (end - start >= 1439) return { isOpen: true, closingTime: null };
            return { isOpen: true, closingTime: `${String(period.close.hour).padStart(2, "0")}:${String(period.close.minute).padStart(2, "0")}` };
        }
    }
    return { isOpen: false, closingTime: null };
}

// 사진 주소: Google 사진 최대 5장, 모자라면 DB에 저장된 사진으로 채운다.
export function photoUrls(poi, autoPlace) {
    const urls = [];
    for (const photo of (poi?.photos || []).slice(0, 5)) {
        try {
            urls.push(photo.getURI ? photo.getURI({ maxWidth: 1200, maxHeight: 800 }) : photo.getUrl({ maxWidth: 1200, maxHeight: 800 }));
        } catch {
            // 다음 사진을 쓴다.
        }
    }
    (Array.isArray(autoPlace?.photoUrls) ? autoPlace.photoUrls : []).forEach(url => urls.push(url));
    return [...new Set(urls.filter(Boolean))].slice(0, 5);
}

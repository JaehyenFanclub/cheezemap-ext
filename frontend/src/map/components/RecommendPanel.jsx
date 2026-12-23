import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest, getAuthToken } from "../../api.js";
import { useApp } from "../AppContext.jsx";
import { useAuth } from "../AuthContext.jsx";
import { getCurrentPosition } from "../googleMaps.js";
import { distanceMeters, kindLabel, placeKind, poiVisual, toLatLng } from "../googlePlaces.js";
import { readSettings } from "./SettingsModal.jsx";
import { sheetDrag } from "./Modal.jsx";

const RADIUS = 800;
const AUDIENCE_KEY = "cheeseMapRecommendAudienceV1";
const AUDIENCES = ["personal", "male", "female"];
const AUDIENCE_ICONS = { personal: "ti-sparkles", male: "ti-user", female: "ti-user-heart" };

const TEXT = {
    ko: {
        here: `현재 위치 기준 · ${RADIUS}m`, map: `보고 있는 지도 기준 · ${RADIUS}m`, loading: "추천 장소를 찾고 있어요.",
        refresh: "추천 새로고침", expand: "추천 장소 펼치기", collapse: "추천 장소 접기", reviews: n => `리뷰 ${n}개`,
        male: "남성에게 인기", female: "여성에게 인기", personal: name => (name ? `${name}님 맞춤 추천` : "내 맞춤 추천"), fallbackName: "추천 장소",
        failed: "추천 장소를 불러오지 못했습니다.", failedHint: "잠시 후 다시 시도해주세요.",
        empty: `${RADIUS}m 안에서 추천할 장소를 찾지 못했어요.`, emptyHint: "지도 카테고리를 '전체'로 바꾸거나 위치를 다시 확인해보세요."
    },
    ja: {
        here: `現在地から ${RADIUS}m`, map: `表示中の地図から ${RADIUS}m`, loading: "おすすめを探しています。",
        refresh: "おすすめを更新", expand: "おすすめスポットを開く", collapse: "おすすめスポットを閉じる", reviews: n => `レビュー ${n}件`,
        male: "男性に人気", female: "女性に人気", personal: name => (name ? `${name}さんへのおすすめ` : "あなたへのおすすめ"), fallbackName: "おすすめスポット",
        failed: "おすすめスポットを取得できませんでした。", failedHint: "しばらくしてからもう一度お試しください。",
        empty: `${RADIUS}m以内におすすめスポットが見つかりませんでした。`, emptyHint: "カテゴリーを「すべて」にするか、位置を確認してください。"
    },
    en: {
        here: `Within ${RADIUS}m of your location`, map: `Within ${RADIUS}m of the map center`, loading: "Finding places.",
        refresh: "Refresh recommendations", expand: "Expand recommendations", collapse: "Collapse recommendations", reviews: n => `${n} review${n === "1" ? "" : "s"}`,
        male: "Popular with men", female: "Popular with women", personal: name => `Picks for ${name || "you"}`, fallbackName: "Recommended place",
        failed: "Could not load recommendations.", failedHint: "Please try again in a moment.",
        empty: `No places to recommend within ${RADIUS}m.`, emptyHint: "Switch the category to All or check your location."
    }
};

// 지도 카테고리 → 서버 추천에서 고를 분류. "전체"는 역·택시 승강장 같은 교통 시설만 뺀다.
const MAP_CATEGORY_KINDS = {
    food: ["restaurant", "ramen", "izakaya", "yakiniku"], cafe: ["cafe", "dessert"], convenience: ["convenience"],
    tour: ["culture", "park", "amusement", "other"], transport: ["transit"]
};
// 지도 카테고리 → Google에 요청할 장소 종류
const GOOGLE_TYPES = {
    food: ["restaurant"], cafe: ["cafe", "bakery"], convenience: ["convenience_store", "drugstore", "pharmacy", "hospital"],
    tour: ["tourist_attraction", "museum", "art_gallery", "park", "amusement_park"], transport: ["train_station", "subway_station", "bus_station"]
};
GOOGLE_TYPES.all = [...GOOGLE_TYPES.food, ...GOOGLE_TYPES.cafe, ...GOOGLE_TYPES.tour, "shopping_mall", "department_store"];

const kindOf = place => placeKind(place.primaryType, place.displayName);
const matchesMapCategory = (place, category) => MAP_CATEGORY_KINDS[category]?.includes(kindOf(place)) ?? kindOf(place) !== "transit";

async function googleNearby(center, language, category) {
    const { Place, SearchNearbyRankPreference } = await window.google.maps.importLibrary("places");
    const { places = [] } = await Place.searchNearby({
        fields: ["id", "displayName", "formattedAddress", "location", "primaryType", "businessStatus", "photos"],
        locationRestriction: { center, radius: RADIUS },
        includedTypes: GOOGLE_TYPES[category] || GOOGLE_TYPES.all,
        maxResultCount: 20,
        rankPreference: SearchNearbyRankPreference.POPULARITY,
        language
    });
    return places
        .map(place => ({
            id: place.id, displayName: place.displayName || "", formattedAddress: place.formattedAddress || "",
            location: toLatLng(place.location), primaryType: place.primaryType || "",
            source: "google"
        }))
        .filter(place => place.id && place.location && distanceMeters(center, place.location) <= RADIUS);
}

// 로그인했으면 서버 추천(개인/남성/여성 집계)을 먼저 쓰고, 실패하면 Google 주변 인기 장소를 쓴다.
async function backendRecommendations(center, audience) {
    const query = new URLSearchParams({ lat: String(center.lat), lng: String(center.lng), radius: String(RADIUS), limit: "20" });
    let endpoint = `/place/recommend?${query}`;
    if (audience !== "personal") {
        query.set("gender", audience === "male" ? "MALE" : "FEMALE");
        endpoint = `/place/recommend/gender?${query}`;
    }
    const rows = await apiRequest(endpoint, { auth: true });
    return (Array.isArray(rows) ? rows : [])
        .map(row => ({
            id: `backend_${row.placeId}`, backendPlaceId: Number(row.placeId), googlePlaceId: row.googlePlaceId || "",
            displayName: row.placeName || "", formattedAddress: row.placeAddress || "",
            location: toLatLng({ lat: row.placeLatitude, lng: row.placeLongitude }),
            primaryType: row.placeCategory || "other",
            rating: Number(row.avgRating), reviewCount: Number(row.reviewCount),
            serverDistance: Number(row.distanceMeters), serverScore: Number(row.score), source: "backend"
        }))
        .filter(place => place.backendPlaceId > 0 && place.location);
}

// 서버 추천은 서버 점수 순서, Google 장소는 가까울수록 높은 점수.
function rank(place, center) {
    if (place.source === "backend") return { place, score: place.serverScore || 0, distance: place.serverDistance || 0 };
    const distance = distanceMeters(center, place.location);
    return { place, score: Number.isFinite(distance) ? Math.max(0, 100 * (1 - distance / RADIUS)) : 0, distance };
}

// 지도 아래 "주변 추천 장소" 패널.
// shortcut: 서버 추천 장소 이름은 서버가 준 이름 그대로 쓴다 (예전엔 Google 이름을 언어별로 다시 받아 캐시했다). 언어별 이름이 필요해지면 그때 붙인다.
export default function RecommendPanel({ mapRef, mapReady, category, onOpenPlace }) {
    const { language, t, modal } = useApp();
    const { user } = useAuth();
    const text = TEXT[language] || TEXT.ko;
    const [audience, setAudience] = useState(() => (AUDIENCES.includes(localStorage.getItem(AUDIENCE_KEY)) ? localStorage.getItem(AUDIENCE_KEY) : "personal"));
    const [collapsed, setCollapsed] = useState(true);
    const panelRef = useRef(null);
    const [menuOpen, setMenuOpen] = useState(false);
    const [state, setState] = useState({ status: "loading", items: [], centerSource: null });
    const [visible, setVisible] = useState(() => readSettings().recommendVisible);
    const cacheRef = useRef(null);
    const requestRef = useRef(0);

    // 설정 창에서 바꾼 "추천 장소 표시"를 창이 닫힐 때 다시 읽는다.
    useEffect(() => {
        if (!modal) setVisible(readSettings().recommendVisible);
    }, [modal]);

    const loggedIn = Boolean(user && getAuthToken());
    const source = loggedIn ? `backend-${audience}` : "google";

    const load = useCallback(async force => {
        const token = ++requestRef.current;
        setState(prev => ({ ...prev, status: "loading" }));
        try {
            let cache = cacheRef.current;
            const mapCenter = mapRef.current.getCenter().toJSON();
            const moved = cache?.centerSource === "map" && distanceMeters(cache.center, mapCenter) > RADIUS / 2;
            if (force || !cache || moved || cache.source !== source || Date.now() - cache.at > 120000) {
                // 위치 권한이 없거나 여행지에서 멀리 있으면(예: 한국에서 미리 볼 때) 보고 있는 지도를 기준으로 한다.
                const position = await getCurrentPosition({ enableHighAccuracy: true, timeout: 7000, maximumAge: 120000 }).catch(() => null);
                const here = position && distanceMeters(position, mapCenter) < 50000;
                const center = { center: here ? position : mapCenter, centerSource: here ? "geolocation" : "map" };
                let places = [];
                if (loggedIn) {
                    try {
                        places = await backendRecommendations(center.center, audience);
                    } catch (error) {
                        console.warn("서버 추천 API 실패 - Google 주변추천으로 전환:", error);
                    }
                }
                cache = { ...center, source, places, google: {}, at: Date.now() };
                cacheRef.current = cache;
            }

            let ranked = cache.places.filter(place => matchesMapCategory(place, category))
                .map(place => rank(place, cache.center)).sort((a, b) => b.score - a.score).slice(0, 5);

            // 서버 추천이 5개보다 적으면(로그인 전이면 전부) 모자란 자리만 Google 주변 장소로 채운다 (서버 순서는 그대로).
            if (ranked.length < 5) {
                try {
                    const nearby = cache.google[category] ||= await googleNearby(cache.center, language, category);
                    const ids = new Set(ranked.map(item => item.place.googlePlaceId).filter(Boolean));
                    const signature = place => `${place.displayName.trim().toLowerCase()}|${place.formattedAddress.trim().toLowerCase()}`;
                    const signatures = new Set(ranked.map(item => signature(item.place)));
                    ranked = [...ranked, ...nearby
                        .filter(place => matchesMapCategory(place, category) && !ids.has(place.id) && !signatures.has(signature(place)))
                        .map(place => rank(place, cache.center)).sort((a, b) => b.score - a.score).slice(0, 5 - ranked.length)];
                } catch (error) {
                    if (!ranked.length) throw error;
                    console.warn("추천 부족분 Google 보충 실패:", error);
                }
            }
            if (token === requestRef.current) setState({ status: "ready", items: ranked, centerSource: cache.centerSource });
        } catch (error) {
            console.error("주변 추천 장소 검색 실패:", error);
            if (token === requestRef.current) setState(prev => ({ ...prev, status: "error" }));
        }
    }, [source, loggedIn, audience, category, language, mapRef]);

    useEffect(() => {
        if (mapReady && visible && !collapsed) load(false);
    }, [mapReady, visible, collapsed, load]);

    const chooseAudience = next => {
        localStorage.setItem(AUDIENCE_KEY, next);
        setAudience(next);
        setMenuOpen(false);
    };

    const audienceLabel = option => (option === "personal" ? text.personal(String(user?.nickname || "").trim()) : text[option]);

    return (
        <section ref={panelRef} className={`recommend-panel${collapsed ? " collapsed" : ""}${visible ? "" : " settings-hidden"}`}
            {...sheetDrag(panelRef, !collapsed && (() => setCollapsed(true)), collapsed && (() => setCollapsed(false)))}>
            <div className="recommend-header">
                <div className="recommend-title-area">
                    <small>NEARBY PICKS</small>
                    <h2>{t("recommend.title")}</h2>
                    <p className="recommend-context">{state.centerSource === "map" ? text.map : text.here}</p>
                </div>
                <div className="recommend-header-actions">
                    <button type="button" id="recommendRefreshButton" aria-label={text.refresh} title={text.refresh} onClick={() => load(true)}>
                        <i className="ti ti-current-location"></i>
                    </button>
                    <button type="button" id="hideRecommendButton" aria-expanded={!collapsed} aria-label={collapsed ? text.expand : text.collapse}
                        onClick={() => setCollapsed(value => !value)}>
                        {collapsed ? "+" : "−"}
                    </button>
                </div>
            </div>

            <div className={`recommend-mode${menuOpen ? " open" : ""}`} aria-live="polite" hidden={!loggedIn}>
                {loggedIn && (
                    <div className="recommend-audience-selector">
                        <button type="button" className="recommend-audience-trigger" aria-expanded={menuOpen} onClick={() => setMenuOpen(value => !value)}>
                            <i className={`ti ${AUDIENCE_ICONS[audience]}`}></i>
                            <span>{audienceLabel(audience)}</span>
                            <i className="ti ti-chevron-down recommend-audience-chevron"></i>
                        </button>
                        <div className="recommend-audience-menu" hidden={!menuOpen}>
                            {AUDIENCES.map(option => (
                                <button key={option} type="button" data-audience={option} className={`recommend-audience-option${option === audience ? " active" : ""}`}
                                    onClick={() => chooseAudience(option)}>
                                    <span className="recommend-audience-option-icon"><i className={`ti ${AUDIENCE_ICONS[option]}`}></i></span>
                                    <span className="recommend-audience-option-label">{audienceLabel(option)}</span>
                                    <span className="recommend-audience-option-check">
                                        <i className={`ti ${option === audience ? "ti-check" : "ti-chevron-right"}`}></i>
                                    </span>
                                </button>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            <div className="place-list">
                {state.status === "loading" && (
                    <div className="recommend-loading">
                        <span className="recommend-spinner"></span>
                        <p>{text.loading}</p>
                    </div>
                )}
                {state.status === "error" && (
                    <div className="recommend-empty">
                        <i className="ti ti-map-off"></i>
                        <strong>{text.failed}</strong>
                        <small>{text.failedHint}</small>
                    </div>
                )}
                {state.status === "ready" && !state.items.length && (
                    <div className="recommend-empty">
                        <i className="ti ti-map-search"></i>
                        <strong>{text.empty}</strong>
                        <small>{text.emptyHint}</small>
                    </div>
                )}
                {state.status === "ready" && state.items.map(({ place, distance }) => {
                    const visual = poiVisual(place.primaryType);
                    // 평점/리뷰 수는 치즈맵 DB 값만 쓴다. 리뷰가 없으면 보여 주지 않는다.
                    const rating = place.source === "backend" && Number.isFinite(place.rating) ? place.rating : 0;
                    const reviews = place.source === "backend" && Number.isFinite(place.reviewCount) ? Math.max(0, place.reviewCount) : 0;
                    const name = place.displayName || text.fallbackName;
                    const openCard = () => onOpenPlace(place);
                    return (
                        <article key={place.id} className="mini-place" tabIndex={0} role="button" aria-label={name} onClick={openCard}
                            onKeyDown={event => {
                                if (event.key === "Enter" || event.key === " ") {
                                    event.preventDefault();
                                    openCard();
                                }
                            }}>
                            <div className="mini-image" style={{ background: visual.bg }}>
                                <i className={visual.iconClass} style={{ color: visual.iconColor }} aria-hidden="true"></i>
                            </div>
                            <div className="mini-place-copy">
                                <div className="mini-place-topline">
                                    <span className="mini-place-category">{kindLabel(kindOf(place), language)}</span>
                                </div>
                                <strong>{name}</strong>
                                <small className="mini-place-stats">
                                    <span><i className="ti ti-walk"></i>{Math.max(0, Math.round(distance))}m</span>
                                    {reviews > 0 && <span><i className="ti ti-star-filled"></i>{rating.toFixed(1)}</span>}
                                    {reviews > 0 && <span>{text.reviews(reviews.toLocaleString())}</span>}
                                </small>
                            </div>
                            <i className="ti ti-chevron-right mini-place-arrow" aria-hidden="true"></i>
                        </article>
                    );
                })}
            </div>
        </section>
    );
}

import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest, getAuthToken } from "../../api.js";
import { useApp } from "../AppContext.jsx";
import { useAuth } from "../AuthContext.jsx";
import { getCurrentPosition } from "../googleMaps.js";
import { TOKYO_STATION, distanceMeters, poiVisual, toLatLng } from "../googlePlaces.js";
import { readSettings } from "./SettingsModal.jsx";

const RADIUS = 800;
const AUDIENCE_KEY = "cheeseMapRecommendAudienceV1";
const AUDIENCES = ["personal", "male", "female"];
const AUDIENCE_ICONS = { personal: "ti-sparkles", male: "ti-user", female: "ti-user-heart" };

const TEXT = {
    ko: {
        here: `현재 위치 기준 · ${RADIUS}m`, tokyo: `도쿄역 기준 · ${RADIUS}m · 위치 권한 대체`, loading: "현재 위치에서 추천 장소를 찾고 있어요.",
        refresh: "현재 위치에서 추천 새로고침", expand: "추천 장소 펼치기", collapse: "추천 장소 접기", reviews: n => `리뷰 ${n}개`,
        male: "남성 카테고리", female: "여성 카테고리", personal: name => (name ? `${name}님의 카테고리` : "내 맞춤 카테고리"), fallbackName: "추천 장소"
    },
    ja: {
        here: `現在地から ${RADIUS}m`, tokyo: `東京駅から ${RADIUS}m · 位置情報の代替`, loading: "現在地からおすすめを探しています。",
        refresh: "現在地でおすすめを更新", expand: "おすすめスポットを開く", collapse: "おすすめスポットを閉じる", reviews: n => `レビュー ${n}件`,
        male: "男性カテゴリ", female: "女性カテゴリ", personal: name => (name ? `${name}さんのカテゴリ` : "自分向けカテゴリ"), fallbackName: "おすすめスポット"
    },
    en: {
        here: `Within ${RADIUS}m of your location`, tokyo: `${RADIUS}m from Tokyo Station · location fallback`, loading: "Finding places near you.",
        refresh: "Refresh from current location", expand: "Expand recommendations", collapse: "Collapse recommendations", reviews: n => `${n} reviews`,
        male: "Men's categories", female: "Women's categories", personal: name => (name ? `${name}'s categories` : "My categories"), fallbackName: "Recommended place"
    }
};

// 예전 추천 카테고리 분류 그대로 (지도 카테고리 필터와 카드 위 이름에 쓴다).
const KINDS = [
    ["karaoke", /karaoke|カラオケ|노래방/], ["ramen", /ramen|ラーメン|라멘/], ["izakaya", /izakaya|居酒屋|이자카야/],
    ["yakiniku", /yakiniku|焼肉|야키니쿠|barbecue/], ["nightlife", /night_club|bar|pub|バー|바\b/],
    ["amusement", /amusement|arcade|game|ゲーム|오락|게임/], ["cafe", /cafe|coffee|カフェ|喫茶|카페|커피/],
    ["dessert", /bakery|dessert|ice_cream|ベーカリー|スイーツ|디저트|베이커리/],
    ["shopping", /shopping|department_store|mall|clothing|store|ショッピング|百貨店|쇼핑|백화점/],
    ["culture", /museum|art_gallery|gallery|博物館|美術館|박물관|미술관/], ["park", /park|garden|公園|庭園|공원/],
    ["restaurant", /restaurant|food|meal|japanese_restaurant|レストラン|料理|음식|식당/]
];
const KIND_LABELS = {
    karaoke: ["노래방", "カラオケ", "Karaoke"], ramen: ["라멘", "ラーメン", "Ramen"], izakaya: ["이자카야", "居酒屋", "Izakaya"],
    yakiniku: ["야키니쿠", "焼肉", "Yakiniku"], nightlife: ["바 · 술집", "バー", "Bar"], amusement: ["오락", "アミューズメント", "Amusement"],
    cafe: ["카페", "カフェ", "Cafe"], dessert: ["디저트", "スイーツ", "Dessert"], shopping: ["쇼핑", "ショッピング", "Shopping"],
    culture: ["문화 · 전시", "文化・展示", "Culture"], park: ["공원", "公園", "Park"], restaurant: ["음식점", "レストラン", "Restaurant"],
    other: ["주변 장소", "周辺スポット", "Nearby"]
};
const MAP_CATEGORY_KINDS = {
    food: ["restaurant", "ramen", "izakaya", "yakiniku"], cafe: ["cafe", "dessert"], shopping: ["shopping"],
    tour: ["culture", "park", "amusement", "other"], park: ["park"]
};

const recommendationKind = place => {
    const text = `${String(place?.primaryType || "").toLowerCase()} ${String(place?.displayName || "").toLowerCase()}`;
    return KINDS.find(([, pattern]) => pattern.test(text))?.[0] || "other";
};
// 예전과 같이 분류를 못 하면 "주변 장소" (DB 카테고리 원문 transit_station 등을 그대로 보이지 않게).
const kindLabel = (place, language) => KIND_LABELS[recommendationKind(place)][{ ko: 0, ja: 1, en: 2 }[language] ?? 0];
const matchesMapCategory = (place, category) =>
    !category || category === "all" || (MAP_CATEGORY_KINDS[category]?.includes(recommendationKind(place)) ?? true);

async function googleNearby(center, language) {
    const { Place, SearchNearbyRankPreference } = await window.google.maps.importLibrary("places");
    const { places = [] } = await Place.searchNearby({
        fields: ["id", "displayName", "formattedAddress", "location", "primaryType", "businessStatus", "photos"],
        locationRestriction: { center, radius: RADIUS },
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
            displayName: row.placeName || `장소 #${row.placeId}`, formattedAddress: row.placeAddress || "",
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
export default function RecommendPanel({ mapReady, category, onOpenPlace }) {
    const { language, t, modal } = useApp();
    const { user } = useAuth();
    const text = TEXT[language] || TEXT.ko;
    const [audience, setAudience] = useState(() => (AUDIENCES.includes(localStorage.getItem(AUDIENCE_KEY)) ? localStorage.getItem(AUDIENCE_KEY) : "personal"));
    const [collapsed, setCollapsed] = useState(true);
    const [menuOpen, setMenuOpen] = useState(false);
    const [state, setState] = useState({ status: "loading", items: [], centerSource: null, error: "" });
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
            if (force || !cache || cache.source !== source || Date.now() - cache.at > 120000) {
                const center = await getCurrentPosition({ enableHighAccuracy: true, timeout: 7000, maximumAge: 120000 })
                    .then(position => ({ center: position, centerSource: "geolocation" }))
                    .catch(() => ({ center: TOKYO_STATION, centerSource: "tokyo" }));
                let places = null;
                let fromBackend = false;
                if (loggedIn) {
                    try {
                        places = await backendRecommendations(center.center, audience);
                        fromBackend = true;
                    } catch (error) {
                        console.warn("서버 추천 API 실패 - Google 주변추천으로 전환:", error);
                    }
                }
                if (!places) places = await googleNearby(center.center, language);
                cache = { ...center, source, fromBackend, places, google: fromBackend ? null : places, at: Date.now() };
                cacheRef.current = cache;
            }

            let ranked = cache.places.filter(place => matchesMapCategory(place, category))
                .map(place => rank(place, cache.center)).sort((a, b) => b.score - a.score).slice(0, 5);

            // 서버 추천이 5개보다 적으면 모자란 자리만 Google 주변 장소로 채운다 (서버 순서는 그대로).
            if (cache.fromBackend && ranked.length < 5) {
                try {
                    cache.google ||= await googleNearby(cache.center, language);
                    const ids = new Set(ranked.map(item => item.place.googlePlaceId).filter(Boolean));
                    const signature = place => `${place.displayName.trim().toLowerCase()}|${place.formattedAddress.trim().toLowerCase()}`;
                    const signatures = new Set(ranked.map(item => signature(item.place)));
                    ranked = [...ranked, ...cache.google
                        .filter(place => matchesMapCategory(place, category) && !ids.has(place.id) && !signatures.has(signature(place)))
                        .map(place => rank(place, cache.center)).sort((a, b) => b.score - a.score).slice(0, 5 - ranked.length)];
                } catch (error) {
                    console.warn("추천 부족분 Google 보충 실패:", error);
                }
            }
            if (token === requestRef.current) setState({ status: "ready", items: ranked, centerSource: cache.centerSource, error: "" });
        } catch (error) {
            console.error("주변 추천 장소 검색 실패:", error);
            if (token === requestRef.current) setState(prev => ({ ...prev, status: "error", error: String(error?.message || error) }));
        }
    }, [source, loggedIn, audience, category, language]);

    useEffect(() => {
        if (mapReady && visible && !collapsed) load(false);
    }, [mapReady, visible, collapsed, load]);

    const chooseAudience = next => {
        localStorage.setItem(AUDIENCE_KEY, next);
        setAudience(next);
        setMenuOpen(false);
    };

    const audienceLabel = option => (option === "personal" ? text.personal(String(user?.nickname || "").trim()) : text[option]);
    const quota = /quota|429|RESOURCE_EXHAUSTED/i.test(state.error);

    return (
        <section className={`recommend-panel${collapsed ? " collapsed" : ""}${visible ? "" : " settings-hidden"}`}>
            <div className="recommend-header">
                <div className="recommend-title-area">
                    <small>NEARBY PICKS</small>
                    <h2>{t("recommend.title")}</h2>
                    <p className="recommend-context">{state.centerSource === "tokyo" ? text.tokyo : text.here}</p>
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
                        <strong>{quota ? "Places API 할당량을 확인해주세요." : "추천 장소를 불러오지 못했습니다."}</strong>
                        <small>{quota ? "Google Places API 사용량이 초기화되면 다시 시도할 수 있어요." : "위치 권한 또는 Places API 설정을 확인해주세요."}</small>
                    </div>
                )}
                {state.status === "ready" && !state.items.length && (
                    <div className="recommend-empty">
                        <i className="ti ti-map-search"></i>
                        <strong>{RADIUS}m 안에서 추천할 장소를 찾지 못했어요.</strong>
                        <small>지도 카테고리를 &apos;전체&apos;로 바꾸거나 위치를 다시 확인해보세요.</small>
                    </div>
                )}
                {state.status === "ready" && state.items.map(({ place, distance }) => {
                    const visual = poiVisual(place.primaryType);
                    // 평점/리뷰 수는 치즈맵 DB 값만 쓴다. Google 장소는 아직 DB 통계가 없으니 0.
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
                                    <span className="mini-place-category">{kindLabel(place, language)}</span>
                                </div>
                                <strong>{name}</strong>
                                <small className="mini-place-stats">
                                    <span><i className="ti ti-walk"></i>{Math.max(0, Math.round(distance))}m</span>
                                    <span><i className="ti ti-star-filled"></i>{rating.toFixed(1)}</span>
                                    <span>{text.reviews(reviews.toLocaleString())}</span>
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

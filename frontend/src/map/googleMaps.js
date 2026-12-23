// Google Maps JS API 로더와 지도 옵션 (예전 maps-loader.js, map-style-config.js, map.js 일부).

// Map ID는 API 키가 아니라 프론트에 둬도 된다. 각 ID에 카테고리별 Cloud Map Style이 연결돼 있다.
const MAP_IDS = {
    all: "aff52a80f15f44d4a6fa3773",
    food: "aff52a80f15f44d49810b78b",
    cafe: "aff52a80f15f44d4f9f1918b",
    convenience: "aff52a80f15f44d4c70e0aea",
    tour: "aff52a80f15f44d44359646b",
    transport: "aff52a80f15f44d4b6884a11"
};

export const SHINJUKU = { lat: 35.6896, lng: 139.7006 };

let loading = null;

// API 키는 /api/public/config에서 받는다. 언어는 로드 시점에 고정되므로 한 번만 로드한다.
export function loadGoogleMaps(language) {
    if (loading) return loading;
    loading = (async () => {
        const response = await fetch("/api/public/config");
        if (!response.ok) throw new Error("Failed to load map configuration");
        const apiKey = String((await response.json()).googleMapsApiKey || "").trim();
        if (!apiKey) throw new Error("Google Maps API key is not configured.");

        window.googleMapsApiLanguage = language;
        await new Promise((resolve, reject) => {
            window.__cheeseMapsReady = resolve;
            window.gm_authFailure = () => reject(new Error("Google Maps API 키 인증에 실패했습니다."));
            const script = document.createElement("script");
            script.src =
                `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}` +
                `&callback=__cheeseMapsReady&loading=async&libraries=places,routes` +
                `&language=${encodeURIComponent(language)}&region=JP&v=weekly`;
            script.async = true;
            script.onerror = () => reject(new Error("Google Maps 스크립트를 불러오지 못했습니다."));
            document.head.appendChild(script);
        });
        return window.google.maps;
    })();
    loading.catch(() => { loading = null; });
    return loading;
}

export function createMapOptions(center, zoom, category, darkMode) {
    const maps = window.google.maps;
    return {
        center,
        zoom,
        mapId: MAP_IDS[category] || MAP_IDS.all,
        colorScheme: darkMode ? maps.ColorScheme?.DARK : maps.ColorScheme?.LIGHT,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: false,
        zoomControl: false,
        cameraControl: false,
        clickableIcons: true,
        gestureHandling: "greedy",
        backgroundColor: darkMode ? "#1d1c19" : "#f5f1e8"
    };
}

// 지도 위 패널에 핀이 가리지 않게 비울 여백: 패널이 좁으면 왼쪽, 넓으면(모바일 시트) 아래쪽.
export function panelPadding(map, { offsetWidth: width, offsetHeight: height }) {
    const wide = width > map.getDiv().clientWidth / 2;
    return { top: wide ? 130 : 60, right: 60, bottom: wide ? height + 60 : 60, left: wide ? 60 : width + 60 };
}

// 지도 영역 크기가 바뀐 뒤 중심을 유지한 채 다시 그린다.
export function redrawMap(map) {
    if (!map || !window.google?.maps) return;
    const center = map.getCenter();
    window.google.maps.event.trigger(map, "resize");
    if (center) map.setCenter(center);
}

// 지도 언어가 한국어여도 Google은 일본 주소를 영어("Shinjuku City")나 일본어("新宿区")로 준다.
const AREA_KO = {
    Tokyo: "도쿄도", Hokkaido: "홋카이도", Osaka: "오사카부", Kyoto: "교토부",
    "東京都": "도쿄도", "北海道": "홋카이도", "大阪府": "오사카부", "京都府": "교토부",
    Chiyoda: "지요다구", Chuo: "주오구", Minato: "미나토구", Shinjuku: "신주쿠구",
    Bunkyo: "분쿄구", Taito: "다이토구", Sumida: "스미다구", Koto: "고토구",
    Shinagawa: "시나가와구", Meguro: "메구로구", Ota: "오타구", Setagaya: "세타가야구",
    Shibuya: "시부야구", Nakano: "나카노구", Suginami: "스기나미구", Toshima: "도시마구",
    Kita: "기타구", Arakawa: "아라카와구", Itabashi: "이타바시구", Nerima: "네리마구",
    Adachi: "아다치구", Katsushika: "가쓰시카구", Edogawa: "에도가와구",
    "千代田区": "지요다구", "中央区": "주오구", "港区": "미나토구", "新宿区": "신주쿠구",
    "文京区": "분쿄구", "台東区": "다이토구", "墨田区": "스미다구", "江東区": "고토구",
    "品川区": "시나가와구", "目黒区": "메구로구", "大田区": "오타구", "世田谷区": "세타가야구",
    "渋谷区": "시부야구", "中野区": "나카노구", "杉並区": "스기나미구", "豊島区": "도시마구",
    "北区": "기타구", "荒川区": "아라카와구", "板橋区": "이타바시구", "練馬区": "네리마구",
    "足立区": "아다치구", "葛飾区": "가쓰시카구", "江戸川区": "에도가와구"
};
// "Kōtō City" → "Koto" → "고토구"
const areaKo = name => AREA_KO[name.replace(/ (City|Ward)$/, "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")] || name;

const component = (components, types) =>
    components.find(c => types.some(type => c.types?.includes(type)))?.long_name || "";

// 좌표 → { prefecture, ward/city, formattedAddress }
export async function reverseGeocodeArea(position) {
    const response = await new window.google.maps.Geocoder().geocode({ location: position });
    const result = response.results?.[0];
    if (!result) return null;
    const components = result.address_components || [];
    return {
        prefecture: component(components, ["administrative_area_level_1"]),
        city: component(components, ["locality", "administrative_area_level_2"]),
        ward: component(components, ["sublocality_level_1"]),
        formattedAddress: result.formatted_address || "",
        inJapan: components.some(c => c.short_name === "JP")
    };
}

export function formatAreaName(parts, state, language) {
    if (!parts) {
        const loading = { ko: "위치 확인 중", ja: "位置を確認中", en: "Checking location" };
        const none = { ko: "위치 정보 없음", ja: "位置情報なし", en: "Location unavailable" };
        return (state === "loading" ? loading : none)[language];
    }
    const district = parts.ward || parts.city;
    if (language === "ko") {
        const value = [areaKo(parts.prefecture), areaKo(district)]
            .filter(Boolean).join(" ");
        return value || parts.formattedAddress || "현재 위치";
    }
    if (language === "en") {
        return [district, parts.prefecture].filter(Boolean).join(", ") || parts.formattedAddress || "Current location";
    }
    return [parts.prefecture, district].filter(Boolean).join("") || parts.formattedAddress || "現在地";
}

export function getCurrentPosition(options) {
    return new Promise((resolve, reject) => {
        if (!navigator.geolocation) return reject(new Error("Geolocation unavailable"));
        navigator.geolocation.getCurrentPosition(
            p => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
            reject,
            options
        );
    });
}

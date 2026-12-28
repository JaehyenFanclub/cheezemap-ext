import { useCallback, useEffect, useRef } from "react";
import { useApp } from "./AppContext.jsx";
import { toLatLng } from "./googlePlaces.js";

const TEXT = {
    ko: {
        found: n => `휠체어 접근 정보가 확인된 장소 ${n}곳을 표시했습니다.`,
        none: "현재 지도 주변에서 휠체어 접근 정보가 확인된 장소를 찾지 못했습니다.",
        failed: "접근성 정보를 불러오지 못했습니다. 잠시 후 다시 시도해주세요.",
        off: "접근성 표시를 해제했습니다.", title: "휠체어 접근 가능"
    },
    ja: {
        found: n => `車椅子対応情報が確認された場所を${n}件表示しました。`,
        none: "現在の地図周辺では車椅子対応情報が確認された場所が見つかりませんでした。",
        failed: "アクセシビリティ情報を取得できませんでした。しばらくしてからもう一度お試しください。",
        off: "アクセシビリティ表示を解除しました。", title: "車椅子対応"
    },
    en: {
        found: n => `Showing ${n} places with confirmed wheelchair access.`,
        none: "No places with confirmed wheelchair access were found around this map area.",
        failed: "Could not load accessibility info. Check that Places API (New) and billing are enabled.",
        off: "Accessibility layer turned off.", title: "Wheelchair accessible"
    }
};

const ACCESS_KEYS = ["hasWheelchairAccessibleEntrance", "hasWheelchairAccessibleParking", "hasWheelchairAccessibleRestroom", "hasWheelchairAccessibleSeating"];
const hasWheelchairAccess = place => ACCESS_KEYS.some(key => place?.accessibilityOptions?.[key] === true);

// 확대할수록 좁은 범위를 찾는다.
const searchRadius = zoom => (zoom >= 17 ? 700 : zoom >= 15 ? 1300 : zoom >= 13 ? 2500 : zoom >= 11 ? 5000 : 8000);

function markerIcon(hovered) {
    const size = hovered ? 31 : 28;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">
<circle cx="20" cy="20" r="17.5" fill="#d7d9dd" fill-opacity="0.96" stroke="#7b8088" stroke-width="2.1"/>
<circle cx="17" cy="10.8" r="2.8" fill="#4a4f56"/>
<path d="M17.4 15.8L19.3 23.8H26.3M18.9 19.2H24.3M26.3 23.8L29.5 30H33" fill="none" stroke="#4a4f56" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M23.8 26.5A7.1 7.1 0 1 1 18.1 21.7" fill="none" stroke="#4a4f56" stroke-width="2.6" stroke-linecap="round"/>
</svg>`;
    const { Size, Point } = window.google.maps;
    return { url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`, scaledSize: new Size(size, size), anchor: new Point(size / 2, size / 2) };
}

// 휠체어 접근성 레이어: 켜져 있으면 지도가 멈출 때마다 주변에서 접근 정보가 확인된 장소를 찾아 표시한다.
// 반환값 onIdle은 지도 idle 이벤트에 연결한다.
export default function useWheelchairLayer(mapRef, enabled, onOpenPlace) {
    const { language, showToast } = useApp();
    const text = TEXT[language] || TEXT.ko;
    const markersRef = useRef([]);
    const requestRef = useRef(0);
    const timerRef = useRef(null);
    const enabledRef = useRef(enabled);
    enabledRef.current = enabled;

    const clear = () => {
        markersRef.current.forEach(marker => marker.setMap(null));
        markersRef.current = [];
    };

    const load = useCallback(async () => {
        const map = mapRef.current;
        const center = map?.getCenter();
        if (!enabledRef.current || !center) return;
        const token = ++requestRef.current;
        clear();
        try {
            const { Place, SearchNearbyRankPreference } = await window.google.maps.importLibrary("places");
            const { places = [] } = await Place.searchNearby({
                fields: ["id", "displayName", "formattedAddress", "location", "primaryType", "primaryTypeDisplayName",
                    "rating", "userRatingCount", "businessStatus", "accessibilityOptions"],
                locationRestriction: { center, radius: searchRadius(map.getZoom() || 13) },
                maxResultCount: 20,
                rankPreference: SearchNearbyRankPreference.POPULARITY,
                language,
                region: "JP"
            });
            if (token !== requestRef.current || !enabledRef.current) return;
            const accessible = places.filter(hasWheelchairAccess);
            accessible.forEach(place => {
                const position = toLatLng(place.location);
                if (!position) return;
                const marker = new window.google.maps.Marker({
                    map, position, title: `${place.displayName || ""} · ${text.title}`, icon: markerIcon(false), opacity: 0.94, zIndex: 45, optimized: false
                });
                marker.addListener("mouseover", () => { marker.setOpacity(1); marker.setIcon(markerIcon(true)); });
                marker.addListener("mouseout", () => { marker.setOpacity(0.94); marker.setIcon(markerIcon(false)); });
                marker.addListener("click", () => onOpenPlace(place.id, { position, name: place.displayName || "", focusMap: (map.getZoom() || 13) < 15, focusZoom: 15 }));
                markersRef.current.push(marker);
            });
            showToast(accessible.length ? text.found(accessible.length) : text.none);
        } catch (error) {
            console.error("휠체어 접근성 장소 검색 실패:", error);
            clear();
            showToast(text.failed);
        }
    }, [mapRef, language, text, showToast, onOpenPlace]);

    useEffect(() => {
        if (enabled) {
            load();
            return;
        }
        if (!markersRef.current.length && !requestRef.current) return;
        requestRef.current += 1;
        clearTimeout(timerRef.current);
        clear();
        showToast(text.off);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [enabled]);

    useEffect(() => () => {
        clearTimeout(timerRef.current);
        clear();
    }, []);

    return useCallback(() => {
        if (!enabledRef.current) return;
        clearTimeout(timerRef.current);
        timerRef.current = setTimeout(load, 450);
    }, [load]);
}

import { useCallback, useRef, useState } from "react";
import { useApp } from "./AppContext.jsx";
import { getBackendPlace } from "./places.js";
import {
    LOADING_NAME, categoryLabel, fetchPoiDetails, findStationPhotos, firstRealName, getAutoPlace, normalizeGooglePlaceId, toLatLng
} from "./googlePlaces.js";

// 장소 상세 패널의 상태. 검색 / 지도 클릭 / 추천 / 마이페이지 / 공유 링크가 모두 여기로 장소를 연다.
// onOpen: 다른 장소를 열 때 부른다 (열려 있던 길찾기 닫기).
export default function usePlacePanel(mapRef, onOpen) {
    const { language } = useApp();
    const [place, setPlace] = useState(null);
    const [open, setOpen] = useState(false);
    const requestRef = useRef(0);

    const focus = (position, zoom) => {
        const map = mapRef.current;
        if (!map || !position) return;
        map.panTo(position);
        if (zoom) map.setZoom(zoom);
    };

    // Google 장소 열기: 먼저 이름만 보여 주고, 상세정보와 DB 장소(좋아요/저장용 placeId)를 받아 채운다.
    const openGooglePlace = useCallback(async (googlePlaceId, options = {}) => {
        const id = normalizeGooglePlaceId(googlePlaceId);
        if (!id) return;
        onOpen?.();
        const token = ++requestRef.current;
        const position = toLatLng(options.position);
        const override = firstRealName(options.displayNameOverride);
        const fallbackName = firstRealName(options.name);
        const zoom = options.focusMap ? (options.focusZoom || 16) : null;

        setPlace({
            googlePlaceId: id,
            name: override || fallbackName || LOADING_NAME[language],
            position,
            forceTransport: Boolean(options.forceTransport),
            poi: null,
            autoPlace: null,
            loading: true
        });
        setOpen(true);
        focus(position, zoom);

        let poi = null;
        try {
            poi = await fetchPoiDetails(id, language);
            if (!poi.photos.length) {
                const photos = await findStationPhotos([...(options.photoSearchNames || []), poi.displayName, fallbackName], position || poi.location);
                if (photos.length) poi = { ...poi, photos };
            }
            if (zoom && poi.location) focus(poi.location, zoom);
        } catch (error) {
            console.warn("Google POI 상세정보 조회 실패:", error);
        }
        const autoPlace = await getAutoPlace(id).catch(error => {
            console.warn("AutoPlace 백엔드 연결 실패:", error);
            return null;
        });
        if (token !== requestRef.current) return;

        setPlace(prev => ({
            ...prev,
            name: firstRealName(poi?.displayName, override, fallbackName, autoPlace?.placeName, autoPlace?.name) || prev.name,
            position: poi?.location || position,
            poi,
            autoPlace,
            loading: false
        }));
    }, [language, mapRef, onOpen]);

    // 우리 DB 장소 열기: Google 장소 ID가 있으면 Google 상세로, 없으면 DB 정보만 보여 준다.
    const openBackendPlace = useCallback(async (placeId, options = {}) => {
        const row = await getBackendPlace(placeId);
        const position = toLatLng({ lat: row?.placeLatitude, lng: row?.placeLongitude });
        if (row?.googlePlaceId) {
            await openGooglePlace(row.googlePlaceId, { position, name: row.placeName, focusMap: true, focusZoom: 16, ...options });
            return;
        }
        onOpen?.();
        ++requestRef.current;
        setPlace({
            googlePlaceId: "",
            name: row?.placeName || `장소 #${placeId}`,
            position,
            forceTransport: false,
            poi: {
                formattedAddress: row?.placeAddress || "", primaryType: row?.placeCategory || "",
                primaryTypeDisplayName: categoryLabel(row?.placeCategory, language), photos: []
            },
            autoPlace: row,
            loading: false
        });
        setOpen(true);
        focus(position, Math.max(mapRef.current?.getZoom() || 0, 15));
    }, [openGooglePlace, mapRef, onOpen, language]);

    const closePlace = useCallback(() => setOpen(false), []);
    const togglePlace = useCallback(() => setOpen(value => (place ? !value : false)), [place]);

    return { place, open, openGooglePlace, openBackendPlace, closePlace, togglePlace };
}

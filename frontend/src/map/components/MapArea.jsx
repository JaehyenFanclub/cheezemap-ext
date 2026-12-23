import { useEffect, useRef, useState } from "react";
import { useApp } from "../AppContext.jsx";
import {
    SHINJUKU, createMapOptions, formatAreaName, getCurrentPosition, loadGoogleMaps, redrawMap, reverseGeocodeArea
} from "../googleMaps.js";

export default function MapArea({ mapRef, category, traffic, onTrafficUnavailable, onMap, onLoaded, onMapClick, onMapIdle, children }) {
    const { language, t, darkMode, showToast } = useApp();
    const elementRef = useRef(null);
    const trafficLayerRef = useRef(null);
    const locationMarkerRef = useRef(null);
    const [mapsReady, setMapsReady] = useState(false);
    // 지도는 카테고리/다크 모드가 바뀔 때마다 새로 만들어지므로, 이벤트는 항상 최신 핸들러를 부르게 한다.
    const handlersRef = useRef({});
    handlersRef.current = { onMapClick, onMapIdle };
    const [area, setArea] = useState({ parts: null, state: "loading" });

    const updateArea = async position => {
        setArea({ parts: null, state: "loading" });
        try {
            const parts = await reverseGeocodeArea(position);
            setArea({ parts, state: parts ? "ready" : "unavailable" });
        } catch (error) {
            console.warn("현재 지역 역지오코딩 실패:", error);
            setArea({ parts: null, state: "unavailable" });
        }
    };

    // Google Maps API를 한 번 불러온다. 지도 언어는 이때의 언어로 고정된다.
    useEffect(() => {
        loadGoogleMaps(language)
            .then(() => setMapsReady(true))
            .catch(error => {
                console.error("Google Maps API를 불러오지 못했습니다.", error);
                showToast("toast.mapFailed");
                onLoaded();
            });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // 카테고리 스타일(Map ID)과 다크 모드(colorScheme)는 지도 생성 시에만 정해지므로, 바뀌면 같은 위치로 다시 만든다.
    useEffect(() => {
        if (!mapsReady) return;
        const maps = window.google.maps;
        const previous = mapRef.current;
        const center = previous?.getCenter()?.toJSON() || SHINJUKU;
        const zoom = previous?.getZoom() || 13;

        const map = new maps.Map(elementRef.current, createMapOptions(center, zoom, category, darkMode));
        mapRef.current = map;
        onMap(map);
        trafficLayerRef.current = new maps.TrafficLayer();
        if (traffic) trafficLayerRef.current.setMap(map);
        if (locationMarkerRef.current) locationMarkerRef.current.setMap(map);
        map.addListener("click", event => {
            // 장소(POI)를 누르면 Google 기본 정보창 대신 우리 장소 패널만 연다. 핸들러가 async라 여기서 바로 막아야 한다.
            if (event.placeId) event.stop();
            handlersRef.current.onMapClick?.(event);
        });
        map.addListener("idle", () => handlersRef.current.onMapIdle?.());

        if (!previous) {
            maps.event.addListenerOnce(map, "idle", () => {
                maps.event.trigger(map, "resize");
                map.setCenter(center);
                onLoaded();
            });
            getCurrentPosition({ enableHighAccuracy: true, timeout: 8000, maximumAge: 300000 })
                .then(updateArea)
                .catch(error => {
                    console.warn("현재 위치를 가져오지 못했습니다:", error);
                    setArea({ parts: null, state: "unavailable" });
                });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mapsReady, category, darkMode]);

    useEffect(() => {
        if (!mapsReady) return;
        if (traffic && !trafficLayerRef.current) {
            onTrafficUnavailable();
            showToast("toast.mapNotReady");
            return;
        }
        trafficLayerRef.current?.setMap(traffic ? mapRef.current : null);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [traffic, mapsReady]);

    // 창 크기가 바뀌면 지도 중심을 유지한 채 다시 그린다.
    useEffect(() => {
        let timer;
        const onResize = () => {
            clearTimeout(timer);
            timer = setTimeout(() => redrawMap(mapRef.current), 150);
        };
        window.addEventListener("resize", onResize);
        return () => {
            clearTimeout(timer);
            window.removeEventListener("resize", onResize);
        };
    }, [mapRef]);

    const withMap = action => () => {
        if (!mapRef.current) return showToast("toast.mapNotReady");
        action(mapRef.current);
    };

    const goToCurrentLocation = withMap(async map => {
        try {
            const position = await getCurrentPosition({ enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });
            map.panTo(position);
            map.setZoom(16);
            locationMarkerRef.current?.setMap(null);
            locationMarkerRef.current = new window.google.maps.Marker({
                map,
                position,
                title: t("route.currentLocation"),
                icon: {
                    path: window.google.maps.SymbolPath.CIRCLE,
                    scale: 9,
                    fillColor: "#e2a800",
                    fillOpacity: 1,
                    strokeColor: "#fff7dc",
                    strokeWeight: 3
                }
            });
            await updateArea(position);
            showToast("toast.currentLocation");
        } catch (error) {
            console.error("현재 위치 오류:", error);
            showToast("toast.locationFailed");
        }
    });

    const toggleMapType = withMap(map => {
        const { SATELLITE, ROADMAP } = window.google.maps.MapTypeId;
        map.setMapTypeId(map.getMapTypeId() === SATELLITE ? ROADMAP : SATELLITE);
    });

    return (
        <section className="map-area">
            <div id="googleMap" ref={elementRef} aria-label="Google Maps"></div>

            <div className="map-status-card">
                <div>
                    <small>{t("map.currentArea")}</small>
                    <strong title={area.parts?.formattedAddress || ""}>{formatAreaName(area.parts, area.state, language)}</strong>
                </div>
                <span className="status-dot"></span>
            </div>

            <div className="map-controls">
                <button type="button" id="zoomInButton" title={t("map.zoomIn")} onClick={withMap(map => map.setZoom((map.getZoom() || 13) + 1))}>
                    <i className="ti ti-plus"></i>
                </button>
                <button type="button" id="zoomOutButton" title={t("map.zoomOut")} onClick={withMap(map => map.setZoom((map.getZoom() || 13) - 1))}>
                    <i className="ti ti-minus"></i>
                </button>
                <button type="button" title={t("route.currentLocation")} onClick={goToCurrentLocation}>
                    <i className="ti ti-current-location"></i>
                </button>
                <button type="button" title={t("map.type")} onClick={toggleMapType}>
                    <i className="ti ti-layers-subtract"></i>
                </button>
            </div>

            {/* 실시간 교통을 켜면 혼잡도 범례도 같이 보인다. */}
            <div className={`legend-card${traffic ? " show" : ""}`}>
                <strong>{t("crowd.title")}</strong>
                <span><i className="green"></i><span>{t("crowd.low")}</span></span>
                <span><i className="yellow"></i><span>{t("crowd.normal")}</span></span>
                <span><i className="red"></i><span>{t("crowd.high")}</span></span>
            </div>

            {children}
        </section>
    );
}

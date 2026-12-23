import { useCallback, useEffect, useRef, useState } from "react";
import { AppProvider, useApp } from "../map/AppContext.jsx";
import { AuthProvider, useAuth } from "../map/AuthContext.jsx";
// 지도 페이지 CSS (예전 페이지의 클래스 이름 그대로). 순서가 중요하다: 뒤 파일이 앞 파일을 덮어쓴다.
import "../styles/map/base.css";
import "../styles/map/map-ui.css";
import "../styles/map/auth-profile.css";
import "../styles/map/group-messages.css";
import "../styles/map/place-panel-route.css";
import "../styles/map/settings.css";
import "../styles/map/mobile.css";
import { SHINJUKU } from "../map/googleMaps.js";
import Header from "../map/components/Header.jsx";
import Sidebar from "../map/components/Sidebar.jsx";
import MapArea from "../map/components/MapArea.jsx";
import LoginModal from "../map/components/LoginModal.jsx";
import MyPageModal, { setMyPageTab } from "../map/components/MyPageModal.jsx";
import GroupModals from "../map/components/GroupModals.jsx";
import SchedulePanel from "../map/components/SchedulePanel.jsx";
import ScheduleModal from "../map/components/ScheduleModal.jsx";
import MessageModals from "../map/components/MessageModals.jsx";
import SettingsModal from "../map/components/SettingsModal.jsx";
import PlacePanel from "../map/components/PlacePanel.jsx";
import RecommendPanel from "../map/components/RecommendPanel.jsx";
import SearchResults from "../map/components/SearchResults.jsx";
import ShareSheet, { SHARE_QUERY_KEY } from "../map/components/ShareSheet.jsx";
import RoutePanel from "../map/components/RoutePanel.jsx";
import usePlacePanel from "../map/usePlacePanel.js";
import useRoutePlanner from "../map/useRoutePlanner.js";
import useWheelchairLayer from "../map/useWheelchairLayer.js";
import { findNearbyStation, isTransitIconClick, searchRankedPlaces, stationBase, stationDisplayName } from "../map/googlePlaces.js";

const NO_SHARE_PLACE = { ko: "공유할 장소 정보가 없습니다.", ja: "共有する場所情報がありません。", en: "There is no place to share." };

function LoadingScreen({ hidden }) {
    const { t } = useApp();
    return (
        <div className={`loading-screen${hidden ? " is-hidden" : ""}`} role="status" aria-live="polite">
            <div className="loading-content">
                <div className="loading-compass" aria-hidden="true">
                    <img src="/png/cheese-map-logo.png" className="loading-logo-base" alt="" />
                    <span className="loading-needle"></span>
                </div>
                <strong>CHEESE MAP</strong>
                <span>{t("loading.message")}</span>
            </div>
        </div>
    );
}

function MapApp() {
    const mapRef = useRef(null);
    const sidebarRef = useRef(null);
    const { language, loaded, setLoaded, toast, showToast, openModal } = useApp();
    const { requireLogin } = useAuth();
    const [map, setMap] = useState(null); // 지금 지도 (카테고리/다크 모드가 바뀌면 새로 만들어진다)
    const [results, setResults] = useState(null); // 검색 결과 목록
    const [mapReady, setMapReady] = useState(false);
    const [shareInfo, setShareInfo] = useState(null);
    const route = useRoutePlanner(mapRef, map);
    const { place, open: placeOpen, openGooglePlace, openBackendPlace, closePlace } = usePlacePanel(mapRef, route.close);
    const [loadingGone, setLoadingGone] = useState(false);
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [panel, setPanel] = useState("home");
    const [schedule, setSchedule] = useState(null); // Task 6 패널이 쓴다
    const [category, setCategory] = useState("all");
    const [traffic, setTraffic] = useState(false);
    const [wheelchair, setWheelchair] = useState(false);
    const onMapIdle = useWheelchairLayer(mapRef, wheelchair, openGooglePlace);

    // 지도 API가 실패해도 로딩 화면이 계속 남지 않게 한다.
    useEffect(() => {
        const timer = setTimeout(() => setLoaded(true), 8000);
        return () => clearTimeout(timer);
    }, [setLoaded]);

    useEffect(() => {
        if (!loaded) return;
        const timer = setTimeout(() => setLoadingGone(true), 500);
        return () => clearTimeout(timer);
    }, [loaded]);

    // 좁은 화면에서 메뉴 바깥을 누르면 메뉴를 닫는다.
    useEffect(() => {
        if (!sidebarOpen) return;
        const close = event => {
            if (window.innerWidth > 850) return;
            if (sidebarRef.current?.contains(event.target) || event.target.closest(".menu-button, .weather-button")) return;
            setSidebarOpen(false);
        };
        document.addEventListener("click", close);
        return () => document.removeEventListener("click", close);
    }, [sidebarOpen]);

    const goHome = () => {
        route.close();
        setResults(null);
        setPanel("home");
        setCategory("all");
        mapRef.current?.panTo(SHINJUKU);
        mapRef.current?.setZoom(13);
    };

    // 연 장소의 위치에 핀을 찍고, 패널을 닫으면 지운다. 길찾기 중에는 출발/도착 핀이 따로 있다.
    const pin = placeOpen && !route.view ? place?.position : null;
    useEffect(() => {
        if (!map || !pin) return;
        const marker = new window.google.maps.Marker({ map, position: pin, zIndex: 1000 });
        return () => marker.setMap(null);
    }, [map, pin]);

    // 마이페이지와 그룹에서 고른 장소
    const showMyPagePlace = row => {
        if (!mapRef.current) return;
        openBackendPlace(row.placeId).catch(error => console.error("장소 열기 실패:", error));
    };

    // 지도 클릭: Google 장소를 누르면 상세를 열고, placeId 없는 JR/전철 아이콘은 근처 역을 찾아 연다. 빈 곳이면 패널을 닫는다.
    const handleMapClick = async event => {
        // 길찾기 중이면 지도 클릭으로 출발지/도착지를 고른다.
        if (await route.handleMapClick(event)) return;
        if (event.placeId) {
            await openGooglePlace(event.placeId, {
                position: event.latLng?.toJSON(),
                name: event.domEvent?.target?.getAttribute?.("aria-label")
            });
            return;
        }
        closePlace();
        if (!isTransitIconClick(event)) return;
        const station = await findNearbyStation(event.latLng.toJSON(), language);
        if (!station) return;
        await openGooglePlace(station.id, {
            position: station.position,
            name: station.name || (language === "ko" ? "역" : "駅"),
            displayNameOverride: stationDisplayName(station.name, language),
            forceTransport: true,
            photoSearchNames: [station.name]
        });
    };

    const openResult = item => openGooglePlace(item.id, {
        position: item.position, name: item.name, displayNameOverride: item.name, photoSearchNames: [item.name], focusMap: true, focusZoom: 16
    });

    // 이름이 딱 맞는 곳이 있으면 바로 열고, 아니면 목록과 핀으로 보여 준다.
    const search = async query => {
        const center = mapRef.current?.getCenter()?.toJSON() || null;
        try {
            const found = await searchRankedPlaces(query, center, language);
            if (!found.length) return false;
            // "신주쿠역"과 "신주쿠"처럼 역 표기만 다른 이름도 같은 곳으로 본다
            const exact = found.length === 1 ? found[0] : found.find(item => stationBase(item.name) === stationBase(query));
            if (exact) {
                setResults(null);
                await openResult(exact);
                return true;
            }
            route.close();
            closePlace();
            setSchedule(null);
            setResults(found.slice(0, 10));
            return true;
        } catch (error) {
            console.warn("Google Places 검색 실패:", error);
            return false;
        }
    };

    // 일정이 장소 패널에 가려지지 않게 장소와 길찾기를 닫고 보여 준다.
    const showSchedule = next => {
        route.close();
        closePlace();
        setResults(null);
        setSchedule(next);
    };

    const openRecommendation = item => {
        const zoom = Math.max(mapRef.current?.getZoom() || 0, 15);
        const opening = item.backendPlaceId
            ? openBackendPlace(item.backendPlaceId, { focusZoom: zoom })
            : openGooglePlace(item.id, { position: item.location, name: item.displayName, focusMap: true, focusZoom: zoom });
        opening.catch(error => console.error("추천 장소 열기 실패:", error));
    };

    const sharePlace = () => {
        const info = {
            name: place?.name || "",
            address: place?.poi?.formattedAddress || place?.autoPlace?.placeAddress || place?.autoPlace?.address || "",
            googlePlaceId: place?.googlePlaceId || "",
            lat: place?.position?.lat,
            lng: place?.position?.lng
        };
        if (!info.googlePlaceId && !Number.isFinite(info.lat) && !Number.isFinite(info.lng)) {
            showToast(NO_SHARE_PLACE[language]);
            return;
        }
        setShareInfo(info);
    };
    const closeShare = useCallback(() => setShareInfo(null), []);

    // 공유받은 링크(?sharedPlace=...)로 들어오면 지도가 준비된 뒤 그 장소를 연다.
    useEffect(() => {
        if (!mapReady) return;
        const params = new URLSearchParams(window.location.search);
        const sharedId = String(params.get(SHARE_QUERY_KEY) || "").trim();
        if (!sharedId) return;
        const lat = Number(params.get("placeLat"));
        const lng = Number(params.get("placeLng"));
        openGooglePlace(sharedId, {
            position: Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null,
            name: String(params.get("placeName") || "").trim(),
            focusMap: true,
            focusZoom: 16
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mapReady]);

    return (
        <>
            {!loadingGone && <LoadingScreen hidden={loaded} />}
            <div className="app">
                <Header menuOpen={sidebarOpen} onToggleSidebar={() => setSidebarOpen(open => !open)} onHome={goHome} onSearch={search} />
                <main className="main">
                    <Sidebar
                        ref={sidebarRef}
                        open={sidebarOpen}
                        panel={panel}
                        onPanel={key => {
                            setPanel(key);
                            if (key === "home") route.close();
                            else if (key === "group") openModal("group");
                            else if (key === "schedule" && requireLogin()) openModal("schedule");
                            else if (key === "favorite" && requireLogin()) {
                                setMyPageTab("favorites");
                                openModal("mypage");
                            }
                        }}
                        category={category}
                        onCategory={setCategory}
                        traffic={traffic}
                        onTraffic={setTraffic}
                        wheelchair={wheelchair}
                        onWheelchair={setWheelchair}
                    />
                    <MapArea
                        mapRef={mapRef}
                        category={category}
                        traffic={traffic}
                        onTrafficUnavailable={() => setTraffic(false)}
                        onMap={setMap}
                        onLoaded={() => {
                            setLoaded(true);
                            setMapReady(Boolean(mapRef.current));
                        }}
                        onMapClick={handleMapClick}
                        onMapIdle={onMapIdle}
                    >
                        <PlacePanel place={place} open={placeOpen} onToggle={() => { route.close(); closePlace(); }} onShare={sharePlace} onGroupSave={() => openModal("groupSave")} mapRef={mapRef}
                            routeFocus={route.view === "focus"} onRoute={() => route.routeToPlace(place)}>
                            <RoutePanel route={route} onExit={closePlace} />
                        </PlacePanel>
                        {schedule && <SchedulePanel key={schedule.scheduleId} schedule={schedule} mapRef={mapRef} map={map} route={route} onClose={() => setSchedule(null)} />}
                        {!schedule && results && <SearchResults results={results} map={map} onOpen={openResult} onClose={() => setResults(null)} />}
                        {!schedule && !results && <RecommendPanel mapRef={mapRef} mapReady={mapReady} category={category} onOpenPlace={openRecommendation} />}
                    </MapArea>
                </main>
            </div>
            <LoginModal />
            <MyPageModal onShowPlace={showMyPagePlace} onShowSchedule={showSchedule} onDeleteSchedule={id => setSchedule(s => (s?.scheduleId === id ? null : s))} />
            <SettingsModal />
            <GroupModals place={place} mapRef={mapRef} onShowPlace={showMyPagePlace} />
            <ScheduleModal onResult={showSchedule} />
            <MessageModals />
            <ShareSheet info={shareInfo} onClose={closeShare} />
            {/* 창(모달)보다 뒤에 두어야 안내 문구가 흐려지지 않는다 */}
            <div className={`toast${toast.visible ? " show" : ""}`} role="status" aria-live="polite">{toast.message}</div>
        </>
    );
}

// 지도 페이지 ("/").
export default function MapPage() {
    return <AppProvider><AuthProvider><MapApp /></AuthProvider></AppProvider>;
}

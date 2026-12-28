import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "./AppContext.jsx";
import { fetchPoiDetails, toLatLng } from "./googlePlaces.js";
import { computeGoogleRoutes, fetchTransitRoutes, resolveOrigin, rt } from "./routes.js";

const BLUE = "#4285F4";

// 출발지 핀 (Google 기본 PinElement). 도착지는 예전처럼 핀을 따로 찍지 않는다.
async function startMarker(map, position, title, zIndex) {
    const { AdvancedMarkerElement, PinElement } = await window.google.maps.importLibrary("marker");
    return new AdvancedMarkerElement({ map, position, title, content: new PinElement({ scale: 1 }), zIndex });
}

// 길찾기 상태. view: null(닫힘) | "focus"(장소의 길찾기 버튼, 길찾기만 표시)
// 그 장소가 도착지, 현재 위치가 출발지다. focus에서 지도를 누르면 그곳으로 출발지를 바꿔 다시 찾는다.
export default function useRoutePlanner(mapRef, map) {
    const { language, t, showToast } = useApp();
    const [view, setView] = useState(null);
    const [start, setStart] = useState(() => t("route.currentLocation"));
    const [end, setEnd] = useState("");
    const [mode, setModeState] = useState("TRANSIT");
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState(null);
    const [active, setActive] = useState({ index: 0, expanded: true });
    const pointsRef = useRef({ origin: null, destination: null });
    const overlaysRef = useRef([]);
    const searchRef = useRef(0); // 위치 확인을 기다리는 사이 새 검색/닫기가 오면 낡은 검색을 버린다
    const text = (ko, ja, en) => rt(language, ko, ja, en);

    // 카테고리나 다크 모드가 바뀌어 지도가 새로 만들어지면 그려 둔 경로를 옮긴다.
    useEffect(() => {
        overlaysRef.current.forEach(item => (item.setMap ? item.setMap(map) : (item.map = map)));
    }, [map]);

    const clearRoute = useCallback(() => {
        overlaysRef.current.forEach(item => (item.setMap ? item.setMap(null) : (item.map = null)));
        overlaysRef.current = [];
    }, []);

    const clearResult = () => {
        clearRoute();
        setResult(null);
    };

    const addStartMarker = async (position, zIndex = 40) => {
        const marker = await startMarker(mapRef.current, position, text("출발지", "出発地", "Origin"), zIndex);
        overlaysRef.current.push(marker);
    };

    // 경로 그리기: 대중교통은 노선색 + 흰 테두리, 도보는 파란 점선, 자동차는 파란 선.
    const drawRoute = async (route, travelMode, padding = 70) => {
        const map = mapRef.current;
        const { maps } = window.google;
        clearRoute();
        const line = options => new maps.Polyline({ map, ...options });
        const dots = (path, scale, repeat, zIndex) => line({
            path, strokeOpacity: 0, strokeWeight: 0, zIndex,
            icons: [{ icon: { path: maps.SymbolPath.CIRCLE, fillColor: BLUE, fillOpacity: 1, strokeColor: "#FFFFFF", strokeOpacity: 0.95, strokeWeight: 1, scale }, offset: "0", repeat }]
        });
        const bounds = new maps.LatLngBounds();
        const overlays = [];
        if (route.segments?.length) {
            route.segments.forEach(segment => {
                segment.path.forEach(point => bounds.extend(point));
                if (segment.walk) overlays.push(dots(segment.path, 3.6, "13px", 11));
                else {
                    overlays.push(
                        line({ path: segment.path, strokeColor: "#FFFFFF", strokeOpacity: 0.9, strokeWeight: 10, zIndex: 20 }),
                        line({ path: segment.path, strokeColor: segment.color, strokeOpacity: 1, strokeWeight: 8, zIndex: 21 })
                    );
                }
            });
        } else {
            const path = (route.path || []).filter(Boolean);
            if (!path.length) return;
            path.forEach(point => bounds.extend(point));
            if (travelMode === "WALKING") overlays.push(dots(path, 4.6, "14px", 10));
            else {
                overlays.push(
                    line({ path, strokeColor: "#FFFFFF", strokeOpacity: 0.92, strokeWeight: 8, zIndex: 9 }),
                    line({ path, strokeColor: BLUE, strokeOpacity: 1, strokeWeight: 5, zIndex: 10 })
                );
            }
        }
        overlaysRef.current = overlays;
        if (route.path?.[0]) await addStartMarker(route.path[0], 30);
        if (!bounds.isEmpty()) map.fitBounds(bounds, padding);
    };

    const close = useCallback(() => {
        clearRoute();
        setResult(null);
        setView(null);
        setBusy(false);
        searchRef.current++;
        pointsRef.current = { origin: null, destination: null };
    }, [clearRoute]);

    // 경로 검색. 지도에서 막 고른 이름은 아직 상태에 안 들어갔을 수 있어 직접 넘겨받는다.
    const search = async ({ startText = start, endText = end } = {}) => {
        if (!endText.trim()) {
            showToast("toast.routeRequired");
            document.getElementById("endPoint")?.focus();
            return;
        }
        if (!mapRef.current) {
            showToast("toast.mapNotReady");
            return;
        }
        const token = ++searchRef.current;
        const travelMode = mode;
        const startedAt = new Date();
        setBusy(true);
        try {
            const origin = pointsRef.current.origin || await resolveOrigin(startText.trim());
            if (token !== searchRef.current) return;
            if (!origin) {
                clearResult();
                setStart("");
                showToast(text("현재 위치를 출발지로 쓸 수 없습니다. 출발지를 입력하거나 지도에서 눌러주세요.",
                    "現在地を出発地に使用できません。出発地を入力するか、地図で選択してください。",
                    "Your current location can't be used. Enter a start point or choose it on the map."), 4000);
                return;
            }
            const destination = pointsRef.current.destination || endText.trim();
            const routes = travelMode === "TRANSIT"
                ? await fetchTransitRoutes(origin, destination, language, { start: startText.trim(), end: endText.trim() })
                : await computeGoogleRoutes(origin, destination, travelMode, language);
            if (token !== searchRef.current) return;
            if (!routes.length) {
                clearResult();
                showToast(text("경로를 찾지 못했습니다.", "ルートが見つかりませんでした。", "Route not found."));
                return;
            }
            setResult({ routes: routes.slice(0, 5), travelMode, startedAt, start: startText.trim(), end: endText.trim() });
            setActive({ index: 0, expanded: true });
            await drawRoute(routes[0], travelMode);
            showToast(travelMode === "TRANSIT"
                ? text("NAVITIME 대중교통 경로를 표시했습니다.", "NAVITIMEの公共交通ルートを表示しました。", "NAVITIME transit routes displayed.")
                : text("경로를 표시했습니다.", "ルートを表示しました。", "Route displayed."));
        } catch (error) {
            if (token !== searchRef.current) return;
            console.error("경로 검색 실패:", error);
            clearResult();
            if (travelMode === "TRANSIT") {
                showToast(error?.message || text("대중교통 경로를 불러오지 못했습니다.", "公共交通ルートを取得できませんでした。", "Could not load transit routes."));
            } else {
                const status = String(error?.code || error?.message || "UNKNOWN_ERROR").slice(0, 120);
                showToast(status.includes("GEOCODE_")
                    ? text("출발지 또는 도착지를 일본 지도에서 찾지 못했습니다. 역 이름이나 정확한 장소명을 입력해주세요.",
                        "出発地または目的地が日本の地図で見つかりませんでした。駅名や正確な場所名を入力してください。",
                        "Could not find the origin or destination in Japan. Enter a station or exact place name.")
                    : text(`경로를 찾지 못했습니다. (${status})`, `ルートが見つかりませんでした。(${status})`, `Route not found. (${status})`));
            }
        } finally {
            if (token === searchRef.current) setBusy(false);
        }
    };

    // 일정 구간용: 입력/뷰 상태는 건드리지 않고 NAVITIME 경로만 지도에 그린다.
    const showTransit = async (origin, destination, labels, startTime, padding) => {
        try {
            const [first] = await fetchTransitRoutes(origin, destination, language, labels, startTime);
            if (!first) {
                showToast(text("경로를 찾지 못했습니다.", "ルートが見つかりませんでした。", "Route not found."));
                return null;
            }
            await drawRoute(first, "TRANSIT", padding);
            return first;
        } catch (error) {
            console.error("구간 경로 검색 실패:", error);
            showToast(error?.message || text("대중교통 경로를 불러오지 못했습니다.", "公共交通ルートを取得できませんでした。", "Could not load transit routes."));
            return null;
        }
    };

    // 장소 상세의 "길찾기": 현재 위치에서 이 장소까지 바로 찾는다.
    const routeToPlace = async place => {
        const destination = toLatLng(place?.position);
        if (!destination) {
            showToast(text("도착지로 사용할 장소를 찾지 못했습니다.", "目的地に使用する場所が見つかりませんでした。", "Could not find a place to use as the destination."));
            return;
        }
        const startText = t("route.currentLocation");
        const endText = place.name || text("도착지", "目的地", "Destination");
        clearResult();
        pointsRef.current = { origin: null, destination };
        setStart(startText);
        setEnd(endText);
        setView("focus");
        requestAnimationFrame(() => document.getElementById("routePanel")?.scrollIntoView({ behavior: "smooth", block: "start" }));
        await search({ startText, endText });
    };

    // 지도 클릭을 길찾기가 쓰면(출발지 선택) true. 아니면 평소처럼 장소를 연다. 경로가 나온 뒤 누른 장소는 상세를 연다.
    const handleMapClick = async event => {
        if (!event?.latLng || view !== "focus" || (event.placeId && result)) return false;
        const position = event.latLng.toJSON();
        let name = event.domEvent?.target?.getAttribute?.("aria-label") || text("지도에서 선택한 장소", "地図で選択した場所", "Selected place on map");
        if (event.placeId) {
            try {
                name = (await fetchPoiDetails(event.placeId, language)).displayName || name;
            } catch {
                // 이름을 못 받아도 좌표로 경로는 찾을 수 있다.
            }
        }
        clearResult();
        pointsRef.current.origin = position;
        setStart(name);
        await addStartMarker(position);
        await search({ startText: name });
        return true;
    };

    // 결과 카드: 펼친 카드를 다시 누르면 접고, 다른 카드를 누르면 그 경로를 지도에 그린다.
    const selectRoute = async index => {
        if (index === active.index && active.expanded) {
            setActive({ index, expanded: false });
            return;
        }
        setActive({ index, expanded: true });
        await drawRoute(result.routes[index], result.travelMode);
    };

    const setMode = next => {
        setModeState(next);
        clearResult();
    };

    // 직접 입력하면 지도에서 고른 좌표 대신 입력한 글자로 찾는다.
    const editStart = value => {
        setStart(value);
        pointsRef.current.origin = null;
    };
    const editEnd = value => {
        setEnd(value);
        pointsRef.current.destination = null;
    };

    return {
        view, start, end, mode, busy, result, active,
        setStart: editStart, setEnd: editEnd, setMode, search, showTransit, selectRoute, close, routeToPlace, handleMapClick
    };
}

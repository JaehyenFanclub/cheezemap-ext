import { useCallback, useRef, useState } from "react";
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
// focus에서는 지도를 눌러 출발지 → 도착지를 고를 수 있고, 장소의 길찾기로 시작하면 다음에 누른 장소가 도착지가 된다(picking).
export default function useRoutePlanner(mapRef) {
    const { language, t, showToast } = useApp();
    const [view, setView] = useState(null);
    const [start, setStart] = useState(() => t("route.currentLocation"));
    const [end, setEnd] = useState("");
    const [mode, setModeState] = useState("TRANSIT");
    const [picking, setPicking] = useState(false);
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState(null);
    const [active, setActive] = useState({ index: 0, expanded: true });
    const pointsRef = useRef({ origin: null, destination: null });
    const overlaysRef = useRef([]);
    const text = (ko, ja, en) => rt(language, ko, ja, en);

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
    const drawRoute = async (route, travelMode) => {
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
        if (!bounds.isEmpty()) map.fitBounds(bounds, 70);
    };

    const close = useCallback(() => {
        clearRoute();
        setResult(null);
        setView(null);
        setPicking(false);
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
        const travelMode = mode;
        const startedAt = new Date();
        setBusy(true);
        try {
            const origin = pointsRef.current.origin || resolveOrigin(startText.trim());
            const destination = pointsRef.current.destination || endText.trim();
            const routes = travelMode === "TRANSIT"
                ? await fetchTransitRoutes(origin, destination, language, { start: startText.trim(), end: endText.trim() })
                : await computeGoogleRoutes(origin, destination, travelMode, language);
            if (!routes.length) {
                clearResult();
                showToast(text("경로를 찾지 못했습니다.", "ルートが見つかりませんでした。", "Route not found."));
                return;
            }
            setResult({ routes: routes.slice(0, 5), travelMode, startedAt, start: startText.trim(), end: endText.trim() });
            setActive({ index: 0, expanded: true });
            setPicking(false);
            await drawRoute(routes[0], travelMode);
            showToast(travelMode === "TRANSIT"
                ? text("NAVITIME 대중교통 경로를 표시했습니다.", "NAVITIMEの公共交通ルートを表示しました。", "NAVITIME transit routes displayed.")
                : text("경로를 표시했습니다.", "ルートを表示しました。", "Route displayed."));
        } catch (error) {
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
            setBusy(false);
        }
    };

    // 일정 구간용: 입력/뷰 상태는 건드리지 않고 NAVITIME 경로만 지도에 그린다.
    const showTransit = async (origin, destination, labels, startTime) => {
        try {
            const [first] = await fetchTransitRoutes(origin, destination, language, labels, startTime);
            if (!first) {
                showToast(text("경로를 찾지 못했습니다.", "ルートが見つかりませんでした。", "Route not found."));
                return null;
            }
            await drawRoute(first, "TRANSIT");
            return first;
        } catch (error) {
            console.error("구간 경로 검색 실패:", error);
            showToast(error?.message || text("대중교통 경로를 불러오지 못했습니다.", "公共交通ルートを取得できませんでした。", "Could not load transit routes."));
            return null;
        }
    };

    // 장소 상세의 "길찾기": 이 장소를 출발지로 두고 다음에 누르는 장소를 도착지로 받는다.
    const startFromPlace = async place => {
        const origin = toLatLng(place?.position);
        if (!origin) {
            showToast(text("출발지로 사용할 장소를 찾지 못했습니다.", "出発地に使用する場所が見つかりませんでした。", "Could not find a place to use as the origin."));
            return;
        }
        const name = place.name || text("출발지", "出発地", "Origin");
        clearResult();
        pointsRef.current = { origin, destination: null };
        setStart(name);
        setEnd("");
        setPicking(true);
        setView("focus");
        requestAnimationFrame(() => document.getElementById("routePanel")?.scrollIntoView({ behavior: "smooth", block: "start" }));
        await addStartMarker(origin);
        showToast(text(`${name}을(를) 출발지로 설정했습니다. 도착할 POI를 눌러주세요.`, `${name}を出発地に設定しました。目的地のPOIを選択してください。`,
            `${name} set as the origin. Choose a destination on the map.`));
    };

    // 지도 클릭을 길찾기가 쓰면 true. 아니면 평소처럼 장소를 연다.
    const handleMapClick = async event => {
        if (!event?.latLng) return false;
        const position = event.latLng.toJSON();
        const clickedName = fallback => event.domEvent?.target?.getAttribute?.("aria-label") || fallback;

        if (event.placeId) {
            const { origin, destination } = pointsRef.current;
            if (!picking || !origin || destination) return false;
            let name = clickedName(text("선택한 장소", "選択した場所", "Selected place"));
            try {
                name = (await fetchPoiDetails(event.placeId, language)).displayName || name;
            } catch {
                // 이름을 못 받아도 좌표로 경로는 찾을 수 있다.
            }
            pointsRef.current.destination = position;
            setEnd(name);
            showToast(text(`${name}까지의 경로를 검색합니다.`, `${name}までのルートを検索します。`, `Searching for a route to ${name}.`));
            await search({ endText: name });
            return true;
        }

        if (view !== "focus") return false;
        const name = clickedName(text("지도에서 선택한 장소", "地図で選択した場所", "Selected place on map"));
        const { origin, destination } = pointsRef.current;
        if (!origin || destination) {
            clearResult();
            pointsRef.current = { origin: position, destination: null };
            setStart(name);
            await addStartMarker(position);
            showToast(text("출발지를 선택했습니다. 도착지를 눌러주세요.", "出発地を選択しました。目的地を選択してください。", "Origin selected. Choose a destination."));
            return true;
        }
        pointsRef.current.destination = position;
        setEnd(name);
        showToast(text("도착지를 선택했습니다. 경로를 검색합니다.", "目的地を選択しました。ルートを検索します。", "Destination selected. Searching for a route."));
        await search({ startText: start, endText: name });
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

    // 직접 입력하면 지도에서 고른 좌표 대신 입력한 글자로 찾는다 (POI 선택 중에는 유지).
    const editStart = value => {
        setStart(value);
        if (!picking) pointsRef.current.origin = null;
    };
    const editEnd = value => {
        setEnd(value);
        if (!picking) pointsRef.current.destination = null;
    };

    return {
        view, start, end, mode, picking, busy, result, active,
        setStart: editStart, setEnd: editEnd, setMode, search, showTransit, selectRoute, close, startFromPlace, handleMapClick
    };
}

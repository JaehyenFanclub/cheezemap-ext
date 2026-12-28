import { useEffect, useRef, useState } from "react";
import { useApp } from "../AppContext.jsx";
import { panelPadding } from "../googleMaps.js";
import { durationMillis, minuteText } from "../routes.js";
import { TransitDetails } from "./RoutePanel.jsx";
import { sheetDrag } from "./Modal.jsx";

const addDays = (date, n) => {
    const d = new Date(`${date}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
};
const THEME_STAY = { FAMILY: 90 }; // 서버 TripTheme.stayMinutes와 같다, 나머지는 60
const toMinutes = time => { const [h, m] = String(time).split(":").map(Number); return h * 60 + m; };
// 서버 RouteOptimizer.start와 같은 규칙: "11:00-14:30, 17:00-22:00"에서 stay분 머물 수 있는 가장 이른 시각. 못 찾으면 도착 시각 그대로
const startAt = (hours, reach, stay) => {
    if (!hours?.includes(":")) return reach;
    for (const range of hours.split(", ")) {
        let [open, close] = range.split("-").map(toMinutes);
        if (close <= open) close += 1440;
        const begin = Math.max(reach, open);
        if (begin + stay <= close) return begin;
    }
    return reach;
};
const clock = min => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

// AI 일정 패널: 그날 동선(숙소 → 장소들 → 숙소)을 마커 + 직선으로 잇고, 구간을 누르면 그 구간 출발 시각으로 NAVITIME 경로를 그린다.
export default function SchedulePanel({ schedule, mapRef, map: currentMap, route, onClose }) {
    const { language, t } = useApp();
    const [day, setDay] = useState(0);
    const [collapsed, setCollapsed] = useState(false); // 모바일: 끌어내리면 제목 바만 남는다
    const [stays, setStays] = useState({}); // "일차-placeId" -> 체류 분 (화면에서만 바꾼다)
    const tokenRef = useRef(0);
    const overlaysRef = useRef([]);
    const panelRef = useRef(null);
    const [legs, setLegs] = useState({}); // 구간 index -> 경로 요약 | "loading"
    const [actual, setActual] = useState({}); // "일차-구간" -> 경로를 찾아 확인한 실제 이동 분
    const places = schedule.plan[day] || [];
    const lodging = schedule.lodgingLat != null ? { name: schedule.lodgingName, lat: schedule.lodgingLat, lng: schedule.lodgingLng, lodging: true } : null;
    const stops = lodging && places.length ? [lodging, ...places, lodging] : places;
    const dayLabel = n => (language === "en" ? `${t("schedule.day")} ${n}` : `${n}${t("schedule.day")}`);
    const date = n => addDays(schedule.startDate, n);
    const { close } = route; // useCallback으로 고정된 함수
    const stayOf = p => stays[`${day}-${p.placeId}`] ?? THEME_STAY[schedule.theme] ?? 60;

    const back = schedule.returnMinutes?.[day]; // 마지막 장소 → 숙소 이동 분 (옛 일정엔 없음)
    // 각 지점의 도착/출발 시각(분). 실제 이동 시간을 확인한 구간은 그 값으로 계산한다.
    const travel = i => actual[`${day}-${i}`] ?? (stops[i].lodging ? back : stops[i].travelMinutes ?? 0);
    let now = toMinutes(schedule.departTime);
    const times = stops.map((s, i) => {
        if (s.lodging) return i === 0 ? { leave: now } : { back: travel(i) != null ? now + travel(i) : null };
        const reach = i === 0 ? now : now + travel(i);
        const arrive = startAt(s.openingHours, reach, stayOf(s)); // 문 열기 전이면 열 때까지 대기
        now = arrive + stayOf(s);
        return { reach, arrive, leave: now };
    });

    useEffect(() => {
        setLegs({});
        tokenRef.current++;
        const map = mapRef.current;
        if (!map || !stops.length) return undefined;
        const { maps } = window.google;
        const path = stops.map(({ lat, lng }) => ({ lat, lng }));
        const overlays = overlaysRef.current = [
            ...places.map((p, i) => new maps.Marker({ map, position: { lat: p.lat, lng: p.lng }, label: String(i + 1), title: p.name })),
            ...(lodging ? [new maps.Marker({ map, position: path[0], label: { text: "H", color: "#fff", fontWeight: "900" }, title: lodging.name })] : []),
            new maps.Polyline({ map, path, strokeColor: "#E8A317", strokeWeight: 4, strokeOpacity: 0.9 })
        ];
        const bounds = new maps.LatLngBounds();
        path.forEach(point => bounds.extend(point));
        const pad = panelPadding(map, panelRef.current);
        if (path.length > 1) map.fitBounds(bounds, pad);
        else {
            map.setCenter(path[0]);
            map.setZoom(15);
            map.panBy((pad.right - pad.left) / 2, (pad.bottom - pad.top) / 2);
        }
        return () => {
            tokenRef.current++;
            overlays.forEach(item => item.setMap(null));
            close();
        };
    }, [schedule, day, mapRef, close]); // eslint-disable-line react-hooks/exhaustive-deps

    // 지도가 새로 만들어지면(다크 모드 등) 핀과 선을 옮긴다.
    useEffect(() => { overlaysRef.current.forEach(item => item.setMap(currentMap)); }, [currentMap]);

    const showLeg = async i => {
        const token = tokenRef.current;
        setLegs({ [i]: "loading" }); // 펼친 구간은 하나만
        const [a, b] = [stops[i - 1], stops[i]];
        const result = await route.showTransit({ lat: a.lat, lng: a.lng }, { lat: b.lat, lng: b.lng }, { start: a.name, end: b.name },
            `${date(day)}T${clock(times[i - 1].leave)}:00`, panelPadding(mapRef.current, panelRef.current));
        if (token !== tokenRef.current) return close(); // 그 사이 탭을 바꿨다면 낡은 경로를 지운다
        setLegs({ [i]: result });
        const minutes = Math.round(durationMillis(result) / 60000);
        if (minutes > 0) setActual(prev => ({ ...prev, [`${day}-${i}`]: minutes }));
    };

    return (
        <section ref={panelRef} className={`recommend-panel schedule-panel${collapsed ? " collapsed" : ""}`} onClick={collapsed ? () => setCollapsed(false) : undefined}
            {...sheetDrag(panelRef, !collapsed && (() => setCollapsed(true)), collapsed && (() => setCollapsed(false)))}>
            <div className="schedule-head">
                <div>
                    <small>AI SCHEDULE</small>
                    <h2>{schedule.title}</h2>
                    <p>
                        <span><i className="ti ti-calendar"></i>{schedule.startDate}{schedule.days > 1 && ` ~ ${date(schedule.days - 1)}`}</span>
                        <span><i className="ti ti-clock"></i>{String(schedule.departTime).slice(0, 5)}</span>
                        {lodging && <span><i className="ti ti-bed"></i>{lodging.name}</span>}
                        {schedule.theme && <span className="schedule-theme-badge"><i className="ti ti-sparkles"></i>{t(`schedule.theme.${schedule.theme}`)}</span>}
                    </p>
                </div>
                <button type="button" className="schedule-close" aria-label={t("schedule.close")} onClick={() => { close(); onClose(); }}>
                    <i className="ti ti-x"></i>
                </button>
            </div>
            {schedule.plan.length > 1 && (
                <div className="schedule-days" role="tablist">
                    {schedule.plan.map((_, i) => (
                        <button key={i} type="button" role="tab" aria-selected={i === day} className={i === day ? "active" : ""} onClick={() => setDay(i)}>
                            {dayLabel(i + 1)}
                        </button>
                    ))}
                </div>
            )}
            <ol key={day} className="schedule-timeline">
                {stops.map((s, i) => (
                    <li key={s.lodging ? `lodging-${i}` : s.placeId}>
                        {i > 0 && (
                            <button type="button" className={`schedule-leg${legs[i] ? " active" : ""}`} onClick={() => showLeg(i)}>
                                <i className="ti ti-route"></i>
                                <span>{s.lodging ? (back != null ? minuteText(back, language) : "") : s.travelNote || (s.travelMinutes != null ? minuteText(s.travelMinutes, language) : "")}</span>
                                {legs[i] === "loading" && <em>…</em>}
                                {legs[i] !== "loading" && actual[`${day}-${i}`] && <em>{minuteText(actual[`${day}-${i}`], language)}</em>}
                            </button>
                        )}
                        {i > 0 && legs[i] && legs[i] !== "loading" && <div className="schedule-leg-detail"><TransitDetails route={legs[i]} language={language} /></div>}
                        <div className={`schedule-stop${s.lodging ? " lodging" : ""}`}>
                            <span>{s.lodging ? <i className="ti ti-bed"></i> : places.indexOf(s) + 1}</span>
                            <div>
                                <strong>{s.name}</strong>
                                {times[i].arrive != null && <small>{clock(times[i].arrive)} – {clock(times[i].leave)}</small>}
                                {times[i].arrive > times[i].reach && (
                                    <small className="schedule-wait">{t("schedule.wait").replace("{reach}", clock(times[i].reach)).replace("{open}", clock(times[i].arrive))}</small>
                                )}
                                {times[i].back != null && <small>{clock(times[i].back)}</small>}
                                {!s.lodging && (
                                    <small className={s.openingHours ? "" : "schedule-hours-unknown"}>
                                        {!s.openingHours ? t("schedule.hoursUnknown") : s.openingHours === "휴무" ? t("schedule.closed")
                                            : `${t("schedule.hours")} ${s.openingHours === "24시간" ? t("schedule.allDay") : s.openingHours}`}
                                    </small>
                                )}
                                {s.lodging && i === 0 && <small>{t("schedule.leave")} {clock(times[0].leave)}</small>}
                            </div>
                            {!s.lodging && (
                                <label className="schedule-stay">
                                    {t("schedule.stay")}
                                    <input type="number" min={0} max={600} step={10} value={stayOf(s)}
                                        onChange={e => setStays(prev => ({ ...prev, [`${day}-${s.placeId}`]: Math.max(0, Number(e.target.value) || 0) }))} />
                                </label>
                            )}
                        </div>
                    </li>
                ))}
                {schedule.excluded?.length > 0 && (
                    <li className="schedule-excluded">
                        <strong><i className="ti ti-alert-circle"></i>{t("schedule.excluded")}</strong>
                        {schedule.excluded.map(e => <p key={e.placeId}><b>{e.name}</b> {e.reason}</p>)}
                    </li>
                )}
            </ol>
        </section>
    );
}

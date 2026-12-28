import { useApp } from "../AppContext.jsx";
import {
    LOCALES, TRAVEL_MODES, clockText, distanceText, durationMillis, durationText, maneuverIcon, meterText, minuteText, routeSteps, rt,
    sectionFareText, stationAssist, tollText, transitLineSummary
} from "../routes.js";

// 도보/자동차 단계별 안내.
function StepList({ route, travelMode, names, language }) {
    const steps = routeSteps(route, travelMode);
    if (!steps.length) {
        return (
            <div className="walking-step-empty">
                {travelMode === "WALKING"
                    ? rt(language, "상세 도보 안내가 없습니다.", "詳細な徒歩案内はありません。", "Detailed walking instructions are unavailable.")
                    : rt(language, "상세 자동차 안내가 없습니다.", "詳細な自動車案内はありません。", "Detailed driving instructions are unavailable.")}
            </div>
        );
    }
    const endpoint = name => (
        <div className="walking-step-endpoint">
            <span className="walking-step-dot"></span>
            <strong>{name}</strong>
        </div>
    );
    return (
        <div className="walking-step-details">
            {endpoint(names.start)}
            <div className="walking-step-list">
                {steps.map((step, index) => (
                    <div key={index} className="walking-step-item">
                        <span className="walking-step-icon"><i className={`ti ${maneuverIcon(step.maneuver)}`} aria-hidden="true"></i></span>
                        <div className="walking-step-content">
                            <span className="walking-step-instruction">
                                {step.instruction || rt(language, "계속 이동하세요", "そのまま進んでください", "Continue straight")}
                            </span>
                            {step.distance && <span className="walking-step-distance">{step.distance}</span>}
                        </div>
                    </div>
                ))}
            </div>
            {endpoint(names.end)}
        </div>
    );
}

function Assist({ items }) {
    if (!items.length) return null;
    return (
        <span className="navitime-station-assist-group">
            {items.map(item => (
                <span key={item.type} className={`navitime-station-assist ${item.type}`}>
                    <small>{item.label}</small>
                    <b>{item.text}</b>
                </span>
            ))}
        </span>
    );
}

// 대중교통(NAVITIME) 구간별 안내: 시간, 역, 노선, 플랫폼/출입구, 환승, 운임.
export function TransitDetails({ route, language }) {
    const { sections } = route;
    if (!sections.length) return null;
    const transfers = route.transferCount;
    return (
        <div className="cheese-transit-detail googlelike navitime-refined">
            <div className="navitime-route-head">
                <strong>{clockText(route.fromTime) || "-"}</strong>
                <span>→</span>
                <strong>{clockText(route.toTime) || "-"}</strong>
                <small>{rt(language, `환승 ${transfers}회`, `乗換 ${transfers}回`, `${transfers} transfer${transfers === 1 ? "" : "s"}`)}</small>
            </div>
            <div className="navitime-route-steps">
                {sections.map((section, index) => {
                    const last = index === sections.length - 1;
                    const duration = section.time > 0 ? minuteText(Math.round(section.time), language) : "";
                    const arrival = (
                        <>
                            <span>{clockText(section.toTime)}</span>
                            <strong>{section.toName}</strong>
                        </>
                    );
                    if (section.walk) {
                        return (
                            <div key={index} className="navitime-step walk-step">
                                <div className="navitime-step-time">{clockText(section.fromTime)}</div>
                                <div className="navitime-step-line">
                                    <span className="navitime-step-dot walk"><i className="ti ti-walk"></i></span>
                                    {!last && <span className="navitime-step-connector walk"></span>}
                                </div>
                                <div className="navitime-step-content">
                                    <strong className="navitime-step-place">{section.fromName}</strong>
                                    <div className="navitime-walk-summary">
                                        <i className="ti ti-walk"></i>
                                        <span>{rt(language, "도보", "徒歩", "Walk")}</span>
                                        {duration && <span>{duration}</span>}
                                        {section.distance > 0 && <span>{meterText(section.distance)}</span>}
                                    </div>
                                    <div className="navitime-arrival">{arrival}</div>
                                </div>
                            </div>
                        );
                    }
                    // 입구는 도보에서 탈 때, 출구는 내려서 걸을 때만. 환승 중에는 플랫폼만.
                    const fromRole = index === 0 || sections[index - 1].walk ? "entrance" : "";
                    const toRole = last || sections[index + 1].walk ? "exit" : "";
                    const nextPlatform = stationAssist({ platform: sections[index + 1]?.fromPlatform }, language)[0]?.text;
                    const fare = sectionFareText(section);
                    const color = { "--navitime-line-color": section.color };
                    const icon = /bus|shuttle/i.test(section.move) ? "ti-bus" : /air|plane/i.test(section.move) ? "ti-plane" : "ti-train";
                    return (
                        <div key={index} className="navitime-step transit-step">
                            <div className="navitime-step-time">{clockText(section.fromTime)}</div>
                            <div className="navitime-step-line">
                                <span className="navitime-step-dot transit" style={color}><i className={`ti ${icon}`}></i></span>
                                {!last && <span className="navitime-step-connector transit" style={color}></span>}
                            </div>
                            <div className="navitime-step-content">
                                <div className="navitime-station-row">
                                    <strong>{section.fromName}</strong>
                                    <Assist items={stationAssist({ platform: section.fromPlatform, gateway: section.fromGateway, role: fromRole }, language)} />
                                </div>
                                <div className="navitime-line-card" style={color}>
                                    <span className="navitime-line-swatch"></span>
                                    <div className="navitime-line-main">
                                        <strong>{section.lineName || section.companyName || rt(language, "대중교통", "公共交通", "Transit")}</strong>
                                        {section.destinationName && (
                                            <span>{rt(language, `${section.destinationName} 방면`, `${section.destinationName}方面`, `Toward ${section.destinationName}`)}</span>
                                        )}
                                        {section.companyName && <small>{section.companyName}</small>}
                                    </div>
                                    <div className="navitime-line-meta">
                                        {duration && <span>{duration}</span>}
                                        {fare && <b>{fare}</b>}
                                    </div>
                                </div>
                                <div className="navitime-arrival">
                                    {arrival}
                                    <Assist items={stationAssist({ platform: section.toPlatform, gateway: section.toGateway, role: toRole }, language)} />
                                </div>
                                {section.nextTransit && (
                                    <div className="navitime-transfer-row">
                                        <i className="ti ti-arrows-exchange"></i>
                                        <span>
                                            {nextPlatform
                                                ? rt(language, `환승 · 플랫폼 ${nextPlatform}`, `乗換 · ${nextPlatform}ホーム`, `Transfer · Platform ${nextPlatform}`)
                                                : rt(language, "환승", "乗換", "Transfer")}
                                        </span>
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
            {route.fare && (
                <div className="transit-fare total-only">
                    <span className="transit-fare-label">{rt(language, "총 교통비", "合計運賃", "Total fare")}</span>
                    <strong className="transit-fare-price">{route.fare}</strong>
                </div>
            )}
        </div>
    );
}

function RouteCard({ route, index, result, selected, expanded, onSelect, language }) {
    const { travelMode, startedAt } = result;
    const transit = travelMode === "TRANSIT";
    const names = {
        start: result.start || rt(language, "출발지", "出発地", "Origin"),
        end: result.end || rt(language, "도착지", "目的地", "Destination")
    };
    const clock = date => date.toLocaleTimeString(LOCALES[language], { hour: "2-digit", minute: "2-digit", hour12: false });
    // 한 번 검색한 경로들은 같은 출발 시각을 쓰고 도착 시각만 다르다. 대중교통은 NAVITIME 시각을 쓴다.
    const timeText = transit && route.fromTime && route.toTime
        ? `${clockText(route.fromTime)} → ${clockText(route.toTime)}`
        : `${clock(startedAt)} → ${clock(new Date(startedAt.getTime() + durationMillis(route)))}`;
    const toll = travelMode === "DRIVING" ? tollText(route, language) : "";
    const summary = transit ? transitLineSummary(route) : "";
    const transfers = route.transferCount;

    return (
        <button type="button" className={`route-option simple-route-option${selected ? " active" : ""}${expanded ? " expanded" : ""}`}
            aria-expanded={expanded} onClick={() => onSelect(index)}>
            <div className="route-summary">
                <div className="route-summary-main">
                    <strong>{durationText(route, language)}</strong>
                    <span className="route-recommend-badge">
                        {index === 0 ? rt(language, "추천", "おすすめ", "Recommended") : rt(language, `대안 ${index + 1}`, `候補 ${index + 1}`, `Option ${index + 1}`)}
                    </span>
                </div>
                <span className="route-summary-time">
                    <span className="route-summary-clock">{timeText}</span>
                    <b>·</b>
                    <span>{distanceText(route)}</span>
                    {transit && (
                        <>
                            <b>·</b>
                            <span>{rt(language, `환승 ${transfers}회`, `乗換 ${transfers}回`, `${transfers} transfer${transfers === 1 ? "" : "s"}`)}</span>
                        </>
                    )}
                </span>
            </div>
            <div className="route-line">
                <span className="route-mode-icon">
                    <i className={`ti ${TRAVEL_MODES.find(([mode]) => mode === travelMode)[1]}`} aria-hidden="true"></i>
                </span>
                <div className="route-line-chips">
                    <span className="route-line-primary">
                        {travelMode === "DRIVING" ? rt(language, "자동차 경로", "自動車ルート", "Driving route") : `${names.start} → ${names.end}`}
                    </span>
                    {summary && <small className="route-line-secondary">{summary}</small>}
                </div>
                <i className="ti ti-chevron-down simple-route-chevron" aria-hidden="true"></i>
            </div>
            <div className="simple-route-details">
                {transit
                    ? <TransitDetails route={route} language={language} />
                    : <StepList route={route} travelMode={travelMode} names={names} language={language} />}
                {toll && (
                    <div className="driving-toll">
                        <span className="driving-toll-label">{rt(language, "통행료", "通行料金", "Toll")}</span>
                        <strong className="driving-toll-price">{toll}</strong>
                    </div>
                )}
            </div>
        </button>
    );
}

// 장소 상세 아래의 길찾기 패널 (예전 #routePanel 마크업 그대로).
export default function RoutePanel({ route, onExit }) {
    const { language, t } = useApp();
    const { result, active } = route;

    const back = () => {
        route.close();
        document.querySelectorAll(".place-side-panel, .place-side-panel .place-content").forEach(el => el.scrollTo({ top: 0, behavior: "smooth" }));
    };

    const searchOnEnter = event => {
        if (event.key === "Enter") {
            event.preventDefault();
            route.search();
        }
    };

    return (
        <section className={`route-panel place-route-panel${route.view ? " show" : ""}`} id="routePanel">
            <div className="panel-header">
                <div>
                    <small>ROUTE</small>
                    <h2>{t("route.title")}</h2>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                <button type="button" className="close-panel route-back-button" aria-label={t("route.back")} onClick={back}>
                    <i className="ti ti-arrow-left" aria-hidden="true"></i>
                    <span>{t("route.back")}</span>
                </button>
                <button type="button" className="close-panel route-back-button" aria-label={t("schedule.close")} onClick={() => { route.close(); onExit(); }}>
                    <i className="ti ti-x" aria-hidden="true"></i>
                </button>
                </div>
            </div>

            <label htmlFor="startPoint">
                <span>{t("route.start")}</span>
                <input type="text" id="startPoint" value={route.start} onKeyDown={searchOnEnter}
                    placeholder={rt(language, "출발지를 입력하세요", "出発地を入力してください", "Enter a start point")}
                    onChange={event => route.setStart(event.target.value)} />
            </label>
            <label htmlFor="endPoint">
                <span>{t("route.end")}</span>
                <input type="text" id="endPoint" value={route.end}
                    placeholder={t("route.endPlaceholder")}
                    onChange={event => route.setEnd(event.target.value)} onKeyDown={searchOnEnter} />
            </label>

            <div className="transport-tabs">
                {TRAVEL_MODES.map(([mode, icon, label]) => (
                    <button key={mode} type="button" className={route.mode === mode ? "active" : ""} data-transport={mode.toLowerCase()} onClick={() => route.setMode(mode)}>
                        <i className={`ti ${icon}`}></i>
                        <span>{t(label)}</span>
                    </button>
                ))}
            </div>

            <button type="button" className="primary-button" id="findRouteButton" disabled={route.busy} onClick={() => route.search()}>
                {route.busy ? rt(language, "경로 검색 중...", "ルート検索中...", "Searching route...") : t("route.search")}
            </button>

            <div className={`route-result${result ? " show" : ""}`} id="routeResult">
                {result
                    ? result.routes.map((item, index) => (
                        <RouteCard key={index} route={item} index={index} result={result} language={language}
                            selected={active.index === index} expanded={active.index === index && active.expanded} onSelect={route.selectRoute} />
                    ))
                    : <p className="route-empty-message">{rt(language, "출발지를 입력하거나 지도에서 눌러주세요.",
                        "出発地を入力するか、地図で選択してください。", "Enter a start point or choose it on the map.")}</p>}
            </div>
        </section>
    );
}

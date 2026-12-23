import { useEffect, useState } from "react";
import { useApp } from "../AppContext.jsx";
import Modal from "./Modal.jsx";
import { loadGroups } from "../groups.js";
import { suggestSchedule } from "../schedules.js";
import { TOKYO_STATION, searchBestPlace, searchPlaces, toLatLng } from "../googlePlaces.js";

const today = () => new Date().toLocaleDateString("sv"); // YYYY-MM-DD (로컬 날짜)
const INIT = { groupId: "", startDate: today(), days: 1, departTime: "09:00", includeExtra: false, lodging: "", title: "", theme: "" };
const THEMES = { FAMILY: "ti-friends", COUPLE: "ti-heart", FRIENDS: "ti-users", SOLO: "ti-user" }; // 서버 TripTheme과 같은 값

// 그룹 장소로 AI 일정 제안 받기. 성공하면 onResult(상세)로 넘기고 닫는다.
export default function ScheduleModal({ onResult }) {
    const { t, language, modal, closeModal, showToast } = useApp();
    const [groups, setGroups] = useState(null);
    const [form, setForm] = useState(INIT);
    const [busy, setBusy] = useState(false);
    const [hotels, setHotels] = useState(null); // 숙소 검색 결과 | "loading"
    const [hotel, setHotel] = useState(null); // 목록에서 고른 숙소
    const set = key => event => setForm(prev => ({ ...prev, [key]: event.target.type === "checkbox" ? event.target.checked : event.target.value }));

    useEffect(() => {
        if (modal !== "schedule") return;
        setGroups(null);
        setHotels(null);
        setHotel(null);
        // shortcut: 장소 상세까지 받는 loadGroups 재사용 (이름만 필요). 느리면 /group/my + /group/{id}로 줄인다.
        loadGroups().then(list => {
            setGroups(list);
            setForm({ ...INIT, startDate: today(), groupId: list[0]?.groupId ?? "" });
        }).catch(error => { setGroups([]); showToast(error.message); });
    }, [modal]); // eslint-disable-line react-hooks/exhaustive-deps

    const searchHotels = async () => {
        const q = form.lodging.trim();
        if (!q) return;
        setHotels("loading");
        try {
            const found = await searchPlaces(q, TOKYO_STATION, language, ["id", "displayName", "formattedAddress", "location"], 6);
            setHotels(found.filter(p => p.id && p.location));
        } catch (error) {
            console.warn("숙소 검색 실패:", error);
            setHotels([]);
        }
    };

    const submit = async event => {
        event.preventDefault();
        setBusy(true);
        try {
            const name = form.lodging.trim();
            // 목록에서 안 골랐으면 입력한 이름으로 가장 그럴듯한 곳을 쓴다
            const picked = hotel || (name ? await searchBestPlace(name, TOKYO_STATION, language) : null);
            if (name && !picked?.position) throw new Error(t("schedule.lodgingNotFound"));
            const lodging = picked ? { lodgingName: picked.name, lodgingLat: picked.position.lat, lodgingLng: picked.position.lng } : {};
            const detail = await suggestSchedule({ ...form, ...lodging, groupId: Number(form.groupId), days: Number(form.days), theme: form.theme || null, language });
            onResult(detail);
            closeModal();
        } catch (error) {
            // Gemini 과부하(503)·사용량 초과(429)는 원문 대신 다시 시도하라는 안내
            showToast(/HTTP (429|5\d\d)/.test(error.message) ? t("schedule.busy") : error.message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal draft name="schedule" className="shared-group-modal schedule-modal" labelledBy="scheduleTitle">
            <span className="group-eyebrow">AI SCHEDULE</span>
            <h2 id="scheduleTitle">{t("schedule.title")}</h2>
            {groups && !groups.length ? <p>{t("schedule.noGroup")}</p> : (
                <form onSubmit={submit}>
                    <label>{t("schedule.name")}<input type="text" maxLength={100} placeholder={t("schedule.nameHint")} value={form.title} onChange={set("title")} /></label>
                    <div className="schedule-themes" role="radiogroup" aria-label={t("schedule.theme")}>
                        <span>{t("schedule.theme")}</span>
                        <div>
                            {Object.entries(THEMES).map(([key, icon]) => (
                                <button key={key} type="button" role="radio" aria-checked={form.theme === key} className={form.theme === key ? "active" : ""}
                                    onClick={() => setForm(prev => ({ ...prev, theme: prev.theme === key ? "" : key }))}>
                                    <i className={`ti ${icon}`}></i>{t(`schedule.theme.${key}`)}
                                </button>
                            ))}
                        </div>
                        {form.theme && <p className="schedule-theme-desc" aria-live="polite">{t(`schedule.themeDesc.${form.theme}`)}</p>}
                    </div>
                    <label>{t("schedule.group")}
                        <select value={form.groupId} onChange={set("groupId")} required disabled={!groups || busy}>
                            {groups?.map(g => <option key={g.groupId} value={g.groupId}>{g.groupName}</option>)}
                        </select>
                    </label>
                    <div className="schedule-row">
                        <label>{t("schedule.startDate")}<input type="date" required value={form.startDate} onChange={set("startDate")} /></label>
                        <label>{t("schedule.days")}
                            <select value={form.days} onChange={set("days")}>{[1, 2, 3, 4, 5, 6, 7].map(n => <option key={n} value={n}>{n}</option>)}</select>
                        </label>
                    </div>
                    <label>{t("schedule.departTime")}<input type="time" required value={form.departTime} onChange={set("departTime")} /></label>
                    <label>{t("schedule.lodging")}
                        <div className="group-picker-search-bar">
                            <i className="ti ti-search"></i>
                            <input type="search" maxLength={80} autoComplete="off" placeholder={t("schedule.lodgingHint")} value={form.lodging}
                                onChange={e => { set("lodging")(e); setHotel(null); }}
                                onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); searchHotels(); } }} />
                            <button type="button" onClick={searchHotels}>{t("search.button")}</button>
                        </div>
                    </label>
                    {hotels && (
                        <div className="group-picker-search-results schedule-hotels">
                            {hotels === "loading" ? <div className="group-picker-search-empty"><i className="ti ti-loader-2"></i></div>
                                : !hotels.length ? <div className="group-picker-search-empty">{t("schedule.lodgingNotFound")}</div>
                                : hotels.map(p => (
                                    <button key={p.id} type="button" className={hotel?.id === p.id ? "active" : ""}
                                        onClick={() => { setHotel({ id: p.id, name: p.displayName, position: toLatLng(p.location) }); setForm(prev => ({ ...prev, lodging: p.displayName })); }}>
                                        <strong>{p.displayName}</strong>
                                        <small>{p.formattedAddress}</small>
                                    </button>
                                ))}
                        </div>
                    )}
                    <label className="schedule-check settings-toggle-row">
                        <span><i className="ti ti-sparkles"></i> {t("schedule.includeExtra")}</span>
                        <input type="checkbox" checked={form.includeExtra} onChange={set("includeExtra")} />
                        <span className="settings-switch" aria-hidden="true"></span>
                    </label>
                    <button type="submit" className="primary-button shared-group-submit" disabled={busy || !groups}>
                        {busy ? t("schedule.loading") : t("schedule.submit")}
                    </button>
                </form>
            )}
        </Modal>
    );
}

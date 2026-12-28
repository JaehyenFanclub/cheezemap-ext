import { useCallback, useEffect, useState } from "react";
import { useApp } from "../AppContext.jsx";
import { useAuth } from "../AuthContext.jsx";
import Modal from "./Modal.jsx";
import { copyText } from "./ShareSheet.jsx";
import { categoryLabel, getAutoPlace, poiCategoryLabel, searchPlaces } from "../googlePlaces.js";
import { groupText, useGroupText } from "../groupText.js";
import {
    addGroupPlace, categoryPreset, cloneGroup, deleteGroup, formatGroupDate, groupDateNow, groupDateToInput, groupShareUrl,
    inputToGroupDate, loadGroups, saveGroup, sharedGroupId, syncGroupPlaces
} from "../groups.js";

// 그룹 관리(예전 groups.js). 문구는 groupText.js에 있다.

const rowItem = (placeId, row, language) => ({
    key: `place:${placeId}`, placeId,
    name: row?.placeName || `${groupText(language).place} #${placeId}`, category: categoryLabel(row?.placeCategory, language), address: row?.placeAddress || ""
});

// 지금 열린 장소 → 그룹 저장 화면에 쓸 정보.
function placeView(place, language) {
    const text = groupText(language);
    const poi = place?.poi;
    const auto = place?.autoPlace;
    const label = poiCategoryLabel(poi, language, place?.forceTransport);
    const preset = categoryPreset(label, poi?.primaryType, auto?.placeCategory);
    const avg = Number(auto?.avgRating);
    const rating = avg > 0 ? avg : Number(poi?.rating);
    const reviewCount = Number(auto?.reviewCount);
    const info = [];
    const address = poi?.formattedAddress || auto?.placeAddress || "";
    if (address) info.push({ icon: "ti-map-pin", label: text.address, value: address, wide: true });
    const ratingText = [rating > 0 ? `★ ${rating.toFixed(1)}` : "", reviewCount > 0 ? text.reviews(reviewCount.toLocaleString()) : ""].filter(Boolean).join(" · ");
    if (ratingText) info.push({ icon: "ti-star", label: text.rating, value: ratingText });
    info.push({ icon: preset.icon, label: text.category, value: label });
    return {
        name: place?.name || text.place, preset, label, info, googlePlaceId: place?.googlePlaceId || "",
        placeId: Number(auto?.placeId) > 0 ? Number(auto.placeId) : null,
        rating: rating > 0 ? rating.toFixed(1) : "", reviews: reviewCount > 0 ? text.reviews(reviewCount.toLocaleString()) : ""
    };
}

// Google 장소는 저장할 때 우리 DB 장소로 연결한다 (없으면 서버가 만든다).
const resolvePlaceId = async item => item.placeId || Number((await getAutoPlace(item.googlePlaceId)).placeId);

function PlaceOption({ item, checked, onToggle, className = "" }) {
    const text = useGroupText();
    return (
        <label className={`group-place-option ${className}${checked ? " selected" : ""}`}>
            <input type="checkbox" name="groupPlace" checked={checked} onChange={() => onToggle(item)} />
            <span className="group-place-check"><i className="ti ti-check"></i></span>
            <span className="group-picker-place-copy">
                <strong>{item.name}</strong>
                <small>{item.category || text.place}{item.address ? ` · ${item.address}` : ""}</small>
            </span>
        </label>
    );
}

function InfoGrid({ items, itemClass, iconWrap }) {
    return items.map(item => (
        <div key={item.label} className={`${itemClass}${item.wide ? " wide" : ""}`}>
            {iconWrap ? <span className={`${itemClass}-icon`}><i className={`ti ${item.icon}`}></i></span> : <i className={`ti ${item.icon}`}></i>}
            {iconWrap
                ? <span className={`${itemClass}-copy`}><small>{item.label}</small><strong>{item.value}</strong></span>
                : <div><small>{item.label}</small><strong>{item.value}</strong></div>}
        </div>
    ));
}

// 장소 선택: 지금 그룹 장소 / 다른 그룹에서 가져오기(팝업) / Google 검색.
function PlacePicker({ groups, editing, selected, onToggle, results, onSearch }) {
    const { language } = useApp();
    const text = groupText(language);
    const [query, setQuery] = useState("");
    const [popup, setPopup] = useState(null);
    const has = item => selected.has(item.key);
    const others = groups.filter(group => group.groupId !== editing?.groupId);

    const search = () => onSearch(query.trim());

    return (
        <div className="group-picker">
            {editing && (
                <section className="group-picker-section group-picker-current-section">
                    <div className="group-picker-section-heading">
                        <div>
                            <strong>{text.current}</strong>
                            <small>{text.currentHint}</small>
                        </div>
                        <span className="group-picker-current-count">{text.count(editing.places.length)}</span>
                    </div>
                    <div className="group-picker-current-places">
                        {editing.places.length
                            ? editing.places.map(({ placeId, row }) => {
                                const item = rowItem(placeId, row, language);
                                return <PlaceOption key={item.key} item={item} checked={has(item)} onToggle={onToggle} className="group-picker-current-place" />;
                            })
                            : <div className="group-picker-current-empty">{text.currentEmpty}</div>}
                    </div>
                </section>
            )}

            <section className="group-picker-section">
                <div className="group-picker-section-heading"><div><strong>{text.fromGroups}</strong></div></div>
                <div className="group-picker-existing-groups">
                    {others.length ? others.map(group => (
                        <button key={group.groupId} type="button" className="group-picker-existing-group" onClick={() => setPopup(group)}>
                            <span className="group-picker-existing-group-icon"><i className="ti ti-users-group"></i></span>
                            <span className="group-picker-existing-group-copy">
                                <strong>{group.groupName}</strong>
                                <small>{text.count(group.places.length)}</small>
                            </span>
                            <i className="ti ti-chevron-right group-picker-chevron"></i>
                        </button>
                    )) : <div className="group-picker-empty-groups">{text.noGroups}</div>}
                </div>
            </section>

            <section className="group-picker-section">
                <div className="group-picker-section-heading"><div><strong>{text.searchTitle}</strong></div></div>
                <div className="group-picker-search-bar">
                    <i className="ti ti-search"></i>
                    <input type="search" placeholder={text.searchHint} autoComplete="off" value={query}
                        onChange={event => setQuery(event.target.value)}
                        onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); search(); } }} />
                    <button type="button" onClick={search}>{text.search}</button>
                </div>
                <div className="group-picker-search-results">
                    {results.status === "loading" && <div className="group-picker-search-empty"><i className="ti ti-loader-2"></i>{text.searching}</div>}
                    {results.status === "error" && <div className="group-picker-search-empty error">{results.message}</div>}
                    {results.status === "done" && !results.items.length && <div className="group-picker-search-empty">{text.noResult}</div>}
                    {results.items.map(item => (
                        <PlaceOption key={item.key} item={item} checked={has(item)} onToggle={onToggle} className="group-picker-search-option" />
                    ))}
                </div>
            </section>

            <div className="group-picker-place-modal-backdrop" hidden={!popup} onClick={event => event.target === event.currentTarget && setPopup(null)}>
                {popup && (
                    <div className="group-picker-place-modal" role="dialog" aria-modal="true" aria-labelledby="groupPickerPlaceModalTitle">
                        <button type="button" className="group-picker-place-modal-close" aria-label={text.close} onClick={() => setPopup(null)}>×</button>
                        <div className="group-picker-place-modal-heading">
                            <span className="group-eyebrow">GROUP PLACES</span>
                            <h3 id="groupPickerPlaceModalTitle">{text.placesOf(popup.groupName)}</h3>
                            <p>{text.count(popup.places.length)}</p>
                        </div>
                        <div className="group-picker-place-modal-list">
                            {popup.places.length ? popup.places.map(({ placeId, row }) => {
                                const item = rowItem(placeId, row, language);
                                return <PlaceOption key={item.key} item={item} checked={has(item)} onToggle={onToggle} className="group-picker-existing-place" />;
                            }) : <div className="group-picker-empty-groups">{text.noPlaces}</div>}
                        </div>
                        <div className="group-picker-place-modal-actions">
                            <button type="button" className="primary-button" id="groupPickerPlaceModalDone" onClick={() => setPopup(null)}>{text.pickDone}</button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

const NO_RESULTS = { status: "idle", items: [], message: "" };

// 그룹 만들기/수정. locked: 장소 상세 → 그룹 저장 → 새 그룹 만들기로 들어오면 그 장소 하나로 고정.
function GroupFormModal({ groups, editor, onSaved, mapRef }) {
    const { language, showToast, modal, closeModal } = useApp();
    const text = groupText(language);
    const open = modal === "groupForm";
    const editing = editor?.group || null;
    const locked = editor?.locked || null;
    const [name, setName] = useState("");
    const [date, setDate] = useState("");
    const [memo, setMemo] = useState("");
    const [selected, setSelected] = useState(new Map());
    const [results, setResults] = useState(NO_RESULTS);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (!open) return;
        setName(editing?.groupName || "");
        setDate(groupDateToInput(editing?.groupDate || groupDateNow()));
        setMemo(editing?.groupMemo || "");
        setResults(NO_RESULTS);
        const initial = editing ? editing.places.map(({ placeId, row }) => rowItem(placeId, row, language)) : [];
        setSelected(new Map(initial.map(item => [item.key, item])));
    }, [open, editing, language]);

    const toggle = useCallback(item => setSelected(prev => {
        const next = new Map(prev);
        if (next.has(item.key)) next.delete(item.key);
        else next.set(item.key, item);
        return next;
    }), []);

    const search = async query => {
        if (!query) return setResults(NO_RESULTS);
        setResults({ ...NO_RESULTS, status: "loading" });
        try {
            const center = mapRef.current?.getCenter()?.toJSON() || null;
            const found = await searchPlaces(query, center, language, ["id", "displayName", "formattedAddress", "primaryTypeDisplayName"], 10);
            setResults({
                status: "done", message: "",
                items: found.filter(p => p.id).map(p => ({
                    key: `google:${p.id}`, googlePlaceId: p.id, name: p.displayName || text.place,
                    category: p.primaryTypeDisplayName || "", address: p.formattedAddress || ""
                }))
            });
        } catch (error) {
            console.warn("그룹 장소 검색 실패:", error);
            setResults({ status: "error", items: [], message: text.searchFailed });
        }
    };

    const submit = async event => {
        event.preventDefault();
        const groupName = name.trim();
        if (!groupName) return showToast(text.nameRequired);
        setBusy(true);
        let done = editing ? text.edited : text.created;
        try {
            // 그룹을 먼저 저장한다. 장소 연결이 실패해도 그룹은 남는다 (예전과 같음).
            const created = await saveGroup(editing?.groupId, {
                groupName, groupMemo: memo.trim(), groupDate: inputToGroupDate(date)
            });
            const groupId = editing?.groupId || Number(created?.groupId);
            if (!groupId) throw new Error(text.noGroupId);
            try {
                const picked = locked ? [locked] : [...selected.values()];
                const ids = await Promise.all(picked.map(resolvePlaceId));
                // 불러오지 못한 기존 장소는 사용자가 지운 게 아니므로 그대로 둔다.
                const loaded = new Set(editing?.places.map(p => p.placeId) || []);
                const unresolved = (editing?.placeIds || []).filter(id => !loaded.has(id));
                await syncGroupPlaces(groupId, editing?.placeIds || [], [...new Set([...ids, ...unresolved])]);
                if (locked?.memo.trim()) await addGroupPlace(groupId, ids[0], locked.memo.trim());
            } catch (placeError) {
                console.error("그룹 장소 연결 실패:", placeError);
                done = editing ? text.editedPartly : text.createdPartly;
            }
            await onSaved(groupId);
            showToast(done);
        } catch (error) {
            console.error("그룹 저장 실패:", error);
            showToast(error?.message || text.saveFailed);
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal draft name="groupForm" className={`group-form-modal${results.items.length ? " has-search-results" : ""}`} labelledBy="groupFormTitle">
            <div className="group-form-heading">
                <span className="group-eyebrow">GROUP EDITOR</span>
                <h2 id="groupFormTitle">{editing ? text.editTitle : text.createTitle}</h2>
                <p>{text.formHint}</p>
            </div>
            <form id="groupForm" onSubmit={submit}>
                <label>
                    {text.name} <em>*</em>
                    <input type="text" id="groupName" maxLength={30} placeholder={text.nameHint} required value={name} onChange={event => setName(event.target.value)} />
                </label>
                <label>
                    {text.date} <em>*</em>
                    <input type="datetime-local" required value={date} onChange={event => setDate(event.target.value)} />
                </label>
                <label>
                    {text.memo}
                    <textarea id="groupMemo" rows={3} maxLength={120} placeholder={text.memoHint} value={memo} onChange={event => setMemo(event.target.value)}></textarea>
                </label>
                <fieldset className="group-place-fieldset">
                    <legend>{text.pickPlaces}</legend>
                    <div className={`group-place-options${locked ? " group-place-options--single" : ""}`}>
                        {open && (locked ? (
                            <div className="group-create-selected-place">
                                <div className="group-create-place-hero">
                                    <span className={`group-create-place-icon category-${locked.preset.key}`}><i className={`ti ${locked.preset.icon}`}></i></span>
                                    <div className="group-create-place-copy">
                                        <span className="group-create-place-category">{locked.label}</span>
                                        <strong>{locked.name}</strong>
                                    </div>
                                </div>
                                <div className="group-create-place-details">
                                    <InfoGrid items={locked.info} itemClass="group-create-place-detail" iconWrap />
                                </div>
                            </div>
                        ) : (
                            <PlacePicker groups={groups || []} editing={editing} selected={selected} onToggle={toggle} results={results} onSearch={search} />
                        ))}
                    </div>
                </fieldset>
                <div className="group-form-actions">
                    <button type="button" className="secondary-button" onClick={closeModal}>{text.cancel}</button>
                    <button type="submit" className="primary-button" disabled={busy}>{text.save}</button>
                </div>
            </form>
        </Modal>
    );
}

// 장소 상세 → 그룹 저장: 1단계 장소 확인 + 메모, 2단계 그룹 선택.
function GroupSaveModal({ target, groups, reloadGroups, onCreateGroup, onSaved }) {
    const { language, showToast, modal, closeModal } = useApp();
    const text = groupText(language);
    const open = modal === "groupSave";
    const [step, setStep] = useState("place");
    const [memo, setMemo] = useState("");
    const [groupId, setGroupId] = useState(null);
    const [loadError, setLoadError] = useState("");
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (!open) return;
        setStep("place");
        setMemo("");
        setGroupId(null);
    }, [open, target]);

    const next = async () => {
        setStep("group");
        setLoadError("");
        try {
            const list = await reloadGroups();
            setGroupId(id => (list.some(g => g.groupId === id) ? id : list[0]?.groupId ?? null));
        } catch (error) {
            setLoadError(error.message);
        }
    };

    const confirm = async () => {
        if (!groupId || !target) return showToast(text.pickGroup);
        setBusy(true);
        try {
            const placeId = await resolvePlaceId(target);
            if (!(placeId > 0)) throw new Error(text.linkFailed);
            const already = groups?.find(g => g.groupId === groupId)?.placeIds.includes(placeId);
            const cleaned = memo.trim();
            if (!already || cleaned) await addGroupPlace(groupId, placeId, cleaned);
            await onSaved(groupId);
            showToast(!already ? text.placeSaved : cleaned ? text.memoUpdated : text.alreadySaved);
        } catch (error) {
            console.error("그룹 장소 저장 실패:", error);
            showToast(error?.message || text.placeSaveFailed);
        } finally {
            setBusy(false);
        }
    };

    const mini = target && (
        <>
            <span className="group-save-mini-icon" data-category={target.preset.key}><i className={`ti ${target.preset.icon}`}></i></span>
            <div><small>{target.label}</small><strong>{target.name}</strong></div>
        </>
    );

    return (
        <Modal draft name="groupSave" className="group-place-save-modal" labelledBy="groupPlaceSaveTitle">
            <section className={`group-save-step${step === "place" ? " active" : ""}`} hidden={step !== "place"}>
                <header className="group-save-heading">
                    <span className="group-eyebrow">SAVE TO GROUP</span>
                    <h2 id="groupPlaceSaveTitle">{text.saveTitle}</h2>
                    <p>{text.saveHint}</p>
                </header>
                {target && (
                    <>
                        <article className="group-save-place-preview">
                            <div className="group-save-place-icon" data-category={target.preset.key} aria-hidden="true"><i className={`ti ${target.preset.icon}`}></i></div>
                            <div className="group-save-place-copy">
                                <span className="group-save-category">{target.label}</span>
                                <h3>{target.name}</h3>
                                <div className="group-save-place-meta">
                                    {target.rating && <span><i className="ti ti-star-filled"></i>{target.rating}</span>}
                                    {target.reviews && <span>{target.reviews}</span>}
                                </div>
                            </div>
                        </article>
                        <div className="group-save-info-grid"><InfoGrid items={target.info} itemClass="group-save-info-item" /></div>
                    </>
                )}
                <label className="group-save-memo-field">
                    <span>{text.placeMemo}</span>
                    <textarea maxLength={200} rows={4} placeholder={text.placeMemoHint} value={memo} onChange={event => setMemo(event.target.value)}></textarea>
                    <small><span>{memo.length}</span>/200</small>
                </label>
                <div className="group-save-footer">
                    <button type="button" className="group-save-secondary" onClick={closeModal}>{text.cancel}</button>
                    <button type="button" className="group-save-primary" onClick={next}>{text.next} <i className="ti ti-arrow-right"></i></button>
                </div>
            </section>

            <section className={`group-save-step${step === "group" ? " active" : ""}`} hidden={step !== "group"}>
                <header className="group-save-heading group-save-heading-row">
                    <button type="button" className="group-save-back" aria-label={text.back} onClick={() => setStep("place")}><i className="ti ti-arrow-left"></i></button>
                    <div>
                        <span className="group-eyebrow">MY GROUP</span>
                        <h2>{text.toGroupTitle}</h2>
                        <p>{text.toGroupHint}</p>
                    </div>
                </header>
                <div className="group-save-selected-place">{mini}</div>
                <div className="group-save-group-toolbar">
                    <strong>{text.mine}</strong>
                    <button type="button" onClick={() => onCreateGroup({ ...target, memo })}><i className="ti ti-plus"></i> {text.createTitle}</button>
                </div>
                <div className="group-save-group-list">
                    {loadError ? (
                        <div className="group-save-empty"><i className="ti ti-alert-circle"></i><strong>{text.loadFailed}</strong><p>{loadError}</p></div>
                    ) : !groups ? (
                        <div className="group-save-loading">{text.loading}</div>
                    ) : !groups.length ? (
                        <div className="group-save-empty"><i className="ti ti-users-group"></i><strong>{text.empty}</strong><p>{text.emptyHint}</p></div>
                    ) : groups.map(group => (
                        <label key={group.groupId} className={`group-save-group-option${group.groupId === groupId ? " active" : ""}`}>
                            <input type="radio" name="groupSaveTarget" checked={group.groupId === groupId} onChange={() => setGroupId(group.groupId)} />
                            <span className="group-save-radio"><i className="ti ti-check"></i></span>
                            <span className="group-save-group-icon"><i className="ti ti-users-group"></i></span>
                            <span className="group-save-group-copy">
                                <strong>{group.groupName}</strong>
                                <small>{formatGroupDate(group.groupDate, language)} · {text.count(group.placeIds.length)}</small>
                            </span>
                        </label>
                    ))}
                </div>
                <div className="group-save-footer">
                    <button type="button" className="group-save-secondary" onClick={() => setStep("place")}>{text.back}</button>
                    <button type="button" className="group-save-primary" disabled={!groupId || busy} onClick={confirm}>
                        {busy ? <><span className="group-save-button-spinner"></span> {text.saving}</> : text.saveToPicked}
                    </button>
                </div>
            </section>
        </Modal>
    );
}

// 공유받은 링크(?sharedGroup=ID)를 내 그룹으로 복제한다. 비워 둔 칸은 서버가 원본 값을 쓴다.
const SHARED_GROUP_KEY = "cheeseMapSharedGroup"; // 로그인/가입하는 동안 받은 링크를 이 탭에 보관

function SharedGroupModal({ onSaved }) {
    const { showToast, modal } = useApp();
    const text = useGroupText();
    const [form, setForm] = useState({ url: "", name: "", date: "", memo: "" });
    const set = key => event => setForm(prev => ({ ...prev, [key]: event.target.value }));

    useEffect(() => {
        if (modal !== "sharedGroup") return;
        setForm({ url: sessionStorage.getItem(SHARED_GROUP_KEY) || "", name: "", date: "", memo: "" });
        sessionStorage.removeItem(SHARED_GROUP_KEY);
    }, [modal]);

    const submit = async event => {
        event.preventDefault();
        const id = sharedGroupId(form.url.trim());
        if (!id) return showToast(text.badLink);
        try {
            await cloneGroup(id, { groupDate: form.date ? inputToGroupDate(form.date) : null, groupMemo: form.memo.trim(), groupName: form.name.trim() });
            await onSaved(null);
            showToast(text.cloned);
        } catch (error) {
            showToast(error.message);
        }
    };

    return (
        <Modal draft name="sharedGroup" className="shared-group-modal" labelledBy="sharedGroupTitle">
            <span className="group-eyebrow">SHARED GROUP</span>
            <h2 id="sharedGroupTitle">{text.sharedTitle}</h2>
            <p className="shared-group-description">{text.sharedHint}</p>
            <form onSubmit={submit}>
                <label>{text.link} <em>*</em><input type="url" placeholder="https://example.com/?sharedGroup=1" required value={form.url} onChange={set("url")} /></label>
                <label>{text.newName}<input type="text" maxLength={30} placeholder={text.keepName} value={form.name} onChange={set("name")} /></label>
                <label>{text.newDate}<input type="datetime-local" value={form.date} onChange={set("date")} /></label>
                <label>{text.newMemo}<textarea rows={3} maxLength={120} placeholder={text.keepMemo} value={form.memo} onChange={set("memo")}></textarea></label>
                <button type="submit" className="primary-button shared-group-submit">{text.saveShared}</button>
            </form>
        </Modal>
    );
}

function EmptyDetail({ title }) {
    const text = useGroupText();
    return (
        <div className="group-empty-state">
            <div className="group-empty-icon"><i className="ti ti-users-group"></i></div>
            <strong>{title || text.start}</strong>
            <p>{text.startHint}</p>
        </div>
    );
}

// 그룹 모달 4개(목록, 만들기/수정, 공유받은 그룹, 장소 → 그룹 저장)와 그 사이에서 공유하는 그룹 목록.
export default function GroupModals({ place, mapRef, onShowPlace }) {
    const { language, showToast, modal, openModal, closeModal, loaded } = useApp();
    const { user, requireLogin } = useAuth();
    const text = groupText(language);
    const [groups, setGroups] = useState(null);
    const [error, setError] = useState("");
    const [selectedId, setSelectedId] = useState(null);
    const [editor, setEditor] = useState(null);
    const [saveTarget, setSaveTarget] = useState(null);

    const reloadGroups = useCallback(async () => {
        setError("");
        try {
            const list = await loadGroups();
            setGroups(list);
            setSelectedId(id => (list.some(g => g.groupId === id) ? id : list[0]?.groupId ?? null));
            return list;
        } catch (err) {
            setError(err.message);
            throw err;
        }
    }, []);

    // 공유 링크로 들어오면 링크를 보관하고 로그인부터 받는다.
    useEffect(() => {
        const url = new URL(window.location.href);
        if (sharedGroupId(url)) {
            sessionStorage.setItem(SHARED_GROUP_KEY, url);
            url.searchParams.delete("sharedGroup");
            history.replaceState(history.state, "", url);
        }
        if (loaded && sessionStorage.getItem(SHARED_GROUP_KEY)) requireLogin(text.sharedLogin);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [loaded]);

    // 로그인돼 있고 다른 창이 없으면 보관한 링크로 저장 창을 연다.
    useEffect(() => {
        if (loaded && user && !modal && sessionStorage.getItem(SHARED_GROUP_KEY)) openModal("sharedGroup");
    }, [loaded, user, modal, openModal]);

    // 그룹 목록을 열 때마다 서버에서 다시 받는다.
    useEffect(() => {
        if (modal === "group" && user) reloadGroups().catch(() => {});
    }, [modal, user, reloadGroups]);

    // 장소 → 그룹 저장 창을 열 때 지금 장소를 붙잡아 둔다.
    useEffect(() => {
        if (modal === "groupSave") setSaveTarget(placeView(place, language));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [modal]);

    // 저장 후에는 그룹 목록으로 돌아가 방금 그룹을 보여 준다.
    const afterSave = useCallback(async groupId => {
        openModal("group");
        await reloadGroups().catch(() => {});
        if (groupId) setSelectedId(groupId);
    }, [openModal, reloadGroups]);

    const openEditor = async group => {
        setEditor({ group, locked: null });
        openModal("groupForm");
        // 다른 그룹에서 가져오기용으로 최신 목록을 받는다.
        reloadGroups().catch(error => console.warn("그룹 선택용 기존 그룹 로드 실패:", error));
    };

    const share = async group => {
        try {
            await copyText(await groupShareUrl(group.groupId));
            showToast(text.copied);
        } catch (err) {
            console.error("그룹 공유 실패:", err);
            showToast("toast.linkFailed");
        }
    };

    const remove = async group => {
        if (!window.confirm(text.removeConfirm(group.groupName))) return;
        try {
            await deleteGroup(group.groupId);
            await reloadGroups();
            showToast(text.removed);
        } catch (err) {
            showToast(err.message);
        }
    };

    const showPlace = row => {
        closeModal();
        onShowPlace(row);
    };

    const group = groups?.find(g => g.groupId === selectedId);

    let list;
    if (!user) list = <div className="group-list-empty"><i className="ti ti-lock"></i><p>{text.loginHint}</p></div>;
    else if (error) list = <div className="group-list-empty"><p>{error}</p></div>;
    else if (!groups) list = <div className="group-list-empty"><p>{text.loading}</p></div>;
    else if (!groups.length) list = <div className="group-list-empty"><i className="ti ti-users-group"></i><p>{text.empty}</p></div>;
    else list = groups.map(item => (
        <button key={item.groupId} type="button" className={`group-list-item${item.groupId === selectedId ? " active" : ""}`} onClick={() => setSelectedId(item.groupId)}>
            <span className="group-list-icon"><i className="ti ti-users-group"></i></span>
            <span className="group-list-copy"><strong>{item.groupName}</strong><small>{formatGroupDate(item.groupDate, language)}</small></span>
            <span className="group-list-count" title={text.savedCount(item.placeIds.length)} aria-label={text.savedCount(item.placeIds.length)}>
                <i className="ti ti-map-pin"></i><span>{item.placeIds.length}</span>
            </span>
        </button>
    ));

    return (
        <>
            <Modal name="group" className="group-modal" labelledBy="groupModalTitle">
                <header className="group-modal-header">
                    <div>
                        <span className="group-eyebrow">CHEESE GROUP</span>
                        <h2 id="groupModalTitle">{text.mine}</h2>
                        <p>{text.listHint}</p>
                    </div>
                    <div className="group-header-actions">
                        <button type="button" className="primary-button group-create-open" onClick={() => user ? openEditor(null) : openModal("login")}>
                            <i className="ti ti-plus"></i> {text.newGroup}
                        </button>
                    </div>
                </header>
                <div className="group-layout">
                    <aside className="group-list-panel">
                        <div className="group-panel-title"><strong>{text.list}</strong><span>{groups?.length || 0}</span></div>
                        <div className="group-list">{list}</div>
                        <button type="button" className="group-share-save-open" onClick={() => user ? openModal("sharedGroup") : openModal("login")}>
                            <i className="ti ti-link"></i> {text.sharedTitle}
                        </button>
                    </aside>
                    <section className="group-detail-panel">
                        {!user ? <EmptyDetail title={text.loginRequired} /> : !group ? <EmptyDetail /> : (
                            <>
                                <div className="group-detail-header">
                                    <div>
                                        <span className="group-detail-date"><i className="ti ti-calendar-event"></i>{formatGroupDate(group.groupDate, language)}</span>
                                        <h3>{group.groupName}</h3>
                                        <p>{group.groupMemo || text.noMemo}</p>
                                    </div>
                                    <div className="group-detail-actions">
                                        <button type="button" onClick={() => openEditor(group)}><i className="ti ti-edit"></i>{text.edit}</button>
                                        <button type="button" onClick={() => share(group)}><i className="ti ti-link"></i>{text.share}</button>
                                        <button type="button" className="danger" onClick={() => remove(group)}><i className="ti ti-trash"></i>{text.remove}</button>
                                    </div>
                                </div>
                                <div className="group-detail-meta">
                                    <span className="group-detail-meta-chip group-clone-count" title={text.clonesHint}>
                                        <i className="ti ti-download"></i> {text.clones(group.cloneCount)}
                                    </span>
                                </div>
                                <div className="group-place-summary"><strong>{text.saved}</strong><span>{text.count(group.places.length)}</span></div>
                                <div className="group-place-list">
                                    {group.places.length ? group.places.map(({ placeId, row, memo }) => {
                                        const preset = categoryPreset(row?.placeCategory);
                                        return (
                                            <article key={placeId} className="group-place-card">
                                                <div className={`group-place-card-icon category-${preset.key}`} data-category={preset.key}><i className={`ti ${preset.icon}`}></i></div>
                                                <div>
                                                    <strong>{row?.placeName || `${text.place} #${placeId}`}</strong>
                                                    <span>{categoryLabel(row?.placeCategory, language)}</span>
                                                    {memo && <small className="group-place-card-memo"><i className="ti ti-note"></i>{memo}</small>}
                                                </div>
                                                <button type="button" data-group-place={placeId} onClick={() => showPlace(row)}>{text.showMap}</button>
                                            </article>
                                        );
                                    }) : <div className="group-place-empty"><i className="ti ti-map-pin-off"></i><p>{text.noPlaces}</p></div>}
                                </div>
                            </>
                        )}
                    </section>
                </div>
            </Modal>

            <GroupFormModal groups={groups} editor={editor} onSaved={afterSave} mapRef={mapRef} />
            <SharedGroupModal onSaved={afterSave} />
            <GroupSaveModal
                target={saveTarget}
                groups={groups}
                reloadGroups={reloadGroups}
                onSaved={afterSave}
                onCreateGroup={locked => {
                    setEditor({ group: null, locked });
                    openModal("groupForm");
                }}
            />
        </>
    );
}

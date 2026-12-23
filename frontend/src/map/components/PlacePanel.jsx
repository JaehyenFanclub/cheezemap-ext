import { useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "../../api.js";
import { useApp } from "../AppContext.jsx";
import { useAuth } from "../AuthContext.jsx";
import { placeKey } from "../places.js";
import PlaceReviews from "./PlaceReviews.jsx";
import { categoryLabel, openingSummary, photoUrls, poiCategoryLabel, poiVisual } from "../googlePlaces.js";
import { redrawMap } from "../googleMaps.js";

const TEXT = {
    ko: {
        noAddress: "주소 정보 없음", open: "영업 중", closed: "영업 종료", saved: "저장됨", photo: "사진", photos: "장소 사진",
        prev: "이전 사진", next: "다음 사진", like: "좋아요", unlike: "좋아요 취소", reviews: n => `리뷰 ${n}개`,
        noPlace: "장소 정보를 불러오지 못했습니다.", likeFailed: "좋아요 처리에 실패했습니다.", saveFailed: "즐겨찾기 처리에 실패했습니다.",
        saveOn: "즐겨찾기에 저장했습니다.", saveOff: "즐겨찾기에서 삭제했습니다.", collapse: "장소 정보 패널 접기"
    },
    ja: {
        noAddress: "住所情報なし", open: "営業中", closed: "営業時間外", saved: "保存済み", photo: "写真", photos: "場所の写真",
        prev: "前の写真", next: "次の写真", like: "いいね", unlike: "いいね解除", reviews: n => `レビュー ${n}件`,
        noPlace: "場所情報を取得できませんでした。", likeFailed: "いいねの処理に失敗しました。", saveFailed: "お気に入りの処理に失敗しました。",
        saveOn: "お気に入りに保存しました。", saveOff: "お気に入りから削除しました。", collapse: "場所情報パネルを閉じる"
    },
    en: {
        noAddress: "Address unavailable", open: "Open", closed: "Closed", saved: "Saved", photo: "photo", photos: "Place photos",
        prev: "Previous photo", next: "Next photo", like: "Like", unlike: "Unlike", reviews: n => `${n} review${n === "1" ? "" : "s"}`,
        noPlace: "Could not load place information.", likeFailed: "Could not update like.", saveFailed: "Could not update saved place.",
        saveOn: "Saved to favorites.", saveOff: "Removed from favorites.", collapse: "Collapse place panel"
    }
};

const GENERIC_CATEGORIES = ["장소", "スポット", "place"];

function PhotoCarousel({ urls, name, text, onEmpty }) {
    const [failed, setFailed] = useState([]);
    const [index, setIndex] = useState(0);
    const touchStart = useRef(null);
    const shown = urls.filter(url => !failed.includes(url));
    const current = Math.min(index, Math.max(0, shown.length - 1));

    useEffect(() => {
        if (urls.length && !shown.length) onEmpty();
    }, [urls.length, shown.length, onEmpty]);
    if (!shown.length) return null;

    const go = (next, event) => {
        event?.stopPropagation();
        setIndex(Math.max(0, Math.min(next, shown.length - 1)));
    };

    return (
        <div
            className="google-place-photo-carousel"
            aria-label={text.photos}
            onTouchStart={event => { touchStart.current = event.touches?.[0]?.clientX ?? null; }}
            onTouchEnd={event => {
                const endX = event.changedTouches?.[0]?.clientX;
                if (touchStart.current != null && typeof endX === "number" && Math.abs(endX - touchStart.current) > 36) {
                    go(current + (endX < touchStart.current ? 1 : -1));
                }
                touchStart.current = null;
            }}
        >
            <div className="google-place-photo-track" style={{ transform: `translateX(-${current * 100}%)` }}>
                {shown.map((url, i) => (
                    <div key={url} className="google-place-photo-slide" aria-hidden={i !== current}>
                        <img className="google-place-main-photo" src={url} alt={`${name} ${text.photo} ${i + 1}`} loading={i === 0 ? "eager" : "lazy"}
                            draggable={false} onError={() => setFailed(prev => [...prev, url])} />
                    </div>
                ))}
            </div>
            {shown.length > 1 && (
                <>
                    <button type="button" className="google-place-photo-nav google-place-photo-prev" aria-label={text.prev}
                        disabled={current === 0} onClick={event => go(current - 1, event)}>
                        <i className="ti ti-chevron-left" aria-hidden="true"></i>
                    </button>
                    <button type="button" className="google-place-photo-nav google-place-photo-next" aria-label={text.next}
                        disabled={current === shown.length - 1} onClick={event => go(current + 1, event)}>
                        <i className="ti ti-chevron-right" aria-hidden="true"></i>
                    </button>
                    <div className="google-place-photo-dots">
                        {shown.map((url, i) => (
                            <button key={url} type="button" className={`google-place-photo-dot${i === current ? " active" : ""}`}
                                aria-label={`${i + 1}`} onClick={event => go(i, event)}></button>
                        ))}
                    </div>
                </>
            )}
        </div>
    );
}

// 장소 상세 패널 (지도 왼쪽).
export default function PlacePanel({ place, open, onToggle, onShare, onGroupSave, mapRef, routeFocus, onRoute, children }) {
    const { language, t, showToast } = useApp();
    const { requireLogin, likedPlaces, setLikedPlaces, favoritePlaces, setFavoritePlaces } = useAuth();
    const text = TEXT[language] || TEXT.ko;
    const [busy, setBusy] = useState(false);
    const [photosFailed, setPhotosFailed] = useState(false);
    const [menus, setMenus] = useState([]);
    const panelRef = useRef(null);
    const dragStart = useRef(0);

    // 모바일은 시트 전체가 스크롤되므로 다른 장소를 열면 맨 위부터 보여 준다.
    useEffect(() => { panelRef.current.scrollTop = 0; }, [place?.googlePlaceId, place?.name]);

    // 지도 영역 폭이 바뀌므로 중심을 유지한 채 다시 그린다.
    useEffect(() => {
        document.body.classList.toggle("place-side-panel-open", open);
        const frame = requestAnimationFrame(() => redrawMap(mapRef.current));
        return () => cancelAnimationFrame(frame);
    }, [open, mapRef]);
    useEffect(() => () => document.body.classList.remove("place-side-panel-open"), []);

    const poi = place?.poi;
    const autoPlace = place?.autoPlace;
    const urls = useMemo(() => (place?.loading ? [] : photoUrls(poi, autoPlace)), [place?.loading, poi, autoPlace]);
    useEffect(() => setPhotosFailed(false), [urls]);

    const placeId = Number(autoPlace?.placeId);
    const key = placeId > 0 ? placeKey(placeId) : "";

    useEffect(() => {
        setMenus([]);
        if (!(placeId > 0)) return;
        let stale = false;
        apiRequest(`/place/${placeId}/menu`).then(list => stale || setMenus(list)).catch(error => console.warn("메뉴 조회 실패:", error));
        return () => { stale = true; };
    }, [placeId]);

    const liked = Boolean(key && likedPlaces.includes(key));
    const saved = Boolean(key && favoritePlaces.includes(key));

    // 좋아요 / 즐겨찾기: 같은 API를 다시 부르면 토글된다. 켜질 때만 추천용 선호 기록을 남긴다.
    const toggle = async kind => {
        if (!requireLogin()) return;
        if (!(placeId > 0)) {
            showToast(text.noPlace);
            return;
        }
        const [path, flag, setKeys] = kind === "like" ? ["like", "isLiked", setLikedPlaces] : ["save", "isSaved", setFavoritePlaces];
        setBusy(true);
        try {
            const result = await apiRequest(`/api/places/${placeId}/${path}`, { method: "POST", auth: true });
            const on = Boolean(result?.[flag]);
            setKeys(prev => (on ? [...new Set([...prev, key])] : prev.filter(item => item !== key)));
            if (kind === "like") showToast(on ? "toast.saved" : "toast.removed");
            else showToast(on ? text.saveOn : text.saveOff);
            if (on) {
                apiRequest(`/place/${placeId}/preference/${path}`, { method: "POST", auth: true })
                    .catch(error => console.warn(`place ${path} preference 기록 실패:`, error));
            }
        } catch (error) {
            console.error(`${path} 서버 처리 실패:`, error);
            showToast(kind === "like" ? text.likeFailed : text.saveFailed);
        } finally {
            setBusy(false);
        }
    };

    // 별점/리뷰 수는 치즈맵 DB 값을 먼저 쓰고, 없으면 Google 평점으로 보완한다. 리뷰가 없으면 줄을 숨긴다.
    const avg = Number(autoPlace?.avgRating);
    const dbReviews = Number(autoPlace?.reviewCount);
    const hasStats = placeId > 0 && (Number.isFinite(avg) || Number.isFinite(dbReviews));
    const rating = hasStats && Number.isFinite(avg) ? avg : (Number(poi?.rating) > 0 ? Number(poi.rating) : Number(autoPlace?.rating));
    const reviewCount = hasStats && Number.isFinite(dbReviews) ? dbReviews : 0;

    const label = poiCategoryLabel(poi, language, place?.forceTransport);
    const category = poi || place?.forceTransport
        ? (GENERIC_CATEGORIES.includes(label.toLowerCase()) ? categoryLabel(autoPlace?.placeCategory || autoPlace?.category, language) : label)
        : "";
    const address = poi?.formattedAddress || autoPlace?.placeAddress || autoPlace?.address || (place?.loading ? "" : text.noAddress);
    const hours = openingSummary(poi?.currentOpeningHours);
    const visual = poiVisual(poi?.primaryType);
    const showPhotos = urls.length > 0 && !photosFailed;

    return (
        <section className={`place-card place-side-panel${open ? " show" : ""}${routeFocus ? " route-focus" : ""}${showPhotos || place?.loading ? "" : " no-photo"}`} ref={panelRef} aria-hidden={!open}>
            <button type="button" className="place-side-toggle" aria-label={text.collapse} aria-expanded={open} onClick={onToggle}
                onTouchStart={event => { dragStart.current = event.touches[0].clientY; }}
                onTouchEnd={event => {
                    const moved = event.changedTouches[0].clientY - dragStart.current;
                    if (Math.abs(moved) > 30 && moved > 0 === open) onToggle();
                }}>
                <i className="ti ti-chevron-left"></i>
            </button>

            <div className="place-image" style={{ background: showPhotos ? "none" : visual.bg }}>
                {showPhotos
                    ? <PhotoCarousel key={urls.join("|")} urls={urls} name={place?.name} text={text} onEmpty={() => setPhotosFailed(true)} />
                    : <i className={visual.iconClass} style={{ color: visual.iconColor }}></i>}
            </div>

            <div className="place-content">
                <div className="place-title-row">
                    <div>
                        <small>{category}</small>
                        <h2>{place?.name}</h2>
                    </div>
                    <button type="button" id="favoriteButton" className={`heart-button${liked ? " active saved" : ""}`} aria-label={liked ? text.unlike : text.like}
                        disabled={busy} onClick={() => toggle("like")}>
                        <i className={`ti ${liked ? "ti-heart-filled" : "ti-heart"}`} aria-hidden="true"></i>
                    </button>
                </div>

                <div className="rating-row" hidden={!(reviewCount > 0)}>
                    <strong>{Number.isFinite(rating) ? rating.toFixed(1) : "-"}</strong>
                    <span>{text.reviews(reviewCount.toLocaleString())}</span>
                </div>

                <p className="place-address">{address}</p>

                <div className="place-business-info" hidden={!hours}>
                    <span className={`business-status ${hours?.isOpen ? "is-open" : "is-closed"}`}>{hours?.isOpen ? text.open : text.closed}</span>
                    <span className="business-closing" hidden={!hours?.closingTime}>
                        <span>{t("place.closing")}</span>
                        <strong>{hours?.closingTime}</strong>
                    </span>
                </div>

                <div className="place-actions">
                    <button type="button" id="placeRouteButton" onClick={onRoute}>
                        <i className="ti ti-route"></i>
                        <span>{t("menu.route")}</span>
                    </button>
                    <button type="button" id="saveButton" className={saved ? "saved active" : ""} disabled={busy} onClick={() => toggle("save")}>
                        <i className={`ti ${saved ? "ti-bookmark-filled" : "ti-bookmark"}`} aria-hidden="true"></i>
                        <span>{saved ? text.saved : t("place.save")}</span>
                    </button>
                    <button type="button" onClick={onShare}>
                        <i className="ti ti-share-3"></i>
                        <span>{t("place.share")}</span>
                    </button>
                    <button type="button" id="groupSaveButton" disabled={place?.loading} onClick={() => requireLogin() && onGroupSave()}>
                        <i className="ti ti-users-group"></i>
                        <span>{t("place.groupSave")}</span>
                    </button>

                    {/* 예전 마크업처럼 버튼 줄 안에 두어야 CSS가 전체 폭으로 펼친다. */}
                    <div className="place-detail-sections">
                        {menus.length > 0 && (
                            <section className="place-detail-section">
                                <div className="place-section-header">
                                    <div>
                                        <span className="place-section-eyebrow">MENU</span>
                                        <h3>{t("place.menu")}</h3>
                                    </div>
                                    <span className="place-section-count">{menus.length}{t("place.menuCount")}</span>
                                </div>
                                <div className="place-menu-list">
                                    {menus.map(menu => (
                                        <div key={menu.menuId} className="place-menu-item">
                                            <span className="place-menu-thumb"><i className="ti ti-bowl-chopsticks" aria-hidden="true"></i></span>
                                            <div className="place-menu-info"><strong>{menu.menuName}</strong>{menu.menuInfo && <p>{menu.menuInfo}</p>}</div>
                                            <span className="place-menu-price">{menu.menuValue}</span>
                                        </div>
                                    ))}
                                </div>
                            </section>
                        )}
                        <PlaceReviews placeId={placeId} placeName={place?.name} loading={Boolean(place?.loading)} />
                    </div>
                </div>

                {/* 길찾기 패널 (route-focus면 CSS가 위 내용을 숨기고 이것만 보여 준다) */}
                {children}
            </div>
        </section>
    );
}

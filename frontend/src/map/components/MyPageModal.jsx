import { useEffect, useState } from "react";
import { apiRequest } from "../../api.js";
import { useApp } from "../AppContext.jsx";
import { useAuth } from "../AuthContext.jsx";
import { getBackendPlace, placeIdFromKey, placeKey } from "../places.js";
import { categoryLabel } from "../googlePlaces.js";
import Avatar from "./Avatar.jsx";
import Modal from "./Modal.jsx";
import ReviewEditModal from "./ReviewEditModal.jsx";
import { deleteSchedule, getSchedule, listSchedules } from "../schedules.js";
import { REVIEWS_CHANGED_EVENT, deleteReview, stars } from "../reviews.js";

const TEXT = {
    ko: {
        view: "장소 보기", loadingReviews: "리뷰를 불러오는 중...", loadingLikes: "좋아요한 장소를 불러오는 중...",
        loadingFavorites: "즐겨찾기를 불러오는 중...", removeLike: "좋아요 삭제", removeFavorite: "즐겨찾기 삭제",
        removeLikeFailed: "좋아요 삭제에 실패했습니다.", removeFavoriteFailed: "즐겨찾기 삭제에 실패했습니다."
    },
    ja: {
        view: "場所を見る", loadingReviews: "レビューを読み込み中...", loadingLikes: "いいねした場所を読み込み中...",
        loadingFavorites: "お気に入りを読み込み中...", removeLike: "いいね削除", removeFavorite: "お気に入り削除",
        removeLikeFailed: "いいねの削除に失敗しました。", removeFavoriteFailed: "お気に入りの削除に失敗しました。"
    },
    en: {
        view: "View place", loadingReviews: "Loading reviews...", loadingLikes: "Loading liked places...",
        loadingFavorites: "Loading favorites...", removeLike: "Remove", removeFavorite: "Remove",
        removeLikeFailed: "Could not remove the like.", removeFavoriteFailed: "Could not remove the favorite."
    }
};

// 내 리뷰 탭은 예전처럼 mypage-empty, 좋아요/즐겨찾기는 empty-state 모양.
function EmptyState({ icon, text, className = "empty-state" }) {
    return (
        <div className={className}>
            <div>
                <i className={`ti ${icon}`}></i>
                <p>{text}</p>
            </div>
        </div>
    );
}

function PlaceMeta({ place }) {
    const { language } = useApp();
    return (
        <>
            {place?.placeCategory && <p className="mypage-place-category">{categoryLabel(place.placeCategory, language)}</p>}
            {place?.placeAddress && (
                <p className="mypage-place-address"><i className="ti ti-map-pin"></i>{place.placeAddress}</p>
            )}
        </>
    );
}

// 내 리뷰: 서버의 내 리뷰 목록 + 장소 정보. 수정은 가운데 수정 창, 삭제는 확인 후 바로.
function MyReviews({ onShowPlace }) {
    const { language, t, showToast } = useApp();
    const [rows, setRows] = useState(null);
    const [error, setError] = useState("");
    const [editing, setEditing] = useState(null);
    const [version, setVersion] = useState(0);

    // 어디서든 리뷰가 바뀌면(수정/삭제) 목록을 다시 받는다.
    useEffect(() => {
        const reload = () => setVersion(value => value + 1);
        window.addEventListener(REVIEWS_CHANGED_EVENT, reload);
        return () => window.removeEventListener(REVIEWS_CHANGED_EVENT, reload);
    }, []);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const list = await apiRequest("/user/me/reviews", { auth: true });
                const reviews = (Array.isArray(list) ? list : [])
                    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
                const places = new Map(await Promise.all(
                    [...new Set(reviews.map(r => Number(r.placeId)))].map(async id => [id, await getBackendPlace(id).catch(() => null)])
                ));
                if (!cancelled) setRows(reviews.map(review => ({ review, place: places.get(Number(review.placeId)) })));
            } catch (err) {
                if (!cancelled) setError(err.message || "리뷰를 불러오지 못했습니다.");
            }
        })();
        return () => { cancelled = true; };
    }, [version]);

    if (error) return <EmptyState className="mypage-empty" icon="ti-alert-circle" text={error} />;
    if (!rows) return <EmptyState className="mypage-empty" icon="ti-loader-2" text={TEXT[language].loadingReviews} />;
    if (!rows.length) return <EmptyState className="mypage-empty" icon="ti-message-circle" text={t("empty.reviews")} />;

    return (
        <>
            {editing && <ReviewEditModal target={editing} onClose={() => setEditing(null)} />}
            {rows.map(({ review, place }) => (
        <article className="mypage-card" key={review.reviewId}>
            <div className="mypage-review-place-row">
                <strong className="mypage-review-place">{place?.placeName || `#${review.placeId}`}</strong>
                <span className="mypage-review-rating">{stars(review.rating)}</span>
            </div>
            <PlaceMeta place={place} />
            <p className="mypage-review-content">{review.content}</p>
            <div className="mypage-card-actions">
                <button type="button" className="mypage-place-view-button" disabled={!place} onClick={() => onShowPlace(place)}>
                    {TEXT[language].view}
                </button>
                <button type="button" onClick={() => setEditing({ review, placeId: Number(review.placeId), placeName: place?.placeName })}>
                    {t("place.reviewEdit")}
                </button>
                <button type="button" onClick={() => deleteReview(Number(review.placeId), review.reviewId, t, showToast)}>{t("place.reviewDelete")}</button>
            </div>
        </article>
            ))}
        </>
    );
}

// 내 좋아요 / 즐겨찾기: 저장된 장소 키로 장소 정보를 불러온다. 둘은 API 경로와 문구만 다르다.
const SAVED_KINDS = {
    likes: { icon: "ti-heart", empty: "empty.likes", loading: "loadingLikes", remove: "removeLike", failed: "removeLikeFailed", path: "like", flag: "isLiked" },
    favorites: { icon: "ti-bookmark", empty: "empty.favorites", loading: "loadingFavorites", remove: "removeFavorite", failed: "removeFavoriteFailed", path: "save", flag: "isSaved" }
};

function SavedPlaces({ kind, onShowPlace }) {
    const { language, t, showToast } = useApp();
    const { likedPlaces, setLikedPlaces, favoritePlaces, setFavoritePlaces, syncPreferences } = useAuth();
    const config = SAVED_KINDS[kind];
    const [keys, setKeys] = kind === "likes" ? [likedPlaces, setLikedPlaces] : [favoritePlaces, setFavoritePlaces];
    const [rows, setRows] = useState(null);

    const ids = [...new Set(keys.map(placeIdFromKey).filter(Boolean))];
    const idsKey = ids.join(",");

    useEffect(() => {
        let cancelled = false;
        Promise.all(ids.map(async id => {
            try {
                return { placeId: id, place: await getBackendPlace(id) };
            } catch (error) {
                console.error("저장 장소 조회 실패:", id, error);
                return null;
            }
        })).then(result => !cancelled && setRows(result.filter(Boolean)));
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [idsKey]);

    // 같은 API를 다시 부르면 토글된다. 서버가 아직 저장 상태라고 하면 서버 목록으로 다시 맞춘다.
    const remove = async placeId => {
        try {
            const result = await apiRequest(`/api/places/${placeId}/${config.path}`, { method: "POST", auth: true });
            if (result?.[config.flag]) {
                await syncPreferences();
                return;
            }
            setKeys(prev => prev.filter(key => key !== placeKey(placeId)));
        } catch (error) {
            console.error("저장 장소 삭제 실패:", error);
            showToast(TEXT[language][config.failed]);
        }
    };

    if (!ids.length) return <EmptyState icon={config.icon} text={t(config.empty)} />;
    if (!rows) return <EmptyState icon="ti-loader-2" text={TEXT[language][config.loading]} />;
    if (!rows.length) return <EmptyState icon={config.icon} text={t(config.empty)} />;

    return rows.map(({ placeId, place }) => (
        <article className="mypage-card" key={placeId}>
            <strong>{place?.placeName || `#${placeId}`}</strong>
            <PlaceMeta place={place} />
            <div className="mypage-card-actions">
                <button type="button" onClick={() => onShowPlace(place)}>{TEXT[language].view}</button>
                <button type="button" onClick={() => remove(placeId)}>{TEXT[language][config.remove]}</button>
            </div>
        </article>
    ));
}

// 내 일정: 클릭하면 상세를 받아 일정 패널로, 삭제는 확인 후 목록에서 제거.
function MySchedules({ onShowSchedule, onDeleteSchedule }) {
    const { t, showToast, closeModal } = useApp();
    const [rows, setRows] = useState(null);
    const fail = () => showToast(t("mypage.scheduleFailed"));

    useEffect(() => { listSchedules().then(r => setRows(Array.isArray(r) ? r : [])).catch(() => { setRows([]); fail(); }); }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const open = id => getSchedule(id).then(detail => { closeModal(); onShowSchedule(detail); }).catch(fail);
    const remove = id => confirm(t("mypage.scheduleDeleteConfirm")) &&
        deleteSchedule(id).then(() => { setRows(prev => prev.filter(r => r.scheduleId !== id)); onDeleteSchedule(id); }).catch(fail);

    if (!rows) return <EmptyState className="mypage-empty" icon="ti-loader-2" text={t("mypage.scheduleLoading")} />;
    if (!rows.length) return <EmptyState className="mypage-empty" icon="ti-calendar" text={t("mypage.noSchedules")} />;
    return rows.map(r => (
        <article className="mypage-card" key={r.scheduleId}>
            <strong>{r.title}</strong>
            <p className="mypage-place-category">{r.startDate} · {r.days}{t("mypage.scheduleDays")}</p>
            <div className="mypage-card-actions">
                <button type="button" onClick={() => open(r.scheduleId)}>{t("mypage.scheduleOpen")}</button>
                <button type="button" onClick={() => remove(r.scheduleId)}>{t("schedule.delete")}</button>
            </div>
        </article>
    ));
}

const TABS = [["reviews", "mypage.reviews"], ["likes", "mypage.likes"], ["favorites", "mypage.favorites"], ["schedules", "mypage.schedules"]];

// 다음에 열 때 보여 줄 탭 (사이드바 즐겨찾기 → 즐겨찾기 탭). 한 번 쓰면 내 리뷰로 돌아간다.
let nextTab = "reviews";
export const setMyPageTab = tab => { nextTab = tab; };

export default function MyPageModal({ onShowPlace, onShowSchedule, onDeleteSchedule }) {
    const { t, modal, closeModal } = useApp();
    const { user, logout } = useAuth();
    const [tab, setTab] = useState("reviews");
    const open = modal === "mypage";

    useEffect(() => {
        if (!open) return;
        setTab(nextTab);
        nextTab = "reviews";
    }, [open]);

    const showPlace = place => {
        closeModal();
        onShowPlace(place);
    };

    return (
        <Modal name="mypage" className="mypage-modal" labelledBy="mypageTitle">
            <div className="mypage-profile">
                <Avatar photoUrl={user?.photoUrl} className="mypage-avatar" imageClassName="mypage-avatar-image" />
                <div className="mypage-profile-info">
                    <div className="mypage-title-row">
                        <h2 id="mypageTitle">{t("mypage.title")}</h2>
                        <a href="/profile-edit" className="mypage-edit-button">
                            <i className="ti ti-edit"></i>
                            <span>{t("mypage.edit")}</span>
                        </a>
                    </div>
                    <strong>{user?.nickname}</strong>
                    <span>{user?.email}</span>
                </div>
            </div>

            <div className="mypage-tabs" role="tablist">
                {TABS.map(([key, label]) => (
                    <button key={key} type="button" className={tab === key ? "active" : ""} onClick={() => setTab(key)}>
                        {t(label)}
                    </button>
                ))}
            </div>

            <div className="mypage-content">
                {open && user && (tab === "reviews"
                    ? <MyReviews onShowPlace={showPlace} />
                    : tab === "schedules" ? <MySchedules onShowSchedule={onShowSchedule} onDeleteSchedule={onDeleteSchedule} />
                    : <SavedPlaces key={tab} kind={tab} onShowPlace={showPlace} />)}
            </div>

            <button type="button" className="logout-button" onClick={logout}>{t("auth.logout")}</button>
        </Modal>
    );
}

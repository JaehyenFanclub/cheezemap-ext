import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest } from "../../api.js";
import { useApp, useEscapeKey } from "../AppContext.jsx";
import { useAuth } from "../AuthContext.jsx";
import { LOCALES } from "../routes.js";
import { cachedTranslate } from "../translate.js";
import Avatar from "./Avatar.jsx";
import Modal from "./Modal.jsx";
import { TranslateBox } from "./PlaceReviews.jsx";

// 쪽지함 (예전 messages.js).

// 읽지 않은 쪽지 수가 바뀔 수 있을 때(대화 열기, 보내기) 헤더 배지를 다시 읽게 한다.
const MESSAGES_CHANGED_EVENT = "cheese:messages-changed";
const notifyMessagesChanged = () => window.dispatchEvent(new Event(MESSAGES_CHANGED_EVENT));

const TEXT = {
    ko: { edit: "수정", delete: "삭제", save: "저장", cancel: "취소", edited: " · 수정됨", deleteConfirm: "이 쪽지를 삭제할까요? 삭제한 쪽지는 복구할 수 없습니다.", editDone: "쪽지를 수정했습니다.", deleteDone: "쪽지를 삭제했습니다.", translateFailed: "쪽지를 번역하지 못했습니다.",
        title: "쪽지함", hint: "다른 회원과 쪽지를 주고받을 수 있어요.", list: "대화 목록", loadingList: "쪽지를 불러오는 중...", emptyList: "아직 대화한 상대가 없습니다.", unknown: "알 수 없음", profile: "내 프로필",
        pick: "대화를 선택해 주세요", pickHint: "주고받은 쪽지를 확인하고 답장을 보낼 수 있어요.", partner: "대화 상대", loading: "대화를 불러오는 중...", empty: "대화 내용이 없습니다.", write: "메시지를 입력하세요...",
        compose: "새 쪽지", to: "받는 사람", toHint: "상대방 닉네임 입력", body: "내용", bodyHint: "쪽지 내용을 입력하세요", send: "보내기", bodyRequired: "쪽지 내용을 입력해 주세요.", sent: name => `${name}님에게 쪽지를 보냈습니다.` },
    ja: { edit: "編集", delete: "削除", save: "保存", cancel: "キャンセル", edited: " · 編集済み", deleteConfirm: "このメッセージを削除しますか？削除後は元に戻せません。", editDone: "メッセージを編集しました。", deleteDone: "メッセージを削除しました。", translateFailed: "メッセージを翻訳できませんでした。",
        title: "メッセージ", hint: "ほかのユーザーとメッセージをやり取りできます。", list: "トーク一覧", loadingList: "メッセージを読み込み中...", emptyList: "まだやり取りした相手がいません。", unknown: "不明なユーザー", profile: "マイプロフィール",
        pick: "トークを選択してください", pickHint: "これまでのメッセージを確認して返信できます。", partner: "相手", loading: "トークを読み込み中...", empty: "メッセージはありません。", write: "メッセージを入力...",
        compose: "新しいメッセージ", to: "宛先", toHint: "相手のニックネーム", body: "本文", bodyHint: "メッセージを入力してください", send: "送信", bodyRequired: "メッセージを入力してください。", sent: name => `${name}さんにメッセージを送りました。` },
    en: { edit: "Edit", delete: "Delete", save: "Save", cancel: "Cancel", edited: " · Edited", deleteConfirm: "Delete this message? This cannot be undone.", editDone: "Message updated.", deleteDone: "Message deleted.", translateFailed: "Could not translate the message.",
        title: "Messages", hint: "Send and receive messages with other members.", list: "Conversations", loadingList: "Loading messages...", emptyList: "No conversations yet.", unknown: "Unknown user", profile: "My profile",
        pick: "Select a conversation", pickHint: "Read your messages and reply here.", partner: "Chat with", loading: "Loading conversation...", empty: "No messages yet.", write: "Write a message...",
        compose: "New message", to: "To", toHint: "Recipient's nickname", body: "Message", bodyHint: "Write your message", send: "Send", bodyRequired: "Please write a message.", sent: name => `Message sent to ${name}.` }
};

function formatMessageDate(value, language) {
    if (!value) return "-";
    const date = new Date(String(value).replace(" ", "T"));
    if (Number.isNaN(date.getTime())) return String(value);
    return new Intl.DateTimeFormat(LOCALES[language], { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(date);
}

// 예전 형식 "[제목] ...\n\n본문"은 읽을 때만 나눠 보여 준다.
function splitContent(content) {
    const text = String(content || "");
    const match = text.match(/^\[제목\]\s*(.*?)\n\n([\s\S]*)$/);
    return match ? { subject: match[1] || "", body: match[2] || "" } : { subject: "", body: text };
}
const previewText = parsed => parsed.body.trim().split("\n")[0] || parsed.subject.trim();

// 예전 페이지와 같은 캐시 키(쪽지ID:언어:원문해시). 원문이 바뀌면 해시가 달라져 다시 번역한다.
const hashText = text => {
    let hash = 2166136261;
    for (let i = 0; i < text.length; i += 1) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(36);
};
const translateMessage = (messageId, text, targetLanguage) => cachedTranslate({
    storageKey: "cheezemap.messageTranslationCache.v1", key: `${messageId}:${targetLanguage}:${hashText(text)}`, text, targetLanguage, limit: 300
});

// 헤더의 쪽지함 버튼 + 읽지 않은 쪽지 수.
export function MessageButton() {
    const { t, openModal } = useApp();
    const { user } = useAuth();
    const [unread, setUnread] = useState(0);

    useEffect(() => {
        if (!user) return setUnread(0);
        const load = () => apiRequest("/message/check", { auth: true })
            .then(count => setUnread(Number(count) || 0))
            .catch(() => setUnread(0));
        load();
        // 새 쪽지는 30초마다, 그리고 이 탭으로 돌아올 때 확인한다.
        const timer = setInterval(() => document.hidden || load(), 30000);
        window.addEventListener("focus", load);
        window.addEventListener(MESSAGES_CHANGED_EVENT, load);
        return () => {
            clearInterval(timer);
            window.removeEventListener("focus", load);
            window.removeEventListener(MESSAGES_CHANGED_EVENT, load);
        };
    }, [user]);

    return (
        <button type="button" className="header-message-button" aria-label={t("message.inbox")} hidden={!user} onClick={() => openModal("messages")}>
            <i className="ti ti-mail" aria-hidden="true"></i>
            <span>{t("message.inbox")}</span>
            <span className="header-message-badge" hidden={!unread}>{unread}</span>
        </button>
    );
}

function Bubble({ item, partnerId, text, onChanged }) {
    const { language, showToast } = useApp();
    const [editing, setEditing] = useState(null);
    const parsed = splitContent(item.content);
    const mine = Boolean(item.whoSend);
    const messageId = Number(item.messageId);
    const canManage = mine && Number.isFinite(messageId);
    const source = [parsed.subject.trim(), parsed.body.trim()].filter(Boolean).join("\n\n");
    const translationId = Number.isFinite(messageId) ? messageId : `row-${partnerId}-${item.messageDate || ""}`;

    const saveEdit = async event => {
        event.preventDefault();
        const body = editing.trim();
        if (!body) return showToast(text.bodyRequired);
        try {
            await apiRequest(`/message/${messageId}/update`, { method: "PUT", auth: true, body: { content: body } });
            showToast(text.editDone);
            setEditing(null);
            onChanged();
        } catch (error) {
            showToast(error.message);
        }
    };

    const remove = async () => {
        if (!window.confirm(text.deleteConfirm)) return;
        try {
            await apiRequest(`/message/${messageId}/delete`, { method: "DELETE", auth: true });
            showToast(text.deleteDone);
            onChanged();
        } catch (error) {
            showToast(error.message);
        }
    };

    return (
        <div className={`message-conversation-row ${mine ? "mine" : "theirs"}`}>
            <div className={`message-conversation-bubble${editing != null ? " is-editing" : ""}`}>
                {editing != null ? (
                    <form className="message-inline-edit" onSubmit={saveEdit}>
                        <textarea name="body" maxLength={1000} rows={4} required autoFocus value={editing} onChange={event => setEditing(event.target.value)}></textarea>
                        <div className="message-inline-edit-actions">
                            <button type="button" className="message-mini-button" onClick={() => setEditing(null)}>{text.cancel}</button>
                            <button type="submit" className="message-mini-button primary">{text.save}</button>
                        </div>
                    </form>
                ) : (
                    <>
                        {parsed.subject && <strong>{parsed.subject}</strong>}
                        <p style={{ whiteSpace: "pre-line" }}>{parsed.body}</p>
                        <TranslateBox className="message-translation" content={source} failedText={text.translateFailed}
                            translate={(value, lang) => translateMessage(translationId, value, lang)} />
                        <div className="message-bubble-footer">
                            <small>{formatMessageDate(item.messageDate, language)}{item.isEdited ? text.edited : ""}</small>
                            {canManage && (
                                <span className="message-bubble-actions">
                                    <button type="button" className="message-mini-button" onClick={() => setEditing(parsed.body)}>{text.edit}</button>
                                    <button type="button" className="message-mini-button danger" onClick={remove}>{text.delete}</button>
                                </span>
                            )}
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}

// 대화방: 주고받은 쪽지 + 아래 입력창.
function Conversation({ partner, onActivity, onBack }) {
    const { language, showToast } = useApp();
    const text = TEXT[language];
    const [rows, setRows] = useState(null);
    const [error, setError] = useState("");
    const [draft, setDraft] = useState("");
    const [sending, setSending] = useState(false);
    const threadRef = useRef(null);

    const load = useCallback(async () => {
        try {
            const list = await apiRequest(`/message/${partner.userId}/recept`, { auth: true });
            setRows(Array.isArray(list) ? list : []);
            setError("");
            onActivity();
        } catch (err) {
            setError(err.message);
        }
    }, [partner.userId, onActivity]);

    useEffect(() => {
        setRows(null);
        load();
    }, [load]);

    // 새 쪽지가 보이도록 맨 아래로.
    useEffect(() => {
        const thread = threadRef.current;
        if (thread) thread.scrollTop = thread.scrollHeight;
    }, [rows]);

    const send = async event => {
        event.preventDefault();
        const body = draft.trim();
        if (!body) return;
        setSending(true);
        try {
            await apiRequest(`/message/${partner.userId}/send`, { method: "POST", auth: true, body: { content: body } });
            setDraft("");
            await load();
        } catch (err) {
            showToast(err.message);
        } finally {
            setSending(false);
        }
    };

    if (error) return <div className="message-empty-state"><p>{error}</p></div>;
    if (!rows) return <div className="message-empty-state"><p>{text.loading}</p></div>;

    return (
        <article className="message-detail">
            <header><button type="button" className="message-back" aria-label={text.list} onClick={onBack}><i className="ti ti-chevron-left" aria-hidden="true"></i></button><div><span>{text.partner}</span><strong>{partner.nickname}</strong></div></header>
            <div className="message-conversation-thread" ref={threadRef}>
                {rows.length
                    ? rows.map((item, index) => <Bubble key={item.messageId ?? index} item={item} partnerId={partner.userId} text={text} onChanged={load} />)
                    : <div className="message-list-empty"><p>{text.empty}</p></div>}
            </div>
            <form className="message-conversation-compose" onSubmit={send}>
                <textarea rows={2} maxLength={500} placeholder={text.write} aria-label={text.write} required value={draft} onChange={event => setDraft(event.target.value)}></textarea>
                <button type="submit" className="message-conversation-send" aria-label={text.send} title={text.send} disabled={sending}><i className="ti ti-mail"></i></button>
            </form>
        </article>
    );
}

// 새 쪽지: 닉네임으로 상대 ID를 찾아 보낸다. 닫으면 쪽지함으로 돌아간다.
function ComposeModal({ onSent }) {
    const { language, showToast, modal, openModal } = useApp();
    const text = TEXT[language];
    const [recipient, setRecipient] = useState("");
    const [body, setBody] = useState("");
    const [busy, setBusy] = useState(false);
    const back = () => openModal("messages");

    useEffect(() => {
        if (modal !== "messageCompose") return;
        setRecipient("");
        setBody("");
    }, [modal]);

    const submit = async event => {
        event.preventDefault();
        const name = recipient.trim();
        const content = body.trim();
        if (!name || !content) return showToast(name ? text.bodyRequired : text.toHint);
        setBusy(true);
        try {
            const recipientId = await apiRequest(`/message/${encodeURIComponent(name)}/find`, { auth: true });
            await apiRequest(`/message/${recipientId}/send`, { method: "POST", auth: true, body: { content } });
            onSent();
            back();
            showToast(text.sent(name));
        } catch (error) {
            showToast(error.message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal draft name="messageCompose" className="message-compose-modal" labelledBy="messageComposeTitle" onClose={back}>
            <span className="group-eyebrow">CHEESE MESSAGE</span>
            <h2 id="messageComposeTitle">{text.compose}</h2>
            <form onSubmit={submit}>
                <label>{text.to} <em>*</em>
                    <input type="text" maxLength={30} placeholder={text.toHint} autoComplete="off" required value={recipient} onChange={event => setRecipient(event.target.value)} />
                </label>
                <label>{text.body} <em>*</em>
                    <textarea rows={7} maxLength={500} placeholder={text.bodyHint} required value={body} onChange={event => setBody(event.target.value)}></textarea>
                </label>
                <div className="group-form-actions">
                    <button type="button" className="secondary-button" onClick={back}>{text.cancel}</button>
                    <button type="submit" className="primary-button" disabled={busy}>{text.send}</button>
                </div>
            </form>
        </Modal>
    );
}

export default function MessageModals() {
    const { language, modal, openModal } = useApp();
    const { user } = useAuth();
    const text = TEXT[language];
    const open = modal === "messages";
    const [chatters, setChatters] = useState(null);
    const [error, setError] = useState("");
    const [partner, setPartner] = useState(null);
    // 모바일 대화 화면에서 ESC·뒤로 가기는 쪽지함을 닫지 않고 목록으로 돌아간다
    useEscapeKey(() => setPartner(null), open && !!partner && matchMedia("(max-width: 768px)").matches);

    const loadChatters = useCallback(() => apiRequest("/message/recept", { auth: true })
        .then(rows => { setChatters(Array.isArray(rows) ? rows : []); setError(""); })
        .catch(err => setError(err.message)), []);

    // 쪽지함을 열 때마다 처음(대화 선택 전) 상태로 목록을 다시 받는다. 새 쪽지 창에서 돌아올 때는 대화를 유지한다.
    const previous = useRef(null);
    useEffect(() => {
        if (open && user) {
            if (previous.current !== "messageCompose") setPartner(null);
            loadChatters();
        }
        previous.current = modal;
    }, [open, user, modal, loadChatters]);

    // 대화를 열면 읽음 처리되므로 목록과 배지를 다시 읽는다.
    const onActivity = useCallback(() => {
        loadChatters();
        notifyMessagesChanged();
    }, [loadChatters]);

    let list;
    if (error) list = <div className="message-list-empty"><p>{error}</p></div>;
    else if (!chatters) list = <div className="message-list-empty"><p>{text.loadingList}</p></div>;
    else if (!chatters.length) list = <div className="message-list-empty"><i className="ti ti-mail-off"></i><p>{text.emptyList}</p></div>;
    else list = chatters.map(chatter => {
        const nickname = chatter.Chatter || chatter.chatter || text.unknown;
        return (
            <button key={chatter.userId} type="button" className={`message-list-item${partner?.userId === chatter.userId ? " active" : ""}`}
                onClick={() => setPartner({ userId: Number(chatter.userId), nickname })}>
                <Avatar photoUrl={chatter.photoUrl} className="message-avatar" />
                <span className="message-list-copy">
                    <strong>{nickname}</strong>
                    <b>{previewText(splitContent(chatter.content))}</b>
                    <small>{formatMessageDate(chatter.lastMessage, language)}</small>
                </span>
            </button>
        );
    });

    return (
        <>
            <Modal name="messages" className="group-message-modal" labelledBy="groupMessageTitle">
                <header className="group-message-header">
                    <div>
                        <span className="group-eyebrow">CHEESE MESSAGE</span>
                        <h2 id="groupMessageTitle">{text.title}</h2>
                        <p>{text.hint}</p>
                    </div>
                    <button type="button" className="primary-button" id="openMessageComposeButton" onClick={() => openModal("messageCompose")}>
                        <i className="ti ti-pencil-plus"></i> {text.compose}
                    </button>
                </header>
                <div className={`message-layout${partner ? " has-partner" : ""}`}>
                    <section className="message-list-panel">
                        <div className="message-panel-title"><strong>{text.list}</strong><span>{chatters?.length || 0}</span></div>
                        <div className="message-list">{list}</div>
                        <div className="message-my-profile-wrap">
                            <div className="message-my-profile">
                                <Avatar photoUrl={user?.photoUrl} className="message-avatar message-my-profile-avatar" />
                                <div className="message-my-profile-copy"><strong>{user?.nickname}</strong><span>{text.profile}</span></div>
                            </div>
                        </div>
                    </section>
                    <section className="message-detail-panel">
                        {open && partner
                            ? <Conversation key={partner.userId} partner={partner} onActivity={onActivity} onBack={() => setPartner(null)} />
                            : (
                                <div className="message-empty-state">
                                    <div className="message-empty-icon"><i className="ti ti-mail-opened"></i></div>
                                    <strong>{text.pick}</strong>
                                    <p>{text.pickHint}</p>
                                </div>
                            )}
                    </section>
                </div>
            </Modal>
            <ComposeModal onSent={notifyMessagesChanged} />
        </>
    );
}

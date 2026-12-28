import { useEffect, useState } from "react";
import { useLanguage, formatPhone, LANGUAGES } from "../i18n.js";
import { apiRequest, clearSession, fetchMyPage, getAuthToken, saveUser } from "../api.js";
import "../styles/profile-edit.css";

const messages = {
    ko: {
        title: "프로필 수정", description: "마이페이지에 표시되는 회원 정보를 수정합니다.",
        name: "이름", nickname: "닉네임", phone: "전화번호", birth: "생년월일", gender: "성별",
        male: "남성", female: "여성", photo: "프로필 사진", passwordChange: "비밀번호 변경",
        currentPassword: "현재 비밀번호", newPassword: "새 비밀번호", newPasswordConfirm: "새 비밀번호 확인",
        socialPasswordDescription: "비밀번호는 가입한 소셜 서비스에서 변경할 수 있습니다.",
        cancel: "취소", save: "수정 완료", saving: "수정 중...", backAria: "돌아가기",
        nameRequired: "이름을 입력해주세요.", nicknameRequired: "닉네임을 입력해주세요.",
        phoneRequired: "전화번호를 입력해주세요.", birthRequired: "생년월일을 선택해주세요.",
        genderRequired: "성별을 선택해주세요.",
        passwordAllRequired: "비밀번호 변경 시 세 항목을 모두 입력해주세요.",
        passwordLength: "새 비밀번호는 8자 이상이어야 합니다.",
        passwordMismatch: "새 비밀번호가 서로 다릅니다.",
        passwordSame: "현재 비밀번호와 다른 비밀번호를 입력해주세요.",
        socialLogin: "계정으로 로그인 중", success: "프로필이 수정되었습니다."
    },
    ja: {
        title: "プロフィール編集", description: "マイページに表示される会員情報を編集します。",
        name: "名前", nickname: "ニックネーム", phone: "電話番号", birth: "生年月日", gender: "性別",
        male: "男性", female: "女性", photo: "プロフィール写真", passwordChange: "パスワード変更",
        currentPassword: "現在のパスワード", newPassword: "新しいパスワード", newPasswordConfirm: "新しいパスワード（確認）",
        socialPasswordDescription: "パスワードは登録したSNSサービス側で変更できます。",
        cancel: "キャンセル", save: "変更を保存", saving: "保存中...", backAria: "戻る",
        nameRequired: "名前を入力してください。", nicknameRequired: "ニックネームを入力してください。",
        phoneRequired: "電話番号を入力してください。", birthRequired: "生年月日を選択してください。",
        genderRequired: "性別を選択してください。",
        passwordAllRequired: "パスワード変更時は3項目すべて入力してください。",
        passwordLength: "新しいパスワードは8文字以上で入力してください。",
        passwordMismatch: "新しいパスワードが一致しません。",
        passwordSame: "現在のパスワードとは異なるパスワードを入力してください。",
        socialLogin: "アカウントでログイン中", success: "プロフィールを更新しました。"
    },
    en: {
        title: "Edit Profile", description: "Update the member information shown on My Page.",
        name: "Name", nickname: "Nickname", phone: "Phone", birth: "Date of birth", gender: "Gender",
        male: "Male", female: "Female", photo: "Profile photo", passwordChange: "Change password",
        currentPassword: "Current password", newPassword: "New password", newPasswordConfirm: "Confirm new password",
        socialPasswordDescription: "Change your password through the social service you signed up with.",
        cancel: "Cancel", save: "Save changes", saving: "Saving...", backAria: "Go back",
        nameRequired: "Please enter your name.", nicknameRequired: "Please enter your nickname.",
        phoneRequired: "Please enter your phone number.", birthRequired: "Please select your date of birth.",
        genderRequired: "Please select your gender.",
        passwordAllRequired: "Fill in all three password fields to change your password.",
        passwordLength: "Your new password must be at least 8 characters.",
        passwordMismatch: "The new passwords do not match.",
        passwordSame: "Please enter a password different from your current password.",
        socialLogin: "account signed in", success: "Your profile has been updated."
    }
};

export default function ProfileEdit() {
    const { language, setLanguage, t } = useLanguage(messages);
    const [provider, setProvider] = useState("LOCAL");
    const [photoUrl, setPhotoUrl] = useState(null);
    const [photo, setPhoto] = useState(null);
    const [form, setForm] = useState({
        userName: "", userNickname: "", userPhone: "", birth: "", sex: "",
        currentPassword: "", newPassword: "", newPasswordConfirm: ""
    });
    const [message, setMessage] = useState({ text: "", success: false });
    const [saving, setSaving] = useState(false);
    const isSocial = provider !== "LOCAL";

    useEffect(() => {
        if (!getAuthToken()) {
            window.location.href = "/";
            return;
        }
        fetchMyPage()
            .then(user => {
                setForm(prev => ({
                    ...prev,
                    userName: user?.name || "",
                    userNickname: user?.nickname || "",
                    userPhone: formatPhone(user?.phone || ""),
                    birth: user?.birth || "",
                    sex: user?.sex === true || user?.sex === false ? String(user.sex) : ""
                }));
                setProvider(user?.provider || "LOCAL");
                setPhotoUrl(user?.photoUrl || null);
                saveUser(user);
            })
            .catch(error => {
                console.error("프로필 정보를 불러오지 못했습니다.", error);
                clearSession();
                setTimeout(() => { window.location.href = "/"; }, 1000);
            });
    }, []);

    // 선택한 사진 미리보기 URL은 바뀌거나 언마운트될 때 해제한다.
    useEffect(() => {
        if (!photo) return;
        const url = URL.createObjectURL(photo);
        setPhotoUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [photo]);

    const update = event => {
        const { name, value } = event.target;
        setForm(prev => ({ ...prev, [name]: name === "userPhone" ? formatPhone(value) : value }));
    };

    const handleSubmit = async event => {
        event.preventDefault();
        const fail = key => setMessage({ text: t(key), success: false });
        setMessage({ text: "", success: false });

        const userName = form.userName.trim();
        const userNickname = form.userNickname.trim();
        const userPhone = form.userPhone.trim();
        if (!userName) return fail("nameRequired");
        if (!userNickname) return fail("nicknameRequired");
        if (!userPhone) return fail("phoneRequired");
        if (!form.birth) return fail("birthRequired");
        if (form.sex !== "true" && form.sex !== "false") return fail("genderRequired");

        const { currentPassword, newPassword, newPasswordConfirm } = form;
        const wantsPasswordChange = !isSocial && Boolean(currentPassword || newPassword || newPasswordConfirm);
        if (wantsPasswordChange) {
            if (!currentPassword || !newPassword || !newPasswordConfirm) return fail("passwordAllRequired");
            if (newPassword.length < 8) return fail("passwordLength");
            if (newPassword !== newPasswordConfirm) return fail("passwordMismatch");
            if (currentPassword === newPassword) return fail("passwordSame");
        }

        const formData = new FormData();
        formData.append("userName", userName);
        formData.append("userNickname", userNickname);
        formData.append("userPhone", userPhone.replace(/\D/g, ""));
        formData.append("birth", form.birth);
        formData.append("sex", form.sex);
        if (wantsPasswordChange) {
            formData.append("currentPassword", currentPassword);
            formData.append("newPassword", newPassword);
            formData.append("newPasswordConfirm", newPasswordConfirm);
        }
        if (photo) formData.append("photo", photo);

        setSaving(true);
        try {
            await apiRequest("/user/mypage/edit", { method: "PUT", auth: true, body: formData });
            if (wantsPasswordChange) clearSession(); // 비밀번호를 바꾸면 기존 토큰이 무효라 다시 로그인한다
            else {
                const latestUser = await fetchMyPage();
                setProvider(latestUser?.provider || "LOCAL");
                saveUser(latestUser);
            }
            setMessage({ text: t("success"), success: true });
            setTimeout(() => { window.location.href = wantsPasswordChange ? "/?login=1" : "/"; }, 700);
        } catch (error) {
            console.error("프로필 수정 실패:", error);
            setMessage({ text: error.message || "Profile update failed.", success: false });
        } finally {
            setSaving(false);
        }
    };

    const passwordInput = (name, autoComplete, className) => (
        <label className={className}>
            <span>{t(name)}</span>
            <input
                type="password" id={name} name={name} autoComplete={autoComplete}
                minLength={name === "currentPassword" ? undefined : 8}
                value={form[name]} onChange={update}
            />
        </label>
    );

    return (
        <main className="profile-edit-page">
            <section className="profile-edit-card">
                <div className="profile-edit-toolbar">
                    <div className="language-switcher" role="group" aria-label="Language">
                        {LANGUAGES.map(([code, label]) => (
                            <button
                                key={code} type="button"
                                className={`language-option${code === language ? " active" : ""}`}
                                onClick={() => setLanguage(code)}
                            >
                                {label}
                            </button>
                        ))}
                    </div>

                    <a href="/" className="back-button" aria-label={t("backAria")}>
                        <i className="ti ti-arrow-left"></i>
                    </a>
                </div>
                <a href="/" className="back-button" aria-label={t("backAria")}>
                    <i className="ti ti-arrow-left"></i>
                </a>

                <div className="page-heading">
                    <div className={`profile-edit-avatar${photoUrl ? " has-photo" : ""}`}>
                        {photoUrl
                            ? <img src={photoUrl} alt="Profile" className="profile-edit-avatar-image" />
                            : <i className="ti ti-user"></i>}
                    </div>

                    <div>
                        <h1>{t("title")}</h1>
                        <p>{t("description")}</p>
                        <div className="social-account-badge" hidden={!isSocial}>
                            {isSocial ? `${provider} ACCOUNT` : ""}
                        </div>
                    </div>
                </div>

                <form id="profileEditForm" onSubmit={handleSubmit}>
                    <label>
                        <span>{t("name")}</span>
                        <input type="text" name="userName" autoComplete="name" value={form.userName} onChange={update} required />
                    </label>

                    <label>
                        <span>{t("nickname")}</span>
                        <input type="text" name="userNickname" value={form.userNickname} onChange={update} required />
                    </label>

                    <label>
                        <span>{t("phone")}</span>
                        <input type="tel" name="userPhone" autoComplete="tel" value={form.userPhone} onChange={update} required />
                    </label>

                    <label>
                        <span>{t("birth")}</span>
                        <input type="date" name="birth" value={form.birth} onChange={update} required />
                    </label>

                    <fieldset className="profile-gender-field">
                        <legend><span>{t("gender")}</span> <b>*</b></legend>
                        <div className="profile-gender-options">
                            {[["true", "ti-gender-male", "male"], ["false", "ti-gender-female", "female"]].map(([value, icon, key]) => (
                                <label key={value}>
                                    <input type="radio" name="sex" value={value} checked={form.sex === value} onChange={update} />
                                    <span>
                                        <i className={`ti ${icon}`}></i>
                                        <span>{t(key)}</span>
                                    </span>
                                </label>
                            ))}
                        </div>
                    </fieldset>

                    <label className="profile-photo-field">
                        <span>{t("photo")}</span>
                        <div className="profile-photo-input">
                            <input type="file" accept="image/*" onChange={event => event.target.files?.[0] && setPhoto(event.target.files[0])} />
                        </div>
                    </label>

                    <div className="local-password-section" hidden={isSocial}>
                        <div className="form-divider">
                            <span>{t("passwordChange")}</span>
                        </div>
                        <div className="password-grid">
                            {passwordInput("currentPassword", "current-password")}
                            {passwordInput("newPassword", "new-password")}
                            {passwordInput("newPasswordConfirm", "new-password", "password-confirm-field")}
                        </div>
                    </div>

                    <div className="social-password-guide" hidden={!isSocial}>
                        <i className="ti ti-shield-lock"></i>
                        <div>
                            <strong>{`${provider} ${t("socialLogin")}`}</strong>
                            <span>{t("socialPasswordDescription")}</span>
                        </div>
                    </div>

                    <p className={message.success ? "form-message success" : "form-message"} aria-live="polite">{message.text}</p>

                    <div className="form-actions">
                        <a href="/" className="cancel-button">{t("cancel")}</a>
                        <button type="submit" className="save-button" disabled={saving}>
                            {saving ? t("saving") : t("save")}
                        </button>
                    </div>
                </form>
            </section>
        </main>
    );
}

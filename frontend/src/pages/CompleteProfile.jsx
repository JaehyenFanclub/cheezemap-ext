import { useEffect, useState } from "react";
import { useLanguage, formatPhone, LANGUAGES } from "../i18n.js";
import { apiRequest, clearSession, fetchMyPage, getAuthToken, saveUser } from "../api.js";
import "../styles/complete-profile.css";

const messages = {
    ko: {
        title: "추가 정보 입력",
        description: "맞춤 장소 추천을 위해 필요한 정보를 확인해주세요.",
        name: "이름", email: "이메일", nickname: "닉네임", phone: "전화번호",
        birth: "생년월일", gender: "성별", male: "남성", female: "여성",
        notice: "이미 소셜 계정에서 받은 정보는 자동으로 입력됩니다. 비밀번호는 소셜 서비스에서 관리됩니다.",
        submit: "가입 완료",
        required: "닉네임, 전화번호, 생년월일, 성별을 모두 입력해주세요.",
        success: "추가 정보 저장이 완료되었습니다.",
        incomplete: "필수 정보가 아직 모두 저장되지 않았습니다. 입력값을 다시 확인해주세요."
    },
    ja: {
        title: "追加情報の入力",
        description: "おすすめ場所のパーソナライズに必要な情報を確認してください。",
        name: "名前", email: "メールアドレス", nickname: "ニックネーム", phone: "電話番号",
        birth: "生年月日", gender: "性別", male: "男性", female: "女性",
        notice: "SNSから取得できた情報は自動入力されます。パスワードは各SNSサービスで管理されます。",
        submit: "登録を完了",
        required: "ニックネーム、電話番号、生年月日、性別をすべて入力してください。",
        success: "追加情報を保存しました。",
        incomplete: "必須情報がまだすべて保存されていません。入力内容を確認してください。"
    },
    en: {
        title: "Complete your profile",
        description: "Please confirm the information needed for personalized place recommendations.",
        name: "Name", email: "Email", nickname: "Nickname", phone: "Phone",
        birth: "Date of birth", gender: "Gender", male: "Male", female: "Female",
        notice: "Information provided by your social account is filled automatically. Your password is managed by the social provider.",
        submit: "Complete sign-up",
        required: "Please enter nickname, phone, date of birth, and gender.",
        success: "Your profile has been completed.",
        incomplete: "Some required profile information is still missing. Please check your entries."
    }
};

function backToLogin() {
    clearSession();
    window.location.replace("/?login=1");
}

export default function CompleteProfile() {
    const { language, setLanguage, t } = useLanguage(messages);
    const [provider, setProvider] = useState("");
    const [form, setForm] = useState({ userName: "", email: "", userNickname: "", userPhone: "", birth: "", sex: "" });
    const [message, setMessage] = useState({ text: "", success: false });
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (!getAuthToken()) {
            window.location.replace("/?login=1");
            return;
        }
        fetchMyPage()
            .then(user => {
                if (!user) return backToLogin();
                // 이미 입력이 끝났거나 일반(로컬) 계정이면 홈으로
                if (user.profileComplete === true || user.provider === "LOCAL") {
                    window.location.replace("/");
                    return;
                }
                if (!user.provider) return backToLogin();

                setForm({
                    userName: user.name || "",
                    email: user.email || "",
                    userNickname: user.nickname || "",
                    userPhone: formatPhone(user.phone || ""),
                    birth: user.birth || "",
                    sex: user.sex === true || user.sex === false ? String(user.sex) : ""
                });
                saveUser(user);
                setProvider(user.provider);
            })
            .catch(backToLogin);
    }, []);

    const update = event => {
        const { name, value } = event.target;
        setForm(prev => ({ ...prev, [name]: name === "userPhone" ? formatPhone(value) : value }));
    };

    const handleSubmit = async event => {
        event.preventDefault();
        setMessage({ text: "", success: false });

        const userNickname = form.userNickname.trim();
        const userPhone = form.userPhone.replace(/\D/g, "");
        if (!userNickname || !userPhone || !form.birth || !form.sex) {
            setMessage({ text: t("required"), success: false });
            return;
        }

        const formData = new FormData();
        formData.append("userName", form.userName.trim() || "소셜 사용자");
        formData.append("userNickname", userNickname);
        formData.append("userPhone", userPhone);
        formData.append("birth", form.birth);
        formData.append("sex", form.sex);

        setSubmitting(true);
        try {
            await apiRequest("/user/mypage/edit", { method: "PUT", auth: true, body: formData });
            const latestUser = await fetchMyPage();
            saveUser(latestUser);

            // 백엔드 profileComplete를 최종 기준으로 사용한다.
            if (latestUser?.profileComplete !== true) {
                setMessage({ text: t("incomplete"), success: false });
                return;
            }
            setMessage({ text: t("success"), success: true });
            setTimeout(() => window.location.replace("/"), 500);
        } catch (error) {
            setMessage({ text: error.message, success: false });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <main className="complete-profile-page">
            <section className="complete-profile-card" hidden={!provider}>
                <div className="complete-profile-top">
                    <a href="/" className="brand">
                        <img src="/png/cheese-map-logo.png" alt="" />
                        <strong>CHEESE MAP</strong>
                    </a>

                    <div className="language-switcher">
                        {LANGUAGES.map(([code, label]) => (
                            <button key={code} type="button" className={code === language ? "active" : ""} onClick={() => setLanguage(code)}>
                                {label}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="heading">
                    <span>{provider || "SOCIAL"}</span>
                    <h1>{t("title")}</h1>
                    <p>{t("description")}</p>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="form-grid">
                        <label>
                            <span>{t("name")}</span>
                            <input type="text" name="userName" value={form.userName} onChange={update} required />
                        </label>

                        <label>
                            <span>{t("email")}</span>
                            <input type="email" value={form.email} readOnly />
                        </label>

                        <label>
                            <span><span>{t("nickname")}</span> <b>*</b></span>
                            <input type="text" name="userNickname" maxLength={20} value={form.userNickname} onChange={update} required />
                        </label>

                        <label>
                            <span><span>{t("phone")}</span> <b>*</b></span>
                            <input type="tel" name="userPhone" maxLength={13} placeholder="010-0000-0000" value={form.userPhone} onChange={update} required />
                        </label>

                        <label>
                            <span><span>{t("birth")}</span> <b>*</b></span>
                            <input type="date" name="birth" value={form.birth} onChange={update} required />
                        </label>

                        <fieldset>
                            <legend><span>{t("gender")}</span> <b>*</b></legend>
                            <div className="gender-options">
                                {[["true", "ti-gender-male", "male"], ["false", "ti-gender-female", "female"]].map(([value, icon, key]) => (
                                    <label key={value}>
                                        <input type="radio" name="sex" value={value} checked={form.sex === value} onChange={update} />
                                        <span><i className={`ti ${icon}`}></i><span>{t(key)}</span></span>
                                    </label>
                                ))}
                            </div>
                        </fieldset>
                    </div>

                    <p className="notice">{t("notice")}</p>

                    <p className={message.success ? "form-message success" : "form-message"} aria-live="polite">{message.text}</p>

                    <button type="submit" className="submit-button" disabled={submitting}>
                        <span>{t("submit")}</span>
                        <i className="ti ti-arrow-right"></i>
                    </button>
                </form>
            </section>
        </main>
    );
}

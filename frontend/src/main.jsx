import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route } from "react-router-dom";

// 페이지별 CSS가 전역이라 서로 섞이지 않도록 페이지 단위로 lazy 로드한다.
const MapPage = lazy(() => import("./pages/MapPage.jsx"));
const Signup = lazy(() => import("./pages/Signup.jsx"));
const ProfileEdit = lazy(() => import("./pages/ProfileEdit.jsx"));
const CompleteProfile = lazy(() => import("./pages/CompleteProfile.jsx"));

createRoot(document.getElementById("root")).render(
    <StrictMode>
        <BrowserRouter>
            <Suspense fallback={null}>
                <Routes>
                    <Route path="/" element={<MapPage />} />
                    <Route path="/signup" element={<Signup />} />
                    <Route path="/profile-edit" element={<ProfileEdit />} />
                    <Route path="/complete-profile" element={<CompleteProfile />} />
                </Routes>
            </Suspense>
        </BrowserRouter>
    </StrictMode>
);

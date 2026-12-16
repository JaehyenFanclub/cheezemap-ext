import { apiRequest } from "../api.js";

// 일정 API (/api/schedules). suggest는 Gemini 때문에 10~30초 걸릴 수 있다.
export const suggestSchedule = body => apiRequest("/api/schedules/suggest", { method: "POST", auth: true, body });
export const listSchedules = () => apiRequest("/api/schedules", { auth: true });
export const getSchedule = id => apiRequest(`/api/schedules/${id}`, { auth: true });
export const deleteSchedule = id => apiRequest(`/api/schedules/${id}`, { method: "DELETE", auth: true });

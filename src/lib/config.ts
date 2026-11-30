/** Kurum ayarları. Kurum e-posta alan adı sunucudan gelir (useAuth().domain). */
export { ACADEMIC_TITLES, type AcademicTitle, isAllowedEmail, anyEmailAllowed, passwordProblem, generatePassword, PASSWORD_RULES_TEXT } from "../../shared/constants";

/** Fakülte alanında öneri olarak gösterilir; listede olmayan da yazılabilir. */
export const FACULTY_SUGGESTIONS = [
  "Mühendislik ve Mimarlık Fakültesi",
  "İktisadi ve İdari Bilimler Fakültesi",
  "Fen-Edebiyat Fakültesi",
  "Sağlık Bilimleri Fakültesi",
  "Hukuk Fakültesi",
  "Güzel Sanatlar Fakültesi",
  "İletişim Fakültesi",
  "Meslek Yüksekokulu",
];


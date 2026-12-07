/** Arayüz ve sunucunun ortak kullandığı sabitler. */

/** Bir dosyanın öğrencilere görünür kaldığı süre */
export const SHARE_DURATION_MS = 3 * 60 * 60 * 1000;

/** Tek dosya için en büyük boyut */
export const MAX_FILE_BYTES = 500 * 1024 * 1024;

/** Bir akademisyenin açabileceği en fazla ders sayısı ve ders adı uzunluğu */
export const MAX_COURSES = 30;
export const COURSE_NAME_MAX = 80;

export const ACADEMIC_TITLES = ["Prof. Dr.", "Doç. Dr.", "Dr. Öğr. Üyesi", "Öğr. Gör.", "Öğr. Gör. Dr.", "Arş. Gör.", "Arş. Gör. Dr."] as const;
export type AcademicTitle = (typeof ACADEMIC_TITLES)[number];

/** Ders kodu deneme sınırı: bu pencerede bu kadar hatalı denemeden sonra kilit */
export const CODE_ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
export const CODE_MAX_FAILED = 10;

/** Giriş deneme sınırı (IP + e-posta başına) */
export const LOGIN_ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
export const LOGIN_MAX_FAILED = 8;

export const MIN_PASSWORD_LENGTH = 8;

/** ALLOWED_EMAIL_DOMAIN boş ya da "*" ise her e-posta adresiyle kayıt olunabilir. */
export function anyEmailAllowed(domain: string): boolean {
  const d = (domain || "").trim();
  return d === "" || d === "*";
}

export function isAllowedEmail(email: string, domain: string): boolean {
  const e = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return false;
  if (anyEmailAllowed(domain)) return true;
  // Sadece tam alan adı; alt alan adları (ör. öğrenci adresleri) reddedilir.
  return e.split("@")[1] === domain.trim().toLowerCase();
}

export const PASSWORD_RULES_TEXT = "En az 8 karakter; büyük harf, küçük harf, rakam ve sembol (ör. ! . ? *) içermeli. 1234, abcd, qwer, aaaa gibi ardışık ya da tekrarlı diziler kullanılamaz.";

const KEYBOARD_ROWS = ["qwertyuıopğü", "asdfghjklşi", "zxcvbnmöç", "qwertyuiop", "asdfghjkl", "zxcvbnm", "1234567890"];

/** 4 ve üzeri ardışık (1234, abcd, 4321), tekrarlı (aaaa) ya da klavye sırası (qwer, asdf) dizisi var mı */
function hasSequence(pw: string): boolean {
  const s = pw.toLocaleLowerCase("tr");
  for (let i = 0; i + 4 <= s.length; i++) {
    const w = s.slice(i, i + 4);
    const c = Array.from(w, (ch) => ch.codePointAt(0)!);
    const d = c[1] - c[0];
    if ((d === 0 || d === 1 || d === -1) && c[2] - c[1] === d && c[3] - c[2] === d) return true;
    const rev = Array.from(w).reverse().join("");
    if (KEYBOARD_ROWS.some((row) => row.includes(w) || row.includes(rev))) return true;
  }
  return false;
}

/** Şifre kurallara uymuyorsa nedenini döner, uyuyorsa null. */
export function passwordProblem(pw: string): string | null {
  if (pw.length < MIN_PASSWORD_LENGTH) return `Şifre en az ${MIN_PASSWORD_LENGTH} karakter olmalı.`;
  if (pw.length > 200) return "Şifre en fazla 200 karakter olabilir.";
  if (!/\p{Lu}/u.test(pw)) return "Şifre en az bir büyük harf içermeli.";
  if (!/\p{Ll}/u.test(pw)) return "Şifre en az bir küçük harf içermeli.";
  if (!/\p{Nd}/u.test(pw)) return "Şifre en az bir rakam içermeli.";
  if (!/[^\p{L}\p{N}\s]/u.test(pw)) return "Şifre en az bir sembol içermeli (ör. ! . ? * -).";
  if (hasSequence(pw)) return "Şifrede 1234, abcd, qwer, aaaa gibi ardışık ya da tekrarlı diziler olamaz.";
  return null;
}

/** Kurallara uyan, okunması kolay rastgele geçici şifre (tarayıcı ve Worker'da çalışır). */
export function generatePassword(len = 12): string {
  const sets = ["abcdefghjkmnpqrstuvwxyz", "ABCDEFGHJKLMNPQRSTUVWXYZ", "23456789", "!?*-+#"];
  const all = sets.join("");
  const randInt = (n: number) => {
    const buf = new Uint8Array(1);
    const limit = 256 - (256 % n);
    do crypto.getRandomValues(buf);
    while (buf[0] >= limit);
    return buf[0] % n;
  };
  const pick = (chars: string) => chars[randInt(chars.length)];
  for (;;) {
    const out = sets.map(pick);
    while (out.length < len) out.push(pick(all));
    for (let i = out.length - 1; i > 0; i--) {
      const j = randInt(i + 1);
      [out[i], out[j]] = [out[j], out[i]];
    }
    const pw = out.join("");
    if (!passwordProblem(pw)) return pw;
  }
}

/**
 * Demo arka ucu: her şey bu tarayıcıda (localStorage) tutulur.
 * GitHub Pages'teki tanıtım sürümü bununla çalışır. Gerçek API ile aynı
 * davranışı taklit eder (onay bekleyen kayıt, hız sınırı, 3 saat kuralı...).
 */
import { ACADEMIC_TITLES, CODE_ATTEMPT_WINDOW_MS, CODE_MAX_FAILED, COURSE_NAME_MAX, MAX_COURSES, MAX_FILE_BYTES, SHARE_DURATION_MS, generatePassword, isAllowedEmail, passwordProblem } from "../../../shared/constants";
import type { AcademicProfile } from "../types";
import { ApiError, type AccountStatus, type AcademicRow, type Backend, type Course, type FileItem, type Me, startDownload } from "./types";

export const DEMO_EMAIL_DOMAIN = "universite.edu.tr";
const KEY = "3saat-demo-v4";

interface DemoUser extends Me {
  password: string;
  createdAt: number;
}
interface DemoCourse extends Course {
  ownerId: string;
}
interface DemoFile extends FileItem {
  ownerId: string;
}
interface DB {
  users: DemoUser[];
  courses: DemoCourse[];
  files: DemoFile[];
  session: string | null;
  failed: number[];
}

const uid = () => crypto.randomUUID();
const wait = (ms = 300) => new Promise((r) => setTimeout(r, ms));

function sixDigits(taken: Set<string>) {
  const buf = new Uint32Array(1);
  let c = "";
  do {
    crypto.getRandomValues(buf);
    c = String(buf[0] % 1_000_000).padStart(6, "0");
  } while (taken.has(c));
  return c;
}

function seed(): DB {
  const now = Date.now();
  const min = 60_000;
  const day = 24 * 60 * min;
  const MB = 1024 * 1024;
  const u = (p: Partial<DemoUser> & Pick<DemoUser, "title" | "name" | "email">, daysAgo: number): DemoUser => ({
    id: uid(), role: "academic", status: "active", faculty: "", department: "", password: "demo1234", createdAt: now - daysAgo * day, ...p,
  });
  const admin = u({ role: "admin", title: "", name: "Enes", email: "admin@3saat.demo", department: "Sistem Yöneticisi" }, 40);
  const ayse = u({ title: "Dr. Öğr. Üyesi", name: "Ayşe Yılmaz", email: "ayse@3saat.demo", faculty: "Mühendislik ve Mimarlık Fakültesi", department: "Bilgisayar Mühendisliği" }, 52);
  const others = [
    u({ title: "Prof. Dr.", name: "Mehmet Kaya", email: "mkaya@3saat.demo", faculty: "Fen-Edebiyat Fakültesi", department: "Matematik" }, 49),
    u({ title: "Öğr. Gör.", name: "Zeynep Demir", email: "zdemir@3saat.demo", faculty: "Mühendislik ve Mimarlık Fakültesi", department: "Elektrik-Elektronik Mühendisliği" }, 22),
    u({ title: "Doç. Dr.", name: "Ali Şahin", email: "asahin@3saat.demo", faculty: "İktisadi ve İdari Bilimler Fakültesi", department: "İşletme" }, 9),
    u({ title: "Öğr. Gör. Dr.", name: "Can Öztürk", email: "cozturk@3saat.demo", status: "disabled", faculty: "Meslek Yüksekokulu", department: "Bilgisayar Programcılığı" }, 3),
    u({ title: "Arş. Gör.", name: "Elif Koç", email: `ekoc@${DEMO_EMAIL_DOMAIN}`, status: "pending", faculty: "Fen-Edebiyat Fakültesi", department: "Kimya" }, 0),
  ];
  const c = (owner: DemoUser, name: string, code: string, daysAgo: number): DemoCourse => ({ id: uid(), ownerId: owner.id, name, code, createdAt: now - daysAgo * day });
  const veri = c(ayse, "Veri Yapıları", "482791", 50);
  const algo = c(ayse, "Algoritma Analizi", "139057", 50);
  const prog = c(ayse, "Programlamaya Giriş · B Şubesi", "860244", 30);
  const courses = [veri, algo, prog, c(others[0], "Diferansiyel Denklemler", "305618", 45), c(others[1], "Devre Analizi Lab", "771204", 20), c(others[2], "Pazarlama İlkeleri", "590331", 8)];
  const f = (course: DemoCourse, name: string, size: number, mime: string, sharedAgoMin: number | null, uploadedAgoMin: number): DemoFile => ({
    id: uid(), ownerId: course.ownerId, courseId: course.id, name, size, mime, uploadedAt: now - uploadedAgoMin * min, sharedAt: sharedAgoMin === null ? null : now - sharedAgoMin * min,
  });
  return {
    users: [admin, ayse, ...others],
    courses,
    files: [
      f(veri, "Hafta6_Ders_Notlari.pdf", 4.2 * MB, "application/pdf", 154, 154),
      f(veri, "Hafta6_Sunum.pptx", 38 * MB, "application/vnd.openxmlformats-officedocument.presentationml.presentation", 168, 168),
      f(algo, "Odev3_Sorular.docx", 0.8 * MB, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", 40, 40),
      f(algo, "Veri_Seti.xlsx", 2.1 * MB, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", 30, 30),
      f(algo, "Tahta_Fotografi.jpg", 3.4 * MB, "image/jpeg", 12, 12),
      f(veri, "Hafta5_Ders_Notlari.pdf", 3.9 * MB, "application/pdf", 7 * day / min, 7 * day / min),
      f(algo, "Ara_Sinav_Cevaplar.pdf", 1.1 * MB, "application/pdf", 11 * day / min, 11 * day / min),
      f(prog, "Proje_Sablonu.zip", 54 * MB, "application/zip", null, 14 * day / min),
      f(courses[3], "Diferansiyel_Denklemler_H4.pdf", 6 * MB, "application/pdf", 20, 20),
      f(courses[4], "Lab_Foyu_4.docx", 0.6 * MB, "application/msword", 90, 90),
    ],
    session: null,
    failed: [],
  };
}

let db: DB = (() => {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as DB;
  } catch {
    /* yoksay */
  }
  return seed();
})();
const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    /* yoksay */
  }
};
const blobs = new Map<string, Blob>();

export function resetDemo() {
  db = seed();
  blobs.clear();
  save();
  location.reload();
}

const isActiveFile = (f: FileItem, now = Date.now()) => f.sharedAt !== null && now - f.sharedAt < SHARE_DURATION_MS;

function sessionUser(): DemoUser {
  const u = db.users.find((x) => x.id === db.session);
  if (!u || u.status !== "active") throw new ApiError("unauthorized", "Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.");
  return u;
}
function toMe(u: DemoUser): Me {
  const { password: _p, createdAt: _c, ...rest } = u;
  return rest;
}
function ownCourse(id: string) {
  const u = sessionUser();
  const c = db.courses.find((x) => x.id === id && x.ownerId === u.id);
  if (!c) throw new ApiError("not_found", "Ders bulunamadı.");
  return c;
}
function courseName(name: string) {
  const n = name.normalize("NFC").replace(/\s+/g, " ").trim();
  if (!n) throw new ApiError("invalid", "Ders adı gerekli.");
  if (n.length > COURSE_NAME_MAX) throw new ApiError("invalid", `Ders adı en fazla ${COURSE_NAME_MAX} karakter olabilir.`);
  return n;
}
const newCode = () => sixDigits(new Set(db.courses.map((c) => c.code)));
const courseOut = ({ ownerId: _o, ...c }: DemoCourse): Course => c;
function requireAdmin() {
  if (sessionUser().role !== "admin") throw new ApiError("forbidden", "Bu işlem için yetkiniz yok.");
}
function ownFile(id: string) {
  const u = sessionUser();
  const f = db.files.find((x) => x.id === id && x.ownerId === u.id);
  if (!f) throw new ApiError("not_found", "Dosya bulunamadı.");
  return f;
}
function validate(p: AcademicProfile, password: string) {
  if (!(ACADEMIC_TITLES as readonly string[]).includes(p.title)) throw new ApiError("invalid", "Lütfen unvanınızı seçin.");
  if (p.name.trim().length < 3) throw new ApiError("invalid", "Ad Soyad en az 3 karakter olmalı.");
  if (p.faculty.trim().length < 2) throw new ApiError("invalid", "Fakülte / yüksekokul gerekli.");
  if (p.department.trim().length < 2) throw new ApiError("invalid", "Bölüm gerekli.");
  const problem = passwordProblem(password);
  if (problem) throw new ApiError("invalid", problem);
  if (db.users.some((u) => u.email === p.email.trim().toLowerCase())) throw new ApiError("exists", "Bu e-posta ile zaten bir hesap var.");
}
function addUser(p: AcademicProfile, password: string, status: AccountStatus) {
  db.users.push({
    id: uid(), role: "academic", status, title: p.title, name: p.name.trim(), email: p.email.trim().toLowerCase(), faculty: p.faculty.trim(), department: p.department.trim(),
    password, createdAt: Date.now(),
  });
  save();
}
function fakeDownload(f: FileItem) {
  const blob = blobs.get(f.id) ?? new Blob([`3Saat tanıtım sürümü\n\n"${f.name}" için örnek içerik. Gerçek sistemde dosya kapalı depodan 2 dakika geçerli bir bağlantıyla iner.\n`], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  startDownload(url, blobs.has(f.id) ? f.name : `${f.name}.ornek.txt`);
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
function courseByCode(code: string) {
  const now = Date.now();
  db.failed = db.failed.filter((t) => now - t < CODE_ATTEMPT_WINDOW_MS);
  if (db.failed.length >= CODE_MAX_FAILED) throw new ApiError("rate_limited", "Çok fazla hatalı deneme.", db.failed[0] + CODE_ATTEMPT_WINDOW_MS);
  const course = /^\d{6}$/.test(code) ? db.courses.find((c) => c.code === code) : undefined;
  const owner = course && db.users.find((u) => u.id === course.ownerId && u.status === "active" && u.role === "academic");
  if (!course || !owner) {
    db.failed.push(now);
    save();
    throw new ApiError("not_found", "Ders kodu bulunamadı. Lütfen kontrol edip tekrar deneyin.");
  }
  return { course, owner };
}

export const demoBackend: Backend = {
  demo: true,
  config: async () => ({ allowedEmailDomain: DEMO_EMAIL_DOMAIN, archiveRetentionDays: 180 }),

  me: async () => {
    const u = db.users.find((x) => x.id === db.session);
    return u && u.status === "active" ? toMe(u) : null;
  },
  login: async (email, password) => {
    await wait();
    const u = db.users.find((x) => x.email === email.trim().toLowerCase());
    if (!u || u.password !== password) throw new ApiError("invalid", "E-posta veya şifre hatalı.");
    if (u.status === "pending") throw new ApiError("pending", "Hesabınız yönetici onayı bekliyor.");
    if (u.status === "disabled") throw new ApiError("inactive", "Hesabınız yönetici tarafından dondurulmuş.");
    db.session = u.id;
    save();
    return toMe(u);
  },
  logout: async () => {
    db.session = null;
    save();
  },
  register: async (p, password) => {
    await wait();
    if (!isAllowedEmail(p.email, DEMO_EMAIL_DOMAIN)) throw new ApiError("domain", `Sadece @${DEMO_EMAIL_DOMAIN} uzantılı kurumsal e-posta ile kayıt olunabilir.`);
    validate(p, password);
    addUser(p, password, "pending");
  },
  updateProfile: async (p) => {
    await wait();
    const u = sessionUser();
    if (!(ACADEMIC_TITLES as readonly string[]).includes(p.title)) throw new ApiError("invalid", "Lütfen unvanınızı seçin.");
    if (p.name.trim().length < 3) throw new ApiError("invalid", "Ad Soyad en az 3 karakter olmalı.");
    Object.assign(u, { title: p.title, name: p.name.trim(), faculty: p.faculty.trim(), department: p.department.trim() });
    save();
  },
  changePassword: async (currentPassword, newPassword) => {
    await wait();
    const u = sessionUser();
    if (currentPassword !== u.password) throw new ApiError("invalid", "Mevcut şifreniz hatalı.");
    const problem = passwordProblem(newPassword);
    if (problem) throw new ApiError("invalid", problem);
    u.password = newPassword;
    save();
  },

  courses: async () => {
    const u = sessionUser();
    return db.courses.filter((c) => c.ownerId === u.id).sort((a, b) => a.createdAt - b.createdAt).map(courseOut);
  },
  createCourse: async (name) => {
    await wait(200);
    const u = sessionUser();
    if (db.courses.filter((c) => c.ownerId === u.id).length >= MAX_COURSES) throw new ApiError("limit", `En fazla ${MAX_COURSES} ders açabilirsiniz.`);
    const c: DemoCourse = { id: uid(), ownerId: u.id, name: courseName(name), code: newCode(), createdAt: Date.now() };
    db.courses.push(c);
    save();
    return courseOut(c);
  },
  renameCourse: async (id, name) => {
    await wait(200);
    const c = ownCourse(id);
    c.name = courseName(name);
    save();
    return courseOut(c);
  },
  regenerateCourseCode: async (id) => {
    await wait();
    const c = ownCourse(id);
    c.code = newCode();
    save();
    return courseOut(c);
  },
  removeCourse: async (id) => {
    await wait();
    const c = ownCourse(id);
    db.files.filter((f) => f.courseId === c.id).forEach((f) => blobs.delete(f.id));
    db.files = db.files.filter((f) => f.courseId !== c.id);
    db.courses = db.courses.filter((x) => x.id !== c.id);
    save();
  },
  myFiles: async () => {
    const u = sessionUser();
    return { files: db.files.filter((f) => f.ownerId === u.id).map(({ ownerId: _o, ...f }) => f), serverTime: Date.now() };
  },
  upload: async (courseId, file, onProgress) => {
    const u = sessionUser();
    const course = ownCourse(courseId);
    if (file.size > MAX_FILE_BYTES) throw new ApiError("too_large", "Dosya 500 MB sınırını aşıyor.");
    const steps = 12 + Math.min(20, Math.floor(file.size / (4 * 1024 * 1024)));
    for (let i = 1; i <= steps; i++) {
      await wait(80);
      onProgress(Math.round((i / steps) * 100));
    }
    const rec: DemoFile = { id: uid(), ownerId: u.id, courseId: course.id, name: file.name, size: file.size, mime: file.type || "application/octet-stream", uploadedAt: Date.now(), sharedAt: Date.now() };
    blobs.set(rec.id, file);
    db.files.push(rec);
    save();
  },
  reshare: async (id, courseId) => {
    await wait(200);
    const f = ownFile(id);
    if (courseId) f.courseId = ownCourse(courseId).id;
    f.sharedAt = Date.now();
    save();
  },
  stop: async (id) => {
    await wait(200);
    ownFile(id).sharedAt = null;
    save();
  },
  remove: async (id) => {
    await wait(200);
    ownFile(id);
    db.files = db.files.filter((f) => f.id !== id);
    blobs.delete(id);
    save();
  },
  downloadOwn: async (id) => fakeDownload(ownFile(id)),

  studentFiles: async (code) => {
    await wait(450);
    const { course, owner } = courseByCode(code);
    const now = Date.now();
    return {
      courseName: course.name,
      ownerName: owner.title ? `${owner.title} ${owner.name}` : owner.name,
      ownerDepartment: owner.department,
      files: db.files
        .filter((f) => f.courseId === course.id && isActiveFile(f, now))
        .sort((a, b) => (b.sharedAt ?? 0) - (a.sharedAt ?? 0))
        .map(({ id, name, size, mime }) => ({ id, name, size, mime })),
    };
  },
  studentDownload: async (code, fileId) => {
    await wait(150);
    const { course } = courseByCode(code);
    const f = db.files.find((x) => x.id === fileId && x.courseId === course.id);
    if (!f) throw new ApiError("not_found", "Dosya bulunamadı.");
    if (!isActiveFile(f)) throw new ApiError("expired", "Bu dosyanın paylaşım süresi doldu.");
    fakeDownload(f);
  },

  admin: {
    academics: async () => {
      requireAdmin();
      const now = Date.now();
      return db.users
        .filter((u) => u.role === "academic")
        .map((u): AcademicRow => {
          const fs = db.files.filter((f) => f.ownerId === u.id);
          return {
            id: u.id, email: u.email, status: u.status, title: u.title, name: u.name, faculty: u.faculty, department: u.department, createdAt: u.createdAt,
            fileCount: fs.length, activeCount: fs.filter((f) => isActiveFile(f, now)).length, bytes: fs.reduce((s, f) => s + f.size, 0),
          };
        })
        .sort((a, b) => (a.status === "pending" ? -1 : 0) - (b.status === "pending" ? -1 : 0) || b.createdAt - a.createdAt);
    },
    stats: async () => {
      requireAdmin();
      const now = Date.now();
      const ac = db.users.filter((u) => u.role === "academic");
      return {
        academics: ac.length,
        pending: ac.filter((u) => u.status === "pending").length,
        activeFiles: db.files.filter((f) => isActiveFile(f, now)).length,
        bytes: db.files.reduce((s, f) => s + f.size, 0),
      };
    },
    create: async (p, password) => {
      await wait();
      requireAdmin();
      if (!/^\S+@\S+\.\S+$/.test(p.email.trim())) throw new ApiError("invalid", "Geçerli bir e-posta girin.");
      validate(p, password);
      addUser(p, password, "active");
    },
    approve: async (id) => {
      await wait(250);
      requireAdmin();
      const u = db.users.find((x) => x.id === id && x.status === "pending");
      if (!u) throw new ApiError("state", "Bu hesap onay beklemiyor.");
      u.status = "active";
      save();
    },
    setActive: async (id, active) => {
      await wait(250);
      requireAdmin();
      const u = db.users.find((x) => x.id === id && x.role === "academic");
      if (u && u.status !== "pending") u.status = active ? "active" : "disabled";
      save();
    },
    resetPassword: async (id) => {
      await wait();
      requireAdmin();
      const u = db.users.find((x) => x.id === id);
      if (!u) throw new ApiError("not_found", "Akademisyen bulunamadı.");
      u.password = generatePassword();
      save();
      return u.password;
    },
    remove: async (id) => {
      await wait();
      requireAdmin();
      db.users = db.users.filter((u) => u.id !== id);
      db.courses = db.courses.filter((c) => c.ownerId !== id);
      db.files = db.files.filter((f) => f.ownerId !== id);
      save();
    },
  },
};

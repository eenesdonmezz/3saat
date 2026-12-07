import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Copy, Download, Forward, Pencil, Plus, QrCode, RefreshCw, Search, Share, Square, Trash2, Upload, User as UserIcon } from "lucide-react";
import { EmptyState, FileBadge, Header, Spinner } from "../components/ui";
import { Modal } from "../components/Modal";
import { QrModal } from "../components/QrModal";
import { useToast } from "../components/Toast";
import { useNow } from "../lib/hooks";
import { backend, type Course, type FileItem, type Me } from "../lib/backend";
import { useAuth } from "../lib/auth";
import { COURSE_NAME_MAX, MAX_FILE_BYTES, SHARE_DURATION_MS, formatBytes, formatCode, formatDate, formatRemaining, formatTime } from "../lib/format";
import { displayName, type AcademicProfile } from "../lib/types";
import { PASSWORD_RULES_TEXT, passwordProblem } from "../lib/config";
import { ProfileFields } from "../components/ProfileFields";

interface UploadItem { key: string; courseId: string; name: string; pct: number; status: "uploading" | "done" | "error"; error?: string }

const isActive = (f: FileItem, now: number) => f.sharedAt !== null && now - f.sharedAt < SHARE_DURATION_MS;
const remainingMs = (f: FileItem, now: number) => (f.sharedAt === null ? 0 : f.sharedAt + SHARE_DURATION_MS - now);

/** Son seçilen ders bu tarayıcıda hatırlanır: hoca paneli açınca kaldığı dersten devam eder. */
const lastCourseKey = (userId: string) => `3saat-son-ders-${userId}`;

export default function Panel() {
  const { me: user, setMe, retentionDays } = useAuth();
  const [clockSkew, setClockSkew] = useState(0);
  const now = useNow() + clockSkew;
  const nav = useNavigate();
  const toast = useToast();
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseId, setCourseIdState] = useState<string | null>(null);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState<"active" | "archive">("active");
  const [q, setQ] = useState("");
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [drag, setDrag] = useState(false);
  const [confirmRegen, setConfirmRegen] = useState(false);
  const [toDelete, setToDelete] = useState<FileItem | null>(null);
  const [toMove, setToMove] = useState<FileItem | null>(null);
  const [courseForm, setCourseForm] = useState<{ mode: "new" | "edit"; name: string } | null>(null);
  const [confirmCourseDelete, setConfirmCourseDelete] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const setCourseId = useCallback(
    (id: string | null) => {
      setCourseIdState(id);
      if (id && user) {
        try {
          localStorage.setItem(lastCourseKey(user.id), id);
        } catch {
          /* yoksay */
        }
      }
    },
    [user],
  );

  const reload = useCallback(async () => {
    try {
      const [cs, r] = await Promise.all([backend.courses(), backend.myFiles()]);
      setCourses(cs);
      setFiles(r.files);
      setClockSkew(r.serverTime - Date.now());
      setCourseIdState((cur) => {
        if (cur && cs.some((c) => c.id === cur)) return cur;
        let saved: string | null = null;
        try {
          saved = user ? localStorage.getItem(lastCourseKey(user.id)) : null;
        } catch {
          /* yoksay */
        }
        return cs.find((c) => c.id === saved)?.id ?? cs[0]?.id ?? null;
      });
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setLoaded(true);
    }
  }, [toast, user]);

  useEffect(() => {
    if (user?.role === "academic") reload();
  }, [user?.role, reload]);

  const course = courses.find((c) => c.id === courseId) ?? null;

  const activeByCourse = useMemo(() => {
    const m = new Map<string, number>();
    files.forEach((f) => f.courseId && isActive(f, now) && m.set(f.courseId, (m.get(f.courseId) ?? 0) + 1));
    return m;
  }, [files, now]);

  const { active, archive, courseFiles } = useMemo(() => {
    const cf = files.filter((f) => f.courseId === courseId);
    const match = (f: FileItem) => f.name.toLocaleLowerCase("tr").includes(q.toLocaleLowerCase("tr"));
    const a = cf.filter((f) => isActive(f, now)).sort((x, y) => (y.sharedAt ?? 0) - (x.sharedAt ?? 0));
    const r = cf.filter((f) => !isActive(f, now)).sort((x, y) => (y.sharedAt ?? y.uploadedAt) - (x.sharedAt ?? x.uploadedAt));
    return { active: a.filter(match), archive: r.filter(match), courseFiles: cf };
  }, [files, courseId, now, q]);
  const courseActive = courseId ? activeByCourse.get(courseId) ?? 0 : 0;
  const courseBytes = courseFiles.reduce((s, f) => s + f.size, 0);
  const otherActive = courses.filter((c) => c.id !== courseId && (activeByCourse.get(c.id) ?? 0) > 0);

  if (!user) return <Navigate to="/giris" replace />;
  if (user.role === "admin") return <Navigate to="/yonetim" replace />;

  const run = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    try {
      await fn();
      await reload();
      toast(ok);
      return true;
    } catch (e) {
      toast((e as Error).message, "error");
      return false;
    } finally {
      setBusy(null);
    }
  };

  const saveCourse = async () => {
    if (!courseForm) return;
    const name = courseForm.name.trim();
    if (!name) return toast("Ders adı gerekli.", "error");
    setBusy("course");
    try {
      if (courseForm.mode === "new") {
        const c = await backend.createCourse(name);
        await reload();
        setCourseId(c.id);
        setTab("active");
        toast(`"${c.name}" eklendi. Kodu: ${formatCode(c.code)}`);
      } else if (course) {
        await backend.renameCourse(course.id, name);
        await reload();
        toast("Ders adı güncellendi");
      }
      setCourseForm(null);
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(null);
    }
  };

  const startUploads = (list: FileList | null) => {
    if (!list?.length || !course) return;
    const target = course;
    setTab("active");
    Array.from(list).forEach((file) => {
      const key = crypto.randomUUID();
      const tooBig = file.size > MAX_FILE_BYTES;
      setUploads((u) => [...u, { key, courseId: target.id, name: file.name, pct: 0, status: tooBig ? "error" : "uploading", error: tooBig ? "500 MB sınırını aşıyor" : undefined }]);
      if (tooBig) return;
      backend
        .upload(target.id, file, (pct) => setUploads((u) => u.map((x) => (x.key === key ? { ...x, pct } : x))))
        .then(() => {
          reload();
          setUploads((u) => u.map((x) => (x.key === key ? { ...x, status: "done", pct: 100 } : x)));
          setTimeout(() => setUploads((u) => u.filter((x) => x.key !== key)), 2500);
        })
        .catch((e: Error) => setUploads((u) => u.map((x) => (x.key === key ? { ...x, status: "error", error: e.message } : x))));
    });
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDrag(false);
    startUploads(e.dataTransfer.files);
  };

  const courseUploads = uploads.filter((u) => u.courseId === courseId);

  return (
    <div className="min-h-screen">
      <Header
        right={
          <>
            <span className="hidden text-zinc-500 sm:inline">{displayName(user)}</span>
            <button className="btn-icon" title="Hesap ayarları" aria-label="Hesap ayarları" onClick={() => setAccountOpen(true)}><UserIcon className="h-4 w-4" /></button>
            <button className="btn-ghost" onClick={async () => { await backend.logout().catch(() => {}); setMe(null); nav("/"); }}>Çıkış</button>
          </>
        }
      />
      <main className="mx-auto max-w-5xl p-5 sm:p-8">
        {!loaded ? (
          <div className="space-y-6" aria-busy="true">
            <div className="flex gap-2">{[0, 1, 2].map((i) => <div key={i} className="h-9 w-32 animate-pulse rounded-lg bg-zinc-100" />)}</div>
            <div className="h-28 animate-pulse rounded-xl bg-zinc-100" />
            <div className="h-40 animate-pulse rounded-xl bg-zinc-50" />
          </div>
        ) : courses.length === 0 ? (
          <FirstCourse busy={busy === "course"} onCreate={async (name) => {
            setBusy("course");
            try {
              const c = await backend.createCourse(name);
              await reload();
              setCourseId(c.id);
              toast(`"${c.name}" eklendi`);
            } catch (e) {
              toast((e as Error).message, "error");
            } finally {
              setBusy(null);
            }
          }} />
        ) : (
          <>
            {/* Dersler */}
            <nav className="-mx-5 mb-6 flex gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" aria-label="Dersleriniz">
              {courses.map((c) => {
                const n = activeByCourse.get(c.id) ?? 0;
                const sel = c.id === courseId;
                return (
                  <button
                    key={c.id}
                    onClick={() => { setCourseId(c.id); setQ(""); }}
                    aria-current={sel ? "true" : undefined}
                    className={`flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-sm transition ${sel ? "border-zinc-950 bg-zinc-950 text-white" : "border-zinc-200 hover:border-zinc-400"}`}
                  >
                    <span className="max-w-[14rem] truncate">{c.name}</span>
                    {n > 0 && (
                      <span className={`flex items-center gap-1 font-mono text-[11px] ${sel ? "text-emerald-300" : "text-emerald-600"}`} title={`${n} dosya şu anda paylaşımda`}>
                        <span className="h-1.5 w-1.5 rounded-full bg-current" />{n}
                      </span>
                    )}
                  </button>
                );
              })}
              <button className="flex shrink-0 items-center gap-1.5 rounded-lg border border-dashed border-zinc-300 px-3 py-2 text-sm text-zinc-500 hover:border-zinc-950 hover:text-zinc-950" onClick={() => setCourseForm({ mode: "new", name: "" })}>
                <Plus className="h-4 w-4" />Ders ekle
              </button>
            </nav>

            {course && (
              <>
                {/* Seçili dersin kodu */}
                <section className="flex flex-col justify-between gap-5 border-b border-zinc-100 pb-7 sm:flex-row sm:items-center">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h1 className="truncate text-lg font-semibold">{course.name}</h1>
                      <button className="btn-icon border-transparent p-1.5" title="Ders adını değiştir ya da dersi sil" aria-label="Dersi düzenle" onClick={() => setCourseForm({ mode: "edit", name: course.name })}><Pencil className="h-3.5 w-3.5" /></button>
                    </div>
                    <p className="eyebrow mt-3">Ders kodu</p>
                    <p className="mt-1 font-mono text-4xl tracking-[0.2em] sm:text-5xl">{formatCode(course.code)}</p>
                    <p className="mt-2 text-xs text-zinc-400">Bu kodu giren öğrenciler sadece bu derse paylaştığınız dosyaları görür.</p>
                  </div>
                  <div className="flex flex-col gap-3 sm:items-end">
                    <div className="flex flex-wrap gap-2">
                      <button className="btn-primary" onClick={() => setQrOpen(true)}><QrCode className="h-4 w-4" />QR göster</button>
                      <button className="btn-ghost" onClick={() => navigator.clipboard.writeText(course.code).then(() => toast("Ders kodu kopyalandı"), () => toast("Kopyalanamadı", "error"))}><Copy className="h-4 w-4" />Kopyala</button>
                      <button className="btn-ghost" onClick={() => setConfirmRegen(true)}><RefreshCw className="h-4 w-4" />Yenile</button>
                    </div>
                    <p className="text-sm text-zinc-500">
                      <span className="font-medium text-zinc-900">{courseActive}</span> aktif · <span className="font-medium text-zinc-900">{courseFiles.length - courseActive}</span> arşivde · <span className="font-medium text-zinc-900">{formatBytes(courseBytes)}</span>
                    </p>
                  </div>
                </section>

                {otherActive.length > 0 && (
                  <p className="mt-5 rounded-lg bg-zinc-50 px-3 py-2 text-xs text-zinc-500">
                    Başka derslerde de paylaşım sürüyor: {otherActive.map((c, i) => (
                      <span key={c.id}>{i > 0 && ", "}<button className="underline underline-offset-2 hover:text-zinc-950" onClick={() => setCourseId(c.id)}>{c.name}</button> ({activeByCourse.get(c.id)})</span>
                    ))}. O derslerin öğrencileri bu dersin dosyalarını görmez.
                  </p>
                )}

                {/* Yükleme alanı */}
                <section
                  className={`my-7 cursor-pointer rounded-xl border border-dashed px-4 py-9 text-center transition ${drag ? "border-zinc-950 bg-zinc-50" : "border-zinc-300 hover:border-zinc-950"}`}
                  onClick={() => inputRef.current?.click()}
                  onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
                  onDragLeave={() => setDrag(false)}
                  onDrop={onDrop}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
                >
                  <input ref={inputRef} type="file" multiple hidden onChange={(e) => { startUploads(e.target.files); e.target.value = ""; }} />
                  <Upload className="mx-auto h-[22px] w-[22px] text-zinc-400" />
                  <p className="mt-3 text-sm">Dosyaları sürükleyin ya da <span className="underline underline-offset-2">seçin</span></p>
                  <p className="mt-1 text-xs text-zinc-400">Her tür dosya · birden fazla · tek dosya en fazla 500 MB</p>
                  <p className="text-xs text-zinc-400">Yüklenen dosya <span className="font-medium text-zinc-600">{course.name}</span> dersine hemen 3 saatliğine paylaşılır.</p>
                  {courseUploads.length > 0 && (
                    <div className="mx-auto mt-5 max-w-md space-y-4 text-left" onClick={(e) => e.stopPropagation()}>
                      {courseUploads.map((u) => (
                        <div key={u.key}>
                          <div className="flex items-center justify-between gap-3 text-xs">
                            <span className="truncate">{u.name}</span>
                            <span className={`shrink-0 font-mono ${u.status === "error" ? "text-red-600" : u.status === "done" ? "text-emerald-600" : "text-zinc-500"}`}>
                              {u.status === "error" ? u.error : u.status === "done" ? "Paylaşıldı" : `${u.pct}%`}
                            </span>
                          </div>
                          <div className="mt-2 h-0.5 bg-zinc-100">
                            <div className={`h-0.5 transition-all ${u.status === "error" ? "bg-red-500" : u.status === "done" ? "bg-emerald-500" : "bg-zinc-950"}`} style={{ width: `${u.status === "error" ? 100 : u.pct}%` }} />
                          </div>
                        </div>
                      ))}
                      {courseUploads.some((u) => u.status === "error") && (
                        <button className="text-xs text-zinc-500 underline" onClick={() => setUploads((u) => u.filter((x) => !(x.status === "error" && x.courseId === courseId)))}>Hataları temizle</button>
                      )}
                    </div>
                  )}
                </section>

                {/* Sekmeler */}
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div className="flex gap-1 rounded-lg bg-zinc-100 p-1 text-sm" role="tablist">
                    {(["active", "archive"] as const).map((t) => (
                      <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`whitespace-nowrap rounded-md px-3 py-1.5 ${tab === t ? "bg-white font-medium shadow-sm" : "text-zinc-500"}`}>
                        {t === "active" ? `Aktif (${courseActive})` : `Arşiv (${courseFiles.length - courseActive})`}
                      </button>
                    ))}
                  </div>
                  <div className="relative w-40 sm:w-56">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-zinc-400" />
                    <input className="input py-1.5 pl-8" placeholder="Ara" value={q} onChange={(e) => setQ(e.target.value)} />
                  </div>
                </div>

                {tab === "active" ? (
                  active.length === 0 ? (
                    <EmptyState title={q ? "Sonuç yok" : "Bu derste şu anda paylaşılan dosya yok"} text={q ? "Aramanızla eşleşen aktif dosya bulunamadı." : "Yukarıdan bir dosya yükleyin ve bu dersin kodunu öğrencilerinizle paylaşın. Dosya 3 saat boyunca görünür."} />
                  ) : (
                    <ul className="card divide-y divide-zinc-100">
                      {active.map((f) => {
                        const rem = remainingMs(f, now);
                        return (
                          <li key={f.id} className="flex flex-wrap items-center gap-3 p-4 sm:flex-nowrap sm:gap-4">
                            <div className="flex min-w-0 flex-1 basis-full items-center gap-3 sm:basis-auto sm:gap-4">
                              <FileBadge name={f.name} />
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium">{f.name}</p>
                                <p className="mt-0.5 text-xs text-zinc-400">{formatBytes(f.size)} · {formatTime(f.sharedAt!)} paylaşıldı</p>
                              </div>
                            </div>
                            <div className="ml-auto flex items-center gap-2">
                              <span className={`font-mono text-xs ${rem < 30 * 60_000 ? "text-amber-600" : "text-zinc-500"}`} title="Öğrencilerin dosyayı görebileceği kalan süre">{formatRemaining(rem)} kaldı</span>
                              <button className="btn-icon" title="İndir" onClick={() => backend.downloadOwn(f.id).catch((e: Error) => toast(e.message, "error"))}><Download className="h-4 w-4" /></button>
                              <button className="btn-ghost" disabled={busy === f.id} onClick={() => run(f.id, () => backend.stop(f.id), "Paylaşım durduruldu, dosya arşive taşındı")}>
                                {busy === f.id ? <Spinner /> : <Square className="h-4 w-4" />}Durdur
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )
                ) : archive.length === 0 ? (
                  <EmptyState title={q ? "Sonuç yok" : "Arşiv boş"} text={q ? "Aramanızla eşleşen arşiv dosyası bulunamadı." : `Bu derste paylaşım süresi dolan dosyalar burada saklanır.${retentionDays > 0 ? ` Son paylaşımdan ${retentionDays} gün sonra otomatik silinir.` : ""}`} />
                ) : (
                  <>
                    {retentionDays > 0 && <p className="mb-3 text-xs text-zinc-500">Arşivdeki dosyalar son paylaşımdan {retentionDays} gün sonra otomatik silinir. Saklamak istediğiniz dosyaları indirin ya da tekrar paylaşın.</p>}
                    <ul className="card divide-y divide-zinc-100">
                      {archive.map((f) => (
                        <li key={f.id} className="flex flex-wrap items-center gap-3 p-4 sm:flex-nowrap sm:gap-4">
                          <div className="flex min-w-0 flex-1 basis-full items-center gap-3 sm:basis-auto sm:gap-4">
                            <FileBadge name={f.name} />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium">{f.name}</p>
                              <p className="mt-0.5 text-xs text-zinc-400">{formatBytes(f.size)} · {f.sharedAt ? `Son paylaşım ${formatDate(f.sharedAt)}` : "Paylaşım durduruldu"}</p>
                            </div>
                          </div>
                          <div className="ml-auto flex items-center gap-2">
                            <button className="btn-primary" disabled={busy === f.id} onClick={() => run(f.id, () => backend.reshare(f.id), "Tekrar paylaşıldı, 3 saat yeniden başladı")}>
                              {busy === f.id ? <Spinner light /> : <Share className="h-4 w-4" />}Tekrar paylaş
                            </button>
                            {courses.length > 1 && <button className="btn-icon" title="Başka bir derste paylaş" aria-label="Başka bir derste paylaş" onClick={() => setToMove(f)}><Forward className="h-4 w-4" /></button>}
                            <button className="btn-icon" title="İndir" onClick={() => backend.downloadOwn(f.id).catch((e: Error) => toast(e.message, "error"))}><Download className="h-4 w-4" /></button>
                            <button className="btn-icon text-red-600" title="Kalıcı sil" onClick={() => setToDelete(f)}><Trash2 className="h-4 w-4" /></button>
                          </div>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-3 text-xs text-zinc-400">Süresi dolan dosyalar öğrencilerden gizlenir ama silinmez. Siz silene kadar burada kalır.</p>
                  </>
                )}
              </>
            )}
          </>
        )}
      </main>

      {qrOpen && course && <QrModal courseName={course.name} code={course.code} onClose={() => setQrOpen(false)} />}

      <Modal
        open={confirmRegen && !!course}
        title="Ders kodunu yenile"
        onClose={() => setConfirmRegen(false)}
        footer={
          <>
            <button className="btn-ghost" onClick={() => setConfirmRegen(false)}>Vazgeç</button>
            <button className="btn-primary" disabled={busy === "regen"} onClick={async () => { if (await run("regen", () => backend.regenerateCourseCode(course!.id), "Yeni ders kodu oluşturuldu")) setConfirmRegen(false); }}>
              {busy === "regen" && <Spinner light />}Yenile
            </button>
          </>
        }
      >
        <span className="font-medium text-zinc-900">{course?.name}</span> için yeni bir 6 haneli kod oluşturulacak. Mevcut kod (<span className="font-mono text-zinc-900">{course ? formatCode(course.code) : ""}</span>) ve QR'ı anında geçersiz olur; bu dersin öğrencilerine yeni kodu bildirmeniz gerekir. Diğer derslerinizin kodları değişmez.
      </Modal>

      <Modal
        open={!!courseForm && !confirmCourseDelete}
        title={courseForm?.mode === "new" ? "Yeni ders" : "Dersi düzenle"}
        onClose={() => setCourseForm(null)}
        footer={
          <>
            {courseForm?.mode === "edit" && (
              <button className="btn-ghost mr-auto text-red-600" onClick={() => setConfirmCourseDelete(true)}><Trash2 className="h-4 w-4" />Dersi sil</button>
            )}
            <button className="btn-ghost" onClick={() => setCourseForm(null)}>Vazgeç</button>
            <button className="btn-primary" disabled={busy === "course"} onClick={saveCourse}>
              {busy === "course" && <Spinner light />}{courseForm?.mode === "new" ? "Ekle" : "Kaydet"}
            </button>
          </>
        }
      >
        <form onSubmit={(e) => { e.preventDefault(); saveCourse(); }} className="mt-3">
          <label className="label" htmlFor="course-name">Ders adı</label>
          <input
            id="course-name"
            className="input text-zinc-900"
            autoFocus
            maxLength={COURSE_NAME_MAX}
            placeholder="Örn. Veri Yapıları · A Şubesi"
            value={courseForm?.name ?? ""}
            onChange={(e) => setCourseForm((f) => (f ? { ...f, name: e.target.value } : f))}
          />
          <p className="mt-2 text-xs text-zinc-400">
            {courseForm?.mode === "new" ? "Her derse ayrı bir 6 haneli kod verilir. Aynı dersi farklı şubelere veriyorsanız şube başına ayrı ders açabilirsiniz." : "Öğrenciler kodu girince bu adı görür."}
          </p>
        </form>
      </Modal>

      <Modal
        open={confirmCourseDelete && !!course}
        title="Dersi sil"
        onClose={() => setConfirmCourseDelete(false)}
        footer={
          <>
            <button className="btn-ghost" onClick={() => setConfirmCourseDelete(false)}>Vazgeç</button>
            <button
              className="btn-danger"
              disabled={busy === "course-delete"}
              onClick={async () => {
                if (await run("course-delete", () => backend.removeCourse(course!.id), "Ders silindi")) {
                  setConfirmCourseDelete(false);
                  setCourseForm(null);
                }
              }}
            >
              {busy === "course-delete" ? <Spinner light /> : <Trash2 className="h-4 w-4" />}Sil
            </button>
          </>
        }
      >
        <span className="font-medium text-zinc-900">{course?.name}</span> dersi, kodu ve bu derse ait{" "}
        <span className="font-medium text-zinc-900">{courseFiles.length} dosya</span> (arşiv dahil) kalıcı olarak silinecek. Bu işlem geri alınamaz.
        {courseFiles.length > 0 && " Saklamak istediğiniz dosyaları önce indirin ya da başka bir derse taşıyın."}
      </Modal>

      <Modal open={!!toMove} title="Başka bir derste paylaş" onClose={() => setToMove(null)} footer={<button className="btn-ghost" onClick={() => setToMove(null)}>Vazgeç</button>}>
        <span className="font-medium text-zinc-900">{toMove?.name}</span> seçtiğiniz derse taşınır ve orada 3 saatliğine paylaşılır.
        <div className="mt-4 space-y-2">
          {courses.filter((c) => c.id !== toMove?.courseId).map((c) => (
            <button
              key={c.id}
              className="flex w-full items-center justify-between gap-3 rounded-lg border border-zinc-200 px-3 py-2.5 text-left text-sm text-zinc-900 hover:border-zinc-950"
              disabled={busy !== null}
              onClick={async () => {
                const f = toMove!;
                if (await run(f.id, () => backend.reshare(f.id, c.id), `"${c.name}" dersinde paylaşıldı`)) {
                  setToMove(null);
                  setCourseId(c.id);
                  setTab("active");
                }
              }}
            >
              <span className="truncate">{c.name}</span>
              <span className="shrink-0 font-mono text-xs text-zinc-400">{formatCode(c.code)}</span>
            </button>
          ))}
        </div>
      </Modal>

      <Modal
        open={!!toDelete}
        title="Kalıcı olarak sil"
        onClose={() => setToDelete(null)}
        footer={
          <>
            <button className="btn-ghost" onClick={() => setToDelete(null)}>Vazgeç</button>
            <button className="btn-danger" onClick={() => { const f = toDelete!; setToDelete(null); run(f.id, () => backend.remove(f.id), "Dosya kalıcı olarak silindi"); }}>
              <Trash2 className="h-4 w-4" />Sil
            </button>
          </>
        }
      >
        <span className="font-medium text-zinc-900">{toDelete?.name}</span> kalıcı olarak silinecek. Bu işlem geri alınamaz.
      </Modal>

      {accountOpen && <AccountModal user={user} onClose={() => setAccountOpen(false)} />}
    </div>
  );
}

/** Hiç dersi olmayan hoca için ilk adım. */
function FirstCourse({ busy, onCreate }: { busy: boolean; onCreate: (name: string) => void }) {
  const [name, setName] = useState("");
  return (
    <section className="mx-auto max-w-md py-10 text-center sm:py-16">
      <p className="eyebrow">Başlayalım</p>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight">İlk dersinizi ekleyin</h1>
      <p className="mt-2 text-sm text-zinc-500">Her derse ayrı bir 6 haneli kod verilir. Öğrenciler o dersin koduyla sadece o derse paylaştığınız dosyaları görür; arka arkaya derslerde materyaller birbirine karışmaz.</p>
      <form className="mt-8 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) onCreate(name); }}>
        <input className="input" autoFocus maxLength={COURSE_NAME_MAX} placeholder="Örn. Veri Yapıları" value={name} onChange={(e) => setName(e.target.value)} aria-label="Ders adı" />
        <button className="btn-primary shrink-0" disabled={busy || !name.trim()}>{busy ? <Spinner light /> : <Plus className="h-4 w-4" />}Ekle</button>
      </form>
      <p className="mt-3 text-xs text-zinc-400">Sonradan istediğiniz kadar ders ekleyebilir, adlarını değiştirebilirsiniz.</p>
    </section>
  );
}

export function AccountModal({ user, onClose }: { user: Me; onClose: () => void }) {
  const toast = useToast();
  const { refresh } = useAuth();
  const [p, setP] = useState<AcademicProfile>({ title: user.title, name: user.name, email: user.email, faculty: user.faculty, department: user.department });
  const [current, setCurrent] = useState("");
  const [pw, setPw] = useState("");
  const [saving, setSaving] = useState(false);
  const isAdmin = user.role === "admin";
  return (
    <Modal
      open
      title="Hesap ayarları"
      onClose={onClose}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>Vazgeç</button>
          <button
            className="btn-primary"
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              try {
                if (!isAdmin) await backend.updateProfile(p);
                if (pw || current) {
                  const problem = passwordProblem(pw);
                  if (problem) throw new Error(problem);
                  await backend.changePassword(current, pw);
                }
                await refresh();
                toast("Bilgileriniz kaydedildi");
                onClose();
              } catch (e) {
                toast((e as Error).message, "error");
              } finally {
                setSaving(false);
              }
            }}
          >
            {saving && <Spinner light />}Kaydet
          </button>
        </>
      }
    >
      <div className="mt-4">
        {!isAdmin && <ProfileFields value={p} onChange={setP} email="readonly" />}
        <p className={`text-xs font-medium text-zinc-900 ${isAdmin ? "" : "mt-6"}`}>Şifre değiştir</p>
        <label className="label mt-3">Mevcut şifre</label>
        <input type="password" className="input text-zinc-900" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
        <label className="label mt-3">Yeni şifre</label>
        <input type="password" className="input text-zinc-900" placeholder="En az 8 karakter" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
        <p className="mt-2 text-xs text-zinc-400">{PASSWORD_RULES_TEXT} Şifrenizi değiştirmek istemiyorsanız bu alanları boş bırakın.</p>
      </div>
    </Modal>
  );
}

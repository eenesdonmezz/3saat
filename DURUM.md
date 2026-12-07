# 3Saat · Kurulum durumu (30 Kasım 2026)

Bu dosya, projeyi devralan kişi ya da kodlama ajanı içindir. Önce `README.md`, `KURULUM.md` ve `docs/MIMARI.md`'yi oku.

## Yapılanlar

- Kod `gercek-altyapi` dalında. `main` dalı sadece GitHub Pages demosunu yayınlar (`npm run build:demo`, sunucuya bağlanmaz).
- Cloudflare'de yayında: https://3saat.ed-donmez3466.workers.dev
- D1 veritabanı `3saat` açıldı (`wrangler.jsonc` içindeki id), `migrations/0001_init.sql` uzaktaki veritabanına uygulandı.
- R2 deposu `3saat-dosyalar` açıldı, herkese kapalı.
- R2 CORS kuralı eklendi: origin `https://3saat.ed-donmez3466.workers.dev`, yöntemler PUT ve GET, başlık `content-type`.
- Gece temizlik işi (cron `17 3 * * *`) kurulu.

- Gizli değerler girildi (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `IP_HASH_SALT`); `/api/config` → `storageReady:true`. R2 token'ı Object Read & Write, sadece `3saat-dosyalar`.
- Kayıt her e-posta adresine açık (`ALLOWED_EMAIL_DOMAIN: "*"`, `wrangler.jsonc`). Kuruma kısıtlamak için alan adını yazıp `npm run deploy`.
- Şifre kuralları: en az 8 karakter, büyük/küçük harf, rakam, sembol; ardışık/tekrarlı/klavye dizileri yasak (`shared/constants.ts`).
- İlk yönetici hesabı açıldı.
- Canlı uçtan uca API testi geçti (30 Kasım 2026): kayıt, onaysız giriş engeli, onay, R2'ye doğrudan yükleme, öğrencinin kodla görüp indirmesi (Türkçe dosya adı), Durdur, Tekrar paylaş, yanlış kod reddi, silme. R2 CORS ön kontrolü doğru.

## Ders başına kod (1 Aralık 2026)

Bir hocanın birden çok dersi var. Tek kod kullanılınca, arka arkaya iki derste önceki dersin dosyaları 3 saat dolana kadar sonraki sınıfa da görünüyordu. Artık her dersin kendi kodu ve kendi dosyaları var.

- Şema: `migrations/0002_courses.sql` (`courses` tablosu, `files.course_id`, `course_codes` kaldırıldı). Geçişte her hocanın mevcut kodu, adı "Dersim" olan ilk dersinin kodu olur; öğrencilerin bildiği kod değişmez, mevcut dosyalar o derse bağlanır.
- Panel: ders sekmeleri, "Ders ekle", ders başına kod / **QR göster** (tam ekran, projeksiyon için) / Kopyala / Yenile, ders adı değiştirme ve silme, arşivden "Başka bir derste paylaş". Son açılan ders hatırlanır.
- Öğrenci: QR okutunca `#/k/<kod>` ile doğrudan derse girer; sayfada ders adı görünür.
- Yerelde test edildi: geçiş eski veriyle denendi, 48 adımlı API testi geçti (dersler arası sızıntı yok, başka hocanın dersine erişim yok, kod yenileme, taşıma, ders silme, 30 ders sınırı), arayüz masaüstü ve telefon genişliğinde denendi.
- **Canlıda (1 Aralık 2026).** `0002` uzaktaki D1'e uygulandı; mevcut 2 kod "Dersim" dersleri olarak korundu, 1 dosya kendi dersine bağlandı. Worker sürümü `bac336ac`. Geçiş öncesi yedek: `Documents\3saat-yedek\canli-yedek-2026-12-01.sql` (repoda değil).

## Kalanlar

1. **Telefondan ve okul ağından elle deneme.** Özellikle büyük bir dosya (100 MB+) yükleme ve projeksiyondan QR okutma.
2. **İsteğe bağlı.**
   - Adresteki `ed-donmez3466` alt alan adı Cloudflare'de değiştirilebilir (Workers & Pages → hesap alt alan adı). Değişirse R2 CORS kuralındaki origin de güncellenmeli.
   - `gercek-altyapi` dalı `main`'e birleştirilebilir; Pages demosu etkilenmez.

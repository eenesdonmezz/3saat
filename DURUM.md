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

## Kalanlar

1. **Telefondan ve okul ağından elle deneme.** Özellikle büyük bir dosya (100 MB+) yükleme.
2. **İsteğe bağlı.**
   - Adresteki `ed-donmez3466` alt alan adı Cloudflare'de değiştirilebilir (Workers & Pages → hesap alt alan adı). Değişirse R2 CORS kuralındaki origin de güncellenmeli.
   - `gercek-altyapi` dalı `main`'e birleştirilebilir; Pages demosu etkilenmez.

# 3Saat · Kurulum durumu (30 Kasım 2026)

Bu dosya, projeyi devralan kişi ya da kodlama ajanı içindir. Önce `README.md`, `KURULUM.md` ve `docs/MIMARI.md`'yi oku.

## Yapılanlar

- Kod `gercek-altyapi` dalında. `main` dalı sadece GitHub Pages demosunu yayınlar (`npm run build:demo`, sunucuya bağlanmaz).
- Cloudflare'de yayında: https://3saat.ed-donmez3466.workers.dev
- D1 veritabanı `3saat` açıldı (`wrangler.jsonc` içindeki id), `migrations/0001_init.sql` uzaktaki veritabanına uygulandı.
- R2 deposu `3saat-dosyalar` açıldı, herkese kapalı.
- R2 CORS kuralı eklendi: origin `https://3saat.ed-donmez3466.workers.dev`, yöntemler PUT ve GET, başlık `content-type`.
- Gece temizlik işi (cron `17 3 * * *`) kurulu.

## Eksikler (sırayla)

1. **R2 API token'ı ve gizli değerler.** `/api/config` şu an `storageReady:false` dönüyor, dosya yükleme çalışmaz.
   - R2 → API Tokens → Create: Object Read & Write, sadece `3saat-dosyalar`.
   - Worker'a Secret olarak: `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_ACCOUNT_ID`, `IP_HASH_SALT` (uzun rastgele metin).
   - Panelden (Workers & Pages → 3saat → Settings → Add variable → Secret) ya da `npx wrangler secret put <AD>` ile girilebilir.
   - Gizli değerler sohbete, dosyaya ya da depoya yazılmaz.
2. **İlk yönetici hesabı.** İki yol:
   - `npm run admin:create -- --email <e-posta> --name "<Ad Soyad>"` (şifreyi sadece terminale yazar), ya da
   - sitede kayıt ol, sonra D1 Console'da `UPDATE users SET role = 'admin', status = 'active' WHERE email = '<e-posta>';`
3. **Üniversitenin e-posta alan adı.** `ALLOWED_EMAIL_DOMAIN` panelde geçici olarak `gmail.com` yapıldı. Gerçek alan adı belli olunca hem panelde hem `wrangler.jsonc`'de güncellenmeli. Dikkat: `wrangler deploy` çalıştırılırsa paneldeki değişkenler `wrangler.jsonc`'deki değerlerle ezilir (şu an `universite.edu.tr`).
4. **Canlı test.** Akademisyen kaydı, yönetici onayı, dosya yükleme (büyük bir dosya dahil), öğrencinin kodla görüp indirmesi, Durdur, arşivden tekrar paylaş. Okul ağından ve telefondan da denenmeli.
5. **İsteğe bağlı.**
   - Adresteki `ed-donmez3466` alt alan adı Cloudflare'de değiştirilebilir (Workers & Pages → hesap alt alan adı). Değişirse CORS kuralındaki origin de güncellenmeli.
   - `gercek-altyapi` dalı `main`'e birleştirilebilir; Pages demosu etkilenmez.

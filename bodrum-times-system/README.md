# BODRUM TIMES sistem temeli

Bu ilk servis, kaynak sayfalarını tarar; başlık, açıklama, görsel URL'si ve kaynak bilgisini çıkarır; işletme felsefesine göre puanlar ve `publishMode: auto` durumunda doğrudan yayımlar.

## Çalıştırma

```powershell
cd C:\Users\kenul\Documents\Codex\2026-08-11\b\outputs\bodrum-times-system
npm.cmd start
```

Tarayıcıda `http://localhost:8787` açılır. Sağlanan taslak için varsayılan yönetim anahtarı yalnızca yerel kullanım içindir; yayına çıkmadan önce `data/store.json` içindeki anahtar değiştirilmeli, ardından ortam değişkenine taşınmalıdır.

## Uç noktalar

- `GET /api/health` – servis durumu ve sıradaki çalışma
- `GET /api/articles` – yayımlanan içerikler
- `POST /api/run` – manuel araştırmacı ajan turu (`x-admin-key` gerekir)
- `GET /api/config` – zamanlayıcı ve kaynaklar
- `PUT /api/config` – felsefe, zamanlayıcı ve kaynak güncellemesi (`x-admin-key` gerekir)
- `GET /api/admin/candidates` – insan onayı bekleyen adaylar (`x-admin-key` gerekir)
- `POST /api/articles/:id/approve` – insan onayı ver, Sayfa Editörü’nü çalıştır ve yayımla (`x-admin-key` gerekir)
- `GET /api/admin/runs` – tarama günlüğü (`x-admin-key` gerekir)

Tarayıcı arayüzü mevcut `../bodrum-times.html` dosyasını sunar.

## Sonraki tarama geliştirmesi

Her kaynak için `discoveryMode` alanı tutulur. Bu ilk sürüm `article` (doğrudan haber URL’si) ile çalışır. Sıradaki uygulama, RSS/Atom ve news sitemap modlarını ekleyerek yeni haber URL’lerini otomatik keşfetmektir. Böylece kaynak paneline yalnızca tek tek haber yerine RSS ya da sitemap adresi eklenir.

## Güvenlik ve yayın notu

Bu başlangıç sürümü yalnızca açıkça eklenmiş kaynakları istekler; site başına kullanıcı aracısı gönderir, robots.txt'de açıkça engellenen sayfayı pas geçer, kaynak URL'sini ve görsel URL'sini saklar. Üçüncü taraf görsellerini yeniden barındırmadan önce lisans/izin denetimi zorunludur. Gerçek yayın için veritabanı, oturum kimliği, kuyruk, rate-limit ve gözlemlenebilirlik eklenmelidir.
# BODRUM TIMES araştırma motoru

Bu dizin, araştırmacı ve sayfa editörü akışının yerel prototipidir. Yönetim anahtarı hiçbir zaman dosyada tutulmaz; çalıştırmadan önce ortam değişkeni olarak verilir.

```powershell
$env:ADMIN_KEY='guclu-ve-gizli-bir-anahtar'
npm start
```

Netlify'deki ilk yayın, yalnızca `outputs` içindeki halka açık portalı yayımlar. Bu motorun kalıcı veri katmanı ve Netlify Functions bağlantısı ayrı üretim adımında eklenecektir.

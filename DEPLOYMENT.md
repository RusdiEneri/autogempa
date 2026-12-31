# Menjalankan AutoGempa 24/7

AutoGempa menyediakan daemon dengan target pemeriksaan 60 detik. Daemon harus berjalan pada satu server yang tetap menyala dan memiliki penyimpanan persisten. Commit ke GitHub tidak otomatis membuat server tersebut.

## Pilih satu pengirim Discord

- Sebelum ada server, biarkan repository variable `MONITOR_MODE` kosong. GitHub Actions tetap melakukan lima pemeriksaan dengan target interval 60 detik selama job berjalan. Jadwal job lima-menitan dapat terlambat, sehingga tetap ada kemungkinan jeda antarjob.
- Saat berpindah ke server, ubah **Settings > Secrets and variables > Actions > Variables > MONITOR_MODE** menjadi `server`. Pada mode ini Actions hanya memproses data/README, satu pemeriksaan per job, tanpa mengirim Discord.
- Workflow tidak berjalan pada `push`, sehingga perubahan kode tidak mengirim alert atau mengubah checkpoint secara tidak sengaja.
- Tunggu job Actions yang masih mengirim Discord selesai sebelum memulai daemon. Jangan menjalankan dua server dengan webhook yang sama.
- File lock hanya melindungi proses yang berbagi `DATA_DIR`. Dua host atau dua volume berbeda tidak mempunyai deduplikasi bersama.

Status `status.json` mencatat kategori kegagalan di `error` dan sumber yang gagal di `failed_feeds`. Daemon mengutamakan sumber lain selama lima menit setelah HTTP 403. Jika semua sumber ditolak, monitor tetap mencoba pada pemeriksaan berikutnya.

## Docker Compose

Pasang Docker Engine dan Compose pada server Linux yang selalu aktif. Jalankan dari clone repository:

```sh
git clone https://github.com/RusdiEneri/autogempa.git
cd autogempa
cp .env.example .env
```

Isi `WEBHOOK_URL` di `.env` secara lokal. Jangan commit file tersebut. Gunakan webhook yang sudah di-regenerate jika token pernah dibagikan. `MIN_MAGNITUDE=0` memproses seluruh kejadian yang muncul di feed yang digunakan.

Untuk melanjutkan checkpoint GitHub tanpa mengirim ulang gempa terakhir, salin checkpoint **setelah job pengirim terakhir selesai** ke volume sebelum startup:

```sh
docker compose build
docker compose run --rm --no-deps --entrypoint node -v "$(pwd)/data:/seed:ro" autogempa --input-type=module -e '
  import fs from "node:fs";
  const destination = process.env.DATA_DIR + "/last.json";
  if (fs.existsSync(destination)) throw new Error("Volume sudah memiliki checkpoint; jangan ditimpa");
  fs.mkdirSync(process.env.DATA_DIR, { recursive: true });
  fs.copyFileSync("/seed/last.json", destination);
'
docker compose up -d
docker compose logs --tail=50 -f
```

Container berjalan sebagai user `node`, tidak membutuhkan port publik, dan menyimpan checkpoint, antrean, status, history, serta hasil README/shakemap di named volume `autogempa-data`. Docker mengelola nama lengkap volume dengan prefix project Compose. Jangan memakai `docker compose down -v`, karena itu menghapus state dan berisiko menyebabkan pengiriman ulang.

Pemeriksaan kesehatan:

```sh
docker compose ps
docker compose exec autogempa npm run health
docker compose exec autogempa cat /var/lib/autogempa/data/status.json
```

`status.json` memuat `error` dan `failed_feeds` untuk membedakan masalah pengambilan data, antrean Discord, dan penyimpanan. Periksa log untuk kode HTTP. Pada daemon, endpoint daftar yang menolak akses dengan HTTP 403 diistirahatkan selama lima menit bila ada alternatif.

Healthcheck gagal jika pemeriksaan terakhir gagal, feed hanya tersedia sebagian, antrean Discord belum habis, atau status sudah lebih tua dari tiga interval. Docker Compose tidak otomatis me-restart container hanya karena status `unhealthy`; gunakan monitoring eksternal dan periksa log. Proses daemon akan mencoba kembali pada slot berikutnya saat kegagalan jaringan biasa. `restart: unless-stopped` memulai ulang container jika proses keluar dan setelah Docker daemon kembali berjalan.

Saat memperbarui kode:

```sh
git pull --ff-only
docker compose up -d --build
```

Named volume dipertahankan. Jangan menyalin ulang checkpoint GitHub di atas state server yang sudah aktif.

## Node.js dan PM2

Alternatif tanpa Docker, gunakan Node.js 24 dan satu instance PM2:

```sh
npm ci
cp .env.example .env
# Isi WEBHOOK_URL di .env, lalu lakukan perpindahan MONITOR_MODE seperti di atas.
mkdir -p runtime/data
# Hanya untuk instalasi pertama, bila belum ada runtime/data/last.json:
cp -n data/last.json runtime/data/last.json
pm2 start ecosystem.config.cjs
pm2 save
```

`ecosystem.config.cjs` menggantikan konfigurasi `.js` lama karena project menggunakan ESM. Atur startup PM2 sesuai sistem operasi agar hidup lagi setelah reboot. `npm start` juga menjalankan daemon, tetapi terminal yang ditutup atau komputer yang sleep akan menghentikan pemantauan. `npm run once` hanya melakukan satu pemeriksaan; untuk memeriksa state daemon gunakan `DATA_DIR=runtime/data OUTPUT_DIR=runtime/output npm run once` saat daemon sedang berhenti.

## State dan perilaku pemulihan

| Pengaturan | Default | Fungsi |
| --- | --- | --- |
| `FETCH_INTERVAL` | `60000` | Target interval, boleh 30000 sampai 300000 ms |
| `RECOVERY_WINDOW_HOURS` | `24` | Batas umur kejadian baru yang boleh diberi notifikasi, 1 sampai 168 jam |
| `MIN_MAGNITUDE` | `0` | Ambang magnitudo Discord |
| `DATA_DIR` | `runtime/data` pada daemon | Checkpoint, outbox, history dan status |
| `OUTPUT_DIR` | `runtime/output` pada daemon | README dan shakemap hasil daemon |

Compose menetapkan interval dan path volume secara eksplisit di `docker-compose.yml`; ubah file itu jika perlu menyesuaikan nilai tersebut. Proses satu kali tanpa `.env` tetap memakai `data/` dan direktori project agar kompatibel dengan Actions.

Monitor mengambil feed gempa terbaru, daftar 15 M5+, dan daftar 15 gempa dirasakan dari BMKG, dengan fallback resmi lama. Kejadian diproses berdasarkan waktu, dideduplikasi lintas feed, disimpan sebelum dikirim, dan dihapus dari antrean hanya setelah Discord mengonfirmasi. Event terlambat yang masih ada di feed dan berada dalam jendela recovery dapat dikirim meskipun waktu kejadiannya lebih lama dari event paling baru. Migrasi checkpoint lama menggunakan waktu event terakhir sebagai batas awal agar tidak mengirim seluruh riwayat lama. Instalasi benar-benar kosong hanya mengirim event paling baru pada bootstrap.

ID kompatibel dengan versi sebelumnya: tanggal dan waktu kejadian. Revisi parameter untuk ID yang sama memperbarui README, bukan notifikasi baru. Dua kejadian berbeda pada detik yang sama belum dapat dibedakan oleh ID ini.

Feed daftar bukan arsip seluruh gempa. Event di luar cakupan M5+/dirasakan, event yang sudah keluar dari 15 entri, event sebelum batas bootstrap, serta event yang melewati jendela recovery masih dapat terlewat. Durasi offline yang panjang tidak bisa dipulihkan sepenuhnya dari API ini.

Antrean FIFO dikirim dengan anggaran waktu agar polling tidak menumpuk. Backlog yang belum selesai dilanjutkan pada pemeriksaan berikutnya; kegagalan pesan pertama menahan urutan pesan selanjutnya. Pantau `pending` dan log HTTP Discord. Exactly-once tidak dijamin: timeout setelah pesan diterima atau kegagalan disk setelah konfirmasi masih bisa menghasilkan duplikasi.

## Pemulihan checkpoint Actions

Workflow memeriksa hasil run sebelumnya sebelum mengirim Discord. Kegagalan jaringan biasa tetap dapat dicoba lagi otomatis jika langkah **Verify checkpoint publication** membuktikan semua perubahan checkpoint sudah dipush. Jika publikasi checkpoint tidak terkonfirmasi, workflow menahan pengiriman berikutnya agar pesan yang sudah diterima Discord tidak langsung dikirim ulang dari state lama.

1. Buka run gagal terakhir dan unduh artifact `bmkg-checkpoint-<run-id>` sebelum kedaluwarsa (3 hari). Jangan menjalankan ulang pengirim sebelum memeriksa state.
2. Bandingkan `last.json` dari artifact dengan `data/last.json` pada `main`, riwayat gempa, dan pesan Discord. Pertahankan event yang belum terkirim; jangan menimpa checkpoint yang lebih baru atau mengosongkan seluruh antrean.
3. Commit hasil rekonsiliasi ke `main`. Jika artifact tidak tersedia, verifikasi pesan Discord sebelum memutuskan event mana yang masih harus dikirim.
4. Jalankan **BMKG Monitor > Run workflow**, pilih satu pemeriksaan, lalu isi `reconciled_run` dengan ID run gagal terakhir yang ditunjukkan guard. Input ini adalah konfirmasi operator, bukan pemulihan otomatis. Untuk percobaan ulang run yang sama, guard juga memerlukan ID run tersebut.
5. Pastikan langkah publikasi checkpoint sukses, antrean habis, dan README memuat event terbaru. Setelah run sukses, jadwal berikutnya kembali berjalan tanpa input rekonsiliasi.

GitHub cron tetap dapat tertunda atau dilewati. Keberhasilan satu run tidak membuktikan interval pemeriksaan berikutnya tepat lima menit. Actions membutuhkan secret `WEBHOOK_URL` saat menjadi pengirim Discord; secret tersebut sengaja tidak diteruskan pada `MONITOR_MODE=server`.

## README GitHub dan backup

Daemon tidak membutuhkan kredensial GitHub dan tidak melakukan commit dari server. Hasil lokalnya berada di `OUTPUT_DIR`. Workflow Actions secara independen membaca feed BMKG dan memperbarui README/history GitHub menggunakan signed commit. Ini bukan backup identik outbox server: cadangkan volume persisten sendiri ke penyimpanan tepercaya, sebaiknya saat daemon berhenti. Artefak Actions saat gagal hanya berisi checkpoint Actions.

### Pindah kembali ke GitHub Actions

Failover Discord bersifat manual. Saat `MONITOR_MODE=server`, Actions tetap memperbarui README dan riwayat, tetapi tidak mengirim Discord atau memajukan checkpoint pengiriman `data/last.json`.

1. Hentikan daemon dan pastikan tidak ada proses yang masih mengirim Discord. Untuk Docker, gunakan `docker compose stop autogempa`.
2. Ekspor `last.json` terbaru dari penyimpanan daemon. Untuk Docker, gunakan `docker compose cp autogempa:/var/lib/autogempa/data/last.json ./data/last.json` dari clone yang sudah diperbarui. Untuk PM2, salin `runtime/data/last.json`. Jangan salin `status.json` atau file lock.
3. Commit dan pastikan checkpoint pengiriman yang baru sudah berada di `main`. Tetap gunakan `MONITOR_MODE=server` sampai tahap ini selesai. Bila checkpoint terbaru tidak tersedia, tinjau pesan Discord terakhir dan backup sebelum mengaktifkan pengirim cadangan. Checkpoint lama dapat menyebabkan gempa terkirim ulang.
4. Pastikan secret `WEBHOOK_URL` tersedia, lalu kosongkan `MONITOR_MODE`. Jalankan **BMKG Monitor > Run workflow** dengan satu pemeriksaan untuk memverifikasi perpindahan. Jangan memulai daemon kembali sebelum menjalankan prosedur perpindahan ke server.

## Verifikasi setelah startup

1. Jalankan `npm test` dan periksa `status.json` setelah server aktif.
2. Pastikan timestamp pemeriksaan terus berubah sekitar tiap 60 detik dan `pending` kembali ke nol setelah pengiriman.
3. Restart satu kali dan pastikan checkpoint bertahan serta tidak ada pengiriman ulang normal.
4. Pastikan hanya satu pengirim Discord aktif dan Actions menggunakan `MONITOR_MODE=server`.

Target 60 detik berlaku untuk polling saat daemon sehat, bukan jaminan waktu sejak gempa terjadi. Latensi publikasi BMKG, jaringan, rate limit Discord, dan downtime server masih menambah keterlambatan. Layanan ini bukan pengganti kanal peringatan resmi BMKG/BPBD.

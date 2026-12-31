# 🌍 AutoGempa - Informasi Gempa Terkini Indonesia

> Monitor gempa bumi Indonesia dari **BMKG**. Daemon mendukung target polling **60 detik** pada server yang selalu aktif. GitHub Actions memperbarui README sebagai jalur cadangan, bukan jaminan realtime. Lihat [panduan deployment](DEPLOYMENT.md).

**Update otomatis terakhir:** Kamis, 31 Desember 2026 pukul 10.23.22

---

## Gempa Terkini

| Parameter | Detail |
| --- | --- |
| 📊 **Magnitudo** | M 6.8 |
| 📍 **Wilayah** | Pusat gempa berada di laut 178 km Tenggara Trenggalek |
| 🕒 **Waktu** | 31 Des 2026, 09:16:57 WIB |
| 🧭 **Koordinat** | -9.69,111.77 |
| 📏 **Kedalaman** | 10 km |
| 🌊 **Potensi** | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 📡 **Dirasakan** | IV Blitar, IV Malang, IV Madiun, III-IV Nganjuk, III-IV Tulungagung, III-IV Trenggalek, III-IV Pacitan, III-IV Ngawi, III-IV Jember, III Banyuwangi, III Sleman, III Bantul, III Kota Denpasar, III Kuta, III Kuta Selatan, III Kab. Gianyar, III Karangasem, II-III Wonosobo, II-III Purbalingga, II-III Cilacap, II-III Purwokerto, II-III Banjarnegara, II-III Temanggung, II-III Wonogiri |
| 🔗 **Sumber** | [BMKG - InfoGempa Realtime](https://www.bmkg.go.id/gempabumi) |

### Peta Guncangan (Shakemap) BMKG

![Peta Guncangan (Shakemap) BMKG](assets/shakemap.jpg)

---

## 📜 Riwayat 15 Gempa Terakhir

| Waktu | Magnitudo | Wilayah | Kedalaman | Potensi |
| --- | --- | --- | --- | --- |
| 31 Des 2026 09:16:57 WIB | **M 6.8** | Pusat gempa berada di laut 178 km Tenggara Trenggalek | 10 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 27 Des 2026 09:30:33 WIB | **M 5.4** | 80 km BaratLaut PULAUKARATUNG-SULUT | 10 km | Tidak berpotensi tsunami |
| 27 Des 2026 04:08:33 WIB | **M 5.6** | 136 km TimurLaut LARANTUKA-NTT | 679 km | Tidak berpotensi tsunami |
| 26 Des 2026 04:52:21 WIB | **M 5.9** | Pusat gempa berada di laut 104 km Barat Laut Toli-Toli | 10 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 24 Des 2026 21:22:38 WIB | **M 5.4** | Pusat gempa berada di laut 99 km BaratDaya Kep-Mentawai | 10 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 24 Des 2026 21:37:10 WIB | **M 5.6** | 114 km BaratLaut PULAUKARATUNG-SULUT | 53 km | Tidak berpotensi tsunami |
| 23 Des 2026 20:28:36 WIB | **M 2.9** | Pusat gempa berada di darat 13 km barat Bukittinggi | 9 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 23 Des 2026 05:52:10 WIB | **M 3** | Pusat gempa berada di darat 5 km Barat Daya Kab. Cianjur | 9 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 22 Des 2026 16:30:16 WIB | **M 5.1** | Pusat gempa berada di laut 87 km Barat Daya Tanggamus | 18 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 22 Des 2026 09:21:26 WIB | **M 3.7** | Pusat gempa berada di darat 64 km Timur Laut Luwu utara | 4 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 20 Des 2026 13:45:43 WIB | **M 3.8** | Pusat gempa berada di laut 30 km timur Morowali | 5 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 19 Des 2026 13:03:03 WIB | **M 5.9** | Pusat gempa berada di laut 201 km barat daya Seram Bagian Timur | 15 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 18 Des 2026 18:39:42 WIB | **M 3.1** | Pusat gempa berada di darat 18 km selatan Bantul | 11 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 18 Des 2026 14:06:49 WIB | **M 6.8** | Pusat gempa berada di laut 103 km barat laut Saburaijua | 98 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 17 Des 2026 09:48:19 WIB | **M 2.8** | Pusat gempa berada di darat 9 km Barat Daya Kolaka Timur | 10 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |

---

## 🛠️ Cara Kerja Repository Ini

- Jalankan `npm start`, Docker Compose, atau PM2 pada server yang selalu aktif untuk target polling 60 detik. Lihat [DEPLOYMENT.md](DEPLOYMENT.md).
- Monitor membaca gempa terbaru serta daftar 15 gempa M5+ dan 15 gempa dirasakan untuk recovery event beruntun. Recovery tetap terbatas pada cakupan feed dan jendela waktu yang dikonfigurasi.
- Workflow `.github/workflows/bmkg.yml` dijadwalkan tiap **5 menit**. Set repository variable `MONITOR_MODE=server` setelah perpindahan terkontrol ke daemon agar Actions hanya memperbarui README tanpa mengirim Discord.
- Sumber utama: `https://www.bmkg.go.id/publik/gempa`, sesuai [dokumentasi BMKG](https://www.bmkg.go.id/data/gempabumi). Jika gagal, monitor mencoba endpoint resmi lama dan CDN dengan batas waktu total.
- HTTP 403 tidak diulang terus-menerus. Jika semua sumber gagal, pemeriksaan keluar dengan status gagal tanpa mengganti checkpoint gempa.
- Jadwal GitHub Actions bukan layanan real-time: job dapat tertunda atau dilewati. Untuk interval 60 detik sepanjang waktu, gunakan proses di server yang selalu aktif; loop di Actions hanya berlaku selama job berjalan.
- Jika terdeteksi gempa **baru**:
  - `README.md` di-generate ulang (info detail + shakemap),
  - gambar shakemap disimpan ke `assets/shakemap.jpg`,
  - riwayat disimpan di `data/history.json` (maksimal 15 gempa),
  - checkpoint ID disimpan di `data/last.json`,
  - semua di-commit & push otomatis ke branch `main`.
- **Fitur Self-Healing**: jika BMKG merilis parameter gempa lebih dulu dan gambar shakemap menyusul beberapa menit kemudian, sistem otomatis mengunduh shakemap susulan dan memperbarui `README.md` tanpa menduplikasi notifikasi.
- Notifikasi **Discord** tetap dikirim jika magnitudo ≥ `MIN_MAGNITUDE`.
- Antrean notifikasi berada di `data/last.json`. Item baru dihapus setelah Discord merespons sukses, sehingga kegagalan kirim dapat dicoba lagi pada pemeriksaan berikutnya.
- GitHub Actions membutuhkan secrets `WEBHOOK_URL` (opsional), `MIN_MAGNITUDE` (default `0`), dan `COMMIT_SIGNING_KEY` (wajib untuk signed commit). Pastikan token workflow boleh menulis ke `main`.
- Jika push checkpoint gagal, job berhenti dan menyimpan artifact checkpoint selama 3 hari. Periksa artifact dan commit remote sebelum menjalankan ulang; pengiriman Discord dan push Git tidak bisa dijadikan satu transaksi.
- Discord tidak menyediakan jaminan exactly-once pada alur ini. Timeout setelah pesan diterima atau runner berhenti sebelum checkpoint tersimpan masih dapat menyebabkan duplikasi.
- Jalankan `npm ci` lalu `npm test` untuk pengujian tanpa mengirim webhook produksi.

---

<div align="center">

Dibuat dengan ❤️ oleh [RusdiEneri](https://github.com/RusdiEneri) • Sumber data: [BMKG](https://www.bmkg.go.id/)

_README ini dibuat otomatis oleh GitHub Actions - jangan edit manual._

</div>

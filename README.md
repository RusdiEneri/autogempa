# 🌍 AutoGempa — Informasi Gempa Terkini Indonesia

> Monitor gempa bumi real-time untuk wilayah Indonesia. Data diambil otomatis dari **BMKG** setiap 5 menit oleh GitHub Actions, lalu ditampilkan lengkap di README ini beserta peta guncangannya (shakemap).

🕒 **Update otomatis terakhir:** Sabtu, 19 Desember 2026 pukul 14.37.48

---

## 🚨 Gempa Terkini

| Parameter | Detail |
| --- | --- |
| 📊 **Magnitudo** | M 5.9 |
| 📍 **Wilayah** | Pusat gempa berada di laut 201 km barat daya Seram Bagian Timur |
| 🕒 **Waktu** | 19 Des 2026, 13:03:03 WIB |
| 🧭 **Koordinat** | -4.92,130.44 |
| 📏 **Kedalaman** | 15 km |
| 🌊 **Potensi** | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 📡 **Dirasakan** | II-III Banda |
| 🔗 **Sumber** | [BMKG — InfoGempa Realtime](https://www.bmkg.go.id/gempabumi) |

### 🗺️ Peta Guncangan (Shakemap)

![Peta Guncangan (Shakemap) BMKG](https://data.bmkg.go.id/DataMKG/TEWS/20261219130303.mmi.jpg)

---

## 📜 Riwayat 15 Gempa Terakhir

| Waktu | Magnitudo | Wilayah | Kedalaman | Potensi |
| --- | --- | --- | --- | --- |
| 19 Des 2026 13:03:03 WIB | **M 5.9** | Pusat gempa berada di laut 201 km barat daya Seram Bagian Timur | 15 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 18 Des 2026 18:39:42 WIB | **M 3.1** | Pusat gempa berada di darat 18 km selatan Bantul | 11 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 18 Des 2026 14:06:49 WIB | **M 6.8** | Pusat gempa berada di laut 103 km barat laut Saburaijua | 98 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 17 Des 2026 09:48:19 WIB | **M 2.8** | Pusat gempa berada di darat 9 km Barat Daya Kolaka Timur | 10 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 16 Des 2026 07:47:27 WIB | **M 3.8** | Pusat gempa berada di laut 33 km utara Ruteng Manggarai NTT | 9 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 12 Des 2026 18:20:37 WIB | **M 5.4** | 111 km Tenggara MELONGUANE-SULUT | 10 km | Tidak berpotensi tsunami |
| 12 Des 2026 09:05:55 WIB | **M 3.8** | Pusat gempa berada di laut 39 km utara Dompu | 10 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 11 Des 2026 15:26:07 WIB | **M 3.8** | Pusat gempa berada di darat 7 km barat Bener Meriah | 3 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 10 Des 2026 18:55:11 WIB | **M 3.5** | Pusat gempa berada di darat 15 km Utara Tanggamus | 2 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 10 Des 2026 09:56:47 WIB | **M 4.6** | Pusat gempa berada di darat 11 km timur laut Jantho, Aceh Besar | 12 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 09 Des 2026 19:03:12 WIB | **M 4.6** | Pusat gempa berada di laut 82 km Selatan Tanggamus | 8 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 08 Des 2026 23:27:39 WIB | **M 2.6** | Pusat gempa berada di laut 18 km Barat Laut Lombok Barat | 14 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 08 Des 2026 12:56:01 WIB | **M 5.4** | 71 km TimurLaut MALUKUBRTDAYA | 150 km | Tidak berpotensi tsunami |
| 08 Des 2026 08:03:46 WIB | **M 5.3** | Pusat gempa berada di laut 31 km barat laut Pulau Panjang | 10 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 07 Des 2026 14:10:25 WIB | **M 4.7** | Pusat gempa berada di 77 km Selatan Bone Bolango | 95 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |

---

## 🛠️ Cara Kerja Repository Ini

- Workflow `.github/workflows/bmkg.yml` berjalan otomatis setiap **5 menit**.
- `src/index.js` mengambil data dari `https://data.bmkg.go.id/DataMKG/TEWS/autogempa.json`.
- Jika terdeteksi gempa **baru**:
  - `README.md` di-generate ulang (info detail + shakemap),
  - gambar shakemap disimpan ke `assets/shakemap.jpg`,
  - riwayat disimpan di `data/history.json` (maksimal 15 gempa),
  - checkpoint ID disimpan di `data/last.json`,
  - semua di-commit & push otomatis ke branch `main`.
- **Fitur Self-Healing**: jika BMKG merilis parameter gempa lebih dulu dan gambar shakemap menyusul beberapa menit kemudian, sistem otomatis mengunduh shakemap susulan dan memperbarui `README.md` tanpa menduplikasi notifikasi.
- Notifikasi **Discord** tetap dikirim jika magnitudo ≥ `MIN_MAGNITUDE`.

---

<div align="center">

Dibuat dengan ❤️ oleh [RusdiEneri](https://github.com/RusdiEneri) • Sumber data: [BMKG](https://www.bmkg.go.id/)

_README ini dibuat otomatis oleh GitHub Actions — jangan edit manual._

</div>

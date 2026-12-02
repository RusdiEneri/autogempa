# 🌍 AutoGempa — Informasi Gempa Terkini Indonesia

> Monitor gempa bumi real-time untuk wilayah Indonesia. Data diambil otomatis dari **BMKG** setiap 5 menit oleh GitHub Actions, lalu ditampilkan lengkap di README ini beserta peta guncangannya (shakemap).

🕒 **Update otomatis terakhir:** Kamis, 03 Desember 2026 pukul 01.27.19

---

## 🚨 Gempa Terkini

| Parameter | Detail |
| --- | --- |
| 📊 **Magnitudo** | M 5.5 |
| 📍 **Wilayah** | Pusat gempa berada di laut 50 km barat Pariaman |
| 🕒 **Waktu** | 02 Des 2026, 20:17:44 WIB |
| 🧭 **Koordinat** | -0.76,99.71 |
| 📏 **Kedalaman** | 55 km |
| 🌊 **Potensi** | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 📡 **Dirasakan** | III Kota Padang, III Padang Panjang, III Bukittinggi, III Pasaman, III Bonjol, III Painan |
| 🔗 **Sumber** | [BMKG — InfoGempa Realtime](https://www.bmkg.go.id/gempabumi) |

### 🗺️ Peta Guncangan (Shakemap)

![Peta Guncangan (Shakemap) BMKG](assets/shakemap.jpg)

---

## 📜 Riwayat 15 Gempa Terakhir

| Waktu | Magnitudo | Wilayah | Kedalaman | Potensi |
| --- | --- | --- | --- | --- |
| 02 Des 2026 20:17:44 WIB | **M 5.5** | Pusat gempa berada di laut 50 km barat Pariaman | 55 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 02 Des 2026 04:46:19 WIB | **M 3.2** | Pusat gempa berada di laut 20 km barat laut Lombok Barat | 12 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 01 Des 2026 05:18:01 WIB | **M 4.1** | Pusat gempa berada di darat 33 timur Kota Jayapura | 16 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 30 Nov 2026 19:28:04 WIB | **M 4.1** | Pusat gempa berada di darat 19 km barat laut Tanggamus | 4 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 30 Nov 2026 08:39:06 WIB | **M 4.3** | Pusat gempa berada di laut 98 km tenggara Sumbawa Barat | 10 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 29 Nov 2026 22:18:57 WIB | **M 5.1** | 32 km Tenggara BOLAANGUKI-BOLSEL-SULUT | 10 km | Tidak berpotensi tsunami |
| 29 Nov 2026 08:30:49 WIB | **M 5.2** | 111 km Tenggara MELONGUANE-SULUT | 10 km | Tidak berpotensi tsunami |
| 29 Nov 2026 04:03:26 WIB | **M 5.1** | 114 km Tenggara MELONGUANE-SULUT | 10 km | Tidak berpotensi tsunami |
| 28 Nov 2026 15:30:40 WIB | **M 4.6** | Pusat gempa berada di laut 125 km barat Jantho-Aceh Besar | 11 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 28 Nov 2026 02:28:05 WIB | **M 4.3** | Pusat gempa berada di darat 62 km Timur Laut Luwu Utara | 4 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 27 Nov 2026 10:59:44 WIB | **M 2.6** | Pusat gempa berada di darat 13 km barat Bener Meriah | 3 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 26 Nov 2026 22:40:36 WIB | **M 4.2** | Pusat gempa berada di laut 34 km utara Ransiki | 14 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 26 Nov 2026 16:08:39 WIB | **M 5.6** | 230 km Tenggara SUMBAWABARAT-NTB | 10 km | Tidak berpotensi tsunami |
| 25 Nov 2026 20:28:30 WIB | **M 3.5** | Pusat gempa berada di darat 29 km Utara Ruteng, Manggarai | 5 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 25 Nov 2026 12:33:27 WIB | **M 4** | Pusat gempa berada di laut 53 km utara Ruteng-Manggarai | 5 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |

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

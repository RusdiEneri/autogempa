# 🌍 AutoGempa — Informasi Gempa Terkini Indonesia

> Monitor gempa bumi real-time untuk wilayah Indonesia. Data diambil otomatis dari **BMKG** setiap 5 menit oleh GitHub Actions, lalu ditampilkan lengkap di README ini beserta peta guncangannya (shakemap).

🕒 **Update otomatis terakhir:** Selasa, 08 Desember 2026 pukul 10.46.30

---

## 🚨 Gempa Terkini

| Parameter | Detail |
| --- | --- |
| 📊 **Magnitudo** | M 5.3 |
| 📍 **Wilayah** | Pusat gempa berada di laut 31 km barat laut Pulau Panjang |
| 🕒 **Waktu** | 08 Des 2026, 08:03:46 WIB |
| 🧭 **Koordinat** | -8.26,116.69 |
| 📏 **Kedalaman** | 10 km |
| 🌊 **Potensi** | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 📡 **Dirasakan** | III Kab. Lombok Utara, III Kab. Lombok Timur, III Kota Mataram, III Kab. Lombok Barat, III Kab. Sumbawa Barat, III Kab. Sumbawa, II-III Kab. Lombok Tengah, II-III Bima |
| 🔗 **Sumber** | [BMKG — InfoGempa Realtime](https://www.bmkg.go.id/gempabumi) |

### 🗺️ Peta Guncangan (Shakemap)

![Peta Guncangan (Shakemap) BMKG](assets/shakemap.jpg)

---

## 📜 Riwayat 15 Gempa Terakhir

| Waktu | Magnitudo | Wilayah | Kedalaman | Potensi |
| --- | --- | --- | --- | --- |
| 08 Des 2026 08:03:46 WIB | **M 5.3** | Pusat gempa berada di laut 31 km barat laut Pulau Panjang | 10 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 07 Des 2026 14:10:25 WIB | **M 4.7** | Pusat gempa berada di 77 km Selatan Bone Bolango | 95 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 07 Des 2026 07:49:06 WIB | **M 4.3** | Pusat gempa berada di laut 21 km Barat Daya PulauNumfor | 11 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 07 Des 2026 00:33:58 WIB | **M 5.3** | 74 km BaratLaut ROTENDAO-NTT | 28 km | Tidak berpotensi tsunami |
| 06 Des 2026 13:03:18 WIB | **M 5.1** | Pusat gempa berada di laut 89 km timur laut Bangkalan | 595 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 05 Des 2026 18:50:26 WIB | **M 3.9** | Pusat gempa berada di laut 65 km utara Ruteng-Manggarai | 3 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 04 Des 2026 17:07:59 WIB | **M 4.4** | Pusat gempa berada di laut 73 km barat Seluma | 25 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 04 Des 2026 09:18:12 WIB | **M 3** | Pusat gempa berada di laut 20 km barat laut Lombok Barat | 14 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 03 Des 2026 19:03:16 WIB | **M 4.4** | Pusat gempa berada di laut 66 km selatan Kuta Selatan | 20 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 02 Des 2026 20:17:44 WIB | **M 5.5** | Pusat gempa berada di laut 50 km barat Pariaman | 55 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 02 Des 2026 04:46:19 WIB | **M 3.2** | Pusat gempa berada di laut 20 km barat laut Lombok Barat | 12 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 01 Des 2026 05:18:01 WIB | **M 4.1** | Pusat gempa berada di darat 33 timur Kota Jayapura | 16 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 30 Nov 2026 19:28:04 WIB | **M 4.1** | Pusat gempa berada di darat 19 km barat laut Tanggamus | 4 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 30 Nov 2026 08:39:06 WIB | **M 4.3** | Pusat gempa berada di laut 98 km tenggara Sumbawa Barat | 10 km | Gempa ini dirasakan untuk diteruskan pada masyarakat |
| 29 Nov 2026 22:18:57 WIB | **M 5.1** | 32 km Tenggara BOLAANGUKI-BOLSEL-SULUT | 10 km | Tidak berpotensi tsunami |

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

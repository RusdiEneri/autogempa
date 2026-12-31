# GitHub Actions BMKG Delivery Design

## Intent

Memastikan GitHub Actions menjadi satu-satunya pengirim Discord dan selalu memakai alur monitor terbaru, sehingga gempa baru tidak berhenti di feed tanpa webhook atau pembaruan `README.md`.

## Goals

- Promosikan perbaikan monitor yang sudah diuji dari `fix/hybrid-bmkg` ke `main`, karena scheduled workflow hanya berjalan pada default branch.
- Pertahankan antrean notifikasi ketika webhook gagal atau belum tersedia.
- Jalankan satu pemeriksaan produksi terkontrol setelah integrasi, lalu verifikasi webhook, README, checkpoint, dan status run.
- Hindari pengiriman ganda dengan memastikan daemon/server mode tidak menjadi pengirim aktif.

## Non-goals

- Tidak menjadikan GitHub Actions sebagai layanan real-time satu menit.
- Tidak mengubah data gempa, menghapus checkpoint, atau mengirim ulang seluruh riwayat.
- Tidak menampilkan atau mengubah secret webhook.

## Approaches

1. **Promosikan branch perbaikan ke `main` dan jalankan satu workflow** (dipilih). Ini memakai alur antrean, fallback feed, dan update README yang sudah diuji, dengan perubahan produksi paling kecil.
2. **Memperbaiki ulang parser/feed di `main` tanpa mempromosikan branch**. Ditolak karena menduplikasi perubahan yang sudah ada dan tetap meninggalkan workflow default pada kode lama.
3. **Mengandalkan daemon 24/7**. Ditolak untuk tugas ini karena pengguna memilih GitHub Actions sebagai pengirim tunggal dan daemon belum dibuktikan aktif.

## Design

- Branch `fix/hybrid-bmkg` diverifikasi dengan `npm test` dan `actionlint`.
- Perubahan branch dipromosikan ke `main` melalui push fast-forward normal, tanpa force push.
- Repository variable `MONITOR_MODE` harus kosong atau bukan `server`; jika tidak dapat diverifikasi tanpa mengekspos secret, workflow manual dihentikan dan dilaporkan.
- Satu `workflow_dispatch` dijalankan dengan satu pemeriksaan. Workflow memproses feed BMKG, memasukkan event eligible ke `data/last.json`, mengirim Discord, merender README, lalu commit dan push state.
- Verifikasi pascadeploy memeriksa run sukses, commit data terbaru pada `main`, README memuat waktu event terbaru, pending queue kosong setelah pengiriman sukses, dan log tidak mengandung error.

## Acceptance criteria

- `npm test` lulus.
- `actionlint` lulus.
- `main` memuat workflow dan source dari branch perbaikan.
- Satu run manual sukses tanpa daemon mode.
- README dan checkpoint berubah sesuai event terbaru, atau log menjelaskan jika BMKG belum merilis event baru.
- Tidak ada secret yang dicetak atau dimasukkan ke commit.

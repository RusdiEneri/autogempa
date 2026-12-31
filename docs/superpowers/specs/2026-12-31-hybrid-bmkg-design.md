# Hybrid BMKG Monitor Design

## Intent

Menjadikan daemon sebagai jalur utama pemeriksaan gempa setiap 60 detik, sementara GitHub Actions tetap menjadi fallback berkala yang singkat dan aman. Tujuannya adalah mengurangi alert ganda, menghindari job Actions yang terlalu panjang, dan membuat kegagalan feed mudah didiagnosis.

## Goals

- Daemon tetap menjadi pengirim Discord utama pada server yang selalu aktif.
- Scheduled GitHub Actions melakukan satu pemeriksaan per job, karena jadwal minimum Actions adalah lima menit dan tidak menjamin waktu mulai tepat.
- Push workflow tidak mengirim alert Discord sebagai efek samping deploy atau perubahan kode.
- Status health ditulis atomik dan memuat ringkasan error terakhir untuk diagnosis.
- Checkpoint, antrean pending, dan format event tetap kompatibel.

## Non-goals

- Tidak menjadikan GitHub Actions sebagai layanan realtime satu menit.
- Tidak menambah endpoint BMKG yang belum terdokumentasi.
- Tidak menjamin exactly-once delivery Discord saat timeout setelah server menerima pesan.
- Tidak mengubah format ID event atau memindahkan database ke layanan eksternal.

## Constraints

- Node.js ESM yang sudah digunakan project.
- Tanpa dependency baru.
- Semua perubahan dibuat pada branch `fix/hybrid-bmkg`.
- Commit memakai identitas Git `RusdiEneri` yang sudah dikonfigurasi repository.

## Approach

Workflow tetap dijadwalkan pada slot lima-menitan yang tidak berada di awal jam, tetapi scheduled dan push run dibatasi menjadi satu pemeriksaan. Manual dispatch tetap boleh memilih satu sampai lima pemeriksaan untuk debugging atau recovery terkontrol. Webhook dikosongkan pada push dan `MONITOR_MODE=server`, sehingga hanya daemon yang mengirim ketika server mode aktif.

Status runtime memakai file sementara lalu rename atomik. Bila pemeriksaan gagal, status tetap ditulis dengan `ok: false` dan pesan error singkat yang tidak berisi credential. Health check tetap gagal pada status tidak sehat atau status basi.

## Acceptance criteria

- `npm test` lulus dengan regression test untuk status atomik dan penyimpanan error.
- `actionlint` lulus untuk workflow.
- Scheduled workflow memiliki `MAX_CHECKS=1` dan push tidak meneruskan `WEBHOOK_URL`.
- Tidak ada perubahan dependency atau checkpoint yang tidak kompatibel.


## Final scheduling decision

Use one scheduled check only when `MONITOR_MODE=server`. With no daemon, retain five scheduled checks targeting 60 seconds apart while the runner is active. This supersedes the original single-check proposal to avoid reducing coverage before a server is available. Push events run CI only. In server mode, Actions must not advance the delivery checkpoint. Handover is manual as described in DEPLOYMENT.md.

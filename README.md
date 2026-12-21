# ELLBOTAI

WhatsApp bot berbasis Node.js + Baileys.

## Menjalankan secara lokal

1. Gunakan Node.js 20 atau lebih baru.
2. Jalankan `npm install`.
3. Salin `.env.example` menjadi `.env`, lalu isi `OWNER_NUMBER` dengan nomor owner format internasional tanpa tanda `+`.
4. Jalankan `npm start` dan scan QR dari terminal.

Folder `session/` menyimpan sesi WhatsApp; jangan bagikan atau commit folder tersebut. `data.json` menyimpan data game lokal.

## Perintah

Ketik `.menu` di WhatsApp untuk daftar perintah. AI memakai endpoint publik gratis yang dapat berubah atau membatasi akses. Fitur unduh YouTube bersifat eksperimental dan tunduk pada ketersediaan sumber, hak cipta, ketentuan platform, serta batas ukuran. `.play` mencari dan mengirim tautan. `.svid` mengirim ulang video sebagai video biasa agar audio tetap ada; format stiker WhatsApp tidak mendukung audio.

## Catatan

Jangan commit `.env`, `session/`, atau kredensial WhatsApp. Untuk penggunaan jangka panjang diperlukan host yang selalu aktif; menjalankan di iPhone/browser tidak membuat bot tetap online di background.

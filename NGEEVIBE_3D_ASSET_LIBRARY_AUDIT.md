# NGEEVIBE 3D ASSET LIBRARY — PHASE 0 FULL PROJECT AUDIT

Dokumen ini merupakan hasil audit komprehensif terhadap seluruh arsitektur, basis data, API, sistem autentikasi, runtime Three.js, manajemen skills, dan pipeline pengujian pada platform NGEEVIBE sebelum integrasi fitur **3D Asset Library**.

---

## 1. Arsitektur Frontend & Backend

- **Frontend**: React 19 + TypeScript dengan bundling Vite (`vite.config.ts`), styling menggunakan Tailwind CSS v4 (`@import "tailwindcss";`), dan ikon `lucide-react`. Workspace builder didukung oleh komponen modular seperti `GameStudioPanel.tsx`, `GameWorkspaceDrawer.tsx`, dan `PreviewPane.tsx`.
- **Backend**: Express.js terintegrasi langsung dengan server Vite (`server.ts`), menyediakan API routes berkecepatan tinggi, proxy aman, dan pipeline kompilasi/validasi in-memory (`esbuild`).
- **Kompatibilitas 3D Asset Library**: Arsitektur saat ini sudah sangat modular dan mendukung injeksi aset dinamis serta modul loader (seperti yang telah dibuktikan pada integrasi OS3A Gallery / CC0 polygonal mind catalog di `/server/os3aGalleryEngine.ts`).

---

## 2. Database & Sistem Migrasi

- **Database Utama**: Firebase Firestore (didefinisikan dalam `firebase-blueprint.json` dan diamankan dengan `firestore.rules`).
- **Skema Eksisting**: Koleksi Firestore mencakup `users`, `projects`, `projects/{projectId}/files/{fileId}`, `ai_models`, `published_sites`, `activity_logs`, dan `payment_orders`.
- **Keputusan Integrasi**: Tidak diperlukan database baru. Skema Firestore eksisting (`projects` atau koleksi metadata publik `asset_library_catalog` / cache lokal) dapat digunakan kembali tanpa migrasi SQL relasional yang kompleks.

---

## 3. Authentication & Admin Authorization

- **Autentikasi**: Firebase Authentication (`firebase.ts`) dengan token ID verifikasi sisi klien dan server.
- **Autorisasi (RBAC)**: Diatur ketat melalui `firestore.rules` (`isAdmin()`, `isSuperAdmin()`, `isOwner()`, dan `isBootstrapSuperAdmin()` untuk `ezzaheni@gmail.com`).
- **Keputusan Integrasi**: Sistem login dan session eksisting **tidak diubah**. 3D Asset Library akan memanfaatkan token `request.auth` yang ada untuk fitur unggah/simpan aset kustom (jika berbasis pengguna) atau membaca katalog publik CC0/OS3A.

---

## 4. Sistem File Upload & Storage

- **Storage Eksisting**: Menyimpan kode sumber proyek dalam bentuk string teks pada subkoleksi `/projects/{projectId}/files/{fileId}` serta cache aset eksternal (misal: JSON katalog OS3A dengan cache 30 menit).
- **Integrasi 3D Assets**: Model 3D (.glb / .gltf) dan tekstur PBR (.png / .jpg) akan dimuat melalui URL CDN eksternal yang diizinkan (allowlist seperti `https://raw.githubusercontent.com/ToxSam/` atau `https://esm.sh/`) serta opsi penyimpanan binary/base64 atau URL blob pada file project workspace.

---

## 5. API & Backend Functions

- **Route Backend**: Dikelola di `server.ts` dan router modular (seperti `/api/game/assets/*`, `/api/preview/bundle`, dll.).
- **Reuse API**: Endpoint API baru untuk 3D Asset Library (misal: pencarian aset, kategori, thumbnail, dan generator kode loader) akan dipasang di `server.ts` dengan mengikuti pola rate-limiting, CORS, dan penanganan error eksisting.

---

## 6. AI Builder Engine

- **Orkestrasi AI**: Menggunakan Google GenAI SDK (`@google/genai`) melalui `aiOrchestrator.ts`, `builderEngine.ts`, dan `promptContextOptimizer.ts`.
- **Integrasi Asset**: AI Builder Engine dapat diperkaya dengan pengetahuan pustaka 3D Asset Library (mirip dengan Astra Game Knowledge) sehingga saat pengguna meminta objek 3D tertentu (misalnya pohon, mobil, karakter), AI otomatis menyertakan import dari Asset Library.

---

## 7. Game Builder & Project Workspace

- **Runtime Utama**: `threejs-3d` (Three.js r184 dengan modul `GLTFLoader`, `OrbitControls`, `DRACOLoader`, dll.).
- **Workspace UI**: Panel `GameStudioPanel.tsx` dan `GameWorkspaceDrawer.tsx` menyediakan kontrol editor, template game, dan inspektur galeri aset.
- **Integrasi**: 3D Asset Library akan ditambahkan sebagai tab/drawer baru di dalam `GameStudioPanel` atau `GameWorkspaceDrawer`, memungkinkan pengguna menyeret atau menyalin snippet kode pemuatan aset 3D secara instan.

---

## 8. Three.js / WebGL Runtime

- **Standar Render**: Three.js r184 menggunakan `BoxGeometry`, `SRGBColorSpace`, `.js` extension pada `three/addons/*.js`, serta manajemen memori dispose yang bersih (`disposeOs3aObject`).
- **Pustaka Pendukung**: `game-skills/` dan `skills/threejs-game-skills/` berisi referensi lengkap sistem gameplay dan asset loader.

---

## 9. Sistem Skills & Plugin Existing

- **Skills Terdaftar**: `gpt-6-3-astra-games`, `threejs-game-skills`, `firebase-integration`, `pwa-integration`, dll.
- **Keputusan**: Semua skill eksisting dipertahankan dan diperkaya dengan dokumentasi modul 3D Asset Library.

---

## 10. Testing & Build Gate

- **Framework Testing**: Node.js built-in test runner (`node:test`) dengan file pengujian di folder `/tests/`.
- **Build Gate**: `compile_applet` (esbuild bundle check) dan `lint_applet` (`tsc --noEmit`). Setiap penambahan fitur wajib lulus uji verifikasi ini.

---

## 11. Analisis Risiko & Mitigasi Konflik

| Risiko Potensial | Dampak | Strategi Mitigasi |
|------------------|--------|-------------------|
| Konflik UI pada Panel Workspace | Mengubah tata letak atau merusak styling tombol existing | Menambahkan komponen `AssetLibraryModal.tsx` / tab baru secara non-destruktif tanpa menyentuh kode UI lama |
| Kegagalan Load Model 3D (.glb) | Model gagal tampil atau CORS error di sandbox | Menggunakan CDN allowlist yang aman (`esm.sh`, raw GitHub CC0) dan fallback ke shape prosedural |
| Pembengkakan Ukuran Payload Firestore | Dokumen proyek melebihi batas 1MB Firestore | Menyimpan referensi path/URL aset dan skema metadata alih-alih binary file mentah di dalam dokumen database |

---

## 12. Struktur File yang Akan Ditambahkan (Phase 1)

1. **Backend Engine**:
   - `/server/assetLibraryEngine.ts`: Pengelola katalog 3D asset (kategori, pencarian, metadata .glb, thumbnail).
   - `/server.ts` (penambahan endpoint): `GET /api/3d-assets/catalog`, `GET /api/3d-assets/search`.
2. **Frontend Components**:
   - `/src/components/AssetLibraryDrawer.tsx` atau `AssetLibraryModal.tsx`: Antarmuka galeri pencarian aset 3D.
   - `/src/game/assetLibraryLoader.ts`: Helper Three.js r184 untuk memuat aset dari perpustakaan secara aman.
3. **Testing**:
   - `/tests/assetLibrary.test.ts`: Unit test untuk katalog dan loader 3D Asset Library.

---

## 13. Skema Database yang Digunakan Kembali

- Memanfaatkan koleksi eksisting `/projects/{projectId}` dan file metadata di `firebase-blueprint.json`.
- Opsional: Koleksi global read-only `/asset_library_catalog` di Firestore atau cache in-memory pada backend untuk daftar model CC0/pustaka 3D.

---

## 14. Rencana Implementasi Tahap Berikutnya (Phase 1 to Phase 3)

- **Phase 1 (Backend & API Catalog)**: Implementasi `assetLibraryEngine.ts` dan rute API backend tanpa mengubah kode frontend yang ada.
- **Phase 2 (UI Integration & Workspace)**: Menambahkan tab 3D Asset Library pada `GameStudioPanel` dengan tetap menjaga keutuhan UI existing.
- **Phase 3 (Three.js Runtime Integration & Testing)**: Integrasi loader pemuatan aset 3D ke dalam runtime Three.js r184 dan eksekusi test suite (`compile_applet` & `node --test`).

*Audit Selesai. Seluruh source code eksisting telah diperiksa dan dipatuhi tanpa modifikasi.*

import { ArrowLeft, Cookie, CreditCard, FileText, Moon, ShieldCheck, Sun } from 'lucide-react';
import type { LegalSection } from '../types';
import { BrandLogo } from './BrandLogo';

interface LegalDocBlock {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

interface LegalDocMeta {
  id: LegalSection;
  label: string;
  shortLabel: string;
  title: string;
  subtitle: string;
  updatedAt: string;
  blocks: LegalDocBlock[];
}

const LEGAL_DOCS: LegalDocMeta[] = [
  {
    id: 'terms',
    label: 'Syarat & Ketentuan',
    shortLabel: 'Syarat & Ketentuan',
    title: 'Syarat & Ketentuan Layanan',
    subtitle: 'Aturan main penggunaan platform NgeeVibe untuk membangun web, aplikasi, game, dan Playground AI.',
    updatedAt: '25 Desember 2026',
    blocks: [
      {
        heading: '1. Penggunaan Platform',
        paragraphs: [
          'Dengan mengakses atau menggunakan NgeeVibe, kamu menyetujui seluruh ketentuan yang berlaku di halaman ini. Layanan ini dirancang untuk membantu pengguna merancang, meninjau rencana, membangun, dan menerbitkan website, aplikasi web, maupun game interaktif berbasis AI.',
          'Kamu bertanggung jawab menjaga kerahasiaan akun Google yang digunakan untuk login serta seluruh aktivitas yang terjadi di bawah akun tersebut.',
        ],
      },
      {
        heading: '2. Kepemilikan Karya & Kode',
        paragraphs: [
          'Seluruh prompt, aset, dan proyek (web, aplikasi, maupun game) yang kamu buat atau unduh melalui NgeeVibe sepenuhnya menjadi hak penggunaanmu sesuai ketentuan hukum yang berlaku.',
          'Kami tidak menambahkan watermark atau badge paksa pada karya yang kamu publikasikan ke tautan publik.',
        ],
      },
      {
        heading: '3. Konten & Aktivitas yang Dilarang',
        paragraphs: [
          'Untuk menjaga ekosistem tetap aman dan sehat bagi semua kreator, kamu dilarang menggunakan NgeeVibe untuk:',
        ],
        bullets: [
          'Membuat situs phishing, malware, penipuan keuangan, atau konten yang menyamar sebagai layanan resmi pihak ketiga.',
          'Menyebarkan konten ilegal, ujaran kebencian, kekerasan ekstrem, atau materi yang melanggar hak cipta pihak lain.',
          'Melakukan penyalahgunaan sistem, serangan otomatis, eksploitasi celah API, atau upaya memotong mekanisme kredit secara tidak sah.',
        ],
      },
      {
        heading: '4. Perubahan & Ketersediaan Layanan',
        paragraphs: [
          'NgeeVibe terus dikembangkan untuk menambah kemampuan model AI, templat, dan stabilitas infrastruktur. Kami dapat memperbarui fitur atau menyesuaikan syarat ini sewaktu-waktu dan akan mencantumkan tanggal pembaruan terbaru di bagian atas halaman.',
        ],
      },
    ],
  },
  {
    id: 'privacy',
    label: 'Kebijakan Privasi',
    shortLabel: 'Privasi',
    title: 'Kebijakan Privasi',
    subtitle: 'Cara NgeeVibe mengumpulkan, menyimpan, dan melindungi data akun serta proyekmu.',
    updatedAt: '25 Desember 2026',
    blocks: [
      {
        heading: '1. Data yang Kami Kumpulkan',
        paragraphs: [
          'Kami hanya menyimpan data yang benar-benar dibutuhkan agar fitur NgeeVibe berjalan lancar:',
        ],
        bullets: [
          'Informasi profil dasar dari login Google (nama tampilan, email, foto profil, dan peran akun).',
          'Data proyek yang kamu simpan atau publikasikan (judul, deskripsi, file proyek, dan riwayat versi).',
          'Saldo kredit, riwayat penggunaan AI, serta catatan pesanan pembayaran langganan dan top-up QRIS.',
        ],
      },
      {
        heading: '2. Penyimpanan Lokal & Cloud',
        paragraphs: [
          'Draf proyek dan preferensi tema juga disimpan di penyimpanan lokal browser agar kamu tetap bisa membuka karya terakhirmu secara cepat. Saat kamu masuk ke akun, proyek yang kamu sinkronkan atau publikasikan akan disimpan dengan aman di database cloud.',
        ],
      },
      {
        heading: '3. Perlindungan Data & Kunci API',
        paragraphs: [
          'Seluruh kunci integrasi layanan pembayaran dan penyedia model AI disimpan secara aman di sisi server dan tidak pernah dikirim mentah ke browser pengguna maupun disimpan terbuka di dokumen publik.',
          'Kami tidak menjual atau memperdagangkan data pribadimu kepada pihak ketiga mana pun.',
        ],
      },
      {
        heading: '4. Hak Kendali Pengguna',
        paragraphs: [
          'Kamu dapat menghapus proyek lokal kapan saja langsung dari beranda, memperbarui nama tampilan dari dasbor akun, atau meminta bantuan penghapusan data akun melalui pengelola platform.',
        ],
      },
    ],
  },
  {
    id: 'refund',
    label: 'Kebijakan Kredit & QRIS',
    shortLabel: 'Kredit & QRIS',
    title: 'Kebijakan Kredit, Langganan & QRIS',
    subtitle: 'Penjelasan transparan soal tarif Rupiah, pemotongan kredit AI, dan verifikasi pembayaran QRIS.',
    updatedAt: '25 Desember 2026',
    blocks: [
      {
        heading: '1. Mata Uang & Metode Pembayaran',
        paragraphs: [
          'Seluruh harga paket langganan dan paket top-up kredit di NgeeVibe ditampilkan dalam mata uang Rupiah (IDR / Rp). Pembayaran diproses secara nontunai melalui QRIS yang mendukung berbagai aplikasi bank dan e-wallet di Indonesia.',
        ],
      },
      {
        heading: '2. Review Rencana Gratis & Pemotongan Kredit',
        paragraphs: [
          'Fitur "Review dulu" sebelum build menampilkan rencana AI agar kamu bisa menyetujui atau merevisi arahan terlebih dahulu tanpa memotong kredit. Saldo kredit baru terpotong saat proses build yang disetujui atau interaksi AI yang memenuhi ketentuan berhasil diselesaikan.',
          'Jika terjadi kegagalan sistem saat build sebelum hasil dibuat, kredit tidak akan dipotong.',
        ],
      },
      {
        heading: '3. Verifikasi Otomatis & Masa Aktif',
        paragraphs: [
          'Pesanan QRIS memiliki batas waktu pembayaran. Setelah pembayaran berhasil terverifikasi oleh gateway pembayaran, paket langganan atau saldo kredit top-up akan langsung ditambahkan ke akunmu.',
          'Pastikan nominal yang dibayarkan sesuai dengan kode QR yang ditampilkan di modal pembayaran.',
        ],
      },
      {
        heading: '4. Pengembalian Dana (Refund)',
        paragraphs: [
          'Pembelian kredit top-up maupun paket langganan yang sudah terverifikasi dan digunakan sebagian pada umumnya bersifat final. Namun, apabila terjadi pembayaran ganda atau kendala teknis di mana saldo belum masuk setelah dana terdebit, silakan simpan bukti transaksi QRIS dan hubungi admin NgeeVibe untuk pengecekan serta penyesuaian saldo.',
        ],
      },
    ],
  },
  {
    id: 'security',
    label: 'Keamanan & Cookie',
    shortLabel: 'Keamanan',
    title: 'Kebijakan Keamanan & Penyimpanan Lokal',
    subtitle: 'Cara kami menjaga sesi login, pratinjau aplikasi/game terisolasi, dan penyimpanan browser tetap aman.',
    updatedAt: '25 Desember 2026',
    blocks: [
      {
        heading: '1. Penyimpanan Lokal (Local Storage)',
        paragraphs: [
          'NgeeVibe menggunakan penyimpanan lokal browser (localStorage) untuk menyimpan preferensi tema terang/gelap, proyek yang belum dipublikasikan, dan kenyamanan navigasi agar pengalamanmu tetap cepat tanpa perlu mengulang pengaturan setiap kali membuka aplikasi.',
        ],
      },
      {
        heading: '2. Pratinjau Terisolasi (Sandbox)',
        paragraphs: [
          'Setiap website, aplikasi, dan game yang kamu jalankan di panel pratinjau dirender di dalam lingkungan sandbox yang terpisah dari sesi utama platform, sehingga aman untuk diuji coba sebelum dipublikasikan.',
        ],
      },
      {
        heading: '3. Autentikasi & Akses Berbasis Peran',
        paragraphs: [
          'Pengelolaan akun, proyek cloud, pembayaran, dan panel admin dilindungi oleh autentikasi resmi serta aturan akses berbasis peran. Hanya akun admin terverifikasi yang dapat mengelola paket, model AI, serta konfigurasi pembayaran.',
        ],
      },
      {
        heading: '4. Pelaporan Kendala Keamanan',
        paragraphs: [
          'Menemukan bug, error pembayaran, atau potensi celah keamanan di NgeeVibe? Laporkan secara bertanggung jawab kepada pengelola platform agar dapat segera ditindaklanjuti demi keamanan semua pengguna.',
        ],
      },
    ],
  },
];

function getSectionIcon(id: LegalSection) {
  switch (id) {
    case 'terms':
      return FileText;
    case 'privacy':
      return ShieldCheck;
    case 'refund':
      return CreditCard;
    case 'security':
      return Cookie;
  }
}

interface LegalPageProps {
  activeSection: LegalSection;
  theme: 'light' | 'dark';
  onSelectSection: (section: LegalSection) => void;
  onToggleTheme: () => void;
  onBackHome: () => void;
}

export function LegalPage({
  activeSection,
  theme,
  onSelectSection,
  onToggleTheme,
  onBackHome,
}: LegalPageProps) {
  const currentDoc = LEGAL_DOCS.find((d) => d.id === activeSection) ?? LEGAL_DOCS[0];

  return (
    <div className="min-h-screen bg-[#f4f8fc] dark:bg-[#07090d] text-[#0f172a] dark:text-[#eef4fb] flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-900/10 dark:border-[#38bdf8]/15 bg-[#f4f8fc]/90 dark:bg-[#07090d]/88 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-900/12 dark:border-white/12 text-slate-600 dark:text-slate-300 hover:border-[#3178c6] dark:hover:border-[#00e5ff] hover:text-[#3178c6] dark:hover:text-[#00e5ff] transition-colors cursor-pointer shrink-0"
              aria-label="Kembali ke beranda"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onBackHome}
              className="cursor-pointer whitespace-nowrap"
              aria-label="Beranda NgeeVibe"
            >
              <BrandLogo size="sm" />
            </button>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-mono font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/8 transition-colors cursor-pointer"
              aria-label="Ganti tema"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              <span className="hidden sm:inline">{theme === 'light' ? 'Gelap' : 'Terang'}</span>
            </button>
            <button
              type="button"
              onClick={onBackHome}
              className="px-4 py-2 min-h-[38px] text-xs font-bold rounded-xl text-white bg-[#3178c6] hover:bg-[#2563eb] dark:text-[#07090d] dark:bg-[#00e5ff] dark:hover:bg-[#38e8ff] transition-colors cursor-pointer whitespace-nowrap"
            >
              Kembali
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Sidebar Navigation */}
          <aside className="lg:col-span-4 xl:col-span-3 lg:sticky lg:top-24">
            <p className="text-xs font-mono font-medium text-[#3178c6] dark:text-[#00e5ff] mb-3">
              Dokumen Legal
            </p>
            <nav className="flex lg:flex-col gap-2 overflow-x-auto pb-2 lg:pb-0">
              {LEGAL_DOCS.map((doc) => {
                const Icon = getSectionIcon(doc.id);
                const isActive = doc.id === currentDoc.id;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => {
                      onSelectSection(doc.id);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`inline-flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-left text-xs sm:text-sm font-mono font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
                      isActive
                        ? 'bg-[#3178c6] text-white border-[#3178c6] dark:bg-[#00e5ff]/12 dark:text-[#00e5ff] dark:border-[#00e5ff]/40'
                        : 'bg-white dark:bg-[#0c111a] text-slate-600 dark:text-slate-300 border-slate-900/10 dark:border-white/10 hover:border-[#3178c6]/50 dark:hover:border-[#00e5ff]/35'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{doc.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>

          {/* Active Legal Document */}
          <article className="lg:col-span-8 xl:col-span-9 bg-white dark:bg-[#0c111a] border border-slate-900/10 dark:border-[#38bdf8]/18 rounded-2xl p-6 sm:p-10 space-y-8">
            <header className="pb-6 border-b border-slate-900/10 dark:border-white/10 space-y-3">
              <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                Terakhir diperbarui: {currentDoc.updatedAt}
              </p>
              <h1 className="font-mono text-2xl sm:text-3xl font-bold tracking-tight text-[#0f172a] dark:text-white">
                {currentDoc.title}
              </h1>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                {currentDoc.subtitle}
              </p>
            </header>

            <div className="space-y-7">
              {currentDoc.blocks.map((block) => (
                <section key={block.heading} className="space-y-2.5">
                  <h2 className="font-mono text-base sm:text-lg font-bold text-[#0f172a] dark:text-white">
                    {block.heading}
                  </h2>
                  {block.paragraphs.map((p, idx) => (
                    <p
                      key={idx}
                      className="text-sm leading-relaxed text-slate-600 dark:text-slate-300"
                    >
                      {p}
                    </p>
                  ))}
                  {block.bullets && (
                    <ul className="pt-1 space-y-2 pl-5 list-disc marker:text-[#3178c6] dark:marker:text-[#00e5ff] text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {block.bullets.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>
          </article>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-900/10 dark:border-[#38bdf8]/15 py-6 bg-[#f4f8fc] dark:bg-[#07090d]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <BrandLogo size="sm" />
          <p className="font-mono">
            © 2026 NgeeVibe. Hak cipta dilindungi. · Powered by{' '}
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              Ezzaisme Engineering
            </span>
          </p>
        </div>
      </footer>
    </div>
  );
}

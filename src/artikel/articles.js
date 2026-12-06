/**
 * Konten Artikel BDP 2023-2026.
 *
 * Setiap artikel dirender dari blok terstruktur (bukan HTML mentah) sehingga aman
 * dari XSS dan mudah diedit tanpa menyentuh logika komponen.
 * Teks pada `paragraph`, `list`, `callout`, dan `steps` mendukung penekanan **tebal**.
 */

export const ARTIKEL_CATEGORIES = [
  'Semua',
  'PKL & Kurikulum SMK',
  'Dunia Ritel',
  'Tips & Karier',
];

export const ARTIKEL_LIST = [
  {
    slug: 'mengenal-pt-toserba-yogya-tempat-pkl-pemasaran',
    title:
      'Mengenal PT Toserba Yogya (Yogya Group) dan Menjalin Hubungan Baik Sebagai Tempat PKL Jurusan Pemasaran',
    shortTitle: 'Mengenal PT Toserba Yogya & Etika Menjalin Hubungan Baik Saat PKL',
    excerpt:
      'Dari toko batik DJOKDJA tahun 1948 di Bandung hingga menjadi Yogya Group di bawah PT Akur Pratama. Kenali sejarahnya, peran Yogya Cimanggu & Yogya Grand Dramaga sebagai tempat PKL BDP, serta cara membangun relasi yang baik dengan pihak industri.',
    category: 'Dunia Ritel',
    tags: ['Toserba Yogya', 'Yogya Group', 'PT Akur Pratama', 'Tempat PKL', 'Ritel'],
    date: '2026-12-06',
    dateLabel: '6 Desember 2026',
    readMinutes: 7,
    author: 'Tim BDP 2023-2026',
    featured: true,
    accent: 'red',
    image: '/assets/artikel/yogya-cimanggu-avenue.jpg',
    imageAlt: 'Gedung Yogya Cimanggu Avenue di Jalan KH Sholeh Iskandar, Kota Bogor',
    imageCredit: 'Dok. Yogya Cimanggu Avenue Bogor / Kompas.id',
    imageCreditUrl:
      'https://adv.kompas.id/baca/belanja-sekaligus-rekreasi-yogya-cimanggu-avenue-bogor-bidik-gen-z/',
    blocks: [
      {
        type: 'lead',
        text: 'Bagi siswa Bisnis Daring dan Pemasaran (BDP), Toserba Yogya bukan sekadar tempat berbelanja kebutuhan sehari-hari. Gerai ini adalah ruang belajar nyata untuk memahami bagaimana industri ritel modern mengelola produk, melayani pelanggan, dan membangun kepercayaan masyarakat selama puluhan tahun.',
      },
      {
        type: 'heading',
        id: 'profil-pt-toserba-yogya',
        text: 'Profil Singkat: Toserba Yogya dan PT Akur Pratama',
      },
      {
        type: 'paragraph',
        text: 'Secara resmi, jaringan **Toserba YOGYA** dioperasikan oleh **PT Akur Pratama** yang menaungi **Yogya Group**, perusahaan ritel modern asli Indonesia. Format usahanya menggabungkan **supermarket** (kebutuhan pangan dan harian), **department store** (fesyen, perlengkapan rumah, hingga elektronik), serta **food court** dalam satu tujuan belanja keluarga.',
      },
      {
        type: 'paragraph',
        text: 'Kantor pusat operasional Yogya Group berada di Bandung, Jawa Barat, yaitu di Jl. Sunda No. 83 (HRD, Accounting, dan Yogya Learning Center) serta Jl. Soekarno-Hatta No. 236 (pengendalian cabang, merchandising/pembelian, keuangan, dan pengembangan usaha). Wilayah operasinya meliputi Jawa Barat, Jakarta Timur, dan sebagian Jawa Tengah melalui berbagai unit bisnis seperti Toserba YOGYA, Toserba Griya, Yomart, dan Yogya Xpress.',
      },
      {
        type: 'callout',
        tone: 'info',
        title: 'Misi Layanan Yogya Group',
        text: '"Setia memenuhi kebutuhan masyarakat" — diwujudkan dengan menyajikan produk berkualitas, unggul dalam layanan, akrab dan bersahabat, serta menghadirkan suasana belanja yang menyenangkan. Komitmen harga terjangkau dijalankan lewat program **Harga Murah Setiap Hari** seperti **Serba Hemat** dan **Harga Heran** (Harga Hemat Akhir Pekan).',
      },
      {
        type: 'heading',
        id: 'sejarah-toserba-yogya',
        text: 'Perjalanan Sejarah: Dari Toko Batik DJOKDJA ke Ritel Modern',
      },
      {
        type: 'timeline',
        items: [
          {
            year: '1948',
            title: 'Berawal dari Toko Batik DJOKDJA',
            text: 'Bapak Gondosasmito mendirikan toko batik bernama DJOKDJA di daerah Kosambi (Jl. Ahmad Yani), Bandung, dengan luas sekitar 100 m² dan 8 orang karyawan.',
          },
          {
            year: '1972',
            title: 'Transformasi Menjadi YOGYA',
            text: 'Pengelolaan dilanjutkan oleh Bapak Boedi Siswanto Basuki dan Ibu Tina Handayani. Toko berkembang menjual barang kebutuhan sehari-hari dan ejaan namanya diubah dari DJOKDJA menjadi YOGYA.',
          },
          {
            year: '28 Oktober 1982',
            title: 'Gerai Modern Pertama di Jl. Sunda No. 60, Bandung',
            text: 'Bertepatan dengan Hari Sumpah Pemuda, dibuka cabang pertama berkonsep department store modern dengan 40 karyawan. Tanggal ini ditetapkan sebagai hari lahir Toserba YOGYA.',
          },
          {
            year: '1998–Kini',
            title: 'Berkembang Menjadi Yogya Group (PT Akur Pratama)',
            text: 'Di bawah manajemen profesional, Yogya berkembang menjadi jaringan ritel besar dengan puluhan gerai Toserba Yogya, Griya, dan Yomart. Pada 16 Februari 2000, Yogya menerima APRINDO Award sebagai salah satu perintis ritel modern di Indonesia.',
          },
        ],
      },
      {
        type: 'figure',
        src: '/assets/artikel/toserba-yogya-sunda-bandung.jpg',
        alt: 'Gedung ikonik Toserba YOGYA di Jalan Sunda, Kota Bandung',
        caption:
          'Gedung ikonik Toserba YOGYA di kawasan Jl. Sunda, Bandung — saksi lahirnya gerai modern pertama pada 28 Oktober 1982.',
        credit: 'Foto: Pikiran Rakyat',
        creditUrl:
          'https://prfmnews.pikiran-rakyat.com/bandung-raya/pr-136973278/cek-36-lokasi-yogya-toserba-dan-griya-di-bandung-cocok-untuk-belanja-bulanan',
      },
      {
        type: 'heading',
        id: 'yogya-di-bogor-tempat-pkl-bdp',
        text: 'Jejak di Bogor: Yogya Cimanggu dan Yogya Grand Dramaga',
      },
      {
        type: 'paragraph',
        text: 'Bagi komunitas BDP SMK Globin, Yogya memiliki arti khusus karena **Yogya Cimanggu** dan **Yogya Grand Dramaga** merupakan mitra tempat pelaksanaan PKL di Kota Bogor:',
      },
      {
        type: 'list',
        style: 'bullet',
        items: [
          '**Yogya Cimanggu (Kawasan Cimanggu / Tanah Sareal):** Toserba Yogya Bogor Indah Plaza mulai beroperasi pada 18 November 1996 di Jl. Sholeh Iskandar, Kedungbadak. Pada **22 April 2026**, gerai ini bertransformasi dan diresmikan di gedung baru **Yogya Cimanggu Avenue** (Jl. KH Sholeh Iskandar, Tanah Sareal, Bogor) dengan tema *beyond experience* — area supermarket yang lebih luas, zona fesyen kekinian, food court, serta area rekreasi keluarga, beroperasi pukul 08.00–21.00 WIB.',
          '**Yogya Grand Dramaga:** Berlokasi di Jl. Raya Dramaga No. 30, Margajaya, Kecamatan Bogor Barat, Kota Bogor. Gerai ini melayani kebutuhan masyarakat di kawasan Dramaga dan sekitarnya dengan format supermarket dan department store.',
        ],
      },
      {
        type: 'heading',
        id: 'kompetensi-bdp-di-yogya',
        text: 'Apa yang Dipelajari Siswa BDP / Pemasaran di Toserba Yogya?',
      },
      {
        type: 'paragraph',
        text: 'Format bisnis Toserba Yogya sangat selaras dengan kompetensi keahlian Bisnis Daring dan Pemasaran. Selama PKL, siswa berkesempatan mengamati dan mempraktikkan proses bisnis ritel secara langsung sesuai penempatan divisinya:',
      },
      {
        type: 'table',
        caption: 'Keterkaitan area kerja di Toserba Yogya dengan kompetensi BDP',
        headers: ['Area / Divisi', 'Praktik yang Dipelajari', 'Kompetensi BDP'],
        rows: [
          [
            'Pramuniaga / Sales Floor',
            'Menyapa pelanggan, menjelaskan spesifikasi & promo produk (product knowledge), teknik menawarkan barang',
            'Penjualan tatap muka & komunikasi bisnis',
          ],
          [
            'Display / Visual Merchandising',
            'Penataan rak yang rapi dan menarik, kesesuaian label harga (price tag), penataan area promosi',
            'Display produk & visual merchandising',
          ],
          [
            'Persediaan / Receiving',
            'Pengecekan tanggal kedaluwarsa, rotasi stok FIFO/FEFO, penerimaan dan pengecekan barang dagang',
            'Pengelolaan persediaan barang dagang',
          ],
          [
            'Kasir / Front-End',
            'Mengoperasikan mesin kasir (POS), memindai barang, memproses pembayaran tunai & nontunai secara akurat',
            'Administrasi transaksi & mesin kasir',
          ],
          [
            'Customer Service / Customer Relations',
            'Melayani pertanyaan dan keluhan pelanggan, informasi promo & membership, menjaga loyalitas pelanggan',
            'Pelayanan prima & hubungan pelanggan',
          ],
        ],
      },
      {
        type: 'heading',
        id: 'menjalin-hubungan-baik-saat-pkl',
        text: 'Menjalin Hubungan Baik Selama dan Setelah PKL',
      },
      {
        type: 'paragraph',
        text: 'Diterima PKL di perusahaan sebesar Yogya Group adalah kepercayaan yang diberikan kepada pribadi siswa sekaligus nama baik sekolah. Hubungan baik yang dibangun hari ini akan menentukan kesan perusahaan terhadap sekolah, membuka kesempatan bagi adik kelas, bahkan menjadi jalan rekrutmen kerja setelah lulus.',
      },
      {
        type: 'list',
        style: 'number',
        items: [
          '**Terapkan budaya 3S (Senyum, Salam, Sapa) dan sikap hormat.** Sapa pembimbing industri, karyawan senior, hingga petugas kebersihan dan keamanan dengan ramah setiap bertemu. Keramahan adalah mata uang utama di dunia ritel.',
          '**Disiplin waktu, grooming, dan kepatuhan pada SOP.** Hadir sebelum jam shift, kenakan seragam/atribut sesuai ketentuan, jaga kerapian, dan ikuti aturan keamanan serta kerahasiaan data toko tanpa tawar-menawar.',
          '**Proaktif belajar, bukan pasif menunggu.** Jika tugas sudah selesai, tawarkan bantuan kepada senior atau bertanya hal yang belum dipahami dengan sopan. Catat jawaban di jurnal agar tidak menanyakan hal yang sama berulang kali.',
          '**Jujur dan bertanggung jawab atas kesalahan.** Bila terjadi salah input, salah penataan, atau kendala saat melayani pelanggan, segera laporkan kepada pembimbing/supervisor. Jangan menyembunyikan masalah atau berdebat dengan pelanggan.',
          '**Jaga komunikasi dua arah antara sekolah dan industri.** Sampaikan perkembangan serta kendala kepada guru pembimbing dan pembimbing industri secara berkala agar setiap masukan cepat ditindaklanjuti.',
          '**Akhiri PKL dengan kesan yang baik.** Saat masa PKL berakhir, pamit secara resmi, kembalikan seluruh atribut/ID card dengan lengkap, selesaikan laporan tepat waktu, serta sampaikan ucapan terima kasih tertulis atau kenang-kenangan dari sekolah kepada manajemen dan pembimbing.',
          '**Rawat silaturahmi setelah lulus.** Hubungan tidak berhenti saat sertifikat diterima. Menjaga kontak profesional dengan pembimbing dapat membuka informasi lowongan kerja, program guru tamu, kunjungan industri, hingga rekrutmen lulusan SMK.',
        ],
      },
      {
        type: 'callout',
        tone: 'tip',
        title: 'Prinsip Emas Anak PKL BDP',
        text: 'Keterampilan mengoperasikan kasir atau menata rak bisa dipelajari dalam hitungan minggu, tetapi **kepercayaan dan reputasi baik** dibangun setiap hari lewat sikap. Datanglah sebagai pembelajar, pulanglah meninggalkan kesan profesional.',
      },
      {
        type: 'sources',
        items: [
          { label: 'Situs Resmi Yogya Group (yogyagroup.com)', url: 'https://www.yogyagroup.com/' },
          {
            label:
              'Kompas.id Advertorial — "Belanja Sekaligus Rekreasi, Yogya Cimanggu Avenue Bogor Bidik Gen Z" (24 April 2026)',
            url: 'https://adv.kompas.id/baca/belanja-sekaligus-rekreasi-yogya-cimanggu-avenue-bogor-bidik-gen-z/',
          },
          {
            label: 'Wikipedia — Yogya Group / PT Akur Pratama',
            url: 'https://en.wikipedia.org/wiki/Yogya_Group',
          },
          {
            label: 'Repositori UNIKOM — Gambaran Umum Perusahaan PT Akur Pratama (Yogya Group)',
            url: 'https://elibrary.unikom.ac.id/id/eprint/6649/8/BAB%20II.pdf',
          },
        ],
      },
    ],
  },
  {
    slug: 'apa-itu-pkl-dan-alur-pelaksanaannya',
    title: 'Apa Itu PKL? Pengertian, Tujuan, dan Alur Pelaksanaannya di SMK',
    shortTitle: 'Apa Itu PKL dan Bagaimana Alur Pelaksanaannya?',
    excerpt:
      'Praktik Kerja Lapangan (PKL) adalah bagian penting dari kurikulum SMK yang menghubungkan teori di kelas dengan praktik nyata di dunia industri. Pahami tujuan, tahapan pelaksanaan dari pembekalan sampai sidang laporan, serta dokumen yang wajib disiapkan.',
    category: 'PKL & Kurikulum SMK',
    tags: ['PKL', 'Praktik Kerja Lapangan', 'Kurikulum SMK', 'DUDI', 'Alur PKL'],
    date: '2026-12-06',
    dateLabel: '6 Desember 2026',
    readMinutes: 6,
    author: 'Tim BDP 2023-2026',
    featured: false,
    accent: 'blue',
    image:
      'https://cdn.phototourl.com/member/2026-04-24-cec2082c-8c04-4ae2-8006-01ffc260757b.jpg',
    imageAlt: 'Dokumentasi kegiatan bersama komunitas BDP 2023-2026',
    imageCredit: 'Dokumentasi Komunitas BDP 2023-2026',
    blocks: [
      {
        type: 'lead',
        text: 'Di Sekolah Menengah Kejuruan (SMK), lulusan tidak hanya dituntut paham teori, tetapi juga siap bekerja sesuai standar industri. Jembatan antara ruang kelas dan dunia kerja itulah yang disebut **Praktik Kerja Lapangan (PKL)**.',
      },
      {
        type: 'heading',
        id: 'pengertian-pkl',
        text: 'Apa Itu PKL?',
      },
      {
        type: 'paragraph',
        text: '**Praktik Kerja Lapangan (PKL)** — dalam berbagai kurikulum SMK juga dikenal sebagai **Praktik Kerja Industri (Prakerin)** — adalah kegiatan pembelajaran terstruktur yang dilaksanakan di **Dunia Usaha dan Dunia Industri (DUDI)** atau instansi mitra. PKL merupakan bagian resmi dari kurikulum SMK untuk mencapai kompetensi keahlian tertentu yang tidak cukup jika hanya dipelajari lewat simulasi di sekolah.',
      },
      {
        type: 'paragraph',
        text: 'Berbeda dengan magang informal, PKL memiliki **kurikulum, target kompetensi, pembimbing ganda (guru pembimbing sekolah dan pembimbing/instruktur industri), jurnal kegiatan harian, serta penilaian resmi** yang direkapitulasi ke dalam rapor dan menjadi bagian penting dari kesiapan kelulusan.',
      },
      {
        type: 'callout',
        tone: 'info',
        title: 'Khusus untuk Jurusan Bisnis Daring & Pemasaran (BDP)',
        text: 'PKL bagi siswa BDP umumnya dilaksanakan di perusahaan ritel modern (seperti Toserba Yogya), minimarket, distributor, atau perusahaan jasa pemasaran/e-commerce. Siswa mempraktikkan langsung pelayanan prima, penjualan produk, administrasi transaksi/kasir, penataan display, pengelolaan stok, hingga promosi digital.',
      },
      {
        type: 'heading',
        id: 'tujuan-dan-manfaat-pkl',
        text: 'Tujuan dan Manfaat PKL',
      },
      {
        type: 'list',
        style: 'bullet',
        items: [
          '**Menerapkan ilmu ke pekerjaan nyata:** mengubah teori pemasaran, administrasi transaksi, dan komunikasi bisnis menjadi keterampilan kerja yang terukur.',
          '**Membangun etos kerja dan soft skills:** melatih kedisiplinan, tanggung jawab, kerja sama tim, manajemen waktu, serta komunikasi profesional dengan atasan dan pelanggan.',
          '**Mengenal budaya dan SOP industri:** memahami standar mutu, keselamatan dan kesehatan kerja (K3), serta etika profesional di perusahaan.',
          '**Menyelaraskan kurikulum sekolah dengan kebutuhan industri (*link and match*):** masukan dari dunia usaha membantu sekolah memperbarui materi ajar agar relevan.',
          '**Memperluas jejaring karier dan peluang rekrutmen:** siswa yang berprestasi dan beretika baik selama PKL sering kali mendapat prioritas informasi lowongan atau penawaran kerja setelah lulus.',
        ],
      },
      {
        type: 'heading',
        id: 'alur-pelaksanaan-pkl',
        text: 'Bagaimana Alur Pelaksanaan PKL di SMK?',
      },
      {
        type: 'paragraph',
        text: 'Durasi dan jadwal PKL dapat berbeda pada tiap SMK (umumnya berlangsung beberapa bulan di kelas XI atau XII sesuai struktur kurikulum sekolah), namun alur pelaksanaannya secara umum mengikuti **7 tahapan berikut**:',
      },
      {
        type: 'steps',
        items: [
          {
            title: 'Pemetaan Kompetensi & Kemitraan dengan DUDI',
            text: 'Sekolah menentukan kompetensi yang harus dicapai siswa dan menjalin kerja sama (MoU/Perjanjian Kerja Sama) dengan perusahaan mitra yang sesuai dengan jurusan — misalnya perusahaan ritel untuk jurusan BDP.',
            points: [
              'Verifikasi kesesuaian bidang usaha industri dengan konsentrasi keahlian.',
              'Penentuan kuota peserta, jadwal, dan perangkat administrasi kerja sama.',
            ],
          },
          {
            title: 'Pembekalan Pra-PKL di Sekolah',
            text: 'Sebelum diterjunkan, siswa mengikuti pembekalan agar siap memasuki lingkungan kerja.',
            points: [
              'Etika profesi, sikap kerja (3S & grooming), dan komunikasi di tempat kerja.',
              'Keselamatan dan Kesehatan Kerja (K3) serta pengenalan umum SOP industri.',
              'Penjelasan teknis jurnal harian, penyusunan laporan, dan aturan penilaian.',
            ],
          },
          {
            title: 'Pengajuan Surat Permohonan & Penempatan',
            text: 'Sekolah mengirimkan surat permohonan resmi beserta daftar nama siswa kepada HRD/manajemen perusahaan tujuan.',
            points: [
              'Menunggu surat balasan persetujuan (diterima/ditolak/dijadwalkan ulang).',
              'Pembagian lokasi penempatan, kelompok, dan penetapan guru pembimbing.',
            ],
          },
          {
            title: 'Serah Terima & Orientasi di Tempat PKL',
            text: 'Guru pembimbing menyerahkan siswa secara resmi kepada pihak perusahaan (HRD atau pembimbing industri).',
            points: [
              'Pengenalan lingkungan kerja, struktur organisasi, tata tertib, dan pembagian divisi/shift.',
              'Penandatanganan rencana kegiatan atau target kompetensi selama PKL.',
            ],
          },
          {
            title: 'Pelaksanaan Harian, Jurnal & Monitoring Guru',
            text: 'Siswa melaksanakan pekerjaan sesuai arahan pembimbing industri dan SOP perusahaan.',
            points: [
              'Mengisi absensi kehadiran dan **jurnal/logbook harian** yang diperiksa serta diparaf pembimbing industri.',
              'Guru pembimbing sekolah melakukan kunjungan monitoring untuk memantau perkembangan dan membantu mengatasi kendala.',
            ],
          },
          {
            title: 'Penyusunan Laporan & Ujian / Sidang PKL',
            text: 'Selama dan menjelang akhir PKL, siswa menyusun laporan tertulis sebagai bukti pertanggungjawaban ilmiah dan praktis.',
            points: [
              'Isi laporan umumnya mencakup profil perusahaan, struktur organisasi, uraian tugas harian, kompetensi yang diperoleh, serta kendala dan cara penyelesaiannya.',
              'Presentasi/sidang laporan di hadapan guru penguji (dan/atau pembimbing industri) sesuai ketentuan sekolah.',
            ],
          },
          {
            title: 'Penarikan, Penilaian Akhir & Sertifikat',
            text: 'Setelah masa PKL selesai, sekolah menjemput/menarik siswa kembali melalui penutupan resmi.',
            points: [
              'Perusahaan menyerahkan sertifikat/surat keterangan selesai PKL beserta lembar penilaian sikap, pengetahuan, dan keterampilan.',
              'Sekolah merekapitulasi nilai industri dan nilai laporan ke dalam rapor, lalu melakukan evaluasi kemitraan.',
            ],
          },
        ],
      },
      {
        type: 'heading',
        id: 'dokumen-penting-pkl',
        text: 'Dokumen Penting yang Perlu Disiapkan Siswa',
      },
      {
        type: 'table',
        headers: ['Tahap', 'Dokumen / Perlengkapan'],
        rows: [
          [
            'Sebelum berangkat',
            'Surat pengantar/tugas dari sekolah, jadwal PKL, kontak guru pembimbing, seragam/atribut sesuai aturan, serta kelengkapan administrasi yang diminta perusahaan (misalnya daftar riwayat hidup/pasfoto bila dipersyaratkan).',
          ],
          [
            'Selama PKL',
            'Buku jurnal/logbook harian, buku catatan SOP & product knowledge, alat tulis, serta kartu identitas/ID card peserta PKL.',
          ],
          [
            'Akhir PKL',
            'Draf & laporan akhir PKL yang telah diperiksa pembimbing, lembar penilaian industri, sertifikat/surat keterangan selesai PKL, serta surat/ucapan terima kasih sekolah.',
          ],
        ],
      },
      {
        type: 'callout',
        tone: 'tip',
        title: 'Checklist Harian Saat PKL',
        text: 'Hadir tepat waktu → absen → tanyakan prioritas tugas hari ini → kerjakan sesuai SOP → catat aktivitas dan hal baru yang dipelajari di jurnal → minta paraf/validasi pembimbing sebelum pulang. Kebiasaan kecil ini membuat penyusunan laporan akhir menjadi jauh lebih mudah.',
      },
    ],
  },
  {
    slug: 'pelayanan-prima-kunci-sukses-ritel-dan-pkl',
    title: 'Pelayanan Prima di Dunia Ritel: Bekal Wajib Siswa Pemasaran Saat PKL',
    shortTitle: 'Pelayanan Prima: Kunci Sukses di Ritel Modern',
    excerpt:
      'Pelanggan mungkin lupa harga sebuah barang, tetapi mereka selalu ingat bagaimana mereka dilayani. Pelajari konsep pelayanan prima, alur melayani pelanggan, dan cara menangani komplain dengan tenang sesuai SOP.',
    category: 'Tips & Karier',
    tags: ['Pelayanan Prima', 'Customer Service', 'Ritel', 'Tips PKL', 'Pemasaran'],
    date: '2026-12-06',
    dateLabel: '6 Desember 2026',
    readMinutes: 5,
    author: 'Tim BDP 2023-2026',
    featured: false,
    accent: 'yellow',
    image:
      'https://cdn.phototourl.com/member/2026-04-27-b80dac5e-36a5-4d68-8273-5e44bc32e446.jpg',
    imageAlt: 'Praktik pelayanan prima pada kegiatan Ujikom 2026 BDP',
    imageCredit: 'Dokumentasi Ujikom 2026 BDP',
    blocks: [
      {
        type: 'lead',
        text: 'Produk yang sama bisa dibeli di banyak toko, bahkan secara daring. Lalu apa yang membuat pelanggan memilih kembali ke sebuah gerai? Jawabannya sering kali bukan sekadar harga, melainkan **pengalaman saat dilayani**.',
      },
      {
        type: 'heading',
        id: 'apa-itu-pelayanan-prima',
        text: 'Apa Itu Pelayanan Prima (Service Excellence)?',
      },
      {
        type: 'paragraph',
        text: '**Pelayanan prima** adalah upaya memberikan pelayanan terbaik yang memenuhi atau bahkan melampaui harapan pelanggan secara konsisten, cepat, tepat, ramah, dan menyenangkan. Dalam pembelajaran pemasaran di SMK, sikap pelayanan ini identik dengan budaya **3S (Senyum, Salam, Sapa)** yang diperkuat dengan kepedulian, empati, serta penguasaan produk.',
      },
      {
        type: 'figure',
        src: 'https://cdn.phototourl.com/member/2026-04-27-fcf74c9b-78dc-41cc-8451-576dc6282ca6.jpg',
        alt: 'Praktik penulisan nota pesanan oleh siswa BDP',
        caption:
          'Ketelitian dalam pencatatan pesanan dan transaksi adalah bagian tak terpisahkan dari pelayanan prima (Dokumentasi Ujikom 2026 BDP).',
        credit: 'Dokumentasi Ujikom 2026 BDP',
      },
      {
        type: 'heading',
        id: 'lima-tahap-melayani-pelanggan',
        text: '5 Tahap Melayani Pelanggan di Toko Ritel',
      },
      {
        type: 'steps',
        items: [
          {
            title: 'Sambut dengan Hangat (Greeting)',
            text: 'Berikan kontak mata yang sopan, tersenyum, dan ucapkan salam sesuai waktu ("Selamat pagi, Kak/Pak/Bu, ada yang bisa dibantu?"). Jangan mengabaikan pelanggan yang baru mendekat ke area rak.',
          },
          {
            title: 'Gali Kebutuhan dengan Mendengar Aktif',
            text: 'Tanyakan kebutuhan secara spesifik tanpa mendesak: berapa jumlahnya, untuk siapa, atau kisaran anggarannya. Dengarkan sampai selesai sebelum memberi saran.',
          },
          {
            title: 'Tawarkan Solusi & Informasi Produk yang Jujur',
            text: 'Jelaskan manfaat, harga, promo yang sedang berlaku, serta perbedaan varian secara akurat. Lakukan penawaran produk pelengkap secara wajar, bukan memaksa.',
          },
          {
            title: 'Proses Transaksi dengan Cermat & Konfirmasi',
            text: 'Ulangi kembali pesanan pelanggan untuk memastikan tidak ada kesalahan barang atau jumlah, lalu proses pembayaran secara transparan dan teliti.',
          },
          {
            title: 'Tutup dengan Apresiasi (Closing)',
            text: 'Serahkan barang dan struk dengan sopan, ucapkan terima kasih, dan tutup dengan kalimat ramah seperti "Terima kasih sudah berbelanja, ditunggu kunjungan berikutnya."',
          },
        ],
      },
      {
        type: 'heading',
        id: 'menangani-komplain-pelanggan',
        text: 'Cara Menangani Komplain Pelanggan dengan Profesional',
      },
      {
        type: 'paragraph',
        text: 'Komplain bukan ancaman, melainkan kesempatan memperbaiki layanan. Namun sebagai peserta PKL, penting untuk mengetahui batas kewenangan dan mengikuti SOP perusahaan:',
      },
      {
        type: 'list',
        style: 'number',
        items: [
          '**Tetap tenang dan dengarkan tanpa memotong.** Jangan meninggikan nada suara atau merasa diserang secara pribadi.',
          '**Tunjukkan empati dan sampaikan permohonan maaf atas ketidaknyamanannya.** Contoh: "Mohon maaf atas ketidaknyamanannya, Bu. Saya pahami dulu kendalanya."',
          '**Verifikasi masalah secara fakta.** Periksa barang, struk, atau kondisi yang dikeluhkan sesuai prosedur.',
          '**Berikan solusi sesuai kewenangan, atau eskalasi dengan sigap.** Jika kebijakan retur/refund berada di tangan supervisor atau Customer Service, dampingi pelanggan dengan sopan — jangan menjanjikan hal di luar wewenang.',
          '**Catat dan laporkan.** Sampaikan kejadian kepada pembimbing agar menjadi bahan evaluasi layanan.',
        ],
      },
      {
        type: 'callout',
        tone: 'warning',
        title: 'Hindari Kebiasaan Ini Saat Melayani Pelanggan',
        text: 'Bermain ponsel di area layanan, mengobrol berkelompok dengan sesama peserta PKL saat pelanggan lewat, menjawab "tidak tahu" tanpa berusaha mencarikan bantuan, serta menebak-nebak informasi harga atau promo.',
      },
    ],
  },
  {
    slug: 'mengenal-ujikom-smk-bisnis-daring-pemasaran',
    title: 'Mengenal Uji Kompetensi Keahlian (Ujikom) SMK: Bukti Nyata Kesiapan Lulusan BDP',
    shortTitle: 'Mengenal Ujikom SMK & Persiapannya untuk Jurusan BDP',
    excerpt:
      'Ujikom menguji apakah lulusan SMK benar-benar mampu bekerja sesuai standar industri, dinilai langsung oleh penguji eksternal. Kenali bentuk tugas Ujikom BDP — dari mesin kasir hingga penyusunan SOP — dan strategi menghadapinya.',
    category: 'PKL & Kurikulum SMK',
    tags: ['Ujikom', 'UKK', 'Kurikulum SMK', 'Kasir', 'SOP'],
    date: '2026-12-06',
    dateLabel: '6 Desember 2026',
    readMinutes: 4,
    author: 'Tim BDP 2023-2026',
    featured: false,
    accent: 'purple',
    image:
      'https://cdn.phototourl.com/member/2026-04-27-cf6796c2-c08c-4f91-be68-6fbd23074c18.jpg',
    imageAlt: 'Uji Kompetensi mengoperasikan mesin kasir di Lab BDP dihadapan penguji eksternal',
    imageCredit: 'Dokumentasi Ujikom 2026 BDP',
    blocks: [
      {
        type: 'lead',
        text: 'Setelah menempuh pembelajaran di sekolah dan menyelesaikan PKL di industri, siswa SMK menghadapi satu tahapan penting sebelum dinyatakan kompeten: **Uji Kompetensi Keahlian (UKK)** atau yang akrab disebut **Ujikom**.',
      },
      {
        type: 'heading',
        id: 'apa-itu-ujikom',
        text: 'Apa Itu Ujikom dan Mengapa Melibatkan Penguji Eksternal?',
      },
      {
        type: 'paragraph',
        text: '**Ujikom (UKK)** adalah penilaian kompetensi yang diselenggarakan satuan pendidikan bersama mitra dunia kerja, asosiasi profesi, atau Lembaga Sertifikasi Profesi (LSP) untuk mengukur pencapaian kompetensi siswa sesuai standar keahlian dan kebutuhan industri. Hasilnya menjadi salah satu indikator ketercapaian standar kompetensi lulusan dan dapat digunakan sebagai portofolio saat melamar kerja.',
      },
      {
        type: 'paragraph',
        text: 'Kehadiran **penguji eksternal dari industri** memastikan bahwa penilaian tidak hanya berdasarkan standar sekolah, tetapi juga standar nyata di tempat kerja — mulai dari ketepatan prosedur, kecepatan, keakuratan hasil, hingga sikap kerja peserta.',
      },
      {
        type: 'heading',
        id: 'bentuk-tugas-ujikom-bdp',
        text: 'Seperti Apa Ujikom Jurusan BDP? Pengalaman Angkatan 2023–2026',
      },
      {
        type: 'paragraph',
        text: 'Berdasarkan dokumentasi Ujikom 2026 di Laboratorium BDP, kompetensi yang diujikan mencakup rangkaian pekerjaan nyata di bidang pemasaran dan operasional ritel:',
      },
      {
        type: 'list',
        style: 'bullet',
        items: [
          '**Mengoperasikan mesin kasir (POS):** memproses transaksi penjualan secara runtut, akurat, dan sesuai prosedur pembayaran.',
          '**Pelayanan prima:** mempraktikkan cara menyambut, melayani, dan menutup interaksi dengan pelanggan secara profesional.',
          '**Penulisan nota pesanan:** mencatat detail pesanan pelanggan dengan jelas, lengkap, dan tanpa kesalahan perhitungan.',
          '**Penyusunan serta presentasi laporan SOP:** memahami alur kerja standar suatu tugas dan mempresentasikannya secara runtut.',
          '**Pembuatan laporan hasil praktik:** merangkum proses kerja dan hasil transaksi/pelayanan dalam format dokumen yang rapi.',
        ],
      },
      {
        type: 'figure',
        src: 'https://cdn.phototourl.com/member/2026-04-27-ab5a1063-1919-4c41-ae75-c4522bd2d434.jpg',
        alt: 'Proses transaksi pada pelaksanaan Ujikom 2026 BDP',
        caption:
          'Suasana praktik proses transaksi pada Ujikom 2026 di Lab BDP (Dokumentasi Komunitas BDP 2023-2026).',
        credit: 'Dokumentasi Ujikom 2026 BDP',
      },
      {
        type: 'heading',
        id: 'tips-menghadapi-ujikom',
        text: 'Strategi Sukses Menghadapi Ujikom',
      },
      {
        type: 'list',
        style: 'number',
        items: [
          '**Pelajari skema dan kisi-kisi uji lebih awal.** Pahami urutan tugas, alokasi waktu, serta aspek yang dinilai (persiapan, proses, hasil, dan sikap kerja).',
          '**Manfaatkan pengalaman PKL.** SOP yang kamu praktikkan di tempat PKL — seperti di Toserba Yogya — adalah bekal terbaik karena Ujikom menilai kebiasaan kerja yang benar, bukan hafalan semalam.',
          '**Latihan berulang dengan simulasi waktu.** Biasakan mengoperasikan kasir, menulis nota, atau mempresentasikan SOP dengan batas waktu agar tidak gugup saat diamati penguji.',
          '**Jaga grooming, K3, dan kerapian area kerja.** Kerapian meja kerja dan sikap tenang sejak awal menciptakan kesan profesional di mata penguji eksternal.',
          '**Bila melakukan kesalahan kecil, koreksi sesuai prosedur.** Jangan panik; jelaskan langkah perbaikan dengan tenang lalu lanjutkan tugas hingga tuntas.',
        ],
      },
      {
        type: 'callout',
        tone: 'tip',
        title: 'PKL dan Ujikom Saling Melengkapi',
        text: 'Anggap PKL sebagai tempat menempa kebiasaan kerja yang benar, dan Ujikom sebagai panggung untuk membuktikannya. Keduanya adalah portofolio berharga menuju dunia kerja setelah lulus.',
      },
    ],
  },
];

export function getArtikelBySlug(slug) {
  return ARTIKEL_LIST.find((article) => article.slug === slug) || null;
}

export function getRelatedArtikel(currentSlug, limit = 2) {
  const current = getArtikelBySlug(currentSlug);
  if (!current) return ARTIKEL_LIST.slice(0, limit);
  const sameCategory = ARTIKEL_LIST.filter(
    (a) => a.slug !== currentSlug && a.category === current.category,
  );
  const others = ARTIKEL_LIST.filter(
    (a) => a.slug !== currentSlug && a.category !== current.category,
  );
  return [...sameCategory, ...others].slice(0, limit);
}

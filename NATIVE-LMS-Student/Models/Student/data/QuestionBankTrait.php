<?php

// Offline question bank fixtures for demo assessment rendering.
trait StudentQuestionBankTrait
{
    public static function getQuestionBank(): array
    {
        $pg = static fn (int $id, string $question, array $opts, string $correct, ?string $img = null): array => [
            'id' => $id,
            'type' => $img ? 'pg_image' : 'pg',
            'question' => $question,
            ...($img ? ['image_url' => $img] : []),
            'options' => array_combine(['A', 'B', 'C', 'D'], $opts),
            'correct_answer' => $correct,
            'weight' => 5,
        ];
        $essay = static fn (int $id, string $question, int $weight = 10, ?string $img = null): array => [
            'id' => $id,
            'type' => $img ? 'essay_image' : 'essay',
            'question' => $question,
            ...($img ? ['image_url' => $img] : []),
            'weight' => $weight,
        ];

        $items = [
            $pg(
                1,
                'Apa kepanjangan dari TPM?',
                ['Total Productive Maintenance', 'Total Preventive Maintenance', 'Time Productive Maintenance', 'Total Process Management'],
                'A'
            ),
            $pg(2, 'Manakah yang bukan termasuk dari 5S?', ['Seiri', 'Seiton', 'Seiketsu', 'Seishin'], 'D'),
            $pg(
                4,
                'Standard operating procedure (SOP) dibuat untuk?',
                ['Mempersulit pekerjaan', 'Menjaga konsistensi dan standar kualitas', 'Hiasan dinding', 'Meningkatkan biaya'],
                'B'
            ),
            $pg(5, 'Alat Pelindung Diri (APD) harus dipakai saat?', ['Istirahat', 'Memasuki area berbahaya/produksi', 'Makan', 'Pulang'], 'B'),
            $pg(
                6,
                'Perhatikan gambar rambu keselamatan berikut. Apa arti dari rambu tersebut?',
                ['Wajib Menggunakan Masker', 'Kawasan Wajib Sepatu Safety', 'Bahaya Tegangan Tinggi', 'Titik Kumpul Evakuasi'],
                'C',
                'https://images.unsplash.com/photo-1571589335687-70e6481cc8cc?w=600&auto=format&fit=crop'
            ),
            $pg(
                7,
                'Apa tujuan utama dari proses "Check" dalam siklus PDCA?',
                ['Membuat rencana perbaikan', 'Melaksanakan perbaikan', 'Membandingkan hasil eksekusi dengan rencana', 'Menjadikan perbaikan sebagai standar baru'],
                'C'
            ),
            $pg(8, 'Dalam konsep lean manufacturing, waste yang berupa penumpukan barang setengah jadi disebut?', ['Overproduction', 'Waiting', 'Inventory', 'Defect'], 'C'),
            $pg(
                9,
                'Berikut adalah grafik defect bulan ini. Pada minggu ke berapa defect rate paling tinggi?',
                ['Minggu ke-1', 'Minggu ke-2', 'Minggu ke-3', 'Minggu ke-4'],
                'B',
                'https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=600&auto=format&fit=crop'
            ),
            $pg(10, 'Siapa yang bertanggung jawab mengisi logbook harian mesin (Check Sheet)?', ['Hanya Supervisor', 'Operator mesin yang bersangkutan', 'Tim Maintenance saja', 'Manajer Pabrik'], 'B'),
            $pg(
                11,
                'Jika Anda menemukan genangan oli di area jalur jalan, langkah pertama yang sesuai standar K3 adalah?',
                ['Membiarkannya karena tugas petugas kebersihan', 'Melompati genangan tersebut', 'Mengamankan area dan melaporkan/membersihkan segera', 'Menunggu sampai shift selesai'],
                'C'
            ),
            $essay(3, 'Jelaskan secara singkat tujuan dari penerapan Kaizen di area kerja Anda!'),
            $essay(12, 'Sebutkan 3 jenis pemborosan (waste) yang paling sering Anda temui di area kerja, dan berikan usulan solusinya.', 15),
            $essay(13, 'Jelaskan langkah-langkah yang harus dilakukan jika mesin mengalami anomali suara secara tiba-tiba.'),
            $essay(
                14,
                'Berdasarkan denah evakuasi di bawah ini, jelaskan jalur evakuasi terbaik jika terjadi kebakaran di Area Assembling 1!',
                15,
                'https://images.unsplash.com/photo-1502920514313-52581002a659?w=600&auto=format&fit=crop'
            ),
            $essay(15, 'Mengapa komunikasi saat serah terima (handover) shift sangat kritikal untuk kelancaran produksi?'),
            $essay(16, 'Deskripsikan alur pelaporan jika Anda menemukan cacat (defect) pada komponen yang berasal dari supplier.'),
            $essay(
                17,
                'Perhatikan foto penempatan barang berikut. Analisis apakah penempatan tersebut sudah sesuai standar 5S (Seiton). Berikan alasan Anda.',
                15,
                'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?w=600&auto=format&fit=crop'
            ),
            $essay(18, 'Apa peran Anda sebagai operator dalam mendukung pencapaian target efisiensi energi di perusahaan?'),
            $essay(19, 'Berikan satu contoh riil penerapan Poka-Yoke (Mistake Proofing) di seksi Anda.'),
            $essay(20, 'Bagaimana sikap Anda jika diminta melakukan pekerjaan yang SOP-nya belum pernah Anda terima pelatihannya?'),
        ];

        $bank = [];
        foreach ($items as $item) {
            $bank[$item['id']] = $item;
        }
        return $bank;
    }
}

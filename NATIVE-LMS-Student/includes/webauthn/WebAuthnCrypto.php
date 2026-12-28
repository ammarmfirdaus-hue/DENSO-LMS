<?php

declare(strict_types=1);

require_once dirname(__DIR__) . '/DlsExceptions.php';

/**
 * Low-level RFC 8949 CBOR decoder and COSE-key-to-PEM converter for DlsWebAuthn.
 */
class DlsWebAuthnCrypto
{
    // Converts a COSE_Key map (ES256 P-256 or RS256) into a standard X.509 SPKI PEM public key.
    public static function coseKeyToPem(array $cose): array
    {
        $kty = (int) ($cose[1] ?? 0);
        $alg = (int) ($cose[3] ?? 0);

        if ($kty === 2 && ($alg === -7 || $alg === 0)) {
            $crv = (int) ($cose[-1] ?? 0);
            $x = $cose[-2] ?? null;
            $y = $cose[-3] ?? null;
            if ($crv !== 1 || !is_string($x) || !is_string($y) || strlen($x) !== 32 || strlen($y) !== 32) {
                throw new DlsWebAuthnException('Parameter kunci publik ES256 (P-256) tidak valid.');
            }
            $uncompressedPoint = "\x04" . $x . $y;
            $derHeader = hex2bin('3059301306072a8648ce3d020106082a8648ce3d030107034200');
            return [self::derToPem($derHeader . $uncompressedPoint), -7];
        }

        if ($kty === 3 && ($alg === -257 || $alg === 0)) {
            $n = $cose[-1] ?? null;
            $e = $cose[-2] ?? null;
            if (!is_string($n) || !is_string($e)) {
                throw new DlsWebAuthnException('Parameter kunci publik RS256 tidak valid.');
            }
            $rsaPub = self::asn1Seq(self::asn1Int($n) . self::asn1Int($e));
            $algId = self::asn1Seq(hex2bin('06092a864886f70d0101010500'));
            $bitString = "\x03" . self::asn1Len(strlen($rsaPub) + 1) . "\x00" . $rsaPub;
            $der = self::asn1Seq($algId . $bitString);
            return [self::derToPem($der), -257];
        }

        throw new DlsWebAuthnException('Algoritma kunci publik belum didukung (gunakan ES256 atau RS256).');
    }

    // Minimal RFC 8949 CBOR decoder covering WebAuthn attestation & COSE key types.
    public static function cborDecode(string $data, int &$offset): mixed
    {
        if ($offset >= strlen($data)) {
            throw new DlsWebAuthnException('Data CBOR terpotong.');
        }
        $initial = ord($data[$offset++]);
        $major = $initial >> 5;
        $info = $initial & 0x1F;

        return match ($major) {
            0 => self::cborReadLength($data, $offset, $info),
            1 => -1 - self::cborReadLength($data, $offset, $info),
            2 => self::cborReadBytes($data, $offset, $info, 'bstr'),
            3 => self::cborReadBytes($data, $offset, $info, 'tstr'),
            4 => self::cborReadList($data, $offset, $info),
            5 => self::cborReadMap($data, $offset, $info),
            7 => match ($info) {
                20 => false,
                21 => true,
                default => null,
            },
            default => throw new DlsWebAuthnException('Tipe data CBOR tidak didukung.'),
        };
    }

    private static function derToPem(string $der): string
    {
        return "-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode($der), 64, "\n") . "-----END PUBLIC KEY-----\n";
    }

    private static function asn1Len(int $len): string
    {
        if ($len < 0x80) {
            return chr($len);
        }
        $bin = ltrim(pack('N', $len), "\x00");
        return chr(0x80 | strlen($bin)) . $bin;
    }

    private static function asn1Seq(string $data): string
    {
        return "\x30" . self::asn1Len(strlen($data)) . $data;
    }

    private static function asn1Int(string $bytes): string
    {
        $bytes = ltrim($bytes, "\x00");
        if ($bytes === '' || (ord($bytes[0]) & 0x80) !== 0) {
            $bytes = "\x00" . $bytes;
        }
        return "\x02" . self::asn1Len(strlen($bytes)) . $bytes;
    }

    private static function cborReadLength(string $data, int &$offset, int $add): int
    {
        if ($add < 24) {
            return $add;
        }
        $specs = [
            24 => [1, 'C', 'uint8'],
            25 => [2, 'n', 'uint16'],
            26 => [4, 'N', 'uint32'],
            27 => [8, 'J', 'uint64'],
        ];
        if (!isset($specs[$add])) {
            throw new DlsWebAuthnException('Encoding panjang CBOR tidak didukung.');
        }
        [$size, $format, $label] = $specs[$add];
        if ($offset + $size > strlen($data)) {
            throw new DlsWebAuthnException('CBOR ' . $label . ' terpotong.');
        }
        $val = unpack($format, substr($data, $offset, $size))[1];
        $offset += $size;
        return $val;
    }

    private static function cborReadBytes(string $data, int &$offset, int $info, string $kind): string
    {
        $n = self::cborReadLength($data, $offset, $info);
        if ($offset + $n > strlen($data)) {
            throw new DlsWebAuthnException('CBOR ' . $kind . ' terpotong.');
        }
        $out = substr($data, $offset, $n);
        $offset += $n;
        return $out;
    }

    private static function cborReadList(string $data, int &$offset, int $info): array
    {
        $n = self::cborReadLength($data, $offset, $info);
        $arr = [];
        for ($i = 0; $i < $n; $i++) {
            $arr[] = self::cborDecode($data, $offset);
        }
        return $arr;
    }

    private static function cborReadMap(string $data, int &$offset, int $info): array
    {
        $n = self::cborReadLength($data, $offset, $info);
        $map = [];
        for ($i = 0; $i < $n; $i++) {
            $k = self::cborDecode($data, $offset);
            $v = self::cborDecode($data, $offset);
            $map[$k] = $v;
        }
        return $map;
    }
}

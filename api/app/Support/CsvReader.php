<?php

namespace App\Support;

use App\Exceptions\BusinessRuleException;
use SplFileObject;

/**
 * Streams a CSV upload row by row (SplFileObject + fgetcsv) and maps each row onto its header.
 */
final class CsvReader
{
    public const MAX_ROWS = 500;

    /**
     * @param  list<string>  $required  header columns that must be present
     * @param  list<string>  $optional  header columns that are read when present
     * @return array<int, array<string, ?string>> data rows keyed by their line number in the file
     */
    public static function read(string $path, array $required, array $optional = [], int $maxRows = self::MAX_ROWS): array
    {
        $file = new SplFileObject($path);
        $file->setFlags(SplFileObject::READ_CSV | SplFileObject::READ_AHEAD | SplFileObject::SKIP_EMPTY | SplFileObject::DROP_NEW_LINE);

        $header = null;
        $rows = [];

        foreach ($file as $index => $cells) {
            if (! is_array($cells) || self::isBlank($cells)) {
                continue;
            }

            if ($header === null) {
                $header = self::header($cells, $required);

                continue;
            }

            if (count($rows) >= $maxRows) {
                throw new BusinessRuleException('csv-too-many-rows', "A CSV import can contain at most {$maxRows} rows.", 422, [
                    'file' => ["A CSV import can contain at most {$maxRows} rows."],
                ]);
            }

            $row = [];
            foreach ([...$required, ...$optional] as $column) {
                $position = $header[$column] ?? null;
                $row[$column] = $position === null ? null : self::clean($cells[$position] ?? null);
            }

            $rows[$index + 1] = $row;
        }

        if ($header === null || $rows === []) {
            throw new BusinessRuleException('csv-empty', 'The CSV file has no data rows.', 422, [
                'file' => ['The CSV file has no data rows.'],
            ]);
        }

        return $rows;
    }

    /**
     * @param  array<int, ?string>  $cells
     * @param  list<string>  $required
     * @return array<string, int> column name => position
     */
    private static function header(array $cells, array $required): array
    {
        $header = [];
        foreach ($cells as $position => $cell) {
            $name = str_replace([' ', '-'], '_', mb_strtolower((string) self::clean($cell)));
            $header[$name] ??= $position;
        }

        if ($missing = array_diff($required, array_keys($header))) {
            $message = 'The CSV header must include: '.implode(', ', $required).'. Missing: '.implode(', ', $missing).'.';

            throw new BusinessRuleException('csv-invalid-header', $message, 422, ['file' => [$message]]);
        }

        return $header;
    }

    private static function clean(?string $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $value = preg_replace('/^\x{FEFF}|[\x00-\x1F\x7F]/u', '', $value) ?? '';
        $value = trim($value);

        return $value === '' ? null : $value;
    }

    /**
     * @param  array<int, ?string>  $cells
     */
    private static function isBlank(array $cells): bool
    {
        return collect($cells)->every(fn (?string $cell) => self::clean($cell) === null);
    }
}

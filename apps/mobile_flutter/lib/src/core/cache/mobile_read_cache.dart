import 'dart:convert';
import 'dart:io';

import 'package:drift/drift.dart';
import 'package:drift/native.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';

class MobileReadCache extends GeneratedDatabase {
  MobileReadCache() : super(_openConnection());

  @override
  Iterable<TableInfo> get allTables => const [];

  @override
  int get schemaVersion => 1;

  @override
  MigrationStrategy get migration {
    return MigrationStrategy(
      onCreate: (migrator) async {
        await customStatement('''
          CREATE TABLE mobile_read_cache (
            cache_key TEXT PRIMARY KEY,
            clinic_id TEXT NOT NULL,
            user_id TEXT NOT NULL,
            payload_json TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
          )
        ''');
        await customStatement(
          'CREATE INDEX mobile_read_cache_scope_idx ON mobile_read_cache (clinic_id, user_id)',
        );
        await customStatement(
          'CREATE INDEX mobile_read_cache_expiry_idx ON mobile_read_cache (expires_at)',
        );
      },
    );
  }

  Future<List<Map<String, dynamic>>?> readList({
    required String key,
    required String clinicId,
    required String userId,
  }) async {
    final now = DateTime.now().toUtc().toIso8601String();
    final rows = await customSelect(
      '''
        SELECT payload_json
        FROM mobile_read_cache
        WHERE cache_key = ?
          AND clinic_id = ?
          AND user_id = ?
          AND expires_at > ?
        LIMIT 1
      ''',
      variables: [
        Variable<String>(key),
        Variable<String>(clinicId),
        Variable<String>(userId),
        Variable<String>(now),
      ],
    ).get();

    if (rows.isEmpty) {
      return null;
    }

    final decoded = jsonDecode(rows.first.read<String>('payload_json'));
    if (decoded is! List) {
      return null;
    }

    return decoded.whereType<Map<String, dynamic>>().toList();
  }

  Future<void> writeList({
    required String key,
    required String clinicId,
    required String userId,
    required List<Map<String, dynamic>> payload,
    required Duration ttl,
  }) async {
    final now = DateTime.now().toUtc();
    final expiresAt = now.add(ttl).toIso8601String();

    await customInsert(
      '''
        INSERT INTO mobile_read_cache (
          cache_key,
          clinic_id,
          user_id,
          payload_json,
          expires_at,
          updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(cache_key) DO UPDATE SET
          clinic_id = excluded.clinic_id,
          user_id = excluded.user_id,
          payload_json = excluded.payload_json,
          expires_at = excluded.expires_at,
          updated_at = excluded.updated_at
      ''',
      variables: [
        Variable<String>(key),
        Variable<String>(clinicId),
        Variable<String>(userId),
        Variable<String>(jsonEncode(payload)),
        Variable<String>(expiresAt),
        Variable<String>(now.toIso8601String()),
      ],
    );
  }

  Future<void> invalidateScope({
    required String clinicId,
    required String userId,
  }) async {
    await customUpdate(
      'DELETE FROM mobile_read_cache WHERE clinic_id = ? AND user_id = ?',
      variables: [
        Variable<String>(clinicId),
        Variable<String>(userId),
      ],
    );
  }

  Future<void> pruneExpired() async {
    await customUpdate(
      'DELETE FROM mobile_read_cache WHERE expires_at <= ?',
      variables: [Variable<String>(DateTime.now().toUtc().toIso8601String())],
    );
  }
}

LazyDatabase _openConnection() {
  return LazyDatabase(() async {
    final directory = await getApplicationDocumentsDirectory();
    final file = File(p.join(directory.path, 'covet_read_cache.sqlite'));
    return NativeDatabase.createInBackground(file);
  });
}

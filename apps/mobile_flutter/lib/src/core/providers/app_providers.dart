import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../cache/mobile_read_cache.dart';
import '../config/app_config.dart';
import '../models/mobile_context.dart';
import '../models/operational_models.dart';
import '../services/mobile_api_client.dart';
import '../services/operational_repository.dart';
import '../services/clinical_repository.dart';
import '../services/clinic_records_repository.dart';
import '../services/business_repository.dart';

const _activeClinicKey = 'covet.activeClinicId';
const _contextCacheKey = 'covet.mobileContextCache';
const _contextCacheWrittenAtKey = 'covet.mobileContextCacheWrittenAt';
const _contextCacheTtl = Duration(minutes: 2);
const apiBaseUrlOverrideKey = 'covet.apiBaseUrlOverride';

String? initialApiBaseUrlOverride;

final apiBaseUrlOverrideProvider =
    NotifierProvider<ApiBaseUrlOverrideController, String?>(
  ApiBaseUrlOverrideController.new,
);

class ApiBaseUrlOverrideController extends Notifier<String?> {
  @override
  String? build() => initialApiBaseUrlOverride;

  void setUrl(String value) {
    state = value.trim();
  }
}

final appConfigProvider = Provider<AppConfig>((ref) {
  final override = ref.watch(apiBaseUrlOverrideProvider);
  final config = AppConfig.fromEnvironment();
  if (!config.enableApiOverride) {
    return config;
  }

  final normalizedOverride = override?.trim();
  if (normalizedOverride == null ||
      normalizedOverride.isEmpty ||
      !config.acceptsApiOverride(normalizedOverride)) {
    return config;
  }

  return config.copyWith(
    apiBaseUrl: normalizedOverride,
    allowLocalApi: false,
  );
});

final supabaseClientProvider = Provider<SupabaseClient?>((ref) {
  final config = ref.watch(appConfigProvider);
  if (!config.hasSupabase) {
    return null;
  }

  return Supabase.instance.client;
});

final mobileApiClientProvider = Provider<MobileApiClient?>((ref) {
  final config = ref.watch(appConfigProvider);
  final supabase = ref.watch(supabaseClientProvider);
  if (!config.hasApi || supabase == null) {
    return null;
  }

  final api = MobileApiClient(config: config, supabase: supabase);
  ref.onDispose(api.close);
  return api;
});

final operationalRepositoryProvider = Provider<OperationalRepository?>((ref) {
  final supabase = ref.watch(supabaseClientProvider);
  if (supabase == null) {
    return null;
  }

  return OperationalRepository(supabase);
});

final clinicalRepositoryProvider = Provider<ClinicalRepository?>((ref) {
  final supabase = ref.watch(supabaseClientProvider);
  if (supabase == null) {
    return null;
  }

  return ClinicalRepository(supabase);
});

final clinicRecordsRepositoryProvider =
    Provider<ClinicRecordsRepository?>((ref) {
  final supabase = ref.watch(supabaseClientProvider);
  if (supabase == null) {
    return null;
  }

  return ClinicRecordsRepository(supabase);
});

final businessRepositoryProvider = Provider<BusinessRepository?>((ref) {
  final supabase = ref.watch(supabaseClientProvider);
  if (supabase == null) {
    return null;
  }

  return BusinessRepository(supabase);
});

final mobileReadCacheProvider = Provider<MobileReadCache>((ref) {
  final cache = MobileReadCache();
  ref.onDispose(cache.close);
  return cache;
});

final sharedPreferencesProvider = FutureProvider<SharedPreferences>((ref) {
  return SharedPreferences.getInstance();
});

final fcmTokenProvider = Provider<String?>((ref) => null);

final deviceTokenRegistrationProvider = FutureProvider<void>((ref) async {
  final fcmToken = ref.watch(fcmTokenProvider);
  final context = await ref.watch(mobileContextControllerProvider.future);
  final api = ref.watch(mobileApiClientProvider);
  if (fcmToken == null || context == null || api == null) {
    return;
  }

  await api.registerDeviceToken(
    clinicId: context.activeMembership.clinicId,
    fcmToken: fcmToken,
    platform: _currentPlatform(),
    deviceLabel: 'CoVet Mobile',
  );
});

final mobileContextControllerProvider =
    AsyncNotifierProvider<MobileContextController, MobileAppContext?>(
  MobileContextController.new,
);

class MobileContextController extends AsyncNotifier<MobileAppContext?> {
  @override
  Future<MobileAppContext?> build() async {
    final api = ref.watch(mobileApiClientProvider);
    final supabase = ref.watch(supabaseClientProvider);
    if (api == null || supabase?.auth.currentSession == null) {
      return null;
    }

    final preferences = await ref.watch(sharedPreferencesProvider.future);
    final clinicId = preferences.getString(_activeClinicKey);
    final cached = _readCachedContext(
      preferences: preferences,
      userId: supabase!.auth.currentUser?.id,
      clinicId: clinicId,
    );
    if (cached != null) {
      Future.microtask(() => _refreshContextInBackground(
            api: api,
            preferences: preferences,
            clinicId: clinicId,
          ));
      return cached;
    }

    return _loadNetworkContext(
      api: api,
      preferences: preferences,
      clinicId: clinicId,
    );
  }

  Future<MobileAppContext> _loadNetworkContext({
    required MobileApiClient api,
    required SharedPreferences preferences,
    required String? clinicId,
  }) async {
    MobileAppContext context;
    try {
      context = await api.loadContext(clinicId: clinicId);
    } on MobileApiException {
      if (clinicId == null || clinicId.isEmpty) {
        rethrow;
      }

      await preferences.remove(_activeClinicKey);
      context = await api.loadContext();
    }
    await preferences.setString(
      _activeClinicKey,
      context.activeMembership.clinicId,
    );
    await _writeCachedContext(preferences, context);
    return context;
  }

  Future<void> refresh() async {
    state = const AsyncLoading();
    state = await AsyncValue.guard(() async {
      final api = ref.read(mobileApiClientProvider);
      final supabase = ref.read(supabaseClientProvider);
      if (api == null || supabase?.auth.currentSession == null) {
        return null;
      }
      final preferences = await ref.read(sharedPreferencesProvider.future);
      return _loadNetworkContext(
        api: api,
        preferences: preferences,
        clinicId: preferences.getString(_activeClinicKey),
      );
    });
  }

  Future<MobileAppContext> loadRequiredContext() async {
    state = const AsyncLoading();
    final result = await AsyncValue.guard(build);
    state = result;

    return result.when(
      data: (context) {
        if (context == null) {
          throw const MobileApiException(
            'Sua conta ainda não possui uma clínica ativa.',
          );
        }

        return context;
      },
      error: (error, _) {
        if (error is MobileApiException) {
          throw error;
        }

        throw const MobileApiException(
          'Não foi possível carregar sua clínica. Verifique a API CoVet.',
        );
      },
      loading: () => throw const MobileApiException(
        'Carregando dados da clínica. Tente novamente.',
      ),
    );
  }

  Future<MobileAppContext> selectClinic(String clinicId) async {
    final api = ref.read(mobileApiClientProvider);
    if (api == null) {
      throw const MobileApiException('API CoVet não configurada.');
    }

    state = const AsyncLoading();
    final result = await AsyncValue.guard(() async {
      final context = await api.setActiveClinic(clinicId);
      final preferences = await ref.read(sharedPreferencesProvider.future);
      await preferences.setString(_activeClinicKey, clinicId);
      await _writeCachedContext(preferences, context);
      return context;
    });
    state = result;

    return result.when(
      data: (context) => context,
      error: (error, _) {
        if (error is MobileApiException) {
          throw error;
        }

        throw const MobileApiException(
          'Não foi possível trocar a clínica ativa.',
        );
      },
      loading: () => throw const MobileApiException(
        'Trocando clínica ativa. Tente novamente.',
      ),
    );
  }

  Future<void> _refreshContextInBackground({
    required MobileApiClient api,
    required SharedPreferences preferences,
    required String? clinicId,
  }) async {
    try {
      final context = await _loadNetworkContext(
        api: api,
        preferences: preferences,
        clinicId: clinicId,
      );
      state = AsyncData(context);
    } catch (_) {
      // Mantém o contexto recente em telas já carregadas; operações online
      // continuam validadas por RLS e permissões no backend.
    }
  }
}

MobileAppContext? _readCachedContext({
  required SharedPreferences preferences,
  required String? userId,
  required String? clinicId,
}) {
  if (userId == null || userId.isEmpty) {
    return null;
  }

  final raw = preferences.getString(_contextCacheKey);
  final writtenAtText = preferences.getString(_contextCacheWrittenAtKey);
  final writtenAt =
      writtenAtText == null ? null : DateTime.tryParse(writtenAtText);
  if (raw == null ||
      writtenAt == null ||
      DateTime.now().difference(writtenAt) > _contextCacheTtl) {
    return null;
  }

  try {
    final decoded = jsonDecode(raw);
    if (decoded is! Map<String, dynamic>) return null;
    final context = MobileAppContext.fromJson(decoded);
    if (context.user.id != userId) return null;
    if (clinicId != null &&
        clinicId.isNotEmpty &&
        context.activeMembership.clinicId != clinicId) {
      return null;
    }
    return context;
  } catch (_) {
    return null;
  }
}

Future<void> _writeCachedContext(
  SharedPreferences preferences,
  MobileAppContext context,
) async {
  await preferences.setString(_contextCacheKey, jsonEncode(context.toJson()));
  await preferences.setString(
    _contextCacheWrittenAtKey,
    DateTime.now().toIso8601String(),
  );
}

final shellOverviewProvider = FutureProvider<ShellOverview?>((ref) async {
  final context = await ref.watch(mobileContextControllerProvider.future);
  final api = ref.watch(mobileApiClientProvider);
  if (context == null || api == null) {
    return null;
  }

  return api.loadShellOverview(clinicId: context.activeMembership.clinicId);
});

final upcomingAppointmentsProvider =
    FutureProvider<List<AppointmentSummary>>((ref) async {
  final context = await ref.watch(mobileContextControllerProvider.future);
  final repository = ref.watch(operationalRepositoryProvider);
  final cache = ref.watch(mobileReadCacheProvider);
  if (context == null ||
      repository == null ||
      !context.hasPermission('agenda.read')) {
    return [];
  }

  return _readThroughList(
    cache: cache,
    context: context,
    key: 'appointments.upcoming',
    fromJson: AppointmentSummary.fromJson,
    toJson: (item) => item.toJson(),
    loadFresh: () =>
        repository.loadUpcomingAppointments(context.activeMembership.clinicId),
  );
});

final customersProvider = FutureProvider<List<CustomerSummary>>((ref) async {
  final context = await ref.watch(mobileContextControllerProvider.future);
  final repository = ref.watch(operationalRepositoryProvider);
  final cache = ref.watch(mobileReadCacheProvider);
  if (context == null ||
      repository == null ||
      !context.hasAnyPermission(['customers.read', 'customers.write'])) {
    return [];
  }

  return _readThroughList(
    cache: cache,
    context: context,
    key: 'customers.index',
    fromJson: CustomerSummary.fromJson,
    toJson: (item) => item.toJson(),
    loadFresh: () =>
        repository.loadCustomers(context.activeMembership.clinicId),
  );
});

final petsProvider = FutureProvider<List<PetSummary>>((ref) async {
  final context = await ref.watch(mobileContextControllerProvider.future);
  final repository = ref.watch(operationalRepositoryProvider);
  final cache = ref.watch(mobileReadCacheProvider);
  if (context == null ||
      repository == null ||
      !context.hasAnyPermission(['pets.read', 'pets.write'])) {
    return [];
  }

  return _readThroughList(
    cache: cache,
    context: context,
    key: 'pets.index',
    fromJson: PetSummary.fromJson,
    toJson: (item) => item.toJson(),
    loadFresh: () => repository.loadPets(context.activeMembership.clinicId),
  );
});

Future<List<T>> _readThroughList<T>({
  required MobileReadCache cache,
  required MobileAppContext context,
  required String key,
  required T Function(Map<String, dynamic> json) fromJson,
  required Map<String, dynamic> Function(T item) toJson,
  required Future<List<T>> Function() loadFresh,
}) async {
  final clinicId = context.activeMembership.clinicId;
  final userId = context.user.id;
  final scopedKey = '$userId:$clinicId:$key';

  try {
    final cached = await cache.readList(
      key: scopedKey,
      clinicId: clinicId,
      userId: userId,
    );
    if (cached != null) {
      return cached.map(fromJson).toList();
    }
  } catch (_) {
    // Falha de cache não deve bloquear uma leitura protegida por RLS.
  }

  final fresh = await loadFresh();

  try {
    await cache.writeList(
      key: scopedKey,
      clinicId: clinicId,
      userId: userId,
      payload: fresh.map(toJson).toList(),
      ttl: const Duration(minutes: 3),
    );
    await cache.pruneExpired();
  } catch (_) {
    // O cache é uma otimização local. A fonte de verdade continua no Supabase.
  }

  return fresh;
}

String _currentPlatform() {
  return switch (defaultTargetPlatform) {
    TargetPlatform.android => 'android',
    TargetPlatform.iOS => 'ios',
    _ => 'unknown',
  };
}

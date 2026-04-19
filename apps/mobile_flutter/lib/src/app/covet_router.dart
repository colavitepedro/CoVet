import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../core/providers/app_providers.dart';
import '../features/auth/login_screen.dart';
import '../features/agenda/agenda_screen.dart';
import '../features/appointments/appointments_screen.dart';
import '../features/business/business_module_screen.dart';
import '../features/calendar/calendar_screen.dart';
import '../features/clinics/clinic_picker_screen.dart';
import '../features/customers/customers_screen.dart';
import '../features/exams/exams_screen.dart';
import '../features/home/mobile_shell.dart';
import '../features/home/today_screen.dart';
import '../features/inpatient/inpatient_screen.dart';
import '../features/modules/module_detail_screen.dart';
import '../features/notifications/notifications_screen.dart';
import '../features/packages/packages_screen.dart';
import '../features/pets/pets_screen.dart';
import '../features/vaccines/vaccines_screen.dart';
import '../features/search/global_search_screen.dart';
import '../features/setup/setup_required_screen.dart';

final covetRouterProvider = Provider<GoRouter>((ref) {
  final config = ref.watch(appConfigProvider);
  final supabase = ref.watch(supabaseClientProvider);

  return GoRouter(
    initialLocation: config.isReady ? '/login' : '/setup',
    routes: [
      GoRoute(
        path: '/setup',
        builder: (context, state) => const SetupRequiredScreen(),
      ),
      GoRoute(
        path: '/login',
        builder: (context, state) => const LoginScreen(),
      ),
      GoRoute(
        path: '/clinics',
        builder: (context, state) => const ClinicPickerScreen(),
      ),
      GoRoute(
        path: '/app',
        builder: (context, state) => const MobileShell(),
      ),
      GoRoute(
        path: '/search',
        builder: (context, state) => const GlobalSearchScreen(),
      ),
      GoRoute(
        path: '/notifications',
        builder: (context, state) => const NotificationsScreen(),
      ),
      GoRoute(
        path: '/module/:moduleId',
        builder: (context, state) {
          final moduleId = state.pathParameters['moduleId'] ?? '';
          if (moduleId == 'dashboard') return const TodayScreen();
          if (moduleId == 'agenda') return const AgendaScreen();
          if (moduleId == 'grooming') return const GroomingScreen();
          if (moduleId == 'calendar') return const CalendarScreen();
          if (moduleId == 'appointments') return const AppointmentsScreen();
          if (moduleId == 'inpatient') return const InpatientScreen();
          if (moduleId == 'customers') return const CustomersScreen();
          if (moduleId == 'pets') return const PetsScreen();
          if (moduleId == 'vaccines') return const VaccinesScreen();
          if (moduleId == 'exams') return const ExamsScreen();
          if (moduleId == 'packages') return const PackagesScreen();
          if (_businessModuleIds.contains(moduleId)) {
            return BusinessModuleScreen(moduleId: moduleId);
          }
          return ModuleDetailScreen(moduleId: moduleId);
        },
      ),
    ],
    redirect: (BuildContext context, GoRouterState state) {
      if (!config.isReady) {
        return state.matchedLocation == '/setup' ? null : '/setup';
      }

      final isLoggedIn = supabase?.auth.currentSession != null;
      final isPublic = state.matchedLocation == '/login' ||
          state.matchedLocation == '/setup';

      if (!isLoggedIn && !isPublic) {
        return '/login';
      }

      if (isLoggedIn && state.matchedLocation == '/login') {
        return '/clinics';
      }

      return null;
    },
  );
});

const _businessModuleIds = {
  'catalog',
  'stock',
  'quotes',
  'loyalty',
  'finance',
  'reports',
  'indicators',
  'audit',
  'settings',
  'profile',
  'guide',
};

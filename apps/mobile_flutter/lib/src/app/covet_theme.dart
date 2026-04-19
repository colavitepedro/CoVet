import 'package:flutter/material.dart';

const covetPrimary = Color(0xFF166B5B);
const covetPrimaryDark = Color(0xFF0F4D43);
const covetAccent = Color(0xFFE1A93B);
const covetInk = Color(0xFF17201D);
const covetMuted = Color(0xFF697873);
const covetSurface = Color(0xFFF6F8F7);
const covetSurfaceElevated = Color(0xFFFFFFFF);
const covetSurfaceAlt = Color(0xFFEFF4F2);
const covetLine = Color(0xFFDDE5E1);
const covetDanger = Color(0xFF9D2A1E);
const covetSuccess = Color(0xFF167253);
const covetWarning = Color(0xFF8A5B00);

ThemeData buildCoVetTheme() {
  final colorScheme = ColorScheme.fromSeed(
    seedColor: covetPrimary,
    brightness: Brightness.light,
    primary: covetPrimary,
    secondary: covetAccent,
    surface: Colors.white,
  );

  return ThemeData(
    useMaterial3: true,
    colorScheme: colorScheme,
    scaffoldBackgroundColor: covetSurface,
    visualDensity: VisualDensity.standard,
    dividerTheme: const DividerThemeData(
      color: covetLine,
      thickness: 1,
      space: 1,
    ),
    textTheme: const TextTheme(
      displaySmall: TextStyle(letterSpacing: 0),
      headlineLarge: TextStyle(letterSpacing: 0),
      headlineMedium: TextStyle(letterSpacing: 0),
      headlineSmall: TextStyle(letterSpacing: 0),
      titleLarge: TextStyle(letterSpacing: 0),
      titleMedium: TextStyle(letterSpacing: 0),
      titleSmall: TextStyle(letterSpacing: 0),
      bodyLarge: TextStyle(letterSpacing: 0),
      bodyMedium: TextStyle(letterSpacing: 0),
      bodySmall: TextStyle(letterSpacing: 0),
      labelLarge: TextStyle(letterSpacing: 0),
      labelMedium: TextStyle(letterSpacing: 0),
      labelSmall: TextStyle(letterSpacing: 0),
    ),
    fontFamily: 'Roboto',
    appBarTheme: const AppBarTheme(
      centerTitle: false,
      elevation: 0,
      backgroundColor: covetSurface,
      foregroundColor: covetInk,
      surfaceTintColor: Colors.transparent,
    ),
    navigationBarTheme: NavigationBarThemeData(
      height: 68,
      backgroundColor: Colors.white,
      indicatorColor: covetPrimary.withValues(alpha: 0.1),
      shadowColor: Colors.black.withValues(alpha: 0.08),
      surfaceTintColor: Colors.transparent,
      labelTextStyle: WidgetStateProperty.resolveWith((states) {
        final selected = states.contains(WidgetState.selected);
        return TextStyle(
          color: selected ? covetPrimaryDark : covetMuted,
          fontSize: 11.5,
          fontWeight: selected ? FontWeight.w900 : FontWeight.w700,
          letterSpacing: 0,
        );
      }),
      iconTheme: WidgetStateProperty.resolveWith((states) {
        final selected = states.contains(WidgetState.selected);
        return IconThemeData(
          color: selected ? covetPrimaryDark : covetMuted,
          size: selected ? 24 : 23,
        );
      }),
    ),
    bottomNavigationBarTheme: const BottomNavigationBarThemeData(
      backgroundColor: Colors.white,
      selectedItemColor: covetPrimary,
      unselectedItemColor: covetMuted,
      type: BottomNavigationBarType.fixed,
      selectedLabelStyle: TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
      unselectedLabelStyle:
          TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
    ),
    cardTheme: CardThemeData(
      color: covetSurfaceElevated,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(8),
        side: const BorderSide(color: covetLine),
      ),
      clipBehavior: Clip.antiAlias,
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Colors.white,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(8),
        borderSide: const BorderSide(color: covetLine),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(8),
        borderSide: const BorderSide(color: covetLine),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(8),
        borderSide: const BorderSide(color: covetPrimary, width: 1.4),
      ),
    ),
    chipTheme: ChipThemeData(
      backgroundColor: Colors.white,
      selectedColor: covetPrimary,
      disabledColor: covetSurfaceAlt,
      side: const BorderSide(color: covetLine),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
      labelStyle: const TextStyle(
        color: covetPrimaryDark,
        fontWeight: FontWeight.w800,
        letterSpacing: 0,
      ),
      secondaryLabelStyle: const TextStyle(
        color: Colors.white,
        fontWeight: FontWeight.w900,
        letterSpacing: 0,
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: covetPrimary,
        foregroundColor: Colors.white,
        minimumSize: const Size.fromHeight(50),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
        textStyle: const TextStyle(fontWeight: FontWeight.w800),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: covetPrimaryDark,
        minimumSize: const Size.fromHeight(48),
        side: const BorderSide(color: covetLine),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
        textStyle: const TextStyle(fontWeight: FontWeight.w800),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        foregroundColor: covetPrimaryDark,
        textStyle: const TextStyle(fontWeight: FontWeight.w900),
      ),
    ),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      backgroundColor: covetInk,
      contentTextStyle: const TextStyle(
        color: Colors.white,
        fontWeight: FontWeight.w700,
      ),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
    ),
  );
}

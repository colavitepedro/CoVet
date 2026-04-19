import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';

import '../config/app_config.dart';

class MobileNotifications {
  MobileNotifications._();

  static final _localNotifications = FlutterLocalNotificationsPlugin();

  static Future<String?> initialize(AppConfig config) async {
    if (!config.enableFirebase || kIsWeb) {
      return null;
    }

    try {
      await Firebase.initializeApp();
      await _localNotifications.initialize(
        settings: const InitializationSettings(
          android: AndroidInitializationSettings('@mipmap/ic_launcher'),
          iOS: DarwinInitializationSettings(),
        ),
      );

      const channel = AndroidNotificationChannel(
        'covet_operational_alerts',
        'Alertas operacionais',
        description: 'Notificações importantes da rotina da clínica.',
        importance: Importance.high,
      );

      await _localNotifications
          .resolvePlatformSpecificImplementation<
              AndroidFlutterLocalNotificationsPlugin>()
          ?.createNotificationChannel(channel);

      await FirebaseMessaging.instance.requestPermission();
      await FirebaseMessaging.instance
          .setForegroundNotificationPresentationOptions(
        alert: true,
        badge: true,
        sound: true,
      );

      FirebaseMessaging.onMessage.listen((message) {
        final notification = message.notification;
        final android = notification?.android;
        if (notification == null || android == null) {
          return;
        }

        _localNotifications.show(
          id: notification.hashCode,
          title: notification.title,
          body: notification.body,
          notificationDetails: const NotificationDetails(
            android: AndroidNotificationDetails(
              'covet_operational_alerts',
              'Alertas operacionais',
              channelDescription:
                  'Notificações importantes da rotina da clínica.',
              importance: Importance.high,
              priority: Priority.high,
            ),
          ),
        );
      });

      return FirebaseMessaging.instance.getToken();
    } catch (_) {
      return null;
    }
  }
}

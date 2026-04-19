class MobileSearchResponse {
  const MobileSearchResponse({
    required this.query,
    required this.sections,
  });

  factory MobileSearchResponse.fromJson(Map<String, dynamic> json) {
    return MobileSearchResponse(
      query: json['query'] as String? ?? '',
      sections: (json['sections'] as List<dynamic>? ?? [])
          .whereType<Map<String, dynamic>>()
          .map(MobileSearchSection.fromJson)
          .toList(),
    );
  }

  final String query;
  final List<MobileSearchSection> sections;
}

class MobileSearchSection {
  const MobileSearchSection({
    required this.key,
    required this.label,
    required this.items,
  });

  factory MobileSearchSection.fromJson(Map<String, dynamic> json) {
    return MobileSearchSection(
      key: json['key'] as String? ?? '',
      label: json['label'] as String? ?? 'Resultados',
      items: (json['items'] as List<dynamic>? ?? [])
          .whereType<Map<String, dynamic>>()
          .map(MobileSearchItem.fromJson)
          .toList(),
    );
  }

  final String key;
  final String label;
  final List<MobileSearchItem> items;
}

class MobileSearchItem {
  const MobileSearchItem({
    required this.id,
    required this.type,
    required this.title,
    required this.subtitle,
    required this.meta,
    required this.targetModule,
    required this.targetHref,
  });

  factory MobileSearchItem.fromJson(Map<String, dynamic> json) {
    final target = json['target'] as Map<String, dynamic>? ?? {};
    return MobileSearchItem(
      id: json['id'] as String? ?? '',
      type: json['type'] as String? ?? 'item',
      title: json['title'] as String? ?? 'Resultado',
      subtitle: json['subtitle'] as String? ?? '',
      meta: json['meta'] as String?,
      targetModule: target['module'] as String? ?? '',
      targetHref: target['href'] as String? ?? '',
    );
  }

  final String id;
  final String type;
  final String title;
  final String subtitle;
  final String? meta;
  final String targetModule;
  final String targetHref;
}

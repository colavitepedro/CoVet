class AppointmentSummary {
  const AppointmentSummary({
    required this.id,
    required this.time,
    required this.petName,
    required this.customerName,
    required this.service,
    required this.professional,
    required this.status,
  });

  factory AppointmentSummary.fromJson(Map<String, dynamic> json) {
    return AppointmentSummary(
      id: json['id'] as String? ?? '',
      time: json['time'] as String? ?? '--:--',
      petName: json['petName'] as String? ?? 'Pet não informado',
      customerName: json['customerName'] as String? ?? 'Cliente não informado',
      service: json['service'] as String? ?? 'Atendimento',
      professional: json['professional'] as String? ?? 'Equipe CoVet',
      status: json['status'] as String? ?? 'Pendente',
    );
  }

  final String id;
  final String time;
  final String petName;
  final String customerName;
  final String service;
  final String professional;
  final String status;

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'time': time,
      'petName': petName,
      'customerName': customerName,
      'service': service,
      'professional': professional,
      'status': status,
    };
  }
}

class CustomerSummary {
  const CustomerSummary({
    required this.id,
    required this.name,
    required this.initials,
    required this.contact,
  });

  factory CustomerSummary.fromJson(Map<String, dynamic> json) {
    return CustomerSummary(
      id: json['id'] as String? ?? '',
      name: json['name'] as String? ?? 'Cliente sem nome',
      initials: json['initials'] as String? ?? 'CV',
      contact: json['contact'] as String? ?? 'Sem contato',
    );
  }

  final String id;
  final String name;
  final String initials;
  final String contact;

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'name': name,
      'initials': initials,
      'contact': contact,
    };
  }
}

class PetSummary {
  const PetSummary({
    required this.id,
    required this.customerId,
    required this.name,
    required this.species,
    required this.breed,
    required this.customerName,
    required this.status,
  });

  factory PetSummary.fromJson(Map<String, dynamic> json) {
    return PetSummary(
      id: json['id'] as String? ?? '',
      customerId: json['customerId'] as String?,
      name: json['name'] as String? ?? 'Pet sem nome',
      species: json['species'] as String? ?? 'Espécie não informada',
      breed: json['breed'] as String? ?? 'Raça não informada',
      customerName: json['customerName'] as String? ?? 'Tutor não informado',
      status: json['status'] as String? ?? 'Ativo',
    );
  }

  final String id;
  final String? customerId;
  final String name;
  final String species;
  final String breed;
  final String customerName;
  final String status;

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'customerId': customerId,
      'name': name,
      'species': species,
      'breed': breed,
      'customerName': customerName,
      'status': status,
    };
  }
}

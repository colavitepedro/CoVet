import 'package:flutter/material.dart';
import 'package:realtime_client/realtime_client.dart';

import '../../app/covet_theme.dart';
import '../../core/models/mobile_context.dart';
import '../../core/models/clinical_models.dart';
import '../../core/services/clinical_repository.dart';
import '../../shared/widgets/status_pill.dart';

class AppointmentClinicalSheet extends StatefulWidget {
  const AppointmentClinicalSheet({
    super.key,
    required this.appointment,
    required this.appContext,
    required this.repository,
    this.inpatientMode = false,
    this.onChanged,
  });

  final AppointmentRecord appointment;
  final MobileAppContext appContext;
  final ClinicalRepository repository;
  final bool inpatientMode;
  final Future<void> Function()? onChanged;

  @override
  State<AppointmentClinicalSheet> createState() =>
      _AppointmentClinicalSheetState();
}

class _AppointmentClinicalSheetState extends State<AppointmentClinicalSheet> {
  final _noteController = TextEditingController();
  RealtimeChannel? _notesChannel;
  List<ClinicalNoteRecord> _notes = const [];
  bool _loading = true;
  bool _saving = false;
  bool _isPrivate = false;
  String _noteType = 'evolution';
  String? _errorMessage;

  bool get _canWrite => widget.appContext.hasPermission('agenda.write');

  @override
  void initState() {
    super.initState();
    _subscribeNotes();
    Future.microtask(_loadNotes);
  }

  @override
  void dispose() {
    _notesChannel?.unsubscribe();
    _noteController.dispose();
    super.dispose();
  }

  void _subscribeNotes() {
    _notesChannel = widget.repository.supabase
        .channel('mobile-notes-${widget.appointment.id}')
        .onPostgresChanges(
          event: PostgresChangeEvent.all,
          schema: 'public',
          table: 'appointment_clinical_notes',
          filter: PostgresChangeFilter(
            type: PostgresChangeFilterType.eq,
            column: 'appointment_id',
            value: widget.appointment.id,
          ),
          callback: (_) {
            if (mounted) {
              _loadNotes();
            }
          },
        )
        .subscribe();
  }

  Future<void> _loadNotes() async {
    try {
      final notes = await widget.repository.loadClinicalNotes(
        clinicId: widget.appContext.activeMembership.clinicId,
        appointmentId: widget.appointment.id,
      );
      if (!mounted) return;
      setState(() {
        _notes = notes;
        _loading = false;
        _errorMessage = null;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _errorMessage = error.toString();
      });
    }
  }

  Future<void> _saveNote() async {
    setState(() => _saving = true);
    try {
      await widget.repository.addClinicalNote(
        clinicId: widget.appContext.activeMembership.clinicId,
        appointmentId: widget.appointment.id,
        currentUserId: widget.appContext.user.id,
        noteType: _noteType,
        note: _noteController.text,
        isPrivate: _isPrivate,
      );
      _noteController.clear();
      await _loadNotes();
      await widget.onChanged?.call();
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(const SnackBar(content: Text('Nota clínica salva.')));
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(error.toString())));
      }
    } finally {
      if (mounted) {
        setState(() => _saving = false);
      }
    }
  }

  Future<void> _setStatus(String status, {String? cancellationReason}) async {
    setState(() => _saving = true);
    try {
      await widget.repository.setAppointmentStatus(
        appointmentId: widget.appointment.id,
        status: status,
        cancellationReason: cancellationReason,
      );
      await widget.onChanged?.call();
      if (mounted) {
        Navigator.of(context).pop();
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(error.toString())));
      }
    } finally {
      if (mounted) {
        setState(() => _saving = false);
      }
    }
  }

  Future<void> _cancel() async {
    final reason = await _promptText(
      context,
      title: 'Motivo do cancelamento',
      hint: 'Informe por que o atendimento será cancelado',
    );
    if (reason == null) return;
    await _setStatus('cancelled', cancellationReason: reason);
  }

  @override
  Widget build(BuildContext context) {
    final appointment = widget.appointment;
    final noteTypes = widget.inpatientMode
        ? const ['evolution', 'medication', 'observation', 'discharge']
        : const [
            'evolution',
            'anamnesis',
            'diagnosis',
            'prescription',
            'guidance'
          ];

    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.92,
      maxChildSize: 0.97,
      minChildSize: 0.55,
      builder: (context, controller) => Material(
        color: covetSurface,
        child: ListView(
          controller: controller,
          padding: EdgeInsets.fromLTRB(
              16, 10, 16, MediaQuery.of(context).viewInsets.bottom + 24),
          children: [
            const _SheetHandle(),
            Text(
              widget.inpatientMode ? 'Internação' : 'Atendimento',
              style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                    color: covetInk,
                    fontWeight: FontWeight.w900,
                  ),
            ),
            const SizedBox(height: 6),
            Row(
              children: [
                Expanded(
                  child: Text(
                    '${appointment.petName} · ${appointment.customerName}',
                    style: const TextStyle(
                        color: covetMuted, fontWeight: FontWeight.w700),
                  ),
                ),
                StatusPill(label: appointment.statusLabel),
              ],
            ),
            const SizedBox(height: 14),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _InfoLine(label: 'Tipo', value: appointment.typeLabel),
                    _InfoLine(
                        label: 'Horário',
                        value: formatDateTimeLabel(appointment.scheduledStart)),
                    if ((appointment.notes ?? '').trim().isNotEmpty)
                      _InfoLine(
                          label: 'Observação',
                          value: appointment.notes!.trim()),
                  ],
                ),
              ),
            ),
            if (_canWrite) ...[
              const SizedBox(height: 14),
              Text('Evolução clínica',
                  style: Theme.of(context)
                      .textTheme
                      .titleMedium
                      ?.copyWith(fontWeight: FontWeight.w900)),
              const SizedBox(height: 10),
              DropdownButtonFormField<String>(
                initialValue: _noteType,
                decoration: const InputDecoration(labelText: 'Tipo de nota'),
                items: [
                  for (final type in noteTypes)
                    DropdownMenuItem(
                        value: type, child: Text(clinicalNoteTypeLabel(type))),
                ],
                onChanged: _saving
                    ? null
                    : (value) =>
                        setState(() => _noteType = value ?? 'evolution'),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: _noteController,
                minLines: 4,
                maxLines: 7,
                decoration: const InputDecoration(
                  labelText: 'Nota clínica',
                  hintText: 'Registre evolução, medicação, orientação ou alta',
                ),
              ),
              SwitchListTile(
                value: _isPrivate,
                contentPadding: EdgeInsets.zero,
                title: const Text('Nota privada'),
                subtitle: const Text(
                    'Visível apenas conforme as regras de permissão da clínica.'),
                onChanged: _saving
                    ? null
                    : (value) => setState(() => _isPrivate = value),
              ),
              FilledButton.icon(
                onPressed: _saving ? null : _saveNote,
                icon: const Icon(Icons.save_outlined),
                label: const Text('Salvar nota'),
              ),
              const SizedBox(height: 14),
              _StatusActions(
                status: appointment.status,
                inpatientMode: widget.inpatientMode,
                saving: _saving,
                onStart: () => _setStatus('in_progress'),
                onComplete: () => _setStatus('completed'),
                onCancel: _cancel,
              ),
            ] else ...[
              const SizedBox(height: 14),
              const _SheetState(
                  message:
                      'Você pode visualizar o prontuário, mas não possui permissão para adicionar notas.'),
            ],
            const SizedBox(height: 18),
            Text('Histórico',
                style: Theme.of(context)
                    .textTheme
                    .titleMedium
                    ?.copyWith(fontWeight: FontWeight.w900)),
            const SizedBox(height: 10),
            if (_loading)
              const Center(child: CircularProgressIndicator())
            else if (_errorMessage != null)
              _SheetState(message: _errorMessage!)
            else if (_notes.isEmpty)
              const _SheetState(message: 'Nenhuma nota clínica registrada.')
            else
              for (final note in _notes) ...[
                _ClinicalNoteCard(note: note),
                const SizedBox(height: 10),
              ],
          ],
        ),
      ),
    );
  }
}

class _StatusActions extends StatelessWidget {
  const _StatusActions({
    required this.status,
    required this.inpatientMode,
    required this.saving,
    required this.onStart,
    required this.onComplete,
    required this.onCancel,
  });

  final String status;
  final bool inpatientMode;
  final bool saving;
  final VoidCallback onStart;
  final VoidCallback onComplete;
  final VoidCallback onCancel;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        if (status == 'scheduled')
          FilledButton.icon(
            onPressed: saving ? null : onStart,
            icon: const Icon(Icons.play_arrow),
            label: Text(
                inpatientMode ? 'Iniciar internação' : 'Iniciar atendimento'),
          ),
        if (status == 'in_progress')
          FilledButton.icon(
            onPressed: saving ? null : onComplete,
            icon: const Icon(Icons.check),
            label:
                Text(inpatientMode ? 'Registrar alta' : 'Concluir atendimento'),
          ),
        if (status != 'cancelled') ...[
          const SizedBox(height: 10),
          OutlinedButton.icon(
            onPressed: saving ? null : onCancel,
            icon: const Icon(Icons.cancel_outlined),
            label: const Text('Cancelar com motivo'),
          ),
        ],
      ],
    );
  }
}

class _ClinicalNoteCard extends StatelessWidget {
  const _ClinicalNoteCard({required this.note});

  final ClinicalNoteRecord note;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(note.noteTypeLabel,
                      style: const TextStyle(
                          color: covetInk, fontWeight: FontWeight.w900)),
                ),
                if (note.isPrivate)
                  const Icon(Icons.lock_outline, size: 18, color: covetMuted),
              ],
            ),
            const SizedBox(height: 6),
            Text(formatDateTimeLabel(note.createdAt),
                style: const TextStyle(
                    color: covetMuted, fontWeight: FontWeight.w700)),
            const SizedBox(height: 10),
            Text(note.note,
                style: const TextStyle(color: covetInk, height: 1.35)),
          ],
        ),
      ),
    );
  }
}

class _InfoLine extends StatelessWidget {
  const _InfoLine({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 96,
            child: Text(label,
                style: const TextStyle(
                    color: covetMuted, fontWeight: FontWeight.w800)),
          ),
          Expanded(
              child: Text(value,
                  style: const TextStyle(
                      color: covetInk, fontWeight: FontWeight.w700))),
        ],
      ),
    );
  }
}

class _SheetHandle extends StatelessWidget {
  const _SheetHandle();

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Container(
        width: 42,
        height: 4,
        margin: const EdgeInsets.only(bottom: 16),
        decoration: BoxDecoration(
          color: covetLine,
          borderRadius: BorderRadius.circular(8),
        ),
      ),
    );
  }
}

class _SheetState extends StatelessWidget {
  const _SheetState({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Row(
          children: [
            const Icon(Icons.info_outline, color: covetPrimary),
            const SizedBox(width: 12),
            Expanded(
                child: Text(message,
                    style: const TextStyle(
                        color: covetMuted, fontWeight: FontWeight.w700))),
          ],
        ),
      ),
    );
  }
}

Future<String?> _promptText(
  BuildContext context, {
  required String title,
  required String hint,
}) async {
  final controller = TextEditingController();
  final result = await showDialog<String>(
    context: context,
    builder: (context) => AlertDialog(
      title: Text(title),
      content: TextField(
        controller: controller,
        autofocus: true,
        minLines: 2,
        maxLines: 4,
        decoration: InputDecoration(hintText: hint),
      ),
      actions: [
        TextButton(
            onPressed: () => Navigator.of(context).pop(),
            child: const Text('Voltar')),
        FilledButton(
          onPressed: () {
            final value = controller.text.trim();
            if (value.length < 3) {
              return;
            }
            Navigator.of(context).pop(value);
          },
          child: const Text('Confirmar'),
        ),
      ],
    ),
  );
  controller.dispose();
  return result;
}

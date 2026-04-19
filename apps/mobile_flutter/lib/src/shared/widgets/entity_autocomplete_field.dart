import 'package:flutter/material.dart';

class EntityAutocompleteOption {
  const EntityAutocompleteOption({
    required this.value,
    required this.label,
    this.description,
  });

  final String value;
  final String label;
  final String? description;

  String get searchIndex =>
      '${label.toLowerCase()} ${(description ?? '').toLowerCase()} ${value.toLowerCase()}';
}

class EntityAutocompleteField extends StatefulWidget {
  const EntityAutocompleteField({
    super.key,
    required this.label,
    required this.options,
    required this.selectedValue,
    required this.onChanged,
    this.hintText,
    this.helperText,
    this.emptyStateText = 'Nenhum resultado encontrado.',
    this.enabled = true,
    this.maxOptions = 20,
    this.showClearButton = true,
  });

  final String label;
  final List<EntityAutocompleteOption> options;
  final String? selectedValue;
  final ValueChanged<EntityAutocompleteOption?> onChanged;
  final String? hintText;
  final String? helperText;
  final String emptyStateText;
  final bool enabled;
  final int maxOptions;
  final bool showClearButton;

  @override
  State<EntityAutocompleteField> createState() =>
      _EntityAutocompleteFieldState();
}

class _EntityAutocompleteFieldState extends State<EntityAutocompleteField> {
  late final TextEditingController _controller;
  late final FocusNode _focusNode;
  String? _lastSelectedValue;

  @override
  void initState() {
    super.initState();
    _controller =
        TextEditingController(text: _resolveLabel(widget.selectedValue));
    _focusNode = FocusNode();
    _lastSelectedValue = widget.selectedValue;
  }

  @override
  void didUpdateWidget(covariant EntityAutocompleteField oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.selectedValue != _lastSelectedValue && !_focusNode.hasFocus) {
      _controller.value =
          TextEditingValue(text: _resolveLabel(widget.selectedValue));
      _lastSelectedValue = widget.selectedValue;
    }

    if (oldWidget.options != widget.options && widget.selectedValue != null) {
      final label = _resolveLabel(widget.selectedValue);
      if (!_focusNode.hasFocus && _controller.text != label) {
        _controller.value = TextEditingValue(text: label);
      }
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    _focusNode.dispose();
    super.dispose();
  }

  String _resolveLabel(String? value) {
    if (value == null) return '';
    final match = widget.options.where((option) => option.value == value);
    if (match.isEmpty) return '';
    return match.first.label;
  }

  @override
  Widget build(BuildContext context) {
    return RawAutocomplete<EntityAutocompleteOption>(
      textEditingController: _controller,
      focusNode: _focusNode,
      displayStringForOption: (option) => option.label,
      optionsBuilder: (textEditingValue) {
        final query = textEditingValue.text.trim().toLowerCase();
        final candidates = widget.options.where((option) {
          if (query.isEmpty) return true;
          return option.searchIndex.contains(query);
        });
        return candidates.take(widget.maxOptions);
      },
      onSelected: (option) {
        _lastSelectedValue = option.value;
        widget.onChanged(option);
      },
      fieldViewBuilder: (context, controller, focusNode, onFieldSubmitted) {
        return TextField(
          controller: controller,
          focusNode: focusNode,
          enabled: widget.enabled,
          onChanged: (value) {
            final normalized = value.trim().toLowerCase();
            final selectedLabel =
                _resolveLabel(widget.selectedValue).trim().toLowerCase();
            if (widget.selectedValue != null && normalized != selectedLabel) {
              _lastSelectedValue = null;
              widget.onChanged(null);
            }
          },
          decoration: InputDecoration(
            labelText: widget.label,
            hintText: widget.hintText,
            helperText: widget.helperText,
            prefixIcon: const Icon(Icons.search),
            suffixIcon:
                widget.showClearButton && controller.text.trim().isNotEmpty
                    ? IconButton(
                        tooltip: 'Limpar seleção',
                        onPressed: () {
                          controller.clear();
                          _lastSelectedValue = null;
                          widget.onChanged(null);
                          setState(() {});
                        },
                        icon: const Icon(Icons.close),
                      )
                    : null,
          ),
        );
      },
      optionsViewBuilder: (context, onSelected, options) {
        final material = Material(
          elevation: 4,
          borderRadius: BorderRadius.circular(8),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxHeight: 240),
            child: options.isEmpty
                ? ListTile(
                    dense: true,
                    title: Text(widget.emptyStateText),
                  )
                : ListView.builder(
                    padding: EdgeInsets.zero,
                    itemCount: options.length,
                    itemBuilder: (context, index) {
                      final option = options.elementAt(index);
                      return ListTile(
                        dense: true,
                        title: Text(option.label),
                        subtitle: option.description == null
                            ? null
                            : Text(option.description!,
                                maxLines: 1, overflow: TextOverflow.ellipsis),
                        onTap: () => onSelected(option),
                      );
                    },
                  ),
          ),
        );

        return Align(
          alignment: Alignment.topLeft,
          child: SizedBox(
              width: MediaQuery.sizeOf(context).width - 32, child: material),
        );
      },
    );
  }
}

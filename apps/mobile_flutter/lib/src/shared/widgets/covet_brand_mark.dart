import 'package:flutter/material.dart';

import '../../app/covet_theme.dart';

class CoVetBrandMark extends StatelessWidget {
  const CoVetBrandMark({
    super.key,
    this.size = 44,
    this.showWordmark = true,
    this.subtitle,
  });

  final double size;
  final bool showWordmark;
  final String? subtitle;

  @override
  Widget build(BuildContext context) {
    final mark = Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: covetPrimary,
        borderRadius: BorderRadius.circular(8),
      ),
      child: const CustomPaint(
        painter: _CoVetMarkPainter(),
      ),
    );

    if (!showWordmark) {
      return mark;
    }

    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        mark,
        const SizedBox(width: 12),
        Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              'CoVet',
              style: Theme.of(context).textTheme.titleLarge?.copyWith(
                    color: covetInk,
                    fontWeight: FontWeight.w900,
                    letterSpacing: 0,
                  ),
            ),
            if (subtitle != null) ...[
              const SizedBox(height: 1),
              Text(
                subtitle!,
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: covetMuted,
                      fontWeight: FontWeight.w700,
                      letterSpacing: 0,
                    ),
              ),
            ],
          ],
        ),
      ],
    );
  }
}

class _CoVetMarkPainter extends CustomPainter {
  const _CoVetMarkPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = Colors.white
      ..style = PaintingStyle.fill;

    final stroke = Paint()
      ..color = Colors.white.withValues(alpha: 0.9)
      ..style = PaintingStyle.stroke
      ..strokeWidth = size.width * 0.055
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;

    final center = Offset(size.width * 0.5, size.height * 0.52);
    canvas.drawCircle(center, size.width * 0.17, paint);
    canvas.drawCircle(Offset(size.width * 0.31, size.height * 0.36),
        size.width * 0.075, paint);
    canvas.drawCircle(Offset(size.width * 0.43, size.height * 0.27),
        size.width * 0.075, paint);
    canvas.drawCircle(Offset(size.width * 0.57, size.height * 0.27),
        size.width * 0.075, paint);
    canvas.drawCircle(Offset(size.width * 0.69, size.height * 0.36),
        size.width * 0.075, paint);

    final path = Path()
      ..moveTo(size.width * 0.28, size.height * 0.69)
      ..lineTo(size.width * 0.42, size.height * 0.80)
      ..lineTo(size.width * 0.72, size.height * 0.48);
    canvas.drawPath(path, stroke);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

// 与 compositing_test.dart 放在同一目录。以此文件为真机入口，见 figures.md。

import 'package:flutter/foundation.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/widgets.dart';

void main() {
  const name = String.fromEnvironment('MODE', defaultValue: 'body');
  const capture = bool.fromEnvironment('CAPTURE');
  const syncBody = bool.fromEnvironment('SYNC_BODY');
  final scene = JellyScene(
    BoundaryMode.values.byName(name),
    syncBody: syncBody,
  );
  debugPrint(
    'jelly MODE=$name profile=$kProfileMode capture=$capture syncBody=$syncBody',
  );
  WidgetsFlutterBinding.ensureInitialized();
  if (kProfileMode && !capture) {
    final frames = <FrameTiming>[];
    void collect(List<FrameTiming> batch) {
      frames.addAll(batch);
      // 时间报告可能成批返回，只截取固定窗口。之后继续循环，方便单独观察。
      if (frames.length < 720) return;
      SchedulerBinding.instance.removeTimingsCallback(collect);
      debugPrint(
        'jelly $name syncBody=$syncBody ${timingSummary(frames.sublist(120, 720))}',
      );
    }

    SchedulerBinding.instance.addTimingsCallback(collect);
  }
  runApp(JellyLoop(scene: scene));
}

String timingSummary(List<FrameTiming> frames) {
  String distribution(int Function(FrameTiming) read) {
    final values = frames.map(read).toList()..sort();
    int rank(double p) => values[(p * values.length).ceil() - 1];
    return '${rank(.5)}/${rank(.95)}';
  }

  final pictures = frames
      .map((t) => t.pictureCacheCount)
      .reduce((a, b) => a > b ? a : b);
  final layers = frames
      .map((t) => t.layerCacheCount)
      .reduce((a, b) => a > b ? a : b);
  final ui = distribution((t) => t.buildDuration.inMicroseconds);
  final raster = distribution((t) => t.rasterDuration.inMicroseconds);
  return 'n=${frames.length} frames=${frames.first.frameNumber}..${frames.last.frameNumber} '
      'p50/p95(us) build=$ui raster=$raster maxCache(picture/layer)=$pictures/$layers';
}

enum BoundaryMode { none, body, group }

class _Jelly extends CustomPainter {
  _Jelly({super.repaint});

  int paints = 0;

  @override
  void paint(Canvas canvas, Size size) {
    if (kDebugMode) paints++;
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        const Rect.fromLTWH(8, 8, 144, 80),
        const Radius.circular(32),
      ),
      Paint()..color = const Color(0xffed687e),
    );
    canvas.drawOval(
      const Rect.fromLTWH(29, 18, 30, 8),
      Paint()..color = const Color(0xffffd6d4),
    );
    canvas.drawCircle(
      const Offset(67, 21),
      3,
      Paint()..color = const Color(0xffffd6d4),
    );
  }

  @override
  bool shouldRepaint(_Jelly oldDelegate) => false;
}

class _Ring extends CustomPainter {
  _Ring(this.touch) : super(repaint: touch);
  final ValueNotifier<Offset> touch;
  int paints = 0;

  @override
  void paint(Canvas canvas, Size size) {
    if (kDebugMode) paints++;
    canvas.drawCircle(
      touch.value,
      10,
      Paint()
        ..color = const Color(0xffffffff)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 4,
    );
  }

  @override
  bool shouldRepaint(_Ring oldDelegate) => touch != oldDelegate.touch;
}

class JellyScene {
  JellyScene(this.mode, {this.syncBody = false});
  final bool syncBody;
  final BoundaryMode mode;
  static const path = [40.0, 60.0, 80.0, 100.0, 120.0];
  final touch = ValueNotifier(Offset(path.first, 52));
  // 反例只改变通知范围，主体画法不读坐标。
  late final _jelly = _Jelly(repaint: syncBody ? touch : null);
  late final _ring = _Ring(touch);
  final key = UniqueKey();

  (int, int) get counts => (_jelly.paints, _ring.paints);
  void resetCounts() => _jelly.paints = _ring.paints = 0;
  void showFrame(int i) => touch.value = Offset(path[i % path.length], 52);
  void dispose() => touch.dispose();

  Widget build() {
    final body = CustomPaint(painter: _jelly);
    final stack = Stack(
      fit: StackFit.expand,
      textDirection: TextDirection.ltr,
      children: [
        mode == BoundaryMode.body ? RepaintBoundary(child: body) : body,
        CustomPaint(painter: _ring),
      ],
    );
    return Center(
      child: RepaintBoundary(
        key: key,
        child: SizedBox(
          width: 160,
          height: 96,
          child: mode == BoundaryMode.group
              ? RepaintBoundary(child: stack)
              : stack,
        ),
      ),
    );
  }
}

class JellyLoop extends StatefulWidget {
  const JellyLoop({super.key, required this.scene});
  final JellyScene scene;

  @override
  State<JellyLoop> createState() => _JellyLoopState();
}

class _JellyLoopState extends State<JellyLoop>
    with SingleTickerProviderStateMixin {
  late final Ticker _ticker;
  int _step = 0;

  @override
  void initState() {
    super.initState();
    _ticker = createTicker((_) => widget.scene.showFrame(++_step))..start();
  }

  @override
  Widget build(BuildContext context) => widget.scene.build();

  @override
  void dispose() {
    _ticker.dispose();
    super.dispose();
  }
}

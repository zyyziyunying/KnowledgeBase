// 与 compositing_test.dart 放在同一目录。以此文件为真机入口，见 figures.md。
import 'dart:async';
import 'dart:developer' show Timeline;
import 'dart:ui' as ui show Image, PictureRecorder;
import 'dart:ui' show FragmentProgram, FragmentShader;

import 'package:flutter/foundation.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/widgets.dart';

// 0 保留原来的三笔。正数档只切分同一条色带，列数与行数都整除边长。
const stripeLevels = [1, 8, 32, 128, 512, 1024];
const _columns = {
  1: 1,
  2: 2,
  4: 4,
  8: 8,
  16: 16,
  32: 16,
  64: 32,
  128: 32,
  256: 64,
  512: 64,
  1024: 128,
};

const fragmentLevels = [1, 4, 16, 64];
const stripeAsset = 'test/compositing_stripe.frag';

typedef Trial = ({int tiles, int steps, BoundaryMode mode, bool syncBody});

List<Trial> sweepPlan(int round, {bool fragment = false}) {
  if (round < 1) throw ArgumentError.value(round, 'ROUND');
  final modes = BoundaryMode.values;
  final levels = fragment ? fragmentLevels : stripeLevels;
  return [
    for (final n in round.isOdd ? levels : levels.reversed)
      for (final sync in [round.isEven, round.isOdd])
        for (var i = 0; i < modes.length; i++)
          (
            tiles: fragment ? 1 : n,
            steps: fragment ? n : 0,
            mode: modes[(round - 1 + i) % modes.length],
            syncBody: sync,
          ),
  ];
}

typedef StripeTrial = ({Trial trial, bool bake});

List<StripeTrial> texturePlan(int round) => [
  for (final trial in sweepPlan(round, fragment: true))
    for (final bake in [round.isEven, round.isOdd]) (trial: trial, bake: bake),
];

enum StripeChange { color, scale }

enum StripePolicy { direct, old, refresh, remap }

typedef ChangeTrial = ({Trial trial, StripeChange change, StripePolicy policy});

// 三条主路径相邻，remap 只用作改色反例，另行单跑。
List<ChangeTrial> changePlan(int round) => [
  for (final trial in sweepPlan(round, fragment: true))
    for (final change
        in round.isOdd ? StripeChange.values : StripeChange.values.reversed)
      for (var i = 0; i < 3; i++)
        (
          trial: trial,
          change: change,
          policy: StripePolicy.values[(round - 1 + i) % 3],
        ),
];

Future<void> main() async {
  const name = String.fromEnvironment('MODE', defaultValue: 'body');
  const capture = bool.fromEnvironment('CAPTURE');
  const syncBody = bool.fromEnvironment('SYNC_BODY');
  const tileSweep = bool.fromEnvironment('SWEEP');
  const fragSweep = bool.fromEnvironment('FRAG_SWEEP');
  const textureSweep = bool.fromEnvironment('TEXTURE_SWEEP');
  const bake = bool.fromEnvironment('BAKE');
  const tap = bool.fromEnvironment('START_ON_TAP');
  const dragSweep = bool.fromEnvironment('DRAG_SWEEP');
  const serialSweep = bool.fromEnvironment('CHANGE_SWEEP');
  const previewSweep = bool.fromEnvironment('PREVIEW_SWEEP');
  const previewName = String.fromEnvironment('PREVIEW');
  const changeSweep = serialSweep || dragSweep || previewSweep;
  const dragName = String.fromEnvironment('DRAG');
  final delivery = Delivery.values.byName(
    const String.fromEnvironment('DELIVERY', defaultValue: 'live'),
  );
  const changeName = String.fromEnvironment('CHANGE');
  const policyName = String.fromEnvironment('POLICY', defaultValue: 'direct');
  const sweep = tileSweep || fragSweep || textureSweep || changeSweep;
  final steps = int.parse(
    const String.fromEnvironment('STEPS', defaultValue: '0'),
  );
  const round = int.fromEnvironment('ROUND', defaultValue: 1);
  final tiles = int.parse(
    const String.fromEnvironment('TILES', defaultValue: '0'),
  );
  const manualSeries = dragName != '' || previewName != '';
  if ([dragSweep, serialSweep, previewSweep].where((v) => v).length > 1 ||
      dragName.isNotEmpty && previewName.isNotEmpty ||
      manualSeries && changeName.isEmpty ||
      (dragSweep || previewSweep || manualSeries) && policyName != 'direct' ||
      delivery != Delivery.live && (!capture || !manualSeries)) {
    throw ArgumentError(
      '单组使用 CHANGE、STEPS 与 DRAG 或 PREVIEW。固定顺序仅用于抓帧，轮测只开一个开关。',
    );
  }
  if (changeSweep &&
          (tileSweep ||
              fragSweep ||
              textureSweep ||
              tiles != 0 ||
              changeName.isNotEmpty) ||
      changeName.isNotEmpty && (sweep || bake || steps == 0) ||
      (changeName.isEmpty && policyName != 'direct')) {
    throw ArgumentError('单档使用 CHANGE、POLICY 和 STEPS，成组只使用 CHANGE_SWEEP。');
  }
  if (tap && !capture ||
      bake && (sweep || steps == 0) ||
      textureSweep && (tileSweep || fragSweep || tiles != 0)) {
    throw ArgumentError('单档预生成用 STEPS 和 BAKE，成对轮测只开 TEXTURE_SWEEP，等待点击仅供抓帧。');
  }
  if (tileSweep && fragSweep ||
      sweep && steps != 0 ||
      (fragSweep || steps != 0) && tiles != 0) {
    throw ArgumentError('片元实验与色带切块实验请单独运行。');
  }
  if (steps != 0 && !fragmentLevels.contains(steps)) {
    throw ArgumentError.value(steps, 'STEPS', '使用 1、4、16 或 64');
  }
  if (sweep && (capture || !kProfileMode)) {
    throw StateError('SWEEP 仅用于 profile 计时，抓帧请单独运行。');
  }
  final changes = changeSweep ? changePlan(round) : <ChangeTrial>[];
  final trials = changeSweep
      ? [
          for (final c in changes)
            (trial: c.trial, bake: c.policy != StripePolicy.direct),
        ]
      : textureSweep
      ? texturePlan(round)
      : <StripeTrial>[
          if (sweep)
            for (final trial in sweepPlan(round, fragment: fragSweep))
              (trial: trial, bake: false)
          else
            (
              trial: (
                tiles: steps == 0 ? tiles : 1,
                steps: steps,
                mode: BoundaryMode.values.byName(name),
                syncBody: syncBody,
              ),
              bake: bake,
            ),
        ];
  WidgetsFlutterBinding.ensureInitialized();
  final program = trials.first.trial.steps == 0
      ? null
      : await FragmentProgram.fromAsset(stripeAsset);
  var index = 0;
  void startTrial() {
    final trial = trials[index].trial;
    final change = changeSweep
        ? changes[index].change
        : changeName.isEmpty
        ? null
        : StripeChange.values.byName(changeName);
    final policy = changeSweep
        ? changes[index].policy
        : StripePolicy.values.byName(policyName);
    // 复用每轮三条路径的轮换次序。两类实验的策略互不叠加。
    final preview = previewSweep
        ? Preview.values[policy.index]
        : previewName.isEmpty
        ? null
        : Preview.values.byName(previewName);
    final drag = preview != null
        ? DragMode.discard
        : dragSweep
        ? DragMode.values[policy.index]
        : dragName.isEmpty
        ? null
        : DragMode.values.byName(dragName);
    final baked =
        drag != null ||
        (change == null ? trials[index].bake : policy != StripePolicy.direct);
    final strategy = drag == null
        ? 'policy=${policy.name}'
        : 'drag=${drag.name} delivery=${delivery.name} preview=${preview?.name ?? 'off'}';
    final label =
        'jelly round=$round tiles=${trial.tiles} steps=${trial.steps} MODE=${trial.mode.name} syncBody=${trial.syncBody} bake=$baked'
        '${change == null ? '' : ' change=${change.name} $strategy'}';
    debugPrint('$label profile=$kProfileMode capture=$capture');
    runApp(
      _TrialApp(
        key: UniqueKey(),
        trial: trial,
        change: change,
        policy: drag == null ? policy : StripePolicy.old,
        drag: drag,
        preview: preview,
        delivery: delivery,
        bake: baked,
        tap: tap,
        label: label,
        program: program,
        onResult: kProfileMode && !capture
            ? (frames) {
                debugPrint('$label ${timingSummary(frames)}');
                if (++index < trials.length) {
                  startTrial();
                } else if (sweep) {
                  debugPrint('jelly sweep complete round=$round cases=$index');
                }
              }
            : null,
      ),
    );
  }

  startTrial();
}

// 报告成批返回。上一档的延迟报告、预热帧和最后一批多余的帧不计入窗口。
class TrialWindow {
  TrialWindow(this.firstFrame);
  final int firstFrame;
  final _frames = <FrameTiming>[];
  FrameTiming? get initial =>
      _frames.isNotEmpty && _frames.first.frameNumber == firstFrame
      ? _frames.first
      : null;
  List<FrameTiming>? add(List<FrameTiming> batch) {
    for (final frame in batch) {
      if (frame.frameNumber < firstFrame ||
          (_frames.isNotEmpty &&
              frame.frameNumber <= _frames.last.frameNumber)) {
        continue;
      }
      _frames.add(frame);
      if (_frames.length == 720) return _frames.sublist(120);
    }
    return null;
  }
}

class _TrialApp extends StatefulWidget {
  const _TrialApp({
    super.key,
    required this.trial,
    required this.change,
    required this.policy,
    required this.drag,
    required this.preview,
    required this.delivery,
    required this.bake,
    required this.tap,
    required this.label,
    required this.program,
    required this.onResult,
  });
  final Trial trial;
  final bool bake, tap;
  final DragMode? drag;
  final Preview? preview;
  final Delivery delivery;
  final StripeChange? change;
  final StripePolicy policy;
  final String label;
  final FragmentProgram? program;
  final ValueChanged<List<FrameTiming>>? onResult;

  @override
  State<_TrialApp> createState() => _TrialAppState();
}

class _TrialAppState extends State<_TrialApp> {
  late final scene = JellyScene(
    widget.trial.mode,
    syncBody: widget.trial.syncBody,
    tiles: widget.trial.tiles,
    program: widget.program,
    steps: widget.trial.steps,
    change: widget.change,
    policy: widget.policy,
  );
  TrialWindow? window;
  // 只统计确实提交了一个轨迹位置的帧，排除开始前的空白帧。
  final presented = <int, ({int step, int waitUs})>{};
  bool started = false, ready = false;
  bool listening = false;

  @override
  void initState() {
    super.initState();
    if (!widget.tap) {
      SchedulerBinding.instance.addPostFrameCallback((_) {
        if (mounted) start();
      });
    }
  }

  Future<void> start() async {
    if (started) return;
    started = true;
    final binding = SchedulerBinding.instance;
    final view = View.of(context);
    final dpr = view.devicePixelRatio;
    final size = view.physicalSize;
    final watch = Stopwatch()..start();
    // 不让上一组的 Ticker 与这一组的生成过程并行。此时还没挂载 JellyLoop。
    final current = scene;
    if (widget.bake) {
      await current.bakeStripe(
        dpr,
        origin: Offset(
          (size.width - 160 * dpr) / 2,
          (size.height - 96 * dpr) / 2,
        ),
      );
    }
    watch.stop();
    if (!mounted) return;
    final prepareUs = watch.elapsedMicroseconds;
    if (widget.drag != null) {
      current.startDrag(widget.drag!, widget.delivery, preview: widget.preview);
    }
    final image = current.stripe?.image;
    debugPrint(
      '${widget.label} dpr=$dpr prepareUs=$prepareUs image=${image == null ? "none" : "${image.width}x${image.height}"}',
    );
    if (widget.onResult != null) {
      listening = true;
      binding.addTimingsCallback(collect);
    }
    binding.scheduleFrameCallback((_) {
      if (!mounted) return;
      if (widget.onResult != null) {
        final number = binding.platformDispatcher.frameData.frameNumber;
        if (number < 0) throw StateError('当前平台未提供帧编号，无法分隔计时窗口。');
        window = TrialWindow(number);
        if (widget.change != null) presented[number] = (step: 0, waitUs: 0);
      }
      setState(() => ready = true);
    });
  }

  void collect(List<FrameTiming> batch) {
    final result = window?.add(
      widget.change == null
          ? batch
          : batch.where((f) => presented.containsKey(f.frameNumber)).toList(),
    );
    if (result == null) return;
    SchedulerBinding.instance.removeTimingsCallback(collect);
    listening = false;
    final first = window!.initial;
    debugPrint(
      '${widget.label} F0=${first?.frameNumber} buildUs=${first?.buildDuration.inMicroseconds} rasterUs=${first?.rasterDuration.inMicroseconds}',
    );
    if (widget.change != null) {
      final drag = scene.drag;
      if (drag != null) debugPrint('${widget.label} ${drag.summary()}');
      for (final step in [
        1,
        2,
        3,
        4,
        if (drag != null) ...[5, 6],
        0,
      ]) {
        final group = result
            .where((f) => presented[f.frameNumber]!.step == step)
            .toList();
        if (group.isEmpty) continue;
        final waits =
            group.map((f) => presented[f.frameNumber]!.waitUs).toList()..sort();
        debugPrint(
          '${widget.label} step=${dragSteps[step]} ${drag == null ? 'prepareP50/P95(us)=${waits[(waits.length * .5).ceil() - 1]}/${waits[(waits.length * .95).ceil() - 1]} ' : ''}${timingSummary(group)}',
        );
      }
    }
    window = null;
    widget.onResult!(result);
  }

  @override
  Widget build(BuildContext context) {
    if (ready) {
      return JellyLoop(
        scene: scene,
        onStep: (step, us) {
          if (!listening) return;
          final number = SchedulerBinding
              .instance
              .platformDispatcher
              .frameData
              .frameNumber;
          presented[number] = (step: step, waitUs: us);
        },
      );
    }
    if (!widget.tap) return const SizedBox.shrink();
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: start,
      child: const Center(
        child: ColoredBox(
          color: Color(0xffed687e),
          child: SizedBox(width: 128, height: 8),
        ),
      ),
    );
  }

  @override
  void dispose() {
    if (listening) {
      SchedulerBinding.instance.removeTimingsCallback(collect);
    }
    scene.dispose();
    super.dispose();
  }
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

const stripeRect = Rect.fromLTWH(16, 28, 128, 8);

const smallStripe = Rect.fromLTWH(48, 30, 64, 4);
const swapRedBlue = ColorFilter.matrix(<double>[
  0,
  0,
  1,
  0,
  0,
  0,
  1,
  0,
  0,
  0,
  1,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  1,
  0,
]);

// 同一份坐标变换供直接着色和快照使用，保持波纹的局部坐标不变。
void _placeStripe(Canvas canvas, Rect target) {
  canvas.translate(target.left, target.top);
  canvas.scale(target.width / stripeRect.width);
  canvas.translate(-stripeRect.left, -stripeRect.top);
}

class _StripeContent extends ChangeNotifier {
  _StripeContent(this.target);
  Rect target;
  StripeImage? cached;
  bool alternate = false;
  bool remap = false;

  void publish(bool next, Rect rect, StripeImage? replacement, bool filter) {
    final old = cached;
    if (replacement != null) cached = replacement;
    target = rect;
    alternate = next;
    remap = filter;
    notifyListeners();
    if (replacement != null) old?.image.dispose();
  }

  @override
  void dispose() {
    cached?.image.dispose();
    super.dispose();
  }
}

class StripeImage {
  StripeImage(this.image, this.source);
  final ui.Image image;
  final Rect source;

  static Future<StripeImage> create(
    FragmentShader shader,
    double dpr,
    Offset origin,
    Rect target,
  ) async {
    // 保留居中后色带左上角的小数像素偏移。只为色带分配图像。
    final topLeft = origin + target.topLeft * dpr;
    final dx = topLeft.dx - topLeft.dx.floor(),
        dy = topLeft.dy - topLeft.dy.floor();
    final src = Rect.fromLTWH(dx, dy, target.width * dpr, target.height * dpr);
    final recorder = ui.PictureRecorder();
    final canvas = Canvas(recorder)
      ..translate(dx, dy)
      ..scale(dpr)
      ..translate(-target.left, -target.top);
    if (target != stripeRect) _placeStripe(canvas, target);
    canvas.drawRect(
      stripeRect,
      Paint()
        ..shader = shader
        ..isAntiAlias = false,
    );
    final picture = recorder.endRecording();
    try {
      final width = src.right.ceil(), height = src.bottom.ceil();
      final image = await picture.toImage(width, height);
      if (image.width != width || image.height != height) {
        image.dispose();
        throw StateError('色带图像尺寸发生变化，请单独核对设备限制。');
      }
      return StripeImage(image, src);
    } finally {
      picture.dispose();
    }
  }
}

class _Jelly extends CustomPainter {
  _Jelly(this.tiles, {this.shader, required this.content, super.repaint});
  final _StripeContent content;
  int imageCalls = 0;
  final FragmentShader? shader;
  final int tiles;
  int rectCalls = 0;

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
    if (tiles == 0) return;
    final cached = content.cached;
    final target = content.target;
    if (cached != null) {
      canvas.drawImageRect(
        cached.image,
        cached.source,
        target,
        Paint()
          ..isAntiAlias = false
          ..filterQuality = FilterQuality.none
          ..colorFilter = content.remap ? swapRedBlue : null,
      );
      if (kDebugMode) imageCalls++;
      return;
    }
    if (target != stripeRect) {
      canvas.save();
      _placeStripe(canvas, target);
      canvas.drawRect(
        stripeRect,
        Paint()
          ..shader = shader
          ..isAntiAlias = false,
      );
      canvas.restore();
      if (kDebugMode) rectCalls++;
      return;
    }
    final columns = _columns[tiles]!;
    final rows = tiles ~/ columns;
    final w = 128.0 / columns, h = 8.0 / rows;
    final paint = Paint()
      ..color = const Color(0xffffad9e)
      ..isAntiAlias = false;
    if (shader != null) paint.shader = shader;
    for (var y = 0; y < rows; y++) {
      for (var x = 0; x < columns; x++) {
        canvas.drawRect(Rect.fromLTWH(16 + x * w, 28 + y * h, w, h), paint);
        if (kDebugMode) rectCalls++;
      }
    }
  }

  @override
  bool shouldRepaint(_Jelly oldDelegate) =>
      tiles != oldDelegate.tiles ||
      shader != oldDelegate.shader ||
      content.cached != oldDelegate.content.cached ||
      content.target != oldDelegate.content.target ||
      content.remap != oldDelegate.content.remap;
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

enum DragMode { replace, discard, merge }

enum Delivery { live, late, fifo }

enum Preview { full, half, fewer }

typedef StripeQuality = ({double scale, int steps});
StripeQuality stripeQuality(Preview? policy, int fullSteps) => (
  scale: policy == Preview.half ? 0.5 : 1.0,
  steps: policy == Preview.fewer && fullSteps > 1 ? fullSteps ~/ 4 : fullSteps,
);

const dragSteps = ['F0', 'F1', 'F2', 'F3', 'F4', 'H1', 'H2'];

typedef _Request = ({
  int id,
  bool alt,
  int atUs,
  StripeQuality quality,
  bool moving,
});

// 人工挡住已经生成的结果。只用于测试和分步抓帧，不干预 GPU 队列。
class _Gate {
  final open = Completer<void>();
  final done = Completer<void>();
}

class StripeDrag {
  StripeDrag._(this.scene, this.mode, this.delivery, this.preview);
  final Preview? preview;
  bool get needsRestore =>
      stripeQuality(preview, scene.steps) != stripeQuality(null, scene.steps);
  int stops = 0,
      restores = 0,
      readyAtStop = 0,
      recovered = 0,
      movePublished = 0;
  int _stopId = 0, _stopUs = 0;
  final _recoveryUs = <int>[], _moveUs = <int>[];
  StripeQuality? shownQuality;
  bool get restoring => _stopId != 0;
  bool _lastAlt = false;
  final JellyScene scene;
  final DragMode mode;
  final Delivery delivery;
  final _clock = Stopwatch()..start();
  final _gates = <int, _Gate>{};
  final _latencies = <int>[];
  int latestPublished = 0;
  static const _trace = bool.fromEnvironment('TRACE_DRAG');
  void _mark(String stage, int id) {
    if (!_trace) return;
    Timeline.instantSync(
      'stripe.$stage',
      arguments: <String, Object>{
        'mode': mode.name,
        if (preview != null) 'preview': preview!.name,
        'id': id,
        'latest': latest,
        'shown': shown,
        'frame':
            SchedulerBinding.instance.platformDispatcher.frameData.frameNumber,
      },
    );
  }

  _Request? _pending;
  bool _closed = false;
  final _drained = Completer<void>();
  int latest = 0,
      shown = 0,
      started = 0,
      made = 0,
      dropped = 0,
      replaced = 0,
      skipped = 0;
  int inFlight = 0, peak = 0, staleWrites = 0, failed = 0;
  // 仅测试持有生成的句柄以逐个检查 debugDisposed。
  void Function(int, StripeImage)? onMade;
  bool get waiting => _pending != null;

  void request(bool alt, {bool moving = false}) {
    if (_closed) return;
    _stopId = 0; // 新输入也会使上一轮尚未完成的高清图过期。
    _lastAlt = alt;
    final request = (
      id: ++latest,
      alt: alt,
      atUs: _clock.elapsedMicroseconds,
      quality: stripeQuality(moving ? preview : null, scene.steps),
      moving: moving,
    );
    _mark('request', request.id);
    if (mode == DragMode.merge && inFlight > 0) {
      if (_pending != null) {
        _mark('skip', _pending!.id);
        skipped++;
      }
      _pending = request;
      return;
    }
    unawaited(_run(request));
  }

  Future<void> _run(_Request job) async {
    final gate = delivery == Delivery.live ? null : (_gates[job.id] = _Gate());
    started++;
    inFlight++;
    if (inFlight > peak) peak = inFlight;
    StripeImage? owned;
    try {
      _mark('start', job.id);
      final result = await scene._makeDragStripe(job.alt, job.quality);
      _mark('ready', job.id);
      owned = result;
      made++;
      onMade?.call(job.id, result);
      if (gate != null) await gate.open.future;
      // 此处到发布之间不再 await。关掉页面后，连故意演示错误的 replace 也不能发布。
      if (_closed || (mode != DragMode.replace && job.id != latest)) {
        dropped++;
        _mark('drop', job.id);
        return;
      }
      if (job.id != latest) {
        staleWrites++;
      } else {
        latestPublished++;
        // 限制单组长时间驻留和捕获期间的统计空间。
        if (_latencies.length < 2048) {
          _latencies.add(_clock.elapsedMicroseconds - job.atUs);
        }
      }
      if (preview != null) {
        if (job.moving) {
          movePublished++;
          if (_moveUs.length < 2048) {
            _moveUs.add(_clock.elapsedMicroseconds - job.atUs);
          }
        }
        if (job.id == _stopId) {
          recovered++;
          if (_recoveryUs.length < 2048) {
            _recoveryUs.add(_clock.elapsedMicroseconds - _stopUs);
          }
          _stopId = 0;
          _mark('restored', job.id);
        }
        shownQuality = job.quality;
      }
      shown = job.id;
      replaced++;
      _mark('publish', job.id);
      owned = null;
      scene._content.publish(job.alt, scene._target(job.alt), result, false);
    } catch (error, stack) {
      failed++;
      FlutterError.reportError(
        FlutterErrorDetails(
          exception: error,
          stack: stack,
          library: 'stripe drag',
        ),
      );
    } finally {
      owned?.image.dispose();
      inFlight--;
      _gates.remove(job.id);
      final next = _pending;
      if (!_closed && next != null) {
        _pending = null;
        unawaited(_run(next));
      }
      gate?.done.complete();
      if (_closed && inFlight == 0 && !_drained.isCompleted) {
        _drained.complete();
      }
    }
  }

  // F4 代表明确的停手事件。若最后一次请求本来就是全质量，不重复制作。
  void stop() {
    if (_closed || preview == null) return;
    stops++;
    _stopUs = _clock.elapsedMicroseconds;
    _mark('stop', latest);
    if (needsRestore) {
      restores++;
      request(_lastAlt);
    }
    if (shown == latest) {
      readyAtStop++;
    } else {
      _stopId = latest;
    }
  }

  // F1、F2、F3 的三个请求依次是 B、A、B，白圈继续移动，F4 后留在原地。
  void input(int step) {
    if (step <= 4) scene.showFrame(step);
    if (step <= 3) request(step.isOdd, moving: step > 0);
    if (step == 4 && preview != null) stop();
    if (_trace) {
      SchedulerBinding.instance.addPostFrameCallback((_) {
        if (!_closed) _mark(dragSteps[step], shown);
      });
    }
  }

  Future<void> advance(int step) async {
    if (_closed || delivery == Delivery.live || step < 1 || step > 6) {
      throw StateError('仅手动推进 F1 至 H2');
    }
    input(step);
    if (preview != null) {
      // 正常：F1–F3 各交一张，H1 恢复。乱序：扣住 #3，先交高清再交旧预览。
      if (step <= 2 || step == 3 && delivery == Delivery.fifo) {
        await release(step);
      }
      if (step == 5) await release(latest);
      if (step == 6 && delivery == Delivery.late && needsRestore) {
        await release(3);
      }
      return;
    }
    if (step < 4) return;
    final order = delivery == Delivery.late ? const [3, 1, 2] : const [1, 2, 3];
    // 合并时 #3 必须等 #1 结束才能开工，已错过的槽位留到 H2。
    final id = mode == DragMode.merge && delivery == Delivery.late && step == 6
        ? 3
        : order[step - 4];
    await release(id);
  }

  Future<void> release(int id) async {
    final gate = _gates[id];
    if (gate == null) return;
    gate.open.complete();
    await gate.done.future;
  }

  String _previewSummary() {
    if (preview == null) return '';
    String ranks(List<int> raw) {
      if (raw.isEmpty) return 'NA';
      final v = raw.toList()..sort();
      return '${v[(v.length * .5).ceil() - 1]}/${v[(v.length * .95).ceil() - 1]}';
    }

    return ' movePublished=$movePublished moveToPublishUs=${ranks(_moveUs)} stops=$stops restores=$restores readyAtStop=$readyAtStop recovered=$recovered pendingHD=$restoring stopToPublishUs=${ranks(_recoveryUs)}';
  }

  String summary() {
    final values = _latencies.toList()..sort();
    final latency = values.isEmpty
        ? 'NA'
        : '${values[(values.length * .5).ceil() - 1]}/${values[(values.length * .95).ceil() - 1]}';
    return 'requests=$latest started=$started made=$made published=$replaced staleWrites=$staleWrites dropped=$dropped skipped=$skipped pending=$waiting inFlight=$inFlight peak=$peak failed=$failed latestPublished=$latestPublished samples=${values.length} requestToPublishP50/P95(us)=$latency shown=$shown${_previewSummary()}';
  }

  Future<void> close() {
    _closed = true;
    if (_pending != null) skipped++;
    _pending = null;
    for (final gate in _gates.values) {
      if (!gate.open.isCompleted) gate.open.complete();
    }
    if (inFlight == 0 && !_drained.isCompleted) _drained.complete();
    return _drained.future;
  }
}

// 两种入口只在推进帧的方式上有区别。外框、绘制顺序和坐标完全共用。
class JellyScene {
  JellyScene(
    this.mode, {
    this.syncBody = false,
    this.tiles = 0,
    this.steps = 0,
    this.change,
    this.policy = StripePolicy.direct,
    FragmentProgram? program,
  }) {
    if (change != null && steps == 0 ||
        policy == StripePolicy.remap && change != StripeChange.color) {
      throw ArgumentError('变化实验需要片元程序，通道交换仅适用于改色。');
    }
    if (steps != 0) {
      if (tiles != 1 || !fragmentLevels.contains(steps) || program == null) {
        throw ArgumentError('片元档需要一个矩形、已加载的程序和有效轮数');
      }
      _shader = program.fragmentShader()
        ..setFloat(0, steps.toDouble())
        ..setFloat(1, 0);
    }
    if (tiles != 0 && !_columns.containsKey(tiles)) {
      throw ArgumentError.value(tiles, 'TILES', '使用 0 或 1 至 1024 的 2 的幂');
    }
  }
  final int tiles;
  final int steps;
  FragmentShader? _shader;
  final StripeChange? change;
  final StripePolicy policy;
  Rect _target(bool alt) =>
      change == StripeChange.scale && !alt ? smallStripe : stripeRect;
  late final _content = _StripeContent(_target(false));
  StripeImage? get stripe => _content.cached;
  double _dpr = 1;
  Offset _origin = Offset.zero;
  bool _disposed = false, _started = false;
  int generations = 0;
  Future<void> bakeStripe(double dpr, {Offset origin = Offset.zero}) async {
    if (_started || _disposed || _shader == null) {
      throw StateError('色带只能在首次绘制前生成一次');
    }
    _started = true;
    _dpr = dpr;
    _origin = origin;
    final result = await StripeImage.create(
      _shader!,
      dpr,
      origin,
      _content.target,
    );
    if (kDebugMode) generations++;
    if (_disposed) {
      result.image.dispose();
      return;
    }
    _content.cached = result;
  }

  StripeDrag? drag;
  StripeDrag startDrag(DragMode mode, Delivery delivery, {Preview? preview}) {
    if (preview != null && mode != DragMode.discard) {
      throw ArgumentError('预览对照统一按最新版本验收');
    }
    if (change == null || stripe == null || drag != null || _disposed) {
      throw StateError('先生成初始色带');
    }
    return drag = StripeDrag._(this, mode, delivery, preview);
  }

  Future<StripeImage> _makeDragStripe(bool alt, StripeQuality quality) {
    // create 在第一次 await 前已完成 drawRect 和 endRecording。
    if (change == StripeChange.color) _shader!.setFloat(1, alt ? 1 : 0);
    if (drag?.preview != null) _shader!.setFloat(0, quality.steps.toDouble());
    return StripeImage.create(
      _shader!,
      _dpr * quality.scale,
      _origin * quality.scale,
      _target(alt),
    );
  }

  // 等新图就绪再一起切换色带和触点。调用方串行推进，等待期间保持上一帧。
  Future<StripeImage?> prepareStep(int i) async {
    final alt = i == 2 || i == 3;
    if (alt == _content.alternate || policy != StripePolicy.refresh) {
      return null;
    }
    if (change == StripeChange.color) _shader!.setFloat(1, alt ? 1 : 0);
    final image = await StripeImage.create(
      _shader!,
      _dpr,
      _origin,
      _target(alt),
    );
    if (kDebugMode) generations++;
    return image;
  }

  void commitStep(int i, StripeImage? next, {bool? alternate}) {
    final alt = alternate ?? (i == 2 || i == 3);
    if (alt != _content.alternate) {
      assert((policy == StripePolicy.refresh) == (next != null));
      if (change == StripeChange.color && policy == StripePolicy.direct) {
        _shader!.setFloat(1, alt ? 1 : 0);
      }
      _content.publish(
        alt,
        _target(alt),
        next,
        alt && policy == StripePolicy.remap,
      );
    }
    showFrame(i);
  }

  final bool syncBody;
  final BoundaryMode mode;
  static const path = [40.0, 60.0, 80.0, 100.0, 120.0];
  final touch = ValueNotifier(Offset(path.first, 52));
  // 反例只改变通知范围，主体画法不读坐标。
  late final _jelly = _Jelly(
    tiles,
    shader: stripe == null ? _shader : null,
    content: _content,
    repaint: change == null
        ? (syncBody ? touch : null)
        : Listenable.merge([_content, if (syncBody) touch]),
  );
  late final _ring = _Ring(touch);
  final key = UniqueKey();

  (int, int) get counts => (_jelly.paints, _ring.paints);
  int get rectCalls => _jelly.rectCalls;
  int get imageCalls => _jelly.imageCalls;
  void resetCounts() =>
      _jelly.imageCalls = _jelly.rectCalls = _jelly.paints = _ring.paints = 0;
  void showFrame(int i) => touch.value = Offset(path[i % path.length], 52);
  void dispose() {
    _disposed = true;
    unawaited(drag?.close());
    _content.dispose();
    _shader?.dispose();
    touch.dispose();
  }

  Widget build() {
    _started = true;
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
  const JellyLoop({super.key, required this.scene, this.onStep});
  final void Function(int step, int us)? onStep;
  final JellyScene scene;

  @override
  State<JellyLoop> createState() => _JellyLoopState();
}

class _JellyLoopState extends State<JellyLoop>
    with SingleTickerProviderStateMixin {
  Ticker? _ticker;
  StripeImage? _pending;
  int? _callback;
  int _step = 0;

  @override
  void initState() {
    super.initState();
    final drag = widget.scene.drag;
    if (drag != null) {
      if (drag.delivery == Delivery.live) {
        _ticker = createTicker((_) {
          final step = ++_step % dragSteps.length;
          drag.input(step);
          widget.onStep?.call(step, 0);
        })..start();
      }
    } else if (widget.scene.change == null) {
      _ticker = createTicker((_) => widget.scene.showFrame(++_step))..start();
    } else {
      SchedulerBinding.instance.addPostFrameCallback(_prepare);
    }
  }

  Future<void> _prepare(Duration _) async {
    if (!mounted) return;
    final step = ++_step % JellyScene.path.length;
    final watch = Stopwatch()..start();
    final next = await widget.scene.prepareStep(step);
    watch.stop();
    if (!mounted) {
      next?.image.dispose();
      return;
    }
    _pending = next;
    final binding = SchedulerBinding.instance;
    _callback = binding.scheduleFrameCallback((_) {
      _callback = null;
      _pending = null;
      widget.scene.commitStep(step, next);
      widget.onStep?.call(step, watch.elapsedMicroseconds);
      binding.addPostFrameCallback(_prepare);
    });
  }

  @override
  Widget build(BuildContext context) {
    final child = widget.scene.build();
    final drag = widget.scene.drag;
    if (drag == null || drag.delivery == Delivery.live) return child;
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: () async {
        if (_busy || _step >= 6) return;
        _busy = true;
        try {
          await drag.advance(++_step);
          if (mounted) debugPrint('drag ${dragSteps[_step]} ${drag.summary()}');
        } finally {
          _busy = false;
        }
      },
      child: child,
    );
  }

  bool _busy = false;

  @override
  void dispose() {
    _ticker?.dispose();
    if (_callback != null) {
      SchedulerBinding.instance.cancelFrameCallbackWithId(_callback!);
    }
    _pending?.image.dispose();
    super.dispose();
  }
}

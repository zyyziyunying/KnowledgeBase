// 在含 flutter_test 的 Flutter 工程 test/ 目录运行。点取样避开抗锯齿边缘，帧差分包含边缘。
import 'dart:typed_data';
import 'dart:ui';

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';

import 'package:flutter_test/flutter_test.dart';

import 'compositing_profile.dart' hide main;

const peach = Color(0xffff6049);
const mint = Color(0xff09b596);

Future<List<int>> sample({
  required bool group,
  bool swap = false,
  bool backdrop = false,
}) async {
  final recorder = PictureRecorder();
  final canvas = Canvas(recorder);
  const bounds = Rect.fromLTWH(0, 0, 100, 40);
  if (backdrop) canvas.drawColor(const Color(0xffffffff), BlendMode.srcOver);
  if (group) {
    canvas.saveLayer(bounds, Paint()..color = const Color(0x80ffffff));
  } else {
    canvas.save();
  }

  void draw(Color color, double x) {
    canvas.drawRect(
      Rect.fromLTWH(x, 5, 50, 30),
      Paint()..color = group ? color : color.withAlpha(128),
    );
  }

  if (swap) {
    draw(mint, 40);
    draw(peach, 10);
  } else {
    draw(peach, 10);
    draw(mint, 40);
  }
  canvas.restore();

  final picture = recorder.endRecording();
  final image = await picture.toImage(100, 40);
  picture.dispose();
  final data = await image.toByteData(format: ImageByteFormat.rawRgba);
  image.dispose();
  // rawRgba 是预乘的，依次读取空白、桃色、交叠、薄荷色各点的 RGBA。
  return [
    for (final x in [2, 20, 50, 80])
      for (int c = 0; c < 4; c++) data!.getUint8((20 * 100 + x) * 4 + c),
  ];
}

void main() {
  final binding = _RecordingBinding();
  testWidgets('只移动白圈，改变重绘边界的位置', (tester) async {
    final reference = <Uint8List>[];
    for (final syncBody in [false, true]) {
      for (final mode in BoundaryMode.values) {
        // 先记录调用，再重新挂载，关闭探针逐帧比像素。
        await _moveRing(tester, mode, syncBody: syncBody, probe: binding);
        await _moveRing(tester, mode, syncBody: syncBody, pixels: reference);
      }
    }
  });

  testWidgets('真机入口逐帧移动白圈并回到起点', (tester) async {
    for (final syncBody in [false, true]) {
      for (final mode in BoundaryMode.values) {
        final scene = JellyScene(mode, syncBody: syncBody);
        addTearDown(scene.dispose);
        await tester.pumpWidget(JellyLoop(key: UniqueKey(), scene: scene));
        expect(scene.counts, (1, 1));
        scene.resetCounts();
        for (final x in [60.0, 80.0, 100.0, 120.0, 40.0]) {
          await tester.pump(const Duration(milliseconds: 16));
          expect(scene.touch.value, Offset(x, 52));
        }
        expect(scene.counts, (
          mode == BoundaryMode.body && !syncBody ? 0 : 5,
          5,
        ));
      }
    }
    await tester.pumpWidget(const SizedBox.shrink());
  });

  test('帧统计按各自耗时排序，使用最近秩百分位数', () {
    final frames = [
      for (var i = 1; i <= 20; i++)
        FrameTiming(
          vsyncStart: 0,
          buildStart: 0,
          buildFinish: i,
          rasterStart: 20,
          rasterFinish: 20 + (21 - i) * 2,
          rasterFinishWallTime: 100,
          frameNumber: i,
          pictureCacheCount: i % 3,
          layerCacheCount: i % 2,
        ),
    ];
    expect(
      timingSummary(frames),
      'n=20 frames=1..20 p50/p95(us) build=10/19 raster=20/38 maxCache(picture/layer)=2/1',
    );
  });

  testWidgets('同一个 Stack，改变 Opacity 包住的范围', (tester) async {
    const key = ValueKey('sample');
    for (final mode in ['opaque', 'each', 'group']) {
      Widget patch(Color color, double x) {
        const width = 50.0;
        final box = ColoredBox(color: color);
        return Positioned(
          left: x,
          top: 5,
          width: width,
          height: 30,
          child: mode == 'each' ? Opacity(opacity: .5, child: box) : box,
        );
      }

      final stack = Stack(
        textDirection: TextDirection.ltr,
        children: [patch(peach, 10), patch(mint, 40)],
      );
      await tester.pumpWidget(
        Center(
          child: RepaintBoundary(
            key: key,
            child: SizedBox(
              width: 100,
              height: 40,
              child: mode == 'group'
                  ? Opacity(opacity: .5, child: stack)
                  : stack,
            ),
          ),
        ),
      );
      final boundary = tester.renderObject<RenderRepaintBoundary>(
        find.byKey(key),
      );
      final layers = <Layer>[];
      void collect(Layer layer) {
        layers.add(layer);
        if (layer is ContainerLayer) {
          for (
            Layer? child = layer.firstChild;
            child != null;
            child = child.nextSibling
          ) {
            collect(child);
          }
        }
      }

      collect(boundary.debugLayer!);
      // 仅检查该重绘边界内的 Framework 层树，不计测试宿主。
      final groups = layers.whereType<OpacityLayer>().length;
      final pictures = layers.whereType<PictureLayer>().length;
      final alpha = await tester.runAsync(() async {
        final image = await boundary.toImage();
        final data = await image.toByteData(format: ImageByteFormat.rawRgba);
        image.dispose();
        return data!.getUint8((20 * 100 + 50) * 4 + 3);
      });
      // ignore: avoid_print
      print('$mode PictureLayer=$pictures OpacityLayer=$groups alpha=$alpha');
      expect(groups, {'opaque': 0, 'each': 2, 'group': 1}[mode]);
      expect(pictures, mode == 'each' ? 2 : 1);
      expect(
        alpha,
        closeTo({'opaque': 255, 'each': 192, 'group': 128}[mode]!, 1),
      );
    }
  });
  for (final group in [false, true]) {
    test(group ? '整组淡出' : '分别淡出', () async {
      final normal = await sample(group: group);
      final reversed = await sample(group: group, swap: true);
      final white = await sample(group: group, backdrop: true);
      for (final pixels in [normal, reversed]) {
        expect(pixels[3], 0);
        expect(pixels[7], closeTo(128, 1));
        expect(pixels[11], closeTo(group ? 128 : 192, 1));
        expect(pixels[15], closeTo(128, 1));
      }
      // 交换前后顺序，红色分量随之改变。分组时交叠点与前面那块独占的点相同。
      expect(normal[8], lessThan(reversed[8]));
      if (group) {
        expect(normal.sublist(8, 12), normal.sublist(12, 16));
        expect(reversed.sublist(8, 12), reversed.sublist(4, 8));
      } else {
        expect(normal[8], greaterThan(normal[12]));
      }
      expect(white[11], 255);
      // ignore: avoid_print
      print('group=$group RGBA=$normal whiteAlpha=${white[11]}');
    });
  }
}

String _tree(Layer layer) {
  if (layer is PictureLayer) return 'P';
  if (layer is! OffsetLayer) return layer.runtimeType.toString();
  final branches = <String>[];
  for (
    Layer? child = layer.firstChild;
    child != null;
    child = child.nextSibling
  ) {
    branches.add(_tree(child));
  }
  return 'O(${branches.join(",")})';
}

Future<void> _moveRing(
  WidgetTester tester,
  BoundaryMode mode, {
  required bool syncBody,
  _RecordingBinding? probe,
  List<Uint8List>? pixels,
}) async {
  const path = JellyScene.path;
  final scene = JellyScene(mode, syncBody: syncBody);
  addTearDown(scene.dispose);
  await tester.pumpWidget(scene.build());
  final frame = tester.renderObject<RenderRepaintBoundary>(
    find.byKey(scene.key),
  );
  expect(scene.counts, (1, 1));
  scene.resetCounts();
  final expectedTree = switch (mode) {
    BoundaryMode.none => 'O(P)',
    BoundaryMode.body => 'O(O(P),P)',
    BoundaryMode.group => 'O(O(P))',
  };
  final snapshots = <Uint8List>[];
  final retained = mode == BoundaryMode.body && !syncBody;
  final first = (frame.debugLayer! as OffsetLayer).firstChild;
  final originalBody = first is OffsetLayer ? first.firstChild : null;
  for (var i = 0; i < path.length; i++) {
    if (i > 0) {
      scene.showFrame(i);
      if (probe == null) {
        await tester.pump(const Duration(milliseconds: 16));
      } else {
        await _observeStep(
          tester,
          probe,
          scene,
          frame.debugLayer! as OffsetLayer,
          i,
        );
      }
    }
    final counts = scene.counts;
    expect(counts, (retained ? 0 : i, i), reason: '$mode sync=$syncBody F$i');
    expect(_tree(frame.debugLayer!), expectedTree);
    if (retained) {
      final branch =
          (frame.debugLayer! as OffsetLayer).firstChild as OffsetLayer;
      expect(branch.firstChild, same(originalBody));
    }
    if (pixels == null) continue;
    final bytes = (await tester.runAsync(() async {
      final image = await frame.toImage(pixelRatio: 1);
      try {
        expect((image.width, image.height), (160, 96));
        final data = await image.toByteData(format: ImageByteFormat.rawRgba);
        return Uint8List.sublistView(data!);
      } finally {
        image.dispose();
      }
    }))!;
    expect(scene.counts, counts);
    // 圆心是空的。检查右侧白线、圆心、上一帧的左缘（旧右缘与新左缘重合）和整帧。
    List<int> rgba(int x) {
      final start = (52 * 160 + x) * 4;
      return bytes.sublist(start, start + 4);
    }

    final x = path[i].toInt();
    expect(rgba(x + 10), [255, 255, 255, 255]);
    expect(rgba(x), [237, 104, 126, 255]);
    if (i > 0) expect(rgba(path[i - 1].toInt() - 10), [237, 104, 126, 255]);
    snapshots.add(bytes);
    if (mode == BoundaryMode.none && !syncBody) {
      pixels.add(bytes);
    } else {
      expect(bytes, equals(pixels[i]), reason: '$mode sync=$syncBody F$i');
    }
    if (syncBody) continue;
    // ignore: avoid_print
    print(
      '${mode.name} F$i x=$x (30,52)=${rgba(30)} (90,52)=${rgba(90)} (130,52)=${rgba(130)}',
    );
  }
  if (pixels != null && !syncBody) _checkDamage(mode, snapshots);
  // ignore: avoid_print
  print(
    '${mode.name} sync=$syncBody sample=${pixels != null} body=${scene.counts.$1} ring=${scene.counts.$2} tree=${_tree(frame.debugLayer!)}',
  );
}

// 只比较取回的 RGBA。右、下边界不包含在矩形中。
({int count, Rect bounds}) _diff(Uint8List a, Uint8List b, {String? maskName}) {
  final before = Uint32List.sublistView(a);
  final after = Uint32List.sublistView(b);
  var count = 0;
  var bounds = Rect.zero;
  final mask = StringBuffer();
  for (var y = 0; y < 96; y++) {
    var start = -1;
    for (var x = 0; x <= 160; x++) {
      final i = y * 160 + x;
      if (x < 160 && before[i] != after[i]) {
        if (start < 0) start = x;
      } else if (start >= 0) {
        final run = Rect.fromLTRB(
          start.toDouble(),
          y.toDouble(),
          x.toDouble(),
          y + 1.0,
        );
        bounds = count == 0 ? run : bounds.expandToInclude(run);
        count += x - start;
        if (maskName != null) mask.write('M$start ${y + .5}H$x');
        start = -1;
      }
    }
  }
  if (maskName != null) {
    // ignore: avoid_print
    print('$maskName mask=$mask');
  }
  return (count: count, bounds: bounds);
}

void _checkDamage(BoundaryMode mode, List<Uint8List> frames) {
  final f2 = frames[2], f3 = frames[3], f4 = frames[4];
  final export =
      mode == BoundaryMode.body && const bool.fromEnvironment('PRINT_DIFF');
  final delta = _diff(f3, f4, maskName: export ? 'F3-F4' : null);
  final history = _diff(f2, f3).bounds;
  final combined = history.expandToInclude(delta.bounds);

  // 用 F4 的对应字节修补旧副本，不会请求新帧。这里没有调用引擎的损伤算法。
  int remaining(Uint8List old, Rect patch, {bool stale = false}) {
    final copy = Uint8List.fromList(old);
    for (var y = patch.top.toInt(); y < patch.bottom; y++) {
      final offset = (160 * y + patch.left.toInt()) * 4;
      copy.setRange(offset, offset + patch.width.toInt() * 4, f4, offset);
    }
    return _diff(copy, f4, maskName: export && stale ? 'stale' : null).count;
  }

  final from3 = remaining(f3, delta.bounds);
  final from2 = remaining(f2, delta.bounds, stale: true);
  final repaired = remaining(f2, combined);
  // ignore: avoid_print
  print(
    '${mode.name} F3-F4=$delta history=$history combined=$combined remaining=$from3/$from2/$repaired',
  );
  expect(delta.bounds, const Rect.fromLTRB(88, 40, 132, 64));
  expect(history, const Rect.fromLTRB(68, 40, 112, 64));
  expect(combined, const Rect.fromLTRB(68, 40, 132, 64));
  expect(delta.count, inExclusiveRange(0, 44 * 24));
  // (70,52) 落在 F2 的旧左缘，位于 F3→F4 外接框之外。
  const oldEdge = 52 * 160 + 70;
  expect(
    Uint32List.sublistView(f2)[oldEdge],
    isNot(Uint32List.sublistView(f4)[oldEdge]),
  );
  expect(
    Uint32List.sublistView(f3)[oldEdge],
    Uint32List.sublistView(f4)[oldEdge],
  );
  expect(from3, 0);
  expect(from2, greaterThan(0));
  expect(repaired, 0);
}

// 比较本轮和上轮实际对象。只追踪额外加的内层边界，不把宿主的 offset 算进来。
Future<void> _observeStep(
  WidgetTester tester,
  _RecordingBinding binding,
  JellyScene scene,
  OffsetLayer outer,
  int i,
) async {
  final mode = scene.mode;
  final first = outer.firstChild;
  final branch = first is OffsetLayer ? first : null;
  final previous = branch?.engineLayer;
  final body = mode == BoundaryMode.body;
  final retained = body && !scene.syncBody;
  Picture movingPicture() {
    final parent = mode == BoundaryMode.group ? branch! : outer;
    return (parent.lastChild as PictureLayer).picture!;
  }

  final before = movingPicture();
  final oldBody = body ? (branch!.firstChild as PictureLayer).picture : null;
  final step = _Step();
  binding.step = step;
  try {
    await tester.pump(const Duration(milliseconds: 16));
  } finally {
    binding.step = null;
  }
  final expected = body && !retained ? 2 : 1;
  expect(step.recorders, expected);
  expect(step.pictures, hasLength(expected));
  expect(step.builds, 1);
  final after = movingPicture();
  expect(after, isNot(same(before)));
  expect(step.pictures.last, same(after));
  if (branch != null) {
    expect(previous, isNotNull);
    expect(outer.firstChild, same(branch));
    expect(step.retained.contains(previous), retained);
    expect(step.oldOffsets.contains(previous), !retained);
    expect(identical(branch.engineLayer, previous), retained);
  }
  if (body) {
    final current = (branch!.firstChild as PictureLayer).picture!;
    expect(identical(current, oldBody), retained);
    expect(step.pictures.contains(current), !retained);
  }
  // ignore: avoid_print
  print(
    '${mode.name} sync=${scene.syncBody} F$i recorders=${step.recorders} '
    'addPicture=${step.pictures.length} innerRetained=${step.retained.contains(previous)} '
    'innerOldLayer=${step.oldOffsets.contains(previous)} build=${step.builds}',
  );
}

// 仅在 F1–F4 的无取样轮打开。每次创建都返回真正的录制器和场景。
class _Step {
  int recorders = 0;
  int builds = 0;
  final pictures = <Picture>[];
  final retained = <EngineLayer>[];
  final oldOffsets = <OffsetEngineLayer>[];
}

class _RecordingBinding extends AutomatedTestWidgetsFlutterBinding {
  _Step? step;

  @override
  PictureRecorder createPictureRecorder() {
    step?.recorders++;
    return super.createPictureRecorder();
  }

  @override
  SceneBuilder createSceneBuilder() {
    final delegate = super.createSceneBuilder();
    final current = step;
    return current == null ? delegate : _RecordingBuilder(delegate, current);
  }
}

// 只转发本场景使用的接口。新出现的命令直接报错，避免漏记。
class _RecordingBuilder implements SceneBuilder {
  _RecordingBuilder(this.delegate, this.step);
  final SceneBuilder delegate;
  final _Step step;

  @override
  TransformEngineLayer pushTransform(
    Float64List matrix4, {
    TransformEngineLayer? oldLayer,
  }) => delegate.pushTransform(matrix4, oldLayer: oldLayer);

  @override
  OffsetEngineLayer pushOffset(
    double dx,
    double dy, {
    OffsetEngineLayer? oldLayer,
  }) {
    if (oldLayer != null) step.oldOffsets.add(oldLayer);
    return delegate.pushOffset(dx, dy, oldLayer: oldLayer);
  }

  @override
  void pop() => delegate.pop();

  @override
  void addPicture(
    Offset offset,
    Picture picture, {
    bool isComplexHint = false,
    bool willChangeHint = false,
  }) {
    step.pictures.add(picture);
    delegate.addPicture(
      offset,
      picture,
      isComplexHint: isComplexHint,
      willChangeHint: willChangeHint,
    );
  }

  @override
  void addRetained(EngineLayer retainedLayer) {
    step.retained.add(retainedLayer);
    delegate.addRetained(retainedLayer);
  }

  @override
  Scene build() {
    step.builds++;
    return delegate.build();
  }

  @override
  Never noSuchMethod(Invocation invocation) =>
      throw UnsupportedError('未记录的场景命令 ${invocation.memberName}');
}

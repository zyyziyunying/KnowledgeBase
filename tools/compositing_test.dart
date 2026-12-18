// 在含 flutter_test 的 Flutter 工程 test/ 目录运行。点取样避开抗锯齿边缘，帧差分包含边缘。
import 'dart:async' show Completer;
import 'dart:io' show File;
import 'dart:math' show sin;
import 'dart:typed_data';
import 'dart:ui';

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart' hide Image;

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

Future<void> _writePng(
  Uint8List bytes,
  int width,
  int height,
  String name,
) async {
  final ready = Completer<Image>();
  decodeImageFromPixels(
    bytes,
    width,
    height,
    PixelFormat.rgba8888,
    ready.complete,
  );
  final image = await ready.future;
  try {
    final png = await image.toByteData(format: ImageByteFormat.png);
    await File('build/$name.png').writeAsBytes(Uint8List.sublistView(png!));
  } finally {
    image.dispose();
  }
}

Future<List<Uint8List>> _editedFrames(
  WidgetTester tester,
  FragmentProgram program,
  ChangeTrial c,
  _RecordingBinding? probe,
) async {
  final t = c.trial;
  final baked = c.policy != StripePolicy.direct;
  final scene = JellyScene(
    t.mode,
    tiles: 1,
    steps: t.steps,
    program: program,
    syncBody: t.syncBody,
    change: c.change,
    policy: c.policy,
  );
  if (baked) await tester.runAsync(() => scene.bakeStripe(1));
  await tester.pumpWidget(scene.build());
  final outer = tester.renderObject<RenderRepaintBoundary>(
    find.byKey(scene.key),
  );
  final result = <Uint8List>[];
  final isolated = t.mode == BoundaryMode.body && !t.syncBody;
  final paints = <int>[], gens = <int>[];
  for (var f = 0; f < 5; f++) {
    final changed = f == 2 || f == 4;
    final refresh = changed && c.policy == StripePolicy.refresh;
    final old = scene.stripe;
    if (f > 0) {
      final next = await tester.runAsync(() => scene.prepareStep(f));
      expect(next != null, refresh);
      expect(scene.stripe, same(old));
      scene.commitStep(f, next);
      if (probe != null) {
        await _observeStep(
          tester,
          probe,
          scene,
          outer.debugLayer! as OffsetLayer,
          f,
        );
      } else {
        await tester.pump(const Duration(milliseconds: 16));
      }
      if (refresh) {
        expect(scene.stripe, isNot(same(old)));
        expect(old!.image.debugDisposed, isTrue);
      } else {
        expect(scene.stripe, same(old));
      }
    }
    expect(scene.touch.value, Offset(JellyScene.path[f], 52));
    final n = isolated ? 1 + f ~/ 2 : f + 1;
    expect(scene.counts, (n, f + 1));
    expect((scene.rectCalls, scene.imageCalls), baked ? (0, n) : (n, 0));
    expect(
      scene.generations,
      !baked
          ? 0
          : c.policy == StripePolicy.refresh
          ? 1 + f ~/ 2
          : 1,
    );
    if (baked) {
      final small =
          c.change == StripeChange.scale &&
          (c.policy == StripePolicy.old || f < 2 || f == 4);
      expect((
        scene.stripe!.image.width,
        scene.stripe!.image.height,
      ), small ? (64, 4) : (128, 8));
    }
    paints.add(scene.counts.$1);
    gens.add(scene.generations);
    if (probe != null) continue;
    final bytes = await tester.runAsync(() async {
      final image = await outer.toImage(pixelRatio: 1);
      try {
        expect((image.width, image.height), (160, 96));
        final data = await image.toByteData(format: ImageByteFormat.rawRgba);
        return Uint8List.sublistView(data!);
      } finally {
        image.dispose();
      }
    });
    expect(scene.counts, (n, f + 1));
    final circle = (52 * 160 + JellyScene.path[f].toInt() + 10) * 4;
    expect(bytes!.sublist(circle, circle + 4), [255, 255, 255, 255]);
    result.add(bytes);
  }
  await tester.pumpWidget(const SizedBox.shrink());
  scene.dispose();
  if (baked) expect(scene.stripe!.image.debugDisposed, isTrue);
  if (probe != null) {
    // ignore: avoid_print
    print(
      'edit ${c.change.name} steps=${t.steps} ${t.mode.name} sync=${t.syncBody} ${c.policy.name} paints=$paints generations=$gens',
    );
  }
  return result;
}

void _appendFrames(BytesBuilder out, List<Uint8List> frames) {
  for (var y = 0; y < 96; y++) {
    for (final frame in frames) {
      out.add(Uint8List.sublistView(frame, y * 640, (y + 1) * 640));
    }
  }
}

// 只在取样轮调用。冻结当前轨迹，不请求额外的 pump。
Future<Uint8List> _readDrag(WidgetTester tester, JellyScene scene) async {
  final frame = tester.renderObject<RenderRepaintBoundary>(
    find.byKey(scene.key),
  );
  final counts = scene.counts;
  final pixels = await tester.runAsync(() async {
    final image = await frame.toImage(pixelRatio: 1);
    try {
      expect((image.width, image.height), (160, 96));
      return Uint8List.sublistView(
        (await image.toByteData(format: ImageByteFormat.rawRgba))!,
      );
    } finally {
      image.dispose();
    }
  });
  expect(scene.counts, counts);
  return pixels!;
}

// 同一触点下的 A、B 都直接着色，避免用受测队列自己生成基准。
Future<List<Uint8List>> _dragReference(
  WidgetTester tester,
  FragmentProgram program,
  int steps,
  StripeChange change,
  bool alt,
) async {
  final scene = JellyScene(
    BoundaryMode.none,
    tiles: 1,
    steps: steps,
    program: program,
    change: change,
  );
  final frames = <Uint8List>[];
  scene.commitStep(0, null, alternate: alt);
  await tester.pumpWidget(scene.build());
  for (var f = 0; f <= 4; f++) {
    if (f > 0) {
      scene.showFrame(f);
      await tester.pump(const Duration(milliseconds: 16));
    }
    frames.add(await _readDrag(tester, scene));
  }
  await tester.pumpWidget(const SizedBox.shrink());
  scene.dispose();
  return frames;
}

List<int> _shownIds(DragMode mode, Delivery order) {
  if (mode == DragMode.replace) {
    return order == Delivery.late
        ? [0, 0, 0, 0, 3, 1, 2]
        : [0, 0, 0, 0, 1, 2, 3];
  }
  if (mode == DragMode.discard && order == Delivery.late) {
    return [0, 0, 0, 0, 3, 3, 3];
  }
  return [0, 0, 0, 0, 0, 0, 3];
}

Future<List<Uint8List>> _dragRun(
  WidgetTester tester,
  FragmentProgram program,
  Trial t,
  StripeChange change,
  DragMode mode,
  Delivery order,
  List<List<Uint8List>>? refs,
) async {
  final scene = JellyScene(
    t.mode,
    syncBody: t.syncBody,
    tiles: 1,
    steps: t.steps,
    program: program,
    change: change,
    policy: StripePolicy.old,
  );
  await tester.runAsync(() => scene.bakeStripe(1));
  final q = scene.startDrag(mode, order);
  final handles = <int, Image>{0: scene.stripe!.image};
  q.onMade = (id, texture) {
    expect(handles.containsKey(id), isFalse);
    handles[id] = texture.image;
  };
  await tester.pumpWidget(scene.build());
  final expected = _shownIds(mode, order);
  final merge = mode == DragMode.merge;
  final frames = <Uint8List>[],
      diffs = <int>[],
      released = <int>[],
      starts = <int>[],
      paints = <int>[];
  var body = 1;
  for (var step = 0; step < 7; step++) {
    if (step > 0) {
      await tester.runAsync(() => q.advance(step));
      await tester.pump(const Duration(milliseconds: 16));
      final newImage = expected[step] != expected[step - 1];
      if (newImage ||
          step <= 4 && (t.mode != BoundaryMode.body || t.syncBody)) {
        body++;
      }
    }
    final f = step > 4 ? 4 : step;
    final wanted = step > 3 ? 3 : step;
    expect(scene.touch.value, Offset(JellyScene.path[f], 52));
    expect(scene.counts, (body, t.mode == BoundaryMode.body ? f + 1 : body));
    expect(scene.imageCalls, body);
    paints.add(body);
    expect((q.latest, q.shown), (wanted, expected[step]));
    expect(scene.stripe!.image, same(handles[q.shown]));
    expect(scene.stripe!.image.debugDisposed, isFalse);
    final expectedStarts = merge
        ? (step == 0
              ? 0
              : step < (order == Delivery.late ? 5 : 4)
              ? 1
              : 2)
        : wanted;
    expect(q.started, expectedStarts);
    starts.add(q.started);
    final dead = handles.values.where((image) => image.debugDisposed).length;
    expect(dead, q.dropped + q.replaced);
    released.add(dead);
    expect(q.failed, 0);
    if (refs != null) {
      final bytes = await _readDrag(tester, scene);
      frames.add(bytes);
      expect(
        _diff(refs[q.shown % 2][f], bytes).count,
        0,
        reason: '$change $mode $order step=$step',
      );
      final diff = _diff(refs[wanted % 2][f], bytes);
      if (q.shown % 2 == wanted % 2) {
        expect(diff.count, 0);
      } else {
        expect(diff.count, greaterThan(0));
        expect(diff.bounds.intersect(stripeRect), diff.bounds);
      }
      diffs.add(diff.count);
    }
  }
  expect(q.inFlight, 0);
  expect(q.waiting, isFalse);
  expect(q.made, merge ? 2 : 3);
  expect(q.peak, merge ? 1 : 3);
  expect(q.skipped, merge ? 1 : 0);
  expect(
    q.dropped,
    mode == DragMode.replace
        ? 0
        : merge
        ? 1
        : 2,
  );
  expect(q.staleWrites, mode == DragMode.replace ? 2 : 0);
  expect(handles.keys.toSet(), merge ? {0, 1, 3} : {0, 1, 2, 3});
  await tester.pumpWidget(const SizedBox.shrink());
  scene.dispose();
  expect(handles.values.every((image) => image.debugDisposed), isTrue);
  if (refs != null) {
    // ignore: avoid_print
    print(
      'drag ${change.name} steps=${t.steps} ${t.mode.name} sync=${t.syncBody} ${order.name} ${mode.name} shown=$expected diff=$diffs started=$starts released=$released paints=$paints after=${handles.length}',
    );
  }
  return frames;
}

// 同一帧分别对照「用户要的高清」和「当前显示内容的高清」。
Future<List<Uint8List>> _previewRun(
  WidgetTester tester,
  FragmentProgram program,
  Trial t,
  StripeChange change,
  Preview kind,
  Delivery order,
  List<List<Uint8List>>? refs,
) async {
  final scene = JellyScene(
    t.mode,
    syncBody: t.syncBody,
    tiles: 1,
    steps: t.steps,
    program: program,
    change: change,
    policy: StripePolicy.old,
  );
  await tester.runAsync(() => scene.bakeStripe(1));
  final q = scene.startDrag(DragMode.discard, order, preview: kind);
  final handles = <int, Image>{0: scene.stripe!.image};
  q.onMade = (id, texture) {
    expect(handles.containsKey(id), isFalse);
    handles[id] = texture.image;
  };
  final late = order == Delivery.late;
  final reduced = kind == Preview.half || kind == Preview.fewer && t.steps > 1;
  final last = reduced ? 4 : 3;
  final ids = [0, 1, 2, late ? 2 : 3, late ? 2 : 3, last, last];
  final frames = <Uint8List>[],
      diffs = <int>[],
      quality = <int>[],
      errors = <String>[],
      released = <int>[];
  await tester.pumpWidget(scene.build());
  var body = 1;
  for (var s = 0; s < dragSteps.length; s++) {
    if (s > 0) {
      await tester.runAsync(() => q.advance(s));
      await tester.pump(const Duration(milliseconds: 16));
      if (ids[s] != ids[s - 1] ||
          s <= 4 && (t.mode != BoundaryMode.body || t.syncBody)) {
        body++;
      }
    }
    final f = s > 4 ? 4 : s,
        id = ids[s],
        targetB = s != 0 && s != 2,
        shownB = id != 0 && id != 2;
    final low = id > 0 && id < 4 && reduced;
    final width = change == StripeChange.scale && !shownB ? 64 : 128;
    final size = low && kind == Preview.half ? width ~/ 2 : width;
    final steps = low && kind == Preview.fewer ? t.steps ~/ 4 : t.steps;
    final img = scene.stripe!.image;
    expect(
      (q.latest, q.started, q.shown),
      (s < 4 ? s : last, s < 4 ? s : last, id),
    );
    expect(q.restoring, s == 4 && (late || reduced));
    expect(q.recovered, s >= 5 && (late || reduced) ? 1 : 0);
    expect(img, same(handles[id]));
    expect(img.debugDisposed, isFalse);
    expect((img.width, img.height), (size, size ~/ 16));
    if (s > 0) expect(q.shownQuality, (scale: size / width, steps: steps));
    expect(scene.touch.value, Offset(JellyScene.path[f], 52));
    expect(scene.counts, (body, t.mode == BoundaryMode.body ? f + 1 : body));
    expect(scene.imageCalls, body);
    final dead = handles.values.where((h) => h.debugDisposed).length;
    expect(dead, q.replaced + q.dropped);
    released.add(dead);
    if (refs != null) {
      final bytes = await _readDrag(tester, scene);
      frames.add(bytes);
      final wanted = refs[targetB ? 1 : 0][f];
      final diff = _diff(wanted, bytes);
      final own = _diff(refs[shownB ? 1 : 0][f], bytes);
      expect(own.count > 0, low);
      expect(diff.count > 0, low || shownB != targetB);
      if (diff.count > 0) {
        expect(diff.bounds.intersect(stripeRect), diff.bounds);
      }
      diffs.add(diff.count);
      quality.add(own.count);
      var sum = 0;
      for (var i = 0; i < bytes.length; i++) {
        if (i % 4 != 3) sum += (bytes[i] - wanted[i]).abs();
      }
      errors.add((sum / (128 * 8 * 3)).toStringAsFixed(2));
    }
  }
  expect((q.failed, q.staleWrites, q.inFlight, q.stops), (0, 0, 0, 1));
  expect(
    (q.made, q.dropped, q.restores, q.readyAtStop),
    (last, late && reduced ? 1 : 0, reduced ? 1 : 0, late || reduced ? 0 : 1),
  );
  expect(handles.length, last + 1);
  expect(released.last, last);
  await tester.pumpWidget(const SizedBox.shrink());
  scene.dispose();
  expect(handles.values.every((h) => h.debugDisposed), isTrue);
  if (refs != null && t.mode == BoundaryMode.body && !t.syncBody) {
    // ignore: avoid_print
    print(
      'preview ${t.steps} ${change.name} ${order.name} ${kind.name} diff=$diffs own=$quality mae=$errors shown=$ids released=$released after=${handles.length}',
    );
  }
  return frames;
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

  testWidgets('色带分档，六种设置与各档的同帧像素相同', (tester) async {
    final reference = <Uint8List>[];
    for (final tiles in stripeLevels) {
      for (final syncBody in [false, true]) {
        for (final mode in BoundaryMode.values) {
          await _moveRing(
            tester,
            mode,
            syncBody: syncBody,
            tiles: tiles,
            probe: binding,
          );
          await _moveRing(
            tester,
            mode,
            syncBody: syncBody,
            tiles: tiles,
            pixels: reference,
          );
        }
      }
    }
    expect(reference, hasLength(5));
  });

  test('色带分档覆盖完整组合，帧报告按编号隔开', () {
    for (final round in [1, 2, 3]) {
      final plan = sweepPlan(round);
      expect(plan, hasLength(36));
      expect(plan.toSet(), {
        for (final n in [1, 8, 32, 128, 512, 1024])
          for (final mode in BoundaryMode.values)
            for (final sync in [false, true])
              (tiles: n, steps: 0, mode: mode, syncBody: sync),
      });
      expect(plan.first.mode, BoundaryMode.values[round - 1]);
    }
    expect(
      () => JellyScene(BoundaryMode.none, tiles: 123),
      throwsArgumentError,
    );
    FrameTiming report(int i) => FrameTiming(
      vsyncStart: 0,
      buildStart: 0,
      buildFinish: 1,
      rasterStart: 1,
      rasterFinish: 2,
      rasterFinishWallTime: 3,
      frameNumber: i,
    );
    final window = TrialWindow(100);
    expect(window.add([for (var i = 80; i < 400; i++) report(i)]), isNull);
    final data = window.add([for (var i = 399; i < 830; i++) report(i)])!;
    expect(window.initial?.frameNumber, 100);
    expect(data.map((f) => f.frameNumber), [for (var i = 220; i < 820; i++) i]);
  });

  testWidgets('片元分档，单笔画色带，只有色带内的颜色随档位变化', (tester) async {
    final program = await tester.runAsync(
      () => FragmentProgram.fromAsset(stripeAsset),
    );
    expect(program, isNotNull);
    List<Uint8List>? previous;
    final first = <Uint8List>[];
    final sheet = BytesBuilder();
    final plan = sweepPlan(1, fragment: true);
    expect(plan.length, 24);
    for (final steps in fragmentLevels) {
      final frames = <Uint8List>[];
      final cases = plan.where((t) => t.steps == steps);
      expect(cases.toSet(), {
        for (final sync in [false, true])
          for (final mode in BoundaryMode.values)
            (tiles: 1, steps: steps, mode: mode, syncBody: sync),
      });
      for (final t in cases) {
        await _moveRing(
          tester,
          t.mode,
          tiles: t.tiles,
          steps: steps,
          program: program,
          syncBody: t.syncBody,
          probe: binding,
        );
        await _moveRing(
          tester,
          t.mode,
          tiles: t.tiles,
          steps: steps,
          program: program,
          syncBody: t.syncBody,
          pixels: frames,
        );
      }
      expect(frames, hasLength(5));
      if (first.isEmpty) first.addAll(frames);
      var changed = 0;
      for (var f = 0; f < 5; f++) {
        final bytes = frames[f];
        var diff = 0;
        for (var i = 0; i < bytes.length; i += 4) {
          final x = i ~/ 4 % 160, y = i ~/ 640;
          if (x >= 16 && x < 144 && y >= 28 && y < 36) {
            if (bytes[i] != 255 ||
                bytes[i + 3] != 255 ||
                bytes[i + 1] != frames.first[i + 1] ||
                bytes[i + 2] != frames.first[i + 2]) {
              fail('色带不透明且静止的约束被破坏 F$f ($x,$y)');
            }
            if (previous != null &&
                (bytes[i + 1] != previous[f][i + 1] ||
                    bytes[i + 2] != previous[f][i + 2])) {
              diff++;
            }
          } else {
            for (var c = 0; c < 4; c++) {
              if (bytes[i + c] != first[f][i + c]) fail('色带外发生变化 F$f ($x,$y)');
            }
          }
        }
        if (previous != null) expect(diff, greaterThan(0));
        if (f == 0) changed = diff;
        expect(diff, changed);
      }
      // 独立按像素中心算一次，防止轮数只出现在标签里。
      final sample = (32 * 160 + 80) * 4;
      const phase = (80.5 - 16) * .19 + (32.5 - 28) * .31;
      var wave = 0.0;
      for (var i = 0; i < steps; i++) {
        wave = sin(phase + .73 * wave + i * .37);
      }
      expect(frames.last[sample + 1], closeTo(255 * (.68 + .19 * wave), 2));
      expect(frames.last[sample + 2], closeTo(255 * (.62 + .13 * wave), 2));
      // ignore: avoid_print
      print(
        'wave steps=$steps rgba=${frames.last.sublist(sample, sample + 4)} changedFromPrevious=$changed',
      );
      previous = frames;
      sheet.add(frames.last);
    }
    if (const bool.fromEnvironment('EXPORT_STRIPES')) {
      await tester.runAsync(
        () => _writePng(
          sheet.takeBytes(),
          160,
          96 * fragmentLevels.length,
          'stripe-frames',
        ),
      );
    }
  });

  testWidgets('纹理复用，四档六组两条路径逐帧一致', (tester) async {
    final program = await tester.runAsync(
      () => FragmentProgram.fromAsset(stripeAsset),
    );
    expect(program, isNotNull);
    final plan = texturePlan(1);
    expect(plan.length, 48);
    expect(plan.toSet(), {
      for (final trial in sweepPlan(1, fragment: true))
        for (final bake in [false, true]) (trial: trial, bake: bake),
    });
    expect(texturePlan(2).first.bake, isTrue);
    for (var i = 0; i < plan.length; i += 2) {
      final t = plan[i].trial;
      final frames = <Uint8List>[];
      for (final entry in plan.skip(i).take(2)) {
        expect(entry.trial, t);
        expect(entry.bake, frames.isNotEmpty);
        await _moveRing(
          tester,
          t.mode,
          tiles: 1,
          steps: t.steps,
          program: program,
          syncBody: t.syncBody,
          bake: entry.bake,
          probe: binding,
        );
        await _moveRing(
          tester,
          t.mode,
          tiles: 1,
          steps: t.steps,
          program: program,
          syncBody: t.syncBody,
          bake: entry.bake,
          pixels: frames,
          paired: true,
        );
        expect(frames, hasLength(5));
      }
    }
    await tester.pumpWidget(const SizedBox.shrink());
  });

  testWidgets('纹理复用，检查采样倍率与图像寿命', (tester) async {
    final program = await tester.runAsync(
      () => FragmentProgram.fromAsset(stripeAsset),
    );
    expect(program, isNotNull);
    Future<Uint8List> snapshot(int bakeScale, int outputScale) async {
      final scene = JellyScene(
        BoundaryMode.body,
        steps: 64,
        tiles: 1,
        program: program,
      );
      if (bakeScale > 0) {
        await tester.runAsync(() => scene.bakeStripe(bakeScale.toDouble()));
        final image = scene.stripe!.image;
        expect((image.width, image.height), (128 * bakeScale, 8 * bakeScale));
        await expectLater(scene.bakeStripe(1), throwsStateError);
      }
      await tester.pumpWidget(scene.build());
      for (var i = 1; i < JellyScene.path.length; i++) {
        scene.showFrame(i);
        await tester.pump(const Duration(milliseconds: 16));
      }
      final frame = tester.renderObject<RenderRepaintBoundary>(
        find.byKey(scene.key),
      );
      final bytes = await tester.runAsync(() async {
        final image = await frame.toImage(pixelRatio: outputScale.toDouble());
        try {
          final data = await image.toByteData(format: ImageByteFormat.rawRgba);
          return Uint8List.sublistView(data!);
        } finally {
          image.dispose();
        }
      });
      await tester.pumpWidget(const SizedBox.shrink());
      scene.dispose();
      if (bakeScale > 0) expect(scene.stripe!.image.debugDisposed, isTrue);
      return bytes!;
    }

    for (final scale in [2, 3]) {
      final direct = await snapshot(0, scale);
      final matched = await snapshot(scale, scale);
      final wrong = await snapshot(1, scale);
      int diff(Uint8List bytes) {
        final a = Uint32List.sublistView(direct),
            b = Uint32List.sublistView(bytes);
        var count = 0;
        for (var i = 0; i < a.length; i++) {
          if (a[i] != b[i]) {
            final x = i % (160 * scale), y = i ~/ (160 * scale);
            if (x < 16 * scale ||
                x >= 144 * scale ||
                y < 28 * scale ||
                y >= 36 * scale) {
              fail('色带外差异 ($x,$y) @ $scale');
            }
            count++;
          }
        }
        return count;
      }

      // ignore: avoid_print
      print(
        'texture F4 scale=$scale matchedDiff=${diff(matched)} wrongDiff=${diff(wrong)}',
      );
      expect(diff(matched), 0);
      expect(diff(wrong), greaterThan(0));
      if (scale == 3 && const bool.fromEnvironment('EXPORT_TEXTURE')) {
        final sheet = BytesBuilder();
        for (final frame in [direct, matched, wrong]) {
          for (var y = 28 * scale; y < 36 * scale; y++) {
            final start = (y * 160 * scale + 16 * scale) * 4;
            sheet.add(
              Uint8List.sublistView(frame, start, start + 128 * scale * 4),
            );
          }
        }
        await tester.runAsync(
          () => _writePng(
            sheet.takeBytes(),
            128 * scale,
            8 * scale * 3,
            'texture-strips',
          ),
        );
      }
    }
  });

  testWidgets('色带失效，改色与缩放的逐帧对照', (tester) async {
    final program = await tester.runAsync(
      () => FragmentProgram.fromAsset(stripeAsset),
    );
    final all = changePlan(1);
    expect(all, hasLength(144));
    for (final round in [1, 2, 3]) {
      final plan = changePlan(round);
      expect(plan.toSet(), all.toSet());
      expect(plan.first.policy, StripePolicy.values[round - 1]);
    }
    final sheet = BytesBuilder();
    final example = <String, Uint8List>{};
    for (final level in fragmentLevels) {
      for (final change in StripeChange.values) {
        final refs = <StripePolicy, List<Uint8List>>{};
        for (final t in sweepPlan(
          1,
          fragment: true,
        ).where((t) => t.steps == level)) {
          for (final policy in StripePolicy.values) {
            if (change == StripeChange.scale && policy == StripePolicy.remap) {
              continue;
            }
            final c = (trial: t, change: change, policy: policy);
            await _editedFrames(tester, program!, c, binding);
            final frames = await _editedFrames(tester, program, c, null);
            final first = refs.putIfAbsent(policy, () => frames);
            final direct = refs[StripePolicy.direct]!;
            final differences = <int>[];
            for (var f = 0; f < 5; f++) {
              expect(
                _diff(first[f], frames[f]).count,
                0,
                reason: '边界或通知改变了画面 $c F$f',
              );
              final diff = _diff(direct[f], frames[f]);
              final alt = f == 2 || f == 3;
              differences.add(diff.count);
              if (alt && policy == StripePolicy.old) {
                expect(diff.count, greaterThan(0));
                expect(diff.bounds.intersect(stripeRect), diff.bounds);
                if (change == StripeChange.color) expect(diff.count, 1024);
              } else {
                expect(diff.count, 0, reason: '$c F$f');
              }
              // 独立核对目标颜色、尺寸与恢复，防止三组都没有改画面。
              final img = frames[f];
              final x0 = (32 * 160 + 80) * 4;
              if (change == StripeChange.color) {
                final initial = direct.first;
                final swap = alt && policy != StripePolicy.old;
                expect(img.sublist(x0, x0 + 4), [
                  initial[x0 + (swap ? 2 : 0)],
                  initial[x0 + 1],
                  initial[x0 + (swap ? 0 : 2)],
                  255,
                ]);
              } else {
                final edge = (32 * 160 + 20) * 4;
                expect(img[edge], alt ? 255 : 237);
              }
              for (var y = 28; y < 36; y++) {
                final a = (y * 160 + 16) * 4;
                final sameAs = alt ? 2 : 0;
                if (f != sameAs) {
                  expect(
                    img.sublist(a, a + 512),
                    equals(frames[sameAs].sublist(a, a + 512)),
                  );
                }
              }
            }
            // ignore: avoid_print
            print(
              'pixel ${change.name} steps=$level ${t.mode.name} sync=${t.syncBody} ${policy.name} diff=$differences',
            );
            if (t.mode == BoundaryMode.body && !t.syncBody) {
              _appendFrames(sheet, frames);
              if (level == 64) {
                example['${change.name}-${policy.name}'] = frames[2];
              }
            }
          }
        }
      }
    }
    if (const bool.fromEnvironment('EXPORT_CHANGES')) {
      final pair = BytesBuilder();
      for (final policy in ['direct', 'old', 'refresh']) {
        _appendFrames(pair, [
          example['color-$policy']!,
          example['scale-$policy']!,
        ]);
      }
      await tester.runAsync(() async {
        await _writePng(sheet.takeBytes(), 800, 96 * 7 * 4, 'stripe-changes');
        await _writePng(pair.takeBytes(), 320, 288, 'stripe-pair');
      });
    }
  });

  testWidgets('异步拖动，顺序与乱序交付逐帧对照', (tester) async {
    final program = await tester.runAsync(
      () => FragmentProgram.fromAsset(stripeAsset),
    );
    final sheet = BytesBuilder(), pair = BytesBuilder();
    for (final n in fragmentLevels) {
      for (final change in StripeChange.values) {
        final refs = [
          for (final alt in [false, true])
            await _dragReference(tester, program!, n, change, alt),
        ];
        for (final order in [Delivery.late, Delivery.fifo]) {
          for (final mode in DragMode.values) {
            for (final trial in sweepPlan(
              1,
              fragment: true,
            ).where((c) => c.steps == n)) {
              await _dragRun(
                tester,
                program!,
                trial,
                change,
                mode,
                order,
                null,
              );
              final frames = await _dragRun(
                tester,
                program,
                trial,
                change,
                mode,
                order,
                refs,
              );
              if (trial.mode == BoundaryMode.body && !trial.syncBody) {
                _appendFrames(sheet, frames);
                if (n == 64 &&
                    change == StripeChange.color &&
                    order == Delivery.late) {
                  _appendFrames(pair, frames.sublist(4));
                }
              }
            }
          }
        }
      }
    }
    if (const bool.fromEnvironment('EXPORT_DRAG')) {
      await tester.runAsync(() async {
        await _writePng(sheet.takeBytes(), 160 * 7, 96 * 48, 'drag-frames');
        await _writePng(pair.takeBytes(), 160 * 3, 96 * 3, 'drag-pair');
      });
    }
  });

  testWidgets('拖动预览，逐帧核对高清、半尺寸与减轮数', (tester) async {
    final program = await tester.runAsync(
      () => FragmentProgram.fromAsset(stripeAsset),
    );
    final sheet = BytesBuilder(), pair = BytesBuilder();
    for (final n in fragmentLevels) {
      for (final change in StripeChange.values) {
        final refs = [
          for (final alt in [false, true])
            await _dragReference(tester, program!, n, change, alt),
        ];
        for (final order in [Delivery.fifo, Delivery.late]) {
          for (final kind in Preview.values) {
            List<Uint8List>? first;
            for (final t in sweepPlan(
              1,
              fragment: true,
            ).where((c) => c.steps == n)) {
              await _previewRun(tester, program!, t, change, kind, order, null);
              final frames = await _previewRun(
                tester,
                program,
                t,
                change,
                kind,
                order,
                refs,
              );
              first ??= frames;
              for (var s = 0; s < frames.length; s++) {
                expect(_diff(first[s], frames[s]).count, 0);
              }
              if (t.mode == BoundaryMode.body && !t.syncBody) {
                _appendFrames(sheet, frames);
                if (n == 64 &&
                    change == StripeChange.color &&
                    order == Delivery.fifo) {
                  _appendFrames(pair, [frames[3], frames[5]]);
                }
              }
            }
          }
        }
      }
    }
    if (const bool.fromEnvironment('EXPORT_PREVIEW')) {
      await tester.runAsync(() async {
        await _writePng(sheet.takeBytes(), 1120, 96 * 48, 'preview-frames');
        await _writePng(pair.takeBytes(), 320, 288, 'preview-pair');
      });
    }
  });

  testWidgets('拖动预览，上一轮高清迟到也不能覆盖新手势', (tester) async {
    final program = await tester.runAsync(
      () => FragmentProgram.fromAsset(stripeAsset),
    );
    for (final change in StripeChange.values) {
      for (final kind in [Preview.half, Preview.fewer]) {
        final scene = JellyScene(
          BoundaryMode.body,
          steps: 64,
          tiles: 1,
          program: program,
          change: change,
          policy: StripePolicy.old,
        );
        await tester.runAsync(() => scene.bakeStripe(1));
        final q = scene.startDrag(
          DragMode.discard,
          Delivery.fifo,
          preview: kind,
        );
        final handles = <int, Image>{0: scene.stripe!.image};
        q.onMade = (id, t) => handles[id] = t.image;
        await tester.pumpWidget(scene.build());
        await tester.runAsync(() async {
          for (var i = 1; i <= 4; i++) {
            await q.advance(i);
          }
          q.request(false, moving: true);
          await q.release(5);
        });
        await tester.pump();
        final before = await _readDrag(tester, scene);
        await tester.runAsync(() => q.release(4));
        await tester.pump();
        expect(_diff(before, await _readDrag(tester, scene)).count, 0);
        expect(
          (q.shown, q.dropped, q.recovered, q.restoring),
          (5, 1, 0, false),
        );
        expect(handles[4]!.debugDisposed, isTrue);
        await tester.runAsync(() async {
          q.stop();
          await q.release(6);
        });
        await tester.pump();
        expect((q.shown, q.recovered, q.stops, q.failed), (6, 1, 2, 0));
        expect(scene.stripe!.image, same(handles[6]));
        await tester.pumpWidget(const SizedBox.shrink());
        scene.dispose();
        expect(handles.values.every((h) => h.debugDisposed), isTrue);
      }
    }
  });

  testWidgets('异步拖动，卸载时释放迟到图像并清掉待办', (tester) async {
    final program = await tester.runAsync(
      () => FragmentProgram.fromAsset(stripeAsset),
    );
    for (final mode in DragMode.values) {
      final scene = JellyScene(
        BoundaryMode.body,
        steps: 64,
        tiles: 1,
        program: program,
        change: StripeChange.color,
        policy: StripePolicy.old,
      );
      await tester.runAsync(() => scene.bakeStripe(1));
      // 关闭信号与真实图像回调在同一异步环境，避免依赖测试时钟推进。
      final q = (await tester.runAsync(
        () async => scene.startDrag(mode, Delivery.late),
      ))!;
      final images = [scene.stripe!.image];
      q.onMade = (_, s) => images.add(s.image);
      await tester.pumpWidget(scene.build());
      await tester.runAsync(() async {
        q.request(true);
        q.request(false);
        q.request(true);
      });
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.runAsync(() async {
        scene.dispose();
        await q.close().timeout(const Duration(seconds: 5));
      });
      expect(q.replaced, 0);
      expect(q.inFlight, 0);
      expect(q.waiting, isFalse);
      expect(q.failed, 0);
      expect(q.made, mode == DragMode.merge ? 1 : 3);
      expect(q.dropped, q.made);
      expect(images.length, q.made + 1);
      expect(images.every((image) => image.debugDisposed), isTrue);
    }
  });

  testWidgets('异步拖动，非受控请求发出后立即关闭', (tester) async {
    final program = await tester.runAsync(
      () => FragmentProgram.fromAsset(stripeAsset),
    );
    for (final mode in DragMode.values) {
      await tester.runAsync(() async {
        final scene = JellyScene(
          BoundaryMode.body,
          tiles: 1,
          steps: 4,
          program: program,
          change: StripeChange.scale,
          policy: StripePolicy.old,
        );
        await scene.bakeStripe(1);
        final q = scene.startDrag(mode, Delivery.live);
        final images = [scene.stripe!.image];
        q.onMade = (_, image) => images.add(image.image);
        q.request(true);
        q.request(false);
        q.request(true);
        scene.dispose();
        await q.close().timeout(const Duration(seconds: 5));
        expect((q.inFlight, q.failed, q.replaced), (0, 0, 0));
        expect(q.dropped, mode == DragMode.merge ? 1 : 3);
        expect(images.length, q.dropped + 1);
        expect(images.every((image) => image.debugDisposed), isTrue);
      });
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
  int tiles = 0,
  int steps = 0,
  bool bake = false,
  bool paired = false,
  FragmentProgram? program,
  _RecordingBinding? probe,
  List<Uint8List>? pixels,
}) async {
  const path = JellyScene.path;
  final scene = JellyScene(
    mode,
    syncBody: syncBody,
    tiles: tiles,
    steps: steps,
    program: program,
  );
  addTearDown(scene.dispose);
  if (bake) {
    await tester.runAsync(() => scene.bakeStripe(1));
  }
  final stripe = scene.stripe;
  expect(scene.generations, bake ? 1 : 0);
  if (bake) {
    expect((stripe!.image.width, stripe.image.height), (128, 8));
    expect(stripe.source, const Rect.fromLTWH(0, 0, 128, 8));
  }
  await tester.pumpWidget(scene.build());
  final frame = tester.renderObject<RenderRepaintBoundary>(
    find.byKey(scene.key),
  );
  expect(scene.counts, (1, 1));
  expect(scene.rectCalls, bake ? 0 : tiles);
  expect(scene.imageCalls, bake ? 1 : 0);
  scene.resetCounts();
  var freshBytes = 0;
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
        freshBytes += await _observeStep(
          tester,
          probe,
          scene,
          frame.debugLayer! as OffsetLayer,
          i,
        );
      }
    }
    final counts = scene.counts;
    expect(counts, (
      retained ? 0 : i,
      i,
    ), reason: 'tiles=$tiles $mode sync=$syncBody F$i');
    expect(scene.rectCalls, bake ? 0 : counts.$1 * tiles);
    expect(scene.imageCalls, bake ? counts.$1 : 0);
    expect(scene.generations, bake ? 1 : 0);
    expect(scene.stripe, same(stripe));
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
    if (tiles > 0 && steps == 0) {
      final start = (32 * 160 + 80) * 4;
      expect(bytes.sublist(start, start + 4), [255, 173, 158, 255]);
    }
    if (paired
        ? !bake
        : (mode == BoundaryMode.none &&
              !syncBody &&
              (tiles == 0 || tiles == stripeLevels.first))) {
      pixels.add(bytes);
    } else {
      expect(
        bytes,
        equals(pixels[i]),
        reason: 'tiles=$tiles steps=$steps bake=$bake $mode sync=$syncBody F$i',
      );
    }
    if (syncBody || tiles > 0) continue;
    // ignore: avoid_print
    print(
      '${mode.name} F$i x=$x (30,52)=${rgba(30)} (90,52)=${rgba(90)} (130,52)=${rgba(130)}',
    );
  }
  if (tiles > 0) {
    if (probe != null) {
      // 只在确实沿用主体的组，单列 F4 仍引用的旧 Picture，避免重复累加。
      final kept = retained
          ? (originalBody as PictureLayer).picture!.approximateBytesUsed
          : 0;
      expect(freshBytes, greaterThan(0));
      expect(kept > 0, retained);
      // ignore: avoid_print
      print(
        'stripe tiles=$tiles steps=$steps mode=${mode.name} sync=$syncBody bake=$bake generations=${scene.generations} rects=${scene.rectCalls} images=${scene.imageCalls} freshBytes=$freshBytes keptBodyBytes=$kept',
      );
    }
    return;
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
Future<int> _observeStep(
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
  final changed = scene.change != null && (i == 2 || i == 4);
  final retained = body && !scene.syncBody && !changed;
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
  final bytes = step.pictures.fold<int>(
    0,
    (sum, pic) => sum + pic.approximateBytesUsed,
  );
  if (scene.tiles > 0) return bytes;
  // ignore: avoid_print
  print(
    '${mode.name} sync=${scene.syncBody} F$i recorders=${step.recorders} '
    'addPicture=${step.pictures.length} innerRetained=${step.retained.contains(previous)} '
    'innerOldLayer=${step.oldOffsets.contains(previous)} build=${step.builds}',
  );
  return bytes;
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

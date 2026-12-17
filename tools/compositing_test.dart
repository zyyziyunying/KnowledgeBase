// 在含 flutter_test 的 Flutter 工程 test/ 目录运行。取样坐标均在矩形内部或远离边界。
import 'dart:ui';

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';

import 'package:flutter_test/flutter_test.dart';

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
  TestWidgetsFlutterBinding.ensureInitialized();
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

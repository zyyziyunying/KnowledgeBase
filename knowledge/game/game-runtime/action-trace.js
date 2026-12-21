// Shared by the offline reader and Node tests. Furnish is the original room model.
const ActionTrace = (() => {
  const {Home, affordances} = Furnish;
  const dt = 1 / 60;
  const cases = {
    normal: ['正常落座', '比较右侧近路与中间座位。', 0],
    detour: ['途中绕路', '茶几移到右边，原路线被切断。', 30],
    wait: ['等待让路', '三个点都被堵住，稍后把茶几搬回。', 30],
    moved: ['沙发移动', '目标仍是同一张沙发，站位和坐垫跟着移动。', 30],
    cancel: ['主动取消', '受阻时取消，再让路也不会继续。', 75],
    rise: ['坐后搬动', '小人已坐稳。先起身，再搬沙发。', 250],
    auto: ['自动换目标', '沙发受阻，自动模式按顺序找到可用的茶几。', 99],
    open: ['正常嵌珠', '走到机关前，转身后才能使用。', 174],
    retry: ['通路恢复', '先释放预订，通道恢复后再申请。', 120],
    timeout: ['等待超时', '等待预算用完，后来让路也不再执行。', 150],
    shift: ['机关移位', '移动的是同一个机关，按新站位重新找路。', 30],
    removed: ['机关失效', '外壳仍在，交互功能已被移除。', 180],
    abort: ['中途取消', '动作已开始，在嵌入前取消。', 190],
  };
  const gateCases = new Set(['open', 'retry', 'timeout', 'shift', 'removed', 'abort']);
  const names = {
    walk: '行走', blocked: '等待', turn: '转身', sit: '坐下中', rise: '起身',
    use: '已坐稳', drink: '喝茶中', idle: '空闲', insert: '嵌珠中', done: '门已开', failed: '已放弃', cancelled: '已取消',
  };

  // Report each candidate separately. The actual choice is still Home.start's.
  function candidates(home, target, points = affordances) {
    return points(home.layout[target]).map(point => {
      const route = home.nav.plan(home.person, [point]);
      return {point, distance: route?.distance ?? null,
        cost: route ? route.distance + (point.penalty || 0) : null};
    });
  }

  // A teaching rule on top of Home, never installed into the room page.
  // The shelf provides the console's footprint and approach pose. Once Home
  // reaches "use", stop its clock and run the console interaction instead.
  class Socket {
    constructor(home) {
      this.home = home;
      this.valid = true;
      this.orb = 'carried';
      this.slot = 'free';
      this.needsClaim = true;
      this.deadline = null;
      this.started = null;
      this.end = null;
      this.commits = 0;
    }
    stop(outcome, reason) {
      this.end = outcome;
      this.slot = 'free';
      this.started = this.deadline = null;
      if (this.home.action === 'shelf') this.home.command(null);
      return reason;
    }
    check(t, cancel = false) {
      const h = this.home;
      if (this.end) return;
      if (cancel) return this.stop('cancelled', '主动取消，释放机关');
      if (h.action !== 'shelf') return this.stop('cancelled', '指令已替换，释放机关');
      if (!this.valid) return this.stop('failed', '机关失效，释放位置');
      if (this.orb !== 'carried') return this.stop('failed', '宝珠不在身上');
      // Only initial planning and an intentional release while blocked allow a new claim.
      if (!this.needsClaim && this.slot === 'free') return this.stop('failed', '预订失效，停止操作');
      if (h.phase === 'blocked') {
        this.slot = 'free';
        this.needsClaim = true;
        this.started = null;
        this.deadline ??= t + 120;
        if (t >= this.deadline) return this.stop('failed', '等待满 120 步，放弃本次操作');
        return;
      }
      this.deadline = null;
      if (h.phase === 'walk' || h.phase === 'turn') {
        this.needsClaim = false;
        this.slot = 'claimed';
        this.started = null;
        return;
      }
      const point = affordances(h.layout.shelf)[0];
      const facing = Math.cos(h.person.heading - point.face) > 0.999;
      const near = Math.hypot(h.person.x - point.x, h.person.y - point.y) < 0.01;
      if (h.phase !== 'use' || !near || !facing || this.slot === 'free') {
        return this.stop('failed', '位置、朝向或预订不符');
      }
      this.slot = 'occupied';
      this.started ??= t;
      if (t - this.started >= 24) {
        this.orb = 'embedded';
        this.commits++;
        return this.stop('done', '嵌入一次，门可通行，释放位置');
      }
    }
  }

  function replay(id) {
    if (!Object.hasOwn(cases, id)) throw new Error('Unknown scenario: ' + id);
    const h = new Home();
    const socket = gateCases.has(id) ? new Socket(h) : null;
    const target = socket ? 'shelf' : 'sofa';
    const frames = [], events = [];
    let cancelled = false;
    if (id === 'auto') {
      h.auto = true;
      h.choose();
    } else h.command(target);

    function move(key, x, y) {
      const error = h.move({...h.layout[key], x, y});
      if (error) throw Error(error);
    }

    // Each snapshot is after t calls to advance and any edits at that boundary.
    for (let t = 0; t <= 400; t++) {
      if (t && !socket?.end && socket?.started == null) h.tick(dt);
      let note = t === 0 ? (socket ? '预订机关，出发' : '选中沙发，规划路线') : '';
      if (t === 30) {
        if (id === 'detour') {
          move('table', .6, .5);
          note = '茶几移到右边，改走左侧';
        } else if (id === 'wait' || id === 'cancel' || id === 'auto') {
          move('table', -.78, .48);
          note = '三个站位都被挡住';
        } else if (id === 'moved') {
          move('sofa', -.78, 1.55);
          note = '沙发前移，更新站位';
        } else if (id === 'retry' || id === 'timeout') {
          move('table', 1.75, 1.05);
          note = '通道被挡，释放预订';
        } else if (id === 'shift') {
          move('shelf', 1.34, 2.05);
          note = '机关移位，重算路线';
        }
      }
      if (id === 'cancel' && t === 75) {
        h.command(null);
        cancelled = true;
        note = '清除坐下指令';
      }
      if ((['wait','cancel','retry'].includes(id) && t === 120) || (id === 'timeout' && t === 180)) {
        const error = h.move(h.history.at(-1), true);
        if (error) throw Error(error);
        note = h.action ? '茶几复位，重新出发' : '茶几复位，旧任务没有恢复';
      }
      if (id === 'rise' && t === 250) {
        move('sofa', -.78, 1.88);
        note = '收到搬动，先起身';
      }
      if (id === 'removed' && t === 180) socket.valid = false;
      if (socket) note = socket.check(t, id === 'abort' && t === 190) || note;

      let phase = socket?.end || (cancelled ? 'cancelled' : h.phase);
      if (socket && h.phase === 'use' && !socket.end) phase = 'insert';
      if (id === 'auto' && h.action === 'table') {
        if (frames.at(-1)?.target !== 'table') note = '自动重选，改去喝茶';
        if (h.phase === 'use') phase = 'drink';
      }
      const person = {...h.person};
      const frame = {t, phase, person, layout: h.layout, path: h.path.slice(),
        target: h.action, goal: h.action && h.phase !== 'blocked' ? h.goal : null,
        slot: socket?.slot, orb: socket?.orb, deadline: socket?.deadline,
        valid: socket?.valid ?? true, commits: socket?.commits, pending: !!h.pending};
      if (note || frames.at(-1)?.phase !== phase) {
        const defaults = {turn:'到达站位，调整朝向', sit:'开始落座', use:'坐稳，保留座位',
          drink:'开始喝茶', idle:'喝茶结束，回到空闲', walk:'起身完毕，搬动后重算', insert:'占用机关，开始嵌珠'};
        events.push({t, phase, note: note || defaults[phase] || names[phase]});
      }
      frames.push(frame);
    }
    return {frames, events, target, gate: !!socket};
  }
  return {cases, names, replay, candidates, Socket, gateCases};
})();
